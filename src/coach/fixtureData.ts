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
      inPosition: false, initiative: false, betFaced: 0, bettor: -1, tier: 'multiway', equity: 0.17382222414016724,
      rangeEquity: 0.16615207493305206, rank: 0.3514328808446455, offPolicy: false,
      nuts: { hero: 0, villain: 0 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 1, ev: 0, noise: 3, rangeFreq: 0.8273207545280457, response: null, allIn: false },
        { action: { kind: 'raise', to: 250 }, freq: 0, ev: -13.500000953674316, noise: 3, rangeFreq: 0.172679141163826, response: { fold: 0.48400214314460754, raise: 0.2613130807876587, equityWhenCalled: 0.35523682832717896, equityWhenFolded: 0.5898359417915344 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '0000000000001000000pozzzzz0000004zzzzzz0bO000FzzzzzzHzzz00Uzzzzzzzzzzz0Azzzzzzzzzzzz0izzzzzzzzzzzz08zzzzzzzzzzzz0yzzzzzzzzzzzzwyzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        'zzzzzzzzzzzzyzzzzzzAB00000zzzzzzv000000zObzzzk000000i000zzV00000000000zp000000000000zH000000000000zr000000000000z10000000000003100000000000000000000000000000000000000000',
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
      inPosition: false, initiative: false, betFaced: 0.6, bettor: 4, tier: 'multiway', equity: 0.4659533202648163,
      rangeEquity: 0.42494407296180725, rank: 0.2895927601809955, offPolicy: false,
      nuts: { hero: 0.004524886877828055, villain: 0.020908208835890993 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 100 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.4445272386074066, response: null, allIn: false },
        { action: { kind: 'call', to: 250 }, freq: 1, ev: 65, noise: 9.297311782836914, rangeFreq: 0.4282081425189972, response: null, allIn: false },
        { action: { kind: 'raise', to: 1100 }, freq: 0, ev: 56.5, noise: 3, rangeFreq: 0.12726464867591858, response: { fold: 0.5387030243873596, raise: 0.0886915996670723, equityWhenCalled: 0.40447327494621277, equityWhenFolded: 0.5185993313789368 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '000000000000000000000000000000000000000000000000000000000000000000000000000A0005O15200000700izzxsK0000000zzzzzz0000001zzzzzzzx00006zzzzzzzzK0004zzzzzzzzyz003zzzzzzzzzzz0',
        '0000ozzzzgzzz0003ezwzwyzzz000Uozzzyzzzzgdt09yzztwzzzzzun0FUwkzyzzzzztx06inypzzzXayWiw2EzzszzG0027Ry1wzzzy000000yz0rzzh00000002z0zzs00000000fzlzv0000000010zzw00000000000z',
        'zzzzB0000J000zzzwL03031000zzzVB00010000JM6zq10063000005CzkV3F010000062ztHC10000O00OF3xl0000000000E1y3000100000010z800H000000000z0000000000000E000000000000000000000000000',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 521.2156869829632, width: 0.4254821934554802, beaten: 0.4659533202648163,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzygHzzzzzzzzzr200zzzzzzzzzx000z13ymyzzzz000z000001zzze00z0000000zzy00k00000000zzY00000000000z0000000000000z0000000000000z',
        },
      ],
    },
  },
  {
    id: 'kings-flat',
    title: 'Pocket kings only called in the big blind',
    facts: {
      index: 0, event: 7, chosen: 1, street: 0, board: [], hole: [46, 45], position: 'BB', spot: 'vs-open', bb: 100,
      pot: 400, toCall: 150, stack: 9900, effective: 9900, invested: 100, spr: 0, opponents: 1, behind: 0,
      inPosition: false, initiative: false, betFaced: 0.6, bettor: 4, tier: 'multiway', equity: 0.7865784764289856,
      rangeEquity: 0.42494407296180725, rank: 0.004524886877828055, offPolicy: false,
      nuts: { hero: 0.004524886877828055, villain: 0.020908208835890993 }, blockers: { value: 0.03824299402537501, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 100 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.4445272386074066, response: null, allIn: false },
        { action: { kind: 'call', to: 250 }, freq: 0, ev: 646, noise: 9.297311782836914, rangeFreq: 0.4282081425189972, response: null, allIn: false },
        { action: { kind: 'raise', to: 1100 }, freq: 1, ev: 1006.4999389648438, noise: 3, rangeFreq: 0.12726464867591858, response: { fold: 0.548033595085144, raise: 0.0716293603181839, equityWhenCalled: 0.760212242603302, equityWhenFolded: 0.8083230257034302 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '000000000000000000000000000000000000000000000000000000000000000000000000000A0005O15200000700izzxsK0000000zzzzzz0000001zzzzzzzx00006zzzzzzzzK0004zzzzzzzzyz003zzzzzzzzzzz0',
        '0000ozzzzgzzz0003ezwzwyzzz000Uozzzyzzzzgdt09yzztwzzzzzun0FUwkzyzzzzztx06inypzzzXayWiw2EzzszzG0027Ry1wzzzy000000yz0rzzh00000002z0zzs00000000fzlzv0000000010zzw00000000000z',
        'zzzzB0000J000zzzwL03031000zzzVB00010000JM6zq10063000005CzkV3F010000062ztHC10000O00OF3xl0000000000E1y3000100000010z800H000000000z0000000000000E000000000000000000000000000',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 514.796079182066, width: 0.4202416972914825, beaten: 0.7865784764289856,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzygHzzzzzzzzzr200zzzzzzzzzx000z13ymyzzzz000z000001zzze00z0000000zzy00k00000000zzY00000000000z0000000000000z0000000000000z',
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
      inPosition: false, initiative: false, betFaced: 0.6, bettor: 5, tier: 'multiway', equity: 0.5213288068771362,
      rangeEquity: 0.42494407296180725, rank: 0.1493212669683258, offPolicy: false,
      nuts: { hero: 0.004524886877828055, villain: 0 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 50 }, freq: 0.003921568859368563, ev: 0, noise: 3, rangeFreq: 0.8290835022926331, response: null, allIn: false },
        { action: { kind: 'call', to: 250 }, freq: 0, ev: -7.500000476837158, noise: 10.057832717895508, rangeFreq: 0.009517049416899681, response: null, allIn: false },
        { action: { kind: 'raise', to: 1100 }, freq: 0.9960784316062927, ev: 8.5, noise: 3, rangeFreq: 0.1613994687795639, response: { fold: 0.503119945526123, raise: 0.12569329142570496, equityWhenCalled: 0.44160497188568115, equityWhenFolded: 0.6030096411705017 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '00000000R0vzz000000zzzzzzz000000zzzzzzz0S9000tzzzzzz1zzz001zzzzzzzzzzz01zzzzzzzzzzzz0hzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        '01402v631000000000000000000010000000000100100000000000002000000000000000000000000000100000000000000000000000000010000000000000B0000000000000z0000000000000000000000000000',
        'zyvzx4twYz400zzzzzz0000000zzyzzz0000000yXqyzz6000000y000xzy00000000000zy000000000000yI000000000000z0000000000000y0000000000000o000000000000000000000000000000000000000000',
      ],
      villains: [
        {
          seat: 1, position: 'BB', name: 'Kit', combos: 1225, width: 1, beaten: 0.5992293357849121,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 5, position: 'BTN', name: 'Nils', combos: 517.9529418065213, width: 0.4228187280053235, beaten: 0.5213288068771362,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzygHzzzzzzzzzr200zzzzzzzzzx000z13ymyzzzz000z000001zzze00z0000000zzy00k00000000zzY00000000000z0000000000000z0000000000000z',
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
      inPosition: false, initiative: false, betFaced: 0.6, bettor: 5, tier: 'multiway', equity: 0.42642074823379517,
      rangeEquity: 0.36418166756629944, rank: 0.16591251885369532, offPolicy: false,
      nuts: { hero: 0.004524886877828055, villain: 0 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 1, ev: 0, noise: 3, rangeFreq: 0.9088752269744873, response: null, allIn: false },
        { action: { kind: 'call', to: 250 }, freq: 0, ev: -60.5, noise: 10.824048042297363, rangeFreq: 0.019726140424609184, response: null, allIn: false },
        { action: { kind: 'raise', to: 750 }, freq: 0, ev: -9, noise: 3, rangeFreq: 0.07139857113361359, response: { fold: 0.5701853036880493, raise: 0.258871853351593, equityWhenCalled: 0.3181415796279907, equityWhenFolded: 0.5974759459495544 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '00001fzwp01130000ozzzzzzzz050fzzzzzzzzzxzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz4zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        '60Tu30000000002000000000009000000000000000G0000000000000t0000000000000u0000000000000t000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
        'tzW5vK03AzyywzxzzB00000000quzK000000000200j000000000000060000000000000500000000000002000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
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
          seat: 5, position: 'LJ', name: 'Nils', combos: 199.09804003313184, width: 0.16252901227194436, beaten: 0.42642074823379517,
          classes: [],
          grid:
            'zzzzzzzzzzzzyzzzzzzAB00000zzzzzzv000000zObzzzk000000i000zzV00000000000zp000000000000zH000000000000zr000000000000z10000000000003100000000000000000000000000000000000000000',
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
      inPosition: false, initiative: false, betFaced: 0.6, bettor: 3, tier: 'multiway', equity: 0.45856112241744995,
      rangeEquity: 0.24589267373085022, rank: 0.021116138763197588, offPolicy: false,
      nuts: { hero: 0, villain: 0 }, blockers: { value: 0, bluffs: 0.05031619586821334 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 100 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.7065921425819397, response: null, allIn: false },
        { action: { kind: 'call', to: 250 }, freq: 0, ev: 316, noise: 32.140316009521484, rangeFreq: 0.20216482877731323, response: null, allIn: false },
        { action: { kind: 'raise', to: 1350 }, freq: 1, ev: 506.5, noise: 3, rangeFreq: 0.09124301373958588, response: { fold: 0.4695967137813568, raise: 0.11889813095331192, equityWhenCalled: 0.5728564858436584, equityWhenFolded: 0.6771641373634338 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '000000000000000000018Qempm0000001Ygtwxy0000000Svzzzz0DI10000xzzzzyzzzs0000zzzzzzzzzz0000yzzzzzzzzz0000zzzzzzzzzz0000yzzzzzzzzz0000zzzzzzzzzz000zzzzzzzzzzz02zzzzzzzzzzzz0',
        '0000yzzzzzzzz00012NyrZLDAD030S7yyRJ6321zsz00AzX40000zmhx00jz20000100070xzz0000000000Szzz1000000000zzzz0000000000zzzz1000000000zzzz0000000000zzz00000000000zx000000000000z',
        'zzzz100000000zzzyxc0000000zwzXs10000000070zzp00000000001zzG00000000000z2000000000000X000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
      ],
      villains: [
        {
          seat: 3, position: 'CO', name: 'Theo', combos: 334.113725785166, width: 0.27274589860013554, beaten: 0.6422895193099976,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzw400zzzzzzzzuA000zzzzzzzy00000zzzzzzzz00000z0009zzzm0000R00000zzx20000000000zzr00000000000zz000000000000zv000000000000z0000000000000z00000000000002',
        },
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 122.70588382519782, width: 0.10016806842873291, beaten: 0.6498962640762329,
          classes: [],
          grid:
            '000zzNGSh18az00Eytv0000000lh0stM0000000zxi00NB000000M000YD600000000000dJ700000000000u0000000000000U0000000000000h0000000000000z0000000000000x0000000000000000000000000000',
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
      equity: 0.5684528350830078, rangeEquity: 0.41415485739707947, rank: 0.10666480667626144, offPolicy: false,
      nuts: { hero: 0.03555493555875382, villain: 0.00027223695862910256 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 1100 }, freq: 0, ev: 0, noise: 6, rangeFreq: 0.6896262764930725, response: null, allIn: false },
        { action: { kind: 'call', to: 10000 }, freq: 1, ev: 2497.4794921875, noise: 6, rangeFreq: 0.3103736937046051, response: null, allIn: true },
      ],
      rangeGrid:
        'zzzzB0000J000zzzwL03031000zzzVB00010000JM6zq10063000005CzkV3F010000062ztHC10000O00OF3xl0000000000E1y3000100000010z800H000000000z0000000000000E000000000000000000000000000',
      strategyGrid: [
        '00zzzzzzzzzzz00zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0',
        'zz00000000000zz0000000000000z0000000000000z0000000000000z0000000000000z0000000000000z0000000000000z0000000000000z0000000000000z0000000000000z0000000000000z0000000000000z',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 12.033267766414507, width: 0.009823075727685312, beaten: 0.5684528350830078,
          classes: [],
          grid:
            '0000000000000z00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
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
      tier: 'solver', equity: 0.36624130606651306, rangeEquity: 0.5656653046607971, rank: 0.7811214895071786,
      offPolicy: false,
      nuts: { hero: 0.18355678512552304, villain: 0.09842047855760488 }, blockers: { value: 0, bluffs: 0.03217290126395067 },
      next: { outs: 6, hit: 0.1276595744680851, danger: 0, volatility: 0.14893617021276595 },
      options: [
        { action: { kind: 'check', to: 0 }, freq: 0.07770487666130066, ev: 209.15679931640625, noise: 7.113377094268799, rangeFreq: 0.14792941510677338, response: null, allIn: false },
        { action: { kind: 'bet', to: 180 }, freq: 0.7719857692718506, ev: 217.08154296875, noise: 6.269515037536621, rangeFreq: 0.6407701969146729, response: { fold: 0.44853609800338745, raise: 0.14778399467468262, equityWhenCalled: 0.23785771429538727, equityWhenFolded: 0.5240857601165771 }, allIn: false },
        { action: { kind: 'bet', to: 410 }, freq: 0.15030938386917114, ev: 206.2137908935547, noise: 7.181640148162842, rangeFreq: 0.2113056182861328, response: { fold: 0.5684545636177063, raise: 0.0827527791261673, equityWhenCalled: 0.1923368126153946, equityWhenFolded: 0.49826210737228394 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzygHzzzzzzzzzr200zzzzzzzzzx000z13ymyzzzz000z000001zzze00z0000000zzy00k00000000zzY00000000000z0000000000000z0000000000000z',
      strategyGrid: [
        '01BGhX2AI38232100180445A04M0eBA3547BEAKJ03a745323286M148E6BED98V8SG0112F0300P3207DLS07841011K00909N981oA5L000084912m630000001146TF10000000025U5200000000Y00g000000000000A',
        'hqkcGNeWKTFkUksVoodFvjnnouYVKdgckmhigoYVonNXbcsvvxpsaniZdNgIWfoSoRVlfXPeSPjyZqXEXabWQsnnvjxrd00UTpcVlxAoUZ0000odokqClU000000thujUdL00000000pqVpa00000000Q0MIn00000000000m',
        'H84725KJNTcDSD6UBBEk0C72B15U1C9JA9B6517BB92LKH4210213BDI8W8SGB3236FDJRY5XXG116PlLC31Z1484G17100MW10K6112Q600003H1E718S0000005G1A27d000000009404M0000000010d1C000000000003',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 423.5852781427093, width: 0.3918457707148097, beaten: 0.3091788733080259,
          classes: [
            { key: 'set', share: 0.010922562944210895, beaten: 0 },
            { key: 'two-pair', share: 0.0176119762891761, beaten: 0 },
            { key: 'top-pair', share: 0.09374011160152955, beaten: 0 },
            { key: 'middle-pair', share: 0.11438881868741428, beaten: 0 },
            { key: 'weak-pair', share: 0.12472995382210729, beaten: 0 },
            { key: 'ace-high', share: 0.24013432809790158, beaten: 0 },
            { key: 'nothing', share: 0.3984722485576603, beaten: 0.775910679921005 },
          ],
          grid:
            '0000nrryybvmn0002Rlgwlvvkx000TVrlxywyvyfZt07etmpvqrxqjsW0ARrextlxkuzrw06ehxogypRPrWig2BxkkcyG0027Qt1bsnxx000000yx0rjyg00000002y0mwq00000000fsSvi0000000010qgv00000000000x',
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
      tier: 'solver', equity: 0.5999068021774292, rangeEquity: 0.4243449568748474, rank: 0.219760593470068,
      offPolicy: false,
      nuts: { hero: 0.09034250002045162, villain: 0.20227713796241514 }, blockers: { value: 0.08354567396536161, bluffs: 0.008367937734323094 },
      next: { outs: 0, hit: 0, danger: 0.09900293473481026, volatility: 0.14893617021276595 },
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 0.0005375597975216806, ev: 0, noise: 14.171565055847168, rangeFreq: 0.43069082498550415, response: null, allIn: false },
        { action: { kind: 'call', to: 180 }, freq: 0.9940038919448853, ev: 233.62326049804688, noise: 12.880395889282227, rangeFreq: 0.4210487902164459, response: null, allIn: false },
        { action: { kind: 'raise', to: 730 }, freq: 0.005458487663418055, ev: 210.09754943847656, noise: 15.805705070495605, rangeFreq: 0.14826072752475739, response: { fold: 0.4437328279018402, raise: 0.03689532354474068, equityWhenCalled: 0.43711838126182556, equityWhenFolded: 0.8039790987968445 }, allIn: false },
      ],
      rangeGrid:
        '0000lyjwwXxow0002Qxnqspvcm000Rdtowttqsteab08spoouxwwmosl0COtcvxsyuvyst05ddunlypUYvVcc2BlyTcxE0027Mt1hySyu000000xy0npyg00000002y0oyn00000000enZyh0000000010pmw00000000000u',
      strategyGrid: [
        '0000220GGLG0G0000000000000000FKK0oevj0p00L0DJ0Wegh0p30mF0G0GZls0pC0zxh00JRZr0u0000000000000x000uy01Zeu0yw000000z0WQ0ty000000zz1T0rp00000000y10s0000000000000y000000000001',
        '00zzwwOhZbRrL000Cli0wuyy0uz0zjcVuBH39u7zOazKMoGA79W6smCOz8tNB32j2nk004ya9A43j0a0xyxn0tjot0e2v0020yy421g02w0000z0z46l1000000000y7V23000000000yh1u00000000c00A000000000000x',
        'zz0011b2B3I8NzzznEHz3511z50z013A50418520b40SLBDBB9T44D1L0b6MEA5G80F02E0PXON5G5Pz212Cz6GB6zL04002110MJ4J0130000000QTE50000000000OU780000000010I5500000000N0zp0000000000001',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 277.49516102074995, width: 0.25670227661493983, beaten: 0.6764359368055123,
          classes: [
            { key: 'set', share: 0.009415972399433191, beaten: 0 },
            { key: 'two-pair', share: 0.009080315395161185, beaten: 0 },
            { key: 'overpair', share: 0.010268454431492281, beaten: 0 },
            { key: 'top-pair', share: 0.180564769926415, beaten: 0 },
            { key: 'middle-pair', share: 0.12919070745403483, beaten: 0.11576805102154925 },
            { key: 'weak-pair', share: 0.08122462266521926, beaten: 1 },
            { key: 'ace-high', share: 0.23801920919426925, beaten: 1 },
            { key: 'nothing', share: 0.34223594853397504, beaten: 1 },
          ],
          grid:
            'TkahYMrPPbSTgfahPjjfoxsrtrTiGamLXYKisVkkUtONJdWZYcSCabaYcGvbQb200RasTJTwISQ000a11QZVLVqx000e000000LFQK00o0000000VML00M00000000jHU00000000000p0000000000000B0000000000000W',
        },
      ],
    },
  },
  {
    id: 'flush-draw-fold',
    title: 'A flush draw folded to a small bet',
    facts: {
      index: 2, event: 11, chosen: 0, street: 1, board: [46, 30, 4], hole: [34, 26], position: 'BB', spot: 'vs-bet',
      bb: 100, pot: 730, toCall: 180, stack: 9750, effective: 9750, invested: 250, spr: 17.727272727272727,
      opponents: 1, behind: 0, inPosition: false, initiative: false, betFaced: 0.32727272727272727, bettor: 4,
      tier: 'solver', equity: 0.5030888915061951, rangeEquity: 0.4395826756954193, rank: 0.30651577282157577,
      offPolicy: false,
      nuts: { hero: 0.023208659968851027, villain: 0.1718335261487397 }, blockers: { value: 0, bluffs: 0 },
      next: { outs: 15, hit: 0.3191489361702128, danger: 0, volatility: 0.3191489361702128 },
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 7.168361548792745e-7, ev: 0, noise: 12.255842208862305, rangeFreq: 0.40918388962745667, response: null, allIn: false },
        { action: { kind: 'call', to: 180 }, freq: 0.7222756743431091, ev: 326.1516418457031, noise: 12.492081642150879, rangeFreq: 0.49229803681373596, response: null, allIn: false },
        { action: { kind: 'raise', to: 730 }, freq: 0.2777235805988312, ev: 296.825927734375, noise: 13.083786964416504, rangeFreq: 0.09851780533790588, response: { fold: 0.4573788046836853, raise: 0.13524512946605682, equityWhenCalled: 0.41584891080856323, equityWhenFolded: 0.6065875887870789 }, allIn: false },
      ],
      rangeGrid:
        '0000ntusrYnpr0002YZqkbwvjx000SiyspqvvkwfTh08muxpqsmuurkf0DRseuvuxvZyot05hmwcjtvVaxVeu2DuwhvrE0027Rs1tywvr000000tt0mute00000002t0usg00000000cbNxm0000000000jin00000000000l',
      strategyGrid: [
        '000020Xflbd0Z0000000000000000000prpll0j100000nknoo0l200000hcnnl0k0000000000000m0rto01lmnl1mq000c0z3kmk0nm00000zs2qn0ol000000yv3l0pm00000000k41k0000000000000q000000000007',
        '00zyuzJF4KCiJ000Om0wyyzn0xz7zvmz155EDoFyanxmz7C476vAwutnxzCA7BDwEz0zzz0zzzzt1xCx000zxE255m76y000z0wECFtC3w000000x6Aj6800000000w5y93000000000uXEz00000000r00r100000000000r',
        'zz002095A49H8zzzbDz3110Cz20s04C093401B10PC2D05384543156C206D411310z000z00006y21286B001B79C53100N0001116193000007122F56000000141911900000000F1R100000000080z87000000000001',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 171.35708729471662, width: 0.15851719453720317, beaten: 0.1325830658822055,
          classes: [
            { key: 'set', share: 0.027541404294800873, beaten: 0 },
            { key: 'two-pair', share: 0.01739347108989943, beaten: 0 },
            { key: 'overpair', share: 0.010741745577108233, beaten: 0 },
            { key: 'top-pair', share: 0.13487768860846572, beaten: 0 },
            { key: 'middle-pair', share: 0.1928964509471604, beaten: 0 },
            { key: 'weak-pair', share: 0.07420561041157932, beaten: 0 },
            { key: 'flush-draw', share: 0.04321468110951727, beaten: 0.29525686223188286 },
            { key: 'ace-high', share: 0.18842164621773463, beaten: 0 },
            { key: 'nothing', share: 0.3107073017437341, beaten: 0.3856479524716366 },
          ],
          grid:
            'JdF4EVAALKRfLSgQLPFPM8B4QTRRGCOXCYaSPiRFKJEKsVFJFJVCNINN9MZfaD100GEYgAqWXXT000I01RKK0OfJ000F000000HdcS00K0000000LPM00J00000000EYF0000000000090000000000000200000000000002',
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
      equity: 0.04431038722395897, rangeEquity: 0.25429967045783997, rank: 0.977053341628853, offPolicy: false,
      nuts: { hero: 0.012775977787858711, villain: 0.0565013479755122 }, blockers: { value: 0, bluffs: 0.07186979146403805 },
      next: { outs: 0, hit: 0, danger: 0, volatility: 0.06382978723404255 },
      options: [
        { action: { kind: 'check', to: 0 }, freq: 1, ev: 3.728588104248047, noise: 42.00892639160156, rangeFreq: 0.9386993050575256, response: null, allIn: false },
        { action: { kind: 'bet', to: 260 }, freq: 0, ev: -71.52485656738281, noise: 34.6153450012207, rangeFreq: 0.0592784658074379, response: { fold: 0.17835062742233276, raise: 0.4198302924633026, equityWhenCalled: 0.046797607094049454, equityWhenFolded: 0.2731764316558838 }, allIn: false },
        { action: { kind: 'bet', to: 600 }, freq: 0, ev: -200.38751220703125, noise: 46.95212173461914, rangeFreq: 0.002022768836468458, response: { fold: 0.28438514471054077, raise: 0.24898406863212585, equityWhenCalled: 0.045763831585645676, equityWhenFolded: 0.23957504332065582 }, allIn: false },
      ],
      rangeGrid:
        '0000yzzzzzzzz00012NyrZLDAD030S7yyRJ6321zsz00AzX40000zmhx00jz20000100070xzz0000000000Szzz1000000000zzzz0000000000zzzz1000000000zzzz0000000000zzz00000000000zx000000000000z',
      strategyGrid: [
        '0zzyUeuzuieozvVzzzzzzzzzzzzzzzzzzzzzgzzzzzzzzzzzzs00kzzzzzzzz0000z0zzzzzzzz000w0000zzzzzu0z0000000zzzzz00000000zzzzzz000000000zmSz0000000000cwg00000000000zU000000000000z',
        'w000TL505HLB04U000000000000000000000J000000000000700D00000000000000000000000003000000000500000000000000000000000000000000000000DX00000000000N3J000000000000V0000000000000',
        '3001300000000000000000000000000000000000000000000000200000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
      ],
      villains: [
        {
          seat: 3, position: 'CO', name: 'Theo', combos: 287.7333329995163, width: 0.2661732960217542, beaten: 0.14199558324528802,
          classes: [
            { key: 'set', share: 0.031278962038142205, beaten: 0 },
            { key: 'two-pair', share: 0.038665976192332564, beaten: 0 },
            { key: 'top-pair', share: 0.2292155049313967, beaten: 0 },
            { key: 'middle-pair', share: 0.16297770289144667, beaten: 0 },
            { key: 'weak-pair', share: 0.17732922676896976, beaten: 0 },
            { key: 'nothing', share: 0.36053262717771206, beaten: 0.39384946754152217 },
          ],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzw400zzzzzzzzuA000zzzzzzzy00000zzzzzzzz00000z0009zzzm0000R00000zzx20000000000zzr00000000000zz000000000000zv000000000000z0000000000000z00000000000002',
        },
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 99.37255048099905, width: 0.09192650368270032, beaten: 0.02845303913697262,
          classes: [
            { key: 'set', share: 0.029360694171677, beaten: 0 },
            { key: 'two-pair', share: 0.0025256512566574187, beaten: 0 },
            { key: 'top-pair', share: 0.32091554781315645, beaten: 0 },
            { key: 'middle-pair', share: 0.21286503274465823, beaten: 0 },
            { key: 'weak-pair', share: 0.24506708829139892, beaten: 0 },
            { key: 'nothing', share: 0.18926598572245196, beaten: 0.15033361133731352 },
          ],
          grid:
            '000zzNGSh18az00Eytv0000000lh0stM0000000zxi00NB000000M000YD600000000000dJ700000000000u0000000000000U0000000000000h0000000000000z0000000000000x0000000000000000000000000000',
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
      equity: 0.3095110356807709, rangeEquity: 0.3125278651714325, rank: 0.4064121482226699, offPolicy: false,
      nuts: { hero: 0, villain: 0.11044098251444416 }, blockers: { value: 0, bluffs: 0.13585444374805689 },
      next: { outs: 2, hit: 0.0425531914893617, danger: 0, volatility: 0.2978723404255319 },
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 0.8991798758506775, ev: 0, noise: 112.28070831298828, rangeFreq: 0.5497400164604187, response: null, allIn: false },
        { action: { kind: 'call', to: 400 }, freq: 0.10082009434700012, ev: -42.19415283203125, noise: 117.8827896118164, rangeFreq: 0.3374958336353302, response: null, allIn: false },
        { action: { kind: 'raise', to: 1360 }, freq: 0, ev: -738.97998046875, noise: 181.83518981933594, rangeFreq: 0.11276374012231827, response: { fold: 0.2986660599708557, raise: 0, equityWhenCalled: 0.27403444051742554, equityWhenFolded: 0.7489755749702454 }, allIn: false },
      ],
      rangeGrid:
        '000zzNGSh18az00Eytv0000000lh0stM0000000zxi00NB000000M000YD600000000000dJ700000000000u0000000000000U0000000000000h0000000000000z0000000000000x0000000000000000000000000000',
      strategyGrid: [
        '00000000000000sZamkkkkfkkk0qOhmkkkkfkkk0moSokkkkfk000sev0nlHZ000000zztzkkkf00000000zzkkUk0k0000000zkfkk00000000zyWkkk0000000000dff0000000000z0000000000000zj000000000000z',
        '0zzzKxzzzzzzzz7QAD00000000z9b3D02000FF6zCBXB50B0000007L40CEiQ0000z000606C00000y00000090040000000000000F000000000008F000000000000000000000000010000000000000F0000000000000',
        'z000f20000000000F0FFFFKFFF000F0FDFFK00A00000BF5FKF00z000z0000000000000093FK00010000006FVB0F00000000FKF00000000001T70F000000000zMKK00000000000yz00000000000000000000000000',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 163.7696195244789, width: 0.1514982604296752, beaten: 0.867773360187948,
          classes: [
            { key: 'set', share: 0.011222770888027062, beaten: 0 },
            { key: 'two-pair', share: 0.03637021464929356, beaten: 0 },
            { key: 'top-pair', share: 0.0846336542747313, beaten: 0 },
            { key: 'middle-pair', share: 0.11479161579886994, beaten: 1 },
            { key: 'weak-pair', share: 0.2821257377217854, beaten: 1 },
            { key: 'flush-draw', share: 0.08062495487914473, beaten: 1 },
            { key: 'nothing', share: 0.39023105178814804, beaten: 1 },
          ],
          grid:
            '0000UdLRXLLac00012KqkYGC8B030E5vvNH5311cYx008xU40000deTj00eb10000100040uur0000000000Styj1000000000yzjt0000000000vowy1000000000bdfk0000000000zWf00000000000ya000000000000y',
        },
        {
          seat: 5, position: 'CO', name: 'Nils', combos: 26.387495178895392, width: 0.024410263810264007, beaten: 0.5365849015022277,
          classes: [
            { key: 'set', share: 0.11557522479253136, beaten: 0 },
            { key: 'two-pair', share: 0.19155391409810135, beaten: 0 },
            { key: 'top-pair', share: 0.15593641483159446, beaten: 0 },
            { key: 'middle-pair', share: 0.11964786319618505, beaten: 0.9970785539648794 },
            { key: 'weak-pair', share: 0.19339080808139977, beaten: 1 },
            { key: 'flush-draw', share: 0.1477570045745892, beaten: 1 },
            { key: 'nothing', share: 0.07613877042559877, beaten: 1 },
          ],
          grid:
            'K360Q4110c121704C05346L000840522243300048400B1600000Q773K6350000030001013200001000000300000000000071G000000000003E000000000000ME00000000000000000000000000700000000000000',
        },
      ],
    },
  },
  {
    id: 'overpair-call',
    title: 'Pocket aces call a raise on a wet flop',
    facts: {
      index: 2, event: 12, chosen: 1, street: 1, board: [30, 26, 8], hole: [50, 48], position: 'BTN',
      spot: 'vs-raise', bb: 100, pot: 2260, toCall: 890, stack: 9340, effective: 9340, invested: 660,
      spr: 17.727272727272727, opponents: 1, behind: 0, inPosition: true, initiative: true,
      betFaced: 0.6496350364963503, bettor: 2, tier: 'solver', equity: 0.6047924757003784,
      rangeEquity: 0.422986775636673, rank: 0.0730970595157978, offPolicy: false,
      nuts: { hero: 0.012792832639501345, villain: 0.13591362576192315 }, blockers: { value: 0, bluffs: 0 },
      next: { outs: 0, hit: 0, danger: 0.14125943859672604, volatility: 0.6382978723404256 },
      options: [
        { action: { kind: 'fold', to: 410 }, freq: 2.0696056424185372e-8, ev: 0, noise: 64.39234924316406, rangeFreq: 0.44768866896629333, response: null, allIn: false },
        { action: { kind: 'call', to: 1300 }, freq: 0.9297837018966675, ev: 636.6849365234375, noise: 67.88212585449219, rangeFreq: 0.4690307080745697, response: null, allIn: false },
        { action: { kind: 'raise', to: 3190 }, freq: 0.07021631300449371, ev: 496.7265625, noise: 59.85504913330078, rangeFreq: 0.08327999711036682, response: { fold: 0.4970175325870514, raise: 0.364250510931015, equityWhenCalled: 0.4140033721923828, equityWhenFolded: 0.7978714108467102 }, allIn: false },
      ],
      rangeGrid:
        'FEC8Il89QcIUQ8gbYWj5VYeHTb3ZRVcN1RcRKPP1kapcB4HDHID6AZbWlF2UIQ100ioT98Jn3RJ00060031jU03200050000000O4500M000000006F00V000000002CB00000000000w0000000000000A0000000000000J',
      strategyGrid: [
        '0CB7G2FLWe1ZRv0hlY9ShZc2Wczx0EPENunrCsuzzG00MkNtn8ntuxM00CZ0Pv9xv199D900WBR0ZaKLOcU00ZRV0fcyx000gVy0oFkkyy0000V0wUVwkz000000cayVyy700000000L0aTy00000000z0zkz00000000000z',
        'iloshvjXSJAQX0tHDRnLHPM7SL00hkZka5B727500gizdFa3B1B411ZzJj3yZ4024woqmjzpKjVnNLaVYL7qaD7BrE40000yB60yB0DE0000001y1U03D0000000MN00114000000000x40000000000000F0000000000000',
        'H210221701o00461103D111q2102I2112011l00003H001232r114240g5N110q00221070A953C345922O9PERJ87J120018O110k21110000T111U020000000120U00o00000000e2LW10000000000010000000000000',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 26.01200628901222, width: 0.024062910535626477, beaten: 0.740522277942129,
          classes: [
            { key: 'set', share: 0.13994554481700244, beaten: 0 },
            { key: 'two-pair', share: 0.1195321772408686, beaten: 0 },
            { key: 'top-pair', share: 0.06428332883467204, beaten: 1 },
            { key: 'middle-pair', share: 0.18469344207706523, beaten: 1 },
            { key: 'weak-pair', share: 0.13548503563237763, beaten: 1 },
            { key: 'flush-draw', share: 0.11423291881969479, beaten: 1 },
            { key: 'straight-draw', share: 0.08296719484655878, beaten: 1 },
            { key: 'ace-high', share: 0.006464187424882049, beaten: 1 },
            { key: 'nothing', share: 0.15239617030687844, beaten: 1 },
          ],
          grid:
            '0000022000100000010032223100036021005300150014C317100060000F20921301100314871520152Pd03G9LI0000001005510000000050064300000000000510000000007Z6700000000000020000000000000',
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
      tier: 'solver', equity: 0.8358677625656128, rangeEquity: 0.44531381130218506, rank: 0.10567218722788685,
      offPolicy: false,
      nuts: { hero: 0.14636091183562902, villain: 0.0958736785770382 }, blockers: { value: 0, bluffs: 0 },
      next: { outs: 0, hit: 0, danger: 0.08854214929942833, volatility: 0.6086956521739131 },
      options: [
        { action: { kind: 'check', to: 0 }, freq: 0.002388921333476901, ev: 1198.2943115234375, noise: 6.178061485290527, rangeFreq: 0.5454187393188477, response: null, allIn: false },
        { action: { kind: 'bet', to: 360 }, freq: 0.18500688672065735, ev: 1258.749267578125, noise: 6.9037322998046875, rangeFreq: 0.20613603293895721, response: { fold: 0.22696317732334137, raise: 0.08484107255935669, equityWhenCalled: 0.8103455305099487, equityWhenFolded: 0.9227956533432007 }, allIn: false },
        { action: { kind: 'bet', to: 730 }, freq: 0.7940629124641418, ev: 1272.780517578125, noise: 6.657703876495361, rangeFreq: 0.1629122942686081, response: { fold: 0.41518524289131165, raise: 0.04082922637462616, equityWhenCalled: 0.770820140838623, equityWhenFolded: 0.9274908304214478 }, allIn: false },
        { action: { kind: 'bet', to: 1270 }, freq: 0.018541332334280014, ev: 1228.761962890625, noise: 6.807028770446777, rangeFreq: 0.08553288877010345, response: { fold: 0.5689485669136047, raise: 0.0246804878115654, equityWhenCalled: 0.713962197303772, equityWhenFolded: 0.9282264709472656 }, allIn: false },
      ],
      rangeGrid:
        'ZEHIlWENLQRG8Hd96EE4XWNMLBLHZOJEJmhnbhVFGJXnRAQUOKM6aIEebTNTTR100WDJWVFa5OJ0004005LQBLBf000R000000DEYO00K0000000BJL00T00000000BLH0000000000020000000000000400000000000004',
      strategyGrid: [
        'FWSOYnEVIRGO1U7BLdYBiZiRTVPKRivaIjdXMW3WeQYyZPGSeGT3Ucnq1zCyxxux7cgZUzimRMjB30QXRkWn1omrlm1Vl00ydtlQJD90Mg0000j4iKIG0P00000000qFJ2K000000000PA0S0000000000I02000000000000',
        'CEF6R5CADCDA4FcKGCAmFMHWVKDIQ83BMB9ERIH8AER1AONA8JB4UDC880H111105575G01BJG6Y700Q11C1R86388L6D001G0CHGN30AG00001MCADA0D000000005GC5D0000000005H06000000000060D00000000000S',
        'YFAD04KBHGNLKG3TO7H1240213KM450AD37999Q9BE0083DB4A8U0700a0W00000m7CIA041AG7A40K1UDGBW24344dD1000352GHF30E30000EX4KHH0D000000004JGWK000000000DH0F0000000000B0G00000000000K',
        '007I02F9D686a0D00301000007404405826433EC08008A8D9GCO0300G00001421A0440C0484510F131112132210B000020028A00F00000121BDH0A000000000BEM9000000000IH0C0000000000R0U00000000000C',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 153.50738873188766, width: 0.14831631761535038, beaten: 0.8910885252916178,
          classes: [
            { key: 'flush', share: 0.10891147470838225, beaten: 0 },
            { key: 'set', share: 0.005009880172109919, beaten: 1 },
            { key: 'two-pair', share: 0.034053664592776735, beaten: 1 },
            { key: 'top-pair', share: 0.17369314628943033, beaten: 1 },
            { key: 'middle-pair', share: 0.30275722695092494, beaten: 1 },
            { key: 'weak-pair', share: 0.13818237350720358, beaten: 1 },
            { key: 'flush-draw', share: 0.06805985771073716, beaten: 1 },
            { key: 'straight-draw', share: 0.07257565524995951, beaten: 1 },
            { key: 'ace-high', share: 0.036911593709628356, beaten: 1 },
            { key: 'nothing', share: 0.059845127108847214, beaten: 1 },
          ],
          grid:
            '0000ZNTBA767000010p0jourTp000IiZh576760cOX08RfD4A8B0p0ph0E0qauppo1oVKr05HS3650o0Os4b019dVB00B0022Ah09AD010000005W0BB0100000000N0E000000000006B010000000000N0100000000000G',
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
      tier: 'solver', equity: 0.33813223242759705, rangeEquity: 0.4636518359184265, rank: 0.5279884706964328,
      offPolicy: false,
      nuts: { hero: 0.20452458995588535, villain: 0.10066486145152176 }, blockers: { value: 0, bluffs: 0.25284903308823636 },
      next: { outs: 15, hit: 0.32608695652173914, danger: 0, volatility: 0.32608695652173914 },
      options: [
        { action: { kind: 'check', to: 0 }, freq: 0.04559361934661865, ev: 450.66143798828125, noise: 6.398240089416504, rangeFreq: 0.505092978477478, response: null, allIn: false },
        { action: { kind: 'bet', to: 360 }, freq: 0.015156066976487637, ev: 463.90985107421875, noise: 5.732439041137695, rangeFreq: 0.13261036574840546, response: { fold: 0.27086079120635986, raise: 0.07711748033761978, equityWhenCalled: 0.30189093947410583, equityWhenFolded: 0.4356914162635803 }, allIn: false },
        { action: { kind: 'bet', to: 730 }, freq: 0.45559972524642944, ev: 478.7244873046875, noise: 6.077045917510986, rangeFreq: 0.1544257253408432, response: { fold: 0.44309791922569275, raise: 0.036834150552749634, equityWhenCalled: 0.28405582904815674, equityWhenFolded: 0.4060974717140198 }, allIn: false },
        { action: { kind: 'bet', to: 1270 }, freq: 0.4836505651473999, ev: 482.4266357421875, noise: 7.136799335479736, rangeFreq: 0.20787058770656586, response: { fold: 0.5917279124259949, raise: 0.01218938548117876, equityWhenCalled: 0.25704023241996765, equityWhenFolded: 0.39408305287361145 }, allIn: false },
      ],
      rangeGrid:
        'WsGILIhTcQRWagsaUScedbhSecSU2YMjnBTfZARIUWJCblMONUD5HTLCIjXXPR100DZmWhkHJXZ000k13eVBTomV000R000001ENaL00i0000000MaY00T00000000ebJ00000000000T000000000000090000000000000i',
      strategyGrid: [
        '0AytZ2IUTbUyYA003AT0ua0y0wz0zfQEmKUcYlYz3oxHNnSXSlcayDRVNMqempjcR3VFMI9zCDgblBM0cgiz0yy0z0zWu00i0vzGoesBQQ0000sJzqHoQu000000000t0oX000000000zyBz00000000000yW00000000000z',
        '081110K74I1109U96FF32J31310B003ACDBJBD907116ACH9E5830I4BB993534010G9CCG0223200M4NJH08110000C2003040B63008F00007A04B0120000000012C4000000000000200000000070000000000000000',
        'IF029QNED5801GVFGHF925L0L10I0BKC0HB3D090G817C05694830DKER90121301JD9GEZ0864400H70100800D00082001000H29009600000D01A0110000000092B21000000000002000000000K0101000000000000',
        'hS03FX0AF1M0RQ0baJ2n11b0b10W09BP0B814190Y30VF0BCA57J1HB50L0H759MXd1SBI00ddBIEI0n0000j00m0008100D000I4974I100000J04NB2200000000p2b5S00000000001F000000000Z0y1R000000000000',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 160.44803542092063, width: 0.15502225644533393, beaten: 0.08491546373337885,
          classes: [
            { key: 'set', share: 0.011510875677976547, beaten: 0 },
            { key: 'two-pair', share: 0.02164807734781466, beaten: 0 },
            { key: 'top-pair', share: 0.1766629540581821, beaten: 0 },
            { key: 'middle-pair', share: 0.23524243449797363, beaten: 0 },
            { key: 'weak-pair', share: 0.2536933302814192, beaten: 0 },
            { key: 'flush-draw', share: 0.05864898147225984, beaten: 0.5875210958149207 },
            { key: 'straight-draw', share: 0.000015351916835581717, beaten: 1 },
            { key: 'ace-high', share: 0.18610523810007573, beaten: 0 },
            { key: 'nothing', share: 0.056472756647462666, beaten: 0.8932200400349782 },
          ],
          grid:
            '0000gknGSJNeK0001Ij0qedY0m000ES6U2333s0eFD011a0121b0cgP303QA9D9Y6Qm001061256Y5n0FTUf02Cdw0a5D0000Ll0F8J830000000v08b5300000000b0QC7000000000jSBj00000000000G400000000000N',
        },
      ],
    },
  },
  {
    id: 'draw-call',
    title: 'A small flush draw calls a turn bet',
    facts: {
      index: 4, event: 15, chosen: 1, street: 2, board: [46, 30, 4, 41], hole: [22, 18], position: 'BB',
      spot: 'vs-bet', bb: 100, pot: 1360, toCall: 450, stack: 9570, effective: 9570, invested: 430,
      spr: 10.516483516483516, opponents: 1, behind: 0, inPosition: false, initiative: false,
      betFaced: 0.4945054945054945, bettor: 4, tier: 'solver', equity: 0.2387893944978714,
      rangeEquity: 0.468972384929657, rank: 0.9349622563576461, offPolicy: false,
      nuts: { hero: 0.043948892724939424, villain: 0.30021657022325965 }, blockers: { value: 0, bluffs: 0.0712192001862989 },
      next: { outs: 9, hit: 0.1956521739130435, danger: 0, volatility: 0.6086956521739131 },
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 0.25685980916023254, ev: 0, noise: 12.879667282104492, rangeFreq: 0.34073859453201294, response: null, allIn: false },
        { action: { kind: 'call', to: 450 }, freq: 0.4635167419910431, ev: -11.50244140625, noise: 17.045238494873047, rangeFreq: 0.5837985277175903, response: null, allIn: false },
        { action: { kind: 'raise', to: 1720 }, freq: 0.27962347865104675, ev: -19.124359130859375, noise: 29.05657958984375, rangeFreq: 0.0754629373550415, response: { fold: 0.4566541612148285, raise: 0.04426932334899902, equityWhenCalled: 0.16958589851856232, equityWhenFolded: 0.32113051414489746 }, allIn: false },
      ],
      rangeGrid:
        '0000ipPNGCLhG0002T0fjstq0u000FcuF3DGAM3dPL06w45854o4hoiV0E043A2d6t0wqw05hdum4vGP000fu03CDhCCC00070v0DDpB70000000u09pB700000000l0hC3000000000nfCq00000000000c200000000000R',
      strategyGrid: [
        '000CV1TXddZij000000000000000000000000008000000000000Y000001050110100000WVPFP0Kz00zzTzTH15dBz0000RzzGBMkPz000000zz8KgNz00000000z8cBz000000000ziST00000000u00iz00000000000z',
        'zzznUyWIDBEF7z20jq1zyzzz0zz06vzjzzxzzjzrlvzKzKKB2Cy1QmzJzzAMGG9wCy1pyy0TQZkYzc0zz00U0VZpoMc0y000R00SdXFM0z0000000aVJN0000000000ZNR00000000000HMS00000000000H0000000000000',
        '0000000A9AC290xzG9y01000z00zt40G00200G00E40f0efoxn0y2D0g00odejq2n0yA11z0410203000002029960C01000800HB60E000000000HA0F0000000000I0N000000000000B40000000050z00000000000000',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 15.53910131293793, width: 0.01501362445694486, beaten: 0.035515304394325195,
          classes: [
            { key: 'straight', share: 0.01809274667728777, beaten: 0 },
            { key: 'set', share: 0.053243731582656544, beaten: 0 },
            { key: 'two-pair', share: 0.12393050706745284, beaten: 0 },
            { key: 'overpair', share: 0.02537169743163269, beaten: 0 },
            { key: 'top-pair', share: 0.1182839230179364, beaten: 0 },
            { key: 'middle-pair', share: 0.17563643021705044, beaten: 0 },
            { key: 'weak-pair', share: 0.16175079279730029, beaten: 0 },
            { key: 'flush-draw', share: 0.01794898258853454, beaten: 0.04083967785350218 },
            { key: 'ace-high', share: 0.16904703088946643, beaten: 0 },
            { key: 'nothing', share: 0.13669415773068208, beaten: 0.2544532575864738 },
          ],
          grid:
            '42140302421112631420040100246638237A58612262030000A0141150213100022500400000001003200001000300000000220030000000012003000000000320000000000000000000000000000000000000003',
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
      tier: 'solver', equity: 0.37186503410339355, rangeEquity: 0.37431278824806213, rank: 0.1904029172468315,
      offPolicy: false,
      nuts: { hero: 0.11756447251359224, villain: 0.6498801838120324 }, blockers: { value: 0.10071513551998579, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 0.00007319325959542766, ev: 0, noise: 0.03936091065406799, rangeFreq: 0.5706429481506348, response: null, allIn: false },
        { action: { kind: 'call', to: 910 }, freq: 0.9999076128005981, ev: 105.19171142578125, noise: 0.04234525188803673, rangeFreq: 0.3608863949775696, response: null, allIn: false },
        { action: { kind: 'raise', to: 2280 }, freq: 0.000006562532234966056, ev: -2.22979736328125, noise: 0.0576477088034153, rangeFreq: 0.026069890707731247, response: { fold: 0.5586500763893127, raise: 0.14398612082004547, equityWhenCalled: 0.00010422090417705476, equityWhenFolded: 0.66556715965271 }, allIn: false },
        { action: { kind: 'raise', to: 3640 }, freq: 0.000012628359399968758, ev: -20.588623046875, noise: 0.07081057131290436, rangeFreq: 0.04240025579929352, response: { fold: 0.6650352478027344, raise: 0.12669873237609863, equityWhenCalled: 0.000015610965419909917, equityWhenFolded: 0.5591580867767334 }, allIn: false },
      ],
      rangeGrid:
        '32K9CIUH9KA2821DD9FNL6K93AGAI6IN8BG9Q6S8G96D9dKCOF65FBGA2KUF7e000OFJ9A4OEEM000M01XRL9ST4000G000000O67500A0000000a4F00D000000000H1000000000004000000000000020000000000000A',
      strategyGrid: [
        '000jry0ug9sRq100zdv0V00200500zoz0r00R00agWgzztzyzzzzbXVfrzgzzzz00imkcioezyzy00000dOR0B00600kz00zlRYqzu00u000000pQ2nX0E000000e10w03i00000000dY0000000000000000000000000001',
        'jzz010g00q0Y0odz0M3zSzzxzxjzz0B0z8zzYzl9110000000000NRS770H000004FDFHFBL01010FyzzGaYzjtzbzVC0000DXR10502400000z9R1B02f000000KH00x1F00000000KR04000000000x0z0000000000000b',
        '000G0090000020M00000000001000000000000469G8006000000012820200000B00022000000010004000330I0T0000000000000000000000I06100000000C000H000000000000B00000000000000000000000007',
        'G00071A5J0707A000010200001C00000000000AA9BC000010000100500000000021050000000000002000220001300001009000C100000018d1ND60000000U022e1000000002000y000000002000v00000000000F',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 13.712518941532295, width: 0.013851029233871005, beaten: 0.3718651107408911,
          classes: [
            { key: 'flush', share: 0.626292314423983, beaten: 0 },
            { key: 'set', share: 0.0000671421597122777, beaten: 0 },
            { key: 'two-pair', share: 0.0016299282329482166, beaten: 0 },
            { key: 'top-pair', share: 0.00014550444246531525, beaten: 0 },
            { key: 'middle-pair', share: 0.0022618444903520765, beaten: 1 },
            { key: 'weak-pair', share: 0.014683262966731236, beaten: 1 },
            { key: 'ace-high', share: 0.03417062854230531, beaten: 1 },
            { key: 'nothing', share: 0.3207493747415025, beaten: 1 },
          ],
          grid:
            '00003D04101430000000000000000000000000030003B01102030004010000000502950031060843090700000000000011000B0000000000002000000000000000000000000000000000000000000000000000000',
        },
      ],
    },
  },
  {
    id: 'hero-call',
    title: 'Pocket sixes call the third big bet',
    facts: {
      index: 6, event: 19, chosen: 1, street: 3, board: [46, 26, 4, 13, 3], hole: [16, 19], position: 'BB',
      spot: 'vs-bet', bb: 100, pot: 5930, toCall: 3560, stack: 8840, effective: 8840, invested: 1160,
      spr: 3.729957805907173, opponents: 1, behind: 0, inPosition: false, initiative: false,
      betFaced: 1.5021097046413503, bettor: 4, tier: 'solver', equity: 0.31107863783836365,
      rangeEquity: 0.39083611965179443, rank: 0.9603584949266138, offPolicy: false,
      nuts: { hero: 0.047868804875073695, villain: 0.6545492630376419 }, blockers: { value: 0, bluffs: 0.13850967416648774 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 0.9999812841415405, ev: 0, noise: 0.020630843937397003, rangeFreq: 0.6193804740905762, response: null, allIn: false },
        { action: { kind: 'call', to: 3560 }, freq: 0.000017720058167469688, ev: -607.86328125, noise: 0.021929023787379265, rangeFreq: 0.3156092166900635, response: null, allIn: false },
        { action: { kind: 'raise', to: 8840 }, freq: 9.964680884877453e-7, ev: -754.324462890625, noise: 0.046343423426151276, rangeFreq: 0.06500981748104095, response: { fold: 0.5457853078842163, raise: 0, equityWhenCalled: 2.4800249320833245e-7, equityWhenFolded: 0.5699648261070251 }, allIn: true },
      ],
      rangeGrid:
        '0000AEgDFH4Q90001Ff0uqMj0e000746l0081900P0026l2193L30P0000O0020O10k00003146091d0KcQW01C7w0J0E0000A20508000000000102T6300000000D0TO00000000000MCS00000000100N0000000000000',
      strategyGrid: [
        '00FFzz8zz00zz00004h0F30000K00zzzzzzwzzz00zUzzzzzzzzzzAzzzzzzzdzzzvXzzzzzzzzzzzF0zzzz0zz0i00zF0000zzzzzzzz10000zYzy0zz000000000000000000000000zzu000000000000z000000000000',
        'zz0000r00z000z0zzvI0ku0r000z000000000000z000000000000p000000000000S00000000000k00000000000d0k000000000000W00000000000n0000000000Bo0000000000000500000000000z0000000000000',
        '0000000000z000z0000z02z8zz00000000030000000000000000000000000M00000000000000000U0000z00zH0M00000000000000S00000001z00C0000000zzzoBz000000000000000000000z0z00000000000000',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 11.100113680861583, width: 0.011212236041274326, beaten: 0.3110785020782583,
          classes: [
            { key: 'straight', share: 0.021629195718311043, beaten: 0 },
            { key: 'set', share: 0.11894308654369044, beaten: 0 },
            { key: 'two-pair', share: 0.11469641123365847, beaten: 0 },
            { key: 'overpair', share: 0.10155003051430173, beaten: 0 },
            { key: 'top-pair', share: 0.3310394131572138, beaten: 0 },
            { key: 'middle-pair', share: 0.0010633514827908864, beaten: 0 },
            { key: 'weak-pair', share: 0.007979221987582755, beaten: 0.9999988380101098 },
            { key: 'ace-high', share: 0.06553151409941226, beaten: 1 },
            { key: 'nothing', share: 0.23756777526303863, beaten: 1 },
          ],
          grid:
            'B900000110202A3250030030700300100000000060005010010000120001000000003100120000000000600K00020000000901002000000000300000000000G030000000000000000000000000100000000000000',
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
      tier: 'solver', equity: 0.6419298052787781, rangeEquity: 0.43618783354759216, rank: 0.46794604727291655,
      offPolicy: false,
      nuts: { hero: 0.326557019401225, villain: 0.0973468880722247 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'check', to: 0 }, freq: 0.9999135136604309, ev: 1521.3736572265625, noise: 0.024167034775018692, rangeFreq: 0.5201456546783447, response: null, allIn: false },
        { action: { kind: 'bet', to: 780 }, freq: 0.00004244078809279017, ev: 1364.2073974609375, noise: 98.25000762939453, rangeFreq: 0.0027151256799697876, response: { fold: 0.22122660279273987, raise: 0.17510302364826202, equityWhenCalled: 0.5402126908302307, equityWhenFolded: 0.9999999403953552 }, allIn: false },
        { action: { kind: 'bet', to: 1560 }, freq: 0.00002931596100097522, ev: 1211.093505859375, noise: 0.023626025766134262, rangeFreq: 0.10038389265537262, response: { fold: 0.39498966932296753, raise: 0.1476363241672516, equityWhenCalled: 0.4081588089466095, equityWhenFolded: 0.9999999403953552 }, allIn: false },
        { action: { kind: 'bet', to: 2370 }, freq: 0.000008392485142394435, ev: 916.2991943359375, noise: 0.034929197281599045, rangeFreq: 0.23100225627422333, response: { fold: 0.49535757303237915, raise: 0.1271306425333023, equityWhenCalled: 0.3184255361557007, equityWhenFolded: 0.9714979529380798 }, allIn: false },
        { action: { kind: 'bet', to: 3560 }, freq: 0.00000626784685664461, ev: 866.55908203125, noise: 0.03014574572443962, rangeFreq: 0.1457529067993164, response: { fold: 0.5961529016494751, raise: 0.11130595952272415, equityWhenCalled: 0.29044508934020996, equityWhenFolded: 0.880033552646637 }, allIn: false },
      ],
      rangeGrid:
        '98000177311008HA74A11741A00A0876C11120207703441121000453K7031000017E68T0H90000801300100M00060000000503003000000000C00100000000C0B0000000000000000000000000000000000000000',
      strategyGrid: [
        '00004czfYz0z00000000zz0z0000szztzxqzRz2o0zzzkzufzCz070zzzUzSDz0z0a0rrPzz20z0z0z0zzzz0zz0z00bz0002zz0z0z0Nl0000K0zz0z0z000000000z000000000000zz0z000000000000C000000000000',
        '0000000000000010001000000000000000000000000000000000000000000000004000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
        '01000601007000Q00byf00F04A00000500009005000040030D002h00090400000Hv37C006800000000009004000200000000000010000000003000000000008000000000000000000000000000000000000000000',
        'VW000H0510H00dYhjO0800k0Vo0j000102700005m000A05A00001I000A0A200007061C00qU0000000000100P00pF0000w00i00005000000000P00000000000Q08p000000000000000000000090000000000000000',
        'UT00u00FQ0b0zL0IG00C0000P00G00000020Q0w0D00000070Z0zo0000C0Jl00000000B001M0000000000p00X00A70000000H0y00V000000000Y00000000000R0r7000000000000K000000000000zi000000000000',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 85.74474767115076, width: 0.08661085623348562, beaten: 0.6419299391653329,
          classes: [
            { key: 'straight', share: 0.02080941770162552, beaten: 0 },
            { key: 'set', share: 0.011611291617734066, beaten: 0 },
            { key: 'two-pair', share: 0.06815175370251655, beaten: 0 },
            { key: 'top-pair', share: 0.2574975978127909, beaten: 0 },
            { key: 'middle-pair', share: 0.38797956032856745, beaten: 1 },
            { key: 'weak-pair', share: 0.24531635513071376, beaten: 1 },
            { key: 'ace-high', share: 0.008632429022463283, beaten: 1 },
            { key: 'nothing', share: 0.0000015946835884177322, beaten: 1 },
          ],
          grid:
            '000020Q00aLVF0000Eb0kSEk0o000000p00B0N0010000G0040i03X0000R0060k00m000040020X0m0SXSX012Xf0n0B0000M10I0D000000000306P0300000000K0410000000000070X0000000000022000000000000',
        },
      ],
    },
  },
  {
    id: 'blocker-bluff',
    title: 'A small pair turned into a big river bluff',
    facts: {
      index: 3, event: 18, chosen: 4, street: 3, board: [46, 26, 4, 13, 30], hole: [50, 15], position: 'BTN',
      spot: 'checked-to', bb: 100, pot: 2370, toCall: 0, stack: 8840, effective: 8840, invested: 1160,
      spr: 3.729957805907173, opponents: 1, behind: 0, inPosition: true, initiative: true, betFaced: 0, bettor: -1,
      tier: 'solver', equity: 0.10044560581445694, rangeEquity: 0.5433245301246643, rank: 0.7665370851163529,
      offPolicy: false,
      nuts: { hero: 0.23970433121753784, villain: 0.1120827614347072 }, blockers: { value: 0.125018855517106, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'check', to: 0 }, freq: 0.0002890679461415857, ev: 238.05609130859375, noise: 0.020137066021561623, rangeFreq: 0.6345141530036926, response: null, allIn: false },
        { action: { kind: 'bet', to: 780 }, freq: 0.00001571465691085905, ev: 267.45574951171875, noise: 0.028579559177160263, rangeFreq: 0.006851030979305506, response: { fold: 0.2694896459579468, raise: 0.12239935249090195, equityWhenCalled: 0.07636434584856033, equityWhenFolded: 0.1657233089208603 }, allIn: false },
        { action: { kind: 'bet', to: 1560 }, freq: 0.0002466278674546629, ev: 246.68878173828125, noise: 0.018349748104810715, rangeFreq: 0.11486594378948212, response: { fold: 0.4430577754974365, raise: 0.06108134984970093, equityWhenCalled: 0.02424258552491665, equityWhenFolded: 0.1962360441684723 }, allIn: false },
        { action: { kind: 'bet', to: 2370 }, freq: 0.0003801811544690281, ev: 262.6138610839844, noise: 0.019836073741316795, rangeFreq: 0.07644900679588318, response: { fold: 0.5576997995376587, raise: 0.03622091934084892, equityWhenCalled: 0.002782273106276989, equityWhenFolded: 0.17790046334266663 }, allIn: false },
        { action: { kind: 'bet', to: 3560 }, freq: 0.9990684390068054, ev: 338.40277099609375, noise: 0.022457784041762352, rangeFreq: 0.16731955111026764, response: { fold: 0.6514973640441895, raise: 0.008281824178993702, equityWhenCalled: 0.01557810977101326, equityWhenFolded: 0.14584341645240784 }, allIn: false },
      ],
      rangeGrid:
        'JE0062D444A0AEN5AC5C0050S006097E133252508A02402233200A7355079100064B47Z0370000C00010600900040000000A22003000000000C0010000000060A0000000000000000000000000000000000000000',
      strategyGrid: [
        'kz000zzQLDJ0KzDzzz0zzzzzzz9z0cSzz0B2F01jzY0azz040600KzMZzzz0c2xM0z0zzz0fzzz0z0zzzzzi0zzzz0zKz0000zK010f0Kz0000s0z73X0k000000000c79200000000KzY0f00000000S00f0000000000000',
        '5000000130100000000000000000000000100000000000000000700000002000000000060000000000000000000000000000000020000000000000000000000000C000000000000600000000X0000000000000000',
        '9000J00IA0B2B0K000z0000000L000500E6B6L80000000fLF0E0S09C000YH01000z000XE00000000000GC00000000000000000004000000000U000000000000000O0000000000000000000000000L000000000000',
        '00000009C19480M000000000000000000TBc5dF004000062J0Z0605E000M000A000000S0000000000000Q00000000000000345K00000000000L00000000000002000000000000O00000000000000000000000000I',
        '00zzf006FlLsL0600000000000V00NS00IWAZ0bG0N0P00EYRtCz00P000053x1Tw0000000000000000000O000000e000000fwvu0FZ000000x0s6SFF00000000zNqoN00000000003FE0000000000zKd00000000000h',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 75.68861148956194, width: 0.07645314291874943, beaten: 0.10044561777397203,
          classes: [
            { key: 'flush', share: 0.07332825485394327, beaten: 0 },
            { key: 'straight', share: 8.403804101330954e-8, beaten: 0 },
            { key: 'set', share: 0.0000023292080017074654, beaten: 0 },
            { key: 'two-pair', share: 0.1605761403328773, beaten: 0 },
            { key: 'top-pair', share: 0.2836033153702167, beaten: 0 },
            { key: 'middle-pair', share: 0.000009760095854276002, beaten: 0 },
            { key: 'weak-pair', share: 0.474441733277222, beaten: 0.1947704606671555 },
            { key: 'ace-high', share: 0.00803838282384378, beaten: 1 },
          ],
          grid:
            '000000c00E6S30001Ur0fr0n0b000570e0081720E0000f33H0500m0000D1050700t00005001040h0OhEc0180Z0e0E0000D00617000000000101N210000000000EJ00000000000N1W00000000000B1000000000000',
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
      tier: 'solver', equity: 0.9793692827224731, rangeEquity: 0.44257330894470215, rank: 0.05344501157963533,
      offPolicy: false,
      nuts: { hero: 0.32698187192099676, villain: 0.09944689502945826 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'check', to: 0 }, freq: 1.585129751902059e-7, ev: 2321.105224609375, noise: 0.08891917020082474, rangeFreq: 0.5192232131958008, response: null, allIn: false },
        { action: { kind: 'bet', to: 780 }, freq: 0.000005650964340020437, ev: 3673.5751953125, noise: 98.2509994506836, rangeFreq: 0.01822810061275959, response: { fold: 0.22930780053138733, raise: 0.17880958318710327, equityWhenCalled: 0.9732312560081482, equityWhenFolded: 1 }, allIn: false },
        { action: { kind: 'bet', to: 1560 }, freq: 0.000005789956958324183, ev: 3846.30908203125, noise: 0.07002046704292297, rangeFreq: 0.04422413185238838, response: { fold: 0.3704547882080078, raise: 0.12422991544008255, equityWhenCalled: 0.9672295451164246, equityWhenFolded: 1 }, allIn: false },
        { action: { kind: 'bet', to: 2370 }, freq: 0.00014329832629300654, ev: 3891.2158203125, noise: 0.08458272367715836, rangeFreq: 0.15955862402915955, response: { fold: 0.427453875541687, raise: 0.08639992028474808, equityWhenCalled: 0.9639671444892883, equityWhenFolded: 1 }, allIn: false },
        { action: { kind: 'bet', to: 3560 }, freq: 0.9998451471328735, ev: 3943.744384765625, noise: 0.07258234173059464, rangeFreq: 0.2587655186653137, response: { fold: 0.5356044769287109, raise: 0.05926945060491562, equityWhenCalled: 0.9555756449699402, equityWhenFolded: 1 }, allIn: false },
      ],
      rangeGrid:
        'IA0002S163600AABB56O11I1R10A08B9M4202030B504G341110004A5T3010000024CK4K0460000I01300200100010000000B00005000000000700200000000G0F0000000000000000000000000000000000000000',
      strategyGrid: [
        '0000L1z5kr0z00000000Aw0r00000zmVzWzz0z2Y0zzwszvzzAz0H0Zxz0z04z0z000cu0zz0Uz0z0z0zzzz0zz0z00040000zzBz0f0Lk0000z0zz0e0y0000000000000000000000yf0z0000000000000000000000000',
        '00000000000000B000j1p308000000000000000000000000000000000000000000k0000000000000000000000000v0000000000001000000000000000000000000000000000000000000000000000000000000000',
        '0J000300003051I00pG300903000002100002010000300100J00Dl120D05500004F10F00B30000030000000000000000000100K000000000000L00000000000000200000000000000000000000500000000000000',
        '0Q00DM0030900oWIbA0H00k0Hz0E000G000000APe0007020000y0E000Y0340000T0C5V00OH00000K0000400H00U00000000D000000000000003000000000008040K000000000000000000000E0910000000000000',
        'zG00RZ0uC8n0u90hO00f0060e00l00BD0T00x0m2L00000000W01W0P00D0rl0z00S0B0G00PB00000c0000v00i00Vz0000000b0z00d000000000w00100000000r0vzd0000000001Kf000000000l0lyy000000000000',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 59.79556401899862, width: 0.06039955961515012, beaten: 0.9793695211638397,
          classes: [
            { key: 'straight', share: 0.020630478836160343, beaten: 0 },
            { key: 'set', share: 0.014931132486679481, beaten: 1 },
            { key: 'two-pair', share: 0.08218548078941745, beaten: 1 },
            { key: 'top-pair', share: 0.3671450395549755, beaten: 1 },
            { key: 'middle-pair', share: 0.1645413322932603, beaten: 1 },
            { key: 'weak-pair', share: 0.3222116165203492, beaten: 1 },
            { key: 'ace-high', share: 0.028354184474610116, beaten: 1 },
            { key: 'nothing', share: 7.350445475975101e-7, beaten: 1 },
          ],
          grid:
            '000031600AHKA0000Ce0qO4m0r000000X00G0J03A0000V0030Y04P0000B0010X01e000030020Q0X0OaOP017fH000E0000L4060Y000000000F00O0300000000I0W30000000000342V0000000000090000000000000',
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
      betFaced: 1.326047358834244, bettor: 2, tier: 'solver', equity: 0.3707839250564575,
      rangeEquity: 0.3238939344882965, rank: 0.1808033032810164, offPolicy: false,
      nuts: { hero: 0.027651577849403662, villain: 0.5876269743903988 }, blockers: { value: 0, bluffs: 0.48910054773677036 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 1560 }, freq: 0.019430074840784073, ev: 0, noise: 0.0029445604886859655, rangeFreq: 0.6735116839408875, response: null, allIn: false },
        { action: { kind: 'call', to: 8840 }, freq: 0.9805698990821838, ev: 154.2158203125, noise: 0.0029445604886859655, rangeFreq: 0.3264889717102051, response: null, allIn: true },
      ],
      rangeGrid:
        '1000000000100080056000200000000100000000000000000000040001010000004201000000000000000000000000000000000000000000000000000000001000000000000000000000000000000000000000000',
      strategyGrid: [
        '06pxxzzzzz0zz104FSs0zz0y00070zzzzzzzzrzNAzjzzzzzzz0zSczzzzzzzzY0Nzszzzzyzzz000z0zzzz0zz0z00zz0000zzzzz00zz0000zlyv000z000000lz0x00000000000z0UKY000000000000k000000000000',
        'zt00000000z00yzvkX7z00z1zz0s000000000000p000000000000N0000000000007000000000000z0000z00z0zz00000000000000000000000z00000000000z0zzx000000000000000000000q0zz0000000000000',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 7.440576371390804, width: 0.00751573370847556, beaten: 0.37078379613261675,
          classes: [
            { key: 'straight', share: 0.17716949857461073, beaten: 0 },
            { key: 'set', share: 0.058460603761391144, beaten: 0 },
            { key: 'two-pair', share: 0.39358610153138135, beaten: 0 },
            { key: 'top-pair', share: 0.3010084525407945, beaten: 1 },
            { key: 'middle-pair', share: 0.009702385835502663, beaten: 1 },
            { key: 'weak-pair', share: 0.059531150824072614, beaten: 1 },
            { key: 'ace-high', share: 0.000001689345904955781, beaten: 1 },
            { key: 'nothing', share: 0.0005401175863420479, beaten: 1 },
          ],
          grid:
            '00000000009000000000FJ0OBt000000000000000000000000000000000000000000000000000000000000000Q703000000000000000000000C0010000000000D4100000000200000000000000900000000000000',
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
        { action: { kind: 'fold', to: 50 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.08148345351219177, response: null, allIn: false },
        { action: { kind: 'call', to: 100 }, freq: 0.019607843831181526, ev: 32.5, noise: 4.386342525482178, rangeFreq: 0.32356786727905273, response: null, allIn: false },
        { action: { kind: 'raise', to: 250 }, freq: 0.9803921580314636, ev: 34, noise: 3, rangeFreq: 0.5949487090110779, response: { fold: 0.3462250530719757, raise: 0.1737368255853653, equityWhenCalled: 0.4874837398529053, equityWhenFolded: 0.6456160545349121 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000zz0000000000zzzzzzz0',
        '2000000010zyz02000000000000000000bzZR1000z000z0zzz000ozz000j1v000z0zmz000z0000t00zez80hz000000100z000w000100000Hl0000z000yB0000000z17zzzzD00r001Izzzz00z00001zzzz0000000z',
        'xzzzzzzzyz010zxzzzzzzzzzzzzzzzzzzO0QYyzzz0zzz0z000zzzB00zzzGy4zzz0z0D0zzz0zzzz6zz0L0rzI0zzzzzzyzz0zzz3zzzyzzzzziEzzzz0zzz1ozzzzzzz0ys0000mzz8zzyh0000000zzzzy000000000000',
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
      bb: 100, pot: 750, toCall: 250, stack: 9750, effective: 9750, invested: 250, spr: 19.5, opponents: 1,
      behind: 0, inPosition: false, initiative: false, betFaced: 0.5, bettor: 1, tier: 'solver',
      equity: 0.8281170129776001, rangeEquity: 0.484201043844223, rank: 0.006814824541137373, offPolicy: false,
      nuts: { hero: 0.010591116125891142, villain: 0.14278914231496678 }, blockers: { value: 0.17891760018852199, bluffs: 0 },
      next: { outs: 0, hit: 0, danger: 0.057172782450575006, volatility: 0.5957446808510638 },
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 2.2883254757743998e-7, ev: 0, noise: 40.954715728759766, rangeFreq: 0.354788213968277, response: null, allIn: false },
        { action: { kind: 'call', to: 250 }, freq: 0.00010615431529004127, ev: 1185.601318359375, noise: 44.390846252441406, rangeFreq: 0.6026256084442139, response: null, allIn: false },
        { action: { kind: 'raise', to: 850 }, freq: 0.9998936057090759, ev: 1400.5599365234375, noise: 40.47727966308594, rangeFreq: 0.0425855852663517, response: { fold: 0.4870818257331848, raise: 0.2555480897426605, equityWhenCalled: 0.7452412247657776, equityWhenFolded: 0.9153890609741211 }, allIn: false },
      ],
      rangeGrid:
        '00000lcZb7hIZ00004UqpgMqrj00000qUZbhiZa0oI00VVdWVPJJ0GIL09UssAJEPkSsc700lQPI00QgZRRDa0PdgbeavMWhlNj0co10YgV00VQTf0jp0Xi0000000O0TdeF00000002s72B0000000000a0N00000000000M',
      strategyGrid: [
        '075300NOc0Y5a900000Wko0oor300000Cir0nsp40000000s0noe00000000000000000000000000Mr60000060qvuOtz00000D0npklyzz005970rpk0000000000000szz0000zz0Aov9v00000000zIkd00000000000W',
        '0mtwexZbMxQsOm3mqXzQDAqAB7vzNktzkG7wC7AvznNmwmz7xBBJQYqs00zzz0zzzzwzz00zzz0zztX0ppzzvokx945b20zzzyzjwC9FD000zzjosx89Bzzzz01ywz0xzy700000000zpB4q00000000z0hFM00000000000T',
        'z610L230021214wD9S0321910110cF60311300000CcD3D002002ZR97zz000z0000300zz000z006584A004B920001400001043001010000B2020040000zy130z201100000000000004000000000000000000000000',
      ],
      villains: [
        {
          seat: 1, position: 'BTN', name: 'Kit', combos: 76.0495694014935, width: 0.07035112803098381, beaten: 0.9853258357992108,
          classes: [
            { key: 'set', share: 0.012243770363287308, beaten: 0 },
            { key: 'two-pair', share: 0.012271065166933165, beaten: 0.8019410862513372 },
            { key: 'overpair', share: 0.09971435614815231, beaten: 1 },
            { key: 'top-pair', share: 0.060134619879016075, beaten: 1 },
            { key: 'middle-pair', share: 0.022150232951324157, beaten: 1 },
            { key: 'weak-pair', share: 0.12465370974529845, beaten: 1 },
            { key: 'flush-draw', share: 0.07394242848042196, beaten: 1 },
            { key: 'straight-draw', share: 0.02980634370522953, beaten: 1 },
            { key: 'ace-high', share: 0.15034707631741848, beaten: 1 },
            { key: 'nothing', share: 0.41473639724291855, beaten: 1 },
          ],
          grid:
            'EB38693349000BOBB43355M79257IN3565035D8FD0LB102000531000QB81H0CC305000B11051000430200J2032121A032001206523ICF381046650E160605272510870000898053690000000BA06C000000000000',
        },
      ],
    },
  },
];

export const PACKED_HANDS: Readonly<Record<'missedValue' | 'badBeat', PackedHand>> = {
  missedValue: {
    config: {
      id: 'sample-missed-value', number: 1, sb: 50, bb: 100, chip: 10, runout: [42, 24, 13, 7, 2], button: 0,
      seats: [
        { id: 'hero', name: 'You', stack: 10000, hole: [51, 41] },
        { id: 'bot-1', name: 'Kit', stack: 10000, hole: [0, 11] },
        { id: 'bot-2', name: 'Mara', stack: 10000, hole: [47, 43] },
        { id: 'bot-3', name: 'Theo', stack: 10000, hole: [22, 33] },
        { id: 'bot-4', name: 'Ada', stack: 10000, hole: [44, 35] },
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
      { kind: 'bet', to: 400 },
      { kind: 'call', to: 400 },
      { kind: 'check', to: 0 },
      { kind: 'check', to: 0 },
    ],
    luck: [
      { street: 0, board: [], vsRange: 0.648, vsCards: 0.7149, pot: 150 },
      { street: 1, board: [42, 24, 13], vsRange: 0.8417, vsCards: 0.8727, pot: 550 },
      { street: 2, board: [42, 24, 13, 7], vsRange: 0.8983, vsCards: 0.9318, pot: 910 },
      { street: 3, board: [42, 24, 13, 7, 2], vsRange: 0.9362, vsCards: 1, pot: 1710 },
    ],
    allInEv: null,
    decisions: [
      {
        index: 0, event: 5, chosen: 1, street: 0, board: [], hole: [51, 41], position: 'BTN', spot: 'open', bb: 100,
        pot: 150, toCall: 100, stack: 10000, effective: 10000, invested: 0, spr: 0, opponents: 2, behind: 2,
        inPosition: true, initiative: false, betFaced: 0, bettor: -1, tier: 'multiway', equity: 0.46728333830833435,
        rangeEquity: 0.33311110734939575, rank: 0.0693815987933635, offPolicy: false,
        nuts: { hero: 0, villain: 0 }, blockers: { value: 0, bluffs: 0 },
        next: null,
        options: [
          { action: { kind: 'fold', to: 0 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.5671665072441101, response: null, allIn: false },
          { action: { kind: 'raise', to: 250 }, freq: 1, ev: 121.5, noise: 3, rangeFreq: 0.4328335225582123, response: { fold: 0.3937607705593109, raise: 0.2428566813468933, equityWhenCalled: 0.6043059825897217, equityWhenFolded: 0.6638696193695068 }, allIn: false },
        ],
        rangeGrid:
          'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        strategyGrid: [
          '00000000000000000000000000000000000000000000000001Ji0000000008xzz0000000002zzz0yw1D10000zzz0zzzzzy000Lzz0zzzzzzz001zzFzzzzzzzz00Rzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0',
          'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzygHzzzzzzzzzr200zzzzzzzzzx000z13ymyzzzz000z000001zzze00z0000000zzy00k00000000zzY00000000000z0000000000000z0000000000000z',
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
        bettor: -1, tier: 'solver', equity: 0.8515483140945435, rangeEquity: 0.5815548896789551,
        rank: 0.05625067994922457, offPolicy: false,
        nuts: { hero: 0.1850645815870065, villain: 0.026619666854881284 }, blockers: { value: 0.20897373075656278, bluffs: 0 },
        next: { outs: 0, hit: 0, danger: 0.04864554978940266, volatility: 0.2765957446808511 },
        options: [
          { action: { kind: 'check', to: 0 }, freq: 0.0018872726941481233, ev: 687.161865234375, noise: 6.1951141357421875, rangeFreq: 0.20375381410121918, response: null, allIn: false },
          { action: { kind: 'bet', to: 180 }, freq: 0.4064277112483978, ev: 712.978515625, noise: 6.715412616729736, rangeFreq: 0.41971108317375183, response: { fold: 0.42371633648872375, raise: 0.14610567688941956, equityWhenCalled: 0.7992139458656311, equityWhenFolded: 0.9227268099784851 }, allIn: false },
          { action: { kind: 'bet', to: 410 }, freq: 0.5916849970817566, ev: 715.69091796875, noise: 7.180078506469727, rangeFreq: 0.37654054164886475, response: { fold: 0.571905255317688, raise: 0.09506917744874954, equityWhenCalled: 0.7669533491134644, equityWhenFolded: 0.9148712158203125 }, allIn: false },
        ],
        rangeGrid:
          'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzygHzzzzzzzzzr200zzzzzzzzzx000z13ymyzzzz000z000001zzze00z0000000zzy00k00000000zzY00000000000z0000000000000z0000000000000z',
        strategyGrid: [
          '0U0abU7N4L7HFm00662364268600100A05A0B69A10b13FA11852N001d7aB9R8DCA0B4AVWH8R000630Big1340WAB91001Z5d0NN8611000050MK900S000000Ub19A6400000000LNci600000000I0S6400000000000P',
          'bULCB7G7KSNTQBFKNJ8KDFj6PMSNYGFgJShdebYkW8MVQGHXsRVaWXHZIKLIIRWTWQHkTMRRKNYGkaBQRGDIRXnpKXZSY00bFeI5YSekiZ0000g4UcJjUR000000JNQekpf00000000JaGFk00000000J0Uph00000000000O',
          'O1dDDObUbCVFK2kfWapbggEmSWXcQjk9gR8L9II5Sr2TVUYR7QPO6ShO3Y5WY7LJHPi4RT32OU0jFPiWYY41XP9A9IFOQ00OBG4t4ADAGP0000Eu93XGV7000000B2YC44F00000000L162900000000O024E00000000000C',
        ],
        villains: [
          {
            seat: 2, position: 'BB', name: 'Mara', combos: 395.3840756791178, width: 0.3657577018308213, beaten: 0.9740349203302135,
            classes: [
              { key: 'set', share: 0.012077269893182746, beaten: 0 },
              { key: 'two-pair', share: 0.01388780977660375, beaten: 0 },
              { key: 'top-pair', share: 0.06334277712806251, beaten: 1 },
              { key: 'middle-pair', share: 0.11257215846626072, beaten: 1 },
              { key: 'weak-pair', share: 0.13517123704547598, beaten: 1 },
              { key: 'straight-draw', share: 0.019911740059689625, beaten: 1 },
              { key: 'ace-high', share: 0.20906799273586935, beaten: 1 },
              { key: 'nothing', share: 0.4339690148948553, beaten: 1 },
            ],
            grid:
              '0000jybkmXjur0002NdWYhpjtq000OhrbWiWuqugXd09fgystyyyrnhj0ERvjxwxxyxqdt06ehvoyywPRiVhk19ojTyyG0026Li1oxyyx000000ei0myya00000002p0jds00000000Wylyu0000000010zyw00000000000p',
          },
        ],
      },
      {
        index: 2, event: 14, chosen: 1, street: 2, board: [42, 24, 13, 7], hole: [51, 41], position: 'BTN',
        spot: 'checked-to', bb: 100, pot: 910, toCall: 0, stack: 9570, effective: 9570, invested: 430,
        spr: 10.516483516483516, opponents: 1, behind: 0, inPosition: true, initiative: true, betFaced: 0,
        bettor: -1, tier: 'solver', equity: 0.9015756249427795, rangeEquity: 0.475712388753891,
        rank: 0.0421277062227301, offPolicy: false,
        nuts: { hero: 0.2290209485554461, villain: 0.1060284656337303 }, blockers: { value: 0.22829494517338966, bluffs: 0 },
        next: { outs: 0, hit: 0, danger: 0.07730807557343848, volatility: 0.2826086956521739 },
        options: [
          { action: { kind: 'check', to: 0 }, freq: 0.0004805815115105361, ev: 1321.9259033203125, noise: 6.953309535980225, rangeFreq: 0.5423912405967712, response: null, allIn: false },
          { action: { kind: 'bet', to: 400 }, freq: 0.1617341935634613, ev: 1316.172119140625, noise: 10.260832786560059, rangeFreq: 0.041785769164562225, response: { fold: 0.2860246002674103, raise: 0.07085859030485153, equityWhenCalled: 0.8818854689598083, equityWhenFolded: 0.9507260918617249 }, allIn: false },
          { action: { kind: 'bet', to: 730 }, freq: 0.29088112711906433, ev: 1348.4742431640625, noise: 8.91574478149414, rangeFreq: 0.10938296467065811, response: { fold: 0.4613267481327057, raise: 0.0302316565066576, equityWhenCalled: 0.8664470314979553, equityWhenFolded: 0.9425938725471497 }, allIn: false },
          { action: { kind: 'bet', to: 1270 }, freq: 0.5469041466712952, ev: 1354.054931640625, noise: 8.925244331359863, rangeFreq: 0.30643999576568604, response: { fold: 0.6027992367744446, raise: 0.009312981739640236, equityWhenCalled: 0.8523834347724915, equityWhenFolded: 0.9339897632598877 }, allIn: false },
        ],
        rangeGrid:
          'bULCB7G7KSNQQBFKNJ8KDFj6LMSNYGFgJShdeUYkW8MVQGHXsQIAWXHZIKLIIO100QHkTMRRKNX000B11GAIRXnp000S000000I5YI00i0000000UcJ00K00000000QeT00000000000a0000000000000R0000000000000O',
        strategyGrid: [
          '0z0zzRnaOlKx4z00gFACUhykxR00004Z0Sm0g0uzd0zIGjyxzwzwzG5DX3raYzTziVAVF30sv5y000lC0irr0zx0t0jfT00awyz0zO00Q00000x0pz8z0i000000zz0z0zN00000000zzz1x000000000000500000000000z',
          '10900258420200220832261122B3B0022452A14010032D00000007034183300013332107001000516D88102160G620030100000030000020300003000000000000000000000000020000000000000000000000000',
          '40J00G75D2D0B04C9BBL270508ICi2GE3N489I00A004431001020BF5OH0330307ABG4HU00000008L430000040003200300010000C0000001009003000000000010D0000000000000000000001000D000000000000',
          'u0W00G0CK9S0k0tlASbQR6090NVk6xfAu65p1g00Cy0ad00102010Qfe0f0IL0T09HbBefU04u00001Qp000y00u0z0BS00J300y0b00K000000y70i00B00000000z0y0P00000000000E000000000y0z0h000000000000',
        ],
        villains: [
          {
            seat: 2, position: 'BB', name: 'Mara', combos: 153.58249344423734, width: 0.1483888825548187, beaten: 0.9740668494316502,
            classes: [
              { key: 'set', share: 0.013549650867455075, beaten: 0 },
              { key: 'two-pair', share: 0.012383499700894727, beaten: 0 },
              { key: 'top-pair', share: 0.09482647039944003, beaten: 1 },
              { key: 'middle-pair', share: 0.2493114238071552, beaten: 1 },
              { key: 'weak-pair', share: 0.26966961782650467, beaten: 1 },
              { key: 'straight-draw', share: 0.015487932273096128, beaten: 1 },
              { key: 'ace-high', share: 0.1283614567830747, beaten: 1 },
              { key: 'nothing', share: 0.21640994834237948, beaten: 1 },
            ],
            grid:
              '0000ikUNXXGMM000186Q76m6E70002Rk0M70jQmZB607Ve00p000a7Zc07R20t00010gRC05Tdo000oM0hUe0160gOl000005Eh0nn0000000001h0W00X0000000100Ka000000000Mn0000000000000g0000000000000c',
          },
        ],
      },
      {
        index: 3, event: 18, chosen: 0, street: 3, board: [42, 24, 13, 7, 2], hole: [51, 41], position: 'BTN',
        spot: 'checked-to', bb: 100, pot: 1710, toCall: 0, stack: 9170, effective: 9170, invested: 830,
        spr: 5.362573099415204, opponents: 1, behind: 0, inPosition: true, initiative: true, betFaced: 0, bettor: -1,
        tier: 'solver', equity: 0.9385247230529785, rangeEquity: 0.4775376617908478, rank: 0.1971388294065056,
        offPolicy: false,
        nuts: { hero: 0.3338079351904308, villain: 0.18835476205553806 }, blockers: { value: 0.1700258043051599, bluffs: 0 },
        next: null,
        options: [
          { action: { kind: 'check', to: 0 }, freq: 1.5592597435443167e-7, ev: 1604.8773193359375, noise: 0.02485784888267517, rangeFreq: 0.49983692169189453, response: null, allIn: false },
          { action: { kind: 'bet', to: 560 }, freq: 0.04083208367228508, ev: 1958.68017578125, noise: 70.75000762939453, rangeFreq: 0.005217075813561678, response: { fold: 0.30093422532081604, raise: 0.16186702251434326, equityWhenCalled: 0.9120607972145081, equityWhenFolded: 1 }, allIn: false },
          { action: { kind: 'bet', to: 1130 }, freq: 0.23121307790279388, ev: 1959.244384765625, noise: 0.023118890821933746, rangeFreq: 0.22038346529006958, response: { fold: 0.4674716889858246, raise: 0.11008956283330917, equityWhenCalled: 0.8845595121383667, equityWhenFolded: 1 }, allIn: false },
          { action: { kind: 'bet', to: 1710 }, freq: 0.2429102063179016, ev: 1959.3800048828125, noise: 0.029154663905501366, rangeFreq: 0.03964328020811081, response: { fold: 0.5696373581886292, raise: 0.09180927276611328, equityWhenCalled: 0.8571546673774719, equityWhenFolded: 1 }, allIn: false },
          { action: { kind: 'bet', to: 2570 }, freq: 0.48504453897476196, ev: 1959.6148681640625, noise: 0.024323057383298874, rangeFreq: 0.2349194586277008, response: { fold: 0.6674484610557556, raise: 0.0854601040482521, equityWhenCalled: 0.8151404857635498, equityWhenFolded: 1 }, allIn: false },
        ],
        rangeGrid:
          '0030001111010001020101101151600212316020000113000000040110311000011210030000001004121021000300000000000020000000100001000000000000000000000000000000000000000000000000000',
        strategyGrid: [
          '000030yvFz0zEz00ztTzzzz0zz0000000000000zz00z0z00z0001q0r00z00z0f0030000z00y000yz0zzz0zz0z00o00000zz0z000T00000z0zz0f0z000000zz0z00000000000zw0000000000000000000000000000',
          '001000100000000000000000000000000000500000y020DA000000000001000000000000000000100000100000000000200000000000000A000000000000000000000000000000000000000000000000000000000',
          '00B0000240B0000D02D0000L009BZl0n8zy0u0000n10S0md00000403ze0yo00000RkVfz0zg000010D000000100070000x00F0V009000000p00B000000000000000000000000000000000000000000000000000000',
          '0080BE01304000000000000Y00515AzC5002000005007000000041z109011000063F670006000000900020040001000000000U0010000000000000000000000000000000000030000000000000000000000000000',
          'y0g0ml01d0k0l0zm04I0000700knL400n00x0zz00700N00B0000u5030C00A0000tS0ND000D000000c000w00u0zz2000000000000M000000000o0000000000000zz0000000000000000000000i0z00000000000000',
        ],
        villains: [
          {
            seat: 2, position: 'BB', name: 'Mara', combos: 83.74969426732446, width: 0.0845956507750752, beaten: 0.9385246981406952,
            classes: [
              { key: 'straight', share: 0.02093035922316965, beaten: 0 },
              { key: 'set', share: 0.0006414544304399382, beaten: 0 },
              { key: 'two-pair', share: 0.03990348820569521, beaten: 0 },
              { key: 'top-pair', share: 0.10393673884683764, beaten: 1 },
              { key: 'middle-pair', share: 0.3543012394625338, beaten: 1 },
              { key: 'weak-pair', share: 0.37744377370225746, beaten: 1 },
              { key: 'ace-high', share: 0.041637380078660254, beaten: 1 },
              { key: 'nothing', share: 0.06120556605040608, beaten: 1 },
            ],
            grid:
              '0000C0B00WBMD000000C00m0E00001Je0J60504B04030d00o00080NL01R00r00000W040500o000LC0gUe0160gIe000000Ef0n00000000000f0J00W0000000100DP000000000L90000000000000100000000000000',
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
      { street: 0, board: [], vsRange: 0.8149, vsCards: 0.8126, pot: 150 },
      { street: 1, board: [38, 20, 1], vsRange: 0.8051, vsCards: 0.9162, pot: 4570 },
      { street: 2, board: [38, 20, 1, 12], vsRange: 0.9333, vsCards: 0.9545, pot: 20150 },
      { street: 3, board: [38, 20, 1, 12, 47], vsRange: 0.9639, vsCards: 0, pot: 20150 },
    ],
    allInEv: { street: 1, equity: 0.9162, net: 8461 },
    decisions: [
      {
        index: 0, event: 3, chosen: 1, street: 0, board: [], hole: [49, 51], position: 'HJ', spot: 'open', bb: 100,
        pot: 150, toCall: 100, stack: 10000, effective: 10000, invested: 0, spr: 0, opponents: 4, behind: 4,
        inPosition: false, initiative: false, betFaced: 0, bettor: -1, tier: 'multiway', equity: 0.5638877749443054,
        rangeEquity: 0.19958335161209106, rank: 0.004524886877828055, offPolicy: false,
        nuts: { hero: 0, villain: 0 }, blockers: { value: 0, bluffs: 0 },
        next: null,
        options: [
          { action: { kind: 'fold', to: 0 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.7798717021942139, response: null, allIn: false },
          { action: { kind: 'raise', to: 250 }, freq: 1, ev: 932.5, noise: 3, rangeFreq: 0.2201283574104309, response: { fold: 0.44956570863723755, raise: 0.22920916974544525, equityWhenCalled: 0.8327881097793579, equityWhenFolded: 0.8557882308959961 }, allIn: false },
        ],
        rangeGrid:
          'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        strategyGrid: [
          '000000000000000000032wzzzz0000000uzzzzz0200000yzzzzz0yPq000Zzzzzzzzzzz00Azzzzzzzzzzz00vzzzzzzzzzzz00yzzzzzzzzzzz01zzzzzzzzzzzz00zzzzzzzzzzzz2zzzzzzzzzzzzzzzzzzzzzzzzzzzz',
          'zzzzzzzzzzzzzzzzzzzwx30000zzzzzzz500000zxzzzzz100000z1a9zzzQ0000000000zzp00000000000zz400000000000zz100000000000zy000000000000zz000000000000x0000000000000000000000000000',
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
        equity: 0.833375871181488, rangeEquity: 0.4622681140899658, rank: 0, offPolicy: false,
        nuts: { hero: 0.020555674941117943, villain: 0.05523864466332774 }, blockers: { value: 0.07119114727091902, bluffs: 0 },
        next: null,
        options: [
          { action: { kind: 'fold', to: 250 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.5309878587722778, response: null, allIn: false },
          { action: { kind: 'call', to: 850 }, freq: 0, ev: 2608.5, noise: 101.79421997070312, rangeFreq: 0.2851233184337616, response: null, allIn: false },
          { action: { kind: 'raise', to: 2210 }, freq: 1, ev: 2916, noise: 3, rangeFreq: 0.18388888239860535, response: { fold: 0.4313856363296509, raise: 0.13428311049938202, equityWhenCalled: 0.8288265466690063, equityWhenFolded: 0.8393721580505371 }, allIn: false },
        ],
        rangeGrid:
          'zzzzzzzzzzzzzzzzzzzwx30000zzzzzzz500000zxzzzzz100000z1a9zzzQ0000000000zzp00000000000zz400000000000zz100000000000zy000000000000zz000000000000x0000000000000000000000000000',
        strategyGrid: [
          '00000BajkBYZq0000dzzzzzzzz0z09ezzzzzzzzyzz0Azzzzzzzzzzzz0wzzzzzzzzzzzz0yzzzzzzzzzzzz0qzzzzzzzzzzzz0rzzzzzzzzzzzz0vzzzzzzzzzzzzR7zzzzzzzzzzzzbzzzzzzzzzzzzzYzzzzzzzzzzzzzn',
          '00zvwoC003251OIz6000000000R0aJI00000000000li000000000000i3000000000000w0000000000000x1000000000000u1000000000000z3000000000000Ys000000000000O0000000000000R0000000000000C',
          'zz0430DGFlQM8bh0tM00000000Y0PW200000000100E8000000000000H0000000000000310000000000002800000000000056000000000000000000000000000000000000000000000000000000000000000000000',
        ],
        villains: [
          {
            seat: 2, position: 'BTN', name: 'Mara', combos: 84.08235414512455, width: 0.06863865644499964, beaten: 0.833375871181488,
            classes: [],
            grid:
              'zzQ6G441AtuX1zu2f0t0110000Rlz33f00000000I6vLH0000000K00027P00000000000Hn2000000000007r0000000000006y0000000000005c0000000000000F00000000000000000000000000000000000000000',
          },
        ],
      },
      {
        index: 2, event: 11, chosen: 1, street: 1, board: [38, 20, 1], hole: [49, 51], position: 'HJ',
        spot: 'first-to-act', bb: 100, pot: 4570, toCall: 0, stack: 7790, effective: 7790, invested: 2210,
        spr: 1.7045951859956237, opponents: 1, behind: 1, inPosition: false, initiative: true, betFaced: 0,
        bettor: -1, tier: 'solver', equity: 0.806484580039978, rangeEquity: 0.4798840582370758,
        rank: 0.07813607342420373, offPolicy: false,
        nuts: { hero: 0.13761278653996292, villain: 0.1592095983253601 }, blockers: { value: 0.1464792289420599, bluffs: 0.2049004972824382 },
        next: { outs: 0, hit: 0, danger: 0.04752855563377556, volatility: 0.2765957446808511 },
        options: [
          { action: { kind: 'check', to: 0 }, freq: 0.16689662635326385, ev: 6120.8798828125, noise: 32.6483154296875, rangeFreq: 0.6362754106521606, response: null, allIn: false },
          { action: { kind: 'bet', to: 1510 }, freq: 0.8279686570167542, ev: 6121.572265625, noise: 32.248443603515625, rangeFreq: 0.35732215642929077, response: { fold: 0.15094155073165894, raise: 0.23383276164531708, equityWhenCalled: 0.7819424271583557, equityWhenFolded: 0.944536030292511 }, allIn: false },
          { action: { kind: 'bet', to: 3430 }, freq: 0.004955629352480173, ev: 6067.919921875, noise: 289.1712951660156, rangeFreq: 0.005311363842338324, response: { fold: 0.3557887375354767, raise: 0.4751681089401245, equityWhenCalled: 0.7388148307800293, equityWhenFolded: 0.9290109872817993 }, allIn: false },
          { action: { kind: 'bet', to: 7790 }, freq: 0.00017903618572745472, ev: 5959.41845703125, noise: 508.6708679199219, rangeFreq: 0.0010907916584983468, response: { fold: 0.3867085874080658, raise: 0, equityWhenCalled: 0.7280158996582031, equityWhenFolded: 0.930929958820343 }, allIn: true },
        ],
        rangeGrid:
          'zz0430DGFlQM8bh0tM00000000Y0PW200000000100E8000000000000H0000000000000310000000000002800000000000056000000000000000000000000000000000000000000000000000000000000000000000',
        strategyGrid: [
          'HgsvkpnswyyjyXgNXH00000000g0TVW00000000v00ybs00000000000fym00000000000Zs000000000000ry000000000000zz000000000000ky000000000000yz00000000000000000000000000000000000000000',
          'iJ74FAC7310G1SJRSi00000000I0QUR000000004001O700000000000K1D00000000000Q70000000000008100000000000000000000000000F10000000000001000000000000000000000000000000000000000000',
          '000000000000000A000000000000402000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
          '0000000000000000000000000000100000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
        ],
        villains: [
          {
            seat: 2, position: 'BTN', name: 'Mara', combos: 31.22003897037939, width: 0.028880702100258455, beaten: 0.896310641013002,
            classes: [
              { key: 'set', share: 0.09351489796233418, beaten: 0 },
              { key: 'overpair', share: 0.26786096516941604, beaten: 0.9620158875399081 },
              { key: 'top-pair', share: 0.10034860706845382, beaten: 1 },
              { key: 'middle-pair', share: 0.18241618606387439, beaten: 1 },
              { key: 'weak-pair', share: 0.014959979204042793, beaten: 1 },
              { key: 'ace-high', share: 0.24659385964914593, beaten: 1 },
              { key: 'nothing', share: 0.09430550488273289, beaten: 1 },
            ],
            grid:
              'd1Q6G4300g110KI2f000000000R0z3100000000000tI00000000000013000000000000HC0000000000000T0000000000004n0000000000005I0000000000000900000000000000000000000000000000000000000',
          },
        ],
      },
      {
        index: 3, event: 13, chosen: 1, street: 1, board: [38, 20, 1], hole: [49, 51], position: 'HJ',
        spot: 'vs-raise', bb: 100, pot: 13870, toCall: 6280, stack: 6280, effective: 6280, invested: 3720,
        spr: 1.7045951859956237, opponents: 1, behind: 0, inPosition: false, initiative: true,
        betFaced: 0.8274044795783926, bettor: 2, tier: 'solver', equity: 0.8866664171218872,
        rangeEquity: 0.5069864988327026, rank: 0.15169694153888327, offPolicy: false,
        nuts: { hero: 0.31615105221992984, villain: 0.003940430777784559 }, blockers: { value: 0, bluffs: 0.3144303843817763 },
        next: { outs: 0, hit: 0, danger: 0.0688213629564655, volatility: 0.2765957446808511 },
        options: [
          { action: { kind: 'fold', to: 1510 }, freq: 3.029150263955671e-7, ev: 0, noise: 88.25825500488281, rangeFreq: 0.42005646228790283, response: null, allIn: false },
          { action: { kind: 'call', to: 7790 }, freq: 0.9999997019767761, ev: 11570.8515625, noise: 88.25825500488281, rangeFreq: 0.5799434781074524, response: null, allIn: true },
        ],
        rangeGrid:
          'iJ00103211060HE0PG00000000A0BG1000000000000300000000000060000000000000100000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
        strategyGrid: [
          '0Ly0zzz0zzzzlo0z0z00000000z000z0000000000000000000000000vyz00000000000yz000000000000z20000000000000L000000000000zz000000000000zz00000000000000000000000000000000000000000',
          'ze1z000z0000EBz0z00000000000zz000000000z00zzz0000000000041000000000000100000000000000x000000000000ze000000000000000000000000000000000000000000000000000000000000000000000',
        ],
        villains: [
          {
            seat: 2, position: 'BTN', name: 'Mara', combos: 7.331333573399888, width: 0.006781992204810258, beaten: 0.9984105662206726,
            classes: [
              { key: 'set', share: 0.0013600282540836108, beaten: 0 },
              { key: 'overpair', share: 0.7174320548613128, beaten: 0.9996802407646977 },
              { key: 'top-pair', share: 0.038225859347270054, beaten: 1 },
              { key: 'middle-pair', share: 0.13684653005656205, beaten: 1 },
              { key: 'weak-pair', share: 0.0002917912291685841, beaten: 1 },
              { key: 'ace-high', share: 0.062199132112667456, beaten: 1 },
              { key: 'nothing', share: 0.04364460413893545, beaten: 1 },
            ],
            grid:
              '0030112003000120500000000010p00000000000000100000000000000000000000000040000000000000C00000000000008000000000000000000000000000000000000000000000000000000000000000000000',
          },
        ],
      },
    ],
  },
};
