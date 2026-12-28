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
        { action: { kind: 'fold', to: 0 }, freq: 1, ev: 0, noise: 3, rangeFreq: 0.8469700217247009, response: null, allIn: false },
        { action: { kind: 'raise', to: 250 }, freq: 0, ev: -13.500000953674316, noise: 3, rangeFreq: 0.15302987396717072, response: { fold: 0.4890848994255066, raise: 0.29323750734329224, equityWhenCalled: 0.35385268926620483, equityWhenFolded: 0.5898563861846924 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '00000000206He000002zzzzzzz000001zzzzzzz0tK000zzzzzzzIzzz00zzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz9xzzzzzzzzzzzzvyzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        'zzzzzzzzxztiLzzzzzx0000000zzzzzy0000000z6fzzz0000000h000zz000000000000z0000000000000z0000000000000z0000000000000q20000000000004100000000000000000000000000000000000000000',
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
      inPosition: false, initiative: false, betFaced: 0.6, bettor: 4, tier: 'multiway', equity: 0.46596887707710266,
      rangeEquity: 0.42482107877731323, rank: 0.2895927601809955, offPolicy: false,
      nuts: { hero: 0.004524886877828055, villain: 0.020916212091160378 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 100 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.4342353641986847, response: null, allIn: false },
        { action: { kind: 'call', to: 250 }, freq: 1, ev: 67, noise: 9.297311782836914, rangeFreq: 0.42849791049957275, response: null, allIn: false },
        { action: { kind: 'raise', to: 1100 }, freq: 0, ev: 57.5, noise: 3, rangeFreq: 0.13726672530174255, response: { fold: 0.5179361701011658, raise: 0.08592744916677475, equityWhenCalled: 0.40615183115005493, equityWhenFolded: 0.5216429829597473 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '00000000000000000000000000000000000000000000000000000000000000000000000000020004I14100000000azzvjH0000000yzzzzy0000001zzzzzzyv00003zzzzzzzz00002zzzzzzzzxz001zzzzzzzzzzz0',
        '0000MzzzzTzzz0000Wzxzyzzzz0006XzzzzzzzzCYi03mzzstzzzzzwo04Jrizyzzzzzyy02akyxzzzrhyeuS06zzzzzP004Gbu0bzzzz100001zz0ezzl00000014z0zzw00000000zztzx0000000020zzy00000000000z',
        'zzzzd0000W000zzzzT02010000zzztS00000000nRHzwD0076000003Bzvg8H000000011zxPF10000400H4Xzt000000000075zO000000000000zL00D000000000z00000000000006000000000000000000000000000',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 520.9137260983698, width: 0.42523569477417944, beaten: 0.46596887707710266,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzjGzzzzzzzzzl200zzzzzzzzzx000z12zpzzzzz000z000001zzzh00z0000000zzy00k00000000zzN00000000000z0000000000000z0000000000000z',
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
      inPosition: true, initiative: false, betFaced: 0.6, bettor: 5, tier: 'multiway', equity: 0.772756040096283,
      rangeEquity: 0.3973851799964905, rank: 0.004524886877828055, offPolicy: false,
      nuts: { hero: 0.004524886877828055, villain: 0 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.8016976118087769, response: null, allIn: false },
        { action: { kind: 'call', to: 250 }, freq: 0, ev: 1005.5, noise: 10.824048042297363, rangeFreq: 0.08319876343011856, response: null, allIn: false },
        { action: { kind: 'raise', to: 750 }, freq: 1, ev: 1049, noise: 3, rangeFreq: 0.11510365456342697, response: { fold: 0.38631540536880493, raise: 0.21265943348407745, equityWhenCalled: 0.7431565523147583, equityWhenFolded: 0.8248465657234192 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '0000000000000000000zzzzzzz000000rzzzzzz001000azzzzzz0zxz00Dzzzzzzzzzzz02zzzzzzzzzzzz03zzzzzzzzzzzz01zzzzzzzzzzzz01zzzzzzzzzzzz00zzzzzzzzzzzz1zzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        '000rzW9CT01By000lxu0000000Jy0Mu30000000uyV0010000000e000023000000000000E000000000000r0000000000000b0000000000000T0000000000000u0000000000000y0000000000000000000000000000',
        'zzz80TqnWzyo1zzzE250000000g1zd5w800000050TzzyP000000L020zxj00000000000zj0000000000008w000000000000Oy000000000000Wy0000000000005z00000000000000000000000000000000000000000',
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
          seat: 5, position: 'CO', name: 'Nils', combos: 331.60392235126346, width: 0.27069707947041916, beaten: 0.772756040096283,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzq000zzzzzzzyvD000zzzzzzzy00000zzzzzzzz00000z000Jzzzl0000Z00000zzw00000000000zzZ00000000000zz000000000000zv000000000000z0000000000000k00000000000001',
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
      inPosition: false, initiative: false, betFaced: 0.6, bettor: 5, tier: 'multiway', equity: 0.5211580991744995,
      rangeEquity: 0.42482107877731323, rank: 0.1493212669683258, offPolicy: false,
      nuts: { hero: 0.004524886877828055, villain: 0 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 50 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.8149054050445557, response: null, allIn: false },
        { action: { kind: 'call', to: 250 }, freq: 0, ev: 3.5, noise: 10.057832717895508, rangeFreq: 0.042699553072452545, response: null, allIn: false },
        { action: { kind: 'raise', to: 1100 }, freq: 1, ev: 14, noise: 3, rangeFreq: 0.14239494502544403, response: { fold: 0.5118297338485718, raise: 0.1185842901468277, equityWhenCalled: 0.43976062536239624, equityWhenFolded: 0.602678120136261 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '0000000000EZZ000000zzzzzzz000000zzzzzzz002000mzzzzzz0zzz000zzzzzzzzzzz01zzzzzzzzzzzz0Rzzzzzzzzzzzz0wzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzzfzzzzzzzzzzzzzz',
        '0000hzxwu06OQ50020A000000080820000000005r2700000000060002000000000000020000000000000A000000000000000000000000000F0000000000000x0000000000000z0000000000000K00000000000000',
        'zzzzI0235zf20uzzxzp0000000rzrxzz0000000u7wszzD000000t000xzz00000000000xy000000000000pY000000000000z3000000000000k00000000000002000000000000000000000000000000000000000000',
      ],
      villains: [
        {
          seat: 1, position: 'BB', name: 'Kit', combos: 1225, width: 1, beaten: 0.5992293357849121,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 5, position: 'BTN', name: 'Nils', combos: 517.9960789731704, width: 0.4228539420189146, beaten: 0.5211580991744995,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzjGzzzzzzzzzl200zzzzzzzzzx000z12zpzzzzz000z000001zzzh00z0000000zzy00k00000000zzN00000000000z0000000000000z0000000000000z',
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
      inPosition: false, initiative: false, betFaced: 0.6, bettor: 5, tier: 'multiway', equity: 0.4083043336868286,
      rangeEquity: 0.35211512446403503, rank: 0.17043740573152338, offPolicy: false,
      nuts: { hero: 0.004524886877828055, villain: 0 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 1, ev: 0, noise: 3, rangeFreq: 0.9085736870765686, response: null, allIn: false },
        { action: { kind: 'call', to: 250 }, freq: 0, ev: -54.000003814697266, noise: 10.824048042297363, rangeFreq: 0.004560376517474651, response: null, allIn: false },
        { action: { kind: 'raise', to: 750 }, freq: 0, ev: -9.5, noise: 3, rangeFreq: 0.08686599880456924, response: { fold: 0.5104541778564453, raise: 0.21494939923286438, equityWhenCalled: 0.3134978115558624, equityWhenFolded: 0.598098874092102 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '00000uzzz187w00006zzzzzzzz0100jzzzzzzzzwzz0Szzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzzYzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        '201L100000000000000000000000000000000000000000000000000090000000000000C0000000000000N000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
        'xzyey5000yrs3zzzzt00000000zyzzG00000000300zX000000000000q0000000000000n00000000000004000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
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
          seat: 5, position: 'LJ', name: 'Nils', combos: 175.42353005940095, width: 0.14320288168114362, beaten: 0.4083043336868286,
          classes: [],
          grid:
            'zzzzzzzzxztiLzzzzzx0000000zzzzzy0000000z6fzzz0000000h000zz000000000000z0000000000000z0000000000000z0000000000000q20000000000004100000000000000000000000000000000000000000',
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
      inPosition: false, initiative: false, betFaced: 0.6, bettor: 3, tier: 'multiway', equity: 0.4578889012336731,
      rangeEquity: 0.24767178297042847, rank: 0.033182503770739065, offPolicy: false,
      nuts: { hero: 0, villain: 0 }, blockers: { value: 0, bluffs: 0.052351428911430076 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 100 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.6752550601959229, response: null, allIn: false },
        { action: { kind: 'call', to: 250 }, freq: 0, ev: 316.5, noise: 32.140316009521484, rangeFreq: 0.22643955051898956, response: null, allIn: false },
        { action: { kind: 'raise', to: 1350 }, freq: 1, ev: 542.5, noise: 3, rangeFreq: 0.09830538928508759, response: { fold: 0.38852596282958984, raise: 0.09351079910993576, equityWhenCalled: 0.585195004940033, equityWhenFolded: 0.6789342761039734 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '000000000000000000003JYgii0000000NUerux0000000Emyzzz00000000Jzzzzfzzza0000Zzzzzzzzzv00001zzzzzzzzz0000hzzzzzzzzM0000Bzzzzzzzzz0000zzzzzzzzzz000zzzzzzzzzzz00zzzzzzzzzzzz0',
        '00000yszzzzzz0000EyzwgRJHH00004yzcVL852lzz02JzlD1000zzzz03fzg0000K000P0fzzQ0000000040zzzy000000000qzzzI00000000dzzzzo000000000zzzz0000000000zzz00000000000zz000000000000z',
        'zzzzz17000000zzzzl10000000zzzzv10000000E00zxg00000000000zwK00000000000zK000000000000z000000000000090000000000000000000000000000000000000000000000000000000000000000000000',
      ],
      villains: [
        {
          seat: 3, position: 'CO', name: 'Theo', combos: 333.5254909256473, width: 0.27226570687807944, beaten: 0.6419259309768677,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzq000zzzzzzzyvD000zzzzzzzy00000zzzzzzzz00000z000Jzzzl0000Z00000zzw00000000000zzZ00000000000zz000000000000zv000000000000z0000000000000k00000000000001',
        },
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 100.46274636965245, width: 0.08201040519971628, beaten: 0.6482214331626892,
          classes: [],
          grid:
            '000rzW9CT01By000lxu0000000Jy0Mu30000000uyV0010000000e000023000000000000E000000000000r0000000000000b0000000000000T0000000000000u0000000000000y0000000000000000000000000000',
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
      equity: 0.5012452006340027, rangeEquity: 0.4230867028236389, rank: 0.18679708565498274, offPolicy: false,
      nuts: { hero: 0.032964191586173426, villain: 0.12673956073392786 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 1100 }, freq: 0, ev: 0, noise: 6, rangeFreq: 0.6044297218322754, response: null, allIn: false },
        { action: { kind: 'call', to: 10000 }, freq: 1, ev: 1149.9658203125, noise: 6, rangeFreq: 0.395570307970047, response: null, allIn: true },
      ],
      rangeGrid:
        'zzzzd0000W000zzzzT02010000zzztS00000000nRHzwD0076000003Bzvg8H000000011zxPF10000400H4Xzt000000000075zO000000000000zL00D000000000z00000000000006000000000000000000000000000',
      strategyGrid: [
        '0000zzzzzzzzz00zzzzzzzzzzz0z0zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        'zzzz000000000zz00000000000z0z0000000000000z0000000000000z0000000000000z00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 41.65882408618927, width: 0.03400720333566471, beaten: 0.5012452006340027,
          classes: [],
          grid:
            'zz000006HEi956z000403B2000T0D00150000001P0c00000000050805000000000000080000000000000000000000000000000000000000010000000000000N000000000000000000000000000000000000000000',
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
      tier: 'solver', equity: 0.3726426959037781, rangeEquity: 0.5684212446212769, rank: 0.7952478914199957,
      offPolicy: false,
      nuts: { hero: 0.18369875259066765, villain: 0.09526104203426192 }, blockers: { value: 0, bluffs: 0.03192292221994786 },
      next: { outs: 6, hit: 0.1276595744680851, danger: 0, volatility: 0.14893617021276595 },
      options: [
        { action: { kind: 'check', to: 0 }, freq: 0.2905343174934387, ev: 209.00132751464844, noise: 6.541839122772217, rangeFreq: 0.1438058763742447, response: null, allIn: false },
        { action: { kind: 'bet', to: 180 }, freq: 0.7027708888053894, ev: 214.24256896972656, noise: 6.102514743804932, rangeFreq: 0.6780442595481873, response: { fold: 0.44671085476875305, raise: 0.141770139336586, equityWhenCalled: 0.24521812796592712, equityWhenFolded: 0.5304685235023499 }, allIn: false },
        { action: { kind: 'bet', to: 410 }, freq: 0.006694788578897715, ev: 199.61990356445312, noise: 6.32138204574585, rangeFreq: 0.178152397274971, response: { fold: 0.5753844976425171, raise: 0.07823638617992401, equityWhenCalled: 0.18130987882614136, equityWhenFolded: 0.5138399600982666 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzjGzzzzzzzzzl200zzzzzzzzzx000z12zpzzzzz000z000001zzzh00z0000000zzy00k00000000zzN00000000000z0000000000000z0000000000000z',
      strategyGrid: [
        '11P6CM0QA67151000150ODMK05a0MJ6A139CN4H80BU626124112D417C7H6A228BNE1101C43332D0055HN1521C014Y00149H935M71O0000A6D8F3320000001FVC2X000000000263Y1000000002302200000000000Q',
        'rlZslacKXjXsmqgbccsOUlWcqmOjbNpUmrokWteoWXUWYklpgessjguNicgohspbhakmgnkkFicOpdVFVpfaYsxsdiwmM00xFohLrlYsra0000pdlaPure000000ydPPuMq00000000kkrFr00000000uscsq00000000000T',
        '7D1124NFI9M688JONM2b7264981G1I5LC5335132TI1NP9D8FK652F5V5G25858G621CICE2hFKX88UkQ532R105BG295001g21V59517100001G1HL25I000000175O45800000000D95C70000000034M47000000000006',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 409.18567533092573, width: 0.3785251390665363, beaten: 0.32191927868922593,
          classes: [
            { key: 'set', share: 0.00786561177728866, beaten: 0 },
            { key: 'two-pair', share: 0.022668364350424984, beaten: 0 },
            { key: 'top-pair', share: 0.09064085714703925, beaten: 0 },
            { key: 'middle-pair', share: 0.125488978337804, beaten: 0 },
            { key: 'weak-pair', share: 0.12408660302075197, beaten: 0 },
            { key: 'ace-high', share: 0.22573288751495624, beaten: 0 },
            { key: 'nothing', share: 0.4035166978517349, beaten: 0.7977842810547322 },
          ],
          grid:
            '0000LoqtyPren0000Fvmqnsaev0006RoljuuptwCPh02cqllrpoxqbtX04FXYvugxewwtx02XbxwwyriYvarI04nbfxyO004GSs0Stryy100001yq0ddyj00000014w0ayp00000000yjeue0000000010low00000000000w',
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
      tier: 'solver', equity: 0.6042892336845398, rangeEquity: 0.4292907416820526, rank: 0.22881412095784304,
      offPolicy: false,
      nuts: { hero: 0.09905337675593724, villain: 0.18791195022141965 }, blockers: { value: 0.08324563300962906, bluffs: 0 },
      next: { outs: 0, hit: 0, danger: 0.09677929466697041, volatility: 0.14893617021276595 },
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 0.003470039926469326, ev: 0, noise: 15.52694320678711, rangeFreq: 0.43082040548324585, response: null, allIn: false },
        { action: { kind: 'call', to: 180 }, freq: 0.8289036154747009, ev: 215.99722290039062, noise: 14.112454414367676, rangeFreq: 0.41805019974708557, response: null, allIn: false },
        { action: { kind: 'raise', to: 730 }, freq: 0.1676263064146042, ev: 216.29917907714844, noise: 14.903027534484863, rangeFreq: 0.1511288434267044, response: { fold: 0.43920817971229553, raise: 0.03922681510448456, equityWhenCalled: 0.44718727469444275, equityWhenFolded: 0.8048807382583618 }, allIn: false },
      ],
      rangeGrid:
        '0000LxdwvStbx0000Pgsrisudn0006VZhquutgtCIf02atrmmvhulvvi03Edbtwovlpywo01IXnvixlkYvVpC02krllxO004FVr0Iwoyy100001yw0Xoxk00000014r0rwp00000000xvkyk0000000020onx00000000000v',
      strategyGrid: [
        '0000100GGGG0E00000000000001004ES0ieoY0g00507K0Pehj0i20fM0E0MXst0l90zwg00UVev0u0000000000000x000vw00frx0yw000000z0ZW0vu000000zz1O0jo00000000y20m0000000000000m000000000001',
        '00zzxxhgVOUq70407em0ntxy0uy0zvYVhBG9Jw9z6uzSUnSFAAwBtiFMzDq4344h6np023ytH652o1n0vuyy0fphh0l2s0001cz421o12w0000h0z65i2300000000yBj27000000001xH1p00000000nK0U100000000000x',
        'zz0012I4ELF9ezvzsLDzC621z50z00C2I65282A0t00RAC8687364H5H0Y9YP32I83A01G16DPG1B4Cz4411zKAIIzE070032N0G61B0130000I00JPH32000000000QGE40000000001iCA00000000CfzVC000000000001',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 303.7806236043689, width: 0.28101815319553086, beaten: 0.683528879040069,
          classes: [
            { key: 'set', share: 0.012993517766902784, beaten: 0 },
            { key: 'two-pair', share: 0.0072464836470055565, beaten: 0 },
            { key: 'overpair', share: 0.015510796496151575, beaten: 0 },
            { key: 'top-pair', share: 0.15992052985433441, beaten: 0 },
            { key: 'middle-pair', share: 0.13598955218867637, beaten: 0.11169798523981359 },
            { key: 'weak-pair', share: 0.08722651554195666, beaten: 1 },
            { key: 'ace-high', share: 0.22899981178029621, beaten: 1 },
            { key: 'nothing', share: 0.35211279272467644, beaten: 1 },
          ],
          grid:
            'mkkXe6rZijOvakhiZqoZufafmkgcaagepVKYlqeeRkkTcvdSjYfBceblRPiWgY100HZqePkrOZb000R02iRPOrwt000q0000018TaS00s0000000wSY00N00000000mgL00000000000d0000000000000T0000000000000Y',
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
      tier: 'solver', equity: 0.5130956172943115, rangeEquity: 0.44407638907432556, rank: 0.30622070510469174,
      offPolicy: false,
      nuts: { hero: 0.02740757680083956, villain: 0.1688639036408605 }, blockers: { value: 0, bluffs: 0 },
      next: { outs: 15, hit: 0.3191489361702128, danger: 0, volatility: 0.3191489361702128 },
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 0.00001848651845648419, ev: 0, noise: 12.64838695526123, rangeFreq: 0.412175714969635, response: null, allIn: false },
        { action: { kind: 'call', to: 180 }, freq: 0.8113726377487183, ev: 367.47833251953125, noise: 12.547341346740723, rangeFreq: 0.48494839668273926, response: null, allIn: false },
        { action: { kind: 'raise', to: 730 }, freq: 0.18860891461372375, ev: 360.2095031738281, noise: 13.289804458618164, rangeFreq: 0.10287574678659439, response: { fold: 0.474251389503479, raise: 0.13165049254894257, equityWhenCalled: 0.4126361012458801, equityWhenFolded: 0.6244634389877319 }, allIn: false },
      ],
      rangeGrid:
        '0000MwwurRmlv0000Tbmiovlqo0006VvrtrqyjrCOY02jyvrqxpuuvoi04Gjgxxsuufwvv02ZUqmmwsnfyYrP06xtsrrL004Fat0byvuu100001yw0duyh00000014t0ioo00000000xuTvr0000000020khs00000000000n',
      strategyGrid: [
        '001230WeiWe0X0000000000000100000poooi0n200000kjjkj0j400000gejkk0k0000000000100i0twl01kklo3qo000p0y1jkk0mn00000zp1jj0jf000000zw2g0to00000000k30l0000000000001l000000000003',
        '00yxwySCCPArG00Mup0onsuk5yyAzlmz9568Dn3wkrzmyCAACBxAurskzzEECEFrAz0zzz0wzyyy0zEu001xyBD54s4Am002y0y7FFtD9u000000yCGxFF00000000x5v54000000000vqCy00000000un0u200000000000f',
        'zz00012853B8Czzd5AzBC75Fu10p0EC006444BA0F80D13662516187F0047411850z000z30010z03563E1042A7551D008010800603500000A040204000000030E41700000000E1920000000005Cz4C00000000000H',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 185.99368938489351, width: 0.17205706696104858, beaten: 0.1507530156234758,
          classes: [
            { key: 'set', share: 0.027305225648563667, beaten: 0 },
            { key: 'two-pair', share: 0.015353245285883279, beaten: 0 },
            { key: 'overpair', share: 0.009907636260011402, beaten: 0 },
            { key: 'top-pair', share: 0.13876014454104957, beaten: 0 },
            { key: 'middle-pair', share: 0.17221337346985488, beaten: 0 },
            { key: 'weak-pair', share: 0.08662096131263436, beaten: 0 },
            { key: 'flush-draw', share: 0.0494236618231229, beaten: 0.22772139554111942 },
            { key: 'ace-high', share: 0.18257894897223556, beaten: 0 },
            { key: 'nothing', share: 0.3178368026866444, beaten: 0.438898797122287 },
          ],
          grid:
            'JZDIJg3TKSJTSRlPbPI7QQCOMTALAOJdJFIJJZCKQQQMcagaOYFANQELV6SbkX100aDYR7mGaWH000501LQ91dud000b000001IYSQ00S0000000Jih00I00000000TV700000000000h000000000000090000000000000A',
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
      equity: 0.038157034665346146, rangeEquity: 0.22374214231967926, rank: 0.9769472527122144, offPolicy: false,
      nuts: { hero: 0.011341061987395132, villain: 0.05646937271444472 }, blockers: { value: 0, bluffs: 0.06770450321248545 },
      next: { outs: 0, hit: 0, danger: 0, volatility: 0.06382978723404255 },
      options: [
        { action: { kind: 'check', to: 0 }, freq: 1, ev: 0, noise: 28.674579620361328, rangeFreq: 0.9775453805923462, response: null, allIn: false },
        { action: { kind: 'bet', to: 260 }, freq: 0, ev: -99.48229217529297, noise: 29.44261932373047, rangeFreq: 0.022451287135481834, response: { fold: 0.1441453993320465, raise: 0.3682275414466858, equityWhenCalled: 0.04913743585348129, equityWhenFolded: 0.2640433609485626 }, allIn: false },
        { action: { kind: 'bet', to: 600 }, freq: 0, ev: -209.6005859375, noise: 37.46876907348633, rangeFreq: 0.0000032763980470917886, response: { fold: 0.2782507836818695, raise: 0.29989248514175415, equityWhenCalled: 0.04418782889842987, equityWhenFolded: 0.21794718503952026 }, allIn: false },
      ],
      rangeGrid:
        '00000yszzzzzz0000EyzwgRJHH00004yzcVL852lzz02JzlD1000zzzz03fzg0000K000P0fzzQ0000000040zzzy000000000qzzzI00000000dzzzzo000000000zzzz0000000000zzz00000000000zz000000000000z',
      strategyGrid: [
        'qzzzzzizzzzzzzzzzqvzzzzzzzzzzxzzzzzzzzzzyzzzzzzzzz00ztzzzzzzz0000z0zzzzzzzz000t0000zzzzzzzzz00000zzzznz00000000zzzxzz000000000zzqP000000000zzzs00000000000zz000000000000z',
        '000000H0000000000940000000000200000000001000000000000600000000000000000000000060000000000000000000000C000000000000200000000000009a000000000000700000000000000000000000000',
        '9000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
      ],
      villains: [
        {
          seat: 3, position: 'CO', name: 'Theo', combos: 288.2117634220049, width: 0.2666158773561562, beaten: 0.14501864137969483,
          classes: [
            { key: 'set', share: 0.031227039081059425, beaten: 0 },
            { key: 'two-pair', share: 0.03822080731419733, beaten: 0 },
            { key: 'top-pair', share: 0.23333877778057716, beaten: 0 },
            { key: 'middle-pair', share: 0.16148256958394488, beaten: 0 },
            { key: 'weak-pair', share: 0.17185076443605732, beaten: 0 },
            { key: 'nothing', share: 0.3638800418041639, beaten: 0.3985342000640481 },
          ],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzq000zzzzzzzyvD000zzzzzzzy00000zzzzzzzz00000z000Jzzzl0000Z00000zzw00000000000zzZ00000000000zz000000000000zv000000000000z0000000000000k00000000000001',
        },
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 79.39215737301856, width: 0.07344325381407822, beaten: 0.01580637202610864,
          classes: [
            { key: 'set', share: 0.03704618179679314, beaten: 0 },
            { key: 'two-pair', share: 0.0005927389556713388, beaten: 0 },
            { key: 'top-pair', share: 0.34280069141586383, beaten: 0 },
            { key: 'middle-pair', share: 0.2894047917163698, beaten: 0 },
            { key: 'weak-pair', share: 0.19427019314358512, beaten: 0 },
            { key: 'nothing', share: 0.13588540297171675, beaten: 0.11632133901386436 },
          ],
          grid:
            '000rzW9CT01By000lxu0000000Jy0Mu30000000uyV0010000000e000023000000000000E000000000000r0000000000000b0000000000000T0000000000000u0000000000000y0000000000000000000000000000',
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
      equity: 0.28691694140434265, rangeEquity: 0.3505106270313263, rank: 0.41796613043309966, offPolicy: false,
      nuts: { hero: 0.029678068382225135, villain: 0.021544998347712487 }, blockers: { value: 0, bluffs: 0.08364291129843182 },
      next: { outs: 2, hit: 0.0425531914893617, danger: 0, volatility: 0.2978723404255319 },
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 1, ev: 0, noise: 108.22557830810547, rangeFreq: 0.5263563990592957, response: null, allIn: false },
        { action: { kind: 'call', to: 400 }, freq: 0, ev: -88.62722778320312, noise: 122.09896850585938, rangeFreq: 0.19900064170360565, response: null, allIn: false },
        { action: { kind: 'raise', to: 1360 }, freq: 0, ev: -151.57980346679688, noise: 137.99481201171875, rangeFreq: 0.27464285492897034, response: { fold: 0.3106374442577362, raise: 0, equityWhenCalled: 0.24399881064891815, equityWhenFolded: 0.7230403423309326 }, allIn: false },
      ],
      rangeGrid:
        '000rzW9CT01By000lxu0000000Jy0Mu30000000uyV0010000000e000023000000000000E000000000000r0000000000000b0000000000000T0000000000000u0000000000000y0000000000000000000000000000',
      strategyGrid: [
        '00000000000000zkcKkkkkfkkk0mhjQkkkkYkkk0snuzkkkkek000LHw0hKRb000000zzrzkkkI00000000zdkkdkkk000000zzkTkk00000000zzfkkk0000000000eff000000000kz0000000000000y8000000000000Y',
        '0Bfz0fKc0UaKE6002f00000000x0I0T00007000s0050000010000eD00I0040000s00080000N000E000000002000z00000000B00000000000000000000000000100000000000800000000000000000000000000000',
        'zoK0zKfNzVPflt0FL0FFFFKFFF2D0G5FFFFKFFF77C00FFFFKF00z0W3z0fYK0000700000FFFK000l00000MFFKFFF00000000FKFF0000000000KFFF000000000zKKK00000000070zz000000000001r000000000000R',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 203.75727307633497, width: 0.1884896143166836, beaten: 0.8713969484130427,
          classes: [
            { key: 'set', share: 0.013530052523320719, beaten: 0 },
            { key: 'two-pair', share: 0.01837186403184126, beaten: 0 },
            { key: 'top-pair', share: 0.09670113503179531, beaten: 0 },
            { key: 'middle-pair', share: 0.1572199876014358, beaten: 1 },
            { key: 'weak-pair', share: 0.217273569162734, beaten: 1 },
            { key: 'flush-draw', share: 0.0837930338007364, beaten: 1 },
            { key: 'nothing', share: 0.41311035784813654, beaten: 1 },
          ],
          grid:
            '00000TimdCupt0000BvuoaMFCD00003ssaVH852Nwm02FobD1000Yxxw03YZe0000E000O0fuzJ0000000040yysx000000000nzrtH00000000dylyzn000000000uhch0000000000yll00000000000rc000000000000z',
        },
        {
          seat: 5, position: 'CO', name: 'Nils', combos: 30.310907479002708, width: 0.02803969239500713, beaten: 0.4253764496857304,
          classes: [
            { key: 'set', share: 0.024133446348421565, beaten: 0 },
            { key: 'two-pair', share: 0.016362409869957305, beaten: 0 },
            { key: 'top-pair', share: 0.5125528847786681, beaten: 0 },
            { key: 'middle-pair', share: 0.11038453195348799, beaten: 0.8045486180408558 },
            { key: 'weak-pair', share: 0.18537125312948233, beaten: 1 },
            { key: 'flush-draw', share: 0.08778081745635191, beaten: 1 },
            { key: 'nothing', share: 0.06341465646363073, beaten: 1 },
          ],
          grid:
            '3AB51SGBD41DHD247430008000C54B132411000M4433B44000003232265C00000J0002B121000090000031100000000000C0C0000000000045000000000000A300000000000000000000000000C00000000000000',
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
      betFaced: 0.6496350364963503, bettor: 2, tier: 'solver', equity: 0.599120557308197,
      rangeEquity: 0.40368467569351196, rank: 0.05577953802715959, offPolicy: false,
      nuts: { hero: 0.02801609929080112, villain: 0.20153292243336657 }, blockers: { value: 0, bluffs: 0 },
      next: { outs: 0, hit: 0, danger: 0.13962320883496343, volatility: 0.6382978723404256 },
      options: [
        { action: { kind: 'fold', to: 410 }, freq: 1.0583210752201921e-8, ev: 0, noise: 66.64805603027344, rangeFreq: 0.47905808687210083, response: null, allIn: false },
        { action: { kind: 'call', to: 1300 }, freq: 0.6130443811416626, ev: 681.0230712890625, noise: 63.631553649902344, rangeFreq: 0.3953661322593689, response: null, allIn: false },
        { action: { kind: 'raise', to: 3190 }, freq: 0.386955589056015, ev: 571.3843994140625, noise: 58.266807556152344, rangeFreq: 0.12557609379291534, response: { fold: 0.4406365752220154, raise: 0.42553842067718506, equityWhenCalled: 0.42477738857269287, equityWhenFolded: 0.8204396367073059 }, allIn: false },
      ],
      rangeGrid:
        'QCO8Kk6POeISU6ajfhg2JQbCRZUhdTicDMQDCXV4UTvbO9oQMD63LenSw44bTH100qdbG3OUA8D00030032Ue344000O0000000S1800V000000015A00U000000002A500000000000t0000000000000D0000000000000a',
      strategyGrid: [
        '0GeJO5KSWl1gax0ill15eci1dhzw0GQ4Fplc1nlzxG003Javt0rryvP00DY0Vm1ld313AO00G2I0edPIaXY00Hbw0puyv000Ukx0C7kkzw0000j0t45vkz000000H5z7me600000000M0KNz00000000zLukz00000000000z',
        'eiKXDndHIABJF0mGEAxqEGCGLG00ihWsYAENSCD00fjvuQO3457600SvGhFqRD3ELqvtkUbTfkgFGDYP462USf80T420000wTA0ym9EF0000003z2uG3D0000000bu08CKG000000003XIB000000000013A0000000000000',
        'L20AO72GA4o0A2D11514775i1303H233C000W01024G42G212u130484j5C930w0153368OW4D0k592IMMPVX3G2W641400325111j11020000D040e030000000700j11d00000000aSMS0000000000d350000000000000',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 19.810156930931498, width: 0.018325769593831174, beaten: 0.7231504905305663,
          classes: [
            { key: 'set', share: 0.137952223715121, beaten: 0 },
            { key: 'two-pair', share: 0.1388972857543127, beaten: 0 },
            { key: 'top-pair', share: 0.11452988089629759, beaten: 1 },
            { key: 'middle-pair', share: 0.15446934512508942, beaten: 1 },
            { key: 'weak-pair', share: 0.08453359508318181, beaten: 1 },
            { key: 'flush-draw', share: 0.17214063937049703, beaten: 1 },
            { key: 'straight-draw', share: 0.039051638837698834, beaten: 1 },
            { key: 'ace-high', share: 0.007848809653078284, beaten: 1 },
            { key: 'nothing', share: 0.15057658156472334, beaten: 1 },
          ],
          grid:
            '0000031000000000000020002000012123012650070014713A630030000D40540802100153451110341NF01A9530000224003411000000001020000000000000000000000002f1200000000000000000000000000',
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
      tier: 'solver', equity: 0.8354787230491638, rangeEquity: 0.4467755854129791, rank: 0.10337650807535603,
      offPolicy: false,
      nuts: { hero: 0.1279238145203316, villain: 0.09840354738170673 }, blockers: { value: 0, bluffs: 0 },
      next: { outs: 0, hit: 0, danger: 0.08629227591623465, volatility: 0.6086956521739131 },
      options: [
        { action: { kind: 'check', to: 0 }, freq: 0.00023454631445929408, ev: 1165.2923583984375, noise: 9.616551399230957, rangeFreq: 0.5626363754272461, response: null, allIn: false },
        { action: { kind: 'bet', to: 360 }, freq: 0.19669872522354126, ev: 1255.2060546875, noise: 6.140504837036133, rangeFreq: 0.21261727809906006, response: { fold: 0.2280997782945633, raise: 0.09442169219255447, equityWhenCalled: 0.8076865673065186, equityWhenFolded: 0.92952960729599 }, allIn: false },
        { action: { kind: 'bet', to: 730 }, freq: 0.7986067533493042, ev: 1264.7989501953125, noise: 9.144146919250488, rangeFreq: 0.1704978346824646, response: { fold: 0.40704870223999023, raise: 0.06259147822856903, equityWhenCalled: 0.7669222950935364, equityWhenFolded: 0.9353460073471069 }, allIn: false },
        { action: { kind: 'bet', to: 1270 }, freq: 0.00445996830239892, ev: 1224.199951171875, noise: 9.408140182495117, rangeFreq: 0.05424845218658447, response: { fold: 0.5682470202445984, raise: 0.030466467142105103, equityWhenCalled: 0.7108376026153564, equityWhenFolded: 0.9301812648773193 }, allIn: false },
      ],
      rangeGrid:
        'JKM3cLJCJ8HJ4MO8GLh4cCJLI6VACRBKEYDVQFRAEL7HULGRNOK7TJIJPeWgXZ100TgKNdLVMeb0009005UM6LEX000A0000004UUD00M00000004dZ00D000000008SG0000000000080000000000000T00000000000007',
      strategyGrid: [
        'CclDfqGTLOBA6X9MSVG2mTVSWAaKQYthDjXZTSKTWTfwdnPYXOYKYSan4z7zyyxx2fTfRwstXNiQ20TesyRq2wfsnq0Yq00zcvpFMI70Pf0000jFZIEH0W00000000wDGUK000000000nB0H0000000000e03000000000001',
        'LA88J5EBDAFF8DXLHGQrDWTWRjANRF67U69CHB7IHGJ3GARIKQG6PIKB50H0000066K5E104DE7C502J00C4b3H5A7Y99000D28IIG40AK00007PPLKI09000000002LG790000000005F07000000000050400000000000C',
        'QB5I04MHNKRSQD9GFAI60011149H7809D7BACILBCE006176677G2B40e0a00000j9B6C132CL8L80M271L5L03211QF0000723QIK40J000002J1IKH0D000000000JICJ0000000006H0M000000000070J00000000000i',
        '121N01A44787L1920410000002611401547534E311101124344J0410D01000127509713034220080001010000003000030033700700000010479070000000008BCD0000000001I0F000000000090Z000000000004',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 155.7340229176957, width: 0.1504676549929427, beaten: 0.8878639451260555,
          classes: [
            { key: 'flush', share: 0.11213605487394455, beaten: 0 },
            { key: 'set', share: 0.0008150512335651567, beaten: 1 },
            { key: 'two-pair', share: 0.03777499922911723, beaten: 1 },
            { key: 'top-pair', share: 0.17762996820558957, beaten: 1 },
            { key: 'middle-pair', share: 0.2960479689084619, beaten: 1 },
            { key: 'weak-pair', share: 0.16333167621521663, beaten: 1 },
            { key: 'flush-draw', share: 0.053790936198257304, beaten: 1 },
            { key: 'straight-draw', share: 0.06256925492814966, beaten: 1 },
            { key: 'ace-high', share: 0.03083740232249109, beaten: 1 },
            { key: 'nothing', share: 0.06506668788520686, beaten: 1 },
          ],
          grid:
            '0000MPaKF4EG800000v0alojan0003Ufg8A6550CTN02MwE55590t0sk040nbvpos1rcQq01DOBCE0y6XtAm005XRK01E0044Mo06A8001000002W09D0100000000U0C0100000000089040000000000J03000000000003',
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
      tier: 'solver', equity: 0.3248455822467804, rangeEquity: 0.43997636437416077, rank: 0.5038087318928695,
      offPolicy: false,
      nuts: { hero: 0.19906067819759904, villain: 0.10825347628016178 }, blockers: { value: 0, bluffs: 0.2822953940378141 },
      next: { outs: 15, hit: 0.32608695652173914, danger: 0, volatility: 0.32608695652173914 },
      options: [
        { action: { kind: 'check', to: 0 }, freq: 0.04509277641773224, ev: 411.1971435546875, noise: 6.005039215087891, rangeFreq: 0.5543800592422485, response: null, allIn: false },
        { action: { kind: 'bet', to: 360 }, freq: 0.05473371595144272, ev: 437.3216857910156, noise: 7.231227874755859, rangeFreq: 0.10420501232147217, response: { fold: 0.2676755487918854, raise: 0.08022531867027283, equityWhenCalled: 0.2961723506450653, equityWhenFolded: 0.4032917320728302 }, allIn: false },
        { action: { kind: 'bet', to: 730 }, freq: 0.48373734951019287, ev: 448.76165771484375, noise: 6.8038716316223145, rangeFreq: 0.15651877224445343, response: { fold: 0.4442184567451477, raise: 0.04262091964483261, equityWhenCalled: 0.2782785892486572, equityWhenFolded: 0.38310760259628296 }, allIn: false },
        { action: { kind: 'bet', to: 1270 }, freq: 0.4164361357688904, ev: 445.30413818359375, noise: 7.276554584503174, rangeFreq: 0.1848965287208557, response: { fold: 0.5885639190673828, raise: 0.02147875912487507, equityWhenCalled: 0.25498804450035095, equityWhenFolded: 0.37367957830429077 }, allIn: false },
      ],
      rangeGrid:
        'OVSWMFYIDNNjTYpNVZdPFFFYTMbXBLLOQLLJOSUXZRMLcacQJQM7GbMQQRLXaV100FaRmVRKWeU000a11UJFTpnR000N0000016aeT00Q00000002YX00P00000000QPD00000000000k0000000000000C0000000000000r',
      strategyGrid: [
        '0AspiBG7TcTnTB008Kb0hy0u0yz0yKSGpcgRhjey5OzRUpdfYkhWyFbagavfgghvVNbPQaNzcLlgyAG0ffrz0zz0z0zCa00emzzJpmrCMu0000zNzkFcLs000000000p0NU000000000yu6z000000000R0rP00000000000z',
        '1A1211S23B0A08R68881D042110A169BAA8F3501A6078AAA74220A5AC447651202C875B0320100T2JK8020000003F00B100516004300000506C001000000001211000000000000100000000010000000000000000',
        'HK457IHHF9624PYJJJB651D3X00M0NGH169CC340JM0CD04567030N79670356715I8CGBR0440401G910006003000DA004200A5400D200000B03J04200000000I112300000000000C00000000010203000000000000',
        'hL13AV0ZE3Q0SI0ZPF4r00i0Q00T0C8I072738I0R90FB076E5GO0DB70E0A78A1PI4GDA00GZDE1J0o0000r00v000W0006A00R4383M000000L06FN5400000000g7xZT00000000004B000000000w0x8X000000000000',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 165.78235510862112, width: 0.16017618851074505, beaten: 0.0644952931753557,
          classes: [
            { key: 'set', share: 0.013159191539946921, beaten: 0 },
            { key: 'two-pair', share: 0.023181199425915306, beaten: 0 },
            { key: 'top-pair', share: 0.18643630252315171, beaten: 0 },
            { key: 'middle-pair', share: 0.24051093332112825, beaten: 0 },
            { key: 'weak-pair', share: 0.27594643674803726, beaten: 0 },
            { key: 'flush-draw', share: 0.052182260485494514, beaten: 0.5737571180396017 },
            { key: 'straight-draw', share: 0.00014383933117947343, beaten: 1 },
            { key: 'ace-high', share: 0.1705884261874367, beaten: 0 },
            { key: 'nothing', share: 0.03785141043770988, beaten: 0.909120956320937 },
          ],
          grid:
            '0000JmSOO8JeH0000Hd0nnUm0x0003CAe0672j1A9A002s5021n0mi7601E7574T6fo0030124H9k5X0UkYn103dc0e5L0010Tp0B9qB31000010p06n5100000000i0iE4000000000lWCp00000000100H300000000000g',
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
      betFaced: 0.4945054945054945, bettor: 4, tier: 'solver', equity: 0.24584339559078217,
      rangeEquity: 0.4669729471206665, rank: 0.9132721475327221, offPolicy: false,
      nuts: { hero: 0.03818122225573513, villain: 0.3192328323261312 }, blockers: { value: 0, bluffs: 0.03479438369709631 },
      next: { outs: 9, hit: 0.1956521739130435, danger: 0, volatility: 0.6086956521739131 },
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 0.21541878581047058, ev: 0, noise: 14.270770072937012, rangeFreq: 0.3425750434398651, response: null, allIn: false },
        { action: { kind: 'call', to: 450 }, freq: 0.2524416446685791, ev: -10.765625, noise: 27.176177978515625, rangeFreq: 0.5885413289070129, response: null, allIn: false },
        { action: { kind: 'raise', to: 1720 }, freq: 0.5321395397186279, ev: 12.56304931640625, noise: 33.153812408447266, rangeFreq: 0.06888308376073837, response: { fold: 0.4763551652431488, raise: 0.04074951633810997, equityWhenCalled: 0.16736504435539246, equityWhenFolded: 0.33211255073547363 }, allIn: false },
      ],
      rangeGrid:
        '0000IfOPG8Mk70000L0bkckn2g0005LmHC6JBQ6ALT02jA92A7T2UoOb044B582B5p0nsw01TenwAqIg000pH00A9q6HC000E0p015qAC1000000t01i2600000000q0m92000000000reAr00000000100O200000000000G',
      strategyGrid: [
        '0006G6UVhfWpn000000000000000000000000004000000000000H000000000000300000XLEKQ0Sz00zzUzXMGHjMz000zGzzEJGjPz000000zykDfIz0000000zzoeXz00000000zzdaZ00000000wu0Vz00000000000z',
        'zzztjtUSAEEA6zF1kw4ywzyzIzzDSvwizyzyyzyvlxzSzp1048z4gvwQzzXJD9IzYw4qxy3RelfXwV0zt00U0DHGSGX0x000i00FNRGT0z00000014TKU00000000008LK00000000000MLQ00000000133U0000000000000',
        '0000100286F060kyF3v13010h00mX43H01011010E20X0Axzvr0v243Z00Sgmqh0R0v921w01012310060010FMUG0602000200WJI07000000000BI0D0000000000308000000000000410000000022w00000000000000',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 18.93455220204754, width: 0.018294253335311633, beaten: 0.04113644933267132,
          classes: [
            { key: 'straight', share: 0.03186332412105762, beaten: 0 },
            { key: 'set', share: 0.04842683763836409, beaten: 0 },
            { key: 'two-pair', share: 0.11175172406016459, beaten: 0 },
            { key: 'overpair', share: 0.02979641497904823, beaten: 0 },
            { key: 'top-pair', share: 0.16746167057433298, beaten: 0 },
            { key: 'middle-pair', share: 0.15805795234386502, beaten: 0 },
            { key: 'weak-pair', share: 0.10044291405880747, beaten: 0 },
            { key: 'flush-draw', share: 0.03411013337218553, beaten: 0.0037206159567500395 },
            { key: 'ace-high', share: 0.14443913732406294, beaten: 0 },
            { key: 'nothing', share: 0.1736498915281115, beaten: 0.23616218970986813 },
          ],
          grid:
            '63341111023033D1573022140133456630055834425303212130165240841100002900100000001003300012000100000000110000000000012002000000000810000000000000000000000000000000000000007',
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
      tier: 'solver', equity: 0.3498888611793518, rangeEquity: 0.37755075097084045, rank: 0.21638623051168313,
      offPolicy: false,
      nuts: { hero: 0.12288259698240495, villain: 0.6582552582815324 }, blockers: { value: 0.04553129826922975, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 0.0002838365326169878, ev: 0, noise: 0.029294203966856003, rangeFreq: 0.5705629587173462, response: null, allIn: false },
        { action: { kind: 'call', to: 910 }, freq: 0.9996938109397888, ev: 45.19683837890625, noise: 0.027170447632670403, rangeFreq: 0.3560120165348053, response: null, allIn: false },
        { action: { kind: 'raise', to: 2280 }, freq: 0.000014829900464974344, ev: 7.75079345703125, noise: 0.03130945563316345, rangeFreq: 0.03299761936068535, response: { fold: 0.5610995292663574, raise: 0.1464708298444748, equityWhenCalled: 0.006905204150825739, equityWhenFolded: 0.6181755065917969 }, allIn: false },
        { action: { kind: 'raise', to: 3640 }, freq: 0.000007558058769063791, ev: 5.09014892578125, noise: 0.06041334569454193, rangeFreq: 0.04042763262987137, response: { fold: 0.6698809862136841, raise: 0.12881682813167572, equityWhenCalled: 0.004921900108456612, equityWhenFolded: 0.5198893547058105 }, allIn: false },
      ],
      rangeGrid:
        'C3LP88BA8hK1C418FH5WLB791AG6A7ER0EI6H1BGE64IGDRJ8F62CI9CLEQJ8C000C2M755QB9O000E10GRLEFf2000G000000Z9X30090000000CQ900P000000000C000000000000A0000000000000000000000000003',
      strategyGrid: [
        'T10rxs0xyAxZl100uaz0jA0I0A000SHz0qM0U0DpfUnxxTyyzyzxaPFmZvMyyzz00pwophqYtpz000000GBO0KC0200ey00zuMcnzl00l000008fnznz0D000000fe0b0Jp00000000Sdz00000000000000w00000000000I',
        'Nyz000n00o0D0wzz5O0zGplWzhrzzXi0z9dzKzW03D002Q000000OYj8A4Z01000r93B3D9R6A0i0FvzzLmazdjznzhJ10000aMC0E0FB00000nFB0C0FW000000950020900000000BJ0F0000000002040000000000000Q',
        '00070050000560000100000403200000000040636881050001020225G040000050005500000000100H210010305000004000000010000011000001000000430011000000000220000000000010000000000000005',
        '9002267211178100000000D706600000000080B7BA410000000010000000000001001000000000200700023070E10000131000002000003310000E0000008D0Owf100000000K200w00000000w0u0300000000000C',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 19.062240874160892, width: 0.01925478876177868, beaten: 0.3498887353527168,
          classes: [
            { key: 'flush', share: 0.648552455488571, beaten: 0 },
            { key: 'set', share: 0.00008564769819247759, beaten: 0 },
            { key: 'two-pair', share: 0.001345019308083832, beaten: 0 },
            { key: 'top-pair', share: 0.00012814215243595455, beaten: 0 },
            { key: 'middle-pair', share: 0.0015220389571637403, beaten: 1 },
            { key: 'weak-pair', share: 0.00484942821336373, beaten: 1 },
            { key: 'ace-high', share: 0.02284120710239374, beaten: 1 },
            { key: 'nothing', share: 0.32067606107979557, beaten: 1 },
          ],
          grid:
            '00000F00001080000000000000000000000000011000B01100002000010000000729BB009J090717040H00000000000043000C0000000000003000000000000000000000000000000000000000000000000000000',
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
      betFaced: 1.5021097046413503, bettor: 4, tier: 'solver', equity: 0.2920216917991638,
      rangeEquity: 0.39087602496147156, rank: 0.9904745266362177, offPolicy: false,
      nuts: { hero: 0.073710993088586, villain: 0.6634746263938744 }, blockers: { value: 0, bluffs: 0.18411756313721706 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 0.9878585934638977, ev: 0, noise: 0.13772082328796387, rangeFreq: 0.6125240921974182, response: null, allIn: false },
        { action: { kind: 'call', to: 3560 }, freq: 0.011512704193592072, ev: -788.7119140625, noise: 0.054615218192338943, rangeFreq: 0.29973214864730835, response: null, allIn: false },
        { action: { kind: 'raise', to: 8840 }, freq: 0.0006287050782702863, ev: -667.2471923828125, noise: 0.18280580639839172, rangeFreq: 0.08774381875991821, response: { fold: 0.551859438419342, raise: 0, equityWhenCalled: 0.000019414734197198413, equityWhenFolded: 0.5291438698768616 }, allIn: true },
      ],
      rangeGrid:
        '00005DRAB74J80000Ia0niBt0l000147e00A1E0020002g0090900i0000900A0B10h0000120K0H0V0RdMe0039r0f0H0000Q00406101000010101M9200000000E0ZJ00000000000GDU00000000100E0000000000000',
      strategyGrid: [
        '000FzzLzzO0zz0002GG0F80000000zzzyzzczzzvEzAzzzzzszzz0EzzyzzzzzwzzsAzzzzzzzp0zzL0yzzz0zz0s00zA0000zzzzzzzz00000a0z00rzP00000000000000000000000kzs000000000000z000000000000',
        'zzF000d00E000z0L5jj0kp0r0S5Y0000000H0000g000000000000l001000000000p00000000000e0000000000000p000000000000T00000000000M0000000000010000000000000600000000000z0000000000000',
        '000000100Nz000zes00z03z8zX0R0000100700005000000070000000000000000000000000A0001z1000z00z70z00000000000000W0000P00Kz80E00000000zKzyz0000000000F0100000000z0z00000000000000',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 3.631532542429511, width: 0.0036682146893227386, beaten: 0.2920216168634144,
          classes: [
            { key: 'straight', share: 0.04032682262220238, beaten: 0 },
            { key: 'set', share: 0.07380931730312333, beaten: 0 },
            { key: 'two-pair', share: 0.13492253991508094, beaten: 0 },
            { key: 'overpair', share: 0.13765403583356697, beaten: 0 },
            { key: 'top-pair', share: 0.32125061420783685, beaten: 0 },
            { key: 'middle-pair', share: 0.0018086428105010875, beaten: 0.991677043865318 },
            { key: 'weak-pair', share: 0.0005852017130255103, beaten: 1 },
            { key: 'ace-high', share: 0.04200323289885805, beaten: 1 },
            { key: 'nothing', share: 0.24763959269580485, beaten: 1 },
          ],
          grid:
            '5200000000100212000300206003000100000000100200000000000100000000000100001000000000002000000000000002010000000000001000000000002020000000000000000000000000000000000000000',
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
      tier: 'solver', equity: 0.6501569151878357, rangeEquity: 0.45738306641578674, rank: 0.44445981287803205,
      offPolicy: false,
      nuts: { hero: 0.3416740788637117, villain: 0.06892404071114154 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'check', to: 0 }, freq: 0.9998944401741028, ev: 1540.8719482421875, noise: 0.03793906047940254, rangeFreq: 0.47799816727638245, response: null, allIn: false },
        { action: { kind: 'bet', to: 780 }, freq: 0.00004005063237855211, ev: 1415.64208984375, noise: 0.05796809121966362, rangeFreq: 0.00548452977091074, response: { fold: 0.2354414165019989, raise: 0.19441315531730652, equityWhenCalled: 0.5424246191978455, equityWhenFolded: 0.9999999403953552 }, allIn: false },
        { action: { kind: 'bet', to: 1560 }, freq: 0.00004372347757453099, ev: 1367.4488525390625, noise: 0.03880389407277107, rangeFreq: 0.06016949191689491, response: { fold: 0.38070446252822876, raise: 0.10814504325389862, equityWhenCalled: 0.43526050448417664, equityWhenFolded: 0.99973064661026 }, allIn: false },
        { action: { kind: 'bet', to: 2370 }, freq: 0.000015491468730033375, ev: 1115.76318359375, noise: 0.04186739772558212, rangeFreq: 0.11571057140827179, response: { fold: 0.4911291301250458, raise: 0.08365019410848618, equityWhenCalled: 0.3377375304698944, equityWhenFolded: 0.9738618731498718 }, allIn: false },
        { action: { kind: 'bet', to: 3560 }, freq: 0.000006306653176579857, ev: 822.0125732421875, noise: 0.04986671730875969, rangeFreq: 0.3406373858451843, response: { fold: 0.59303879737854, raise: 0.06538081914186478, equityWhenCalled: 0.2490956038236618, equityWhenFolded: 0.9253771305084229 }, allIn: false },
      ],
      rangeGrid:
        'I60001B1200006G87A7249E4P8071736L44110107B16866402000946K81120000268ABC04F0000B00710400500010000000102003000000000B00000000000F050000000000000000000000000000000000000000',
      strategyGrid: [
        '000Y0Jz00E0z000000008z0z0000zziyzcOz4z2S0zzrxzjmzSzN00Vjz0z0000z0O0vw6zz0070f0z0zzzz0zz0z00000000zC000f03z0000z0b00f0900000000010000000000004j0z0000000007000000000000000',
        '00000005000000200000m00000000000030000000000000000000000000000000000000000000000000000000001t0000000000000000000000000000000000000000000000000000000000000000000000000000',
        '01000R00000003G001z050C0700000010000000000002000000000000200000005z31200FKl0K0000000000000006000000002K000000000000I040000000000000000000000H000000000000I000000000000000',
        '020305050700WZY01v0000R0E00000000000400V7000000102018k420O000y000L011N0029700000000000000001000000n0x30020000000NJ020S000000002J000000000007eGK000000000Q20C1000000000000',
        'zw0OzA0qzdz0TN9yy20z00L0ez0z00H00Kb0q0w3s00800GC0V0bqFQE0Z0zz1000B001U00hX0000000000z00z00zx0000000z2u00u00000000fz00K00000000wgzzx00000000700L000000000Z0znr00000000000z',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 79.98571674921263, width: 0.08079365328203296, beaten: 0.650156783036561,
          classes: [
            { key: 'straight', share: 0.007352522838670532, beaten: 0 },
            { key: 'set', share: 0.012047905224792705, beaten: 0 },
            { key: 'two-pair', share: 0.052705283456686444, beaten: 0 },
            { key: 'top-pair', share: 0.27773750544328935, beaten: 0 },
            { key: 'middle-pair', share: 0.426284198937269, beaten: 1 },
            { key: 'weak-pair', share: 0.21737639080303384, beaten: 1 },
            { key: 'ace-high', share: 0.006493901325840501, beaten: 1 },
            { key: 'nothing', share: 0.0000022919704176656743, beaten: 1 },
          ],
          grid:
            '000010C00C7ZC0000DZ0bVMT0T000000r00A0J0130000R0030S01e0000G0020T00g000010030L0a0SdVf005Qb0J0G0000S1050O001000010201H0000000000J07100000000000I0b0000000010082000000000000',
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
      tier: 'solver', equity: 0.1048169732093811, rangeEquity: 0.5711666345596313, rank: 0.7804838216089589,
      offPolicy: false,
      nuts: { hero: 0.26283173796417586, villain: 0.11743525954097203 }, blockers: { value: 0.13199188905197057, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'check', to: 0 }, freq: 0.003009066917002201, ev: 248.41622924804688, noise: 0.020443283021450043, rangeFreq: 0.6115120053291321, response: null, allIn: false },
        { action: { kind: 'bet', to: 780 }, freq: 0.002738810842856765, ev: 200.52972412109375, noise: 0.020219886675477028, rangeFreq: 0.0004876200691796839, response: { fold: 0.2761531472206116, raise: 0.13023337721824646, equityWhenCalled: 0.042106885462999344, equityWhenFolded: 0.2691914141178131 }, allIn: false },
        { action: { kind: 'bet', to: 1560 }, freq: 0.9040330648422241, ev: 280.23272705078125, noise: 0.027126286178827286, rangeFreq: 0.12360019236803055, response: { fold: 0.4361897110939026, raise: 0.07370749115943909, equityWhenCalled: 0.044302020221948624, equityWhenFolded: 0.18303754925727844 }, allIn: false },
        { action: { kind: 'bet', to: 2370 }, freq: 0.008721105754375458, ev: 273.3420104980469, noise: 0.029320133849978447, rangeFreq: 0.09427253901958466, response: { fold: 0.5406482815742493, raise: 0.045183803886175156, equityWhenCalled: 0.029412822797894478, equityWhenFolded: 0.16888275742530823 }, allIn: false },
        { action: { kind: 'bet', to: 3560 }, freq: 0.08149797469377518, ev: 279.5986022949219, noise: 0.02835075929760933, rangeFreq: 0.17012721300125122, response: { fold: 0.6381815075874329, raise: 0.015471330843865871, equityWhenCalled: 0.023022403940558434, equityWhenFolded: 0.15119066834449768 }, allIn: false },
      ],
      rangeGrid:
        '86002154532037L99DA4016370080A8A056454508622201112100C7243012100026D24G0480000800100000300020000000512006000000000400000000000F110000000000000000000000000000000000000000',
      strategyGrid: [
        'Xz000zzGK352PzIzzz0yzzzzzz0z0SIzz0030000zczMzz3P2A29FzIUzzz00A130z0zzz00zz0000zzzzz00zzvz0zQz0000z3000f0Dz0000s0z0050Z000000070G25J00000000fzM0j00000000Q00fQ000000000000',
        '00000000000000000000000000000000000000000000000000002000000000200000000000000000000000000000000000000000000000000000000000000000005000000000000100000000Z0000000000000000',
        'S000D008703980R000z10000000000K00CXGDFC0000900CExEJ8f0G1000Gh0R000z0000z00z00000000z00040U0000000000W000A000000000K00N0000000000002000000000000F0000000000006000000000000',
        '0000600FA1DIF0D000000000000000000MBRI2W0000700kM0Rdi206M000T00D0000000z0000000000000z000000000000000QL076000000000H00000000000F00000000000000000000000000000600000000000N',
        '00zzh00MNveXE0300000000000000XM00QHEViHz0N0N00000A0000L7000FIpHwy00000000000000000000000000Z000000wz4eK8X00000000zOuF300000000kjxsY0000000000dF00000000007zKN00000000000c',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 75.7602796337983, width: 0.07652553498363465, beaten: 0.1048169815988454,
          classes: [
            { key: 'flush', share: 0.08673636245524592, beaten: 0 },
            { key: 'set', share: 0.0030731924668251963, beaten: 0 },
            { key: 'two-pair', share: 0.12164551379878266, beaten: 0 },
            { key: 'top-pair', share: 0.27302953298276383, beaten: 0 },
            { key: 'middle-pair', share: 0.00001070705279654235, beaten: 0 },
            { key: 'weak-pair', share: 0.4985352079648785, beaten: 0.1762112222299189 },
            { key: 'ace-high', share: 0.016969480332800744, beaten: 1 },
            { key: 'nothing', share: 2.945906624492461e-9, beaten: 1 },
          ],
          grid:
            '000000Y00G9Q60000Hh0ajHt0u000160N136011080000m12L0220g0000D0091410m0000000I000Q0JnWI0050t0M0K0000I20B39001000010700P2400000000E06N30000000000I8U00000000000N1000000000000',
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
      tier: 'solver', equity: 0.9855726957321167, rangeEquity: 0.4660063087940216, rank: 0.06686930756039258,
      offPolicy: false,
      nuts: { hero: 0.3368189091105177, villain: 0.08053297986319513 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'check', to: 0 }, freq: 1.5639633943465014e-7, ev: 2335.807373046875, noise: 0.15722540020942688, rangeFreq: 0.5042179226875305, response: null, allIn: false },
        { action: { kind: 'bet', to: 780 }, freq: 0.0000037659767713194015, ev: 3908.1103515625, noise: 0.30068323016166687, rangeFreq: 0.04195959120988846, response: { fold: 0.1378331184387207, raise: 0.19645419716835022, equityWhenCalled: 0.9832661151885986, equityWhenFolded: 1 }, allIn: false },
        { action: { kind: 'bet', to: 1560 }, freq: 0.000005474812496686354, ev: 4122.1005859375, noise: 0.08879917860031128, rangeFreq: 0.03375835344195366, response: { fold: 0.3239986300468445, raise: 0.13622131943702698, equityWhenCalled: 0.9786577820777893, equityWhenFolded: 1 }, allIn: false },
        { action: { kind: 'bet', to: 2370 }, freq: 0.000016921849237405695, ev: 4223.6298828125, noise: 0.10691794008016586, rangeFreq: 0.12964077293872833, response: { fold: 0.3871936798095703, raise: 0.1045892983675003, equityWhenCalled: 0.976456880569458, equityWhenFolded: 1 }, allIn: false },
        { action: { kind: 'bet', to: 3560 }, freq: 0.999973714351654, ev: 4297.1796875, noise: 0.12369091063737869, rangeFreq: 0.2904232442378998, response: { fold: 0.4622534513473511, raise: 0.053772032260894775, equityWhenCalled: 0.9731706976890564, equityWhenFolded: 1 }, allIn: false },
      ],
      rangeGrid:
        '7B0000P2713009FA999C12A0N0090359C44250A0B22932323100068AE8042000009B59Y0640000M00200000000030000000102007000000000I00100000000E0A0000000000000000000000000000000000000000',
      strategyGrid: [
        '0000HTz9bv0z0000000006090000zzoyzGjz5z9f0zznxzntz7zCE0itz3z00N0z0K0wv3zz30x0z0z0zzzz00z0z00V00000z20j0j0f20000z0200g0z0000007000000000000000iV0z0000000000000000000000000',
        '00000000000001G000f0ztIq100000000000000000000000000001000000000000j0000000000000000000000000z000000000000x000000000000000000000000000000000000000000000000000000000000000',
        '00002Q03210000A00AK000B0500000010000300J000020000E003D0005000J000YG124004420000A0000000000030000003076G010000000300I000000000000000000000000FK000000000000000000000000000',
        '0B00f60I43200FZT6o0K00N0I90I009000006000H00B00400e01elD50F001J0006022D002H00000M000000000009000000t09300A0000000u0310000000000900010000000002A000000000000000000000000000',
        'zo00100WI0x0zj0Wt00f0090cq0h00200jF0l0q0i0010086010m40400c0zy0z000000f00qe00000T0000z00z00zI0000x01z0q009000000000w0K000000000p0zzy00000000000f000000000q0zzm000000000000',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 63.386069030970305, width: 0.06402633235451546, beaten: 0.9855726397442071,
          classes: [
            { key: 'straight', share: 0.014427360255792896, beaten: 0 },
            { key: 'set', share: 0.00671817850666172, beaten: 1 },
            { key: 'two-pair', share: 0.06699196174231285, beaten: 1 },
            { key: 'top-pair', share: 0.4001675039792777, beaten: 1 },
            { key: 'middle-pair', share: 0.19431565276920165, beaten: 1 },
            { key: 'weak-pair', share: 0.31188928466405885, beaten: 1 },
            { key: 'ace-high', share: 0.005483508739768045, beaten: 1 },
            { key: 'nothing', share: 0.000006549342926304766, beaten: 1 },
          ],
          grid:
            '000001I00BCUF0000Hb0fnMk0r000000I00I0J0010000J0040Y01j0000D0010W00e000010070W0R0VlZr0021g000K0000J1070I001000010301S0800000000909000000000002A0X00000000000H0000000000000',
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
      betFaced: 1.326047358834244, bettor: 2, tier: 'solver', equity: 0.36863380670547485,
      rangeEquity: 0.3400423526763916, rank: 0.17275598007103532, offPolicy: false,
      nuts: { hero: 0.1575266197551807, villain: 0.5955039617983429 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 1560 }, freq: 0.1395324468612671, ev: 0, noise: 0.0022342849988490343, rangeFreq: 0.6710593104362488, response: null, allIn: false },
        { action: { kind: 'call', to: 8840 }, freq: 0.8604675531387329, ev: 111.1083984375, noise: 0.0022342849988490343, rangeFreq: 0.3289407789707184, response: null, allIn: true },
      ],
      rangeGrid:
        '04000001000001A00A20005022000010000000000001000000000B1100011000002002000000000000000000000000000000020000000000000000000000001000000000000000000000000000000000000000000',
      strategyGrid: [
        '1Lmvzzzzzz0ozq054ez0zz0z0005yzzzzzzzzQzA5zzzzzzzzzZzzgzzzzzzzzzV0zzzzzzzzzz000z0zzzz0zz0z00zz0000zzzzzK0zz0000zqzi0hKz000000zz0000000000000z0NfR000000000000M000000000000',
        'ye00000000z009zuvL0z00z0zz0u000000000000u000000000000J0000000000000000000000000z0000z00z0zz00000000000000000000000z00000000000z0zzu000000000000000000000z0zz0000000000000',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 6.20060129526567, width: 0.006263233631581485, beaten: 0.3686337549771258,
          classes: [
            { key: 'straight', share: 0.06779103499544523, beaten: 0 },
            { key: 'set', share: 0.07504320163516226, beaten: 0 },
            { key: 'two-pair', share: 0.48853200839226674, beaten: 0 },
            { key: 'top-pair', share: 0.29672994024745836, beaten: 1 },
            { key: 'middle-pair', share: 0.01077839734423539, beaten: 1 },
            { key: 'weak-pair', share: 0.06094319681156018, beaten: 1 },
            { key: 'ace-high', share: 5.239417049845472e-7, beaten: 1 },
            { key: 'nothing', share: 0.00018169663216687607, beaten: 1 },
          ],
          grid:
            '00000000010000000000A70NDs000000000000001000000000000000000000000000000000000000000000000T104000000000000000000000600200000000008B000000000000000000000000920000000000000',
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
        { action: { kind: 'fold', to: 50 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.08123502880334854, response: null, allIn: false },
        { action: { kind: 'call', to: 100 }, freq: 0.007843137718737125, ev: 33, noise: 4.386342525482178, rangeFreq: 0.3443468511104584, response: null, allIn: false },
        { action: { kind: 'raise', to: 250 }, freq: 0.9921568632125854, ev: 35.5, noise: 3, rangeFreq: 0.5744181275367737, response: { fold: 0.34102293848991394, raise: 0.16719982028007507, equityWhenCalled: 0.4885115623474121, equityWhenFolded: 0.6460422277450562 }, allIn: false },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000zy0000000000zzzzzzz0',
        '1000000000qwz01000000000010110000PznDvm00z00010zzz00czyy0002qZ000z0zoz100z5000z00zyz10yz000s00000z010z00F000000dE1000z000La0000120z03zzzzG00m004Izzzz01z00000zzzz0000000z',
        'yzzzzzzzzz930zyzzzzzzzzzzyzyyzzzza0Cm4Dzz0zzzyz000zzN011zzzx9Qzzz0z0B0yzz0uzzz0zz010yz10zzz7zzzzz0zyz0zzkzzzzzzMlyzzz0zzzePzzzzyxz0zw0000jzzDzzvh0000000zzzzz000000000000',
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
      equity: 0.8381432890892029, rangeEquity: 0.49989446997642517, rank: 0.008413888422788304, offPolicy: false,
      nuts: { hero: 0.011186231298912493, villain: 0.11939394797762125 }, blockers: { value: 0.20279342232259945, bluffs: 0 },
      next: { outs: 0, hit: 0, danger: 0.049748101156891406, volatility: 0.5957446808510638 },
      options: [
        { action: { kind: 'fold', to: 0 }, freq: 9.736555028894145e-8, ev: 0, noise: 37.9114875793457, rangeFreq: 0.4124804139137268, response: null, allIn: false },
        { action: { kind: 'call', to: 250 }, freq: 0.0001660341367824003, ev: 1200.3153076171875, noise: 39.83053207397461, rangeFreq: 0.5386208891868591, response: null, allIn: false },
        { action: { kind: 'raise', to: 850 }, freq: 0.999833881855011, ev: 1428.4298095703125, noise: 39.2552490234375, rangeFreq: 0.04889824613928795, response: { fold: 0.5146732330322266, raise: 0.2209370881319046, equityWhenCalled: 0.7535613775253296, equityWhenFolded: 0.9179025292396545 }, allIn: false },
      ],
      rangeGrid:
        '00000ZlXeCqRo00001ghgldojk0005KfUaVjram0qL00fOdVfrmo0CGN09XfeGpUqkqhnE00sbQXBLfhOPTJb05ihcgYjbLKrOe00oK0alH21mOZm0qp0lj6000000S0QlsL0000000PnnnS0000000000a2c00000000000D',
      strategyGrid: [
        '0E5600XZc0dSZJ00000hio0pml9000004po0mhhB0000000j0ilj00000000000000000000000000jt600080X0qoknyz00001B6pokryzz00G9GCook0000001240300vzzy000zz1Yroiz000000y0zcnuz0000000000X',
        '0ktqPsPQJyMWPf0uuTvIHAy8DEoz0jwzqAByDIHbztFpzqzGyGEGcdys00knt0zzyzzzz00zvz0zzzA5nozsqmGw57CA00zttwydn98F7100zyYljhAAFzvzz00uvu0oyx100100000wR8AD00000000y0NC20000z000000K',
        'z113a730410111z55W4000120020zG305001000D06kA09001200NM17zzFC6z0010000zz040z000606B071DC344330006630B5220100001B6061000400zz332z812300000000210040000000000003000000000008',
      ],
      villains: [
        {
          seat: 1, position: 'BTN', name: 'Kit', combos: 90.80474767466785, width: 0.08400069165094158, beaten: 0.9819344247625317,
          classes: [
            { key: 'set', share: 0.012896751181229574, beaten: 0 },
            { key: 'two-pair', share: 0.02528552050887633, beaten: 0.7955816628562468 },
            { key: 'overpair', share: 0.04673739812321951, beaten: 1 },
            { key: 'top-pair', share: 0.10578117181249524, beaten: 1 },
            { key: 'middle-pair', share: 0.017276071968248544, beaten: 1 },
            { key: 'weak-pair', share: 0.06806325284960865, beaten: 1 },
            { key: 'flush-draw', share: 0.06654515810996511, beaten: 1 },
            { key: 'straight-draw', share: 0.024376399746718028, beaten: 1 },
            { key: 'ace-high', share: 0.06901618392183737, beaten: 1 },
            { key: 'nothing', share: 0.5640220917778016, beaten: 1 },
          ],
          grid:
            '8443B377742100AELN4BJBD49528GMP9KF01C131M0965B1000464000DTAI4AHJQ03010J100101207L00004004511KN1E00B2305588M3Q450186970611D1001D24302L00009800D67800000007H7BA000000000000',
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
      { street: 0, board: [], vsRange: 0.6427, vsCards: 0.7149, pot: 150 },
      { street: 1, board: [42, 24, 13], vsRange: 0.8457, vsCards: 0.8727, pot: 550 },
      { street: 2, board: [42, 24, 13, 7], vsRange: 0.8919, vsCards: 0.9318, pot: 910 },
      { street: 3, board: [42, 24, 13, 7, 2], vsRange: 0.934, vsCards: 1, pot: 1710 },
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
          { action: { kind: 'fold', to: 0 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.5673320889472961, response: null, allIn: false },
          { action: { kind: 'raise', to: 250 }, freq: 1, ev: 123.5, noise: 3, rangeFreq: 0.4326678514480591, response: { fold: 0.378722608089447, raise: 0.2307109832763672, equityWhenCalled: 0.6054331064224243, equityWhenFolded: 0.6642465591430664 }, allIn: false },
        ],
        rangeGrid:
          'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        strategyGrid: [
          '00000000000000000000000000000000000000000000000000Gj000000000Exzz0000000002zzz0yx0A00000zzz0zzzzzy000Izz0zzzzzzz001zzFzzzzzzzz00czzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0',
          'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzjGzzzzzzzzzl200zzzzzzzzzx000z12zpzzzzz000z000001zzzh00z0000000zzy00k00000000zzN00000000000z0000000000000z0000000000000z',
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
        bettor: -1, tier: 'solver', equity: 0.8508999347686768, rangeEquity: 0.5805041193962097,
        rank: 0.055985200966817854, offPolicy: false,
        nuts: { hero: 0.196706020426556, villain: 0.02578472911941749 }, blockers: { value: 0.21698461766349175, bluffs: 0 },
        next: { outs: 0, hit: 0, danger: 0.0510818559031676, volatility: 0.2765957446808511 },
        options: [
          { action: { kind: 'check', to: 0 }, freq: 0.0017319563776254654, ev: 708.1661376953125, noise: 9.289093971252441, rangeFreq: 0.16552826762199402, response: null, allIn: false },
          { action: { kind: 'bet', to: 180 }, freq: 0.25641557574272156, ev: 727.6932983398438, noise: 8.481364250183105, rangeFreq: 0.4394543766975403, response: { fold: 0.4107515811920166, raise: 0.129876509308815, equityWhenCalled: 0.8006682991981506, equityWhenFolded: 0.9229601621627808 }, allIn: false },
          { action: { kind: 'bet', to: 410 }, freq: 0.7418524622917175, ev: 726.461181640625, noise: 7.98762845993042, rangeFreq: 0.39502084255218506, response: { fold: 0.5734692215919495, raise: 0.08143461495637894, equityWhenCalled: 0.7689246535301208, equityWhenFolded: 0.9118708372116089 }, allIn: false },
        ],
        rangeGrid:
          'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzjGzzzzzzzzzl200zzzzzzzzzx000z12zpzzzzz000z000001zzzh00z0000000zzy00k00000000zzN00000000000z0000000000000z0000000000000z',
        strategyGrid: [
          '0L0ObO5J6925Ac00DJ32822HB500101D0276R26610CD55827531I217K1HDEJO8P70F91bVG5H1219106Ui16D4D4940003V9G15IGB100000R2PJ234F000000EY0958100000000I936000000000A1U1200000000000G',
          'lcJWJKRUXg5MAHZMNED96GZLNHGLSEAW4lcZScekQImSDQWZNmOkaSJbeReGaRSROQCSKVJT9PhukmC86KLFdlYseuqa600C5hi5iKOgNA0000P7UbUPRX000000PIDilo600000000KfKDJ00000000V7NP900000000000P',
          'E2g55ITDMAsYf6QdOTkoliPNSdjeWloGvCGK6LF9Yh0KhUKOV8YE7VgH1X4XBF9RCSnIWT51aW13DCeqtZA1L8E2811Lt00kP91sCNL8bp00009q56SWUD000000M9m794s00000000MBcgg00000000Lr8Zo00000000000K',
        ],
        villains: [
          {
            seat: 2, position: 'BB', name: 'Mara', combos: 406.6382443541661, width: 0.376168588671754, beaten: 0.9763119105773506,
            classes: [
              { key: 'set', share: 0.00809389021301377, beaten: 0 },
              { key: 'two-pair', share: 0.015594199209635643, beaten: 0 },
              { key: 'top-pair', share: 0.0589744972576919, beaten: 1 },
              { key: 'middle-pair', share: 0.13726299265167224, beaten: 1 },
              { key: 'weak-pair', share: 0.13870555920516547, beaten: 1 },
              { key: 'straight-draw', share: 0.020909870118135415, beaten: 1 },
              { key: 'ace-high', share: 0.1929670359470987, beaten: 1 },
              { key: 'nothing', share: 0.4274919553975869, beaten: 1 },
            ],
            grid:
              '0000KxpvoRjtp0000KmYikpsqp0005KqryphwutCSW02evxreyyzqpek04Jphrxyzzxril02XjlxyztmavdtK06YwgtyP004FYi0Smyyy100001hp0cyyj00000012l0khv00000000rytyx0000000020yzx00000000000t',
          },
        ],
      },
      {
        index: 2, event: 14, chosen: 1, street: 2, board: [42, 24, 13, 7], hole: [51, 41], position: 'BTN',
        spot: 'checked-to', bb: 100, pot: 910, toCall: 0, stack: 9570, effective: 9570, invested: 430,
        spr: 10.516483516483516, opponents: 1, behind: 0, inPosition: true, initiative: true, betFaced: 0,
        bettor: -1, tier: 'solver', equity: 0.8961232900619507, rangeEquity: 0.47756779193878174,
        rank: 0.04171108005872114, offPolicy: false,
        nuts: { hero: 0.2057610253036777, villain: 0.09323121606588458 }, blockers: { value: 0.22688383453561822, bluffs: 0 },
        next: { outs: 0, hit: 0, danger: 0.08127111195297017, volatility: 0.2826086956521739 },
        options: [
          { action: { kind: 'check', to: 0 }, freq: 0.0017888956936076283, ev: 1292.3643798828125, noise: 8.081175804138184, rangeFreq: 0.5412865281105042, response: null, allIn: false },
          { action: { kind: 'bet', to: 400 }, freq: 0.09337477385997772, ev: 1318.5830078125, noise: 8.561400413513184, rangeFreq: 0.04302900284528732, response: { fold: 0.2677142918109894, raise: 0.07904309779405594, equityWhenCalled: 0.8765738010406494, equityWhenFolded: 0.9495968222618103 }, allIn: false },
          { action: { kind: 'bet', to: 730 }, freq: 0.2583746612071991, ev: 1320.10498046875, noise: 9.514802932739258, rangeFreq: 0.110619455575943, response: { fold: 0.4625943899154663, raise: 0.03153395652770996, equityWhenCalled: 0.8608886003494263, equityWhenFolded: 0.9370558261871338 }, allIn: false },
          { action: { kind: 'bet', to: 1270 }, freq: 0.6464616656303406, ev: 1301.83935546875, noise: 9.666462898254395, rangeFreq: 0.3050653636455536, response: { fold: 0.6187243461608887, raise: 0.013419571332633495, equityWhenCalled: 0.8439985513687134, equityWhenFolded: 0.9282436966896057 }, allIn: false },
        ],
        rangeGrid:
          'lcJWJKRUXg5OAHZMNED96GZLMHGLSEAW4lcZSTekQImSDQWZNmMCaSJbeReGaL100QCSKVJT9Pf000C00KHFdlYs000a000001i5iE00N0000000UbU00P00000000DiG00000000000f0000000000000O0000000000000P',
        strategyGrid: [
          '5z3zxIEJLaJr0z02hPF1LWuhob61000L0Ji0h0qzf0uO1jotupzTxL0LM3rsuxszrOEP120ww2zhf0I10jru0yz0z0zP0000uzu0z800N00000z0yz0z0a000000zz0z0zQ00000000zzz0p000000000000000000000000z',
          '208002981200001532Bd15210084G2021970801032141511510101044072221011C210330004008e14754102010700000050000020000000100004000000000000000000000000000000000000000000000000000',
          '70H018XAC450307D8F9LA53807FFf93G4L185P3099162A23030D1H38UA133050579E29G0000900XLHC10000B06080000000A0300B000000700B003000000000000600000000000000000000000400000000000000',
          'l0X01X5OQIb7w0rf7JQ0SJ0ABGWf4ovNuB9r5a508o3Qv082060I1MvS4m0210102TQKvng03x050020h000v00m0s0L0000400p0o00P000000s00o00I00000000z0z0T000000000000A00000000z0v00000000000000',
        ],
        villains: [
          {
            seat: 2, position: 'BB', name: 'Mara', combos: 163.26824998522153, width: 0.15774710143499665, beaten: 0.9708548060265192,
            classes: [
              { key: 'set', share: 0.010303164291766071, beaten: 0 },
              { key: 'two-pair', share: 0.018842029681714754, beaten: 0 },
              { key: 'top-pair', share: 0.07881706743320731, beaten: 1 },
              { key: 'middle-pair', share: 0.278614350342697, beaten: 1 },
              { key: 'weak-pair', share: 0.2757213663284757, beaten: 1 },
              { key: 'straight-draw', share: 0.014575098629922166, beaten: 1 },
              { key: 'ace-high', share: 0.10172870709729763, beaten: 1 },
              { key: 'nothing', share: 0.22139821619491937, beaten: 1 },
            ],
            grid:
              '0000KuhkSRNkU0000D3ED8hPTE00007e0ie0VZjB7402Vl11T010UAHY02H00n11040faO02GYe000jY0ocp0060fWp000005Vg0Se0000000018n0C00f0000001200dd000000000mp1000000000010Y0000000000000U',
          },
        ],
      },
      {
        index: 3, event: 18, chosen: 0, street: 3, board: [42, 24, 13, 7, 2], hole: [51, 41], position: 'BTN',
        spot: 'checked-to', bb: 100, pot: 1710, toCall: 0, stack: 9170, effective: 9170, invested: 830,
        spr: 5.362573099415204, opponents: 1, behind: 0, inPosition: true, initiative: true, betFaced: 0, bettor: -1,
        tier: 'solver', equity: 0.9376598000526428, rangeEquity: 0.49622097611427307, rank: 0.12632103268084036,
        offPolicy: false,
        nuts: { hero: 0.3415582791753455, villain: 0.168007544320195 }, blockers: { value: 0.20678535879545712, bluffs: 0 },
        next: null,
        options: [
          { action: { kind: 'check', to: 0 }, freq: 1.5592596014357696e-7, ev: 1603.3983154296875, noise: 0.023119479417800903, rangeFreq: 0.506325364112854, response: null, allIn: false },
          { action: { kind: 'bet', to: 560 }, freq: 0.002161917043849826, ev: 1941.29541015625, noise: 0.026037536561489105, rangeFreq: 0.006862858310341835, response: { fold: 0.311393678188324, raise: 0.1523701548576355, equityWhenCalled: 0.9094687700271606, equityWhenFolded: 1 }, allIn: false },
          { action: { kind: 'bet', to: 1130 }, freq: 0.5371076464653015, ev: 1944.298095703125, noise: 0.02313661389052868, rangeFreq: 0.24809950590133667, response: { fold: 0.47441279888153076, raise: 0.11358673125505447, equityWhenCalled: 0.8813890814781189, equityWhenFolded: 1 }, allIn: false },
          { action: { kind: 'bet', to: 1710 }, freq: 0.4560955762863159, ev: 1944.1524658203125, noise: 0.025697123259305954, rangeFreq: 0.0852617621421814, response: { fold: 0.5744458436965942, raise: 0.09324221312999725, equityWhenCalled: 0.8535076975822449, equityWhenFolded: 1 }, allIn: false },
          { action: { kind: 'bet', to: 2570 }, freq: 0.004634637851268053, ev: 1942.10302734375, noise: 0.03131740167737007, rangeFreq: 0.15345007181167603, response: { fold: 0.6712053418159485, raise: 0.08609981834888458, equityWhenCalled: 0.8103971481323242, equityWhenFolded: 1 }, allIn: false },
        ],
        rangeGrid:
          '2020014412000012102601100021700107404010111202112100010230501100012100110000002001212102000400000040000010000000000002000000000000000000000000000000000000000000000000000',
        strategyGrid: [
          '000000elbz0z0000r1Szzzz9zj0000000000000zh00y0z00z0zo010j00z00z0z03i0000z00z0e0he0zzz0zz0z00k00000zz0z000k00000z0z00f0z000000zz0000000000000zsf000000000000000000000000000',
          '00000010000000000000000000000020000020000000A001000000A05000000000002020000000200000200000S000000000000000000000000000000000000000000000000000000000000000000000000000000',
          '10O001L7000000060WF0000V00I8XW00ytz0w0001Az1L0wl0o000Q09uy0xw0000070LyV0yx0y00FL0000L00200260000v00x0x004000000y000000000000000000000000000070000000000000000000000000000',
          '00H00B02300000080490000800HID56z060010000A00L03C0B000762010230000C7yS1S01201000000002001000300004000020020000001000000000000000000000000000000000000000000000000000000000',
          'x0J0zn05K0z0s0zl8P90000D0GPYFOr010000zz0He009002000ByRi5000000000k309000000000000000a00w0zV60000000000009000000000z0000000000000zzY000000000000000000000z0z0000000000000z',
        ],
        villains: [
          {
            seat: 2, position: 'BB', name: 'Mara', combos: 92.32884999414159, width: 0.09326146464054706, beaten: 0.9376595855700048,
            classes: [
              { key: 'straight', share: 0.014092281254194528, beaten: 0 },
              { key: 'set', share: 0.0016136757848726547, beaten: 0 },
              { key: 'two-pair', share: 0.046634457390927975, beaten: 0 },
              { key: 'top-pair', share: 0.07482026138990272, beaten: 1 },
              { key: 'middle-pair', share: 0.38803112192288824, beaten: 1 },
              { key: 'weak-pair', share: 0.37098438235910364, beaten: 1 },
              { key: 'ace-high', share: 0.01460125492456923, beaten: 1 },
              { key: 'nothing', share: 0.08922256497354103, beaten: 1 },
            ],
            grid:
              '000029H00OJkW000000A00g0T000005O0VZ070D10200Dj00S01040B900H00n01010NF40270e000HK0mcp0060YDm000002UQ0Q10000000015j0500c0000001200KZ000000000l81000000000010200000000000001',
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
      { street: 0, board: [], vsRange: 0.8245, vsCards: 0.8126, pot: 150 },
      { street: 1, board: [38, 20, 1], vsRange: 0.8463, vsCards: 0.9162, pot: 4570 },
      { street: 2, board: [38, 20, 1, 12], vsRange: 0.9263, vsCards: 0.9545, pot: 20150 },
      { street: 3, board: [38, 20, 1, 12, 47], vsRange: 0.9946, vsCards: 0, pot: 20150 },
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
          { action: { kind: 'fold', to: 0 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.8009167313575745, response: null, allIn: false },
          { action: { kind: 'raise', to: 250 }, freq: 1, ev: 909, noise: 3, rangeFreq: 0.19908316433429718, response: { fold: 0.4815565347671509, raise: 0.24891796708106995, equityWhenCalled: 0.8326730728149414, equityWhenFolded: 0.8555512428283691 }, allIn: false },
        ],
        rangeGrid:
          'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        strategyGrid: [
          '0000000000000000000yyzzzzz0000001zzzzzz0800000zzzzzz0zXx002ozzzzzzzzzz00xzzzzzzzzzzz07zzzzzzzzzzzz02zzzzzzzzzzzz0wzzzzzzzzzzzz0Hzzzzzzzzzzzzvzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
          'zzzzzzzzzzzzzzzzzzz1100000zzzzzzy000000zrzzzzz000000z0S2zzxB0000000000zz200000000000zs000000000000zx000000000000z3000000000000zi00000000000040000000000000000000000000000',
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
        equity: 0.827197253704071, rangeEquity: 0.4721902012825012, rank: 0, offPolicy: false,
        nuts: { hero: 0.022728623184275598, villain: 0.04327412560118973 }, blockers: { value: 0.0779467953350913, bluffs: 0 },
        next: null,
        options: [
          { action: { kind: 'fold', to: 250 }, freq: 0, ev: 0, noise: 3, rangeFreq: 0.4406590759754181, response: null, allIn: false },
          { action: { kind: 'call', to: 850 }, freq: 0, ev: 2256.5, noise: 29.75164031982422, rangeFreq: 0.4061312675476074, response: null, allIn: false },
          { action: { kind: 'raise', to: 2210 }, freq: 1, ev: 2659.5, noise: 3, rangeFreq: 0.15320974588394165, response: { fold: 0.2967049479484558, raise: 0.06232096999883652, equityWhenCalled: 0.824853241443634, equityWhenFolded: 0.8327534198760986 }, allIn: false },
        ],
        rangeGrid:
          'zzzzzzzzzzzzzzzzzzz1100000zzzzzzy000000zrzzzzz000000z0S2zzxB0000000000zz200000000000zs000000000000zx000000000000z3000000000000zi00000000000040000000000000000000000000000',
        strategyGrid: [
          '000009ctw2MPq00003zzzzzzzz0n001zzzzzzzzzzz00yzzzzzzzzzzz0kzzzzzzzzzzzz0wyzzzzzzzzzzz0ixzzzzzzzzzzz0Ayzzzzzzzzzzz05zzzzzzzzzzzzM0zzzzzzzzzzzzTzzzzzzzzzzzzzQzzzzzzzzzzzzzZ',
          '00lizqL305BN9fpwmw00000000pC0Rx00000000000Ro000000000000zE000000000000z1100000000000z2100000000000zo100000000000zo000000000000dz000000000000W0000000000000Z0000000000000Q',
          'zzEH00333tSD1KA3D000000000A0zY100000000000YB10000000000001000000000000020000000000000F10000000000001000000000000060000000000000000000000000000000000000000000000000000000',
        ],
        villains: [
          {
            seat: 2, position: 'BTN', name: 'Mara', combos: 109.54117755312473, width: 0.08942136943112222, beaten: 0.827197253704071,
            classes: [],
            grid:
              'zzz5G0187zwU1zzvwQ00000000dWzzzS0000000025zzx0000000g000zw100000000000rQ0000000000002m000000000000Nx0000000000000Z0000000000000o00000000000000000000000000000000000000000',
          },
        ],
      },
      {
        index: 2, event: 11, chosen: 1, street: 1, board: [38, 20, 1], hole: [49, 51], position: 'HJ',
        spot: 'first-to-act', bb: 100, pot: 4570, toCall: 0, stack: 7790, effective: 7790, invested: 2210,
        spr: 1.7045951859956237, opponents: 1, behind: 1, inPosition: false, initiative: true, betFaced: 0,
        bettor: -1, tier: 'solver', equity: 0.8432539701461792, rangeEquity: 0.5709501504898071,
        rank: 0.125032090133279, offPolicy: false,
        nuts: { hero: 0.23269861112605728, villain: 0.06429227381893446 }, blockers: { value: 0, bluffs: 0.15185407438981602 },
        next: { outs: 0, hit: 0, danger: 0.04002636987906291, volatility: 0.2765957446808511 },
        options: [
          { action: { kind: 'check', to: 0 }, freq: 0.10085137188434601, ev: 6333.5068359375, noise: 38.76345443725586, rangeFreq: 0.13803626596927643, response: null, allIn: false },
          { action: { kind: 'bet', to: 1510 }, freq: 0.826219916343689, ev: 6375.05078125, noise: 38.15834045410156, rangeFreq: 0.6676806211471558, response: { fold: 0.21111299097537994, raise: 0.07571529597043991, equityWhenCalled: 0.8194732069969177, equityWhenFolded: 0.9321185350418091 }, allIn: false },
          { action: { kind: 'bet', to: 3430 }, freq: 0.07282733172178268, ev: 6284.392578125, noise: 39.35972213745117, rangeFreq: 0.18683920800685883, response: { fold: 0.43924710154533386, raise: 0.39775049686431885, equityWhenCalled: 0.775416910648346, equityWhenFolded: 0.9298565983772278 }, allIn: false },
          { action: { kind: 'bet', to: 7790 }, freq: 0.00010143160761799663, ev: 6049.125, noise: 50.45296859741211, rangeFreq: 0.007444003596901894, response: { fold: 0.4928617477416992, raise: 0, equityWhenCalled: 0.7595965266227722, equityWhenFolded: 0.929334819316864 }, allIn: true },
        ],
        rangeGrid:
          'zzEH00333tSD1KA3D000000000A0zY100000000000YB10000000000001000000000000020000000000000D00000000000001000000000000000000000000000000000000000000000000000000000000000000000',
        strategyGrid: [
          '5HF440221C83R9422010000000C22D200000000000I380000000000001000000000000010000000000000A000000000000UA000000000000W0000000000000oD00000000000000000000000000000000000000000',
          'rWeUv0r4VcaiYjqpZzt0000000mmTku00000000000hrr00000000000zy000000000000ny000000000000lk000000000000Vp000000000000TI000000000000BD00000000000000000000000000000000000000000',
          '4B4S006mTBGF0752P05000000019T2300000000000040000000000000000000000000050000000000000A5000000000000000000000000000g0000000000000Z00000000000000000000000000000000000000000',
          '0110000700000007000000000002100000000000000000000000000000000000000000700000000000004000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
        ],
        villains: [
          {
            seat: 2, position: 'BTN', name: 'Mara', combos: 62.16589005640708, width: 0.05750776138428037, beaten: 0.9323757515590754,
            classes: [
              { key: 'set', share: 0.06661493124635118, beaten: 0 },
              { key: 'overpair', share: 0.16325704858182638, beaten: 0.993817619494281 },
              { key: 'top-pair', share: 0.10172506387426981, beaten: 1 },
              { key: 'middle-pair', share: 0.2671608032632909, beaten: 1 },
              { key: 'weak-pair', share: 0.00038739970025467675, beaten: 1 },
              { key: 'ace-high', share: 0.21178590241223677, beaten: 1 },
              { key: 'nothing', share: 0.18906885092177028, beaten: 1 },
            ],
            grid:
              '88z5G0000Q550sfvwQ00000000d0zzE00000000000z9000000000000z2000000000000r50000000000002l000000000000Nx0000000000000X0000000000000g00000000000000000000000000000000000000000',
          },
        ],
      },
      {
        index: 3, event: 13, chosen: 1, street: 1, board: [38, 20, 1], hole: [49, 51], position: 'HJ',
        spot: 'vs-raise', bb: 100, pot: 13870, toCall: 6280, stack: 6280, effective: 6280, invested: 3720,
        spr: 1.7045951859956237, opponents: 1, behind: 0, inPosition: false, initiative: true,
        betFaced: 0.8274044795783926, bettor: 2, tier: 'solver', equity: 0.8974398970603943,
        rangeEquity: 0.5010120272636414, rank: 0.22216049613597252, offPolicy: false,
        nuts: { hero: 0.29001225454688995, villain: 0.003380014576482992 }, blockers: { value: 0, bluffs: 0.15306432315545548 },
        next: { outs: 0, hit: 0, danger: 0.07174091753388943, volatility: 0.2765957446808511 },
        options: [
          { action: { kind: 'fold', to: 1510 }, freq: 3.043261074253678e-7, ev: 0, noise: 88.70584106445312, rangeFreq: 0.4247032403945923, response: null, allIn: false },
          { action: { kind: 'call', to: 7790 }, freq: 0.9999997019767761, ev: 11795.408203125, noise: 88.70584106445312, rangeFreq: 0.5752966403961182, response: null, allIn: true },
        ],
        rangeGrid:
          'qW9800202YH90F93700000000080SP100000000000OA10000000000001000000000000020000000000000A00000000000001000000000000000000000000000000000000000000000000000000000000000000000',
        strategyGrid: [
          '0Kz0z0zKzzzzhs0z0zz0000000zz05z0000000000009R00000000000yz000000000000zz000000000000zf0000000000000p000000000000zz000000000000zz00000000000000000000000000000000000000000',
          'zf0z000f0000I7z0z00000000000zu000000000000zqY0000000000010000000000000000000000000000K000000000000zA000000000000000000000000000000000000000000000000000000000000000000000',
        ],
        villains: [
          {
            seat: 2, position: 'BTN', name: 'Mara', combos: 4.86706013994808, width: 0.004502368307075005, beaten: 0.9969713485842816,
            classes: [
              { key: 'set', share: 0.0029803121382873565, beaten: 0 },
              { key: 'overpair', share: 0.778001394537077, beaten: 0.9999378673640299 },
              { key: 'top-pair', share: 0.09765286449806393, beaten: 1 },
              { key: 'middle-pair', share: 0.015125243420438588, beaten: 1 },
              { key: 'weak-pair', share: 0.000025740923602320947, beaten: 1 },
              { key: 'ace-high', share: 0.03371293641402424, beaten: 1 },
              { key: 'nothing', share: 0.07250150806850666, beaten: 1 },
            ],
            grid:
              '0030000000000002210000000000c50000000000000300000000000000000000000000020000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
          },
        ],
      },
    ],
  },
};
