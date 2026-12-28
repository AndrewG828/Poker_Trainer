//! Playing styles: what makes the recreational opponents recognisable.
//!
//! A style is balanced play plus habits (see `tilt`). The numbers are tuned with
//! `bin/selfplay` so that each style lands near published statistics for that
//! kind of player.

use crate::session::Policy;
use crate::tilt::{Lean, Tilt};
use crate::tree::{Action, Kind};
use crate::cards::CLASS_OF;
use crate::equity169::{tables, N};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum Style {
    /// Balanced play, never adapts.
    Gto = 0,
    /// Balanced play that answers habits it has seen.
    Adaptive = 1,
    Tag = 2,
    Lag = 3,
    Nit = 4,
    Station = 5,
    Maniac = 6,
}

impl Style {
    pub fn from_u8(x: u8) -> Style {
        match x {
            1 => Style::Adaptive,
            2 => Style::Tag,
            3 => Style::Lag,
            4 => Style::Nit,
            5 => Style::Station,
            6 => Style::Maniac,
            _ => Style::Gto,
        }
    }
    /// Has habits worth remembering.
    pub fn is_human_like(self) -> bool {
        !matches!(self, Style::Gto | Style::Adaptive)
    }
}

/// Bonuses are what the player acts as if they received: in big blinds before
/// the flop, in pots after it. Order: fold, check, call, bet, raise.
#[derive(Clone, Copy, Debug)]
pub struct Habits {
    /// Nobody has raised yet.
    pub open: Lean,
    /// Facing one raise.
    pub versus: Lean,
    /// Facing more than one raise.
    pub deep: Lean,
    pub call_once_in: f32,
    /// How much this player likes to just call the big blind (None: never).
    pub limp: Option<f32>,
    /// Flop, turn, river (index 0 unused).
    pub post: [Lean; 4],
    /// Bonus for large bets over small ones, in pots per pot-sized step.
    pub big: f32,
}

pub fn habits(style: Style) -> Option<Habits> {
    let z = [0.0; 5];
    Some(match style {
        Style::Gto | Style::Adaptive => return None,
        Style::Tag => Habits {
            open: [0.10, 0.0, 0.0, 0.0, 0.0],
            versus: [0.20, 0.0, 0.0, 0.0, -0.14],
            deep: [0.14, 0.0, 0.0, 0.0, -0.60],
            call_once_in: 0.0,
            limp: None,
            post: [z, [0.03, 0.0, 0.0, 0.03, 0.01], [0.03, 0.0, 0.0, 0.0, -0.01], [0.03, 0.0, 0.0, -0.02, -0.03]],
            big: 0.03,
        },
        Style::Lag => Habits {
            open: [-0.22, 0.0, 0.0, 0.0, 0.10],
            versus: [-0.15, 0.0, 0.05, 0.0, 0.05],
            deep: [-0.15, 0.0, 0.10, 0.0, -0.45],
            call_once_in: 0.0,
            limp: None,
            post: [z, [-0.01, 0.0, 0.0, 0.04, 0.03], [-0.02, 0.0, 0.0, 0.04, 0.03], [-0.02, 0.0, 0.0, 0.04, 0.02]],
            big: 0.03,
        },
        Style::Nit => Habits {
            open: [0.55, 0.0, 0.0, 0.0, 0.0],
            versus: [0.90, 0.0, 0.0, 0.0, -0.30],
            deep: [1.00, 0.0, 0.0, 0.0, -0.40],
            call_once_in: 0.0,
            limp: None,
            post: [z, [0.06, 0.02, 0.0, 0.0, -0.03], [0.07, 0.03, 0.0, -0.02, -0.05], [0.08, 0.04, 0.0, -0.05, -0.08]],
            big: 0.0,
        },
        Style::Station => Habits {
            open: [-0.40, 0.0, 0.0, 0.0, -0.40],
            versus: [0.0, 0.0, 0.90, 0.0, -0.30],
            deep: [0.0, 0.0, 0.90, 0.0, -0.60],
            call_once_in: 1.4,
            limp: Some(0.30),
            post: [z, [0.0, 0.03, 0.12, -0.04, -0.09], [0.0, 0.03, 0.12, -0.05, -0.10], [0.0, 0.04, 0.12, -0.06, -0.11]],
            big: -0.05,
        },
        Style::Maniac => Habits {
            open: [-0.55, 0.0, 0.0, 0.0, 0.20],
            versus: [-0.60, 0.0, 0.15, 0.0, 0.10],
            deep: [-0.80, 0.0, 0.40, 0.0, -0.10],
            call_once_in: 0.0,
            limp: Some(-0.20),
            post: [z, [-0.07, -0.02, 0.03, 0.08, 0.07], [-0.08, -0.02, 0.03, 0.08, 0.07], [-0.08, -0.02, 0.03, 0.08, 0.06]],
            big: 0.06,
        },
    })
}

/// Chances to win at showdown that `edges` is about.
const STRENGTHS: [f32; 5] = [0.3, 0.45, 0.6, 0.72, 0.85];

/// What hands of these strengths win more after the flop from somebody whose
/// style is known than from a good player with the same range: in pots, with 20
/// times the pot behind. Only maniacs give away a lot. The others lose most of
/// what they lose with the hands that they get there with.
fn edges(style: Style) -> [f32; 5] {
    match style {
        Style::Gto | Style::Adaptive => [0.0; 5],
        Style::Tag => [0.015, 0.01, 0.015, 0.01, 0.0],
        Style::Lag => [0.01, 0.01, 0.02, 0.03, 0.06],
        Style::Nit => [0.03, 0.035, 0.0, -0.05, -0.12],
        Style::Station => [-0.01, 0.01, 0.03, 0.03, 0.0],
        Style::Maniac => [0.015, 0.02, 0.075, 0.15, 0.26],
    }
}

/// Value of limping for hands balanced play would raise or fold, in big blinds:
/// a rough line through "seven-deuce loses a third of a blind, aces win one".
fn limp_value(class: usize) -> f32 {
    let t = tables();
    let e: f32 = (0..N).map(|k| t.deal_eq[class * N + k]).sum();
    (2.4 * (e - 0.5)).clamp(-0.6, 0.9)
}

/// When a decision comes up, as far as habits depend on it.
#[derive(Clone, Copy, Debug)]
pub struct Moment {
    /// 0 to 3.
    pub street: usize,
    /// Before the flop: raises so far.
    pub raises: usize,
    /// Chips in the middle.
    pub pot: i32,
    pub bb: i32,
}

/// One decision of balanced play, for any list of hands: how often they take
/// each option, and what it is worth to them in chips (options x hands).
#[derive(Clone)]
pub struct Plan {
    pub actions: Vec<Action>,
    pub freq: Vec<f32>,
    pub ev: Vec<f32>,
}

impl Style {
    /// Share of the pot that a hand with this chance to win gets on top after the
    /// flop, for whoever knows the style (measured with `examples/edge.rs`).
    /// `behind` is the rest of the stacks, in pots.
    pub fn edge(self, equity: f32, behind: f32) -> f32 {
        let (x, y) = (STRENGTHS, edges(self));
        let i = (1..x.len() - 1).find(|&i| equity < x[i]).unwrap_or(x.len() - 1);
        let t = ((equity - x[i - 1]) / (x[i] - x[i - 1])).clamp(0.0, 1.0);
        (y[i - 1] + t * (y[i] - y[i - 1])) * (behind / 20.0).sqrt().min(1.5)
    }

    /// What becomes of a decision in the hands of a player with this style.
    /// `limp_to` is what they have in front after calling the big blind, and
    /// `class_of` says which of the 169 kinds of hand each one in the list is.
    pub fn bend(self, plan: &mut Plan, at: Moment, limp_to: i32, class_of: impl Fn(usize) -> usize) {
        let Some(h) = habits(self) else { return };
        let is_first = at.street == 0 && at.raises == 0 && plan.actions[0].kind == Kind::Fold;
        if is_first && h.limp.is_some() && !plan.actions.iter().any(|a| a.kind == Kind::Call) {
            // Balanced play has no limp here; this player does.
            let n = plan.freq.len() / plan.actions.len();
            plan.actions.insert(1, Action::new(Kind::Call, limp_to));
            plan.freq.splice(n..n, std::iter::repeat_n(0.0, n));
            plan.ev.splice(n..n, (0..n).map(|i| limp_value(class_of(i)) * at.bb as f32));
        }
        if let Some(freq) = self.play(&plan.actions, &plan.freq, &plan.ev, at) {
            plan.freq = freq;
        }
    }

    /// The same for a fixed list of options. None for a style without habits.
    pub fn play(self, actions: &[Action], freq: &[f32], ev: &[f32], at: Moment) -> Option<Vec<f32>> {
        let h = habits(self)?;
        let can_open = actions.iter().any(|a| a.kind.aggressive());
        if at.street == 0 && at.raises == 0 && !can_open {
            return None;
        }
        let (unit, lean, tau) = match (at.street, at.raises) {
            (0, 0) => (at.bb as f32, h.open, 0.15),
            (0, 1) => (at.bb as f32, h.versus, 0.15),
            // In the pots after a third and a fourth raise a big blind is nothing.
            (0, n) => (at.bb as f32 * [1.0, 3.0, 25.0][n.min(4) - 2], h.deep, 0.15),
            _ => (at.pot as f32, h.post[at.street], 0.05),
        };
        let bonus: Vec<f32> = actions
            .iter()
            .map(|a| {
                let mut b = lean[a.kind as usize];
                if at.street == 0 && at.raises == 0 && a.kind == Kind::Call {
                    b += h.limp.unwrap_or(-5.0);
                }
                if at.street == 0 && at.raises > 1 && a.kind == Kind::Call && actions[0].to > at.bb {
                    b += h.call_once_in;
                }
                if at.street > 0 && a.kind.aggressive() {
                    let size = (a.to as f32 / at.pot.max(1) as f32).min(2.0);
                    b += h.big * (size - 0.6);
                }
                b * unit
            })
            .collect();
        let kinds: Vec<Kind> = actions.iter().map(|a| a.kind).collect();
        Some(Tilt::new(freq, ev, &kinds, tau * unit).apply_each(&bonus))
    }
}

/// The policy of a player with this style.
pub fn styled(p: Policy, style: Style, at: Moment, limp_to: i32) -> Policy {
    let mut plan = Plan { actions: p.actions, freq: p.freq, ev: p.ev };
    style.bend(&mut plan, at, limp_to, |combo| CLASS_OF[combo] as usize);
    Policy { seat: p.seat, actions: plan.actions, freq: plan.freq, ev: plan.ev, source: p.source }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn often(style: Style, actions: &[Action], freq: &[f32], ev: &[f32], raises: usize) -> Vec<f32> {
        style.play(actions, freq, ev, Moment { street: 0, raises, pot: 0, bb: 100 }).unwrap_or(freq.to_vec())
    }

    #[test]
    fn nobody_folds_half_a_blind_to_somebody_who_is_all_in() {
        let actions = [Action::new(Kind::Fold, 50), Action::new(Kind::Call, 100)];
        for style in [Style::Tag, Style::Lag, Style::Nit, Style::Station, Style::Maniac] {
            assert_eq!(often(style, &actions, &[0.0, 1.0], &[0.0, 20.0], 0), [0.0, 1.0]);
        }
    }

    #[test]
    fn a_station_that_has_called_calls_again() {
        let spot = |put_in: i32| {
            let actions = [Action::new(Kind::Fold, put_in), Action::new(Kind::Call, 750), Action::new(Kind::Raise, 2000)];
            often(Style::Station, &actions, &[1.0, 0.0, 0.0], &[0.0, -100.0, -200.0], 2)[1]
        };
        assert!(spot(250) > 0.5 && spot(0) < 0.2, "calls {} after calling, {} from outside", spot(250), spot(0));
    }
}
