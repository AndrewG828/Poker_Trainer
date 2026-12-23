//! What the bots remember about how a player plays.
//!
//! Only public actions are used. Every action is compared with how often
//! balanced play would have done the same in that very spot, so a player is
//! never "too loose" merely because good situations came up. The surplus is
//! shrunk towards zero until there is enough evidence.

use crate::session::Shifts;
use crate::street::Shift;

pub const KEYS: usize = 13;

/// Order as in `TendencyKey` on the TypeScript side.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum Key {
    Enter = 0,
    Raise = 1,
    Threebet = 2,
    FoldToThreebet = 3,
    FlopBet = 4,
    FlopFold = 5,
    FlopRaise = 6,
    TurnBet = 7,
    TurnFold = 8,
    TurnRaise = 9,
    RiverBet = 10,
    RiverFold = 11,
    RiverRaise = 12,
}

/// How many chances a prior belief of "plays balanced" is worth. Fitted by the
/// research behind this project to thousands of real players.
const PRIOR: [f32; KEYS] = [14.0, 26.0, 50.0, 12.0, 14.0, 40.0, 38.0, 26.0, 36.0, 46.0, 30.0, 31.0, 70.0];
/// Old hands fade: half the weight after this many hands.
const HALF_LIFE: f32 = 750.0;
/// Largest deviation assumed, however strong the evidence.
const LIMIT: f32 = 0.25;

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Count {
    /// Times the action was taken, and how often balanced play would have.
    pub seen: f32,
    pub expected: f32,
    pub variance: f32,
    pub chances: f32,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Record {
    pub id: u64,
    pub hands: u32,
    pub counts: [Count; KEYS],
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Tendency {
    pub observed: f32,
    pub expected: f32,
    pub chances: f32,
    /// Estimated deviation in probability.
    pub shift: f32,
    /// How far it can be relied on, 0 to 1.
    pub trust: f32,
}

#[derive(Clone, Debug, Default)]
pub struct Tracker {
    pub records: Vec<Record>,
}

fn ramp(z: f32) -> f32 {
    ((z.abs() - 1.0) / 1.2).clamp(0.0, 1.0)
}

impl Record {
    fn new(id: u64) -> Record {
        Record { id, hands: 0, counts: [Count::default(); KEYS] }
    }

    /// Same habit on the other two streets, which often go together.
    fn siblings(key: usize) -> Option<[usize; 3]> {
        (key >= 4).then(|| {
            let k = (key - 4) % 3;
            [4 + k, 7 + k, 10 + k]
        })
    }

    pub fn tendency(&self, key: usize) -> Tendency {
        let c = &self.counts[key];
        let k = PRIOR[key];
        let mut prior = 0f32;
        let mut trust = ramp((c.seen - c.expected) / (c.variance + 0.5).sqrt());
        if let Some(s) = Record::siblings(key) {
            let sum = |f: &dyn Fn(&Count) -> f32| s.iter().map(|&i| f(&self.counts[i])).sum::<f32>();
            let (d, n, v) = (sum(&|c| c.seen - c.expected), sum(&|c| c.chances), sum(&|c| c.variance));
            prior = 0.6 * d / (n + PRIOR[s[0]]);
            trust = trust.max(0.6 * ramp(d / (v + 0.5).sqrt()));
        }
        let shift = (c.seen - c.expected + k * prior) / (c.chances + k);
        let share = |x: f32| if c.chances > 0.0 { x / c.chances } else { 0.0 };
        Tendency {
            observed: share(c.seen),
            expected: share(c.expected),
            chances: c.chances,
            shift: shift.clamp(-LIMIT, LIMIT),
            trust,
        }
    }

    pub fn shifts(&self, strength: f32) -> Shifts {
        let g = |k: Key| {
            let t = self.tendency(k as usize);
            let s = t.shift * t.trust * strength;
            // Differences this small are not worth reacting to.
            if s.abs() < 0.015 {
                0.0
            } else {
                s
            }
        };
        // The same as a change of log-odds.
        let odds = |k: Key| {
            let p = self.tendency(k as usize).expected.clamp(0.02, 0.98);
            let q = (p + g(k)).clamp(0.01, 0.99);
            (q / (1.0 - q)).ln() - (p / (1.0 - p)).ln()
        };
        let street = |b: Key, f: Key, r: Key| Shift { bet: g(b), fold: g(f), raise: g(r) };
        Shifts {
            enter: odds(Key::Enter),
            open: odds(Key::Raise),
            threebet: odds(Key::Threebet),
            fold_to_threebet: odds(Key::FoldToThreebet),
            post: [
                Shift::default(),
                street(Key::FlopBet, Key::FlopFold, Key::FlopRaise),
                street(Key::TurnBet, Key::TurnFold, Key::TurnRaise),
                street(Key::RiverBet, Key::RiverFold, Key::RiverRaise),
            ],
        }
    }
}

impl Tracker {
    pub fn get(&self, id: u64) -> Option<&Record> {
        self.records.iter().find(|r| r.id == id)
    }

    fn entry(&mut self, id: u64) -> &mut Record {
        let i = match self.records.iter().position(|r| r.id == id) {
            Some(i) => i,
            None => {
                self.records.push(Record::new(id));
                self.records.len() - 1
            }
        };
        &mut self.records[i]
    }

    pub fn new_hand(&mut self, id: u64) {
        let r = self.entry(id);
        r.hands += 1;
        let f = 0.5f32.powf(1.0 / HALF_LIFE);
        for c in r.counts.iter_mut() {
            *c = Count { seen: c.seen * f, expected: c.expected * f, variance: c.variance * f, chances: c.chances * f };
        }
    }

    /// One more chance for an action that balanced play takes with probability
    /// `p`, and whether the player took it.
    pub fn observe(&mut self, id: u64, key: Key, taken: bool, p: f32) {
        let p = p.clamp(0.0, 1.0);
        let c = &mut self.entry(id).counts[key as usize];
        c.seen += taken as u8 as f32;
        c.expected += p;
        c.variance += p * (1.0 - p);
        c.chances += 1.0;
    }

    pub fn shifts(&self, id: u64, strength: f32) -> Shifts {
        self.get(id).map(|r| r.shifts(strength)).unwrap_or_default()
    }

    pub fn to_bytes(&self) -> Vec<u8> {
        let mut o = vec![];
        for r in &self.records {
            o.extend(r.id.to_le_bytes());
            o.extend(r.hands.to_le_bytes());
            for c in &r.counts {
                for x in [c.seen, c.expected, c.variance, c.chances] {
                    o.extend(x.to_le_bytes());
                }
            }
        }
        o
    }

    pub fn from_bytes(b: &[u8]) -> Tracker {
        const SIZE: usize = 12 + KEYS * 16;
        let records = b
            .chunks_exact(SIZE)
            .filter_map(|c| {
                let mut r = Record::new(u64::from_le_bytes(c[..8].try_into().unwrap()));
                r.hands = u32::from_le_bytes(c[8..12].try_into().unwrap());
                for (k, x) in c[12..].chunks_exact(16).enumerate() {
                    let f = |i: usize| f32::from_le_bytes(x[4 * i..4 * i + 4].try_into().unwrap());
                    r.counts[k] = Count { seen: f(0), expected: f(1), variance: f(2), chances: f(3) };
                }
                let sane = r.counts.iter().all(|c| [c.seen, c.expected, c.variance, c.chances].iter().all(|x| x.is_finite() && *x >= 0.0));
                sane.then_some(r)
            })
            .collect();
        Tracker { records }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rng::Rng;

    fn play(p: f32, q: f32, n: u32, seed: u64) -> Tracker {
        let mut t = Tracker::default();
        let mut r = Rng::new(seed);
        for _ in 0..n {
            t.new_hand(1);
            t.observe(1, Key::FlopFold, r.f32() < q, p);
        }
        t
    }

    #[test]
    fn balanced_players_are_left_alone() {
        let mut sum = 0f32;
        for seed in 0..200 {
            sum += play(0.45, 0.45, 150, seed).shifts(1, 1.0).post[1].fold.abs();
        }
        assert!(sum / 200.0 < 0.012, "average reaction {}", sum / 200.0);
    }

    #[test]
    fn real_habits_are_found_and_carry_over_to_later_streets() {
        let mut hits = 0;
        for seed in 0..100 {
            let s = play(0.45, 0.65, 150, seed).shifts(1, 1.0);
            hits += (s.post[1].fold > 0.08) as u32;
            assert!(s.post[1].fold <= LIMIT);
            assert!(s.post[3].fold >= 0.0 && s.post[3].fold < s.post[1].fold + 1e-6);
        }
        assert!(hits > 90, "{hits}");
        assert_eq!(play(0.45, 0.65, 150, 1).shifts(2, 1.0), Shifts::default(), "nobody else is affected");
    }

    #[test]
    fn memory_survives_storage() {
        let t = play(0.3, 0.5, 40, 3);
        assert_eq!(Tracker::from_bytes(&t.to_bytes()).records, t.records);
        assert!(Tracker::from_bytes(&[1, 2, 3]).records.is_empty());
    }
}
