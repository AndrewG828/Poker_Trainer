//! One hand of poker as the public sees it.
//!
//! The session follows the betting, keeps a range for every player, and knows
//! the balanced strategy for whoever acts next: from a preflop chart, from a
//! live preflop solve when the line is unusual, or from a postflop solve of the
//! current street with the exact stacks, pot and bet sizes. Nobody's hole cards
//! ever enter here. Bots look up the row of their own hand afterwards.
//!
//! Seats are in postflop order: small blind, big blind, … button (heads-up: big
//! blind, button).

use crate::cards::{card_bit, cards_mask, combo_mask, expand_range, Card, CLASS_OF, NUM_COMBOS};
use crate::charts::{Chart, Library, Row, CHART_BB};
use crate::equity169::{mat_vec, multiway_share, tables, N};
use crate::preflop::{least_share, menu, Doubt, Limp, Line, PKind, Place, PreflopSizes, PreflopSolver, Realization, Spot};
use crate::solver::SolverConfig;
use crate::street::{affordable, restrict, Facts, Habit, Response, Shift, Street, MODEL_WEIGHT, SURPRISE};
use crate::style::{Moment, Plan, Style};
use crate::tilt::{Tilt, FOLD, RAISE};
use crate::tree::{most_like, round_to_chip, side_pots, Action, Betting, Kind, Root, Sizes, TreeConfig, MAX_PLAYERS};

/// How much work the session may put into one decision.
#[derive(Clone, Debug)]
pub struct Limits {
    /// Work units per postflop iteration (see `Street::work`), by street. The
    /// richest set of bet sizes that stays below is used.
    pub post: [f64; 4],
    pub raised_flop: f64,
    /// Nodes in a live preflop solve.
    pub pre: usize,
    /// Iterations after which more work brings little: preflop, flop, turn,
    /// river.
    pub enough: [u32; 4],
    /// With more than two players in the pot: how large the tree may be (in
    /// units of `Tree::work`), and how much work a street gets in all, whatever
    /// an iteration costs.
    pub crowd: (isize, f64),
    /// Skip what only the coach needs.
    pub rough: bool,
}

impl Limits {
    /// Quick enough to act within a second or two.
    pub fn play() -> Limits {
        Limits { post: [0.0, 1.8e6, 1.2e6, 1.0e6], raised_flop: 0.0, pre: 420, enough: [160, 700, 900, 1200], crowd: (400_000, 1.2e9), rough: true }
    }
    /// For looking back at a hand. A decision loses more to unfinished work than
    /// to a short list of bet sizes (`examples/menus.rs`): 1000 rounds with the
    /// larger list cost 0.020 bb per flop, 700 with the smaller one 0.025.
    pub fn review() -> Limits {
        Limits { post: [0.0, 2.6e6, 2.4e6, 2.0e6], raised_flop: 5.5e6, pre: 900, enough: [160, 1000, 1200, 1600], crowd: (900_000, 2.4e9), rough: false }
    }
    /// For what is best against known habits, next to such a review: the same
    /// options, so that both can be compared, with fewer rounds.
    pub fn scout() -> Limits {
        let (play, review) = (Limits::play(), Limits::review());
        Limits { enough: play.enough, crowd: (review.crowd.0, play.crowd.1), ..review }
    }
    /// The same with another number of rounds, as a share of the usual one.
    pub fn with_effort(mut self, effort: f32) -> Limits {
        self.enough = self.enough.map(|x| ((x as f32 * effort) as u32).max(1));
        self.crowd.1 *= effort as f64;
        self
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Source {
    Chart,
    /// Solved on the spot: preflop with a simplified model, postflop in full.
    Solver,
}

/// Balanced strategy of the player to act, for every hand they could hold.
#[derive(Clone)]
pub struct Policy {
    pub seat: usize,
    pub actions: Vec<Action>,
    /// actions x 1326
    pub freq: Vec<f32>,
    /// actions x 1326, chips relative to folding. Empty unless asked for.
    pub ev: Vec<f32>,
    pub source: Source,
}

/// Preflop strategies by hand class.
#[derive(Clone)]
pub struct ClassPolicy {
    pub seat: usize,
    pub actions: Vec<Action>,
    pub freq: Vec<Row>,
    pub ev: Vec<Row>,
    pub source: Source,
    /// The last action is one the chart lacks, compared with its closest
    /// relative in a quick solve.
    added: bool,
}

/// Rows of 169 in one list, and back.
fn flat(rows: &[Row]) -> Vec<f32> {
    rows.iter().flatten().copied().collect()
}
fn in_rows(list: &[f32]) -> Vec<Row> {
    list.chunks(N).map(|x| x.try_into().unwrap()).collect()
}

impl ClassPolicy {
    /// What becomes of it in the hands of a player with a style.
    fn with_style(&self, style: Style, at: Moment, limp_to: i32) -> ClassPolicy {
        let mut plan = Plan { actions: self.actions.clone(), freq: flat(&self.freq), ev: flat(&self.ev) };
        style.bend(&mut plan, at, limp_to, |class| class);
        ClassPolicy { actions: plan.actions, freq: in_rows(&plan.freq), ev: in_rows(&plan.ev), ..*self }
    }
}

/// Habits of one player, as differences from balanced play. Before the flop in
/// log-odds, because balanced frequencies differ a lot from seat to seat (ten
/// points fewer hands are nothing on the button and everything under the gun);
/// after the flop in plain frequency.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Shifts {
    /// Entering an unopened or opened pot, raising first in or over limps,
    /// re-raising, folding an open to a re-raise.
    pub enter: f32,
    pub open: f32,
    pub threebet: f32,
    pub fold_to_threebet: f32,
    /// Flop, turn, river (index 0 is unused).
    pub post: [Shift; 4],
}

impl Shifts {
    pub fn preflop_is_zero(&self) -> bool {
        self.enter == 0.0 && self.open == 0.0 && self.threebet == 0.0 && self.fold_to_threebet == 0.0
    }

    /// Kinds of action (as bits) that somebody facing a bet takes more or less
    /// often than balanced play after this many raises. `raised` says whether
    /// one of them was theirs.
    fn before_flop(&self, raises: usize, raised: bool) -> Vec<(u8, f32)> {
        match raises {
            0 => vec![(FOLD, -self.enter), (RAISE, self.open)],
            1 => vec![(FOLD, -self.enter), (RAISE, self.threebet)],
            2 if raised => vec![(FOLD, self.fold_to_threebet)],
            _ => vec![],
        }
    }
}

/// A quick solve at the table. To be quick it leaves out some of the players
/// still to act, which makes everything look a little too good.
struct Live {
    solver: PreflopSolver,
    /// Solver seat -> table seat.
    seats: Vec<usize>,
    /// What everybody holds given their habits, and who had raised before the
    /// solve began (as bits), by solver seat.
    known: Vec<Row>,
    raised: u8,
    steps: Vec<usize>,
    node: usize,
    /// Iterations when the values were last worked out (MAX: never).
    valued_at: u32,
    /// Balanced strategies and values kept aside once habits are assumed.
    balanced: Vec<(usize, Vec<Row>, Vec<Row>)>,
    /// What players with a known style do at a decision, see `replies`.
    replies: Vec<(usize, Vec<Row>)>,
    /// Started for a player who answers habits.
    adapts: bool,
    learns: bool,
    /// Where a chart answers the same situation. It then stays in charge, and
    /// only differences are taken from this solve: what habits change, and how
    /// an unusual size compares with the usual one.
    base: Option<(usize, usize)>,
    usual: Option<Usual>,
}

#[derive(Clone)]
struct Usual {
    play: ClassPolicy,
    answers: Vec<Option<Vec<Answer>>>,
}

enum Book {
    Unknown,
    Chart { chart: usize, node: usize },
    Live(Box<Live>),
}

pub struct Session {
    pub n: usize,
    pub bb: i32,
    pub chip: i32,
    pub betting: Betting,
    pub line: Line,
    pub street: usize,
    pub board: Vec<Card>,
    /// What everybody holds before the flop as far as one can tell, and what it
    /// would be if nobody had any habits.
    classes: Vec<Row>,
    fair: Vec<Row>,
    given_up: Vec<Row>,
    /// What everybody held when the street began, by combo.
    ranges: Vec<Vec<f32>>,
    /// If somebody's style is known: what they seemed to hold, to all who do not
    /// know it.
    seems: Vec<Vec<f32>>,
    pre_path: Vec<Action>,
    is_off_chart: bool,
    book: Book,
    post: Option<Street>,
    /// Street solver seat -> table seat.
    seat_of: Vec<usize>,
    limits: Limits,
    /// Hand that must be kept in every solve although ranges may exclude it.
    keep: Vec<usize>,
    shifts: Vec<Shifts>,
    /// Players whose style is no secret. It says more than what was seen of them.
    styles: Vec<Option<Style>>,
    exploit: bool,
    /// Who answers habits, one bit per seat.
    adapts: u8,
    seed: u64,
    /// Iterations the street's solve had when an unusual bet size last forced a
    /// new tree. The rebuilt part starts from a guess and needs its own share.
    rebuilt_at: u32,
    odd_raise: Option<(Doubt, Row)>,
}

/// With more than two players all replies are followed if at least this many
/// iterations are possible in the time for a street, or else only one of them.
const ROUNDS: [f64; 4] = [0.0, 600.0, 500.0, 300.0];

/// A chart answers a situation when sizes and stacks are at most this far off.
const CLOSE: f32 = 0.2;

/// Share of the time or work for a decision after which habits are looked at.
const HABITS_AFTER: f32 = 0.6;

/// The same for what unusual options would lead to, where somebody's style is known.
const WONDER_AFTER: f32 = 0.3;

/// Differences between two quick solves that mean nothing, in big blinds.
const UNSURE: f32 = 0.03;

mod flop_error_in_pots {
    pub const AGAINST_ONE: f32 = 0.016;
    pub const AGAINST_SEVERAL: f32 = 0.04;
    pub const RERAISED_HEADS_UP: f32 = 0.035;
    pub const RERAISED: f32 = 0.055;
}

const EASILY_OVERLOOKED_BB: f32 = 0.15;

const OVERLOOKED_OF_A_RAISE: f32 = 0.015;

const DUE_AFTER_A_SHOVE: f32 = 2.0;

const WORK_TO_LEARN_A_RANGE: f32 = 1.5;

const SHARE_OF_ODD_PLAYS: f32 = 0.04;

const RARE_CALL_AND_RAISE: f32 = 0.03;

const RARE_LIMP: f32 = 0.05;

const BIG_HANDS_IN_ODD_LIMPS: f32 = 6.0;

/// Before the flop, what an answer to habits may cost at most (big blinds) if
/// everybody plays balanced after all.
const MOST_GIVEN_UP: f32 = 0.35;

/// Chance that a player whom a quick solve leaves out would have folded.
const NOT_ALONE: f32 = 0.87;

impl Session {
    pub fn new(stacks: &[i32], small_blind: i32, big_blind: i32, chip: i32, limits: Limits, seed: u64) -> Session {
        let spot = Spot::new_hand(stacks, small_blind, big_blind, chip);
        let n = stacks.len();
        Session {
            n,
            bb: big_blind,
            chip,
            betting: spot.betting,
            line: spot.line,
            street: 0,
            board: vec![],
            fair: spot.ranges.clone(),
            given_up: vec![[0.0; N]; spot.ranges.len()],
            classes: spot.ranges,
            ranges: vec![],
            seems: vec![],
            pre_path: vec![],
            is_off_chart: false,
            book: Book::Unknown,
            post: None,
            seat_of: vec![],
            limits,
            keep: vec![],
            shifts: vec![Shifts::default(); n],
            styles: vec![None; n],
            exploit: false,
            adapts: 0,
            seed,
            rebuilt_at: 0,
            odd_raise: None,
        }
    }

    /// The coach's hand: kept in all solves so that it can be evaluated.
    pub fn keep_hand(&mut self, combo: usize) {
        self.keep = vec![combo];
    }

    /// Solves for all hands, even those that nobody is expected to hold here.
    pub fn keep_all(&mut self) {
        self.keep = (0..NUM_COMBOS).collect();
    }

    /// The player to act turns out to hold `combo`. If balanced play never gets
    /// here with it the current solve has no answer yet; make it find one.
    pub fn include(&mut self, combo: usize) {
        if let Some(s) = self.post.as_mut() {
            if s.include(combo) {
                self.rebuilt_at = s.solver.iterations;
            }
        }
    }

    /// Habits to exploit from now on, and who does so (one bit per seat).
    /// Applied to solves that start later or that have not reached their second
    /// phase yet.
    pub fn set_shifts(&mut self, shifts: Vec<Shifts>, adapts: u8) {
        assert_eq!(shifts.len(), self.n);
        self.exploit = adapts != 0 && shifts.iter().any(|s| *s != Shifts::default());
        self.shifts = shifts;
        self.adapts = adapts;
        self.expect_habits();
    }

    /// The same with players whose style is known.
    pub fn set_styles(&mut self, styles: Vec<Option<Style>>, adapts: u8) {
        assert_eq!(styles.len(), self.n);
        self.exploit = adapts != 0 && styles.iter().any(|s| s.is_some());
        self.styles = styles;
        self.adapts = adapts;
        self.expect_habits();
    }

    /// What is known about the players on this street, by street solver seat.
    fn habits(&self) -> Vec<Habit> {
        let of = |&i: &usize| self.styles[i].map_or(self.shifts[i].post[self.street].into(), Habit::Style);
        self.seat_of.iter().map(of).collect()
    }

    /// Tells the street what is known about its players.
    fn expect_habits(&mut self) {
        let habits = self.habits();
        if let Some(s) = self.post.as_mut().filter(|_| self.exploit) {
            s.set_habits(habits);
        }
    }

    /// Whether answers to habits rest on knowing how these players play. Then
    /// nothing has to be held back in case the read is wrong.
    fn is_sure(&self) -> bool {
        self.styles.iter().any(|s| s.is_some())
    }

    /// Whether somebody in this hand holds other cards than it seems, because
    /// their style is known.
    fn sees_through(&self) -> bool {
        self.exploit && (0..self.n).any(|i| self.betting.is_live(i) && self.styles[i].is_some())
    }

    pub fn to_act(&self) -> Option<usize> {
        self.betting.next
    }

    /// Chips in the middle.
    pub fn pot(&self) -> i32 {
        (0..self.n).map(|i| self.betting.put_since_root(i)).sum()
    }

    // -------------------------------------------------------------- progress

    /// Applies an action of the player to act.
    pub fn act(&mut self, a: Action, lib: &Library) {
        let seat = self.betting.next.expect("somebody must be to act");
        if self.street == 0 {
            self.locate(lib, None);
            let p = self.class_policy(lib);
            let is_surprise = self.is_surprise(&p, &self.fair[seat], a);
            if is_surprise {
                self.reconsider(seat);
            }
            self.note_cost(&p, a);
            let (fair, doubt) = self.class_weights(&p, &self.fair[seat], a, is_surprise);
            if a.kind.aggressive() {
                self.odd_raise = doubt.map(|d| (d, self.classes[seat]));
            }
            narrow(&mut self.fair[seat], &fair);
            let is_surprising = is_surprise || self.is_surprise(&p, &self.classes[seat], a);
            let mut w = self.class_weights(&p, &self.classes[seat], a, is_surprising).0;
            if let Some(q) = self.with_habits(&p, a) {
                let is_surprise = self.is_surprise(&q, &self.classes[seat], a);
                let habit = self.class_weights(&q, &self.classes[seat], a, is_surprise).0;
                let sure = if self.styles[seat].is_some() { 1.0 } else { MODEL_WEIGHT };
                w.iter_mut().zip(&habit).for_each(|(p, q)| *p += sure * (q - *p));
            }
            narrow(&mut self.classes[seat], &w);
            if is_surprise {
                self.is_off_chart = true;
                self.book = Book::Unknown;
            } else {
                self.advance_book(a);
                if let (true, Book::Live(l)) = (a.kind.aggressive(), &mut self.book) {
                    l.solver.doubt = None;
                }
            }
            let bet = self.betting.bet;
            self.betting.apply(seat, a);
            self.line = self.line.after(seat, a, bet);
            self.pre_path.push(a);
        } else {
            self.betting.apply(seat, a);
            let settled = (0.15 * self.usual_work()) as u32;
            if let Some(s) = self.post.as_mut() {
                if s.push(a, settled) {
                    self.rebuilt_at = s.solver.iterations;
                }
            }
        }
    }

    /// Moves to the next street. `cards` are the new board cards.
    pub fn deal(&mut self, cards: &[Card]) {
        assert!(self.betting.next.is_none());
        self.board.extend_from_slice(cards);
        let dead = cards_mask(&self.board);
        let expand = |r: &[Row]| -> Vec<Vec<f32>> { r.iter().map(|c| expand_range(c, dead)).collect() };
        if self.street == 0 {
            self.ranges = expand(&self.classes);
        }
        if !self.sees_through() {
            self.seems.clear();
        } else if self.seems.is_empty() {
            self.seems = if self.street == 0 { expand(&self.fair) } else { self.ranges.clone() };
        }
        if let Some(mut s) = self.post.take() {
            if !self.seems.is_empty() {
                for (k, r) in s.seems_after(s.len()).into_iter().enumerate() {
                    self.seems[self.seat_of[k]] = r;
                }
            }
            for (k, r) in s.ranges_after(s.len()).into_iter().enumerate() {
                self.ranges[self.seat_of[k]] = r;
            }
        }
        for r in self.ranges.iter_mut().chain(&mut self.seems) {
            for (c, x) in r.iter_mut().enumerate() {
                if combo_mask(c) & dead != 0 {
                    *x = 0.0;
                }
            }
            let peak = r.iter().cloned().fold(0.0, f32::max);
            if peak <= 0.0 {
                // Nothing left that fits the story: anything is possible again.
                r.iter_mut().enumerate().for_each(|(c, x)| *x = if combo_mask(c) & dead == 0 { 1.0 } else { 0.0 });
            } else if peak < 0.02 {
                r.iter_mut().for_each(|x| *x /= peak);
            }
        }
        self.book = Book::Unknown;
        self.betting.next_street();
        self.street += 1;
        self.open_street();
    }

    fn open_street(&mut self) {
        self.seat_of = (0..self.n).filter(|&i| self.betting.is_live(i)).collect();
        self.post = None;
        self.rebuilt_at = 0;
        if self.betting.next.is_none() || self.seat_of.len() < 2 {
            return;
        }
        let root = Root {
            street: self.street as u8,
            stacks: self.seat_of.iter().map(|&i| self.betting.behind(i)).collect(),
            contrib: self.seat_of.iter().map(|&i| self.betting.put_since_root(i)).collect(),
            dead: (0..self.n).filter(|&i| !self.betting.is_live(i)).map(|i| self.betting.put_since_root(i)).filter(|&x| x > 0).collect(),
            big_blind: self.bb,
            chip: self.chip,
        };
        let of = |all: &[Vec<f32>]| -> Vec<Vec<f32>> { self.seat_of.iter().map(|&i| all[i].clone()).collect() };
        let ranges = of(&self.ranges);
        let seems = (!self.seems.is_empty()).then(|| of(&self.seems));
        let dead = cards_mask(&self.board);
        let hands = (0..NUM_COMBOS)
            .filter(|&c| combo_mask(c) & dead == 0 && ranges.iter().chain(seems.iter().flatten()).any(|r| r[c] > 2e-3))
            .count();
        let crowd = self.seat_of.len() > 2;
        let menu = if crowd { crowd_menu(&root, self.limits.crowd.0) } else { best_menu(&root, &self.limits, hands) };
        let mut cfg = SolverConfig::new(menu);
        cfg.follow_all = self.limits.crowd.1 / ROUNDS[self.street];
        cfg.track_values = true;
        cfg.tremble = 0.01;
        cfg.rough_equity = self.limits.rough;
        cfg.seed = self.seed.wrapping_mul(0x9E37_79B9_7F4A_7C15).wrapping_add(self.street as u64 + 1);
        self.post = Some(match seems {
            None => Street::new(root, &self.board, ranges, cfg, &[], &self.keep),
            Some(seems) => Street::seen_through(root, &self.board, seems, ranges, cfg, &self.keep),
        });
        self.expect_habits();
    }

    // ------------------------------------------------------------------ work

    /// Makes sure the strategy for the player to act can be asked for. `wanted`
    /// is an action that must be among the options (the coach knows what the
    /// player did). Returns false when `run` still has to be called.
    pub fn locate(&mut self, lib: &Library, wanted: Option<Action>) -> bool {
        let Some(seat) = self.betting.next else { return true };
        if self.street > 0 {
            if let (Some(w), Some(s)) = (wanted, self.post.as_mut()) {
                if (s.has_crowd() || self.exploit) && s.consider(w) {
                    self.rebuilt_at = s.solver.iterations;
                }
            }
            return self.iterations() >= self.enough(1.0);
        }
        // Where a chart has a single action for everybody, its menu had no room
        // for more. That is no advice to fold aces.
        let fits = |x: &(usize, usize, f32)| x.2 <= CLOSE && lib.charts[x.0].nodes[x.1].actions.len() > 1;
        let same = self.find_chart(lib, seat, None);
        let base = same.filter(fits).map(|x| (x.0, x.1));
        let (adapts, is_sure) = (self.answers_habits(seat), self.is_sure());
        if let Some((chart, node)) = base {
            if !adapts && wanted.is_none_or(|w| self.find_chart(lib, seat, wanted).is_some_and(|x| fits(&x)) && self.knows_all_answers(lib, (chart, node), w)) {
                self.book = Book::Chart { chart, node };
                return true;
            }
        }
        if let Book::Live(l) = &mut self.book {
            let nd = &l.solver.nodes[l.node];
            let known = nd.kind == PKind::Decision && l.seats[nd.player as usize] == seat;
            let has = wanted.is_none_or(|w| l.solver.child(l.node, w).is_some());
            // Known styles count from the decision on where a solve begins.
            let is_late = adapts && is_sure && !l.steps.is_empty();
            if known && has && (l.adapts || !adapts) && !is_late {
                l.base = base;
                return self.iterations() >= self.enough(1.0);
            }
        }
        let mut usual = None;
        if base.is_none() && wanted.is_some_and(|w| w.kind.aggressive()) {
            if !self.locate(lib, None) {
                return false;
            }
            if matches!(self.book, Book::Live(_)) {
                let play = self.class_policy_of(lib, true);
                let answers = (0..play.actions.len()).map(|i| self.balanced_answers(lib, &play, i)).collect();
                usual = Some(Usual { play, answers });
            }
        }
        if let Some((chart, node)) = base {
            self.book = Book::Chart { chart, node };
        }
        match self.live_solver(lib, seat, wanted, base, usual) {
            Some(l) => {
                let replies = if adapts { self.replies(lib, &l) } else { vec![] };
                self.book = Book::Live(Box::new(Live { adapts, replies, ..l }));
                false
            }
            None => {
                self.book = match same {
                    Some((chart, node, _)) => Book::Chart { chart, node },
                    // Only if no chart is loaded at all.
                    None => Book::Unknown,
                };
                true
            }
        }
    }

    /// Starts a quick solve although a chart may have the answer. For measuring
    /// how far apart the two are (`examples/live_vs_chart.rs`).
    pub fn without_chart(&mut self) -> bool {
        let live = self.betting.next.and_then(|seat| self.live_solver(&Library::default(), seat, None, None, None));
        let is_possible = live.is_some();
        self.book = live.map_or(Book::Unknown, |l| Book::Live(Box::new(l)));
        is_possible
    }

    /// Runs the solve for the current decision. `progress` tells how much of the
    /// available time is used up (0 to 1). Habits are brought in once most of the
    /// time or of the usual work is gone.
    pub fn run(&mut self, mut iterations: u32, progress: f32) {
        if self.looks_behind() && progress < HABITS_AFTER {
            let before = self.enough(WONDER_AFTER).saturating_sub(self.iterations()).min(iterations);
            self.improve(before);
            iterations -= before;
            if let Some(s) = self.post.as_mut().filter(|s| iterations > 0 && !s.is_exploiting()) {
                s.wonder();
            }
        }
        let before = self.enough(HABITS_AFTER).saturating_sub(self.iterations());
        let (first, rest) = if progress < HABITS_AFTER && before < iterations { (before, iterations - before) } else { (iterations, 0) };
        self.improve(first);
        if progress >= HABITS_AFTER || rest > 0 {
            self.answer_habits();
        }
        self.improve(rest);
    }

    fn improve(&mut self, iterations: u32) {
        match (&mut self.post, &mut self.book) {
            (Some(s), _) => {
                s.run(iterations);
                // With a crowd that may have moved the work to another decision.
                if s.has_crowd() {
                    self.rebuilt_at = self.rebuilt_at.max(s.began_at());
                }
            }
            (None, Book::Live(l)) => {
                l.solver.run(iterations);
                let odd = l.solver.doubt.as_ref().filter(|d| d.ahead.is_none());
                if let (Some(d), Some((_, known))) = (odd, &self.odd_raise) {
                    let seat = l.seats[d.player];
                    self.fair[seat] = d.holds();
                    if self.styles[seat].is_none() {
                        self.classes[seat] = *known;
                        narrow(&mut self.classes[seat], &d.often);
                        l.known[d.player] = self.classes[seat];
                    }
                }
            }
            _ => {}
        }
    }

    /// Whether the player to act wants to know what is best against players whose
    /// style is known, after the flop.
    fn looks_behind(&self) -> bool {
        self.post.as_ref().is_some_and(|s| s.sees_through()) && self.betting.next.is_some_and(|i| self.adapts & (1 << i) != 0)
    }

    fn answer_habits(&mut self) {
        let habits = self.habits();
        let is_asked = self.looks_behind();
        if let Some(s) = self.post.as_mut() {
            if s.sees_through() && !is_asked {
                return;
            }
            if self.exploit && s.can_exploit() && habits.iter().any(|x| !x.is_none()) {
                s.exploit(&habits, MODEL_WEIGHT);
            }
        } else if let Book::Live(l) = &mut self.book {
            if l.adapts && l.balanced.is_empty() && l.solver.iterations >= 30 {
                exploit_preflop(l, &self.shifts, &self.styles, self.adapts, self.bb);
            }
        }
    }

    pub fn iterations(&self) -> u32 {
        match (&self.post, &self.book) {
            (Some(s), _) => s.iterations(),
            (None, Book::Live(l)) => l.solver.iterations,
            _ => u32::MAX,
        }
    }

    /// Iterations a solve on this street usually gets.
    fn usual_work(&self) -> f32 {
        match &self.post {
            Some(s) if s.has_crowd() => (self.limits.crowd.1 / s.work()).clamp(20.0, 8000.0) as f32,
            Some(s) if self.street == 1 && self.limits.raised_flop > 0.0 => {
                self.limits.enough[1] as f32 * (self.limits.post[1] / s.work()).min(1.0) as f32
            }
            _ => self.limits.enough[self.street] as f32 * if self.is_learning() { WORK_TO_LEARN_A_RANGE } else { 1.0 },
        }
    }

    fn is_learning(&self) -> bool {
        self.street == 0 && matches!(&self.book, Book::Live(l) if l.learns)
    }

    /// More than two players after the flop.
    pub fn has_crowd(&self) -> bool {
        self.post.as_ref().is_some_and(|s| s.has_crowd())
    }

    /// Whether the work so far says nothing about the decision that is open
    /// now. With a crowd every action moves it somewhere else.
    fn starts_over(&self) -> bool {
        self.rebuilt_at > 0 && self.has_crowd()
    }

    /// Share of the usual work that is due again after something unforeseen. If a
    /// style is known that is every action, and it has to do for two solvers.
    fn due_again(&self) -> f32 {
        let has_shoved = self.betting.next.is_some_and(|i| {
            let rivals = (0..self.n).filter(|&j| j != i && self.betting.is_live(j));
            self.betting.to_call(i) > 0 && rivals.map(|j| self.betting.behind(j)).max() == Some(0)
        });
        if (1..3).contains(&self.street) && has_shoved {
            return DUE_AFTER_A_SHOVE;
        }
        if self.post.as_ref().is_some_and(|s| s.sees_through()) { 0.65 } else { 0.5 }
    }

    /// Iterations after which `share` of the usual work is done, 1 being all of it.
    pub fn enough(&self, share: f32) -> u32 {
        let e = share * self.usual_work();
        let again = if self.street > 0 { self.rebuilt_at + (e * self.due_again()).ceil() as u32 } else { 0 };
        if self.starts_over() { again } else { again.max(e.ceil() as u32) }
    }

    /// Share of the usual work that is done.
    pub fn done(&self) -> f32 {
        let (e, i) = (self.usual_work(), self.iterations());
        let all = if self.starts_over() { f32::MAX } else { i as f32 / e };
        if self.street > 0 && self.rebuilt_at > 0 { all.min((i - self.rebuilt_at) as f32 / (e * self.due_again())) } else { all }
    }

    /// Work per iteration in units of `Street::work` (0 when nothing runs).
    pub fn weight(&self) -> f64 {
        match (&self.post, &self.book) {
            (Some(s), _) => s.work(),
            (None, Book::Live(l)) => l.solver.nodes.len() as f64 * 8000.0,
            _ => 0.0,
        }
    }

    pub fn is_exploiting(&self) -> bool {
        match (&self.post, &self.book) {
            (Some(s), _) => s.is_exploiting(),
            (None, Book::Live(l)) => !l.balanced.is_empty(),
            _ => false,
        }
    }

    // ------------------------------------------------------------- strategies

    /// Strategy for the player to act: the one that answers known habits, or
    /// the balanced one. Working out what every option is worth takes extra time.
    pub fn policy(&mut self, lib: &Library, balanced: bool, values: bool) -> Option<Policy> {
        self.betting.next?;
        if self.street == 0 {
            self.locate(lib, None);
            let p = self.class_policy_of(lib, balanced);
            return Some(spread_classes(&p));
        }
        let s = self.post.as_mut()?;
        let at = s.len();
        let (who, actions, freq) = if balanced { s.play_balanced(at) } else { s.play(at) };
        let ev = match (values, balanced) {
            (false, _) => vec![],
            (_, true) => s.values_balanced(at),
            (_, false) => s.values(at),
        };
        Some(Policy { seat: self.seat_of[who], actions, freq, ev, source: Source::Solver })
    }

    /// How likely a player still holds each of the 169 kinds of hand (before the flop).
    pub fn class_range(&self, seat: usize) -> &Row {
        &self.classes[seat]
    }

    pub fn class_policy(&mut self, lib: &Library) -> ClassPolicy {
        self.class_policy_of(lib, true)
    }

    fn class_policy_of(&mut self, lib: &Library, balanced: bool) -> ClassPolicy {
        let mut p = self.solved_policy(lib, balanced);
        self.settle(&mut p, balanced);
        p
    }

    /// A call after which nobody can bet any more is a matter of arithmetic. How
    /// far an answer to habits may go stays limited all the same: what others are
    /// believed to hold can be wrong.
    fn settle(&self, p: &mut ClassPolicy, balanced: bool) {
        let Some(k) = p.actions.iter().position(|a| a.kind == Kind::Call) else { return };
        let held = if balanced { &self.fair } else { &self.classes };
        let (worth, true) = self.call_value(p.seat, held, None) else { return };
        for h in (0..N).filter(|&h| balanced && worth[h].abs() > UNSURE * self.bb as f32) {
            let best = if worth[h] > 0.0 { Kind::Call } else { Kind::Fold };
            p.freq.iter_mut().zip(&p.actions).for_each(|(f, a)| f[h] = if a.kind == best { 1.0 } else { 0.0 });
        }
        p.ev[k] = worth;
    }

    fn solved_policy(&mut self, lib: &Library, balanced: bool) -> ClassPolicy {
        let seat = self.betting.next.unwrap();
        if let Book::Chart { chart, node } = self.book {
            return self.chart_policy(lib, chart, node);
        }
        let Book::Live(l) = &mut self.book else { return self.no_idea(seat) };
        l.refresh();
        let id = l.node;
        let kept = l.balanced.iter().find(|x| x.0 == id);
        let mut p = ClassPolicy { seat, actions: l.solver.actions(id), freq: l.solver.average(id), ev: l.solver.values(id), source: Source::Solver, added: false };
        let (kept, usual, base, seats) = (kept.cloned(), usual_play(l), l.base, l.seats.clone());
        let Some(mut c) = base.map(|(chart, node)| self.chart_policy(lib, chart, node)).or(usual) else {
            if let Some(k) = kept {
                if balanced {
                    (p.freq, p.ev) = (k.1.clone(), k.2.clone());
                } else {
                    p.freq = in_rows(&restrict(&flat(&p.freq), &flat(&k.1), 0.05, p.actions.len()));
                }
            }
            return p;
        };
        if balanced {
            return c;
        }
        let before = kept.map(|x| x.2);
        let left_out = (0..self.n).filter(|i| self.betting.is_live(*i) && !seats.contains(i)).count();
        if let Some(before) = before {
            let most = if self.is_sure() { f32::INFINITY } else { MOST_GIVEN_UP };
            lean(&mut c, &p, &before, NOT_ALONE.powi(left_out as i32), most, self.bb as f32);
        }
        c
    }

    /// What a chart says, translated to the stacks and bets at this table.
    fn chart_policy(&self, lib: &Library, chart: usize, node: usize) -> ClassPolicy {
        let seat = self.betting.next.unwrap();
        let nd = &lib.charts[chart].nodes[node];
        let depth = lib.charts[chart].depth_bb;
        let (freq, ev) = (nd.strategy(), nd.values());
        let bet = nd.actions.iter().find(|a| a.kind == Kind::Call).map(|a| a.to).unwrap_or(CHART_BB);
        let mut out = ClassPolicy { seat, actions: vec![], freq: vec![], ev: vec![], source: Source::Chart, added: false };
        for (i, &a) in nd.actions.iter().enumerate() {
            let Some(real) = self.to_table(seat, a, bet, depth) else { continue };
            // Two chart sizes can become the same action at the table.
            if let Some(k) = out.actions.iter().position(|&x| x == real) {
                for h in 0..N {
                    out.freq[k][h] += freq[i][h];
                }
                continue;
            }
            out.actions.push(real);
            out.freq.push(freq[i]);
            out.ev.push(ev[i].map(|x| x * self.bb as f32));
        }
        for h in 0..N {
            let s: f32 = out.freq.iter().map(|r| r[h]).sum();
            let k = out.actions.len() as f32;
            out.freq.iter_mut().for_each(|r| r[h] = if s > 1e-6 { r[h] / s } else { 1.0 / k });
        }
        let is_call = |a: &Action| a.kind == Kind::Call;
        if let (Some(i), Some(k)) = (nd.actions.iter().position(is_call), out.actions.iter().position(is_call)) {
            // Even so, what the chart never plays is not better than what it does.
            let (least, _) = self.call_value(seat, &self.fair, Some((&lib.charts[chart], nd.child[i] as usize)));
            for h in 0..N {
                let best = out.ev.iter().map(|r| r[h]).fold(f32::MIN, f32::max);
                out.ev[k][h] = out.ev[k][h].max(least[h].min(best));
            }
        }
        out
    }

    /// What a call is worth to every hand if everybody holds `held` and whoever
    /// still has to act gives up or checks. `true`: nobody has to and there is no
    /// more betting. Then it is exact, the chance to win times the pot less the
    /// price. Otherwise the hand only gets its least share, and the call is worth
    /// at least this much. `chart` is where a chart goes on after the call.
    fn call_value(&self, seat: usize, held: &[Row], chart: Option<(&Chart, usize)>) -> (Row, bool) {
        let mut b = self.betting.clone();
        let price = b.to_call(seat) as f32;
        b.apply(seat, Action::new(Kind::Call, b.call_to(seat)));
        let is_last = b.next.is_none();
        let mut alone = [1f32; N];
        let mut at = chart;
        while let Some(who) = b.next {
            let passive = Action::new(if b.to_call(who) > 0 { Kind::Fold } else { Kind::Check }, b.commit[who]);
            let next = at.and_then(|(c, id)| Some((c, Tree::Chart(c).decision(id, self.n).filter(|x| x.who == who)?)));
            let known = next.and_then(|(c, x)| {
                let i = x.acts.iter().position(|a| a.kind == passive.kind)?;
                Some((x.play[i], (c, x.next[i])))
            });
            at = known.map(|x| x.1);
            let often = known.map_or([NOT_ALONE; N], |x| share_that(&held[who], &x.0));
            alone.iter_mut().zip(&often).for_each(|(x, q)| *x *= q);
            b.apply(who, passive);
        }
        let live: Vec<usize> = (0..self.n).filter(|&i| b.is_live(i)).collect();
        let mut put: Vec<i32> = (0..self.n).map(|i| b.put_since_root(i)).collect();
        // What nobody can call goes back.
        let top = (0..self.n).max_by_key(|&i| put[i]).unwrap();
        put[top] = (0..self.n).filter(|&i| i != top).map(|i| put[i]).max().unwrap();
        let mut behind: Vec<i32> = live.iter().map(|&i| b.behind(i)).filter(|&x| x > 0).collect();
        behind.sort_unstable();
        let plays_on = b.behind(seat) > 0 && behind.len() > 1;
        let ratio = if plays_on { behind[behind.len() - 2] as f32 / put.iter().sum::<i32>() as f32 } else { 0.0 };
        let in_position = live.iter().all(|&i| i <= seat || b.behind(i) == 0);
        let mut worth = [0f32; N];
        for layer in side_pots(&put, live.iter().fold(0, |m, &i| m | 1 << i), &[]) {
            if layer.eligible & (1 << seat) != 0 {
                let others = (0..self.n).filter(|&i| i != seat && layer.eligible & (1 << i) != 0);
                let share = class_share(&others.map(|i| &held[i]).collect::<Vec<_>>());
                for h in 0..N {
                    worth[h] += layer.amount * if plays_on { least_share(share[h], in_position, ratio) } else { share[h] };
                }
            }
        }
        for h in 0..N {
            worth[h] = alone[h] * worth[h] - price;
        }
        (worth, is_last && behind.len() < 2)
    }

    /// No chart and no solve: fold what is weak, call the rest.
    fn no_idea(&self, seat: usize) -> ClassPolicy {
        let b = &self.betting;
        let free = b.to_call(seat) == 0;
        let first = Action::new(if free { Kind::Check } else { Kind::Fold }, b.commit[seat]);
        let mut p = ClassPolicy { seat, actions: vec![first], freq: vec![[1.0; N]], ev: vec![[0.0; N]], source: Source::Chart, added: false };
        if !free {
            let t = tables();
            let mut good = [0f32; N];
            for (h, g) in good.iter_mut().enumerate() {
                let e: f32 = (0..N).map(|k| t.deal_eq[h * N + k]).sum();
                *g = if e > 0.55 { 1.0 } else { 0.0 };
            }
            p.actions.push(Action::new(Kind::Call, b.call_to(seat)));
            p.freq[0].iter_mut().zip(&good).for_each(|(f, g)| *f = 1.0 - g);
            p.freq.push(good);
            p.ev.push([0.0; N]);
        }
        p
    }

    /// Translates a chart action to the stacks and bets at this table.
    fn to_table(&self, seat: usize, a: Action, chart_bet: i32, chart_depth: f32) -> Option<Action> {
        let b = &self.betting;
        match a.kind {
            Kind::Fold => Some(Action::new(Kind::Fold, b.commit[seat])),
            Kind::Check => Some(Action::new(Kind::Check, b.commit[seat])),
            Kind::Call => Some(Action::new(Kind::Call, b.call_to(seat))),
            _ => {
                if !b.can_raise(seat) {
                    return None;
                }
                let max = b.max_to(seat);
                let all_in = a.to as f32 >= 0.98 * chart_depth * CHART_BB as f32;
                let mut to = round_to_chip(a.to as f32 / chart_bet as f32 * b.bet as f32, self.chip);
                to = to.max(b.min_raise_to(seat)).min(max);
                let is_as_deep = chart_depth * self.bb as f32 * 1.5 >= max as f32;
                if all_in && !is_as_deep {
                    let entered = (0..self.n).filter(|&i| i != seat && b.is_live(i) && b.ever & (1 << i) != 0).map(|i| b.stacks[i]).max();
                    to = entered.unwrap_or(max).max(b.min_raise_to(seat)).min(max);
                } else if all_in || to as f32 >= 0.45 * max as f32 {
                    to = max;
                }
                Some(Action::new(Kind::Raise, to))
            }
        }
    }

    /// How the player to act plays with the habits known of them, if balanced
    /// play is `p`. None if nothing is known about such decisions. `a` is what
    /// they do.
    fn with_habits(&self, p: &ClassPolicy, a: Action) -> Option<ClassPolicy> {
        if !self.exploit {
            return None;
        }
        if let Some(style) = self.styles[p.seat] {
            let at = Moment { street: 0, raises: self.line.raises as usize, pot: self.pot(), bb: self.bb };
            return Some(p.with_style(style, at, self.betting.call_to(p.seat)));
        }
        let mut q = p.clone();
        if a.kind == Kind::Call && self.line.raises == 0 && !p.actions.iter().any(|x| x.kind == Kind::Call) {
            // They limp where balanced play never does. Next to a raise, a limp
            // halves what there is to win or lose.
            let raise = p.actions.iter().position(|x| x.kind.aggressive())?;
            q.actions.push(a);
            q.freq.push([0.0; N]);
            q.ev.push(p.ev[raise].map(|x| 0.5 * x - 0.05 * self.bb as f32));
        }
        let raised = self.line.raised & (1 << p.seat) != 0;
        let shifts = self.shifts[p.seat].before_flop(self.line.raises as usize, raised);
        let kinds: Vec<Kind> = q.actions.iter().map(|x| x.kind).collect();
        q.freq = habitual(&shifts, &kinds, &q.freq, &q.ev, &self.classes[p.seat], self.bb)?;
        Some(q)
    }

    fn option_like(p: &ClassPolicy, a: Action) -> Option<usize> {
        let group = |k: Kind| if k.aggressive() { 9 } else { k as u8 };
        (0..p.actions.len())
            .filter(|&i| group(p.actions[i].kind) == group(a.kind))
            .min_by_key(|&i| (p.actions[i].to - a.to).abs())
    }

    fn is_surprise(&self, p: &ClassPolicy, r: &Row, a: Action) -> bool {
        let has_only_called = self.betting.ever & !self.line.raised & (1 << p.seat) != 0;
        let least = if a.kind.aggressive() && has_only_called { RARE_CALL_AND_RAISE } else { SURPRISE };
        Self::option_like(p, a).is_some_and(|i| mean(r, &p.freq[i]) < least)
    }

    fn note_cost(&mut self, p: &ClassPolicy, a: Action) {
        let Some(i) = Self::option_like(p, a) else { return };
        for (h, x) in self.given_up[p.seat].iter_mut().enumerate() {
            *x += p.ev.iter().map(|r| r[h]).fold(f32::MIN, f32::max) - p.ev[i][h];
        }
    }

    fn reconsidered(&self, seat: usize, r: &Row) -> Row {
        let careless = EASILY_OVERLOOKED_BB * self.bb as f32;
        std::array::from_fn(|h| r[h].max((-self.given_up[seat][h] / careless).exp()))
    }

    fn reconsider(&mut self, seat: usize) {
        self.fair[seat] = self.reconsidered(seat, &self.fair[seat]);
        if self.styles[seat].is_none() {
            self.classes[seat] = self.reconsidered(seat, &self.classes[seat]);
        }
    }

    /// How likely each hand is to have taken `a`, given a policy and what the
    /// player held. Plays that the policy hardly ever makes are credited to the
    /// hands for which they cost least.
    fn class_weights(&self, p: &ClassPolicy, r: &Row, a: Action, is_surprise: bool) -> (Row, Option<Doubt>) {
        let near = Self::option_like(p, a);
        if a.kind == Kind::Call && self.line.raises == 0 && near.is_none_or(|i| mean(r, &p.freq[i]) < RARE_LIMP) {
            let raise = (0..p.actions.len()).find(|&i| p.actions[i].kind.aggressive());
            let mut w = [0.5f32; N];
            if let Some(k) = raise {
                let s = |x: f32| 1.0 / (1.0 + (-x).exp());
                let seldom = 1.0 / BIG_HANDS_IN_ODD_LIMPS;
                for h in 0..N {
                    let e = p.ev[k][h] / self.bb as f32;
                    w[h] = (s((e + 0.35) / 0.15) * (seldom + (1.0 - seldom) * s((e - 1.0) / 0.3))).max(0.001);
                }
            }
            return (w, None);
        }
        if let Some(i) = near.filter(|_| a.kind.aggressive()) {
            if !is_surprise && p.actions[i].to == a.to {
                return (p.freq[i], None);
            }
            let doubt = self.doubt_about(p, i, r, a.to);
            return (if is_surprise { doubt.often } else { p.freq[i] }, Some(doubt));
        }
        if let Some(i) = near.filter(|_| !is_surprise) {
            return (p.freq[i], None);
        }
        let mut q = p.clone();
        let i = near.unwrap_or_else(|| {
            // Calls the menu leaves out (too many callers already).
            q.actions.push(a);
            q.freq.push([0.0; N]);
            q.ev.push(self.rough_call_value(p.seat));
            q.actions.len() - 1
        });
        let kinds: Vec<Kind> = q.actions.iter().map(|x| x.kind).collect();
        let tilt = Tilt::new(&flat(&q.freq), &flat(&q.ev), &kinds, EASILY_OVERLOOKED_BB * self.bb as f32);
        let w: Vec<f32> = r.iter().zip(&tables().combos).map(|(x, n)| x * n).collect();
        let lean = tilt.fit(&w, &[(1 << kinds[i] as u8, SHARE_OF_ODD_PLAYS)]);
        let play = tilt.apply(&lean);
        let mut out = [0f32; N];
        out.copy_from_slice(&play[i * N..(i + 1) * N]);
        (out, None)
    }

    fn doubt_about(&self, p: &ClassPolicy, near: usize, r: &Row, to: i32) -> Doubt {
        let (usual, most) = (p.actions[near].to, self.betting.max_to(p.seat));
        let beyond = match to {
            _ if to >= most => 1.0,
            _ if to <= usual => 0.0,
            _ => (to as f32 / usual as f32).ln() / (most as f32 / usual as f32).ln(),
        };
        let floor = 0.05 / p.actions.len() as f32;
        let habit: Row = std::array::from_fn(|h| (0.95 * p.freq[near][h] + floor).powf(1.0 - beyond));
        let best: Row = std::array::from_fn(|h| p.ev.iter().map(|e| e[h]).fold(f32::MIN, f32::max));
        let careless = EASILY_OVERLOOKED_BB * self.bb as f32 + OVERLOOKED_OF_A_RAISE * (to - self.betting.commit[p.seat]) as f32;
        let often = std::array::from_fn(|h| habit[h] * ((p.ev[near][h] - best[h]) / careless).exp());
        let already_in = self.betting.commit[p.seat] as f32;
        let players_to_answer = (0..self.n).filter(|&i| i != p.seat && self.betting.is_live(i) && self.betting.behind(i) > 0).count();
        Doubt { player: p.seat, ahead: None, players_to_answer, held: *r, best_other: best, already_in, habit, careless, often, worth: [0.0; N] }
    }

    /// Checked-down value of calling, for hands the menu has no answer for.
    fn rough_call_value(&self, seat: usize) -> Row {
        let e = self.class_equity(seat);
        let price = self.betting.to_call(seat) as f32;
        let pot = self.pot() as f32 + price;
        let mut out = [0f32; N];
        for h in 0..N {
            out[h] = 0.85 * e[h] * pot - price;
        }
        out
    }

    fn rivals(&self, seat: usize) -> Vec<usize> {
        let b = &self.betting;
        let live: Vec<usize> = (0..self.n).filter(|&i| i != seat && b.is_live(i)).collect();
        let entered: Vec<usize> = live.iter().copied().filter(|&i| b.ever & (1 << i) != 0).collect();
        if entered.is_empty() { live } else { entered }
    }

    pub fn class_equity(&self, seat: usize) -> Row {
        class_share(&self.rivals(seat).iter().map(|&i| &self.classes[i]).collect::<Vec<_>>())
    }

    fn advance_book(&mut self, a: Action) {
        let next = match &mut self.book {
            Book::Live(l) => match l.solver.child(l.node, a) {
                Some(c) => {
                    l.steps.push(c - l.solver.nodes[l.node].first_child as usize);
                    l.node = c;
                    l.solver.nodes[c].kind == PKind::Decision
                }
                None => false,
            },
            _ => false,
        };
        if !next {
            self.book = Book::Unknown;
        }
    }

    // ---------------------------------------------------------------- charts

    fn chart_seat(&self, c: &Chart, seat: usize) -> usize {
        // Blinds first; players closest to the button keep their distance to it.
        if c.players == self.n || seat < 2 {
            seat
        } else {
            seat + c.players - self.n
        }
    }

    /// Stack depth that matters to this player right now, in big blinds.
    fn depth_for(&self, seat: usize) -> f32 {
        let b = &self.betting;
        let (mut sum, mut w) = (0f32, 0f32);
        for j in (0..self.n).filter(|&j| j != seat && b.is_live(j)) {
            let k = if self.line.raiser == Some(j as u8) {
                4.0
            } else if b.ever & (1 << j) != 0 {
                2.0
            } else {
                1.0
            };
            sum += k * (b.stacks[seat].min(b.stacks[j]).max(1) as f32 / self.bb as f32).ln();
            w += k;
        }
        (sum / w.max(1.0)).exp()
    }

    /// Follows the betting so far through the most suitable chart. The last
    /// number says how badly the situation fits.
    fn find_chart(&self, lib: &Library, seat: usize, wanted: Option<Action>) -> Option<(usize, usize, f32)> {
        if self.is_off_chart {
            return None;
        }
        let depth = self.depth_for(seat);
        let c = lib.nearest(self.n, depth)?;
        let chart = lib.charts.iter().position(|x| std::ptr::eq(x, c))?;
        let (id, off) = self.place_in(c)?;
        if c.nodes[id].player as usize != self.chart_seat(c, seat) {
            return None;
        }
        let fit = |sizes: f32, raises: u8| sizes + off_depth(depth, c.depth_bb, raises > 0);
        let mut worst = fit(off, self.line.raises);
        if let Some(w) = wanted {
            match c.step(id, w.kind, w.to as f32 * CHART_BB as f32 / self.bb as f32) {
                Some((_, o)) => worst = worst.max(fit(sizes_off(off, w, o), self.line.raises + w.kind.aggressive() as u8)),
                None => worst = worst.max(1.0),
            }
        }
        Some((chart, id, worst))
    }

    fn place_in(&self, c: &Chart) -> Option<(usize, f32)> {
        let mut at = (c.start(self.n)?, 0f32);
        for a in &self.pre_path {
            let (i, o) = c.step(at.0, a.kind, a.to as f32 * CHART_BB as f32 / self.bb as f32)?;
            at = (c.nodes[at.0].child[i] as usize, sizes_off(at.1, *a, o));
            if at.0 == 0 {
                return None;
            }
        }
        Some(at)
    }

    // ------------------------------------------------------ live preflop solve

    /// `seat` plays against habits, and someone still in the hand has one.
    fn answers_habits(&self, seat: usize) -> bool {
        self.exploit
            && self.adapts & (1 << seat) != 0
            && (0..self.n).any(|i| {
                i != seat && self.betting.is_live(i) && (self.styles[i].is_some() || !self.shifts[i].preflop_is_zero())
            })
    }

    fn live_solver(&self, lib: &Library, seat: usize, wanted: Option<Action>, base: Option<(usize, usize)>, usual: Option<Usual>) -> Option<Live> {
        let b = &self.betting;
        let mut sizes = PreflopSizes { limp: Limp::SmallBlind, ..Default::default() };
        let depth = self.depth_for(seat);
        let std = crate::charts::chart_sizes(self.n, depth);
        // Next to a chart the usual raise has to stay: the unusual one is judged
        // by the difference between them.
        let alike = if base.is_some() || usual.is_some() { 1.0 } else { std.alike };
        sizes = PreflopSizes { limp: sizes.limp, alike, ..std };
        // Least important first: players still to act who are far from the
        // blinds. Those who put chips in are never left out.
        let mut order: Vec<usize> = (0..self.n)
            .filter(|&i| i != seat && b.is_live(i) && b.behind(i) > 0 && b.ever & (1 << i) == 0)
            .collect();
        order.sort_by_key(|&i| {
            let has_habits = self.exploit && (self.styles[i].is_some() || !self.shifts[i].preflop_is_zero());
            let place = if i as u8 == self.line.bb {
                50
            } else if i as u8 == self.line.sb {
                20
            } else {
                i
            };
            place + if has_habits { 100 } else { 0 }
        });
        let mut keep: Vec<usize> = (0..self.n).filter(|&i| b.is_live(i)).collect();
        let ladder = [[7usize, 3, 2, 1, 2], [4, 1, 1, 1, 1], [2, 1, 0, 0, 0]];
        let min_callers = self.line.callers as usize;
        let expected = base.map(|(chart, node)| self.chart_policy(lib, chart, node)).or_else(|| usual.as_ref().map(|x| x.play.clone()));
        let is_odd = expected.as_ref().zip(wanted).is_some_and(|(p, w)| self.is_surprise(p, &self.fair[seat], w));
        loop {
            let (mut spot, seats) = self.reduced_spot(&keep);
            let mut known: Vec<Row> = seats.iter().map(|&i| self.classes[i]).collect();
            if let (true, Some(me)) = (is_odd, seats.iter().position(|&i| i == seat)) {
                spot.ranges[me] = self.reconsidered(seat, &spot.ranges[me]);
                known[me] = self.reconsidered(seat, &known[me]);
            }
            // Whoever has called may call again. If that makes the tree too large,
            // it goes for those who are in already and the player to act, or at
            // last for that player alone: nobody else's call is judged here.
            let me = spot.betting.next.map_or(0, |i| 1 << i);
            let is_last = order.is_empty() || keep.len() <= 2;
            let stays = [u8::MAX, spot.betting.ever | me, me];
            for (stay, callers) in stays[..if is_last { 3 } else { 2 }].iter().flat_map(|stay| ladder.map(|x| (*stay, x))) {
                let mut z = PreflopSizes { max_callers: callers, stay, ..sizes.clone() };
                // Never make the player to act an outlaw: they may still call.
                let r = (self.line.raises as usize).min(4);
                z.max_callers[r] = z.max_callers[r].max(min_callers + 1);
                z.all_in_callers = z.max_callers.map(|most| most.max(1));
                if PreflopSolver::size(&spot, &z, self.limits.pre + 1) <= self.limits.pre {
                    let path: Vec<Action> = wanted.into_iter().collect();
                    let mut solver = PreflopSolver::new(&spot, &z, Realization::embedded(), &path, usize::MAX);
                    solver.floors = true;
                    if let Some(p) = &expected {
                        let player = solver.nodes[0].player as usize;
                        let (model, doubt) = self.as_expected(p, &solver.actions(0), &spot.ranges[player], wanted);
                        solver.set_model(0, 1.0, model);
                        solver.doubt = doubt.map(|d| Doubt { player, ..d });
                    } else if let Some((d, _)) = &self.odd_raise {
                        solver.doubt = seats.iter().position(|&i| i == d.player).map(|player| Doubt { player, ..d.clone() });
                    }
                    let learns = solver.doubt.is_some();
                    return Some(Live {
                        solver,
                        known,
                        seats,
                        raised: spot.line.raised,
                        steps: vec![],
                        node: 0,
                        valued_at: u32::MAX,
                        balanced: vec![],
                        replies: vec![],
                        adapts: false,
                        learns,
                        base,
                        usual,
                    });
                }
            }
            if order.is_empty() || keep.len() <= 2 {
                return None;
            }
            let gone = order.remove(0);
            keep.retain(|&i| i != gone);
        }
    }

    /// The chart, for the menu of a quick solve. Left to itself, a solve with fewer
    /// players around would play many more hands, and the others would answer that.
    fn as_expected(&self, p: &ClassPolicy, menu: &[Action], r: &Row, wanted: Option<Action>) -> (Vec<Row>, Option<Doubt>) {
        const NOW_AND_THEN: f32 = 0.1;
        let mut out = vec![[0f32; N]; menu.len()];
        let mut left = [1f32; N];
        let mut odd = None;
        for (i, a) in menu.iter().enumerate().filter(|(_, a)| !p.actions.contains(a)) {
            let is_surprise = self.is_surprise(p, &self.fair[p.seat], *a);
            let (often, doubt) = self.class_weights(p, r, *a, is_surprise);
            out[i] = often.map(|x| NOW_AND_THEN * x);
            if wanted == Some(*a) {
                odd = doubt.map(|d| Doubt { ahead: Some((i, NOW_AND_THEN)), ..d });
            }
            left.iter_mut().zip(&out[i]).for_each(|(l, x)| *l -= x);
        }
        if let Some(i) = menu.iter().position(|a| matches!(a.kind, Kind::Fold | Kind::Check)) {
            for h in 0..N {
                let only_if_odd = left[h] * (1.0 - self.fair[p.seat][h] / r[h].max(1e-9)).max(0.0);
                out[i][h] += only_if_odd;
                left[h] -= only_if_odd;
            }
        }
        for (a, f) in p.actions.iter().zip(&p.freq) {
            let i = menu.iter().position(|x| x == a).or_else(|| most_like(a, menu)).unwrap_or(0);
            (0..N).for_each(|h| out[i][h] += left[h] * f[h]);
        }
        (out, odd)
    }

    /// What players with a known style do at those decisions of a quick solve that
    /// the chart has as well. The solve has hardly been to some of these places
    /// and is wrong about them. The chart is not, and when it is their turn, these
    /// players go by it, too.
    fn replies(&self, lib: &Library, l: &Live) -> Vec<(usize, Vec<Row>)> {
        let Some((chart, node)) = l.base else { return vec![] };
        let c = &lib.charts[chart];
        let scale = CHART_BB as f32 / self.bb as f32;
        let mut out = vec![];
        let mut open = vec![(0usize, node, self.line.raises as usize, self.place_in(c).map_or(0.0, |x| x.1))];
        while let Some((id, mut at, raises, off)) = open.pop() {
            let nd = &l.solver.nodes[id];
            if nd.kind != PKind::Decision {
                continue;
            }
            let seat = l.seats[nd.player as usize];
            // Whoever the quick solve leaves out has folded.
            let is_in = |who: usize| l.seats.iter().any(|&i| self.chart_seat(c, i) == who);
            while at != 0 && !is_in(c.nodes[at].player as usize) {
                at = c.step(at, Kind::Fold, 0.0).map_or(0, |(i, _)| c.nodes[at].child[i] as usize);
            }
            if at == 0 || c.nodes[at].player as usize != self.chart_seat(c, seat) {
                continue;
            }
            let actions = l.solver.actions(id);
            let same = |a: &Action| c.step(at, a.kind, a.to as f32 * scale).filter(|x| x.1 < CLOSE);
            let like: Vec<Option<(usize, f32)>> = actions.iter().map(same).collect();
            let fits = off + off_depth(self.depth_for(seat), c.depth_bb, raises > 0) <= CLOSE;
            if let (Some(style), true) = (self.styles[seat], fits && like.iter().all(|k| k.is_some())) {
                let (freq, ev) = (c.nodes[at].strategy(), c.nodes[at].values());
                let (mut p, mut v) = (vec![[0f32; N]; actions.len()], vec![[0f32; N]; actions.len()]);
                for (i, k) in like.iter().map(|k| k.unwrap().0).enumerate() {
                    v[i] = ev[k].map(|x| x * self.bb as f32);
                    // Two sizes can be the same one in the chart.
                    if !like[..i].iter().flatten().any(|x| x.0 == k) {
                        p[i] = freq[k];
                    }
                }
                for h in 0..N {
                    let all: f32 = p.iter().map(|r| r[h]).sum();
                    p.iter_mut().for_each(|r| r[h] = if all > 1e-6 { r[h] / all } else { 1.0 / actions.len() as f32 });
                }
                let moment = Moment { street: 0, raises, pot: 0, bb: self.bb };
                out.extend(style.play(&actions, &flat(&p), &flat(&v), moment).map(|q| (id, in_rows(&q))));
            }
            for (i, (k, o)) in like.iter().enumerate().filter_map(|(i, k)| Some((i, (*k)?))) {
                let next = c.nodes[at].child[k] as usize;
                if next != 0 {
                    let is_raise = actions[i].kind.aggressive() as usize;
                    open.push((nd.first_child as usize + i, next, raises + is_raise, sizes_off(off, actions[i], o)));
                }
            }
        }
        out
    }

    /// The same situation with only some of the players; the others count as
    /// folded and leave their chips behind.
    fn reduced_spot(&self, keep: &[usize]) -> (Spot, Vec<usize>) {
        let b = &self.betting;
        let k = keep.len();
        let idx = |seat: usize| keep.iter().position(|&x| x == seat);
        let bits = |m: u8| (0..k).filter(|&i| m & (1 << keep[i]) != 0).fold(0u8, |a, i| a | 1 << i);
        let mut nb = b.clone();
        nb.n = k;
        nb.stacks = [0; MAX_PLAYERS];
        nb.commit = [0; MAX_PLAYERS];
        nb.earlier = [0; MAX_PLAYERS];
        for (i, &s) in keep.iter().enumerate() {
            nb.stacks[i] = b.stacks[s];
            nb.commit[i] = b.commit[s];
        }
        nb.folded = 0;
        nb.acted = bits(b.acted);
        nb.ever = bits(b.ever);
        nb.next = b.next.and_then(idx);
        nb.left_out = (0..self.n).filter(|i| b.is_live(*i) && !keep.contains(i)).map(|i| b.stacks[i]).max().unwrap_or(0);
        let to = |x: u8| idx(x as usize).map(|v| v as u8).unwrap_or(255);
        let line = Line {
            raises: self.line.raises,
            callers: self.line.callers,
            raiser: self.line.raiser.and_then(|r| idx(r as usize)).map(|x| x as u8),
            raised: bits(self.line.raised),
            limped: self.line.limped,
            sb: to(self.line.sb),
            bb: to(self.line.bb),
        };
        let spot = Spot {
            betting: nb,
            line,
            dead: (0..self.n).filter(|i| !keep.contains(i)).map(|i| b.commit[i]).filter(|&x| x > 0).collect(),
            ranges: keep.iter().map(|&i| self.fair[i]).collect(),
            chip: self.chip,
            places: keep.iter().map(|&i| Place::of(i, self.n)).collect(),
            heads_up: self.n == 2,
        };
        (spot, keep.to_vec())
    }

    // --------------------------------------------------------------- insight

    /// Range-level balanced frequencies of the player to act, by kind of action
    /// (fold, check, call, bet, raise). What an onlooker would expect.
    pub fn expected_kinds(&mut self, lib: &Library) -> [f32; 5] {
        let mut out = [0f32; 5];
        let Some(seat) = self.betting.next else { return out };
        if self.street == 0 {
            self.locate(lib, None);
            let p = self.class_policy(lib);
            let c = &tables().combos;
            let r = &self.classes[seat];
            let mass: f32 = (0..N).map(|h| r[h] * c[h]).sum::<f32>().max(1e-9);
            for (a, row) in p.actions.iter().zip(&p.freq) {
                out[a.kind as usize] += (0..N).map(|h| r[h] * c[h] * row[h]).sum::<f32>() / mass;
            }
            return out;
        }
        if let Some(s) = self.post.as_mut() {
            let at = s.len();
            let (who, actions, p) = s.play_balanced(at);
            let r = &s.ranges_after(at)[who];
            let mass: f32 = r.iter().sum::<f32>().max(1e-12);
            for (i, a) in actions.iter().enumerate() {
                let row = &p[i * NUM_COMBOS..(i + 1) * NUM_COMBOS];
                out[a.kind as usize] += r.iter().zip(row).map(|(x, y)| x * y).sum::<f32>() / mass;
            }
        }
        out
    }

    /// Everybody's range at this moment: share of each combo still held.
    /// Folded players have none.
    pub fn ranges_now(&mut self) -> Vec<Vec<f32>> {
        let dead = cards_mask(&self.board);
        let mut out: Vec<Vec<f32>> = if self.street == 0 {
            self.classes.iter().map(|c| expand_range(c, dead)).collect()
        } else {
            let mut r = self.ranges.clone();
            if let Some(s) = self.post.as_mut() {
                for (k, x) in s.ranges_after(s.len()).into_iter().enumerate() {
                    r[self.seat_of[k]] = x;
                }
            }
            r
        };
        for i in 0..self.n {
            if !self.betting.is_live(i) {
                out[i].fill(0.0);
            }
        }
        out
    }

    /// Chance that `combo`, held by `seat`, wins at showdown against everybody
    /// still in the hand. Sampled boards and opponents, accurate to about 0.3%.
    pub fn hand_equity(&mut self, seat: usize, combo: usize) -> f32 {
        let live: Vec<usize> = (0..self.n).filter(|&i| i != seat && self.betting.is_live(i)).collect();
        let r = self.ranges_now();
        equity_vs_ranges(combo, &live.iter().map(|&i| r[i].as_slice()).collect::<Vec<_>>(), &self.board)
    }

    /// Everything about the decision of the player to act, for one hand.
    pub fn facts(&mut self, lib: &Library, combo: usize, wanted: Option<Action>) -> Facts {
        if self.street > 0 {
            let at = self.post.as_ref().map(|s| s.len()).unwrap_or(0);
            return self.facts_at(at, combo);
        }
        self.locate(lib, wanted);
        let answers = self.is_exploiting();
        let mut p = self.class_policy_of(lib, !answers);
        if let Some(w) = wanted.filter(|w| !p.actions.contains(w)) {
            self.add_option(&mut p, w, lib);
        }
        let (seat, h) = (p.seat, CLASS_OF[combo] as usize);
        let r = self.classes[seat];
        let eq = self.class_equity(seat);
        let response: Vec<Option<Response>> = (0..p.actions.len())
            .map(|i| p.actions[i].kind.aggressive().then(|| self.class_response(lib, &p, i, h)).flatten())
            .collect();
        if let Some(worth) = response.last().and_then(|x| self.worth_of_odd_shove(&p, x.as_ref()?)) {
            let (last, chart) = p.ev.split_last_mut().expect("a shove");
            let best = if answers { f32::INFINITY } else { chart.iter().map(|e| e[h]).fold(f32::MIN, f32::max) };
            last[h] = worth.min(best);
        }
        let equities = (0..self.n)
            .map(|q| {
                if !self.betting.is_live(q) {
                    return vec![0.0; NUM_COMBOS];
                }
                let e = if q == seat {
                    eq
                } else {
                    class_share(&(0..self.n).filter(|&j| j != q && self.betting.is_live(j)).map(|j| &self.classes[j]).collect::<Vec<_>>())
                };
                (0..NUM_COMBOS).map(|k| e[CLASS_OF[k] as usize]).collect()
            })
            .collect();
        let bb = self.bb as f32;
        let b = &self.betting;
        let rivals = self.rivals(seat);
        let error_in_pots = match self.line.raises {
            0 | 1 if rivals.len() > 1 => flop_error_in_pots::AGAINST_SEVERAL,
            0 | 1 => flop_error_in_pots::AGAINST_ONE,
            _ if self.n > 2 => flop_error_in_pots::RERAISED,
            _ => flop_error_in_pots::RERAISED_HEADS_UP,
        };
        let flop_error = error_in_pots * (self.pot() + b.to_call(seat)) as f32;
        let plays_on = b.call_to(seat) < b.max_to(seat) && rivals.iter().any(|&i| b.behind(i) > 0);
        let noise = |i: usize| {
            if p.added && i + 1 == p.actions.len() && p.actions[i].kind.aggressive() {
                return (0.1 * bb).hypot(0.03 * p.ev[i][h]);
            }
            let is_quick = answers || p.added && i + 1 == p.actions.len() || p.source == Source::Solver;
            let solved = bb * if is_quick { 0.06 } else { 0.03 };
            let is_passive = matches!(p.actions[i].kind, Kind::Call | Kind::Check);
            if is_passive && plays_on { solved.hypot(flop_error) } else { solved }
        };
        let reach = self.ranges_now();
        let equity = match rivals.len() {
            1 => eq[h],
            _ => equity_vs_ranges(combo, &rivals.iter().map(|&i| reach[i].as_slice()).collect::<Vec<_>>(), &[]),
        };
        Facts {
            actor: seat,
            pot: self.pot(),
            to_call: self.betting.to_call(seat),
            ev: p.actions.iter().zip(&p.ev).map(|(a, e)| e[h].max(least_value(*a, self.betting.commit[seat]))).collect(),
            noise: (0..p.actions.len()).map(noise).collect(),
            freq: p.freq.iter().map(|f| f[h]).collect(),
            range_freq: p.freq.iter().map(|f| mean(&r, f)).collect(),
            response,
            equity,
            range_equity: mean(&r, &eq),
            reach,
            equities,
            strategy: spread_classes(&p).freq,
            actions: p.actions,
        }
    }

    fn worth_of_odd_shove(&self, p: &ClassPolicy, answers: &Response) -> Option<f32> {
        let (b, seat) = (&self.betting, p.seat);
        let a = p.actions.last().filter(|a| p.added && a.kind.aggressive() && a.to >= b.max_to(seat))?;
        let live: Vec<usize> = (0..self.n).filter(|&i| i != seat && b.is_live(i)).collect();
        if live.iter().any(|&i| b.behind(i) == 0) {
            return None;
        }
        let likely = self.rivals(seat);
        let mean = |f: &dyn Fn(i32, usize) -> i32| likely.iter().map(|&i| f(a.to.min(b.stacks[i]), i) as f32).sum::<f32>() / likely.len() as f32;
        let (risk, cost) = (mean(&|to, _| to - b.commit[seat]), mean(&|to, i| to - b.commit[i]));
        let pot = self.pot() as f32;
        Some(answers.fold * pot + (1.0 - answers.fold) * (answers.equity_called * (pot + risk + cost) - risk))
    }

    /// Makes sure that what a player did is among the options.
    fn add_option(&mut self, p: &mut ClassPolicy, w: Action, lib: &Library) {
        let near = most_like(&w, &p.actions).filter(|_| w.kind.aggressive());
        if let Some(ev) = self.compared(p, w, lib) {
            p.actions.push(w);
            p.freq.push([0.0; N]);
            p.ev.push(ev);
            p.added = true;
        } else if let Some(i) = near {
            // A size close to one in the chart counts as that one.
            p.actions[i] = w;
        } else {
            p.actions.push(w);
            p.freq.push([0.0; N]);
            p.ev.push(self.rough_call_value(p.seat));
        }
    }

    /// What an option the chart lacks is worth: the value of its closest relative
    /// in the chart plus what a quick solve finds between the two. That is never
    /// more than the best option in the chart: balanced play would not do without
    /// it otherwise.
    fn compared(&mut self, p: &ClassPolicy, w: Action, lib: &Library) -> Option<Row> {
        if let Book::Live(l) = &mut self.book {
            l.refresh();
        }
        let Book::Live(l) = &self.book else { return None };
        let fair = l.base.map(|(chart, node)| self.chart_policy(lib, chart, node)).or_else(|| usual_play(l))?;
        let (menu, ev) = (l.solver.actions(l.node), l.solver.values(l.node));
        let new = menu.iter().position(|a| *a == w)?;
        let is_usual = |a: &Action| !self.is_surprise(&fair, &self.fair[p.seat], *a);
        let (i, j) = relative(&p.actions, &menu, w, is_usual)?;
        let [new_ev, near_ev] = [new, j].map(|k| self.with_left_out(lib, l, p, menu[k], &ev[k]));
        let usual = l.balanced.iter().find(|x| x.0 == l.node).map(|x| &x.2);
        let best_of = |ev: &[Row], h: usize| ev.iter().map(|r| r[h]).fold(f32::MIN, f32::max);
        let mut out = p.ev[i];
        for h in 0..N {
            let best = if usual.is_none() { best_of(&p.ev, h) } else { f32::INFINITY };
            let mut gain = new_ev[h] - near_ev[h];
            if let Some(v) = usual.filter(|_| w.kind == Kind::Call) {
                let believable = (v[new][h] - v[j][h]).min(best_of(&fair.ev, h) - fair.ev[i][h]);
                gain = gain.min(believable);
            }
            out[h] = (out[h] + gain).min(best);
        }
        Some(out)
    }

    fn with_left_out(&self, lib: &Library, l: &Live, p: &ClassPolicy, a: Action, ev: &Row) -> Row {
        let left_out = self.answers_of_left_out(lib, l, p, a);
        let Some(first) = l.solver.child(l.node, a).filter(|_| !left_out.is_empty()) else { return *ev };
        let others = self.while_all_fold(&Tree::Habits(l), first, p.seat);
        let won = self.pot() as f32;
        std::array::from_fn(|h| {
            let all_fold = |x: &[Answer]| self.reaction(x, h).map_or(1.0, |r| r.fold);
            let (here, more) = (all_fold(&others), all_fold(&left_out));
            if here > 0.995 {
                return ev[h];
            }
            let called = (ev[h] - here * won) / (1.0 - here);
            here * more * won + (1.0 - here * more) * called
        })
    }

    /// Before the flop: what two cards win against each player's range alone. 0
    /// for those who are out and for `seat` itself; empty after the flop.
    pub fn against_each(&self, seat: usize, combo: usize) -> Vec<f32> {
        if self.street > 0 {
            return vec![];
        }
        let h = CLASS_OF[combo] as usize;
        (0..self.n)
            .map(|i| if i == seat || !self.betting.is_live(i) { 0.0 } else { class_share(&[&self.classes[i]])[h] })
            .collect()
    }

    /// Postflop: facts for the decision after `upto` actions of this street.
    /// Seats in the result are table seats.
    pub fn facts_at(&mut self, upto: usize, combo: usize) -> Facts {
        let s = self.post.as_mut().expect("a street with decisions");
        let mut f = s.facts(upto, combo);
        let place = |v: Vec<Vec<f32>>| {
            let mut out = vec![vec![0f32; NUM_COMBOS]; self.n];
            for (k, x) in v.into_iter().enumerate() {
                out[self.seat_of[k]] = x;
            }
            out
        };
        f.reach = place(f.reach);
        f.equities = place(f.equities);
        f.actor = self.seat_of[f.actor];
        let commit = self.committed(upto, f.actor);
        for (x, a) in f.ev.iter_mut().zip(&f.actions) {
            *x = x.max(least_value(*a, commit));
        }
        for i in 0..self.n {
            // A player who has folded by then has no range any more.
            if f.equities[i].iter().all(|&x| x == 0.0) {
                f.reach[i].fill(0.0);
            }
        }
        f
    }

    /// What a table seat had put in on this street before action `upto`.
    fn committed(&self, upto: usize, seat: usize) -> i32 {
        let s = self.post.as_ref().expect("a street with decisions");
        s.actions_before(upto).filter(|(who, _)| self.seat_of[*who] == seat).last().map_or(0, |(_, a)| a.to)
    }

    pub fn source(&self) -> Source {
        match self.book {
            Book::Chart { .. } if self.street == 0 => Source::Chart,
            Book::Live(ref l) if self.street == 0 && l.base.is_some() => Source::Chart,
            _ => Source::Solver,
        }
    }

    pub fn street_len(&self) -> usize {
        self.post.as_ref().map(|s| s.len()).unwrap_or(0)
    }

    /// Whether somebody had to act after the first `upto` actions of the street.
    pub fn is_decision(&self, upto: usize) -> bool {
        self.post.as_ref().is_some_and(|s| upto <= s.len() && s.is_decision(upto))
    }

    pub fn players_in_solve(&self) -> usize {
        self.seat_of.len()
    }

    /// What follows a preflop raise, for one hand class; see `Street::facts`.
    fn class_response(&self, lib: &Library, p: &ClassPolicy, action: usize, h: usize) -> Option<Response> {
        let mut answers = self.balanced_answers(lib, p, action)?;
        if let Book::Live(l) = &self.book {
            let menu = l.solver.actions(l.node);
            let near = most_like(&p.actions[action], &menu).and_then(|i| l.solver.child(l.node, menu[i]));
            let habits = near.map_or(vec![], |first| self.while_all_fold(&Tree::Habits(l), first, p.seat));
            for x in habits.into_iter().filter(|x| self.exploit && self.styles[x.who].is_some()) {
                answers.iter_mut().filter(|y| y.who == x.who).for_each(|y| *y = x.clone());
            }
        }
        self.reaction(&answers, h)
    }

    /// The same if everybody plays balanced.
    fn balanced_answers(&self, lib: &Library, p: &ClassPolicy, action: usize) -> Option<Vec<Answer>> {
        let l = match &self.book {
            Book::Unknown => return None,
            Book::Chart { chart, node } if !self.knows_all_answers(lib, (*chart, *node), p.actions[action]) => return None,
            Book::Chart { chart, node } => return self.answers_in_chart(lib, (*chart, *node), p, action),
            Book::Live(l) => l,
        };
        let is_added = p.added && action + 1 == p.actions.len();
        if let Some(base) = l.base.filter(|base| !is_added && self.knows_all_answers(lib, *base, p.actions[action])) {
            return self.answers_in_chart(lib, base, p, action);
        }
        if let Some(usual) = l.usual.as_ref().filter(|_| l.base.is_none() && l.steps.is_empty() && !is_added) {
            return usual.answers.get(action)?.clone();
        }
        let mut all = self.answers_of_left_out(lib, l, p, p.actions[action]);
        all.extend(self.while_all_fold(&Tree::Live(l), l.solver.child(l.node, p.actions[action])?, p.seat));
        Some(all)
    }

    fn answers_in_chart(&self, lib: &Library, (chart, node): (usize, usize), p: &ClassPolicy, action: usize) -> Option<Vec<Answer>> {
        // Menu entries may have been merged or dropped: match by order of size
        // among raises.
        let c = &lib.charts[chart];
        let rank = p.actions[..action].iter().filter(|a| a.kind.aggressive()).count();
        let i = (0..c.nodes[node].actions.len()).filter(|&i| c.nodes[node].actions[i].kind.aggressive()).nth(rank)?;
        Some(self.while_all_fold(&Tree::Chart(c), c.nodes[node].child[i] as usize, p.seat))
    }

    fn knows_all_answers(&self, lib: &Library, (chart, node): (usize, usize), a: Action) -> bool {
        let Some(seat) = self.betting.next.filter(|_| a.kind.aggressive()) else { return true };
        let c = &lib.charts[chart];
        let Some((i, _)) = c.step(node, a.kind, a.to as f32 * CHART_BB as f32 / self.bb as f32) else { return false };
        let asked = (0..self.n).filter(|&j| j != seat && self.betting.is_live(j) && self.betting.behind(j) > 0).count();
        self.while_all_fold(&Tree::Chart(c), c.nodes[node].child[i] as usize, seat).len() == asked
    }

    fn answers_of_left_out(&self, lib: &Library, l: &Live, p: &ClassPolicy, a: Action) -> Vec<Answer> {
        let near = most_like(&a, &p.actions[..p.actions.len() - p.added as usize]);
        let (Some(near), true) = (near, a.kind.aggressive()) else { return vec![] };
        let Some(base) = l.base else {
            let here = l.solver.child(l.node, a).map_or(vec![], |id| self.while_all_fold(&Tree::Live(l), id, p.seat));
            let Some(alike) = here.iter().find(|x| self.betting.ever & (1 << x.who) == 0) else { return vec![] };
            let is_asked = |&i: &usize| i != p.seat && self.betting.is_live(i) && self.betting.behind(i) > 0 && !l.seats.contains(&i);
            return (0..self.n).filter(is_asked).map(|who| Answer { who, ..alike.clone() }).collect();
        };
        let mut out = self.answers_in_chart(lib, base, p, near).unwrap_or_default();
        out.retain(|x| !l.seats.contains(&x.who));
        let next = l.solver.child(l.node, a).and_then(|id| Tree::Live(l).decision(id, self.n));
        if let Some(next) = next.filter(|x| self.betting.ever & (1 << x.who) == 0) {
            for x in out.iter_mut() {
                let often = |y: &Answer| y.fold().map_or(0.0, |f| mean(&self.classes[x.who], f));
                if (a.to > p.actions[near].to && often(&next) > often(x)) || (a.to < p.actions[near].to && often(&next) < often(x)) {
                    *x = Answer { who: x.who, ..next.clone() };
                }
            }
        }
        out
    }

    fn while_all_fold(&self, tree: &Tree, start: usize, seat: usize) -> Vec<Answer> {
        let mut out: Vec<Answer> = vec![];
        let mut id = start;
        while let Some(x) = tree.decision(id, self.n).filter(|x| x.who != seat) {
            let Some(f) = x.acts.iter().position(|a| a.kind == Kind::Fold) else { break };
            id = x.next[f];
            out.push(x);
        }
        out
    }

    fn reaction(&self, answers: &[Answer], h: usize) -> Option<Response> {
        let t = tables();
        let mut out = Response::default();
        let (mut still, mut called, mut folded) = (1f32, 0f32, 0f32);
        for Answer { who, acts, play, .. } in answers {
            let held = &self.classes[*who];
            let folds = &play[acts.iter().position(|a| a.kind == Kind::Fold)?];
            let (mut fw, mut sw, mut rw) = ([0f32; N], [0f32; N], 0f32);
            let (mut fs, mut ss) = (0f32, 0f32);
            for k in 0..N {
                let w = held[k] * t.deal[h * N + k];
                fw[k] = held[k] * folds[k];
                sw[k] = held[k] * (1.0 - folds[k]);
                fs += w * folds[k];
                ss += w * (1.0 - folds[k]);
                rw += w * (0..acts.len()).filter(|&i| acts[i].kind.aggressive()).map(|i| play[i][k]).sum::<f32>();
            }
            let all = (fs + ss).max(1e-12);
            out.raise += still * rw / all;
            out.equity_called += still * ss / all * class_share(&[&sw])[h];
            out.equity_folded += still * fs / all * class_share(&[&fw])[h];
            called += still * ss / all;
            folded += still * fs / all;
            still *= fs / all;
        }
        if answers.is_empty() {
            return None;
        }
        out.fold = still;
        out.equity_called = if called > 1e-9 { out.equity_called / called } else { 0.0 };
        out.equity_folded = if folded > 1e-9 { out.equity_folded / folded } else { 0.0 };
        Some(out)
    }
}

/// Where preflop strategies come from.
enum Tree<'a> {
    Chart(&'a Chart),
    Live(&'a Live),
    /// A quick solve once it assumes habits.
    Habits(&'a Live),
}

#[derive(Clone)]
struct Answer {
    who: usize,
    acts: Vec<Action>,
    play: Vec<Row>,
    next: Vec<usize>,
}

impl Answer {
    fn fold(&self) -> Option<&Row> {
        self.acts.iter().position(|a| a.kind == Kind::Fold).map(|i| &self.play[i])
    }
}

impl Tree<'_> {
    fn decision(&self, id: usize, players: usize) -> Option<Answer> {
        match self {
            // Charts have no entry (0) for what practically never happens.
            Tree::Chart(_) if id == 0 => None,
            Tree::Chart(c) => {
                let nd = &c.nodes[id];
                let seat = nd.player as usize;
                let seat = if c.players == players || seat < 2 { seat } else { seat + players - c.players };
                Some(Answer { who: seat, acts: nd.actions.clone(), play: nd.strategy(), next: nd.child.iter().map(|&x| x as usize).collect() })
            }
            Tree::Live(l) | Tree::Habits(l) => {
                let nd = &l.solver.nodes[id];
                if nd.kind != PKind::Decision {
                    return None;
                }
                let first = nd.first_child as usize;
                let kept = l.balanced.iter().find(|x| x.0 == id && matches!(self, Tree::Live(_)));
                Some(Answer {
                    who: l.seats[nd.player as usize],
                    acts: l.solver.actions(id),
                    play: kept.map_or_else(|| l.solver.average(id), |x| x.1.clone()),
                    next: (first..first + nd.num_actions as usize).collect(),
                })
            }
        }
    }
}

fn relative(chart: &[Action], live: &[Action], w: Action, is_usual: impl Fn(&Action) -> bool) -> Option<(usize, usize)> {
    let raise = Action::new(Kind::Raise, w.to);
    let others: Vec<Action> = live.iter().map(|a| if *a == w { Action::new(Kind::Check, -1) } else { *a }).collect();
    let pair = most_like(&raise, chart).filter(|&i| is_usual(&chart[i]));
    pair.and_then(|i| Some((i, most_like(&chart[i], &others)?))).or_else(|| {
        let passive = |m: &[Action]| m.iter().position(|a| a.kind == Kind::Fold || (a.kind == Kind::Check && a.to >= 0));
        Some((passive(chart)?, passive(&others)?))
    })
}

/// How often somebody who holds `r` does what each of their hands does this
/// `often`, as seen by every hand of another player.
fn share_that(r: &Row, often: &Row) -> Row {
    let t = tables();
    let (mut all, mut some) = ([0f32; N], [0f32; N]);
    let mut does = *r;
    does.iter_mut().zip(often).for_each(|(x, p)| *x *= p);
    mat_vec(&t.deal_cols, r, &mut all);
    mat_vec(&t.deal_cols, &does, &mut some);
    some.iter_mut().zip(&all).for_each(|(x, a)| *x = if *a > 1e-12 { *x / a } else { 1.0 });
    some
}

/// Unusual sizes matter less the longer ago they were chosen.
fn sizes_off(before: f32, a: Action, off: f32) -> f32 {
    if a.kind.aggressive() { off + before / 2.0 } else { before }
}

fn off_depth(depth: f32, chart_depth: f32, is_raised: bool) -> f32 {
    (if is_raised { 0.56 } else { 0.35 }) * (depth / chart_depth).ln().abs()
}

/// What is left of a range after an action that each hand takes this often.
fn narrow(r: &mut Row, often: &Row) {
    r.iter_mut().zip(often).for_each(|(x, p)| *x *= p);
    let peak = r.iter().cloned().fold(0.0, f32::max);
    if peak <= 0.0 {
        r.fill(1.0);
    } else if peak < 0.02 {
        r.iter_mut().for_each(|x| *x /= peak);
    }
}

/// Raw equity of every class against one or more independent ranges.
pub fn class_share(ranges: &[&Row]) -> Row {
    let t = tables();
    let mut out = [0.5f32; N];
    match ranges.len() {
        0 => out = [1.0; N],
        1 => {
            let (mut num, mut den) = ([0f32; N], [0f32; N]);
            mat_vec(&t.deal_eq_cols, ranges[0], &mut num);
            mat_vec(&t.deal_cols, ranges[0], &mut den);
            for h in 0..N {
                out[h] = if den[h] > 1e-12 { num[h] / den[h] } else { 0.5 };
            }
        }
        _ => multiway_share(&ranges.iter().map(|r| &r[..]).collect::<Vec<_>>(), &mut out),
    }
    out
}

fn usual_play(l: &Live) -> Option<ClassPolicy> {
    l.usual.as_ref().filter(|_| l.steps.is_empty()).map(|x| x.play.clone())
}

fn spread_classes(p: &ClassPolicy) -> Policy {
    let wide = |rows: &[Row]| -> Vec<f32> {
        rows.iter().flat_map(|r| (0..NUM_COMBOS).map(move |c| r[CLASS_OF[c] as usize])).collect()
    };
    Policy { seat: p.seat, actions: p.actions.clone(), freq: wide(&p.freq), ev: wide(&p.ev), source: p.source }
}

fn mean(held: &Row, row: &Row) -> f32 {
    let c = &tables().combos;
    let all: f32 = (0..N).map(|h| held[h] * c[h]).sum();
    (0..N).map(|h| held[h] * c[h] * row[h]).sum::<f32>() / all.max(1e-9)
}

/// `p` after a change of its log-odds by `d`.
fn shift_odds(p: f32, d: f32) -> f32 {
    let p = p.clamp(0.005, 0.995);
    (1.0 / (1.0 + (1.0 - p) / p * (-d).exp())).clamp(0.005, 0.995)
}

/// How somebody plays who faces a bet before the flop and takes some kinds of
/// action more or less often than balanced play (`shifts`, in log-odds).
/// Balanced play is `p`, the options are worth `ev`, and `held` is what the
/// player has.
fn habitual(shifts: &[(u8, f32)], kinds: &[Kind], p: &[Row], ev: &[Row], held: &Row, bb: i32) -> Option<Vec<Row>> {
    let c = &tables().combos;
    let w: Vec<f32> = (0..N).map(|h| held[h] * c[h]).collect();
    let mass: f32 = w.iter().sum();
    if !kinds.contains(&Kind::Fold) || mass <= 1.0 || shifts.iter().all(|x| x.1 == 0.0) {
        return None;
    }
    let usual = |mask: u8| -> f32 {
        let rows = (0..kinds.len()).filter(|&i| mask & (1 << kinds[i] as u8) != 0);
        rows.map(|i| w.iter().zip(&p[i]).map(|(w, p)| w * p).sum::<f32>()).sum::<f32>() / mass
    };
    let mut goals: Vec<(u8, f32)> = shifts.iter().map(|&(m, d)| (m, shift_odds(usual(m), d))).collect();
    if let [fold, raise] = &mut goals[..] {
        // Folding more leaves less room for raises.
        raise.1 = raise.1.min(0.9 * (1.0 - fold.1));
    }
    let tilt = Tilt::new(&flat(p), &flat(ev), kinds, EASILY_OVERLOOKED_BB * bb as f32);
    Some(in_rows(&tilt.apply(&tilt.fit(&w, &goals))))
}

fn never_above_what_is_used(p: &[Row], mut ev: Vec<Row>) -> Vec<Row> {
    for h in 0..N {
        let used: f32 = p.iter().zip(&ev).map(|(p, v)| p[h] * v[h]).sum();
        ev.iter_mut().for_each(|v| v[h] = v[h].min(used));
    }
    ev
}

/// Second phase of a live preflop solve; see `Street::exploit`. What habits have
/// to do with what everybody holds already counts from here on as well.
fn exploit_preflop(l: &mut Live, shifts: &[Shifts], styles: &[Option<Style>], adapts: u8, bb: i32) {
    l.solver.compute_values();
    let is_sure = styles.iter().any(|s| s.is_some());
    let mut models = vec![];
    // Walk the tree with everybody's reach, remembering who has raised and who
    // has had a decision.
    let mut todo = vec![(0usize, l.known.clone(), l.solver.root_raises as usize, l.raised, 0u8)];
    while let Some((id, reach, raises, raised, decided)) = todo.pop() {
        let nd = l.solver.nodes[id].clone();
        if nd.kind != PKind::Decision {
            l.solver.settle_shares(id, &reach, |me, other, equity, behind| match styles[l.seats[other]] {
                Some(style) if adapts & (1 << l.seats[me]) != 0 => style.edge(equity, behind),
                _ => 0.0,
            });
            continue;
        }
        let me = nd.player as usize;
        let actions = l.solver.actions(id);
        let mut p = l.solver.average(id);
        let values = never_above_what_is_used(&p, l.solver.values(id));
        let (habit, sure) = if let Some(style) = styles[l.seats[me]] {
            // Without a chart only their first reaction can be told. Further on
            // this solve has seen too few hands to know what they would do there,
            // and the best answer to that would be to steer for it.
            let in_chart = l.replies.iter().find(|x| x.0 == id).map(|x| x.1.clone());
            let is_first = decided & (1 << me) == 0;
            // Before the flop habits do not depend on the pot.
            let at = Moment { street: 0, raises, pot: 0, bb };
            let has_call = actions.iter().any(|a| matches!(a.kind, Kind::Call | Kind::Check));
            let here = || has_call.then(|| style.play(&actions, &flat(&p), &flat(&values), at)).flatten().map(|q| in_rows(&q));
            (in_chart.or_else(|| is_first.then(here).flatten()), 1.0)
        } else {
            let kinds: Vec<Kind> = actions.iter().map(|a| a.kind).collect();
            let goals = shifts[l.seats[me]].before_flop(raises, raised & (1 << me) != 0);
            (habitual(&goals, &kinds, &p, &values, &reach[me], bb), MODEL_WEIGHT)
        };
        if let Some(q) = habit {
            p.iter_mut().flatten().zip(q.iter().flatten()).for_each(|(p, q)| *p += sure * (q - *p));
            models.push((id, sure, q));
        } else if is_sure && adapts & (1 << l.seats[me]) == 0 {
            // Nobody else knows about these styles. What they do later on must not
            // be an answer to somebody who makes use of them.
            models.push((id, 1.0, p.clone()));
        }
        for (i, a) in actions.iter().enumerate() {
            let mut r = reach.clone();
            r[me].iter_mut().zip(&p[i]).for_each(|(x, p)| *x *= p);
            let up = a.kind.aggressive();
            todo.push((nd.first_child as usize + i, r, raises + up as usize, raised | (up as u8) << me, decided | 1 << me));
        }
    }
    l.balanced = l.solver.decisions().into_iter().map(|id| (id, l.solver.average(id), l.solver.values(id))).collect();
    l.solver.ranges = l.known.clone();
    l.solver.doubt = None;
    for (id, sure, m) in models {
        l.solver.set_model(id, sure, m);
    }
    l.solver.restart_average(0.25);
}

impl Live {
    /// Makes sure that the values belong to the current strategy.
    fn refresh(&mut self) {
        if self.valued_at != self.solver.iterations {
            self.solver.compute_values();
            self.valued_at = self.solver.iterations;
        }
    }
}

/// Bends the chart's answer towards what habits make better. A quick solve
/// without (`before`) and with the habits (`live`) says how much each option
/// gains or loses; `share` allows for players it left out.
///
/// Where the chart mixes, small gains decide, so gains as small as the error of
/// two quick solves do not count. Options that cost more than `most` in balanced
/// play stay out of the question, which bounds what a wrong read can cost.
fn lean(chart: &mut ClassPolicy, live: &ClassPolicy, before: &[Row], share: f32, most: f32, bb: f32) {
    let a = chart.actions.len();
    let like: Vec<Option<usize>> = chart.actions.iter().map(|x| most_like(x, &live.actions)).collect();
    for h in 0..N {
        let usual: Vec<f32> = chart.ev.iter().map(|r| r[h]).collect();
        let best = usual.iter().cloned().fold(f32::MIN, f32::max);
        for (i, l) in like.iter().enumerate() {
            let gain = l.map_or(0.0, |j| share * (live.ev[j][h] - before[j][h]));
            chart.ev[i][h] += gain.signum() * (gain.abs() - UNSURE * bb).max(0.0);
        }
        let allowed: Vec<bool> = usual.iter().map(|&x| x >= best - most * bb).collect();
        let top = (0..a).filter(|&i| allowed[i]).map(|i| chart.ev[i][h]).fold(f32::MIN, f32::max);
        let mut sum = 0.0;
        for i in 0..a {
            let f = &mut chart.freq[i][h];
            *f = if allowed[i] { (0.9 * *f + 0.1 / a as f32) * ((chart.ev[i][h] - top) / (0.04 * bb)).exp() } else { 0.0 };
            sum += *f;
        }
        chart.freq.iter_mut().for_each(|r| r[h] /= sum);
    }
}

/// Bet-size menus for two players from rich to lean, by street.
fn menus(street: u8) -> Vec<TreeConfig> {
    let z = Sizes::none;
    let s = Sizes::new;
    let make = |a: Sizes, b: Sizes, c: Sizes, k: u8| TreeConfig { sizes: [z(), a, b, c], bet_streets: k };
    let rv = || s(&[0.8], &[], 1, 0.9);
    match street {
        1 => vec![
            make(s(&[0.33, 0.75, 1.3], &[0.6], 3, 1.0), s(&[0.6, 1.2], &[0.7], 2, 0.9), s(&[0.75, 1.3], &[0.8], 2, 0.9), 3),
            make(s(&[0.33, 0.75], &[0.6], 3, 1.0), s(&[0.6, 1.2], &[0.7], 2, 0.9), s(&[0.75, 1.3], &[0.8], 2, 0.9), 3),
            make(s(&[0.33, 0.75], &[0.6], 3, 1.0), s(&[0.75], &[0.7], 2, 0.9), rv(), 3),
            make(s(&[0.33, 0.75], &[0.6], 3, 1.0), s(&[0.75], &[], 1, 0.9), rv(), 3),
            make(s(&[0.33, 0.75], &[0.6], 2, 1.0), s(&[0.75], &[], 1, 0.9), rv(), 2),
            make(s(&[0.5], &[0.6], 2, 0.9), s(&[0.7], &[], 1, 0.9), rv(), 2),
            make(s(&[0.33, 0.75], &[0.6], 2, 0.9), rv(), rv(), 1),
            make(s(&[0.5], &[0.6], 2, 0.9), rv(), rv(), 1),
            make(s(&[0.6], &[], 1, 0.9), rv(), rv(), 1),
            make(s(&[0.6], &[], 1, 0.0), rv(), rv(), 1),
        ],
        2 => vec![
            make(z(), s(&[0.4, 0.8, 1.4], &[0.7], 3, 1.2), s(&[0.6, 1.2], &[0.8], 2, 1.0), 3),
            make(z(), s(&[0.6, 1.2], &[0.7], 3, 1.0), s(&[0.6, 1.2], &[0.8], 2, 1.0), 3),
            make(z(), s(&[0.6, 1.2], &[0.7], 2, 0.9), rv(), 3),
            make(z(), s(&[0.75], &[0.7], 2, 0.9), rv(), 3),
            make(z(), s(&[0.7], &[], 1, 0.9), rv(), 3),
            make(z(), s(&[0.5, 1.0], &[0.7], 2, 0.9), rv(), 1),
            make(z(), s(&[0.7], &[0.7], 2, 0.9), rv(), 1),
            make(z(), s(&[0.7], &[], 1, 0.9), rv(), 1),
            make(z(), s(&[0.7], &[], 1, 0.0), rv(), 1),
        ],
        _ => vec![
            make(z(), z(), s(&[0.33, 0.66, 1.0, 1.5], &[0.5, 1.0], 3, 3.0), 1),
            make(z(), z(), s(&[0.33, 0.75, 1.5], &[0.8], 3, 2.5), 1),
            make(z(), z(), s(&[0.4, 0.75, 1.25], &[0.8], 2, 1.5), 1),
            make(z(), z(), s(&[0.5, 1.0], &[0.8], 2, 1.2), 1),
            make(z(), z(), s(&[0.75], &[0.8], 2, 1.0), 1),
            make(z(), z(), s(&[0.75], &[], 1, 0.9), 1),
            make(z(), z(), s(&[0.75], &[], 1, 0.0), 1),
        ],
    }
}

fn raised_flop_menus() -> Vec<TreeConfig> {
    let s = Sizes::new;
    let flops = [s(&[0.33, 0.75], &[0.6], 3, 1.0), s(&[0.33, 0.75], &[0.6], 2, 1.0), s(&[0.5], &[0.6], 2, 0.9)];
    flops.map(|flop| TreeConfig { sizes: [Sizes::none(), flop, s(&[0.75], &[1.0], 2, 0.9), s(&[0.8], &[1.0], 2, 0.9)], bet_streets: 3 }).to_vec()
}

/// The same for more players (`examples/crowd.rs`). Raises matter more than
/// a second size, and the next street more than either.
fn crowd_menus(street: u8) -> Vec<TreeConfig> {
    let z = Sizes::none;
    let s = Sizes::new;
    let make = |a: Sizes, b: Sizes, c: Sizes, k: u8| TreeConfig { sizes: [z(), a, b, c], bet_streets: k };
    let rv = || s(&[0.8], &[], 1, 0.9);
    let tn = || s(&[0.75], &[], 1, 0.9);
    match street {
        1 => vec![
            make(s(&[0.33, 0.75], &[0.6], 2, 1.0), tn(), rv(), 2),
            make(s(&[0.6], &[0.6], 2, 1.0), tn(), rv(), 2),
            make(s(&[0.6], &[0.6], 2, 1.0), rv(), rv(), 1),
            make(s(&[0.33, 0.75], &[], 1, 0.0), rv(), rv(), 1),
            make(s(&[0.6], &[], 1, 0.0), rv(), rv(), 1),
        ],
        2 => vec![
            make(z(), s(&[0.5, 1.0], &[0.7], 2, 1.0), rv(), 3),
            make(z(), s(&[0.75], &[0.7], 2, 1.0), rv(), 3),
            make(z(), s(&[0.75], &[0.7], 2, 1.0), rv(), 2),
            make(z(), s(&[0.5, 1.0], &[], 1, 0.0), rv(), 2),
            make(z(), s(&[0.75], &[], 1, 0.0), rv(), 2),
        ],
        _ => vec![
            make(z(), z(), s(&[0.33, 0.75, 1.5], &[0.8], 2, 1.5), 3),
            make(z(), z(), s(&[0.5, 1.0], &[0.8], 2, 1.2), 3),
            make(z(), z(), s(&[0.75], &[0.8], 2, 1.0), 3),
            make(z(), z(), s(&[0.5, 1.0], &[], 1, 0.0), 3),
            make(z(), z(), s(&[0.75], &[], 1, 0.0), 3),
        ],
    }
}

fn crowd_menu(root: &Root, size: isize) -> TreeConfig {
    let mut all = crowd_menus(root.street);
    let last = all.len() - 1;
    let i = all.iter().position(|m| crate::tree::Tree::build_within(root, m, &[], size).is_some());
    all.swap_remove(i.unwrap_or(last))
}

fn best_menu(root: &Root, limits: &Limits, hands: usize) -> TreeConfig {
    let mut all = menus(root.street);
    let fits = |m: &TreeConfig, limit: f64| affordable(root, m, hands.max(60), limit);
    let usual = all.iter().position(|m| fits(m, limits.post[root.street as usize])).unwrap_or(all.len() - 1);
    let is_raised_later = all[usual].sizes[root.street as usize + 1..].iter().all(|s| s.max_raises > 1);
    if root.street == 1 && !is_raised_later {
        if let Some(m) = raised_flop_menus().into_iter().find(|m| fits(m, limits.raised_flop)) {
            return m;
        }
    }
    all.swap_remove(usual)
}

/// Equity of one hand against independent ranges, by sampling.
pub fn equity_vs_ranges(combo: usize, ranges: &[&[f32]], board: &[Card]) -> f32 {
    use crate::cards::COMBOS;
    use crate::eval::{eval_suits, Suits};
    use crate::rng::Rng;
    let (a, b) = COMBOS[combo];
    let mine = card_bit(a) | card_bit(b) | cards_mask(board);
    // Cumulative weights for drawing opponents' hands.
    let draw: Vec<(Vec<u16>, Vec<f32>)> = ranges
        .iter()
        .map(|r| {
            let ids: Vec<u16> = (0..NUM_COMBOS).filter(|&c| r[c] > 0.0 && combo_mask(c) & mine == 0).map(|c| c as u16).collect();
            let mut sum = 0f32;
            let cum = ids.iter().map(|&c| { sum += r[c as usize]; sum }).collect();
            (ids, cum)
        })
        .collect();
    if draw.iter().any(|d| d.0.is_empty()) {
        return 0.5;
    }
    let mut rng = Rng::new(combo as u64 * 7919 + board.iter().fold(17, |m, &c| m * 53 + c as u64));
    let base = Suits::from_cards(board);
    let (mut won, mut count) = (0f64, 0u32);
    let mut tries = 0u32;
    while count < 30_000 && tries < 400_000 {
        tries += 1;
        let mut used = mine;
        let mut opp = [0usize; MAX_PLAYERS];
        let mut ok = true;
        for (j, (ids, cum)) in draw.iter().enumerate() {
            let x = rng.f32() * cum[cum.len() - 1];
            let c = ids[cum.partition_point(|&v| v <= x).min(ids.len() - 1)] as usize;
            if combo_mask(c) & used != 0 {
                ok = false;
                break;
            }
            used |= combo_mask(c);
            opp[j] = c;
        }
        if !ok {
            continue;
        }
        let mut s = base;
        for _ in board.len()..5 {
            loop {
                let c = rng.below(52) as Card;
                if used & card_bit(c) == 0 {
                    used |= card_bit(c);
                    s.add(c);
                    break;
                }
            }
        }
        let me = eval_suits(&s.with2(a, b));
        let (mut best, mut same) = (0u32, 0u32);
        for &c in &opp[..draw.len()] {
            let v = eval_suits(&s.with2(COMBOS[c].0, COMBOS[c].1));
            best = best.max(v);
            same += (v == me) as u32;
        }
        if me > best {
            won += 1.0;
        } else if me == best {
            won += 1.0 / (same + 1) as f64;
        }
        count += 1;
    }
    if count == 0 {
        0.5
    } else {
        (won / count as f64) as f32
    }
}

/// Giving up right after an action is always possible, so it cannot be worth
/// less than the chips it costs. `commit` is what the player has put in on this
/// street so far.
pub fn least_value(a: Action, commit: i32) -> f32 {
    if a.kind == Kind::Fold { 0.0 } else { (commit - a.to) as f32 }
}

/// Actions a player may choose from preflop when only the rules matter; used by
/// tests and tools.
pub fn preflop_menu(s: &Session, sizes: &PreflopSizes) -> Vec<Action> {
    match s.betting.next {
        Some(i) if s.street == 0 => menu(&s.betting, s.line, sizes, i, s.chip),
        _ => vec![],
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cards::*;
    use Kind::*;

    fn limits() -> Limits {
        Limits { post: [0.0, 6e4, 4e4, 4e4], raised_flop: 0.0, pre: 60, enough: [6, 40, 40, 40], crowd: (20_000, 2e7), rough: false }
    }

    fn combo(s: &str) -> usize {
        let c = parse_cards(s).unwrap();
        combo_index(c[0], c[1])
    }

    fn play(s: &mut Session, lib: &Library, line: &[(Kind, i32)]) {
        for &(kind, to) in line {
            let a = Action::new(kind, to);
            while !s.locate(lib, Some(a)) {
                s.run(7, 0.0);
            }
            s.act(a, lib);
        }
    }

    /// Whatever the player did is among the options, also where the chart has
    /// another size for it or no such option at all.
    #[test]
    fn the_action_taken_is_always_an_option() {
        let mut solver = PreflopSolver::new(
            &Spot::new_hand(&[20000; 2], 100, CHART_BB, 20),
            &PreflopSizes { limp: Limp::Never, ..crate::charts::chart_sizes(2, 100.0) },
            &Realization::zero(),
            &[],
            usize::MAX,
        );
        solver.run(20);
        solver.compute_values();
        let mut lib = Library::default();
        lib.add(crate::charts::Chart::from_solver(&solver, 100.0, 0.0));
        let hero = combo("Ah Js");
        for wanted in [Action::new(Raise, 1010), Action::new(Raise, 1100), Action::new(Raise, 1160), Action::new(Raise, 2500), Action::new(Raise, 10000)] {
            let mut s = Session::new(&[10000; 2], 50, 100, 10, limits(), 1);
            play(&mut s, &lib, &[(Raise, 250)]);
            while !s.locate(&lib, Some(wanted)) {
                s.run(7, 0.0);
            }
            let f = s.facts(&lib, hero, Some(wanted));
            assert!(f.actions.contains(&wanted), "{wanted:?} is not in {:?}", f.actions);
            assert!((f.freq.iter().sum::<f32>() - 1.0).abs() < 1e-3);
        }
        // A limp in a chart without limps.
        let mut s = Session::new(&[10000; 2], 50, 100, 10, limits(), 1);
        let limp = Action::new(Call, 100);
        while !s.locate(&lib, Some(limp)) {
            s.run(7, 0.0);
        }
        assert!(s.facts(&lib, hero, Some(limp)).actions.contains(&limp));
    }

    /// A chart that only has a fold for somebody is asked for nothing more.
    #[test]
    fn a_fold_without_alternatives_is_no_advice() {
        let no_room = PreflopSizes { max_callers: [7, 0, 0, 0, 0], all_in_callers: [7, 0, 0, 0, 0], ..crate::charts::chart_sizes(3, 20.0) };
        let mut solver = PreflopSolver::new(&Spot::new_hand(&[4000; 3], 100, CHART_BB, 20), &no_room, &Realization::zero(), &[], usize::MAX);
        solver.run(20);
        solver.compute_values();
        let mut lib = Library::default();
        lib.add(crate::charts::Chart::from_solver(&solver, 20.0, 0.0));
        let mut s = Session::new(&[2000; 3], 50, 100, 10, limits(), 1);
        play(&mut s, &lib, &[(Raise, 200)]);
        assert!(s.locate(&lib, None) && s.source() == Source::Chart, "the usual answer to a raise");
        play(&mut s, &lib, &[(Raise, 2000)]);
        while !s.locate(&lib, None) {
            s.run(7, 0.0);
        }
        assert_eq!(s.source(), Source::Solver);
        let p = s.policy(&lib, true, false).unwrap();
        assert_eq!(p.actions.iter().map(|a| a.kind).collect::<Vec<_>>(), [Fold, Call]);
        assert!(p.freq[combo("Ah As")] < 0.05 && p.freq[combo("7h 2s")] > 0.9);
    }

    /// A quick chart for three players, without measured realisation.
    fn three_handed() -> Library {
        three_handed_where(&Realization::zero())
    }

    fn three_handed_where(flops_are_worth: &Realization) -> Library {
        let mut lib = Library::default();
        lib.add(crate::charts::Chart::solve(3, 100.0, flops_are_worth, 60, 1e-4).0);
        lib
    }

    /// The button opens at a table of three. How often it raises, and whether
    /// habits had a say, when the blinds deviate by `shift`.
    fn button_opens(lib: &Library, shift: Shifts) -> (f32, bool) {
        let mut s = Session::new(&[10000; 3], 50, 100, 10, Limits::play(), 1);
        s.set_shifts(vec![shift, shift, Shifts::default()], 0b100);
        s.locate(lib, None);
        for slice in 0..8 {
            s.run(20, slice as f32 / 8.0);
        }
        let p = s.policy(lib, false, false).unwrap();
        assert_eq!(p.actions[0].kind, Fold);
        let folds = p.freq[..NUM_COMBOS].iter().sum::<f32>() / NUM_COMBOS as f32;
        (1.0 - folds, s.is_exploiting())
    }

    #[test]
    fn habits_change_who_opens_and_nothing_else_does() {
        let lib = three_handed();
        let (balanced, exploits) = button_opens(&lib, Shifts::default());
        assert!(!exploits);
        let mut chart = Session::new(&[10000; 3], 50, 100, 10, limits(), 1);
        assert!(chart.locate(&lib, None) && chart.source() == Source::Chart, "the chart answers at once");
        // Folding too much is punished by opening more, and entering too much by opening less.
        let (against_tight, exploits) = button_opens(&lib, Shifts { enter: -0.8, ..Shifts::default() });
        assert!(exploits && against_tight > balanced + 0.01, "{against_tight} against {balanced}");
        let (against_nits, _) = button_opens(&lib, Shifts { enter: -1.6, ..Shifts::default() });
        assert!(against_nits > balanced + 0.08, "{against_nits} against {balanced}");
        let (against_stations, _) = button_opens(&lib, Shifts { enter: 1.0, ..Shifts::default() });
        assert!(against_stations < balanced - 0.02, "{against_stations} against {balanced}");
        // Next to nothing changes next to nothing, apart from the odd hand that
        // this quickly made chart raises although it costs money.
        let (same, _) = button_opens(&lib, Shifts { enter: -0.01, ..Shifts::default() });
        assert!((same - balanced).abs() < 0.05, "{same} against {balanced}");
    }

    /// The button, who has the habits `shift`, opens. How many hands they are
    /// believed to hold, and how often the small blind (who knows about the
    /// habits) folds and raises again.
    fn against_the_button(lib: &Library, shift: Shifts) -> [f32; 3] {
        let mut s = Session::new(&[10000; 3], 50, 100, 10, Limits::play(), 1);
        s.set_shifts(vec![Shifts::default(), Shifts::default(), shift], 0b001);
        play(&mut s, lib, &[(Raise, 250)]);
        let held = s.classes[2].iter().zip(&tables().combos).map(|(x, c)| x * c).sum::<f32>();
        s.locate(lib, None);
        for slice in 0..8 {
            s.run(20, slice as f32 / 8.0);
        }
        let p = s.policy(lib, false, false).unwrap();
        assert_eq!((p.seat, p.actions[0].kind), (0, Fold));
        let often = |up: bool| -> f32 {
            let rows = (0..p.actions.len()).filter(|&i| if up { p.actions[i].kind.aggressive() } else { i == 0 });
            rows.map(|i| p.freq[i * NUM_COMBOS..(i + 1) * NUM_COMBOS].iter().sum::<f32>()).sum::<f32>() / NUM_COMBOS as f32
        };
        [held, often(false), often(true)]
    }

    #[test]
    fn an_opponents_habits_tell_what_they_hold() {
        let lib = three_handed_where(Realization::embedded());
        let [usual, folds, raises] = against_the_button(&lib, Shifts::default());
        // Somebody who opens too much holds more hands and gets more resistance.
        let [loose, less, _] = against_the_button(&lib, Shifts { enter: 1.2, open: 1.2, ..Shifts::default() });
        assert!(loose > 1.2 * usual && less < folds - 0.02, "{loose} hands instead of {usual}, {less} folds instead of {folds}");
        let [tight, more, _] = against_the_button(&lib, Shifts { enter: -1.2, open: -1.2, ..Shifts::default() });
        assert!(tight < 0.8 * usual && more > folds + 0.01, "{tight} hands instead of {usual}, {more} folds instead of {folds}");
        // Somebody who gives up too often is raised more.
        let [same, _, again] = against_the_button(&lib, Shifts { fold_to_threebet: 1.2, ..Shifts::default() });
        assert!(same == usual && again > raises + 0.02, "raises {again} instead of {raises}");
    }

    /// Where balanced play never limps, somebody who enters a lot without
    /// raising holds all kinds of hands.
    #[test]
    fn a_habitual_limper_holds_a_lot() {
        let mut lib = Library::default();
        let never = PreflopSizes { limp: Limp::Never, ..crate::charts::chart_sizes(3, 100.0) };
        let mut solver = PreflopSolver::new(&Spot::new_hand(&[20000; 3], 100, CHART_BB, 20), &never, &Realization::zero(), &[], usize::MAX);
        solver.run(60);
        solver.compute_values();
        lib.add(crate::charts::Chart::from_solver(&solver, 100.0, 0.0));
        let limps = |shift: Shifts| -> Row {
            let mut s = Session::new(&[10000; 3], 50, 100, 10, limits(), 1);
            s.set_shifts(vec![Shifts::default(), Shifts::default(), shift], 0b001);
            assert!(s.locate(&lib, None));
            s.act(Action::new(Call, 100), &lib);
            assert_eq!(s.fair[2].map(f32::to_bits), limps_of_a_stranger(&lib).map(f32::to_bits));
            s.classes[2]
        };
        let share = |r: Row| r.iter().zip(&tables().combos).map(|(x, c)| x * c).sum::<f32>() / 1326.0;
        let (few, many) = (share(limps(Shifts { enter: 0.3, open: -0.3, ..Shifts::default() })), share(limps(Shifts { enter: 1.5, open: -1.5, ..Shifts::default() })));
        assert!(many > few + 0.2 && many > 0.4, "{many} and {few} of all hands");
    }

    fn limps_of_a_stranger(lib: &Library) -> Row {
        let mut s = Session::new(&[10000; 3], 50, 100, 10, limits(), 1);
        s.locate(lib, None);
        s.act(Action::new(Call, 100), lib);
        assert!(s.classes == s.fair);
        s.classes[2]
    }

    /// A raise to another size is judged by what the chart thinks of the usual
    /// one, so that the two never contradict each other.
    #[test]
    fn unusual_sizes_agree_with_the_chart() {
        let lib = three_handed();
        let at = |wanted: Option<Action>, hand: &str| -> Facts {
            let mut s = Session::new(&[10000; 3], 50, 100, 10, limits(), 1);
            while !s.locate(&lib, wanted) {
                s.run(20, 0.0);
            }
            s.facts(&lib, combo(hand), wanted)
        };
        let raise = |f: &Facts, to: Option<i32>| {
            let k = f.actions.iter().position(|a| a.kind == Raise && to.is_none_or(|t| a.to == t)).unwrap();
            f.ev[k] / 100.0
        };
        let larger = Action::new(Raise, 320);
        // More money in the middle is worth something to aces.
        for (hand, tolerance) in [("Ah As", 0.9), ("Kd Ts", 0.35), ("7c 2d", 0.35)] {
            let (usual, unusual) = (raise(&at(None, hand), None), raise(&at(Some(larger), hand), Some(320)));
            assert!((usual - unusual).abs() < tolerance, "{hand}: {usual} for the usual size, {unusual} for 3.2 bb");
        }
        assert!(raise(&at(Some(larger), "7c 2d"), Some(320)) < 0.0);
    }

    /// What the coach is told about a hand that did `wanted`.
    fn told(s: &mut Session, lib: &Library, hand: &str, wanted: Action) -> Facts {
        while !s.locate(lib, Some(wanted)) {
            s.run(20, 0.0);
        }
        s.facts(lib, combo(hand), Some(wanted))
    }

    fn value(f: &Facts, a: Action) -> f32 {
        f.ev[f.actions.iter().position(|x| *x == a).unwrap()]
    }

    /// A size close to the usual one is worth about the same. For that, the quick
    /// solve has to know both: next to an all-in only, it would be measured by that.
    #[test]
    fn a_similar_size_is_worth_about_the_same() {
        let mut lib = Library::default();
        lib.add(crate::charts::Chart::solve(2, 40.0, &Realization::zero(), 60, 1e-4).0);
        let mut s = Session::new(&[4000; 2], 50, 100, 10, Limits { enough: [80; 4], ..limits() }, 1);
        let wanted = Action::new(Raise, 280);
        while !s.locate(&lib, Some(wanted)) {
            s.run(20, 0.0);
        }
        let p = s.class_policy(&lib);
        assert!(p.actions.contains(&Action::new(Raise, 220)), "{:?}", p.actions);
        let usual = p.ev[most_like(&wanted, &p.actions).unwrap()];
        let ev = s.compared(&p, wanted, &lib).unwrap();
        let c = &tables().combos;
        let off = (0..N).map(|h| c[h] * (ev[h] - usual[h]).abs()).sum::<f32>() / c.iter().sum::<f32>();
        assert!(off < 10.0, "2.8 instead of 2.2 big blinds changes hands by {off} chips (big blind 100)");
    }

    /// A limp or an odd size is never better than all that balanced play does.
    #[test]
    fn what_a_chart_does_without_is_no_improvement() {
        let lib = three_handed();
        for wanted in [Action::new(Call, 100), Action::new(Raise, 320), Action::new(Raise, 2000)] {
            for hand in ["Ah As", "Ad Jd", "8c 8d", "Ks Td", "6h 5h", "Qd 4c"] {
                let mut s = Session::new(&[10000; 3], 50, 100, 10, limits(), 1);
                let f = told(&mut s, &lib, hand, wanted);
                let best = f.actions.iter().zip(&f.ev).filter(|x| *x.0 != wanted).map(|x| *x.1).fold(f32::MIN, f32::max);
                assert!(value(&f, wanted) <= best + 0.01, "{hand}: {wanted:?} is worth {} instead of {best}", value(&f, wanted));
            }
        }
    }

    /// Somebody who calls a second raise may call the all-in behind them, too,
    /// although another player has called it before.
    #[test]
    fn a_caller_is_not_made_to_fold_later() {
        let lib = Library::default();
        let mut s = Session::new(&[1600, 10000, 10000], 50, 100, 10, Limits { pre: 420, enough: [80; 4], ..limits() }, 1);
        play(&mut s, &lib, &[(Call, 100), (Raise, 300), (Raise, 1140)]);
        let call = Action::new(Call, 1140);
        let f = told(&mut s, &lib, "Ad 7s", call);
        // The rest of the short stack goes in most of the time.
        assert!(value(&f, call) > -600.0, "calling 1040 is worth {}", value(&f, call));
    }

    /// An all-in call that ends the betting is worth the chance to win times the
    /// pot less the price, with and without a chart, with one opponent and two.
    #[test]
    fn a_call_that_ends_the_betting_is_arithmetic() {
        let mut lib = Library::default();
        lib.add(crate::charts::Chart::solve(2, 10.0, &Realization::zero(), 40, 1e-4).0);
        let hands = ["Ah As", "Kd Ts", "8c 7c", "7h 2d"];
        for hand in hands {
            let mut s = Session::new(&[940; 2], 50, 100, 10, limits(), 1);
            play(&mut s, &lib, &[(Raise, 940)]);
            let call = Action::new(Call, 940);
            let f = told(&mut s, &lib, hand, call);
            assert_eq!(s.source(), Source::Chart);
            assert!((value(&f, call) - (f.equity * 1880.0 - 840.0)).abs() < 0.5, "{hand}: {}", value(&f, call));
            // The strategy agrees with the values.
            let often = f.freq[f.actions.iter().position(|a| *a == call).unwrap()];
            assert_eq!(often, if value(&f, call) > 0.0 { 1.0 } else { 0.0 }, "{hand}");
        }
        for hand in hands {
            // 12 bb each for three players and 18 more for two of them.
            let mut s = Session::new(&[1200, 10000, 3000], 50, 100, 10, limits(), 1);
            let none = Library::default();
            play(&mut s, &none, &[(Raise, 3000), (Call, 1200)]);
            let call = Action::new(Call, 3000);
            let f = told(&mut s, &none, hand, call);
            let h = CLASS_OF[combo(hand)] as usize;
            let (all, two) = (class_share(&[&s.classes[0], &s.classes[2]])[h], class_share(&[&s.classes[2]])[h]);
            let want = 3600.0 * all + 3600.0 * two - 2900.0;
            assert!((value(&f, call) - want).abs() < 0.5, "{hand}: {} instead of {want}", value(&f, call));
        }
    }

    /// Terms measured for other hands can leave next to nothing to a hand that a
    /// chart never calls with. What is said about it is a fair part of its equity
    /// all the same, and never that it should have called.
    #[test]
    fn a_call_outside_the_range_keeps_part_of_its_equity() {
        let mut set = crate::preflop::RealSet::zero(100.0, false);
        set.spr = [20.0; crate::preflop::POTS];
        set.delta.iter_mut().for_each(|d| d.iter_mut().enumerate().for_each(|(h, x)| *x = if h % 4 == 0 { 0.4 } else { -0.2 }));
        let mut lib = Library::default();
        lib.add(crate::charts::Chart::solve(3, 100.0, &Realization { sets: vec![set] }, 40, 1e-4).0);
        let mut s = Session::new(&[10000; 3], 50, 100, 10, limits(), 1);
        play(&mut s, &lib, &[(Raise, 250), (Fold, 50)]);
        assert!(s.locate(&lib, None) && s.source() == Source::Chart);
        let p = s.class_policy(&lib);
        let k = p.actions.iter().position(|a| a.kind == Call).unwrap();
        let equity = class_share(&[&s.classes[2]]);
        for h in 0..N {
            // The big blind pays 1.5 bb for a pot of 5.5 and acts first.
            let least = least_share(equity[h], false, 9750.0 / 550.0) * 550.0 - 150.0;
            assert!(p.ev[k][h] > least.min(0.0) - 0.5, "class {h}: {} instead of {least}", p.ev[k][h]);
            assert!(p.freq[0][h] < 0.99 || p.ev[k][h] < 5.0, "class {h}: folds, but a call is worth {}", p.ev[k][h]);
        }
    }

    #[test]
    fn chances_against_two_players_before_the_flop_are_counted_out() {
        let mut lib = Library::default();
        lib.add(crate::charts::Chart::solve(3, 30.0, &Realization::zero(), 60, 1e-4).0);
        let mut s = Session::new(&[3000; 3], 50, 100, 10, Limits { enough: [80; 4], ..limits() }, 1);
        play(&mut s, &lib, &[(Raise, 200), (Call, 200)]);
        let me = s.betting.next.unwrap();
        for hand in ["Ad Kh", "Ad Qh", "Qd Qh", "5d 5h"] {
            let shown = s.facts(&lib, combo(hand), None).equity;
            let counted = s.hand_equity(me, combo(hand));
            assert!((shown - counted).abs() < 0.01, "{hand}: {shown} shown, {counted} counted");
        }
    }

    #[test]
    fn low_pairs_may_look_for_a_set_in_a_crowd() {
        let lib = Library::default();
        let mut s = Session::new(&[10000; 6], 50, 100, 10, Limits { enough: [160; 4], pre: 900, ..limits() }, 1);
        play(&mut s, &lib, &[(Raise, 250), (Call, 250), (Call, 250)]);
        while !s.locate(&lib, None) {
            s.run(20, 0.0);
        }
        let mut worth = |hand: &str| {
            let f = s.facts(&lib, combo(hand), None);
            f.ev[f.actions.iter().position(|a| a.kind == Call).unwrap()] / 100.0
        };
        let (sixes, offsuit) = (worth("6h 6d"), worth("Kh Td"));
        assert!(sixes > -0.5, "sixes {sixes}");
        assert!(offsuit < sixes - 0.3, "sixes {sixes}, king-ten {offsuit}");
    }

    #[test]
    fn calls_that_go_on_to_the_flop_are_known_less_well_than_all_ins() {
        let mut lib = Library::default();
        lib.add(crate::charts::Chart::solve(2, 12.0, &Realization::zero(), 60, 1e-4).0);
        let call_noise = |line: &[(Kind, i32)]| {
            let mut s = Session::new(&[1200; 2], 50, 100, 10, Limits { enough: [80; 4], ..limits() }, 1);
            play(&mut s, &lib, line);
            let f = s.facts(&lib, combo("Ad Kh"), None);
            f.noise[f.actions.iter().position(|a| a.kind == Call).unwrap()]
        };
        let (raised, all_in) = (call_noise(&[(Raise, 200)]), call_noise(&[(Raise, 1200)]));
        assert!(raised > 2.0 * all_in, "{raised} after a raise, {all_in} after an all-in");
    }

    /// A raise of an unusual size is folded to as often as the quick solve says.
    /// The usual size only speaks for players who were left out of it.
    #[test]
    fn folds_to_an_unusual_raise_are_counted_once() {
        let mut lib = Library::default();
        lib.add(crate::charts::Chart::solve(2, 30.0, &Realization::zero(), 60, 1e-4).0);
        let jam = Action::new(Raise, 3000);
        let mut s = Session::new(&[3000; 2], 50, 100, 10, Limits { enough: [80; 4], ..limits() }, 1);
        let f = told(&mut s, &lib, "9d 9h", jam);
        assert_eq!(s.source(), Source::Chart);
        let r = f.response[f.actions.iter().position(|a| *a == jam).unwrap()].unwrap();
        let Book::Live(l) = &s.book else { panic!("a size the chart lacks needs a quick solve") };
        let folds = l.solver.frequencies(l.solver.child(l.node, jam).unwrap(), &s.classes[0])[0];
        assert!((r.fold - folds).abs() < 0.03 && r.fold < 0.97, "{} instead of {folds}", r.fold);

        // The small blind is left out of the solve and folds less than always.
        let lib = three_handed();
        let odd = Action::new(Raise, 600);
        let mut s = Session::new(&[10000; 3], 50, 100, 10, Limits { pre: 20, enough: [80; 4], ..limits() }, 1);
        let f = told(&mut s, &lib, "9d 9h", odd);
        let r = f.response[f.actions.iter().position(|a| *a == odd).unwrap()].unwrap();
        let Book::Live(l) = &s.book else { panic!("a size the chart lacks needs a quick solve") };
        assert_eq!(l.seats, [1, 2]);
        let folds = l.solver.frequencies(l.solver.child(l.node, odd).unwrap(), &s.classes[1])[0];
        assert!(r.fold < folds - 0.03 && r.fold > 0.5 * folds, "{} with the small blind, {folds} without", r.fold);
    }

    /// Habits change what is believed and what is best, not what balanced play
    /// would be worth.
    #[test]
    fn balanced_values_stay_when_habits_are_answered() {
        let lib = Library::default();
        let run = |shift: Shifts| -> (bool, Policy, Policy) {
            let mut s = Session::new(&[10000; 3], 50, 100, 10, Limits { enough: [80; 4], ..limits() }, 1);
            s.set_shifts(vec![shift, shift, Shifts::default()], 0b100);
            while !s.locate(&lib, None) {
                s.run(16, 0.0);
            }
            (s.is_exploiting(), s.policy(&lib, true, true).unwrap(), s.policy(&lib, false, true).unwrap())
        };
        let (exploits, balanced, against) = run(Shifts { enter: -1.6, ..Shifts::default() });
        assert!(exploits);
        let raise = balanced.actions.iter().position(|a| a.kind == Raise).unwrap();
        let at = raise * NUM_COMBOS + combo("7h 2d");
        // Stealing from players who fold too much pays, but only from them.
        assert!(against.ev[at] > balanced.ev[at] + 10.0, "{} against {}", against.ev[at], balanced.ev[at]);
    }

    /// What somebody with habits is believed to hold is narrowed by what those
    /// hands do, not by what other hands would do.
    #[test]
    fn a_surprise_is_explained_by_what_is_held() {
        let lib = Library::default();
        let mut s = Session::new(&[10000; 3], 50, 100, 10, Limits { enough: [40; 4], ..limits() }, 1);
        play(&mut s, &lib, &[(Raise, 250), (Raise, 1000), (Fold, 100)]);
        while !s.locate(&lib, None) {
            s.run(20, 0.0);
        }
        let p = s.class_policy(&lib);
        let call = Action::new(Call, 1000);
        let calls = &p.freq[p.actions.iter().position(|a| *a == call).unwrap()];
        // The button is known to open hands with which balanced play gives up now,
        // and calls.
        s.classes[2] = calls.map(|x| if x < 0.012 { 1.0 } else { 0.0 });
        assert!(s.classes[2].iter().sum::<f32>() > 5.0);
        let mut want = s.classes[2];
        narrow(&mut want, &s.class_weights(&p, &s.classes[2], call, true).0);
        s.act(call, &lib);
        assert_eq!(s.classes[2].map(f32::to_bits), want.map(f32::to_bits));
    }

    #[test]
    fn aces_that_limped_are_not_forgotten() {
        let mut lib = Library::default();
        lib.add(crate::charts::Chart::solve(2, 100.0, Realization::embedded(), 1000, 2e-4).0);
        let class = |name: &str| crate::cards::class_from_name(name).unwrap();
        let mut s = Session::new(&[10000; 2], 50, 100, 10, Limits { enough: [160; 4], pre: 420, ..limits() }, 1);
        play(&mut s, &lib, &[(Call, 100), (Raise, 350)]);
        assert!(s.classes[1][class("AA")] < 0.05 && s.reconsidered(1, &s.classes[1])[class("AA")] > 0.3);
        s.act(Action::new(Raise, 1050), &lib);
        assert!(s.classes[1][class("T8o")] < 0.05);
        while !s.locate(&lib, None) {
            s.run(20, 0.0);
        }
        let p = s.class_policy(&lib);
        for junk in ["J4s", "K5s", "Q2s"] {
            let raises: f32 = (0..p.actions.len()).filter(|&i| p.actions[i].kind.aggressive()).map(|i| p.freq[i][class(junk)]).sum();
            assert!(raises < 0.1, "raises {junk} {raises} of the time");
        }
    }

    fn against_real_answers(lib: &Library, stacks: &[i32], line: &[(Kind, i32)], hand: &str) -> (f32, f32) {
        let mut s = Session::new(stacks, 50, 100, 10, Limits { pre: 420, enough: [160; 4], ..limits() }, 1);
        let (&(kind, to), before) = line.split_last().unwrap();
        play(&mut s, lib, before);
        let (me, pot) = (s.to_act().unwrap(), s.pot() as f32);
        let had = s.betting.commit[me];
        s.act(Action::new(kind, to), lib);
        let h = CLASS_OF[combo(hand)] as usize;
        let (mut nobody, mut worth) = (1f32, 0f32);
        while let Some(who) = s.to_act() {
            while !s.locate(lib, None) {
                s.run(20, 0.0);
            }
            let p = s.class_policy(lib);
            let fold = p.freq[p.actions.iter().position(|a| a.kind == Fold).unwrap()];
            let stays = fold.map(|f| 1.0 - f);
            let held = s.classes[who];
            let reached = to.min(s.betting.stacks[who]);
            let all = pot + (reached - had) as f32 + (reached - s.betting.commit[who]) as f32;
            let calls: Row = std::array::from_fn(|k| held[k] * stays[k]);
            let often = share_that(&held, &stays)[h];
            worth += nobody * often * (class_share(&[&calls])[h] * all - (reached - had) as f32);
            nobody *= 1.0 - often;
            s.act(Action::new(Fold, s.betting.commit[who]), lib);
            if s.betting.next == Some(me) {
                break;
            }
        }
        ((worth + nobody * pot) / 100.0, nobody)
    }

    #[test]
    fn every_raise_over_a_limp_has_answers_whatever_was_played() {
        let lib = three_handed();
        for to in [450, 1300, 2600] {
            let mut s = Session::new(&[10000; 3], 50, 100, 10, limits(), 1);
            play(&mut s, &lib, &[(Call, 100)]);
            let w = Action::new(Raise, to);
            let f = told(&mut s, &lib, "As Jd", w);
            assert!(f.actions.contains(&w), "{:?}", f.actions);
            for (a, r) in f.actions.iter().zip(&f.response) {
                assert_eq!(a.kind.aggressive(), r.is_some(), "{a:?} next to a raise to {to}");
            }
        }
    }

    #[test]
    fn no_bluff_is_too_large_to_be_called() {
        let (two, three) = (heads_up(), three_handed());
        let spots: [(&Library, &[i32], &[(Kind, i32)]); 8] = [
            (&two, &[10000; 2], &[(Raise, 250), (Raise, 10000)]),
            (&two, &[10000; 2], &[(Raise, 250), (Raise, 1000), (Raise, 10000)]),
            (&two, &[10000; 2], &[(Raise, 250), (Raise, 4000)]),
            (&two, &[10000; 2], &[(Call, 100), (Raise, 350), (Raise, 10000)]),
            (&three, &[10000; 3], &[(Raise, 10000)]),
            (&three, &[10000; 3], &[(Raise, 250), (Raise, 10000)]),
            (&three, &[10000; 3], &[(Raise, 250), (Call, 250), (Raise, 10000)]),
            (&two, &[10000; 2], &[(Raise, 250), (Raise, 1000), (Raise, 2500)]),
        ];
        for (lib, stacks, line) in spots {
            for hand in ["7h 2d", "Jh 4d"] {
                let (worth, folds) = against_real_answers(lib, stacks, line, hand);
                let is_all_in = line.last().unwrap().1 == stacks[0];
                let gained_by_free_cards = if is_all_in { 0.0 } else { 1.0 };
                assert!(worth < gained_by_free_cards, "{hand} wins {worth} bb by {line:?}: everybody folds {folds} of the time");
            }
        }
    }

    #[test]
    fn a_limper_who_raises_after_all_gets_a_measured_answer() {
        let lib = heads_up();
        let class = |name: &str| crate::cards::class_from_name(name).unwrap();
        for to in [1000, 1400] {
            let mut s = Session::new(&[10000; 2], 50, 100, 10, Limits { pre: 420, enough: [160; 4], ..limits() }, 1);
            play(&mut s, &lib, &[(Call, 100), (Raise, 350), (Raise, to)]);
            while !s.locate(&lib, None) {
                s.run(20, 0.0);
            }
            let p = s.class_policy(&lib);
            let often = |kind: Kind| -> f32 { (0..p.actions.len()).filter(|&i| p.actions[i].kind == kind).map(|i| mean(&s.classes[0], &p.freq[i])).sum() };
            assert!((0.25..0.85).contains(&often(Fold)), "folds {} to {to}", often(Fold));
            assert!(often(Raise) < 0.4, "raises {} after {to}", often(Raise));
            for junk in ["T8o", "Q5s", "J6s"] {
                let raises: f32 = (0..p.actions.len()).filter(|&i| p.actions[i].kind == Raise).map(|i| p.freq[i][class(junk)]).sum();
                assert!(raises < 0.1, "raises {junk} {raises} of the time after {to}");
            }
        }
    }

    #[test]
    fn an_odd_all_in_is_worth_what_its_answers_say() {
        let lib = heads_up();
        let mut below = 0;
        for hand in ["7h 2d", "Kh 8d", "Ad 5d", "9s 8s", "Jh Jd", "Ah Ad"] {
            let f = against_an_open(&lib, None, hand, 10000);
            let (k, r) = (f.actions.len() - 1, f.response.last().unwrap().unwrap());
            assert_eq!(f.actions[k].to, 10000);
            let best = f.ev[..k].iter().cloned().fold(f32::MIN, f32::max);
            let worth = r.fold * f.pot as f32 + (1.0 - r.fold) * (r.equity_called * 20000.0 - 9900.0);
            assert!((f.ev[k] - worth.min(best)).abs() < 1.0, "{hand}: {} instead of {worth}, or {best} at most", f.ev[k]);
            below += (worth < best) as u32;
        }
        assert!(below >= 4, "{below} of 6 all-ins cost something");
    }

    #[test]
    fn aces_should_not_limp() {
        let lib = three_handed();
        let limp = Action::new(Call, 100);
        for hand in ["Ah Ad", "Kh Kd"] {
            let mut s = Session::new(&[10000; 3], 50, 100, 10, Limits { pre: 900, ..limits() }, 1);
            let f = told(&mut s, &lib, hand, limp);
            let raise = f.actions.iter().zip(&f.ev).filter(|x| x.0.kind == Raise).map(|x| *x.1).fold(f32::MIN, f32::max);
            assert!(value(&f, limp) < raise - 50.0, "{hand}: limping {}, raising {raise}", value(&f, limp));
        }
    }

    #[test]
    fn an_all_in_against_a_short_stack_is_no_larger_than_that() {
        let mut s = Session::new(&[10000, 10000, 1400], 50, 100, 10, limits(), 1);
        play(&mut s, &Library::default(), &[(Raise, 220)]);
        let all_in = Action::new(Raise, 20 * CHART_BB);
        let bet = 22 * CHART_BB / 10;
        assert_eq!(s.to_table(0, all_in, bet, 20.0), Some(Action::new(Raise, 1400)));
        let mut s = Session::new(&[2000; 3], 50, 100, 10, limits(), 1);
        play(&mut s, &Library::default(), &[(Raise, 220)]);
        assert_eq!(s.to_table(0, all_in, bet, 20.0), Some(Action::new(Raise, 2000)));
    }

    #[test]
    fn nothing_is_worth_less_than_giving_up_afterwards() {
        assert_eq!(least_value(Action::new(Fold, 0), 0), 0.0);
        assert_eq!(least_value(Action::new(Check, 300), 300), 0.0);
        assert_eq!(least_value(Action::new(Call, 900), 300), -600.0);
        let lib = Library::default();
        let mut s = Session::new(&[10000; 3], 50, 100, 10, limits(), 1);
        play(&mut s, &lib, &[(Raise, 300), (Call, 300), (Call, 300)]);
        s.deal(&parse_cards("Qh Th 6h").unwrap());
        play(&mut s, &lib, &[(Check, 0), (Bet, 600), (Raise, 1800), (Fold, 0), (Raise, 5400)]);
        assert_eq!([0, 1, 2, 3, 4].map(|k| s.committed(k, [0, 1, 2, 0, 1][k])), [0, 0, 0, 0, 600]);
        for upto in 0..5 {
            for c in ["2c 3d", "Ah Js", "Kh Jh"].map(combo) {
                let f = s.facts_at(upto, c);
                let commit = s.committed(upto, f.actor);
                assert!(f.ev.iter().zip(&f.actions).all(|(&x, &a)| x >= least_value(a, commit)));
            }
        }
    }

    /// Something unforeseen makes half of the work due again, whatever share of
    /// it is asked for.
    #[test]
    fn surprises_need_more_work() {
        let lib = Library::default();
        let mut s = Session::new(&[10000; 2], 50, 100, 10, limits(), 1);
        play(&mut s, &lib, &[(Raise, 250), (Call, 250)]);
        s.deal(&parse_cards("Qh Th 6h").unwrap());
        assert_eq!((s.enough(1.0), s.enough(0.5), s.done()), (40, 20, 0.0));
        s.run(40, 0.0);
        assert!(s.locate(&lib, None) && s.done() == 1.0);
        s.act(Action::new(Bet, 2210), &lib);
        assert_eq!((s.enough(1.0), s.enough(0.5), s.done()), (60, 50, 0.0));
        assert!(!s.locate(&lib, None));
        s.run(10, 0.0);
        assert_eq!(s.done(), 0.5);
    }

    #[test]
    fn a_review_expects_raises_later_and_takes_no_longer() {
        let root = Root::heads_up(1, 550, 9750, 100, 10);
        let raises = |m: TreeConfig| m.sizes[2..].iter().all(|s| s.max_raises > 1);
        assert!(raises(best_menu(&root, &Limits::review(), 900)));
        assert!(!raises(best_menu(&root, &Limits::play(), 900)));

        let work = |raised_flop: f64| {
            let lib = Library::default();
            let mut s = Session::new(&[10000; 2], 50, 100, 10, Limits { post: [0.0, 4e5, 4e4, 4e4], raised_flop, ..limits() }, 1);
            play(&mut s, &lib, &[(Raise, 250), (Call, 250)]);
            s.deal(&parse_cards("Kh 8d 3c").unwrap());
            (s.weight(), s.enough(1.0) as f64)
        };
        let ((one, rounds), (larger, fewer)) = (work(0.0), work(4e6));
        assert!(larger > 2.0 * one && fewer < rounds, "{larger} after {one}, {fewer} rounds after {rounds}");
        assert!((fewer - 1.0) * larger <= 4e5 * 40.0);
    }

    /// A pot with five players: every action makes half of the work due again,
    /// and a size that is not on the menu can be asked for.
    #[test]
    fn five_players_see_a_flop() {
        let lib = Library::default();
        let mut s = Session::new(&[10000; 5], 50, 100, 10, limits(), 1);
        play(&mut s, &lib, &[(Call, 100), (Call, 100), (Call, 100), (Call, 100), (Check, 100)]);
        s.deal(&parse_cards("Qh Th 6h").unwrap());
        assert!(s.has_crowd() && s.done() == 0.0 && !s.locate(&lib, None));
        let all = s.enough(1.0);
        s.run(all, 0.0);
        assert!(s.locate(&lib, None));
        let odd = Action::new(Bet, 430);
        assert!(!s.locate(&lib, Some(odd)));
        assert_eq!((s.done(), s.enough(1.0)), (0.0, all + all.div_ceil(2)));
        s.run(all, 0.0);
        assert!(s.locate(&lib, Some(odd)));
        let f = s.facts(&lib, combo("Ah Js"), Some(odd));
        assert!(f.actions.contains(&odd) && f.ev.iter().all(|x| x.is_finite()));
        s.act(odd, &lib);
        assert!(s.done() < 0.1 && s.enough(1.0) > s.iterations());
        s.run(50, 0.0);
        let p = s.policy(&lib, false, true).unwrap();
        for h in (0..NUM_COMBOS).step_by(7) {
            let sum: f32 = (0..p.actions.len()).map(|i| p.freq[i * NUM_COMBOS + h]).sum();
            assert!(sum == 0.0 || (sum - 1.0).abs() < 1e-3);
        }
    }

    /// How often `seat`, whose turn it is, takes option `i` with each hand if
    /// they play with this style. The same way bots decide.
    fn in_style(s: &mut Session, lib: &Library, style: Style, a: Action) -> Vec<f32> {
        let p = s.policy(lib, true, true).unwrap();
        let at = Moment { street: s.street, raises: s.line.raises as usize, pot: s.pot(), bb: s.bb };
        let limp_to = s.betting.call_to(p.seat);
        let p = crate::style::styled(p, style, at, limp_to);
        let i = p.actions.iter().position(|x| *x == a).unwrap();
        p.freq[i * NUM_COMBOS..(i + 1) * NUM_COMBOS].to_vec()
    }

    /// Whoever knows a player's style draws the right conclusions from what they
    /// do: they hold the hands with which a bot of this style acts like that.
    #[test]
    fn a_known_style_tells_what_they_hold() {
        let lib = three_handed();
        for style in [Style::Station, Style::Nit, Style::Maniac] {
            let mut s = Session::new(&[10000; 3], 50, 100, 10, limits(), 1);
            s.set_styles(vec![None, Some(style), None], 0b101);
            play(&mut s, &lib, &[(Raise, 250), (Fold, 0)]);
            let before = s.ranges_now().swap_remove(1);
            let calls = in_style(&mut s, &lib, style, Action::new(Call, 250));
            s.act(Action::new(Call, 250), &lib);
            let held = s.ranges_now().swap_remove(1);
            for h in 0..NUM_COMBOS {
                assert!((held[h] - before[h] * calls[h]).abs() < 1e-4, "{style:?} before the flop");
            }
            s.deal(&parse_cards("Kh 8d 3c").unwrap());
            play(&mut s, &lib, &[(Check, 0), (Bet, 300)]);
            while !s.locate(&lib, None) {
                s.run(7, 0.0);
            }
            let before = s.ranges_now().swap_remove(1);
            let calls = in_style(&mut s, &lib, style, Action::new(Call, 300));
            s.act(Action::new(Call, 300), &lib);
            s.deal(&parse_cards("2s").unwrap());
            let held = s.ranges_now().swap_remove(1);
            let (mut off, mut all) = (0f32, 0f32);
            for h in 0..NUM_COMBOS {
                if held[h] > 0.0 {
                    off += before[h] * (held[h] / before[h] - calls[h]).abs();
                    all += before[h];
                }
            }
            assert!(all > 20.0 && off < 0.04 * all, "{style:?} after the flop: off by {} per hand", off / all);
        }
    }

    /// The hero (on the button) knows how the big blind plays, who has called a
    /// raise and checked the flop. What a bet of three quarters of the pot with
    /// `hand` gains over a check, in big blinds, and how often the big blind folds.
    fn bet_against(style: Option<Style>, hand: &str) -> (f32, f32) {
        let lib = Library::default();
        let mut s = Session::new(&[10000; 2], 50, 100, 10, limits(), 1);
        s.limits.enough = [60, 240, 240, 240];
        s.set_styles(vec![style, None], 0b10);
        play(&mut s, &lib, &[(Raise, 250), (Call, 250)]);
        s.deal(&parse_cards("Kh 8d 3c").unwrap());
        play(&mut s, &lib, &[(Check, 0), (Bet, 250), (Call, 250)]);
        s.deal(&parse_cards("2s").unwrap());
        play(&mut s, &lib, &[(Check, 0)]);
        s.include(combo(hand));
        while !s.locate(&lib, None) {
            s.run(20, 0.7);
        }
        assert_eq!(s.is_exploiting(), style.is_some());
        let f = s.facts(&lib, combo(hand), None);
        let i = f.actions.iter().position(|a| a.kind == Bet && (600..900).contains(&a.to)).unwrap();
        ((f.ev[i] - f.ev[0]) / 100.0, f.response[i].unwrap().fold)
    }

    /// What everybody knows about calling stations: bet good hands, forget
    /// bluffs. And about people who wait for good cards: once they are in, they
    /// have something.
    #[test]
    fn advice_against_a_known_style_makes_sense() {
        let (value, bluff) = ("Kd Qd", "7c 6c");
        let (usual_value, folds) = bet_against(None, value);
        let (usual_bluff, _) = bet_against(None, bluff);
        let (station_value, fewer) = bet_against(Some(Style::Station), value);
        let (station_bluff, _) = bet_against(Some(Style::Station), bluff);
        assert!(fewer < folds - 0.03, "a station folds {fewer}, balanced play {folds}");
        assert!(station_value > usual_value + 0.1, "a good hand gains {station_value} by betting, otherwise {usual_value}");
        assert!(station_bluff < usual_bluff - 0.1, "a bluff gains {station_bluff}, otherwise {usual_bluff}");
        let (nit_bluff, folds_too_late) = bet_against(Some(Style::Nit), bluff);
        assert!(folds_too_late < folds - 0.08 && nit_bluff < usual_bluff - 0.1, "{folds_too_late} folds, a bluff gains {nit_bluff}");
    }

    /// A bot with a style takes everybody for a balanced player. So whoever knows
    /// it must not take their own knowledge for that of the others, or they would
    /// expect answers that nobody gives.
    #[test]
    fn the_others_do_not_know_what_one_knows_about_them() {
        let lib = Library::default();
        let turn = |known: Option<Style>| {
            let mut s = Session::new(&[10000; 2], 50, 100, 10, limits(), 1);
            s.limits.enough = [6, 240, 240, 240];
            s.set_styles(vec![known, None], 0b10);
            play(&mut s, &lib, &[(Raise, 250), (Call, 250)]);
            s.deal(&parse_cards("Kh 8d 3c").unwrap());
            play(&mut s, &lib, &[(Check, 0), (Bet, 250), (Call, 250)]);
            s.deal(&parse_cards("6s").unwrap());
            (s.ranges_now(), s.seems)
        };
        let apart = |a: &[f32], b: &[f32]| {
            let (x, y): (f32, f32) = (a.iter().sum(), b.iter().sum());
            a.iter().zip(b).map(|(a, b)| (a / x - b / y).abs()).sum::<f32>() / 2.0
        };
        let (usual, _) = turn(None);
        for style in [Style::Station, Style::Nit, Style::Maniac] {
            let (held, seems) = turn(Some(style));
            for seat in 0..2 {
                let off = apart(&seems[seat], &usual[seat]);
                assert!(off < 0.2, "{style:?}: what seat {seat} seems to hold is {off} off");
            }
            let off = apart(&held[0], &usual[0]);
            assert!(off > 0.25, "{style:?}: what they really hold is only {off} away from that");
        }
    }

    /// First to act with two players: what limping and raising are worth with a
    /// hand, in big blinds.
    fn first_in_against(style: Option<Style>, hand: &str) -> [f32; 2] {
        let lib = Library::default();
        let mut s = Session::new(&[10000; 2], 50, 100, 10, Limits::scout(), 1);
        s.set_styles(vec![style, None], 0b10);
        while !s.locate(&lib, None) {
            s.run(40, 0.0);
        }
        assert_eq!(s.is_exploiting(), style.is_some());
        let f = s.facts(&lib, combo(hand), None);
        [Call, Raise].map(|k| f.ev[f.actions.iter().position(|a| a.kind == k).unwrap()] / 100.0)
    }

    fn heads_up() -> Library {
        let mut lib = Library::default();
        lib.add(crate::charts::Chart::solve(2, 100.0, Realization::embedded(), 600, 1e-4).0);
        lib
    }

    fn against_an_open(lib: &Library, style: Option<Style>, hand: &str, to: i32) -> Facts {
        let wanted = Action::new(Raise, to);
        let mut s = Session::new(&[10000; 2], 50, 100, 10, Limits { pre: 900, ..Limits::scout() }, 1);
        s.set_styles(vec![None, style], 0b01);
        play(&mut s, lib, &[(Raise, 250)]);
        while !s.locate(lib, Some(wanted)) {
            s.run(20, 0.0);
        }
        s.facts(lib, combo(hand), Some(wanted))
    }

    #[test]
    fn a_player_folds_to_an_odd_size_as_often_as_the_advice_expects() {
        const SIZES: [i32; 10] = [750, 850, 1000, 1200, 1250, 1300, 1400, 1600, 2000, 3000];
        let lib = heads_up();
        let styles = [None, Some(Style::Station), Some(Style::Nit), Some(Style::Maniac)];
        let mut sum = 0.0;
        for style in styles {
            for to in SIZES {
                let f = against_an_open(&lib, style, "4d 3c", to);
                let expected = f.response[f.actions.iter().position(|a| a.to == to).unwrap()].unwrap().fold;
                let mut s = Session::new(&[10000; 2], 50, 100, 10, Limits::play(), 1);
                play(&mut s, &lib, &[(Raise, 250), (Raise, to)]);
                while !s.locate(&lib, None) {
                    s.run(20, 0.0);
                }
                let mut p = s.policy(&lib, true, true).unwrap();
                if let Some(style) = style {
                    p = crate::style::styled(p, style, Moment { street: 0, raises: 2, pot: s.pot(), bb: 100 }, to);
                }
                let held = &s.ranges_now()[1];
                let folds = held.iter().zip(&p.freq).map(|(r, f)| r * f).sum::<f32>() / held.iter().sum::<f32>();
                let off = (expected - folds).abs();
                assert!(off < 0.2, "{style:?} folds {folds} to {to}, expected {expected}");
                sum += off;
            }
        }
        let average = sum / (styles.len() * SIZES.len()) as f32;
        assert!(average < 0.045, "off by {average} on average");
    }

    #[test]
    fn no_shove_beats_what_balanced_play_does() {
        let lib = heads_up();
        for hand in ["4d 3c", "Ad 2c", "Ac Jc", "As Ah"] {
            let f = against_an_open(&lib, None, hand, 10000);
            let usual = f.actions.iter().zip(&f.ev).filter(|x| x.0.to < 10000).map(|x| *x.1).fold(f32::MIN, f32::max);
            assert!(*f.ev.last().unwrap() < usual + 1.0, "{hand}: {:?} {:?}", f.actions, f.ev);
        }
    }

    #[test]
    fn a_sudden_shove_is_thought_over_for_longer() {
        let lib = Library::default();
        let rounds = |to: i32| {
            let mut s = Session::new(&[10000; 2], 50, 100, 10, limits(), 1);
            play(&mut s, &lib, &[(Raise, 250), (Call, 250)]);
            s.deal(&parse_cards("Kh 8d 3c").unwrap());
            play(&mut s, &lib, &[(Check, 0), (Bet, 180), (Raise, to)]);
            while !s.locate(&lib, None) {
                s.run(7, 0.0);
            }
            s.iterations()
        };
        let (raise, shove) = (rounds(700), rounds(9750));
        assert!(shove > raise + 40, "{shove} rounds after an all-in, {raise} after a raise");
    }

    /// What the advice expects from somebody with a style later on is what they
    /// will do when it comes to that.
    #[test]
    fn later_reactions_are_those_of_the_player() {
        let lib = three_handed();
        let style = Style::Maniac;
        let line = [(Raise, 250), (Raise, 1000), (Fold, 100), (Raise, 2200), (Raise, 10000)];
        let mut s = Session::new(&[10000; 3], 50, 100, 10, Limits { pre: 900, ..limits() }, 1);
        s.set_styles(vec![None, None, Some(style)], 0b001);
        play(&mut s, &lib, &line[..1]);
        s.locate(&lib, None);
        let Book::Live(l) = &s.book else { panic!("no quick solve") };
        let mut found = 0;
        for upto in [3, 5] {
            // The same place in the quick solve, by kind of action.
            let mut id = 0;
            for &(kind, to) in &line[1..upto] {
                let k = most_like(&Action::new(kind, to), &l.solver.actions(id)).unwrap();
                id = l.solver.nodes[id].first_child as usize + k;
            }
            let Some((_, reply)) = l.replies.iter().find(|x| x.0 == id) else { continue };
            found += 1;
            let mut t = Session::new(&[10000; 3], 50, 100, 10, limits(), 1);
            play(&mut t, &lib, &line[..upto]);
            t.locate(&lib, None);
            let p = t.class_policy(&lib);
            assert_eq!((p.seat, t.source()), (2, Source::Chart));
            let raises = line[..upto].iter().filter(|x| x.0 == Raise).count();
            let real = style.play(&p.actions, &flat(&p.freq), &flat(&p.ev), Moment { street: 0, raises, pot: 0, bb: 100 }).unwrap();
            let fold = p.actions.iter().position(|a| a.kind == Fold).unwrap();
            let expected = l.solver.actions(id).iter().position(|a| a.kind == Fold).unwrap();
            for h in ["As Ah", "Kd Tc", "8h 7h", "9s 4d"] {
                let h = CLASS_OF[combo(h)] as usize;
                let (a, b) = (reply[expected][h], real[fold * N + h]);
                assert!((a - b).abs() < 0.1, "after {upto} actions: folds {a} instead of {b}");
            }
        }
        assert!(found > 0, "the chart was not asked");
    }

    #[test]
    fn advice_before_the_flop_makes_sense() {
        let (trash, good, fair) = ("7d 2c", "Kd Jc", "Ad 5c");
        let raise = |style, hand| first_in_against(style, hand)[1];
        assert!(raise(Some(Style::Nit), trash) > raise(None, trash).max(0.0) + 0.2, "a nit gives up the blinds");
        assert!(raise(Some(Style::Station), trash) < raise(None, trash) - 0.05, "a station does not");
        // A wider range behind the call makes a good hand worth more, whatever
        // else the player would now do instead of raising.
        for style in [Style::Station, Style::Maniac] {
            assert!(raise(Some(style), good) > raise(None, good) + 0.05, "{style:?} calls with worse");
        }
        // Next to no habits, next to no difference: nobody steers for spots so
        // rare that the solve knows nothing about them.
        let [usual, now] = [None, Some(Style::Tag)].map(|x| first_in_against(x, fair)[0]);
        assert!((usual - now).abs() < 0.25, "limping is worth {now} against a solid player, otherwise {usual}");
    }

    /// After a size that is not on the menu the work first goes on where it was
    /// taken, to find out which hands it comes from. The answer to it gets its
    /// full share all the same.
    #[test]
    fn answers_to_an_odd_size_get_their_own_work() {
        let lib = Library::default();
        let mut s = Session::new(&[10000; 3], 50, 100, 10, limits(), 1);
        play(&mut s, &lib, &[(Raise, 250), (Call, 250), (Call, 250)]);
        s.deal(&parse_cards("Qh Th 6h").unwrap());
        s.run(s.enough(1.0), 0.0);
        s.act(Action::new(Bet, 430), &lib);
        while !s.locate(&lib, None) {
            s.run(1, 0.0);
        }
        let own = s.iterations() - s.post.as_ref().unwrap().began_at();
        assert!(own as f32 >= s.usual_work() / 2.0, "{own} rounds of {}", s.usual_work());
    }

    /// On a fast device all the work is done in one go, habits included.
    #[test]
    fn habits_are_not_missed_in_a_hurry() {
        let lib = Library::default();
        for (all_at_once, players) in [(true, 2), (false, 2), (true, 3)] {
            let mut s = Session::new(&vec![10000; players], 50, 100, 10, limits(), 1);
            let mut shifts = vec![Shifts::default(); players];
            shifts[0].post = [Shift { bet: 0.0, fold: 0.25, raise: 0.0 }; 4];
            s.set_shifts(shifts, 0b110);
            play(&mut s, &lib, &[(Raise, 250), (Call, 250), (Call, 250)][..players]);
            s.deal(&parse_cards("Kh Ts 6h").unwrap());
            // More than the few rounds that are usual in tests.
            let steps = if all_at_once { 1 } else { 5 };
            s.limits.enough[1] = 100;
            s.limits.crowd.1 = 100.0 * s.weight();
            for _ in 0..steps {
                assert!(!s.is_exploiting() || s.done() >= HABITS_AFTER);
                s.run(100 / steps, 0.0);
            }
            assert!(s.is_exploiting() && s.done() >= 1.0, "{players} players, {steps} steps: {}", s.done());
        }
    }
}
