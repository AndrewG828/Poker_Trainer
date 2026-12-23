//! How large the trees for several players get, and what a given amount of work
//! costs in time and memory when only one reply per opponent is followed.
//! usage: size WORK_IN_MILLIONS PLAYERS ...
use poker_engine::cards::*;
use poker_engine::solver::*;
use poker_engine::street::Street;
use poker_engine::tree::*;
use std::time::Instant;

fn main() {
    let a: Vec<f64> = std::env::args().skip(1).map(|x| x.parse().unwrap()).collect();
    let (z, s) = (Sizes::none, Sizes::new);
    let make = |a: Sizes, b: Sizes, c: Sizes, k: u8| TreeConfig { sizes: [z(), a, b, c], bet_streets: k };
    let river = || s(&[0.8], &[], 1, 0.9);
    let menus = [
        ("two sizes, raise, two streets", make(s(&[0.33, 0.75], &[0.6], 2, 1.0), s(&[0.75], &[], 1, 0.9), river(), 2)),
        ("two sizes, raise", make(s(&[0.33, 0.75], &[0.6], 2, 1.0), river(), river(), 1)),
        ("one size, raise, two streets", make(s(&[0.5], &[0.6], 2, 0.9), s(&[0.75], &[], 1, 0.9), river(), 2)),
        ("one size, raise", make(s(&[0.5], &[0.6], 2, 0.9), river(), river(), 1)),
        ("two sizes, two streets", make(s(&[0.33, 0.75], &[], 1, 0.0), s(&[0.75], &[], 1, 0.9), river(), 2)),
        ("one size, two streets", make(s(&[0.5], &[], 1, 0.9), s(&[0.75], &[], 1, 0.9), river(), 2)),
        ("two sizes", make(s(&[0.33, 0.75], &[], 1, 0.0), river(), river(), 1)),
        ("one size", make(s(&[0.5], &[], 1, 0.0), river(), river(), 1)),
    ];
    let board = parse_cards("Ts9d8d").unwrap();
    let dead = cards_mask(&board);
    let r = "22+,A2s+,K5s+,Q8s+,J8s+,T7s+,96s+,85s+,75s+,64s+,53s+,A9o+,KTo+,QTo+,JTo";
    for &n in &a[1..] {
        let n = n as usize;
        for (name, m) in &menus {
            let ranges = vec![expand_range(&parse_range(r).unwrap(), dead); n];
            let root = Root { street: 1, stacks: vec![19500; n], contrib: vec![500; n], dead: vec![100], big_blind: 200, chip: 20 };
            let begin = Instant::now();
            let Some(tree) = Tree::build_within(&root, m, &[], 6_000_000) else {
                println!("{n} players, {name}: too large");
                continue;
            };
            let (built, nodes) = (begin.elapsed().as_secs_f64(), tree.nodes.len());
            let root_tables = tree.tables.iter().filter(|t| t.street == 1).count();
            if nodes > 400_000 {
                println!("{n} players, {name}: {nodes} nodes, {root_tables} decisions on the flop, built in {built:.2} s, not tried");
                continue;
            }
            let mut c = SolverConfig::new(m.clone());
            (c.track_values, c.tremble, c.follow_all) = (true, 0.01, 0.0);
            let mut s = Street::new(root, &board, ranges, c, &[], &[]);
            let rounds = (a[0] * 1e6 / s.work()) as u32;
            let begin = Instant::now();
            s.run(rounds / 4);
            let quarter = s.solver.memory_bytes();
            s.run(rounds - rounds / 4);
            println!(
                "{n} players, {name}: {nodes} nodes, {root_tables} decisions on the flop, built in {built:.2} s, {:.2}M per round, {rounds} rounds, {:.2} s, {} MB ({} after a quarter)",
                s.work() / 1e6,
                begin.elapsed().as_secs_f64(),
                s.solver.memory_bytes() >> 20,
                quarter >> 20
            );
        }
    }
}
