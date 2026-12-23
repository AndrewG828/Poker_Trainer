//! Prints the preflop solution along lines of play.
//! usage: explore N STACK_BB ITERS LINE... where a line is letters: f fold,
//! c call/check, r first raise size, j last (biggest) raise.
use poker_engine::cards::*;
use poker_engine::equity169::N;
use poker_engine::preflop::*;
use poker_engine::tree::*;

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let n: usize = a[1].parse().unwrap();
    let stack: i32 = a[2].parse().unwrap();
    let iters: u32 = a[3].parse().unwrap();
    let real = std::fs::read(std::env::var("REAL").unwrap_or("data/realize.bin".into())).unwrap();
    let spot = Spot::new_hand(&vec![stack * 200; n], 100, 200, 1);
    let mut s = PreflopSolver::new(&spot, &PreflopSizes::default(), &Realization::from_bytes(&real), &[], usize::MAX);
    s.run(iters);
    println!("gap {:.3} bb after {iters}", s.nash_gap());
    let grid = std::env::var("GRID").is_ok();
    let lines: Vec<(String, usize, Vec<[f32; N]>)> = a[4..]
        .iter()
        .map(|l| {
            let mut id = 0;
            let mut reach = s.ranges.clone();
            for ch in l.chars() {
                let acts = s.actions(id);
                let k = match ch {
                    'f' => acts.iter().position(|x| x.kind == Kind::Fold),
                    'c' => acts.iter().position(|x| matches!(x.kind, Kind::Call | Kind::Check)),
                    'r' => acts.iter().position(|x| x.kind == Kind::Raise),
                    _ => acts.iter().rposition(|x| x.kind == Kind::Raise),
                }
                .unwrap_or_else(|| panic!("{l}: no {ch} in {acts:?}"));
                let st = s.average(id);
                let p = s.nodes[id].player as usize;
                for h in 0..N {
                    reach[p][h] *= st[k][h];
                }
                id = s.nodes[id].first_child as usize + k;
            }
            (l.clone(), id, reach)
        })
        .collect();
    s.compute_values();
    for (l, id, reach) in lines {
        if s.nodes[id].kind != PKind::Decision {
            println!("{l}: over");
            continue;
        }
        let p = s.nodes[id].player as usize;
        let f = s.frequencies(id, &reach[p]);
        let acts = s.actions(id);
        let t: Vec<String> = acts.iter().zip(&f).map(|(a, f)| format!("{:?} {:.1}: {:.1}%", a.kind, a.to as f32 / 200.0, f * 100.0)).collect();
        println!("{l:12} seat {p} holds {:4.1}%   {}", range_fraction(&reach[p]) * 100.0, t.join("  "));
        if grid {
            let (st, ev) = (s.average(id), s.values(id));
            for h in ["AA", "TT", "55", "AKo", "A5s", "A8o", "KQs", "K7s", "KTo", "JTs", "Q6s", "T9o", "76s", "J5o", "94s", "72o"] {
                let c = class_from_name(h).unwrap();
                let x: Vec<String> = acts.iter().enumerate().map(|(i, a)| format!("{:?}{:.0} {:3.0}% {:+6.2}", a.kind, a.to as f32 / 200.0, st[i][c] * 100.0, ev[i][c] / 200.0)).collect();
                println!("      {h:4} held {:3.0}%  {}", reach[p][c] * 100.0, x.join("   "));
            }
        }
    }
}
