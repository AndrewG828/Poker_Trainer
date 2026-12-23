/**
 * Solver output for real spots, written by scripts/make-fixtures.mjs. Grids have
 * one letter per starting hand (see `unpackGrid` in fixtures.ts), everything else
 * is as in the contract. Not meant to be edited by hand.
 */
import type { PackedDecision, PackedHand } from './fixtures';

export const PACKED_DECISIONS: readonly PackedDecision[] = [
  {
    id: 'open-loose',
    title: 'King-eight offsuit raised from the lojack',
    facts: {
      index: 0, event: 2, chosen: 1, street: 0, board: [], hole: [46, 25], position: 'LJ', spot: 'open', bb: 100,
      pot: 150, toCall: 100, stack: 10000, effective: 10000, invested: 0, spr: 0, opponents: 5, behind: 5,
      inPosition: false, initiative: false, betFaced: 0, bettor: -1, tier: 'multiway', equity: 0.1732105314731598,
      rangeEquity: 0.16615207493305206, rank: 0.35444947209653094, offPolicy: false,
      nuts: { hero: 0, villain: 0 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 1, ev: 0, noise: 3, rangeFreq: 0.8113387823104858, response: null, allIn: false },
        { action: { kind: 'raise', to: 250 }, freq: 0, ev: -15.5, noise: 3, rangeFreq: 0.18866115808486938, response: { fold: 0.4702499508857727, raise: 0.23152554035186768, equityWhenCalled: 0.3602859079837799, equityWhenFolded: 0.5901547074317932 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '000000000000B000000UYzzzzz000000qzzzzzz01A0008zzzzzz3ylx000zzzzzzzzzzz0CZzzzzzzzzzzz03zzzzzzzzzzzz0uzzzzzzzzzzzz0zzzzzzzzzzzzzOzzzzzzzzzzzzzyzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        'zzzzzzzzzzzzozzzzzzVR00000zzzzzz9000000zypzzzr000000w1E2zzz00000000000znQ00000000000zw000000000000z5000000000000z0000000000000b000000000000010000000000000000000000000000',
      ],
      villains: [
        {
          seat: 1, position: 'HJ', name: 'Kit', combos: 1225, width: 1, beaten: 0.5602015256881714,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 2, position: 'CO', name: 'Mara', combos: 1225, width: 1, beaten: 0.5602015256881714,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 3, position: 'BTN', name: 'Theo', combos: 1225, width: 1, beaten: 0.5602015256881714,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 4, position: 'SB', name: 'Ada', combos: 1225, width: 1, beaten: 0.5602015256881714,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 5, position: 'BB', name: 'Nils', combos: 1225, width: 1, beaten: 0.5602015256881714,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
      ],
    },
  },
  {
    id: 'big-blind-overfold',
    title: 'Queen-eight suited folded in the big blind',
    facts: {
      index: 0, event: 7, chosen: 0, street: 0, board: [], hole: [42, 26], position: 'BB', spot: 'vs-open', bb: 100,
      pot: 400, toCall: 150, stack: 9900, effective: 9900, invested: 100, spr: 0, opponents: 1, behind: 0,
      inPosition: false, initiative: false, betFaced: 0.6, bettor: 4, tier: 'multiway', equity: 0.46875524520874023,
      rangeEquity: 0.4273420572280884, rank: 0.2895927601809955, offPolicy: false,
      nuts: { hero: 0.004524886877828055, villain: 0.0201382033394487 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 100 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.46113625168800354, response: null, allIn: false },
        { action: { kind: 'call', to: 250 }, freq: 1, ev: 67, noise: 3, rangeFreq: 0.41194215416908264, response: null, allIn: false },
        { action: { kind: 'raise', to: 1100 }, freq: 0, ev: 57.5, noise: 3, rangeFreq: 0.12692159414291382, response: { fold: 0.5548009872436523, raise: 0.11114110797643661, equityWhenCalled: 0.4002189338207245, equityWhenFolded: 0.5237520933151245 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '000000000000000000000000000000000000000000000000000000000000000000000000000T1A0FFA0H00000wx0SzzwHL00000y0zzzzzwi000001zzzzzzzz00002zzzzzzzzz0001zzzzzzzzzz005zzzzzzzzzzz0',
        '0000ezzzzxxzz000xmzzzzzzzz000TlzzzzzzzzRqg0ozzzzzzzzzwvm0Amuzzyzzzzyze0PixzWypzkWerRH2txy32zJ003hOy0qyz1z0000024z1uyzy00000000z0vzx000000000z8zx0000000000zwt00000000000z',
        'zzzzL00002200zzz2D00000000zzzWE00000000Y9JzB00000000034DzpD5001000010LzaH2000000EC8Hix620000E0001H1z91000000000E0y5100000000000z4000000000000r010000000000030000000000000',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 537.5254905670881, width: 0.43879631883027603, beaten: 0.46875524520874023,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzyzzzzzzzzzzyi1zzzzzzzzzx610zzzzzzzzzy000zCgyzyzzzz000z00007Fzzzs00z0000000zzz00z00000000zzt03000000000z0010000000000z0000000000000z',
        },
      ],
    },
  },
  {
    id: 'kings-flat',
    title: 'Pocket kings only called before the flop',
    facts: {
      index: 0, event: 5, chosen: 1, street: 0, board: [], hole: [46, 45], position: 'BTN', spot: 'vs-open', bb: 100,
      pot: 400, toCall: 250, stack: 10000, effective: 10000, invested: 0, spr: 0, opponents: 3, behind: 2,
      inPosition: true, initiative: false, betFaced: 0.6, bettor: 5, tier: 'multiway', equity: 0.7751284837722778,
      rangeEquity: 0.3959684371948242, rank: 0.004524886877828055, offPolicy: false,
      nuts: { hero: 0.004524886877828055, villain: 0 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.8297696113586426, response: null, allIn: false },
        { action: { kind: 'call', to: 250 }, freq: 0, ev: 1041, noise: 3, rangeFreq: 0.06664300709962845, response: null, allIn: false },
        { action: { kind: 'raise', to: 750 }, freq: 1, ev: 1062.5, noise: 3, rangeFreq: 0.10358737409114838, response: { fold: 0.5028197169303894, raise: 0.2329038679599762, equityWhenCalled: 0.7370507717132568, equityWhenFolded: 0.8233049511909485 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '0000000000000000000xyzzzzz000000xzzzzzz0CR000zzzzzzz0zzz00Lzzzzzzzzzzz0szzzzzzzzzzzz0ezzzzzzzzzzzz0wzzzzzzzzzzzz0zzzzzzzzzzzzzxzzzzzzzzzzzzzuzzzzzzzzzzzzzzzzzzzzzzzzzzzi',
        '00dwvzzvzRwsu00qu1X000000000Fzv00000000K904Mh0000000a000E2400000000000y000000000000095000000000000N0000000000000P00000000000000000000000000000000000000000000000000000000',
        'zzM340040Y375zz95yR2100000zzk04y2000000fdYvdI0000000P000lxb0000000000017000000000000qF000000000000c2000000000000a0000000000000100000000000004000000000000000000000000000H',
      ],
      villains: [
        {
          seat: 1, position: 'SB', name: 'Kit', combos: 1225, width: 1, beaten: 0.8239578604698181,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 1225, width: 1, beaten: 0.8239578604698181,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 5, position: 'CO', name: 'Nils', combos: 340.8039222760126, width: 0.2782072834906225, beaten: 0.7751284837722778,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzyrX0zzzzzzzzv0000zzzzzzzz00000zzzzzzzz10000z08fLzzzW0000y00000zzy00000000000zz600000000000z2000000000000z0000000000000z0000000000000z00000000000009',
        },
      ],
    },
  },
  {
    id: 'light-three-bet',
    title: 'Ace-five suited re-raised from the small blind',
    facts: {
      index: 0, event: 6, chosen: 2, street: 0, board: [], hole: [51, 15], position: 'SB', spot: 'vs-open', bb: 100,
      pot: 400, toCall: 200, stack: 9950, effective: 9950, invested: 50, spr: 0, opponents: 2, behind: 1,
      inPosition: false, initiative: false, betFaced: 0.6, bettor: 5, tier: 'multiway', equity: 0.5244047045707703,
      rangeEquity: 0.4273420572280884, rank: 0.1493212669683258, offPolicy: false,
      nuts: { hero: 0.004524886877828055, villain: 0 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 50 }, freq: 0.2705882489681244, ev: 0, noise: 3, rangeFreq: 0.8292432427406311, response: null, allIn: false },
        { action: { kind: 'call', to: 250 }, freq: 0, ev: -8.5, noise: 3, rangeFreq: 0.012279300950467587, response: null, allIn: false },
        { action: { kind: 'raise', to: 1100 }, freq: 0.729411780834198, ev: 0.5, noise: 3, rangeFreq: 0.15847750008106232, response: { fold: 0.5280507802963257, raise: 0.15072856843471527, equityWhenCalled: 0.43795573711395264, equityWhenFolded: 0.6036160588264465 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '000000008Hxzz000002zzzzzzz000000zzzzzzz00M000mzzzzzz0zyz000zzzzzzzzzzz0Auzzzzzzzzzzz0pzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzzVzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        '00P01McBD000000020000000000010000000000000700000000000000000000000000010000000000000000000000000001000000000000000000000000000t0000000000000P0000000000000000000000000000',
        'zzazydNoei200zzzxzx0000000zzyzzz0000000zzdszzD000000z010zzz00000000000yp500000000000zA000000000000y0000000000000z00000000000006000000000000050000000000000000000000000000',
      ],
      villains: [
        {
          seat: 1, position: 'BB', name: 'Kit', combos: 1225, width: 1, beaten: 0.5992293357849121,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 5, position: 'BTN', name: 'Nils', combos: 537.8666671514511, width: 0.4390748303277152, beaten: 0.5244047045707703,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzyzzzzzzzzzzyi1zzzzzzzzzx610zzzzzzzzzy000zCgyzyzzzz000z00007Fzzzs00z0000000zzz00z00000000zzt03000000000z0010000000000z0000000000000z',
        },
      ],
    },
  },
  {
    id: 'cold-call',
    title: 'King-jack offsuit called with four players behind',
    facts: {
      index: 0, event: 3, chosen: 1, street: 0, board: [], hole: [46, 37], position: 'HJ', spot: 'vs-open', bb: 100,
      pot: 400, toCall: 250, stack: 10000, effective: 10000, invested: 0, spr: 0, opponents: 5, behind: 4,
      inPosition: false, initiative: false, betFaced: 0.6, bettor: 5, tier: 'multiway', equity: 0.43690329790115356,
      rangeEquity: 0.3678891956806183, rank: 0.1583710407239819, offPolicy: false,
      nuts: { hero: 0.004524886877828055, villain: 0 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 1, ev: 0, noise: 3, rangeFreq: 0.9095554947853088, response: null, allIn: false },
        { action: { kind: 'call', to: 250 }, freq: 0, ev: -51.5, noise: 3, rangeFreq: 0.026764854788780212, response: null, allIn: false },
        { action: { kind: 'raise', to: 750 }, freq: 0, ev: -7.500000476837158, noise: 3, rangeFreq: 0.06367965787649155, response: { fold: 0.5767425298690796, raise: 0.2303946614265442, equityWhenCalled: 0.3139577805995941, equityWhenFolded: 0.5994054079055786 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '000006yyyaA2t00000yzzzzzzz0W08yzzzzzzzzozz0izzzzzzzzzzzz0yzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzyzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        '14zws000000000C40000000000P040000000000000S0000000000000h0000000000000h0000000000000x000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
        'yv037t111Ppx6znvzz10000000aTvr100000000B00XH000000000000I1000000000000I00000000000001000000000000000000000000000000000000000000100000000000000000000000000000000000000000',
      ],
      villains: [
        {
          seat: 1, position: 'CO', name: 'Kit', combos: 1225, width: 1, beaten: 0.6056872606277466,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 2, position: 'BTN', name: 'Mara', combos: 1225, width: 1, beaten: 0.6056872606277466,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 3, position: 'SB', name: 'Theo', combos: 1225, width: 1, beaten: 0.6056872606277466,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 4, position: 'BB', name: 'Ada', combos: 1225, width: 1, beaten: 0.6056872606277466,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 5, position: 'LJ', name: 'Nils', combos: 215.82352999644354, width: 0.17618247346648452, beaten: 0.43690329790115356,
          classes: [],
          grid:
            'zzzzzzzzzzzzozzzzzzVR00000zzzzzz9000000zypzzzr000000w1E2zzz00000000000znQ00000000000zw000000000000z5000000000000z0000000000000b000000000000010000000000000000000000000000',
        },
      ],
    },
  },
  {
    id: 'squeeze-missed',
    title: 'Pocket tens only called against a raise and a call',
    facts: {
      index: 0, event: 7, chosen: 1, street: 0, board: [], hole: [34, 33], position: 'BB', spot: 'squeeze', bb: 100,
      pot: 650, toCall: 150, stack: 9900, effective: 9900, invested: 100, spr: 0, opponents: 2, behind: 0,
      inPosition: false, initiative: false, betFaced: 0.6, bettor: 3, tier: 'multiway', equity: 0.4450753331184387,
      rangeEquity: 0.2429683655500412, rank: 0.033182503770739065, offPolicy: false,
      nuts: { hero: 0, villain: 0 }, blockers: { value: 0, bluffs: 0.043709937664794474 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 100 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.7843610644340515, response: null, allIn: false },
        { action: { kind: 'call', to: 250 }, freq: 0, ev: 333.5, noise: 3, rangeFreq: 0.09984324872493744, response: null, allIn: false },
        { action: { kind: 'raise', to: 1350 }, freq: 1, ev: 517, noise: 3, rangeFreq: 0.11579569429159164, response: { fold: 0.45905178785324097, raise: 0.15013834834098816, equityWhenCalled: 0.5674015879631042, equityWhenFolded: 0.6784421801567078 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '00000000FMQTR000002zzzzzzz000000zzzzzzz01L000UzzzzzzUzyz000rzzzzzzzzzz000yzzzzzzzzzz000zzzzzzzzzzz000zzzzzzzzzzz000yzzzzzzzzzz000zzzzzzzzzzz084zzzzzzzzzzz0zzzzzzzzzzzzz0',
        '0001zzzzkdZWY0003300000000000C36000000090002fV000000V00000z800000000000yz10000000000Izz00000000000zzz00000000000zzz10000000000zzz00000000000zrv00000000000z0000000000000z',
        'zzzy000000000zzzwwx0000000zzznwt0000000qyezxK00000000010zz000000000000z1000000000000h000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
      ],
      villains: [
        {
          seat: 3, position: 'CO', name: 'Theo', combos: 345.47058896161616, width: 0.282016807315605, beaten: 0.6425682306289673,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzyrX0zzzzzzzzv0000zzzzzzzz00000zzzzzzzz10000z08fLzzzW0000y00000zzy00000000000zz600000000000z2000000000000z0000000000000z0000000000000z00000000000009',
        },
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 78.93725586123765, width: 0.06443857621325522, beaten: 0.6462502479553223,
          classes: [],
          grid:
            '00dwvzzvzRwsu00qu1X000000000Fzv00000000K904Mh0000000a000E2400000000000y000000000000095000000000000N0000000000000P00000000000000000000000000000000000000000000000000000000',
        },
      ],
    },
  },
  {
    id: 'all-in-jacks',
    title: 'Pocket jacks call an all-in before the flop',
    facts: {
      index: 1, event: 9, chosen: 1, street: 0, board: [], hole: [38, 39], position: 'BB', spot: 'vs-4bet', bb: 100,
      pot: 11150, toCall: 8900, stack: 8900, effective: 8900, invested: 1100, spr: 0, opponents: 1, behind: 0,
      inPosition: false, initiative: false, betFaced: 3.9555555555555557, bettor: 4, tier: 'estimate',
      equity: 0.5175175666809082, rangeEquity: 0.434459924697876, rank: 0.20202255349797615, offPolicy: false,
      nuts: { hero: 0.03565103885258403, villain: 0.09068278691332013 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 1100 }, freq: 0.0001909937709569931, ev: 0, noise: 6, rangeFreq: 0.545886218547821, response: null, allIn: false },
        { action: { kind: 'call', to: 10000 }, freq: 0.9998089671134949, ev: 1476.2275390625, noise: 6, rangeFreq: 0.4541139006614685, response: null, allIn: true },
      ],
      rangeGrid:
        'zzzzL00002200zzz2D00000000zzzWE00000000Y9JzB00000000034DzpD5001000010LzaH2000000EC8Hix620000E0001H1z91000000000E0y5100000000000z4000000000000r010000000000030000000000000',
      strategyGrid: [
        '0000zzzzzzzzz00zzzzzzzzzzz0z0zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        'zzzz000000000zz00000000000z0z0000000000000z0000000000000z0000000000000z0000000000000z0000000000000z0000000000000000000000000000000000000000000000000000000000000000000000',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 62.7215694161132, width: 0.051201281156010775, beaten: 0.5175175666809082,
          classes: [],
          grid:
            'zz000000XxP81qz00025QB0000Q0x000b00000027F700300000001H5R0000000000000000000000000000000000000000000000000000000N00000000000005000000000000000000000000000000000000000000',
        },
      ],
    },
  },
  {
    id: 'continuation-bet',
    title: 'A small bet with nothing on a good board',
    facts: {
      index: 1, event: 10, chosen: 1, street: 1, board: [46, 25, 4], hole: [42, 14], position: 'BTN',
      spot: 'checked-to', bb: 100, pot: 550, toCall: 0, stack: 9750, effective: 9750, invested: 250,
      spr: 17.727272727272727, opponents: 1, behind: 0, inPosition: true, initiative: true, betFaced: 0, bettor: -1,
      tier: 'solver', equity: 0.35328999161720276, rangeEquity: 0.5559178590774536, rank: 0.7714480036277224,
      offPolicy: false,
      nuts: { hero: 0.179871219490426, villain: 0.10772879717408909 }, blockers: { value: 0, bluffs: 0.03745175852823246 },
      next: { outs: 6, hit: 0.1276595744680851, danger: 0, volatility: 0.14893617021276595 },
      options: [
        { action: { kind: 'check', to: 0 }, freq: 0.026804858818650246, ev: 198.3260498046875, noise: 5.803242206573486, rangeFreq: 0.19870644807815552, response: null, allIn: false },
        { action: { kind: 'bet', to: 180 }, freq: 0.9190946817398071, ev: 207.66738891601562, noise: 5.718264579772949, rangeFreq: 0.6056414246559143, response: { fold: 0.4295290410518646, raise: 0.1415177583694458, equityWhenCalled: 0.23415130376815796, equityWhenFolded: 0.511521577835083 }, allIn: false },
        { action: { kind: 'bet', to: 410 }, freq: 0.05410047620534897, ev: 203.14413452148438, noise: 5.388460636138916, rangeFreq: 0.19565606117248535, response: { fold: 0.5562335848808289, raise: 0.06953218579292297, equityWhenCalled: 0.18819484114646912, equityWhenFolded: 0.48500367999076843 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzyzzzzzzzzzzyi1zzzzzzzzzx610zzzzzzzzzy000zCgyzyzzzz000z00007Fzzzs00z0000000zzz00z00000000zzt03000000000z0010000000000z0000000000000z',
      strategyGrid: [
        '00C68a0927A060000020MOOA0GT0XUVJ1H81D1HN0MY7N4F5660DK562P3M333B0Aq95E22c5B1E1G002Day04B690F6o0604CZ5550A1p0000T5P6P05500000022650FC00000000220A00000000000002000000000001',
        'pvmtpOiVRPCcRu0gkpltUPMPnQWhRPNZndnwgqebfPRPWtPemhnjfkhRScacjmayg9jrWlXNjmscxdgpmkN1ArmglpWc70PkehQsmlvhi90000GmZdRsqT000000qijBibH00000000FoVjW00000000Q0FXj00000000000X',
        'A40021HKWTeNS5zJFAC69CFRCK0I1777B5426841KE0T72LG7DC31ABW7J3KDAE09173FCQ0B16917JAB210p52C5AFH30UEH6028948F10000G81G974S0000007FAjH9W00000000i9U6S00000000Z0kSE00000000000R',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 416.858685426414, width: 0.385623205759865, beaten: 0.2911964796234404,
          classes: [
            { key: 'set', share: 0.00863343087033968, beaten: 0 },
            { key: 'two-pair', share: 0.019149129134136172, beaten: 0 },
            { key: 'top-pair', share: 0.10495342930874679, beaten: 0 },
            { key: 'middle-pair', share: 0.11360879851878423, beaten: 0 },
            { key: 'weak-pair', share: 0.12994350744416094, beaten: 0 },
            { key: 'ace-high', share: 0.24963070173127244, beaten: 0 },
            { key: 'nothing', share: 0.37408100299255975, beaten: 0.7784316158637763 },
          ],
          grid:
            '0000cxOwuusgs000jZhstxvspw000RhuxstuyoyQcc0mosxyxyrytrne0Agtwyxwyuqxrd0OeovVxpodWbqQG2esv31yH003gMw0exq1y0000024x1tvys00000000w0ryv000000000x7yn0000000000vps00000000000m',
        },
      ],
    },
  },
  {
    id: 'flop-overfold',
    title: 'Middle pair folded to a small bet',
    facts: {
      index: 2, event: 11, chosen: 0, street: 1, board: [46, 25, 4], hole: [27, 23], position: 'BB', spot: 'vs-bet',
      bb: 100, pot: 730, toCall: 180, stack: 9750, effective: 9750, invested: 250, spr: 17.727272727272727,
      opponents: 1, behind: 0, inPosition: false, initiative: false, betFaced: 0.32727272727272727, bettor: 4,
      tier: 'solver', equity: 0.6001479029655457, rangeEquity: 0.44131070375442505, rank: 0.2290824479292149,
      offPolicy: false,
      nuts: { hero: 0.0667521284759864, villain: 0.19714001001167913 }, blockers: { value: 0.05155001997005648, bluffs: 0.020764346080170637 },
      next: { outs: 0, hit: 0, danger: 0.09880955136956766, volatility: 0.14893617021276595 },
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 0.0001188936730613932, ev: 0, noise: 12.172440528869629, rangeFreq: 0.4202944338321686, response: null, allIn: false },
        { action: { kind: 'call', to: 180 }, freq: 0.9514130353927612, ev: 201.38409423828125, noise: 11.122349739074707, rangeFreq: 0.4367935359477997, response: null, allIn: false },
        { action: { kind: 'raise', to: 730 }, freq: 0.04846803471446037, ev: 158.03421020507812, noise: 11.442293167114258, rangeFreq: 0.14291155338287354, response: { fold: 0.4137953817844391, raise: 0.033506348729133606, equityWhenCalled: 0.45493489503860474, equityWhenFolded: 0.8058640956878662 }, allIn: false },
      ],
      rangeGrid:
        '0000dyZrvkuhw000hZgtxnymqs000TisryyxvwyQcd0mquxyzypytosa09lmxyxtyttwyZ0NfrxVepidWdqQH2jpt31yJ003aMu0mxn1y0000024u1rtyr00000000u0qww000000000u6vq0000000000wqt00000000000t',
      strategyGrid: [
        '0000010JIGH0D0000000000000000DDJ0irqt0o10R0FJ0jhpm0s00gR0D0Onxu0zD0rxn00Fbmu0s0000000000000y00zzb00qav0zy000000z0My0xt000000zr3f0jy00000000z00T0000000000000o000000000008',
        '00yxwvSWMNCl4000FgU0xfyt0vy0zgKeyH855s4ybXzNfyEH89f6unGTzAz6412y0lk822zz6C22u1s0zzzz0ugxy0s1y000Dwz5A0n01y0000o0wA082600000000u4f10000000000x9Ap00000000k00G300000000000j',
        'zz1233XALLWEizzzkJVz2K16z40z06S111041770O10N112224K15C350c0W823101F00900eCB3567z0000z5J21z701000B303G3C0010000B02T1r01000000082GKF10000000002qMA00000000F0zj8000000000008',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 288.7544773689806, width: 0.26711792541071283, beaten: 0.6815296139745606,
          classes: [
            { key: 'set', share: 0.00583169552267827, beaten: 0 },
            { key: 'two-pair', share: 0.012508778111403425, beaten: 0 },
            { key: 'overpair', share: 0.01732595730910321, beaten: 0 },
            { key: 'top-pair', share: 0.16960731214010988, beaten: 0 },
            { key: 'middle-pair', share: 0.12815851010700546, beaten: 0.11674501484426189 },
            { key: 'weak-pair', share: 0.09120369031404435, beaten: 1 },
            { key: 'ace-high', share: 0.21392659394868305, beaten: 1 },
            { key: 'nothing', share: 0.36143746254697234, beaten: 1 },
          ],
          grid:
            'pweglQuSPLGqix0ZrkiuKXMVtGTTgVSPnnVPNthflmDhcvacZRW1hmqNRbqdZm5107WhdfOXeel000sBPVK2Lxiq000e000066EWPU00j0000000tPE00N00000000hAf02000000000c0010000000000R0000000000000W',
        },
      ],
    },
  },
  {
    id: 'flush-draw-fold',
    title: 'A flush draw folded to a small bet',
    facts: {
      index: 2, event: 11, chosen: 0, street: 1, board: [46, 30, 4], hole: [26, 18], position: 'BB', spot: 'vs-bet',
      bb: 100, pot: 730, toCall: 180, stack: 9750, effective: 9750, invested: 250, spr: 17.727272727272727,
      opponents: 1, behind: 0, inPosition: false, initiative: false, betFaced: 0.32727272727272727, bettor: 4,
      tier: 'solver', equity: 0.462536096572876, rangeEquity: 0.4599396288394928, rank: 0.4607940786138672,
      offPolicy: false,
      nuts: { hero: 0.02194940219495794, villain: 0.20770742585666122 }, blockers: { value: 0, bluffs: 0.01728393261942829 },
      next: { outs: 13, hit: 0.2765957446808511, danger: 0, volatility: 0.3191489361702128 },
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 0.00020143802976235747, ev: 0, noise: 14.55099868774414, rangeFreq: 0.39429986476898193, response: null, allIn: false },
        { action: { kind: 'call', to: 180 }, freq: 0.9509596824645996, ev: 379.86279296875, noise: 11.126734733581543, rangeFreq: 0.5292859077453613, response: null, allIn: false },
        { action: { kind: 'raise', to: 730 }, freq: 0.048838868737220764, ev: 346.8941345214844, noise: 12.178606033325195, rangeFreq: 0.07641368359327316, response: { fold: 0.45137646794319153, raise: 0.11167201399803162, equityWhenCalled: 0.39243537187576294, equityWhenFolded: 0.5477396845817566 }, allIn: false },
      ],
      rangeGrid:
        '0000dxwvvuknr000mfdnluxyCy000MduwwrtnrrRiV0Xztxstwoxwtih0Altyyxrywgtyd0OhwyVUoxiWdrQH2swy22sH003hLv0pxf1o0000024x1tXxq00000000x0nxp000000000p7xu0000000000igk00000000000j',
      strategyGrid: [
        '00B4B0WZaZi0b0000000000000700000mlpns0p200000ijqol0lD00000dhjkk0k0000000000000c0zsu01kkkk1kq00wz0v4hik2kq00000zt1mi0ki000000yy1h0js00000000x40j0000000000000p00000000000O',
        '0QikazIEDA6m8Q0kvy0wxxzzFzsizZrz56582h1xyrztzGB6ADz6lyvzzzKGEFFkFz0zzz0zzxwz1yNz075zxFEFFsF8z030y4vFFFMF6x000002w8EhEF00000000xGkE3000000000ppFy00000000K00m200000000000H',
        'zZ6BE0BBCGBDGZzF41z32200k00H0Q8088545I9018060253110811400022200F00z000z00230y1000010001006010000100220c032000004253I120000001112F140000000026A0100000000f0zD800000000000K',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 179.88051939590514, width: 0.16640196058825638, beaten: 0.046033182089752746,
          classes: [
            { key: 'set', share: 0.016297861044478685, beaten: 0 },
            { key: 'two-pair', share: 0.04052112953772638, beaten: 0 },
            { key: 'overpair', share: 0.007727317365914148, beaten: 0 },
            { key: 'top-pair', share: 0.17854375644428142, beaten: 0 },
            { key: 'middle-pair', share: 0.12288548702123732, beaten: 0 },
            { key: 'weak-pair', share: 0.08772088482710329, beaten: 0 },
            { key: 'flush-draw', share: 0.03750868281347533, beaten: 0.10097162163314023 },
            { key: 'ace-high', share: 0.17884656035456453, beaten: 0 },
            { key: 'nothing', share: 0.3299483205912189, beaten: 0.1280378378197369 },
          ],
          grid:
            'EaEHRb65WJHaFe9WRWf7CFFNVF7bJINXAEIPOEX8gLFd9aKldRN1JSITG8ONLc310YiL21bQG89000E19ZUF0JGD000H00000704UQ00X0000000BUL00b00000000NDm02000000000k0010000000000D0000000000000O',
        },
      ],
    },
  },
  {
    id: 'multiway-bluff',
    title: 'Jack high bets into two players',
    facts: {
      index: 1, event: 9, chosen: 2, street: 1, board: [48, 47, 10], hole: [37, 21], position: 'BB',
      spot: 'first-to-act', bb: 100, pot: 800, toCall: 0, stack: 9750, effective: 9750, invested: 250, spr: 12.1875,
      opponents: 2, behind: 2, inPosition: false, initiative: false, betFaced: 0, bettor: -1, tier: 'multiway',
      equity: 0.036357998847961426, rangeEquity: 0.2380073070526123, rank: 0.9816268518871415, offPolicy: false,
      nuts: { hero: 0.025884820285407076, villain: 0.054820370661055356 }, blockers: { value: 0, bluffs: 0.07333664986361466 },
      next: { outs: 0, hit: 0, danger: 0, volatility: 0.06382978723404255 },
      options: [
        { action: { kind: 'check', to: 0 }, freq: 0.9997247457504272, ev: 0.5037689208984375, noise: 21.473249435424805, rangeFreq: 0.876848578453064, response: null, allIn: false },
        { action: { kind: 'bet', to: 260 }, freq: 0.0002745202509686351, ev: -112.48822021484375, noise: 21.909088134765625, rangeFreq: 0.09194710850715637, response: { fold: 0.12919405102729797, raise: 0.26669612526893616, equityWhenCalled: 0.050550226122140884, equityWhenFolded: 0.2507787048816681 }, allIn: false },
        { action: { kind: 'bet', to: 600 }, freq: 7.666948249607231e-7, ev: -170.21302795410156, noise: 20.31198501586914, rangeFreq: 0.03120557591319084, response: { fold: 0.2995127737522125, raise: 0.23963454365730286, equityWhenCalled: 0.04155953601002693, equityWhenFolded: 0.20277409255504608 }, allIn: false },
      ],
      rangeGrid:
        '0001zzzzkdZWY0003300000000000C36000000090002fV000000V00000z800000000000yz10000000000Izz00000000000zzz00000000000zzz10000000000zzz00000000000zrv00000000000z0000000000000z',
      strategyGrid: [
        'TUMRMneqayNtzUmyyyyyxyvVwyPyzzzzzzzzy00Qzzzzzzzz0000ayzzzzzzz0000g0zzzzzzz0000u00000zzzz000r000000zzzu0000000000zzkz0000000000zqak0000000000bdj00000000000zY000000000000z',
        'M00FZCC9N15601511111214C3101000000000002000000000000O100000000000I000000000000400000000000080000000003000000000000E0000000000007PC0000000000H99000000000000R0000000000000',
        'AVdJ419030X00V800000000I00a000000000000X00000000000020000000000000000000000000000000000000000000000002000000000000000000000000020300000000007D800000000000000000000000000',
      ],
      villains: [
        {
          seat: 3, position: 'CO', name: 'Theo', combos: 296.23921600217, width: 0.2740418279391027, beaten: 0.12233753884467001,
          classes: [
            { key: 'set', share: 0.030380852749536287, beaten: 0 },
            { key: 'two-pair', share: 0.0430097562974984, beaten: 0 },
            { key: 'top-pair', share: 0.23928727423894772, beaten: 0 },
            { key: 'middle-pair', share: 0.1638977510113426, beaten: 0 },
            { key: 'weak-pair', share: 0.16508915683933642, beaten: 0 },
            { key: 'nothing', share: 0.3583352088633386, beaten: 0.341405298219877 },
          ],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzyrX0zzzzzzzzv0000zzzzzzzz00000zzzzzzzz10000z08fLzzzW0000y00000zzy00000000000zz600000000000z2000000000000z0000000000000z0000000000000z00000000000009',
        },
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 64.96862752875313, width: 0.0601004880006967, beaten: 0.010140641291243594,
          classes: [
            { key: 'set', share: 0.0001810828860883507, beaten: 0 },
            { key: 'two-pair', share: 0.029456147807516535, beaten: 0 },
            { key: 'top-pair', share: 0.4895877305736924, beaten: 0 },
            { key: 'middle-pair', share: 0.11021911260898289, beaten: 0 },
            { key: 'weak-pair', share: 0.20715881261104452, beaten: 0 },
            { key: 'nothing', share: 0.1633971135126753, beaten: 0.062061324543881545 },
          ],
          grid:
            '00dwvzzvzRwsu00qu1X000000000Fzv00000000K904Mh0000000a000E2400000000000y000000000000095000000000000N0000000000000P00000000000000000000000000000000000000000000000000000000',
        },
      ],
    },
  },
  {
    id: 'multiway-fold',
    title: 'Pocket jacks folded with a player behind',
    facts: {
      index: 1, event: 11, chosen: 0, street: 1, board: [49, 33, 15], hole: [36, 38], position: 'BTN',
      spot: 'vs-bet', bb: 100, pot: 1200, toCall: 400, stack: 9750, effective: 9750, invested: 250, spr: 12.1875,
      opponents: 2, behind: 1, inPosition: true, initiative: false, betFaced: 0.5, bettor: 5, tier: 'multiway',
      equity: 0.21310874819755554, rangeEquity: 0.30840325355529785, rank: 0.6917643179411646, offPolicy: false,
      nuts: { hero: 0.009692257038838355, villain: 0.0498686008243874 }, blockers: { value: 0, bluffs: 0.12150577681065 },
      next: { outs: 2, hit: 0.0425531914893617, danger: 0, volatility: 0.2978723404255319 },
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 0.9963552355766296, ev: 0, noise: 149.55657958984375, rangeFreq: 0.43373218178749084, response: null, allIn: false },
        { action: { kind: 'call', to: 400 }, freq: 0.003521135076880455, ev: -253.5687255859375, noise: 184.526123046875, rangeFreq: 0.35436010360717773, response: null, allIn: false },
        { action: { kind: 'raise', to: 1360 }, freq: 0.00012360155233182013, ev: -1168.5787353515625, noise: 246.90283203125, rangeFreq: 0.21190772950649261, response: { fold: 0.12991474568843842, raise: 0, equityWhenCalled: 0.2253216952085495, equityWhenFolded: 0.7218339443206787 }, allIn: false },
      ],
      rangeGrid:
        '00dwvzzvzRwsu00qu1X000000000Fzv00000000K904Mh0000000a000E2400000000000y000000000000095000000000000N0000000000000P00000000000000000000000000000000000000000000000000000000',
      strategyGrid: [
        '000009BVU0BJE0vIHZkkkkekkk0VseYkkkkfk000Usyfkkll00000mgi0hand0000M0zzpykkk0000S00000xkke000n000000zkek0000000000zakk00000000000caa0000000000xPZ00000000000zj000000000000x',
        '0Yes6ldPSFebfX2Z5C17317411kT5KFFDFDFD00v941EFFBD000059CB0CGAL0000b00041FFF0000P000000FFG000C0000000FIF00000000000NFF00000000009MOJ00000000001YO000000000000G0000000000002',
        'zRL7t5B53k946S28dEE9CEEBEEF021C030362003M40600310000u476z692100002000600000000800000200400000000000030000000000002000000000000q017000000000012200000000000000000000000000',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 90.76816589664668, width: 0.08396685096822079, beaten: 0.796348815016496,
          classes: [
            { key: 'set', share: 0.025884187710193338, beaten: 0 },
            { key: 'two-pair', share: 0.031765448279336056, beaten: 0 },
            { key: 'top-pair', share: 0.14600154899397463, beaten: 0 },
            { key: 'middle-pair', share: 0.02336387459754393, beaten: 1 },
            { key: 'weak-pair', share: 0.4413870124431883, beaten: 1 },
            { key: 'flush-draw', share: 0.06643060799821525, beaten: 1 },
            { key: 'nothing', share: 0.2651673199775485, beaten: 1 },
          ],
          grid:
            '0001OiifjQVSV0002200000000000935000000040002bT000000900000V700000000000rr10000000000Grs00000000000wrl00000000000you10000000000mkp00000000000ukk00000000000y0000000000000y',
        },
        {
          seat: 5, position: 'CO', name: 'Nils', combos: 27.314392156054964, width: 0.025267707822437525, beaten: 0.3491151199815121,
          classes: [
            { key: 'set', share: 0.05304511390734482, beaten: 0 },
            { key: 'two-pair', share: 0.14114531925383805, beaten: 0 },
            { key: 'top-pair', share: 0.45566055098205765, beaten: 0 },
            { key: 'middle-pair', share: 0.06687444531446338, beaten: 0.9845397465296991 },
            { key: 'weak-pair', share: 0.051162248079029915, beaten: 1 },
            { key: 'flush-draw', share: 0.18175753839800046, beaten: 1 },
            { key: 'nothing', share: 0.05035478406526575, beaten: 1 },
          ],
          grid:
            '4KLEKC320Q010H03D41344A110O10K125670000H2801DA700000L500K22900000A0000033100002000000120000000000011100000000000000000000000005000000000000040000000000000300000000000001',
        },
      ],
    },
  },
  {
    id: 'overpair-call',
    title: 'Pocket aces call a raise on a wet flop',
    facts: {
      index: 2, event: 12, chosen: 1, street: 1, board: [30, 26, 8], hole: [51, 48], position: 'BTN',
      spot: 'vs-raise', bb: 100, pot: 2260, toCall: 890, stack: 9340, effective: 9340, invested: 660,
      spr: 17.727272727272727, opponents: 1, behind: 0, inPosition: true, initiative: true,
      betFaced: 0.6496350364963503, bettor: 2, tier: 'solver', equity: 0.5886598229408264,
      rangeEquity: 0.4307883381843567, rank: 0.13603591166712253, offPolicy: false,
      nuts: { hero: 0.045223536497963415, villain: 0.15920169893611982 }, blockers: { value: 0, bluffs: 0 },
      next: { outs: 0, hit: 0, danger: 0.1582948249019746, volatility: 0.6382978723404256 },
      options: [
        { action: { kind: 'fold', to: 410 }, freq: 0.0027974192053079605, ev: 0, noise: 67.62471771240234, rangeFreq: 0.43568524718284607, response: null, allIn: false },
        { action: { kind: 'call', to: 1300 }, freq: 0.9941664338111877, ev: 451.83203125, noise: 80.46227264404297, rangeFreq: 0.5050553679466248, response: null, allIn: false },
        { action: { kind: 'raise', to: 3190 }, freq: 0.0030361181125044823, ev: 242.0517578125, noise: 76.89332580566406, rangeFreq: 0.05925970897078514, response: { fold: 0.4724475145339966, raise: 0.32744595408439636, equityWhenCalled: 0.40008747577667236, equityWhenFolded: 0.7992264628410339 }, allIn: false },
      ],
      rangeGrid:
        '2GEIWf2NNXKZG3OOViZ2JXdMOW2ROJPb1EFL5H9EcDgfD2E3S8D0IY6cp508SO000cTO52tZ5BB00000000Qo10000060000000V5900D00000000L700L0000000023C00000000000z0000000000000S0000000000000b',
      strategyGrid: [
        '084FW82MPY0bEz0jie33Rac1iczz05308xoo1Tbyx60001MdwHwwzt100010RyHxy84000008PA0SXB7A32008UV0Sbzz0R0HKh0SQvkzz0000d0u5Yukz000000P7X1xk000000000609Rz00000000z0yjz00000000000x',
        'zrvkTqxdVOMNc0yFHLvwYPNTHN00utwzn2BBDWO01pxzzycL383300yzgytzX1821quzzvbrqYpDVRhkennoTnLB5CF000XyaQAzXB3F0000003y2u64F0000000XqJ12F100000000CrE7000000000000F0000000000000',
        '0000001043d190100011000V000051004000l001142000100a000600J14010a0000004O8120m2177CAABW4AJuM9000118F801O01000000I130L000000000229w01x00000000g8cR00000000000110000000000002',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 19.69931422090349, width: 0.018223232396765484, beaten: 0.8024105681274996,
          classes: [
            { key: 'set', share: 0.165116410996489, beaten: 0 },
            { key: 'two-pair', share: 0.03247302087601149, beaten: 0 },
            { key: 'top-pair', share: 0.05494680449186408, beaten: 1 },
            { key: 'middle-pair', share: 0.09048858456853623, beaten: 1 },
            { key: 'weak-pair', share: 0.17683124357275484, beaten: 1 },
            { key: 'flush-draw', share: 0.19873742893543345, beaten: 1 },
            { key: 'straight-draw', share: 0.05544185368065082, beaten: 1 },
            { key: 'ace-high', share: 0.010114271385948823, beaten: 1 },
            { key: 'nothing', share: 0.2158503814923113, beaten: 1 },
          ],
          grid:
            '000009208006A000050335591000081005303330070801A10B0011640000307002000004040025140202G0417111000000000200000000010050000000000000005000000000p1N00000000000000000000000000',
        },
      ],
    },
  },
  {
    id: 'slow-played-set',
    title: 'A set checked while the hearts come in',
    facts: {
      index: 2, event: 14, chosen: 0, street: 2, board: [46, 34, 25, 2], hole: [27, 24], position: 'BTN',
      spot: 'checked-to', bb: 100, pot: 910, toCall: 0, stack: 9570, effective: 9570, invested: 430,
      spr: 10.516483516483516, opponents: 1, behind: 0, inPosition: true, initiative: true, betFaced: 0, bettor: -1,
      tier: 'solver', equity: 0.842140257358551, rangeEquity: 0.4614505171775818, rank: 0.10242178049766412,
      offPolicy: false,
      nuts: { hero: 0.18242877696826246, villain: 0.08204303745574969 }, blockers: { value: 0, bluffs: 0 },
      next: { outs: 0, hit: 0, danger: 0.09212550633952735, volatility: 0.6086956521739131 },
      options: [
        { action: { kind: 'check', to: 0 }, freq: 0.0017471419414505363, ev: 1199.2437744140625, noise: 8.959200859069824, rangeFreq: 0.5010694861412048, response: null, allIn: false },
        { action: { kind: 'bet', to: 360 }, freq: 0.07679997384548187, ev: 1251.3980712890625, noise: 8.361724853515625, rangeFreq: 0.18979008495807648, response: { fold: 0.22921444475650787, raise: 0.08764594048261642, equityWhenCalled: 0.8164606690406799, equityWhenFolded: 0.9284931421279907 }, allIn: false },
        { action: { kind: 'bet', to: 730 }, freq: 0.9171047210693359, ev: 1266.466796875, noise: 8.016963005065918, rangeFreq: 0.22309286892414093, response: { fold: 0.4056408107280731, raise: 0.06676629930734634, equityWhenCalled: 0.7784126400947571, equityWhenFolded: 0.935515820980072 }, allIn: false },
        { action: { kind: 'bet', to: 1270 }, freq: 0.004348142072558403, ev: 1236.4593505859375, noise: 9.300021171569824, rangeFreq: 0.08604726195335388, response: { fold: 0.562000036239624, raise: 0.040682353079319, equityWhenCalled: 0.7324327826499939, equityWhenFolded: 0.9276415705680847 }, allIn: false },
      ],
      rangeGrid:
        'IGL3PD0MFD7G9FCBKYYGSXPLFZKGEPLK2LPQLJOCUMFEDbEQKRB07dA5WQNCEV210IcOJAUDTKV000144HO25LQT000Z0000222EBA00O00000001HL00O00000000KJK01000000000S0010000000000R0000000000000L',
      strategyGrid: [
        'MisnxqPPbHUJ1dGPXGY7YYmfhDcPKdzvZoaXbO4dbTMzUh4GDL71uGrw0z8xywst8cWiTygJL5k000mLjZQs1kQPRd5PT00wOq3BMI60RN0000t869A20Q00000000MA70U000000000S60M0000000000802000000000000',
        'E636033HAGBH5DQ8ILEMQQDJHN9CZF028268390AGAZ0I8HLKCF33K5240C0010146F3G02KCH2I602P03F2ZCNAFC3EW001E1bTFHS09V00001IDGGG0E0000000059B060000000006C0A000000000070800000000000O',
        'PB3616CIAKFLL96SAJDU01011HAO1701D7DGFLIA7I0098LCIJTD1K11Y0f00000oBD8B0AGEN8W805DEGI4N29FB8rI000087KBBEO0J600004IdSPe0F00000000OXX0J000000000JV0M0000000000X0500000000000I',
        '100011L13845Y0D00502000008405101525457c2043042JCAAAi1520N002126507065076EF5A10522721214B82040002F10ACD205100001H38A30500000000A9A060000000007C070000000000E0500000000000J',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 163.7651918474205, width: 0.1582272384999232, beaten: 0.9048693120075897,
          classes: [
            { key: 'flush', share: 0.09513068799241026, beaten: 0 },
            { key: 'set', share: 0.00016415272204235598, beaten: 1 },
            { key: 'two-pair', share: 0.0407951456664373, beaten: 1 },
            { key: 'top-pair', share: 0.2067542497507288, beaten: 1 },
            { key: 'middle-pair', share: 0.29447193328837534, beaten: 1 },
            { key: 'weak-pair', share: 0.10188782853606496, beaten: 1 },
            { key: 'flush-draw', share: 0.11579906637097623, beaten: 1 },
            { key: 'straight-draw', share: 0.05392894249217733, beaten: 1 },
            { key: 'ace-high', share: 0.01980778774942358, beaten: 1 },
            { key: 'nothing', share: 0.07126020543136385, beaten: 1 },
          ],
          grid:
            '0000dH0222010000l0h0hxrxqr000BfcI255130OdP0iEjQBBAA0v0oi0A0lstvwpGugHc0JFZD7C0x7TXPQ01hge208F002GFV0CCD060000022N0CD050000000080D0600000000092020000000000A03000000000001',
        },
      ],
    },
  },
  {
    id: 'semi-bluff',
    title: 'A flush draw bets the turn again',
    facts: {
      index: 2, event: 14, chosen: 2, street: 2, board: [46, 26, 4, 13], hole: [42, 38], position: 'BTN',
      spot: 'checked-to', bb: 100, pot: 910, toCall: 0, stack: 9570, effective: 9570, invested: 430,
      spr: 10.516483516483516, opponents: 1, behind: 0, inPosition: true, initiative: true, betFaced: 0, bettor: -1,
      tier: 'solver', equity: 0.36146438121795654, rangeEquity: 0.46119222044944763, rank: 0.5232498390929653,
      offPolicy: false,
      nuts: { hero: 0.20606969359784658, villain: 0.07214809944512116 }, blockers: { value: 0, bluffs: 0.19671612361273993 },
      next: { outs: 15, hit: 0.32608695652173914, danger: 0, volatility: 0.32608695652173914 },
      options: [
        { action: { kind: 'check', to: 0 }, freq: 0.059658199548721313, ev: 533.55322265625, noise: 11.711365699768066, rangeFreq: 0.5248673558235168, response: null, allIn: false },
        { action: { kind: 'bet', to: 360 }, freq: 0.010979318991303444, ev: 524.4931030273438, noise: 10.17214298248291, rangeFreq: 0.09148505330085754, response: { fold: 0.2736045718193054, raise: 0.08370909839868546, equityWhenCalled: 0.3120022714138031, equityWhenFolded: 0.49278154969215393 }, allIn: false },
        { action: { kind: 'bet', to: 730 }, freq: 0.5335352420806885, ev: 551.5819091796875, noise: 8.770920753479004, rangeFreq: 0.1723814308643341, response: { fold: 0.44279593229293823, raise: 0.033026449382305145, equityWhenCalled: 0.2984198331832886, equityWhenFolded: 0.4407981336116791 }, allIn: false },
        { action: { kind: 'bet', to: 1270 }, freq: 0.3958272635936737, ev: 551.9741821289062, noise: 10.275196075439453, rangeFreq: 0.21126630902290344, response: { fold: 0.5824276208877563, raise: 0.011346312239766121, equityWhenCalled: 0.27436307072639465, equityWhenFolded: 0.42391180992126465 }, allIn: false },
      ],
      rangeGrid:
        'iiUOGDSSRIPeMh0MPW9rIISJxZMd7URRpVkKKMKCPRbdWaRdNHG0CaMMGOSeXK21069QYXSOioV000XBURF6XgkW000V0000562Ocd00b0000000VXK00R00000000KKe01000000000b0010000000000F00000000000008',
      strategyGrid: [
        '1MqolgQtbkFzIF01AEm0uv0v0xz1yKPDXXdlswez5WtO8lNYLLpAy9YSqIzbfbTtHwjGBXHyFPaapFE0Ylwx0yv0z0znt0TeKyzPtfqEau0000p0zqFuEn000000000t0ID000000000zu1z00000000000v700000000000y',
        '447200C23A1006019C843154B2051233J9A83270C1433EA8P9540E45270B9B6120D22BD1323500C4JE329140000340CI2105310042000090055004000000000091000000000000100000000050010000000000001',
        'OI1329N3H2I0AI0B7N4E22T0b00H0JGQ9EA32060982KK0KECA1I0PAI76032621422JF7V0F93401ZF80009019000210C2H0051510D200001003G41300000000a2E0B00000000001B00000000060314000000000000',
        'WI17BA0243R0XM0mZB1i02R0D00c0LHJ05232080ZK0FV0853L4T0DCB0U0A97O4c11OWA00SPJFAE0h0000h00q00060081M00Q2E818100000001Q11500000000O4c1a000000000043000000000F0w3O000000000000',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 171.48897457301018, width: 0.16568983050532385, beaten: 0.11730627854986882,
          classes: [
            { key: 'set', share: 0.010056301968512052, beaten: 0 },
            { key: 'two-pair', share: 0.02445437332149005, beaten: 0 },
            { key: 'top-pair', share: 0.1768339215542997, beaten: 0 },
            { key: 'middle-pair', share: 0.2478750497612047, beaten: 0 },
            { key: 'weak-pair', share: 0.23634101561675935, beaten: 0 },
            { key: 'flush-draw', share: 0.04678262922300477, beaten: 0.9209431425380462 },
            { key: 'straight-draw', share: 0.00021119261687123033, beaten: 1 },
            { key: 'ace-high', share: 0.18184991480247015, beaten: 0 },
            { key: 'nothing', share: 0.075595601135388, beaten: 0.9790377118322187 },
          ],
          grid:
            '0000XRhGC97a4000IBb0rjls0u0008EHp158Ar1QR204Gk1648a1rRT704bEHJDfDYp3720N28I6pBn0TWkP02lox02EI0000Lv0H9p040000020s0Ab7300000000Z0VK3000000000V3Ci00000000000C2000000000009',
        },
      ],
    },
  },
  {
    id: 'draw-call',
    title: 'A small flush draw calls a big turn bet',
    facts: {
      index: 4, event: 15, chosen: 1, street: 2, board: [46, 30, 4, 41], hole: [22, 18], position: 'BB',
      spot: 'vs-bet', bb: 100, pot: 1640, toCall: 730, stack: 9570, effective: 9570, invested: 430,
      spr: 10.516483516483516, opponents: 1, behind: 0, inPosition: false, initiative: false,
      betFaced: 0.8021978021978022, bettor: 4, tier: 'solver', equity: 0.24088054895401,
      rangeEquity: 0.47670260071754456, rank: 0.9719258782261504, offPolicy: false,
      nuts: { hero: 0.025464796909999966, villain: 0.4181082389822962 }, blockers: { value: 0, bluffs: 0.09125661722678113 },
      next: { outs: 9, hit: 0.1956521739130435, danger: 0, volatility: 0.6086956521739131 },
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 0.11184079200029373, ev: 0, noise: 18.01573944091797, rangeFreq: 0.43261778354644775, response: null, allIn: false },
        { action: { kind: 'call', to: 730 }, freq: 0.8669973611831665, ev: -5.4659423828125, noise: 19.318666458129883, rangeFreq: 0.5328875780105591, response: null, allIn: false },
        { action: { kind: 'raise', to: 2390 }, freq: 0.021161861717700958, ev: -61.097564697265625, noise: 27.37493133544922, rangeFreq: 0.03449429199099541, response: { fold: 0.456475168466568, raise: 0.05792578309774399, equityWhenCalled: 0.1887989640235901, equityWhenFolded: 0.3028941750526428 }, allIn: false },
      ],
      rangeGrid:
        '0000JyJDDEEc7000SV0tusqq0t000DLv7F8IH96PbX0Fx9D8DCi3bliM0A6CCEEoAs0vxd0OZvxV6oTh000QH0EEF20BI000e0v0BCe080000000v0BVE900000000g0KD6000000000f3Fp00000000000S200000000000L',
      strategyGrid: [
        '001RuJshzuwiz0000001110000100000K050403Q00k03K2113YBr000l988102b1G00260ywwvm0pz1Hzzxy7HHLdLz10Uuwzz7CHXIz1000000zRMWTz00000000zVGhz000000000zExk00000000000Tz00000000000z',
        'yzyY5g7I052H0z0Txz9yvyzzzyyjbzzsfzuzvzwZtzEVwenvrlRg8zxREqrbicZOnjAvwtV1333DyA0yi0021rifbMd0u000300rieSg0y0000000PUTR0000000000JjC00000000000l2F00000000005W0000000000000',
        '100000000000000W20q03000000GO00700000000600U02B37B08002Y000FGNO0B0p410U00010100000000013301040000001440100000000099040000000000B06000000000000000000000000j00000000000000',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 18.72155641087855, width: 0.018088460300365747, beaten: 0.010801961908785069,
          classes: [
            { key: 'straight', share: 0.05492099001357528, beaten: 0 },
            { key: 'set', share: 0.03291336403024186, beaten: 0 },
            { key: 'two-pair', share: 0.16232549263169313, beaten: 0 },
            { key: 'overpair', share: 0.02823839857893144, beaten: 0 },
            { key: 'top-pair', share: 0.18360185095202844, beaten: 0 },
            { key: 'middle-pair', share: 0.07874230404612702, beaten: 0 },
            { key: 'weak-pair', share: 0.043497586834623264, beaten: 0 },
            { key: 'flush-draw', share: 0.04954399369179117, beaten: 0.014702429423070505 },
            { key: 'ace-high', share: 0.16284335192030558, beaten: 0 },
            { key: 'nothing', share: 0.20337266730068282, beaten: 0.04953244195445843 },
          ],
          grid:
            '5402100231302302584110410106523A00001204520306258730176400621200005B00800000000005500001000300000000010030000000001002000000000160000000000020000000000000000000000000001',
        },
      ],
    },
  },
  {
    id: 'close-call',
    title: 'Second pair calls a pot-sized river bet',
    facts: {
      index: 3, event: 17, chosen: 1, street: 3, board: [42, 24, 14, 6, 46], hole: [51, 41], position: 'BTN',
      spot: 'vs-bet', bb: 100, pot: 1820, toCall: 910, stack: 9570, effective: 9570, invested: 430,
      spr: 10.516483516483516, opponents: 1, behind: 0, inPosition: true, initiative: false, betFaced: 1, bettor: 2,
      tier: 'solver', equity: 0.352965772151947, rangeEquity: 0.3689700961112976, rank: 0.24506485230626138,
      offPolicy: false,
      nuts: { hero: 0.07189538828198988, villain: 0.655358591278591 }, blockers: { value: 0.04956390975334146, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 0.0004254399100318551, ev: 0, noise: 0.045415788888931274, rangeFreq: 0.5581917762756348, response: null, allIn: false },
        { action: { kind: 'call', to: 910 }, freq: 0.999514639377594, ev: 53.59649658203125, noise: 0.04338508099317551, rangeFreq: 0.3684423863887787, response: null, allIn: false },
        { action: { kind: 'raise', to: 2280 }, freq: 0.00002895072611863725, ev: 30.8359375, noise: 0.0876399427652359, rangeFreq: 0.011435534805059433, response: { fold: 0.56611567735672, raise: 0.08259075880050659, equityWhenCalled: 0.022449064999818802, equityWhenFolded: 0.6062816381454468 }, allIn: false },
        { action: { kind: 'raise', to: 3640 }, freq: 0.00003098458546446636, ev: 31.7857666015625, noise: 0.040577515959739685, rangeFreq: 0.061929550021886826, response: { fold: 0.6744031310081482, raise: 0.05396837368607521, equityWhenCalled: 0.000020276060240576044, equityWhenFolded: 0.5233656167984009 }, allIn: false },
      ],
      rangeGrid:
        '84A47NSACgE2511DGATMAEl2339B38CJ2E79K5P3JB19J9OL784079H8NA996G000PVJJ79F729000N878420KE1000B000012178100D000000073400c000000000600100000000030000000000000000000000000005',
      strategyGrid: [
        '000zzz0zzSzZd000dby0aA0700000wzz0zf0z01oXIHuyVyyzyz0lUfUYzUzyzzz0klWidM5zvz000000grn0S10c00T50zzPahwzv00n00000N0Ozx00K000000Re0z0Ib00000000fc0090000000000000000000000009',
        'pzz000z00S031r7yMB0zCizrzrswz300z0Kz0zx3JX141J01010aENK9R0U01000MDCT8Mdu040v0FyuzC6CzXqzNzaMF000QJH0040F600000b0b020FL000000E000z0L00000000KN0F10000000000z0000000000000P',
        '000000000002220001000000000000000000000425X004000001010A00100000000050000000000000100010003000000002000000000000000000000000000006000000000000000000000000000000000000003',
        'A0000000050LK5s10C00D601086300000000001375A107000000080C0010000002105000000000050610007000MBf000960100006000001000000L00000000000a3000000000000p000000000000F00000000000N',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 12.771587422196632, width: 0.012900593355754173, beaten: 0.35296577808940177,
          classes: [
            { key: 'flush', share: 0.6453309512453052, beaten: 0 },
            { key: 'set', share: 4.589594303962269e-8, beaten: 0 },
            { key: 'two-pair', share: 0.0016145870244719189, beaten: 0 },
            { key: 'top-pair', share: 0.00008863774487812199, beaten: 0 },
            { key: 'middle-pair', share: 0.0027797679808552957, beaten: 1 },
            { key: 'weak-pair', share: 0.006569163847736943, beaten: 1 },
            { key: 'ace-high', share: 0.018678172249940627, beaten: 1 },
            { key: 'nothing', share: 0.3249386740108689, beaten: 1 },
          ],
          grid:
            '0000300030001000000000000000000000000004510753560100321300043000002094013406090003300000000000004000070000000000008000000000000000000000000000000000000000000000000000000',
        },
      ],
    },
  },
  {
    id: 'hero-call',
    title: 'Pocket tens call the third big bet',
    facts: {
      index: 6, event: 19, chosen: 1, street: 3, board: [46, 26, 4, 13, 3], hole: [34, 33], position: 'BB',
      spot: 'vs-bet', bb: 100, pot: 5930, toCall: 3560, stack: 8840, effective: 8840, invested: 1160,
      spr: 3.729957805907173, opponents: 1, behind: 0, inPosition: false, initiative: false,
      betFaced: 1.5021097046413503, bettor: 4, tier: 'solver', equity: 0.30545079708099365,
      rangeEquity: 0.3715819716453552, rank: 0.9303164963664892, offPolicy: false,
      nuts: { hero: 0.03965575784228517, villain: 0.6632327370461668 }, blockers: { value: 0, bluffs: 0.13372579641165805 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 0.9999747276306152, ev: 0, noise: 0.19972367584705353, rangeFreq: 0.6261631846427917, response: null, allIn: false },
        { action: { kind: 'call', to: 3560 }, freq: 0.0000244081729761092, ev: -661.271728515625, noise: 0.09348739683628082, rangeFreq: 0.31739339232444763, response: null, allIn: false },
        { action: { kind: 'raise', to: 8840 }, freq: 7.918592359601462e-7, ev: -606.683837890625, noise: 0.2675189971923828, rangeFreq: 0.05644357576966286, response: { fold: 0.555878758430481, raise: 0, equityWhenCalled: 0.00007047122198855504, equityWhenFolded: 0.5494356155395508 }, allIn: true },
      ],
      rangeGrid:
        '000053h01B1J6000UJV0uoDm0p000461f2574420d0086l18CB242d0000b68O8C90h0000F39F2D1h0NYjH01VVp010I0000HA0EAG00000002010586400000000J08P100000000002JQ00000000000Q0000000000000',
      strategyGrid: [
        '00kUzzzzz300z0005Lg0E60000f0KzzzzzzXzEzv2zUzzzzzzzzzz9yzzzzzzwzzzzZzzzzzzzzzzze0zzzz0zz0z00z8000zzzzWzz0zO0000z0zz0zz00000000000000000000000zmzZ000000000000z000000000000',
        'zz0000000v0z0z0sreJ0lt0u0z5f000000000000x000000000000q000000000000Q00000000000L00000000000D0r000000000000U00000000000j0000000000000000000000000N00000000000c0000000000000',
        '0000000001z000K7300z00z5z00K0000000S0l00000000000000000000000300000000000000000z0000z00z00m000000000T0000700000000z00G00000000zzzzz0000000000D0300000000z0zN000000000000y',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 14.789877699434584, width: 0.014939270403469276, beaten: 0.3054508672497545,
          classes: [
            { key: 'straight', share: 0.053671236877699736, beaten: 0 },
            { key: 'set', share: 0.07710323170825292, beaten: 0 },
            { key: 'two-pair', share: 0.10902707705875014, beaten: 0 },
            { key: 'overpair', share: 0.10399493852512368, beaten: 0 },
            { key: 'top-pair', share: 0.3507394839203025, beaten: 0 },
            { key: 'middle-pair', share: 0.000720279946874126, beaten: 0.9817228562677205 },
            { key: 'weak-pair', share: 0.014766514287175545, beaten: 1 },
            { key: 'ace-high', share: 0.0559941294520759, beaten: 1 },
            { key: 'nothing', share: 0.23398310822374543, beaten: 1 },
          ],
          grid:
            'GE01000121304I0530090010M00600000000000040022028090000010001400000002000360000010000000400010000000405001000000000900000000000F060000000000000000000000000800000000000000',
        },
      ],
    },
  },
  {
    id: 'thin-value',
    title: 'Pocket queens bet the river for value',
    facts: {
      index: 3, event: 18, chosen: 2, street: 3, board: [46, 25, 4, 15, 2], hole: [40, 43], position: 'BTN',
      spot: 'checked-to', bb: 100, pot: 2370, toCall: 0, stack: 8840, effective: 8840, invested: 1160,
      spr: 3.729957805907173, opponents: 1, behind: 0, inPosition: true, initiative: true, betFaced: 0, bettor: -1,
      tier: 'solver', equity: 0.646055281162262, rangeEquity: 0.46841052174568176, rank: 0.44577744009283965,
      offPolicy: false,
      nuts: { hero: 0.352846374650353, villain: 0.09892120370089179 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'check', to: 0 }, freq: 0.9999271035194397, ev: 1531.1510009765625, noise: 0.015322214923799038, rangeFreq: 0.46808773279190063, response: null, allIn: false },
        { action: { kind: 'bet', to: 780 }, freq: 0.000039717146137263626, ev: 1432.5084228515625, noise: 0.026137258857488632, rangeFreq: 0.0021434410009533167, response: { fold: 0.2048044204711914, raise: 0.1478407084941864, equityWhenCalled: 0.5548962950706482, equityWhenFolded: 0.9999997615814209 }, allIn: false },
        { action: { kind: 'bet', to: 1560 }, freq: 0.000021274370737955905, ev: 1241.604736328125, noise: 0.027955112978816032, rangeFreq: 0.05574123188853264, response: { fold: 0.39058664441108704, raise: 0.09607993811368942, equityWhenCalled: 0.41920462250709534, equityWhenFolded: 0.9999999403953552 }, allIn: false },
        { action: { kind: 'bet', to: 2370 }, freq: 0.000008154011084116064, ev: 915.4403686523438, noise: 0.025024082511663437, rangeFreq: 0.15097323060035706, response: { fold: 0.5001452565193176, raise: 0.07688730210065842, equityWhenCalled: 0.29498133063316345, equityWhenFolded: 0.9969256520271301 }, allIn: false },
        { action: { kind: 'bet', to: 3560 }, freq: 0.000003773973048737389, ev: 500.365966796875, noise: 0.023251812905073166, rangeFreq: 0.3230539858341217, response: { fold: 0.5857946872711182, raise: 0.05823928117752075, equityWhenCalled: 0.17563201487064362, equityWhenFolded: 0.9786837697029114 }, allIn: false },
      ],
      rangeGrid:
        '5C0000G041304C06GB6B00F160050394C2601010G44C200402000B7A87045000005429M09A0000I3600000020001000010010500800000000060010000000050B0000000000000000000000000300000000000000',
      strategyGrid: [
        '0000h1zMZz0z0000000000000000zzzuzsxzJzy00zzTPz5wz1z0d0zVz6z1nz0z010qB7zz0cz0z0z0zzzz0zz0z00G00007zzWzCz0r00000z0z00z0z000000000z000000000000zz0z000000000000T000000000000',
        '00000000000000000020zz0z00000000000000000000000000000000000000000010000000000000000000000000z000000000000z000000000000000000000000000000000000000000000000000000000000000',
        '04000x050000330502x200508x0800040000K0010000800003000300020000000xy7B4003400000000000000000500007000020010000000000000000000000000000000000000000000000000004000000000000',
        '0D00C00KA000ND00Mx0300A0C10000010720M01AK008A0X10J00Fw0A0L0000800102OJ004000000200000000000I00007000020060000000003000000000000000000000000000000000000000006000000000000',
        'zj00600FG0z0Zi0ud00u00l0f00r00000000000kf00NI0N20d00700K0X0xC0r00100FW00rJ00000w0000z00z00zM000ye00T0j001000000000w00000000000z0zUz00000000000K00000000000zzM00000000000z',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 92.09936851213365, width: 0.09302966516377137, beaten: 0.6460554667861036,
          classes: [
            { key: 'straight', share: 0.00824225239575237, beaten: 0 },
            { key: 'set', share: 0.007134777158770289, beaten: 0 },
            { key: 'two-pair', share: 0.03282410251962255, beaten: 0 },
            { key: 'top-pair', share: 0.30574340113975124, beaten: 0 },
            { key: 'middle-pair', share: 0.4250744741897855, beaten: 1 },
            { key: 'weak-pair', share: 0.21232522765604128, beaten: 1 },
            { key: 'ace-high', share: 0.008242722516209118, beaten: 1 },
            { key: 'nothing', share: 0.00041304242406768393, beaten: 1 },
          ],
          grid:
            '000021Q00P7K9000CLK0fn4a0g000000q0090O01X0000m0090O02i0000a00B0L01b0000N00G0e0i0TYgP01qJp020H0000I4030Q000000020801N0400000000B0301000000000410V0000000000023000000000003',
        },
      ],
    },
  },
  {
    id: 'blocker-bluff',
    title: 'A small pair turned into a big river bluff',
    facts: {
      index: 3, event: 18, chosen: 4, street: 3, board: [46, 26, 4, 13, 30], hole: [51, 14], position: 'BTN',
      spot: 'checked-to', bb: 100, pot: 2370, toCall: 0, stack: 8840, effective: 8840, invested: 1160,
      spr: 3.729957805907173, opponents: 1, behind: 0, inPosition: true, initiative: true, betFaced: 0, bettor: -1,
      tier: 'solver', equity: 0.07773912698030472, rangeEquity: 0.5487889051437378, rank: 0.7971401631738346,
      offPolicy: false,
      nuts: { hero: 0.2053343048747266, villain: 0.12779590488081677 }, blockers: { value: 0.10678348159268647, bluffs: 0.023683015815986974 },
      next: null,
      options: [
        { action: { kind: 'check', to: 0 }, freq: 0.0002224372437922284, ev: 184.24172973632812, noise: 0.022580934688448906, rangeFreq: 0.5975687503814697, response: null, allIn: false },
        { action: { kind: 'bet', to: 780 }, freq: 0.000012077325663994998, ev: 223.22305297851562, noise: 0.030135484412312508, rangeFreq: 0.011751685291528702, response: { fold: 0.26282674074172974, raise: 0.1196565106511116, equityWhenCalled: 0.04967845603823662, equityWhenFolded: 0.15644311904907227 }, allIn: false },
        { action: { kind: 'bet', to: 1560 }, freq: 0.0000310647847072687, ev: 214.11058044433594, noise: 0.02793099917471409, rangeFreq: 0.12792415916919708, response: { fold: 0.4189758896827698, raise: 0.07193095982074738, equityWhenCalled: 0.04951399192214012, equityWhenFolded: 0.1168808564543724 }, allIn: false },
        { action: { kind: 'bet', to: 2370 }, freq: 0.00007279133569682017, ev: 281.3212585449219, noise: 0.015477467328310013, rangeFreq: 0.10863414406776428, response: { fold: 0.5355767607688904, raise: 0.041772469878196716, equityWhenCalled: 0.038772162050008774, equityWhenFolded: 0.11152909696102142 }, allIn: false },
        { action: { kind: 'bet', to: 3560 }, freq: 0.9996616244316101, ev: 303.63623046875, noise: 0.014920983463525772, rangeFreq: 0.1541210412979126, response: { fold: 0.6443034410476685, raise: 0.014926552772521973, equityWhenCalled: 0.01775558851659298, equityWhenFolded: 0.11085377633571625 }, allIn: false },
      ],
      rangeGrid:
        'CD5220L334139D049A7Q00F0V00B04B74E644260920D92637400098D8A07260000686A906I0000O54200610I00020000100423001000000003300100000000H1A0000000000000000000000000400000000000000',
      strategyGrid: [
        'hz111zzWk1R00z0zzz0azz0zGzNvz0Kzz002000Nv0zYzz00A020RwPRzzz000050z0zwz00zz0000zSzzz00zzFt0fiz000zm000000Nz0000W00000090000000000000000000000100G0000000000000000000000000',
        '70E00000003050000000002010040000000000000001000000000001000210000000000000000000000000000000000000000000000000000000000000000000801000000000000000000000Q0000000000000000',
        'B060d00D3D8ZO000005P00w0i00002000AP1AZW0450A00EGPi2S030A000R30Q00090000z0000z00X000z000k00010000000BSMd0000000000000000000000000600000000000w00000000000000eB000000000000',
        '0080L00F5lDPG00000u0000000000A600PaPoPSG0G00000K082WG0730000606000q000z0000000000000z00000050000000bD030S000000060A10A00000000Y040U0000000001100000000000000J000000000000',
        '00Wy000060A0H0000000000000c00mY00P0X201M0f0G00lQQ9u1I0TL000XqzTuz0003000000000000000000060KB00000DyEKdJ0A00000T0tzpyFg00000000RziKU0000000000yFj0000000000zKV000000000000',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 84.61890266531952, width: 0.0854736390558783, beaten: 0.07773903538187084,
          classes: [
            { key: 'flush', share: 0.09535292512607178, beaten: 0 },
            { key: 'set', share: 0.0002654478534697834, beaten: 0 },
            { key: 'two-pair', share: 0.11768699687681182, beaten: 0 },
            { key: 'top-pair', share: 0.29534703812775676, beaten: 0 },
            { key: 'middle-pair', share: 0.00001911707568247738, beaten: 0 },
            { key: 'weak-pair', share: 0.4706446990565916, beaten: 0.12122788084646971 },
            { key: 'ace-high', share: 0.020683775883615762, beaten: 1 },
          ],
          grid:
            '000060M10l7AC000FKg0xyRy0x000040h2101210M0070b3305210c0000d3205E40n0000C000010f0QRiD01e6j010J0000H8006O000000020609I7B0000000010104000000000017Q00000000000H2000000000000',
        },
      ],
    },
  },
  {
    id: 'small-bet-with-a-set',
    title: 'A set bets a third of the pot on the river',
    facts: {
      index: 3, event: 18, chosen: 1, street: 3, board: [46, 25, 4, 15, 2], hole: [27, 24], position: 'BTN',
      spot: 'checked-to', bb: 100, pot: 2370, toCall: 0, stack: 8840, effective: 8840, invested: 1160,
      spr: 3.729957805907173, opponents: 1, behind: 0, inPosition: true, initiative: true, betFaced: 0, bettor: -1,
      tier: 'solver', equity: 0.9771364331245422, rangeEquity: 0.4721873700618744, rank: 0.06062140081780558,
      offPolicy: false,
      nuts: { hero: 0.3632570566254889, villain: 0.06765748983638621 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'check', to: 0 }, freq: 1.5639633943465014e-7, ev: 2315.813232421875, noise: 0.6042273640632629, rangeFreq: 0.4574407935142517, response: null, allIn: false },
        { action: { kind: 'bet', to: 780 }, freq: 0.0000029872876439185347, ev: 3780.094482421875, noise: 0.7458177208900452, rangeFreq: 0.03723027557134628, response: { fold: 0.12291416525840759, raise: 0.16919486224651337, equityWhenCalled: 0.9739324450492859, equityWhenFolded: 1 }, allIn: false },
        { action: { kind: 'bet', to: 1560 }, freq: 0.0000048501678975299, ev: 3834.82861328125, noise: 0.45470473170280457, rangeFreq: 0.021314486861228943, response: { fold: 0.37469789385795593, raise: 0.12977248430252075, equityWhenCalled: 0.9634360671043396, equityWhenFolded: 1 }, allIn: false },
        { action: { kind: 'bet', to: 2370 }, freq: 0.000009452924132347107, ev: 3881.9296875, noise: 0.4637083411216736, rangeFreq: 0.11056654900312424, response: { fold: 0.4399145245552063, raise: 0.09678829461336136, equityWhenCalled: 0.9591785669326782, equityWhenFolded: 1 }, allIn: false },
        { action: { kind: 'bet', to: 3560 }, freq: 0.9999825954437256, ev: 4024.688232421875, noise: 0.47531211376190186, rangeFreq: 0.3734476566314697, response: { fold: 0.5123304724693298, raise: 0.06765510886907578, equityWhenCalled: 0.953116774559021, equityWhenFolded: 1 }, allIn: false },
      ],
      rangeGrid:
        '6B0001O32080CB0F7B2F0351G00D0A85720040309764715206000A726A010000011589G0430000M25100300000030000000102004000000000800100000000N070100000000000000000000000000000000000000',
      strategyGrid: [
        '0000DnzeNz0zk00000001A0B00000zyzzSHyEzzz0zzPZz01z6z0b0wGzKz00z0z0n0zT6zz03z0z0z0zzzz0zz0z00L10000zz0z0z0Z90000z0z00z0z0000000000000000000000zz0z000000000000f000000000000',
        '00000000000000p00Qs4ypGo5P000000000000000000000000000Q000000000000t0000000000003000000000000y000000000000q000000000000000000000000000000000000000000000000000000000000000',
        '0000j000200000A00D7300804500000000000000000100000000LC1203005040016004000000000600000000000100000001010010000000000000000000001000000000000000000000000000000000000000000',
        '01001C03A0000401VL0M00O0RM00000000B0C000g007H02400001N16060000000B00HC000205000P00000000000700002000000040000000000000000000008000000000000000000000000000000000000000000',
        'zy00200HQ0z0Fv0yU00X00C0O80z00000XW0Z000J00S90xt0s0z201b0X0zu0v00000Ee00zu0u000Q0000z00z00zW0000x00y0y00L000000000z00000000000p0zUz00000000000K00000000000zzK000000000000',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 71.78024861218864, width: 0.07250530162847338, beaten: 0.9771364863841572,
          classes: [
            { key: 'straight', share: 0.0228635136158428, beaten: 0 },
            { key: 'set', share: 0.014696619775790218, beaten: 1 },
            { key: 'two-pair', share: 0.046451182263781456, beaten: 1 },
            { key: 'top-pair', share: 0.40241180799558457, beaten: 1 },
            { key: 'middle-pair', share: 0.21226993890064066, beaten: 1 },
            { key: 'weak-pair', share: 0.29162082663539657, beaten: 1 },
            { key: 'ace-high', share: 0.009565671886418164, beaten: 1 },
            { key: 'nothing', share: 0.0001204389265455423, beaten: 1 },
          ],
          grid:
            '000011n00EAX6000CKS0ql7r0j000000p0080T02Q0000x0090c01f0000b0060Y00e0000L0020U0q0TYmN02Ypx000I0000K5010D000000010100C0C00000000L0105000000000111h0000000000014000000000000',
        },
      ],
    },
  },
  {
    id: 'river-all-in',
    title: 'Top pair calls an all-in raise on the river',
    facts: {
      index: 4, event: 20, chosen: 1, street: 3, board: [47, 24, 13, 7, 2], hole: [51, 45], position: 'BTN',
      spot: 'vs-raise', bb: 100, pot: 12770, toCall: 7280, stack: 7280, effective: 7280, invested: 2720,
      spr: 3.729957805907173, opponents: 1, behind: 0, inPosition: true, initiative: true,
      betFaced: 1.326047358834244, bettor: 2, tier: 'solver', equity: 0.39936700463294983,
      rangeEquity: 0.29094696044921875, rank: 0.11413158119767107, offPolicy: false,
      nuts: { hero: 0.00021161635691187235, villain: 0.6642429168857099 }, blockers: { value: 0.012259752293943271, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 1560 }, freq: 0.00007667842146474868, ev: 0, noise: 0.0034361970610916615, rangeFreq: 0.6833050847053528, response: null, allIn: false },
        { action: { kind: 'call', to: 8840 }, freq: 0.9999233484268188, ev: 727.3095703125, noise: 0.0034361970610916615, rangeFreq: 0.31669506430625916, response: null, allIn: true },
      ],
      rangeGrid:
        '00000000000001014D200050A0000000010000005002000000000D0104020000002005001000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
      strategyGrid: [
        'q1yzzvzzzz0zzE00Zgz0yy0n00s00zzzzzzzzzzvLzuzzzzzzzslvkzzzzzzzzyKbxyzzzzzzzz0f0z0zzzz0zz7z00zy00yzzUzzzK0zy0000z0zz0KKz000000fl0XR0000000000lmfKi000000009000Y000000000000',
        '9y00000000z00lzzQJ0z11zCzz0z000000000000e000000000000F0000000000001000000000000z0000z00s0zz01000000000000100000000z00000000000z0Yzy000000000000000000000H0zU000000000000o',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 8.022527685472227, width: 0.008103563318658814, beaten: 0.3993670263250004,
          classes: [
            { key: 'straight', share: 0.26193348952751677, beaten: 0 },
            { key: 'set', share: 0.030854190671714687, beaten: 0 },
            { key: 'two-pair', share: 0.30784529347576817, beaten: 0 },
            { key: 'top-pair', share: 0.07454504182844392, beaten: 1 },
            { key: 'middle-pair', share: 0.039191858452843197, beaten: 1 },
            { key: 'weak-pair', share: 0.2848007776266643, beaten: 1 },
            { key: 'ace-high', share: 0.00016580287611184797, beaten: 1 },
            { key: 'nothing', share: 0.0006635455409371426, beaten: 1 },
          ],
          grid:
            '000000000I86000030000102TQ000000000302004000020040000000000000000000000000000000010000000110000000000000000000000001070000000000R4B00000000000000000000000500000000000000',
        },
      ],
    },
  },
  {
    id: 'heads-up-fold',
    title: 'King-six offsuit folded on the button heads-up',
    facts: {
      index: 0, event: 2, chosen: 0, street: 0, board: [], hole: [44, 17], position: 'BTN', spot: 'open', bb: 100,
      pot: 150, toCall: 50, stack: 9950, effective: 9950, invested: 50, spr: 0, opponents: 1, behind: 1,
      inPosition: true, initiative: false, betFaced: 0, bettor: -1, tier: 'multiway', equity: 0.5422331094741821,
      rangeEquity: 0.4999999403953552, rank: 0.3333333333333333, offPolicy: false,
      nuts: { hero: 0.00904977375565611, villain: 0.00904977375565611 }, blockers: { value: 0.0073643410852713975, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 50 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.1085972860455513, response: null, allIn: false },
        { action: { kind: 'call', to: 100 }, freq: 0.019607843831181526, ev: 36, noise: 3, rangeFreq: 0.29728206992149353, response: null, allIn: false },
        { action: { kind: 'raise', to: 250 }, freq: 0.9803921580314636, ev: 31, noise: 3, rangeFreq: 0.5941206216812134, response: { fold: 0.35288044810295105, raise: 0.19870364665985107, equityWhenCalled: 0.48515230417251587, equityWhenFolded: 0.6469090580940247 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000zzzz00000000zzzzzzzz0',
        '200000003yVzz2300000001021004000xzT0wzz00X1000zz01K00wtT000yz00000zzzc0002y000mX10vz000z000020000zB00y000100000Fw000011Qyzz400y00010t9zzzz00z0012zzz000000z002zz00000000z',
        'xzzzzzzzw1U00xwzzzzzzzyzxyzzvzzz20Wz300zzSyzzz00zyfzz36Wzzz10zzzzz000Nzzzx1zzzDSyz40zzz0zzzzxzzzz0ozz1zzzyzzzzzk3zzzzyyZ100vzz1zzzyz6q0000zz0zzyx0000000zz0zzx00000000000',
      ],
      villains: [
        {
          seat: 1, position: 'BB', name: 'Kit', combos: 1225, width: 1, beaten: 0.5422331094741821,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
      ],
    },
  },
  {
    id: 'heads-up-check-raise',
    title: 'Two pair only calls on a wet flop heads-up',
    facts: {
      index: 2, event: 7, chosen: 1, street: 1, board: [34, 30, 12], hole: [35, 31], position: 'BB', spot: 'vs-bet',
      bb: 100, pot: 880, toCall: 380, stack: 9750, effective: 9750, invested: 250, spr: 19.5, opponents: 1,
      behind: 0, inPosition: false, initiative: false, betFaced: 0.76, bettor: 1, tier: 'solver',
      equity: 0.791175127029419, rangeEquity: 0.4399811029434204, rank: 0.009104258990704764, offPolicy: false,
      nuts: { hero: 0.008033254419036875, villain: 0.20161791225319411 }, blockers: { value: 0.26085298248900934, bluffs: 0 },
      next: { outs: 0, hit: 0, danger: 0.08121275337689954, volatility: 0.5957446808510638 },
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 0.0000030131579933367902, ev: 0, noise: 15.469276428222656, rangeFreq: 0.49626296758651733, response: null, allIn: false },
        { action: { kind: 'call', to: 380 }, freq: 0.0000030587834771722555, ev: 899.436279296875, noise: 13.427717208862305, rangeFreq: 0.42780110239982605, response: null, allIn: false },
        { action: { kind: 'raise', to: 1140 }, freq: 0.9999939203262329, ev: 1169.8345947265625, noise: 13.80549144744873, rangeFreq: 0.07593642175197601, response: { fold: 0.44992518424987793, raise: 0, equityWhenCalled: 0.7215956449508667, equityWhenFolded: 0.8762428164482117 }, allIn: false },
      ],
      rangeGrid:
        '000000utpqUca00000feilosnl00000AFQkjkVe0lA00AM8lskbhAd5600PMN2S00JvFl400hYf000smSIbtO01tuq3stG7Khqj00wv0wxQ00aSDu0mv0fy00000E0y000xR00000000z0ul0000000000y0Y00000000000y',
      strategyGrid: [
        '001200TWc0VPY100000qtw0prt1000006wx0prt20000002x0utx00000000000000000000000100Vy400011v0nopeyz3001Fj0mmkozzz00zzr3lmm0000000020C35Uzzz000zzFzknWxz0000003zvkmw0000000000y',
        '0kji0zIIIcMMNy0kk0z762nA76yz0d9zo32sA76wzp0qzEd2k552003q00vzz0zzzzzzz00zzz0yzzU1vczzyN2mBA9L10MzzZk1iDDFB000zz008iECDyzzz00zzx0hdlV000z0000O06CS20000000e00BB300000000001',
        'zFFFz0EB6N8E50zFFz0201B01000zMq05006010109z90lK0F000zzw9zz400z0000000zz000z000100N000b2D111000a00P0GG000000000000E01110000z000z6J9000000000M090100000000H0442000000000000',
      ],
      villains: [
        {
          seat: 1, position: 'BTN', name: 'Kit', combos: 225.2318653483253, width: 0.20835510207985689, beaten: 0.9849305808530326,
          classes: [
            { key: 'set', share: 0.008991616697105749, beaten: 0 },
            { key: 'two-pair', share: 0.016693172517857808, beaten: 0.6359108825263892 },
            { key: 'overpair', share: 0.09680767180632908, beaten: 1 },
            { key: 'top-pair', share: 0.13727203610318023, beaten: 1 },
            { key: 'middle-pair', share: 0.04130132180999393, beaten: 1 },
            { key: 'weak-pair', share: 0.014014898137187835, beaten: 1 },
            { key: 'flush-draw', share: 0.12377040482267684, beaten: 1 },
            { key: 'straight-draw', share: 0.07073890990616949, beaten: 1 },
            { key: 'ace-high', share: 0.0035888712547507205, beaten: 1 },
            { key: 'nothing', share: 0.48682109694474834, beaten: 1 },
          ],
          grid:
            'm343zy6FE07000wiHbiGIFJIIL0fvweW10CB10003Qyb3Y00AgVmd23Gyyv10yxxxl000Nz100100002cM300oh0PXS0Flyu000Q10ME0AVsy0nJ00EEC00000000011970G3Z0000200GF0K0000000020B2T00000000000',
        },
      ],
    },
  },
];

export const PACKED_HANDS: Readonly<Record<'missedValue' | 'badBeat', PackedHand>> = {
  missedValue: {
    config: {
      id: 'sample-missed-value', number: 1, sb: 50, bb: 100, chip: 10, runout: [42, 24, 13, 7, 0], button: 0,
      seats: [
        { id: 'hero', name: 'You', stack: 10000, hole: [51, 41] },
        { id: 'bot-1', name: 'Kit', stack: 10000, hole: [11, 22] },
        { id: 'bot-2', name: 'Mara', stack: 10000, hole: [47, 43] },
        { id: 'bot-3', name: 'Theo', stack: 10000, hole: [33, 44] },
        { id: 'bot-4', name: 'Ada', stack: 10000, hole: [2, 35] },
        { id: 'bot-5', name: 'Nils', stack: 10000, hole: [46, 4] },
      ],
    },
    actions: [
      { kind: 'fold', to: 0 },
      { kind: 'fold', to: 0 },
      { kind: 'fold', to: 0 },
      { kind: 'raise', to: 250 },
      { kind: 'fold', to: 50 },
      { kind: 'call', to: 250 },
      { kind: 'check', to: 0 },
      { kind: 'bet', to: 180 },
      { kind: 'call', to: 180 },
      { kind: 'check', to: 0 },
      { kind: 'bet', to: 730 },
      { kind: 'call', to: 730 },
      { kind: 'check', to: 0 },
      { kind: 'check', to: 0 },
    ],
    luck: [
      { street: 0, board: [], vsRange: 0.6463, vsCards: 0.7149, pot: 150 },
      { street: 1, board: [42, 24, 13], vsRange: 0.8486, vsCards: 0.8727, pot: 550 },
      { street: 2, board: [42, 24, 13, 7], vsRange: 0.9054, vsCards: 0.9318, pot: 910 },
      { street: 3, board: [42, 24, 13, 7, 0], vsRange: 0.9437, vsCards: 1, pot: 2370 },
    ],
    allInEv: null,
    decisions: [
      {
        index: 0, event: 5, chosen: 1, street: 0, board: [], hole: [51, 41], position: 'BTN', spot: 'open', bb: 100,
        pot: 150, toCall: 100, stack: 10000, effective: 10000, invested: 0, spr: 0, opponents: 2, behind: 2,
        inPosition: true, initiative: false, betFaced: 0, bettor: -1, tier: 'multiway', equity: 0.46842271089553833,
        rangeEquity: 0.33311110734939575, rank: 0.06033182503770739, offPolicy: false,
        nuts: { hero: 0, villain: 0 }, blockers: { value: 0, bluffs: 0 },
        next: null,
        options: [
          { action: { kind: 'fold', to: 0 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.5506166219711304, response: null, allIn: false },
          { action: { kind: 'raise', to: 250 }, freq: 1, ev: 128, noise: 3, rangeFreq: 0.44938334822654724, response: { fold: 0.40938493609428406, raise: 0.23967626690864563, equityWhenCalled: 0.6045206189155579, equityWhenFolded: 0.6630319952964783 }, allIn: false },
        ],
        rangeGrid:
          'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        strategyGrid: [
          '00000000000000000000000000000000000000100000000001Hy0000000002tyz0000000001zzz0nJ1010000zzz0zzzzsk0007zz0zzzzzzz000zz0zzzzzzzz006zwzzzzzzzzz0zzyzzzzzzzzzz0zzzzzzzzzzzzz0',
          'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzyzzzzzzzzzzyi1zzzzzzzzzx610zzzzzzzzzy000zCgyzyzzzz000z00007Fzzzs00z0000000zzz00z00000000zzt03000000000z0010000000000z0000000000000z',
        ],
        villains: [
          {
            seat: 1, position: 'SB', name: 'Kit', combos: 1225, width: 1, beaten: 0.6443185806274414,
            classes: [],
            grid:
              'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
          },
          {
            seat: 2, position: 'BB', name: 'Mara', combos: 1225, width: 1, beaten: 0.6443185806274414,
            classes: [],
            grid:
              'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
          },
        ],
      },
      {
        index: 1, event: 10, chosen: 1, street: 1, board: [42, 24, 13], hole: [51, 41], position: 'BTN',
        spot: 'checked-to', bb: 100, pot: 550, toCall: 0, stack: 9750, effective: 9750, invested: 250,
        spr: 17.727272727272727, opponents: 1, behind: 0, inPosition: true, initiative: true, betFaced: 0,
        bettor: -1, tier: 'solver', equity: 0.8531395792961121, rangeEquity: 0.5819637775421143,
        rank: 0.07077832056810228, offPolicy: false,
        nuts: { hero: 0.19566528014548748, villain: 0.024688795187932874 }, blockers: { value: 0.19314325374594365, bluffs: 0 },
        next: { outs: 0, hit: 0, danger: 0.04899491587973178, volatility: 0.2765957446808511 },
        options: [
          { action: { kind: 'check', to: 0 }, freq: 0.00009917431452777237, ev: 722.8433227539062, noise: 7.5063252449035645, rangeFreq: 0.14981292188167572, response: null, allIn: false },
          { action: { kind: 'bet', to: 180 }, freq: 0.84633868932724, ev: 758.2760009765625, noise: 6.618591785430908, rangeFreq: 0.5613317489624023, response: { fold: 0.4442097544670105, raise: 0.11813151836395264, equityWhenCalled: 0.8036364912986755, equityWhenFolded: 0.9150768518447876 }, allIn: false },
          { action: { kind: 'bet', to: 410 }, freq: 0.15356208384037018, ev: 753.8072509765625, noise: 6.4308366775512695, rangeFreq: 0.28884875774383545, response: { fold: 0.5810632705688477, raise: 0.06866049766540527, equityWhenCalled: 0.7787551879882812, equityWhenFolded: 0.9067692160606384 }, allIn: false },
        ],
        rangeGrid:
          'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzyzzzzzzzzzzyi1zzzzzzzzzx610zzzzzzzzzy000zCgyzyzzzz000z00007Fzzzs00z0000000zzz00z00000000zzt03000000000z0010000000000z0000000000000z',
        strategyGrid: [
          '0H0RV303C1844Z0072000202210000010350524E20P424D983A7N03Fg0HHMM445305803N00a020A00Iej0B30610000240UT061A7I1000080Q71CS7000000OI01015000000003B4F200000000302U3000000000000',
          'wgbWILZGAk9GDPWYLSNrcRcLNTgn08GpiZfoRKDkWPVgYsdejiflQkXdCYhdYUqqspwsTkQbgK9wwyappfLGNjveflmju0ttgOUPmZnqMp0000lGTrAiPU000000Pe2idgI00000000VdkVo00000000L0mSX00000000000V',
          '32O2DbQgdEifj1TRXVb8MWMcaVJCzrj9HMFBUdi1Ra5GP39C7EA8CEP77R1559542732OFW1JfG221FAA200c51LFDCG5042I71a7P22LA00006j51o57O000000D3xFLHc00000000RCCF900000000a0B3Q00000000000U',
        ],
        villains: [
          {
            seat: 2, position: 'BB', name: 'Mara', combos: 409.6193646034226, width: 0.37892633173304585, beaten: 0.976152359845572,
            classes: [
              { key: 'set', share: 0.008911338059646131, beaten: 0 },
              { key: 'two-pair', share: 0.014936302094781884, beaten: 0 },
              { key: 'top-pair', share: 0.06391992966076691, beaten: 1 },
              { key: 'middle-pair', share: 0.124491816944474, beaten: 1 },
              { key: 'weak-pair', share: 0.13356232345322547, beaten: 1 },
              { key: 'straight-draw', share: 0.0017511094424862068, beaten: 1 },
              { key: 'ace-high', share: 0.19972903686062637, beaten: 1 },
              { key: 'nothing', share: 0.452698143483993, beaten: 1 },
            ],
            grid:
              '0000dxvvrauyy000shomnumxxw000ObeuvykvxwRmX0djyyyyyzyovti0AluyyyyyvymsZ0OYovVxpyiQdqQH2rmx22yJ003aMx0ovy1y0000023x1sxyn00000000v0nww000000000x8zx0000000000zvt00000000000u',
          },
        ],
      },
      {
        index: 2, event: 14, chosen: 2, street: 2, board: [42, 24, 13, 7], hole: [51, 41], position: 'BTN',
        spot: 'checked-to', bb: 100, pot: 910, toCall: 0, stack: 9570, effective: 9570, invested: 430,
        spr: 10.516483516483516, opponents: 1, behind: 0, inPosition: true, initiative: true, betFaced: 0,
        bettor: -1, tier: 'solver', equity: 0.9077697992324829, rangeEquity: 0.4839710593223572,
        rank: 0.04174184674807187, offPolicy: false,
        nuts: { hero: 0.22758088413508246, villain: 0.07315543758881746 }, blockers: { value: 0.23430681142095133, bluffs: 0 },
        next: { outs: 0, hit: 0, danger: 0.0772069011601125, volatility: 0.2826086956521739 },
        options: [
          { action: { kind: 'check', to: 0 }, freq: 0.006360065191984177, ev: 1396.946533203125, noise: 8.449177742004395, rangeFreq: 0.491573303937912, response: null, allIn: false },
          { action: { kind: 'bet', to: 360 }, freq: 0.027228156104683876, ev: 1409.028564453125, noise: 7.12031364440918, rangeFreq: 0.06268131732940674, response: { fold: 0.24542038142681122, raise: 0.07979273051023483, equityWhenCalled: 0.8948391675949097, equityWhenFolded: 0.9475265741348267 }, allIn: false },
          { action: { kind: 'bet', to: 730 }, freq: 0.27420181035995483, ev: 1412.779052734375, noise: 10.21562671661377, rangeFreq: 0.12543460726737976, response: { fold: 0.47067007422447205, raise: 0.03190755471587181, equityWhenCalled: 0.8796280026435852, equityWhenFolded: 0.9394188523292542 }, allIn: false },
          { action: { kind: 'bet', to: 1270 }, freq: 0.6922099590301514, ev: 1415.85205078125, noise: 9.770954132080078, rangeFreq: 0.3203110694885254, response: { fold: 0.6069694757461548, raise: 0.002414644928649068, equityWhenCalled: 0.869829535484314, equityWhenFolded: 0.9323371648788452 }, allIn: false },
        ],
        rangeGrid:
          'wgbWILZGAk99DPWYLSNrcRcLHTgn08GpiZfoRHDkWPVgYsdejhR1QkXdCYhdYT510pwsTkQbgK8000aAZeLGNjve000j000056UPmV00M0000000TrA00U000000002iZ01000000000d0010000000000k0000000000000V',
        strategyGrid: [
          '1y9zxiJaMp8x0y06OCEEBHwEyI8200KM0OP0s0wyP0vAHktcybyWxCCAJHekeyVyQlHJHD3reIynK0HG0lht0ou0O0peE0tjdtt0yEy0b00000t0xyAyTn000000zy0y0yA00000000yzy0x000000000000000000000000z',
          '30B00192440100220282EJ3417A300266B1132200034282D12110225I0J68121317620474002008357G57A5Ba1A1E0284550011020000060212107000000011001000000000001010000000000100000000000000',
          '30I003E3D3000007B9MaF90A08I90JQK67AE2S00BK0898370A0D08K84C14405063KJACJ1550400DX771150010101D034600207004000000000D023000000001000000000000000000000000000E00000000000000',
          's0N02CJLN3q1z0xkQcH8LG1X0TPl0gECmIPk2V10Of0dX0040D0F1dRcLW0590N0QBGIWaZ0Cb0600NAo000o10n0y0JL005D10x0e00H000000000a0F200000000y1y0p000000001000100000000H0l05000000000000',
        ],
        villains: [
          {
            seat: 2, position: 'BB', name: 'Mara', combos: 171.1066574991827, width: 0.16532044202819585, beaten: 0.980300553463665,
            classes: [
              { key: 'set', share: 0.007695452716229727, beaten: 0 },
              { key: 'two-pair', share: 0.012003993820105313, beaten: 0 },
              { key: 'top-pair', share: 0.09952583233601499, beaten: 1 },
              { key: 'middle-pair', share: 0.2753449734674192, beaten: 1 },
              { key: 'weak-pair', share: 0.21272093644266118, beaten: 1 },
              { key: 'straight-draw', share: 0.005721961103485124, beaten: 1 },
              { key: 'ace-high', share: 0.1297010498320572, beaten: 1 },
              { key: 'nothing', share: 0.25728580028202724, beaten: 1 },
            ],
            grid:
              '0000auRiZPHOQ000ZLGbBGi4230005KX0ca0gtnN9I0Hbx31w000WHdW06k21u000G0gkO0OAEt000tg0cqQ01m0t2271000FLx0li1010000020w1F01i0000000000Xm0000000000B0000000000000R0000000000000C',
          },
        ],
      },
      {
        index: 3, event: 18, chosen: 0, street: 3, board: [42, 24, 13, 7, 0], hole: [51, 41], position: 'BTN',
        spot: 'checked-to', bb: 100, pot: 2370, toCall: 0, stack: 8840, effective: 8840, invested: 1160,
        spr: 3.729957805907173, opponents: 1, behind: 0, inPosition: true, initiative: true, betFaced: 0, bettor: -1,
        tier: 'solver', equity: 0.9450912475585938, rangeEquity: 0.42903369665145874, rank: 0.08754270097982193,
        offPolicy: false,
        nuts: { hero: 0.3598901830677354, villain: 0.15556851755953124 }, blockers: { value: 0.2052912249118004, bluffs: 0 },
        next: null,
        options: [
          { action: { kind: 'check', to: 0 }, freq: 1.554556092742132e-7, ev: 2239.8662109375, noise: 0.029201731085777283, rangeFreq: 0.46953991055488586, response: null, allIn: false },
          { action: { kind: 'bet', to: 780 }, freq: 0.007214497309178114, ev: 2924.0634765625, noise: 0.03547349199652672, rangeFreq: 0.0032592355273663998, response: { fold: 0.2702272832393646, raise: 0.15600349009037018, equityWhenCalled: 0.9247592091560364, equityWhenFolded: 1 }, allIn: false },
          { action: { kind: 'bet', to: 1560 }, freq: 0.33387574553489685, ev: 2928.423828125, noise: 0.03936344012618065, rangeFreq: 0.18504509329795837, response: { fold: 0.4318508803844452, raise: 0.10384798049926758, equityWhenCalled: 0.9033551216125488, equityWhenFolded: 1 }, allIn: false },
          { action: { kind: 'bet', to: 2370 }, freq: 0.06787242740392685, ev: 2927.2890625, noise: 0.02898348867893219, rangeFreq: 0.13866378366947174, response: { fold: 0.5486701130867004, raise: 0.08662957698106766, equityWhenCalled: 0.8783403038978577, equityWhenFolded: 1 }, allIn: false },
          { action: { kind: 'bet', to: 3560 }, freq: 0.5910371541976929, ev: 2929.45556640625, noise: 0.03208521753549576, rangeFreq: 0.20349149405956268, response: { fold: 0.6497942805290222, raise: 0.06879245489835739, equityWhenCalled: 0.8432102799415588, equityWhenFolded: 1 }, allIn: false },
        ],
        rangeGrid:
          '30B0018122000004449V940405C7027H447B180068055725070006B51713200002JH49814200008545002001000100000001030020000000002002000000000000000000000000000000000000A00000000000000',
        strategyGrid: [
          '0000f0zr1z000000zzlzzzzjyJ00000000000000z0zyMzzvz10LOz0uz0zj6y0006p0M0zxF08000zz0zzx0zz0z00az0004zzTzFu0X00000z0xH000z000000tW0G00000000000J00000000000000000000000000000',
          '0000000000000000000000000000000000B0z000000000000000000000000000000000000000000010000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
          '00900X01I001100V0070000D00BE000z2zo80pR00000900407000000090050200S6xC702ZyV030009002000000040000q00W0S30C00000002F0n00000000090S00000000000B10000000000000000000000000000',
          '00G0JH06100cj0090030000319D80Mz0A00C0AX00C0050000502a0z30P0160Ca0L127R0000001000H0000000000E00000000021090000000002200000000000100000000000200000000000000600000000000000',
          'z0Z01A00f0xMC0zL004000000Xbc0d00n00f00100n00P0000l0c10030Q0Gi0lO0620JQ00B1M0H000Z000z00z0zz7000050000H00700000000Tx5000000006J0Fzz000000000Ty0000000000000t0000000000000z',
        ],
        villains: [
          {
            seat: 2, position: 'BB', name: 'Mara', combos: 83.20311916167412, width: 0.08404355470876174, beaten: 0.9450913226433919,
            classes: [
              { key: 'straight', share: 0.011261651242816448, beaten: 0 },
              { key: 'set', share: 0.000564290632523908, beaten: 0 },
              { key: 'two-pair', share: 0.04308273548126769, beaten: 0 },
              { key: 'top-pair', share: 0.17779429568900582, beaten: 1 },
              { key: 'middle-pair', share: 0.513091480793482, beaten: 1 },
              { key: 'weak-pair', share: 0.24241816729903115, beaten: 1 },
              { key: 'ace-high', share: 0.005346196548653385, beaten: 1 },
              { key: 'nothing', share: 0.006441182313219566, beaten: 1 },
            ],
            grid:
              '000010Q00KANL000000a00d0200004KW0ca0fer00H010x00r00020b100b00Y00000e000D01P000sf0chG01j0n11000001KQ0i0100000002041700e0000000000Ld000000000010000000000000100000000000000',
          },
        ],
      },
    ],
  },
  badBeat: {
    config: {
      id: 'sample-bad-beat', number: 1, sb: 50, bb: 100, chip: 10, runout: [38, 20, 1, 12, 47], button: 2,
      seats: [
        { id: 'hero', name: 'You', stack: 10000, hole: [49, 51] },
        { id: 'bot-1', name: 'Kit', stack: 10000, hole: [0, 11] },
        { id: 'bot-2', name: 'Mara', stack: 10000, hole: [44, 46] },
        { id: 'bot-3', name: 'Theo', stack: 10000, hole: [22, 33] },
        { id: 'bot-4', name: 'Ada', stack: 10000, hole: [2, 13] },
        { id: 'bot-5', name: 'Nils', stack: 10000, hole: [24, 35] },
      ],
    },
    actions: [
      { kind: 'fold', to: 0 },
      { kind: 'raise', to: 250 },
      { kind: 'fold', to: 0 },
      { kind: 'raise', to: 850 },
      { kind: 'fold', to: 50 },
      { kind: 'fold', to: 100 },
      { kind: 'raise', to: 2210 },
      { kind: 'call', to: 2210 },
      { kind: 'bet', to: 1510 },
      { kind: 'raise', to: 7790 },
      { kind: 'call', to: 7790 },
    ],
    luck: [
      { street: 0, board: [], vsRange: 0.8339, vsCards: 0.8126, pot: 150 },
      { street: 1, board: [38, 20, 1], vsRange: 0.8922, vsCards: 0.9162, pot: 4570 },
      { street: 2, board: [38, 20, 1, 12], vsRange: 0.9565, vsCards: 0.9545, pot: 20150 },
      { street: 3, board: [38, 20, 1, 12, 47], vsRange: 0.9968, vsCards: 0, pot: 20150 },
    ],
    allInEv: { street: 1, equity: 0.9162, net: 8461 },
    decisions: [
      {
        index: 0, event: 3, chosen: 1, street: 0, board: [], hole: [49, 51], position: 'HJ', spot: 'open', bb: 100,
        pot: 150, toCall: 100, stack: 10000, effective: 10000, invested: 0, spr: 0, opponents: 4, behind: 4,
        inPosition: false, initiative: false, betFaced: 0, bettor: -1, tier: 'multiway', equity: 0.5677711963653564,
        rangeEquity: 0.19958335161209106, rank: 0, offPolicy: false,
        nuts: { hero: 0, villain: 0 }, blockers: { value: 0, bluffs: 0 },
        next: null,
        options: [
          { action: { kind: 'fold', to: 0 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.7762990593910217, response: null, allIn: false },
          { action: { kind: 'raise', to: 250 }, freq: 1, ev: 960.9999389648438, noise: 3, rangeFreq: 0.22370095551013947, response: { fold: 0.4746110737323761, raise: 0.23271916806697845, equityWhenCalled: 0.8369665145874023, equityWhenFolded: 0.8548104166984558 }, allIn: false },
        ],
        rangeGrid:
          'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        strategyGrid: [
          '000000000000000000000yzzzz0000000zzzzzz0000000yzzzzz0C0X000vzzzzzzzzzz03Ezzzzzzzzzzz00yzzzzzzzzzzz08zzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzzZzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
          'zzzzzzzzzzzzzzzzzzzzz10000zzzzzzz000000zzzzzzz100000znzSzzz40000000000zwl00000000000zz100000000000zr000000000000z0000000000000z0000000000000Q0000000000000000000000000000',
        ],
        villains: [
          {
            seat: 1, position: 'CO', name: 'Kit', combos: 1225, width: 1, beaten: 0.8520362973213196,
            classes: [],
            grid:
              'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
          },
          {
            seat: 2, position: 'BTN', name: 'Mara', combos: 1225, width: 1, beaten: 0.8520362973213196,
            classes: [],
            grid:
              'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
          },
          {
            seat: 3, position: 'SB', name: 'Theo', combos: 1225, width: 1, beaten: 0.8520362973213196,
            classes: [],
            grid:
              'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
          },
          {
            seat: 4, position: 'BB', name: 'Ada', combos: 1225, width: 1, beaten: 0.8520362973213196,
            classes: [],
            grid:
              'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
          },
        ],
      },
      {
        index: 1, event: 8, chosen: 2, street: 0, board: [], hole: [49, 51], position: 'HJ', spot: 'vs-3bet',
        bb: 100, pot: 1250, toCall: 600, stack: 9750, effective: 9750, invested: 250, spr: 0, opponents: 1,
        behind: 0, inPosition: false, initiative: false, betFaced: 0.9230769230769231, bettor: 2, tier: 'multiway',
        equity: 0.8418771624565125, rangeEquity: 0.4488254487514496, rank: 0, offPolicy: false,
        nuts: { hero: 0.02022739289285453, villain: 0.05315083652484458 }, blockers: { value: 0.07955554575245749, bluffs: 0 },
        next: null,
        options: [
          { action: { kind: 'fold', to: 250 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.5542165040969849, response: null, allIn: false },
          { action: { kind: 'call', to: 850 }, freq: 0, ev: 2015, noise: 3, rangeFreq: 0.24613964557647705, response: null, allIn: false },
          { action: { kind: 'raise', to: 2210 }, freq: 1, ev: 2992.5, noise: 3, rangeFreq: 0.19964370131492615, response: { fold: 0.4988347589969635, raise: 0.20010441541671753, equityWhenCalled: 0.8401734232902527, equityWhenFolded: 0.843588650226593 }, allIn: false },
        ],
        rangeGrid:
          'zzzzzzzzzzzzzzzzzzzzz10000zzzzzzz000000zzzzzzz100000znzSzzz40000000000zwl00000000000zz100000000000zr000000000000z0000000000000z0000000000000Q0000000000000000000000000000',
        strategyGrid: [
          '00000iZrpVVCH00001qwxnrwux0z0H5zzzzzzzzwyz06jzzzzzzzzzzz0kYzzzzzzzzzzz0zxzzzzzzzzzzz0vwzzzzzzzzzzz0zzzzzzzzzzzzzdzzzzzzzzzzzzzzyzzzzzzzzzzzzzzzzzzzzzzzzzzwzzzzzzzzzzzzzz',
          '00zzzH0000000K0zc000000000G0wiu00000000000IoG00000000000sFR00000000000y0200000000000v4300000000000z0000000000000M00000000000000000000000000000000000000000300000000000000',
          'zz0000Q8AUUnifz0Ny932C8352j030000000000310h500000000000070000000000000100000000000004000000000000000000000000000000000000000000100000000000000000000000000000000000000000',
        ],
        villains: [
          {
            seat: 2, position: 'BTN', name: 'Mara', combos: 87.50980517081916, width: 0.0714365756496483, beaten: 0.8418771624565125,
            classes: [],
            grid:
              'zy0N22000812Ezq040x4200010unz00u00000008i0e5d0000000i0000E200000000000pQ800000000000sF100000000000CM1000000000005F0000000000004R10000000000030000000000000100000000000000',
          },
        ],
      },
      {
        index: 2, event: 11, chosen: 1, street: 1, board: [38, 20, 1], hole: [49, 51], position: 'HJ',
        spot: 'first-to-act', bb: 100, pot: 4570, toCall: 0, stack: 7790, effective: 7790, invested: 2210,
        spr: 1.7045951859956237, opponents: 1, behind: 1, inPosition: false, initiative: true, betFaced: 0,
        bettor: -1, tier: 'solver', equity: 0.891189694404602, rangeEquity: 0.47678065299987793,
        rank: 0.09237743429054257, offPolicy: false,
        nuts: { hero: 0.25446169235786587, villain: 0.03021467188058509 }, blockers: { value: 0.01947819913399962, bluffs: 0 },
        next: { outs: 0, hit: 0, danger: 0.03735554162172564, volatility: 0.2765957446808511 },
        options: [
          { action: { kind: 'check', to: 0 }, freq: 0.5011914372444153, ev: 8332.1357421875, noise: 59.40154266357422, rangeFreq: 0.8114333152770996, response: null, allIn: false },
          { action: { kind: 'bet', to: 1510 }, freq: 0.49166029691696167, ev: 8182.8662109375, noise: 59.87105178833008, rangeFreq: 0.18536755442619324, response: { fold: 0.13642561435699463, raise: 0.4029172658920288, equityWhenCalled: 0.8771786689758301, equityWhenFolded: 0.9798794388771057 }, allIn: false },
          { action: { kind: 'bet', to: 3430 }, freq: 0.002400220138952136, ev: 8108.453125, noise: 123.36945343017578, rangeFreq: 0.0018757979851216078, response: { fold: 0.277527779340744, raise: 0.6903600692749023, equityWhenCalled: 0.8633950352668762, equityWhenFolded: 0.9635459184646606 }, allIn: false },
          { action: { kind: 'bet', to: 7790 }, freq: 0.004748093895614147, ev: 8204.08203125, noise: 151.9228057861328, rangeFreq: 0.0013236484955996275, response: { fold: 0.27567312121391296, raise: 0, equityWhenCalled: 0.8627132773399353, equityWhenFolded: 0.9660109877586365 }, allIn: true },
        ],
        rangeGrid:
          'zz0000Q8AUUnhfz0Ny93200000j030000000000310h500000000000070000000000000100000000000004000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
        strategyGrid: [
          'Su0Ivyszzzyzzrs0fZj5yu0000q0S0000000000Uk0ze000000000000m0000000000000C0000000000000G0000000000000wz0000000000000000000000000000000000000000N0000000000000b00000000000000',
          'W50g417000100870KQGs15000090N0000000000TF00L000000000000D0000000000000n0000000000000i0000000000000300000000000000000000000000000000000000000c0000000000000O00000000000000',
          '0001000000000000000200000000200000000002000000000000000000000000000000000000000000001000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
          '0000000000000000000000000000800000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
        ],
        villains: [
          {
            seat: 2, position: 'BTN', name: 'Mara', combos: 24.97430242716655, width: 0.023102962467314105, beaten: 0.9619705953978068,
            classes: [
              { key: 'set', share: 0.03802940460219317, beaten: 0 },
              { key: 'overpair', share: 0.28193778727026625, beaten: 1 },
              { key: 'top-pair', share: 0.017457391231983196, beaten: 1 },
              { key: 'middle-pair', share: 0.4171669888734547, beaten: 1 },
              { key: 'weak-pair', share: 0.017693850644417298, beaten: 1 },
              { key: 'ace-high', share: 0.2277047248808025, beaten: 1 },
              { key: 'nothing', share: 0.000009852496882857513, beaten: 1 },
            ],
            grid:
              '000N2200000000B01000000000u0z0000000000000F000000000000000000000000000p0000000000000s000000000000041000000000000000000000000000000000000000030000000000000100000000000000',
          },
        ],
      },
      {
        index: 3, event: 13, chosen: 1, street: 1, board: [38, 20, 1], hole: [49, 51], position: 'HJ',
        spot: 'vs-raise', bb: 100, pot: 13870, toCall: 6280, stack: 6280, effective: 6280, invested: 3720,
        spr: 1.7045951859956237, opponents: 1, behind: 0, inPosition: false, initiative: true,
        betFaced: 0.8274044795783926, bettor: 2, tier: 'solver', equity: 0.9110895395278931,
        rangeEquity: 0.551400899887085, rank: 0.0011750264352974001, offPolicy: false,
        nuts: { hero: 0.3865978510035912, villain: 0.0003035164865806844 }, blockers: { value: 0, bluffs: 0.4272328281630816 },
        next: { outs: 0, hit: 0, danger: 0.04751739283796138, volatility: 0.2765957446808511 },
        options: [
          { action: { kind: 'fold', to: 1510 }, freq: 6.293482783803483e-7, ev: 0, noise: 91.80683898925781, rangeFreq: 0.40281325578689575, response: null, allIn: false },
          { action: { kind: 'call', to: 7790 }, freq: 0.9999993443489075, ev: 12135.2353515625, noise: 91.80683898925781, rangeFreq: 0.5971865653991699, response: null, allIn: true },
        ],
        rangeGrid:
          'W5000030000005708Q2300000070100000000001000200000000000010000000000000100000000000003000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
        strategyGrid: [
          '0200zzzQzyzzlG000zzz4z0000z000000000000000000000000000000000000000000000000000000000l0000000000000050000000000000000000000000000000000000000z0000000000000z00000000000000',
          'zx0z000Z0100Ejz0z000v0000000z0000000000zz0zz000000000000z0000000000000z0000000000000E0000000000000zu000000000000000000000000000000000000000000000000000000000000000000000',
        ],
        villains: [
          {
            seat: 2, position: 'BTN', name: 'Mara', combos: 10.045202375954887, width: 0.009292509135943466, beaten: 0.9996761861340328,
            classes: [
              { key: 'set', share: 0.000323813865967235, beaten: 0 },
              { key: 'overpair', share: 0.3295997198150792, beaten: 1 },
              { key: 'top-pair', share: 0.0036312315191046962, beaten: 1 },
              { key: 'middle-pair', share: 0.5495199924611265, beaten: 1 },
              { key: 'weak-pair', share: 0.04167779458982025, beaten: 1 },
              { key: 'ace-high', share: 0.07524721475368427, beaten: 1 },
              { key: 'nothing', share: 2.3299521784155203e-7, beaten: 1 },
            ],
            grid:
              '0001000000000010000000000070X00000000000000000000000000000000000000000D0000000000000g000000000000001000000000000000000000000000000000000000030000000000000100000000000000',
          },
        ],
      },
    ],
  },
};
