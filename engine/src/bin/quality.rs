//! How much does the approximate look-ahead cost?
//!
//! A street's strategy is taken from an approximate solve, locked, and played
//! against an opponent who may exploit it, with every later street solved
//! accurately for both sides. The loss against the true game value is the price
//! of the approximation, in percent of the pot.
//!
//! usage: quality turn|flop BOARD POT STACK [reference iterations]
use poker_engine::cards::*;
use poker_engine::solver::*;
use poker_engine::tree::*;
use std::time::Instant;

const BTN: &str = "22+,A2s+,K2s+,Q4s+,J6s+,T6s+,95s+,85s+,74s+,64s+,53s+,43s,A2o+,K8o+,Q9o+,J9o+,T8o+,98o";
const BB: &str = "22-99,A2s-ATs,K2s-KTs,Q2s-QTs,J5s-JTs,T6s-T9s,96s-98s,85s-87s,74s-76s,64s-65s,53s-54s,43s,A2o-AJo,K8o-KJo,Q8o-QJo,J8o-JTo,T8o-T9o,97o-98o,87o,76o";

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let board = parse_cards(&a[2]).unwrap();
    let (pot, stack): (i32, i32) = (a[3].parse().unwrap(), a[4].parse().unwrap());
    let ref_iters: u32 = a.get(5).map(|x| x.parse().unwrap()).unwrap_or(12000);
    let dead = cards_mask(&board);
    let ranges = vec![expand_range(&parse_range(BB).unwrap(), dead), expand_range(&parse_range(BTN).unwrap(), dead)];
    let tree = if a[1] == "turn" {
        let t = Sizes::new(&[0.5, 1.0], &[0.6], 2, 1.0);
        let r = Sizes::new(&[0.9], &[], 1, 0.8);
        TreeConfig { sizes: [Sizes::none(), Sizes::none(), t, r], bet_streets: 2 }
    } else {
        let f = Sizes::new(&[0.33, 0.75], &[0.6], 2, 0.8);
        let t = Sizes::new(&[0.75], &[], 1, 0.6);
        let r = Sizes::new(&[0.85], &[], 1, 0.6);
        TreeConfig { sizes: [Sizes::none(), f, t, r], bet_streets: 3 }
    };
    let root = Root::heads_up(board.len() as u8 - 2, pot, stack, 20, 1);
    let mut rc = SolverConfig::new(tree.clone());
    if a[1] == "turn" {
        rc.river_buckets = 0;
        rc.river_cards = Cards::Each;
    } else {
        rc.turn_cards = Cards::Each;
        rc.turn_buckets = (40, 5);
        // Sharing river strategies by texture costs next to nothing (see the
        // turn figures), so the flop reference spends its effort on the turn.
        rc.river_cards = Cards::Texture;
        rc.river_buckets = 64;
    }
    let t0 = Instant::now();
    let mut reference = Solver::new(&root, &board, &ranges, &rc, &[], &[]);
    reference.run(ref_iters);
    let ev = reference.expected_values();
    let ex = if a[1] == "turn" { reference.exploitability() } else { f64::NAN };
    let pc = 100.0 / pot as f64;
    println!(
        "{} {} reference: ev {:.2}/{:.2} exploitability {:.2}%  mem {:.0} MB  {:?}",
        a[1], a[2], ev[0], ev[1], ex * pc, reference.memory_bytes() as f64 / 1e6, t0.elapsed()
    );
    let variants: Vec<(&str, u32, (usize, usize), usize, Cards, Cards)> = if a[1] == "turn" {
        vec![
            ("shared 48", 400, (1, 1), 48, Cards::Shared, Cards::Shared),
            ("shared 48", 1200, (1, 1), 48, Cards::Shared, Cards::Shared),
            ("texture 48", 400, (1, 1), 48, Cards::Shared, Cards::Texture),
            ("texture 48", 1200, (1, 1), 48, Cards::Shared, Cards::Texture),
            ("each 32", 400, (1, 1), 32, Cards::Shared, Cards::Each),
            ("each 32", 1200, (1, 1), 32, Cards::Shared, Cards::Each),
            ("each 64", 1200, (1, 1), 64, Cards::Shared, Cards::Each),
        ]
    } else {
        vec![
            ("sh 20x4 / sh 48", 600, (20, 4), 48, Cards::Shared, Cards::Shared),
            ("sh 20x4 / sh 48", 1500, (20, 4), 48, Cards::Shared, Cards::Shared),
            ("tx 20x4 / tx 48", 600, (20, 4), 48, Cards::Texture, Cards::Texture),
            ("tx 20x4 / tx 48", 1500, (20, 4), 48, Cards::Texture, Cards::Texture),
            ("ea 20x4 / tx 48", 1500, (20, 4), 48, Cards::Each, Cards::Texture),
        ]
    };
    let lines: Vec<String> = std::thread::scope(|sc| {
        let hs: Vec<_> = variants
            .iter()
            .map(|&(name, it, tb, rb, tc, rcard)| {
                let (root, board, ranges, tree, rc, ev) = (&root, &board, &ranges, &tree, &rc, &ev);
                sc.spawn(move || {
                    let mut c = SolverConfig::new(tree.clone());
                    c.turn_buckets = tb;
                    c.river_buckets = rb;
                    c.turn_cards = tc;
                    c.river_cards = rcard;
                    let mut s = Solver::new(root, board, ranges, &c, &[], &[]);
                    let t = Instant::now();
                    s.run(it);
                    let took = t.elapsed();
                    let mut loss = [0f64; 2];
                    for p in 0..2 {
                        let mut l = Solver::new(root, board, ranges, rc, &[], &[]);
                        l.lock_root_street(p, &mut s);
                        l.run(ref_iters);
                        let v = l.expected_values();
                        loss[p] = v[1 - p] - ev[1 - p];
                    }
                    format!("  {name:18} it {it:5} {:6.0} ms   loss OOP {:.2}%  IP {:.2}% of pot", took.as_secs_f64() * 1e3, loss[0] * pc, loss[1] * pc)
                })
            })
            .collect();
        hs.into_iter().map(|h| h.join().unwrap()).collect()
    });
    for l in lines {
        println!("{l}");
    }
}
