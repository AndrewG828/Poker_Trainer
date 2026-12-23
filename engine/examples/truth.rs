//! Compares the solver's look-ahead abstraction with an unabstracted solve of
//! the same tree (every hand on every runout kept apart).
//! usage: truth BOARD OOP_RANGE IP_RANGE POT_BB STACK_BB COARSE_ITERS EXACT_ITERS
use poker_engine::cards::*;
use poker_engine::solver::*;
use poker_engine::tree::*;
use std::time::Instant;

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let board = parse_cards(&a[1]).unwrap();
    let dead = cards_mask(&board);
    let r = vec![expand_range(&parse_range(&a[2]).unwrap(), dead), expand_range(&parse_range(&a[3]).unwrap(), dead)];
    let pot = (a[4].parse::<f32>().unwrap() * 200.0) as i32;
    let stack = (a[5].parse::<f32>().unwrap() * 200.0) as i32;
    let (ci, ei): (u32, u32) = (a[6].parse().unwrap(), a[7].parse().unwrap());
    let street = board.len() as u8 - 2;
    let root = Root::heads_up(street, pot, stack, 200, 1);
    let f = Sizes::new(&[0.33, 0.75], &[0.6], 2, 1.0);
    let t = Sizes::new(&[0.75], &[0.7], 2, 0.9);
    let v = Sizes::new(&[0.8], &[], 1, 0.9);
    let base = SolverConfig::new(TreeConfig { sizes: [Sizes::none(), f, t, v], bet_streets: 3 });
    let mut variants: Vec<(String, SolverConfig, u32)> = vec![];
    let mut c = base.clone();
    variants.push(("texture 20x4/48".into(), c.clone(), ci));
    c.turn_buckets = (30, 5);
    c.river_buckets = 100;
    variants.push(("texture 30x5/100".into(), c.clone(), ci * 2));
    c.turn_buckets = (0, 1);
    c.turn_cards = Cards::Each;
    c.river_cards = Cards::Each;
    c.river_buckets = 0;
    c.enumerate = true;
    variants.push(("exact".into(), c, ei));
    let watch: Vec<usize> = ["AhAd", "ThTd", "5h5d", "AhKh", "AdKs", "Ah5h", "KsQs", "KhTd", "JhTh", "7h6h", "5h4h", "Qh4h", "Js5h", "7s2h"]
        .iter()
        .map(|h| parse_cards(h).unwrap())
        .filter(|h| cards_mask(h) & dead == 0)
        .map(|h| combo_index(h[0], h[1]))
        .collect();
    let extra = &watch;
    let show = |name: &str, s: &mut Solver, it: u32, t0: Instant| {
        let ev = s.expected_values();
        let p = pot as f64;
        let x = s.exploitability() / p * 100.0;
        println!("{name:26} it {it:7}  value share OOP {:.4} IP {:.4}   exploitability {x:6.2}% of pot   mem {:4} MB  {:?}", ev[0] / p, ev[1] / p, s.memory_bytes() >> 20, t0.elapsed());
        for p in 0..2 {
            let v = s.hand_values(p);
            let l: Vec<String> = extra.iter().map(|&c| { let k = s.hand_index(c).unwrap(); let (a, b) = COMBOS[c]; format!("{}{} {:.2}", card_name(a), card_name(b), v[k] / pot as f32) }).collect();
            println!("      {} {}", ["OOP", "IP "][p], l.join("  "));
        }
    };
    std::thread::scope(|sc| {
        for (name, cfg, it) in &variants {
            let (root, board, r) = (&root, &board, &r);
            sc.spawn(move || {
                let t0 = Instant::now();
                let mut s = Solver::new(root, board, r, cfg, &[], extra);
                if name == "exact" {
                    for part in [it / 4, it / 4, it / 2] {
                        s.run(part);
                        let n = s.iterations;
                        show(name, &mut s, n, t0);
                    }
                } else {
                    s.run(*it);
                    show(name, &mut s, *it, t0);
                }
            });
        }
    });
}
