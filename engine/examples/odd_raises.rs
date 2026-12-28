//! What a raise to an odd size wins or loses with every hand, compared with the
//! hand's best play, when the bots answer it.
//!
//! usage: odd_raises [CASES]    one case per line: players;stack in big blinds;line
//! env CHARTS=target/charts
use poker_engine::cards::class_name;
use poker_engine::charts::*;
use poker_engine::equity169::{tables, N};
use poker_engine::preflop::least_share;
use poker_engine::session::*;
use poker_engine::tree::*;
use std::sync::atomic::{AtomicUsize, Ordering};
use Kind::*;

const BB: f32 = 100.0;

fn action(s: &Session, word: &str) -> Action {
    let (b, seat) = (&s.betting, s.to_act().unwrap());
    match word {
        "f" => Action::new(Fold, b.commit[seat]),
        "c" => Action::new(Call, b.call_to(seat)),
        "a" => Action::new(Raise, b.max_to(seat)),
        to => Action::new(Raise, (to.parse::<f32>().unwrap() * BB) as i32),
    }
}

fn solve(s: &mut Session, lib: &Library) -> ClassPolicy {
    while !s.locate(lib, None) {
        s.run(100, 0.0);
    }
    s.class_policy(lib)
}

fn share_of(held: &Row, p: &ClassPolicy, takes: impl Fn(Kind) -> bool) -> Row {
    std::array::from_fn(|h| held[h] * p.actions.iter().zip(&p.freq).filter(|(a, _)| takes(a.kind)).map(|(_, f)| f[h]).sum::<f32>())
}

fn gain_and_best_play_in_bb(lib: &Library, case: &str) -> (Row, Row) {
    let [players, stack, line] = case.split(';').collect::<Vec<_>>()[..] else { panic!("{case}?") };
    let stacks = vec![(stack.parse::<f32>().unwrap() * BB) as i32; players.parse().unwrap()];
    let mut s = Session::new(&stacks, 50, 100, 10, Limits::play(), 3);
    let (last, before) = line.split_whitespace().collect::<Vec<_>>().split_last().map(|(x, y)| (*x, y.to_vec())).unwrap();
    for word in before {
        solve(&mut s, lib);
        s.act(action(&s, word), lib);
    }
    let p = solve(&mut s, lib);
    let best: Row = std::array::from_fn(|h| p.ev.iter().map(|r| r[h]).fold(f32::MIN, f32::max));
    let (me, pot, had) = (p.seat, s.pot() as f32, s.betting.commit[p.seat] as f32);
    s.act(action(&s, last), lib);

    let to = s.betting.commit[me] as f32;
    let (mut nobody, mut won) = ([1f32; N], [0f32; N]);
    while let Some(who) = s.to_act().filter(|&i| i != me) {
        let p = solve(&mut s, lib);
        let held = *s.class_range(who);
        let (calls, raises) = (share_of(&held, &p, |k| k == Call), share_of(&held, &p, |k| k.aggressive()));
        let [called, raised] = [&calls, &raises].map(|x| class_share(&[x]));
        let reached = s.betting.call_to(who) as f32;
        let risk = to - had - (to - reached);
        let left = s.betting.stacks[me].min(s.betting.stacks[who]) as f32 - reached;
        let all = pot + risk + reached - s.betting.commit[who] as f32;
        for h in 0..N {
            let deal = &tables().deal[h * N..(h + 1) * N];
            let often = |r: &Row| r.iter().zip(deal).map(|(x, w)| x * w).sum::<f32>();
            let (held, calls, raises) = (often(&held).max(1e-9), often(&calls), often(&raises));
            let share = if left > 0.0 && called[h] < 0.5 { least_share(called[h], me > who, left / all) } else { called[h] };
            let after_raise = (raised[h] * (all + 2.0 * left) - risk - left).max(-risk);
            won[h] += nobody[h] * (calls * (share * all - risk) + raises * after_raise) / held;
            nobody[h] *= 1.0 - (calls + raises) / held;
        }
        s.act(action(&s, "f"), lib);
    }
    (std::array::from_fn(|h| (won[h] + nobody[h] * pot - best[h]) / BB), best.map(|x| x / BB))
}

fn main() {
    let mut lib = Library::default();
    for f in std::fs::read_dir(std::env::var("CHARTS").unwrap_or("target/charts".into())).unwrap() {
        let path = f.unwrap().path();
        if path.extension().is_some_and(|x| x == "bin") {
            lib.add(Chart::from_bytes(&std::fs::read(path).unwrap()).unwrap());
        }
    }
    let text = std::env::args().nth(1).map_or(include_str!("odd_raises.txt").to_string(), |x| std::fs::read_to_string(x).unwrap());
    let cases: Vec<&str> = text.lines().filter(|l| l.contains(';')).collect();
    let next = AtomicUsize::new(0);
    let work = || {
        let mut out = vec![];
        while let Some(case) = cases.get(next.fetch_add(1, Ordering::Relaxed)) {
            let (gain, best) = gain_and_best_play_in_bb(&lib, case);
            let mean = |of: &dyn Fn(usize) -> bool| {
                let hands = (0..N).filter(|&h| of(h));
                let (sum, n) = hands.fold((0f32, 0f32), |(s, n), h| (s + tables().combos[h] * gain[h].max(0.0), n + tables().combos[h]));
                sum / n
            };
            let top = (0..N).max_by(|&a, &b| gain[a].total_cmp(&gain[b])).unwrap();
            let (all, weak) = (mean(&|_| true), mean(&|h| best[h] < 0.05));
            println!("{case:28} all hands {all:6.3}  weak hands {weak:6.3}  most {:6.2} with {}", gain[top], class_name(top));
            out.push((all, weak));
        }
        out
    };
    let threads = std::thread::available_parallelism().map_or(1, |n| n.get());
    let all: Vec<(f32, f32)> = std::thread::scope(|sc| (0..threads).map(|_| sc.spawn(work)).collect::<Vec<_>>().into_iter().flat_map(|t| t.join().unwrap()).collect());
    let weak: Vec<f32> = all.iter().map(|x| x.1).filter(|x| x.is_finite()).collect();
    println!("{} cases: all hands {:.3} bb, weak hands {:.3} bb", all.len(), all.iter().map(|x| x.0).sum::<f32>() / all.len() as f32, weak.iter().sum::<f32>() / weak.len() as f32);
}
