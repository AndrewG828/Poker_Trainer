//! Turns balanced play into somebody's habits.
//!
//! A habit is a bonus a player acts as if they received for a kind of action:
//! somebody who hates folding behaves as though calling were worth a little more
//! than it is. Close decisions tip over first and blunders stay rare, which is
//! how people actually deviate, unlike "fold 20% less with everything".
//!
//! The same function builds the recreational bots (bonus chosen by us) and the
//! opponent models of the adaptive bots (bonus fitted to observed frequencies).

use crate::tree::Kind;

/// Bonus per kind of action, in the same unit as the values it is applied to.
pub type Lean = [f32; 5];

/// Every option keeps at least this much probability before the bonus.
const FLOOR: f32 = 0.05;

pub struct Tilt {
    a: usize,
    n: usize,
    tau: f32,
    kinds: Vec<Kind>,
    /// actions x hands: likelihood of each action before any bonus.
    base: Vec<f32>,
}

impl Tilt {
    /// `strategy` and `ev` are actions x hands. `tau` is how much value a player
    /// needs to lose before they notice; five percent of the pot is typical.
    pub fn new(strategy: &[f32], ev: &[f32], kinds: &[Kind], tau: f32) -> Tilt {
        let a = kinds.len();
        let n = strategy.len() / a;
        assert_eq!(ev.len(), a * n);
        let mut best = vec![f32::NEG_INFINITY; n];
        for i in 0..a {
            for (b, &v) in best.iter_mut().zip(&ev[i * n..(i + 1) * n]) {
                *b = b.max(v);
            }
        }
        let mut base = vec![0f32; a * n];
        for i in 0..a {
            for h in 0..n {
                let k = i * n + h;
                let p = (1.0 - FLOOR) * strategy[k] + FLOOR / a as f32;
                base[k] = p * ((ev[k] - best[h]) / tau).max(-60.0).exp();
            }
        }
        Tilt { a, n, tau, kinds: kinds.to_vec(), base }
    }

    /// Strategy (actions x hands) of a player with these habits.
    pub fn apply(&self, lean: &Lean) -> Vec<f32> {
        let factors: Vec<f32> = self.kinds.iter().map(|&k| self.factor(lean[k as usize])).collect();
        self.apply_factors(&factors)
    }

    /// As `apply`, with a bonus for each individual action.
    pub fn apply_each(&self, bonus: &[f32]) -> Vec<f32> {
        let factors: Vec<f32> = bonus.iter().map(|&b| self.factor(b)).collect();
        self.apply_factors(&factors)
    }

    fn factor(&self, bonus: f32) -> f32 {
        (bonus / self.tau).clamp(-40.0, 40.0).exp()
    }

    fn apply_factors(&self, f: &[f32]) -> Vec<f32> {
        let n = self.n;
        let mut sum = vec![0f32; n];
        for i in 0..self.a {
            for (s, &b) in sum.iter_mut().zip(&self.base[i * n..(i + 1) * n]) {
                *s += b * f[i];
            }
        }
        let mut out = vec![0f32; self.a * n];
        for i in 0..self.a {
            for h in 0..n {
                out[i * n + h] = if sum[h] > 0.0 { self.base[i * n + h] * f[i] / sum[h] } else { 1.0 / self.a as f32 };
            }
        }
        out
    }

    /// How often the whole range (hand weights `w`) takes one of the kinds in
    /// `mask` with this lean.
    pub fn frequency(&self, w: &[f32], lean: &Lean, mask: u8) -> f32 {
        let n = self.n;
        let f: Vec<f32> = self.kinds.iter().map(|&k| self.factor(lean[k as usize])).collect();
        let (mut num, mut den) = (0f64, 0f64);
        for h in 0..n {
            if w[h] <= 0.0 {
                continue;
            }
            let (mut hit, mut all) = (0f32, 0f32);
            for i in 0..self.a {
                let x = self.base[i * n + h] * f[i];
                all += x;
                if mask & (1 << self.kinds[i] as u8) != 0 {
                    hit += x;
                }
            }
            if all > 0.0 {
                num += (w[h] * hit / all) as f64;
                den += w[h] as f64;
            }
        }
        if den > 0.0 {
            (num / den) as f32
        } else {
            0.0
        }
    }

    /// Finds the lean that makes the range take each group of actions as often
    /// as asked. `goals` are (kinds as bits, wanted frequency).
    pub fn fit(&self, w: &[f32], goals: &[(u8, f32)]) -> Lean {
        let mut lean = [0f32; 5];
        let limit = 24.0 * self.tau;
        for _ in 0..if goals.len() > 1 { 4 } else { 1 } {
            for &(mask, want) in goals {
                if !self.kinds.iter().any(|&k| mask & (1 << k as u8) != 0) {
                    continue;
                }
                let (mut lo, mut hi) = (-limit, limit);
                for _ in 0..18 {
                    let mid = 0.5 * (lo + hi);
                    let mut l = lean;
                    (0..5).filter(|k| mask & (1 << k) != 0).for_each(|k| l[k] = mid);
                    if self.frequency(w, &l, mask) < want {
                        lo = mid;
                    } else {
                        hi = mid;
                    }
                }
                (0..5).filter(|k| mask & (1 << k) != 0).for_each(|k| lean[k] = 0.5 * (lo + hi));
            }
        }
        lean
    }
}

/// Bits for the usual groups.
pub const FOLD: u8 = 1 << Kind::Fold as u8;
pub const CALL: u8 = 1 << Kind::Call as u8;
pub const RAISE: u8 = 1 << Kind::Bet as u8 | 1 << Kind::Raise as u8;

#[cfg(test)]
mod tests {
    use super::*;

    /// Three actions, hands whose value for calling rises steadily.
    fn sample() -> (Tilt, Vec<f32>, Vec<f32>) {
        let n = 200;
        let kinds = [Kind::Fold, Kind::Call, Kind::Raise];
        let (mut s, mut ev) = (vec![0f32; 3 * n], vec![0f32; 3 * n]);
        for h in 0..n {
            let x = h as f32 / n as f32;
            ev[n + h] = 100.0 * (x - 0.5);
            ev[2 * n + h] = 220.0 * (x - 0.8);
            let best = (0..3).max_by(|&i, &j| ev[i * n + h].total_cmp(&ev[j * n + h])).unwrap();
            s[best * n + h] = 1.0;
        }
        (Tilt::new(&s, &ev, &kinds, 5.0), s, vec![1.0; n])
    }

    #[test]
    fn without_a_habit_play_stays_balanced() {
        let (t, s, w) = sample();
        let p = t.apply(&[0.0; 5]);
        let off = p.iter().zip(&s).map(|(a, b)| (a - b).abs()).sum::<f32>() / 200.0;
        assert!(off < 0.03, "{off}");
        assert!((t.frequency(&w, &[0.0; 5], FOLD) - 0.5).abs() < 0.01);
    }

    #[test]
    fn fitting_reaches_the_wanted_frequencies() {
        let (t, _, w) = sample();
        for (fold, raise) in [(0.3, 0.2), (0.7, 0.1), (0.5, 0.35)] {
            let l = t.fit(&w, &[(FOLD, fold), (RAISE, raise)]);
            assert!((t.frequency(&w, &l, FOLD) - fold).abs() < 0.01, "{l:?}");
            assert!((t.frequency(&w, &l, RAISE) - raise).abs() < 0.01, "{l:?}");
        }
    }

    #[test]
    fn close_decisions_move_first() {
        let (t, ..) = sample();
        let mut before = 0.0;
        for lean in [0.0, 10.0, 20.0, 30.0] {
            let p = t.apply(&[0.0, 0.0, lean, 0.0, 0.0]);
            let call = |h: usize| p[200 + h];
            assert!(call(95) > before, "calls more with a stronger habit");
            assert!(call(95) > call(60) && call(60) > call(5));
            assert!(call(5) < 0.02, "hopeless hand: {}", call(5));
            before = call(95);
        }
        assert!(before > 0.6, "nearly worth a call: {before}");
    }
}
