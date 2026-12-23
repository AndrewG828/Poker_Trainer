//! Plays whole hands between bots: to measure how strong they are and how they
//! come across, and to shake out mistakes. Not part of the browser build.

use crate::brain::{Brain, Player};
use crate::cards::{combo_index, Card};
use crate::eval::eval_cards;
use crate::referee::Referee;
use crate::rng::Rng;
use crate::style::Style;
use crate::tree::{side_pots, Action, Betting, Kind};

/// One action and the situation it was made in.
#[derive(Clone, Copy, Debug)]
pub struct Move {
    pub seat: usize,
    pub street: usize,
    pub action: Action,
    /// Chips in the middle and chips needed to call, before the action.
    pub pot: i32,
    pub to_call: i32,
    /// Raises on this street before the action.
    pub raises: u8,
    pub can_raise: bool,
}

pub struct Hand {
    pub moves: Vec<Move>,
    /// Chips won or lost per seat. When everybody is all-in early, the average
    /// over the boards still possible.
    pub net: Vec<f32>,
    /// Players in the hand when the flop came (bits), and at showdown.
    pub saw_flop: u8,
    pub showdown: u8,
    /// Share of the pot each player took at showdown.
    pub share: Vec<f32>,
    /// The same as `net` on average, but with hardly any luck in it.
    pub fair: Vec<f32>,
    /// Chips given away by not taking the best action, as balanced play sees it.
    pub given: Vec<f32>,
}

/// What everybody gets back when the hand ends on this board.
pub fn settle(b: &Betting, holes: &[(Card, Card)], board: &[Card]) -> Vec<f32> {
    let n = b.n;
    let total: Vec<i32> = (0..n).map(|i| b.put_since_root(i)).collect();
    let live = (0..n).filter(|&i| b.is_live(i)).fold(0u8, |m, i| m | 1 << i);
    let value: Vec<u32> = (0..n)
        .map(|i| {
            if live & (1 << i) == 0 || board.len() < 5 {
                return 0;
            }
            let mut c = board.to_vec();
            c.extend([holes[i].0, holes[i].1]);
            eval_cards(&c)
        })
        .collect();
    let mut back = vec![0f32; n];
    for l in side_pots(&total, live, &[]) {
        let best = (0..n).filter(|&i| l.eligible & (1 << i) != 0).map(|i| value[i]).max().unwrap();
        let win: Vec<usize> = (0..n).filter(|&i| l.eligible & (1 << i) != 0 && value[i] == best).collect();
        win.iter().for_each(|&i| back[i] += l.amount / win.len() as f32);
    }
    back
}

/// Splits the work for one decision into slices, as the browser does.
pub fn think(brain: &mut Brain, combo: usize) {
    brain.look(combo);
    while !brain.ready() {
        let s = brain.session.as_ref().unwrap();
        let left = s.enough(1.0) - s.iterations();
        brain.run((s.enough(1.0) / 5).clamp(1, left), s.done());
    }
}

/// Which of two brains plays for this player.
fn head(p: &Player) -> usize {
    (p.style == Some(Style::Adaptive)) as usize
}

/// Plays one hand. `deck` holds two cards per seat, then the board. `luck`
/// stands for everything else that is left to chance: with the same number,
/// players who think alike do the same in the same situation.
///
/// Bots that answer habits think with the second brain, all others with the
/// first. If they shared one, those with habits would know the plan against them.
pub fn play_hand(brains: &mut [Brain; 2], stacks: &[i32], blinds: (i32, i32), chip: i32, players: &[Player], deck: &[Card], luck: u64) -> Hand {
    let n = stacks.len();
    let holes: Vec<(Card, Card)> = (0..n).map(|i| (deck[2 * i], deck[2 * i + 1])).collect();
    let runout = &deck[2 * n..2 * n + 5];
    let dice = |number: usize| Rng::new(luck.wrapping_mul(0x9E37_79B9_7F4A_7C15).wrapping_add(number as u64));
    let needed: Vec<usize> = (0..2).filter(|&k| players.iter().any(|p| head(p) == k)).collect();
    for &k in &needed {
        let known = |p: &Player| if k == 0 && head(p) == 1 { Player { style: Some(Style::Gto), ..*p } } else { *p };
        brains[k].new_hand(stacks, blinds.0, blinds.1, chip, players.iter().map(known).collect(), luck);
        brains[k].session.as_mut().unwrap().keep_all();
    }
    let mut referee = Referee::new(n, luck);
    let mut turns = vec![0usize; n];
    let mut moves = vec![];
    let mut saw_flop = 0u8;
    let live = |b: &Betting| (0..n).filter(|&i| b.is_live(i)).fold(0u8, |m, i| m | 1 << i);
    loop {
        let s = brains[needed[0]].session.as_ref().unwrap();
        if s.betting.live_count() < 2 {
            break;
        }
        let Some(seat) = s.to_act() else {
            // Nobody is left to act on this street.
            let all_in = s.betting.active_count() < 2;
            if s.street == 0 {
                saw_flop = live(&s.betting);
            }
            if s.street == 3 || all_in {
                break;
            }
            let (from, to) = [(0, 3), (3, 4), (4, 5)][s.street];
            referee.dealt(live(&s.betting), s.pot() as f32, &runout[..from], &runout[..to]);
            needed.iter().for_each(|&k| brains[k].deal(&runout[from..to]));
            continue;
        };
        let combo = combo_index(holes[seat].0, holes[seat].1);
        // What an action means has to be known to everybody.
        needed.iter().for_each(|&k| think(&mut brains[k], combo));
        turns[seat] += 1;
        let brain = &mut brains[head(&players[seat])];
        let d = brain.decide(combo, dice(turns[seat] * n + seat).f32()).expect("a bot always finds something to do");
        let plan = brain.policy().unwrap();
        let s = brain.session.as_mut().unwrap();
        let value = s.policy(&brain.lib, true, true).unwrap();
        referee.decided(live(&s.betting), &s.board, &plan, &value, d.action);
        let b = &s.betting;
        moves.push(Move {
            seat,
            street: s.street,
            action: d.action,
            pot: s.pot(),
            to_call: b.to_call(seat),
            raises: b.raises,
            can_raise: b.can_raise(seat),
        });
        needed.iter().for_each(|&k| brains[k].act(d.action));
    }
    let brain = &brains[needed[0]];
    let s = brain.session.as_ref().unwrap();
    let b = &s.betting;
    let end = live(b);
    let showdown = if end.count_ones() > 1 { end } else { 0 };
    let mut back = vec![0f32; n];
    if showdown != 0 && s.board.len() < 5 {
        // All in: average over many ways to finish the board.
        const RUNS: usize = 400;
        let gone: Vec<Card> = holes.iter().flat_map(|h| [h.0, h.1]).chain(s.board.iter().copied()).collect();
        let mut rest: Vec<Card> = (0..52).filter(|c| !gone.contains(c)).collect();
        let mut dice = dice(0);
        for _ in 0..RUNS {
            let mut board = s.board.clone();
            let need = 5 - board.len();
            for k in 0..need {
                let j = k + dice.below((rest.len() - k) as u32) as usize;
                rest.swap(k, j);
                board.push(rest[k]);
            }
            for (x, y) in back.iter_mut().zip(settle(b, &holes, &board)) {
                *x += y / RUNS as f32;
            }
        }
    } else {
        back = settle(b, &holes, runout);
    }
    let pot: f32 = back.iter().sum();
    Hand {
        moves,
        net: (0..n).map(|i| back[i] - b.put_since_root(i) as f32).collect(),
        saw_flop,
        showdown,
        share: back.iter().map(|x| x / pot).collect(),
        fair: referee.result(b, &s.board),
        given: referee.given,
    }
}

/// How a player comes across: the numbers poker players know from trackers.
#[derive(Clone, Copy, Debug, Default)]
pub struct Stats {
    pub hands: u32,
    pub net: f64,
    pub net2: f64,
    /// See `Hand`.
    pub fair: f64,
    pub given: f64,
    pub vpip: u32,
    pub pfr: u32,
    /// (times done, chances)
    pub threebet: (u32, u32),
    pub fold_to_threebet: (u32, u32),
    pub cbet: (u32, u32),
    pub fold_to_cbet: (u32, u32),
    pub steal_fold: (u32, u32),
    pub aggressive: u32,
    pub calls: u32,
    pub folds: u32,
    pub saw_flop: u32,
    pub showdowns: u32,
    pub won: f64,
}

impl Stats {
    /// Adds what `seat` did in a hand. `bb` converts chips to big blinds.
    pub fn add(&mut self, h: &Hand, seat: usize, bb: i32, n: usize) {
        self.hands += 1;
        let x = h.net[seat] as f64 / bb as f64;
        self.net += x;
        self.net2 += x * x;
        self.fair += h.fair[seat] as f64 / bb as f64;
        self.given += h.given[seat] as f64 / bb as f64;
        let pre: Vec<&Move> = h.moves.iter().filter(|m| m.street == 0).collect();
        let mine: Vec<&&Move> = pre.iter().filter(|m| m.seat == seat).collect();
        self.vpip += mine.iter().any(|m| m.action.kind == Kind::Call || m.action.kind.aggressive()) as u32;
        self.pfr += mine.iter().any(|m| m.action.kind.aggressive()) as u32;
        let count = |c: &mut (u32, u32), hit: bool| {
            c.0 += hit as u32;
            c.1 += 1;
        };
        let raisers: Vec<usize> = pre.iter().filter(|m| m.action.kind.aggressive()).map(|m| m.seat).collect();
        let mut raises = 0;
        let mut callers = 0;
        for m in &pre {
            if m.seat == seat {
                if raises == 1 && m.can_raise && raisers.first() != Some(&seat) {
                    count(&mut self.threebet, m.action.kind.aggressive());
                }
                if raises == 2 && raisers.first() == Some(&seat) {
                    count(&mut self.fold_to_threebet, m.action.kind == Kind::Fold);
                }
                let big = if n == 2 { 0 } else { 1 };
                let late = |r: usize| if n == 2 { r == 1 } else { r == 0 || r + 2 >= n };
                if raises == 1 && callers == 0 && seat == big && late(raisers[0]) {
                    count(&mut self.steal_fold, m.action.kind == Kind::Fold);
                }
            }
            raises += m.action.kind.aggressive() as u32;
            callers += (m.action.kind == Kind::Call) as u32;
        }
        if h.saw_flop & (1 << seat) == 0 {
            return;
        }
        self.saw_flop += 1;
        if h.showdown & (1 << seat) != 0 {
            self.showdowns += 1;
            self.won += h.share[seat] as f64;
        }
        let last = raisers.last().copied();
        let mut bet_by = None;
        let mut answered = false;
        for m in h.moves.iter().filter(|m| m.street > 0) {
            if m.seat == seat {
                match m.action.kind {
                    Kind::Bet | Kind::Raise => self.aggressive += 1,
                    Kind::Call => self.calls += 1,
                    Kind::Fold => self.folds += 1,
                    _ => {}
                }
            }
            if m.street == 1 {
                if m.seat == seat && last == Some(seat) && bet_by.is_none() && m.to_call == 0 {
                    count(&mut self.cbet, m.action.kind.aggressive());
                }
                if m.seat == seat && last.is_some() && last != Some(seat) && bet_by == last && m.raises == 1 && !answered {
                    answered = true;
                    count(&mut self.fold_to_cbet, m.action.kind == Kind::Fold);
                }
                if m.action.kind.aggressive() && bet_by.is_none() {
                    bet_by = Some(m.seat);
                }
            }
        }
    }

    pub fn merge(&mut self, o: &Stats) {
        let two = |a: &mut (u32, u32), b: (u32, u32)| {
            a.0 += b.0;
            a.1 += b.1;
        };
        self.hands += o.hands;
        self.net += o.net;
        self.net2 += o.net2;
        self.fair += o.fair;
        self.given += o.given;
        self.vpip += o.vpip;
        self.pfr += o.pfr;
        two(&mut self.threebet, o.threebet);
        two(&mut self.fold_to_threebet, o.fold_to_threebet);
        two(&mut self.cbet, o.cbet);
        two(&mut self.fold_to_cbet, o.fold_to_cbet);
        two(&mut self.steal_fold, o.steal_fold);
        self.aggressive += o.aggressive;
        self.calls += o.calls;
        self.folds += o.folds;
        self.saw_flop += o.saw_flop;
        self.showdowns += o.showdowns;
        self.won += o.won;
    }

    pub fn line(&self) -> String {
        let h = self.hands.max(1) as f64;
        let mean = self.net / h;
        let se = ((self.net2 / h - mean * mean).max(0.0) / h).sqrt();
        let p = |a: u32, b: u32| if b == 0 { "  –".into() } else { format!("{:3.0}", 100.0 * a as f64 / b as f64) };
        let q = |x: (u32, u32)| p(x.0, x.1);
        format!(
            "{:7} hands {:+7.1} ±{:4.1} bb/100, without luck {:+6.1}, gives away {:4.1} | VPIP {:4.1} PFR {:4.1} 3B {} F3B {} BBfold {} | cbet {} Fcbet {} AF {:3.1} AFq {} WTSD {} W$SD {}",
            self.hands,
            100.0 * mean,
            100.0 * se,
            100.0 * self.fair / h,
            100.0 * self.given / h,
            100.0 * self.vpip as f64 / h,
            100.0 * self.pfr as f64 / h,
            q(self.threebet),
            q(self.fold_to_threebet),
            q(self.steal_fold),
            q(self.cbet),
            q(self.fold_to_cbet),
            self.aggressive as f64 / self.calls.max(1) as f64,
            p(self.aggressive, self.aggressive + self.calls + self.folds),
            p(self.showdowns, self.saw_flop),
            if self.showdowns == 0 { "  –".into() } else { format!("{:3.0}", 100.0 * self.won / self.showdowns as f64) },
        )
    }
}

/// A shuffled deck.
pub fn deck(rng: &mut Rng) -> Vec<Card> {
    let mut d: Vec<Card> = (0..52).collect();
    rng.shuffle(&mut d);
    d
}

/// Cards for `n` seats after everybody has moved `by` places: what seat i held
/// is now in front of the player who sat there.
pub fn rotate<T: Clone>(v: &[T], by: usize) -> Vec<T> {
    let n = v.len();
    (0..n).map(|i| v[(i + by) % n].clone()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cards::parse_cards;
    use crate::preflop::Spot;

    #[test]
    fn pots_are_paid_correctly() {
        // Three players all in for 1000, 3000 and 5000; the short stack wins.
        let spot = Spot::new_hand(&[1000, 3000, 5000], 50, 100, 10);
        let mut b = spot.betting.clone();
        b.apply(2, Action::new(Kind::Raise, 5000));
        b.apply(0, Action::new(Kind::Call, 1000));
        b.apply(1, Action::new(Kind::Call, 3000));
        let c = |s: &str| { let v = parse_cards(s).unwrap(); (v[0], v[1]) };
        let board = parse_cards("2c 7d 9h Js 3c").unwrap();
        let back = settle(&b, &[c("Ah Ad"), c("Kh Kd"), c("Qh Qd")], &board);
        // Main pot 3000, side pot 4000, and 2000 nobody could match.
        assert_eq!(back, vec![3000.0, 4000.0, 2000.0]);
    }
}
