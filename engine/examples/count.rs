//! Sizes of the preflop trees behind the charts. usage: count LIMIT
use poker_engine::charts::*;
use poker_engine::preflop::*;
fn main() {
    let limit: usize = std::env::args().nth(1).unwrap().parse().unwrap();
    for n in [2usize, 4, 6, 8] {
        for d in [12.0f32, 20.0, 35.0, 60.0, 100.0, 200.0] {
            let mut t = format!("{n} players {d:3} bb:");
            for all_in in [[7usize, 3, 1, 0, 0], [7, 3, 2, 1, 1], [7; 5]] {
                let z = PreflopSizes { all_in_callers: all_in, ..chart_sizes(n, d) };
                t += &format!("  {all_in:?} {}", PreflopSolver::size(&chart_spot(n, d), &z, limit));
            }
            println!("{t}");
        }
    }
}
