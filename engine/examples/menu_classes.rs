//! How much a more careful solve changes what starting hands are worth after the
//! flop, compared with the quick one the calibration uses: averages over random
//! flops per class, in shares of the pot. usage: menu_classes FLOPS SEED THREADS
use poker_engine::cards::*;
use poker_engine::rng::Rng;
use poker_engine::solver::*;
use poker_engine::tree::*;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let (flops, seed, threads): (usize, u64, usize) = (a[1].parse().unwrap(), a[2].parse().unwrap(), a[3].parse().unwrap());
    let ip = parse_range("22+,A2s+,K2s+,Q2s+,J4s+,T6s+,96s+,85s+,74s+,64s+,53s+,43s,A5o+,K8o+,Q9o+,J9o+,T9o,98o").unwrap();
    let mut oop = parse_range("22+,A2s+,K2s+,Q2s+,J4s+,T6s+,95s+,85s+,74s+,64s+,53s+,A2o+,K5o+,Q8o+,J8o+,T8o+,97o+,87o").unwrap();
    for (h, w) in [("AA", 0.0), ("KK", 0.0), ("QQ", 0.0), ("JJ", 0.0), ("AKs", 0.0), ("AKo", 0.0), ("AQs", 0.0), ("TT", 0.33), ("A5o", 0.13), ("A5s", 0.31)] {
        oop[class_from_name(h).unwrap()] = w;
    }
    let z = Sizes::none;
    let s = Sizes::new;
    let make = |b: Sizes, c: Sizes| TreeConfig { sizes: [z(), s(&[0.33, 0.75], &[0.6], 3, 1.0), b, c], bet_streets: 3 };
    let rich = make(s(&[0.33, 0.75, 1.3], &[0.7], 3, 1.5), s(&[0.4, 0.8, 1.5], &[0.8], 2, 1.5));
    let lean = make(s(&[0.75], &[], 1, 0.9), s(&[0.8], &[], 1, 0.9));
    let fine = |t: &TreeConfig| SolverConfig { turn_buckets: (40, 6), river_buckets: 120, ..SolverConfig::new(t.clone()) };
    let usual = |t: &TreeConfig| SolverConfig::new(t.clone());
    // The first one is what the others are compared with.
    let ways: Vec<(&str, SolverConfig, u32)> = vec![
        ("few sizes, 400 rounds", usual(&lean), 400),
        ("few sizes, 1600 rounds", usual(&lean), 1600),
        ("many sizes, 400 rounds", usual(&rich), 400),
        ("many sizes, 1600 rounds", usual(&rich), 1600),
        ("many sizes, 1600 rounds, fine buckets", fine(&rich), 1600),
    ];
    let mut rng = Rng::new(seed);
    let boards: Vec<[Card; 3]> = (0..flops)
        .map(|_| loop {
            let b = [rng.below(52) as Card, rng.below(52) as Card, rng.below(52) as Card];
            if b[0] != b[1] && b[1] != b[2] && b[0] != b[2] {
                break b;
            }
        })
        .collect();
    let next = AtomicUsize::new(0);
    let sum = Mutex::new(vec![vec![vec![[0f64; 2]; 169]; 2]; ways.len()]);
    // Average value of the range, weighted by how often each hand is held.
    let mean = Mutex::new(vec![[0f64; 2]; ways.len()]);
    std::thread::scope(|sc| {
        for _ in 0..threads {
            sc.spawn(|| loop {
                let i = next.fetch_add(1, Ordering::Relaxed);
                if i >= flops {
                    return;
                }
                let board = boards[i];
                let dead = cards_mask(&board);
                let r = vec![expand_range(&oop, dead), expand_range(&ip, dead)];
                let root = Root::heads_up(1, 1100, 19500, 200, 1);
                let values: Vec<Vec<Vec<f32>>> = ways
                    .iter()
                    .enumerate()
                    .map(|(w, (_, c, it))| {
                        let mut s = Solver::new(&root, &board, &r, c, &[], &[]);
                        s.enable_edge();
                        s.run(it * 2 / 5);
                        s.restart_edges();
                        s.run(it - it * 2 / 5);
                        (0..2)
                            .map(|p| {
                                let e = s.edges(p);
                                let mut out = vec![f32::NAN; NUM_COMBOS];
                                let mut total = 0f64;
                                for (k, &c) in s.combos.iter().enumerate() {
                                    out[c as usize] = e[k];
                                    total += (s.range[p][k] * e[k]) as f64;
                                }
                                mean.lock().unwrap()[w][p] += total / flops as f64;
                                out
                            })
                            .collect()
                    })
                    .collect();
                let mut x = sum.lock().unwrap();
                for w in 0..ways.len() {
                    for p in 0..2 {
                        for c in 0..NUM_COMBOS {
                            let (a, b) = (values[w][p][c], values[0][p][c]);
                            if a.is_nan() || b.is_nan() || combo_mask(c) & dead != 0 {
                                continue;
                            }
                            let y = &mut x[w][p][CLASS_OF[c] as usize];
                            y[0] += (a - b) as f64;
                            y[1] += 1.0;
                        }
                    }
                }
            });
        }
    });
    let sum = sum.into_inner().unwrap();
    let mean = mean.into_inner().unwrap();
    let of = |w: usize, p: usize, h: &str| {
        let y = sum[w][p][class_from_name(h).unwrap()];
        if y[1] == 0.0 { "-".to_string() } else { format!("{h} {:+.3}", y[0] / y[1]) }
    };
    for w in 1..ways.len() {
        println!("{} minus {}", ways[w].0, ways[0].0);
        for (p, name) in [(0, "BB"), (1, "BTN")] {
            println!("  {name}, whole range {:+.4}", mean[w][p] - mean[0][p]);
            for row in [
                vec!["22", "44", "66", "88", "TT", "54s", "76s", "98s", "JTs"],
                vec!["A2s", "A5s", "A9s", "AJs", "K5s", "K9s", "Q8s", "J8s", "T7s"],
                vec!["A3o", "A5o", "A9o", "AJo", "K7o", "K9o", "KTo", "KJo", "Q9o"],
                vec!["QJo", "J9o", "JTo", "T8o", "T9o", "98o", "87o"],
            ] {
                println!("     {}", row.iter().map(|h| of(w, p, h)).collect::<Vec<_>>().join("  "));
            }
        }
    }
}
