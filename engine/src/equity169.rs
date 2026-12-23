//! Preflop all-in equities between starting-hand classes (exact, embedded), and
//! the helper tables the preflop solver needs.

use crate::cards::{class_combos, CLASS_OF, COMBOS, NUM_CLASSES, NUM_COMBOS};
use std::sync::OnceLock;

pub const N: usize = NUM_CLASSES;
/// Resolution of the river-percentile histograms.
pub const QBINS: usize = 24;

static RAW: &[u8; N * N * 2 + N * QBINS * 2] = include_bytes!("../data/equity169.bin");

pub struct Tables {
    /// eq[i*N+j]: equity of class i against class j, all-in preflop.
    pub eq: Vec<f32>,
    /// Probability that one opponent holds class j given that we hold class i.
    pub deal: Vec<f32>,
    /// deal * eq
    pub deal_eq: Vec<f32>,
    /// hist[i*QBINS+q]: how often class i ends in river-strength bin q.
    pub hist: Vec<f32>,
    /// Combos per class.
    pub combos: Vec<f32>,
    /// The same matrices stored by column, as `mat_vec` wants them.
    pub deal_cols: Vec<f32>,
    pub deal_eq_cols: Vec<f32>,
    pub hist_cols: Vec<f32>,
}

pub fn tables() -> &'static Tables {
    static T: OnceLock<Tables> = OnceLock::new();
    T.get_or_init(|| {
        let u16_at = |k: usize| u16::from_le_bytes([RAW[2 * k], RAW[2 * k + 1]]) as f32 / 65535.0;
        let eq: Vec<f32> = (0..N * N).map(u16_at).collect();
        let hist: Vec<f32> = (0..N * QBINS).map(|k| u16_at(N * N + k)).collect();
        let mut cnt = vec![0f32; N * N];
        for i in 0..NUM_COMBOS {
            let (a, b) = COMBOS[i];
            let ci = CLASS_OF[i] as usize;
            for j in 0..NUM_COMBOS {
                let (c, d) = COMBOS[j];
                if a != c && a != d && b != c && b != d {
                    cnt[ci * N + CLASS_OF[j] as usize] += 1.0;
                }
            }
        }
        let combos: Vec<f32> = (0..N).map(|c| class_combos(c) as f32).collect();
        let deal: Vec<f32> = (0..N * N).map(|k| cnt[k] / combos[k / N] / 1225.0).collect();
        let deal_eq: Vec<f32> = deal.iter().zip(&eq).map(|(a, b)| a * b).collect();
        let turn = |m: &[f32], w: usize| -> Vec<f32> { (0..w * N).map(|k| m[(k % N) * w + k / N]).collect() };
        let (deal_cols, deal_eq_cols, hist_cols) = (turn(&deal, N), turn(&deal_eq, N), turn(&hist, QBINS));
        Tables { eq, deal, deal_eq, hist, combos, deal_cols, deal_eq_cols, hist_cols }
    })
}

/// y = M x, where the matrix has 169 rows and is stored by column. Classes that
/// are not in the range `x` cost nothing.
pub fn mat_vec(cols: &[f32], x: &[f32], y: &mut [f32]) {
    let y: &mut [f32; N] = (&mut y[..N]).try_into().unwrap();
    y.fill(0.0);
    let col = |k: usize| -> &[f32; N] { cols[k * N..(k + 1) * N].try_into().unwrap() };
    let (mut at, mut w, mut n) = ([0usize; 4], [0f32; 4], 0);
    for (k, &v) in x.iter().enumerate() {
        if v == 0.0 {
            continue;
        }
        (at[n], w[n]) = (k, v);
        n += 1;
        if n == 4 {
            let (a, b, c, d) = (col(at[0]), col(at[1]), col(at[2]), col(at[3]));
            for h in 0..N {
                y[h] += w[0] * a[h] + w[1] * b[h] + w[2] * c[h] + w[3] * d[h];
            }
            n = 0;
        }
    }
    for i in 0..n {
        let a = col(at[i]);
        for h in 0..N {
            y[h] += w[i] * a[h];
        }
    }
}

/// x^p for positive x near one, accurate to about 1e-4 and free of branches so
/// that whole rows are computed at once.
#[inline(always)]
fn power(x: f32, p: f32) -> f32 {
    // log2 from the exponent plus a polynomial in the mantissa …
    let bits = x.to_bits() as i32;
    let e = (bits >> 23) - 127;
    let m = f32::from_bits((bits & 0x7f_ffff | 0x3f80_0000) as u32);
    let l = e as f32 - 2.794_153_7 + m * (5.069_756_3 + m * (-3.520_218_8 + m * (1.610_177_6 + m * (-0.409_475_6 + m * 0.043_928_63))));
    // … and back the same way.
    let t = (l * p).clamp(-60.0, 60.0);
    let i = t.floor();
    let f = t - i;
    let r = 1.000_003_6 + f * (0.692_969_5 + f * (0.241_621_3 + f * (0.051_717_74 + f * 0.013_683_98)));
    f32::from_bits(((i as i32 + 127) << 23) as u32) * r
}

/// What a favourable matchup against each opponent is still worth against all of
/// them together, by the number of opponents. Fitted to the shares counted on
/// 12,000 random boards for eight sets of ranges, from tight to any two cards.
const DOMINATION: [f32; 5] = [1.0, 1.0, 0.72, 0.58, 0.5];

/// Showdown share of every class against several independent ranges at once.
///
/// The percentile histograms capture that a hand which has improved beats
/// everybody at the same time. They know nothing about domination (AK against
/// AQ), which the exact pairwise equities do; those enter as a correction.
/// `DOMINATION` is below one because a favourable matchup against one opponent
/// largely comes from the same boards as against the next. Checked against
/// simulation in the test: about one percentage point off on average.
pub fn multiway_share(ranges: &[&[f32]], out: &mut [f32]) {
    let t = tables();
    let domination = DOMINATION[ranges.len().min(4)];
    // Chance per river-strength bin of beating everybody, and against one.
    let mut all = [1f32; QBINS];
    let mut ratio = [1f32; N];
    for r in ranges {
        let (mut tot, mut e) = ([0f32; N], [0f32; N]);
        mat_vec(&t.deal_cols, r, &mut tot);
        mat_vec(&t.deal_eq_cols, r, &mut e);
        let mut g = [0f32; QBINS];
        let mut mass = 0f32;
        for k in 0..N {
            let w = r[k] * t.combos[k];
            if w > 0.0 {
                mass += w;
                for q in 0..QBINS {
                    g[q] += w * t.hist[k * QBINS + q];
                }
            }
        }
        let mut below = 0f32;
        let mut c = [0f32; QBINS];
        for q in 0..QBINS {
            let p = if mass > 0.0 { g[q] / mass } else { 1.0 / QBINS as f32 };
            c[q] = below + 0.5 * p;
            below += p;
            all[q] *= c[q];
        }
        let mut single = [0f32; N];
        mat_vec(&t.hist_cols, &c, &mut single);
        for h in 0..N {
            let e = if tot[h] > 1e-12 { e[h] / tot[h] } else { 0.5 };
            ratio[h] *= e / single[h].max(1e-6);
        }
    }
    let mut joint = [0f32; N];
    mat_vec(&t.hist_cols, &all, &mut joint);
    let out: &mut [f32; N] = (&mut out[..N]).try_into().unwrap();
    for h in 0..N {
        out[h] = (joint[h] * power(ratio[h].max(1e-9), domination)).clamp(0.0, 1.0);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cards::*;
    use crate::eval::*;
    use crate::rng::Rng;

    #[test]
    fn fast_power_is_close() {
        for p in [0.5f32, 0.58, 0.72, 1.0] {
            for k in 1..4000 {
                let x = k as f32 * 0.002;
                let (a, b) = (power(x, p), x.powf(p));
                assert!((a / b - 1.0).abs() < 4e-4, "{x}^{p}: {a} instead of {b}");
            }
        }
    }

    #[test]
    fn matrix_products_match_the_definition() {
        let t = tables();
        let mut rng = Rng::new(4);
        let x: Vec<f32> = (0..N).map(|k| if k % 3 == 0 { 0.0 } else { rng.f32() }).collect();
        let (mut a, mut b) = ([0f32; N], [0f32; N]);
        mat_vec(&t.deal_eq_cols, &x, &mut a);
        for h in 0..N {
            b[h] = (0..N).map(|k| t.deal_eq[h * N + k] * x[k]).sum();
        }
        assert!(a.iter().zip(&b).all(|(p, q)| (p - q).abs() < 1e-5));
    }

    fn eq(a: &str, b: &str) -> f32 {
        tables().eq[class_from_name(a).unwrap() * N + class_from_name(b).unwrap()]
    }

    #[test]
    fn known_matchups() {
        for (a, b, want) in [
            ("AA", "KK", 0.8195),
            ("AKs", "QQ", 0.4605),
            ("AKo", "22", 0.4735),
            ("AA", "72o", 0.8820),
            ("AKs", "AQo", 0.7545),
            ("JTs", "22", 0.5384),
        ] {
            assert!((eq(a, b) - want).abs() < 0.0006, "{a} {b} {}", eq(a, b));
            assert!((eq(a, b) + eq(b, a) - 1.0).abs() < 1e-4);
        }
    }

    #[test]
    fn deal_probabilities_sum_to_one() {
        let t = tables();
        for i in 0..N {
            let s: f32 = t.deal[i * N..(i + 1) * N].iter().sum();
            assert!((s - 1.0).abs() < 1e-4);
        }
    }

    #[test]
    fn multiway_share_is_close_to_simulation() {
        let mut rng = Rng::new(11);
        let ranges = [
            ("22+,A2s+,K9s+,QTs+,JTs,T9s,98s,ATo+,KJo+", "22-TT,A2s-AJs,K8s+,Q9s+,J9s+,T8s+,97s+,86s+,75s+,65s,54s,A9o-AJo,KTo+,QTo+,JTo"),
            ("77+,ATs+,KQs,AQo+", "88+,AJs+,AKo"),
        ];
        for (x, y) in ranges {
            let (rx, ry) = (parse_range(x).unwrap(), parse_range(y).unwrap());
            let mut share = [0f32; N];
            multiway_share(&[&rx, &ry], &mut share);
            let list = |r: &[f32; N]| -> Vec<usize> { (0..NUM_COMBOS).filter(|&i| r[CLASS_OF[i] as usize] > 0.0).collect() };
            let (lx, ly) = (list(&rx), list(&ry));
            for h in ["AA", "AKs", "AQo", "TT", "55", "76s", "KJo", "A5s", "72o"] {
                let cls = class_from_name(h).unwrap();
                let hero = (0..NUM_COMBOS).find(|&i| CLASS_OF[i] as usize == cls).unwrap();
                let (mut num, mut n) = (0f64, 0u32);
                while n < 60_000 {
                    let (i, j) = (lx[rng.below(lx.len() as u32) as usize], ly[rng.below(ly.len() as u32) as usize]);
                    let dead = combo_mask(hero) | combo_mask(i);
                    if combo_mask(hero) & combo_mask(i) != 0 || dead & combo_mask(j) != 0 {
                        continue;
                    }
                    let mut used = dead | combo_mask(j);
                    let mut b = Suits::default();
                    for _ in 0..5 {
                        loop {
                            let c = rng.below(52) as u8;
                            if used & card_bit(c) == 0 {
                                used |= card_bit(c);
                                b.add(c);
                                break;
                            }
                        }
                    }
                    let v = |k: usize| eval_suits(&b.with2(COMBOS[k].0, COMBOS[k].1));
                    let (vh, vi, vj) = (v(hero), v(i), v(j));
                    let best = vh.max(vi).max(vj);
                    if vh == best {
                        num += 1.0 / (1 + (vi == best) as u32 + (vj == best) as u32) as f64;
                    }
                    n += 1;
                }
                let sim = num / n as f64;
                assert!((share[cls] as f64 - sim).abs() < 0.06, "{h}: model {} simulation {sim}", share[cls]);
            }
        }
    }
}
