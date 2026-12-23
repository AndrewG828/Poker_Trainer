//! GTO engine for the poker trainer.
//!
//! Everything in this crate works on *public* information plus ranges: no
//! function here is ever told which cards an opponent holds. That is what makes
//! it possible for the bots to be strong without cheating, and for the coach to
//! quote win probabilities that mean something.

pub mod api;
#[cfg(not(target_arch = "wasm32"))]
pub mod arena;
pub mod boards;
pub mod brain;
pub mod cards;
pub mod charts;
pub mod equity169;
pub mod eval;
#[cfg(test)]
mod known_answers;
pub mod preflop;
#[cfg(not(target_arch = "wasm32"))]
pub mod referee;
pub mod rng;
pub mod runout;
pub mod session;
pub mod showdown;
pub mod solver;
pub mod street;
pub mod style;
pub mod tilt;
pub mod tracker;
pub mod tree;
