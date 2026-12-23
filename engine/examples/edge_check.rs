//! Compares value and raw equity for given ranges, to see how much position
//! and initiative are worth in our solver.
//! usage: edge_check OOP_RANGE IP_RANGE POT_BB STACK_BB ITERS [river raises: 0/1]
use poker_engine::boards::canonical_boards;
use poker_engine::cards::*;
use poker_engine::rng::Rng;
use poker_engine::solver::*;
use poker_engine::tree::*;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let (oop, ip) = (parse_range(&a[1]).unwrap(), parse_range(&a[2]).unwrap());
    let pot = (a[3].parse::<f32>().unwrap() * 200.0) as i32;
    let stack = (a[4].parse::<f32>().unwrap() * 200.0) as i32;
    let iters: u32 = a[5].parse().unwrap();
    let rich = a.get(6).map(|x| x == "1").unwrap_or(false);
    let all = canonical_boards(3);
    let w: Vec<f32> = all.iter().map(|x| x.1 as f32).collect();
    let mut rng = Rng::new(5);
    let picks: Vec<Vec<Card>> = (0..16).map(|_| all[rng.weighted(&w)].0.clone()).collect();
    let next = AtomicUsize::new(0);
    let out = Mutex::new(vec![]);
    let per = Mutex::new(vec![[[0f64; 169]; 2]; 2]);
    std::thread::scope(|sc| {
        for _ in 0..4 {
            sc.spawn(|| loop {
                let i = next.fetch_add(1, Ordering::Relaxed);
                if i >= picks.len() {
                    return;
                }
                let board = &picks[i];
                let dead = cards_mask(board);
                let r = vec![expand_range(&oop, dead), expand_range(&ip, dead)];
                let root = Root::heads_up(1, pot, stack, 200, 1);
                let f = Sizes::new(&[0.33, 0.75], &[0.6], 3, 1.0);
                let t = Sizes::new(&[0.75], &[0.7], 2, 0.9);
                let v = if rich { Sizes::new(&[0.4, 1.0], &[0.8], 2, 1.2) } else { Sizes::new(&[0.8], &[], 1, 0.9) };
                let cfg = SolverConfig::new(TreeConfig { sizes: [Sizes::none(), f, t, v], bet_streets: 3 });
                let every: Vec<usize> = (0..NUM_COMBOS).collect();
                let mut s = Solver::new(&root, board, &r, &cfg, &[], &every);
                s.enable_edge();
                s.run(iters);
                let reach = s.range.clone();
                let (mut eq, mut edge) = ([0.0f32; 2], [0.0f32; 2]);
                for p in 0..2 {
                    let e = s.equity(p, &reach, 0b11);
                    let d = s.edges(p);
                    let mut g = per.lock().unwrap();
                    for h in 0..s.num_hands() {
                        eq[p] += reach[p][h] * e[h];
                        edge[p] += reach[p][h] * d[h];
                        let c = CLASS_OF[s.combos[h] as usize] as usize;
                        g[p][0][c] += d[h] as f64;
                        g[p][1][c] += 1.0;
                    }
                }
                out.lock().unwrap().push((eq, edge));
            });
        }
    });
    let o = out.into_inner().unwrap();
    let n = o.len() as f32;
    let m = |f: &dyn Fn(&([f32; 2], [f32; 2])) -> f32| o.iter().map(|x| f(x)).sum::<f32>() / n;
    println!(
        "ranges {:.1}%/{:.1}%  equity OOP {:.3} IP {:.3}  edge OOP {:+.3} IP {:+.3}  => value share OOP {:.3} IP {:.3}",
        range_fraction(&oop) * 100.0, range_fraction(&ip) * 100.0,
        m(&|x| x.0[0]), m(&|x| x.0[1]), m(&|x| x.1[0]), m(&|x| x.1[1]),
        m(&|x| x.0[0] + x.1[0]), m(&|x| x.0[1] + x.1[1])
    );
    let g = per.into_inner().unwrap();
    for p in 0..2 {
        let l: Vec<String> = ["AA", "TT", "55", "AKs", "AKo", "A5s", "A5o", "KQs", "KTo", "JTs", "T9o", "76s", "54s", "Q4s", "J5o", "72o"]
            .iter()
            .map(|h| { let c = class_from_name(h).unwrap(); format!("{h} {:+.2}", g[p][0][c] / g[p][1][c]) })
            .collect();
        println!("   {} {}", ["OOP", "IP "][p], l.join("  "));
    }
}
