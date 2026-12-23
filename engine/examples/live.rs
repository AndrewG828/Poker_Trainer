//! How large and how fast live preflop solves are, and what a postflop
//! iteration costs for typical menus. usage: live
use poker_engine::cards::*;
use poker_engine::preflop::*;
use poker_engine::solver::*;
use poker_engine::street::Street;
use poker_engine::tree::*;
use std::time::Instant;
use Kind::*;

fn main() {
    let real = Realization::from_bytes(&std::fs::read(std::env::var("REAL").unwrap()).unwrap());
    println!("live preflop solves");
    for (name, n, acts) in [
        ("6-max: LJ limps, HJ acts", 6, vec![(Call, 200)]),
        ("6-max: folds to CO limp, BTN acts", 6, vec![(Fold, 0), (Fold, 0), (Call, 200)]),
        ("6-max: LJ opens 4bb, HJ acts", 6, vec![(Raise, 800)]),
        ("6-max: BTN opens 4bb, SB acts", 6, vec![(Fold, 0), (Fold, 0), (Fold, 0), (Raise, 800)]),
        ("6-max: BTN opens 4bb, SB folds, BB acts", 6, vec![(Fold, 0), (Fold, 0), (Fold, 0), (Raise, 800), (Fold, 100)]),
        ("6-max: CO opens, BTN calls, SB acts", 6, vec![(Fold, 0), (Fold, 0), (Raise, 500), (Call, 500)]),
        ("4 players: all behind, CO acts", 4, vec![]),
        ("3 players: BTN acts", 3, vec![]),
    ] {
        let mut spot = Spot::new_hand(&vec![20000; n], 100, 200, 20);
        for (k, to) in acts {
            let i = spot.betting.next.unwrap();
            let a = Action::new(k, to);
            let bet = spot.betting.bet;
            spot.betting.apply(i, a);
            spot.line = spot.line.after(i, a, bet);
        }
        for callers in [[7usize, 3, 2, 1, 2], [4, 1, 1, 1, 1], [2, 1, 0, 0, 0]] {
            let z = PreflopSizes { max_callers: callers, ..Default::default() };
            let size = PreflopSolver::size(&spot, &z, 30000);
            let mut t = String::new();
            if size < 3000 {
                let mut s = PreflopSolver::new(&spot, &z, &real, &[], usize::MAX);
                let k = Instant::now();
                s.run(20);
                t = format!("{:.2} ms per iteration", k.elapsed().as_secs_f64() * 50.0);
            }
            println!("   {name:42} callers {callers:?}: {size} nodes {t}");
        }
    }
    println!("postflop iterations");
    let board = parse_cards("Kd 9s 4c 7h 2s").unwrap();
    let wide = parse_range("22+,A2s+,K5s+,Q7s+,J7s+,T7s+,96s+,86s+,75s+,65s,54s,A5o+,K9o+,Q9o+,J9o+,T9o").unwrap();
    for np in [2usize, 3, 4, 6] {
        for street in 1..=3usize {
            let b = &board[..street + 2];
            let r = expand_range(&wide, cards_mask(b));
            let root = Root { street: street as u8, stacks: vec![19000; np], contrib: vec![1000; np], dead: vec![], big_blind: 200, chip: 20 };
            let menus: Vec<(&str, TreeConfig)> = vec![
                ("rich", TreeConfig { sizes: [Sizes::none(), Sizes::new(&[0.33, 0.75], &[0.6], 3, 1.0), Sizes::new(&[0.6, 1.2], &[0.7], 2, 0.9), Sizes::new(&[0.75, 1.3], &[0.8], 2, 0.9)], bet_streets: 3 }),
                ("medium", TreeConfig { sizes: [Sizes::none(), Sizes::new(&[0.33, 0.75], &[0.6], 3, 1.0), Sizes::new(&[0.75], &[0.7], 2, 0.9), Sizes::new(&[0.8], &[], 1, 0.9)], bet_streets: 3 }),
                ("small", TreeConfig { sizes: [Sizes::none(), Sizes::new(&[0.5], &[0.6], 2, 0.9), Sizes::new(&[0.7], &[], 1, 0.9), Sizes::new(&[0.8], &[], 1, 0.9)], bet_streets: 2 }),
                ("tiny", TreeConfig { sizes: [Sizes::none(), Sizes::new(&[0.6], &[], 1, 0.9), Sizes::new(&[0.7], &[], 1, 0.9), Sizes::new(&[0.8], &[], 1, 0.9)], bet_streets: 1 }),
            ];
            for (name, m) in menus {
                let t = Tree::build(&root, &m, &[]);
                if t.nodes.len() > 60000 { println!("   {np} players street {street} {name}: {} nodes, skipped", t.nodes.len()); continue; }
                let mut cfg = SolverConfig::new(m.clone());
                cfg.track_values = true;
                let mut s = Solver::new(&root, b, &vec![r.clone(); np], &cfg, &[], &[]);
                s.run(4);
                let k = Instant::now();
                let mut it = 0;
                while k.elapsed().as_millis() < 250 { s.run(2); it += 2; }
                let ms = k.elapsed().as_secs_f64() * 1000.0 / it as f64;
                let c = Street::new(root.clone(), b, vec![r.clone(); np], cfg.clone(), &[], &[]).work();
                println!("   {np} players street {street} {name:6}: {:6} nodes, {:4} hands, {ms:7.2} ms per iteration, cost {:.2}M, {:.2} ns per unit", t.nodes.len(), s.num_hands(), c / 1e6, ms * 1e6 / c);
            }
        }
    }
}
