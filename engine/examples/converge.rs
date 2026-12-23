//! How quickly the preflop solve settles. usage: converge PLAYERS DEPTH STEPS...
use poker_engine::charts::*;
use poker_engine::preflop::*;

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let (n, depth) = (a[1].parse::<usize>().unwrap(), a[2].parse::<f32>().unwrap());
    let real = std::env::var("REAL").map(|f| Realization::from_bytes(&std::fs::read(f).unwrap())).unwrap_or_default();
    let spot = chart_spot(n, depth);
    let mut s = PreflopSolver::new(&spot, &chart_sizes(n, depth), &real, &[], usize::MAX);
    println!("{} nodes", s.nodes.len());
    for x in &a[3..] {
        let t = std::time::Instant::now();
        s.run(x.parse::<u32>().unwrap());
        let ms = t.elapsed().as_secs_f64() * 1000.0 / x.parse::<f64>().unwrap();
        let gap = s.nash_gap();
        println!("{:4} iterations: gap {gap:.3} bb, {ms:.1} ms each", s.iterations);
    }
}
