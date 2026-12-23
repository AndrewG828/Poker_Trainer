//! Betting trees for any number of players.
//!
//! A tree is rooted at the start of a street and contains the betting on that
//! street plus, optionally, the betting on later streets. Cards are not part of
//! the tree: later streets hang below a single `Deal` node and the solver
//! decides which card falls. Chip amounts are integers so that a bet made at the
//! table always matches a branch exactly.

pub const MAX_PLAYERS: usize = 8;
pub const MAX_ACTIONS: usize = 12;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum Kind {
    Fold = 0,
    Check = 1,
    Call = 2,
    Bet = 3,
    Raise = 4,
}

impl Kind {
    pub fn from_u8(v: u8) -> Kind {
        match v {
            0 => Kind::Fold,
            1 => Kind::Check,
            2 => Kind::Call,
            3 => Kind::Bet,
            _ => Kind::Raise,
        }
    }
    #[inline]
    pub fn aggressive(self) -> bool {
        matches!(self, Kind::Bet | Kind::Raise)
    }
}

/// `to` is the player's total commitment on this street after acting.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Action {
    pub kind: Kind,
    pub to: i32,
}

impl Action {
    pub const fn new(kind: Kind, to: i32) -> Self {
        Action { kind, to }
    }
}

/// Situation at the start of a street. Players are in postflop order (first to
/// act first) and only players still in the hand are listed.
#[derive(Clone, Debug)]
pub struct Root {
    /// 1 = flop, 2 = turn, 3 = river.
    pub street: u8,
    /// Chips behind, per player. Zero means already all-in.
    pub stacks: Vec<i32>,
    /// Chips each live player has already put in the pot.
    pub contrib: Vec<i32>,
    /// Chips put in by players who have folded (one entry each).
    pub dead: Vec<i32>,
    pub big_blind: i32,
    /// Bets are rounded to a multiple of this.
    pub chip: i32,
}

impl Root {
    pub fn pot(&self) -> i32 {
        self.contrib.iter().sum::<i32>() + self.dead.iter().sum::<i32>()
    }

    /// Two players with equal stacks and a given pot: handy for tests and tools.
    pub fn heads_up(street: u8, pot: i32, stack: i32, big_blind: i32, chip: i32) -> Root {
        Root {
            street,
            stacks: vec![stack, stack],
            contrib: vec![pot / 2, pot - pot / 2],
            dead: vec![],
            big_blind,
            chip,
        }
    }
}

/// Bet sizes offered on one street.
#[derive(Clone, Debug)]
pub struct Sizes {
    /// Opening bets, as fractions of the pot.
    pub bets: Vec<f32>,
    /// Raises, as fractions of the pot after calling.
    pub raises: Vec<f32>,
    /// How many bets and raises a street may see before only an all-in is left.
    pub max_raises: u8,
    /// Offer an all-in whenever the stack behind is at most this many pots.
    pub jam_spr: f32,
    /// A size that would commit at least this share of the stack becomes all-in.
    pub commit: f32,
}

impl Sizes {
    pub fn new(bets: &[f32], raises: &[f32], max_raises: u8, jam_spr: f32) -> Sizes {
        Sizes { bets: bets.to_vec(), raises: raises.to_vec(), max_raises, jam_spr, commit: 0.7 }
    }
    pub fn none() -> Sizes {
        Sizes { bets: vec![], raises: vec![], max_raises: 0, jam_spr: 0.0, commit: 0.7 }
    }
}

#[derive(Clone, Debug)]
pub struct TreeConfig {
    /// Indexed by street (0 is unused: preflop has its own tree).
    pub sizes: [Sizes; 4],
    /// Number of streets, counted from the root, on which players may bet.
    /// After them the hand is checked down.
    pub bet_streets: u8,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum NodeKind {
    Decision,
    Deal,
    Fold,
    Showdown,
}

#[derive(Clone, Copy, Debug)]
pub struct Node {
    pub kind: NodeKind,
    /// Who acts (decision nodes).
    pub player: u8,
    pub street: u8,
    pub num_actions: u8,
    /// Children are contiguous; this is the first.
    pub first_child: u32,
    /// Decision: index into `tables`. Terminal: index into `terminals`.
    pub data: u32,
    /// The action that led here.
    pub action: Action,
}

impl Node {
    /// Rough effort of visiting this node, per hand.
    pub fn work(&self) -> usize {
        match self.kind {
            NodeKind::Decision => 2 * self.num_actions as usize,
            NodeKind::Showdown => 3,
            _ => 1,
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct Table {
    pub player: u8,
    pub street: u8,
    pub num_actions: u8,
    /// Pot before the decision, including chips committed on this street.
    pub pot: i32,
    pub to_call: i32,
    /// Chips the acting player has put in since the root.
    pub put: i32,
}

#[derive(Clone, Debug)]
pub struct Layer {
    pub amount: f32,
    /// Bitmask of players who can win this side pot.
    pub eligible: u8,
}

#[derive(Clone, Debug)]
pub struct Terminal {
    /// Chips each player put in after the root (uncalled chips returned).
    pub put: [f32; MAX_PLAYERS],
    /// Players still in the hand.
    pub live: u8,
    /// Total pot, uncalled chips returned.
    pub pot: f32,
    pub layers: Vec<Layer>,
}

#[derive(Clone, Debug)]
pub struct Tree {
    pub n: usize,
    pub root_street: u8,
    pub nodes: Vec<Node>,
    pub tables: Vec<Table>,
    pub terminals: Vec<Terminal>,
    pub max_depth: usize,
}

/// Betting state shared by the tree builder and by the hand tracker.
#[derive(Clone, Debug)]
pub struct Betting {
    pub n: usize,
    pub street: u8,
    /// Chips behind when the current street started.
    pub stacks: [i32; MAX_PLAYERS],
    /// Chips in on the current street.
    pub commit: [i32; MAX_PLAYERS],
    /// Chips in since the root on earlier streets.
    pub earlier: [i32; MAX_PLAYERS],
    pub folded: u8,
    /// Players who have acted since the last bet or raise.
    pub acted: u8,
    /// Players who have acted at all on this street.
    pub ever: u8,
    /// Highest commitment on this street.
    pub bet: i32,
    /// Size of the last full raise: the minimum increment for the next one.
    pub last_raise: i32,
    pub raises: u8,
    /// Seat that acts next, if the street is still open.
    pub next: Option<usize>,
    pub big_blind: i32,
    /// Deepest stack of the players a smaller model of the table leaves out. They
    /// never act in it, but bets have to stay legal at the real table.
    pub left_out: i32,
}

impl Betting {
    pub fn at_root(root: &Root) -> Betting {
        let n = root.stacks.len();
        assert!((2..=MAX_PLAYERS).contains(&n), "2 to 8 players");
        let mut stacks = [0; MAX_PLAYERS];
        stacks[..n].copy_from_slice(&root.stacks);
        let mut b = Betting {
            n,
            street: root.street,
            stacks,
            commit: [0; MAX_PLAYERS],
            earlier: [0; MAX_PLAYERS],
            folded: 0,
            acted: 0,
            ever: 0,
            bet: 0,
            last_raise: root.big_blind,
            raises: 0,
            next: None,
            big_blind: root.big_blind,
            left_out: 0,
        };
        b.next = b.find_next(n - 1);
        b
    }

    /// Starts the action at a given seat (used preflop, where it does not begin
    /// with the first seat after the button).
    pub fn set_first(&mut self, seat: usize) {
        self.next = self.find_next((seat + self.n - 1) % self.n);
    }

    #[inline]
    pub fn behind(&self, i: usize) -> i32 {
        self.stacks[i] - self.commit[i]
    }

    #[inline]
    pub fn is_live(&self, i: usize) -> bool {
        self.folded & (1 << i) == 0
    }

    pub fn live_count(&self) -> usize {
        (0..self.n).filter(|&i| self.is_live(i)).count()
    }

    /// Players who still have chips and have not folded.
    pub fn active_count(&self) -> usize {
        (0..self.n).filter(|&i| self.is_live(i) && self.behind(i) > 0).count()
    }

    /// The deepest stack `i` could still play against on this street.
    fn rival(&self, i: usize) -> i32 {
        (0..self.n).filter(|&j| j != i && self.is_live(j)).map(|j| self.stacks[j]).fold(self.left_out, i32::max)
    }

    /// Chips it takes to call. Never more than the player has, and never chips
    /// that no opponent could win (a blind can be short of its full amount).
    pub fn to_call(&self, i: usize) -> i32 {
        (self.bet.min(self.rival(i)) - self.commit[i]).min(self.behind(i)).max(0)
    }

    /// Total commitment on this street after calling.
    pub fn call_to(&self, i: usize) -> i32 {
        self.commit[i] + self.to_call(i)
    }

    pub fn put_since_root(&self, i: usize) -> i32 {
        self.earlier[i] + self.commit[i]
    }

    fn find_next(&self, from: usize) -> Option<usize> {
        if self.live_count() <= 1 {
            return None;
        }
        for k in 1..=self.n {
            let i = (from + k) % self.n;
            if !self.is_live(i) || self.behind(i) == 0 {
                continue;
            }
            let owes = self.to_call(i) > 0;
            let has_acted = self.acted & (1 << i) != 0;
            if owes {
                return Some(i);
            }
            // Nobody to bet against: no decision to make.
            if !has_acted && self.active_count() > 1 {
                return Some(i);
            }
        }
        None
    }

    /// The most a player can usefully commit on this street: their own stack,
    /// or the deepest stack that could call them.
    pub fn max_to(&self, i: usize) -> i32 {
        self.stacks[i].min(self.rival(i).max(self.bet))
    }

    pub fn min_raise_to(&self, i: usize) -> i32 {
        (self.bet + self.last_raise.max(self.big_blind)).min(self.stacks[i])
    }

    /// Whether `i` may still raise: someone else must be able to respond, and
    /// a short all-in does not reopen the betting for players who already acted.
    pub fn can_raise(&self, i: usize) -> bool {
        let reopened = self.ever & (1 << i) == 0 || self.bet - self.commit[i] >= self.last_raise;
        reopened
            && self.max_to(i) > self.bet
            && self.behind(i) > self.to_call(i)
            && (0..self.n).any(|j| j != i && self.is_live(j) && self.behind(j) > 0)
    }

    pub fn apply(&mut self, i: usize, a: Action) {
        debug_assert_eq!(self.next, Some(i));
        match a.kind {
            Kind::Fold => self.folded |= 1 << i,
            Kind::Check => {}
            Kind::Call => self.commit[i] = self.call_to(i),
            Kind::Bet | Kind::Raise => {
                let to = a.to.min(self.stacks[i]);
                let inc = to - self.bet;
                if inc > 0 {
                    if inc >= self.last_raise {
                        self.last_raise = inc;
                    }
                    self.bet = to;
                    self.acted = 0;
                    self.raises += 1;
                }
                self.commit[i] = to;
            }
        }
        self.acted |= 1 << i;
        self.ever |= 1 << i;
        self.next = self.find_next(i);
    }

    /// Moves to the next street. Only valid once the current one is closed.
    pub fn next_street(&mut self) {
        debug_assert!(self.next.is_none());
        for i in 0..self.n {
            self.earlier[i] += self.commit[i];
            self.stacks[i] -= self.commit[i];
            self.commit[i] = 0;
        }
        self.street += 1;
        self.acted = 0;
        self.ever = 0;
        self.bet = 0;
        self.last_raise = self.big_blind;
        self.raises = 0;
        self.next = self.find_next(self.n - 1);
    }
}

pub fn round_to_chip(x: f32, chip: i32) -> i32 {
    let c = chip.max(1) as f32;
    ((x / c).round() * c) as i32
}

struct Builder<'a> {
    root: &'a Root,
    cfg: &'a TreeConfig,
    tree: Tree,
    /// Work (see `Node::work`) the tree may still grow by.
    left: isize,
}

/// Computes side pots. `total[i]` is everything player i has contributed,
/// `live` marks players who can win; `dead` are contributions of players who are
/// not part of the tree. Uncalled chips are returned first (see `refund`).
pub fn side_pots(total: &[i32], live: u8, dead: &[i32]) -> Vec<Layer> {
    let mut levels: Vec<i32> =
        (0..total.len()).filter(|&i| live & (1 << i) != 0).map(|i| total[i]).collect();
    levels.sort_unstable();
    levels.dedup();
    let mut out: Vec<Layer> = Vec::new();
    let mut lo = 0;
    for (k, &hi) in levels.iter().enumerate() {
        // Chips above the highest live level belong to the top layer.
        let top = if k + 1 == levels.len() { i32::MAX } else { hi };
        let amount: i32 =
            total.iter().chain(dead).map(|&t| (t.min(top) - t.min(lo)).max(0)).sum();
        let eligible =
            (0..total.len()).filter(|&i| live & (1 << i) != 0 && total[i] >= hi).fold(0u8, |m, i| m | (1 << i));
        if amount > 0 {
            out.push(Layer { amount: amount as f32, eligible });
        }
        lo = hi;
    }
    out
}

impl<'a> Builder<'a> {
    fn sizes_for(&self, b: &Betting, i: usize) -> Vec<Action> {
        let s = &self.cfg.sizes[b.street as usize];
        let mut out: Vec<Action> = Vec::with_capacity(8);
        let to_call = b.to_call(i);
        if to_call == 0 {
            out.push(Action::new(Kind::Check, b.commit[i]));
        } else {
            out.push(Action::new(Kind::Fold, b.commit[i]));
            out.push(Action::new(Kind::Call, b.call_to(i)));
        }
        if !b.can_raise(i) {
            return out;
        }
        let kind = if b.bet == 0 { Kind::Bet } else { Kind::Raise };
        let pot = self.pot(b) as f32;
        let max_to = b.max_to(i);
        let pot_after_call = pot + to_call as f32;
        let behind_after_call = (max_to - b.bet) as f32;
        let mut tos: Vec<i32> = Vec::new();
        if b.raises < s.max_raises {
            let fr = if b.bet == 0 { &s.bets } else { &s.raises };
            for &f in fr {
                let to = b.bet + round_to_chip(f * pot_after_call, self.root.chip);
                let to = to.max(b.min_raise_to(i)).min(max_to);
                let committed = (to - b.commit[i]) as f32 / (max_to - b.commit[i]) as f32;
                tos.push(if committed >= s.commit { max_to } else { to });
            }
        }
        if behind_after_call <= s.jam_spr * pot_after_call {
            tos.push(max_to);
        }
        tos.sort_unstable();
        tos.dedup();
        // Drop sizes that are nearly identical to the previous one.
        let mut last = 0;
        for to in tos {
            if last > 0 && ((to - last) as f32) < 0.12 * (last - b.bet).max(1) as f32 && to != max_to {
                continue;
            }
            out.push(Action::new(kind, to));
            last = to;
        }
        out
    }

    fn pot(&self, b: &Betting) -> i32 {
        self.root.pot() + (0..b.n).map(|i| b.put_since_root(i)).sum::<i32>()
    }

    fn terminal(&mut self, b: &Betting) -> u32 {
        let n = b.n;
        let live = (0..n).filter(|&i| b.is_live(i)).fold(0u8, |m, i| m | (1 << i));
        let mut put: Vec<i32> = (0..n).map(|i| b.put_since_root(i)).collect();
        // Return the uncalled part of the last bet.
        let total = |put: &[i32], i: usize| self.root.contrib[i] + put[i];
        let top = (0..n).max_by_key(|&i| total(&put, i)).unwrap();
        let second = (0..n)
            .filter(|&i| i != top)
            .map(|i| total(&put, i))
            .chain(self.root.dead.iter().copied())
            .max()
            .unwrap_or(0);
        let over = (total(&put, top) - second).max(0).min(put[top]);
        put[top] -= over;
        let totals: Vec<i32> = (0..n).map(|i| total(&put, i)).collect();
        let layers = side_pots(&totals, live, &self.root.dead);
        let pot = totals.iter().sum::<i32>() + self.root.dead.iter().sum::<i32>();
        let mut p = [0f32; MAX_PLAYERS];
        for i in 0..n {
            p[i] = put[i] as f32;
        }
        self.tree.terminals.push(Terminal { put: p, live, pot: pot as f32, layers });
        self.tree.terminals.len() as u32 - 1
    }

    fn build(&mut self, id: usize, b: Betting, path: Option<&[Action]>, depth: usize) {
        self.visit(id, b, path, depth);
        self.left -= self.tree.nodes[id].work() as isize;
    }

    fn visit(&mut self, id: usize, b: Betting, path: Option<&[Action]>, depth: usize) {
        if self.left < 0 {
            return;
        }
        self.tree.max_depth = self.tree.max_depth.max(depth);
        self.tree.nodes[id].street = b.street;
        if b.live_count() == 1 {
            self.tree.nodes[id].kind = NodeKind::Fold;
            self.tree.nodes[id].data = self.terminal(&b);
            return;
        }
        let Some(i) = b.next else {
            let last_bet_street = self.tree.root_street + self.cfg.bet_streets - 1;
            if b.street >= 3 || b.active_count() <= 1 || b.street >= last_bet_street {
                self.tree.nodes[id].kind = NodeKind::Showdown;
                self.tree.nodes[id].data = self.terminal(&b);
                return;
            }
            let mut nb = b;
            nb.next_street();
            let child = self.push_nodes(1);
            self.tree.nodes[id].kind = NodeKind::Deal;
            self.tree.nodes[id].first_child = child as u32;
            self.tree.nodes[id].num_actions = 1;
            self.build(child, nb, None, depth + 1);
            return;
        };
        let mut acts = self.sizes_for(&b, i);
        if let Some(Some(&taken)) = path.map(|p| p.first()) {
            insert_action(&mut acts, taken, b.bet);
        }
        debug_assert!(acts.len() <= MAX_ACTIONS);
        let child = self.push_nodes(acts.len());
        self.tree.tables.push(Table {
            player: i as u8,
            street: b.street,
            num_actions: acts.len() as u8,
            pot: self.pot(&b),
            to_call: b.to_call(i),
            put: b.put_since_root(i),
        });
        let t = self.tree.tables.len() as u32 - 1;
        let node = &mut self.tree.nodes[id];
        node.kind = NodeKind::Decision;
        node.player = i as u8;
        node.num_actions = acts.len() as u8;
        node.first_child = child as u32;
        node.data = t;
        for (k, &a) in acts.iter().enumerate() {
            self.tree.nodes[child + k].action = a;
            let mut nb = b.clone();
            nb.apply(i, a);
            let sub = match path {
                Some(p) if p.first() == Some(&a) => Some(&p[1..]),
                _ => None,
            };
            self.build(child + k, nb, sub, depth + 1);
        }
    }

    fn push_nodes(&mut self, k: usize) -> usize {
        let first = self.tree.nodes.len();
        for _ in 0..k {
            self.tree.nodes.push(Node {
                kind: NodeKind::Fold,
                player: 0,
                street: 0,
                num_actions: 0,
                first_child: 0,
                data: 0,
                action: Action::new(Kind::Check, 0),
            });
        }
        first
    }
}

/// The option most like `a`: same kind of action, closest size.
pub fn most_like(a: &Action, menu: &[Action]) -> Option<usize> {
    let same = |x: &Action| x.kind == a.kind || (x.kind.aggressive() && a.kind.aggressive());
    let off = |x: &Action| (x.to.max(1) as f32 / a.to.max(1) as f32).ln().abs();
    (0..menu.len()).filter(|&i| same(&menu[i])).min_by(|&i, &j| off(&menu[i]).total_cmp(&off(&menu[j])))
}

/// Makes sure the action really taken at the table is a branch. A menu size
/// that is almost the same is replaced, so the tree never holds near-duplicates.
fn insert_action(acts: &mut Vec<Action>, taken: Action, bet: i32) {
    if acts.contains(&taken) {
        return;
    }
    if taken.kind.aggressive() {
        let inc = (taken.to - bet).max(1) as f32;
        if let Some(k) = acts.iter().position(|a| {
            a.kind == taken.kind && ((a.to - bet) as f32 / inc) < 1.15 && ((a.to - bet) as f32 / inc) > 0.87
        }) {
            acts[k] = taken;
            return;
        }
    }
    acts.push(taken);
    acts.sort_by_key(|a| (a.kind as u8, a.to));
}

impl Tree {
    /// `path` lists the actions already taken on the root street; each is
    /// guaranteed to exist as a branch.
    pub fn build(root: &Root, cfg: &TreeConfig, path: &[Action]) -> Tree {
        Tree::build_within(root, cfg, path, isize::MAX).unwrap()
    }

    /// As `build`, but gives up as soon as the tree means more than `limit` work
    /// per hand and iteration.
    pub fn build_within(root: &Root, cfg: &TreeConfig, path: &[Action], limit: isize) -> Option<Tree> {
        let n = root.stacks.len();
        let mut b = Builder {
            root,
            cfg,
            tree: Tree {
                n,
                root_street: root.street,
                nodes: vec![],
                tables: vec![],
                terminals: vec![],
                max_depth: 0,
            },
            left: limit,
        };
        b.push_nodes(1);
        b.build(0, Betting::at_root(root), Some(path), 0);
        (b.left >= 0).then_some(b.tree)
    }

    /// Work per hand of going through the tree once.
    pub fn work(&self) -> usize {
        self.nodes.iter().map(|n| n.work()).sum()
    }

    /// Work per hand of going through everything after a decision once for each
    /// of `players` (one bit per seat), if one reply per opponent is followed
    /// (`sampled`) or all of them.
    pub fn work_from(&self, start: usize, players: u8, sampled: bool) -> f64 {
        let mut below = vec![0f64; self.nodes.len()];
        let mut all = 0.0;
        for p in (0..self.n).filter(|p| players & (1 << p) != 0) {
            // Children come after their parents.
            for id in (start..self.nodes.len()).rev() {
                let node = &self.nodes[id];
                let sum: f64 = match node.kind {
                    NodeKind::Decision | NodeKind::Deal => self.children(id).map(|c| below[c]).sum(),
                    _ => 0.0,
                };
                let is_reply = node.kind == NodeKind::Decision && node.player as usize != p;
                below[id] = node.work() as f64 + if sampled && is_reply { sum / node.num_actions as f64 } else { sum };
            }
            all += below[start];
        }
        all
    }

    pub fn children(&self, id: usize) -> std::ops::Range<usize> {
        let n = &self.nodes[id];
        n.first_child as usize..n.first_child as usize + n.num_actions as usize
    }

    pub fn child_by_action(&self, id: usize, a: Action) -> Option<usize> {
        if self.nodes[id].kind != NodeKind::Decision {
            return None;
        }
        self.children(id).find(|&c| self.nodes[c].action == a)
    }

    pub fn count(&self, kind: NodeKind) -> usize {
        self.nodes.iter().filter(|n| n.kind == kind).count()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cfg(bets: &[f32], raises: &[f32]) -> TreeConfig {
        let s = Sizes::new(bets, raises, 3, 0.0);
        TreeConfig { sizes: [Sizes::none(), s.clone(), s.clone(), s], bet_streets: 1 }
    }

    #[test]
    fn heads_up_river_tree_shape() {
        let root = Root::heads_up(3, 100, 1000, 10, 1);
        let mut c = cfg(&[1.0], &[]);
        c.sizes[3].max_raises = 1;
        let t = Tree::build(&root, &c, &[]);
        // x-x, x-b-f, x-b-c, b-f, b-c and four decisions.
        assert_eq!(t.count(NodeKind::Decision), 4);
        assert_eq!(t.count(NodeKind::Showdown), 3);
        assert_eq!(t.count(NodeKind::Fold), 2);
        let bet = t.child_by_action(0, Action::new(Kind::Bet, 100)).unwrap();
        let call = t.child_by_action(bet, Action::new(Kind::Call, 100)).unwrap();
        let term = &t.terminals[t.nodes[call].data as usize];
        assert_eq!(term.pot, 300.0);
        assert_eq!(term.put[0], 100.0);
    }

    #[test]
    fn uncalled_bet_is_returned() {
        let root = Root::heads_up(3, 100, 1000, 10, 1);
        let t = Tree::build(&root, &cfg(&[1.0], &[]), &[]);
        let bet = t.child_by_action(0, Action::new(Kind::Bet, 100)).unwrap();
        let fold = t.child_by_action(bet, Action::new(Kind::Fold, 0)).unwrap();
        let term = &t.terminals[t.nodes[fold].data as usize];
        assert_eq!((term.pot, term.put[0], term.put[1]), (100.0, 0.0, 0.0));
    }

    #[test]
    fn off_menu_bets_become_branches() {
        let root = Root::heads_up(3, 100, 1000, 10, 1);
        let path = [Action::new(Kind::Check, 0), Action::new(Kind::Bet, 137), Action::new(Kind::Raise, 411)];
        let t = Tree::build(&root, &cfg(&[0.5], &[1.0]), &path);
        let mut id = 0;
        for a in path {
            id = t.child_by_action(id, a).expect("inserted");
        }
        assert_eq!(t.nodes[id].player, 1);
    }

    #[test]
    fn near_duplicates_are_replaced() {
        let root = Root::heads_up(3, 100, 1000, 10, 1);
        let t = Tree::build(&root, &cfg(&[0.5], &[]), &[Action::new(Kind::Bet, 52)]);
        let bets: Vec<i32> = t.children(0).map(|c| t.nodes[c].action).filter(|a| a.kind == Kind::Bet).map(|a| a.to).collect();
        assert_eq!(bets, vec![52]);
    }

    #[test]
    fn side_pots_with_three_different_stacks() {
        // A all-in for 50, B all-in for 120, C covers, a folded player put in 30.
        let l = side_pots(&[50, 120, 120], 0b111, &[30]);
        assert_eq!(l.len(), 2);
        assert_eq!((l[0].amount, l[0].eligible), (180.0, 0b111));
        assert_eq!((l[1].amount, l[1].eligible), (140.0, 0b110));
        // Folded chips above the live all-in level still go to the live player.
        let l = side_pots(&[50, 80], 0b01, &[]);
        assert_eq!(l.len(), 1);
        assert_eq!((l[0].amount, l[0].eligible), (130.0, 0b01));
    }

    #[test]
    fn unequal_stacks_never_bet_more_than_can_be_called() {
        let root = Root { street: 3, stacks: vec![1000, 60], contrib: vec![50, 50], dead: vec![], big_blind: 10, chip: 1 };
        let mut c = cfg(&[1.0], &[1.0]);
        c.sizes[3].jam_spr = 100.0;
        let t = Tree::build(&root, &c, &[]);
        for n in &t.nodes {
            assert!(n.action.to <= 60, "{:?}", n.action);
        }
    }

    #[test]
    fn short_all_in_does_not_reopen_the_betting() {
        let root = Root { street: 3, stacks: vec![1000, 130, 1000], contrib: vec![30; 3], dead: vec![], big_blind: 10, chip: 1 };
        let mut b = Betting::at_root(&root);
        b.apply(0, Action::new(Kind::Bet, 100));
        b.apply(1, Action::new(Kind::Raise, 130)); // all-in, 30 more: not a full raise
        assert!(b.can_raise(2), "player 2 has not acted yet");
        b.apply(2, Action::new(Kind::Call, 130));
        assert_eq!(b.next, Some(0));
        assert!(!b.can_raise(0), "player 0 already bet and faces less than a full raise");
        // A real raise by player 2 instead does reopen it.
        let mut b = Betting::at_root(&root);
        b.apply(0, Action::new(Kind::Bet, 100));
        b.apply(1, Action::new(Kind::Raise, 130));
        b.apply(2, Action::new(Kind::Raise, 260));
        assert!(b.can_raise(0));
    }

    #[test]
    fn three_way_round_closes_correctly() {
        let root = Root { street: 3, stacks: vec![500; 3], contrib: vec![30; 3], dead: vec![10], big_blind: 10, chip: 1 };
        let mut c = cfg(&[1.0], &[]);
        c.sizes[3].max_raises = 1;
        let t = Tree::build(&root, &c, &[]);
        // Check, bet, then the two others respond, including the first checker.
        let id = t.child_by_action(0, Action::new(Kind::Check, 0)).unwrap();
        let id = t.child_by_action(id, Action::new(Kind::Bet, 100)).unwrap();
        assert_eq!(t.nodes[id].player, 2);
        let id = t.child_by_action(id, Action::new(Kind::Fold, 0)).unwrap();
        assert_eq!(t.nodes[id].player, 0);
        let id = t.child_by_action(id, Action::new(Kind::Call, 100)).unwrap();
        assert_eq!(t.nodes[id].kind, NodeKind::Showdown);
        let term = &t.terminals[t.nodes[id].data as usize];
        assert_eq!(term.live, 0b011);
        assert_eq!(term.pot, 300.0);
    }
}
