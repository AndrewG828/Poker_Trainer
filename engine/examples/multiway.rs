use poker_engine::boards::representative_flops;
use poker_engine::cards::*;
use poker_engine::equity169::{tables, N};
use poker_engine::preflop::*;
use poker_engine::rng::Rng;
use poker_engine::solver::*;
use poker_engine::tree::*;
use std::sync::atomic::{AtomicUsize, Ordering};

const OPEN: &str = "22+,A2s+,K9s+,Q9s+,J9s+,T9s,98s,87s,ATo+,KJo+";
const TIGHT: &str = "JJ-55,AJs-ATs,AQs:0.6,KQs,KJs,QJs,JTs,T9s,98s,87s,76s,AQo:0.5";
const LOOSE: &str = "TT-22,A2s-AJs,K7s+,Q8s+,J8s+,T8s+,97s+,86s+,75s+,65s,54s,A8o-AQo,K9o+,Q9o+,J9o+,T9o";
const BLIND: &str = "TT-22,A2s-AJs,K6s-KQs,Q8s+,J8s+,T7s+,97s+,86s+,75s+,64s+,54s,A9o-AQo,KTo+,QTo+,JTo";
const LIMP: &str = "99-22,A2s-A9s,K2s-KTs,Q5s-QTs,J7s-JTs,T7s+,96s+,86s+,75s+,64s+,54s,A2o-ATo,K8o-KJo,Q9o+,J9o+,T9o";
const FREE: &str = "66-22,A2s-A5s,K2s-K8s,Q2s-Q8s,J2s-J8s,T5s-T8s,95s+,84s+,74s+,63s+,52s+,42s+,A2o-A8o,K3o-KTo,Q6o-QTo,J7o-JTo,T7o+,97o+,87o,76o,65o";
const BUTTON: &str = "22+,A2s+,K2s+,Q4s+,J6s+,T6s+,96s+,85s+,75s+,64s+,54s,A2o+,K8o+,Q9o+,J9o+,T8o+,98o";
const SMALL_BLIND: &str = "TT-44,ATs-AJs,KTs+,QTs+,JTs,T9s,98s,AQo:0.5";
const STRONG: &str = "KK:0.4,QQ:0.6,JJ,TT,99,88:0.4,AQs,AJs,KQs,AKo:0.2";
const STRONG_LATE: &str = "QQ:0.2,JJ:0.5,TT,99,88:0.3,77:0.2,66:0.1,55:0.1,22:0.1,AQs:0.6,AJs,ATs:0.4,KQs:0.4,KJs:0.3,QJs:0.3,JTs:0.4,T9s:0.2,98s:0.1,AQo:0.4";
const RERAISE: &str = "TT+,AQs+,AKo,A5s,KQs:0.5";
const CALL_RERAISE: &str = "QQ-88,AJs-AKs,KQs,KJs:0.5,QJs:0.5,JTs,T9s:0.5,AKo:0.5,AQo:0.3";
struct Spot {
    name: &'static str,
    held: &'static [(usize, &'static str)],
    raiser: Option<usize>,
    raises: u8,
    put: i32,
    dead: &'static [i32],
    depth: i32,
}

const THREE: &[(usize, &str)] = &[(1, BLIND), (2, OPEN), (5, TIGHT)];
const FOUR: &[(usize, &str)] = &[(1, BLIND), (2, OPEN), (4, TIGHT), (5, TIGHT)];
const LOOSE_FOUR: &[(usize, &str)] = &[(1, BLIND), (2, OPEN), (4, LOOSE), (5, LOOSE)];

const fn raised(name: &'static str, held: &'static [(usize, &'static str)], depth: i32) -> Spot {
    Spot { name, held, raiser: Some(2), raises: 1, put: 25, dead: &[5], depth }
}

const SPOTS: [Spot; 11] = [
    raised("raise, call, big blind", THREE, 1000),
    raised("raise, call, big blind, 50 bb", THREE, 500),
    raised("raise, call, big blind, 20 bb", THREE, 200),
    Spot { name: "button, both blinds", held: &[(0, SMALL_BLIND), (1, BLIND), (5, BUTTON)], raiser: Some(5), raises: 1, put: 25, dead: &[], depth: 1000 },
    Spot { name: "reraise, two calls", held: &[(1, RERAISE), (3, CALL_RERAISE), (5, CALL_RERAISE)], raiser: Some(1), raises: 2, put: 120, dead: &[5], depth: 1000 },
    raised("raise, two calls, big blind", FOUR, 1000),
    raised("raise, two loose calls, big blind", LOOSE_FOUR, 1000),
    raised("raise, two loose calls, big blind, 50 bb", LOOSE_FOUR, 500),
    Spot { name: "raise, strong call, button", held: &[(2, OPEN), (3, STRONG), (5, STRONG_LATE)], raiser: Some(2), raises: 1, put: 25, dead: &[5, 10], depth: 1000 },
    Spot { name: "raise, two strong calls, button", held: &[(2, OPEN), (3, STRONG), (4, STRONG_LATE), (5, STRONG_LATE)], raiser: Some(2), raises: 1, put: 25, dead: &[5, 10], depth: 1000 },
    Spot { name: "two limps, both blinds", held: &[(0, LIMP), (1, FREE), (3, LIMP), (5, LIMP)], raiser: None, raises: 0, put: 10, dead: &[], depth: 1000 },
];
fn measure(s: &Spot, ranges: &[[f32; N]], flops: &[Vec<Card>], iterations: u32) -> Vec<[f64; N]> {
    let players = ranges.len();
    let root = Root { street: 1, stacks: vec![s.depth - s.put; players], contrib: vec![s.put; players], dead: s.dead.to_vec(), big_blind: 10, chip: 1 };
    let river = if players > 3 { Sizes::new(&[0.8], &[], 1, 0.9) } else { Sizes::new(&[0.8], &[1.0], 2, 0.9) };
    let sizes = [Sizes::none(), Sizes::new(&[0.5], &[0.7], 2, 1.0), Sizes::new(&[0.75], &[], 1, 0.9), river];
    let cfg = SolverConfig::new(TreeConfig { sizes, bet_streets: 3 });
    let next = AtomicUsize::new(0);
    let work = || {
        let mut sums = vec![[[0f64; 2]; N]; players];
        while let Some((i, board)) = Some(next.fetch_add(1, Ordering::Relaxed)).and_then(|i| Some((i, flops.get(i)?))) {
            let dead = cards_mask(board);
            let here: Vec<Vec<f32>> = ranges.iter().map(|r| expand_range(r, dead)).collect();
            let mut order: Vec<usize> = (0..NUM_COMBOS).filter(|&c| combo_mask(c) & dead == 0).collect();
            Rng::new(i as u64).shuffle(&mut order);
            let mut seen = [0; N];
            order.retain(|&c| {
                let h = CLASS_OF[c] as usize;
                seen[h] += 1;
                seen[h] <= 2 || ranges.iter().any(|r| r[h] > 0.01)
            });
            let cfg = SolverConfig { seed: i as u64 + 1, ..cfg.clone() };
            let mut solver = Solver::new(&root, board, &here, &cfg, &[], &order);
            solver.enable_edge();
            solver.run(iterations * 2 / 5);
            solver.restart_edges();
            solver.run(iterations - iterations * 2 / 5);
            for (p, sum) in sums.iter_mut().enumerate() {
                for (edge, &c) in solver.edges(p).iter().zip(&solver.combos) {
                    let x = &mut sum[CLASS_OF[c as usize] as usize];
                    *x = [x[0] + *edge as f64, x[1] + 1.0];
                }
            }
        }
        sums
    };
    let parts: Vec<_> = std::thread::scope(|scope| {
        let all: Vec<_> = (0..4).map(|_| scope.spawn(work)).collect();
        all.into_iter().map(|x| x.join().unwrap()).collect()
    });
    let total = |p: usize, h: usize, k: usize| parts.iter().map(|x| x[p][h][k]).sum::<f64>();
    (0..players).map(|p| std::array::from_fn(|h| total(p, h, 0) / total(p, h, 1))).collect()
}
fn alone(s: &Spot, ratio: f32) -> Vec<[f32; N]> {
    let real = Realization::embedded();
    let line = Line { raises: s.raises, callers: 0, raiser: s.raiser.map(|x| x as u8), raised: 0, limped: s.raises == 0, sb: 0, bb: 1 };
    let seats: Vec<usize> = s.held.iter().map(|x| x.0).collect();
    let lead = s.raiser.unwrap_or(5);
    let last_but = |i: usize| *seats.iter().rev().find(|&&j| j != i).unwrap();
    let terms = |&i: &usize| {
        let other = if i == lead { last_but(i) } else { lead };
        let (oop, ip) = (i.min(other), i.max(other));
        let kind = pot_kind(&line, Place::of(oop, 6), Place::of(ip, 6), lead == ip);
        let blend = real.blend(false, kind, ratio);
        std::array::from_fn(|h| blend.iter().map(|&(k, w)| w * real.sets[k as usize].delta[2 * kind + (i == ip) as usize][h]).sum())
    };
    seats.iter().map(terms).collect()
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    assert!(a.len() > 2, "usage: multiway FLOPS ITERATIONS [SEED] [SPOT], env LIST=1 prints every hand");
    let seed = a.get(3).map_or(1, |x| x.parse().unwrap());
    let flops = representative_flops(a[1].parse().unwrap(), seed);
    println!("usual error, in pots, of what a hand wins with");
    println!("{:42} {:>8} {:>12} {:>9}", "", "equity", "two players", "in crowd");
    for s in SPOTS.iter().filter(|s| a.get(4).is_none_or(|x| s.name.contains(x.as_str()))) {
        let ranges: Vec<[f32; N]> = s.held.iter().map(|x| parse_range(x.1).unwrap()).collect();
        let players = ranges.len();
        let ratio = (s.depth - s.put) as f32 / (players as i32 * s.put + s.dead.iter().sum::<i32>()) as f32;
        let real = measure(s, &ranges, &flops, a[2].parse().unwrap());
        let alone = alone(s, ratio);
        let combos = |h: usize| tables().combos[h] as f64;
        let error = |term: &dyn Fn(usize, usize) -> f64, as_if: usize| {
            let average = |p: usize, x: &dyn Fn(usize) -> f64| {
                let held = |h: usize| combos(h) * ranges[p][h] as f64;
                (0..N).map(|h| held(h) * x(h)).sum::<f64>() / (0..N).map(held).sum::<f64>()
            };
            let total = |x: &dyn Fn(usize, usize) -> f64| (0..players).map(|p| average(p, &|h| x(p, h))).sum::<f64>();
            let missing = -total(term);
            let averages: Vec<f32> = (0..players).map(|p| average(p, &|h| term(p, h)) as f32).collect();
            let part = |p: usize, h: usize| burden(term(p, h) as f32, averages[p], h, as_if, missing as f32) as f64;
            let shift = missing / total(&part);
            let (mut sum, mut weight) = (0.0, 0.0);
            for (p, h) in (0..players).flat_map(|p| (0..N).map(move |h| (p, h))) {
                let w = combos(h) * ranges[p][h].max(0.05) as f64;
                sum += w * (term(p, h) + shift * part(p, h) - real[p][h]).powi(2);
                weight += w;
            }
            (sum / weight).sqrt()
        };
        let in_crowd = |p: usize, h: usize| term_in_crowd(alone[p][h], h, players, ratio) as f64;
        println!("{:42} {:8.3} {:12.3} {:9.3}", s.name, error(&|_, _| 0.0, 2), error(&|p, h| alone[p][h] as f64, 2), error(&in_crowd, players));
        if std::env::var("LIST").is_ok() {
            for (p, h) in (0..players).flat_map(|p| (0..N).map(move |h| (p, h))) {
                println!("player {p} {} {:.2} {:+.3} {:+.3} {:+.3}", class_name(h), ranges[p][h], real[p][h], alone[p][h], in_crowd(p, h));
            }
        }
    }
}
