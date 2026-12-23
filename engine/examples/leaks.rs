//! Where a preflop solve still leaves money: the decisions with the largest
//! gain from switching to the best action. usage: leaks PLAYERS DEPTH ITERATIONS
use poker_engine::charts::*;
use poker_engine::equity169::{tables, N};
use poker_engine::preflop::*;

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let (n, depth, it) = (a[1].parse::<usize>().unwrap(), a[2].parse::<f32>().unwrap(), a[3].parse::<u32>().unwrap());
    let real = Realization::from_bytes(&std::fs::read(std::env::var("REAL").unwrap()).unwrap());
    let spot = chart_spot(n, depth);
    let mut s = PreflopSolver::new(&spot, &chart_sizes(n, depth), &real, &[], usize::MAX);
    s.run(it);
    println!("gap {:.3}", s.nash_gap());
    s.compute_values();
    let c = &tables().combos;
    let mut found = vec![];
    let mut todo = vec![(0usize, s.ranges.clone(), String::new())];
    while let Some((id, reach, name)) = todo.pop() {
        if s.nodes[id].kind != PKind::Decision {
            continue;
        }
        let me = s.nodes[id].player as usize;
        let (p, v, acts) = (s.average(id), s.values(id), s.actions(id));
        let mass = |r: &[f32; N]| (0..N).map(|h| r[h] * c[h]).sum::<f32>();
        // Chance that the others play along, as a product of range shares.
        let odds: f32 = (0..n).filter(|&j| j != me).map(|j| mass(&reach[j]) / 1326.0).product();
        let mut gain = 0f32;
        for h in 0..N {
            let best = v.iter().map(|x| x[h]).fold(f32::NEG_INFINITY, f32::max);
            let mean: f32 = (0..acts.len()).map(|i| p[i][h] * v[i][h]).sum();
            gain += reach[me][h] * c[h] / 1326.0 * (best - mean);
        }
        let freq: Vec<String> = acts
            .iter()
            .enumerate()
            .map(|(i, x)| {
                let f = (0..N).map(|h| reach[me][h] * c[h] * p[i][h]).sum::<f32>() / mass(&reach[me]).max(1e-9);
                let m = (0..N).map(|h| reach[me][h] * c[h] * v[i][h]).sum::<f32>() / mass(&reach[me]).max(1e-9) / CHART_BB as f32;
                format!("{:?}{:.1} {:.1}% ({m:+.2})", x.kind, x.to as f32 / CHART_BB as f32, 100.0 * f)
            })
            .collect();
        found.push((gain * odds / CHART_BB as f32, format!("P{me} after [{name}] {}", freq.join("  "))));
        for (i, x) in acts.iter().enumerate() {
            let mut r = reach.clone();
            for h in 0..N {
                r[me][h] *= p[i][h];
            }
            todo.push((s.nodes[id].first_child as usize + i, r, format!("{name} {me}{}{:.1}", ["f", "x", "c", "b", "r"][x.kind as usize], x.to as f32 / CHART_BB as f32)));
        }
    }
    found.sort_by(|a, b| b.0.total_cmp(&a.0));
    for (g, t) in found.iter().take(12) {
        println!("{g:.4} bb  {t}");
    }
}
