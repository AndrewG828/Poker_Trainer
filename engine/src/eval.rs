//! Hand evaluation. A hand is four 13-bit rank masks, one per suit; the value
//! is an ordered integer (bigger wins, equal splits):
//! `category << 20 | five 4-bit ranks`, category 0 = high card .. 8 = straight flush.

use crate::cards::{rank, suit, Card};

pub const HIGH_CARD: u32 = 0;
pub const PAIR: u32 = 1;
pub const TWO_PAIR: u32 = 2;
pub const TRIPS: u32 = 3;
pub const STRAIGHT: u32 = 4;
pub const FLUSH: u32 = 5;
pub const FULL_HOUSE: u32 = 6;
pub const QUADS: u32 = 7;
pub const STRAIGHT_FLUSH: u32 = 8;

const fn build_straights() -> [u8; 8192] {
    // Value is (rank of the top card) + 1, or 0 for no straight.
    let mut t = [0u8; 8192];
    let mut m = 0usize;
    while m < 8192 {
        let mut top = 12i32;
        while top >= 4 {
            let need = 0b11111usize << (top - 4);
            if m & need == need {
                t[m] = top as u8 + 1;
                break;
            }
            top -= 1;
        }
        if t[m] == 0 && m & 0b1_0000_0000_1111 == 0b1_0000_0000_1111 {
            t[m] = 4; // the wheel: five-high
        }
        m += 1;
    }
    t
}

const fn build_top5() -> [u32; 8192] {
    let mut t = [0u32; 8192];
    let mut m = 0usize;
    while m < 8192 {
        let mut v = 0u32;
        let mut n = 0;
        let mut r = 12i32;
        while r >= 0 && n < 5 {
            if m & (1 << r) != 0 {
                v = (v << 4) | r as u32;
                n += 1;
            }
            r -= 1;
        }
        while n < 5 {
            v <<= 4;
            n += 1;
        }
        t[m] = v;
        m += 1;
    }
    t
}

static STRAIGHTS: [u8; 8192] = build_straights();
static TOP5: [u32; 8192] = build_top5();

#[inline(always)]
fn hi(m: u32) -> u32 {
    31 - m.leading_zeros()
}

/// Four suit masks (index = suit), as used by [`eval_suits`].
#[derive(Clone, Copy, Default, Debug, PartialEq)]
pub struct Suits(pub [u32; 4]);

impl Suits {
    pub fn from_cards(cards: &[Card]) -> Self {
        let mut s = Suits::default();
        for &c in cards {
            s.add(c);
        }
        s
    }

    #[inline(always)]
    pub fn add(&mut self, c: Card) {
        self.0[suit(c) as usize] |= 1 << rank(c);
    }

    #[inline(always)]
    pub fn with2(mut self, a: Card, b: Card) -> Self {
        self.add(a);
        self.add(b);
        self
    }
}

/// Evaluates 5 to 7 cards.
#[inline]
pub fn eval_suits(s: &Suits) -> u32 {
    let [c, d, h, p] = s.0;
    // With at most seven cards only one suit can hold five, and a flush then
    // rules out quads and full houses, so it can be tested first.
    for m in [c, d, h, p] {
        if m.count_ones() >= 5 {
            let st = STRAIGHTS[(m & 8191) as usize] as u32;
            if st > 0 {
                return (STRAIGHT_FLUSH << 20) | ((st - 1) << 16);
            }
            return (FLUSH << 20) | TOP5[(m & 8191) as usize];
        }
    }
    let ones = c | d | h | p;
    let two = ((c | d) & (h | p)) | (c & d) | (h & p);
    if two == 0 {
        let st = STRAIGHTS[(ones & 8191) as usize] as u32;
        if st > 0 {
            return (STRAIGHT << 20) | ((st - 1) << 16);
        }
        return TOP5[(ones & 8191) as usize];
    }
    let three = (c & d & (h | p)) | (h & p & (c | d));
    if three != 0 {
        let four = c & d & h & p;
        if four != 0 {
            let q = hi(four);
            let k = hi(ones & !(1 << q));
            return (QUADS << 20) | (q << 16) | (k << 12);
        }
        let t = hi(three);
        let rest = two & !(1 << t);
        if rest != 0 {
            return (FULL_HOUSE << 20) | (t << 16) | (hi(rest) << 12);
        }
    }
    let st = STRAIGHTS[(ones & 8191) as usize] as u32;
    if st > 0 {
        return (STRAIGHT << 20) | ((st - 1) << 16);
    }
    if three != 0 {
        let t = hi(three);
        let k = TOP5[((ones & !(1 << t)) & 8191) as usize];
        return (TRIPS << 20) | (t << 16) | ((k >> 12) << 8);
    }
    let p1 = hi(two);
    let rest = two & !(1 << p1);
    if rest != 0 {
        let p2 = hi(rest);
        let k = hi(ones & !(1 << p1) & !(1 << p2));
        return (TWO_PAIR << 20) | (p1 << 16) | (p2 << 12) | (k << 8);
    }
    let k = TOP5[((ones & !(1 << p1)) & 8191) as usize];
    (PAIR << 20) | (p1 << 16) | ((k >> 8) << 4)
}

pub fn eval_cards(cards: &[Card]) -> u32 {
    eval_suits(&Suits::from_cards(cards))
}

#[inline]
pub fn category(v: u32) -> u32 {
    v >> 20
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cards::parse_cards;

    fn ev(s: &str) -> u32 {
        eval_cards(&parse_cards(s).unwrap())
    }

    /// Slow, obviously-correct 5-card evaluator used as the oracle.
    fn oracle5(cards: &[Card]) -> Vec<u32> {
        let mut r: Vec<u32> = cards.iter().map(|&c| rank(c) as u32).collect();
        r.sort_by(|a, b| b.cmp(a));
        let flush = cards.iter().all(|&c| suit(c) == suit(cards[0]));
        let mut groups: Vec<(usize, u32)> = Vec::new();
        for &x in &r {
            match groups.iter_mut().find(|g| g.1 == x) {
                Some(g) => g.0 += 1,
                None => groups.push((1, x)),
            }
        }
        groups.sort_by(|a, b| b.cmp(a));
        let distinct = groups.len() == 5;
        let wheel = r == [12, 3, 2, 1, 0];
        let straight = distinct && (r[0] - r[4] == 4 || wheel);
        let top = if wheel { 3 } else { r[0] };
        let shape: Vec<usize> = groups.iter().map(|g| g.0).collect();
        let kick: Vec<u32> = groups.iter().map(|g| g.1).collect();
        let cat = if straight && flush {
            return vec![8, top];
        } else if shape[0] == 4 {
            7
        } else if shape == [3, 2] {
            6
        } else if flush {
            5
        } else if straight {
            return vec![4, top];
        } else if shape[0] == 3 {
            3
        } else if shape[0] == 2 && shape[1] == 2 {
            2
        } else if shape[0] == 2 {
            1
        } else {
            0
        };
        let mut v = vec![cat];
        v.extend(kick);
        v
    }

    #[test]
    fn five_card_category_counts_match_combinatorics() {
        let mut n = [0u32; 9];
        for a in 0..52u8 {
            for b in 0..a {
                for c in 0..b {
                    for d in 0..c {
                        for e in 0..d {
                            n[category(eval_cards(&[a, b, c, d, e])) as usize] += 1;
                        }
                    }
                }
            }
        }
        assert_eq!(n, [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40]);
    }

    #[test]
    fn seven_card_category_counts_match_combinatorics() {
        // All 133,784,560 hands, using suit masks built incrementally.
        let mut n = [0u64; 9];
        let mut s = [Suits::default(); 8];
        for a in 0..52u8 {
            s[1] = s[0];
            s[1].add(a);
            for b in 0..a {
                s[2] = s[1];
                s[2].add(b);
                for c in 0..b {
                    s[3] = s[2];
                    s[3].add(c);
                    for d in 0..c {
                        s[4] = s[3];
                        s[4].add(d);
                        for e in 0..d {
                            s[5] = s[4];
                            s[5].add(e);
                            for f in 0..e {
                                s[6] = s[5];
                                s[6].add(f);
                                for g in 0..f {
                                    s[7] = s[6];
                                    s[7].add(g);
                                    n[category(eval_suits(&s[7])) as usize] += 1;
                                }
                            }
                        }
                    }
                }
            }
        }
        assert_eq!(
            n,
            [23294460, 58627800, 31433400, 6461620, 6180020, 4047644, 3473184, 224848, 41584]
        );
    }

    #[test]
    fn ordering_agrees_with_the_oracle_on_random_seven_card_hands() {
        let mut rng = crate::rng::Rng::new(7);
        let mut deck: Vec<Card> = (0..52).collect();
        let best = |cards: &[Card]| {
            let mut best = vec![];
            for i in 0..7 {
                for j in 0..i {
                    let five: Vec<Card> =
                        (0..7).filter(|&k| k != i && k != j).map(|k| cards[k]).collect();
                    let v = oracle5(&five);
                    if v > best {
                        best = v;
                    }
                }
            }
            best
        };
        for _ in 0..30_000 {
            rng.shuffle(&mut deck);
            // Shared board so that ties and near-ties are common.
            let x: Vec<Card> = deck[0..5].iter().chain(&deck[5..7]).copied().collect();
            let y: Vec<Card> = deck[0..5].iter().chain(&deck[7..9]).copied().collect();
            assert_eq!(eval_cards(&x).cmp(&eval_cards(&y)), best(&x).cmp(&best(&y)), "{x:?} {y:?}");
        }
    }

    #[test]
    fn spot_checks() {
        assert!(ev("As2s3s4s5s") > ev("AcAdAhAsKs"));
        assert!(ev("6s2s3s4s5s") > ev("As2s3s4s5s"));
        assert!(ev("Ah2d3c4s5h9d9c") > ev("AhAdAcKsQh9d8c"));
        assert_eq!(ev("AhKdQcJsTh2d3c"), ev("AcKcQdJhTs2s4s"));
        assert_eq!(category(ev("AhAdAcKsKhKd2c")), FULL_HOUSE);
        assert!(ev("AhAdAcKsKhKd2c") > ev("KhKdKcAsAh2d3c"));
        assert!(ev("AhAdKcKsQhQd2c") > ev("AhAdKcKsJhJd2c"));
    }
}
