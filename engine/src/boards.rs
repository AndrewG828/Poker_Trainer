//! Boards up to suit relabelling. Only used by offline tools.

use crate::cards::Card;
use crate::rng::Rng;
use std::collections::HashMap;

const PERMS: [[u8; 4]; 24] = {
    let mut out = [[0u8; 4]; 24];
    let mut n = 0;
    let mut a = 0;
    while a < 4 {
        let mut b = 0;
        while b < 4 {
            let mut c = 0;
            while c < 4 {
                if a != b && a != c && b != c {
                    out[n] = [a, b, c, 6 - a - b - c];
                    n += 1;
                }
                c += 1;
            }
            b += 1;
        }
        a += 1;
    }
    out
};

/// Smallest representation of a card set over all 24 suit relabellings.
pub fn canonical(cards: &[Card]) -> Vec<Card> {
    let mut best: Option<Vec<Card>> = None;
    for p in &PERMS {
        let mut v: Vec<Card> = cards.iter().map(|&c| (c & !3) | p[(c & 3) as usize]).collect();
        v.sort_unstable();
        if best.as_ref().is_none_or(|b| v < *b) {
            best = Some(v);
        }
    }
    best.unwrap()
}

/// All strategically distinct boards of `k` cards with their multiplicity.
pub fn canonical_boards(k: usize) -> Vec<(Vec<Card>, u32)> {
    fn rec(k: usize, from: Card, cur: &mut Vec<Card>, seen: &mut HashMap<Vec<Card>, u32>) {
        if cur.len() == k {
            *seen.entry(canonical(cur)).or_insert(0) += 1;
            return;
        }
        for c in from..52 {
            cur.push(c);
            rec(k, c + 1, cur, seen);
            cur.pop();
        }
    }
    let mut seen = HashMap::new();
    rec(k, 0, &mut vec![], &mut seen);
    let mut v: Vec<_> = seen.into_iter().collect();
    v.sort();
    v
}

/// A small set of flops that together look like all flops: many random sets
/// are drawn and the one whose ranks, suits, pairs and connectedness are closest
/// to the true frequencies is kept.
pub fn representative_flops(k: usize, seed: u64) -> Vec<Vec<Card>> {
    let all = canonical_boards(3);
    let w: Vec<f32> = all.iter().map(|x| x.1 as f32).collect();
    let total: f32 = w.iter().sum();
    let features = |b: &[Card]| -> Vec<f32> {
        let mut r: Vec<usize> = b.iter().map(|c| (c >> 2) as usize).collect();
        r.sort_unstable_by(|a, b| b.cmp(a));
        let mut f = vec![0f32; 13 * 3 + 6];
        for (i, &x) in r.iter().enumerate() {
            f[i * 13 + x] = 1.0;
        }
        let mut suits = [0; 4];
        b.iter().for_each(|c| suits[(c & 3) as usize] += 1);
        f[39 + *suits.iter().max().unwrap() as usize - 1] = 1.0;
        f[42] = (r[0] == r[1] || r[1] == r[2]) as u8 as f32;
        let span = r[0] - r[2];
        f[43] = (r[0] != r[1] && r[1] != r[2] && span <= 4) as u8 as f32;
        f[44] = (r[0] - r[1] == 1) as u8 as f32;
        f
    };
    let fs: Vec<Vec<f32>> = all.iter().map(|x| features(&x.0)).collect();
    let d = fs[0].len();
    let mut mean = vec![0f32; d];
    for (f, &w) in fs.iter().zip(&w) {
        for j in 0..d {
            mean[j] += f[j] * w / total;
        }
    }
    let mut rng = Rng::new(seed);
    let mut best = (f32::INFINITY, vec![]);
    for _ in 0..4000 {
        let pick: Vec<usize> = (0..k).map(|_| rng.weighted(&w)).collect();
        let score: f32 = (0..d)
            .map(|j| {
                let m = pick.iter().map(|&i| fs[i][j]).sum::<f32>() / k as f32;
                let weight = if j >= 39 { 3.0 } else { 1.0 };
                weight * (m - mean[j]).powi(2) / (mean[j] * (1.0 - mean[j]) + 1e-3)
            })
            .sum();
        if score < best.0 {
            best = (score, pick);
        }
    }
    best.1.iter().map(|&i| all[i].0.clone()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn flop_count() {
        let f = canonical_boards(3);
        assert_eq!(f.len(), 1755);
        assert_eq!(f.iter().map(|x| x.1).sum::<u32>(), 22100);
    }
}
