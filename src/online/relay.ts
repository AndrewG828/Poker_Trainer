/** Passes on what the devices at a table tell each other. It runs beside the page (see relayPlugin.ts) and knows nothing about poker. */
import { createHash } from 'node:crypto';
import type { EventEmitter } from 'node:events';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type WebSocket } from 'ws';
import { isOnlyHere, networkAddress } from './address.ts';
import { KEY_IN_USE, type News, type PeerId } from './link.ts';

export type ToRelay =
  /** `page` is another one after every load, so that a page can take the place of its own lost connection and of no other. */
  | { readonly kind: 'join'; readonly code: string; readonly key: string; readonly page: string }
  | { readonly kind: 'tell'; readonly shared: unknown; readonly secrets?: Readonly<Record<PeerId, unknown>> }
  | { readonly kind: 'ping' };

export type FromRelay =
  /** `longest` is how many bytes a message to the relay may have. */
  | { readonly kind: 'joined'; readonly me: PeerId; readonly present: readonly PeerId[]; readonly news: readonly News[]; readonly longest: number }
  | { readonly kind: 'refused'; readonly why: string }
  | { readonly kind: 'present'; readonly present: readonly PeerId[] }
  | ({ readonly kind: 'news' } & News)
  | { readonly kind: 'pong' };

/** What a page hears that asks for a relay. `host` is where other devices find it, when the page was opened under a name that only works here. */
export interface RelayAnswer {
  readonly relay: 1;
  readonly host?: string;
}

/** How a connection ends when the same page has opened another one. */
export const REPLACED = 4000;
const REFUSED = 4001;
const MALFORMED = 1008;

const LONGEST_MESSAGE = 32 * 1024;
const LONGEST_KEY = 200;
const LONGEST_BACKLOG = 2 * 1024 * 1024;
const MEMBERS = 12;
const TABLES = 500;
const MESSAGES_A_SECOND = 30;
const MESSAGES_AT_ONCE = 60;

export interface RelayOptions {
  /** After three of these without a sign of life a connection counts as lost. */
  readonly beatMs?: number;
  /** This long a connection has to show that it is still there when another page wants its place. */
  readonly answerMs?: number;
  /** This long the relay remembers what somebody told who has gone. */
  readonly keepMs?: number;
}

export interface Relay {
  /** Lets a page find out that there is a relay. For everything else it calls `next`. */
  answer(request: IncomingMessage, response: ServerResponse, next: () => void): void;
  close(): void;
}

/** What somebody told last, as JSON. */
interface Told {
  readonly shared: string;
  readonly secrets: ReadonlyMap<PeerId, string>;
}

interface Member {
  readonly id: PeerId;
  line: Line | null;
  told: Told | null;
  goneAt: number;
}

interface Table {
  readonly code: string;
  readonly members: Map<PeerId, Member>;
}

interface Seat {
  readonly table: Table;
  readonly member: Member;
}

interface Line {
  readonly socket: WebSocket;
  page: string;
  seat: Seat | null;
  hasAsked: boolean;
  missedBeats: number;
}

const isText = (value: unknown, longest: number): value is string => typeof value === 'string' && value.length > 0 && value.length <= longest;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Null for everything that is not a message. */
function parse(text: string): ToRelay | null {
  let message: unknown;
  try {
    message = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(message)) return null;
  const { kind, code, key, page, shared, secrets } = message;
  if (kind === 'ping') return { kind };
  if (kind === 'tell') return secrets === undefined || isRecord(secrets) ? { kind, shared, secrets } : null;
  const isJoin = kind === 'join' && isText(code, 12) && /^[a-z\d]+$/i.test(code) && isText(key, LONGEST_KEY) && isText(page, LONGEST_KEY);
  return isJoin ? { kind, code: code.toUpperCase(), key, page } : null;
}

/** Null when it is nested too deeply to be written down again. */
function written(shared: unknown, secrets: Readonly<Record<PeerId, unknown>>): Told | null {
  try {
    return {
      shared: JSON.stringify(shared ?? null),
      secrets: new Map(Object.entries(secrets).map(([id, secret]) => [id, JSON.stringify(secret)])),
    };
  } catch {
    return null;
  }
}

/** The only place where a secret goes out. */
function newsFor(listener: PeerId, from: PeerId, { shared, secrets }: Told): string {
  const secret = secrets.get(listener);
  return `{"kind":"news","from":"${from}","shared":${shared}${secret === undefined ? '' : `,"secret":${secret}`}}`;
}

const idOf = (key: string): PeerId => createHash('sha256').update(`poker-trainer ${key}`).digest('hex').slice(0, 32);
const isOurs = (url = ''): boolean => url.split('?')[0].endsWith('/online');

/** A page cannot set `x-forwarded-host`. It comes from a tunnel that had to change `host`. */
function isFromOwnPage({ headers }: IncomingMessage): boolean {
  const { origin } = headers;
  if (origin === undefined) return true;
  const host = URL.canParse(origin) && new URL(origin).host;
  return [headers.host, headers['x-forwarded-host']].flat().some((name) => name?.toLowerCase() === host);
}

const hostnameOf = ({ headers }: IncomingMessage): string => (URL.canParse(`http://${headers.host}`) ? new URL(`http://${headers.host}`).hostname : '');

/** `server` is the one the page comes from. All its other connections stay as they are. */
export function attachRelay(server: EventEmitter & { address?(): AddressInfo | string | null }, { beatMs = 5000, answerMs = 2000, keepMs = 600_000 }: RelayOptions = {}): Relay {
  const tables = new Map<string, Table>();
  const lines = new Set<Line>();
  const sockets = new WebSocketServer({ noServer: true, clientTracking: false, maxPayload: LONGEST_MESSAGE });

  const sendText = ({ socket }: Line, text: string) => {
    if (socket.bufferedAmount > LONGEST_BACKLOG) socket.terminate();
    else if (socket.readyState === socket.OPEN) socket.send(text);
  };
  const send = (line: Line, message: FromRelay) => sendText(line, JSON.stringify(message));

  /** Always in the same order, so that nothing changes for the others when somebody is back at once. */
  const presentAt = ({ members }: Table) => [...members.values()].flatMap(({ id, line }) => (line ? [id] : [])).sort();

  const announce = (table: Table, except?: Line) => {
    const present = presentAt(table);
    for (const { line } of table.members.values()) if (line && line !== except) send(line, { kind: 'present', present });
  };

  const forget = (table: Table, member: Member) => {
    table.members.delete(member.id);
    if (table.members.size === 0) tables.delete(table.code);
  };

  const standUp = (line: Line) => {
    if (!line.seat) return;
    const { table, member } = line.seat;
    line.seat = null;
    member.line = null;
    member.goneAt = performance.now();
    if (!member.told) forget(table, member);
    announce(table);
  };

  const hangUp = (line: Line, reason: number) => {
    standUp(line);
    line.socket.close(reason);
  };

  const refuse = (line: Line, why: string) => {
    send(line, { kind: 'refused', why });
    hangUp(line, REFUSED);
  };

  const isAlive = ({ socket }: Line) =>
    new Promise<boolean>((resolve) => {
      const settle = (answer: boolean) => {
        clearTimeout(patience);
        socket.off('pong', onPong).off('close', onClose);
        resolve(answer);
      };
      const onPong = () => settle(true);
      const onClose = () => settle(false);
      const patience = setTimeout(onClose, answerMs);
      socket.on('pong', onPong).on('close', onClose).ping();
    });

  /** A table remembers those who have gone only as long as nobody needs the place. */
  const makeRoom = (table: Table): boolean => {
    if (table.members.size < MEMBERS) return true;
    const [longestGone] = [...table.members.values()].filter((member) => !member.line).sort((a, b) => a.goneAt - b.goneAt);
    if (longestGone) table.members.delete(longestGone.id);
    return longestGone !== undefined;
  };

  const sitDown = (line: Line, table: Table, id: PeerId) => {
    const member = table.members.get(id) ?? { id, line: null, told: null, goneAt: 0 };
    const before = member.line;
    tables.set(table.code, table);
    table.members.set(id, member);
    member.line = line;
    line.seat = { table, member };
    if (before) {
      before.seat = null;
      before.socket.close(REPLACED);
    }
    const news = [...table.members.values()].flatMap((other) => (other !== member && other.told ? newsFor(id, other.id, other.told) : []));
    sendText(line, `{"kind":"joined","me":"${id}","present":${JSON.stringify(presentAt(table))},"longest":${LONGEST_MESSAGE},"news":[${news.join()}]}`);
    if (!before) announce(table, line);
  };

  const join = async (line: Line, code: string, id: PeerId) => {
    const holder = () => tables.get(code)?.members.get(id)?.line;
    for (let other = holder(); other && other.page !== line.page; other = holder()) {
      if (await isAlive(other)) return refuse(line, KEY_IN_USE);
      standUp(other);
      other.socket.terminate();
    }
    if (line.socket.readyState !== line.socket.OPEN) return;
    const table = tables.get(code) ?? { code, members: new Map<PeerId, Member>() };
    if (!tables.has(code) && tables.size >= TABLES) refuse(line, 'There are too many tables right now.');
    else if (!table.members.has(id) && !makeRoom(table)) refuse(line, 'This table is full.');
    else sitDown(line, table, id);
  };

  const tell = ({ table, member }: Seat, told: Told) => {
    member.told = told;
    for (const { id, line } of table.members.values()) if (line && id !== member.id) sendText(line, newsFor(id, member.id, told));
  };

  /** False when the message makes no sense at this point. */
  const take = (line: Line, message: ToRelay | null): boolean => {
    if (message?.kind === 'join' && !line.hasAsked) {
      line.hasAsked = true;
      line.page = message.page;
      void join(line, message.code, idOf(message.key));
      return true;
    }
    if (!line.seat) return false;
    if (message?.kind === 'ping') {
      send(line, { kind: 'pong' });
      return true;
    }
    const told = message?.kind === 'tell' && written(message.shared, message.secrets ?? {});
    if (told) tell(line.seat, told);
    return Boolean(told);
  };

  const welcome = (socket: WebSocket) => {
    const line: Line = { socket, page: '', seat: null, hasAsked: false, missedBeats: 0 };
    let allowance = MESSAGES_AT_ONCE;
    let countedAt = performance.now();
    /** Takes everything that arrives as a sign of life. False when there is nothing more to hear from this one. */
    const isWelcome = () => {
      if (socket.readyState !== socket.OPEN) return false;
      const now = performance.now();
      allowance = Math.min(MESSAGES_AT_ONCE, allowance + ((now - countedAt) / 1000) * MESSAGES_A_SECOND) - 1;
      countedAt = now;
      line.missedBeats = 0;
      if (allowance < 0) hangUp(line, MALFORMED);
      return allowance >= 0;
    };
    lines.add(line);
    socket.on('ping', isWelcome);
    socket.on('pong', isWelcome);
    socket.on('message', (data, isBinary) => {
      if (isWelcome() && (isBinary || !take(line, parse(String(data))))) hangUp(line, MALFORMED);
    });
    socket.on('error', () => standUp(line));
    socket.on('close', () => {
      lines.delete(line);
      standUp(line);
    });
  };

  const onUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    const isStray = !isOurs(request.url);
    if (isStray && server.listenerCount('upgrade') > 1) return;
    if (!isStray && isFromOwnPage(request)) return sockets.handleUpgrade(request, socket, head, welcome);
    socket.on('error', () => socket.destroy());
    socket.end(`HTTP/1.1 ${isStray ? '404 Not Found' : '403 Forbidden'}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  };

  const beat = setInterval(() => {
    for (const line of lines) {
      if (line.missedBeats++ >= 2) line.socket.terminate();
      else if (line.seat) line.socket.ping();
    }
    const before = performance.now() - keepMs;
    for (const table of tables.values()) {
      for (const member of table.members.values()) if (!member.line && member.goneAt < before) forget(table, member);
    }
  }, beatMs);
  beat.unref();

  /** Null when the server listens to this computer alone. */
  const hostForOthers = (): string | null => {
    const own = server.address?.();
    return typeof own === 'object' && own && ['0.0.0.0', '::'].includes(own.address) ? networkAddress(os.networkInterfaces()) : null;
  };

  const close = () => {
    clearInterval(beat);
    server.off('upgrade', onUpgrade).off('close', close);
    for (const { socket } of lines) socket.terminate();
  };
  server.on('upgrade', onUpgrade).on('close', close);

  return {
    answer(request, response, next) {
      if (request.method !== 'GET' || !isOurs(request.url)) return next();
      response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      const host = isOnlyHere(hostnameOf(request)) ? hostForOthers() : null;
      response.end(JSON.stringify({ relay: 1, ...(host && { host }) } satisfies RelayAnswer));
    },
    close,
  };
}
