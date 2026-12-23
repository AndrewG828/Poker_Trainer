//! Bots: a session, playing styles, and a memory of how people play.

use crate::cards::{Card, NUM_COMBOS};
use crate::charts::Library;
use crate::session::{Limits, Policy, Session, Shifts, Source};
use crate::street::restrict;
use crate::style::{styled, Moment, Style};
use crate::tracker::{Key, Tracker};
use crate::tree::{Action, Kind};

#[derive(Clone, Copy, Debug)]
pub struct Player {
    /// Who this is, for the memory.
    pub id: u64,
    /// None for the human.
    pub style: Option<Style>,
}

pub struct Decision {
    pub action: Action,
    pub mix: Vec<(Action, f32)>,
    pub source: Source,
    /// Habit that moved this decision the most, and by how much (0 to 1).
    pub lean: Option<(Key, f32)>,
}

pub struct Brain {
    pub lib: Library,
    pub memory: Tracker,
    pub session: Option<Session>,
    pub players: Vec<Player>,
    /// How strongly adaptive bots use what they know, 0 to 1.
    pub strength: f32,
    pub limits: Limits,
    /// Whether what happens now is remembered. Off while a hand is played again.
    pub watching: bool,
    /// Adaptive players know how everybody with a style plays, as if they had
    /// watched them for years. For the coach: what earns most against them?
    pub open_book: bool,
    /// Player who raised first before the flop.
    opener: Option<usize>,
}

/// Actions rarer than this are noise of an unfinished solve.
const CLEAN: f32 = 0.035;

/// How often a bot takes each action with this hand.
pub fn mix(p: &Policy, combo: usize) -> Vec<f32> {
    let mut mix: Vec<f32> = (0..p.actions.len()).map(|i| p.freq[i * NUM_COMBOS + combo]).collect();
    if mix.iter().all(|&x| x <= 0.0) {
        // A hand the solver has no row for: take the cheapest way out.
        mix[0] = 1.0;
    }
    mix.iter_mut().filter(|x| **x < CLEAN).for_each(|x| *x = 0.0);
    let sum: f32 = mix.iter().sum();
    mix.iter_mut().for_each(|x| *x /= sum);
    mix
}

impl Default for Brain {
    fn default() -> Self {
        Brain::new(Limits::play())
    }
}

impl Brain {
    pub fn new(limits: Limits) -> Brain {
        Brain { lib: Library::default(), memory: Tracker::default(), session: None, players: vec![], strength: 1.0, limits, watching: true, open_book: false, opener: None }
    }

    /// Whether what this player does is worth remembering.
    fn has_habits(p: &Player) -> bool {
        p.style.is_none_or(|s| s.is_human_like())
    }

    pub fn new_hand(&mut self, stacks: &[i32], sb: i32, bb: i32, chip: i32, players: Vec<Player>, seed: u64) {
        assert_eq!(stacks.len(), players.len());
        for p in players.iter().filter(|p| self.watching && Brain::has_habits(p)) {
            self.memory.new_hand(p.id);
        }
        self.players = players;
        self.opener = None;
        self.session = Some(Session::new(stacks, sb, bb, chip, self.limits.clone(), seed));
        self.refresh_shifts();
    }

    fn refresh_shifts(&mut self) {
        let adapts = self.players.iter().enumerate().filter(|(_, p)| p.style == Some(Style::Adaptive)).fold(0, |b, (i, _)| b | 1 << i);
        let Some(s) = self.session.as_mut() else { return };
        if self.open_book {
            return s.set_styles(self.players.iter().map(|p| p.style.filter(|s| s.is_human_like())).collect(), adapts);
        }
        let shift = |p: &Player| if adapts != 0 && Brain::has_habits(p) { self.memory.shifts(p.id, self.strength) } else { Shifts::default() };
        s.set_shifts(self.players.iter().map(shift).collect(), adapts);
    }

    /// Applies the action of the player to act and remembers it.
    pub fn act(&mut self, a: Action) {
        let s = self.session.as_mut().expect("a hand is running");
        let seat = s.to_act().expect("somebody is to act");
        let p = self.players[seat];
        if self.watching && Brain::has_habits(&p) {
            let first = s.betting.ever & (1 << seat) == 0;
            let raises = s.line.raises;
            let facing = s.betting.to_call(seat) > 0;
            let (fold, up) = (a.kind == Kind::Fold, a.kind.aggressive());
            let street = s.street;
            let wanted = if street > 0 {
                true
            } else {
                facing && ((first && raises <= 1) || (raises == 2 && self.opener == Some(seat)))
            };
            if wanted {
                let e = s.expected_kinds(&self.lib);
                let raise = e[Kind::Raise as usize] + e[Kind::Bet as usize];
                let m = &mut self.memory;
                if street == 0 {
                    if raises <= 1 {
                        m.observe(p.id, Key::Enter, !fold, 1.0 - e[0]);
                        m.observe(p.id, if raises == 0 { Key::Raise } else { Key::Threebet }, up, raise);
                    } else {
                        m.observe(p.id, Key::FoldToThreebet, fold, e[0]);
                    }
                } else {
                    let keys = [
                        [Key::FlopBet, Key::FlopFold, Key::FlopRaise],
                        [Key::TurnBet, Key::TurnFold, Key::TurnRaise],
                        [Key::RiverBet, Key::RiverFold, Key::RiverRaise],
                    ][street - 1];
                    if facing {
                        m.observe(p.id, keys[1], fold, e[0]);
                        m.observe(p.id, keys[2], up, raise);
                    } else {
                        m.observe(p.id, keys[0], up, raise);
                    }
                }
            }
        }
        if s.street == 0 && a.kind.aggressive() && self.opener.is_none() {
            self.opener = Some(seat);
        }
        s.act(a, &self.lib);
    }

    pub fn deal(&mut self, cards: &[Card]) {
        self.refresh_shifts();
        self.session.as_mut().expect("a hand is running").deal(cards);
    }

    /// True when the strategy for the player to act needs no more work.
    pub fn ready(&mut self) -> bool {
        match self.session.as_mut() {
            Some(s) => s.locate(&self.lib, None),
            None => true,
        }
    }

    /// The bot to act looks at its cards. Call before asking `ready` whether
    /// more work is needed: some hands were not expected here.
    pub fn look(&mut self, combo: usize) {
        if let Some(s) = self.session.as_mut() {
            s.include(combo);
        }
    }

    pub fn run(&mut self, iterations: u32, progress: f32) {
        if let Some(s) = self.session.as_mut() {
            s.run(iterations, progress);
        }
    }

    /// Strategy of the bot to act, for every hand it could hold.
    pub fn policy(&mut self) -> Option<Policy> {
        let s = self.session.as_mut()?;
        let seat = s.to_act()?;
        let style = self.players[seat].style.unwrap_or(Style::Gto);
        let base = s.policy(&self.lib, true, style.is_human_like())?;
        match style {
            Style::Gto => Some(base),
            Style::Adaptive => {
                if !s.is_exploiting() {
                    return Some(base);
                }
                let mut p = s.policy(&self.lib, false, false)?;
                if s.street > 0 && !self.open_book {
                    p.freq = restrict(&p.freq, &base.freq, 0.05, p.actions.len());
                }
                Some(p)
            }
            _ => {
                let at = Moment { street: s.street, raises: s.line.raises as usize, pot: s.pot(), bb: s.bb };
                Some(styled(base, style, at, s.betting.call_to(seat)))
            }
        }
    }

    /// Decides for the bot to act, which holds `combo`. `dice` is a random
    /// number in 0..1.
    pub fn decide(&mut self, combo: usize, dice: f32) -> Option<Decision> {
        let p = self.policy()?;
        let mix = mix(&p, combo);
        let mut left = dice.clamp(0.0, 0.999_999);
        let mut pick = mix.iter().rposition(|&x| x > 0.0).unwrap();
        for (i, &x) in mix.iter().enumerate() {
            if x > 0.0 && left < x {
                pick = i;
                break;
            }
            left -= x;
        }
        let s = self.session.as_ref().unwrap();
        let lean = (self.players[p.seat].style == Some(Style::Adaptive) && s.is_exploiting()).then(|| self.main_habit(p.seat)).flatten();
        Some(Decision {
            action: p.actions[pick],
            mix: p.actions.iter().copied().zip(mix).filter(|x| x.1 > 0.0).collect(),
            source: p.source,
            lean,
        })
    }

    /// The habit of an opponent that matters most for this decision: against a
    /// bet how often they bet, otherwise how they answer one.
    fn main_habit(&self, me: usize) -> Option<(Key, f32)> {
        let s = self.session.as_ref()?;
        let raises = s.line.raises;
        let facing = if s.street == 0 { raises > 0 } else { s.betting.to_call(me) > 0 };
        let keys: &[Key] = match (s.street, facing) {
            (0, false) => &[Key::Enter, Key::Threebet],
            (0, true) if raises == 1 => &[Key::Raise, Key::FoldToThreebet],
            (0, true) => &[Key::Threebet],
            (1, false) => &[Key::FlopFold, Key::FlopRaise],
            (1, true) => &[Key::FlopBet, Key::FlopRaise],
            (2, false) => &[Key::TurnFold, Key::TurnRaise],
            (2, true) => &[Key::TurnBet, Key::TurnRaise],
            (_, false) => &[Key::RiverFold, Key::RiverRaise],
            (_, true) => &[Key::RiverBet, Key::RiverRaise],
        };
        let mut best: Option<(Key, f32)> = None;
        for i in (0..self.players.len()).filter(|&i| i != me && s.betting.is_live(i) && Brain::has_habits(&self.players[i])) {
            let Some(r) = self.memory.get(self.players[i].id) else { continue };
            for &k in keys {
                let t = r.tendency(k as usize);
                let x = (t.shift.abs() / 0.25 * t.trust * self.strength).min(1.0);
                if x > 0.05 && best.is_none_or(|b| x > b.1) {
                    best = Some((k, x));
                }
            }
        }
        best
    }
}
