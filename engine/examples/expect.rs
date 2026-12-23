//! What the second engine expects of an opponent whose style it knows, next to
//! what that bot really does. Random hands of two players. The one without a style
//! plays well most of the time and does something odd now and then. At each of
//! their decisions after the flop two things are looked at: how often they win
//! against what the bot can hold by now, and how the bot reacts to the best bet.
//!
//! No two calculations agree completely. So the last columns say how far apart
//! two bots of this style are that have thought about the same hand separately.
//! usage: expect STYLE HANDS [EFFORT] [THREADS] [ODD], env CHARTS as for selfplay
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

/// A session at the decision after these steps.
fn after(mut s: Session, lib: &Library, steps: &[Step]) -> Session {
    for step in steps {
        match step {
            Step::Act(a) => {
                ready(&mut s, lib);
                s.act(*a, lib);
            }
            Step::Cards(c) => s.deal(c),
        }
    }
    ready(&mut s, lib);
    s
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

/// One bot of the style: how it sees the hand, and what it may hold by now.
struct Bot {
    table: Session,
    held: Vec<f32>,
}

impl Bot {
    fn new(seed: u64, effort: f32) -> Bot {
        let mut table = Session::new(&[100 * BB; 2], BB / 2, BB, 20, Limits::play().with_effort(effort), seed);
        table.keep_all();
        Bot { table, held: vec![1.0; NUM_COMBOS] }
    }

    fn acts(&mut self, lib: &Library, style: Style, a: Action) {
        ready(&mut self.table, lib);
        let p = bot(&mut self.table, lib, style);
        let i = most_like(&a, &p.actions).expect("both know the same kinds of action");
        self.held.iter_mut().zip(&p.freq[i * NUM_COMBOS..]).for_each(|(x, f)| *x *= f);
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
    let odd: f32 = a.get(5).map_or(0.35, |x| x.parse().unwrap());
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
                let looks = play(&lib, style, effort, odd, d);
                found.lock().unwrap().extend(looks);
            });
        }
    });
    let found = found.into_inner().unwrap();
    println!("{hands} hands against a {}. Points off on average (share off by more than 20):", a[1]);
    for street in 1..4 {
        let looks: Vec<&Look> = found.iter().filter(|x| x.street == street).collect();
        let bets: Vec<&Look> = looks.iter().copied().filter(|x| x.is_bet).collect();
        for (name, k, of) in [("win chance", 0, &looks), ("folds", 1, &bets), ("raises", 2, &bets)] {
            let off = |i: usize| -> String {
                let d: Vec<f32> = of.iter().map(|x| 100.0 * (x.numbers[i][k] - x.numbers[1][k]).abs()).collect();
                let n = d.len().max(1) as f32;
                format!("{:4.1} ({:2.0}%)", d.iter().sum::<f32>() / n, 100.0 * d.iter().filter(|&&x| x > 20.0).count() as f32 / n)
            };
            println!("{:5} {:10} {:4} times: expected {} | balanced play {} | another bot {}", ["", "flop", "turn", "river"][street], name, of.len(), off(0), off(2), off(3));
        }
    }
    if std::env::var("ALL").is_ok() {
        for x in &found {
            println!("ROW {} {} {} {:?}", x.deal, x.street, x.what, x.numbers);
        }
    }
}

/// One decision of the player without a style.
struct Look {
    deal: usize,
    street: usize,
    what: String,
    is_bet: bool,
    /// The win chance now, and how often the best bet is answered by a fold and by
    /// a raise. What is expected, what is true, what it would be against balanced
    /// play, and what another bot of the style does.
    numbers: [[f32; 3]; 4],
}

fn play(lib: &Library, style: Style, effort: f32, odd: f32, d: usize) -> Vec<Look> {
    let mut rng = Rng::new(1000 + d as u64);
    let mut deck: Vec<Card> = (0..52).collect();
    for i in 0..9 {
        deck.swap(i, i + rng.below(52 - i as u32) as usize);
    }
    let me = d % 2;
    let (mine, theirs, board) = (combo_index(deck[0], deck[1]), combo_index(deck[2], deck[3]), &deck[4..9]);
    let mut bots = [Bot::new(1, effort), Bot::new(5, effort)];
    let mut steps: Vec<Step> = vec![];
    let mut out = vec![];
    loop {
        let s = &mut bots[0].table;
        let Some(seat) = s.to_act() else {
            if s.street == 3 || (0..2).any(|i| !s.betting.is_live(i) || s.betting.behind(i) == 0) {
                return out;
            }
            let cards = if s.street == 0 { board[..3].to_vec() } else { vec![board[s.street + 2]] };
            bots.iter_mut().for_each(|b| b.table.deal(&cards));
            steps.push(Step::Cards(cards));
            continue;
        };
        if seat == me && s.street > 0 {
            out.extend(look(lib, style, effort, me, mine, &steps, &bots).map(|x| Look { deal: d, ..x }));
        }
        let s = &mut bots[0].table;
        ready(s, lib);
        let p = if seat == me { s.policy(lib, true, true).unwrap() } else { bot(s, lib, style) };
        let sensible = (p.actions[0].kind == Kind::Fold) as usize;
        let mut x = rng.below(10_000) as f32 / 10_000.0;
        let i = if seat == me && x < odd {
            sensible + rng.below((p.actions.len() - sensible) as u32) as usize
        } else {
            let hand = if seat == me { mine } else { theirs };
            x = rng.below(10_000) as f32 / 10_000.0;
            (0..p.actions.len())
                .find(|&i| {
                    x -= p.freq[i * NUM_COMBOS + hand];
                    x < 0.0
                })
                .unwrap_or(p.actions.len() - 1)
        };
        for b in &mut bots {
            if seat != me {
                b.acts(lib, style, p.actions[i]);
            }
            ready(&mut b.table, lib);
            b.table.act(p.actions[i], lib);
        }
        steps.push(Step::Act(p.actions[i]));
    }
}

/// The decision in the eyes of somebody who knows the style, and what is true.
fn look(lib: &Library, style: Style, effort: f32, me: usize, mine: usize, steps: &[Step], bots: &[Bot; 2]) -> Option<Look> {
    let session = |limits: Limits, seed: u64| Session::new(&[100 * BB; 2], BB / 2, BB, 20, limits.with_effort(effort), seed);
    let mut scout = session(Limits::scout(), 7);
    scout.set_styles((0..2).map(|i| (i != me).then_some(style)).collect(), 1 << me);
    scout.keep_hand(mine);
    let mut scout = after(scout, lib, steps);
    let f = scout.facts(lib, mine, None);
    let seen = |seed: u64, then: Option<Action>| {
        let mut s = session(Limits::play(), seed);
        s.keep_all();
        let mut s = after(s, lib, steps);
        if let Some(a) = then {
            s.act(a, lib);
            ready(&mut s, lib);
        }
        s
    };
    let mut now = seen(3, None);
    let usual = now.ranges_now().swap_remove(1 - me);
    let wins = |held: &[f32]| equity_vs_ranges(mine, &[held], &now.board);
    let mut numbers = [f.equity, wins(&bots[0].held), wins(&usual), wins(&bots[1].held)].map(|x| [x, 0.0, 0.0]);
    let best = (0..f.actions.len()).filter(|&i| f.response[i].is_some()).max_by(|&i, &j| f.ev[i].total_cmp(&f.ev[j]));
    if let Some(i) = best {
        let expected = f.response[i].unwrap();
        let (mut one, mut other) = (seen(3, Some(f.actions[i])), seen(11, Some(f.actions[i])));
        let reactions = [
            [expected.fold, expected.raise],
            reaction(&bot(&mut one, lib, style), &bots[0].held, mine),
            reaction(&one.policy(lib, true, false).unwrap(), &one.ranges_now()[1 - me], mine),
            reaction(&bot(&mut other, lib, style), &bots[1].held, mine),
        ];
        numbers.iter_mut().zip(reactions).for_each(|(n, [fold, raise])| *n = [n[0], fold, raise]);
    }
    let what = format!("{} pot {} to call {}", steps.iter().filter(|x| matches!(x, Step::Act(_))).count(), now.pot(), now.betting.to_call(me));
    Some(Look { deal: 0, street: now.street, what, is_bet: best.is_some(), numbers })
}
