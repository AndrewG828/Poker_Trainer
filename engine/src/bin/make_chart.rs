//! Solves one preflop chart and writes it to a file.
//! usage: make_chart PLAYERS DEPTH_BB ITERATIONS OUT [LEAST_REACH]
//! PLAYERS is 2 (heads-up) or 8 (used for three to eight players).
//! env REAL=file uses other realisation tables than the embedded ones.
use poker_engine::charts::*;
use poker_engine::preflop::Realization;
use std::time::Instant;

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let (n, depth, iters) = (a[1].parse::<usize>().unwrap(), a[2].parse::<f32>().unwrap(), a[3].parse::<u32>().unwrap());
    let least = a.get(5).map(|x| x.parse::<f32>().unwrap()).unwrap_or(2e-4);
    let real = match std::env::var("REAL") {
        Ok(f) => Realization::from_bytes(&std::fs::read(f).unwrap()),
        Err(_) => Realization::embedded().clone(),
    };
    assert!(!real.sets.is_empty(), "no realisation tables: run calibrate first");
    let t = Instant::now();
    let (c, gap) = Chart::solve(n, depth, &real, iters, least);
    let bytes = c.to_bytes();
    std::fs::write(&a[4], &bytes).unwrap();
    println!("{n} players, {depth} bb: {} decisions, {} KB, gap {gap:.3} bb, {:?}", c.nodes.len(), bytes.len() / 1024, t.elapsed());
}
