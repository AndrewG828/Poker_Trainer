//! Showdown orderings. For a set of candidate hands and a complete board the
//! solver needs the hands sorted by strength; everything else about a showdown
//! is then two linear passes (see `showdown.rs`).

use crate::cards::{card_bit, cards_mask, combo_index, Card, NUM_COMBOS};
use crate::eval::{eval_suits, Suits};

/// Hands that are possible on one complete board, weakest first.
pub struct RiverOrder {
    /// Index into the root hand list.
    pub idx: Vec<u16>,
    pub c1: Vec<u8>,
    pub c2: Vec<u8>,
    /// Exclusive end of each group of equal hands.
    pub groups: Vec<u16>,
}

impl RiverOrder {
    pub fn new(hands: &[(Card, Card)], board: &[Card]) -> RiverOrder {
        debug_assert_eq!(board.len(), 5);
        let base = Suits::from_cards(board);
        let dead = cards_mask(board);
        let mut keyed: Vec<u64> = Vec::with_capacity(hands.len());
        for (i, &(a, b)) in hands.iter().enumerate() {
            if (card_bit(a) | card_bit(b)) & dead == 0 {
                keyed.push(((eval_suits(&base.with2(a, b)) as u64) << 16) | i as u64);
            }
        }
        keyed.sort_unstable();
        let n = keyed.len();
        let mut o = RiverOrder {
            idx: Vec::with_capacity(n),
            c1: Vec::with_capacity(n),
            c2: Vec::with_capacity(n),
            groups: Vec::with_capacity(n / 2),
        };
        for (k, &key) in keyed.iter().enumerate() {
            let i = (key & 0xffff) as usize;
            o.idx.push(i as u16);
            o.c1.push(hands[i].0);
            o.c2.push(hands[i].1);
            if k + 1 == n || keyed[k + 1] >> 16 != key >> 16 {
                o.groups.push(k as u16 + 1);
            }
        }
        o
    }

    pub fn len(&self) -> usize {
        self.idx.len()
    }
    pub fn is_empty(&self) -> bool {
        self.idx.is_empty()
    }
}

/// Lazily built orderings for every way to complete a flop, turn or river board.
pub struct RunoutCache {
    pub board: Vec<Card>,
    pub hands: Vec<(Card, Card)>,
    /// Flop: indexed by the unordered pair of extra cards. Turn: by the river
    /// card. River: one entry.
    slots: Vec<Option<Box<RiverOrder>>>,
}

impl RunoutCache {
    pub fn new(board: &[Card], hands: &[(Card, Card)]) -> RunoutCache {
        let n = match board.len() {
            3 => NUM_COMBOS,
            4 => 52,
            5 => 1,
            _ => panic!("board must have 3 to 5 cards"),
        };
        RunoutCache { board: board.to_vec(), hands: hands.to_vec(), slots: (0..n).map(|_| None).collect() }
    }

    fn slot(&self, extra: &[Card]) -> usize {
        match extra.len() {
            0 => 0,
            1 => extra[0] as usize,
            _ => combo_index(extra[0], extra[1]),
        }
    }

    pub fn has(&self, extra: &[Card]) -> bool {
        self.slots[self.slot(extra)].is_some()
    }

    pub fn get(&mut self, extra: &[Card]) -> &RiverOrder {
        debug_assert_eq!(self.board.len() + extra.len(), 5);
        let s = self.slot(extra);
        if self.slots[s].is_none() {
            let mut b = self.board.clone();
            b.extend_from_slice(extra);
            self.slots[s] = Some(Box::new(RiverOrder::new(&self.hands, &b)));
        }
        self.slots[s].as_ref().unwrap()
    }

    /// Cards that may still fall.
    pub fn deck(&self) -> Vec<Card> {
        let dead = cards_mask(&self.board);
        (0..52u8).filter(|&c| card_bit(c) & dead == 0).collect()
    }
}
