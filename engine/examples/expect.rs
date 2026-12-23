//! What the second engine expects of an opponent whose style it knows, next to
//! what that bot really does. Random hands, in which all players but one have the
//! style. That one plays well most of the time and does something odd now and then.
//! At each of their decisions after the flop two things are looked at: how often
//! they win against what the others can hold by now, and how the others react to
//! the best bet.
//!
//! No two calculations agree completely. So the last columns say how far apart
//! two bots of this style are that have thought about the same hand separately.
//! usage: expect STYLE HANDS [EFFORT] [THREADS] [PLAYERS] [ODD], env CHARTS as for
//! selfplay, ALL=1 to see every case
use poker_engine::cards::*;
use poker_engine::charts::*;
use poker_engine::rng::Rng;
use poker_engine::session::*;
use poker_engine::style::{styled, Moment, Style};
use poker_engine::tree::*;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

const BB: i32 = 200;

#[derive(Clone)]
enum Step {
    Act(Action),
    Cards(Vec<Card>),
}

fn ready(s: &mut Session, lib: &Library) {
    while !s.locate(lib, None) {
        s.run(20, 0.0);
    }
}

fn follow(s: &mut Session, lib: &Library, step: &Step) {
    match step {
        Step::Act(a) => {
            ready(s, lib);
            s.act(*a, lib);
        }
        Step::Cards(c) => s.deal(c),
    }
}

fn table(limits: Limits, effort: f32, players: usize, seed: u64) -> Session {
    Session::new(&vec![100 * BB; players], BB / 2, BB, 20, limits.with_effort(effort), seed)
}

/// What a bot with this style does with every hand at the open decision.
fn bot(s: &mut Session, lib: &Library, style: Style) -> Policy {
    let p = s.policy(lib, true, true).unwrap();
    let at = Moment { street: s.street, raises: s.line.raises as usize, pot: s.pot(), bb: s.bb };
    let limp_to = s.betting.call_to(p.seat);
    styled(p, style, at, limp_to)
}

/// How often somebody who holds `held` folds and raises.
fn reaction(p: &Policy, held: &[f32], other: usize) -> [f32; 2] {
    let (mut all, mut out) = (0f32, [0f32; 2]);
    for h in (0..NUM_COMBOS).filter(|&h| held[h] > 0.0 && combo_mask(h) & combo_mask(other) == 0) {
        let row = |keep: fn(Kind) -> bool| -> f32 {
            (0..p.actions.len()).filter(|&i| keep(p.actions[i].kind)).map(|i| p.freq[i * NUM_COMBOS + h]).sum()
        };
        all += held[h] * row(|_| true);
        out[0] += held[h] * row(|k| k == Kind::Fold);
        out[1] += held[h] * row(|k| k.aggressive());
    }
    out.map(|x| x / all.max(1e-9))
}

/// The bots of the style: how they see the hand, and what each may hold by now.
struct Bots {
    table: Session,
    held: Vec<Vec<f32>>,
}

impl Bots {
    fn new(seed: u64, effort: f32, players: usize) -> Bots {
        let mut table = table(Limits::play(), effort, players, seed);
        table.keep_all();
        Bots { table, held: vec![vec![1.0; NUM_COMBOS]; players] }
    }

    fn acts(&mut self, lib: &Library, style: Style, a: Action) {
        ready(&mut self.table, lib);
        let p = bot(&mut self.table, lib, style);
        let i = most_like(&a, &p.actions).expect("both know the same kinds of action");
        self.held[p.seat].iter_mut().zip(&p.freq[i * NUM_COMBOS..]).for_each(|(x, f)| *x *= f);
    }
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let style = match a[1].as_str() {
        "tag" => Style::Tag,
        "lag" => Style::Lag,
        "nit" => Style::Nit,
        "station" => Style::Station,
        "maniac" => Style::Maniac,
        other => panic!("{other}?"),
    };
    let hands: usize = a[2].parse().unwrap();
    let effort: f32 = a.get(3).map_or(1.0, |x| x.parse().unwrap());
    let threads: usize = a.get(4).map_or(1, |x| x.parse().unwrap());
    let players: usize = a.get(5).map_or(2, |x| x.parse().unwrap());
    let odd: f32 = a.get(6).map_or(0.35, |x| x.parse().unwrap());
    let mut lib = Library::default();
    let dir = std::env::var("CHARTS").unwrap_or("target/charts".into());
    for f in std::fs::read_dir(dir).unwrap() {
        lib.add(Chart::from_bytes(&std::fs::read(f.unwrap().path()).unwrap()).unwrap());
    }
    let next = AtomicUsize::new(0);
    let found: Mutex<Vec<Look>> = Mutex::default();
    std::thread::scope(|scope| {
        for _ in 0..threads {
            scope.spawn(|| loop {
                let d = next.fetch_add(1, Ordering::Relaxed);
                if d >= hands {
                    break;
                }
                let looks = play(&lib, style, effort, players, odd, d);
                found.lock().unwrap().extend(looks);
            });
        }
    });
    let found = found.into_inner().unwrap();
    println!("{hands} hands of {players} players, style {}. Points off on average (share off by more than 20):", a[1]);
    for (street, crowd) in [(1, false), (2, false), (3, false), (1, true), (2, true), (3, true)] {
        let looks: Vec<&Look> = found.iter().filter(|x| x.street == street && (x.others > 1) == crowd).collect();
        let bets: Vec<&Look> = looks.iter().copied().filter(|x| x.is_bet).collect();
        for (name, k, of) in [("win chance", 0, &looks), ("folds", 1, &bets), ("raises", 2, &bets)] {
            if of.is_empty() || crowd && k == 2 {
                continue;
            }
            let off = |i: usize| -> String {
                let d: Vec<f32> = of.iter().map(|x| 100.0 * (x.numbers[i][k] - x.numbers[1][k]).abs()).collect();
                let n = d.len().max(1) as f32;
                format!("{:4.1} ({:2.0}%)", d.iter().sum::<f32>() / n, 100.0 * d.iter().filter(|&&x| x > 20.0).count() as f32 / n)
            };
            let place = format!("{}{}", ["", "flop", "turn", "river"][street], if crowd { ", several others" } else { "" });
            println!("{place:21} {name:10} {:4} times: expected {} | balanced play {} | another bot {}", of.len(), off(0), off(2), off(3));
        }
    }
    if std::env::var("ALL").is_ok() {
        for x in &found {
            println!("ROW {} {} {} {} {:?}", x.deal, x.street, x.others, x.what, x.numbers);
        }
    }
}

/// One decision of the player without a style.
struct Look {
    deal: usize,
    street: usize,
    /// Opponents still in the hand.
    others: usize,
    what: String,
    is_bet: bool,
    /// The win chance now, how often everybody folds to the best bet, and how often
    /// a single opponent raises it. What is expected, what is true, what it would be
    /// against balanced play, and what other bots of the style do.
    numbers: [[f32; 3]; 4],
}

fn play(lib: &Library, style: Style, effort: f32, players: usize, odd: f32, d: usize) -> Vec<Look> {
    let mut rng = Rng::new(1000 + d as u64);
    let mut deck: Vec<Card> = (0..52).collect();
    for i in 0..2 * players + 5 {
        deck.swap(i, i + rng.below(52 - i as u32) as usize);
    }
    let me = d % players;
    let holes: Vec<usize> = (0..players).map(|i| combo_index(deck[2 * i], deck[2 * i + 1])).collect();
    let board = &deck[2 * players..];
    let mut scout = table(Limits::scout(), effort, players, 7);
    scout.set_styles((0..players).map(|i| (i != me).then_some(style)).collect(), 1 << me);
    scout.keep_hand(holes[me]);
    let mut bots = [Bots::new(1, effort, players), Bots::new(5, effort, players)];
    let mut steps: Vec<Step> = vec![];
    let mut out = vec![];
    loop {
        let s = &mut bots[0].table;
        let step = match s.to_act() {
            None if s.street == 3 || (0..players).filter(|&i| s.betting.is_live(i) && s.betting.behind(i) > 0).count() < 2 => return out,
            None => Step::Cards(if s.street == 0 { board[..3].to_vec() } else { vec![board[s.street + 2]] }),
            Some(seat) => {
                if seat == me && s.street > 0 {
                    let l = look(lib, style, effort, me, holes[me], &mut scout, &steps, &mut bots);
                    out.push(Look { deal: d, ..l });
                }
                let s = &mut bots[0].table;
                ready(s, lib);
                let p = if seat == me { s.policy(lib, true, true).unwrap() } else { bot(s, lib, style) };
                let sensible = (p.actions[0].kind == Kind::Fold) as usize;
                let i = if seat == me && (rng.below(10_000) as f32) < 10_000.0 * odd {
                    sensible + rng.below((p.actions.len() - sensible) as u32) as usize
                } else {
                    let mut x = rng.below(10_000) as f32 / 10_000.0;
                    let takes = |i: &usize| {
                        x -= p.freq[i * NUM_COMBOS + holes[seat]];
                        x < 0.0
                    };
                    (0..p.actions.len()).find(takes).unwrap_or(p.actions.len() - 1)
                };
                if seat != me {
                    bots.iter_mut().for_each(|b| b.acts(lib, style, p.actions[i]));
                }
                Step::Act(p.actions[i])
            }
        };
        bots.iter_mut().for_each(|b| follow(&mut b.table, lib, &step));
        follow(&mut scout, lib, &step);
        steps.push(step);
        // Without the player there is nothing left to look at.
        if !scout.betting.is_live(me) {
            return out;
        }
    }
}

/// How the others answer the last bet: everybody folds, and the first one raises.
fn answers(s: &mut Session, lib: &Library, style: Option<Style>, held: &dyn Fn(&mut Session, usize) -> Vec<f32>, me: usize, mine: usize) -> [f32; 2] {
    let (mut all_fold, mut raises) = (1.0, None);
    while let Some(seat) = s.to_act().filter(|&x| x != me) {
        ready(s, lib);
        let p = match style {
            Some(style) => bot(s, lib, style),
            None => s.policy(lib, true, false).unwrap(),
        };
        let [fold, raise] = reaction(&p, &held(s, seat), mine);
        all_fold *= fold;
        raises.get_or_insert(raise);
        s.act(p.actions[0], lib);
    }
    [all_fold, raises.unwrap_or(0.0)]
}

/// The decision in the eyes of somebody who knows the style, and what is true.
fn look(lib: &Library, style: Style, effort: f32, me: usize, mine: usize, scout: &mut Session, steps: &[Step], bots: &mut [Bots; 2]) -> Look {
    ready(scout, lib);
    let f = scout.facts(lib, mine, None);
    let others: Vec<usize> = (0..bots[0].held.len()).filter(|&i| i != me && scout.betting.is_live(i)).collect();
    let board = scout.board.clone();
    let wins = |held: &[Vec<f32>]| equity_vs_ranges(mine, &others.iter().map(|&i| &held[i][..]).collect::<Vec<_>>(), &board);
    ready(&mut bots[0].table, lib);
    let usual = bots[0].table.ranges_now();
    let mut numbers = [f.equity, wins(&bots[0].held), wins(&usual), wins(&bots[1].held)].map(|x| [x, 0.0, 0.0]);
    let best = (0..f.actions.len()).filter(|&i| f.response[i].is_some()).max_by(|&i, &j| f.ev[i].total_cmp(&f.ev[j]));
    if let Some(i) = best {
        let expected = f.response[i].unwrap();
        let bet = |seed: u64| {
            let mut s = table(Limits::play(), effort, bots[0].held.len(), seed);
            s.keep_all();
            steps.iter().chain(&[Step::Act(f.actions[i])]).for_each(|x| follow(&mut s, lib, x));
            s
        };
        let truly = |k: usize| {
            let held = &bots[k].held;
            move |_: &mut Session, seat: usize| held[seat].clone()
        };
        let reactions = [
            [expected.fold, expected.raise],
            answers(&mut bet(3), lib, Some(style), &truly(0), me, mine),
            answers(&mut bet(3), lib, None, &|s, seat| s.ranges_now().swap_remove(seat), me, mine),
            answers(&mut bet(11), lib, Some(style), &truly(1), me, mine),
        ];
        numbers.iter_mut().zip(reactions).for_each(|(n, [fold, raise])| *n = [n[0], fold, raise]);
    }
    let what = format!("pot {} to call {}, best {:?} {}", scout.pot(), scout.betting.to_call(me), best.map(|i| f.actions[i].kind), best.map_or(0, |i| f.actions[i].to));
    Look { deal: 0, street: scout.street, others: others.len(), what, is_bet: best.is_some(), numbers }
}
