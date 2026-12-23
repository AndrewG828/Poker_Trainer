//! Solves the preflop game and prints a summary by position.
//! usage: solve_preflop N STACK_BB ITERATIONS
//! env REAL=file: realisation tables, env CAPS=7,3,1,0,0: callers allowed per
//! raise, env SIZES="limp=0 open=2.5" for other sizes, env DUMP=file: writes
//! the strategies along the line where everybody raises, one hand per row
use poker_engine::cards::*;
use poker_engine::equity169::N;
use poker_engine::preflop::*;
use poker_engine::tree::*;
use std::time::Instant;

fn names(n: usize) -> Vec<&'static str> {
    match n {
        2 => vec!["BB", "BTN"],
        _ => {
            let mut v = vec!["SB", "BB"];
            v.extend_from_slice(&["UTG", "UTG1", "LJ", "HJ", "CO", "BTN"][8 - n..]);
            v
        }
    }
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let n: usize = a[1].parse().unwrap();
    let stack: i32 = a[2].parse().unwrap();
    let iters: u32 = a[3].parse().unwrap();
    let bb = 200;
    let spot = Spot::new_hand(&vec![stack * bb; n], bb / 2, bb, 1);
    let mut sizes = poker_engine::charts::chart_sizes(n, stack as f32).with(&std::env::var("SIZES").unwrap_or_default());
    if let Ok(c) = std::env::var("CAPS") {
        for (i, x) in c.split(',').enumerate() {
            sizes.max_callers[i] = x.parse().unwrap();
        }
    }
    let t = Instant::now();
    let real = std::env::var("REAL").unwrap_or("data/realize.bin".into());
    let mut s = PreflopSolver::new(&spot, &sizes, &Realization::from_bytes(&std::fs::read(real).unwrap()), &[], usize::MAX);
    println!(
        "{n}-max {stack}bb: {} nodes, {} decisions, built in {:?}",
        s.nodes.len(),
        s.tables.len(),
        t.elapsed()
    );
    let t = Instant::now();
    s.run(iters);
    println!("{iters} iterations in {:?}, nash gap {:.4} bb", t.elapsed(), s.nash_gap());
    if let Ok(path) = std::env::var("DUMP") {
        let (mut id, mut depth, mut out) = (0, 0, String::new());
        while s.nodes[id].kind == PKind::Decision {
            let (acts, av) = (s.actions(id), s.average(id));
            for h in 0..N {
                let row: Vec<String> = acts.iter().zip(&av).map(|(a, v)| format!("{:?}={:.4}", a.kind, v[h])).collect();
                out += &format!("{depth} {} {}\n", class_name(h), row.join(" "));
            }
            let Some(k) = acts.iter().position(|a| a.kind == Kind::Raise) else { break };
            id = s.nodes[id].first_child as usize + k;
            depth += 1;
        }
        std::fs::write(path, out).unwrap();
    }
    let nm = names(n);
    let fold = |s: &PreflopSolver, id: usize| s.child(id, Action::new(Kind::Fold, s_commit(s, id))).unwrap();
    // Raise first in, position by position.
    let mut id = 0;
    let full = [1f32; N];
    loop {
        let who = s.nodes[id].player as usize;
        let f = s.frequencies(id, &full);
        let acts = s.actions(id);
        let line: Vec<String> = acts.iter().zip(&f).map(|(a, f)| format!("{:?} {:.1}: {:.1}%", a.kind, a.to as f32 / bb as f32, f * 100.0)).collect();
        println!("{:5} first in: {}", nm[who], line.join("  "));
        // What the big blind and the button do against this open.
        if let Some(k) = acts.iter().position(|a| a.kind == Kind::Raise) {
            let mut c = s.nodes[id].first_child as usize + k;
            while s.nodes[c].kind == PKind::Decision {
                let p = s.nodes[c].player as usize;
                let f = s.frequencies(c, &full);
                let acts = s.actions(c);
                let line: Vec<String> = acts.iter().zip(&f).map(|(a, f)| format!("{:?} {:.1}: {:.1}%", a.kind, a.to as f32 / bb as f32, f * 100.0)).collect();
                println!("        {:5} vs open: {}", nm[p], line.join("  "));
                match acts.iter().position(|a| a.kind == Kind::Fold) {
                    Some(k) => c = s.nodes[c].first_child as usize + k,
                    None => break,
                }
            }
        }
        if a.len() > 4 {
            grid(&s, id);
        }
        if !acts.iter().any(|a| a.kind == Kind::Fold) {
            break;
        }
        id = fold(&s, id);
        if s.nodes[id].kind != PKind::Decision {
            break;
        }
    }
}

fn s_commit(s: &PreflopSolver, id: usize) -> i32 {
    s.actions(id).iter().find(|a| a.kind == Kind::Fold).map(|a| a.to).unwrap_or(0)
}

fn grid(s: &PreflopSolver, id: usize) {
    let av = s.average(id);
    let acts = s.actions(id);
    for r in 0..13 {
        let row: Vec<String> = (0..13)
            .map(|c| {
                let h = r * 13 + c;
                let raise: f32 = acts.iter().zip(&av).filter(|(a, _)| a.kind.aggressive()).map(|(_, v)| v[h]).sum();
                format!("{:4}{:3.0}", class_name(h), raise * 100.0)
            })
            .collect();
        println!("  {}", row.join(" "));
    }
}
