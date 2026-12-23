//! Pots with three or more players: what it costs per decision to have only a
//! given amount of work, for several menus and both ways to go through the tree.
//! Two long solves with the richest menu play out some streets and judge what
//! the others would have done at every decision along the way. Each of them
//! values the choices of the other one, so that nobody profits from luck.
//! usage: crowd PLAYERS STREET JUDGE_WORK BOARDS WORK [MENU ...]
//! (work in millions). FOLLOW gives the settings of `SolverConfig::follow_all`
//! to be tried, and JUDGE the one of the judges. SKIP leaves out so many boards,
//! another SEED plays out other lines, and with SHOW every decision is printed.
use poker_engine::cards::*;
use poker_engine::rng::Rng;
use poker_engine::solver::*;
use poker_engine::street::Street;
use poker_engine::tree::*;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;
use std::time::Instant;

const BOARDS: [&str; 12] = [
    "Ks6d2c8h3s", "Ts9d8dQc2h", "Ah8h3s5cKd", "7d7c4sJh9s", "QhJh5c2h7d", "6s5s3dAcTs", "Kd9h4h4cJd", "8c5h2sTd6h", "AsKd7cQd3h", "Jc6c4dJs8c",
    "9s3h3d6hAd", "QcTc7h9c5s",
];
const BLIND: &str = "22-88,A2s-A9s,K2s-KTs,Q5s-QTs,J7s-JTs,T7s+,96s+,85s+,75s+,64s+,53s+,43s,A2o-A9o,K9o-KJo,Q9o+,J9o+,T9o,98o";
const CALLER: &str = "22-TT,A2s-AJs,K9s+,Q9s+,J9s+,T8s+,97s+,87s,76s,65s,54s,ATo-AQo,KJo+,QJo";
const OPENER: &str = "22+,A2s+,K9s+,Q9s+,J9s+,T8s+,98s,87s,76s,ATo+,KJo+,QJo";
const LINES: usize = 6;

/// From rich to lean. The first one is the judge's.
fn menus(street: usize, players: usize) -> Vec<(&'static str, TreeConfig)> {
    let (z, s) = (Sizes::none, Sizes::new);
    let make = |a: Sizes, b: Sizes, c: Sizes, k: u8| TreeConfig { sizes: [z(), a, b, c], bet_streets: k };
    let (turn, river) = (|| s(&[0.75], &[], 1, 0.9), || s(&[0.8], &[], 1, 0.9));
    match street {
        1 => {
            let mut v = vec![];
            if players < 6 {
                if players == 3 {
                    v.push(("three streets", make(s(&[0.33, 0.75], &[0.6], 2, 1.0), turn(), river(), 3)));
                }
                v.push(("two streets", make(s(&[0.33, 0.75], &[0.6], 2, 1.0), turn(), river(), 2)));
                v.push(("two sizes", make(s(&[0.33, 0.75], &[0.6], 2, 1.0), river(), river(), 1)));
            }
            v.push(("one size, two streets", make(s(&[0.75], &[0.6], 2, 1.0), turn(), river(), 2)));
            v.push(("one size", make(s(&[0.75], &[0.6], 2, 1.0), river(), river(), 1)));
            v.push(("no raises, two streets", make(s(&[0.75], &[], 1, 0.0), turn(), river(), 2)));
            v.push(("no raises", make(s(&[0.75], &[], 1, 0.0), river(), river(), 1)));
            v
        }
        2 => vec![
            ("two sizes, two streets", make(z(), s(&[0.5, 1.0], &[0.7], 2, 1.0), river(), 3)),
            ("two sizes", make(z(), s(&[0.5, 1.0], &[0.7], 2, 1.0), river(), 2)),
            ("one size, two streets", make(z(), s(&[1.0], &[0.7], 2, 1.0), river(), 3)),
            ("one size", make(z(), s(&[1.0], &[0.7], 2, 1.0), river(), 2)),
            ("no raises", make(z(), s(&[1.0], &[], 1, 0.0), river(), 2)),
        ],
        _ => vec![
            ("three sizes", make(z(), z(), s(&[0.33, 0.75, 1.5], &[0.8], 2, 2.0), 3)),
            ("two sizes", make(z(), z(), s(&[0.33, 0.75], &[0.8], 2, 1.2), 3)),
            ("one size", make(z(), z(), s(&[0.75], &[0.8], 2, 1.0), 3)),
            ("no raises", make(z(), z(), s(&[0.75], &[], 1, 0.0), 3)),
        ],
    }
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let number = |i: usize| a[i].parse::<usize>().unwrap();
    let (n, street, judge_work, boards) = (number(1), number(2), number(3) as f64 * 1e6, number(4));
    let work = number(5) as f64 * 1e6;
    let judge_follows: f64 = std::env::var("JUDGE").map_or(judge_work / 1500.0, |x| x.parse::<f64>().unwrap() * 1e6);
    let follow: Vec<f64> = std::env::var("FOLLOW").map_or(vec![2e6], |x| x.split(',').map(|y| y.parse::<f64>().unwrap() * 1e6).collect());
    let mut tries: Vec<(String, TreeConfig, f64, f64)> = vec![];
    for (name, m) in menus(street, n) {
        for &f in &follow {
            if a.len() == 6 || a[6..].iter().any(|x| x == name) {
                tries.push((format!("{name}, all up to {:.1}M", f / 1e6), m.clone(), f, work));
            }
        }
    }
    let judge = menus(street, n).remove(0).1;
    let skip: usize = std::env::var("SKIP").map_or(0, |x| x.parse().unwrap());
    let seed: u64 = std::env::var("SEED").map_or(1, |x| x.parse().unwrap());
    let boards = boards + skip;
    let next = AtomicUsize::new(skip);
    // Loss and number of decisions: without a bet, facing one, and more than that.
    let sums = Mutex::new(vec![[[0f64; 3]; 3]; tries.len()]);
    let info = Mutex::new(vec![(0f64, 0u32, 0usize); tries.len()]);
    std::thread::scope(|sc| {
        for _ in 0..2 {
            sc.spawn(|| loop {
                let i = next.fetch_add(1, Ordering::Relaxed);
                if i >= boards {
                    return;
                }
                let board = parse_cards(&BOARDS[i][..4 + 2 * street]).unwrap();
                let dead = cards_mask(&board);
                let ranges: Vec<Vec<f32>> = (0..n)
                    .map(|p| expand_range(&parse_range(if p == 0 { BLIND } else if p == 1 { OPENER } else { CALLER }).unwrap(), dead))
                    .collect();
                // Later streets begin with more in the middle.
                let put = [0, 500, 1100, 2400][street];
                let root = Root { street: street as u8, stacks: vec![20000 - put; n], contrib: vec![put; n], dead: vec![100], big_blind: 200, chip: 1 };
                let open = |m: &TreeConfig, follow: f64, seed: u64| {
                    let mut c = SolverConfig::new(m.clone());
                    (c.seed, c.track_values, c.tremble, c.follow_all) = (seed, true, 0.01, follow);
                    Street::new(root.clone(), &board, ranges.clone(), c, &[], &[])
                };
                let mut rng = Rng::new(i as u64 + seed);
                let mut judges = [open(&judge, judge_follows, 1), open(&judge, judge_follows, 99)];
                judges.iter_mut().for_each(|j| j.goes_back = true);
                let begin = Instant::now();
                let judge_rounds = (judge_work / judges[0].work()) as u32;
                judges.iter_mut().for_each(|j| j.run(judge_rounds));
                for _ in 0..LINES {
                    judges.iter_mut().for_each(|j| j.rewind(0));
                    let mut runs: Vec<Street> = tries.iter().map(|t| open(&t.1, t.2, 7)).collect();
                    for k in 0.. {
                        if !judges[0].is_decision(k) {
                            break;
                        }
                        if k > 0 {
                            judges.iter_mut().for_each(|j| j.run((judge_work / 3.0 / j.work()) as u32));
                        }
                        let (me, jacts, plan0) = judges[0].play(k);
                        let plan1 = judges[1].play(k).2;
                        let r = judges[0].ranges_after(k)[me].clone();
                        let ev = [judges[0].values(k), judges[1].values(k)];
                        let mass: f64 = r.iter().map(|&x| x as f64).sum();
                        let bets = judges[0].actions_before(k).filter(|x| x.1.kind.aggressive()).count();
                        let mut show = vec![];
                        for (t, s) in runs.iter_mut().enumerate() {
                            let rounds = ((tries[t].3 / s.work()) as u32).max(1);
                            let begin = Instant::now();
                            s.run(if k == 0 { rounds } else { rounds.div_ceil(2) });
                            if k == 0 {
                                let mut x = info.lock().unwrap();
                                x[t].0 += begin.elapsed().as_secs_f64();
                                x[t].1 += rounds;
                                x[t].2 = s.solver.tree.nodes.len();
                            }
                            let (_, acts, play) = s.play(k);
                            let mut loss = 0f64;
                            for (b, act) in jacts.iter().enumerate() {
                                // Options a lean menu does not have are never taken.
                                let at = acts.iter().position(|x| x == act);
                                for h in 0..NUM_COMBOS {
                                    let c = b * NUM_COMBOS + h;
                                    let mine = at.map_or(0.0, |x| play[x * NUM_COMBOS + h]);
                                    let best = 0.5 * (plan0[c] * ev[1][c] + plan1[c] * ev[0][c]);
                                    loss += (r[h] * (best - mine * 0.5 * (ev[0][c] + ev[1][c]))) as f64 / 200.0;
                                }
                            }
                            let mut x = sums.lock().unwrap();
                            x[t][bets.min(2)][0] += loss / mass;
                            x[t][bets.min(2)][1] += 1.0;
                            x[t][bets.min(2)][2] += (loss / mass) * (loss / mass);
                            if std::env::var("SHOW").is_ok() {
                                let often: Vec<String> = acts.iter().enumerate().map(|(x, a)| format!("{:?} {:.0}", a.kind, 100.0 * (0..NUM_COMBOS).map(|h| (r[h] * play[x * NUM_COMBOS + h]) as f64).sum::<f64>() / mass)).collect();
                                show.push(format!("  {:32} {:.3} {}", tries[t].0, loss / mass, often.join(", ")));
                            }
                        }
                        let share = |b: usize| (0..NUM_COMBOS).map(|h| (r[h] * plan0[b * NUM_COMBOS + h]) as f64).sum::<f64>() / mass;
                        let mut x = rng.f32() as f64;
                        let pick = (0..jacts.len()).find(|&b| { x -= share(b); x < 0.0 }).unwrap_or(0);
                        if !show.is_empty() {
                            let line: Vec<String> = judges[0].actions_before(k).map(|(_, a)| format!("{:?} {}", a.kind, a.to)).collect();
                            let often: Vec<String> = jacts.iter().enumerate().map(|(b, a)| format!("{:?} {} {:.0}", a.kind, a.to, 100.0 * share(b))).collect();
                            println!("{} [{}] judge: {}\n{}", BOARDS[i], line.join(", "), often.join(", "), show.join("\n"));
                        }
                        let taken = jacts[pick];
                        judges.iter_mut().for_each(|j| { j.push(taken, 0); });
                        runs.iter_mut().for_each(|s| { s.push(taken, 0); });
                    }
                }
                eprintln!("{} {:.0} s, judge {} rounds of {:.2}M, {} MB", BOARDS[i], begin.elapsed().as_secs_f64(), judge_rounds, judges[0].work() / 1e6, judges[0].solver.memory_bytes() >> 20);
            });
        }
    });
    println!("{n} players, street {street}, loss in bb per decision: all, without a bet, facing a bet, facing a raise");
    let info = info.into_inner().unwrap();
    for (t, x) in sums.into_inner().unwrap().iter().enumerate() {
        let (a, b, c) = x.iter().fold((0.0, 0.0, 0.0), |s, x| (s.0 + x[0], s.1 + x[1], s.2 + x[2]));
        let error = ((c / b - (a / b) * (a / b)) / b).sqrt();
        let part = |k: usize| format!("{:7.3} ({:.0})", x[k][0] / x[k][1].max(1.0), x[k][1]);
        let n = ((boards - skip) * LINES) as f64;
        println!("{:36} {:7.4} ±{:.3}  {} {} {}  {:7} nodes  {:5.0} rounds  {:.2} s", tries[t].0, a / b, error, part(0), part(1), part(2), info[t].2, info[t].1 as f64 / n, info[t].0 / n);
    }
}
