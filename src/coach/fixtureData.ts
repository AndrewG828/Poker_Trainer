/**
 * Solver output for real spots, packed by a script. Grids have one letter per
 * starting hand (see `unpackGrid` in fixtures.ts), everything else is as in the
 * contract. Not meant to be edited by hand.
 */
import type { PackedDecision, PackedHand } from './fixtures';

export const PACKED_DECISIONS: readonly PackedDecision[] = [
  {
    id: 'open-loose',
    title: 'King-eight offsuit raised from the lojack',
    facts: {
      index: 0, event: 2, street: 0, board: [], hole: [46, 25], position: 'LJ', spot: 'open', bb: 100, pot: 150,
      toCall: 100, stack: 10000, effective: 10000, invested: 0, spr: 0, opponents: 5, behind: 5, inPosition: false,
      initiative: false, betFaced: 0, bettor: -1, tier: 'solver', chosen: 1, equity: 0.1732, rangeEquity: 0.1662,
      rank: 0.359, offPolicy: false,
      nuts: { hero: 0, villain: 0 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 0 }, allIn: false, freq: 0.9843, ev: 0, noise: 3, rangeFreq: 0.8403, response: null },
        { action: { kind: 'raise', to: 250 }, allIn: false, freq: 0.0157, ev: -16, noise: 3, rangeFreq: 0.1597, response: null },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '00125VYcfcdde1047AVaffgijk6X0AJecmruxwwXcc0HXZjtxyyyihgc0SWelxxyzyvxwl0Zdkyzzzzyzyux2ZeryzzyzzzzzxMeqxzzzzzzzzzzahpyzzzzzzzzzzOoxyzzzzzzzzzzYxzzzzzzzzzzzzdzzzzzzzzzzzzzf',
        'zzyxuURNKNMMLyzvspUPKKJHGFtSzpgLND85233SNNziSQG62111HIJNzXTLE22101423EzQMF1000010152xQL81001000002dL920000000000PIA10000000000bB210000000000R2000000000000M0000000000000K',
      ],
      villains: [
        {
          seat: 1, position: 'HJ', name: 'Kit', combos: 1225, width: 1, beaten: 0.5586,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 2, position: 'CO', name: 'Mara', combos: 1225, width: 1, beaten: 0.5586,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 3, position: 'BTN', name: 'Theo', combos: 1225, width: 1, beaten: 0.5586,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 4, position: 'SB', name: 'Ada', combos: 1225, width: 1, beaten: 0.5586,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 5, position: 'BB', name: 'Nils', combos: 1225, width: 1, beaten: 0.5586,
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
      index: 0, event: 7, street: 0, board: [], hole: [42, 26], position: 'BB', spot: 'vs-open', bb: 100, pot: 400,
      toCall: 150, stack: 9900, effective: 9900, invested: 100, spr: 0, opponents: 1, behind: 0, inPosition: false,
      initiative: false, betFaced: 0.6, bettor: 4, tier: 'solver', chosen: 0, equity: 0.4666, rangeEquity: 0.43,
      rank: 0.3077, offPolicy: false,
      nuts: { hero: 0.0045, villain: 0.019 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 100 }, allIn: false, freq: 0.0078, ev: 0, noise: 3, rangeFreq: 0.3687, response: null },
        { action: { kind: 'call', to: 250 }, allIn: false, freq: 0.9804, ev: 73, noise: 3, rangeFreq: 0.5058, response: null },
        { action: { kind: 'raise', to: 1100 }, allIn: false, freq: 0.0118, ev: 54, noise: 3, rangeFreq: 0.1255, response: { fold: 0.5202, raise: 0.114, equityWhenCalled: 0.4069, equityWhenFolded: 0.5217 } },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '000000000000000000000000010000000011111000000001112100000000121221111100012101112215000000013NKEL20000005JYnXg10000003Pmryzzzk00005Utwzzzzzz000Ddsyzzzzzzz00Fjqzzzzzzzzz0',
        '00012gjtwtwyy0023Alwyyyyyy3T0WgwyyyyyyyEUx0ThxyyyyxyQXxo0Nfsvxyxxuxxtm0fkrwyzyxxxwup2fuyzzzxwcfibvXqyzzzufRCSJymrtxzzvaD71000FxwzzuV63000000yzzmM710000000zzkG9000000000z',
        'zzzyxJG636310zzxwoE3110000wWzTI21000000kV1zWH2100000ZR1AzcK6300004105CzJE70000210146xJ500001000233S900001100000D862001000000001300000000000000000000000000000000000000000',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 573.9, width: 0.4685, beaten: 0.4693,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzyyxwzzzzzzzywqecbzzzzzzyxmZUPMzzzyzzyxtTQJEzyvtvzyxtNC53zwfelXzyxaK43yfIJNMSzwaM52uR7287GCztXB3qF2111225zVD5b610000111zE4R3100000000y2M21000000000y',
        },
      ],
    },
  },
  {
    id: 'queens-flat',
    title: 'Pocket queens only called before the flop',
    facts: {
      index: 0, event: 5, street: 0, board: [], hole: [42, 41], position: 'BTN', spot: 'vs-open', bb: 100,
      pot: 400, toCall: 250, stack: 10000, effective: 10000, invested: 0, spr: 0, opponents: 3, behind: 2,
      inPosition: true, initiative: false, betFaced: 0.6, bettor: 5, tier: 'solver', chosen: 1, equity: 0.7344,
      rangeEquity: 0.4036, rank: 0.0113, offPolicy: false,
      nuts: { hero: 0.0045, villain: 0 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 0 }, allIn: false, freq: 0, ev: 0, noise: 3, rangeFreq: 0.7903, response: null },
        { action: { kind: 'call', to: 250 }, allIn: false, freq: 0.0627, ev: 659, noise: 3, rangeFreq: 0.1313, response: null },
        { action: { kind: 'raise', to: 750 }, allIn: false, freq: 0.9373, ev: 674, noise: 3, rangeFreq: 0.0784, response: { fold: 0.4756, raise: 0.2239, equityWhenCalled: 0.6701, equityWhenFolded: 0.8029 } },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '00000127GCGJN0000125Tentux02011Ecyyzzzz14D017Rxyzzzz58jf02Blxzzzzuwzyx0Piwzzzzyzzzzz0Niyzzzzzzzzzz1nyzzzzzzzzzzz5sxzzzzzzzzzzz2yzzzzzzzzzzzz5zzzzzzzzzzzzzKzzzzzzzzzzzzzV',
        '44xywuoYQUQNL6BxurjaE74211yZ4wtTE110000jST8nSE100000ZP54ZaT31000011001vI520000000000sN910000000000p7100000000000r6100000000000x1000000000000u0000000000000e0000000000000U',
        'vv21349KJJJIIto257EKIE84311Nv35H9000000FTIrBQK100000MSAGQNMB10000420014IC100001000007E80000000000095000000000000410000000000000000000000000000000000000000000000000000000',
      ],
      villains: [
        {
          seat: 1, position: 'SB', name: 'Kit', combos: 1225, width: 1, beaten: 0.7978,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 1225, width: 1, beaten: 0.7978,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 5, position: 'CO', name: 'Nils', combos: 356, width: 0.2906, beaten: 0.7354,
          classes: [],
          grid:
            'zzzzyyyxwxvtrzzzzzyyvqodWSyyzzzxwaQH966xyxzyxvdKC411xxutzywoU8410SeFMXzvoV3000GH2BMEzujK200610011AzgJ40010000011yTF10100000000zC101000000000y1000000000000t0000000000000d',
        },
      ],
    },
  },
  {
    id: 'light-three-bet',
    title: 'Ace-five suited re-raised from the small blind',
    facts: {
      index: 0, event: 6, street: 0, board: [], hole: [51, 15], position: 'SB', spot: 'vs-open', bb: 100, pot: 400,
      toCall: 200, stack: 9950, effective: 9950, invested: 50, spr: 0, opponents: 2, behind: 1, inPosition: false,
      initiative: false, betFaced: 0.6, bettor: 5, tier: 'solver', chosen: 2, equity: 0.5304, rangeEquity: 0.43,
      rank: 0.1478, offPolicy: false,
      nuts: { hero: 0.0045, villain: 0 }, blockers: { value: 0.0338, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 50 }, allIn: false, freq: 0.5333, ev: 0, noise: 3, rangeFreq: 0.8371, response: null },
        { action: { kind: 'call', to: 250 }, allIn: false, freq: 0.0157, ev: -15, noise: 3, rangeFreq: 0.0239, response: null },
        { action: { kind: 'raise', to: 1100 }, allIn: false, freq: 0.451, ev: 7, noise: 3, rangeFreq: 0.139, response: { fold: 0.4912, raise: 0.151, equityWhenCalled: 0.4603, equityWhenFolded: 0.6038 } },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '00000115iXrxy000002Oyzzzzz01001pyzzzzzz13m01ayzzzzzz3Uyz03jzzzzzzzzzzz0yzzzzzzzzzzzz0yzzzzzzzzzzzz0zzzzzzzzzzzzz1zzzzzzzzzzzzz1zzzzzzzzzzzzz2zzzzzzzzzzzzzjzzzzzzzzzzzzzy',
        '03B45A850100020BE6GE000000551WG500000005386A2000000010004310000000000070000000000000G0000000000000D0000000000000D0000000000000T0000000000000Z0000000000000G00000000000001',
        'zwovuoqpHS721xzolshN100000usySi51000000tu6toN1000000vV10vtF00000000000s1000000000000j1000000000000l0000000000000l0000000000000V0000000000000P0000000000000000000000000000',
      ],
      villains: [
        {
          seat: 1, position: 'BB', name: 'Kit', combos: 1225, width: 1, beaten: 0.6005,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 5, position: 'BTN', name: 'Nils', combos: 574.2, width: 0.4687, beaten: 0.5342,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzyyxwzzzzzzzywqecbzzzzzzyxmZUPMzzzyzzyxtTQJEzyvtvzyxtNC53zwfelXzyxaK43yfIJNMSzwaM52uR7287GCztXB3qF2111225zVD5b610000111zE4R3100000000y2M21000000000y',
        },
      ],
    },
  },
  {
    id: 'cold-call',
    title: 'Ace-jack offsuit called with four players behind',
    facts: {
      index: 0, event: 3, street: 0, board: [], hole: [50, 37], position: 'HJ', spot: 'vs-open', bb: 100, pot: 400,
      toCall: 250, stack: 10000, effective: 10000, invested: 0, spr: 0, opponents: 5, behind: 4, inPosition: false,
      initiative: false, betFaced: 0.6, bettor: 5, tier: 'solver', chosen: 1, equity: 0.5139,
      rangeEquity: 0.3763, rank: 0.0664, offPolicy: false,
      nuts: { hero: 0.0045, villain: 0 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 0 }, allIn: false, freq: 0.7804, ev: 0, noise: 3, rangeFreq: 0.9133, response: null },
        { action: { kind: 'call', to: 250 }, allIn: false, freq: 0.0196, ev: -58, noise: 3, rangeFreq: 0.0349, response: null },
        { action: { kind: 'raise', to: 750 }, allIn: false, freq: 0.2, ev: 12, noise: 3, rangeFreq: 0.0518, response: { fold: 0.6107, raise: 0.232, equityWhenCalled: 0.3681, equityWhenFolded: 0.6351 } },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '0003Elorsrrqq0027WqsuuuuuuLh0dwyyyyyzyymow0xyyyzzzzzrsyy0yyzzzzzzywyzz0zzzzzzzyxzzzzPyzzzzzyyzzzzzyzzzzzyyzzzzzzyzzzzyyzzzzzzzyzzzyyzzzzzzzzzzzyyzzzzzzzzzzzyyzzzzzzzzzzz',
        '89slZ00000000AInfI00000000G0UF000000000100Y0000000000000s0000000000000x0000000000000W000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
        'rq7CCDA878899phBDB97555555OIV7311111011CB3R211100000871171100000013100100000001200004100000110000010000011000000100001100000001000110000000000011000000000001100000000000',
      ],
      villains: [
        {
          seat: 1, position: 'CO', name: 'Kit', combos: 1225, width: 1, beaten: 0.6342,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 2, position: 'BTN', name: 'Mara', combos: 1225, width: 1, beaten: 0.6342,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 3, position: 'SB', name: 'Theo', combos: 1225, width: 1, beaten: 0.6342,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 4, position: 'BB', name: 'Ada', combos: 1225, width: 1, beaten: 0.6342,
          classes: [],
          grid:
            'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        },
        {
          seat: 5, position: 'LJ', name: 'Nils', combos: 181.6, width: 0.1483, beaten: 0.5154,
          classes: [],
          grid:
            'zzyxuURNKMMMLyzvspUPKKJHGFtSzpgLND85233SNNziSQG62111HIJNzXTLE22101423EzQMF1000010152xQL81001000002dL920000000000PIA10000000000bB210000000000R2000000000000M0000000000000K',
        },
      ],
    },
  },
  {
    id: 'squeeze-missed',
    title: 'Pocket tens only called against a raise and a call',
    facts: {
      index: 0, event: 7, street: 0, board: [], hole: [34, 33], position: 'BB', spot: 'squeeze', bb: 100, pot: 650,
      toCall: 150, stack: 9900, effective: 9900, invested: 100, spr: 0, opponents: 2, behind: 0, inPosition: false,
      initiative: false, betFaced: 0.6, bettor: 3, tier: 'solver', chosen: 1, equity: 0.4592,
      rangeEquity: 0.2495, rank: 0.0234, offPolicy: false,
      nuts: { hero: 0, villain: 0 }, blockers: { value: 0, bluffs: 0.0385 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 100 }, allIn: false, freq: 0, ev: 0, noise: 3, rangeFreq: 0.724, response: null },
        { action: { kind: 'call', to: 250 }, allIn: false, freq: 0.098, ev: 307, noise: 3, rangeFreq: 0.2039, response: null },
        { action: { kind: 'raise', to: 1350 }, allIn: false, freq: 0.902, ev: 404, noise: 3, rangeFreq: 0.0722, response: { fold: 0.4169, raise: 0.1522, equityWhenCalled: 0.5795, equityWhenFolded: 0.6946 } },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '00000125I9EHH0000126OVXfln010016Lhruwwu1350138Xuwxvt6FVT012Iarrvwqrxvi036Rrvxxwxyxwx01ARmxxxyyyxxr15MZwvyyywyyxx18Iqwyyzxyxwxx1Hbkyyzxyyyyxx1Vhyyxyzzzzyyy2vyyxyzzzzzyyz2',
        '00Brqruqbheca00ppnonWPNHB9Ti0xvrdH74234iho2tspR42236cWPR6qveN77335523EXvrX7321221121uxpXD221111127xtcP2311021122wqg93110211221yiNE1001101122yTH10110000111x3102100000110w',
        'zzo7873479777zzAABA6555332VGz1331111111GF6x542111000HF55t7221000043013S21110001100115110000000000021100000000000200000000000000110000000000000000000000000010000000000001',
      ],
      villains: [
        {
          seat: 3, position: 'CO', name: 'Theo', combos: 353.2, width: 0.2884, beaten: 0.6502,
          classes: [],
          grid:
            'zzzzyyyxwxvtrzzzzzyyvqodWSyyzzzxwaQH966xyxzyxvdKC411xxutzywoU8410SeFMXzvoV3000GH2BMEzujK200610011AzgJ40010000011yTF10100000000zC101000000000y1000000000000t0000000000000d',
        },
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 155, width: 0.1265, beaten: 0.6604,
          classes: [],
          grid:
            '44xywuoYQUQNL6BxurjaE74211yZ4wtTE110000jST8nSE100000ZP64ZaT31000011001vI520000000000sN910000000000p7100000000000r6100000000000x1000000000000t0000000000000e0000000000000U',
        },
      ],
    },
  },
  {
    id: 'all-in-jacks',
    title: 'Pocket jacks call an all-in before the flop',
    facts: {
      index: 1, event: 9, street: 0, board: [], hole: [38, 39], position: 'BB', spot: 'vs-4bet', bb: 100,
      pot: 11150, toCall: 8900, stack: 8900, effective: 8900, invested: 1100, spr: 0, opponents: 1, behind: 0,
      inPosition: false, initiative: false, betFaced: 3.9556, bettor: 4, tier: 'solver', chosen: 1, equity: 0.519,
      rangeEquity: 0.4556, rank: 0.2221, offPolicy: false,
      nuts: { hero: 0.0361, villain: 0.0813 }, blockers: { value: 0.0716, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 1100 }, allIn: false, freq: 0, ev: 0, noise: 6, rangeFreq: 0.4936, response: null },
        { action: { kind: 'call', to: 10000 }, allIn: true, freq: 1, ev: 1507, noise: 6, rangeFreq: 0.5064, response: null },
      ],
      rangeGrid:
        'zzzyxJG636310zzxwoE3110000wWzTI21000000kV1zWH2100000ZR1AzcK6300004105CzJE70000210146xJ500001000233S900001100000D862001000000001300000000000000000000000000000000000000000',
      strategyGrid: [
        '00000zzzzzzzz00zzzzzzzzzzz0z0zzzzzzzzzz0zz0zzzzzzzzzzzzz0zzzzzzzzzzzzz0zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        'zzzzz00000000zz00000000000z0z0000000000z00z0000000000000z0000000000000z00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 61.7, width: 0.0503, beaten: 0.519,
          classes: [],
          grid:
            'xs000016EACGKtt000146677980Rv00042311347NDt002211111E711P0000000021000300000001000001000000000000010100000000000221000000000000310000000000001000000000000000000000000001',
        },
      ],
    },
  },
  {
    id: 'continuation-bet',
    title: 'A small bet with nothing on a good board',
    facts: {
      index: 1, event: 10, street: 1, board: [46, 25, 4], hole: [42, 14], position: 'BTN', spot: 'checked-to',
      bb: 100, pot: 550, toCall: 0, stack: 9750, effective: 9750, invested: 250, spr: 17.7273, opponents: 1,
      behind: 0, inPosition: true, initiative: true, betFaced: 0, bettor: -1, tier: 'solver', chosen: 1,
      equity: 0.3768, rangeEquity: 0.5668, rank: 0.7714, offPolicy: false,
      nuts: { hero: 0.2032, villain: 0.0708 }, blockers: { value: 0, bluffs: 0 },
      next: { outs: 6, hit: 0.1277, danger: 0, volatility: 0.0426 },
      options: [
        { action: { kind: 'check', to: 0 }, allIn: false, freq: 0.0879, ev: 203, noise: 4.6, rangeFreq: 0.2045, response: null },
        { action: { kind: 'bet', to: 180 }, allIn: false, freq: 0.7562, ev: 202, noise: 4.9, rangeFreq: 0.6068, response: { fold: 0.4037, raise: 0.1403, equityWhenCalled: 0.2301, equityWhenFolded: 0.5935 } },
        { action: { kind: 'bet', to: 410 }, allIn: false, freq: 0.1559, ev: 202, noise: 5.2, rangeFreq: 0.1886, response: { fold: 0.5429, raise: 0.06, equityWhenCalled: 0.1724, equityWhenFolded: 0.5489 } },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzyyxwzzzzzzzywqecbzzzzzzyxmZUPMzzzyzzyxtTQJEzyvtvzyxtNC53zwfelXzyxaK43yfIJNMSzwaM52uR7287GCztXB3qF2111225zVD5b610000111zE4R3100000000y2M21000000000y',
      strategyGrid: [
        '00N78P0M221030000100FWDI0JY0HJBR3dd7M3EC0LE219EA8D35G2C5A6H378739Q2E150J7L333800KUfo06GKS0JPmK62BRq4SE5D2qK017ZCg8R643S0111UIB0E451c2610rBIB24000677508G58021k8116m713061',
        'mxcsqXuRGZdbLy3edldwQ9dYxPOdieeKoJFnZkengdjsjqTmgaulhpVkbYhRWqgviUkUhiafXLVdvXpuOQFBMtjeXygW7doiQU7RDMtSa3eytfQUJXGlqhTxyyoVZZyZtpmLxsup8gYdxlpbwcosrzlSfX6Zk9rxwnDltswIL',
        'D210145ChNLOa1wLMDM3KK892H3M03AF83754C70J125F1I3BC3929IAEL1VM1C195EIHCP0LJRJ0KA5H550d0000114724FO42UKP1KN6115C0K0JI85F4211A08F1C25D2014A079B1AAO3H41306GFKtOE6112607533bd',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 517.5, width: 0.4788, beaten: 0.3417,
          classes: [
            { key: 'set', share: 0.0057, beaten: 0 },
            { key: 'two-pair', share: 0.0255, beaten: 0 },
            { key: 'top-pair', share: 0.1128, beaten: 0 },
            { key: 'middle-pair', share: 0.1463, beaten: 0 },
            { key: 'weak-pair', share: 0.1052, beaten: 0 },
            { key: 'ace-high', share: 0.1683, beaten: 0 },
            { key: 'nothing', share: 0.4361, beaten: 0.7835 },
          ],
          grid:
            '00012fasvruqv00226jujuvxmq3Q0WdsmyxxxqxENt0QepxqxxuwPOwg0KZknxxuxqwxsj0ehlwxwxtqsvro2VpxvwwwtcfibtWpxxxytfQCSJtlqjtsysZD71000FwsuypU63000000xvweH610000000xpfF9000000000t',
        },
      ],
    },
  },
  {
    id: 'flop-overfold',
    title: 'Middle pair folded to a small bet',
    facts: {
      index: 2, event: 11, street: 1, board: [46, 25, 4], hole: [27, 23], position: 'BB', spot: 'vs-bet', bb: 100,
      pot: 730, toCall: 180, stack: 9750, effective: 9750, invested: 250, spr: 17.7273, opponents: 1, behind: 0,
      inPosition: false, initiative: false, betFaced: 0.3273, bettor: 4, tier: 'solver', chosen: 0, equity: 0.5979,
      rangeEquity: 0.431, rank: 0.2575, offPolicy: false,
      nuts: { hero: 0.0515, villain: 0.209 }, blockers: { value: 0.0618, bluffs: 0.037 },
      next: { outs: 0, hit: 0, danger: 0.0851, volatility: 0.0426 },
      options: [
        { action: { kind: 'fold', to: 0 }, allIn: false, freq: 0.0002, ev: 0, noise: 9.9, rangeFreq: 0.4125, response: null },
        { action: { kind: 'call', to: 180 }, allIn: false, freq: 0.9983, ev: 216, noise: 7.6, rangeFreq: 0.4521, response: null },
        { action: { kind: 'raise', to: 730 }, allIn: false, freq: 0.0015, ev: 197, noise: 9.6, rangeFreq: 0.1355, response: { fold: 0.419, raise: 0.0232, equityWhenCalled: 0.4449, equityWhenFolded: 0.8099 } },
      ],
      rangeGrid:
        '00012fasvruqv00226jujuvxmq3Q0WdsmyxxxqxENt0QepxqxxuwPOwg0KZknxxuxqwxsj0ehlwxwxtqsvro2VpxvwwwtcfibtWpxxxytfQCSJtlqjtsysZD71000FwsuypU63000000xvweH610000000xpfF9000000000t',
      strategyGrid: [
        '0000000AD8G0D0000000000000000AEK0plxt0t00E06H0Zcyl0r00oG0D0ddws0r20yuW00PKyy0y0000000000000R0zzzv00eqx0ze0zzzz0z0Nh0wW0zzzz0zv0Q0vl0zzzz0zzy10X0000000000000V0zzzz0zzzx01',
        '00zzzyiYKW6e72076TU0tpux1tzJzZXep9A26t5zYgzWVgIJ1Cy7zjBbzDu9724f6xd15Fqz7711w1x0zzzz0xkuw1tYz0003zz212w0Lz0000y0z23b1Oz0000y00z2b06z0000z000yL0p1vviv3ydVT04Ey0000x00004x',
        'zz0000HISLdLfxzstWVz6A52y60g0GD1A1410610R50NDJ7502110G070Z5DF13K20M00E90TY00302z0000z2F53y600000200J8130000000100aFO26000001040YO480000000000eSAy44H4w1MUWzvH1000020002v1',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 315.6, width: 0.2919, beaten: 0.6769,
          classes: [
            { key: 'set', share: 0.0027, beaten: 0 },
            { key: 'two-pair', share: 0.0241, beaten: 0 },
            { key: 'overpair', share: 0.0149, beaten: 0 },
            { key: 'top-pair', share: 0.1707, beaten: 0 },
            { key: 'middle-pair', share: 0.1281, beaten: 0.1353 },
            { key: 'weak-pair', share: 0.0818, beaten: 1 },
            { key: 'ace-high', share: 0.2405, beaten: 1 },
            { key: 'nothing', share: 0.3373, beaten: 1 },
          ],
          grid:
            'mwbspXtRGZcbLy3ecldvQ9dYvNOdideKnIEgNTOnfdjsipScOHNHhoVjbYgQTOIIAUjRdfaeWJC742orGHB6MrhOA42V5CFH9E7Q8841X2527576JU983a72111113xIB4T210000011wB3G200000000061G01000000000L',
        },
      ],
    },
  },
  {
    id: 'flush-draw-fold',
    title: 'A flush draw folded to a small bet',
    facts: {
      index: 2, event: 11, street: 1, board: [46, 30, 4], hole: [26, 18], position: 'BB', spot: 'vs-bet', bb: 100,
      pot: 730, toCall: 180, stack: 9750, effective: 9750, invested: 250, spr: 17.7273, opponents: 1, behind: 0,
      inPosition: false, initiative: false, betFaced: 0.3273, bettor: 4, tier: 'solver', chosen: 0, equity: 0.4716,
      rangeEquity: 0.437, rank: 0.3936, offPolicy: false,
      nuts: { hero: 0.0257, villain: 0.1991 }, blockers: { value: 0, bluffs: 0 },
      next: { outs: 9, hit: 0.1915, danger: 0, volatility: 0.2234 },
      options: [
        { action: { kind: 'fold', to: 0 }, allIn: false, freq: 0, ev: 0, noise: 9.8, rangeFreq: 0.4133, response: null },
        { action: { kind: 'call', to: 180 }, allIn: false, freq: 0.9575, ev: 385, noise: 7.3, rangeFreq: 0.4987, response: null },
        { action: { kind: 'raise', to: 730 }, allIn: false, freq: 0.0425, ev: 354, noise: 8.1, rangeFreq: 0.0881, response: { fold: 0.4648, raise: 0.1091, equityWhenCalled: 0.3931, equityWhenFolded: 0.5621 } },
      ],
      rangeGrid:
        '00012eiprqtuv00129bqxwuqRt3O0RZuwxxwuwtEMt0PhvuxqqvtPVjm0Mdruwurxriwsm0fjqwxrwvwwwqo2csyyrytvbeeauWqxyxynfQCSJxlqrwixnZC71000EwurymU63000000ylujB710000000nfgF9000000000r',
      strategyGrid: [
        '000000ITWTQ0S0000000000000000000fhdjk0m100000cfkpp0m100000aXdkj0d0000000000000A0spr00khkk0kb0xur0w0jkk0kb0xyw0wy0Xc0ja0xqy0zzv0a0kl0wsy0zzzx30a0000001000000Z0smx0yzyzv0H',
        '06puszaNHHHgG90deW0swyzz9vzjzkkzDAF65f3yplzjzJHE87g8yktjzzOSKFEvFz0zzz0yzzzzizoz384zzDGFFuENz135z2zGFFvFIz202z10zGFsFFz110z002yFxF5z110z0000wtFz5wxzegjjwg0iDu120z00001bW',
        'ztA47079CEIJHqzMLTz73100q40G0FF0787AAKA0AE0G033123J50F6G0010202460z000z10000H010323002100512002201000040601110200C871A018100021920902510000206A0u320LIGG3IzHD55B1010104OD',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 214.9, width: 0.1988, beaten: 0.054,
          classes: [
            { key: 'set', share: 0.0158, beaten: 0 },
            { key: 'two-pair', share: 0.0436, beaten: 0 },
            { key: 'overpair', share: 0.0099, beaten: 0 },
            { key: 'top-pair', share: 0.1541, beaten: 0 },
            { key: 'middle-pair', share: 0.1312, beaten: 0 },
            { key: 'weak-pair', share: 0.0968, beaten: 0 },
            { key: 'flush-draw', share: 0.0385, beaten: 0.0752 },
            { key: 'straight-draw', share: 0.0782, beaten: 0 },
            { key: 'ace-high', share: 0.2189, beaten: 0 },
            { key: 'nothing', share: 0.2131, beaten: 0.24 },
          ],
          grid:
            'Mb8GSrQPPZWeQUCIIYiGD8aRvK7RON7QJIORRMHAQWELBIPJJKEBZUGPTVWcZJFD8rnI3FqBK02050IGB8O20VZE821XA27F4C2gDE30O5515088ARM61P92000012mD92I310000011k82O300000000051B10000000000G',
        },
      ],
    },
  },
  {
    id: 'multiway-bluff',
    title: 'King-jack high bets into two players',
    facts: {
      index: 1, event: 9, street: 1, board: [24, 27, 29], hole: [45, 39], position: 'BB', spot: 'first-to-act',
      bb: 100, pot: 800, toCall: 0, stack: 9750, effective: 9750, invested: 250, spr: 12.1875, opponents: 2,
      behind: 2, inPosition: false, initiative: false, betFaced: 0, bettor: -1, tier: 'multiway', chosen: 1,
      equity: 0.1805, rangeEquity: 0.3056, rank: 0.8068, offPolicy: false,
      nuts: { hero: 0.0667, villain: 0.0598 }, blockers: { value: 0, bluffs: 0.0222 },
      next: { outs: 3, hit: 0.0638, danger: 0, volatility: 0.4362 },
      options: [
        { action: { kind: 'check', to: 0 }, allIn: false, freq: 1, ev: 66, noise: 4.2, rangeFreq: 0.992, response: null },
        { action: { kind: 'bet', to: 400 }, allIn: false, freq: 0, ev: -3, noise: 4.2, rangeFreq: 0.008, response: { fold: 0.1292, raise: 0.332, equityWhenCalled: 0.2772, equityWhenFolded: 0.4368 } },
      ],
      rangeGrid:
        '00Brqruqbheca00ppnonWPNHB9Ti0xvrdH74234iho2tspR42236cWPR6qveN77335523EXvrX7321221121uxpXD221111127xtdP2311021122wqg93110211221yiNE1001101122yTH10110000111x3102100000110w',
      strategyGrid: [
        'yzzzzlzzzzzzzzzzzzzzzzzzzzzzvzzyzzzzzzzzzzzzwzzzzzzzzzzzztzzzzzzzwzzzxezzyzxwxzzzzzzzzzzzzzzzzzzxzzzzzzzzzzzzwzzzzzzzzzzzzwzzzzzzzzzzzzszzzzzzzzzzzzqzzzzzyzzzzzzqzzzzzzz',
        '10000E0000000000000000000000400100000000000030000000000006000000030002L00102320000000000000000002000000000000300000000000030000000000007000000000000900000100000090000000',
      ],
      villains: [
        {
          seat: 3, position: 'CO', name: 'Theo', combos: 306.9, width: 0.2839, beaten: 0.3017,
          classes: [
            { key: 'quads', share: 0.0033, beaten: 0 },
            { key: 'full-house', share: 0.0166, beaten: 0 },
            { key: 'trips', share: 0.0643, beaten: 0 },
            { key: 'overpair', share: 0.0782, beaten: 0 },
            { key: 'top-pair', share: 0.1171, beaten: 0 },
            { key: 'weak-pair', share: 0.1076, beaten: 0 },
            { key: 'straight-draw', share: 0.1677, beaten: 1 },
            { key: 'ace-high', share: 0.2583, beaten: 0 },
            { key: 'nothing', share: 0.187, beaten: 0.7163 },
          ],
          grid:
            'zzzzyyyxwxvtrzzzzzyyvqodWSyyzzzxwaQH966xyxzyxvdKC411xxutzywoU8410SeFMXzvoV3000GH2BMEzujK200610011AzgJ40010000011yTF10100000000zC101000000000y1000000000000t0000000000000d',
        },
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 138.1, width: 0.1278, beaten: 0.196,
          classes: [
            { key: 'quads', share: 0.0064, beaten: 0 },
            { key: 'full-house', share: 0.0225, beaten: 0 },
            { key: 'trips', share: 0.0386, beaten: 0 },
            { key: 'overpair', share: 0.0366, beaten: 0 },
            { key: 'top-pair', share: 0.0722, beaten: 0 },
            { key: 'weak-pair', share: 0.2056, beaten: 0 },
            { key: 'straight-draw', share: 0.1172, beaten: 1 },
            { key: 'ace-high', share: 0.3451, beaten: 0 },
            { key: 'nothing', share: 0.1559, beaten: 0.5053 },
          ],
          grid:
            '44xywuoYQUQNL6BxurjaE74211yZ4wtTE110000jST8nSE100000ZP64ZaT31000011001vI520000000000sN910000000000p7100000000000r6100000000000x1000000000000t0000000000000e0000000000000U',
        },
      ],
    },
  },
  {
    id: 'multiway-fold',
    title: 'Pocket nines folded with a player behind',
    facts: {
      index: 1, event: 11, street: 1, board: [49, 33, 15], hole: [28, 30], position: 'BTN', spot: 'vs-bet',
      bb: 100, pot: 1200, toCall: 400, stack: 9750, effective: 9750, invested: 250, spr: 12.1875, opponents: 2,
      behind: 1, inPosition: true, initiative: false, betFaced: 0.5, bettor: 5, tier: 'multiway', chosen: 0,
      equity: 0.1541, rangeEquity: 0.2792, rank: 0.768, offPolicy: false,
      nuts: { hero: 0.0008, villain: 0.0236 }, blockers: { value: 0, bluffs: 0 },
      next: { outs: 2, hit: 0.0426, danger: 0, volatility: 0.234 },
      options: [
        { action: { kind: 'fold', to: 0 }, allIn: false, freq: 1, ev: 0, noise: 6.3, rangeFreq: 0.5295, response: null },
        { action: { kind: 'call', to: 400 }, allIn: false, freq: 0, ev: -105, noise: 6.6, rangeFreq: 0.2467, response: null },
        { action: { kind: 'raise', to: 1360 }, allIn: false, freq: 0, ev: -286, noise: 16.2, rangeFreq: 0.2238, response: { fold: 0.2167, raise: 0, equityWhenCalled: 0.1998, equityWhenFolded: 0.5273 } },
      ],
      rangeGrid:
        '44xywuoYQUQNL6BxurjaE74211yZ4wtTE110000jST8nSE100000ZP64ZaT31000011001vI520000000000sN910000000000p7100000000000r6100000000000x1000000000000t0000000000000e0000000000000U',
      strategyGrid: [
        '00000000000000oUe5kkkkakkk0nuiPkkkkdkkk0vzxDkkklekkk0CZJ0YPJD06440zzzkzkkmekkk0zzzTzzkkfkkk0zzzHzzzkekkk0zzzFzzzzdkkl0otu0xwrp0cWb0zzzCzzzzgzjh0zzz4zzzzbxyk0zzz4zzzzbvzz',
        '000w0zywu0uoq0BG5t100040000C52Z11122000x402m633515320nQg0RZfl0qmpz000F087A1DCBz000W00570BAAy000h00021677x000i00002A8B0B54023790384v000h0000J014r000m0000M110s000o0000N300',
        'zzz3z0135z5B9z0GG1EFFFKFFFz00F1EEFDKFFF20000ACC9KACDz000z0012z396000000793K2340000000A8K46510001000DK998200020000K574z000z0011zKLK40006000000FE800090000200F7000700001100',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 199.1, width: 0.1842, beaten: 0.6926,
          classes: [
            { key: 'set', share: 0.016, beaten: 0 },
            { key: 'two-pair', share: 0.0197, beaten: 0 },
            { key: 'top-pair', share: 0.124, beaten: 0 },
            { key: 'middle-pair', share: 0.1464, beaten: 0 },
            { key: 'weak-pair', share: 0.2326, beaten: 0.9942 },
            { key: 'flush-draw', share: 0.0664, beaten: 1 },
            { key: 'straight-draw', share: 0.1881, beaten: 1 },
            { key: 'nothing', share: 0.2069, beaten: 1 },
          ],
          grid:
            '00AjRnsoY1daa00chniiTMJHA8Ki0kvmbH73234Vhn2tokQ42236NUMR6queN67334523EXurX6321221121uxoSD221111127wsXP2311021122wjg93010211221xaIC1001101122xSH10110000111w3102100000110w',
        },
        {
          seat: 5, position: 'CO', name: 'Nils', combos: 69.2, width: 0.064, beaten: 0.3236,
          classes: [
            { key: 'set', share: 0.0484, beaten: 0 },
            { key: 'two-pair', share: 0.1538, beaten: 0 },
            { key: 'top-pair', share: 0.4607, beaten: 0 },
            { key: 'middle-pair', share: 0.0135, beaten: 0 },
            { key: 'weak-pair', share: 0.0459, beaten: 0.9992 },
            { key: 'flush-draw', share: 0.1765, beaten: 1 },
            { key: 'straight-draw', share: 0.0971, beaten: 1 },
            { key: 'nothing', share: 0.0042, beaten: 1 },
          ],
          grid:
            'zNbqxT8RJwBAMV0GE1CCCBH977g60E0CB75D211l5N00AB734100w410000000000H00000210100080000002150003000000015000000000000A0001000000007400000000000000000000000000100000000000000',
        },
      ],
    },
  },
  {
    id: 'overpair-call',
    title: 'Pocket aces call a raise on a wet flop',
    facts: {
      index: 2, event: 12, street: 1, board: [30, 26, 8], hole: [51, 48], position: 'BTN', spot: 'vs-raise',
      bb: 100, pot: 2260, toCall: 890, stack: 9340, effective: 9340, invested: 660, spr: 17.7273, opponents: 1,
      behind: 0, inPosition: true, initiative: true, betFaced: 0.6496, bettor: 2, tier: 'solver', chosen: 1,
      equity: 0.5428, rangeEquity: 0.4276, rank: 0.2009, offPolicy: false,
      nuts: { hero: 0.0299, villain: 0.0841 }, blockers: { value: 0, bluffs: 0 },
      next: { outs: 0, hit: 0, danger: 0.234, volatility: 0.5638 },
      options: [
        { action: { kind: 'fold', to: 410 }, allIn: false, freq: 0.0009, ev: 0, noise: 33.2, rangeFreq: 0.4232, response: null },
        { action: { kind: 'call', to: 1300 }, allIn: false, freq: 0.9071, ev: 378, noise: 34.6, rangeFreq: 0.5132, response: null },
        { action: { kind: 'raise', to: 3190 }, allIn: false, freq: 0.092, ev: 207, noise: 34.3, rangeFreq: 0.0636, response: { fold: 0.3892, raise: 0.2779, equityWhenCalled: 0.4021, equityWhenFolded: 0.7637 } },
      ],
      rangeGrid:
        '4FEMZq1IOSKVY0dPsxy0aQbIkl1Idene0MBgPD83ZMps80586154ItNhu40WOH8B8utU23sXED691010000Ei000D006E41D500R3300B92031070942188201000126002010000000y31B2000000000R0810000000000f',
      strategyGrid: [
        '014PZ0A9NW0Xay0Zjk0EaWc0jkzy0881KYal1ZOzzB005KJvwAywzzC000H0NzIzy001P100QJc0hrGKGHH00mng0wnzzzg0rqw0X1utzzzzieq0rc2yxzzzzzlrwWxCoj0411700C9F0XTzzzzzsyzzzKzxzzzzzvwzzzHzz',
        'ywtZQynpcSESO0yPGFxiOSFfFE00ypqxcROE5Pb00ktysbT3161300jxpGQyb0000xwxJ5bsXgCsI8hdiXNs8DBEt09000Dy572xE1450000EK1x8K01200000653O10ABVAE11kt022g0100000700000010000031000200',
        '1221102001l110010022118K110112103100t000046114D12j010032AiI100h00131HsO720A700121BL7r115623000613212Ey000000318103x000000083050n25TljxrF6noiJSW0000001000f000000012000g00',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 31.3, width: 0.029, beaten: 0.7202,
          classes: [
            { key: 'set', share: 0.0861, beaten: 0 },
            { key: 'two-pair', share: 0.1937, beaten: 0 },
            { key: 'top-pair', share: 0.0178, beaten: 1 },
            { key: 'middle-pair', share: 0.1578, beaten: 1 },
            { key: 'weak-pair', share: 0.0648, beaten: 1 },
            { key: 'flush-draw', share: 0.1815, beaten: 1 },
            { key: 'straight-draw', share: 0.2778, beaten: 1 },
            { key: 'ace-high', share: 0.0043, beaten: 1 },
            { key: 'nothing', share: 0.0161, beaten: 1 },
          ],
          grid:
            '00000400006100000000247347000680000020000706004241000011000725421500000T00011000300Y2187bPF0004B030M61000000108D02A0000000000004010000000000r3300000000000000000000000000',
        },
      ],
    },
  },
  {
    id: 'slow-played-set',
    title: 'A set checked while the hearts come in',
    facts: {
      index: 2, event: 14, street: 2, board: [46, 34, 25, 2], hole: [27, 24], position: 'BTN', spot: 'checked-to',
      bb: 100, pot: 910, toCall: 0, stack: 9570, effective: 9570, invested: 430, spr: 10.5165, opponents: 1,
      behind: 0, inPosition: true, initiative: true, betFaced: 0, bettor: -1, tier: 'solver', chosen: 0,
      equity: 0.8421, rangeEquity: 0.4612, rank: 0.1042, offPolicy: false,
      nuts: { hero: 0.1667, villain: 0.0801 }, blockers: { value: 0, bluffs: 0 },
      next: { outs: 0, hit: 0, danger: 0, volatility: 0.5109 },
      options: [
        { action: { kind: 'check', to: 0 }, allIn: false, freq: 0.0001, ev: 1202, noise: 9.1, rangeFreq: 0.53, response: null },
        { action: { kind: 'bet', to: 360 }, allIn: false, freq: 0.2011, ev: 1295, noise: 10.7, rangeFreq: 0.2267, response: { fold: 0.2137, raise: 0.1073, equityWhenCalled: 0.818, equityWhenFolded: 0.9308 } },
        { action: { kind: 'bet', to: 730 }, allIn: false, freq: 0.6683, ev: 1293, noise: 10.6, rangeFreq: 0.1424, response: { fold: 0.3919, raise: 0.0622, equityWhenCalled: 0.7798, equityWhenFolded: 0.9387 } },
        { action: { kind: 'bet', to: 1270 }, allIn: false, freq: 0.1305, ev: 1290, noise: 12.5, rangeFreq: 0.1008, response: { fold: 0.5569, raise: 0.0564, equityWhenCalled: 0.7296, equityWhenFolded: 0.9316 } },
      ],
      rangeGrid:
        'KDABYG5GRIFBFHJDBWfEUQGQSKMLCKRL8LUQPJNLNfUPUBJUICCAVdLHTaDcSKLAAIgRXPSiEXKA42HP46HE0VUKF32EJ63C153PH831T92132226WN92N511010122B93E310000010B9271000000000E1510000000000p',
      strategyGrid: [
        'AjVRptcaNGSK3QLZnIgCmjYFTXKKUZgmzlUXWU9SZTiwgdaPPLG3XKUh1yMzyyyxBpZhfvqf6MLMIBSWqwRy0ZXOZbFciqkydywMDDDGJhhRwazNv9D9GERWJwOyHDn64ENDfLxSwMI8R49GQWFnOyGD78MD4WA5CCCPHE0C1',
        'KBIUA10ILJCKIMSA6N3dBFQhTHDQTFJ4068AEBGCGLF38CBEFFEPMNTC21R01000M17781169A9FFP1L22F0HHHGFEbEG590401MMUQCHH5A190G3HMOILMCE0F1JG6NMGDdDC0I2MJKJLJNSBD0I0LIKQLKHHGMMMgCHF0LK',
        'K5A20412CFFE3B1H6BG9210235ME1A0804BA797B8A00736969C84A10S0900000R6H85025QILFH8D42160J56A55931230C01EGDE6D1680C0K0PLJ2E7A70G0GI3ML3E7390D1DIJ7K6B3AB0G0IJHJ974576Q6662407Q',
        'B03301M46B67b1B0090200110550110105B99BSA1120478DGHJQ1916U030000113236368KBB9BHK461C0Q44B650603316012A58RB07F23021A6APC57M2609E2BETB24I12036D8FRB48MB317AH8ALa7SS1K1JPS0LE',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 191.2, width: 0.1847, beaten: 0.906,
          classes: [
            { key: 'flush', share: 0.094, beaten: 0 },
            { key: 'set', share: 0.0004, beaten: 1 },
            { key: 'two-pair', share: 0.0281, beaten: 1 },
            { key: 'top-pair', share: 0.255, beaten: 1 },
            { key: 'middle-pair', share: 0.2636, beaten: 1 },
            { key: 'weak-pair', share: 0.1038, beaten: 1 },
            { key: 'flush-draw', share: 0.0991, beaten: 1 },
            { key: 'straight-draw', share: 0.1436, beaten: 1 },
            { key: 'ace-high', share: 0.0118, beaten: 1 },
            { key: 'nothing', share: 0.0007, beaten: 1 },
          ],
          grid:
            '00012IU86C74100130d0jklfgT3I0BYee142100EPe0SCleCB980O0om0M6frrvkqIkiOl0VELBBB0v0vr9l0Tcnndm6j0HbBkFD8BD05a00O4e0B8DE04R001000078B03P00000000BF01J000000000C01B00000000001',
        },
      ],
    },
  },
  {
    id: 'semi-bluff',
    title: 'A flush draw bets the turn again',
    facts: {
      index: 2, event: 14, street: 2, board: [46, 26, 4, 13], hole: [42, 38], position: 'BTN', spot: 'checked-to',
      bb: 100, pot: 910, toCall: 0, stack: 9570, effective: 9570, invested: 430, spr: 10.5165, opponents: 1,
      behind: 0, inPosition: true, initiative: true, betFaced: 0, bettor: -1, tier: 'solver', chosen: 2,
      equity: 0.3348, rangeEquity: 0.436, rank: 0.4973, offPolicy: false,
      nuts: { hero: 0.2039, villain: 0.0613 }, blockers: { value: 0, bluffs: 0.2594 },
      next: { outs: 15, hit: 0.3261, danger: 0, volatility: 0.4891 },
      options: [
        { action: { kind: 'check', to: 0 }, allIn: false, freq: 0.1751, ev: 556, noise: 13.2, rangeFreq: 0.5387, response: null },
        { action: { kind: 'bet', to: 360 }, allIn: false, freq: 0.087, ev: 561, noise: 13.9, rangeFreq: 0.1206, response: { fold: 0.2446, raise: 0.0766, equityWhenCalled: 0.298, equityWhenFolded: 0.4483 } },
        { action: { kind: 'bet', to: 730 }, allIn: false, freq: 0.3058, ev: 569, noise: 14.4, rangeFreq: 0.1691, response: { fold: 0.4179, raise: 0.0271, equityWhenCalled: 0.2852, equityWhenFolded: 0.4038 } },
        { action: { kind: 'bet', to: 1270 }, allIn: false, freq: 0.432, ev: 572, noise: 13.3, rangeFreq: 0.1716, response: { fold: 0.5695, raise: 0.0099, equityWhenCalled: 0.2674, equityWhenFolded: 0.3857 } },
      ],
      rangeGrid:
        'lrEIiElVSbgcjv4WbJOyBUXCwDGfFIQOZNUBRIFFcJfcZSLDKIG7eIRWnWUjmLLHBPHXaQiFtZHA42mvIE93aoJP541P478FIHQgRI31OA4164282fR72Q91000113SL83M110000011h74L3000000000G1C00000000000n',
      strategyGrid: [
        '0IkfmeQSRRDwHE06AZX0kv0y7xy5taYkiVdGUtTz6wdMMlSSSPlQyYaTjPuRVaYoZvWqSWJxaLZcfaK0hguw0yy1z1zZqdbSjyzGdZrYXvfhVQzKzbEubR0yyyy0xy0b0bExYbaezeCyzxgzAzzzy2zz1z0xJwbeah0Xjxjzw',
        '3B5611T4C36139o8D4HBD2D1K10A5214H9CJ7380C0DBDD7GA8550516BB56E55231I3BBP2644625QAII43211000037745400B5724D3CAG307058282H010101147SB31444804500170T000010010111252350422301',
        'UI8DAE7KHJ71COBEPJAD21W1K00E1A93094C4140V39GI0H9F3380K8E5B0H785391A1F9H0CV852BFD01002001060D16DI900G653BA1337T0J0BG03BU0000110n4B461536705L00030D0001600K0K0A144AC0G40300',
        'SE2236086CZ0TE0XD30c10G0E00W0CH80D6EK2K0D00C80A89P6M02GB0D0A9CI6E204790075ECGA0d0000w00x0s0A1989300JBF4C5054720G08N2DKE0000x008CM9c0IHF60CN0018090000p00e0e1V0EFC108A0A02',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 210.6, width: 0.2035, beaten: 0.0835,
          classes: [
            { key: 'set', share: 0.0073, beaten: 0 },
            { key: 'two-pair', share: 0.0393, beaten: 0 },
            { key: 'top-pair', share: 0.2077, beaten: 0 },
            { key: 'middle-pair', share: 0.2997, beaten: 0 },
            { key: 'weak-pair', share: 0.2193, beaten: 0 },
            { key: 'flush-draw', share: 0.0349, beaten: 0.9244 },
            { key: 'straight-draw', share: 0.0206, beaten: 0.2187 },
            { key: 'ace-high', share: 0.119, beaten: 0 },
            { key: 'nothing', share: 0.0523, beaten: 0.8939 },
          ],
          grid:
            '00011TeGHP4cE00114b0irlq5t3E08GBl3471Y0CGZ059s75C2d4MHEA03XA5J3j5jm9EA0P68J9o8p0gsog0TljhIsHo2402kV9K5sBEc1001n0iHCe5JQ0000001VGdJ2S00000000jUDa16100000000V9E0000000000C',
        },
      ],
    },
  },
  {
    id: 'draw-call',
    title: 'A small flush draw calls a big turn bet',
    facts: {
      index: 4, event: 15, street: 2, board: [46, 30, 4, 41], hole: [22, 18], position: 'BB', spot: 'vs-bet',
      bb: 100, pot: 1640, toCall: 730, stack: 9570, effective: 9570, invested: 430, spr: 10.5165, opponents: 1,
      behind: 0, inPosition: false, initiative: false, betFaced: 0.8022, bettor: 4, tier: 'solver', chosen: 1,
      equity: 0.2419, rangeEquity: 0.4603, rank: 0.9481, offPolicy: false,
      nuts: { hero: 0.037, villain: 0.4671 }, blockers: { value: 0, bluffs: 0.0305 },
      next: { outs: 9, hit: 0.1957, danger: 0, volatility: 0.3587 },
      options: [
        { action: { kind: 'fold', to: 0 }, allIn: false, freq: 0.6645, ev: 0, noise: 30.8, rangeFreq: 0.4461, response: null },
        { action: { kind: 'call', to: 730 }, allIn: false, freq: 0.2042, ev: 13, noise: 26.3, rangeFreq: 0.5132, response: null },
        { action: { kind: 'raise', to: 2390 }, allIn: false, freq: 0.1313, ev: -73, noise: 46.5, rangeFreq: 0.0406, response: { fold: 0.4369, raise: 0.031, equityWhenCalled: 0.184, equityWhenFolded: 0.3167 } },
      ],
      rangeGrid:
        '00011bOGDCBbE001150itnpp0b2E0FJlGGEA6T5DHh0EgG9A73X3NOcX0KCIEC9gBl0trl0dhouxKscsC75m28BDCVBEr325Y5VCACkBCc302I11pCDNC8W1000001rCbE4R00000000sVCe06100000000FBA1000000000P',
      strategyGrid: [
        '00C3E9fkqzzxy00000030210009000001051203400000A0000M0A00040JU900d0500000zyzyz0zz3wxzzzjUPqpVz2kwzvzzgewnnz3vwzzzzzXuefz1nwz7kzzzuhpz0sxz0fzzzzcvu00960007Rz0az0php0000p00z',
        'zznwlqKF90021znbvvawywxyxyqgwzzwyzuyxzwuwzzQvlTvsidNouzWuvfEcedMZuauusu01010z00w31000FNV7AM0xF20400BJ2C70w4100000P5LC0yC10000005I80y710000000N45wzo1z000000P0yA1000000000',
        '00000000000000CO44P00121200J300300000000300Z44W47H0c050T031HELM0Q0P557500000000000000284107000000007210501020000031080102000000002010100000000003020000000000101000000000',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 33.8, width: 0.0326, beaten: 0.017,
          classes: [
            { key: 'straight', share: 0.0666, beaten: 0 },
            { key: 'set', share: 0.0415, beaten: 0 },
            { key: 'two-pair', share: 0.1361, beaten: 0 },
            { key: 'overpair', share: 0.0212, beaten: 0 },
            { key: 'top-pair', share: 0.2569, beaten: 0 },
            { key: 'middle-pair', share: 0.0216, beaten: 0 },
            { key: 'weak-pair', share: 0.0844, beaten: 0 },
            { key: 'flush-draw', share: 0.0536, beaten: 0.0146 },
            { key: 'straight-draw', share: 0.1388, beaten: 0 },
            { key: 'ace-high', share: 0.1356, beaten: 0 },
            { key: 'nothing', share: 0.0436, beaten: 0.3722 },
          ],
          grid:
            '7E15214457756H1A9HB01041800D411301000401B208069543632D293066522611C400O00000001003500564110410220104211020001010042204100000001120400000000062030000000000002000000000000',
        },
      ],
    },
  },
  {
    id: 'close-call',
    title: 'Second pair calls a pot-sized river bet',
    facts: {
      index: 3, event: 17, street: 3, board: [42, 24, 14, 6, 46], hole: [51, 41], position: 'BTN', spot: 'vs-bet',
      bb: 100, pot: 1820, toCall: 910, stack: 9570, effective: 9570, invested: 430, spr: 10.5165, opponents: 1,
      behind: 0, inPosition: true, initiative: false, betFaced: 1, bettor: 2, tier: 'solver', chosen: 1,
      equity: 0.3443, rangeEquity: 0.3734, rank: 0.2941, offPolicy: false,
      nuts: { hero: 0.0846, villain: 0.65 }, blockers: { value: 0.0051, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 0 }, allIn: false, freq: 0.0016, ev: 0, noise: 0.1, rangeFreq: 0.5479, response: null },
        { action: { kind: 'call', to: 910 }, allIn: false, freq: 0.998, ev: 30, noise: 0.2, rangeFreq: 0.3534, response: null },
        { action: { kind: 'raise', to: 2280 }, allIn: false, freq: 0.0001, ev: -4, noise: 0.7, rangeFreq: 0.0139, response: { fold: 0.5575, raise: 0.058, equityWhenCalled: 0.0062, equityWhenFolded: 0.6126 } },
        { action: { kind: 'raise', to: 3640 }, allIn: false, freq: 0.0003, ev: -3, noise: 0.3, rangeFreq: 0.0848, response: { fold: 0.6677, raise: 0.0148, equityWhenCalled: 0.0001, equityWhenFolded: 0.5155 } },
      ],
      rangeGrid:
        '82G43CC59VB1B217E8AH99K343E60464A1512057B45D557A4131697A5BG981010DA55B8D361110IF56840R73401A91361A196000E50021220J210R200000010C01900000000041010000000000106000000000002',
      strategyGrid: [
        '000zzz3zzezgk000fPx0B60201000vjy1lL0701ZeXPzztyzzxzzoHQntzuxxxwzzptMbVbjpwzzzx100Cnq0iH1L15dBGZRicYezAz0q8ZiZeGLezXzUO00Io01Qv0Q19q17000S00MuI0h00z0000z0D09Z02000B000007',
        'tzz000v00D031kzyGa1yotyxzymy02C0xEexXxd0H300000000004eQ710311030064aDJOGA30002wzyR99zHiwByKJojGYHNRL0p0z6rQ7QLjeL0R0V9yx080xZ401x18xa000300911c3zx00000001z1Jyf000500z007',
        '000000000000010000100000000000110000303200100000000013605000100001120C000000000001000000204000200000000000020000001000001300000208003000100404N00000000005050020005000005',
        '60000000070GEE013000001001D102302002J1HP4PZ0061002006035002002000201B000000000201L300002S0W30090000000002008000000000R12g002000W1h10F000T00R3c0F010000000g0k70H000d00000g',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 10.8, width: 0.0109, beaten: 0.3442,
          classes: [
            { key: 'flush', share: 0.6509, beaten: 0 },
            { key: 'set', share: 0.0001, beaten: 0 },
            { key: 'two-pair', share: 0.0037, beaten: 0 },
            { key: 'top-pair', share: 0.0011, beaten: 0 },
            { key: 'middle-pair', share: 0.0042, beaten: 1 },
            { key: 'weak-pair', share: 0.0109, beaten: 1 },
            { key: 'ace-high', share: 0.0018, beaten: 1 },
            { key: 'nothing', share: 0.3273, beaten: 1 },
          ],
          grid:
            '00000200000000000000000000000000000000000000300002010005040000000200B900340B060001140000000000005000010000000300002000000000000000000000000000000000000000000000000000000',
        },
      ],
    },
  },
  {
    id: 'hero-call',
    title: 'Pocket tens call the third big bet',
    facts: {
      index: 6, event: 19, street: 3, board: [46, 26, 4, 13, 3], hole: [34, 33], position: 'BB', spot: 'vs-bet',
      bb: 100, pot: 5930, toCall: 3560, stack: 8840, effective: 8840, invested: 1160, spr: 3.73, opponents: 1,
      behind: 0, inPosition: false, initiative: false, betFaced: 1.5021, bettor: 4, tier: 'solver', chosen: 1,
      equity: 0.3023, rangeEquity: 0.3798, rank: 0.9403, offPolicy: false,
      nuts: { hero: 0.0142, villain: 0.6695 }, blockers: { value: 0, bluffs: 0.1219 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 0 }, allIn: false, freq: 1, ev: 0, noise: 0.6, rangeFreq: 0.6277, response: null },
        { action: { kind: 'call', to: 3560 }, allIn: false, freq: 0, ev: -691, noise: 0.1, rangeFreq: 0.3554, response: null },
        { action: { kind: 'raise', to: 8840 }, allIn: true, freq: 0, ev: -652, noise: 0.9, rangeFreq: 0.0169, response: { fold: 0.5529, raise: 0, equityWhenCalled: 0, equityWhenFolded: 0.5468 } },
      ],
      rangeGrid:
        '000005a42K4VF00012b0qnYf1p090177E44A2500F0023Q6BE4D6090001U42F6Q50m0000E27I7BCk0FSlO0FEPMAW0q0000O43J7M90Z0000F01GCF5DJ00000018JNS1P000000000MHU01000000000N5D00000000000',
      strategyGrid: [
        '00zzzzyzz40bz000HAS0FH0000A70zzzzzzzzzz0Ezpzzzzzzzzzz9zzzzzzzzzzz0Rzzzzzzzzzzzm0zzzz0zz0y00zHzzzzzzzzzzzzMzKzzzzzz0zzY0zz000Ey0w0009z5500002zwzn0zz000000000z0l7700000000',
        'zz0000100m0O0z0zipXxkizzzz0s000000000000l000000000000q000000000000Y00000000000Dx0000000z0zz0i000000000000d00000000000Qz0000z0000zz0p00000000000Cz0000i00H00z0z0000000H000',
        '0000000008z000f000020000000000000000000000000000000000000000000000000000000000020000z00010000000000000000000000000z00200000001z300z0000000zC03000000000000z0000000000000z',
      ],
      villains: [
        {
          seat: 4, position: 'BTN', name: 'Ada', combos: 11.6, width: 0.0117, beaten: 0.3024,
          classes: [
            { key: 'straight', share: 0.121, beaten: 0 },
            { key: 'set', share: 0.0624, beaten: 0 },
            { key: 'two-pair', share: 0.2017, beaten: 0 },
            { key: 'overpair', share: 0.031, beaten: 0 },
            { key: 'top-pair', share: 0.2815, beaten: 0 },
            { key: 'middle-pair', share: 0.0005, beaten: 0.875 },
            { key: 'weak-pair', share: 0.0206, beaten: 1 },
            { key: 'ace-high', share: 0.0161, beaten: 1 },
            { key: 'nothing', share: 0.2652, beaten: 1 },
          ],
          grid:
            '4C00000000801E0300070090O00300010140703001011011030000010001202000011000020000070000100001000111000201000010100000500010000000E000300000000000001000000000000000000000000',
        },
      ],
    },
  },
  {
    id: 'thin-value',
    title: 'Pocket queens bet the river for value',
    facts: {
      index: 3, event: 18, street: 3, board: [46, 25, 4, 15, 2], hole: [40, 43], position: 'BTN',
      spot: 'checked-to', bb: 100, pot: 2370, toCall: 0, stack: 8840, effective: 8840, invested: 1160, spr: 3.73,
      opponents: 1, behind: 0, inPosition: true, initiative: true, betFaced: 0, bettor: -1, tier: 'solver',
      chosen: 2, equity: 0.563, rangeEquity: 0.4882, rank: 0.4876, offPolicy: false,
      nuts: { hero: 0.4125, villain: 0.111 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'check', to: 0 }, allIn: false, freq: 0.9999, ev: 1334, noise: 0.1, rangeFreq: 0.3883, response: null },
        { action: { kind: 'bet', to: 780 }, allIn: false, freq: 0.0001, ev: 1068, noise: 0.1, rangeFreq: 0.0039, response: { fold: 0.2488, raise: 0.1518, equityWhenCalled: 0.4182, equityWhenFolded: 1 } },
        { action: { kind: 'bet', to: 1560 }, allIn: false, freq: 0, ev: 787, noise: 0.2, rangeFreq: 0.0689, response: { fold: 0.3991, raise: 0.0899, equityWhenCalled: 0.2797, equityWhenFolded: 0.9894 } },
        { action: { kind: 'bet', to: 2370 }, allIn: false, freq: 0, ev: 504, noise: 0.2, rangeFreq: 0.3227, response: { fold: 0.5032, raise: 0.0622, equityWhenCalled: 0.1708, equityWhenFolded: 0.9501 } },
        { action: { kind: 'bet', to: 3560 }, allIn: false, freq: 0, ev: 215, noise: 0.2, rangeFreq: 0.2162, response: { fold: 0.5938, raise: 0.0253, equityWhenCalled: 0.0773, equityWhenFolded: 0.8952 } },
      ],
      rangeGrid:
        '2B0001D802503C0A23281040L00C001131101030301723120101040563443020103026C2420000C91110000000080013100001000000100000300110000000E030300000000000001000000000001000000000000',
      strategyGrid: [
        '00000rzdMz0zX00000000z0z0050zyqVz11z0z000zzzxzZHz0z0z0SzzDz40z0z0t05uHzz00z0z0z0zzzz0zz0z00d11X50zz0z0z07z0920z0zz0z0z0z00000f0z000z00000000fz0z0zz000000000K000000000000',
        '00000000000000000001h00000000000030000000000001000000000000000000000000000000000000000000000j4100000000000000000000000000000000000000000000000000000000000000000000000000',
        '00000001I02001001nz6I0I00000002402H000003000106707000Y800D05200000oI2B0021000008000000000001F34210000000N0II2000005000b0000000000040000000D000000000000000000000000000000',
        '0i00080KH0j0Dk0jyC0J00g0Dy0c007Q0th0y0c0w000000002000RP00X0aH0D015Bc0U00O408000I00000000000K0s0bJ0000000U0g0910000u000O0000000A0I0g0y0M000m00000U00000002000Fyx0100000000',
        'zH00000030E0FF0G000a0000m10N0000001000N0000000Jb0q0z0000020Hg0m0y0003300Zv0r0z0Z0000z00z0zz000NHf00z0z00101Ymx0000000000000z00p0hzF010c0000000z0V0000000x00zP020y00000000',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 113.9, width: 0.1151, beaten: 0.563,
          classes: [
            { key: 'straight', share: 0.0122, beaten: 0 },
            { key: 'set', share: 0.0079, beaten: 0 },
            { key: 'two-pair', share: 0.0961, beaten: 0 },
            { key: 'top-pair', share: 0.3209, beaten: 0 },
            { key: 'middle-pair', share: 0.3756, beaten: 1 },
            { key: 'weak-pair', share: 0.185, beaten: 1 },
            { key: 'ace-high', share: 0.0011, beaten: 1 },
            { key: 'nothing', share: 0.0013, beaten: 1 },
          ],
          grid:
            '000000N00ZFUM00001W0hjUo0h060000b0060C00A0000Z0030O0070000I0040900n0000O0130U0h0nhIb0FQbh0m0r0000R1160O00d0000T0441C0NN0000000I6N22T000000001K1P0200000000067E00000000000',
        },
      ],
    },
  },
  {
    id: 'blocker-bluff',
    title: 'A small pair turned into a big river bluff',
    facts: {
      index: 3, event: 18, street: 3, board: [46, 26, 4, 13, 30], hole: [51, 14], position: 'BTN',
      spot: 'checked-to', bb: 100, pot: 2370, toCall: 0, stack: 8840, effective: 8840, invested: 1160, spr: 3.73,
      opponents: 1, behind: 0, inPosition: true, initiative: true, betFaced: 0, bettor: -1, tier: 'solver',
      chosen: 4, equity: 0.0581, rangeEquity: 0.5354, rank: 0.7581, offPolicy: false,
      nuts: { hero: 0.2819, villain: 0.1314 }, blockers: { value: 0.1476, bluffs: 0.0281 },
      next: null,
      options: [
        { action: { kind: 'check', to: 0 }, allIn: false, freq: 0.0006, ev: 138, noise: 0, rangeFreq: 0.5509, response: null },
        { action: { kind: 'bet', to: 780 }, allIn: false, freq: 0, ev: 130, noise: 0, rangeFreq: 0.0027, response: { fold: 0.2692, raise: 0.1272, equityWhenCalled: 0.0259, equityWhenFolded: 0.1454 } },
        { action: { kind: 'bet', to: 1560 }, allIn: false, freq: 0, ev: 161, noise: 0, rangeFreq: 0.2083, response: { fold: 0.4281, raise: 0.0939, equityWhenCalled: 0.0254, equityWhenFolded: 0.1017 } },
        { action: { kind: 'bet', to: 2370 }, allIn: false, freq: 0.0002, ev: 183, noise: 0, rangeFreq: 0.1163, response: { fold: 0.5346, raise: 0.0655, equityWhenCalled: 0.0235, equityWhenFolded: 0.0882 } },
        { action: { kind: 'bet', to: 3560 }, allIn: false, freq: 0.9992, ev: 240, noise: 0, rangeFreq: 0.1218, response: { fold: 0.6429, raise: 0.0458, equityWhenCalled: 0.0239, equityWhenFolded: 0.0771 } },
      ],
      rangeGrid:
        'F701509584825A03726A00D0C004001103120110802360412101131335040010226176E0000000C70000200000020012000601004000000101900130000000A010400000000000100000000000201000000000000',
      strategyGrid: [
        'dz003zzFT3g0Tx0zzz0Bzz0zZz0zz04zz0000100z0zZzz000040ezCGzzz900120z0zzz00z00z0zz5zzz00zz0zAzcz004zzC01010cz0000z000000T00e0000K0000bz00000000KP080D0000000000ez00000000000',
        '108100010000001000010010100000000000000000000000000000000000000000000000000000010000000w0p0000010000000000000000000000200003000000000000000000005000000000000000000000000',
        'M0ryS00H9L8XQ20000Qn00y0Q0000g900RLQgOS00D0600Y81fBZ006A000V40l0d0P000Hz00z0z00s000z000300000BdP00001XPq0000000500V000m0000w00007060000000M000r0u000000000009000000z0000M',
        '00004002725S700000Z0000000G00Il00OXNJZX00l0I00GmxKkQ40TP0004c11EM0a000g0000000010000s00000010RC40005P6T4001l000K00A0t0BD000000Q0005000000MF0K0000E0000000000A00000000000d',
        '0000P00RFZ6000y00000000000j00010097C0100010300B51000G0EA000GJyCj000000100000000000007000000L0NBR00ntXM65N0yEz00a0zKz6W00L0000fZzszD000000dO00a8r0K00000000zz1000000000000',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 108.1, width: 0.1092, beaten: 0.0581,
          classes: [
            { key: 'flush', share: 0.0754, beaten: 0 },
            { key: 'set', share: 0.0009, beaten: 0 },
            { key: 'two-pair', share: 0.1276, beaten: 0 },
            { key: 'top-pair', share: 0.3553, beaten: 0 },
            { key: 'middle-pair', share: 0.0002, beaten: 0 },
            { key: 'weak-pair', share: 0.4228, beaten: 0.0952 },
            { key: 'ace-high', share: 0.0178, beaten: 1 },
          ],
          grid:
            '000000h11K5CB00016U0mkUv5v0D0080Z1151200I0010V84C1620N0000O22F1G10j0000G000000q0bajP0F9cf9S0s0000S32E4I10a0000G00F5G2FH00000002IYJ1U000000000K8O11000000000J6F00000000000',
        },
      ],
    },
  },
  {
    id: 'small-bet-with-a-set',
    title: 'A set bets a third of the pot on the river',
    facts: {
      index: 3, event: 18, street: 3, board: [46, 25, 4, 15, 2], hole: [27, 24], position: 'BTN',
      spot: 'checked-to', bb: 100, pot: 2370, toCall: 0, stack: 8840, effective: 8840, invested: 1160, spr: 3.73,
      opponents: 1, behind: 0, inPosition: true, initiative: true, betFaced: 0, bettor: -1, tier: 'solver',
      chosen: 1, equity: 0.9836, rangeEquity: 0.4882, rank: 0.0698, offPolicy: false,
      nuts: { hero: 0.4125, villain: 0.1111 }, blockers: { value: 0, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'check', to: 0 }, allIn: false, freq: 0, ev: 2331, noise: 0.1, rangeFreq: 0.3884, response: null },
        { action: { kind: 'bet', to: 780 }, allIn: false, freq: 0, ev: 3655, noise: 0.1, rangeFreq: 0.0041, response: { fold: 0.2375, raise: 0.159, equityWhenCalled: 0.9785, equityWhenFolded: 1 } },
        { action: { kind: 'bet', to: 1560 }, allIn: false, freq: 0.0001, ev: 3736, noise: 0.3, rangeFreq: 0.0676, response: { fold: 0.338, raise: 0.0891, equityWhenCalled: 0.9752, equityWhenFolded: 1 } },
        { action: { kind: 'bet', to: 2370 }, allIn: false, freq: 0.0002, ev: 3912, noise: 0.2, rangeFreq: 0.3269, response: { fold: 0.4096, raise: 0.0698, equityWhenCalled: 0.9722, equityWhenFolded: 1 } },
        { action: { kind: 'bet', to: 3560 }, allIn: false, freq: 0.9997, ev: 4119, noise: 0.2, rangeFreq: 0.213, response: { fold: 0.4726, raise: 0.0338, equityWhenCalled: 0.9689, equityWhenFolded: 1 } },
      ],
      rangeGrid:
        '2B0001D802503C0A23281040L00C001131101030301723120101040563443020103026C2420000C91110000000080013100001000000100000300110000000E030300000000000001000000000001000000000000',
      strategyGrid: [
        '00000rzdMz0zX00000000z0z0050zyqVz11z0z000zzzxzYHz0z0z0RzzCz40z0z0t05uHzz00z0z0z0zzzz0zz0z00d11W50zz0z0z07z0930z0zz0z0z0z00000f0z000z00000000fz0z0zz000000000K000000000000',
        '00000000000000000001j00000000000040000000000001000000000000000000000000000000000000000000000l4100000000000000000000000000000000000000000000000000000000000000000000000000',
        '00000101I02001001lz6G0I00000001502G000002000107807000X800E04200001oJ2B0031000008000000000001D34110000000N0II2000004000b0000000000040000000D000000000000000000000000000000',
        '0j00070KI0j0Dk0kyE0I00g0Dy0c008P0si0y0b0x000000001000SQ00Y0bH0E015Bb0V00O408000J00000000000K0s0dJ0000000U0g0A20000v000O0000000A0J0g0y0O000m00000T00000002000Fyx0100000000',
        'zF00000030E0FE0F000a0000m10N0000001000N0000000Ja0r0z0000010Hf0l0y0003200Yu0q0z0Y0000z00z0zz000OGe00z0z00101Ylx0000000000000z00p0gzE010b0000000z0W0000000x00zP020y00000000',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 84.6, width: 0.0854, beaten: 0.9836,
          classes: [
            { key: 'straight', share: 0.0164, beaten: 0 },
            { key: 'set', share: 0.0106, beaten: 1 },
            { key: 'two-pair', share: 0.1052, beaten: 1 },
            { key: 'top-pair', share: 0.4367, beaten: 1 },
            { key: 'middle-pair', share: 0.1738, beaten: 1 },
            { key: 'weak-pair', share: 0.2542, beaten: 1 },
            { key: 'ace-high', share: 0.0015, beaten: 1 },
            { key: 'nothing', share: 0.0017, beaten: 1 },
          ],
          grid:
            '000000N00ZFUM00001W0hjUo0h060000b0060C00A0000Z0030O0070000I0040900n0000O0130U0h0nhIb0FQbh0m0r0000R1160O00d0000T0441C0NN0000000I6N22T000000001K1P0200000000067E00000000000',
        },
      ],
    },
  },
  {
    id: 'river-all-in',
    title: 'Top pair calls an all-in raise on the river',
    facts: {
      index: 4, event: 20, street: 3, board: [47, 24, 13, 7, 2], hole: [51, 45], position: 'BTN', spot: 'vs-raise',
      bb: 100, pot: 12770, toCall: 7280, stack: 7280, effective: 7280, invested: 2720, spr: 3.73, opponents: 1,
      behind: 0, inPosition: true, initiative: true, betFaced: 1.326, bettor: 2, tier: 'solver', chosen: 1,
      equity: 0.361, rangeEquity: 0.3131, rank: 0.7139, offPolicy: false,
      nuts: { hero: 0.0003, villain: 0.6543 }, blockers: { value: 0.0556, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 1560 }, allIn: false, freq: 0.9574, ev: 0, noise: 0, rangeFreq: 0.6765, response: null },
        { action: { kind: 'call', to: 8840 }, allIn: true, freq: 0.0426, ev: -42, noise: 0, rangeFreq: 0.3235, response: null },
      ],
      rangeGrid:
        '0000000010000000276300502100000000000000200100000000070101000000004101001100000300000000000000000000000000000000000000200000000000000000000000000000000000000000000000000',
      strategyGrid: [
        'yuzzzzzzzz0zzt0YZcu0xb07000azzzzzzzzzzzpazzzzzzzzzKzudzzyzzzzzzKzzvzzzyzzzzzfzz0zzzz0zz0z0TzxzzzzzpzzzffzXzPzzzzKz0fKz0szE000z0z0x0bPKV00f00ffzz000000000000z0Y7000070K00',
        '1500000000z0060RQN5z2Ozszz0P000000000000P000000000000M0010000000004000100000000z0000000z0zW02000000000000S00000000z000z0000z0000z2zO000000z00000z000000000zU0z00000000000',
      ],
      villains: [
        {
          seat: 2, position: 'BB', name: 'Mara', combos: 8.5, width: 0.0086, beaten: 0.3609,
          classes: [
            { key: 'straight', share: 0.2557, beaten: 0 },
            { key: 'set', share: 0.0219, beaten: 0 },
            { key: 'two-pair', share: 0.3615, beaten: 0 },
            { key: 'top-pair', share: 0.0081, beaten: 1 },
            { key: 'middle-pair', share: 0.2818, beaten: 1 },
            { key: 'weak-pair', share: 0.0695, beaten: 1 },
            { key: 'nothing', share: 0.0015, beaten: 1 },
          ],
          grid:
            '0000000001A0000000000000L000000000000000000000000000000000000000000000000000003000000130HQD00000020000000000004000O0020000000009G5210000000000008000000000400000000000000',
        },
      ],
    },
  },
  {
    id: 'heads-up-fold',
    title: 'King-six offsuit folded on the button heads-up',
    facts: {
      index: 0, event: 2, street: 0, board: [], hole: [44, 17], position: 'BTN', spot: 'open', bb: 100, pot: 150,
      toCall: 50, stack: 9950, effective: 9950, invested: 50, spr: 0, opponents: 1, behind: 1, inPosition: true,
      initiative: false, betFaced: 0, bettor: -1, tier: 'solver', chosen: 0, equity: 0.5422, rangeEquity: 0.5,
      rank: 0.3379, offPolicy: false,
      nuts: { hero: 0.009, villain: 0.009 }, blockers: { value: 0.029, bluffs: 0 },
      next: null,
      options: [
        { action: { kind: 'fold', to: 50 }, allIn: false, freq: 0, ev: 0, noise: 3, rangeFreq: 0.0666, response: null },
        { action: { kind: 'call', to: 100 }, allIn: false, freq: 0.0078, ev: 33, noise: 3, rangeFreq: 0.3809, response: null },
        { action: { kind: 'raise', to: 250 }, allIn: false, freq: 0.9922, ev: 35, noise: 3, rangeFreq: 0.5525, response: null },
      ],
      rangeGrid:
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
      strategyGrid: [
        '00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000001Vf4110000000Vuyyhwz0',
        '00000000kws92001000001Rcly030000021LiSf0xa00008ayzzz0yzz0000tzzzyzzzzy100kyyiPez02a0000yyrbj90000C00xyufT0000000105xwz18aYB01S01Pyz5uwjuK5110OyY6ixxwTH542in33XxxU510510y',
        'zzzzzzzzF37qxzzyzzzzzyYNE1zwzzzzzxyeHXKz2PzzzzrP1000z100zzzz6000100001yzzF11HaL0zxPzzzz118OGqzzzznzz215KWzzzzzzzyzu230yrPRozyXzya10u53G5euyyzb1RtH22112qvwHCwwS210001D101',
      ],
      villains: [
        {
          seat: 1, position: 'BB', name: 'Kit', combos: 1225, width: 1, beaten: 0.5402,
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
      index: 2, event: 7, street: 1, board: [34, 30, 12], hole: [35, 31], position: 'BB', spot: 'vs-bet', bb: 100,
      pot: 880, toCall: 380, stack: 9750, effective: 9750, invested: 250, spr: 19.5, opponents: 1, behind: 0,
      inPosition: false, initiative: false, betFaced: 0.76, bettor: 1, tier: 'solver', chosen: 1, equity: 0.7847,
      rangeEquity: 0.4274, rank: 0.0083, offPolicy: false,
      nuts: { hero: 0.0054, villain: 0.1828 }, blockers: { value: 0.2517, bluffs: 0 },
      next: { outs: 0, hit: 0, danger: 0, volatility: 0.5532 },
      options: [
        { action: { kind: 'fold', to: 0 }, allIn: false, freq: 0, ev: 0, noise: 9.6, rangeFreq: 0.5231, response: null },
        { action: { kind: 'call', to: 380 }, allIn: false, freq: 0, ev: 893, noise: 11.3, rangeFreq: 0.4295, response: null },
        { action: { kind: 'raise', to: 1140 }, allIn: false, freq: 1, ev: 1190, noise: 13.4, rangeFreq: 0.0474, response: { fold: 0.4593, raise: 0, equityWhenCalled: 0.7124, equityWhenFolded: 0.8698 } },
      ],
      rangeGrid:
        '00000009r12Iq000000Kxwnyyx0Y0003Wyzhzyz0vL001f6siyxx0B20000mUYIKm0xQNG03oryurx0nsxjx00TozzzRwvGlwxkSnywymxyjdyZknrsqrpzzyQ0x01ytvuoyyI200000wyz8vv00000000yz3pw100000000x',
      strategyGrid: [
        '05A000Vcb0XYT500000ffe0jklC000000kk5kkk0000000Sn1kll00000000000000000000000000Px000040p4kkkoxzB000lv4kllnyzz00zzz4qrr0020002430A6Xdyzz00zzz8zkkezzz00zzzAzzkWyzz00zzzOzzz',
        '0Cbj0zRLOrNJIE0jk0zKKLoEEDgz0iMzyFFqFFFzzu06zuDCtFEE00J200zzz0zzzzzzz00zzz0zzzY2yxzzvb6mFFFB20XzzXE1mFDEC100zz000k948zyxz00xvw0cbHM100zz000k0EFK000zz000k00EQ100zz000P000',
        'ziEFz0320858DhzGFz0100B11170zHd00003000005zt05K05000zzgxzz000z0000000zz000z0002012000O48000000H00R039000000000000B0400100zz000zDIB00000000070100000000005001300000000C000',
      ],
      villains: [
        {
          seat: 1, position: 'BTN', name: 'Kit', combos: 222.3, width: 0.2056, beaten: 0.9734,
          classes: [
            { key: 'set', share: 0.0222, beaten: 0 },
            { key: 'two-pair', share: 0.0189, beaten: 0.7658 },
            { key: 'overpair', share: 0.0957, beaten: 1 },
            { key: 'top-pair', share: 0.1415, beaten: 1 },
            { key: 'middle-pair', share: 0.0431, beaten: 1 },
            { key: 'weak-pair', share: 0.0087, beaten: 1 },
            { key: 'flush-draw', share: 0.1079, beaten: 1 },
            { key: 'straight-draw', share: 0.296, beaten: 1 },
            { key: 'ace-high', share: 0.0017, beaten: 1 },
            { key: 'nothing', share: 0.2642, beaten: 1 },
          ],
          grid:
            'hE77wxED412DF0uOFgoFFFA6400JyqxqocKBAKB00MvybmqI0000e000yxyy6000100001yB80000000ZWOG0ae015F00pyyAF0c002B00Lry1dd01F110000Q1000y3800133G0TKA00G106C2200140J0904K2100000100',
        },
      ],
    },
  },
];

export const PACKED_HANDS: Readonly<Record<'missedValue' | 'badBeat', PackedHand>> = {
  missedValue: {
    config: {
      id: 'sample-missed-value', number: 1, button: 0, sb: 50, bb: 100, chip: 10, runout: [42, 24, 13, 7, 0],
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
      { street: 0, board: [], vsRange: 0.4684, vsCards: 0.7115, pot: 150 },
      { street: 1, board: [42, 24, 13], vsRange: 0.8433, vsCards: 0.8727, pot: 550 },
      { street: 2, board: [42, 24, 13, 7], vsRange: 0.9001, vsCards: 0.9318, pot: 910 },
      { street: 3, board: [42, 24, 13, 7, 0], vsRange: 0.9206, vsCards: 1, pot: 2370 },
    ],
    allInEv: null,
    decisions: [
      {
        index: 0, event: 5, street: 0, board: [], hole: [51, 41], position: 'BTN', spot: 'open', bb: 100, pot: 150,
        toCall: 100, stack: 10000, effective: 10000, invested: 0, spr: 0, opponents: 2, behind: 2, inPosition: true,
        initiative: false, betFaced: 0, bettor: -1, tier: 'solver', chosen: 1, equity: 0.4684, rangeEquity: 0.3331,
        rank: 0.0649, offPolicy: false,
        nuts: { hero: 0, villain: 0 }, blockers: { value: 0.177, bluffs: 0 },
        next: null,
        options: [
          { action: { kind: 'fold', to: 0 }, allIn: false, freq: 0, ev: 0, noise: 3, rangeFreq: 0.5229, response: null },
          { action: { kind: 'raise', to: 250 }, allIn: false, freq: 1, ev: 116, noise: 3, rangeFreq: 0.4771, response: { fold: 0.3294, raise: 0.2211, equityWhenCalled: 0.6093, equityWhenFolded: 0.6642 } },
        ],
        rangeGrid:
          'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        strategyGrid: [
          '000000000000000000000011230000000139LNO00000012DQVac000100126WZgl014640126cnuw03KLES012Pfvw1KhgcdX03Pdux5Ysxrsjn05Sow9kxyyyxxu0UmuOtyzzzzyyy0lvYwyzzzzzzzz1xdxyzzzzzzzzz1',
          'zzzzzzzzzzzzzzzzzzzzzzyyxwzzzzzzzywqecbzzzzzzyxmZUPNzzzyzzyxtTQJEzyvtvzyxtNC53zwfelXzyxaK43yfIJNMSzwaM52uR7287GCzuXB3qF2111225zVD5b610000111zE4R3100000000y2M21000000000y',
        ],
        villains: [
          {
            seat: 1, position: 'SB', name: 'Kit', combos: 1225, width: 1, beaten: 0.6421,
            classes: [],
            grid:
              'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
          },
          {
            seat: 2, position: 'BB', name: 'Mara', combos: 1225, width: 1, beaten: 0.6421,
            classes: [],
            grid:
              'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
          },
        ],
      },
      {
        index: 1, event: 10, street: 1, board: [42, 24, 13], hole: [51, 41], position: 'BTN', spot: 'checked-to',
        bb: 100, pot: 550, toCall: 0, stack: 9750, effective: 9750, invested: 250, spr: 17.7273, opponents: 1,
        behind: 0, inPosition: true, initiative: true, betFaced: 0, bettor: -1, tier: 'solver', chosen: 1,
        equity: 0.8433, rangeEquity: 0.559, rank: 0.067, offPolicy: false,
        nuts: { hero: 0.168, villain: 0.0315 }, blockers: { value: 0.2526, bluffs: 0 },
        next: { outs: 0, hit: 0, danger: 0, volatility: 0.3298 },
        options: [
          { action: { kind: 'check', to: 0 }, allIn: false, freq: 0, ev: 746, noise: 5.8, rangeFreq: 0.2971, response: null },
          { action: { kind: 'bet', to: 180 }, allIn: false, freq: 0.7598, ev: 779, noise: 4.6, rangeFreq: 0.4481, response: { fold: 0.3702, raise: 0.1133, equityWhenCalled: 0.8019, equityWhenFolded: 0.9138 } },
          { action: { kind: 'bet', to: 410 }, allIn: false, freq: 0.2402, ev: 775, noise: 5.4, rangeFreq: 0.2547, response: { fold: 0.5296, raise: 0.0702, equityWhenCalled: 0.772, equityWhenFolded: 0.9067 } },
        ],
        rangeGrid:
          'zzzzzzzzzzzzzzzzzzzzzzyyxwzzzzzzzywqecbzzzzzzyxmZUPMzzzyzzyxtTQJEzyvtvzyxtNC53zwfelXzyxaK43yfIJNMSzwaM52uR7287GCztXB3qF2111225zVD5b610000111zE4R3100000000y2M21000000000y',
        strategyGrid: [
          '0U0OLV0XN0985c00GD3421453000001D0FH0ZMFjH0j00SsvmiYbUF21e5ehRfH33B2P5BKQ10vGE75G0yyx0DH0YMAV5kpg2kS0mJvpP2msG0o0XW0198L0wxy0zv0KACG1xh78wM0lntQ72tV36hu0YrWV71kY13jq4fPS2',
          'xNUZZJg6QiFD7LaRB4FbALjAQJbf0DJTlA6iBEAFFQGigW33CEJBSIfiKdLFPJWomnfXTVYZeG4Zedfcr1128mhvRdpTh87JdEXaCL38Uk27i9BSSRHxpgVp211x040ZhjRZ1Hom3BH962Qlh1OtoI5yM4OTal1MvmG8vFNVg',
          '28V15CJMDHbfn2PYXigKndClWgOKzmgJEadHEPa1TZ0HI241139E2TIG1H0391C9A2I3RI60Kj1A7FF78000r0141012D621K00P1L126DA01q0X12i11C9A000200z684HP21560Si55497G56450006451IDD53A0105D2H',
        ],
        villains: [
          {
            seat: 2, position: 'BB', name: 'Mara', combos: 503.5, width: 0.4658, beaten: 0.9764,
            classes: [
              { key: 'set', share: 0.0058, beaten: 0 },
              { key: 'two-pair', share: 0.0176, beaten: 0 },
              { key: 'top-pair', share: 0.0748, beaten: 0.9982 },
              { key: 'middle-pair', share: 0.1568, beaten: 1 },
              { key: 'weak-pair', share: 0.1302, beaten: 1 },
              { key: 'straight-draw', share: 0.1316, beaten: 1 },
              { key: 'ace-high', share: 0.1313, beaten: 1 },
              { key: 'nothing', share: 0.3519, beaten: 1 },
            ],
            grid:
              '00012Zhsqrnuo00138Ornwwswv2H0QagukrdvuwETr0PWwvhvxwwPXul0Iervwxwxotqnk0fchtxyxwvovto2fmtvsvwvZfiXuViuxyytfQCSIufmmlxwtX971000CwuwwtU63000000xyylM710000000vykF9000000000x',
          },
        ],
      },
      {
        index: 2, event: 14, street: 2, board: [42, 24, 13, 7], hole: [51, 41], position: 'BTN',
        spot: 'checked-to', bb: 100, pot: 910, toCall: 0, stack: 9570, effective: 9570, invested: 430,
        spr: 10.5165, opponents: 1, behind: 0, inPosition: true, initiative: true, betFaced: 0, bettor: -1,
        tier: 'solver', chosen: 2, equity: 0.9001, rangeEquity: 0.4693, rank: 0.0386, offPolicy: false,
        nuts: { hero: 0.2172, villain: 0.062 }, blockers: { value: 0.2623, bluffs: 0 },
        next: { outs: 0, hit: 0, danger: 0, volatility: 0.5109 },
        options: [
          { action: { kind: 'check', to: 0 }, allIn: false, freq: 0.0377, ev: 1345, noise: 11.8, rangeFreq: 0.5202, response: null },
          { action: { kind: 'bet', to: 360 }, allIn: false, freq: 0.0705, ev: 1371, noise: 10.9, rangeFreq: 0.0395, response: { fold: 0.2358, raise: 0.0647, equityWhenCalled: 0.885, equityWhenFolded: 0.949 } },
          { action: { kind: 'bet', to: 730 }, allIn: false, freq: 0.4255, ev: 1375, noise: 12.7, rangeFreq: 0.1696, response: { fold: 0.4625, raise: 0.0301, equityWhenCalled: 0.8696, equityWhenFolded: 0.9355 } },
          { action: { kind: 'bet', to: 1270 }, allIn: false, freq: 0.4663, ev: 1372, noise: 11.8, rangeFreq: 0.2707, response: { fold: 0.616, raise: 0.0063, equityWhenCalled: 0.8592, equityWhenFolded: 0.9256 } },
        ],
        rangeGrid:
          'xNUZZJg6QiF97LaRB4FbALi9LIbf0DJTl95b7D6FFQGigV237794SIehKdKEN9EFBmfVQTYYdF1732eaa1118lfY933ST327E7XZ7800RK006136SP9A3Z820002000IA4H300000000602M2000000000Q1D10000000000f',
        strategyGrid: [
          '4Z3yyxTvcPJo2Y03ohbV7DvKwF110DJR0GM0k0nyo5zKIxnVzkzeyfEJuTuemzrzjxgUGSSnZ9ztzsSW0wwb0yy0z0zwCFgeYyy1z1zncGLWoAy2pz1zPPw0zz000z0z0zQKmiqt011zzz0nx0zzz00z000z5Ircjty0Pz0zz',
          '124100315302112301653231115201523MH3A6710002121101020062025420104052129B21020347323O211203004N142112010342D12112501004330002000020019122011000121500000020000162431000100',
          'C5K001T28F41B5HG8AGPBN0H1FII0RCBGFBZ3j208Q0CI05B080B0BFC5804402041CAI8O08I0202SMD00020080702DG74800E06018PFC4K0E00202D1c00080000E02H2832062000C10l000000C0A0AH1B420020D00',
          'hKY00011AIc9lLfd2720dN1N1Uad0JOMg8BN29302U0QO06I070808QS0M0C7040802JPN00GX020210j000v00p0q01X7BDH00i0s08CICG5V0i40w0YK0K000p0000i0XM29520rw000m91A000000l0p0kP199200Y0l00',
        ],
        villains: [
          {
            seat: 2, position: 'BB', name: 'Mara', combos: 238.5, width: 0.2305, beaten: 0.9756,
            classes: [
              { key: 'set', share: 0.0077, beaten: 0 },
              { key: 'two-pair', share: 0.0167, beaten: 0 },
              { key: 'top-pair', share: 0.1091, beaten: 0.9999 },
              { key: 'middle-pair', share: 0.2962, beaten: 1 },
              { key: 'weak-pair', share: 0.2228, beaten: 1 },
              { key: 'straight-draw', share: 0.1677, beaten: 1 },
              { key: 'ace-high', share: 0.0924, beaten: 1 },
              { key: 'nothing', share: 0.0875, beaten: 1 },
            ],
            grid:
              '00012WaabmEXS00026BlGWo5HE0B08FW0Wj0dicEOb0IEr79p017NQfW08e8Gv103Z9kZR0eNHt010nt0ssm0ch0lanI1R00PpU3tj00F1P00AoAmg311rV061000A0rpv1050000000j1010600000000b0A07000000000Q',
          },
        ],
      },
      {
        index: 3, event: 18, street: 3, board: [42, 24, 13, 7, 0], hole: [51, 41], position: 'BTN',
        spot: 'checked-to', bb: 100, pot: 2370, toCall: 0, stack: 8840, effective: 8840, invested: 1160, spr: 3.73,
        opponents: 1, behind: 0, inPosition: true, initiative: true, betFaced: 0, bettor: -1, tier: 'solver',
        chosen: 0, equity: 0.9206, rangeEquity: 0.4399, rank: 0.1447, offPolicy: false,
        nuts: { hero: 0.3441, villain: 0.0866 }, blockers: { value: 0.2299, bluffs: 0 },
        next: null,
        options: [
          { action: { kind: 'check', to: 0 }, allIn: false, freq: 0, ev: 2182, noise: 0.1, rangeFreq: 0.4917, response: null },
          { action: { kind: 'bet', to: 780 }, allIn: false, freq: 0.0006, ev: 2575, noise: 0, rangeFreq: 0.0032, response: { fold: 0.2634, raise: 0.1596, equityWhenCalled: 0.8922, equityWhenFolded: 1 } },
          { action: { kind: 'bet', to: 1560 }, allIn: false, freq: 0.0064, ev: 2576, noise: 0, rangeFreq: 0.1185, response: { fold: 0.4553, raise: 0.1277, equityWhenCalled: 0.8542, equityWhenFolded: 1 } },
          { action: { kind: 'bet', to: 2370 }, allIn: false, freq: 0.9686, ev: 2577, noise: 0.1, rangeFreq: 0.1796, response: { fold: 0.568, raise: 0.1118, equityWhenCalled: 0.8162, equityWhenFolded: 1 } },
          { action: { kind: 'bet', to: 3560 }, allIn: false, freq: 0.0244, ev: 2574, noise: 0.1, rangeFreq: 0.2069, response: { fold: 0.6609, raise: 0.1029, equityWhenCalled: 0.7659, equityWhenFolded: 1 } },
        ],
        rangeGrid:
          'C2A000K03A1022A7214F280304BC0645D21M09002B09C001010103A915011010118584E0540000ID80000004000161012008010048000001000008010000000020110000000000000000000000402000000000000',
        strategyGrid: [
          '030211z5Qz0U0300zmhzzzz1z00000000Hz0z000y00kbzjtz0e00k0nzAzGJz0K01n0Z6zzSbz0y0zz0zzz0zz0z007yFbBNzzjz0e0EzznRhzezz0z1zz0zf000z0z0001z0000000yR0dz000000000000000000000000',
          '000000000000000000000000000000001Y00000000000000000000000001000000000000000000000000000000000Z110000000000000000000000000000000000000000000000000000000000000000000000000',
          '0612Q207500107000700000B001000zzIA0G0fy0000500210H00G6z50P0RR0M0030z1R0094090000D000000000040B1SB00209007002L2050000000a00000000000H0000000011020u000000000000x0000000000',
          '0ShA6n0D30010Z0f00I0000000Xe0z00B00B0F1S0z05M0020300Q3030I0000000eC0NF003C090000A0000000000A000040000000C0043B000080000300000000000200000000000A0400000000000020000000000',
          'zOHlTA0ZR0zTzGzK0500000n0zRL0000V00Y040W100510D40e0zJ504090IE0d0yH103D00L70h0y00c000z00z0zze10LLN00D0p00S006A50G00r0y00M000z0000zzze000000000DzA0000000000zUyy00000000000',
        ],
        villains: [
          {
            seat: 2, position: 'BB', name: 'Mara', combos: 113.5, width: 0.1146, beaten: 0.9206,
            classes: [
              { key: 'straight', share: 0.0102, beaten: 0 },
              { key: 'set', share: 0.0021, beaten: 0 },
              { key: 'two-pair', share: 0.067, beaten: 0 },
              { key: 'top-pair', share: 0.1724, beaten: 0.9999 },
              { key: 'middle-pair', share: 0.4983, beaten: 1 },
              { key: 'weak-pair', share: 0.247, beaten: 1 },
              { key: 'ace-high', share: 0.0003, beaten: 1 },
              { key: 'nothing', share: 0.0026, beaten: 1 },
            ],
            grid:
              '000000a00gEUP000000l00n0H00A07CQ0SV0cAV00Z000m00S00000Z100V00I00000Z100V00G010mt0ohc0TN0kNm00N000b10U00000F000T00H300nV04000050hhq10500000005101010000000050B050000000000',
          },
        ],
      },
    ],
  },
  badBeat: {
    config: {
      id: 'sample-bad-beat', number: 1, button: 2, sb: 50, bb: 100, chip: 10, runout: [38, 20, 1, 12, 47],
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
      { street: 0, board: [], vsRange: 0.5678, vsCards: 0.8159, pot: 150 },
      { street: 1, board: [38, 20, 1], vsRange: 0.8674, vsCards: 0.9162, pot: 4570 },
      { street: 2, board: [38, 20, 1, 12], vsRange: 0.947, vsCards: 0.9545, pot: 20150 },
      { street: 3, board: [38, 20, 1, 12, 47], vsRange: 0.387, vsCards: 0, pot: 20150 },
    ],
    allInEv: { street: 1, equity: 0.9162, net: 8461 },
    decisions: [
      {
        index: 0, event: 3, street: 0, board: [], hole: [49, 51], position: 'HJ', spot: 'open', bb: 100, pot: 150,
        toCall: 100, stack: 10000, effective: 10000, invested: 0, spr: 0, opponents: 4, behind: 4,
        inPosition: false, initiative: false, betFaced: 0, bettor: -1, tier: 'solver', chosen: 1, equity: 0.5678,
        rangeEquity: 0.1996, rank: 0.0023, offPolicy: false,
        nuts: { hero: 0, villain: 0 }, blockers: { value: 0, bluffs: 0 },
        next: null,
        options: [
          { action: { kind: 'fold', to: 0 }, allIn: false, freq: 0, ev: 0, noise: 3, rangeFreq: 0.7934, response: null },
          { action: { kind: 'raise', to: 250 }, allIn: false, freq: 1, ev: 855, noise: 3, rangeFreq: 0.2066, response: { fold: 0.5502, raise: 0.1906, equityWhenCalled: 0.8385, equityWhenFolded: 0.8541 } },
        ],
        rangeGrid:
          'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        strategyGrid: [
          '00000124756CM0000024Vjouwx020118Ywyyzzz24601AUryzzzzE7dc04Hiuzzzzuxyyr0Wivzzzzyzzzyz0Zlyzzzzzzzzzz1pyzzzzzzzzzzz4xyzzzzzzzzzzz2yzzzzzzzzzzzzKzzzzzzzzzzzzzqzzzzzzzzzzzzzw',
          'zzzzzyxvsutndzzzzzxvUGB532zxzyyrR311000xvtzypV810000lsMNzviH5000052118zTH40000100010zQE10000000000yA100000000000v2100000000000x1000000000000f0000000000000900000000000003',
        ],
        villains: [
          {
            seat: 1, position: 'CO', name: 'Kit', combos: 1225, width: 1, beaten: 0.8531,
            classes: [],
            grid:
              'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
          },
          {
            seat: 2, position: 'BTN', name: 'Mara', combos: 1225, width: 1, beaten: 0.8531,
            classes: [],
            grid:
              'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
          },
          {
            seat: 3, position: 'SB', name: 'Theo', combos: 1225, width: 1, beaten: 0.8531,
            classes: [],
            grid:
              'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
          },
          {
            seat: 4, position: 'BB', name: 'Ada', combos: 1225, width: 1, beaten: 0.8531,
            classes: [],
            grid:
              'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
          },
        ],
      },
      {
        index: 1, event: 8, street: 0, board: [], hole: [49, 51], position: 'HJ', spot: 'vs-3bet', bb: 100,
        pot: 1250, toCall: 600, stack: 9750, effective: 9750, invested: 250, spr: 0, opponents: 1, behind: 0,
        inPosition: false, initiative: false, betFaced: 0.9231, bettor: 2, tier: 'solver', chosen: 2,
        equity: 0.8388, rangeEquity: 0.4729, rank: 0.011, offPolicy: false,
        nuts: { hero: 0.0219, villain: 0.064 }, blockers: { value: 0.2254, bluffs: 0 },
        next: null,
        options: [
          { action: { kind: 'fold', to: 250 }, allIn: false, freq: 0, ev: 0, noise: 3, rangeFreq: 0.5688, response: null },
          { action: { kind: 'call', to: 850 }, allIn: false, freq: 0.0157, ev: 2337, noise: 3, rangeFreq: 0.2432, response: null },
          { action: { kind: 'raise', to: 2210 }, allIn: false, freq: 0.9843, ev: 2967, noise: 3, rangeFreq: 0.1881, response: { fold: 0.6194, raise: 0.2847, equityWhenCalled: 0.8322, equityWhenFolded: 0.8428 } },
        ],
        rangeGrid:
          'zzzzzyxvsutndzzzzzxvUGB632zxzyyrR311000xvtzypV810000lsMNzviH5000052118zTH40000100010zQE10000000000yA100000000000v2100000000000x1000000000000f0000000000000900000000000003',
        strategyGrid: [
          '001BKXYZbaaZZ107NVkoooooppQf0Wkvvtppooofqw0nwwwqpqqqmvxx1pvwwssrrmpqtx4vwvrqonjoqqurHuwrqpoionprrsmumookjolmqqqpvmlnlkoijcblknZkmljmccZRXdjjskkijaYQOOQVccrihhaYPNOOQVUQl',
          '1FwgV95322222SSqZR84222345K7URE22578999331jB222777772211u9322555567741t3235234A98746c312233B897664A15434A8A866223553397B9DC553P543A9EDDHEB556549AEEHIIHFBB649CEEIJJIHFFHA',
          'yk28AJMNMMNONWX24367998865FDV2111232222H71F111122222B21141111222373221211236886222125225678523222333879B634533781899B6357AC9A9199B649ADHEBBB19B85ACHIIIFCC2D97BCIJJIHFGI4',
        ],
        villains: [
          {
            seat: 2, position: 'BTN', name: 'Mara', combos: 71, width: 0.058, beaten: 0.8384,
            classes: [],
            grid:
              'xw1155AGGLKMMtv58DJIA886751Nk7ID30000008IDQSH9100000BG347PD420000610025B5200001000006A410000000000B3100000000000D31001000000001210000000000041010000000000400000000000001',
          },
        ],
      },
      {
        index: 2, event: 11, street: 1, board: [38, 20, 1], hole: [49, 51], position: 'HJ', spot: 'first-to-act',
        bb: 100, pot: 4570, toCall: 0, stack: 7790, effective: 7790, invested: 2210, spr: 1.7046, opponents: 1,
        behind: 1, inPosition: false, initiative: true, betFaced: 0, bettor: -1, tier: 'solver', chosen: 1,
        equity: 0.8674, rangeEquity: 0.347, rank: 0.1003, offPolicy: false,
        nuts: { hero: 0.1411, villain: 0.0709 }, blockers: { value: 0, bluffs: 0.0141 },
        next: { outs: 0, hit: 0, danger: 0, volatility: 0.1064 },
        options: [
          { action: { kind: 'check', to: 0 }, allIn: false, freq: 0.9547, ev: 8062, noise: 66, rangeFreq: 0.9495, response: null },
          { action: { kind: 'bet', to: 1510 }, allIn: false, freq: 0.037, ev: 8051, noise: 66, rangeFreq: 0.0451, response: { fold: 0.0468, raise: 0.3703, equityWhenCalled: 0.8645, equityWhenFolded: 0.9257 } },
          { action: { kind: 'bet', to: 3430 }, allIn: false, freq: 0.0061, ev: 7948, noise: 60, rangeFreq: 0.0027, response: { fold: 0.2457, raise: 0.5136, equityWhenCalled: 0.8512, equityWhenFolded: 0.917 } },
          { action: { kind: 'bet', to: 7790 }, allIn: true, freq: 0.0022, ev: 7728, noise: 100.6, rangeFreq: 0.0027, response: { fold: 0.3265, raise: 0, equityWhenCalled: 0.8467, equityWhenFolded: 0.9101 } },
        ],
        rangeGrid:
          'yk28AILLJLLJFWX24367422100FCV2111000000G61F111000000820041100000010000200000000000005100000000000031000000000000100000000000001000000000000010000000000000000000000000000',
        strategyGrid: [
          'uxzvzzztzzzzwyqzpzzzUzzzzpzzzxzzz000000sexbxku000000zzzvzzsx00000z0000zwj00000000000zaz00000000000jh000000000000zz000000000000z0000000000000z0000000000000z0000000000000s',
          '3203000600003180A000V0000A00020000000007K1L2F500000000040072000000000003G000000000000P000000000000EI000000000000000000000000000000000000000000000000000000000000000000007',
          '1001000000000000000000000000000000000000102000000000000000000000000000000000000000000000000000000010000000000000000000000000000000000000000000000000000000000000000000000',
          '1001000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
        ],
        villains: [
          {
            seat: 2, position: 'BTN', name: 'Mara', combos: 6.2, width: 0.0057, beaten: 0.9457,
            classes: [
              { key: 'set', share: 0.0525, beaten: 0 },
              { key: 'overpair', share: 0.776, beaten: 0.9976 },
              { key: 'top-pair', share: 0.0298, beaten: 1 },
              { key: 'middle-pair', share: 0.0558, beaten: 1 },
              { key: 'weak-pair', share: 0.0051, beaten: 1 },
              { key: 'straight-draw', share: 0.0057, beaten: 1 },
              { key: 'ace-high', share: 0.0292, beaten: 1 },
              { key: 'nothing', share: 0.046, beaten: 1 },
            ],
            grid:
              '11001000000001Y1110000000000F10000000000006000000000000020000000000000100000000000001000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
          },
        ],
      },
      {
        index: 3, event: 13, street: 1, board: [38, 20, 1], hole: [49, 51], position: 'HJ', spot: 'vs-raise',
        bb: 100, pot: 13870, toCall: 6280, stack: 6280, effective: 6280, invested: 3720, spr: 1.7046, opponents: 1,
        behind: 0, inPosition: false, initiative: true, betFaced: 0.8274, bettor: 2, tier: 'solver', chosen: 1,
        equity: 0.9113, rangeEquity: 0.5415, rank: 0.1542, offPolicy: false,
        nuts: { hero: 0.2657, villain: 0.0007 }, blockers: { value: 0.8011, bluffs: 0.2361 },
        next: { outs: 0, hit: 0, danger: 0.0851, volatility: 0.1064 },
        options: [
          { action: { kind: 'fold', to: 1510 }, allIn: false, freq: 0, ev: 0, noise: 74.5, rangeFreq: 0.5054, response: null },
          { action: { kind: 'call', to: 7790 }, allIn: true, freq: 1, ev: 12205, noise: 74.5, rangeFreq: 0.4946, response: null },
        ],
        rangeGrid:
          '3200000200001150100020000000000000000002205000000000000000000000000000000000000000000000000000000010000000000000000000000000000000000000000000000000000000000000000000000',
        strategyGrid: [
          '0yzHzzzzzzzzzz0zvzzzzzzzzzzzwtzzz000000qxv0Vyt000000zzznyxzy00000z0000yzz00000000000yzz000000000000z000000000000zz000000000000z0000000000000y0000000000000z00000000000000',
          'z10i0000000000z040000000000036000000000924zU16000000000C120100000000001000000000000010000000000000z000000000000000000000000000000000000000001000000000000000000000000000z',
        ],
        villains: [
          {
            seat: 2, position: 'BTN', name: 'Mara', combos: 2.3, width: 0.0021, beaten: 0.9993,
            classes: [
              { key: 'set', share: 0.0007, beaten: 0 },
              { key: 'overpair', share: 0.8494, beaten: 1 },
              { key: 'top-pair', share: 0.0294, beaten: 1 },
              { key: 'middle-pair', share: 0.0191, beaten: 1 },
              { key: 'weak-pair', share: 0.0036, beaten: 1 },
              { key: 'straight-draw', share: 0.0115, beaten: 1 },
              { key: 'ace-high', share: 0.0554, beaten: 1 },
              { key: 'nothing', share: 0.0308, beaten: 1 },
            ],
            grid:
              '01001000000000I0100000000000200000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
          },
        ],
      },
    ],
  },
};
