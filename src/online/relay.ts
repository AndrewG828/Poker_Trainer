/** Passes on what the devices at a table tell each other. It runs beside the page (see relayPlugin.ts) and knows nothing about poker. */
import { createHash, randomUUID } from 'node:crypto';
import type { EventEmitter } from 'node:events';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type WebSocket } from 'ws';
import { isOnlyHere, networkAddress } from './address.ts';
import { KEY_IN_USE, type News, type PeerId } from './link.ts';
import { share, stampAfter, type Known, type Pace, type Place, type RelayId, type Shelf, type Sharing, type Told } from './sharing.ts';

export type ToRelay =
  /** `page` is another one after every load, so that a page can take the place of its own lost connection and of no other. */
  | { readonly kind: 'join'; readonly code: string; readonly key: string; readonly page: string }
  | { readonly kind: 'tell'; readonly shared: unknown; readonly secrets?: Readonly<Record<PeerId, unknown>> }
  | { readonly kind: 'ping' };

/** Of two things that somebody told, the one with the higher `at` is newer, whichever relay it comes from. */
export type StampedNews = News & { readonly at: number };

export type FromRelay =
  /** `longest` is how many bytes a message to the relay may have. */
  | { readonly kind: 'joined'; readonly me: PeerId; readonly present: readonly PeerId[]; readonly news: readonly StampedNews[]; readonly longest: number }
  | { readonly kind: 'refused'; readonly why: string }
  | { readonly kind: 'present'; readonly present: readonly PeerId[] }
  | ({ readonly kind: 'news' } & StampedNews)
  /** The page should open another connection, which takes the place of this one: because the host will soon cut it, or to get to the relay where the others are. */
  | { readonly kind: 'renew' }
  | { readonly kind: 'pong' };

/** What a page hears that asks for a relay. `host` is where other devices find it, when the page was opened under a name that only works here. */
export interface RelayAnswer {
  readonly relay: 1;
  readonly host?: string;
}

/** How a connection ends when the same page has opened another one. */
export const REPLACED = 4000;
const REFUSED = 4001;
/** How all connections to a table end where nothing has happened for a long time. */
export const QUIET = 4002;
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
  /** After this long a connection has to be renewed, where the host would cut it. */
  readonly lifeMs?: number;
  /** After this long without news a table is disconnected, where connections cost something. */
  readonly quietMs?: number;
  /** What this relay shares with others that run beside it. Asked for anew with every connection, for it may belong to one. */
  readonly openShelf?: () => Shelf;
  /** This long a relay waits before it asks once more those who are not where the others are. The longest wait, after many in vain. */
  readonly gatherMs?: number;
  readonly pace?: Partial<Pace>;
}

export interface Relay {
  /** Lets a page find out that there is a relay. For everything else it calls `next`. */
  answer(request: IncomingMessage, response: ServerResponse, next: () => void): void;
  close(): void;
}

interface Member {
  readonly id: PeerId;
  /** Null while this one is gone, or connected to another relay. */
  line: Line | null;
  place: Place;
  told: Told | null;
  hereAt: number;
}

interface Table {
  readonly code: string;
  readonly members: Map<PeerId, Member>;
  /** Everybody who is connected to this relay, or about to be. */
  readonly lines: Set<Line>;
  sharing: Sharing | null;
  /** What the others have last heard of who is there. */
  announced: string;
  /** When to ask those here to come to the others, and how long to wait after that. */
  gatherAt: number;
  gatherPause: number;
}

interface Seat {
  readonly table: Table;
  readonly member: Member;
}

interface Line {
  readonly socket: WebSocket;
  readonly since: number;
  page: string;
  table: Table | null;
  seat: Seat | null;
  hasAsked: boolean;
  isOld: boolean;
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
function written(shared: unknown, secrets: Readonly<Record<PeerId, unknown>>): Omit<Told, 'at' | 'since'> | null {
  try {
    return {
      shared: JSON.stringify(shared ?? null),
      secrets: Object.entries(secrets).map(([id, secret]) => [id, JSON.stringify(secret)]),
    };
  } catch {
    return null;
  }
}

/** The only place where a secret goes out. */
function newsFor(listener: PeerId, from: PeerId, { shared, secrets, at }: Told): string {
  const secret = secrets.find(([id]) => id === listener)?.[1];
  return `{"kind":"news","from":"${from}","at":${at},"shared":${shared}${secret === undefined ? '' : `,"secret":${secret}`}}`;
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
export function attachRelay(server: EventEmitter & { address?(): AddressInfo | string | null }, { beatMs = 5000, answerMs = 2000, keepMs = 600_000, lifeMs = Infinity, quietMs = Infinity, openShelf, gatherMs = 300_000, pace }: RelayOptions = {}): Relay {
  const me: RelayId = randomUUID();
  const tables = new Map<string, Table>();
  const lines = new Set<Line>();
  let shelf: Shelf | null = null;
  const sockets = new WebSocketServer({ noServer: true, clientTracking: false, maxPayload: LONGEST_MESSAGE });

  const sendText = ({ socket }: Line, text: string) => {
    if (socket.bufferedAmount > LONGEST_BACKLOG) socket.terminate();
    else if (socket.readyState === socket.OPEN) socket.send(text);
  };
  const send = (line: Line, message: FromRelay) => sendText(line, JSON.stringify(message));

  const isPresent = ({ sharing }: Table, { line, place }: Member): boolean => line !== null || (place.isHere && place.relay !== me && (sharing?.hears(place.relay) ?? false));

  /** Always in the same order, so that nothing changes for the others when somebody is back at once. */
  const presentAt = (table: Table) => [...table.members.values()].flatMap((member) => (isPresent(table, member) ? [member.id] : [])).sort();

  const announce = (table: Table, except?: Line) => {
    const present = presentAt(table);
    if (present.join() === table.announced) return;
    table.announced = present.join();
    for (const { line } of table.members.values()) if (line && line !== except) send(line, { kind: 'present', present });
  };

  /** The relay where most of them are. */
  const homeOf = (table: Table): RelayId => {
    const crowds = new Map([[me, 0]]);
    for (const member of table.members.values()) if (isPresent(table, member)) crowds.set(member.place.relay, (crowds.get(member.place.relay) ?? 0) + 1);
    const most = Math.max(...crowds.values());
    return [...crowds.keys()].filter((relay) => crowds.get(relay) === most).sort()[0];
  };

  /** A new connection may lead to any relay. A table that is at one alone hardly needs the shelf, and hears everything at once. */
  const gather = (table: Table, now: number) => {
    if (homeOf(table) === me) {
      table.gatherPause = beatMs;
      table.gatherAt = now + beatMs;
    } else if (now >= table.gatherAt) {
      table.gatherPause = Math.min(gatherMs, table.gatherPause * 2);
      table.gatherAt = now + table.gatherPause;
      for (const line of table.lines) if (line.seat) send(line, { kind: 'renew' });
    }
  };

  const lastNewsAt = ({ members }: Table): number => Math.max(...[...members.values()].flatMap(({ place, told }) => [place.since, told?.since ?? 0]));

  const passOn = (table: Table, member: Member, told: Told) => {
    member.told = told;
    for (const { id, line } of table.members.values()) if (line && id !== member.id) sendText(line, newsFor(id, member.id, told));
  };

  const leaveTable = (line: Line) => {
    const { table } = line;
    if (!table) return;
    line.table = null;
    table.lines.delete(line);
    if (table.lines.size > 0) return;
    table.sharing?.stop();
    if (table.members.size === 0) tables.delete(table.code);
  };

  const standUp = (line: Line) => {
    if (line.seat) {
      const { table, member } = line.seat;
      line.seat = null;
      member.line = null;
      member.place = { ...member.place, isHere: false, at: stampAfter(member.place.at) };
      member.hereAt = performance.now();
      if (!member.told && !table.sharing) table.members.delete(member.id);
      announce(table);
      table.sharing?.touch();
    }
    leaveTable(line);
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
    const [longestGone] = [...table.members.values()].filter((member) => !isPresent(table, member)).sort((a, b) => a.hereAt - b.hereAt);
    if (longestGone) table.members.delete(longestGone.id);
    return longestGone !== undefined;
  };

  /** Another relay has newer news of where somebody is. */
  const move = (member: Member, place: Place) => {
    const { line } = member;
    if (line && !place.isHere) {
      member.place = { ...member.place, at: stampAfter(place.at) };
      return;
    }
    member.place = place;
    member.hereAt = performance.now();
    if (!line) return;
    [line.seat, member.line] = [null, null];
    if (line.page === place.page) line.socket.close(REPLACED);
    else refuse(line, KEY_IN_USE);
    leaveTable(line);
  };

  const learn = (table: Table, members: Readonly<Record<PeerId, Known>>) => {
    for (const [id, { place, told }] of Object.entries(members)) {
      let member = table.members.get(id);
      if (!member) {
        if (!makeRoom(table)) continue;
        table.members.set(id, (member = { id, line: null, place, told: null, hereAt: performance.now() }));
      } else if (place.at > member.place.at) move(member, place);
      if (told && told.at > (member.told?.at ?? 0)) passOn(table, member, told);
    }
    announce(table);
  };

  const sharingOf = (table: Table): Sharing =>
    share({
      me,
      key: `poker-trainer/2/${table.code}`,
      shelf: () => shelf!,
      known: () => Object.fromEntries([...table.members].map(([id, { place, told }]) => [id, { place, told }])),
      learn: (members) => learn(table, members),
      pace,
    });

  const tableFor = (code: string): Table | null => {
    const found = tables.get(code);
    if (found || tables.size >= TABLES) return found ?? null;
    const table: Table = { code, members: new Map(), lines: new Set(), sharing: null, announced: '', gatherAt: performance.now() + beatMs, gatherPause: beatMs };
    if (openShelf) table.sharing = sharingOf(table);
    tables.set(code, table);
    return table;
  };

  const sitDown = (line: Line, table: Table, id: PeerId) => {
    const gone: Place = { relay: me, page: line.page, isHere: false, at: 0, since: 0 };
    const member = table.members.get(id) ?? { id, line: null, place: gone, told: null, hereAt: 0 };
    const before = member.line;
    const since = isPresent(table, member) ? member.place.since : Date.now();
    table.members.set(id, member);
    member.line = line;
    member.place = { relay: me, page: line.page, isHere: true, at: stampAfter(member.place.at), since };
    line.seat = { table, member };
    const news = [...table.members.values()].flatMap((other) => (other !== member && other.told ? newsFor(id, other.id, other.told) : []));
    sendText(line, `{"kind":"joined","me":"${id}","present":${JSON.stringify(presentAt(table))},"longest":${LONGEST_MESSAGE},"news":[${news.join()}]}`);
    if (before) {
      before.seat = null;
      before.socket.close(REPLACED);
      leaveTable(before);
    }
    announce(table, line);
    table.sharing?.touch();
  };

  /** Whether the place of somebody can go to another page: because they are gone, or the connection is dead. */
  const isFree = async (table: Table, id: PeerId, page: string): Promise<boolean> => {
    for (const until = performance.now() + answerMs; ; ) {
      const member = table.members.get(id);
      if (!member || member.place.page === page || !isPresent(table, member)) return true;
      const { line } = member;
      if (!line) {
        // The one at the other relay may have closed just now.
        if (performance.now() > until) return false;
        await new Promise((resolve) => setTimeout(resolve, answerMs / 20));
      } else if (await isAlive(line)) return false;
      else {
        standUp(line);
        line.socket.terminate();
      }
    }
  };

  const join = async (line: Line, code: string, id: PeerId) => {
    const table = tableFor(code);
    if (!table) return refuse(line, 'There are too many tables right now.');
    line.table = table;
    table.lines.add(line);
    await table.sharing?.start();
    if (!(await isFree(table, id, line.page))) return refuse(line, KEY_IN_USE);
    if (line.table !== table || line.socket.readyState !== line.socket.OPEN) return;
    if (!table.members.has(id) && !makeRoom(table)) refuse(line, 'This table is full.');
    else sitDown(line, table, id);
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
    if (!told) return false;
    const { table, member } = line.seat;
    const since = told.shared === member.told?.shared ? member.told.since : Date.now();
    passOn(table, member, { ...told, at: stampAfter(member.told?.at ?? 0), since });
    table.sharing?.touch();
    return true;
  };

  const welcome = (socket: WebSocket) => {
    const line: Line = { socket, since: performance.now(), page: '', table: null, seat: null, hasAsked: false, isOld: false, missedBeats: 0 };
    shelf = openShelf?.() ?? null;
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
    const now = performance.now();
    for (const line of lines) {
      if (line.missedBeats++ >= 2) line.socket.terminate();
      else if (line.seat) line.socket.ping();
      if (line.seat && !line.isOld && now - line.since > lifeMs) {
        line.isOld = true;
        send(line, { kind: 'renew' });
      }
    }
    for (const table of tables.values()) {
      if (table.members.size > 0 && Date.now() - lastNewsAt(table) > quietMs) for (const line of [...table.lines]) if (line.seat) hangUp(line, QUIET);
      gather(table, now);
      for (const member of table.members.values()) {
        if (isPresent(table, member)) member.hereAt = now;
        else if (member.hereAt < now - keepMs) table.members.delete(member.id);
      }
      if (table.members.size === 0 && table.lines.size === 0) tables.delete(table.code);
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
    for (const line of lines) {
      line.socket.terminate();
      standUp(line);
    }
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
