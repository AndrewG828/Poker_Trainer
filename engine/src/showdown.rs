//! Terminal evaluation in linear time.
//!
//! All vectors are "counterfactual": opponents' reach probabilities are summed,
//! not normalised. Blockers between the hero's hand and each opponent's hand are
//! exact. With three or more players opponents' ranges are treated as
//! independent of each other (their mutual blockers are ignored), which is the
//! standard approximation for multiway solving.

use std::mem::MaybeUninit;
use crate::runout::RiverOrder;
use crate::tree::{Layer, MAX_PLAYERS};

pub const MAX_HANDS: usize = 1326;

/// out[k] = total reach of opponent hands that do not share a card with hand k.
#[inline]
pub fn compat_total(c1: &[u8], c2: &[u8], opp: &[f32], out: &mut [f32]) {
    let n = out.len();
    assert!(c1.len() == n && c2.len() == n && opp.len() == n);
    let mut cs = [0f32; 64];
    let mut s = 0f32;
    for k in 0..n {
        let r = opp[k];
        s += r;
        cs[(c1[k] & 63) as usize] += r;
        cs[(c2[k] & 63) as usize] += r;
    }
    for k in 0..n {
        // The hand itself is subtracted twice (once per card): add it back.
        out[k] = s - cs[(c1[k] & 63) as usize] - cs[(c2[k] & 63) as usize] + opp[k];
    }
}

/// Heads-up showdown on a sorted board:
/// out[k] = pot * P(win) + pot/2 * P(tie) - put * P(any).
#[inline]
pub fn showdown_heads_up(o: &RiverOrder, opp: &[f32], pot: f32, put: f32, out: &mut [f32]) {
    let n = o.idx.len();
    assert!(o.c1.len() == n && o.c2.len() == n && opp.len() == n && out.len() == n);
    let mut cs = [0f32; 64];
    let mut s = 0f32;
    let half = pot * 0.5;
    let mut start = 0usize;
    for &end in &o.groups {
        let end = (end as usize).min(n);
        // Hands strictly below this group.
        for k in start..end {
            out[k] = s - cs[(o.c1[k] & 63) as usize] - cs[(o.c2[k] & 63) as usize];
        }
        for k in start..end {
            let r = opp[k];
            s += r;
            cs[(o.c1[k] & 63) as usize] += r;
            cs[(o.c2[k] & 63) as usize] += r;
        }
        // Hands at or below this group; win + win-or-tie = 2*win + tie.
        for k in start..end {
            out[k] += s - cs[(o.c1[k] & 63) as usize] - cs[(o.c2[k] & 63) as usize] + opp[k];
        }
        start = end;
    }
    for k in 0..n {
        let total = s - cs[(o.c1[k] & 63) as usize] - cs[(o.c2[k] & 63) as usize] + opp[k];
        out[k] = half * out[k] - put * total;
    }
}

/// Win, tie and total reach of one opponent against every hand.
pub fn win_tie_total(o: &RiverOrder, opp: &[f32], win: &mut [f32], tie: &mut [f32], total: &mut [f32]) {
    let n = o.idx.len();
    assert!(o.c1.len() == n && o.c2.len() == n && opp.len() == n && win.len() == n && tie.len() == n && total.len() == n);
    let mut cs = [0f32; 64];
    let mut s = 0f32;
    let mut start = 0usize;
    for &end in &o.groups {
        let end = (end as usize).min(n);
        for k in start..end {
            win[k] = s - cs[(o.c1[k] & 63) as usize] - cs[(o.c2[k] & 63) as usize];
        }
        for k in start..end {
            let r = opp[k];
            s += r;
            cs[(o.c1[k] & 63) as usize] += r;
            cs[(o.c2[k] & 63) as usize] += r;
        }
        for k in start..end {
            let upto = s - cs[(o.c1[k] & 63) as usize] - cs[(o.c2[k] & 63) as usize] + opp[k];
            tie[k] = (upto - win[k]).max(0.0);
            win[k] = win[k].max(0.0);
        }
        start = end;
    }
    for k in 0..n {
        total[k] = (s - cs[(o.c1[k] & 63) as usize] - cs[(o.c2[k] & 63) as usize] + opp[k]).max(0.0);
    }
}

/// Multiway showdown with side pots for player `me`.
pub fn showdown_multiway(
    o: &RiverOrder,
    me: usize,
    np: usize,
    reach: &[&[f32]],
    layers: &[Layer],
    put: f32,
    live: u8,
    out: &mut [f32],
) {
    let n = o.idx.len();
    assert!(n <= MAX_HANDS && np <= MAX_PLAYERS);
    // Only the rows of real opponents are written and read, so the rest of
    // these large tables is never touched, let alone cleared.
    let mut win = [MaybeUninit::<[f32; MAX_HANDS]>::uninit(); MAX_PLAYERS];
    let mut tie = [MaybeUninit::<[f32; MAX_HANDS]>::uninit(); MAX_PLAYERS];
    let mut tot = [MaybeUninit::<[f32; MAX_HANDS]>::uninit(); MAX_PLAYERS];
    for j in (0..np).filter(|&j| j != me) {
        for t in [&mut win[j], &mut tie[j], &mut tot[j]] {
            // SAFETY: the first n floats of the row are zeroed here, and nothing
            // beyond them is read below.
            unsafe { std::ptr::write_bytes(t.as_mut_ptr() as *mut f32, 0, n) };
        }
    }
    let row = |t: &mut [MaybeUninit<[f32; MAX_HANDS]>; MAX_PLAYERS], j: usize| -> &'static mut [f32] {
        // SAFETY: initialised above for every j that is used; the slices do not
        // outlive this function and rows are distinct.
        unsafe { std::slice::from_raw_parts_mut(t[j].as_mut_ptr() as *mut f32, n) }
    };
    let mut wr: [&mut [f32]; MAX_PLAYERS] = Default::default();
    let mut tr: [&mut [f32]; MAX_PLAYERS] = Default::default();
    let mut ar: [&mut [f32]; MAX_PLAYERS] = Default::default();
    for j in (0..np).filter(|&j| j != me) {
        wr[j] = row(&mut win, j);
        tr[j] = row(&mut tie, j);
        ar[j] = row(&mut tot, j);
    }
    let (win, tie, tot) = (wr, tr, ar);
    for j in 0..np {
        if j == me {
            continue;
        }
        if live & (1 << j) != 0 {
            win_tie_total(o, reach[j], win[j], tie[j], tot[j]);
        } else {
            compat_total(&o.c1, &o.c2, reach[j], tot[j]);
        }
    }
    for k in 0..n {
        let mut all = 1f32;
        for j in 0..np {
            if j != me {
                all *= tot[j][k];
            }
        }
        out[k] = -put * all;
    }
    for layer in layers {
        if layer.eligible & (1 << me) == 0 {
            continue;
        }
        for k in 0..n {
            // coef[t] = probability mass of beating everyone except t ties.
            let mut coef = [0f32; MAX_PLAYERS];
            coef[0] = layer.amount;
            let mut deg = 0;
            for j in 0..np {
                if j == me {
                    continue;
                }
                if layer.eligible & (1 << j) != 0 {
                    let (w, t) = (win[j][k], tie[j][k]);
                    deg += 1;
                    for d in (1..=deg).rev() {
                        coef[d] = coef[d] * w + coef[d - 1] * t;
                    }
                    coef[0] *= w;
                } else {
                    let t = tot[j][k];
                    for c in coef.iter_mut().take(deg + 1) {
                        *c *= t;
                    }
                }
            }
            let mut v = 0f32;
            for (d, c) in coef.iter().enumerate().take(deg + 1) {
                v += c / (d as f32 + 1.0);
            }
            out[k] += v;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cards::*;
    use crate::eval::eval_cards;
    use crate::rng::Rng;

    fn setup(board: &str) -> (Vec<Card>, Vec<(Card, Card)>, RiverOrder) {
        let b = parse_cards(board).unwrap();
        let dead = cards_mask(&b);
        let hands: Vec<(Card, Card)> =
            (0..NUM_COMBOS).filter(|&i| combo_mask(i) & dead == 0).map(|i| COMBOS[i]).collect();
        let o = RiverOrder::new(&hands, &b);
        (b, hands, o)
    }

    fn val(b: &[Card], h: (Card, Card)) -> u32 {
        let mut c = b.to_vec();
        c.push(h.0);
        c.push(h.1);
        eval_cards(&c)
    }

    #[test]
    fn heads_up_matches_brute_force() {
        let mut rng = Rng::new(3);
        for board in ["Kh7d2c9s4h", "AhKhQhJhTh", "8c8d8h8s2c", "Qh9h6h2d3s"] {
            let (b, hands, o) = setup(board);
            let n = o.len();
            let opp: Vec<f32> = (0..n).map(|_| if rng.f32() < 0.3 { 0.0 } else { rng.f32() }).collect();
            let mut out = vec![0f32; n];
            showdown_heads_up(&o, &opp, 100.0, 30.0, &mut out);
            for k in (0..n).step_by(17) {
                let me = hands[o.idx[k] as usize];
                let mv = val(&b, me);
                let mut want = 0f64;
                for j in 0..n {
                    let h = hands[o.idx[j] as usize];
                    if h.0 == me.0 || h.0 == me.1 || h.1 == me.0 || h.1 == me.1 {
                        continue;
                    }
                    let v = val(&b, h);
                    let u = if mv > v { 70.0 } else if mv == v { 20.0 } else { -30.0 };
                    want += u * opp[j] as f64;
                }
                assert!((out[k] as f64 - want).abs() < 0.02 + want.abs() * 1e-5, "{} vs {}", out[k], want);
            }
        }
    }

    #[test]
    fn multiway_agrees_with_heads_up_when_two_players() {
        let mut rng = Rng::new(4);
        let (_, _, o) = setup("Kh7d2c9s4h");
        let n = o.len();
        let a: Vec<f32> = (0..n).map(|_| rng.f32()).collect();
        let b: Vec<f32> = (0..n).map(|_| rng.f32()).collect();
        let mut x = vec![0f32; n];
        let mut y = vec![0f32; n];
        showdown_heads_up(&o, &b, 100.0, 30.0, &mut x);
        showdown_multiway(&o, 0, 2, &[&a, &b], &[Layer { amount: 100.0, eligible: 3 }], 30.0, 3, &mut y);
        for k in 0..n {
            assert!((x[k] - y[k]).abs() < 0.05, "{} {}", x[k], y[k]);
        }
    }

    #[test]
    fn multiway_with_side_pot_matches_brute_force() {
        // Sparse ranges so that brute force over triples is cheap. Opponents'
        // mutual blockers are ignored by design, so skip them here as well.
        let mut rng = Rng::new(5);
        let (b, hands, o) = setup("Kh7d2c7s4h");
        let n = o.len();
        let mut mk = || -> Vec<f32> { (0..n).map(|_| if rng.f32() < 0.04 { rng.f32() } else { 0.0 }).collect() };
        let (r1, r2) = (mk(), mk());
        let own = vec![1f32; n];
        let layers = [Layer { amount: 90.0, eligible: 0b111 }, Layer { amount: 60.0, eligible: 0b101 }];
        let mut out = vec![0f32; n];
        showdown_multiway(&o, 0, 3, &[&own, &r1, &r2], &layers, 40.0, 0b111, &mut out);
        let hit = |x: (Card, Card), y: (Card, Card)| x.0 == y.0 || x.0 == y.1 || x.1 == y.0 || x.1 == y.1;
        for k in (0..n).step_by(41) {
            let me = hands[o.idx[k] as usize];
            let mv = val(&b, me);
            let mut want = 0f64;
            for i in 0..n {
                let h1 = hands[o.idx[i] as usize];
                if r1[i] == 0.0 || hit(me, h1) {
                    continue;
                }
                let v1 = val(&b, h1);
                for j in 0..n {
                    let h2 = hands[o.idx[j] as usize];
                    if r2[j] == 0.0 || hit(me, h2) {
                        continue;
                    }
                    let v2 = val(&b, h2);
                    let best = mv.max(v1).max(v2);
                    let mut u = -40.0;
                    if mv == best {
                        u += 90.0 / (1 + (v1 == best) as i32 + (v2 == best) as i32) as f64;
                    }
                    if mv >= v2 {
                        u += if mv == v2 { 30.0 } else { 60.0 };
                    }
                    want += u * (r1[i] * r2[j]) as f64;
                }
            }
            assert!((out[k] as f64 - want).abs() < 0.05 + want.abs() * 1e-3, "{} vs {}", out[k], want);
        }
    }
}
