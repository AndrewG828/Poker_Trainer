//! What it costs to decide on the flop with a lean look-ahead: strategies from
//! several menus and iteration counts, judged by the values of a much richer
//! solve. Button against big blind, 5.5 bb pot, 97.5 bb behind.
//! usage: menus ITERATIONS_OF_THE_JUDGE
use poker_engine::cards::*;
use poker_engine::solver::*;
use poker_engine::street::Street;
use poker_engine::tree::*;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;
use std::time::Instant;

const BOARDS: [&str; 6] = ["Ks6d2c", "Ts9d8d", "Ah8h3s", "7d7c4s", "QhJh5c", "6s5s3d"];

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let judge_it: u32 = a[1].parse().unwrap();
    let ip = parse_range("22+,A2s+,K2s+,Q2s+,J4s+,T6s+,96s+,85s+,74s+,64s+,53s+,43s,A5o+,K8o+,Q9o+,J9o+,T9o,98o").unwrap();
    let mut oop = parse_range("22+,A2s+,K2s+,Q2s+,J4s+,T6s+,95s+,85s+,74s+,64s+,53s+,A2o+,K5o+,Q8o+,J8o+,T8o+,97o+,87o").unwrap();
    for (h, w) in [("AA", 0.0), ("KK", 0.0), ("QQ", 0.0), ("JJ", 0.0), ("AKs", 0.0), ("AKo", 0.0), ("AQs", 0.0), ("TT", 0.33), ("A5o", 0.13), ("A5s", 0.31)] {
        oop[class_from_name(h).unwrap()] = w;
    }
    let z = Sizes::none;
    let s = Sizes::new;
    let make = |b: Sizes, c: Sizes, k: u8| TreeConfig { sizes: [z(), s(&[0.33, 0.75], &[0.6], 3, 1.0), b, c], bet_streets: k };
    let judge = make(s(&[0.33, 0.75, 1.3], &[0.7], 3, 1.5), s(&[0.4, 0.8, 1.5], &[0.8], 2, 1.5), 3);
    let coach = make(s(&[0.6, 1.2], &[0.7], 2, 0.9), s(&[0.75, 1.3], &[0.8], 2, 0.9), 3);
    let lean1 = make(s(&[0.75], &[0.7], 2, 0.9), s(&[0.8], &[], 1, 0.9), 3);
    let lean2 = make(s(&[0.75], &[], 1, 0.9), s(&[0.8], &[], 1, 0.9), 3);
    let two = make(s(&[0.75], &[], 1, 0.9), s(&[0.8], &[], 1, 0.9), 2);
    let tries: Vec<(&str, TreeConfig, u32)> = vec![
        ("judge again (other cards)", judge.clone(), judge_it / 2),
        ("coach 1000", coach.clone(), 1000),
        ("coach 400", coach.clone(), 400),
        ("coach 200", coach.clone(), 200),
        ("lean1 700", lean1.clone(), 700),
        ("lean1 300", lean1.clone(), 300),
        ("lean2 700", lean2.clone(), 700),
        ("lean2 300", lean2.clone(), 300),
        ("lean2 150", lean2.clone(), 150),
        ("bets on two streets 700", two.clone(), 700),
    ];
    let next = AtomicUsize::new(0);
    // Per attempt and decision: chance to get there times loss, chance, time.
    let sums = Mutex::new(vec![[[0f64; 2]; 5]; tries.len()]);
    let times = Mutex::new(vec![0f64; tries.len()]);
    std::thread::scope(|sc| {
        for _ in 0..3 {
            sc.spawn(|| loop {
                let i = next.fetch_add(1, Ordering::Relaxed);
                if i >= BOARDS.len() {
                    return;
                }
                let board = parse_cards(BOARDS[i]).unwrap();
                let dead = cards_mask(&board);
                let ranges = vec![expand_range(&oop, dead), expand_range(&ip, dead)];
                let root = Root::heads_up(1, 1100, 19500, 200, 1);
                let solve = |m: &TreeConfig, it: u32, seed: u64| {
                    let mut c = SolverConfig::new(m.clone());
                    c.seed = seed;
                    c.track_values = true;
                    c.tremble = 0.01;
                    let mut s = Street::new(root.clone(), &board, ranges.clone(), c, &[], &[]);
                    s.run(it);
                    s
                };
                let mut j = solve(&judge, judge_it, 1);
                let (_, first, _) = j.play(0);
                let check = first[0];
                j.push(check, u32::MAX);
                let (_, bets, _) = j.play(1);
                let (small, large) = (bets[1], bets[2]);
                j.push(small, u32::MAX);
                let (_, answers, _) = j.play(2);
                let raise = *answers.last().unwrap();
                let lines: [Vec<Action>; 5] = [vec![], vec![check], vec![check, small], vec![check, large], vec![check, small, answers[2.min(answers.len() - 1)]]];
                let _ = raise;
                let mut view = vec![];
                for l in &lines {
                    j.rewind(0);
                    l.iter().for_each(|&a| { j.push(a, u32::MAX); });
                    let (me, acts, play) = j.play(l.len());
                    let reach = j.ranges_after(l.len());
                    view.push((me, acts, play, j.values(l.len()), reach));
                }
                for (t, (_, m, it)) in tries.iter().enumerate() {
                    let begin = Instant::now();
                    let mut s = solve(m, *it, 77);
                    times.lock().unwrap()[t] += begin.elapsed().as_secs_f64();
                    for (k, l) in lines.iter().enumerate() {
                        s.rewind(0);
                        l.iter().for_each(|&a| { s.push(a, u32::MAX); });
                        let (me, acts, play) = s.play(l.len());
                        let (jme, jacts, jplay, ev, reach) = &view[k];
                        assert_eq!(me, *jme);
                        assert_eq!(&acts, jacts, "{} {l:?}", tries[t].0);
                        let r = &reach[me];
                        let (mut loss, mut mass) = (0f64, 0f64);
                        for h in 0..NUM_COMBOS {
                            for a in 0..acts.len() {
                                let at = a * NUM_COMBOS + h;
                                loss += (r[h] * (jplay[at] - play[at]) * ev[at]) as f64 / 200.0;
                            }
                            mass += r[h] as f64;
                        }
                        // How often this decision comes up, as a share of flops.
                        let all: f64 = ranges[me].iter().map(|&x| x as f64).sum();
                        let other: f64 = reach[1 - me].iter().map(|&x| x as f64).sum::<f64>() / ranges[1 - me].iter().map(|&x| x as f64).sum::<f64>();
                        let mut x = sums.lock().unwrap();
                        x[t][k][0] += loss / all * other;
                        x[t][k][1] += mass / all * other;
                    }
                }
            });
        }
    });
    let n = BOARDS.len() as f64;
    let (sums, times) = (sums.into_inner().unwrap(), times.into_inner().unwrap());
    println!("loss in bb per flop (and per decision): BB first, BTN after check, BB vs small, BB vs large, BTN vs raise");
    for (t, (name, _, _)) in tries.iter().enumerate() {
        let cells: Vec<String> = sums[t].iter().map(|x| format!("{:.4} ({:.3})", x[0] / n, x[0] / x[1].max(1e-9))).collect();
        println!("{name:26} {:5.2} s  {}  total {:.4}", times[t] / n, cells.join("  "), sums[t].iter().map(|x| x[0]).sum::<f64>() / n);
    }
}
