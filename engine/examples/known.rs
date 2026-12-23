//! Compares the solver with a published library of heads-up flop values:
//! button against big blind, 5.5 bb pot, 97.5 bb behind, no rake.
//! usage: known ITERATIONS [WARM_UP] [fine]
use poker_engine::cards::*;
use poker_engine::solver::*;
use poker_engine::tree::*;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

/// Value of the big blind in big blinds, solved to 0.4-0.5% of the pot.
const KNOWN: [(&str, f32); 20] = [
    ("Ah7c2d", 2.162), ("AsTs4d", 2.051), ("AdKc5s", 2.104), ("As4c3d", 2.119), ("Ks7d2c", 2.197), ("KdJs9d", 2.126),
    ("KcQdJs", 2.025), ("KsKd6c", 2.105), ("Qs8d4c", 2.106), ("QhTd6h", 1.950), ("JcTh8d", 2.282), ("Td9d3s", 2.032),
    ("Th6c2s", 1.895), ("9h8c6d", 2.235), ("8h7h2s", 2.225), ("7d5c2h", 2.074), ("6s5s3d", 2.118), ("7h7d3s", 2.228),
    ("Ks9s4s", 2.234), ("8c6c3c", 2.275),
];

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let it: u32 = a[1].parse().unwrap();
    let warm: u32 = a.get(2).map(|x| x.parse().unwrap()).unwrap_or(0);
    let fine = a.get(3).is_some();
    let ip = parse_range("22+,A2s+,K2s+,Q2s+,J4s+,T6s+,96s+,85s+,74s+,64s+,53s+,43s,A5o+,K8o+,Q9o+,J9o+,T9o,98o").unwrap();
    let mut oop = parse_range("22+,A2s+,K2s+,Q2s+,J4s+,T6s+,95s+,85s+,74s+,64s+,53s+,A2o+,K5o+,Q8o+,J8o+,T8o+,97o+,87o").unwrap();
    for (h, w) in [("AA", 0.0), ("KK", 0.0), ("QQ", 0.0), ("JJ", 0.0), ("AKs", 0.0), ("AKo", 0.0), ("AQs", 0.0), ("TT", 0.33), ("T9s", 0.04), ("JTs", 0.07), ("A5o", 0.13), ("A5s", 0.31), ("K2s", 0.57), ("K3s", 0.69)] {
        oop[class_from_name(h).unwrap()] = w;
    }
    let tree = TreeConfig {
        sizes: [Sizes::none(), Sizes::new(&[0.33], &[1.0], 2, 0.0), Sizes::new(&[0.66], &[], 1, 0.0), Sizes::new(&[0.75], &[], 1, 100.0)],
        bet_streets: 3,
    };
    let mut cfg = SolverConfig::new(tree);
    if fine {
        cfg.turn_buckets = (40, 6);
        cfg.river_buckets = 150;
    }
    let root = Root::heads_up(1, 1100, 19500, 200, 1);
    let next = AtomicUsize::new(0);
    let out = Mutex::new(vec![]);
    std::thread::scope(|s| {
        for _ in 0..3 {
            s.spawn(|| loop {
                let i = next.fetch_add(1, Ordering::Relaxed);
                if i >= KNOWN.len() {
                    return;
                }
                let board = parse_cards(KNOWN[i].0).unwrap();
                let dead = cards_mask(&board);
                let r = vec![expand_range(&oop, dead), expand_range(&ip, dead)];
                let mut s = Solver::new(&root, &board, &r, &cfg, &[], &[]);
                s.enable_edge();
                s.run(warm);
                s.restart_edges();
                s.run(it - warm);
                let mut v = [0f32; 2];
                for p in 0..2 {
                    let e = s.edges(p);
                    let reach = s.range.clone();
                    let q = s.equity(p, &reach, 3);
                    v[p] = (0..e.len()).map(|k| s.range[p][k] * (e[k] + q[k])).sum::<f32>() / s.range[p].iter().sum::<f32>() * 5.5;
                }
                out.lock().unwrap().push((i, v));
            });
        }
    });
    let mut out = out.into_inner().unwrap();
    out.sort_by_key(|x| x.0);
    let (mut bias, mut abs) = (0f32, 0f32);
    for (i, v) in &out {
        // Both values are estimates; they should add up to the pot.
        let x = 5.5 * v[0] / (v[0] + v[1]);
        let d = x - KNOWN[*i].1;
        bias += d;
        abs += d.abs();
        println!("{}  published {:.3}  here {:.3}  ({:+.3} bb, sum {:.3})", KNOWN[*i].0, KNOWN[*i].1, x, d, v[0] + v[1]);
    }
    println!("mean difference {:+.3} bb, mean absolute {:.3} bb = {:.2}% of the pot", bias / 20.0, abs / 20.0, abs / 20.0 / 5.5 * 100.0);
}
