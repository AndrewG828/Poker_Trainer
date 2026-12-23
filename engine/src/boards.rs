//! Boards up to suit relabelling. Only used by offline tools.

use crate::cards::Card;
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
