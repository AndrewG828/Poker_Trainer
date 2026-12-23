//! What the browser calls.
//!
//! Plain C functions, no glue code: numbers go in as arguments or through one
//! input buffer, and come back through two output buffers (`head`: 64-bit
//! floats, `bulk`: 32-bit floats). One WebAssembly instance is one brain; the
//! app runs two, one that plays for the bots and one that looks over the
//! player's shoulder.
//!
//! Seats are the engine's: small blind first, button last (heads-up: big blind,
//! button). Money is in whole chips of the table (cents). Nothing here blocks
//! for long: the caller repeats `run` in small helpings and keeps the time.

use crate::brain::{Brain, Player};
use crate::cards::{combo_index, Card, NUM_COMBOS};
use crate::charts::{Chart, CHART_BB};
use crate::equity169::N;
use crate::eval::{eval_suits, Suits};
use crate::session::{Limits, Source};
use crate::street::Facts;
use crate::style::Style;
use crate::tracker::{Tracker, KEYS};
use crate::tree::{Action, Kind};
use std::cell::RefCell;

struct Api {
    brain: Brain,
    input: Vec<u8>,
    head: Vec<f64>,
    bulk: Vec<f32>,
    bytes: Vec<u8>,
}

thread_local! {
    static API: RefCell<Api> = RefCell::new(Api {
        brain: Brain::new(Limits::play()),
        input: vec![],
        head: vec![],
        bulk: vec![],
        bytes: vec![],
    });
    static FAULT: RefCell<String> = const { RefCell::new(String::new()) };
}

fn with<T>(f: impl FnOnce(&mut Api) -> T) -> T {
    API.with(|a| f(&mut a.borrow_mut()))
}

fn wanted(kind: i32, to: i32) -> Option<Action> {
    (kind >= 0).then(|| Action::new(Kind::from_u8(kind as u8), to))
}

/// Starts from nothing. `role` is 0 for the bots, 1 for the coach, who works more
/// accurately, and 2 for a scout: adaptive players then know how everybody with
/// a style plays, and `facts` says what is best against them. `effort` is
/// normally 1; less makes everything quicker and less accurate.
#[no_mangle]
pub extern "C" fn init(role: u32, effort: f32) {
    std::panic::set_hook(Box::new(|p| {
        FAULT.with(|f| *f.borrow_mut() = p.to_string());
    }));
    let limits = [Limits::play, Limits::review, Limits::scout][role.min(2) as usize]();
    with(|a| {
        a.brain = Brain::new(limits.with_effort(effort));
        a.brain.open_book = role == 2;
    });
}

/// Where to put `len` bytes of input for the next call.
#[no_mangle]
pub extern "C" fn input(len: usize) -> *mut u8 {
    with(|a| {
        // Eight spare bytes keep 32-bit views aligned.
        a.input.resize(len + 8, 0);
        let p = a.input.as_mut_ptr();
        unsafe { p.add(p.align_offset(8)) }
    })
}

fn taken(a: &Api, len: usize) -> Vec<u8> {
    let p = a.input.as_ptr();
    let skip = p.align_offset(8);
    a.input[skip..skip + len].to_vec()
}

#[no_mangle]
pub extern "C" fn head_ptr() -> *const f64 {
    with(|a| a.head.as_ptr())
}
#[no_mangle]
pub extern "C" fn head_len() -> usize {
    with(|a| a.head.len())
}
#[no_mangle]
pub extern "C" fn bulk_ptr() -> *const f32 {
    with(|a| a.bulk.as_ptr())
}
#[no_mangle]
pub extern "C" fn bulk_len() -> usize {
    with(|a| a.bulk.len())
}
#[no_mangle]
pub extern "C" fn bytes_ptr() -> *const u8 {
    with(|a| a.bytes.as_ptr())
}
/// What went wrong, after a call has trapped.
#[no_mangle]
pub extern "C" fn fault_ptr() -> *const u8 {
    FAULT.with(|f| f.borrow().as_ptr())
}
#[no_mangle]
pub extern "C" fn fault_len() -> usize {
    FAULT.with(|f| f.borrow().len())
}

/// Adds the chart in the input buffer. Returns 0 if it cannot be read.
#[no_mangle]
pub extern "C" fn add_chart(len: usize) -> u32 {
    with(|a| match Chart::from_bytes(&taken(a, len)) {
        Some(c) => {
            a.brain.lib.add(c);
            1
        }
        None => 0,
    })
}

// ---------------------------------------------------------------------- a hand

/// Input: 32-bit integers `n, small blind, big blind, chip`, then per seat
/// `stack, style (-1 for the player), id low, id high`.
#[no_mangle]
pub extern "C" fn start(seed: u32) {
    with(|a| {
        let head = taken(a, 16);
        let at = |b: &[u8], i: usize| i32::from_le_bytes(b[4 * i..4 * i + 4].try_into().unwrap());
        let n = at(&head, 0) as usize;
        let b = taken(a, 16 + 16 * n);
        let mut stacks = vec![];
        let mut players = vec![];
        for i in 0..n {
            let k = 4 + 4 * i;
            stacks.push(at(&b, k));
            let style = at(&b, k + 1);
            players.push(Player {
                id: at(&b, k + 2) as u32 as u64 | (at(&b, k + 3) as u32 as u64) << 32,
                style: (style >= 0).then(|| Style::from_u8(style as u8)),
            });
        }
        a.brain.new_hand(&stacks, at(&b, 1), at(&b, 2), at(&b, 3), players, seed as u64);
    })
}

#[no_mangle]
pub extern "C" fn act(kind: u32, to: i32) {
    with(|a| a.brain.act(Action::new(Kind::from_u8(kind as u8), to)));
}

/// Whether the bots remember what happens from here on. Switched off while a
/// hand is played again.
#[no_mangle]
pub extern "C" fn watch(on: u32) {
    with(|a| a.brain.watching = on != 0);
}

/// New board cards. Unused ones are 255.
#[no_mangle]
pub extern "C" fn deal(c1: u32, c2: u32, c3: u32) {
    let cards: Vec<Card> = [c1, c2, c3].into_iter().filter(|&c| c < 52).map(|c| c as Card).collect();
    with(|a| a.brain.deal(&cards));
}

/// Seat to act, or -1.
#[no_mangle]
pub extern "C" fn to_act() -> i32 {
    with(|a| a.brain.session.as_ref().and_then(|s| s.to_act()).map_or(-1, |s| s as i32))
}

/// What the player to act may do, so that the app can check that both sides play
/// by the same rules. Head: `pot, chips to call, smallest and largest raise`,
/// where 0 and 0 mean no raise. Returns 0 if nobody is to act.
#[no_mangle]
pub extern "C" fn legal() -> u32 {
    with(|a| {
        let Some((b, pot)) = a.brain.session.as_ref().map(|s| (&s.betting, s.pot())) else { return 0 };
        let Some(i) = b.next else { return 0 };
        let most = b.max_to(i);
        let raise = if b.can_raise(i) { [b.min_raise_to(i).min(most), most] } else { [0, 0] };
        a.head = [pot, b.to_call(i), raise[0], raise[1]].map(|x| x as f64).to_vec();
        1
    })
}

/// The bot to act looks at its two cards.
#[no_mangle]
pub extern "C" fn look(c1: u32, c2: u32) {
    with(|a| a.brain.look(combo_index(c1 as Card, c2 as Card)));
}

/// The coach's player holds these cards for the whole hand.
#[no_mangle]
pub extern "C" fn keep(c1: u32, c2: u32) {
    with(|a| {
        if let Some(s) = a.brain.session.as_mut() {
            s.keep_hand(combo_index(c1 as Card, c2 as Card));
        }
    });
}

/// 1 when the strategy for the player to act is good enough. `kind` and `to`
/// name an action that has to be among the options, or -1.
#[no_mangle]
pub extern "C" fn ready(kind: i32, to: i32) -> u32 {
    with(|a| {
        let Brain { session, lib, .. } = &mut a.brain;
        session.as_mut().is_none_or(|s| s.locate(lib, wanted(kind, to))) as u32
    })
}

/// Improves the current strategy. `progress` (0 to 1) is how much of the time
/// available is gone.
#[no_mangle]
pub extern "C" fn run(iterations: u32, progress: f32) {
    with(|a| a.brain.run(iterations, progress));
}

#[no_mangle]
pub extern "C" fn iterations() -> u32 {
    with(|a| a.brain.session.as_ref().map_or(0, |s| s.iterations()))
}
/// Iterations after which this share of the usual work is done.
#[no_mangle]
pub extern "C" fn enough(share: f32) -> u32 {
    with(|a| a.brain.session.as_ref().map_or(0, |s| s.enough(share)))
}
/// Share of the usual work that is done.
#[no_mangle]
pub extern "C" fn done() -> f32 {
    with(|a| a.brain.session.as_ref().map_or(1.0, |s| s.done()))
}
/// Rough work per iteration, for a first guess of how many fit into a slice.
#[no_mangle]
pub extern "C" fn weight() -> f64 {
    with(|a| a.brain.session.as_ref().map_or(0.0, |s| s.weight()))
}

/// 1 if every action moves the work on to what comes after it: a decision then
/// has to be looked at while it is open.
#[no_mangle]
pub extern "C" fn focuses() -> u32 {
    with(|a| a.brain.session.as_ref().is_some_and(|s| s.has_crowd()) as u32)
}

// ----------------------------------------------------------------------- play

/// Decides for the bot to act. Head: `kind, to, source (0 chart, 1 solver),
/// habit (-1 none), its strength, options`, then `kind, to, frequency` per
/// option. Returns 0 if nobody is to act.
#[no_mangle]
pub extern "C" fn decide(c1: u32, c2: u32, dice: f32) -> u32 {
    with(|a| {
        let Some(d) = a.brain.decide(combo_index(c1 as Card, c2 as Card), dice) else { return 0 };
        let (key, strength) = d.lean.map_or((-1.0, 0.0), |(k, s)| (k as u8 as f64, s as f64));
        a.head = vec![
            d.action.kind as u8 as f64,
            d.action.to as f64,
            (d.source == Source::Solver) as u8 as f64,
            key,
            strength,
            d.mix.len() as f64,
        ];
        for (x, f) in &d.mix {
            a.head.extend([x.kind as u8 as f64, x.to as f64, *f as f64]);
        }
        1
    })
}

/// How strongly adaptive bots use what they know about people, 0 to 1.
#[no_mangle]
pub extern "C" fn strength(x: f32) {
    with(|a| a.brain.strength = x.clamp(0.0, 1.0));
}

/// Head: `observed, expected, chances, shift, trust` for each of the 13 habits.
#[no_mangle]
pub extern "C" fn tendencies(lo: u32, hi: u32) {
    with(|a| {
        a.head.clear();
        if let Some(r) = a.brain.memory.get(lo as u64 | (hi as u64) << 32) {
            for k in 0..KEYS {
                let t = r.tendency(k);
                a.head.extend([t.observed, t.expected, t.chances, t.shift, t.trust].map(|x| x as f64));
            }
        }
    })
}

/// Everything remembered about people; read it at `bytes_ptr`.
#[no_mangle]
pub extern "C" fn save_memory() -> usize {
    with(|a| {
        a.bytes = a.brain.memory.to_bytes();
        a.bytes.len()
    })
}

#[no_mangle]
pub extern "C" fn load_memory(len: usize) {
    with(|a| a.brain.memory = Tracker::from_bytes(&taken(a, len)));
}

// ---------------------------------------------------------------------- coach

fn put_facts(a: &mut Api, f: Facts, source: Source, players: usize, each: Vec<f32>) {
    let n = f.reach.len();
    let k = f.actions.len();
    a.head = vec![
        f.actor as f64,
        f.pot as f64,
        f.to_call as f64,
        f.equity as f64,
        f.range_equity as f64,
        (source == Source::Solver) as u8 as f64,
        players as f64,
        n as f64,
        k as f64,
    ];
    for i in 0..k {
        let r = f.response[i];
        let x = r.unwrap_or_default();
        a.head.extend([f.actions[i].kind as u8 as f64, f.actions[i].to as f64]);
        a.head.extend(
            [f.freq[i], f.ev[i], f.noise[i], f.range_freq[i], r.is_some() as u8 as f32, x.fold, x.raise, x.equity_called, x.equity_folded]
                .map(|x| x as f64),
        );
    }
    a.head.extend(each.iter().map(|&x| x as f64));
    a.bulk.clear();
    a.bulk.reserve((2 * n + k) * NUM_COMBOS);
    f.reach.iter().for_each(|r| a.bulk.extend(r));
    f.equities.iter().for_each(|r| a.bulk.extend(r));
    a.bulk.extend(&f.strategy);
}

/// Facts about a decision, seen from two cards. Before the flop: the decision to
/// be made now, with `kind` and `to` (or -1) among the options. After it: the
/// decision that followed the first `upto` actions of the current street (-1:
/// the one to be made now). Returns 0 if there is no such decision.
///
/// Head: `seat, pot, to call, equity, range equity, source, players in the
/// solve, seats, options`, then per option `kind, to, frequency, value, error,
/// range frequency, has response, fold, raise, equity when called, equity when
/// folded`, and before the flop the equity against each seat alone. Bulk, 1326
/// numbers each: reach per seat, equity per seat, strategy per option.
#[no_mangle]
pub extern "C" fn facts(upto: i32, c1: u32, c2: u32, kind: i32, to: i32) -> u32 {
    with(|a| {
        let combo = combo_index(c1 as Card, c2 as Card);
        let Brain { session, lib, .. } = &mut a.brain;
        let Some(s) = session.as_mut() else { return 0 };
        let (f, players) = if s.street == 0 {
            if s.to_act().is_none() {
                return 0;
            }
            (s.facts(lib, combo, wanted(kind, to)), s.betting.live_count())
        } else {
            let at = if upto < 0 { s.street_len() } else { upto as usize };
            if !s.is_decision(at) {
                return 0;
            }
            (s.facts_at(at, combo), s.players_in_solve())
        };
        let (source, each) = (s.source(), s.against_each(f.actor, combo));
        put_facts(a, f, source, players, each);
        1
    })
}

/// Chance of two cards to win at showdown against everybody's range right now.
#[no_mangle]
pub extern "C" fn hand_equity(seat: u32, c1: u32, c2: u32) -> f64 {
    with(|a| a.brain.session.as_mut().map_or(-1.0, |s| s.hand_equity(seat as usize, combo_index(c1 as Card, c2 as Card)) as f64))
}

/// Exact chances with all cards known. Input: two bytes per player, then the
/// board. Head: `share of the pot, wins, ties` per player.
#[no_mangle]
pub extern "C" fn odds(players: usize, board: usize) {
    with(|a| {
        let b = taken(a, 2 * players + board);
        a.head = exact_odds(&b[..2 * players], &b[2 * players..]);
    })
}

fn exact_odds(holes: &[u8], board: &[u8]) -> Vec<f64> {
    let n = holes.len() / 2;
    let base = Suits::from_cards(board);
    let hands: Vec<Suits> = (0..n).map(|i| base.with2(holes[2 * i], holes[2 * i + 1])).collect();
    let rest: Vec<Card> = (0..52).filter(|c| !holes.contains(c) && !board.contains(c)).collect();
    let mut out = vec![0f64; 3 * n];
    let mut count = 0u32;
    let mut pick = vec![];
    fn go(rest: &[Card], from: usize, need: usize, pick: &mut Vec<Card>, visit: &mut dyn FnMut(&[Card])) {
        if need == 0 {
            return visit(pick);
        }
        for i in from..=rest.len() - need {
            pick.push(rest[i]);
            go(rest, i + 1, need - 1, pick, visit);
            pick.pop();
        }
    }
    go(&rest, 0, 5 - board.len(), &mut pick, &mut |extra| {
        let mut v = [0u32; 8];
        for (x, h) in v.iter_mut().zip(&hands) {
            let mut s = *h;
            extra.iter().for_each(|&c| s.add(c));
            *x = eval_suits(&s);
        }
        let best = *v[..n].iter().max().unwrap();
        let winners = v[..n].iter().filter(|&&x| x == best).count();
        for i in (0..n).filter(|&i| v[i] == best) {
            out[3 * i] += 1.0 / winners as f64;
            out[3 * i + if winners == 1 { 1 } else { 2 }] += 1.0;
        }
        count += 1;
    });
    out.iter_mut().for_each(|x| *x /= count as f64);
    out
}

// --------------------------------------------------------------------- charts

/// Head: `players, depth in big blinds` for every chart loaded.
#[no_mangle]
pub extern "C" fn charts() {
    with(|a| a.head = a.brain.lib.charts.iter().flat_map(|c| [c.players as f64, c.depth_bb as f64]).collect())
}

/// Follows a line through the chart for this table size and depth. Input: one
/// letter per action, f(old), c(all or check), r(aise), a(ll-in). Returns 0 if
/// the line is not in the chart, 1 if somebody is to act, 2 if the line is over.
///
/// Head: `seat, depth of the chart, options`, then per option `kind, to in big
/// blinds, all-in, more to see`. Bulk, 169 numbers each: how much of every hand
/// gets here, strategy per option, value per option in big blinds.
#[no_mangle]
pub extern "C" fn chart(players: usize, depth: f32, len: usize) -> u32 {
    with(|a| {
        let line = taken(a, len);
        let Some(c) = a.brain.lib.nearest(players, depth) else { return 0 };
        let Some(mut id) = c.start(players) else { return 0 };
        let all_in = |x: &Action| x.kind.aggressive() && x.to as f32 >= 0.98 * c.depth_bb * CHART_BB as f32;
        let mut reach = vec![[1f32; N]; c.players];
        for (k, t) in line.iter().enumerate() {
            let nd = &c.nodes[id];
            let hit = |x: &Action| match t {
                b'f' => x.kind == Kind::Fold,
                b'c' => matches!(x.kind, Kind::Call | Kind::Check),
                b'a' => all_in(x),
                b'r' => x.kind.aggressive() && !all_in(x),
                _ => false,
            };
            let Some(i) = nd.actions.iter().position(hit) else { return 0 };
            let s = nd.strategy();
            let r = &mut reach[nd.player as usize];
            (0..N).for_each(|h| r[h] *= s[i][h]);
            id = nd.child[i] as usize;
            if id == 0 {
                a.head = vec![-1.0, c.depth_bb as f64, 0.0];
                a.bulk.clear();
                return if k + 1 == len { 2 } else { 0 };
            }
        }
        let nd = &c.nodes[id];
        // Seats count from the small blind; missing players sat right after it.
        let seat = nd.player as usize;
        let seat = if seat < 2 || c.players == players { seat } else { seat + players - c.players };
        a.head = vec![seat as f64, c.depth_bb as f64, nd.actions.len() as f64];
        for (x, &child) in nd.actions.iter().zip(&nd.child) {
            a.head.extend([x.kind as u8 as f64, x.to as f64 / CHART_BB as f64, all_in(x) as u8 as f64, (child != 0) as u8 as f64]);
        }
        a.bulk = reach[nd.player as usize].to_vec();
        nd.strategy().iter().for_each(|r| a.bulk.extend(r));
        nd.values().iter().for_each(|r| a.bulk.extend(r));
        1
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cards::parse_cards;

    #[test]
    fn known_all_in_odds() {
        let c = |s: &str| parse_cards(s).unwrap();
        let o = exact_odds(&c("As Ah Kd Kc"), &[]);
        // Published: aces win 81.06%, kings 18.55%, the rest are ties.
        assert!((o[1] - 0.8106).abs() < 1e-4 && (o[4] - 0.1855).abs() < 1e-4, "{o:?}");
        assert!((o[0] + o[3] - 1.0).abs() < 1e-9);
        // Flush draw against top pair with one card to come: nine clean outs of 44.
        let o = exact_odds(&c("Ah 5h Kd Qc"), &c("Kh 9h 2s 7c"));
        assert!((o[1] - 12.0 / 44.0).abs() < 1e-9, "nine hearts and three aces: {o:?}");
        let o = exact_odds(&c("2c 2d 3c 3d 4c 4d"), &c("As Ks Qs Js Ts"));
        assert!(o.chunks(3).all(|x| (x[0] - 1.0 / 3.0).abs() < 1e-9 && x[1] == 0.0 && x[2] == 1.0));
    }

    /// A whole hand through the same calls the browser makes.
    #[test]
    fn a_hand_through_the_browser_interface() {
        init(0, 1.0);
        let put = |v: &[i32]| {
            let p = input(4 * v.len()) as *mut i32;
            unsafe { std::slice::from_raw_parts_mut(p, v.len()).copy_from_slice(v) };
        };
        // Three seats: small blind (player), big blind (bot), button (bot).
        put(&[3, 50, 100, 10, 10_000, -1, 1, 0, 10_000, 0, 2, 0, 10_000, 5, 3, 0]);
        start(7);
        let think = || {
            while ready(-1, -1) == 0 {
                run(20, 0.0);
            }
        };
        assert_eq!(to_act(), 2);
        think();
        assert_eq!(decide(51, 50, 0.4), 1);
        let first = with(|a| a.head.clone());
        assert!(first[0] >= 2.0, "ace-ace is not folded");
        act(4, 250);
        think();
        keep(47, 46);
        assert_eq!(facts(-1, 47, 46, 4, 1200), 1);
        with(|a| {
            assert_eq!(a.head[0], 0.0);
            assert_eq!(a.head[1], 400.0);
            assert_eq!(a.head[2], 200.0);
            let k = a.head[8] as usize;
            // One number per seat: nothing against oneself, kings do well against both.
            assert_eq!(a.head.len(), 9 + 11 * k + 3);
            let each = &a.head[9 + 11 * k..];
            assert!(each[0] == 0.0 && each[1] > 0.3 && each[2] > 0.3, "{each:?}");
            assert_eq!(a.bulk.len(), (6 + k) * NUM_COMBOS);
        });
        act(4, 1200);
        act(0, 100);
        act(2, 1200);
        assert_eq!(to_act(), -1);
        deal(0, 21, 35);
        assert_eq!(to_act(), 0);
        think();
        act(1, 0);
        act(3, 1000);
        assert_eq!(facts(0, 47, 46, -1, -1), 1);
        assert_eq!(facts(2, 47, 46, -1, -1), 1);
        assert!(with(|a| a.head[3]) > 0.4, "kings are fine against somebody who bets 40% of the pot");
        assert_eq!(facts(3, 47, 46, -1, -1), 0);
        assert!(save_memory() > 0);
        tendencies(1, 0);
        assert_eq!(with(|a| a.head.len()), 5 * KEYS);
    }
}
