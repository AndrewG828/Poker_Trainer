//! What a flop is worth to somebody who knows how the other one plays, compared
//! with two players who play well from there on: same cards, same ranges. Says
//! how much more to put into a pot before the flop (`Style::edge`).
//! usage: edge STYLE FLOPS [ITERATIONS] [THREADS] [LINES], env CHARTS as for selfplay
use poker_engine::cards::*;
use poker_engine::charts::*;
use poker_engine::rng::Rng;
use poker_engine::session::*;
use poker_engine::solver::*;
use poker_engine::street::*;
use poker_engine::style::Style;
use poker_engine::tree::*;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

const BB: i32 = 200;

/// Name, whether the one who adapts has the button, and what happens before the
/// flop, in tenths of a big blind (0: call or check).
const LINES: [(&str, bool, &[i32]); 6] = [
    ("raised, in position", true, &[25, 0]),
    ("raised, out of position", false, &[25, 0]),
    ("reraised, in position", true, &[25, 90, 0]),
    ("reraised, out of position", false, &[25, 100, 0]),
    ("limped, in position", true, &[0, 0]),
    ("limped, out of position", false, &[0, 0]),
];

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
    let flops: usize = a[2].parse().unwrap();
    let iterations: u32 = a.get(3).map_or(400, |x| x.parse().unwrap());
    let threads: usize = a.get(4).map_or(1, |x| x.parse().unwrap());
    let lines: usize = a.get(5).map_or(LINES.len(), |x| x.parse().unwrap());
    let mut lib = Library::default();
    let dir = std::env::var("CHARTS").unwrap_or("target/charts".into());
    for f in std::fs::read_dir(dir).unwrap() {
        lib.add(Chart::from_bytes(&std::fs::read(f.unwrap().path()).unwrap()).unwrap());
    }
    for (name, has_button, line) in LINES.into_iter().take(lines) {
        let mut s = Session::new(&[100 * BB; 2], BB / 2, BB, 20, Limits::play(), 1);
        // The button acts first before the flop and last after it.
        let me = if has_button { s.to_act().unwrap() } else { 1 - s.to_act().unwrap() };
        s.set_styles((0..2).map(|i| (i != me).then_some(style)).collect(), 1 << me);
        for &to in line {
            let seat = s.to_act().unwrap();
            let bet = s.betting.bet;
            let a = match to {
                0 if s.betting.to_call(seat) > 0 => Action::new(Kind::Call, bet),
                0 => Action::new(Kind::Check, bet),
                x => Action::new(Kind::Raise, x * BB / 10),
            };
            while !s.locate(&lib, Some(a)) {
                s.run(20, s.done());
            }
            s.act(a, &lib);
        }
        let (mine, theirs) = (*s.class_range(me), *s.class_range(1 - me));
        let share = class_share(&[&theirs]);
        let pot = s.pot();
        let behind = 100 * BB - pot / 2;
        let next = AtomicUsize::new(0);
        // Per class: usual value, how much more, how often.
        let sums = Mutex::new([[0f64; 3]; 169]);
        std::thread::scope(|scope| {
            for _ in 0..threads {
                scope.spawn(|| loop {
                    let i = next.fetch_add(1, Ordering::Relaxed);
                    if i >= flops {
                        return;
                    }
                    let mut rng = Rng::new(77 + i as u64);
                    let mut board: Vec<Card> = vec![];
                    while board.len() < 3 {
                        let c = rng.below(52) as Card;
                        if !board.contains(&c) {
                            board.push(c);
                        }
                    }
                    let dead = cards_mask(&board);
                    // Every hand of mine gets an answer, without changing what I seem to hold.
                    let floor: Vec<f32> = mine.iter().map(|x| x.max(0.01)).collect();
                    let mut ranges = vec![expand_range(&floor.try_into().unwrap(), dead), expand_range(&theirs, dead)];
                    if me == 1 {
                        ranges.swap(0, 1);
                    }
                    let z = Sizes::none;
                    let tree = TreeConfig {
                        sizes: [z(), Sizes::new(&[0.33, 0.75], &[0.6], 2, 0.9), Sizes::new(&[0.7], &[0.7], 2, 0.9), Sizes::new(&[0.8], &[], 1, 0.9)],
                        bet_streets: 3,
                    };
                    let mut cfg = SolverConfig::new(tree);
                    cfg.track_values = true;
                    cfg.seed = i as u64;
                    let mut s = Street::new(Root::heads_up(1, pot, behind, BB, 20), &board, ranges, cfg, &[], &[]);
                    s.run(iterations);
                    let before = s.solver.hand_values(me);
                    let mut habits = [Habit::Shift(Shift::default()); 2];
                    habits[1 - me] = Habit::Style(style);
                    s.exploit(&habits, 1.0);
                    s.run(iterations * 2 / 3);
                    let after = s.solver.hand_values(me);
                    let mut all = sums.lock().unwrap();
                    for (k, &c) in s.solver.combos.iter().enumerate() {
                        let x = &mut all[CLASS_OF[c as usize] as usize];
                        let pot = pot as f64;
                        *x = [x[0] + before[k] as f64 / pot, x[1] + (after[k] - before[k]) as f64 / pot, x[2] + 1.0];
                    }
                });
            }
        });
        let all = sums.into_inner().unwrap();
        println!("{name}: pot {:.1} bb, {:.1} behind", pot as f32 / BB as f32, behind as f32 / BB as f32);
        let combos = |h: usize| poker_engine::equity169::tables().combos[h] as f64;
        // By what the hand would win at showdown.
        let mean = |keep: &dyn Fn(usize) -> bool, weigh: &dyn Fn(usize) -> f64, k: usize| {
            let (mut n, mut d) = (0.0, 0.0);
            for h in (0..169).filter(|&h| all[h][2] > 0.0 && keep(h)) {
                n += weigh(h) * all[h][k] / all[h][2];
                d += weigh(h);
            }
            n / d
        };
        let held = |h: usize| combos(h) * mine[h] as f64;
        println!("  what I hold: usual {:.3}, more {:+.3}", mean(&|_| true, &held, 0), mean(&|_| true, &held, 1));
        for (lo, hi) in [(0.0, 0.35), (0.35, 0.4), (0.4, 0.45), (0.45, 0.5), (0.5, 0.55), (0.55, 0.6), (0.6, 0.7), (0.7, 1.0)] {
            let inside = |h: usize| share[h] >= lo && share[h] < hi;
            if (0..169).any(inside) {
                println!("  equity {lo:.2}-{hi:.2}: usual {:.3}, more {:+.3}", mean(&inside, &combos, 0), mean(&inside, &combos, 1));
            }
        }
    }
}
