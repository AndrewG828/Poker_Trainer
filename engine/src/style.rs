//! Playing styles: what makes the recreational opponents recognisable.
//!
//! A style is balanced play plus habits (see `tilt`). The numbers are tuned with
//! `bin/selfplay` so that each style lands near published statistics for that
//! kind of player.

use crate::session::Policy;
use crate::tilt::{Lean, Tilt};
use crate::tree::{Action, Kind};
use crate::cards::{CLASS_OF, NUM_COMBOS};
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
            open: [0.07, 0.0, 0.0, 0.0, 0.0],
            versus: [0.14, 0.0, 0.0, 0.0, -0.03],
            deep: [0.12, 0.0, 0.0, 0.0, -0.03],
            limp: None,
            post: [z, [0.03, 0.0, 0.0, 0.03, 0.01], [0.03, 0.0, 0.0, 0.0, -0.01], [0.03, 0.0, 0.0, -0.02, -0.03]],
            big: 0.03,
        },
        Style::Lag => Habits {
            open: [-0.22, 0.0, 0.0, 0.0, 0.10],
            versus: [-0.15, 0.0, 0.05, 0.0, 0.05],
            deep: [-0.15, 0.0, 0.0, 0.0, 0.08],
            limp: None,
            post: [z, [-0.01, 0.0, 0.0, 0.04, 0.03], [-0.02, 0.0, 0.0, 0.04, 0.03], [-0.02, 0.0, 0.0, 0.04, 0.02]],
            big: 0.03,
        },
        Style::Nit => Habits {
            open: [0.55, 0.0, 0.0, 0.0, 0.0],
            versus: [0.90, 0.0, 0.0, 0.0, -0.30],
            deep: [1.00, 0.0, 0.0, 0.0, -0.40],
            limp: None,
            post: [z, [0.06, 0.02, 0.0, 0.0, -0.03], [0.07, 0.03, 0.0, -0.02, -0.05], [0.08, 0.04, 0.0, -0.05, -0.08]],
            big: 0.0,
        },
        Style::Station => Habits {
            open: [-0.40, 0.0, 0.0, 0.0, -0.40],
            versus: [0.0, 0.0, 0.90, 0.0, -0.30],
            deep: [0.0, 0.0, 0.90, 0.0, -0.60],
            limp: Some(0.30),
            post: [z, [0.0, 0.03, 0.12, -0.04, -0.09], [0.0, 0.03, 0.12, -0.05, -0.10], [0.0, 0.04, 0.12, -0.06, -0.11]],
            big: -0.05,
        },
        Style::Maniac => Habits {
            open: [-0.55, 0.0, 0.0, 0.0, 0.20],
            versus: [-0.60, 0.0, 0.15, 0.0, 0.10],
            deep: [-0.60, 0.0, 0.0, 0.0, 0.30],
            limp: Some(-0.20),
            post: [z, [-0.07, -0.02, 0.03, 0.08, 0.07], [-0.08, -0.02, 0.03, 0.08, 0.07], [-0.08, -0.02, 0.03, 0.08, 0.06]],
            big: 0.06,
        },
    })
}

/// Value of limping for hands balanced play would raise or fold, in big blinds:
/// a rough line through "seven-deuce loses a third of a blind, aces win one".
fn limp_value(class: usize) -> f32 {
    let t = tables();
    let e: f32 = (0..N).map(|k| t.deal_eq[class * N + k]).sum();
    (2.4 * (e - 0.5)).clamp(-0.6, 0.9)
}

/// The policy of a player with this style. `raises` are the raises before this
/// decision (preflop), `street` 0 to 3, `pot` in chips, `limp_to` what the
/// player has in front after calling.
pub fn styled(p: &Policy, style: Style, street: usize, raises: usize, pot: i32, bb: i32, limp_to: i32) -> Policy {
    let Some(h) = habits(style) else { return p.clone() };
    let mut q = p.clone();
    let to_call = q.actions.iter().find(|a| a.kind == Kind::Call).map(|a| a.to);
    let opening = street == 0 && raises == 0;
    if opening && to_call.is_none() && q.actions[0].kind == Kind::Fold && h.limp.is_some() {
        // Balanced play has no limp here; this player does.
        let b = bb as f32;
        q.actions.insert(1, Action::new(Kind::Call, limp_to));
        let at = NUM_COMBOS;
        let ev: Vec<f32> = (0..NUM_COMBOS).map(|c| limp_value(CLASS_OF[c] as usize) * b).collect();
        q.freq.splice(at..at, std::iter::repeat_n(0.0, NUM_COMBOS));
        q.ev.splice(at..at, ev);
    }
    let kinds: Vec<Kind> = q.actions.iter().map(|a| a.kind).collect();
    let (unit, lean, tau) = if street == 0 {
        let l = if raises == 0 { h.open } else if raises == 1 { h.versus } else { h.deep };
        (bb as f32, l, 0.15)
    } else {
        (pot as f32, h.post[street], 0.05)
    };
    let bonus: Vec<f32> = q
        .actions
        .iter()
        .map(|a| {
            let mut b = lean[a.kind as usize];
            if opening && a.kind == Kind::Call {
                b += h.limp.unwrap_or(-5.0);
            }
            if street > 0 && a.kind.aggressive() {
                let size = (a.to as f32 / pot.max(1) as f32).min(2.0);
                b += h.big * (size - 0.6);
            }
            b * unit
        })
        .collect();
    q.freq = Tilt::new(&q.freq, &q.ev, &kinds, tau * unit).apply_each(&bonus);
    q
}
