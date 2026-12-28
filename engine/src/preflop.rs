//! Preflop solver for 2 to 8 players over the 169 starting-hand classes.
//!
//! The whole preflop betting game is solved with CFR+. When betting closes and
//! players go to the flop, the value of the pot is split by exact all-in equity
//! plus a *realisation* term: how much more or less than its equity a hand is
//! worth given position, initiative and stack depth. Those terms are measured
//! with our own postflop solver (`bin/calibrate.rs`), so the charts rest on
//! solved postflop play rather than on rules of thumb.
//!
//! The same code runs in two places: offline for the charts, and live in the
//! browser for lines the charts do not contain (limps, odd raise sizes, uneven
//! stacks), starting from whatever has happened so far.

use crate::equity169::{mat_vec, multiway_share, tables, N};
use crate::tree::{side_pots, Action, Betting, Kind, Layer, MAX_PLAYERS};

/// Bet-sizing rules. Amounts are in big blinds, multiples refer to the bet faced.
#[derive(Clone, Debug)]
pub struct PreflopSizes {
    pub open: f32,
    /// Opening size from the small blind when three or more are dealt in.
    pub open_sb: f32,
    /// Added to an opening raise for every limper.
    pub per_limper: f32,
    pub three_bet_ip: f32,
    pub three_bet_oop: f32,
    /// Added, in units of the raise faced, for every caller in between.
    pub per_caller: f32,
    pub four_bet_ip: f32,
    pub four_bet_oop: f32,
    pub five_bet: f32,
    /// A raise that commits this share of the stack is made all-in.
    pub commit: f32,
    /// Offer a direct all-in when the stack is at most this many big blinds,
    /// by number of raises already in.
    pub jam_depth: [f32; 4],
    /// Who may enter the pot by just calling the big blind.
    pub limp: Limp,
    /// Calls allowed after the n-th raise (the tree would explode otherwise).
    pub max_callers: [usize; 5],
    /// The same if that raise was all-in or a call puts the player all-in. There
    /// is no raising any more then, so whoever may not call has to fold aces.
    pub all_in_callers: [usize; 5],
    /// Seats (as bits) that may call again if they have called before, however
    /// many have done so since the last raise. Charts do without, their trees
    /// are large enough.
    pub stay: u8,
    /// A raise that somebody asks for takes the place of one from the menu if
    /// the two differ by less than this factor.
    pub alike: f32,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Limp {
    Never,
    SmallBlind,
    Anyone,
}

impl PreflopSizes {
    /// For experiments: changes named sizes, as in `limp=0 open=2.5 three_bet_oop=4.4`.
    pub fn with(mut self, changes: &str) -> PreflopSizes {
        for part in changes.split_whitespace() {
            let (name, value) = part.split_once('=').expect("name=value");
            let x: f32 = value.parse().expect("a number");
            match name {
                "limp" => self.limp = [Limp::Never, Limp::SmallBlind, Limp::Anyone][x as usize],
                "open" => self.open = x,
                "open_sb" => self.open_sb = x,
                "three_bet_ip" => self.three_bet_ip = x,
                "three_bet_oop" => self.three_bet_oop = x,
                "four_bet_ip" => self.four_bet_ip = x,
                "four_bet_oop" => self.four_bet_oop = x,
                "five_bet" => self.five_bet = x,
                _ => panic!("unknown size {name}"),
            }
        }
        self
    }
}

impl Default for PreflopSizes {
    fn default() -> Self {
        PreflopSizes {
            open: 2.5,
            open_sb: 3.0,
            per_limper: 1.0,
            three_bet_ip: 3.0,
            three_bet_oop: 4.4,
            per_caller: 1.0,
            four_bet_ip: 2.2,
            four_bet_oop: 2.6,
            five_bet: 2.2,
            commit: 0.36,
            jam_depth: [12.0, 26.0, 60.0, 1000.0],
            limp: Limp::SmallBlind,
            max_callers: [7, 3, 1, 0, 0],
            all_in_callers: [7; 5],
            stay: 0,
            alike: 1.25,
        }
    }
}

/// History the bet-sizing rules depend on.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Line {
    /// Raises so far (the big blind does not count).
    pub raises: u8,
    /// Calls since the last raise (limps, before any raise).
    pub callers: u8,
    /// Seat that raised last.
    pub raiser: Option<u8>,
    /// Everybody who has raised, as bits.
    pub raised: u8,
    /// Somebody limped before the first raise.
    pub limped: bool,
    /// Seats of the blinds (they are not the first two when a live solve leaves
    /// out players who have folded). 255 = not part of the solve.
    pub sb: u8,
    pub bb: u8,
}

impl Line {
    pub fn after(mut self, seat: usize, a: Action, prev_bet: i32) -> Line {
        match a.kind {
            Kind::Bet | Kind::Raise if a.to > prev_bet => {
                self.limped |= self.raises == 0 && self.callers > 0;
                self.raises += 1;
                self.callers = 0;
                self.raiser = Some(seat as u8);
                self.raised |= 1 << seat;
            }
            Kind::Call => self.callers += 1,
            _ => {}
        }
        self
    }
}

/// Every how many passes the solver also visits lines that nobody takes.
const EXPLORE: u32 = 4;

/// Seat of a player as far as it matters for the kind of pot.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Place {
    Sb,
    #[default]
    Bb,
    /// Two or more seats before the button.
    Early,
    Co,
    Btn,
}

impl Place {
    /// Seats in postflop order at a table of `n`.
    pub fn of(seat: usize, n: usize) -> Place {
        match (n, seat) {
            (2, 1) => Place::Btn,
            (2, _) | (_, 1) => Place::Bb,
            (_, 0) => Place::Sb,
            _ if seat + 1 == n => Place::Btn,
            _ if seat + 2 == n => Place::Co,
            _ => Place::Early,
        }
    }
}

/// Kinds of pots whose value was measured separately.
pub const POTS: usize = 14;

/// Least share of a pot that goes on after the flop for a hand that wins
/// `equity` of it at showdown. Realisation terms are measured for hands that
/// balanced play brings to the flop. For others, against narrow ranges or with
/// more than two players, they can take away nearly everything. On solved flops
/// at least six out of seven of the hands that fell below this got more. A higher
/// share would be too much for weak offsuit aces, which really get only half of
/// their equity out of position. And whoever never folds again loses no more than
/// what is behind (`ratio` pots).
pub fn least_share(equity: f32, in_position: bool, ratio: f32) -> f32 {
    let part = if in_position { 0.75 } else { 0.5 };
    (part * equity).max(equity - (1.0 - equity) * ratio)
}

struct CrowdTerms {
    kept: f32,
    low_pair_bonus: f32,
}

const THREE_PLAYERS: CrowdTerms = CrowdTerms { kept: 0.7, low_pair_bonus: 0.03 };
const FOUR_OR_MORE: CrowdTerms = CrowdTerms { kept: 0.45, low_pair_bonus: 0.08 };

pub fn term_in_crowd(alone: f32, class: usize, players: usize, ratio: f32) -> f32 {
    if players < 3 {
        return alone;
    }
    let terms = if players == 3 { THREE_PLAYERS } else { FOUR_OR_MORE };
    let (rank, other) = (class / 13, class % 13);
    let lowness = if rank == other { (rank as f32 / 4.0 - 0.75).clamp(0.0, 1.0) } else { 0.0 };
    let depth = (ratio / 8.0).min(1.0);
    terms.kept * alone + terms.low_pair_bonus * lowness * depth
}

const fn burden_in_crowd() -> [f32; N] {
    let mut out = [0.3; N];
    let mut h = 0;
    while h < N {
        let (a, b) = (h / 13, h % 13);
        let is_middle_pair = a == b && a > 2 && a < 6;
        let is_broadway_without_ace = a != b && a > 0 && b > 0 && a < 5 && b < 5;
        if is_middle_pair || is_broadway_without_ace {
            out[h] = 1.0;
        }
        h += 1;
    }
    out
}

static BURDEN_IN_CROWD: [f32; N] = burden_in_crowd();
const EVERYBODY_PAYS: f32 = 0.05;

/// Taken from all hands alike, the bonus of a range of aces would make every other
/// hand too expensive to raise with, which leaves only aces in the range.
pub fn burden(term: f32, average: f32, class: usize, players: usize, shift: f32) -> f32 {
    let promised = |x: f32| if shift < 0.0 { x.max(0.0) } else { (-x).max(0.0) };
    let of_all = EVERYBODY_PAYS + promised(term) * promised(average);
    of_all * if players > 2 { BURDEN_IN_CROWD[class] } else { 1.0 }
}

#[derive(Clone, Copy)]
struct Norm {
    shift: f32,
    average: [f32; MAX_PLAYERS],
}

const NOT_YET: Norm = Norm { shift: f32::NAN, average: [0.0; MAX_PLAYERS] };

struct Shares {
    share: V,
    term: V,
    least: V,
}

/// Which kind of pot two players are in: who sits where, who raised last and how
/// often. `by_ip`: the last raise came from the player in position.
pub fn pot_kind(line: &Line, oop: Place, ip: Place, by_ip: bool) -> usize {
    match (line.raises, by_ip) {
        (0, _) => 0,
        // Raises over a limper.
        (1, true) if line.limped => 1,
        (1, false) if line.limped => 2,
        // Opener in position against a blind.
        (1, true) => match ip {
            Place::Early => 3,
            Place::Co => 4,
            _ => 5,
        },
        (1, false) if oop == Place::Sb => 6,
        // Opener out of position against a caller behind.
        (1, false) => 7,
        // A blind has re-raised the opener.
        (2, false) if ip == Place::Early => 8,
        (2, false) => 9,
        (2, true) if oop != Place::Sb => 10,
        (2, true) => 11,
        (_, true) => 12,
        (_, false) => 13,
    }
}

/// Share of the pot gained (or lost) relative to raw equity, per hand class,
/// measured with the postflop solver at several stack depths.
#[derive(Clone, Default)]
pub struct Realization {
    pub sets: Vec<RealSet>,
}

/// Tables measured at one stack depth.
#[derive(Clone)]
pub struct RealSet {
    pub depth_bb: f32,
    /// Measured heads-up, where ranges are much wider.
    pub heads_up: bool,
    /// Stack-to-pot ratio on the flop per kind of pot; 0 = nobody has chips left.
    pub spr: [f32; POTS],
    /// Kind of pot x 2 + (1 if in position).
    pub delta: Vec<[f32; N]>,
}

impl RealSet {
    pub fn zero(depth_bb: f32, heads_up: bool) -> RealSet {
        RealSet { depth_bb, heads_up, spr: [0.0; POTS], delta: vec![[0.0; N]; 2 * POTS] }
    }
}

/// Bytes per stored set: depth, table size, ratios, then the tables.
const SET_BYTES: usize = (2 + POTS) * 4 + 2 * POTS * N * 2;

impl Realization {
    /// Plain equity: every hand realises exactly its share.
    pub fn zero() -> Self {
        Realization { sets: vec![] }
    }

    pub fn embedded() -> &'static Realization {
        use std::sync::OnceLock;
        static R: OnceLock<Realization> = OnceLock::new();
        R.get_or_init(|| Realization::from_bytes(include_bytes!("../data/realize.bin")))
    }

    pub fn from_bytes(raw: &[u8]) -> Realization {
        let f = |b: &[u8], i: usize| f32::from_le_bytes([b[4 * i], b[4 * i + 1], b[4 * i + 2], b[4 * i + 3]]);
        let sets = raw
            .chunks_exact(SET_BYTES)
            .map(|c| {
                let mut s = RealSet::zero(f(c, 0), f(c, 1) == 2.0);
                for k in 0..POTS {
                    s.spr[k] = f(c, 2 + k);
                }
                for (k, x) in c[(2 + POTS) * 4..].chunks_exact(2).enumerate() {
                    s.delta[k / N][k % N] = i16::from_le_bytes([x[0], x[1]]) as f32 / 8192.0;
                }
                s
            })
            .collect();
        Realization { sets }
    }

    pub fn to_bytes(&self) -> Vec<u8> {
        let mut out = vec![];
        for s in &self.sets {
            out.extend(s.depth_bb.to_le_bytes());
            out.extend(if s.heads_up { 2f32 } else { 6.0 }.to_le_bytes());
            out.extend(s.spr.iter().flat_map(|x| x.to_le_bytes()));
            out.extend(s.delta.iter().flatten().flat_map(|x| ((x.clamp(-3.9, 3.9) * 8192.0).round() as i16).to_le_bytes()));
        }
        out
    }

    /// Replaces or adds the tables for one depth, keeping the sets sorted.
    pub fn insert(&mut self, set: RealSet) {
        self.sets.retain(|s| s.heads_up != set.heads_up || (s.depth_bb - set.depth_bb).abs() > 0.5);
        self.sets.push(set);
        self.sets.sort_by(|a, b| a.depth_bb.total_cmp(&b.depth_bb));
    }

    /// Which tables to use for a kind of pot with this much money behind: two
    /// sets and the weight of each.
    pub fn blend(&self, heads_up: bool, kind: usize, spr: f32) -> [(u8, f32); 2] {
        // At shallow depths some pots are always all-in before the flop. Those
        // sets have nothing to say about them (ratio 0) and are left out.
        let of = |hu: bool| -> Vec<(u8, f32)> {
            let sets = self.sets.iter().enumerate().filter(|(_, s)| s.heads_up == hu);
            sets.map(|(k, s)| (k as u8, s.spr[kind])).filter(|x| x.1 > 0.05).collect()
        };
        let mut s = of(heads_up);
        if s.is_empty() {
            s = of(!heads_up);
        }
        if s.is_empty() || spr <= 0.01 {
            return [(0, 0.0); 2];
        }
        let last = s[s.len() - 1];
        if spr >= last.1 {
            return [(last.0, 1.0), (0, 0.0)];
        }
        if spr <= s[0].1 {
            // Shallower than anything measured: fade out towards an all-in.
            return [(s[0].0, (spr / s[0].1).powf(0.6)), (0, 0.0)];
        }
        let k = (0..s.len() - 1).find(|&k| spr < s[k + 1].1).unwrap();
        let (a, b) = (s[k].1.ln(), s[k + 1].1.ln());
        let w = (spr.ln() - a) / (b - a);
        [(s[k].0, 1.0 - w), (s[k + 1].0, w)]
    }
}

#[derive(Clone, Debug)]
pub struct PNode {
    pub kind: PKind,
    pub player: u8,
    pub num_actions: u8,
    pub first_child: u32,
    pub data: u32,
    pub action: Action,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PKind {
    Decision,
    /// Everyone else folded.
    Win,
    /// Two or more players see a flop or are all-in.
    Leaf,
}

#[derive(Clone, Debug)]
pub struct PTable {
    pub player: u8,
    pub num_actions: u8,
    /// Chips the player has in the pot from this game before acting.
    pub put: f32,
    pub pot: f32,
    pub to_call: f32,
    pub offset: usize,
}

#[derive(Clone, Debug)]
struct Leaf {
    live: u8,
    pot: f32,
    put: [f32; MAX_PLAYERS],
    layers: Vec<Layer>,
    /// Per live player: row in the realisation tables, sets and their weights.
    row: [u8; MAX_PLAYERS],
    blend: [[(u8, f32); 2]; MAX_PLAYERS],
    /// Who can still bet after the flop, as bits, and what is behind, in pots.
    /// Nobody if fewer than two have chips left.
    playing: u8,
    ratio: f32,
    /// What everybody wins on top of their share because they know how the others
    /// play, in pots. Empty if nobody does.
    edge: Vec<V>,
}

/// A preflop situation to solve from. Seats are in postflop order: small blind,
/// big blind, then around to the button (heads-up: big blind, button).
#[derive(Clone)]
pub struct Spot {
    pub betting: Betting,
    pub line: Line,
    /// Chips of players who already folded.
    pub dead: Vec<i32>,
    /// Class weights (share of each class still held), per player.
    pub ranges: Vec<[f32; N]>,
    pub chip: i32,
    /// Where everybody sits, and whether only two were dealt in.
    pub places: Vec<Place>,
    pub heads_up: bool,
}

impl Spot {
    /// Start of a hand: blinds posted, everyone holds any two cards.
    pub fn new_hand(stacks: &[i32], small_blind: i32, big_blind: i32, chip: i32) -> Spot {
        let n = stacks.len();
        let mut st = [0; MAX_PLAYERS];
        st[..n].copy_from_slice(stacks);
        let mut commit = [0; MAX_PLAYERS];
        let (sb, bb) = if n == 2 { (1, 0) } else { (0, 1) };
        commit[sb] = small_blind.min(st[sb]);
        commit[bb] = big_blind.min(st[bb]);
        let first = if n == 2 { 1 } else { 2 % n };
        let mut betting = Betting {
            n,
            street: 0,
            stacks: st,
            commit,
            earlier: [0; MAX_PLAYERS],
            folded: 0,
            acted: 0,
            ever: 0,
            bet: big_blind,
            last_raise: big_blind,
            raises: 0,
            next: None,
            big_blind,
            left_out: 0,
        };
        betting.set_first(first);
        let line = Line { sb: sb as u8, bb: bb as u8, ..Line::default() };
        let places = (0..n).map(|i| Place::of(i, n)).collect();
        Spot { betting, line, dead: vec![], ranges: vec![[1.0; N]; n], chip, places, heads_up: n == 2 }
    }
}

#[derive(Clone)]
pub struct Doubt {
    pub player: usize,
    pub ahead: Option<(usize, f32)>,
    pub players_to_answer: usize,
    pub held: V,
    pub best_other: V,
    pub already_in: f32,
    pub habit: V,
    pub careless: f32,
    pub often: V,
    pub worth: V,
}

impl Doubt {
    pub fn holds(&self) -> V {
        std::array::from_fn(|h| self.held[h] * self.often[h])
    }

    fn learn(&mut self, won: &V, step: f32) {
        self.worth.iter_mut().zip(won).for_each(|(x, w)| *x += step * (w + self.already_in - *x));
        let lost: V = std::array::from_fn(|h| (self.best_other[h] - self.worth[h]) / self.careless - self.habit[h].ln());
        let least = (0..N).filter(|&h| self.held[h] > 1e-6).map(|h| lost[h]).fold(f32::INFINITY, f32::min).max(0.0);
        self.often.iter_mut().zip(&lost).for_each(|(x, l)| *x += step * ((least - l).min(0.0).exp() - *x));
    }
}

pub struct PreflopSolver {
    pub n: usize,
    pub nodes: Vec<PNode>,
    pub tables: Vec<PTable>,
    leaves: Vec<Leaf>,
    regret: Vec<f32>,
    strat: Vec<f32>,
    /// Per leaf: what everybody's share is corrected by to make them sum to 1, and
    /// in which pass that was worked out.
    norm: Vec<Norm>,
    norm_at: Vec<u32>,
    /// Those stay as they are (see `settle_shares`).
    is_settled: bool,
    pub ranges: Vec<[f32; N]>,
    pub iterations: u32,
    /// Habits of modelled players, per table (see `solver::Model`): how likely
    /// they are assumed to follow them, and the strategy (one row per action).
    models: Vec<Option<(f32, Vec<V>)>>,
    /// Filled by `compute_values`.
    values: Vec<f32>,
    /// Raises made before the root.
    pub root_raises: u8,
    /// Players still in the hand at the root: only they need solving.
    live: u8,
    real: Realization,
    big_blind: i32,
    /// No hand gets less than its `least_share` of a pot. Off for charts, which
    /// were solved without.
    pub floors: bool,
    pub doubt: Option<Doubt>,
}

type V = [f32; N];

struct B<'a> {
    sizes: &'a PreflopSizes,
    chip: i32,
    dead: &'a [i32],
    places: &'a [Place],
    heads_up: bool,
    s: PreflopSolver,
    max_nodes: usize,
}

/// Legal actions the preflop menu offers.
pub fn menu(b: &Betting, line: Line, sizes: &PreflopSizes, i: usize, chip: i32) -> Vec<Action> {
    let bb = b.big_blind as f32;
    let to_call = b.to_call(i);
    let mut out = vec![];
    let r = line.raises as usize;
    if to_call == 0 {
        out.push(Action::new(Kind::Check, b.commit[i]));
    } else {
        out.push(Action::new(Kind::Fold, b.commit[i]));
        let small_blind = i as u8 == line.sb;
        let may_call = match r {
            0 => {
                line.callers > 0
                    || sizes.limp == Limp::Anyone
                    || (sizes.limp == Limp::SmallBlind && small_blind)
            }
            // Whoever has raised before may always see the next raise, or their
            // best hands would be forced to fold behind a caller.
            _ => {
                let all_in = b.call_to(i) >= b.max_to(i) || line.raiser.is_some_and(|x| b.behind(x as usize) == 0);
                let most = if all_in { sizes.all_in_callers } else { sizes.max_callers };
                (line.callers as usize) < most[r.min(4)] || (line.raised | b.ever & sizes.stay) & (1 << i) != 0
            }
        };
        if may_call {
            out.push(Action::new(Kind::Call, b.call_to(i)));
        }
    }
    if !b.can_raise(i) {
        return out;
    }
    let max_to = b.max_to(i);
    let ip = line.raiser.map(|x| i > x as usize).unwrap_or(false);
    let bet = b.bet as f32;
    let callers = line.callers as f32;
    let to = match r {
        0 => {
            // Heads-up the small blind has the button.
            let blind_battle = i as u8 == line.sb && line.sb < line.bb;
            let out_of_position = (i as u8 == line.sb || i as u8 == line.bb) && line.callers > 0 && b.n > 2;
            let base = if blind_battle && line.callers == 0 { sizes.open_sb } else { sizes.open };
            (base + callers * sizes.per_limper + if out_of_position { 1.0 } else { 0.0 }) * bb
        }
        1 => bet * (if ip { sizes.three_bet_ip } else { sizes.three_bet_oop }) + callers * sizes.per_caller * bet,
        2 => bet * (if ip { sizes.four_bet_ip } else { sizes.four_bet_oop }) + callers * 0.8 * bet,
        _ => bet * sizes.five_bet,
    };
    let to = crate::tree::round_to_chip(to, chip).max(b.min_raise_to(i)).min(max_to);
    let jam = to as f32 >= sizes.commit * max_to as f32;
    let depth = max_to as f32 / bb;
    if jam {
        // With a short stack the small raise is still worth offering.
        if r == 0 && to < max_to && depth > 6.0 {
            out.push(Action::new(Kind::Raise, to));
        }
        out.push(Action::new(Kind::Raise, max_to));
    } else {
        out.push(Action::new(Kind::Raise, to));
        if depth <= sizes.jam_depth[r.min(3)] && r < 3 {
            out.push(Action::new(Kind::Raise, max_to));
        }
    }
    out.dedup();
    out
}

impl<'a> B<'a> {
    fn push(&mut self, k: usize) -> usize {
        let first = self.s.nodes.len();
        for _ in 0..k {
            self.s.nodes.push(PNode {
                kind: PKind::Win,
                player: 0,
                num_actions: 0,
                first_child: 0,
                data: 0,
                action: Action::new(Kind::Check, 0),
            });
        }
        first
    }

    fn leaf(&mut self, b: &Betting, line: Line) -> u32 {
        let n = b.n;
        let mut put: Vec<i32> = (0..n).map(|i| b.put_since_root(i)).collect();
        let live = (0..n).filter(|&i| b.is_live(i)).fold(0u8, |m, i| m | 1 << i);
        let top = (0..n).max_by_key(|&i| put[i]).unwrap();
        let second =
            (0..n).filter(|&i| i != top).map(|i| put[i]).chain(self.dead.iter().copied()).max().unwrap_or(0);
        put[top] = put[top].min(second.max(0));
        let pot = put.iter().sum::<i32>() + self.dead.iter().sum::<i32>();
        let layers = side_pots(&put, live, self.dead);
        let mut p = [0f32; MAX_PLAYERS];
        for i in 0..n {
            p[i] = put[i] as f32;
        }
        let playing: Vec<usize> = (0..n).filter(|&i| b.is_live(i) && b.behind(i) > 0).collect();
        let mut row = [0u8; MAX_PLAYERS];
        let mut blend = [[(0u8, 0.0f32); 2]; MAX_PLAYERS];
        let (mut bits, mut ratio) = (0u8, 0f32);
        if playing.len() > 1 {
            let mut deep: Vec<i32> = playing.iter().map(|&i| b.behind(i)).collect();
            deep.sort_unstable();
            let spr = deep[deep.len() - 2] as f32 / pot.max(1) as f32;
            (bits, ratio) = (playing.iter().fold(0, |m, &i| m | 1 << i), spr);
            // Everybody is seen against whoever raised last, and that player
            // against the opponent who acts last. Limped pots have no raiser.
            let last = *playing.last().unwrap();
            let lead = line.raiser.map(|r| r as usize).filter(|r| playing.contains(r)).unwrap_or(last);
            for &i in &playing {
                let other = if i != lead { lead } else { *playing.iter().rev().find(|&&j| j != i).unwrap() };
                let (oop, ip) = (i.min(other), i.max(other));
                let kind = pot_kind(&line, self.places[oop], self.places[ip], lead == ip);
                row[i] = (2 * kind + (i == ip) as usize) as u8;
                blend[i] = self.s.real.blend(self.heads_up, kind, spr);
            }
        }
        self.s.leaves.push(Leaf { live, pot: pot as f32, put: p, layers, row, blend, playing: bits, ratio, edge: vec![] });
        self.s.leaves.len() as u32 - 1
    }

    fn build(&mut self, id: usize, b: Betting, line: Line, path: Option<&[Action]>) {
        if b.live_count() == 1 {
            self.s.nodes[id].kind = PKind::Win;
            self.s.nodes[id].data = self.leaf(&b, line);
            return;
        }
        let Some(i) = b.next else {
            self.s.nodes[id].kind = PKind::Leaf;
            self.s.nodes[id].data = self.leaf(&b, line);
            return;
        };
        let mut acts = menu(&b, line, self.sizes, i, self.chip);
        if let Some(Some(&t)) = path.map(|p| p.first()) {
            if !acts.contains(&t) {
                // Replace the closest raise so the menu does not grow. An all-in
                // stays: a raise just below it can still be raised.
                let near = acts.iter().position(|a| a.kind == t.kind && t.kind == Kind::Raise && a.to != b.max_to(i) && {
                    let q = a.to as f32 / t.to as f32;
                    q * self.sizes.alike > 1.0 && q < self.sizes.alike
                });
                match near {
                    Some(k) => acts[k] = t,
                    None => acts.push(t),
                }
                acts.sort_by_key(|a| (a.kind as u8, a.to));
            }
        }
        if self.s.nodes.len() > self.max_nodes {
            // Out of budget: only fold, call or the biggest raise.
            let last = *acts.last().unwrap();
            acts.retain(|a| !a.kind.aggressive() || *a == last);
        }
        let first = self.push(acts.len());
        let offset = self.s.regret.len();
        self.s.regret.resize(offset + acts.len() * N, 0.0);
        self.s.tables.push(PTable {
            player: i as u8,
            num_actions: acts.len() as u8,
            put: b.put_since_root(i) as f32,
            pot: ((0..b.n).map(|k| b.put_since_root(k)).sum::<i32>() + self.dead.iter().sum::<i32>()) as f32,
            to_call: b.to_call(i) as f32,
            offset,
        });
        let t = self.s.tables.len() as u32 - 1;
        let nd = &mut self.s.nodes[id];
        nd.kind = PKind::Decision;
        nd.player = i as u8;
        nd.num_actions = acts.len() as u8;
        nd.first_child = first as u32;
        nd.data = t;
        for (k, &a) in acts.iter().enumerate() {
            self.s.nodes[first + k].action = a;
            let mut nb = b.clone();
            nb.apply(i, a);
            let sub = match path {
                Some(p) if p.first() == Some(&a) => Some(&p[1..]),
                _ => None,
            };
            self.build(first + k, nb, line.after(i, a, b.bet), sub);
        }
    }
}

impl PreflopSolver {
    /// Number of nodes a solver for this spot would have, counting no further
    /// than `limit`.
    pub fn size(spot: &Spot, sizes: &PreflopSizes, limit: usize) -> usize {
        fn go(b: &Betting, line: Line, z: &PreflopSizes, chip: i32, count: &mut usize, limit: usize) {
            *count += 1;
            if *count > limit || b.live_count() == 1 {
                return;
            }
            let Some(i) = b.next else { return };
            for a in menu(b, line, z, i, chip) {
                let mut nb = b.clone();
                nb.apply(i, a);
                go(&nb, line.after(i, a, b.bet), z, chip, count, limit);
            }
        }
        let mut count = 0;
        go(&spot.betting, spot.line, sizes, spot.chip, &mut count, limit);
        count
    }

    pub fn new(spot: &Spot, sizes: &PreflopSizes, real: &Realization, path: &[Action], max_nodes: usize) -> PreflopSolver {
        let n = spot.betting.n;
        let s = PreflopSolver {
            n,
            nodes: vec![],
            tables: vec![],
            leaves: vec![],
            regret: vec![],
            strat: vec![],
            norm: vec![],
            norm_at: vec![],
            is_settled: false,
            ranges: spot.ranges.clone(),
            iterations: 0,
            models: vec![],
            values: vec![],
            root_raises: spot.line.raises,
            live: (0..n).filter(|&i| spot.betting.is_live(i)).fold(0, |m, i| m | 1 << i),
            real: real.clone(),
            big_blind: spot.betting.big_blind,
            floors: false,
            doubt: None,
        };
        let mut b = B { sizes, chip: spot.chip, dead: &spot.dead, places: &spot.places, heads_up: spot.heads_up, s, max_nodes };
        b.push(1);
        b.build(0, spot.betting.clone(), spot.line, Some(path));
        let mut s = b.s;
        s.strat = vec![0.0; s.regret.len()];
        s.models = vec![None; s.tables.len()];
        s.norm = vec![NOT_YET; s.leaves.len()];
        s.norm_at = vec![0; s.leaves.len()];
        s
    }

    fn strategy_of(&self, t: &PTable, avg: bool) -> Vec<V> {
        let a = t.num_actions as usize;
        let src = if avg { &self.strat } else { &self.regret };
        let mut sig = vec![[0f32; N]; a];
        let mut sum = [0f32; N];
        for i in 0..a {
            let r = &src[t.offset + i * N..t.offset + (i + 1) * N];
            for h in 0..N {
                let p = r[h].max(0.0);
                sig[i][h] = p;
                sum[h] += p;
            }
        }
        for h in 0..N {
            if sum[h] > 1e-20 {
                let q = 1.0 / sum[h];
                for s in sig.iter_mut() {
                    s[h] *= q;
                }
            } else {
                for s in sig.iter_mut() {
                    s[h] = 1.0 / a as f32;
                }
            }
        }
        if avg && sum.iter().any(|&x| x <= 1e-20) {
            // Hands that never get here: fall back to the current strategy.
            let cur = self.strategy_of(t, false);
            for h in 0..N {
                if sum[h] <= 1e-20 {
                    for i in 0..a {
                        sig[i][h] = cur[i][h];
                    }
                }
            }
        }
        sig
    }

    pub fn run(&mut self, iterations: u32) {
        let tb = tables();
        for _ in 0..iterations {
            self.iterations += 1;
            let mut reach = [[0f32; N]; MAX_PLAYERS];
            let mut tot = [[0f32; N]; MAX_PLAYERS];
            for p in 0..self.n {
                reach[p] = self.ranges[p];
                mat_vec(&tb.deal_cols, &reach[p], &mut tot[p]);
            }
            for me in 0..self.n {
                if self.live & (1 << me) != 0 {
                    let won = self.walk(0, me, &mut reach, &mut tot, Mode::Train);
                    if self.doubt.as_ref().is_some_and(|d| d.player == me && d.ahead.is_none()) {
                        self.learn(me, &won, &tot);
                    }
                }
            }
        }
    }

    fn all_fold(&self, mut id: usize, me: usize) -> Option<(V, f32, usize)> {
        let tb = tables();
        let (mut folds, mut players) = ([1f32; N], 0);
        while self.nodes[id].kind == PKind::Decision && self.nodes[id].player as usize != me {
            let nd = &self.nodes[id];
            let i = (0..nd.num_actions as usize).find(|&i| self.nodes[nd.first_child as usize + i].action.kind == Kind::Fold)?;
            let play = &self.strategy_of(&self.tables[nd.data as usize], false)[i];
            let held = &self.ranges[nd.player as usize];
            let gives_up: V = std::array::from_fn(|h| held[h] * play[h]);
            let (mut all, mut some) = ([0f32; N], [0f32; N]);
            mat_vec(&tb.deal_cols, held, &mut all);
            mat_vec(&tb.deal_cols, &gives_up, &mut some);
            folds.iter_mut().zip(some.iter().zip(&all)).for_each(|(x, (some, all))| *x *= some / all.max(1e-12));
            players += 1;
            id = nd.first_child as usize + i;
        }
        let leaf = (self.nodes[id].kind == PKind::Win && players > 0).then(|| &self.leaves[self.nodes[id].data as usize])?;
        Some((folds, leaf.pot - leaf.put[me], players))
    }

    fn learn(&mut self, me: usize, won: &V, tot: &[V; MAX_PLAYERS]) {
        let visits = self.others(me, tot, 1.0);
        let Some((asked, start)) = self.doubt.as_ref().map(|d| (d.players_to_answer, d.ahead.map_or(0, |(i, _)| self.nodes[0].first_child as usize + i))) else { return };
        let mut won: V = std::array::from_fn(|h| won[h] / visits[h].max(1e-12));
        if let Some((folds, prize, here)) = self.all_fold(start, me) {
            let more = asked as f32 / here as f32;
            for h in 0..N {
                let (few, all) = (folds[h].min(0.9999), folds[h].min(0.9999).powf(more));
                won[h] = all * prize + (1.0 - all) / (1.0 - few) * (won[h] - few * prize);
            }
        }
        let step = 1.0 / (self.iterations + 1) as f32;
        let Some(d) = self.doubt.as_mut() else { return };
        d.learn(&won, step);
        match (d.ahead, &mut self.models[self.nodes[0].data as usize]) {
            (None, _) => self.ranges[me] = d.holds(),
            (Some((option, share)), Some((_, model))) => {
                for h in 0..N {
                    let (was, is) = (model[option][h], share * d.often[h]);
                    model.iter_mut().for_each(|x| x[h] *= (1.0 - is) / (1.0 - was));
                    model[option][h] = is;
                }
            }
            _ => {}
        }
    }

    fn walk(&mut self, id: usize, me: usize, reach: &mut [V; MAX_PLAYERS], tot: &mut [V; MAX_PLAYERS], mode: Mode) -> V {
        let (kind, data, first, a, who) = {
            let nd = &self.nodes[id];
            (nd.kind, nd.data as usize, nd.first_child as usize, nd.num_actions as usize, nd.player as usize)
        };
        match kind {
            PKind::Win => {
                let l = &self.leaves[data];
                let u = if l.live & (1 << me) != 0 { l.pot - l.put[me] } else { -l.put[me] };
                self.others(me, tot, u)
            }
            PKind::Leaf => self.leaf_value(data, me, reach, tot),
            PKind::Decision => {
                let t = self.tables[data].clone();
                // The average already contains the habits of modelled players.
                let mut sig = self.strategy_of(&t, mode != Mode::Train);
                if mode == Mode::Train && self.iterations % EXPLORE == 0 {
                    // A little exploration that fades out. Without it a line
                    // that everybody avoids is never revisited, and wild early
                    // answers to it scare everybody away for good. Not on every
                    // pass: passes without it skip most of the tree.
                    let e = 0.01 * (10.0 / self.iterations as f32).min(1.0);
                    for row in sig.iter_mut() {
                        row.iter_mut().for_each(|x| *x = (1.0 - e) * *x + e / a as f32);
                    }
                }
                let mixed: Option<Vec<V>> = match (&self.models[data], mode) {
                    (Some((c, m)), Mode::Train) => Some(
                        (0..a)
                            .map(|i| {
                                let mut x = [0f32; N];
                                for h in 0..N {
                                    x[h] = c * m[i][h] + (1.0 - c) * sig[i][h];
                                }
                                x
                            })
                            .collect(),
                    ),
                    _ => None,
                };
                let used = mixed.as_ref().unwrap_or(&sig);
                if who != me {
                    let tb = tables();
                    let (keep_r, keep_t) = (reach[who], tot[who]);
                    let mut out = [0f32; N];
                    let mut rest = keep_t;
                    for i in 0..a {
                        let mut mass = 0f32;
                        for h in 0..N {
                            reach[who][h] = keep_r[h] * used[i][h];
                            mass += reach[who][h] * tb.combos[h];
                        }
                        if mass < 1e-6 {
                            continue;
                        }
                        if i + 1 == a {
                            tot[who] = rest;
                        } else {
                            let mut x = [0f32; N];
                            mat_vec(&tb.deal_cols, &reach[who], &mut x);
                            for h in 0..N {
                                rest[h] = (rest[h] - x[h]).max(0.0);
                            }
                            tot[who] = x;
                        }
                        let v = self.walk(first + i, me, reach, tot, mode);
                        for h in 0..N {
                            out[h] += v[h];
                        }
                    }
                    reach[who] = keep_r;
                    tot[who] = keep_t;
                    return out;
                }
                let keep = reach[me];
                let mut vals = vec![[0f32; N]; a];
                for i in 0..a {
                    if self.nodes[first + i].action.kind == Kind::Fold {
                        vals[i] = self.others(me, tot, -t.put);
                        continue;
                    }
                    for h in 0..N {
                        reach[me][h] = keep[h] * used[i][h];
                    }
                    vals[i] = self.walk(first + i, me, reach, tot, mode);
                }
                reach[me] = keep;
                let in_doubt = self.doubt.as_ref().and_then(|d| d.ahead).filter(|_| id == 0 && mode == Mode::Train);
                if let Some((option, _)) = in_doubt {
                    self.learn(me, &vals[option], tot);
                }
                let mut out = [0f32; N];
                if mode == Mode::Best {
                    out = [f32::NEG_INFINITY; N];
                    for v in &vals {
                        for h in 0..N {
                            out[h] = out[h].max(v[h]);
                        }
                    }
                    return out;
                }
                for i in 0..a {
                    for h in 0..N {
                        out[h] += sig[i][h] * vals[i][h];
                    }
                }
                match mode {
                    Mode::Train => {
                        let w = self.iterations as f32;
                        let lasting = if self.doubt.is_some() { w / (w + 1.0) } else { 1.0 };
                        // Regrets count per visit, not weighted by how likely the
                        // visit is, so rare lines are learned as fast as others.
                        let mut per_visit = self.others(me, tot, 1.0);
                        per_visit.iter_mut().for_each(|x| *x = if *x > 1e-15 { 1.0 / *x } else { 0.0 });
                        for i in 0..a {
                            let o = t.offset + i * N;
                            let r = &mut self.regret[o..o + N];
                            for h in 0..N {
                                r[h] = (lasting * r[h] + (vals[i][h] - out[h]) * per_visit[h]).max(0.0);
                            }
                            let s = &mut self.strat[o..o + N];
                            // `Doubt` averages by itself. Doing it here as well counts it twice.
                            if in_doubt.is_some() {
                                s.fill(0.0);
                            }
                            for h in 0..N {
                                // Hands that never come here count a little all
                                // the same. Otherwise their answer would be that
                                // of the first iterations, which know nothing.
                                s[h] += w * (keep[h] + 0.003) * used[i][h];
                            }
                        }
                        if mixed.is_some() {
                            // Regrets belong to the free part, the result to
                            // what the player actually does.
                            out = [0f32; N];
                            for i in 0..a {
                                for h in 0..N {
                                    out[h] += used[i][h] * vals[i][h];
                                }
                            }
                        }
                    }
                    Mode::Values => {
                        let p = self.others(me, tot, 1.0);
                        for i in 0..a {
                            let o = t.offset + i * N;
                            for h in 0..N {
                                self.values[o + h] = if p[h] > 1e-12 { vals[i][h] / p[h] + t.put } else { 0.0 };
                            }
                        }
                    }
                    Mode::Best => unreachable!(),
                }
                out
            }
        }
    }

    /// u times the probability that every opponent got here.
    #[inline]
    fn others(&self, me: usize, tot: &[V; MAX_PLAYERS], u: f32) -> V {
        let mut out = [u; N];
        for (j, t) in tot.iter().enumerate().take(self.n) {
            if j != me {
                for h in 0..N {
                    out[h] *= t[h];
                }
            }
        }
        out
    }

    /// What a pot between some players at a leaf holds for `me`: the share that
    /// equity and realisation terms come to, and the least it can be.
    fn share_of(&self, l: &Leaf, eligible: u8, me: usize, reach: &[V; MAX_PLAYERS], tot: &[V; MAX_PLAYERS]) -> Shares {
        let mut share = [0f32; N];
        let opp: Vec<usize> = (0..self.n).filter(|&j| j != me && eligible & (1 << j) != 0).collect();
        match opp.len() {
            0 => share = [1.0; N],
            1 => {
                mat_vec(&tables().deal_eq_cols, &reach[opp[0]], &mut share);
                for h in 0..N {
                    share[h] = if tot[opp[0]][h] > 1e-12 { share[h] / tot[opp[0]][h] } else { 0.5 };
                }
            }
            _ => {
                let r: Vec<&[f32]> = opp.iter().map(|&j| &reach[j][..]).collect();
                multiway_share(&r, &mut share);
            }
        }
        let mut least = [0f32; N];
        if self.floors && l.playing & (1 << me) != 0 {
            least = share.map(|e| least_share(e, l.row[me] & 1 == 1, l.ratio));
        }
        let players = l.playing.count_ones() as usize;
        let mut term = [0f32; N];
        for &(k, w) in l.blend[me].iter().filter(|x| x.1 > 0.0) {
            let d = &self.real.sets[k as usize].delta[l.row[me] as usize];
            for h in 0..N {
                term[h] += w * term_in_crowd(d[h], h, players, l.ratio);
            }
        }
        for h in 0..N {
            share[h] += term[h];
        }
        Shares { share, term, least }
    }

    /// How much of the common correction each hand of `me` bears. Whoever is
    /// all-in while others play on gets what the equity says.
    fn burden(&self, l: &Leaf, me: usize, term: &V, norm: &Norm) -> V {
        let players = l.playing.count_ones() as usize;
        if self.floors && players > 0 && l.playing & (1 << me) == 0 {
            return [0.0; N];
        }
        std::array::from_fn(|h| burden(term[h], norm.average[me], h, players, norm.shift))
    }

    fn leaf_value(&mut self, li: usize, me: usize, reach: &[V; MAX_PLAYERS], tot: &[V; MAX_PLAYERS]) -> V {
        let l = &self.leaves[li];
        let mut out = self.others(me, tot, 1.0);
        if l.live & (1 << me) == 0 {
            for x in out.iter_mut() {
                *x *= -l.put[me];
            }
            return out;
        }
        let players = l.live.count_ones() as usize;
        // Shares of everybody must add up to the pot. Realisation terms and the
        // multiway model only do so approximately, so correct by the average.
        // The correction drifts slowly: refresh it now and then. In quick solves the
        // first player to come here does that for all.
        let is_fresh = self.is_settled || self.floors && self.norm_at[li] == self.iterations;
        let due = self.norm[li].shift.is_nan() || (self.iterations as usize + li) % 6 == 0 && !is_fresh;
        if (players > 2 || l.playing != 0) && due {
            self.norm[li] = self.correction(li, me, reach, tot);
            self.norm_at[li] = self.iterations;
        }
        let l = &self.leaves[li];
        let norm = if self.norm[li].shift.is_nan() { Norm { shift: 0.0, ..NOT_YET } } else { self.norm[li] };
        let mut won = [0f32; N];
        for layer in &l.layers {
            if layer.eligible & (1 << me) == 0 {
                continue;
            }
            let Shares { share, term, least } = self.share_of(l, layer.eligible, me, reach, tot);
            let shift = if layer.eligible.count_ones() > 1 { norm.shift } else { 0.0 };
            let burden = self.burden(l, me, &term, &norm);
            for h in 0..N {
                won[h] += layer.amount * (share[h] + shift * burden[h]).max(least[h]);
            }
            if let Some(edge) = l.edge.get(me).filter(|_| layer.eligible.count_ones() > 1) {
                won.iter_mut().zip(edge).for_each(|(x, e)| *x += layer.amount * e);
            }
        }
        for h in 0..N {
            out[h] *= won[h] - l.put[me];
        }
        out
    }

    /// Follows actions from the root by kind (the first matching branch, i.e. the
    /// standard size) and returns the node reached with everybody's class
    /// weights there.
    pub fn follow(&self, line: &[Kind]) -> Option<(usize, Vec<V>)> {
        let mut reach = self.ranges.clone();
        let mut id = 0;
        for &k in line {
            let nd = &self.nodes[id];
            if nd.kind != PKind::Decision {
                return None;
            }
            let i = self.actions(id).iter().position(|a| a.kind == k)?;
            let s = self.average(id);
            let r = &mut reach[nd.player as usize];
            for h in 0..N {
                r[h] *= s[i][h];
            }
            id = nd.first_child as usize + i;
        }
        Some((id, reach))
    }

    /// Corrects the shares at a leaf for these ranges, for good. Somebody who
    /// answers habits changes what they raise with. What a hand wins must not
    /// depend on that.
    ///
    /// `edge` says what a player wins on top from another one after the flop, in
    /// pots, by the chance to win that a hand has against them and by what is
    /// behind.
    pub fn settle_shares(&mut self, id: usize, ranges: &[V], edge: impl Fn(usize, usize, f32, f32) -> f32) {
        self.is_settled = true;
        if self.nodes[id].kind != PKind::Leaf {
            return;
        }
        let (mut reach, mut tot) = ([[0f32; N]; MAX_PLAYERS], [[0f32; N]; MAX_PLAYERS]);
        for (p, range) in ranges.iter().enumerate() {
            reach[p] = *range;
            mat_vec(&tables().deal_cols, range, &mut tot[p]);
        }
        let li = self.nodes[id].data as usize;
        let l = &self.leaves[li];
        let players = l.live.count_ones();
        if players == 2 && l.playing == 0 {
            return;
        }
        let norm = self.correction(li, 0, &reach, &tot);
        let mut all = vec![[0f32; N]; self.n];
        let playing = |p: &usize| l.playing & (1 << p) != 0;
        for me in (0..self.n).filter(playing) {
            for other in (0..self.n).filter(playing).filter(|&x| x != me) {
                let mut wins = [0f32; N];
                mat_vec(&tables().deal_eq_cols, &reach[other], &mut wins);
                for h in (0..N).filter(|&h| tot[other][h] > 1e-12) {
                    all[me][h] += edge(me, other, wins[h] / tot[other][h], l.ratio) / (players - 1) as f32;
                }
            }
        }
        let has_edge = all.iter().flatten().any(|&x| x != 0.0);
        self.norm[li] = norm;
        self.leaves[li].edge = if has_edge { all } else { vec![] };
    }

    /// What has to be added to everybody's share of a leaf so that the average
    /// shares make up the whole pot.
    fn correction(&self, li: usize, me: usize, reach: &[V; MAX_PLAYERS], tot: &[V; MAX_PLAYERS]) -> Norm {
        let l = &self.leaves[li];
        // `tot[me]` is not kept up to date while the walk passes through my own
        // decisions, because my own values never need it. Here it matters.
        let mut tot = *tot;
        mat_vec(&tables().deal_cols, &reach[me], &mut tot[me]);
        let c = &tables().combos;
        let players = l.live.count_ones() as f32;
        let parts: Vec<(usize, Shares, V)> = (0..self.n)
            .filter(|&p| l.live & (1 << p) != 0)
            .map(|p| {
                let mut w = [0f32; N];
                for h in 0..N {
                    w[h] = reach[p][h] * c[h];
                    for j in (0..self.n).filter(|&j| j != p && l.live & (1 << j) != 0) {
                        w[h] *= tot[j][h];
                    }
                }
                (p, self.share_of(l, l.live, p, reach, &tot), w)
            })
            .collect();
        let missing = |shift: f32, burdens: &[V]| {
            let (mut missing, mut follow) = (1f32, 0f32);
            for ((_, Shares { share, least, .. }, w), burden) in parts.iter().zip(burdens) {
                let (mut num, mut den, mut free) = (0f32, 0f32, 0f32);
                for h in 0..N {
                    let share = share[h] + shift * burden[h];
                    let is_least = self.floors && share < least[h];
                    num += w[h] * if is_least { least[h] } else { share };
                    den += w[h];
                    free += if is_least { 0.0 } else { w[h] * burden[h] };
                }
                missing -= if den > 1e-15 { num / den } else { 1.0 / players };
                follow += if den > 1e-15 { free / den } else { 0.0 };
            }
            (missing, follow)
        };
        let mut norm = Norm { shift: missing(0.0, &vec![[0.0; N]; parts.len()]).0, ..NOT_YET };
        for (p, Shares { term, .. }, w) in &parts {
            norm.average[*p] = term.iter().zip(w).map(|(t, w)| t * w).sum::<f32>() / w.iter().sum::<f32>().max(1e-15);
        }
        let burdens: Vec<V> = parts.iter().map(|(p, s, _)| self.burden(l, *p, &s.term, &norm)).collect();
        norm.shift = 0.0;
        // One step is exact unless some hands get their least share.
        for _ in 0..if self.floors { 6 } else { 1 } {
            let (missing, follow) = missing(norm.shift, &burdens);
            if follow < 0.05 * EVERYBODY_PAYS {
                break;
            }
            norm.shift += missing / follow;
        }
        norm
    }

    /// Average strategy at a decision: one row per action.
    pub fn average(&self, id: usize) -> Vec<V> {
        self.strategy_of(&self.tables[self.nodes[id].data as usize], true)
    }

    /// Expected chips of each action at every decision, relative to folding,
    /// with everybody following the average strategy. Read them with `values`.
    pub fn compute_values(&mut self) {
        self.values = vec![0.0; self.regret.len()];
        if self.floors && !self.is_settled {
            // The last passes may have been far from the average strategies on
            // lines that hardly anybody takes.
            self.norm.fill(NOT_YET);
        }
        let tb = tables();
        let mut reach = [[0f32; N]; MAX_PLAYERS];
        let mut tot = [[0f32; N]; MAX_PLAYERS];
        for p in 0..self.n {
            reach[p] = self.ranges[p];
            mat_vec(&tb.deal_cols, &reach[p], &mut tot[p]);
        }
        for me in 0..self.n {
            if self.live & (1 << me) != 0 {
                self.walk(0, me, &mut reach, &mut tot, Mode::Values);
            }
        }
    }

    /// After `compute_values`: chips per action at a decision.
    pub fn values(&self, id: usize) -> Vec<V> {
        let t = &self.tables[self.nodes[id].data as usize];
        (0..t.num_actions as usize)
            .map(|i| {
                let mut v = [0f32; N];
                v.copy_from_slice(&self.values[t.offset + i * N..t.offset + (i + 1) * N]);
                v
            })
            .collect()
    }

    /// Sum over players of what a perfect deviation would gain, in big blinds.
    pub fn nash_gap(&mut self) -> f32 {
        let tb = tables();
        let mut reach = [[0f32; N]; MAX_PLAYERS];
        let mut tot = [[0f32; N]; MAX_PLAYERS];
        for p in 0..self.n {
            reach[p] = self.ranges[p];
            mat_vec(&tb.deal_cols, &reach[p], &mut tot[p]);
        }
        let mut gap = 0f32;
        let keep = std::mem::replace(&mut self.values, vec![0.0; self.regret.len()]);
        for me in 0..self.n {
            if self.live & (1 << me) == 0 {
                continue;
            }
            let b = self.walk(0, me, &mut reach, &mut tot, Mode::Best);
            let v = self.walk(0, me, &mut reach, &mut tot, Mode::Values);
            let p = self.others(me, &tot, 1.0);
            let (mut num, mut den) = (0f32, 0f32);
            for h in 0..N {
                let w = self.ranges[me][h] * tb.combos[h];
                num += w * (b[h] - v[h]);
                den += w * p[h];
            }
            gap += num / den;
        }
        self.values = keep;
        gap / self.big_blind as f32
    }

    /// From now on assume that whoever acts at `id` follows `strategy` with
    /// probability `weight` (see `solver::Model`).
    pub fn set_model(&mut self, id: usize, weight: f32, strategy: Vec<V>) {
        let nd = &self.nodes[id];
        assert!(nd.kind == PKind::Decision && strategy.len() == nd.num_actions as usize);
        self.models[nd.data as usize] = Some((weight, strategy));
    }

    /// Starts a new averaging period; see `Solver::restart_average`.
    pub fn restart_average(&mut self, keep_regret: f32) {
        self.strat.fill(0.0);
        self.regret.iter_mut().for_each(|x| *x *= keep_regret);
    }

    pub fn decisions(&self) -> Vec<usize> {
        (0..self.nodes.len()).filter(|&i| self.nodes[i].kind == PKind::Decision).collect()
    }

    /// Everybody's class weights at a node, following the average strategies.
    pub fn reach_at(&self, path: &[usize]) -> (usize, Vec<V>) {
        let mut reach = self.ranges.clone();
        let mut id = 0;
        for &i in path {
            let nd = &self.nodes[id];
            let s = self.average(id);
            for h in 0..N {
                reach[nd.player as usize][h] *= s[i][h];
            }
            id = nd.first_child as usize + i;
        }
        (id, reach)
    }

    pub fn child(&self, id: usize, a: Action) -> Option<usize> {
        let nd = &self.nodes[id];
        if nd.kind != PKind::Decision {
            return None;
        }
        (nd.first_child as usize..nd.first_child as usize + nd.num_actions as usize)
            .find(|&c| self.nodes[c].action == a)
    }

    pub fn actions(&self, id: usize) -> Vec<Action> {
        let nd = &self.nodes[id];
        (0..nd.num_actions as usize).map(|i| self.nodes[nd.first_child as usize + i].action).collect()
    }

    /// Share of all hands that take each action, given what the player holds
    /// when getting there. `reach` are class weights.
    pub fn frequencies(&self, id: usize, reach: &V) -> Vec<f32> {
        let c = &tables().combos;
        let s = self.average(id);
        let mass: f32 = (0..N).map(|h| reach[h] * c[h]).sum();
        s.iter().map(|row| (0..N).map(|h| reach[h] * c[h] * row[h]).sum::<f32>() / mass.max(1e-12)).collect()
    }
}

#[derive(Clone, Copy, PartialEq)]
enum Mode {
    Train,
    Values,
    Best,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cards::class_from_name;

    fn hand(h: &str) -> usize {
        class_from_name(h).unwrap()
    }

    /// Weights are sensible for every pot size, also when some of the measured
    /// depths have no such pots at all.
    #[test]
    fn realisation_tables_blend_smoothly() {
        let mut sets = vec![];
        for (d, spr) in [(25.0, [12.0, 3.9, 0.5, 0.0]), (50.0, [24.5, 8.2, 2.1, 0.0]), (100.0, [49.5, 16.9, 4.6, 1.8])] {
            let mut s = RealSet::zero(d, false);
            s.spr[..4].copy_from_slice(&spr);
            sets.push(s);
        }
        let real = Realization { sets };
        for kind in 0..4 {
            let mut before = 0f32;
            for k in 0..400 {
                let spr = k as f32 * 0.15;
                // Heads-up has no tables of its own here and borrows these.
                let b = real.blend(k % 2 == 0, kind, spr);
                let total = b[0].1 + b[1].1;
                assert!(b.iter().all(|x| (0.0..=1.0).contains(&x.1)), "pot {kind}, ratio {spr}: {b:?}");
                assert!(total <= 1.0001 && total >= before - 1e-4, "pot {kind}, ratio {spr}: {b:?}");
                assert!(k == 0 || total > 0.0);
                before = total;
            }
        }
    }

    /// With realisation switched off, calling is worth exactly equity x pot.
    #[test]
    fn leaf_values_are_equity_times_pot() {
        let spot = Spot::new_hand(&[20000, 20000], 100, 200, 1);
        let mut s = PreflopSolver::new(&spot, &PreflopSizes::default(), &Realization::zero(), &[], usize::MAX);
        s.run(60);
        let (open, reach) = s.follow(&[Kind::Raise]).unwrap();
        s.compute_values();
        let call = s.actions(open).iter().position(|a| a.kind == Kind::Call).unwrap();
        let v = s.values(open);
        let mut eq = [0f32; N];
        let mut tot = [0f32; N];
        mat_vec(&tables().deal_eq_cols, &reach[1], &mut eq);
        mat_vec(&tables().deal_cols, &reach[1], &mut tot);
        for h in ["AA", "TT", "AKo", "T9o", "72o", "54s"] {
            let c = hand(h);
            let want = eq[c] / tot[c] * 1000.0 - 300.0; // pot of 5 bb, 1.5 bb to call
            assert!((v[call][c] - want).abs() < 2.0, "{h}: {} vs {want}", v[call][c]);
        }
    }

    /// Terms that go up and down from hand to hand, by up to `most`.
    fn uneven_terms(most: f32) -> Realization {
        let mut set = RealSet::zero(100.0, false);
        set.spr = [20.0; POTS];
        for t in 0..2 * POTS {
            for h in 0..N {
                set.delta[t][h] = (((h * 7 + t * 13) % 23) as f32 / 11.0 - 1.0) * most;
            }
        }
        Realization { sets: vec![set] }
    }

    /// Everything a player wins somebody else loses.
    #[test]
    fn chips_are_conserved_with_realization_and_three_players() {
        // Terms this large take away all that some hands have. Then it is their
        // least share that others have to pay for.
        for (floors, most) in [(false, 0.11), (true, 0.11), (true, 0.4)] {
            let spot = Spot::new_hand(&[20000, 20000, 20000], 100, 200, 1);
            let mut s = PreflopSolver::new(&spot, &PreflopSizes::default(), &uneven_terms(most), &[], usize::MAX);
            s.floors = floors;
            s.run(90);
            s.values = vec![0.0; s.regret.len()];
            let tb = tables();
            let mut reach = [[0f32; N]; MAX_PLAYERS];
            let mut tot = [[0f32; N]; MAX_PLAYERS];
            for p in 0..3 {
                reach[p] = s.ranges[p];
                mat_vec(&tb.deal_cols, &reach[p], &mut tot[p]);
            }
            let mut sum = 0f32;
            for me in 0..3 {
                let v = s.walk(0, me, &mut reach, &mut tot, Mode::Values);
                let p = s.others(me, &tot, 1.0);
                let (mut num, mut den) = (0f32, 0f32);
                for h in 0..N {
                    num += tb.combos[h] * v[h];
                    den += tb.combos[h] * p[h];
                }
                sum += num / den;
            }
            assert!(sum.abs() < 6.0, "players win {sum} chips in total (big blind 200), terms up to {most}, floors: {floors}");
        }
    }

    /// However badly the terms of a hand and of the others go together, the hand
    /// is worth a good part of its equity after a call that ends the betting.
    #[test]
    fn a_flop_is_worth_its_least_share() {
        let mut real = uneven_terms(0.0);
        // What all hands gain in some seats has to be taken from everybody.
        real.sets[0].delta.iter_mut().for_each(|d| d.iter_mut().enumerate().for_each(|(h, x)| *x = if h < 40 { 0.5 } else { -0.05 }));
        let mut spot = Spot::new_hand(&[20000, 20000, 20000], 100, 200, 1);
        for (seat, to) in [(2, 500), (0, 500)] {
            let a = Action::new(if to > spot.betting.bet { Kind::Raise } else { Kind::Call }, to);
            let bet = spot.betting.bet;
            spot.betting.apply(seat, a);
            spot.line = spot.line.after(seat, a, bet);
        }
        // The opponents hold good hands only.
        let good: V = std::array::from_fn(|h| if h < 40 { 1.0 } else { 0.0 });
        (spot.ranges[0], spot.ranges[2]) = (good, good);
        let short = |floors: bool| -> f32 {
            let mut s = PreflopSolver::new(&spot, &PreflopSizes::default(), &real, &[], usize::MAX);
            s.floors = floors;
            s.run(60);
            s.compute_values();
            let call = s.actions(0).iter().position(|a| a.kind == Kind::Call).unwrap();
            let mut share = [0f32; N];
            multiway_share(&[&good, &good], &mut share);
            // Three times 2.5 bb in the middle, 1.5 bb to pay, last but one to act.
            let least = |h: usize| least_share(share[h], false, 19500.0 / 1500.0) * 1500.0 - 300.0;
            (0..N).map(|h| least(h) - s.values(0)[call][h]).fold(f32::MIN, f32::max)
        };
        assert!(short(false) > 100.0, "the terms alone leave some hands far too little");
        assert!(short(true) < 1.0, "{} chips less than the least share", short(true));
    }

    /// Values belong to the average strategies, and so do the corrections behind
    /// them, also on lines that hardly anybody takes. The last passes may have
    /// skipped those or seen them with odd hands only.
    #[test]
    fn corrections_fit_the_average_strategies() {
        let spot = Spot::new_hand(&[10000; 2], 50, 100, 1);
        let sizes = PreflopSizes { limp: Limp::SmallBlind, ..Default::default() };
        let mut s = PreflopSolver::new(&spot, &sizes, Realization::embedded(), &[], usize::MAX);
        s.floors = true;
        s.run(60);
        s.compute_values();
        let mut start = [[0f32; N]; MAX_PLAYERS];
        (start[0], start[1]) = (s.ranges[0], s.ranges[1]);
        let mut todo = vec![(0, start)];
        let mut leaves = 0;
        while let Some((id, reach)) = todo.pop() {
            let nd = &s.nodes[id];
            let li = nd.data as usize;
            if nd.kind == PKind::Leaf && s.leaves[li].playing != 0 {
                let mut tot = [[0f32; N]; MAX_PLAYERS];
                (0..2).for_each(|p| mat_vec(&tables().deal_cols, &reach[p], &mut tot[p]));
                let right = s.correction(li, 0, &reach, &tot);
                let (kept, right) = (s.norm[li].shift, right.shift);
                assert!((kept - right).abs() < 0.02, "{kept} instead of {right}");
                leaves += 1;
            }
            if nd.kind == PKind::Decision {
                for (i, row) in s.average(id).iter().enumerate() {
                    let mut r = reach;
                    (0..N).for_each(|h| r[nd.player as usize][h] *= row[h]);
                    todo.push((nd.first_child as usize + i, r));
                }
            }
        }
        assert!(leaves > 3, "{leaves}");
    }

    /// Whoever has called a raise is asked again after a raise behind and may call
    /// although somebody else has done so before.
    #[test]
    fn callers_may_call_again() {
        let after = |line: &[(usize, Kind, i32)], sizes: &PreflopSizes| -> Vec<Kind> {
            let mut spot = Spot::new_hand(&[20000, 3000, 20000], 100, 200, 1);
            for &(seat, kind, to) in line {
                assert_eq!(spot.betting.next, Some(seat));
                let a = Action::new(kind, to);
                let bet = spot.betting.bet;
                spot.betting.apply(seat, a);
                spot.line = spot.line.after(seat, a, bet);
            }
            menu(&spot.betting, spot.line, sizes, spot.betting.next.unwrap(), 1).iter().map(|a| a.kind).collect()
        };
        // The button opens, the small blind calls, the big blind goes all-in and
        // the button calls.
        let line = [(2, Kind::Raise, 500), (0, Kind::Call, 500), (1, Kind::Raise, 3000), (2, Kind::Call, 3000)];
        let tight = PreflopSizes { max_callers: [2, 1, 0, 0, 0], all_in_callers: [2, 1, 1, 1, 1], ..Default::default() };
        assert!(!after(&line, &tight).contains(&Kind::Call), "no room for a second caller");
        assert!(after(&line, &PreflopSizes { stay: 0b001, ..tight.clone() }).contains(&Kind::Call));
        // It opens no door to those who have not called before.
        assert!(!after(&line[..2], &PreflopSizes { stay: u8::MAX, ..tight }).contains(&Kind::Call));
    }

    /// The menu keeps the all-in next to a raise that is almost all-in, and the
    /// usual size next to a similar one if asked to.
    #[test]
    fn similar_raises_do_not_replace_what_is_needed() {
        let raises = |stack: i32, to: i32, alike: f32| -> Vec<i32> {
            let spot = Spot::new_hand(&[stack; 2], 100, 200, 1);
            let sizes = PreflopSizes { alike, ..Default::default() };
            let s = PreflopSolver::new(&spot, &sizes, &Realization::zero(), &[Action::new(Kind::Raise, to)], usize::MAX);
            s.actions(0).iter().filter(|a| a.kind == Kind::Raise).map(|a| a.to).collect()
        };
        assert_eq!(raises(20000, 560, 1.25), [560]);
        assert_eq!(raises(20000, 560, 1.0), [500, 560]);
        assert_eq!(raises(1000, 900, 1.25), [900, 1000]);
    }
}
