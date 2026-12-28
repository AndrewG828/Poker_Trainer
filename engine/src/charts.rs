//! Preflop charts: finished preflop solutions, stored compactly.
//!
//! A chart is the part of a solved preflop tree that is reached often enough to
//! matter, with every hand's strategy and the value of every action. One
//! eight-handed solution also answers for smaller tables: a six-handed hand is
//! an eight-handed one in which the first two players have folded. Heads-up is
//! different (the button posts the small blind) and has its own charts.

use crate::equity169::N;
use crate::preflop::{PKind, PreflopSolver, PreflopSizes, Realization, Spot};
use crate::street::SURPRISE;
use crate::tree::{Action, Kind};

pub const MAGIC: u32 = 0x3147_5450; // "PTG1"
/// Big blind used for all sizes inside a chart. Everything scales with it.
pub const CHART_BB: i32 = 200;
/// Values are stored in steps of 1/200 big blind.
const EV_SCALE: f32 = 200.0;

pub type Row = [f32; N];

#[derive(Clone, Debug)]
pub struct ChartNode {
    /// Seat in postflop order (0 = small blind; heads-up 0 = big blind).
    pub player: u8,
    /// Amounts in chips with a big blind of `CHART_BB`.
    pub actions: Vec<Action>,
    /// Node after each action; 0 when the line ends or was too rare to keep.
    pub child: Vec<u32>,
    freq: Vec<[u8; N]>,
    ev: Vec<[i16; N]>,
}

impl ChartNode {
    /// One row per action, adding up to 1 for every hand.
    pub fn strategy(&self) -> Vec<Row> {
        let mut out: Vec<Row> = self
            .freq
            .iter()
            .map(|f| {
                let mut r = [0f32; N];
                r.iter_mut().zip(f).for_each(|(x, &q)| *x = q as f32 / 255.0);
                r
            })
            .collect();
        for h in 0..N {
            let s: f32 = out.iter().map(|r| r[h]).sum();
            out.iter_mut().for_each(|r| r[h] /= s.max(1e-6));
        }
        out
    }

    /// Value of each action relative to folding, in big blinds.
    pub fn values(&self) -> Vec<Row> {
        self.ev
            .iter()
            .map(|v| {
                let mut r = [0f32; N];
                r.iter_mut().zip(v).for_each(|(x, &q)| *x = q as f32 / EV_SCALE);
                r
            })
            .collect()
    }
}

#[derive(Clone)]
pub struct Chart {
    pub players: usize,
    pub depth_bb: f32,
    pub nodes: Vec<ChartNode>,
}

/// Everything about the menu that charts are solved with.
pub fn chart_sizes(players: usize, depth_bb: f32) -> PreflopSizes {
    let mut s = PreflopSizes::default();
    if depth_bb < 30.0 {
        s.open = 2.0;
        s.open_sb = 2.5;
        s.three_bet_ip = 2.6;
        s.three_bet_oop = 3.2;
    } else if depth_bb < 45.0 {
        s.open = 2.2;
        s.open_sb = 2.8;
        s.three_bet_ip = 2.8;
        s.three_bet_oop = 3.8;
    } else if depth_bb > 150.0 {
        s.three_bet_ip = 3.2;
        s.three_bet_oop = 4.8;
        s.four_bet_ip = 2.3;
        s.four_bet_oop = 2.8;
    }
    if players == 2 {
        s.three_bet_oop = if depth_bb < 45.0 { 3.2 } else { 4.0 };
    }
    s
}

pub fn chart_spot(players: usize, depth_bb: f32) -> Spot {
    let stack = (depth_bb * CHART_BB as f32).round() as i32;
    Spot::new_hand(&vec![stack; players], CHART_BB / 2, CHART_BB, CHART_BB / 10)
}

impl Chart {
    /// Solves and keeps every decision that is reached more often than `least` and
    /// not by a surprise: the solution knows no sensible answer to those.
    pub fn solve(players: usize, depth_bb: f32, real: &Realization, iterations: u32, least: f32) -> (Chart, f32) {
        let spot = chart_spot(players, depth_bb);
        let mut s = PreflopSolver::new(&spot, &chart_sizes(players, depth_bb), real, &[], usize::MAX);
        s.run(iterations);
        let gap = s.nash_gap();
        s.compute_values();
        (Chart::from_solver(&s, depth_bb, least), gap)
    }

    pub fn from_solver(s: &PreflopSolver, depth_bb: f32, least: f32) -> Chart {
        let mut c = Chart { players: s.n, depth_bb, nodes: vec![] };
        let mass = |r: &Row| {
            let t = crate::equity169::tables();
            r.iter().zip(&t.combos).map(|(a, b)| a * b).sum::<f32>() / 1326.0
        };
        c.add(s, 0, &s.ranges.clone(), &mass, least);
        c
    }

    fn add(&mut self, s: &PreflopSolver, id: usize, reach: &[Row], mass: &dyn Fn(&Row) -> f32, least: f32) -> u32 {
        let nd = &s.nodes[id];
        if nd.kind != PKind::Decision {
            return 0;
        }
        let odds: f32 = reach.iter().map(mass).product();
        if odds < least && id != 0 {
            return 0;
        }
        let actions = s.actions(id);
        let (mut p, v) = (s.average(id), s.values(id));
        let bb = CHART_BB as f32;
        drop_leftovers(&mut p, &v, s.tables[nd.data as usize].pot, bb);
        let me = self.nodes.len();
        self.nodes.push(ChartNode {
            player: nd.player,
            child: vec![0; actions.len()],
            freq: p
                .iter()
                .map(|r| {
                    let mut o = [0u8; N];
                    o.iter_mut().zip(r).for_each(|(x, &q)| *x = (q * 255.0).round() as u8);
                    o
                })
                .collect(),
            ev: v
                .iter()
                .map(|r| {
                    let mut o = [0i16; N];
                    o.iter_mut().zip(r).for_each(|(x, &q)| *x = (q / bb * EV_SCALE).round().clamp(-32000.0, 32000.0) as i16);
                    o
                })
                .collect(),
            actions,
        });
        let who = nd.player as usize;
        for (i, row) in p.iter().enumerate() {
            let mut r = reach.to_vec();
            for h in 0..N {
                r[who][h] *= row[h];
            }
            if mass(&r[who]) >= SURPRISE * mass(&reach[who]) {
                self.nodes[me].child[i] = self.add(s, nd.first_child as usize + i, &r, mass, least);
            }
        }
        me as u32
    }

    // ---------------------------------------------------------------- lookup

    /// Node reached from `from` by the action of this kind whose size is closest
    /// to `to` (chips at `CHART_BB`), and how far off that size is as a ratio.
    pub fn step(&self, from: usize, kind: Kind, to: f32) -> Option<(usize, f32)> {
        let n = &self.nodes[from];
        let mut best: Option<(usize, f32)> = None;
        for (i, a) in n.actions.iter().enumerate() {
            let same = a.kind == kind || (a.kind.aggressive() && kind.aggressive());
            if !same {
                continue;
            }
            let off = if kind.aggressive() { (to / a.to as f32).ln().abs() } else { 0.0 };
            if best.is_none_or(|b| off < b.1) {
                best = Some((i, off));
            }
        }
        best
    }

    /// Where a hand with `players` seats starts: the eight-handed chart after
    /// the missing players have folded.
    pub fn start(&self, players: usize) -> Option<usize> {
        let mut id = 0;
        for _ in players..self.players {
            let i = self.nodes[id].actions.iter().position(|a| a.kind == Kind::Fold)?;
            id = self.nodes[id].child[i] as usize;
            if id == 0 {
                return None;
            }
        }
        Some(id)
    }

    // --------------------------------------------------------------- storage

    pub fn to_bytes(&self) -> Vec<u8> {
        let mut o: Vec<u8> = vec![];
        let u32le = |o: &mut Vec<u8>, x: u32| o.extend(x.to_le_bytes());
        u32le(&mut o, MAGIC);
        u32le(&mut o, self.players as u32);
        o.extend(self.depth_bb.to_le_bytes());
        u32le(&mut o, self.nodes.len() as u32);
        for n in &self.nodes {
            o.push(n.player);
            o.push(n.actions.len() as u8);
            for (a, &c) in n.actions.iter().zip(&n.child) {
                o.push(a.kind as u8);
                o.extend((a.to as u32).to_le_bytes());
                o.extend(c.to_le_bytes());
            }
        }
        // Similar bytes next to each other compress far better: all
        // probabilities first (without the last action, which follows from the
        // others), then the low and the high bytes of the values.
        for n in &self.nodes {
            for f in &n.freq[..n.freq.len() - 1] {
                o.extend(f);
            }
        }
        let evs: Vec<i16> = self
            .nodes
            .iter()
            .flat_map(|n| n.ev.iter().zip(&n.actions).filter(|(_, a)| a.kind != Kind::Fold).flat_map(|(v, _)| delta(v)))
            .collect();
        o.extend(evs.iter().map(|&x| x as u8));
        o.extend(evs.iter().map(|&x| (x >> 8) as u8));
        o
    }

    pub fn from_bytes(b: &[u8]) -> Option<Chart> {
        let mut r = Reader { b, at: 0 };
        if r.u32()? != MAGIC {
            return None;
        }
        let players = r.u32()? as usize;
        let depth_bb = f32::from_bits(r.u32()?);
        let count = r.u32()? as usize;
        let mut nodes = Vec::with_capacity(count);
        for _ in 0..count {
            let (player, a) = (r.u8()?, r.u8()? as usize);
            let mut n = ChartNode { player, actions: vec![], child: vec![], freq: vec![[0; N]; a], ev: vec![[0; N]; a] };
            for _ in 0..a {
                let kind = Kind::from_u8(r.u8()?);
                n.actions.push(Action::new(kind, r.u32()? as i32));
                n.child.push(r.u32()?);
            }
            nodes.push(n);
        }
        for n in nodes.iter_mut() {
            let a = n.actions.len();
            for i in 0..a - 1 {
                n.freq[i].copy_from_slice(r.take(N)?);
            }
            for h in 0..N {
                let s: u32 = (0..a - 1).map(|i| n.freq[i][h] as u32).sum();
                n.freq[a - 1][h] = 255u32.saturating_sub(s) as u8;
            }
        }
        let rows: usize = nodes.iter().map(|n| n.actions.iter().filter(|a| a.kind != Kind::Fold).count()).sum();
        let (lo, hi) = (r.take(rows * N)?, r.take(rows * N)?);
        let mut at = 0;
        for n in nodes.iter_mut() {
            for i in 0..n.actions.len() {
                if n.actions[i].kind == Kind::Fold {
                    continue;
                }
                let mut prev = 0i16;
                for h in 0..N {
                    let d = (lo[at] as i16) | ((hi[at] as i16) << 8);
                    prev = prev.wrapping_add(d);
                    n.ev[i][h] = prev;
                    at += 1;
                }
            }
        }
        Some(Chart { players, depth_bb, nodes })
    }
}

fn delta(v: &[i16; N]) -> Vec<i16> {
    let mut prev = 0i16;
    v.iter()
        .map(|&x| {
            let d = x.wrapping_sub(prev);
            prev = x;
            d
        })
        .collect()
}

struct Reader<'a> {
    b: &'a [u8],
    at: usize,
}

impl<'a> Reader<'a> {
    fn take(&mut self, n: usize) -> Option<&'a [u8]> {
        let s = self.b.get(self.at..self.at + n)?;
        self.at += n;
        Some(s)
    }
    fn u8(&mut self) -> Option<u8> {
        self.take(1).map(|x| x[0])
    }
    fn u32(&mut self) -> Option<u32> {
        self.take(4).map(|x| u32::from_le_bytes([x[0], x[1], x[2], x[3]]))
    }
}

/// Takes out plays that clearly lose by the solution's own values. An average
/// over all rounds still contains what the first ones tried, and in lines that
/// hardly ever come up that can be a lot. Differences below one percent of the
/// pot are the accuracy of the solution and stay.
fn drop_leftovers(freq: &mut [Row], values: &[Row], pot: f32, bb: f32) {
    let fine = (0.01 * pot).max(0.05 * bb);
    for h in 0..N {
        let best = values.iter().map(|v| v[h]).fold(f32::MIN, f32::max);
        let mut sum = 0.0;
        for (f, v) in freq.iter_mut().zip(values) {
            f[h] *= (1.5 - 0.5 * (best - v[h]) / fine).clamp(0.0, 1.0);
            sum += f[h];
        }
        for (f, v) in freq.iter_mut().zip(values) {
            f[h] = if sum > 1e-6 { f[h] / sum } else if v[h] == best { 1.0 } else { 0.0 };
        }
    }
}

/// All charts that have been loaded so far.
#[derive(Default)]
pub struct Library {
    pub charts: Vec<Chart>,
}

impl Library {
    /// Charts can arrive in the middle of a hand, which knows them by their
    /// place in the list. So nobody ever moves.
    pub fn add(&mut self, c: Chart) {
        match self.charts.iter_mut().find(|x| x.players == c.players && (x.depth_bb - c.depth_bb).abs() < 0.1) {
            Some(old) => *old = c,
            None => self.charts.push(c),
        }
    }

    /// The chart for a table size whose stack depth is closest in proportion.
    pub fn nearest(&self, players: usize, depth_bb: f32) -> Option<&Chart> {
        let group = if players == 2 { 2 } else { 8 };
        self.charts
            .iter()
            .filter(|c| c.players == group || (players > 2 && c.players > 2 && c.players >= players))
            .min_by(|a, b| {
                let off = |c: &Chart| (c.depth_bb / depth_bb).ln().abs() + 0.01 * c.players as f32;
                off(a).total_cmp(&off(b))
            })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cards::class_from_name;

    #[test]
    fn storing_a_chart_keeps_it_intact() {
        let (c, _) = Chart::solve(3, 30.0, &Realization::zero(), 40, 1e-3);
        assert!(c.nodes.len() > 10);
        let d = Chart::from_bytes(&c.to_bytes()).unwrap();
        assert_eq!((d.players, d.depth_bb, d.nodes.len()), (3, 30.0, c.nodes.len()));
        for (x, y) in c.nodes.iter().zip(&d.nodes) {
            assert_eq!(x.actions, y.actions);
            assert_eq!(x.child, y.child);
            assert_eq!(x.ev, y.ev);
            for (a, b) in x.strategy().iter().zip(&y.strategy()) {
                assert!(a.iter().zip(b).all(|(p, q)| (p - q).abs() < 0.012));
            }
        }
    }

    #[test]
    fn what_hardly_anybody_does_is_not_answered() {
        let (c, _) = Chart::solve(2, 100.0, Realization::embedded(), 1000, 1e-5);
        let combos = &crate::equity169::tables().combos;
        let held = |r: &Row| r.iter().zip(combos).map(|(x, n)| x * n).sum::<f32>();
        let mut left_out = 0;
        let mut open = vec![(0, vec![[1f32; N]; 2])];
        while let Some((id, reach)) = open.pop() {
            let (n, who) = (&c.nodes[id], c.nodes[id].player as usize);
            for (row, &next) in n.strategy().iter().zip(&n.child) {
                let mut after = reach.clone();
                after[who].iter_mut().zip(row).for_each(|(x, p)| *x *= p);
                let often = held(&after[who]) / held(&reach[who]);
                if next != 0 {
                    assert!(often > 0.012, "{often}");
                    open.push((next as usize, after));
                } else if often < 0.015 {
                    left_out += 1;
                }
            }
        }
        assert!(left_out > 0);
    }

    #[test]
    fn longer_solves_do_not_change_who_reraises_when_deep() {
        let combos = &crate::equity169::tables().combos;
        let after_the_cutoff_raises = |rounds: u32| {
            let (c, _) = Chart::solve(4, 200.0, Realization::embedded(), rounds, 1e-3);
            let is = |n: &ChartNode, kind: Kind| n.actions.iter().position(|a| a.kind == kind).unwrap();
            let n = &c.nodes[c.nodes[0].child[is(&c.nodes[0], Kind::Raise)] as usize];
            let (raise, call) = (is(n, Kind::Raise), is(n, Kind::Call));
            let often = n.strategy()[raise].iter().zip(combos).map(|(x, n)| x * n).sum::<f32>() / 1326.0;
            let gains = ["KK", "QQ", "AQs", "AJs", "KQs"].map(|h| {
                let h = class_from_name(h).unwrap();
                n.values()[raise][h] - n.values()[call][h]
            });
            (often, gains)
        };
        for rounds in [200, 600] {
            let (often, gains) = after_the_cutoff_raises(rounds);
            assert!((0.06..0.15).contains(&often), "{often} after {rounds} rounds");
            assert!(gains.iter().all(|&x| x > -0.4), "{gains:?} after {rounds} rounds");
        }
    }

    /// Whatever a chart recommends is worth it by its own numbers.
    #[test]
    fn nothing_recommended_loses_money() {
        let (c, _) = Chart::solve(3, 60.0, &Realization::zero(), 40, 1e-4);
        for n in &c.nodes {
            let (p, v) = (n.strategy(), n.values());
            for h in 0..N {
                let best = v.iter().map(|r| r[h]).fold(f32::MIN, f32::max);
                for (f, x) in p.iter().zip(&v) {
                    // Three percent of the largest possible pot is 3.6 bb.
                    assert!(f[h] < 0.01 || best - x[h] < 3.7, "{}: {:.2} at {:.2}", crate::cards::class_name(h), f[h], best - x[h]);
                }
            }
        }
        let mut freq = [[0.4f32; N], [0.5; N], [0.1; N]];
        drop_leftovers(&mut freq, &[[0.0; N], [-4.0; N], [-60.0; N]], 1000.0, 200.0);
        assert!((freq[0][0] - 4.0 / 9.0).abs() < 1e-5 && (freq[1][0] - 5.0 / 9.0).abs() < 1e-5 && freq[2][0] == 0.0);
        // If nothing good is left, the best play takes it all.
        let mut freq = [[0.0f32; N], [1.0; N]];
        drop_leftovers(&mut freq, &[[0.0; N], [-900.0; N]], 1000.0, 200.0);
        assert_eq!((freq[0][0], freq[1][0]), (1.0, 0.0));
    }

    #[test]
    fn new_charts_leave_the_others_in_their_place() {
        let chart = |depth: f32| Chart { players: 8, depth_bb: depth, nodes: vec![] };
        let mut lib = Library::default();
        for depth in [100.0, 20.0, 200.0, 100.0] {
            lib.add(chart(depth));
        }
        assert_eq!(lib.charts.iter().map(|c| c.depth_bb).collect::<Vec<_>>(), [100.0, 20.0, 200.0]);
        assert_eq!([15.0, 90.0, 170.0].map(|d| lib.nearest(6, d).unwrap().depth_bb), [20.0, 100.0, 200.0]);
        assert!(lib.nearest(2, 100.0).is_none());
    }

    /// There is always something to do with aces, also behind an all-in and
    /// several callers.
    #[test]
    fn nobody_has_to_fold() {
        for depth in [12.0, 35.0, 100.0] {
            let s = PreflopSolver::new(&chart_spot(6, depth), &chart_sizes(6, depth), &Realization::zero(), &[], usize::MAX);
            let decisions = (0..s.nodes.len()).filter(|&i| s.nodes[i].kind == PKind::Decision);
            assert!(decisions.clone().count() > 500);
            assert!(decisions.map(|i| s.actions(i)).all(|a| a.iter().any(|x| x.kind != Kind::Fold)), "{depth} bb");
        }
    }

    #[test]
    fn lookup_follows_the_line() {
        let (c, _) = Chart::solve(4, 40.0, &Realization::zero(), 60, 1e-3);
        // Three-handed play starts after one fold: the button acts.
        let id = c.start(3).unwrap();
        assert_eq!(c.nodes[id].player, 3);
        let aa = class_from_name("AA").unwrap();
        let s = c.nodes[id].strategy();
        assert!(s[0][aa] < 0.02, "aces are not folded");
        let (i, off) = c.step(id, Kind::Raise, 2.4 * CHART_BB as f32).unwrap();
        assert!(off < 0.15);
        assert_eq!(c.nodes[id].actions[i].kind, Kind::Raise);
        let next = c.nodes[id].child[i] as usize;
        assert_eq!(c.nodes[next].player, 0, "the small blind is next");
    }
}
