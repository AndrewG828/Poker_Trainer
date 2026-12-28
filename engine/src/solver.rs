//! Postflop solver: counterfactual regret minimisation over ranges.
//!
//! * Public chance sampling: every iteration deals one turn and river and
//!   updates every hand of every player at once.
//! * The street being played is solved without any card abstraction. Later
//!   streets, which only matter through the value they feed back, group hands
//!   into buckets by how they fare against the ranges in this very hand.
//! * Linear weighting of regrets and average strategies (as in Pluribus).
//! * Any number of players; with three or more there is no equilibrium
//!   guarantee, but the same algorithm is what top multiplayer bots use.
//!
//! Utilities are chips won minus chips put in after the root, so "fold right
//! now" is worth exactly zero for a player who has not yet bet on this street.

use crate::cards::{card_bit, cards_mask, combo_mask, Card, COMBOS, NUM_COMBOS};
use crate::rng::Rng;
use crate::runout::{RiverOrder, RunoutCache};
use crate::showdown::{compat_total, showdown_heads_up, showdown_multiway, win_tie_total};
use crate::tree::{Action, Kind, NodeKind, Root, Table, Tree, TreeConfig, MAX_ACTIONS, MAX_PLAYERS};

/// How a particular player is expected to act at one decision, whatever the
/// equilibrium says. The solver assumes they follow it with some probability
/// and play well otherwise ("data-biased response", Johanson and Bowling 2009).
/// Everybody else then finds the best answer to that mixture, which exploits the
/// habit without betting everything on the read.
#[derive(Clone)]
pub struct Model {
    /// Probability per hand, root order.
    pub weight: Vec<f32>,
    /// actions x hands, root order.
    pub strategy: Vec<f32>,
}

impl Model {
    /// What to expect if the player is free to play `free` the rest of the time.
    fn mix(&self, free: &[f32], out: &mut [f32]) {
        let m = self.weight.len();
        for ((o, x), f) in out.chunks_mut(m).zip(self.strategy.chunks(m)).zip(free.chunks(m)) {
            for k in 0..m {
                o[k] = self.weight[k] * x[k] + (1.0 - self.weight[k]) * f[k];
            }
        }
    }

    /// First this model, and where it leaves the player free, `other`.
    pub fn or(self, other: &Model) -> Model {
        let m = self.weight.len();
        let weight: Vec<f32> = (0..m).map(|k| 1.0 - (1.0 - self.weight[k]) * (1.0 - other.weight[k])).collect();
        let strategy = (0..self.strategy.len())
            .map(|j| {
                let k = j % m;
                let both = self.weight[k] * self.strategy[j] + (1.0 - self.weight[k]) * other.weight[k] * other.strategy[j];
                if weight[k] > 0.0 { both / weight[k] } else { self.strategy[j] }
            })
            .collect();
        Model { weight, strategy }
    }
}

/// How look-ahead streets tell one dealt card from another.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Cards {
    /// One strategy for all cards: only the hand's bucket matters.
    Shared,
    /// Cards are grouped by what they do to the board (see `texture_class`).
    Texture,
    /// Every card has its own strategy.
    Each,
}

pub const TEXTURES: usize = 6;

/// What a new card does to a board: completes a flush or not, times
/// pairs it / overcard / blank.
pub fn texture_class(board: &[Card], c: Card) -> usize {
    let suited = board.iter().filter(|&&b| b & 3 == c & 3).count();
    let flush = (suited == 2 || suited == 3) as usize;
    let top = board.iter().map(|&b| b >> 2).max().unwrap_or(0);
    let kind = if board.iter().any(|&b| b >> 2 == c >> 2) {
        0
    } else if c >> 2 > top {
        1
    } else {
        2
    };
    flush * 3 + kind
}

#[derive(Clone, Debug)]
pub struct SolverConfig {
    pub tree: TreeConfig,
    /// Look-ahead buckets on the turn: equity levels x spread levels.
    pub turn_buckets: (usize, usize),
    /// Look-ahead buckets on the river. 0 keeps every hand apart, which is only
    /// sensible as a reference with `river_cards: Each` on a turn root.
    pub river_buckets: usize,
    pub turn_cards: Cards,
    pub river_cards: Cards,
    /// Every action on the street being solved is taken at least this often in
    /// total. It keeps replies to unusual plays trained and ranges non-empty.
    pub tremble: f32,
    /// Keep running estimates of the value of every action (see `estimates`).
    pub track_values: bool,
    /// Go through every turn and river on every iteration instead of sampling
    /// one. Far too slow for play; it is how reference solutions are made.
    pub enumerate: bool,
    /// With more than two players: most work per iteration (see `Street::work`)
    /// for which all replies of the opponents are followed. Beyond that it is
    /// only one per opponent, chosen at random ("external sampling"), which
    /// makes an iteration cheaper by far and less informative.
    pub follow_all: f64,
    /// Take equities on the flop from the runouts met during the solve instead
    /// of all 1176. Good to about two points, and a tenth of a second quicker.
    pub rough_equity: bool,
    pub seed: u64,
}

impl SolverConfig {
    pub fn new(tree: TreeConfig) -> Self {
        SolverConfig {
            tree,
            turn_buckets: (20, 4),
            river_buckets: 48,
            turn_cards: Cards::Texture,
            river_cards: Cards::Texture,
            tremble: 0.0,
            track_values: false,
            enumerate: false,
            follow_all: f64::INFINITY,
            rough_equity: false,
            seed: 1,
        }
    }
}

/// Per-street view of the hands for the runout being traversed.
struct Ctx {
    n: usize,
    c1: *const u8,
    c2: *const u8,
    /// Position of each hand in the previous street's order.
    from_prev: Vec<u16>,
    /// Bucket boundaries per player (look-ahead streets).
    seg: Vec<Vec<u16>>,
    /// Root range weight per player, in this street's order (look-ahead streets).
    weight: Vec<Vec<f32>>,
}

impl Ctx {
    fn empty(np: usize) -> Ctx {
        Ctx {
            n: 0,
            c1: std::ptr::null(),
            c2: std::ptr::null(),
            from_prev: vec![],
            seg: vec![vec![]; np],
            weight: vec![vec![]; np],
        }
    }
}

/// Hands on a given turn card, grouped by bucket (flop roots only).
struct TurnOrder {
    idx: Vec<u16>,
    c1: Vec<u8>,
    c2: Vec<u8>,
    /// Root index -> position in this order, u16::MAX when blocked.
    pos: Vec<u16>,
    seg: Vec<u16>,
    weight: Vec<Vec<f32>>,
}

/// Bump allocator for the recursion's temporaries.
struct Arena {
    buf: Vec<f32>,
    top: usize,
}

impl Arena {
    #[inline]
    fn alloc(&mut self, n: usize) -> *mut f32 {
        let p = self.top;
        self.top += n;
        assert!(self.top <= self.buf.len(), "solver scratch space exhausted");
        unsafe { self.buf.as_mut_ptr().add(p) }
    }
}

type Reach = [*const f32; MAX_PLAYERS];

/// Strategies for later streets, per table (blocks x actions x buckets).
pub type Later = Vec<Option<Vec<f32>>>;

/// What the solver has found out about one decision: a row per action with one
/// entry per hand on the street being solved, or per bucket on later streets
/// (there with a block of rows for every class of cards). Empty until somebody
/// gets there: with many players most lines never come up.
#[derive(Clone, Default)]
struct Notes {
    regret: Vec<f32>,
    /// Sum of all strategies so far, and their average once it has been asked for.
    strat: Vec<f32>,
    avg: Vec<f32>,
    /// Running values of the actions, kept apart for odd and even iterations so
    /// that their difference measures the sampling noise.
    values: [Vec<f32>; 2],
    /// Opponents' reach that goes with `values`.
    masses: [Vec<f32>; 2],
    /// Later streets, for players whose habits are known: opponents' reach that
    /// goes with `regret`, a row per block. It turns regrets into chips.
    weight: Vec<f32>,
    /// With a crowd: share of the pot that each hand would win if nobody bet
    /// again, summed up like `values`.
    luck: [Vec<f32>; 2],
    /// How often the player to act had to decide here.
    visits: u32,
}

/// The values of a decision as they were at some point of the solve.
struct Mark {
    /// Both halves of `Notes::values` and of `Notes::masses` together.
    values: Vec<f32>,
    masses: Vec<f32>,
}

/// With many players only one reply at a time is followed. Then most decisions
/// come up once and never again, and notes about those would take most of the
/// memory and help nobody. So notes start at this visit, and the values, which
/// are the larger part of them, a little later.
const WORTH_NOTES: u32 = 2;
const WORTH_VALUES: u32 = 3;

/// Runouts of a flop that give an equity to within two points or so.
pub const FEW_RUNOUTS: usize = 300;

/// The same for a first idea of how strong a hand is.
const FIRST_RUNOUTS: usize = 40;

/// With a crowd an option is left out if a hand has a better one that it plays
/// at least this often, and the difference is more than this share of its typical
/// error. Being more careful gives away more, being less careful hardly gains
/// anything and makes it easier for others to adapt.
const PLAYED: f32 = 0.1;
const BEHIND: f32 = 0.5;

/// How much it counts for the error of a value that it was still moving, see `moved`.
const STILL_MOVING: f32 = 2.0;

impl Notes {
    fn is_empty(&self) -> bool {
        self.regret.is_empty()
    }

    fn forget_values(&mut self) {
        self.values.iter_mut().chain(&mut self.masses).chain(&mut self.luck).for_each(|x| x.fill(0.0));
    }

    /// Strategies from before no longer count, what was learned about the
    /// actions counts for less.
    fn fade(&mut self, keep_regret: f32) {
        self.strat.fill(0.0);
        self.regret.iter_mut().chain(&mut self.weight).for_each(|x| *x *= keep_regret);
        self.forget_values();
    }
}

#[derive(Clone, Default)]
struct Deals {
    cards: Vec<Card>,
    order: Vec<usize>,
    gaps: Vec<usize>,
    dealt: usize,
    half: usize,
}

impl Deals {
    fn next(&mut self, deck: &[Card], rng: &mut Rng) -> (Card, Card) {
        let n = deck.len();
        let (pass, at) = (self.dealt / n, self.dealt % n);
        if at == 0 && pass % (n - 1) == 0 {
            self.cards = deck.to_vec();
            self.gaps = (1..n).collect();
            rng.shuffle(&mut self.cards);
            rng.shuffle(&mut self.gaps);
        }
        if at == 0 && pass % 2 == 0 {
            self.order = (0..n).collect();
            rng.shuffle(&mut self.order);
        }
        let i = self.order[at];
        self.half = (pass + at) & 1;
        self.dealt += 1;
        (self.cards[i], self.cards[(i + self.gaps[pass % (n - 1)]) % n])
    }
}

pub struct Solver {
    pub tree: Tree,
    pub np: usize,
    pub board: Vec<Card>,
    /// Hands under consideration (union of all ranges), in root order.
    pub hands: Vec<(Card, Card)>,
    /// combo index of each hand.
    pub combos: Vec<u16>,
    /// combo index -> position in `hands`, or u16::MAX.
    pub index_of: Vec<u16>,
    /// Normalised root ranges, root order.
    pub range: Vec<Vec<f32>>,
    pub iterations: u32,
    /// The weight of an iteration is its distance from here: later ones count
    /// for more, because everybody plays better by then.
    since: u32,
    /// Habits of modelled players, per table of the street being solved.
    models: Vec<Option<Model>>,
    /// Players whose habits will be known (one bit each), and what they do on
    /// later streets, per table (blocks x actions x buckets).
    watched: u8,
    later: Later,
    c1: Vec<u8>,
    c2: Vec<u8>,
    cache: RunoutCache,
    deck: Vec<Card>,
    /// Per table: what has been found out, the length of a row, and how many
    /// blocks of rows there are.
    notes: Vec<Notes>,
    width: Vec<usize>,
    blocks: Vec<usize>,
    /// Average strategies are up to date.
    avg_ready: bool,
    track_values: bool,
    rough_equity: bool,
    ctx: [Ctx; 4],
    turn_orders: Vec<Option<Box<TurnOrder>>>,
    turn_buckets: (usize, usize),
    river_buckets: usize,
    turn_cards: Cards,
    river_cards: Cards,
    /// Which block of a look-ahead table the current runout uses, per street.
    class: [usize; 4],
    /// Fixed strategies per table (reference tools only).
    locked: Vec<Option<Vec<f32>>>,
    rng: Rng,
    deals: Vec<Deals>,
    arena: Arena,
    root_street: usize,
    root_pot: f32,
    river: *const RiverOrder,
    /// Turn card being enumerated by `eval` (flop roots).
    current_turn: Card,
    /// When enabled: per player, running sum of (value - checked-down share)
    /// for every hand. The difference is far less noisy than the value itself
    /// because both are measured on the same runouts.
    edge: Vec<Vec<f64>>,
    edge_weight: f64,
    tremble: f32,
    enumerate: bool,
    sampled: bool,
    /// Where every round begins, what is left of the ranges there, and who still
    /// has something to decide (one bit per player).
    start: usize,
    start_reach: Vec<Vec<f32>>,
    deciding: u8,
    /// Keeps measuring what the action that led to `start` is worth: the
    /// decision it was taken at and its place there.
    measured: Option<(usize, usize)>,
    /// Bitmask of players still in the hand at each decision.
    live_of: Vec<u8>,
    /// With a crowd: share of everybody's hands that each hand beats.
    strength: Vec<f32>,
    /// With a crowd: earlier values of the decision at `start`, the latest two.
    marks: Vec<Mark>,
}

/// Value of each action at one decision, for every hand.
pub struct Estimates {
    /// actions x hands, chips relative to folding.
    pub ev: Vec<f32>,
    /// Typical error of the difference between two actions, per action (chips).
    pub noise: Vec<f32>,
    /// Raw equity per hand against the ranges at this point.
    pub equity: Vec<f32>,
}

// The raw pointers refer to heap blocks owned by the same struct.
unsafe impl Send for Solver {}

#[inline(always)]
unsafe fn sl<'a>(p: *const f32, n: usize) -> &'a [f32] {
    std::slice::from_raw_parts(p, n)
}
#[inline(always)]
unsafe fn slm<'a>(p: *mut f32, n: usize) -> &'a mut [f32] {
    std::slice::from_raw_parts_mut(p, n)
}

/// Ranges by combo as shares of all that a player holds, for these combos.
pub fn shares(ranges: &[Vec<f32>], combos: &[u16]) -> Vec<Vec<f32>> {
    let of = |range: &Vec<f32>| {
        let sum: f32 = combos.iter().map(|&c| range[c as usize]).sum();
        // A vanishing floor keeps every hand's average strategy defined.
        combos.iter().map(|&c| if sum > 0.0 { (range[c as usize] / sum).max(1e-9) } else { 1.0 / combos.len() as f32 }).collect()
    };
    ranges.iter().map(of).collect()
}

/// Regret matching over a (actions x n) block. True if there are columns that
/// say nothing yet, where all actions are as likely.
fn regret_match(reg: &[f32], sig: &mut [f32], a: usize, n: usize) -> bool {
    let mut sum = [0f32; NUM_COMBOS];
    let mut fb = [0f32; NUM_COMBOS];
    let (sum, fb) = (&mut sum[..n], &mut fb[..n]);
    for i in 0..a {
        for (s, &r) in sum.iter_mut().zip(&reg[i * n..(i + 1) * n]) {
            *s += if r > 0.0 { r } else { 0.0 };
        }
    }
    let uni = 1.0 / a as f32;
    let mut gaps = false;
    for (s, f) in sum.iter_mut().zip(fb.iter_mut()) {
        let ok = *s > 1e-20;
        *f = if ok { 0.0 } else { uni };
        *s = if ok { 1.0 / *s } else { 0.0 };
        gaps |= !ok;
    }
    for i in 0..a {
        let r = &reg[i * n..(i + 1) * n];
        let out = &mut sig[i * n..(i + 1) * n];
        for k in 0..n {
            let p = if r[k] > 0.0 { r[k] } else { 0.0 };
            out[k] = p * sum[k] + fb[k];
        }
    }
    gaps
}

/// Leaves out options (actions x hands) that are clearly worse than another one.
fn leave_out(play: &mut [f32], ev: &[f32], noise: &[f32]) {
    let (a, n) = (noise.len(), play.len() / noise.len());
    for h in 0..n {
        let used = (0..a).filter(|&i| play[i * n + h] >= PLAYED);
        let Some(best) = used.max_by(|&i, &j| ev[i * n + h].total_cmp(&ev[j * n + h])) else { continue };
        let stays = |i: usize| ev[best * n + h] - ev[i * n + h] <= BEHIND * noise[i];
        let left: f32 = (0..a).filter(|&i| stays(i)).map(|i| play[i * n + h]).sum();
        (0..a).for_each(|i| play[i * n + h] = if stays(i) { play[i * n + h] / left } else { 0.0 });
    }
}

fn expand(sb: &[f32], sig: &mut [f32], seg: &[u16], a: usize, kb: usize, n: usize) {
    for i in 0..a {
        let out = &mut sig[i * n..(i + 1) * n];
        for b in 0..kb {
            let s = sb[i * kb + b];
            for x in &mut out[seg[b] as usize..seg[b + 1] as usize] {
                *x = s;
            }
        }
    }
}

#[inline]
fn mul_into(out: &mut [f32], a: &[f32], b: &[f32]) {
    for ((o, &x), &y) in out.iter_mut().zip(a).zip(b) {
        *o = x * y;
    }
}

fn dot(a: &[f32], b: &[f32]) -> f32 {
    let mut lanes = [0f32; 8];
    let (x, y) = (a.chunks_exact(8), b.chunks_exact(8));
    let rest: f32 = x.remainder().iter().zip(y.remainder()).map(|(p, q)| p * q).sum();
    for (p, q) in x.zip(y) {
        for k in 0..8 {
            lanes[k] += p[k] * q[k];
        }
    }
    lanes.iter().sum::<f32>() + rest
}

/// Who has a decision at or below a node (one bit per player).
fn deciding_from(tree: &Tree, id: usize) -> u8 {
    let (mut out, mut todo) = (0u8, vec![id]);
    while let Some(id) = todo.pop() {
        match tree.nodes[id].kind {
            NodeKind::Decision => {
                out |= 1 << tree.nodes[id].player;
                todo.extend(tree.children(id));
            }
            NodeKind::Deal => todo.extend(tree.children(id)),
            _ => {}
        }
    }
    out
}

/// Who is still in the hand at each decision of a tree.
fn live_masks(tree: &Tree) -> Vec<u8> {
    let mut out = vec![0u8; tree.tables.len()];
    let mut todo = vec![(0usize, ((1u16 << tree.n) - 1) as u8)];
    while let Some((id, live)) = todo.pop() {
        let node = &tree.nodes[id];
        match node.kind {
            NodeKind::Decision => {
                out[node.data as usize] = live;
                for c in tree.children(id) {
                    let gone = if tree.nodes[c].action.kind == Kind::Fold { 1u8 << node.player } else { 0 };
                    todo.push((c, live & !gone));
                }
            }
            NodeKind::Deal => todo.push((node.first_child as usize, live)),
            _ => {}
        }
    }
    out
}

#[derive(Clone, Copy, PartialEq)]
enum Mode {
    /// Everyone follows the average strategy.
    Average,
    /// The evaluated player best-responds, seeing only what a player may see.
    Best,
}

impl Solver {
    /// `ranges[p]` has one weight per combo (1326). `extra` hands are kept even
    /// if no range contains them (the coach passes the hero's own hand).
    pub fn new(root: &Root, board: &[Card], ranges: &[Vec<f32>], cfg: &SolverConfig, path: &[crate::tree::Action], extra: &[usize]) -> Solver {
        let np = root.stacks.len();
        assert_eq!(ranges.len(), np);
        assert_eq!(board.len(), root.street as usize + 2);
        let dead = cards_mask(board);
        let peak: Vec<f32> = ranges.iter().map(|r| r.iter().cloned().fold(0.0, f32::max)).collect();
        let mut combos: Vec<u16> = (0..NUM_COMBOS)
            .filter(|&i| combo_mask(i) & dead == 0)
            .filter(|&i| extra.contains(&i) || (0..np).any(|p| ranges[p][i] > 2e-3 * peak[p]))
            .map(|i| i as u16)
            .collect();
        if combos.len() < 8 {
            combos = (0..NUM_COMBOS).filter(|&i| combo_mask(i) & dead == 0).map(|i| i as u16).collect();
        }
        if board.len() == 5 {
            // On the river the root order is the strength order.
            let hs: Vec<(Card, Card)> = combos.iter().map(|&i| COMBOS[i as usize]).collect();
            let o = RiverOrder::new(&hs, board);
            combos = o.idx.iter().map(|&k| combos[k as usize]).collect();
        }
        let hands: Vec<(Card, Card)> = combos.iter().map(|&i| COMBOS[i as usize]).collect();
        let m = hands.len();
        let mut index_of = vec![u16::MAX; NUM_COMBOS];
        for (k, &c) in combos.iter().enumerate() {
            index_of[c as usize] = k as u16;
        }
        let range = shares(ranges, &combos);

        let tree = Tree::build(root, &cfg.tree, path);
        let root_street = root.street as usize;
        // (0, _) keeps every hand apart on the turn as well (reference solves).
        let cfg_turn = if cfg.turn_buckets.0 == 0 { (m, 1) } else { cfg.turn_buckets };
        let turn_buckets = cfg_turn.0 * cfg_turn.1;
        let river_buckets = if cfg.river_buckets == 0 { m } else { cfg.river_buckets };
        let classes = |c: Cards| match c {
            Cards::Shared => 1,
            Cards::Texture => TEXTURES,
            Cards::Each => 52,
        };
        let (width, blocks): (Vec<usize>, Vec<usize>) = tree
            .tables
            .iter()
            .map(|t| match t.street as usize {
                s if s == root_street => (m, 1),
                2 => (turn_buckets, classes(cfg.turn_cards)),
                _ if root_street == 1 && cfg.river_cards == Cards::Each => (river_buckets, NUM_COMBOS * 2),
                _ => (river_buckets, classes(cfg.river_cards)),
            })
            .unzip();
        let max_a = tree.tables.iter().map(|t| t.num_actions as usize).max().unwrap_or(1);
        let frame = (3 * max_a + 4).max(np + 3) * m + 64;
        let arena = Arena { buf: vec![0.0; (tree.max_depth + 3) * frame], top: 0 };
        let cache = RunoutCache::new(board, &hands);
        let deck = cache.deck();
        let c1: Vec<u8> = hands.iter().map(|h| h.0).collect();
        let c2: Vec<u8> = hands.iter().map(|h| h.1).collect();
        let start_reach = range.clone();
        let mut s = Solver {
            np,
            board: board.to_vec(),
            combos,
            index_of,
            range,
            iterations: 0,
            since: 0,
            models: vec![None; tree.tables.len()],
            watched: 0,
            later: vec![None; tree.tables.len()],
            c1,
            c2,
            cache,
            deck,
            notes: vec![Notes::default(); tree.tables.len()],
            width,
            blocks,
            avg_ready: false,
            track_values: cfg.track_values,
            rough_equity: cfg.rough_equity,
            ctx: [Ctx::empty(np), Ctx::empty(np), Ctx::empty(np), Ctx::empty(np)],
            turn_orders: (0..52).map(|_| None).collect(),
            turn_buckets: cfg_turn,
            river_buckets,
            turn_cards: cfg.turn_cards,
            river_cards: cfg.river_cards,
            class: [0; 4],
            locked: vec![None; tree.tables.len()],
            rng: Rng::new(cfg.seed),
            deals: vec![Deals::default(); np],
            arena,
            root_street,
            root_pot: root.pot() as f32,
            river: std::ptr::null(),
            current_turn: 0,
            edge: vec![],
            edge_weight: 0.0,
            tremble: cfg.tremble,
            enumerate: cfg.enumerate,
            sampled: false,
            start: 0,
            start_reach,
            deciding: deciding_from(&tree, 0),
            measured: None,
            live_of: live_masks(&tree),
            strength: vec![],
            marks: vec![],
            hands,
            tree,
        };
        s.ctx[root_street].n = m;
        s.ctx[root_street].c1 = s.c1.as_ptr();
        s.ctx[root_street].c2 = s.c2.as_ptr();
        if root_street == 3 {
            s.river = s.cache.get(&[]) as *const RiverOrder;
        }
        if np > 2 {
            s.strength = s.first_strength(cfg.seed);
        }
        s
    }

    pub fn num_hands(&self) -> usize {
        self.hands.len()
    }

    /// From now on assume that `model` describes how the player at this decision
    /// acts. An earlier model still counts where this one leaves them free. Only
    /// decisions on the street being solved can be modelled.
    pub fn add_model(&mut self, id: usize, model: Model) {
        let node = self.tree.nodes[id];
        assert!(node.kind == NodeKind::Decision && node.street as usize == self.root_street);
        assert_eq!(model.strategy.len(), node.num_actions as usize * self.hands.len());
        let slot = &mut self.models[node.data as usize];
        *slot = Some(match slot.take() {
            Some(old) => model.or(&old),
            None => model,
        });
        self.avg_ready = false;
    }

    /// Keeps account of what later decisions are worth to these players (one bit
    /// each), for `later_habits`.
    pub fn watch(&mut self, players: u8) {
        self.watched = players;
    }

    /// What watched players do on later streets if `habit` is right, per table. It
    /// is told the player, the decision, its options, and per bucket how often each
    /// is taken in balanced play and what it is worth in chips (options x buckets).
    pub fn later_habits(&self, habit: impl Fn(usize, &Table, &[Action], &[f32], &[f32]) -> Option<Vec<f32>>) -> Later {
        let mut later = vec![None; self.tree.tables.len()];
        for id in 0..self.tree.nodes.len() {
            let node = self.tree.nodes[id];
            if node.kind != NodeKind::Decision || node.street as usize == self.root_street || self.watched & (1 << node.player) == 0 {
                continue;
            }
            let ti = node.data as usize;
            if self.notes[ti].weight.is_empty() {
                continue;
            }
            let (a, w) = (node.num_actions as usize, self.width[ti]);
            let actions: Vec<Action> = self.tree.children(id).map(|c| self.tree.nodes[c].action).collect();
            let mut plan = vec![0f32; self.notes[ti].regret.len()];
            for (block, out) in plan.chunks_mut(a * w).enumerate() {
                self.average_free(ti, block, out);
                let notes = &self.notes[ti];
                let regret = &notes.regret[block * a * w..(block + 1) * a * w];
                let weight = &notes.weight[block * w..(block + 1) * w];
                let ev: Vec<f32> = (0..a * w).map(|k| if weight[k % w] > 0.0 { regret[k] / weight[k % w] } else { 0.0 }).collect();
                if let Some(p) = habit(node.player as usize, &self.tree.tables[ti], &actions, out, &ev) {
                    out.copy_from_slice(&p);
                }
            }
            later[ti] = Some(plan);
        }
        later
    }

    /// Goes on from decision `id` of `old`, which has the same decisions and hands.
    /// But everybody gets there with `reach` and plays later streets as in `later`,
    /// so what `old` knows about the value of each action is no more than a hint.
    pub fn take_over(&mut self, old: &mut Solver, id: usize, reach: Vec<Vec<f32>>, later: Later) {
        assert!(self.combos == old.combos && self.tree.nodes.len() == old.tree.nodes.len());
        let rows: Vec<Option<usize>> = (0..self.combos.len()).map(Some).collect();
        self.copy_from(old, id, id, &rows, false);
        (self.iterations, self.since) = (old.iterations, old.since);
        self.start_from(id, reach);
        self.restart_average(0.25);
        self.later = later;
        self.swap_boards(old);
    }

    /// Hands over the order of the hands on every board, which takes a while to
    /// work out. The other one must have the same hands on the same board.
    pub fn swap_boards(&mut self, other: &mut Solver) {
        std::mem::swap(&mut self.cache, &mut other.cache);
        std::mem::swap(&mut self.turn_orders, &mut other.turn_orders);
        std::mem::swap(&mut self.river, &mut other.river);
    }

    /// Starts a new averaging period: strategies from before (when the opponent
    /// was assumed to play well) no longer count, but what was learned about the
    /// value of each action stays as a starting point.
    ///
    /// Decisions before `start` are not worked on any more. How they were played
    /// stays as it is.
    pub fn restart_average(&mut self, keep_regret: f32) {
        self.fade_from(vec![self.start], keep_regret);
        self.avg_ready = false;
    }

    /// Lets what is known about these nodes and everything after them fade.
    fn fade_from(&mut self, mut open: Vec<usize>, keep_regret: f32) {
        self.marks.clear();
        while let Some(id) = open.pop() {
            let node = self.tree.nodes[id];
            match node.kind {
                NodeKind::Decision => {
                    self.notes[node.data as usize].fade(keep_regret);
                    open.extend(self.tree.children(id));
                }
                NodeKind::Deal => open.push(node.first_child as usize),
                _ => {}
            }
        }
    }

    pub fn has_model(&self, id: usize) -> bool {
        self.models[self.tree.nodes[id].data as usize].is_some()
    }

    /// Leaves the player at a decision free again.
    pub fn remove_model(&mut self, id: usize) {
        self.models[self.tree.nodes[id].data as usize] = None;
        self.avg_ready = false;
    }

    /// From here on iterations count as if they were the first ones, so what was
    /// kept from before has to be scaled down along with it.
    pub fn restart_weights(&mut self) {
        self.since = self.iterations;
    }

    /// Whether anything is known about a decision yet.
    pub fn has_seen(&self, id: usize) -> bool {
        !self.notes[self.tree.nodes[id].data as usize].is_empty()
    }

    /// Decisions on the street being solved.
    pub fn decisions(&self) -> Vec<usize> {
        (0..self.tree.nodes.len())
            .filter(|&i| {
                let n = &self.tree.nodes[i];
                n.kind == NodeKind::Decision && n.street as usize == self.root_street
            })
            .collect()
    }

    pub fn memory_bytes(&self) -> usize {
        let sums = |x: &Notes| x.values.iter().chain(&x.masses).chain(&x.luck).map(|v| v.len()).sum::<usize>();
        let of = |x: &Notes| x.regret.len() + x.strat.len() + x.avg.len() + sums(x);
        (self.notes.iter().map(of).sum::<usize>() + self.arena.buf.len()) * 4
    }

    /// Makes room for what is learned at a decision.
    fn open_notes(&mut self, ti: usize) {
        let table = &self.tree.tables[ti];
        let all = vec![0.0; table.num_actions as usize * self.width[ti] * self.blocks[ti]];
        let is_watched = table.street as usize != self.root_street && self.watched & (1 << table.player) != 0;
        let x = &mut self.notes[ti];
        (x.regret, x.strat) = (all.clone(), all);
        x.weight = vec![0.0; if is_watched { self.width[ti] * self.blocks[ti] } else { 0 }];
    }

    /// Keeps only what is known about the decisions on the way to this one and
    /// after it. `path` are the nodes on the way, this one included.
    pub fn forget_beside(&mut self, path: &[usize]) {
        let mut stays = vec![false; self.notes.len()];
        let mut open = vec![*path.last().unwrap()];
        for &id in path {
            stays[self.tree.nodes[id].data as usize] = true;
        }
        while let Some(id) = open.pop() {
            let node = self.tree.nodes[id];
            if node.kind == NodeKind::Decision {
                stays[node.data as usize] = true;
            }
            open.extend(node.first_child as usize..node.first_child as usize + node.num_actions as usize);
        }
        self.notes.iter_mut().zip(stays).filter(|x| !x.1).for_each(|x| *x.0 = Notes::default());
    }

    /// Whether the values of a decision on the street being solved are kept.
    fn keeps_values(&mut self, ti: usize) -> bool {
        let x = &self.notes[ti];
        if self.track_values && x.values[0].is_empty() && (!self.sampled || x.visits >= WORTH_VALUES) {
            self.open_values(ti);
        }
        !self.notes[ti].values[0].is_empty()
    }

    fn open_values(&mut self, ti: usize) {
        let row = vec![0.0; self.tree.tables[ti].num_actions as usize * self.width[ti]];
        let x = &mut self.notes[ti];
        if self.np > 2 {
            x.luck = [vec![0.0; self.width[ti]], vec![0.0; self.width[ti]]];
        }
        x.values = [row.clone(), row.clone()];
        x.masses = [row.clone(), row];
    }

    /// Share of everybody's hands that each hand beats, over some runouts.
    fn first_strength(&mut self, seed: u64) -> Vec<f32> {
        let m = self.hands.len();
        let weight: Vec<f32> = (0..m).map(|k| self.range.iter().map(|r| r[k]).sum()).collect();
        let (mut sum, mut seen) = (vec![0f32; m], vec![0f32; m]);
        let mut rng = Rng::new(seed);
        for _ in 0..if self.root_street == 3 { 1 } else { FIRST_RUNOUTS } {
            let mut cards: Vec<Card> = vec![];
            while cards.len() < 3 - self.root_street {
                let c = self.deck[rng.below(self.deck.len() as u32) as usize];
                if !cards.contains(&c) {
                    cards.push(c);
                }
            }
            let o = self.cache.get(&cards);
            let total: f32 = o.idx.iter().map(|&k| weight[k as usize]).sum();
            let (mut below, mut start) = (0f32, 0usize);
            for &end in &o.groups {
                let same = &o.idx[start..end as usize];
                let g: f32 = same.iter().map(|&k| weight[k as usize]).sum();
                for &k in same {
                    sum[k as usize] += (below + 0.5 * g) / total;
                    seen[k as usize] += 1.0;
                }
                below += g;
                start = end as usize;
            }
        }
        sum.iter().zip(&seen).map(|(s, n)| if *n > 0.0 { s / n } else { 0.5 }).collect()
    }

    // ---------------------------------------------------------------- runouts

    fn turn_order(&mut self, t: Card) -> *const TurnOrder {
        if self.turn_orders[t as usize].is_none() {
            let o = self.build_turn_order(t);
            self.turn_orders[t as usize] = Some(Box::new(o));
        }
        &**self.turn_orders[t as usize].as_ref().unwrap() as *const TurnOrder
    }

    /// Buckets for a turn card: hands are described by their average showdown
    /// percentile against the ranges in play, and by how much that percentile
    /// swings with the river (which tells draws from made hands).
    fn build_turn_order(&mut self, t: Card) -> TurnOrder {
        let m = self.hands.len();
        let np = self.np as f32;
        let reference: Vec<f32> =
            (0..m).map(|k| self.range.iter().map(|r| r[k]).sum::<f32>() / np + 0.15 / m as f32).collect();
        let mut sum = vec![0f32; m];
        let mut sq = vec![0f32; m];
        let mut cnt = vec![0f32; m];
        for r in self.deck.clone() {
            if r == t {
                continue;
            }
            let o = self.cache.get(&[t, r]);
            let total: f32 = o.idx.iter().map(|&k| reference[k as usize]).sum();
            let (mut below, mut start) = (0f32, 0usize);
            for &end in &o.groups {
                let grp = &o.idx[start..end as usize];
                let g: f32 = grp.iter().map(|&k| reference[k as usize]).sum();
                let p = (below + 0.5 * g) / total;
                for &k in grp {
                    let k = k as usize;
                    sum[k] += p;
                    sq[k] += p * p;
                    cnt[k] += 1.0;
                }
                below += g;
                start = end as usize;
            }
        }
        let (ke, ks) = self.turn_buckets;
        let mut live: Vec<(f32, f32, u16)> = (0..m)
            .filter(|&k| self.hands[k].0 != t && self.hands[k].1 != t)
            .map(|k| {
                let mu = sum[k] / cnt[k].max(1.0);
                let var = (sq[k] / cnt[k].max(1.0) - mu * mu).max(0.0);
                (mu, var.sqrt(), k as u16)
            })
            .collect();
        live.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
        if ke >= live.len() {
            return self.finish_turn_order(live, (0..=ke * ks).map(|k| k.min(m) as u16).collect());
        }
        let split = |v: &[(f32, f32, u16)], parts: usize| -> Vec<usize> {
            // Boundaries with equal reference mass in each part.
            let total: f32 = v.iter().map(|x| reference[x.2 as usize]).sum();
            let mut cuts = vec![0usize];
            let mut acc = 0f32;
            for (i, x) in v.iter().enumerate() {
                acc += reference[x.2 as usize];
                while cuts.len() < parts && acc >= total * cuts.len() as f32 / parts as f32 {
                    cuts.push(i + 1);
                }
            }
            while cuts.len() <= parts {
                cuts.push(v.len());
            }
            cuts
        };
        let ecuts = split(&live, ke);
        let mut seg = vec![0u16];
        for e in 0..ke {
            let (a, b) = (ecuts[e], ecuts[e + 1]);
            live[a..b].sort_unstable_by(|x, y| x.1.total_cmp(&y.1));
            let scuts = split(&live[a..b], ks);
            for s in 1..=ks {
                seg.push((a + scuts[s]) as u16);
            }
        }
        self.finish_turn_order(live, seg)
    }

    fn finish_turn_order(&self, live: Vec<(f32, f32, u16)>, mut seg: Vec<u16>) -> TurnOrder {
        let m = self.hands.len();
        for x in seg.iter_mut() {
            *x = (*x).min(live.len() as u16);
        }
        let idx: Vec<u16> = live.iter().map(|x| x.2).collect();
        let mut pos = vec![u16::MAX; m];
        for (p, &k) in idx.iter().enumerate() {
            pos[k as usize] = p as u16;
        }
        TurnOrder {
            c1: idx.iter().map(|&k| self.hands[k as usize].0).collect(),
            c2: idx.iter().map(|&k| self.hands[k as usize].1).collect(),
            weight: self.range.iter().map(|r| idx.iter().map(|&k| r[k as usize]).collect()).collect(),
            pos,
            seg,
            idx,
        }
    }

    fn load_turn(&mut self, t: Card) -> *const TurnOrder {
        let o = self.turn_order(t);
        self.class[2] = match self.turn_cards {
            Cards::Shared => 0,
            Cards::Texture => texture_class(&self.board, t),
            Cards::Each => t as usize,
        };
        let to = unsafe { &*o };
        let ctx = &mut self.ctx[2];
        ctx.n = to.idx.len();
        ctx.c1 = to.c1.as_ptr();
        ctx.c2 = to.c2.as_ptr();
        ctx.from_prev.clear();
        ctx.from_prev.extend_from_slice(&to.idx);
        for p in 0..self.np {
            ctx.seg[p].clear();
            ctx.seg[p].extend_from_slice(&to.seg);
            ctx.weight[p].clear();
            ctx.weight[p].extend_from_slice(&to.weight[p]);
        }
        o
    }

    /// Prepares the river street for a runout. `turn` is the sampled turn when
    /// the root is a flop.
    fn load_river(&mut self, turn: Option<(Card, *const TurnOrder)>, r: Card) {
        let o: *const RiverOrder = match turn {
            Some((t, _)) => self.cache.get(&[t, r]),
            None => self.cache.get(&[r]),
        };
        self.river = o;
        self.class[3] = match self.river_cards {
            Cards::Shared => 0,
            Cards::Texture => {
                let mut b = self.board.clone();
                b.extend(turn.map(|(t, _)| t));
                texture_class(&b, r)
            }
            Cards::Each => match turn {
                Some((t, _)) => 2 * crate::cards::combo_index(t, r) + (t < r) as usize,
                None => r as usize,
            },
        };
        let o = unsafe { &*o };
        let n = o.idx.len();
        let ctx = &mut self.ctx[3];
        ctx.n = n;
        ctx.c1 = o.c1.as_ptr();
        ctx.c2 = o.c2.as_ptr();
        ctx.from_prev.clear();
        match turn {
            Some((_, to)) => {
                let pos = unsafe { &(*to).pos };
                ctx.from_prev.extend(o.idx.iter().map(|&k| pos[k as usize]));
            }
            None => ctx.from_prev.extend_from_slice(&o.idx),
        }
        let mut total = [0f32; NUM_COMBOS];
        for p in 0..self.np {
            let w = &mut ctx.weight[p];
            w.clear();
            let r = &self.range[p];
            w.extend(o.idx.iter().map(|&k| r[k as usize]));
            for (t, &x) in total.iter_mut().zip(w.iter()) {
                *t += x;
            }
        }
        let kb = self.river_buckets;
        if kb >= n {
            for p in 0..self.np {
                let seg = &mut ctx.seg[p];
                seg.clear();
                seg.extend((0..=kb).map(|k| k.min(n) as u16));
            }
            return;
        }
        for p in 0..self.np {
            // Bucket = quantile of the opponents' ranges this hand beats.
            let own = &ctx.weight[p];
            let mass: f32 = (0..n).map(|k| total[k] - own[k]).sum::<f32>().max(1e-12);
            let seg = &mut ctx.seg[p];
            seg.clear();
            seg.push(0);
            let (mut below, mut start) = (0f32, 0usize);
            for &end in &o.groups {
                let end = end as usize;
                let g: f32 = (start..end).map(|k| total[k] - own[k]).sum();
                let b = (((below + 0.5 * g) / mass) * kb as f32) as usize;
                while seg.len() <= b.min(kb - 1) {
                    seg.push(start as u16);
                }
                below += g;
                start = end;
            }
            while seg.len() <= kb {
                seg.push(n as u16);
            }
        }
    }

    /// Correction for dealing uniformly from the visible deck although the
    /// players' own cards can never fall.
    fn deal_scale(&self, street: usize) -> f32 {
        let unseen = if street == 1 { 49.0 } else { 48.0 };
        unseen / (unseen - 2.0 * self.np as f32)
    }

    // ------------------------------------------------------------------ solve

    pub fn run(&mut self, iterations: u32) {
        self.avg_ready = false;
        let m = self.hands.len();
        let mut reach: Reach = [std::ptr::null(); MAX_PLAYERS];
        for p in 0..self.np {
            reach[p] = self.start_reach[p].as_ptr();
        }
        for _ in 0..iterations {
            self.iterations += 1;
            for p in 0..self.np {
                let measured = self.measured.filter(|x| self.tree.nodes[x.0].player as usize == p);
                if self.deciding & (1 << p) == 0 && measured.is_none() {
                    continue;
                }
                // A fresh runout per player: were it shared, the next player would
                // face an opponent who has just adapted to this very board.
                if !self.enumerate {
                    self.deal(p);
                }
                self.arena.top = 0;
                let out = self.arena.alloc(m);
                unsafe { self.walk(self.start, p, &reach, out) };
                if let Some((id, i)) = measured {
                    unsafe { self.track(id, i..i + 1, self.root_street, p, &reach, out) };
                }
                if !self.edge.is_empty() {
                    unsafe { self.track_edge(p, &reach, out) };
                }
            }
            self.edge_weight += self.iterations as f64;
            if self.np > 2 && self.track_values {
                self.remember();
            }
        }
    }

    /// From now on only what comes after a decision on the street being solved
    /// is worked on, with this reach of every hand. What was found out about
    /// earlier decisions stays as it is.
    pub fn start_from(&mut self, id: usize, reach: Vec<Vec<f32>>) {
        assert!(self.tree.nodes[id].kind == NodeKind::Decision && self.tree.nodes[id].street as usize == self.root_street);
        if id != self.start {
            self.marks.clear();
        }
        (self.start, self.start_reach, self.deciding) = (id, reach, deciding_from(&self.tree, id));
        self.measured = None;
    }

    /// After `start_from`: option `i` of decision `id` is what led there, and its
    /// value goes on being measured.
    pub fn measure(&mut self, id: usize, i: usize) {
        let node = self.tree.nodes[id];
        assert!(self.track_values && node.first_child as usize + i == self.start);
        if self.notes[node.data as usize].values[0].is_empty() {
            self.open_values(node.data as usize);
        }
        self.measured = Some((id, i));
    }

    /// Weight of the current iteration.
    fn age(&self) -> f32 {
        (self.iterations - self.since) as f32
    }

    /// Follows all replies of the opponents if that takes at most `most` work
    /// per hand and iteration, or else one of them. Returns the work it takes.
    pub fn set_replies(&mut self, most: f64) -> f64 {
        let all = self.tree.work_from(self.start, self.deciding, false);
        self.sampled = all > most;
        if self.sampled { self.tree.work_from(self.start, self.deciding, true) } else { all }
    }

    fn deal(&mut self, p: usize) {
        if self.root_street > 2 {
            return;
        }
        let (first, second) = self.deals[p].next(&self.deck, &mut self.rng);
        if self.root_street == 2 {
            return self.load_river(None, first);
        }
        let to = self.load_turn(first);
        self.load_river(Some((first, to)), second);
    }

    /// Starts measuring how much more than its raw equity each hand is worth.
    pub fn enable_edge(&mut self) {
        self.edge = vec![vec![0.0; self.hands.len()]; self.np];
        self.edge_weight = 0.0;
    }

    /// Forgets the edges measured so far. Early iterations are far from good
    /// play and would bias the average.
    pub fn restart_edges(&mut self) {
        self.edge.iter_mut().for_each(|e| e.fill(0.0));
        self.edge_weight = 0.0;
    }

    unsafe fn track_edge(&mut self, p: usize, reach: &Reach, value: *const f32) {
        let pot = self.root_pot;
        let river = &*self.river;
        let k = river.idx.len();
        let here: Vec<Vec<f32>> = (0..self.np).map(|q| river.idx.iter().map(|&h| *reach[q].add(h as usize)).collect()).collect();
        let v = self.arena.alloc(k);
        if self.np == 2 {
            showdown_heads_up(river, &here[1 - p], 1.0, 0.0, slm(v, k));
        } else {
            let all = (1u8 << self.np) - 1;
            let layer = [crate::tree::Layer { amount: 1.0, eligible: all }];
            let here: Vec<&[f32]> = here.iter().map(|r| &r[..]).collect();
            showdown_multiway(river, p, self.np, &here, &layer, 0.0, all, slm(v, k));
        }
        let mut scale = 1.0;
        for s in self.root_street..3 {
            scale *= self.deal_scale(s);
        }
        let w = self.iterations as f64;
        let e = &mut self.edge[p];
        for (h, x) in e.iter_mut().enumerate() {
            *x += w * (*value.add(h) / pot) as f64;
        }
        for (i, &h) in river.idx.iter().enumerate() {
            e[h as usize] -= w * (*v.add(i) * scale) as f64;
        }
    }

    /// Average edge over raw equity per hand, as a share of the pot.
    pub fn edges(&mut self, p: usize) -> Vec<f32> {
        let m = self.hands.len();
        let mut reach: Reach = [std::ptr::null(); MAX_PLAYERS];
        for q in 0..self.np {
            reach[q] = self.range[q].as_ptr();
        }
        let mut tot = vec![0f32; m];
        unsafe { self.joint_total(self.root_street, p, &reach, tot.as_mut_ptr()) };
        (0..m)
            .map(|h| if tot[h] > 1e-9 { (self.edge[p][h] / self.edge_weight) as f32 / tot[h] } else { 0.0 })
            .collect()
    }

    unsafe fn walk(&mut self, id: usize, me: usize, reach: &Reach, out: *mut f32) {
        let node = self.tree.nodes[id];
        match node.kind {
            NodeKind::Decision => self.walk_decision(id, me, reach, out),
            NodeKind::Deal if self.enumerate => {
                let s = node.street as usize;
                let n = self.ctx[s].n;
                slm(out, n).fill(0.0);
                let ct = self.current_turn;
                let skip = self.root_street == 1 && s == 2;
                let cards: Vec<Card> = self.deck.iter().copied().filter(|&c| !(skip && c == ct)).collect();
                let scale = self.deal_scale(s) / cards.len() as f32;
                for c in cards {
                    self.place(s, c);
                    let mark = self.arena.top;
                    let m = self.ctx[s + 1].n;
                    let from = self.ctx[s + 1].from_prev.clone();
                    let mut nr = *reach;
                    for p in 0..self.np {
                        let dst = self.arena.alloc(m);
                        for k in 0..m {
                            *dst.add(k) = *reach[p].add(from[k] as usize);
                        }
                        nr[p] = dst;
                    }
                    let v = self.arena.alloc(m);
                    self.walk(node.first_child as usize, me, &nr, v);
                    for k in 0..m {
                        *out.add(from[k] as usize) += *v.add(k) * scale;
                    }
                    self.arena.top = mark;
                }
            }
            NodeKind::Showdown if self.enumerate && node.street < 3 => {
                self.eval(id, me, reach, out, Mode::Average, 1)
            }
            NodeKind::Deal => {
                let s = node.street as usize;
                let mark = self.arena.top;
                let (n, m) = (self.ctx[s].n, self.ctx[s + 1].n);
                let from = self.ctx[s + 1].from_prev.as_ptr();
                let mut nr = *reach;
                for p in 0..self.np {
                    let dst = self.arena.alloc(m);
                    for k in 0..m {
                        *dst.add(k) = *reach[p].add(*from.add(k) as usize);
                    }
                    nr[p] = dst;
                }
                let v = self.arena.alloc(m);
                self.walk(node.first_child as usize, me, &nr, v);
                slm(out, n).fill(0.0);
                let scale = self.deal_scale(s);
                for k in 0..m {
                    *out.add(*from.add(k) as usize) = *v.add(k) * scale;
                }
                self.arena.top = mark;
            }
            NodeKind::Fold => self.fold_value(node.data as usize, node.street as usize, me, reach, out),
            NodeKind::Showdown => {
                let s = node.street as usize;
                if s == 3 {
                    self.showdown_value(node.data as usize, me, reach, out);
                    return;
                }
                // The betting is over early: jump straight to the river order.
                let mark = self.arena.top;
                let river = &*self.river;
                let (n, m) = (self.ctx[s].n, river.idx.len());
                let map: *const u16 =
                    if s == self.root_street { river.idx.as_ptr() } else { self.ctx[3].from_prev.as_ptr() };
                let mut nr = *reach;
                for p in 0..self.np {
                    let dst = self.arena.alloc(m);
                    for k in 0..m {
                        *dst.add(k) = *reach[p].add(*map.add(k) as usize);
                    }
                    nr[p] = dst;
                }
                let v = self.arena.alloc(m);
                self.showdown_value(node.data as usize, me, &nr, v);
                let mut scale = self.deal_scale(2);
                if s == 1 {
                    scale *= self.deal_scale(1);
                }
                slm(out, n).fill(0.0);
                for k in 0..m {
                    *out.add(*map.add(k) as usize) = *v.add(k) * scale;
                }
                self.arena.top = mark;
            }
        }
    }

    unsafe fn walk_decision(&mut self, id: usize, me: usize, reach: &Reach, out: *mut f32) {
        let node = self.tree.nodes[id];
        let ti = node.data as usize;
        let (a, first) = (node.num_actions as usize, node.first_child as usize);
        let s = node.street as usize;
        let who = node.player as usize;
        let n = self.ctx[s].n;
        let kb = self.width[ti];
        let exact = s == self.root_street;
        let off = if exact { 0 } else { self.class[s] * a * kb };
        self.notes[ti].visits += (who == me) as u32;
        if self.notes[ti].is_empty() && (!self.sampled || (who == me && self.notes[ti].visits >= WORTH_NOTES)) {
            self.open_notes(ti);
        }
        let is_new = self.notes[ti].is_empty();
        let mark = self.arena.top;
        let sig = self.arena.alloc(a * n);
        let mut sb: *mut f32 = std::ptr::null_mut();
        if let Some(l) = &self.locked[ti] {
            slm(sig, a * n).copy_from_slice(l);
        } else if is_new && self.np == 2 {
            slm(sig, a * n).fill(1.0 / a as f32);
        } else if is_new && exact {
            self.first_answer(ti, None, slm(sig, a * n));
        } else if exact {
            let gaps = regret_match(&self.notes[ti].regret, slm(sig, a * n), a, n);
            if gaps && self.np > 2 {
                self.first_answer(ti, Some(0), slm(sig, a * n));
            }
            if self.tremble > 0.0 {
                let (keep, add) = (1.0 - self.tremble, self.tremble / a as f32);
                for x in slm(sig, a * n) {
                    *x = *x * keep + add;
                }
            }
        } else {
            sb = self.arena.alloc(a * kb);
            let gaps = is_new || regret_match(&self.notes[ti].regret[off..off + a * kb], slm(sb, a * kb), a, kb);
            if gaps && self.np > 2 {
                self.first_answer(ti, (!is_new).then_some(off), slm(sb, a * kb));
            }
            expand(sl(sb, a * kb), slm(sig, a * n), &self.ctx[s].seg[who], a, kb, n);
        }
        // `sig` is what the player is free to choose, `used` what is assumed to
        // happen. They only differ at the decisions of a modelled player.
        let mut used = sig;
        if let Some(m) = &self.models[ti] {
            used = self.arena.alloc(a * n);
            m.mix(sl(sig, a * n), slm(used, a * n));
        } else if let Some(plan) = &self.later[ti] {
            used = self.arena.alloc(a * n);
            expand(&plan[off..off + a * kb], slm(used, a * n), &self.ctx[s].seg[who], a, kb, n);
        }

        if who != me && self.sampled {
            let r = sl(reach[who], n);
            let mut odds = [0f32; MAX_ACTIONS];
            for (i, o) in odds[..a].iter_mut().enumerate() {
                *o = dot(r, sl(used.add(i * n), n));
            }
            if let Some((i, chance)) = self.pick(&mut odds[..a]) {
                let nr = self.arena.alloc(n);
                mul_into(slm(nr, n), r, sl(used.add(i * n), n));
                slm(nr, n).iter_mut().for_each(|x| *x /= chance);
                let mut r = *reach;
                r[who] = nr;
                self.walk(first + i, me, &r, out);
            } else {
                slm(out, n).fill(0.0);
            }
            self.arena.top = mark;
            return;
        }
        if who != me {
            slm(out, n).fill(0.0);
            let nr = self.arena.alloc(n);
            let v = self.arena.alloc(n);
            for i in 0..a {
                mul_into(slm(nr, n), sl(reach[who], n), sl(used.add(i * n), n));
                if sl(nr, n).iter().sum::<f32>() < 1e-12 {
                    continue;
                }
                let mut r = *reach;
                r[who] = nr;
                self.walk(first + i, me, &r, v);
                for (o, &x) in slm(out, n).iter_mut().zip(sl(v, n)) {
                    *o += x;
                }
            }
            self.arena.top = mark;
            return;
        }

        let vals = self.arena.alloc(a * n);
        let own = self.arena.alloc(n);
        for i in 0..a {
            let v = vals.add(i * n);
            if self.tree.nodes[first + i].action.kind == Kind::Fold {
                self.give_up(ti, s, me, reach, v);
                continue;
            }
            mul_into(slm(own, n), sl(reach[me], n), sl(used.add(i * n), n));
            let mut r = *reach;
            r[me] = own;
            self.walk(first + i, me, &r, v);
        }
        if exact && !is_new && self.keeps_values(ti) {
            self.track(id, 0..a, s, me, reach, vals);
        }
        let o = slm(out, n);
        o.fill(0.0);
        for i in 0..a {
            let (sg, v) = (sl(sig.add(i * n), n), sl(vals.add(i * n), n));
            for k in 0..n {
                o[k] += sg[k] * v[k];
            }
        }
        let w = self.age();
        let mut all: *const f32 = std::ptr::null();
        if !self.notes[ti].weight.is_empty() {
            let x = self.arena.alloc(n);
            self.joint_total(s, me, reach, x);
            all = x;
        }
        let notes = &mut self.notes[ti];
        if is_new {
            // Not worth a note yet.
        } else if exact {
            let own = sl(reach[me], n);
            for i in 0..a {
                let v = sl(vals.add(i * n), n);
                let reg = &mut notes.regret[i * n..(i + 1) * n];
                for k in 0..n {
                    reg[k] += w * (v[k] - o[k]);
                }
                let free = sl(sig.add(i * n), n);
                let st = &mut notes.strat[i * n..(i + 1) * n];
                for k in 0..n {
                    st[k] += w * own[k] * free[k];
                }
            }
        } else {
            let own = sl(reach[me], n);
            let ctx = &self.ctx[s];
            let (seg, rw) = (&ctx.seg[me], &ctx.weight[me]);
            for b in 0..kb {
                let (x, y) = (seg[b] as usize, seg[b + 1] as usize);
                if x == y {
                    continue;
                }
                let mass: f32 = own[x..y].iter().sum();
                if !all.is_null() {
                    notes.weight[self.class[s] * kb + b] += w * dot(&rw[x..y], &sl(all, n)[x..y]);
                }
                for i in 0..a {
                    let v = sl(vals.add(i * n), n);
                    let mut acc = 0f32;
                    for k in x..y {
                        acc += rw[k] * (v[k] - o[k]);
                    }
                    notes.regret[off + i * kb + b] += w * acc;
                    notes.strat[off + i * kb + b] += w * mass * *sb.add(i * kb + b);
                }
            }
        }
        if used != sig {
            // Regrets belong to the free part, but what the player gets is what
            // they actually do.
            let o = slm(out, n);
            o.fill(0.0);
            for i in 0..a {
                let (us, v) = (sl(used.add(i * n), n), sl(vals.add(i * n), n));
                for k in 0..n {
                    o[k] += us[k] * v[k];
                }
            }
        }
        self.arena.top = mark;
    }

    /// How to play a decision that nobody has thought about yet. With a crowd
    /// most of those on later streets stay like that for good, and what is assumed
    /// about them shows in the values of all the others. If everything were
    /// equally likely, the worst hands would pay off every bet and the best ones
    /// give up. So nobody bets, and against a bet the best hands go on, just enough
    /// of them that a bluff does not win anything by itself.
    ///
    /// `known` is where the regrets of the decision begin if there are some: only
    /// hands about which they say nothing are filled in then.
    fn first_answer(&self, ti: usize, known: Option<usize>, out: &mut [f32]) {
        /// This much is spread evenly, so that nothing is ruled out.
        const EVEN: f32 = 0.15;
        /// How much stronger a hand is that always goes on than one that never does.
        const EDGE: f32 = 0.1;
        let t = &self.tree.tables[ti];
        let (a, w) = (t.num_actions as usize, self.width[ti]);
        let (s, levels) = (t.street as usize, self.turn_buckets.0 as f32);
        let bluffs = t.to_call as f32 / t.pot as f32;
        let rivals = (self.live_of[ti].count_ones() - 1).max(1) as f32;
        // Those behind may still go on as well.
        let least = bluffs.powf(1.0 / rivals);
        for k in 0..w {
            if known.is_some_and(|off| (0..a).any(|i| self.notes[ti].regret[off + i * w + k] > 0.0)) {
                continue;
            }
            // Later on a bucket says how strong its hands are.
            let strength = match s {
                _ if s == self.root_street => self.strength[k],
                2 => ((k / self.turn_buckets.1) as f32 + 0.5) / levels,
                _ => (k as f32 + 0.5) / w as f32,
            };
            let stays = ((strength - least) / EDGE + 0.5).clamp(0.0, 1.0);
            (0..a).for_each(|i| out[i * w + k] = EVEN / a as f32);
            // The first option is to check or to fold, the next one to call.
            if t.to_call == 0 {
                out[k] += 1.0 - EVEN;
            } else {
                out[k] += (1.0 - EVEN) * (1.0 - stays);
                out[w + k] += (1.0 - EVEN) * stays;
            }
        }
    }

    /// Which reply of an opponent to follow this time, and how likely that was.
    /// `odds` says how often each one happens; none is ignored for good.
    fn pick(&mut self, odds: &mut [f32]) -> Option<(usize, f32)> {
        /// This part of the attention is spread evenly.
        const EVEN: f32 = 0.1;
        let total: f32 = odds.iter().sum();
        if total < 1e-12 {
            return None;
        }
        let a = odds.len();
        odds.iter_mut().for_each(|o| *o = (1.0 - EVEN) * *o / total + EVEN / a as f32);
        let mut x = self.rng.f32();
        let i = odds.iter().position(|&o| {
            x -= o;
            x < 0.0
        });
        let i = i.unwrap_or(a - 1);
        Some((i, odds[i]))
    }

    /// Pot a player would be contesting right after an action; scales the
    /// control variate in `track`.
    fn stake(&self, ti: usize, action: Kind) -> f32 {
        let t = &self.tree.tables[ti];
        t.pot as f32 + if action == Kind::Call { t.to_call as f32 } else { 0.0 }
    }

    /// Adds this iteration's action values to the running estimates. What is
    /// stored is the value minus what the hand would win by checking down on the
    /// same runout: that removes most of the luck of the cards, and the exact
    /// average of the removed part is added back in `estimates`. `vals` holds a
    /// row for each of the `options` of decision `id`.
    unsafe fn track(&mut self, id: usize, options: std::ops::Range<usize>, s: usize, me: usize, reach: &Reach, vals: *const f32) {
        let ti = self.tree.nodes[id].data as usize;
        let first = self.tree.nodes[id].first_child as usize;
        let n = self.ctx[s].n;
        let mark = self.arena.top;
        let all = self.arena.alloc(n);
        self.joint_total(s, me, reach, all);
        let share = self.arena.alloc(n);
        self.runout_share(ti, s, me, reach, share);
        let w = self.age();
        let half = if self.deals[me].dealt > 0 { self.deals[me].half } else { self.iterations as usize & 1 };
        let all = sl(all, n);
        if self.np > 2 && options.len() == self.tree.nodes[id].num_actions as usize {
            for (x, &c) in self.notes[ti].luck[half].iter_mut().zip(sl(share, n)) {
                *x += w * c;
            }
        }
        for (row, i) in options.enumerate() {
            let kind = self.tree.nodes[first + i].action.kind;
            if kind == Kind::Fold {
                continue;
            }
            let stake = self.stake(ti, kind);
            let (v, c) = (sl(vals.add(row * n), n), sl(share, n));
            let notes = &mut self.notes[ti];
            let o = &mut notes.values[half][i * n..(i + 1) * n];
            for k in 0..n {
                o[k] += w * (v[k] - stake * c[k]);
            }
            for (x, &t) in notes.masses[half][i * n..(i + 1) * n].iter_mut().zip(all) {
                *x += w * t;
            }
        }
        self.arena.top = mark;
    }

    /// Share of the pot each hand wins on the current runout if nobody bets
    /// again, times the opponents' reach.
    unsafe fn runout_share(&mut self, ti: usize, s: usize, me: usize, reach: &Reach, out: *mut f32) {
        let river = &*self.river;
        let live = self.live_players(ti);
        let layer = [crate::tree::Layer { amount: 1.0, eligible: live }];
        let n = self.ctx[s].n;
        if s == 3 {
            if self.np == 2 {
                showdown_heads_up(river, sl(reach[1 - me], n), 1.0, 0.0, slm(out, n));
            } else {
                let r: Vec<&[f32]> = (0..self.np).map(|p| sl(reach[p], n)).collect();
                showdown_multiway(river, me, self.np, &r, &layer, 0.0, live, slm(out, n));
            }
            return;
        }
        let mark = self.arena.top;
        let m = river.idx.len();
        let mut nr = *reach;
        for p in 0..self.np {
            let dst = self.arena.alloc(m);
            for (k, &h) in river.idx.iter().enumerate() {
                *dst.add(k) = *reach[p].add(h as usize);
            }
            nr[p] = dst;
        }
        let v = self.arena.alloc(m);
        if self.np == 2 {
            showdown_heads_up(river, sl(nr[1 - me], m), 1.0, 0.0, slm(v, m));
        } else {
            let r: Vec<&[f32]> = (0..self.np).map(|p| sl(nr[p], m)).collect();
            showdown_multiway(river, me, self.np, &r, &layer, 0.0, live, slm(v, m));
        }
        let scale: f32 = (s..3).map(|x| self.deal_scale(x)).product();
        slm(out, n).fill(0.0);
        for (k, &h) in river.idx.iter().enumerate() {
            *out.add(h as usize) = *v.add(k) * scale;
        }
        self.arena.top = mark;
    }

    /// Players still in the hand at a decision (index into `tree.tables`).
    pub fn live_players(&self, table: usize) -> u8 {
        self.live_of[table]
    }

    /// Product over opponents of their compatible reach.
    unsafe fn joint_total(&mut self, s: usize, me: usize, reach: &Reach, out: *mut f32) {
        let n = self.ctx[s].n;
        let (c1, c2) = (std::slice::from_raw_parts(self.ctx[s].c1, n), std::slice::from_raw_parts(self.ctx[s].c2, n));
        let mut first = true;
        let mark = self.arena.top;
        let tmp = self.arena.alloc(n);
        for p in 0..self.np {
            if p == me {
                continue;
            }
            if first {
                compat_total(c1, c2, sl(reach[p], n), slm(out, n));
                first = false;
            } else {
                compat_total(c1, c2, sl(reach[p], n), slm(tmp, n));
                for (o, &t) in slm(out, n).iter_mut().zip(sl(tmp, n)) {
                    *o *= t;
                }
            }
        }
        self.arena.top = mark;
    }

    /// Value of folding at a decision: chips already put in are lost.
    unsafe fn give_up(&mut self, ti: usize, s: usize, me: usize, reach: &Reach, out: *mut f32) {
        let put = self.tree.tables[ti].put as f32;
        let n = self.ctx[s].n;
        if put == 0.0 {
            slm(out, n).fill(0.0);
            return;
        }
        self.joint_total(s, me, reach, out);
        for o in slm(out, n) {
            *o *= -put;
        }
    }

    unsafe fn fold_value(&mut self, term: usize, s: usize, me: usize, reach: &Reach, out: *mut f32) {
        let n = self.ctx[s].n;
        self.joint_total(s, me, reach, out);
        let t = &self.tree.terminals[term];
        let u = if t.live & (1 << me) != 0 { t.pot - t.put[me] } else { -t.put[me] };
        for o in slm(out, n) {
            *o *= u;
        }
    }

    unsafe fn showdown_value(&mut self, term: usize, me: usize, reach: &Reach, out: *mut f32) {
        let o = &*self.river;
        let n = o.idx.len();
        let t = &self.tree.terminals[term];
        if self.np == 2 {
            showdown_heads_up(o, sl(reach[1 - me], n), t.pot, t.put[me], slm(out, n));
            return;
        }
        let r: Vec<&[f32]> = (0..self.np).map(|p| sl(reach[p], n)).collect();
        showdown_multiway(o, me, self.np, &r, &t.layers, t.put[me], t.live, slm(out, n));
    }

    // ------------------------------------------------------------- evaluation

    /// Normalises the average strategy of every decision.
    fn finalize(&mut self) {
        if self.avg_ready {
            return;
        }
        for ti in 0..self.tree.tables.len() {
            let size = self.tree.tables[ti].num_actions as usize * self.width[ti];
            let mut avg = vec![0.0; size * self.blocks[ti]];
            avg.chunks_mut(size).enumerate().for_each(|(k, out)| self.average(ti, k, out));
            self.notes[ti].avg = avg;
        }
        self.avg_ready = true;
    }

    /// Average strategy at a decision, for one of its blocks, with the habits a
    /// player is assumed to have.
    fn average(&self, ti: usize, block: usize, out: &mut [f32]) {
        self.average_free(ti, block, out);
        if let Some(m) = &self.models[ti] {
            let free = out.to_vec();
            m.mix(&free, out);
        } else if let Some(plan) = &self.later[ti] {
            out.copy_from_slice(&plan[block * out.len()..(block + 1) * out.len()]);
        }
    }

    /// Average of what a player was free to choose.
    fn average_free(&self, ti: usize, block: usize, out: &mut [f32]) {
        let (a, w) = (self.tree.tables[ti].num_actions as usize, self.width[ti]);
        let (notes, off) = (&self.notes[ti], block * a * w);
        if let Some(l) = &self.locked[ti] {
            out.copy_from_slice(l);
        } else if notes.is_empty() && self.np == 2 {
            out.fill(1.0 / a as f32);
        } else if notes.is_empty() {
            self.first_answer(ti, None, out);
        } else {
            let mut now = vec![0f32; a * w];
            if regret_match(&notes.regret[off..off + a * w], &mut now, a, w) && self.np > 2 {
                self.first_answer(ti, Some(off), &mut now);
            }
            let strat = &notes.strat[off..off + a * w];
            for k in 0..w {
                let sum: f32 = (0..a).map(|i| strat[i * w + k]).sum();
                for i in 0..a {
                    out[i * w + k] = if sum > 0.0 { strat[i * w + k] / sum } else { now[i * w + k] };
                }
            }
        }
    }

    /// Average strategy at a decision on the street being solved (actions x
    /// hands, root order).
    pub fn strategy(&self, id: usize) -> Vec<f32> {
        let node = self.tree.nodes[id];
        assert!(node.kind == NodeKind::Decision && node.street as usize == self.root_street);
        let mut out = vec![0.0; node.num_actions as usize * self.hands.len()];
        self.average(node.data as usize, 0, &mut out);
        out
    }

    /// What to expect from the player at a decision: like `strategy`, but
    /// without the forced tremble.
    pub fn play(&self, id: usize) -> Vec<f32> {
        self.with_habits(id, self.free(id))
    }

    /// Adds the habits a player is assumed to have to what they are free to do.
    pub fn with_habits(&self, id: usize, free: Vec<f32>) -> Vec<f32> {
        match &self.models[self.tree.nodes[id].data as usize] {
            Some(m) => {
                let mut out = vec![0f32; free.len()];
                m.mix(&free, &mut out);
                out
            }
            None => free,
        }
    }

    /// What the player at a decision should do. With two players that is `free`.
    ///
    /// With a crowd there is only time for a few hundred rounds, and the average
    /// keeps doing what looked good in the first of them. The values know better
    /// by the end, so an option that is clearly worse than another one is left out.
    /// That is no reason to believe that nobody ever does it: the others go on
    /// expecting the average, which has bluffs where this may have none.
    pub fn plan(&self, id: usize) -> Vec<f32> {
        if self.np == 2 || !self.track_values {
            return self.free(id);
        }
        let who = self.tree.nodes[id].player as usize;
        let holds = if id == self.start { &self.start_reach[who] } else { &self.range[who] };
        let (ev, noise) = self.worth(id, None, holds);
        self.plan_by(id, &ev, &noise)
    }

    /// The same if the values and their errors are known already.
    pub fn plan_by(&self, id: usize, ev: &[f32], noise: &[f32]) -> Vec<f32> {
        let mut out = self.free(id);
        if self.np > 2 {
            leave_out(&mut out, ev, noise);
        }
        out
    }

    /// The average without the habits a player is assumed to have.
    pub fn free(&self, id: usize) -> Vec<f32> {
        let node = self.tree.nodes[id];
        assert!(node.kind == NodeKind::Decision && node.street as usize == self.root_street);
        let (ti, a, m) = (node.data as usize, node.num_actions as usize, self.hands.len());
        let eps = self.tremble;
        let mut out = vec![0f32; a * m];
        self.average_free(ti, 0, &mut out);
        if eps > 0.0 {
            let floor = eps / a as f32;
            for x in out.iter_mut() {
                *x = ((*x - floor) / (1.0 - eps)).max(0.0);
            }
            for h in 0..m {
                let sum: f32 = (0..a).map(|i| out[i * m + h]).sum();
                for i in 0..a {
                    out[i * m + h] = if sum > 1e-6 { out[i * m + h] / sum } else { 1.0 / a as f32 };
                }
            }
        }
        out
    }

    /// Running estimates of every action's value at the decision reached by
    /// `path` (needs `track_values`).
    pub fn estimates(&mut self, path: &[usize]) -> Estimates {
        self.estimates_with(path, None)
    }

    /// The same if the equities are known already, which take the longest.
    pub fn estimates_with(&mut self, path: &[usize], equity: Option<Vec<f32>>) -> Estimates {
        let (id, reach) = self.reach_after(path);
        self.estimates_at(id, &reach, equity)
    }

    /// The same if it is known as well what everybody holds at the decision.
    pub fn estimates_at(&mut self, id: usize, reach: &[Vec<f32>], equity: Option<Vec<f32>>) -> Estimates {
        let node = self.tree.nodes[id];
        assert!(node.kind == NodeKind::Decision && self.track_values);
        let me = node.player as usize;
        let most = if self.rough_equity && self.np > 2 { FEW_RUNOUTS } else { usize::MAX };
        let equity = equity.unwrap_or_else(|| self.equity_over(me, reach, self.live_of[node.data as usize], most));
        let (ev, noise) = self.worth(id, Some(&equity), &reach[me]);
        Estimates { ev, noise, equity }
    }

    /// What every action at a decision is worth to every hand, and the typical
    /// error of that (see `Estimates`), if the player `holds` these hands. Without
    /// the exact equity the runouts so far have to do (only with a crowd).
    fn worth(&self, id: usize, equity: Option<&[f32]>, holds: &[f32]) -> (Vec<f32>, Vec<f32>) {
        let node = self.tree.nodes[id];
        let (ti, a, m) = (node.data as usize, node.num_actions as usize, self.hands.len());
        let put = self.tree.tables[ti].put as f32;
        let notes = &self.notes[ti];
        let seen = !notes.values[0].is_empty();
        let mut ev = vec![0f32; a * m];
        let mut halves = vec![[0f32; 2]; a * m];
        for i in 0..a {
            let kind = self.tree.nodes[node.first_child as usize + i].action.kind;
            if kind == Kind::Fold {
                continue;
            }
            let stake = self.stake(ti, kind);
            for h in 0..m {
                let base = stake * equity.map_or(0.0, |e| e[h]) + put;
                let (mut v, mut t) = (0f32, 0f32);
                for z in 0..if seen { 2 } else { 0 } {
                    let (mut x, y) = (notes.values[z][i * m + h], notes.masses[z][i * m + h]);
                    if equity.is_none() {
                        x += stake * notes.luck[z][h];
                    }
                    halves[i * m + h][z] = if y > 0.0 { x / y } else { 0.0 };
                    v += x;
                    t += y;
                }
                ev[i * m + h] = if t > 0.0 { v / t + base } else { base };
            }
        }
        // Error of (action - best alternative), from the two half samples.
        let w = holds;
        let total: f32 = w.iter().sum::<f32>().max(1e-12);
        let moved = self.moved(id);
        let noise = (0..a)
            .map(|i| {
                let mut acc = 0f32;
                for h in 0..m {
                    let best = (0..a).filter(|&j| j != i).max_by(|&x, &y| ev[x * m + h].total_cmp(&ev[y * m + h])).unwrap_or(i);
                    let d = |z: usize| halves[i * m + h][z] - halves[best * m + h][z];
                    let e = 0.5 * (d(0) - d(1));
                    acc += w[h] * e * e;
                    if let Some(x) = &moved {
                        let e = x[i * m + h] - x[best * m + h];
                        acc += w[h] * e * e;
                    }
                }
                (acc / total).sqrt()
            })
            .collect();
        (ev, noise)
    }

    /// How far the values of the decision at `start` have moved since they were
    /// remembered. Both halves of the rounds meet the same players, who are still
    /// learning; what that does to the values does not show in the difference of
    /// the halves. The result is scaled such that luck alone makes it as large as
    /// the error that the halves show, times the root of `STILL_MOVING`.
    fn moved(&self, id: usize) -> Option<Vec<f32>> {
        let [old, _] = &self.marks[..] else { return None };
        if id != self.start {
            return None;
        }
        let notes = &self.notes[self.tree.nodes[id].data as usize];
        let sum = |x: &[Vec<f32>; 2], k: usize| x[0][k] + x[1][k];
        let moved = (0..old.values.len()).map(|k| {
            let (all, then) = (sum(&notes.masses, k), old.masses[k]);
            if then <= 0.0 || all <= then {
                return 0.0;
            }
            (sum(&notes.values, k) / all - old.values[k] / then) * (STILL_MOVING * then / (all - then)).sqrt()
        });
        Some(moved.collect())
    }

    /// Keeps the values of the decision at `start` whenever three times as much
    /// counts towards them as the last time.
    fn remember(&mut self) {
        let notes = &self.notes[self.tree.nodes[self.start].data as usize];
        if notes.values[0].is_empty() {
            return;
        }
        let mass: f32 = notes.masses.iter().flatten().sum();
        if self.marks.last().is_some_and(|x| mass < 3.0 * x.masses.iter().sum::<f32>()) || mass <= 0.0 {
            return;
        }
        let both = |x: &[Vec<f32>; 2]| x[0].iter().zip(&x[1]).map(|(p, q)| p + q).collect();
        self.marks.push(Mark { values: both(&notes.values), masses: both(&notes.masses) });
        if self.marks.len() > 2 {
            self.marks.remove(0);
        }
    }

    /// Continues from another solve of the same spot whose menu differed a
    /// little (someone chose a size that was not on it) or that left out a hand
    /// (someone turned out to hold it).
    pub fn warm_start(&mut self, old: &Solver) {
        if old.root_street != self.root_street || old.np != self.np || old.iterations == 0 {
            return;
        }
        let rows: Vec<Option<usize>> = self.combos.iter().map(|&c| old.hand_index(c as usize)).collect();
        self.copy_from(old, 0, 0, &rows, false);
        (self.iterations, self.since) = (old.iterations, old.since);
        (self.rng, self.deals) = (old.rng.clone(), old.deals.clone());
        self.avg_ready = false;
    }

    /// `is_new` for lines that did not exist before. They begin with what was
    /// learned about the most similar line, but hardly any of it counts as
    /// played: just enough to have an answer before the first iteration.
    fn copy_from(&mut self, old: &Solver, id: usize, oid: usize, rows: &[Option<usize>], is_new: bool) {
        // Both measured with `examples/surprise.rs`.
        const HINT: f32 = 0.35;
        const FADE: f32 = 0.1;
        const TRACE: f32 = 0.01;
        let (x, y) = (self.tree.nodes[id], old.tree.nodes[oid]);
        if x.kind != y.kind || x.street != y.street {
            return;
        }
        if x.kind == NodeKind::Deal {
            return self.copy_from(old, x.first_child as usize, y.first_child as usize, rows, is_new);
        }
        if x.kind != NodeKind::Decision || x.player != y.player {
            return;
        }
        let (tx, ty) = (x.data as usize, y.data as usize);
        // One row per hand on the street being solved, per bucket later on.
        let by_hand = x.street as usize == self.root_street;
        let (w, wo) = (self.width[tx], old.width[ty]);
        let blocks = self.blocks[tx];
        if blocks != old.blocks[ty] || (!by_hand && w != wo) {
            return;
        }
        let (ax, ay) = (x.num_actions as usize, y.num_actions as usize);
        let before = &old.notes[ty];
        if !before.is_empty() {
            self.open_notes(tx);
        }
        let act = |s: &Solver, first: u32, i: usize| s.tree.nodes[first as usize + i].action;
        let mine: Vec<Action> = (0..ax).map(|i| act(self, x.first_child, i)).collect();
        let theirs: Vec<Action> = (0..ay).map(|j| act(old, y.first_child, j)).collect();
        // With a new option around, what was played before counts for less.
        let past = if is_new { TRACE } else if mine.iter().all(|a| theirs.contains(a)) { 1.0 } else { FADE };
        for (i, a) in mine.iter().enumerate() {
            let same = theirs.iter().position(|b| b == a);
            let near = same.or_else(|| {
                (0..ay).filter(|&j| theirs[j].kind == a.kind).min_by_key(|&j| (theirs[j].to - a.to).abs())
            });
            let Some(j) = near else { continue };
            let (r, s) = if same.is_some() { (if is_new { HINT } else { 1.0 }, past) } else { (HINT, TRACE) };
            for b in 0..if before.is_empty() { 0 } else { blocks } {
                let (to, from) = ((b * ax + i) * w, (b * ay + j) * wo);
                for k in 0..w {
                    let Some(q) = (if by_hand { rows[k] } else { Some(k) }) else { continue };
                    self.notes[tx].regret[to + k] = r * before.regret[from + q];
                    self.notes[tx].strat[to + k] = s * before.strat[from + q];
                }
            }
            let (r, weight) = (if is_new { HINT } else { 1.0 }, &mut self.notes[tx].weight);
            if weight.len() == before.weight.len() {
                weight.iter_mut().zip(&before.weight).for_each(|(x, y)| *x = r * y);
            } else {
                weight.clear();
            }
            self.copy_from(old, x.first_child as usize + i, y.first_child as usize + j, rows, is_new || same.is_none());
        }
    }

    /// Fixes one player's strategy at every root-street decision to that of
    /// another solver over the same tree. Used to measure how good a street's
    /// strategy is when everything after it is played well.
    pub fn lock_root_street(&mut self, player: usize, from: &Solver) {
        assert_eq!(from.combos, self.combos);
        for ti in 0..self.tree.tables.len() {
            let t = self.tree.tables[ti];
            if t.player as usize == player && t.street as usize == self.root_street {
                let mut plan = vec![0.0; t.num_actions as usize * self.hands.len()];
                from.average(ti, 0, &mut plan);
                self.locked[ti] = Some(plan);
            }
        }
    }

    /// Fixes the strategy (actions x hands, root order) at one decision of the
    /// street being solved.
    pub fn lock(&mut self, id: usize, strategy: Vec<f32>) {
        let node = self.tree.nodes[id];
        assert_eq!(strategy.len(), node.num_actions as usize * self.hands.len());
        self.locked[node.data as usize] = Some(strategy);
        self.avg_ready = false;
    }

    /// Reach of every player after following child indices from the root,
    /// according to the average strategy. Root order.
    pub fn reach_after(&self, path: &[usize]) -> (usize, Vec<Vec<f32>>) {
        let m = self.hands.len();
        let mut r = self.range.clone();
        let mut id = 0;
        for &i in path {
            let node = self.tree.nodes[id];
            let plan = self.strategy(id);
            r[node.player as usize].iter_mut().zip(&plan[i * m..]).for_each(|(x, &p)| *x *= p);
            id = node.first_child as usize + i;
        }
        (id, r)
    }

    unsafe fn eval(&mut self, id: usize, me: usize, reach: &Reach, out: *mut f32, mode: Mode, stride: usize) {
        let node = self.tree.nodes[id];
        let s = node.street as usize;
        let n = self.ctx[s].n;
        let mark = self.arena.top;
        match node.kind {
            NodeKind::Fold => self.fold_value(node.data as usize, s, me, reach, out),
            NodeKind::Showdown if s == 3 => self.showdown_value(node.data as usize, me, reach, out),
            NodeKind::Showdown => {
                // Average over every way the board can still run out.
                slm(out, n).fill(0.0);
                let rivers: Vec<(Option<Card>, Card)> = self.runouts_from(s);
                let mut scale = self.deal_scale(2);
                if s == 1 {
                    scale *= self.deal_scale(1);
                }
                scale /= rivers.len() as f32;
                let turn_pos: Option<*const Vec<u16>> = if s == 2 && self.root_street == 1 {
                    let t = self.current_turn;
                    Some(&(*self.turn_order(t)).pos)
                } else {
                    None
                };
                let keep = self.river;
                for (t, r) in rivers {
                    let o: *const RiverOrder = match (t, turn_pos) {
                        (Some(t), _) => self.cache.get(&[t, r]),
                        (None, Some(_)) => {
                            let ct = self.current_turn;
                            self.cache.get(&[ct, r])
                        }
                        (None, None) => self.cache.get(&[r]),
                    };
                    self.river = o;
                    let o = &*o;
                    let m = o.idx.len();
                    let mk = self.arena.top;
                    let map = |k: usize| -> usize {
                        let root = o.idx[k] as usize;
                        match turn_pos {
                            Some(p) => (&*p)[root] as usize,
                            None => root,
                        }
                    };
                    let mut nr = *reach;
                    for p in 0..self.np {
                        let dst = self.arena.alloc(m);
                        for k in 0..m {
                            *dst.add(k) = *reach[p].add(map(k));
                        }
                        nr[p] = dst;
                    }
                    let v = self.arena.alloc(m);
                    self.showdown_value(node.data as usize, me, &nr, v);
                    for k in 0..m {
                        *out.add(map(k)) += *v.add(k) * scale;
                    }
                    self.arena.top = mk;
                }
                self.river = keep;
            }
            NodeKind::Deal => {
                slm(out, n).fill(0.0);
                let cards: Vec<Card> = if s == 1 {
                    self.deck.clone()
                } else {
                    let ct = self.current_turn;
                    let d: Vec<Card> = self.deck.iter().copied().filter(|&c| !(self.root_street == 1 && c == ct)).collect();
                    // A stratified subset of rivers is enough for quick looks.
                    let shift = if stride > 1 { ct as usize % stride } else { 0 };
                    d.into_iter().skip(shift).step_by(stride).collect()
                };
                let scale = self.deal_scale(s) / cards.len() as f32;
                for c in cards {
                    self.place(s, c);
                    let m = self.ctx[s + 1].n;
                    let from: Vec<u16> = self.ctx[s + 1].from_prev.clone();
                    let mk = self.arena.top;
                    let mut nr = *reach;
                    for p in 0..self.np {
                        let dst = self.arena.alloc(m);
                        for k in 0..m {
                            *dst.add(k) = *reach[p].add(from[k] as usize);
                        }
                        nr[p] = dst;
                    }
                    let v = self.arena.alloc(m);
                    self.eval(node.first_child as usize, me, &nr, v, mode, stride);
                    for k in 0..m {
                        *out.add(from[k] as usize) += *v.add(k) * scale;
                    }
                    self.arena.top = mk;
                }
            }
            NodeKind::Decision => {
                let ti = node.data as usize;
                let (a, first, who) = (node.num_actions as usize, node.first_child as usize, node.player as usize);
                let kb = self.width[ti];
                let sig = self.arena.alloc(a * n);
                if s == self.root_street {
                    slm(sig, a * n).copy_from_slice(&self.notes[ti].avg);
                } else {
                    let off = self.class[s] * a * kb;
                    expand(&self.notes[ti].avg[off..off + a * kb], slm(sig, a * n), &self.ctx[s].seg[who], a, kb, n);
                }
                let v = self.arena.alloc(n);
                let nr = self.arena.alloc(n);
                let best = mode == Mode::Best && who == me;
                slm(out, n).fill(if best { f32::NEG_INFINITY } else { 0.0 });
                for i in 0..a {
                    let mut r = *reach;
                    if who != me {
                        mul_into(slm(nr, n), sl(reach[who], n), sl(sig.add(i * n), n));
                        r[who] = nr;
                        self.eval(first + i, me, &r, v, mode, stride);
                        for (o, &x) in slm(out, n).iter_mut().zip(sl(v, n)) {
                            *o += x;
                        }
                        continue;
                    }
                    if self.tree.nodes[first + i].action.kind == Kind::Fold {
                        self.give_up(ti, s, me, reach, v);
                    } else {
                        self.eval(first + i, me, &r, v, mode, stride);
                    }
                    let (o, x, sg) = (slm(out, n), sl(v, n), sl(sig.add(i * n), n));
                    for k in 0..n {
                        o[k] = if best { o[k].max(x[k]) } else { o[k] + sg[k] * x[k] };
                    }
                }
            }
        }
        self.arena.top = mark;
    }

    /// Puts a card on the board after street `s` while enumerating.
    fn place(&mut self, s: usize, c: Card) {
        if s == 1 {
            self.current_turn = c;
            self.load_turn(c);
        } else if self.root_street == 1 {
            let t = self.current_turn;
            let to = self.turn_order(t);
            self.load_river(Some((t, to)), c);
        } else {
            self.load_river(None, c);
        }
    }

    fn runouts_from(&self, s: usize) -> Vec<(Option<Card>, Card)> {
        if s == 1 {
            let d = &self.deck;
            (0..d.len()).flat_map(|i| (0..i).map(move |j| (Some(d[i]), d[j]))).collect()
        } else {
            let ct = self.current_turn;
            self.deck
                .iter()
                .copied()
                .filter(|&c| !(self.root_street == 1 && c == ct))
                .map(|c| (None, c))
                .collect()
        }
    }

    /// Counterfactual values and compatible opponent reach at a node, for `me`.
    fn values_at(&mut self, id: usize, me: usize, reach: &[Vec<f32>], mode: Mode, stride: usize) -> (Vec<f32>, Vec<f32>) {
        self.finalize();
        let m = self.hands.len();
        let mut r: Reach = [std::ptr::null(); MAX_PLAYERS];
        for p in 0..self.np {
            r[p] = reach[p].as_ptr();
        }
        self.arena.top = 0;
        let out = self.arena.alloc(m);
        let tot = self.arena.alloc(m);
        unsafe {
            let s = self.root_street;
            self.joint_total(s, me, &r, tot);
            self.eval(id, me, &r, out, mode, stride);
            (sl(out, m).to_vec(), sl(tot, m).to_vec())
        }
    }

    /// Expected chips of every action at a root-street decision, per hand,
    /// relative to folding there. Layout: actions x hands (root order).
    pub fn action_values(&mut self, path: &[usize], stride: usize) -> Vec<f32> {
        let (id, reach) = self.reach_after(path);
        let node = self.tree.nodes[id];
        assert!(node.kind == NodeKind::Decision);
        let me = node.player as usize;
        let put = self.tree.tables[node.data as usize].put as f32;
        let m = self.hands.len();
        let mut out = Vec::with_capacity(node.num_actions as usize * m);
        for i in 0..node.num_actions as usize {
            let c = node.first_child as usize + i;
            if self.tree.nodes[c].action.kind == Kind::Fold {
                out.extend(std::iter::repeat(0.0).take(m));
                continue;
            }
            let (v, t) = self.values_at(c, me, &reach, Mode::Average, stride);
            out.extend(v.iter().zip(&t).map(|(&v, &t)| if t > 1e-12 { v / t + put } else { 0.0 }));
        }
        out
    }

    /// Value of the whole subgame for every hand of a player, in chips.
    pub fn hand_values(&mut self, me: usize) -> Vec<f32> {
        let reach = self.range.clone();
        let (v, t) = self.values_at(0, me, &reach, Mode::Average, 1);
        v.iter().zip(&t).map(|(&v, &t)| if t > 1e-12 { v / t } else { 0.0 }).collect()
    }

    /// Range-weighted value of the subgame for one player.
    fn root_value(&mut self, me: usize, mode: Mode) -> f64 {
        let reach = self.range.clone();
        let (v, t) = self.values_at(0, me, &reach, mode, 1);
        let num: f64 = v.iter().zip(&reach[me]).map(|(&v, &w)| v as f64 * w as f64).sum();
        let den: f64 = t.iter().zip(&reach[me]).map(|(&t, &w)| t as f64 * w as f64).sum();
        num / den
    }

    /// Expected chips per player when everyone follows the average strategy.
    pub fn expected_values(&mut self) -> Vec<f64> {
        (0..self.np).map(|p| self.root_value(p, Mode::Average)).collect()
    }

    /// How much a perfect counter-strategy wins against the average strategy,
    /// averaged over the two seats, in chips. Exact: every runout is enumerated.
    pub fn exploitability(&mut self) -> f64 {
        assert_eq!(self.np, 2);
        let ev = self.expected_values();
        let br: Vec<f64> = (0..2).map(|p| self.root_value(p, Mode::Best)).collect();
        ((br[0] - ev[0]) + (br[1] - ev[1])) / 2.0
    }

    /// Checked-down equity of every hand of `me` given reaches at some node of
    /// the root street: share of the pot won on average if no one folds.
    pub fn equity(&mut self, me: usize, reach: &[Vec<f32>], contenders: u8) -> Vec<f32> {
        self.equity_over(me, reach, contenders, usize::MAX)
    }

    /// The same from at most `most` ways the board can run out.
    pub fn equity_over(&mut self, me: usize, reach: &[Vec<f32>], contenders: u8, most: usize) -> Vec<f32> {
        let m = self.hands.len();
        let mut num = vec![0f64; m];
        let mut den = vec![0f64; m];
        let np = self.np;
        let layer = [crate::tree::Layer { amount: 1.0, eligible: contenders }];
        let cards = self.runout_cards();
        let count = cards.len().min(most);
        for k in 0..count {
            let o = self.cache.get(&cards[k * cards.len() / count]);
            let n = o.idx.len();
            let r: Vec<Vec<f32>> =
                (0..np).map(|p| o.idx.iter().map(|&k| reach[p][k as usize]).collect()).collect();
            let rs: Vec<&[f32]> = r.iter().map(|x| x.as_slice()).collect();
            let mut win = vec![0f32; n];
            let mut all = vec![0f32; n];
            if np == 2 {
                let mut tie = vec![0f32; n];
                win_tie_total(o, rs[1 - me], &mut win, &mut tie, &mut all);
                win.iter_mut().zip(&tie).for_each(|(w, t)| *w += 0.5 * t);
            } else {
                showdown_multiway(o, me, np, &rs, &layer, 0.0, contenders, &mut win);
                showdown_multiway(o, me, np, &rs, &[], -1.0, contenders, &mut all);
            }
            for k in 0..n {
                num[o.idx[k] as usize] += win[k] as f64;
                den[o.idx[k] as usize] += all[k] as f64;
            }
        }
        (0..m).map(|k| if den[k] > 0.0 { (num[k] / den[k]) as f32 } else { 0.0 }).collect()
    }

    /// Checked-down equity of a single hand against several versions of one
    /// opponent's range (for example "the part that calls"). Cards the hand
    /// blocks are left out. Empty ranges give 0.
    pub fn hand_vs(&mut self, h: usize, opp: &[Vec<f32>]) -> Vec<f32> {
        let m = self.hands.len();
        let (a, b) = self.hands[h];
        let clash = |k: usize| {
            let (x, y) = self.hands[k];
            x == a || x == b || y == a || y == b
        };
        let ok: Vec<f32> = (0..m).map(|k| if clash(k) { 0.0 } else { 1.0 }).collect();
        let w: Vec<Vec<f32>> = opp.iter().map(|r| r.iter().zip(&ok).map(|(&x, &o)| x * o).collect()).collect();
        let mut num = vec![0f64; opp.len()];
        let mut den = vec![0f64; opp.len()];
        for e in self.runout_cards() {
            if e.iter().any(|&c| c == a || c == b) {
                continue;
            }
            let o = self.cache.get(&e);
            let Some(pos) = o.idx.iter().position(|&k| k as usize == h) else { continue };
            let g = o.groups.partition_point(|&end| end as usize <= pos);
            let start = if g == 0 { 0 } else { o.groups[g - 1] as usize };
            let end = o.groups[g] as usize;
            for (j, w) in w.iter().enumerate() {
                let part = |r: std::ops::Range<usize>| o.idx[r].iter().map(|&k| w[k as usize]).sum::<f32>();
                let (below, same, above) = (part(0..start), part(start..end), part(end..o.idx.len()));
                num[j] += (below + 0.5 * same) as f64;
                den[j] += (below + same + above) as f64;
            }
        }
        num.iter().zip(&den).map(|(&n, &d)| if d > 1e-12 { (n / d) as f32 } else { 0.0 }).collect()
    }

    /// Every way the board can still run out from the root street, or those met
    /// during the solve if that is good enough.
    fn runout_cards(&self) -> Vec<Vec<Card>> {
        let d = &self.deck;
        if self.rough_equity && self.root_street == 1 {
            let seen: Vec<Vec<Card>> = (0..d.len())
                .flat_map(|i| (0..i).map(move |j| vec![d[i], d[j]]))
                .filter(|e| self.cache.has(e))
                .collect();
            if seen.len() >= 100 {
                return seen;
            }
        }
        match self.root_street {
            1 => (0..d.len()).flat_map(|i| (0..i).map(move |j| vec![d[i], d[j]])).collect(),
            2 => d.iter().map(|&c| vec![c]).collect(),
            _ => vec![vec![]],
        }
    }

    /// Forgets the value estimates gathered so far. Called once the strategies
    /// have settled, so that the estimates describe good play only.
    pub fn reset_values(&mut self) {
        self.notes.iter_mut().for_each(|x| x.forget_values());
        self.marks.clear();
    }

    /// Starts over with everything that follows option `i` of a decision on the
    /// street being solved, because what the option means has changed.
    pub fn restart_after(&mut self, id: usize, i: usize, keep_regret: f32) {
        let node = self.tree.nodes[id];
        let m = self.hands.len();
        let notes = &mut self.notes[node.data as usize];
        if !notes.is_empty() {
            let row = i * m..(i + 1) * m;
            notes.regret[row.clone()].iter_mut().for_each(|x| *x *= keep_regret);
            for x in notes.values.iter_mut().chain(&mut notes.masses).filter(|x| !x.is_empty()) {
                x[row.clone()].fill(0.0);
            }
        }
        self.fade_from(vec![node.first_child as usize + i], keep_regret);
        self.avg_ready = false;
    }

    pub fn hand_index(&self, combo: usize) -> Option<usize> {
        let k = self.index_of[combo];
        (k != u16::MAX).then_some(k as usize)
    }

    pub fn dead_mask(&self) -> u64 {
        self.board.iter().fold(0, |m, &c| m | card_bit(c))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_card_comes_as_often_as_any_other() {
        let deck: Vec<Card> = (3..52).collect();
        let n = deck.len();
        let (mut deals, mut rng) = (Deals::default(), Rng::new(5));
        let rounds: Vec<(Card, Card, usize)> = (0..n * (n - 1))
            .map(|_| {
                let (turn, river) = deals.next(&deck, &mut rng);
                (turn, river, deals.half)
            })
            .collect();
        let sorted = |mut cards: Vec<Card>| {
            cards.sort_unstable();
            cards
        };
        for pass in rounds.chunks(n) {
            assert_eq!(sorted(pass.iter().map(|x| x.0).collect()), deck);
            assert_eq!(sorted(pass.iter().map(|x| x.1).collect()), deck);
        }
        for two in rounds.chunks(2 * n) {
            for half in 0..2 {
                assert_eq!(sorted(two.iter().filter(|x| x.2 == half).map(|x| x.0).collect()), deck);
            }
        }
        let runouts: std::collections::HashSet<_> = rounds.iter().map(|x| (x.0, x.1)).collect();
        assert!(runouts.len() == rounds.len() && runouts.iter().all(|(turn, river)| turn != river));
    }
}
