//! One postflop street as it is being played: a solver for the street plus the
//! actions seen so far. Bots ask it what to do next, the coach asks it what each
//! option was worth, and both ask it for everybody's range when the street ends.

use crate::cards::{cards_mask, combo_mask, Card, NUM_COMBOS};
use crate::solver::{shares, Estimates, Later, Model, Solver, SolverConfig, FEW_RUNOUTS};
use crate::style::{Moment, Style};
use crate::tilt::{Tilt, FOLD, RAISE};
use crate::tree::{most_like, Action, Kind, NodeKind, Root, Tree, TreeConfig};

pub struct Street {
    root: Root,
    board: Vec<Card>,
    ranges: Vec<Vec<f32>>,
    cfg: SolverConfig,
    extra: Vec<usize>,
    /// Sum of each starting range: turns the solver's normalised weights back
    /// into "share of this hand still held".
    mass: Vec<f32>,
    path: Vec<Action>,
    /// `path` as child indices.
    steps: Vec<usize>,
    /// Something the player to act may do that was not on the menu.
    wanted: Option<Action>,
    /// The actions that the present tree was built around.
    built: Vec<Action>,
    /// Balanced play at every decision of this street, kept when the solver goes
    /// on to assume habits.
    balanced: Vec<Balanced>,
    /// What is known about each player, if anything is.
    habits: Vec<Habit>,
    /// How many actions of `path` have been checked for surprises, and the
    /// iteration at which enough is known to check the others.
    checked: usize,
    check_at: u32,
    /// Iteration at which something unforeseen last changed the problem.
    changed_at: u32,
    /// The surprises: which action of `path`, and how likely each of the 1326
    /// combos was to take it.
    surprises: Vec<(usize, Vec<f32>)>,
    /// The same for what players with habits have done.
    habitual: Vec<(usize, Vec<f32>)>,
    /// If somebody's style is known.
    truth: Option<Truth>,
    /// Whether the solver looks into what unusual options would lead to, see
    /// `wonder`.
    wonders: bool,
    /// With a crowd it takes a while to find out which hands the latest surprise
    /// came from. That depends on the answers to it, and those on the hands.
    doubt: Option<Doubt>,
    /// Work per iteration, see `work`.
    work: f64,
    /// For tools that use `rewind` with a crowd: what is known about lines that
    /// have been left is kept, which takes a lot of memory.
    pub goes_back: bool,
    pub solver: Solver,
}

struct Balanced {
    id: usize,
    /// actions x hands
    strategy: Vec<f32>,
    /// What the actions are worth while nobody answers habits. Only kept for
    /// players who have some.
    values: Option<Vec<f32>>,
}

/// What is really going on if somebody's style is known. They have got to this
/// street with other hands than it seems, and play them differently. But nobody
/// at the table knows that, the players themselves included. So what they do
/// follows from what everybody seems to hold, which is what `Street::solver` goes
/// on working with, just as their own thoughts do. Only the best answer to it
/// follows from the truth.
struct Truth {
    /// What everybody held when the street began, by combo.
    held: Vec<Vec<f32>>,
    /// How likely each combo was to take the actions of `path`, where somebody
    /// whose style is known took them.
    shares: Vec<Option<Vec<f32>>>,
    /// Looks for the best answer at the decision that is open.
    solver: Option<Solver>,
    work: f64,
}

struct Doubt {
    /// Which action of `path`.
    k: usize,
    /// Equity of every hand before it.
    equity: Vec<f32>,
    /// How likely each hand is to take it: the latest guess, and the average of
    /// all so far. The others get better by playing against the guesses; what
    /// both sides settle on are the averages.
    guess: Vec<f32>,
    share: Vec<f32>,
    guesses: u32,
    /// The iteration at which to guess again.
    next: u32,
}

/// Iterations between two guesses.
const GUESS_EVERY: u32 = 4;

/// A habit is followed with this probability, and otherwise the player plays
/// well; see `examples/exploit.rs` for the evidence.
pub const MODEL_WEIGHT: f32 = 0.8;

/// How a player's frequencies differ from balanced play, in probability.
/// `bet` applies when nobody has bet yet, `fold` and `raise` when facing a bet.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Shift {
    pub bet: f32,
    pub fold: f32,
    pub raise: f32,
}

impl Shift {
    pub fn is_zero(&self) -> bool {
        *self == Shift::default()
    }
}

/// What is known about how a player plays a street.
#[derive(Clone, Copy, Debug)]
pub enum Habit {
    /// What can be seen from outside.
    Shift(Shift),
    /// Everything: which style it is, and so what they do with every single hand.
    Style(Style),
}

/// Whose style is known, one bit per player.
fn known(habits: &[Habit]) -> u8 {
    habits.iter().enumerate().fold(0, |all, (i, h)| all | (matches!(h, Habit::Style(_)) as u8) << i)
}

impl From<Shift> for Habit {
    fn from(shift: Shift) -> Habit {
        Habit::Shift(shift)
    }
}

impl Habit {
    pub fn is_none(&self) -> bool {
        matches!(self, Habit::Shift(s) if s.is_zero())
    }

    /// Chance that the player follows it. What is only seen from outside may be
    /// wrong, or change: then `weight`.
    fn trust(&self, weight: f32) -> f32 {
        if matches!(self, Habit::Style(_)) { 1.0 } else { weight }
    }
}

/// Value a player has to lose before they notice, as a share of the pot.
pub const TAU: f32 = 0.05;

/// An action that balanced play takes less often than this is a surprise. It
/// has to come from somewhere, so the hands for which it costs least are taken
/// to make it this often.
pub const SURPRISE: f32 = 0.015;
const SURPRISE_COUNTS_AS: f32 = 0.03;

const ODD_BETS_BY_ANY_HAND: f32 = 0.5;

const SURPRISE_ERROR_IN_POTS: f32 = 0.025;

/// Habits are looked for in this many decisions at most, the likeliest ones:
/// with two players and with more.
const MOST_MODELS: [usize; 2] = [60, 30];

/// Ways the board can run out that are enough to tell how a habit shows. Six
/// times as many made no more of a difference than another seed, and with three
/// players they took half a second.
const HABIT_RUNOUTS: usize = 50;

/// What a bet or raise leads to, seen from one hand.
#[derive(Clone, Copy, Debug, Default)]
pub struct Response {
    /// Everybody folds.
    pub fold: f32,
    /// Somebody raises.
    pub raise: f32,
    /// Equity against the hands that continue, and against those that fold.
    pub equity_called: f32,
    pub equity_folded: f32,
}

pub struct Facts {
    pub actor: usize,
    pub actions: Vec<Action>,
    pub pot: i32,
    pub to_call: i32,
    /// Chips relative to folding, for the hand in question.
    pub ev: Vec<f32>,
    pub noise: Vec<f32>,
    pub freq: Vec<f32>,
    /// The same choice averaged over the actor's whole range.
    pub range_freq: Vec<f32>,
    pub response: Vec<Option<Response>>,
    pub equity: f32,
    pub range_equity: f32,
    /// Per player: share of each combo still held (1326).
    pub reach: Vec<Vec<f32>>,
    /// Per player: equity of each combo against the others' ranges (1326).
    pub equities: Vec<Vec<f32>>,
    /// actions x 1326.
    pub strategy: Vec<f32>,
}

/// Work per unit of `Tree::work` and hand, by number of players.
fn per_node(players: usize) -> f64 {
    if players == 2 { 1.0 } else { 0.9 * players as f64 }
}

/// Whether an iteration with this menu stays within `limit`. Lets the caller
/// pick the richest menu that still runs in time.
pub fn affordable(root: &Root, cfg: &TreeConfig, hands: usize, limit: f64) -> bool {
    let players = root.stacks.len();
    let most = limit / (per_node(players) * (hands * players) as f64);
    Tree::build_within(root, cfg, &[], most as isize).is_some()
}

fn masses(ranges: &[Vec<f32>], solver: &Solver) -> Vec<f32> {
    ranges.iter().map(|r| solver.combos.iter().map(|&c| r[c as usize]).sum::<f32>()).collect()
}

impl Street {
    pub fn new(root: Root, board: &[Card], ranges: Vec<Vec<f32>>, cfg: SolverConfig, path: &[Action], extra: &[usize]) -> Street {
        assert!(path.is_empty() || ranges.len() == 2, "with a crowd every action needs some rounds before it");
        let solver = Solver::new(&root, board, &ranges, &cfg, path, extra);
        let mut s = Street {
            mass: masses(&ranges, &solver),
            habits: vec![Shift::default().into(); ranges.len()],
            root,
            board: board.to_vec(),
            ranges,
            cfg,
            extra: extra.to_vec(),
            path: path.to_vec(),
            steps: vec![],
            wanted: None,
            built: path.to_vec(),
            balanced: vec![],
            checked: path.len(),
            check_at: 0,
            changed_at: 0,
            surprises: vec![],
            habitual: vec![],
            truth: None,
            wonders: false,
            doubt: None,
            work: 0.0,
            goes_back: false,
            solver,
        };
        s.steps = s.locate();
        s.focus();
        s
    }

    /// The same with players whose style is known: everybody seems to hold `seems`
    /// when the street begins, but really holds `held`.
    pub fn seen_through(root: Root, board: &[Card], seems: Vec<Vec<f32>>, held: Vec<Vec<f32>>, cfg: SolverConfig, extra: &[usize]) -> Street {
        let peaks: Vec<f32> = held.iter().map(|r| r.iter().cloned().fold(0.0, f32::max)).collect();
        let is_held = |c: usize| held.iter().zip(&peaks).any(|(r, peak)| r[c] > 2e-3 * peak);
        let extra: Vec<usize> = (0..NUM_COMBOS).filter(|&c| extra.contains(&c) || is_held(c)).collect();
        let mut s = Street::new(root, board, seems, cfg, &[], &extra);
        s.truth = Some(Truth { held, shares: vec![], solver: None, work: 0.0 });
        s
    }

    /// With several players the work goes where it is needed: into what comes
    /// after the actions that have been checked, with the ranges that led there.
    /// With two players there is time to keep working on the whole street.
    fn focus(&mut self) {
        let at = self.node(self.checked);
        if self.has_crowd() && self.solver.tree.nodes[at].kind == NodeKind::Decision {
            self.aim();
            if !self.goes_back {
                let way: Vec<usize> = (0..=self.checked).map(|k| self.node(k)).collect();
                self.solver.forget_beside(&way);
            }
        }
        let unit = per_node(self.solver.np) * self.solver.num_hands() as f64;
        self.work = unit * self.solver.set_replies(if self.has_crowd() { self.cfg.follow_all / unit } else { f64::INFINITY });
    }

    fn aim(&mut self) {
        let Some(d) = self.doubt.take() else {
            let reach = self.reach_before(self.checked);
            return self.solver.start_from(self.node(self.checked), reach);
        };
        let mut reach = self.reach_before(d.k);
        let who = self.solver.tree.nodes[self.node(d.k)].player as usize;
        reach[who].iter_mut().zip(&d.guess).for_each(|(r, g)| *r *= g);
        self.solver.start_from(self.node(d.k + 1), reach);
        self.solver.measure(self.node(d.k), self.steps[d.k]);
        self.doubt = Some(d);
    }

    /// More than two players.
    pub fn has_crowd(&self) -> bool {
        self.solver.np > 2
    }

    /// What is known about the players. From now on that also says which hands
    /// their actions come from. Answers to it are only looked for in `exploit`.
    pub fn set_habits(&mut self, habits: Vec<impl Into<Habit>>) {
        assert_eq!(habits.len(), self.solver.np);
        self.habits = habits.into_iter().map(Into::into).collect();
        self.solver.watch(known(&self.habits));
        if known(&self.habits) != 0 && self.truth.is_none() {
            self.truth = Some(Truth { held: self.ranges.clone(), shares: vec![None; self.path.len()], solver: None, work: 0.0 });
        }
    }

    fn has_style(&self, who: usize) -> bool {
        matches!(self.habits[who], Habit::Style(_))
    }

    /// Whether the style of anybody is known.
    pub fn sees_through(&self) -> bool {
        self.truth.is_some()
    }

    /// Child indices of `path` in the current tree.
    fn locate(&self) -> Vec<usize> {
        let mut id = 0;
        let mut out = Vec::with_capacity(self.path.len());
        for a in &self.path {
            let c = self.solver.tree.child_by_action(id, *a).expect("the path is always a branch");
            out.push(c - self.solver.tree.nodes[id].first_child as usize);
            id = c;
        }
        out
    }

    /// Node reached after the first `upto` actions.
    pub fn node(&self, upto: usize) -> usize {
        self.steps[..upto].iter().fold(0, |id, &i| self.solver.tree.nodes[id].first_child as usize + i)
    }

    /// The first `upto` actions with the players who took them.
    pub fn actions_before(&self, upto: usize) -> impl Iterator<Item = (usize, Action)> + '_ {
        (0..upto).map(|k| (self.solver.tree.nodes[self.node(k)].player as usize, self.path[k]))
    }

    /// Goes back to the decision after the first `upto` actions. For tools that
    /// look at several lines of one solve.
    pub fn rewind(&mut self, upto: usize) {
        self.back_to_the_table();
        if let Some(t) = &mut self.truth {
            t.shares.truncate(upto);
        }
        self.path.truncate(upto);
        self.steps.truncate(upto);
        self.checked = self.checked.min(upto);
        self.doubt = None;
        self.focus();
    }

    pub fn len(&self) -> usize {
        self.path.len()
    }

    pub fn is_empty(&self) -> bool {
        self.path.is_empty()
    }

    /// Rough work per iteration.
    pub fn work(&self) -> f64 {
        self.truth.as_ref().filter(|t| t.solver.is_some()).map_or(self.work, |t| t.work)
    }

    pub fn iterations(&self) -> u32 {
        self.truth.as_ref().and_then(|t| t.solver.as_ref()).unwrap_or(&self.solver).iterations
    }

    /// The iteration at which work on the present problem began. With a crowd that
    /// is the decision that is open now, and only once the actions before it have
    /// been checked.
    pub fn began_at(&self) -> u32 {
        self.changed_at
    }

    pub fn is_decision(&self, upto: usize) -> bool {
        self.solver.tree.nodes[self.node(upto)].kind == NodeKind::Decision
    }

    pub fn run(&mut self, iterations: u32) {
        if let Some(s) = self.truth.as_mut().and_then(|t| t.solver.as_mut()) {
            return s.run(iterations);
        }
        let end = self.solver.iterations + iterations;
        if self.checked < self.path.len() && self.check_at <= end {
            self.solver.run(self.check_at.saturating_sub(self.solver.iterations));
            self.check();
        }
        while let Some(next) = self.doubt.as_ref().map(|d| d.next).filter(|&next| next <= end) {
            self.solver.run(next - self.solver.iterations);
            self.think_again();
        }
        self.solver.run(end - self.solver.iterations);
    }

    /// Works out again which hands the latest surprise came from, now that the
    /// others have got better at answering it.
    fn think_again(&mut self) {
        let Some(mut d) = self.doubt.take() else { return };
        let id = self.node(d.k);
        self.solver.remove_model(id);
        let before = self.reach_before(d.k).swap_remove(self.solver.tree.nodes[id].player as usize);
        d.guess = self.likeliest(d.k, self.steps[d.k], &before, Some(d.equity.clone()));
        d.guesses += 1;
        let step = 2.0 / (d.guesses + 1) as f32;
        d.share.iter_mut().zip(&d.guess).for_each(|(s, g)| *s += step * (g - *s));
        self.surprises.retain(|x| x.0 != d.k);
        self.surprises.push((d.k, self.spread(&d.share)));
        self.expect_surprise(d.k, &d.share);
        d.next = self.solver.iterations + GUESS_EVERY;
        self.doubt = Some(d);
        if self.has_crowd() {
            self.aim();
        }
    }

    /// Records an action. Returns true when it changes what has to be solved, so
    /// that some more iterations are due: its size was not on the menu, balanced
    /// play hardly ever does this, or the work now goes elsewhere (see `focus`).
    /// `settled` is the number of iterations after which a new option can be
    /// judged.
    pub fn push(&mut self, a: Action, settled: u32) -> bool {
        let id = self.node(self.path.len());
        self.back_to_the_table();
        if self.truth.is_some() {
            let share = self.known_share(a);
            self.truth.as_mut().unwrap().shares.push(share);
        }
        self.wanted = None;
        self.path.push(a);
        if let Some(c) = self.solver.tree.child_by_action(id, a) {
            self.steps.push(c - self.solver.tree.nodes[id].first_child as usize);
            // With a crowd, work on this decision only began after the last action.
            let from = if self.has_crowd() { self.changed_at } else { 0 };
            self.check_at = self.check_at.max(from.saturating_add(settled));
            let is_surprise = self.check_at <= self.solver.iterations && self.check();
            return is_surprise || self.has_crowd() || self.truth.is_some();
        }
        self.rebuild();
        self.check_at = self.solver.iterations.saturating_add(settled);
        true
    }

    /// Makes sure that `a` is among the options of the player to act. True if it
    /// was missing, so that some more iterations are due.
    pub fn consider(&mut self, a: Action) -> bool {
        let id = self.node(self.path.len());
        if self.solver.tree.nodes[id].kind != NodeKind::Decision || self.solver.tree.child_by_action(id, a).is_some() {
            return false;
        }
        self.wanted = Some(a);
        self.rebuild();
        true
    }

    /// Looks for surprises and habits among the latest actions and tells the
    /// solver where they come from, so that everybody's answers make sense. True
    /// if there was a surprise.
    fn check(&mut self) -> bool {
        let mut found = false;
        self.doubt = None;
        for k in self.checked..self.path.len() {
            let r = self.reach_before(k);
            if let Some(share) = self.surprise(k, &r) {
                self.surprises.push((k, self.spread(&share)));
                self.expect_surprise(k, &share);
                let now = self.solver.iterations;
                self.solver.restart_after(self.node(k), self.steps[k], self.kept_after_surprise());
                self.changed_at = now;
                found = true;
                let next = self.node(k + 1);
                if k + 1 == self.path.len() && self.solver.tree.nodes[next].kind == NodeKind::Decision {
                    if self.has_crowd() {
                        self.solver.restart_weights();
                    }
                    let equity = self.solver.estimates(&self.steps[..k].to_vec()).equity;
                    self.doubt = Some(Doubt { k, equity, guess: share.clone(), share, guesses: 0, next: now + GUESS_EVERY });
                }
            } else if let Some(share) = self.as_usual(k, &r) {
                self.habitual.push((k, self.spread(&share)));
                self.expect_habit(k, &share);
            }
        }
        self.checked = self.path.len();
        if self.has_crowd() {
            self.focus();
            self.changed_at = self.solver.iterations;
        }
        found
    }

    /// How much of what is known about the time after a surprise to keep, measured
    /// with `examples/surprise.rs`.
    fn kept_after_surprise(&self) -> f32 {
        if self.has_crowd() { (12.0 / self.solver.iterations.max(12) as f32).powi(2) } else { 0.05 }
    }

    /// If action `k` is a surprise: how likely each hand is to take it.
    fn surprise(&mut self, k: usize, reach: &[Vec<f32>]) -> Option<Vec<f32>> {
        let (id, i, m) = (self.node(k), self.steps[k], self.solver.num_hands());
        let r = &reach[self.solver.tree.nodes[id].player as usize];
        let p = self.solver.play(id);
        let often = r.iter().zip(&p[i * m..]).map(|(a, b)| a * b).sum::<f32>() / r.iter().sum::<f32>().max(1e-12);
        (often < SURPRISE).then(|| self.likeliest(k, i, r, None))
    }

    /// How likely each hand is to take option `i` after `k` actions, given that it
    /// comes as a surprise. `r` is what the player holds before it.
    fn likeliest(&mut self, k: usize, i: usize, r: &[f32], equity: Option<Vec<f32>>) -> Vec<f32> {
        let (id, m) = (self.node(k), self.solver.num_hands());
        let node = self.solver.tree.nodes[id];
        let p = self.solver.play(id);
        let pot = self.solver.tree.tables[node.data as usize].pot as f32;
        let ev = self.solver.estimates_with(&self.steps[..k].to_vec(), equity).ev;
        // The tilt works on kinds of action; keep the one that was taken apart
        // from others of the same kind.
        let kinds: Vec<Kind> = (0..node.num_actions as usize).map(|j| if j == i { Kind::Check } else { Kind::Fold }).collect();
        let tilt = Tilt::new(&p, &ev, &kinds, TAU * pot);
        let lean = tilt.fit(r, &[(1 << Kind::Check as u8, SURPRISE_COUNTS_AS)]);
        let by_loss = &tilt.apply(&lean)[i * m..(i + 1) * m];
        let average = by_loss.iter().zip(r).map(|(x, y)| x * y).sum::<f32>() / r.iter().sum::<f32>().max(1e-12);
        by_loss.iter().map(|x| ODD_BETS_BY_ANY_HAND * average + (1.0 - ODD_BETS_BY_ANY_HAND) * x).collect()
    }

    /// From here on the solver takes it that action `k` happens as often as
    /// `share` says for each hand, and that everything else stays as it is.
    fn expect_surprise(&mut self, k: usize, share: &[f32]) {
        self.expect_option(k, self.steps[k], share);
    }

    /// The same for option `i` after `k` actions.
    fn expect_option(&mut self, k: usize, i: usize, share: &[f32]) {
        let (id, m) = (self.node(k), self.solver.num_hands());
        let mut strategy = vec![0f32; self.solver.tree.nodes[id].num_actions as usize * m];
        strategy[i * m..(i + 1) * m].fill(1.0);
        self.solver.add_model(id, Model { weight: share.to_vec(), strategy });
    }

    /// The player to act may do something that balanced play hardly ever does.
    /// Then the others will ask themselves which hands do that (see `surprise`), and
    /// answer accordingly. To know their answers beforehand, the solver looks at it
    /// that way from now on.
    pub fn wonder(&mut self) {
        let k = self.path.len();
        let (id, m) = (self.node(k), self.solver.num_hands());
        let node = self.solver.tree.nodes[id];
        if self.wonders || self.checked < k || node.kind != NodeKind::Decision {
            return;
        }
        self.wonders = true;
        let reach = self.reach_before(k);
        let r = &reach[node.player as usize];
        let (p, all) = (self.solver.play(id), r.iter().sum::<f32>().max(1e-12));
        let often = |i: usize| r.iter().zip(&p[i * m..]).map(|(a, b)| a * b).sum::<f32>() / all;
        let goes_on = |i: usize| self.solver.tree.nodes[node.first_child as usize + i].kind == NodeKind::Decision;
        let rare: Vec<usize> = (0..node.num_actions as usize).filter(|&i| goes_on(i) && often(i) < SURPRISE_COUNTS_AS).collect();
        let shares: Vec<Vec<f32>> = rare.iter().map(|&i| self.likeliest(k, i, r, None)).collect();
        let keep = self.kept_after_surprise();
        for (&i, share) in rare.iter().zip(&shares) {
            self.expect_option(k, i, share);
            self.solver.restart_after(id, i, keep);
        }
    }

    /// Back to what everybody at the table thinks, after `wonder` and `exploit`.
    fn back_to_the_table(&mut self) {
        if std::mem::take(&mut self.wonders) {
            self.solver.remove_model(self.node(self.path.len()));
        }
        if let Some(mut s) = self.truth.as_mut().and_then(|t| t.solver.take()) {
            s.swap_boards(&mut self.solver);
        }
    }

    /// How likely each combo is to take action `a` now, if the style of the player
    /// to act is known.
    fn known_share(&mut self, a: Action) -> Option<Vec<f32>> {
        let (k, m) = (self.path.len(), self.solver.num_hands());
        let id = self.node(k);
        let who = self.solver.tree.nodes[id].player as usize;
        if !self.has_style(who) {
            return None;
        }
        let i = most_like(&a, &self.actions(id))?;
        let reach = self.reach_before(k);
        let worth = self.solver.estimates_at(id, &reach, None);
        let habit = self.with_habit(id, &worth, &reach[who], self.habits[who])?;
        Some(self.spread(&habit[i * m..(i + 1) * m]))
    }

    /// If action `k` was taken by somebody with a habit: how likely each hand is
    /// to take it. None if the solver assumes the habit already.
    fn as_usual(&mut self, k: usize, reach: &[Vec<f32>]) -> Option<Vec<f32>> {
        let (id, i, m) = (self.node(k), self.steps[k], self.solver.num_hands());
        if self.solver.has_model(id) {
            return None;
        }
        let who = self.solver.tree.nodes[id].player as usize;
        // Nobody at the table knows a style.
        if self.habits[who].is_none() || self.has_style(who) {
            return None;
        }
        let worth = self.rough_values(id, &self.steps[..k].to_vec(), reach);
        let habit = self.with_habit(id, &worth, &reach[who], self.habits[who])?;
        let usual = self.solver.play(id);
        let sure = self.habits[who].trust(MODEL_WEIGHT);
        Some((i * m..(i + 1) * m).map(|h| sure * habit[h] + (1.0 - sure) * usual[h]).collect())
    }

    /// From here on the solver takes it that each hand takes action `k` as often
    /// as `share` says. What it does instead does not matter any more. Hands that
    /// were added since then have no share, and play as they like.
    fn expect_habit(&mut self, k: usize, share: &[f32]) {
        let (id, i) = (self.node(k), self.steps[k]);
        let others = (self.solver.tree.nodes[id].num_actions as usize - 1).max(1) as f32;
        let strategy = (0..self.solver.tree.nodes[id].num_actions as usize)
            .flat_map(|j| share.iter().map(move |&x| if j == i { x } else { (1.0 - x) / others }))
            .collect();
        let weight = share.iter().map(|&x| if x > 0.0 { 1.0 } else { 0.0 }).collect();
        self.solver.add_model(id, Model { weight, strategy });
    }

    /// What the options at a decision are worth to every hand, precisely enough
    /// for a habit. `reach` is what everybody holds.
    fn rough_values(&mut self, id: usize, steps: &[usize], reach: &[Vec<f32>]) -> Estimates {
        let node = self.solver.tree.nodes[id];
        let live = self.solver.live_players(node.data as usize);
        let equity = self.solver.equity_over(node.player as usize, reach, live, HABIT_RUNOUTS);
        self.solver.estimates_with(steps, Some(equity))
    }

    /// How somebody with a habit plays a decision (actions x hands) at which they
    /// hold `reach`, given what the options are worth. None if the habit says
    /// nothing about such decisions.
    fn with_habit(&mut self, id: usize, worth: &Estimates, reach: &[f32], habit: Habit) -> Option<Vec<f32>> {
        let m = self.solver.num_hands();
        let table = self.solver.tree.tables[self.solver.tree.nodes[id].data as usize];
        let actions = self.actions(id);
        let shift = match habit {
            Habit::Shift(shift) => shift,
            Habit::Style(style) => {
                let at = Moment { street: self.root.street as usize, raises: 0, pot: table.pot, bb: self.root.big_blind };
                let plan = self.solver.plan_by(id, &worth.ev, &worth.noise);
                return style.play(&actions, &plan, &worth.ev, at);
            }
        };
        let goals: Vec<(u8, f32)> =
            if table.to_call == 0 { vec![(RAISE, shift.bet)] } else { vec![(FOLD, shift.fold), (RAISE, shift.raise)] };
        if goals.iter().all(|g| g.1 == 0.0) {
            return None;
        }
        let p = self.solver.play(id);
        let kinds: Vec<Kind> = actions.iter().map(|a| a.kind).collect();
        let total: f32 = reach.iter().sum();
        let usual = |mask: u8| -> f32 {
            let hit: f32 = (0..kinds.len())
                .filter(|&i| mask & (1 << kinds[i] as u8) != 0)
                .map(|i| reach.iter().zip(&p[i * m..]).map(|(a, b)| a * b).sum::<f32>())
                .sum();
            hit / total.max(1e-12)
        };
        let goals: Vec<(u8, f32)> = goals.into_iter().map(|(k, d)| (k, (usual(k) + d).clamp(0.01, 0.98))).collect();
        let tilt = Tilt::new(&p, &worth.ev, &kinds, TAU * table.pot as f32);
        Some(tilt.apply(&tilt.fit(reach, &goals)))
    }

    /// Makes room for a hand that nobody was expected to hold. Returns true if
    /// it was missing, in which case it needs some iterations of its own.
    pub fn include(&mut self, combo: usize) -> bool {
        if self.solver.hand_index(combo).is_some() || combo_mask(combo) & cards_mask(&self.board) != 0 {
            return false;
        }
        self.extra.push(combo);
        self.rebuild();
        true
    }

    /// A solver for the same tree that knows nothing yet.
    fn fresh_solver(&mut self) -> Solver {
        self.cfg.seed = self.cfg.seed.wrapping_mul(6364136223846793005).wrapping_add(self.solver.iterations as u64);
        Solver::new(&self.root, &self.board, &self.ranges, &self.cfg, &self.built, &self.extra)
    }

    fn rebuild(&mut self) {
        self.back_to_the_table();
        self.built = [&self.path[..], self.wanted.as_slice()].concat();
        let mut fresh = self.fresh_solver();
        fresh.watch(known(&self.habits));
        fresh.warm_start(&self.solver);
        if let Some(mut d) = self.doubt.take() {
            for x in [&mut d.equity, &mut d.guess, &mut d.share] {
                let all = self.spread(x);
                *x = fresh.combos.iter().map(|&c| all[c as usize]).collect();
            }
            self.doubt = Some(d);
        }
        self.mass = masses(&self.ranges, &fresh);
        self.solver = fresh;
        self.balanced.clear();
        self.steps = self.locate();
        for (k, share) in self.surprises.clone() {
            let share: Vec<f32> = self.solver.combos.iter().map(|&c| share[c as usize]).collect();
            self.expect_surprise(k, &share);
        }
        for (k, share) in self.habitual.clone() {
            let share: Vec<f32> = self.solver.combos.iter().map(|&c| share[c as usize]).collect();
            self.expect_habit(k, &share);
        }
        self.focus();
        self.changed_at = self.solver.iterations;
    }

    /// Whether the balanced solution is good enough to look for answers to
    /// habits, and that has not been done yet.
    pub fn can_exploit(&self) -> bool {
        !self.is_exploiting() && self.checked == self.path.len() && self.solver.iterations >= self.changed_at + 40
    }

    /// Second phase of a solve: keeps the balanced solution aside, then assumes
    /// that players with a habit follow it at every decision still ahead, with
    /// probability `weight` where it is only seen from outside. Run some more
    /// iterations afterwards; `play` then answers the habits, `play_balanced`
    /// does not. Returns false if there is nothing to exploit from here on.
    pub fn exploit(&mut self, habits: &[impl Into<Habit> + Copy], weight: f32) -> bool {
        let habits: Vec<Habit> = habits.iter().map(|&h| h.into()).collect();
        let now = self.node(self.path.len());
        if self.solver.tree.nodes[now].kind != NodeKind::Decision {
            return false;
        }
        if self.doubt.take().is_some() && self.has_crowd() {
            self.aim();
        }
        let m = self.solver.num_hands();
        // Anything that has not come up so far starts out balanced anyway.
        let seen = self.solver.decisions().into_iter().filter(|&id| self.solver.has_seen(id));
        let strategy = |id: usize| if id == now { self.solver.plan(id) } else { self.solver.free(id) };
        let mut balanced: Vec<Balanced> = seen.map(|id| Balanced { id, strategy: strategy(id), values: None }).collect();
        let mut models = vec![];
        let is_secret = self.truth.is_some();
        let (_, reach) = self.solver.reach_after(&self.steps);
        // Decisions still ahead, with how likely everybody is to get there.
        let mut open = vec![(1f32, now, self.steps.clone(), reach)];
        while let Some(k) = (0..open.len()).max_by(|&a, &b| open[a].0.total_cmp(&open[b].0)) {
            if models.len() == MOST_MODELS[self.has_crowd() as usize] {
                break;
            }
            let (odds, id, steps, reach) = open.swap_remove(k);
            let node = self.solver.tree.nodes[id];
            let me = node.player as usize;
            let mut expected = self.solver.strategy(id);
            // What the others think they hold.
            let usual = is_secret.then(|| expected.clone());
            if !habits[me].is_none() {
                let worth = self.rough_values(id, &steps, &reach);
                if let Some(habit) = self.with_habit(id, &worth, &reach[me], habits[me]) {
                    let sure = habits[me].trust(weight);
                    expected.iter_mut().zip(&habit).for_each(|(p, q)| *p += sure * (q - *p));
                    models.push((id, sure, habit));
                }
                if let Some(kept) = balanced.iter_mut().find(|x| x.id == id) {
                    kept.values = Some(worth.ev);
                }
            }
            for i in 0..node.num_actions as usize {
                let next = self.solver.tree.nodes[node.first_child as usize + i];
                if next.kind != NodeKind::Decision {
                    continue;
                }
                let mut r = reach.clone();
                r[me].iter_mut().zip(&expected[i * m..]).for_each(|(x, &p)| *x *= p);
                let share = r[me].iter().sum::<f32>() / reach[me].iter().sum::<f32>().max(1e-12);
                if let Some(usual) = &usual {
                    r[me] = reach[me].iter().zip(&usual[i * m..]).map(|(x, p)| x * p).collect();
                }
                // Where every option is up for judgement, so is what they answer to an unusual one.
                let odds = odds * if is_secret && id == now { share.max(1.0 / node.num_actions as f32) } else { share };
                if odds >= 0.004 {
                    open.push((odds, node.first_child as usize + i, [&steps[..], &[i]].concat(), r));
                }
            }
        }
        // They keep their habits on the streets to come.
        let bb = self.root.big_blind;
        let later = self.solver.later_habits(|who, t, actions, freq, ev| match habits[who] {
            Habit::Style(style) => style.play(actions, freq, ev, Moment { street: t.street as usize, raises: 0, pot: t.pot, bb }),
            Habit::Shift(_) => None,
        });
        if models.is_empty() && !is_secret {
            return false;
        }
        let models = models.into_iter().map(|(id, sure, strategy)| (id, Model { weight: vec![sure; m], strategy }));
        if is_secret {
            self.look_behind(models.collect(), later);
            return true;
        }
        self.balanced = balanced;
        models.for_each(|(id, model)| self.solver.add_model(id, model));
        self.solver.restart_average(0.25);
        true
    }

    /// Goes looking for the best answer at the decision that is open, given what
    /// everybody really holds and will do.
    fn look_behind(&mut self, models: Vec<(usize, Model)>, later: Later) {
        let k = self.path.len();
        let (now, reach) = (self.node(k), self.held(k));
        let mut s = self.fresh_solver();
        s.take_over(&mut self.solver, now, reach, later);
        models.into_iter().for_each(|(id, model)| s.add_model(id, model));
        let unit = per_node(s.np) * s.num_hands() as f64;
        let work = unit * s.set_replies(if self.has_crowd() { self.cfg.follow_all / unit } else { f64::INFINITY });
        let truth = self.truth.as_mut().unwrap();
        (truth.solver, truth.work) = (Some(s), work);
    }

    /// Changes places with the solver that knows what is really going on, if there
    /// is one. To be undone at once: `solver` itself must never know.
    fn change_places(&mut self) {
        if let Some(s) = self.truth.as_mut().and_then(|t| t.solver.as_mut()) {
            std::mem::swap(s, &mut self.solver);
        }
    }

    /// True once `exploit` has changed what the solver assumes.
    pub fn is_exploiting(&self) -> bool {
        !self.balanced.is_empty() || self.truth.as_ref().is_some_and(|t| t.solver.is_some())
    }

    /// Everybody's range after the first `upto` actions: share of each of the
    /// 1326 combos that is still there. Surprises are credited to the hands for
    /// which they cost least.
    pub fn ranges_after(&mut self, upto: usize) -> Vec<Vec<f32>> {
        if self.truth.is_none() {
            return self.seems_after(upto);
        }
        let r = self.held(upto);
        self.spread_all(&r)
    }

    /// The same in the eyes of the others if somebody's style is known.
    pub fn seems_after(&mut self, upto: usize) -> Vec<Vec<f32>> {
        let r = self.reach_before(upto);
        self.spread_by(&r, &self.mass)
    }

    /// Reach of every hand before action `upto`, in the solver's order.
    fn reach_before(&mut self, upto: usize) -> Vec<Vec<f32>> {
        let m = self.solver.num_hands();
        let mut r = self.solver.range.clone();
        for k in 0..upto {
            let id = self.node(k);
            let who = self.solver.tree.nodes[id].player as usize;
            let i = self.steps[k];
            let row = self.surprise(k, &r).unwrap_or_else(|| self.solver.play(id)[i * m..(i + 1) * m].to_vec());
            r[who].iter_mut().zip(&row).for_each(|(x, &q)| *x *= q);
        }
        r
    }

    /// Chips each action is worth at a decision, relative to folding, for every
    /// combo (actions x 1326).
    pub fn values(&mut self, upto: usize) -> Vec<f32> {
        let reach = self.held(upto);
        self.change_places();
        let values = self.values_with(upto, &reach);
        self.change_places();
        values
    }

    fn values_with(&mut self, upto: usize, reach: &[Vec<f32>]) -> Vec<f32> {
        let m = self.solver.num_hands();
        let ev = self.solver.estimates_at(self.node(upto), reach, None).ev;
        ev.chunks(m).flat_map(|v| self.spread(v)).collect()
    }

    /// What everybody holds before action `upto`, for the values of the options
    /// there. With a crowd that is what the solver has worked with.
    fn held(&mut self, upto: usize) -> Vec<Vec<f32>> {
        if self.truth.is_none() && !self.has_crowd() {
            return self.solver.reach_after(&self.steps[..upto]).1;
        }
        let seems = self.reach_before(upto);
        let Some(truth) = &self.truth else { return seems };
        let (combos, m) = (&self.solver.combos, self.solver.num_hands());
        let mut held = shares(&truth.held, combos);
        for (who, r) in seems.into_iter().enumerate().filter(|x| !self.has_style(x.0)) {
            held[who] = r;
        }
        for k in 0..upto {
            let id = self.node(k);
            let who = self.solver.tree.nodes[id].player as usize;
            if self.has_style(who) {
                let row = match &truth.shares[k] {
                    Some(share) => combos.iter().map(|&c| share[c as usize]).collect(),
                    None => self.solver.play(id)[self.steps[k] * m..(self.steps[k] + 1) * m].to_vec(),
                };
                held[who].iter_mut().zip(&row).for_each(|(x, q)| *x *= q);
            }
        }
        held
    }

    /// The same while nobody answers habits. Those who have some do not know
    /// that they are seen through.
    pub fn values_balanced(&mut self, upto: usize) -> Vec<f32> {
        let (id, m) = (self.node(upto), self.solver.num_hands());
        match self.balanced.iter().find(|x| x.id == id).and_then(|x| x.values.as_ref()) {
            Some(ev) => ev.chunks(m).flat_map(|v| self.spread(v)).collect(),
            None if self.truth.is_some() => {
                let reach = self.reach_before(upto);
                self.values_with(upto, &reach)
            }
            None => self.values(upto),
        }
    }

    fn spread_all(&self, r: &[Vec<f32>]) -> Vec<Vec<f32>> {
        match &self.truth {
            Some(truth) => self.spread_by(r, &masses(&truth.held, &self.solver)),
            None => self.spread_by(r, &self.mass),
        }
    }

    fn spread_by(&self, r: &[Vec<f32>], mass: &[f32]) -> Vec<Vec<f32>> {
        r.iter()
            .enumerate()
            .map(|(p, r)| {
                // Tiny floors keep the solver stable; they are not real holdings.
                let cut = 2e-9;
                let v: Vec<f32> = r.iter().map(|&x| if x > cut { x * mass[p] } else { 0.0 }).collect();
                self.spread(&v)
            })
            .collect()
    }

    /// From the solver's hand list to all 1326 combos.
    fn spread(&self, v: &[f32]) -> Vec<f32> {
        let mut out = vec![0f32; NUM_COMBOS];
        for (&c, &x) in self.solver.combos.iter().zip(v) {
            out[c as usize] = x;
        }
        out
    }

    /// Who acts after `upto` actions, with which options, and how often every
    /// combo takes each of them (actions x 1326).
    pub fn play(&mut self, upto: usize) -> (usize, Vec<Action>, Vec<f32>) {
        let id = self.node(upto);
        self.change_places();
        let p = self.solver.with_habits(id, self.solver.plan(id));
        self.change_places();
        self.spread_strategy(upto, &p)
    }

    /// As `play`, but always the balanced strategy.
    pub fn play_balanced(&mut self, upto: usize) -> (usize, Vec<Action>, Vec<f32>) {
        let id = self.node(upto);
        let kept = self.balanced.iter().find(|x| x.id == id).map(|x| x.strategy.clone());
        self.spread_strategy(upto, &kept.unwrap_or_else(|| self.solver.plan(id)))
    }

    fn spread_strategy(&self, upto: usize, p: &[f32]) -> (usize, Vec<Action>, Vec<f32>) {
        let id = self.node(upto);
        let m = self.solver.num_hands();
        let actions = self.actions(id);
        let strategy = (0..actions.len()).flat_map(|i| self.spread(&p[i * m..(i + 1) * m])).collect();
        (self.solver.tree.nodes[id].player as usize, actions, strategy)
    }

    fn actions(&self, id: usize) -> Vec<Action> {
        self.solver.tree.children(id).map(|c| self.solver.tree.nodes[c].action).collect()
    }

    /// Everything the coach wants to know about one hand at one decision.
    /// Needs `track_values`.
    pub fn facts(&mut self, upto: usize, combo: usize) -> Facts {
        let id = self.node(upto);
        let node = self.solver.tree.nodes[id];
        assert!(node.kind == NodeKind::Decision);
        let me = node.player as usize;
        let h = self.solver.hand_index(combo).expect("the coached hand is always kept");
        let m = self.solver.num_hands();
        let reach = self.held(upto);
        self.change_places();
        let est = self.solver.estimates_at(id, &reach, None);
        let p = self.solver.plan_by(id, &est.ev, &est.noise);
        let actions = self.actions(id);
        let a = actions.len();
        let table = self.solver.tree.tables[node.data as usize];
        let live = self.solver.live_players(node.data as usize);
        let total: f32 = reach[me].iter().sum::<f32>().max(1e-12);
        let mean = |v: &[f32]| reach[me].iter().zip(v).map(|(w, x)| w * x).sum::<f32>() / total;
        let response: Vec<Option<Response>> = (0..a)
            .map(|i| {
                actions[i]
                    .kind
                    .aggressive()
                    .then(|| self.response(node.first_child as usize + i, me, h, &reach))
            })
            .collect();
        let equities = (0..self.solver.np)
            .map(|q| {
                if q == me {
                    self.spread(&est.equity)
                } else if live & (1 << q) != 0 {
                    let e = self.solver.equity_over(q, &reach, live, if self.has_crowd() { FEW_RUNOUTS } else { usize::MAX });
                    self.spread(&e)
                } else {
                    vec![0.0; NUM_COMBOS]
                }
            })
            .collect();
        self.change_places();
        let ev: Vec<f32> = (0..a).map(|i| est.ev[i * m + h]).collect();
        let mut noise = est.noise.clone();
        let range_freq: Vec<f32> = (0..a).map(|i| mean(&p[i * m..(i + 1) * m])).collect();
        let is_rare = |i: usize| range_freq[i] < SURPRISE || self.surprises.iter().any(|x| x.0 == upto && self.steps[x.0] == i);
        for i in 0..a {
            let is_for_value = response[i].as_ref().is_some_and(|r| r.equity_called > 0.5);
            if self.has_crowd() || !is_for_value || !is_rare(i) {
                continue;
            }
            let added = actions[i].to - table.put;
            let pot_once_called = (table.pot + 2 * added - table.to_call) as f32;
            noise[i] = noise[i].hypot(SURPRISE_ERROR_IN_POTS * pot_once_called);
            if let Some(expected) = as_neighbouring_sizes(&actions, &ev, i) {
                noise[i] = noise[i].hypot(ev[i] - expected);
            }
        }
        Facts {
            actor: me,
            pot: table.pot,
            to_call: table.to_call,
            ev,
            noise,
            freq: (0..a).map(|i| p[i * m + h]).collect(),
            range_freq,
            response,
            equity: est.equity[h],
            range_equity: mean(&est.equity),
            reach: self.spread_all(&reach),
            equities,
            strategy: (0..a).flat_map(|i| self.spread(&p[i * m..(i + 1) * m])).collect(),
            actions,
        }
    }

    /// Follows the players who still have to answer a bet, assuming everybody
    /// before them folded. With one opponent this is exact; with more it leaves
    /// out what happens behind the first caller.
    fn response(&mut self, after: usize, me: usize, h: usize, reach: &[Vec<f32>]) -> Response {
        let m = self.solver.num_hands();
        let (x, y) = self.solver.hands[h];
        let free: Vec<bool> =
            self.solver.hands.iter().map(|&(a, b)| a != x && a != y && b != x && b != y).collect();
        let mut out = Response::default();
        let (mut still, mut called, mut folded) = (1f32, 0f32, 0f32);
        let mut id = after;
        loop {
            let node = self.solver.tree.nodes[id];
            if node.kind != NodeKind::Decision || node.player as usize == me {
                break;
            }
            let who = node.player as usize;
            // What they should do, or what they really do where that is what the numbers are about.
            let s = if self.is_exploiting() { self.solver.play(id) } else { self.solver.free(id) };
            let acts = self.actions(id);
            let Some(f) = acts.iter().position(|a| a.kind == Kind::Fold) else { break };
            let part = |keep: &dyn Fn(usize) -> f32| -> Vec<f32> {
                (0..m).map(|k| if free[k] { reach[who][k] * keep(k) } else { 0.0 }).collect()
            };
            let folds = part(&|k| s[f * m + k]);
            let stays = part(&|k| 1.0 - s[f * m + k]);
            let raises = part(&|k| (0..acts.len()).filter(|&i| acts[i].kind.aggressive()).map(|i| s[i * m + k]).sum());
            let sum = |v: &[f32]| v.iter().sum::<f32>();
            let all = (sum(&folds) + sum(&stays)).max(1e-12);
            let (pf, ps) = (sum(&folds) / all, sum(&stays) / all);
            let e = self.solver.hand_vs(h, &[stays, folds]);
            out.raise += still * sum(&raises) / all;
            out.equity_called += still * ps * e[0];
            out.equity_folded += still * pf * e[1];
            called += still * ps;
            folded += still * pf;
            still *= pf;
            id = node.first_child as usize + f;
        }
        out.fold = still;
        out.equity_called = if called > 1e-9 { out.equity_called / called } else { 0.0 };
        out.equity_folded = if folded > 1e-9 { out.equity_folded / folded } else { 0.0 };
        out
    }
}

/// Keeps only those actions of `plan` that `balanced` play uses at least `least`
/// of the time with the same hand (both actions x hands). An exploit may shift
/// weight between sensible options but cannot invent new ones, which bounds what
/// a wrong read can cost.
pub fn restrict(plan: &[f32], balanced: &[f32], least: f32, a: usize) -> Vec<f32> {
    let n = plan.len() / a;
    let mut out = vec![0f32; plan.len()];
    for h in 0..n {
        let mut sum = 0f32;
        for i in 0..a {
            let k = i * n + h;
            if balanced[k] >= least {
                out[k] = plan[k];
                sum += plan[k];
            }
        }
        for i in 0..a {
            let k = i * n + h;
            out[k] = if sum > 1e-4 { out[k] / sum } else { balanced[k] };
        }
    }
    out
}

fn as_neighbouring_sizes(actions: &[Action], ev: &[f32], i: usize) -> Option<f32> {
    let (below, above) = (i.checked_sub(1)?, i + 1);
    if above == actions.len() || !actions[below..=above].iter().all(|a| a.kind.aggressive()) {
        return None;
    }
    let part = (actions[i].to - actions[below].to) as f32 / (actions[above].to - actions[below].to) as f32;
    Some(ev[below] + part * (ev[above] - ev[below]))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cards::*;
    use crate::tree::{Kind::*, Sizes};

    fn cfg() -> SolverConfig {
        let flop = Sizes::new(&[0.33, 0.75], &[0.6], 3, 1.0);
        let turn = Sizes::new(&[0.75], &[0.7], 2, 0.9);
        let river = Sizes::new(&[0.8], &[], 1, 0.9);
        let mut c = SolverConfig::new(TreeConfig { sizes: [Sizes::none(), flop, turn, river], bet_streets: 3 });
        c.track_values = true;
        c.tremble = 0.01;
        c
    }

    fn combo(s: &str) -> usize {
        let c = parse_cards(s).unwrap();
        combo_index(c[0], c[1])
    }

    fn turn_spot(extra: &[usize], path: &[Action]) -> Street {
        let board = parse_cards("Qh Th 6h 2d").unwrap();
        let dead = cards_mask(&board);
        let oop = expand_range(&parse_range("22-JJ,A2s-AQs,K8s+,Q9s+,J8s+,T8s+,97s+,87s,76s,65s,ATo-AQo,KTo+,QTo+,JTo").unwrap(), dead);
        let ip = expand_range(&parse_range("22+,A2s+,K7s+,Q8s+,J8s+,T8s+,97s+,86s+,76s,65s,54s,A8o+,KTo+,QTo+,JTo").unwrap(), dead);
        Street::new(Root::heads_up(2, 1200, 9000, 200, 10), &board, vec![oop, ip], cfg(), path, extra)
    }

    #[test]
    fn strategies_and_ranges_are_consistent() {
        let hero = combo("Ah Js");
        let mut s = turn_spot(&[hero], &[]);
        s.run(120);
        let (who, acts, p) = s.play(0);
        assert_eq!(who, 0);
        assert_eq!(acts[0].kind, Check);
        for c in 0..NUM_COMBOS {
            let sum: f32 = (0..acts.len()).map(|i| p[i * NUM_COMBOS + c]).sum();
            assert!(sum == 0.0 || (sum - 1.0).abs() < 1e-3, "combo {c} plays {sum}");
        }
        let before = s.ranges_after(0);
        assert!((before[0][combo("Kc Qc")] - 1.0).abs() < 1e-3);
        assert!(before[0][combo("Kc Kd")] < 1e-3, "kings are not in this range");
        assert!(!s.push(Action::new(Check, 0), 30));
        let after = s.ranges_after(1);
        for c in 0..NUM_COMBOS {
            assert!(after[0][c] <= before[0][c] + 1e-5);
            assert!((after[1][c] - before[1][c]).abs() < 1e-5);
        }
    }

    /// The running value estimates agree with an exact evaluation of the same
    /// strategies.
    #[test]
    fn estimates_match_exact_evaluation() {
        let hero = combo("Ah Js");
        let mut s = turn_spot(&[hero], &[]);
        s.run(250);
        s.solver.reset_values();
        s.run(500);
        let f = s.facts(0, hero);
        let exact = s.solver.action_values(&[], 1);
        let m = s.solver.num_hands();
        let h = s.solver.hand_index(hero).unwrap();
        for i in 0..f.actions.len() {
            let want = exact[i * m + h];
            assert!((f.ev[i] - want).abs() < 0.05 * 1200.0, "{:?}: running {} exact {want}", f.actions[i], f.ev[i]);
        }
        // Range average is far tighter than a single hand.
        let est = s.solver.estimates(&[]);
        for i in 0..f.actions.len() {
            let (mut a, mut b, mut w) = (0f32, 0f32, 0f32);
            for k in 0..m {
                let r = s.solver.range[0][k];
                a += r * est.ev[i * m + k];
                b += r * exact[i * m + k];
                w += r;
            }
            assert!(((a - b) / w).abs() < 0.02 * 1200.0, "{:?}: {} vs {}", f.actions[i], a / w, b / w);
        }
        for r in f.response.iter().flatten() {
            assert!((0.0..=1.0).contains(&r.fold) && r.raise <= 1.0 - r.fold + 1e-4);
            assert!(r.equity_called > 0.0 && r.equity_called < 1.0);
        }
        assert!((f.freq.iter().sum::<f32>() - 1.0).abs() < 1e-3);
        assert!((f.range_freq.iter().sum::<f32>() - 1.0).abs() < 1e-3);
    }

    /// An unusual bet size is added to the tree without losing what was learned.
    #[test]
    fn odd_sizes_rebuild_and_keep_learning() {
        let mut s = turn_spot(&[], &[]);
        s.run(200);
        let before = s.play(0);
        let bet = Action::new(Bet, 530);
        assert!(s.push(bet, 30), "44% pot is not on the menu");
        assert_eq!(s.solver.iterations, 200);
        s.run(150);
        let (who, acts, _) = s.play(1);
        assert_eq!(who, 1);
        assert!(acts.iter().any(|a| a.kind == Call && a.to == 530));
        // Checking is about as frequent as before for most of the range.
        let after = s.play(0);
        let k = after.1.iter().position(|a| a.kind == Check).unwrap();
        let mean = |p: &Vec<f32>, i: usize| p[i * NUM_COMBOS..(i + 1) * NUM_COMBOS].iter().sum::<f32>() / 700.0;
        assert!((mean(&before.2, 0) - mean(&after.2, k)).abs() < 0.2);
        // A size that is already there does not rebuild.
        let call = acts.iter().find(|a| a.kind == Call).copied().unwrap();
        assert!(!s.push(call, 30));
        assert!(!s.is_decision(2));
    }

    /// Betting three times the pot is something balanced play never does here.
    /// The others take it for what makes most sense, and the coach still says
    /// that it should not happen.
    #[test]
    fn surprises_come_from_the_hands_that_lose_least() {
        let hero = combo("Ah Js");
        let mut s = turn_spot(&[hero], &[Action::new(Bet, 3600)]);
        s.rewind(0);
        s.run(400);
        let usual = s.facts(0, hero);
        let i = usual.actions.iter().position(|a| a.to == 3600).unwrap();
        assert!(usual.range_freq[i] < SURPRISE, "{:?}", usual.range_freq);
        assert!(s.push(usual.actions[i], 60), "that takes more work");
        s.run(200);
        let f = s.facts(1, hero);
        let share = |c: &str| f.reach[0][combo(c)];
        let all = usual.reach[0].iter().zip(&f.reach[0]).map(|(a, b)| a * b).sum::<f32>() / usual.reach[0].iter().sum::<f32>();
        assert!((0.02..0.05).contains(&all), "{all} of the range is there");
        for c in ["8h 7h", "9h 7h", "Ah Js"] {
            assert!(share(c) > 3.0 * all, "{c}, which likes to end the hand here: {}", share(c));
        }
        for c in ["Qs Td", "Jc Jd", "Kc Jc"] {
            assert!(share(c) < all, "{c}: {}", share(c));
        }
        // What the player should have done has not changed.
        let again = s.facts(0, hero);
        for (a, b) in again.range_freq.iter().zip(&usual.range_freq) {
            assert!((a - b).abs() < 0.03, "{:?} and {:?}", again.range_freq, usual.range_freq);
        }
    }

    #[test]
    fn sizes_between_two_others_are_compared_with_both() {
        let actions = [Action::new(Check, 0), Action::new(Bet, 400), Action::new(Bet, 700), Action::new(Bet, 1000)];
        let ev = [50.0, 20.0, 0.0, 40.0];
        assert_eq!([0, 1, 2, 3].map(|i| as_neighbouring_sizes(&actions, &ev, i)), [None, None, Some(30.0), None]);
    }

    #[test]
    fn a_rare_bet_is_known_only_roughly() {
        let (hero, draw, late) = (combo("6c 6d"), combo("Ah Js"), combo("Tc Td"));
        let mut s = turn_spot(&[hero, draw], &[Action::new(Bet, 3600)]);
        s.rewind(0);
        s.run(400);
        let i = s.facts(0, hero).actions.iter().position(|a| a.to == 3600).unwrap();
        let bet = s.facts(0, hero).actions[i];
        s.push(bet, 60);
        s.run(100);
        let guesses = s.doubt.as_ref().unwrap().guesses;
        s.ranges.iter_mut().for_each(|r| r[late] = 0.0);
        s.rebuild();
        assert!(s.solver.hand_index(late).is_none() && s.include(late));
        s.run(100);
        let d = s.doubt.as_ref().unwrap();
        assert!(d.guesses > guesses + 20 && d.guess.len() == s.solver.num_hands());
        let f = s.facts(0, hero);
        let expected = as_neighbouring_sizes(&f.actions, &f.ev, i);
        assert!(f.noise[i] > 200.0, "2.5% of 8400 chips: {:?}", f.noise);
        assert!(expected.is_none_or(|x| f.noise[i] > (x - f.ev[i]).abs()));
        assert!(f.noise.iter().enumerate().all(|(k, &x)| k == i || x < 60.0), "{:?}", f.noise);
        assert!(s.facts(0, draw).noise[i] < 60.0, "a bluff only depends on the folds: {:?}", s.facts(0, draw).noise);
    }

    /// A hand outside everybody's range can be added late. It learns quickly and
    /// nobody else changes their play because of it.
    #[test]
    fn surprise_hands_are_added_without_disturbing_the_rest() {
        let quads = combo("Tc Td");
        let mut s = turn_spot(&[], &[]);
        s.ranges.iter_mut().for_each(|r| r[quads] = 0.0);
        s = Street::new(s.root.clone(), &s.board.clone(), s.ranges.clone(), cfg(), &[], &[]);
        s.run(300);
        let before = s.play(0);
        assert!(s.solver.hand_index(quads).is_none());
        assert!(s.include(quads) && !s.include(quads));
        let kept = s.play(0);
        for c in (0..NUM_COMBOS).filter(|&c| c != quads) {
            assert!((before.2[c] - kept.2[c]).abs() < 1e-4, "{} against {}", before.2[c], kept.2[c]);
        }
        s.push(Action::new(Check, 0), 30);
        s.push(Action::new(Bet, 900), 30);
        s.run(150);
        let f = s.facts(2, quads);
        assert!(f.freq[0] < 0.01 && f.equity > 0.7, "a set never folds here: {:?}, equity {}", f.freq, f.equity);
        assert!(f.ev[1].max(*f.ev.last().unwrap()) > 900.0);
    }

    /// The same for a player with a habit. That others know about it does not
    /// mean that this hand cannot be here.
    #[test]
    fn surprise_hands_get_along_with_habits() {
        let quads = combo("Tc Td");
        let mut s = turn_spot(&[], &[]);
        s.ranges.iter_mut().for_each(|r| r[quads] = 0.0);
        s = Street::new(s.root.clone(), &s.board.clone(), s.ranges.clone(), cfg(), &[], &[]);
        s.set_habits(vec![Shift { bet: 0.1, fold: 0.2, raise: 0.05 }; 2]);
        s.run(200);
        s.push(Action::new(Check, 0), 30);
        s.push(Action::new(Bet, 900), 30);
        assert_eq!(s.habitual.len(), 2);
        assert!(s.include(quads));
        s.run(200);
        let f = s.facts(2, quads);
        assert!(f.freq[0] < 0.01 && f.ev[1].max(*f.ev.last().unwrap()) > 900.0, "a set never folds here: {:?}, worth {:?}", f.freq, f.ev);
    }

    /// `hand_vs` is the same quantity as `equity`, one hand at a time.
    #[test]
    fn single_hand_equity_matches_range_equity() {
        let hero = combo("9s 8s");
        let mut s = turn_spot(&[hero], &[]);
        let reach = s.solver.range.clone();
        let all = s.solver.equity(0, &reach, 3);
        let h = s.solver.hand_index(hero).unwrap();
        let one = s.solver.hand_vs(h, &[reach[1].clone()])[0];
        assert!((all[h] - one).abs() < 1e-3, "{} vs {one}", all[h]);
    }

    #[test]
    fn three_players_with_an_all_in_caller() {
        let board = parse_cards("Kd 9s 4c").unwrap();
        let dead = cards_mask(&board);
        let r = expand_range(&parse_range("22+,A2s+,K9s+,QTs+,JTs,T9s,98s,ATo+,KTo+,QJo").unwrap(), dead);
        let root = Root { street: 1, stacks: vec![6000, 0, 8000], contrib: vec![1500, 1500, 1500], dead: vec![100], big_blind: 200, chip: 10 };
        let mut c = cfg();
        c.tree.bet_streets = 2;
        let hero = combo("Kc Qc");
        let mut s = Street::new(root, &board, vec![r.clone(), r.clone(), r], c, &[], &[hero]);
        s.run(60);
        s.push(Action::new(Check, 0), 30);
        let f = s.facts(1, hero);
        assert_eq!(f.actor, 2);
        assert!(f.equity > 0.4 && f.equity < 0.95, "{}", f.equity);
        assert!(f.ev.iter().all(|x| x.is_finite()));
        let sum: f32 = (0..3).map(|p| {
            let live: f32 = f.reach[p].iter().sum();
            f.reach[p].iter().zip(&f.equities[p]).map(|(w, e)| w * e).sum::<f32>() / live
        }).sum();
        assert!((sum - 1.0).abs() < 0.03, "equities add up to {sum}");
    }

    fn crowd(follow_all: f64) -> Street {
        let board = parse_cards("Qh Th 6h 2d").unwrap();
        let r = expand_range(&parse_range("22-JJ,A2s-AQs,K9s+,QTs+,JTs,T9s,98s,87s,ATo-AQo,KTo+,QJo").unwrap(), cards_mask(&board));
        let root = Root { street: 2, stacks: vec![4000; 3], contrib: vec![900; 3], dead: vec![100], big_blind: 200, chip: 10 };
        let mut c = cfg();
        c.tree.sizes[2] = Sizes::new(&[0.75], &[0.7], 2, 0.9);
        c.follow_all = follow_all;
        Street::new(root, &board, vec![r; 3], c, &[], &[])
    }

    /// Following one reply of every opponent and following all of them lead to
    /// the same values.
    #[test]
    fn one_reply_at_a_time_gets_there_too() {
        let (mut all, mut one) = (crowd(f64::INFINITY), crowd(0.0));
        assert!(one.work() < 0.4 * all.work(), "{} against {}", one.work(), all.work());
        all.run(1200);
        one.run(12000);
        let (x, y, r) = (all.values(0), one.values(0), all.ranges_after(0).swap_remove(0));
        let total: f32 = r.iter().sum();
        for i in 0..x.len() / NUM_COMBOS {
            let mean = |f: &dyn Fn(usize) -> f32| (0..NUM_COMBOS).map(|h| r[h] * f(i * NUM_COMBOS + h)).sum::<f32>() / total;
            let (bias, spread) = (mean(&|k| x[k] - y[k]), mean(&|k| (x[k] - y[k]).abs()));
            // The pot is 2800.
            assert!(bias.abs() < 30.0 && spread < 70.0, "option {i}: {bias} apart on average, {spread} per hand");
        }
    }

    /// The same spot with another seed and as many rounds as the coach has time for.
    fn short_of_time(seed: u64) -> Street {
        let mut s = crowd(0.0);
        s.cfg.seed = seed;
        s = Street::new(s.root.clone(), &s.board.clone(), s.ranges.clone(), s.cfg.clone(), &[], &[]);
        s.run(300);
        s
    }

    /// What the first player's options are worth after a long solve, and how often
    /// every hand is there.
    fn long_solve() -> (Vec<f32>, Vec<f32>) {
        let mut s = crowd(f64::INFINITY);
        s.run(700);
        (s.values(0), s.ranges_after(0).swap_remove(0))
    }

    /// The average strategy still does what looked good in the first rounds. That
    /// costs, and the values know better by the end. The others are not told: they
    /// go on expecting the average.
    #[test]
    fn a_crowd_leaves_out_what_is_worse() {
        let (ev, r) = long_solve();
        let a = ev.len() / NUM_COMBOS;
        let cost = |seed: u64| -> f32 {
            let p = short_of_time(seed).play(0).2;
            let of = |h: usize| {
                let best = (0..a).map(|i| ev[i * NUM_COMBOS + h]).fold(f32::MIN, f32::max);
                best - (0..a).map(|i| p[i * NUM_COMBOS + h] * ev[i * NUM_COMBOS + h]).sum::<f32>()
            };
            (0..NUM_COMBOS).map(|h| r[h] * of(h)).sum::<f32>() / r.iter().sum::<f32>()
        };
        let mean = (1..9).map(cost).sum::<f32>() / 8.0;
        assert!(mean < 8.5, "a decision gives away {mean} chips of a pot of 2800");
        let mut s = short_of_time(1);
        s.push(Action::new(Bet, 2100), 20);
        let (p, held) = (s.play(0).2, s.ranges_after(1).swap_remove(0));
        assert!((0..NUM_COMBOS).any(|h| p[NUM_COMBOS + h] == 0.0 && held[h] > 0.05), "nobody bets with these hands any more");
    }

    /// The stated error is about as large as the real one, also while everybody
    /// is still learning.
    #[test]
    fn a_crowd_knows_how_little_it_knows() {
        let (ev, r) = long_solve();
        let ratio = |seed: u64| -> f32 {
            let mut s = short_of_time(seed);
            let (mine, reach) = (s.values(0), s.held(0));
            let noise = s.solver.estimates_at(0, &reach, None).noise[1];
            // Two options: to check or to bet.
            let gain = |v: &[f32], h: usize| v[NUM_COMBOS + h] - v[h];
            let off = (0..NUM_COMBOS).map(|h| r[h] * (gain(&mine, h) - gain(&ev, h)).powi(2)).sum::<f32>() / r.iter().sum::<f32>();
            off.sqrt() / noise
        };
        let mean = (1..9).map(ratio).sum::<f32>() / 8.0;
        assert!((0.7..1.35).contains(&mean), "the real error is {mean} times the stated one");
    }

    /// Before anybody has thought about a bet the best hands stay and the worst
    /// ones go, and nobody bets just because it is possible.
    #[test]
    fn a_crowd_starts_with_sensible_answers() {
        let mut s = crowd(0.0);
        let bets = s.play(0).2[NUM_COMBOS..].iter().sum::<f32>() / s.ranges_after(0)[0].iter().sum::<f32>();
        assert!(bets < 0.1, "bets {bets} without a reason");
        s.push(Action::new(Bet, 2100), 20);
        let (_, acts, p) = s.play(1);
        assert!(acts[0].kind == Fold && acts[1].kind == Call);
        for (hand, stays) in [("6s 6c", 0.8..1.0), ("Kh Qc", 0.8..1.0), ("8s 7s", 0.0..0.2), ("5s 5c", 0.0..0.2)] {
            let x = 1.0 - p[combo(hand)];
            assert!(stays.contains(&x), "{hand} stays with {x}");
        }
    }

    /// Everybody's hands are the ones that the solver has worked with, and those
    /// that led to earlier decisions stay the same once habits are answered.
    #[test]
    fn a_crowd_holds_the_same_hands_for_everybody() {
        let mut s = crowd(0.0);
        s.run(300);
        s.push(Action::new(Bet, 1230), 20);
        s.run(200);
        let held = s.ranges_after(1);
        assert!(s.facts(1, combo("Kh Qc")).reach == held);
        let folds = Shift { fold: 0.3, ..Shift::default() };
        assert!(s.exploit(&[folds; 3], 0.8));
        s.run(100);
        assert!(s.ranges_after(1) == held);
    }

    /// With more than two players every action moves the work on.
    #[test]
    fn a_crowd_is_followed_step_by_step() {
        let mut s = crowd(0.0);
        let whole = s.work();
        s.run(200);
        assert!(s.push(Action::new(Check, 0), 20));
        assert!(s.work() < whole);
        s.run(200);
        // A size can be judged before anybody chooses it.
        let odd = Action::new(Bet, 1230);
        assert!(s.consider(odd) && !s.consider(odd));
        s.run(300);
        let (who, acts, p) = s.play(1);
        let k = acts.iter().position(|a| *a == odd).expect("it is an option now");
        let often = (0..NUM_COMBOS).map(|h| p[k * NUM_COMBOS + h]).fold(0.0, f32::max);
        assert!(who == 1 && acts.len() > 2 && often > 0.05, "nobody bets this much: {often}");
        let f = s.facts(1, combo("Kh Qc"));
        assert!(f.ev[k] > 0.0 && f.response[k].unwrap().fold > 0.05);
        // Then somebody does, before the solver is ready for it.
        s.push(odd, 20);
        s.push(Action::new(Fold, 0), 20);
        assert_eq!(s.len(), 3);
        s.run(200);
        let (who, acts, _) = s.play(3);
        assert!(who == 0 && acts[0].kind == Fold && acts[1].kind == Call);
        let after = s.ranges_after(3);
        assert!(after[1].iter().sum::<f32>() < 0.9 * s.ranges_after(0)[1].iter().sum::<f32>());
    }

    /// Which hands an unheard-of bet comes from and how to answer it are found
    /// together: strong ones and some bluffs, so that few can call. Before, the
    /// answer was a matter of luck, anything from folding half of the hands on.
    #[test]
    fn a_crowd_makes_sense_of_a_surprise() {
        let board = parse_cards("7d 7c 4s Jh 9s").unwrap();
        let range = |text: &str| expand_range(&parse_range(text).unwrap(), cards_mask(&board));
        let blind = range("22-88,A2s-A9s,K2s-KTs,Q5s-QTs,J7s-JTs,T7s+,96s+,85s+,75s+,64s+,53s+,43s,A2o-A9o,K9o-KJo,Q9o+,J9o+,T9o,98o");
        let caller = range("22-TT,A2s-AJs,K9s+,Q9s+,J9s+,T8s+,97s+,87s,76s,65s,54s,ATo-AQo,KJo+,QJo");
        let root = Root { street: 3, stacks: vec![17600; 4], contrib: vec![2400; 4], dead: vec![100], big_blind: 200, chip: 10 };
        let answers = [1, 2, 3].map(|seed| {
            let mut c = cfg();
            c.tree.sizes[3] = Sizes::new(&[0.33, 0.75, 1.5], &[0.8], 2, 2.0);
            (c.seed, c.follow_all) = (seed, 2e6);
            let mut s = Street::new(root.clone(), &board, [vec![blind.clone()], vec![caller.clone(); 3]].concat(), c, &[], &[]);
            s.run(800);
            s.push(Action::new(Bet, 17600), 20);
            s.run(300);
            let held = s.ranges_after(1).swap_remove(0);
            let share = |least: u32, most: u32| -> f32 {
                let strength = |h: usize| {
                    let (a, b) = COMBOS[h];
                    crate::eval::eval_cards(&[&board[..], &[a, b]].concat())
                };
                let (mut hit, mut all) = (0f32, 0f32);
                for h in (0..NUM_COMBOS).filter(|&h| held[h] > 0.0) {
                    all += held[h];
                    hit += if (least..most).contains(&strength(h)) { held[h] } else { 0.0 };
                }
                hit / all
            };
            let of = |text: &str| crate::eval::eval_cards(&[&board[..], &parse_cards(text).unwrap()].concat());
            let (strong, nothing) = (share(of("7s 2c"), u32::MAX), share(0, of("2c 2d")));
            assert!(strong > 0.25 && (0.05..0.4).contains(&nothing), "strong {strong}, nothing {nothing}");
            let (who, acts, p) = s.play(1);
            assert!(who == 1 && acts[0].kind == Fold);
            let r = &s.ranges_after(1)[1];
            (0..NUM_COMBOS).map(|h| r[h] * p[h]).sum::<f32>() / r.iter().sum::<f32>()
        });
        assert!(answers.iter().all(|x| (0.78..0.94).contains(x)), "they fold {answers:?}");
    }

    /// Somebody who hardly ever folds holds more hands when they call, whether
    /// the others have thought about answers to that yet or not.
    #[test]
    fn habits_tell_which_hands_went_along() {
        let held = |fold: f32, is_answered: bool| -> f32 {
            let mut s = turn_spot(&[], &[]);
            let habits = [Shift::default(), Shift { fold, ..Shift::default() }];
            s.set_habits(habits.to_vec());
            s.run(200);
            if is_answered {
                assert!(s.exploit(&habits, MODEL_WEIGHT));
                s.run(200);
            }
            s.push(Action::new(Bet, 900), 30);
            s.push(Action::new(Call, 900), 30);
            s.ranges_after(2)[1].iter().sum()
        };
        let usual = held(0.0, false);
        for is_answered in [false, true] {
            let (loose, tight) = (held(-0.2, is_answered), held(0.2, is_answered));
            assert!(loose > 1.12 * usual && tight < 0.88 * usual, "{loose} and {tight} instead of {usual} hands, answered: {is_answered}");
        }
    }

    /// With the same hands, tight players fold more to a bet than balanced ones
    /// and stations less. Whoever knows that bluffs the one, and bets good hands
    /// into the other.
    #[test]
    fn known_styles_are_answered() {
        let (bluff, flush) = (combo("7s 4s"), combo("9h 7h"));
        let meet = |style: Option<Style>| -> [f32; 3] {
            let mut s = turn_spot(&[bluff, flush], &[]);
            let usual = Habit::from(Shift::default());
            let habits = [usual, style.map_or(usual, Habit::Style)];
            s.set_habits(habits.to_vec());
            s.run(300);
            assert_eq!(s.exploit(&habits, MODEL_WEIGHT), style.is_some());
            s.run(300);
            let [bad, good] = [bluff, flush].map(|h| s.facts(0, h));
            let gain = |f: &Facts| (f.ev[1] - f.ev[0]) / 1200.0;
            [bad.response[1].unwrap().fold, gain(&bad), gain(&good)]
        };
        let [usual, station, nit] = [None, Some(Style::Station), Some(Style::Nit)].map(meet);
        assert!(station[0] < usual[0] - 0.1 && nit[0] > usual[0] + 0.05, "folds: {usual:?}, a station {station:?}, a nit {nit:?}");
        assert!(station[1] < usual[1] - 0.03 && nit[1] > usual[1] + 0.03, "bluffs: {usual:?}, a station {station:?}, a nit {nit:?}");
        assert!(station[2] > usual[2] + 0.03 && nit[2] < usual[2] - 0.03, "good hands: {usual:?}, a station {station:?}, a nit {nit:?}");
    }

    /// Somebody who is seen through does not know it. What they think their
    /// options are worth stays the same.
    #[test]
    fn answers_to_a_habit_are_no_news_to_its_owner() {
        let mut s = turn_spot(&[], &[]);
        s.run(300);
        let habits = [Shift::default(), Shift { fold: 0.3, ..Shift::default() }];
        s.push(Action::new(Bet, 900), 30);
        let before = s.values(1);
        s.rewind(0);
        assert!(s.exploit(&habits, MODEL_WEIGHT));
        s.run(500);
        s.push(Action::new(Bet, 900), 30);
        assert!(s.values_balanced(1) == before);
        // Calling has become better in the meantime: there are more bluffs.
        let (r, now) = (s.ranges_after(1).swap_remove(1), s.values(1));
        let gain = (NUM_COMBOS..2 * NUM_COMBOS).map(|h| r[h - NUM_COMBOS] * (now[h] - before[h])).sum::<f32>() / r.iter().sum::<f32>();
        assert!(gain > 30.0, "calling gains {gain} chips");
    }

    /// Habits are answered in a crowd as well, and balanced play stays known.
    #[test]
    fn habits_are_found_in_a_crowd() {
        let mut s = crowd(0.0);
        s.run(1200);
        let r = s.ranges_after(0).swap_remove(0);
        let often = |x: (usize, Vec<Action>, Vec<f32>)| -> f32 {
            let total: f32 = r.iter().sum();
            (1..x.1.len()).map(|i| (0..NUM_COMBOS).map(|h| r[h] * x.2[i * NUM_COMBOS + h]).sum::<f32>() / total).sum()
        };
        let before = often(s.play(0));
        assert!(s.can_exploit());
        let folds = Shift { fold: 0.3, ..Shift::default() };
        assert!(s.exploit(&[Shift::default(), folds, folds], 0.8));
        s.run(800);
        let (after, kept) = (often(s.play(0)), often(s.play_balanced(0)));
        assert!(after > before + 0.03, "bets {after} against people who fold, {before} otherwise");
        assert!((kept - before).abs() < 1e-4);
    }
}
