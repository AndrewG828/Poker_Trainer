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
use crate::preflop::{menu, Limp, Line, PKind, Place, PreflopSizes, PreflopSolver, Realization, Spot};
use crate::solver::SolverConfig;
use crate::street::{affordable, restrict, Facts, Habit, Response, Shift, Street, MODEL_WEIGHT};
use crate::style::{Moment, Plan, Style};
use crate::tilt::{Tilt, FOLD, RAISE};
use crate::tree::{round_to_chip, Action, Betting, Kind, Root, Sizes, TreeConfig, MAX_PLAYERS};

/// How much work the session may put into one decision.
#[derive(Clone, Debug)]
pub struct Limits {
    /// Work units per postflop iteration (see `Street::work`), by street. The
    /// richest set of bet sizes that stays below is used.
    pub post: [f64; 4],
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
        Limits { post: [0.0, 1.8e6, 1.2e6, 1.0e6], pre: 420, enough: [160, 700, 900, 1200], crowd: (400_000, 1.2e9), rough: true }
    }
    /// For looking back at a hand. A decision loses more to unfinished work than
    /// to a short list of bet sizes (`examples/menus.rs`): 1000 rounds with the
    /// larger list cost 0.020 bb per flop, 700 with the smaller one 0.025.
    pub fn review() -> Limits {
        Limits { post: [0.0, 2.6e6, 2.4e6, 2.0e6], pre: 900, enough: [160, 900, 1200, 1600], crowd: (900_000, 2.4e9), rough: false }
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
    /// Started for a player who answers habits.
    adapts: bool,
    /// Where a chart answers the same situation. It then stays in charge, and
    /// only differences are taken from this solve: what habits change, and how
    /// an unusual size compares with the usual one.
    base: Option<(usize, usize)>,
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
    /// What everybody held when the street began, by combo.
    ranges: Vec<Vec<f32>>,
    pre_path: Vec<Action>,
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
}

/// With more than two players all replies are followed if at least this many
/// iterations are possible in the time for a street, or else only one of them.
const ROUNDS: [f64; 4] = [0.0, 600.0, 500.0, 300.0];

/// A chart answers a situation when sizes and stacks are at most this far off.
const CLOSE: f32 = 0.2;

/// Share of the time or work for a decision after which habits are looked at.
const HABITS_AFTER: f32 = 0.6;

/// Differences between two quick solves that mean nothing, in big blinds.
const UNSURE: f32 = 0.03;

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
            classes: spot.ranges,
            ranges: vec![],
            pre_path: vec![],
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
            let mut w = self.class_weights(&p, &self.fair[seat], a);
            narrow(&mut self.fair[seat], &w);
            if let Some(q) = self.with_habits(&p, a) {
                w = self.class_weights(&p, &self.classes[seat], a);
                let habit = self.class_weights(&q, &self.classes[seat], a);
                let sure = if self.styles[seat].is_some() { 1.0 } else { MODEL_WEIGHT };
                w.iter_mut().zip(&habit).for_each(|(p, q)| *p += sure * (q - *p));
            }
            narrow(&mut self.classes[seat], &w);
            self.advance_book(a);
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
        if self.street == 0 {
            self.ranges = self.classes.iter().map(|c| expand_range(c, dead)).collect();
        } else if let Some(mut s) = self.post.take() {
            let r = s.ranges_after(s.len());
            for (k, r) in r.into_iter().enumerate() {
                self.ranges[self.seat_of[k]] = r;
            }
        }
        for r in self.ranges.iter_mut() {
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
        let ranges: Vec<Vec<f32>> = self.seat_of.iter().map(|&i| self.ranges[i].clone()).collect();
        let dead = cards_mask(&self.board);
        let hands = (0..NUM_COMBOS)
            .filter(|&c| combo_mask(c) & dead == 0 && ranges.iter().any(|r| r[c] > 2e-3))
            .count();
        let crowd = self.seat_of.len() > 2;
        let menu = if crowd { crowd_menu(&root, self.limits.crowd.0) } else { best_menu(&root, self.limits.post[self.street], hands) };
        let mut cfg = SolverConfig::new(menu);
        cfg.follow_all = self.limits.crowd.1 / ROUNDS[self.street];
        cfg.track_values = true;
        cfg.tremble = 0.01;
        cfg.rough_equity = self.limits.rough;
        cfg.seed = self.seed.wrapping_mul(0x9E37_79B9_7F4A_7C15).wrapping_add(self.street as u64 + 1);
        self.post = Some(Street::new(root, &self.board, ranges, cfg, &[], &self.keep));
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
        let adapts = self.answers_habits(seat);
        if let Some((chart, node)) = base {
            if !adapts && (wanted.is_none() || self.find_chart(lib, seat, wanted).is_some_and(|x| fits(&x))) {
                self.book = Book::Chart { chart, node };
                return true;
            }
        }
        if let Book::Live(l) = &mut self.book {
            let nd = &l.solver.nodes[l.node];
            let known = nd.kind == PKind::Decision && l.seats[nd.player as usize] == seat;
            let has = wanted.is_none_or(|w| l.solver.child(l.node, w).is_some());
            if known && has && (l.adapts || !adapts) {
                l.base = base;
                return l.solver.iterations >= self.limits.enough[0];
            }
        }
        match self.live_solver(lib, seat, wanted, base) {
            Some(l) => {
                self.book = Book::Live(Box::new(Live { adapts, ..l }));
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
        let live = self.betting.next.and_then(|seat| self.live_solver(&Library::default(), seat, None, None));
        let is_possible = live.is_some();
        self.book = live.map_or(Book::Unknown, |l| Book::Live(Box::new(l)));
        is_possible
    }

    /// Runs the solve for the current decision. `progress` tells how much of the
    /// available time is used up (0 to 1). Habits are brought in once most of the
    /// time or of the usual work is gone.
    pub fn run(&mut self, iterations: u32, progress: f32) {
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
            (Some(s), _) => s.run(iterations),
            (None, Book::Live(l)) => l.solver.run(iterations),
            _ => {}
        }
    }

    fn answer_habits(&mut self) {
        let habits = self.habits();
        if let Some(s) = self.post.as_mut() {
            if self.exploit && s.can_exploit() && habits.iter().any(|x| !x.is_none()) {
                s.exploit(&habits, MODEL_WEIGHT);
            }
        } else if let Book::Live(l) = &mut self.book {
            if l.adapts && l.balanced.is_empty() && l.solver.iterations >= 30 {
                exploit_preflop(l, &self.shifts, &self.styles, self.bb);
            }
        }
    }

    pub fn iterations(&self) -> u32 {
        match (&self.post, &self.book) {
            (Some(s), _) => s.solver.iterations,
            (None, Book::Live(l)) => l.solver.iterations,
            _ => u32::MAX,
        }
    }

    /// Iterations a solve on this street usually gets.
    fn usual_work(&self) -> f32 {
        match &self.post {
            Some(s) if s.has_crowd() => (self.limits.crowd.1 / s.work()).clamp(20.0, 8000.0) as f32,
            _ => self.limits.enough[self.street] as f32,
        }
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

    /// Iterations after which `share` of the usual work is done, 1 being all of
    /// it. Half of the work is due again after something unforeseen.
    pub fn enough(&self, share: f32) -> u32 {
        let e = share * self.usual_work();
        let again = if self.street > 0 { self.rebuilt_at + (e / 2.0).ceil() as u32 } else { 0 };
        if self.starts_over() { again } else { again.max(e.ceil() as u32) }
    }

    /// Share of the usual work that is done.
    pub fn done(&self) -> f32 {
        let (e, i) = (self.usual_work(), self.iterations());
        let all = if self.starts_over() { f32::MAX } else { i as f32 / e };
        if self.street > 0 && self.rebuilt_at > 0 { all.min((i - self.rebuilt_at) as f32 / (e / 2.0)) } else { all }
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
        let seat = self.betting.next.unwrap();
        if let Book::Chart { chart, node } = self.book {
            return self.chart_policy(lib, chart, node);
        }
        let Book::Live(l) = &mut self.book else { return self.no_idea(seat) };
        l.refresh();
        let id = l.node;
        let kept = l.balanced.iter().find(|x| x.0 == id);
        let mut p = ClassPolicy { seat, actions: l.solver.actions(id), freq: l.solver.average(id), ev: l.solver.values(id), source: Source::Solver, added: false };
        let Some((chart, node)) = l.base else {
            if let Some(k) = kept {
                if balanced {
                    p.freq = k.1.clone();
                } else {
                    p.freq = in_rows(&restrict(&flat(&p.freq), &flat(&k.1), 0.05, p.actions.len()));
                }
            }
            return p;
        };
        if balanced {
            return self.chart_policy(lib, chart, node);
        }
        let before = kept.map(|x| x.2.clone());
        let left_out = (0..self.n).filter(|i| self.betting.is_live(*i) && !l.seats.contains(i)).count();
        let mut c = self.chart_policy(lib, chart, node);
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
        out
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
                if all_in || to as f32 >= 0.45 * max as f32 {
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

    /// How likely each hand is to have taken `a`, given a policy and what the
    /// player held. Plays that the policy hardly ever makes are credited to the
    /// hands for which they cost least.
    fn class_weights(&self, p: &ClassPolicy, r: &Row, a: Action) -> Row {
        let group = |k: Kind| if k.aggressive() { 9 } else { k as u8 };
        let near = (0..p.actions.len())
            .filter(|&i| group(p.actions[i].kind) == group(a.kind))
            .min_by_key(|&i| (p.actions[i].to - a.to).abs());
        let t = tables();
        let mass: f32 = (0..N).map(|h| r[h] * t.combos[h]).sum::<f32>().max(1e-9);
        if a.kind == Kind::Call && self.line.raises == 0 && near.is_none() {
            // A limp where balanced play never limps: hands worth playing but
            // not proud of it. Strong hands mostly raise.
            let raise = (0..p.actions.len()).find(|&i| p.actions[i].kind.aggressive());
            let mut w = [0.5f32; N];
            if let Some(k) = raise {
                let s = |x: f32| 1.0 / (1.0 + (-x).exp());
                for h in 0..N {
                    let e = p.ev[k][h] / self.bb as f32;
                    w[h] = (s((e + 0.35) / 0.15) * (1.0 - 0.6 * s((e - 1.0) / 0.3))).max(0.004);
                }
            }
            return w;
        }
        if let Some(i) = near {
            let f: f32 = (0..N).map(|h| r[h] * t.combos[h] * p.freq[i][h]).sum::<f32>() / mass;
            if f >= 0.015 {
                return p.freq[i];
            }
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
        let tilt = Tilt::new(&flat(&q.freq), &flat(&q.ev), &kinds, 0.15 * self.bb as f32);
        let w: Vec<f32> = (0..N).map(|h| r[h] * t.combos[h]).collect();
        let lean = tilt.fit(&w, &[(1 << kinds[i] as u8, 0.04)]);
        let play = tilt.apply(&lean);
        let mut out = [0f32; N];
        out.copy_from_slice(&play[i * N..(i + 1) * N]);
        out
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

    /// Raw preflop equity of every hand class against the ranges of everybody
    /// who has put chips in voluntarily, or of all others if nobody has.
    pub fn class_equity(&self, seat: usize) -> Row {
        let b = &self.betting;
        let live: Vec<usize> = (0..self.n).filter(|&i| i != seat && b.is_live(i)).collect();
        let entered: Vec<usize> = live.iter().copied().filter(|&i| b.ever & (1 << i) != 0).collect();
        let who = if entered.is_empty() { live } else { entered };
        class_share(&who.iter().map(|&i| &self.classes[i]).collect::<Vec<_>>())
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

    fn chart_seat(&self, c: &crate::charts::Chart, seat: usize) -> usize {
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
        let depth = self.depth_for(seat);
        let c = lib.nearest(self.n, depth)?;
        let chart = lib.charts.iter().position(|x| std::ptr::eq(x, c))?;
        let scale = CHART_BB as f32 / self.bb as f32;
        let mut id = c.start(self.n)?;
        let mut off = 0f32;
        for a in &self.pre_path {
            let (i, o) = c.step(id, a.kind, a.to as f32 * scale)?;
            if a.kind.aggressive() {
                // Unusual sizes matter less the longer ago they were chosen.
                off = o + off / 2.0;
            }
            id = c.nodes[id].child[i] as usize;
            if id == 0 {
                return None;
            }
        }
        if c.nodes[id].player as usize != self.chart_seat(c, seat) {
            return None;
        }
        let mut stretch = 0.35 * (depth / c.depth_bb).ln().abs();
        if self.line.raises > 0 {
            stretch *= 1.6;
        }
        off += stretch;
        if let Some(w) = wanted {
            match c.step(id, w.kind, w.to as f32 * scale) {
                Some((_, o)) => off = off.max(o * 1.4),
                None => off = off.max(1.0),
            }
        }
        Some((chart, id, off))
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

    fn live_solver(&self, lib: &Library, seat: usize, wanted: Option<Action>, base: Option<(usize, usize)>) -> Option<Live> {
        let b = &self.betting;
        let mut sizes = PreflopSizes { limp: Limp::SmallBlind, ..Default::default() };
        let depth = self.depth_for(seat);
        let std = crate::charts::chart_sizes(self.n, depth);
        sizes = PreflopSizes { limp: sizes.limp, ..std };
        // Least important first: players still to act who are far from the
        // blinds. Those who put chips in are never left out.
        let mut order: Vec<usize> = (0..self.n)
            .filter(|&i| i != seat && b.is_live(i) && b.behind(i) > 0 && b.ever & (1 << i) == 0)
            .collect();
        order.sort_by_key(|&i| {
            if self.exploit && !self.shifts[i].preflop_is_zero() {
                100
            } else if i as u8 == self.line.bb {
                50
            } else if i as u8 == self.line.sb {
                20
            } else {
                i
            }
        });
        let mut keep: Vec<usize> = (0..self.n).filter(|&i| b.is_live(i)).collect();
        let ladder = [[7usize, 3, 2, 1, 2], [4, 1, 1, 1, 1], [2, 1, 0, 0, 0]];
        let min_callers = self.line.callers as usize;
        // With fewer players around, many more hands would be worth playing, and
        // the others would defend against those. So the solve starts with the
        // hands that play on at the full table. What the rest is worth comes out
        // all the same.
        let plays_on: Option<Row> = base.map(|(chart, node)| {
            let p = self.chart_policy(lib, chart, node);
            let fold = p.actions.iter().position(|a| a.kind == Kind::Fold);
            fold.map_or([1.0; N], |f| p.freq[f].map(|x| (1.0 - x).max(0.002)))
        });
        loop {
            let (mut spot, seats) = self.reduced_spot(&keep);
            let mut known: Vec<Row> = seats.iter().map(|&i| self.classes[i]).collect();
            if let (Some(w), Some(me)) = (&plays_on, seats.iter().position(|&i| i == seat)) {
                for r in [&mut spot.ranges[me], &mut known[me]] {
                    r.iter_mut().zip(w).for_each(|(r, x)| *r *= x);
                }
            }
            for callers in ladder {
                let mut z = PreflopSizes { max_callers: callers, ..sizes.clone() };
                // Never make the player to act an outlaw: they may still call.
                let r = (self.line.raises as usize).min(4);
                z.max_callers[r] = z.max_callers[r].max(min_callers + 1);
                z.all_in_callers = z.max_callers.map(|most| most.max(1));
                if PreflopSolver::size(&spot, &z, self.limits.pre + 1) <= self.limits.pre {
                    let path: Vec<Action> = wanted.into_iter().collect();
                    let solver = PreflopSolver::new(&spot, &z, Realization::embedded(), &path, usize::MAX);
                    return Some(Live {
                        solver,
                        seats,
                        known,
                        raised: spot.line.raised,
                        steps: vec![],
                        node: 0,
                        valued_at: u32::MAX,
                        balanced: vec![],
                        adapts: false,
                        base,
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
            self.add_option(&mut p, w);
        }
        let c = &tables().combos;
        let (seat, h) = (p.seat, CLASS_OF[combo] as usize);
        let r = self.classes[seat];
        let mass: f32 = (0..N).map(|k| r[k] * c[k]).sum::<f32>().max(1e-9);
        let mean = |row: &Row| (0..N).map(|k| r[k] * c[k] * row[k]).sum::<f32>() / mass;
        let eq = self.class_equity(seat);
        let response = (0..p.actions.len())
            .map(|i| p.actions[i].kind.aggressive().then(|| self.class_response(lib, &p, i, h)).flatten())
            .collect();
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
        let noise = |i: usize| {
            let is_quick = answers || p.source == Source::Solver || (p.added && i + 1 == p.actions.len());
            bb * if is_quick { 0.06 } else { 0.03 }
        };
        let reach = self.ranges_now();
        Facts {
            actor: seat,
            pot: self.pot(),
            to_call: self.betting.to_call(seat),
            ev: p.actions.iter().zip(&p.ev).map(|(a, e)| e[h].max(least_value(*a, self.betting.commit[seat]))).collect(),
            noise: (0..p.actions.len()).map(noise).collect(),
            freq: p.freq.iter().map(|f| f[h]).collect(),
            range_freq: p.freq.iter().map(mean).collect(),
            response,
            equity: eq[h],
            range_equity: mean(&eq),
            reach,
            equities,
            strategy: spread_classes(&p).freq,
            actions: p.actions,
        }
    }

    /// Makes sure that what a player did is among the options.
    fn add_option(&mut self, p: &mut ClassPolicy, w: Action) {
        let near = most_like(&w, &p.actions).filter(|_| w.kind.aggressive());
        if let Some(ev) = self.compared(p, w) {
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
    /// in the chart plus what a quick solve finds between the two.
    fn compared(&mut self, p: &ClassPolicy, w: Action) -> Option<Row> {
        let Book::Live(l) = &mut self.book else { return None };
        l.base?;
        l.refresh();
        let (menu, ev) = (l.solver.actions(l.node), l.solver.values(l.node));
        let new = menu.iter().position(|a| *a == w)?;
        let (i, j) = relative(&p.actions, &menu, w)?;
        let mut out = p.ev[i];
        for h in 0..N {
            out[h] += ev[new][h] - ev[j][h];
        }
        Some(out)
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
        let mut out = self.balanced_response(lib, p, action, h)?;
        let Book::Live(l) = &self.book else { return Some(out) };
        if l.balanced.is_empty() {
            return Some(out);
        }
        // What habits change about it, as far as the quick solve goes.
        let near = l.solver.actions(l.node)[most_like(&p.actions[action], &l.solver.actions(l.node))?];
        let first = l.solver.child(l.node, near)?;
        let [before, after] = [Tree::Live(l), Tree::Habits(l)].map(|tree| self.reaction(&tree, first, p.seat, h));
        let (before, after) = (before?, after?);
        out.fold = (out.fold * after.fold / before.fold.max(0.02)).min(1.0);
        out.raise = (out.raise * after.raise / before.raise.max(0.01)).min(1.0 - out.fold);
        out.equity_called = (out.equity_called + after.equity_called - before.equity_called).clamp(0.0, 1.0);
        out.equity_folded = (out.equity_folded + after.equity_folded - before.equity_folded).clamp(0.0, 1.0);
        Some(out)
    }

    /// The same if everybody plays balanced.
    fn balanced_response(&self, lib: &Library, p: &ClassPolicy, action: usize, h: usize) -> Option<Response> {
        // Menu entries may have been merged or dropped: match by order of size
        // among raises.
        let in_chart = |chart: usize, node: usize, action: usize| {
            let c = &lib.charts[chart];
            let rank = p.actions[..action].iter().filter(|a| a.kind.aggressive()).count();
            let i = (0..c.nodes[node].actions.len()).filter(|&i| c.nodes[node].actions[i].kind.aggressive()).nth(rank)?;
            self.reaction(&Tree::Chart(c), c.nodes[node].child[i] as usize, p.seat, h)
        };
        let l = match &self.book {
            Book::Unknown => return None,
            Book::Chart { chart, node } => return in_chart(*chart, *node, action),
            Book::Live(l) => l,
        };
        let in_solve = |a: Action| self.reaction(&Tree::Live(l), l.solver.child(l.node, a)?, p.seat, h);
        let Some((chart, node)) = l.base else { return in_solve(p.actions[action]) };
        if !p.added || action + 1 < p.actions.len() {
            return in_chart(chart, node, action);
        }
        // Players the quick solve leaves out would react, too. Their part is
        // taken from the closest size in the chart.
        let mut out = in_solve(p.actions[action])?;
        let menu = l.solver.actions(l.node);
        let near = relative(&p.actions[..action], &menu, p.actions[action]).filter(|x| p.actions[x.0].kind.aggressive());
        if let Some((full, part)) = near.and_then(|(i, j)| Some((in_chart(chart, node, i)?, in_solve(menu[j])?))) {
            out.fold = (out.fold * full.fold / part.fold.max(0.02)).min(1.0);
            out.raise = (out.raise * full.raise / part.raise.max(0.01)).min(1.0 - out.fold);
        }
        Some(out)
    }

    /// How the others react once `seat` has raised and the tree is at `id`.
    fn reaction(&self, tree: &Tree, mut id: usize, seat: usize, h: usize) -> Option<Response> {
        let t = tables();
        let mut out = Response::default();
        let (mut still, mut called, mut folded) = (1f32, 0f32, 0f32);
        let mut any = false;
        // Everybody who can still act, as long as all fold.
        while let Some((who, acts, s, kids)) = tree.decision(id, self.n) {
            if who == seat {
                break;
            }
            any = true;
            let Some(f) = acts.iter().position(|a| a.kind == Kind::Fold) else { break };
            let (mut fw, mut sw, mut rw) = ([0f32; N], [0f32; N], 0f32);
            let (mut fs, mut ss) = (0f32, 0f32);
            for k in 0..N {
                let w = self.classes[who][k] * t.deal[h * N + k];
                fw[k] = self.classes[who][k] * s[f][k];
                sw[k] = self.classes[who][k] * (1.0 - s[f][k]);
                fs += w * s[f][k];
                ss += w * (1.0 - s[f][k]);
                rw += w * (0..acts.len()).filter(|&i| acts[i].kind.aggressive()).map(|i| s[i][k]).sum::<f32>();
            }
            let all = (fs + ss).max(1e-12);
            out.raise += still * rw / all;
            out.equity_called += still * ss / all * class_share(&[&sw])[h];
            out.equity_folded += still * fs / all * class_share(&[&fw])[h];
            called += still * ss / all;
            folded += still * fs / all;
            still *= fs / all;
            id = kids[f];
        }
        if !any {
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

/// Player, actions, strategy, and where each action leads.
type Decision = (usize, Vec<Action>, Vec<Row>, Vec<usize>);

impl Tree<'_> {
    fn decision(&self, id: usize, players: usize) -> Option<Decision> {
        match self {
            // Charts have no entry (0) for what practically never happens.
            Tree::Chart(_) if id == 0 => None,
            Tree::Chart(c) => {
                let nd = &c.nodes[id];
                let seat = nd.player as usize;
                let seat = if c.players == players || seat < 2 { seat } else { seat + players - c.players };
                Some((seat, nd.actions.clone(), nd.strategy(), nd.child.iter().map(|&x| x as usize).collect()))
            }
            Tree::Live(l) | Tree::Habits(l) => {
                let nd = &l.solver.nodes[id];
                if nd.kind != PKind::Decision {
                    return None;
                }
                let first = nd.first_child as usize;
                let kept = l.balanced.iter().find(|x| x.0 == id && matches!(self, Tree::Live(_)));
                let p = kept.map_or_else(|| l.solver.average(id), |x| x.1.clone());
                Some((l.seats[nd.player as usize], l.solver.actions(id), p, (first..first + nd.num_actions as usize).collect()))
            }
        }
    }
}

/// An option both menus have that `w` can be compared with: for a raise or a
/// limp the closest raise, otherwise folding or checking.
fn relative(chart: &[Action], live: &[Action], w: Action) -> Option<(usize, usize)> {
    let raise = Action::new(Kind::Raise, w.to);
    let others: Vec<Action> = live.iter().map(|a| if *a == w { Action::new(Kind::Check, -1) } else { *a }).collect();
    let pair = most_like(&raise, chart).and_then(|i| Some((i, most_like(&chart[i], &others)?)));
    pair.or_else(|| {
        let passive = |m: &[Action]| m.iter().position(|a| a.kind == Kind::Fold || (a.kind == Kind::Check && a.to >= 0));
        Some((passive(chart)?, passive(&others)?))
    })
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

fn spread_classes(p: &ClassPolicy) -> Policy {
    let wide = |rows: &[Row]| -> Vec<f32> {
        rows.iter().flat_map(|r| (0..NUM_COMBOS).map(move |c| r[CLASS_OF[c] as usize])).collect()
    };
    Policy { seat: p.seat, actions: p.actions.clone(), freq: wide(&p.freq), ev: wide(&p.ev), source: p.source }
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
    let tilt = Tilt::new(&flat(p), &flat(ev), kinds, 0.15 * bb as f32);
    Some(in_rows(&tilt.apply(&tilt.fit(&w, &goals))))
}

/// Second phase of a live preflop solve; see `Street::exploit`. What habits have
/// to do with what everybody holds already counts from here on as well.
fn exploit_preflop(l: &mut Live, shifts: &[Shifts], styles: &[Option<Style>], bb: i32) {
    l.solver.compute_values();
    let mut models = vec![];
    // Walk the tree with everybody's reach, remembering who has raised.
    let mut todo = vec![(0usize, l.known.clone(), l.solver.root_raises as usize, l.raised)];
    while let Some((id, reach, raises, raised)) = todo.pop() {
        let nd = l.solver.nodes[id].clone();
        if nd.kind != PKind::Decision {
            continue;
        }
        let me = nd.player as usize;
        let actions = l.solver.actions(id);
        let mut p = l.solver.average(id);
        let values = l.solver.values(id);
        let (habit, sure) = if let Some(style) = styles[l.seats[me]] {
            // Before the flop habits do not depend on the pot.
            let at = Moment { street: 0, raises, pot: 0, bb };
            (style.play(&actions, &flat(&p), &flat(&values), at).map(|q| in_rows(&q)), 1.0)
        } else {
            let kinds: Vec<Kind> = actions.iter().map(|a| a.kind).collect();
            let goals = shifts[l.seats[me]].before_flop(raises, raised & (1 << me) != 0);
            (habitual(&goals, &kinds, &p, &values, &reach[me], bb), MODEL_WEIGHT)
        };
        if let Some(q) = habit {
            p.iter_mut().flatten().zip(q.iter().flatten()).for_each(|(p, q)| *p += sure * (q - *p));
            models.push((id, sure, q));
        }
        for (i, a) in actions.iter().enumerate() {
            let mut r = reach.clone();
            r[me].iter_mut().zip(&p[i]).for_each(|(x, p)| *x *= p);
            let up = a.kind.aggressive();
            todo.push((nd.first_child as usize + i, r, raises + up as usize, raised | (up as u8) << me));
        }
    }
    l.balanced = l.solver.decisions().into_iter().map(|id| (id, l.solver.average(id), l.solver.values(id))).collect();
    l.solver.ranges = l.known.clone();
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

/// The option most like `a`: same kind of action, closest size.
fn most_like(a: &Action, menu: &[Action]) -> Option<usize> {
    let same = |x: &Action| x.kind == a.kind || (x.kind.aggressive() && a.kind.aggressive());
    let off = |x: &Action| (x.to.max(1) as f32 / a.to.max(1) as f32).ln().abs();
    (0..menu.len()).filter(|&i| same(&menu[i])).min_by(|&i, &j| off(&menu[i]).total_cmp(&off(&menu[j])))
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

fn best_menu(root: &Root, limit: f64, hands: usize) -> TreeConfig {
    let all = menus(root.street);
    let last = all.len() - 1;
    for (i, m) in all.iter().enumerate() {
        if i == last || affordable(root, m, hands.max(60), limit) {
            return m.clone();
        }
    }
    unreachable!()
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
        Limits { post: [0.0, 6e4, 4e4, 4e4], pre: 60, enough: [6, 40, 40, 40], crowd: (20_000, 2e7), rough: false }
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
        let mut lib = Library::default();
        lib.add(crate::charts::Chart::solve(3, 100.0, &Realization::zero(), 60, 1e-4).0);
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
        let lib = three_handed();
        let [usual, folds, raises] = against_the_button(&lib, Shifts::default());
        // Somebody who opens too much holds more hands and gets more resistance.
        let [loose, less, _] = against_the_button(&lib, Shifts { enter: 1.2, open: 1.2, ..Shifts::default() });
        assert!(loose > 1.2 * usual && less < folds - 0.02, "{loose} hands instead of {usual}, {less} folds instead of {folds}");
        let [tight, more, _] = against_the_button(&lib, Shifts { enter: -1.2, open: -1.2, ..Shifts::default() });
        assert!(tight < 0.8 * usual && more > folds + 0.02, "{tight} hands instead of {usual}, {more} folds instead of {folds}");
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
        s.limits.enough = [6, 240, 240, 240];
        s.set_styles(vec![style, None], 0b10);
        play(&mut s, &lib, &[(Raise, 250), (Call, 250)]);
        s.deal(&parse_cards("Kh 8d 3c").unwrap());
        play(&mut s, &lib, &[(Check, 0)]);
        s.include(combo(hand));
        while !s.locate(&lib, None) {
            s.run(20, 0.7);
        }
        assert_eq!(s.is_exploiting(), style.is_some());
        let f = s.facts(&lib, combo(hand), None);
        let i = f.actions.iter().position(|a| a.kind == Bet && (300..450).contains(&a.to)).unwrap();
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
        assert!(fewer < folds - 0.08, "a station folds {fewer}, balanced play {folds}");
        assert!(station_value > usual_value + 0.1, "a good hand gains {station_value} by betting, otherwise {usual_value}");
        assert!(station_bluff < usual_bluff - 0.3, "a bluff gains {station_bluff}, otherwise {usual_bluff}");
        let (nit_bluff, folds_too_late) = bet_against(Some(Style::Nit), bluff);
        assert!(folds_too_late < folds - 0.08 && nit_bluff < usual_bluff - 0.1, "{folds_too_late} folds, a bluff gains {nit_bluff}");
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
