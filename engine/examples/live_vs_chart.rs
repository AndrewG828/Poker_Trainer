//! How close a quick preflop solve at the table comes to the prepared chart.
//!
//! usage: live_vs_chart CHART_DIR [ROUNDS]
use poker_engine::charts::*;
use poker_engine::equity169::tables;
use poker_engine::session::*;
use poker_engine::tree::*;
use Kind::*;

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let mut lib = Library::default();
    for f in std::fs::read_dir(&a[1]).unwrap() {
        lib.add(Chart::from_bytes(&std::fs::read(f.unwrap().path()).unwrap()).unwrap());
    }
    let none = Library::default();
    let mut all = (0f32, 0f32);
    // Before the hand: players, then the line up to the decision looked at.
    let f = |to| Action::new(Fold, to);
    let r = |to| Action::new(Raise, to);
    let c = |to| Action::new(Call, to);
    let spots: Vec<(&str, usize, Vec<Action>)> = vec![
        ("6: LJ first in", 6, vec![]),
        ("6: CO first in", 6, vec![f(0), f(0)]),
        ("6: BTN first in", 6, vec![f(0), f(0), f(0)]),
        ("6: SB first in", 6, vec![f(0), f(0), f(0), f(0)]),
        ("6: BTN after LJ raise", 6, vec![r(250), f(0), f(0)]),
        ("6: BTN after CO raise", 6, vec![f(0), f(0), r(250)]),
        ("6: SB after BTN raise", 6, vec![f(0), f(0), f(0), r(250)]),
        ("6: BB after BTN raise", 6, vec![f(0), f(0), f(0), r(250), f(50)]),
        ("6: BB after CO raise, BTN call", 6, vec![f(0), f(0), r(250), c(250), f(50)]),
        ("6: BTN after BB 3-bet", 6, vec![f(0), f(0), f(0), r(250), f(50), r(1100)]),
        ("6: CO after BTN 3-bet", 6, vec![f(0), f(0), r(250), r(750), f(50), f(100)]),
        ("3: BTN first in", 3, vec![]),
        ("3: SB after BTN raise", 3, vec![r(250)]),
        ("2: BTN first in", 2, vec![]),
        ("2: BB after raise", 2, vec![r(250)]),
        ("2: BTN after 3-bet", 2, vec![r(250), r(1000)]),
    ];
    for (review, limits) in [(false, Limits::play()), (true, Limits::review())] {
        println!("{}", if review { "coach" } else { "bots" });
        for (name, n, line) in &spots {
            let mut s = Session::new(&vec![10000; *n], 50, 100, 10, limits.clone(), 3);
            for &x in line {
                // What came before is known from the chart.
                s.locate(&lib, None);
                let real = s.class_policy(&lib).actions.iter().copied().filter(|y| y.kind == x.kind).min_by_key(|y| (y.to - x.to).abs()).unwrap_or(x);
                s.act(real, &lib);
            }
            s.locate(&lib, None);
            let book = s.class_policy(&lib);
            assert!(s.without_chart());
            let begin = std::time::Instant::now();
            while !s.locate(&none, None) {
                s.run(20, 0.0);
            }
            let ms = begin.elapsed().as_secs_f64() * 1000.0;
            let live = s.class_policy(&none);
            let w = s.class_range(book.seat);
            let k = &tables().combos;
            let mass: f32 = (0..169).map(|h| w[h] * k[h]).sum();
            let often = |p: &ClassPolicy, m: &dyn Fn(Kind) -> bool| -> f32 {
                (0..p.actions.len()).filter(|&i| m(p.actions[i].kind)).map(|i| (0..169).map(|h| w[h] * k[h] * p.freq[i][h]).sum::<f32>()).sum::<f32>() / mass * 100.0
            };
            let kinds: [&dyn Fn(Kind) -> bool; 3] = [&|k| k == Fold, &|k| k == Call || k == Check, &|k| k.aggressive()];
            let apart: f32 = (0..169)
                .map(|h| {
                    let of = |p: &ClassPolicy, m: &dyn Fn(Kind) -> bool| (0..p.actions.len()).filter(|&i| m(p.actions[i].kind)).map(|i| p.freq[i][h]).sum::<f32>();
                    w[h] * k[h] * kinds.iter().map(|m| (of(&book, *m) - of(&live, *m)).abs()).sum::<f32>() / 2.0
                })
                .sum::<f32>() / mass * 100.0;
            all = (all.0 + apart, all.1 + 1.0);
            println!("  {name:32} chart {:5.1} {:5.1} {:5.1}   live {:5.1} {:5.1} {:5.1}   apart {apart:4.1}%  {ms:5.0} ms", often(&book, kinds[0]), often(&book, kinds[1]), often(&book, kinds[2]), often(&live, kinds[0]), often(&live, kinds[1]), often(&live, kinds[2]));
        }
    }
    println!("average {:.1}% of hands played differently", all.0 / all.1);
}
