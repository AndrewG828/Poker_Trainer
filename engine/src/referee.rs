//! Takes the luck out of a hand, to measure how well the bots play. Not part of
//! the browser build.
//!
//! A hand counts as what it brings on average with all the cards the players
//! could have held after this betting: we know how the bots play every hand. What
//! the board and the choice between several good actions have given to a player
//! or taken away is left out as well. All of this is zero on average, so the
//! results stay what they are, only the noise goes.

use crate::arena::settle;
use crate::brain::mix;
use crate::cards::{cards_mask, combo_mask, Card, COMBOS, NUM_COMBOS};
use crate::eval::eval_cards;
use crate::rng::Rng;
use crate::session::Policy;
use crate::tree::{Action, Betting};

/// So many ways to deal the hidden cards are looked at.
const DEALS: usize = 1500;

pub struct Referee {
    /// Per seat: how likely the player does all this with each of the 1326 hands.
    reach: Vec<Vec<f32>>,
    /// Chips that luck has given to each player so far.
    luck: Vec<f32>,
    /// Chips each player has given away by not taking the best action, as
    /// balanced play sees it.
    pub given: Vec<f32>,
    dice: Rng,
}

impl Referee {
    pub fn new(players: usize, seed: u64) -> Referee {
        Referee { reach: vec![vec![1.0; NUM_COMBOS]; players], luck: vec![0.0; players], given: vec![0.0; players], dice: Rng::new(seed) }
    }

    /// Hands for all seats that fit what has happened, and each other.
    fn deals(&mut self, board: &[Card]) -> Vec<Vec<usize>> {
        let dead = cards_mask(board);
        let sums: Vec<Vec<f32>> = self
            .reach
            .iter()
            .map(|r| {
                let mut sum = 0.0;
                (0..NUM_COMBOS)
                    .map(|c| {
                        sum += if combo_mask(c) & dead == 0 { r[c] } else { 0.0 };
                        sum
                    })
                    .collect()
            })
            .collect();
        let mut out = Vec::with_capacity(DEALS);
        while out.len() < DEALS {
            let mut gone = dead;
            let mut deal = Vec::with_capacity(sums.len());
            for s in &sums {
                let x = self.dice.f32() * s[NUM_COMBOS - 1];
                let c = s.partition_point(|&y| y <= x).min(NUM_COMBOS - 1);
                if combo_mask(c) & gone != 0 {
                    break;
                }
                gone |= combo_mask(c);
                deal.push(c);
            }
            if deal.len() == sums.len() {
                out.push(deal);
            }
        }
        out
    }

    /// The board, filled up at random with cards that nobody holds.
    fn finish(&mut self, board: &[Card], deal: &[usize]) -> Vec<Card> {
        let mut all = board.to_vec();
        let mut gone = deal.iter().fold(cards_mask(board), |m, &c| m | combo_mask(c));
        while all.len() < 5 {
            let c = self.dice.below(52) as Card;
            if gone & cards_mask(&[c]) == 0 {
                gone |= cards_mask(&[c]);
                all.push(c);
            }
        }
        all
    }

    /// Average share of the pot for each player in `live` (bits) if they showed now.
    fn shares(&mut self, live: u8, board: &[Card]) -> Vec<f32> {
        let players: Vec<usize> = (0..self.luck.len()).filter(|i| live & (1 << i) != 0).collect();
        let mut sum = vec![0f32; self.luck.len()];
        for deal in self.deals(board) {
            let all = self.finish(board, &deal);
            let value = |i: usize| {
                let (a, b) = COMBOS[deal[i]];
                eval_cards(&[&all[..], &[a, b]].concat())
            };
            let values: Vec<u32> = players.iter().map(|&i| value(i)).collect();
            let best = *values.iter().max().unwrap();
            let winners = values.iter().filter(|&&v| v == best).count() as f32;
            players.iter().zip(&values).filter(|x| *x.1 == best).for_each(|x| sum[*x.0] += 1.0 / winners);
        }
        sum.iter().map(|x| x / DEALS as f32).collect()
    }

    /// New cards on the board, with `pot` chips in the middle.
    pub fn dealt(&mut self, live: u8, pot: f32, before: &[Card], after: &[Card]) {
        let [old, new] = [before, after].map(|board| self.shares(live, board));
        (0..self.luck.len()).for_each(|i| self.luck[i] += pot * (new[i] - old[i]));
    }

    /// A player has chosen `taken`. `plan` says how they play every hand, and
    /// `value` what the options are worth to balanced play.
    pub fn decided(&mut self, live: u8, board: &[Card], plan: &Policy, value: &Policy, taken: Action) {
        let seat = plan.seat;
        let mixes: Vec<Vec<f32>> = (0..NUM_COMBOS).map(|c| mix(plan, c)).collect();
        // Players with habits have options that balanced play does not know.
        let value = if plan.ev.is_empty() { value } else { plan };
        let worth = |a: Action, c: usize| value.actions.iter().position(|&x| x == a).map_or(0.0, |i| value.ev[i * NUM_COMBOS + c]);
        let (mut often, mut sum) = (vec![0f32; plan.actions.len()], vec![0f32; plan.actions.len()]);
        for c in self.deals(board).iter().map(|deal| deal[seat]) {
            for (i, &a) in plan.actions.iter().enumerate() {
                often[i] += mixes[c][i];
                sum[i] += mixes[c][i] * worth(a, c);
            }
            self.given[seat] += value.actions.iter().map(|&a| worth(a, c)).fold(f32::MIN, f32::max) / DEALS as f32;
        }
        let at = plan.actions.iter().position(|&a| a == taken).unwrap();
        let usual = sum.iter().sum::<f32>() / DEALS as f32;
        self.given[seat] -= usual;
        let gain = if often[at] > 0.0 { sum[at] / often[at] } else { 0.0 } - usual;
        let others: Vec<usize> = (0..self.luck.len()).filter(|&i| i != seat && live & (1 << i) != 0).collect();
        others.iter().for_each(|&i| self.luck[i] -= gain / others.len() as f32);
        self.luck[seat] += gain;
        self.reach[seat].iter_mut().zip(&mixes).for_each(|(r, m)| *r *= m[at]);
    }

    /// Chips won or lost per seat, without the luck.
    pub fn result(&mut self, b: &Betting, board: &[Card]) -> Vec<f32> {
        let mut back = vec![0f32; self.luck.len()];
        let deals = if b.live_count() > 1 { self.deals(board) } else { vec![vec![0; self.luck.len()]] };
        for deal in &deals {
            let all = self.finish(board, deal);
            let holes: Vec<(Card, Card)> = deal.iter().map(|&c| COMBOS[c]).collect();
            back.iter_mut().zip(settle(b, &holes, &all)).for_each(|(x, y)| *x += y / deals.len() as f32);
        }
        (0..back.len()).map(|i| back[i] - b.put_since_root(i) as f32 - self.luck[i]).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cards::{class_from_name, parse_cards, CLASS_OF};
    use crate::preflop::Spot;
    use crate::session::Source;
    use crate::tree::Kind;

    /// A referee who knows that these players hold these pairs.
    fn knowing(pairs: &[&str]) -> Referee {
        let mut r = Referee::new(pairs.len(), 5);
        for (reach, pair) in r.reach.iter_mut().zip(pairs) {
            let class = class_from_name(pair).unwrap();
            (0..NUM_COMBOS).filter(|&c| CLASS_OF[c] as usize != class).for_each(|c| reach[c] = 0.0);
        }
        r
    }

    #[test]
    fn hidden_cards_fit_the_board_and_each_other() {
        let board = parse_cards("Ah Kd 7c").unwrap();
        let mut r = knowing(&["AA", "AKs", "KK"]);
        for deal in r.deals(&board) {
            let all = deal.iter().fold(cards_mask(&board), |m, &c| m | combo_mask(c));
            assert_eq!(all.count_ones(), 9);
            assert_eq!(deal.iter().map(|&c| CLASS_OF[c] as usize).collect::<Vec<_>>(), ["AA", "AKs", "KK"].map(|x| class_from_name(x).unwrap()));
        }
    }

    #[test]
    fn an_all_in_counts_as_its_average() {
        let mut b = Spot::new_hand(&[10_000, 10_000], 50, 100, 10).betting;
        b.apply(1, Action::new(Kind::Raise, 10_000));
        b.apply(0, Action::new(Kind::Call, 10_000));
        let net = knowing(&["KK", "AA"]).result(&b, &[]);
        // Aces win 81.9 percent of the time.
        assert!((net[1] - 6_390.0).abs() < 600.0, "{net:?}");
        assert!((net[0] + net[1]).abs() < 1.0);
    }

    #[test]
    fn a_lucky_board_and_a_lucky_choice_do_not_count() {
        let flop = parse_cards("Kh 7d 2c").unwrap();
        let mut r = knowing(&["KK", "AA"]);
        r.dealt(3, 1000.0, &[], &flop);
        assert!((r.luck[0] - 730.0).abs() < 60.0, "{:?}", r.luck);
        // Half the time each, worth 0 and 300: having bet is 150 better than usual.
        let actions = vec![Action::new(Kind::Check, 0), Action::new(Kind::Bet, 500)];
        let plan = Policy { seat: 1, actions, freq: vec![0.5; 2 * NUM_COMBOS], ev: [[0.0; NUM_COMBOS], [300.0; NUM_COMBOS]].concat(), source: Source::Solver };
        let before = r.luck.clone();
        r.decided(3, &flop, &plan, &plan, plan.actions[1]);
        assert!((r.luck[1] - before[1] - 150.0).abs() < 1.0 && (r.luck[0] - before[0] + 150.0).abs() < 1.0);
        assert!((r.given[1] - 150.0).abs() < 1.0);
    }
}
