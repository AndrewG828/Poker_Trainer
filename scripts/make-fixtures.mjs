/**
 * Works out the ready-made decisions and hands of the coach again, with the
 * engine and the charts in this repository. Screens and tests show them as
 * examples, so they should say what the app says today.
 *
 *   node scripts/make-fixtures.mjs
 *
 * To be run after every change of the engine or the charts. It takes one to two
 * minutes, writes src/coach/fixtureData.ts and says how each example is graded
 * now. The same engine and charts always give the same file. Then
 * `npx vitest run src/coach src/ui/review src/store` has to pass: an example
 * that no longer shows what its title says needs another hand here.
 *
 * Needs nothing but the packages of the project. The TypeScript of the app runs
 * through Vite, as it does in the tests.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer, createServerModuleRunner } from 'vite';

/*
 * A hand is one line. Everybody starts with 100 big blinds.
 *
 *   f fold   x check   c call   a all-in   7.3 bet or raise to 7.3 bb
 *   |  the next street
 *   !  the hero's decision this example is about
 */
const SINGLES = [
  ['open-loose', 'King-eight offsuit raised from the lojack', 6, 'LJ', 'Kh8d', '', '!2.5'],
  ['big-blind-overfold', 'Queen-eight suited folded in the big blind', 6, 'BB', 'Qh8h', '', 'f f f 2.5 f !f'],
  ['kings-flat', 'Pocket kings only called before the flop', 6, 'BTN', 'KhKd', '', 'f f 2.5 !c'],
  ['light-three-bet', 'Ace-five suited re-raised from the small blind', 6, 'SB', 'As5s', '', 'f f f 2.5 !11'],
  ['cold-call', 'King-jack offsuit called with four players behind', 6, 'HJ', 'KhJd', '', '2.5 !c'],
  ['squeeze-missed', 'Pocket tens only called against a raise and a call', 6, 'BB', 'ThTd', '', 'f f 2.5 c f !c'],
  ['all-in-jacks', 'Pocket jacks call an all-in before the flop', 6, 'BB', 'JhJs', '', 'f f f 2.5 f 11 a !c'],
  ['continuation-bet', 'A small bet with nothing on a good board', 6, 'BTN', 'Qh5h', 'Kh8d3c', 'f f f 2.5 f c | x !1.8'],
  ['flop-overfold', 'Middle pair folded to a small bet', 6, 'BB', '8s7s', 'Kh8d3c', 'f f f 2.5 f c | x 1.8 !f'],
  ['flush-draw-fold', 'A flush draw folded to a small bet', 6, 'BB', '8h6h', 'Kh9h3c', 'f f f 2.5 f c | x 1.8 !f'],
  ['multiway-bluff', 'Jack high bets into two players', 6, 'BB', 'Jd7d', 'AcKs4h', 'f f 2.5 c f c | !6'],
  ['multiway-fold', 'Pocket jacks folded with a player behind', 6, 'BTN', 'JcJh', 'AdTd5s', 'f f 2.5 c f c | x 4 !f'],
  ['overpair-call', 'Pocket aces call a raise on a wet flop', 6, 'BTN', 'AsAc', '9h8h4c', 'f f f 2.5 f c | x 4.1 13 !c'],
  ['slow-played-set', 'A set checked while the hearts come in', 6, 'BTN', '8s8c', 'KhTh8d2h', 'f f f 2.5 f c | x 1.8 c | x !x'],
  ['semi-bluff', 'A flush draw bets the turn again', 6, 'BTN', 'QhJh', 'Kh8h3c5d', 'f f f 2.5 f c | x 1.8 c | x !7.3'],
  ['draw-call', 'A small flush draw calls a big turn bet', 6, 'BB', '7h6h', 'Kh9h3cQd', 'f f f 2.5 f c | x 1.8 c | x 7.3 !c'],
  ['close-call', 'Second pair calls a pot-sized river bet', 6, 'BTN', 'AsQd', 'Qh8c5h3hKh', 'f f f 2.5 f c | x 1.8 c | x x | 9.1 !c'],
  ['hero-call', 'Pocket tens call the third big bet', 6, 'BB', 'ThTd', 'Kh8h3c5d2s', 'f f f 2.5 f c | x 1.8 c | x 7.3 c | x 35.6 !c'],
  ['thin-value', 'Pocket queens bet the river for value', 6, 'BTN', 'QcQs', 'Kh8d3c5s2h', 'f f f 2.5 f c | x 1.8 c | x 7.3 c | x !15.6'],
  ['blocker-bluff', 'A small pair turned into a big river bluff', 6, 'BTN', 'As5h', 'Kh8h3c5d9h', 'f f f 2.5 f c | x 1.8 c | x 7.3 c | x !35.6'],
  ['small-bet-with-a-set', 'A set bets a third of the pot on the river', 6, 'BTN', '8s8c', 'Kh8d3c5s2h', 'f f f 2.5 f c | x 1.8 c | x 7.3 c | x !7.8'],
  ['river-all-in', 'Top pair calls an all-in raise on the river', 6, 'BTN', 'AsKd', 'Ks8c5d3s2h', 'f f f 2.5 f c | x 1.8 c | x 7.3 c | x 15.6 a !c'],
  ['heads-up-fold', 'King-six offsuit folded on the button heads-up', 2, 'BTN', 'Kc6d', '', '!f'],
  ['heads-up-check-raise', 'Two pair only calls on a wet flop heads-up', 2, 'BB', 'Ts9s', 'Th9h5c', '2.5 c | x 3.8 !c'],
].map(([id, title, players, position, hole, board, line]) => ({ id, title, players, position, hole, board, line }));

/** Whole hands. `rivals` names the cards of the opponents who show them, by seat. */
const HANDS = {
  missedValue: {
    id: 'sample-missed-value',
    players: 6,
    position: 'BTN',
    hole: 'AsQd',
    board: 'Qh8c5d3s2c',
    rivals: { 2: 'KsQs' },
    line: 'f f f 2.5 f c | x 1.8 c | x 7.3 c | x x',
  },
  badBeat: {
    id: 'sample-bad-beat',
    players: 6,
    position: 'HJ',
    hole: 'AdAs',
    board: 'Jh7c2d5cKs',
    rivals: { 2: 'KcKh' },
    line: 'f 2.5 f 8.5 f f 22.1 c | 15.1 a c',
  },
};

const NAMES = ['You', 'Kit', 'Mara', 'Theo', 'Ada', 'Nils'];
const BB = 100;

const root = fileURLToPath(new URL('..', import.meta.url));
const server = await createServer({ root, appType: 'custom', logLevel: 'error', server: { middlewareMode: true, ws: false, watch: null } });
const app = createServerModuleRunner(server.environments.ssr, { hmr: false });
const { newDeck, parseCards } = await app.import('/src/poker/cards.ts');
const { act, createHand, legal, positionOf } = await app.import('/src/poker/rules.ts');
const { scriptOf } = await app.import('/src/poker/script.ts');
const { Analyst } = await app.import('/src/brain/analyst.ts');
const { SLICE_MS } = await app.import('/src/brain/loop.ts');
const { testEngine } = await app.import('/src/brain/testing.ts');
const { reviewDecision } = await app.import('/src/coach/review.ts');

// How long the analysis works on a pot with several opponents depends on the length of its slices. With the
// real clock that would be different on every run, so here each slice takes exactly as long as it should.
let time = 0;
const analyst = new Analyst(await testEngine('coach', 1), () => (time += SLICE_MS));
// The analysis works in slices and waits between them in a way that does not keep Node running.
const awake = setInterval(() => {}, 1000);

try {
  const singles = [];
  for (const { title, ...spec } of SINGLES) {
    const { facts, marked } = await solve(spec);
    singles.push({ id: spec.id, title, facts: report(spec.id, facts.decisions[marked]) });
  }
  const hands = {};
  for (const [name, spec] of Object.entries(HANDS)) {
    const { facts, state } = await solve(spec);
    facts.decisions.forEach((decision, i) => report(`${name} ${i + 1}`, decision));
    hands[name] = { ...scriptOf(state), ...facts };
  }
  const text = fileOf(singles, hands);
  writeFileSync(new URL('../src/coach/fixtureData.ts', import.meta.url), text);
  console.log(`src/coach/fixtureData.ts: ${Math.round(text.length / 1024)} KB`);
} finally {
  clearInterval(awake);
  await app.close();
  await server.close();
}

/* ------------------------------------------------------------------ */
/* Hands                                                               */
/* ------------------------------------------------------------------ */

/** Plays the line, has it analysed as after a real hand, and finds the decision with the mark. */
async function solve(spec) {
  let state = createHand(tableOf(spec));
  let [decisions, marked] = [0, -1];
  for (const word of spec.line.split(' ').filter((w) => w !== '|')) {
    const move = word.replace('!', '');
    const options = legal(state);
    const isHero = options?.seat === 0;
    const action = options && actionOf(move, options);
    if (!action || (word !== move && !isHero)) throw new Error(`${spec.id}: "${word}" is not possible here.`);
    if (word !== move) marked = decisions;
    if (isHero) decisions++;
    state = act(state, action);
  }
  const seats = state.config.seats.map(({ id }, seat) => ({ id, style: seat === 0 ? 'human' : 'gto' }));
  analyst.see(state, seats);
  return { state, marked, facts: await analyst.review(state, () => {}) };
}

function actionOf(move, { fold, check, call, raise }) {
  if (move === 'f') return fold;
  if (move === 'x') return check;
  if (move === 'c') return call;
  return raise && { kind: raise.kind, to: move === 'a' ? raise.max : Math.round(Number(move) * BB) };
}

/** The hero sits in seat 0, and the button goes where it gives the hero the right position. */
function tableOf({ id, players, position, hole, board, rivals = {} }) {
  const known = [hole, board, ...Object.values(rivals)].flatMap(parseCards);
  // Any order will do for the cards that nobody sees, as long as it is always the same.
  const rest = newDeck()
    .filter((card) => !known.includes(card))
    .sort((a, b) => ((a * 29) % 53) - ((b * 29) % 53));
  const seats = NAMES.slice(0, players).map((name, seat) => ({
    id: seat === 0 ? 'hero' : `bot-${seat}`,
    name,
    stack: 100 * BB,
    hole: seat === 0 ? parseCards(hole) : rivals[seat] ? parseCards(rivals[seat]) : rest.splice(0, 2),
  }));
  const runout = [...parseCards(board), ...rest].slice(0, 5);
  const table = { id, number: 1, sb: BB / 2, bb: BB, chip: BB / 10, runout, seats };
  const button = seats.findIndex((_, seat) => positionOf({ ...table, button: seat }, 0) === position);
  if (button < 0) throw new Error(`${id}: nobody is ${position} with ${players} players.`);
  return { ...table, button };
}

function report(name, facts) {
  const { verdict, text } = reviewDecision(facts, 'standard');
  console.log(`${name}: ${verdict.grade}, ${verdict.lossBb.toFixed(2)} bb, ${text.id}`);
  return facts;
}

/* ------------------------------------------------------------------ */
/* The file                                                            */
/* ------------------------------------------------------------------ */

function fileOf(singles, hands) {
  const lines = [
    '/**',
    ' * Solver output for real spots, written by scripts/make-fixtures.mjs. Grids have',
    ' * one letter per starting hand (see `unpackGrid` in fixtures.ts), everything else',
    ' * is as in the contract. Not meant to be edited by hand.',
    ' */',
    "import type { PackedDecision, PackedHand } from './fixtures';",
    '',
    'export const PACKED_DECISIONS: readonly PackedDecision[] = [',
    ...singles.flatMap(({ id, title, facts }) => ['  {', `    id: ${literal(id)},`, `    title: ${literal(title)},`, `    facts: ${factsText(facts, '    ')},`, '  },']),
    '];',
    '',
    `export const PACKED_HANDS: Readonly<Record<${Object.keys(hands).map(literal).join(' | ')}, PackedHand>> = {`,
    ...Object.entries(hands).flatMap(([name, hand]) => handText(name, hand)),
    '};',
    '',
  ];
  return lines.join('\n');
}

function handText(name, { config: { seats, ...table }, actions, luck, allInEv, decisions }) {
  return [
    `  ${name}: {`,
    '    config: {',
    `      ${fields(table)},`,
    ...list('      seats', seats.map(literal)),
    '    },',
    ...list('    actions', actions.map(literal)),
    ...list('    luck', luck.map((point) => literal({ ...point, vsRange: short(point.vsRange), vsCards: short(point.vsCards) }))),
    `    allInEv: ${literal(allInEv && { ...allInEv, equity: short(allInEv.equity) })},`,
    ...list('    decisions', decisions.map((facts) => factsText(facts, '      '))),
    '  },',
  ];
}

/** One decision, with its grids as text. */
function factsText({ options, rangeGrid, strategyGrid, villains, nuts, blockers, next, ...rest }, indent) {
  const inner = `${indent}  `;
  return [
    '{',
    ...wrapped(rest, inner),
    `${inner}nuts: ${literal(nuts)}, blockers: ${literal(blockers)},`,
    `${inner}next: ${literal(next)},`,
    ...list(`${inner}options`, options.map(literal)),
    `${inner}rangeGrid:`,
    `${inner}  ${gridText(rangeGrid)},`,
    ...list(`${inner}strategyGrid`, strategyGrid.map(gridText)),
    `${inner}villains: [`,
    ...villains.flatMap(({ grid, classes, ...villain }) => [
      `${inner}  {`,
      `${inner}    ${fields(villain)},`,
      ...(classes.length > 0 ? list(`${inner}    classes`, classes.map(literal)) : [`${inner}    classes: [],`]),
      `${inner}    grid:`,
      `${inner}      ${gridText(grid)},`,
      `${inner}  },`,
    ]),
    `${inner}],`,
    `${indent}}`,
  ].join('\n');
}

/** Short fields share their lines. */
function wrapped(values, indent) {
  const lines = [indent];
  for (const [key, value] of Object.entries(values)) {
    const field = `${key}: ${literal(value)},`;
    if (lines.at(-1).length + field.length > 116) lines.push(indent);
    lines[lines.length - 1] += lines.at(-1) === indent ? field : ` ${field}`;
  }
  return lines;
}

function list(name, items) {
  const indent = name.slice(0, name.search(/\S/));
  return [`${name}: [`, ...items.map((item) => `${indent}  ${item},`), `${indent}],`];
}

function fields(values) {
  return Object.entries(values)
    .map(([key, value]) => `${key}: ${literal(value)}`)
    .join(', ');
}

function literal(value) {
  if (typeof value === 'string') return `'${value.replaceAll("'", "\\'")}'`;
  if (Array.isArray(value)) return `[${value.map(literal).join(', ')}]`;
  return value !== null && typeof value === 'object' ? `{ ${fields(value)} }` : String(value);
}

/** One letter per cell, from 0 to z. */
function gridText(grid) {
  const letters = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  return `'${grid.map((share) => letters[Math.round(share * (letters.length - 1))]).join('')}'`;
}

function short(share) {
  return Math.round(share * 1e4) / 1e4;
}
