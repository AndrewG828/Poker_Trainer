//! Bots against bots: win rates, and the numbers poker trackers show.
//!
//! Every deal is played once per seat with the players moved round the table,
//! so that everybody gets the same cards and positions. All-in pots count with
//! their average result. Both remove most of the luck.
//!
//! usage: selfplay STYLES DEALS SEED [THREADS]
//!   STYLES  one per seat, separated by commas: gto adaptive tag lag nit station maniac
//! env CHARTS=dir, EFFORT=1 (multiplies the solver budgets), DEPTH=100,
//! WARM=deals played first without counting, so that habits are known.
use poker_engine::arena::*;
use poker_engine::brain::*;
use poker_engine::charts::Chart;
use poker_engine::rng::Rng;
use poker_engine::session::Limits;
use poker_engine::style::Style;
use std::collections::BTreeMap;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Instant;

fn env(name: &str, default: f64) -> f64 {
    std::env::var(name).ok().and_then(|x| x.parse().ok()).unwrap_or(default)
}

pub fn fast(effort: f64) -> Limits {
    let i = |x: f64| (x * effort.sqrt()).round() as u32;
    let w = effort.sqrt();
    Limits { post: [0.0, 2.5e5 * w, 1.6e5 * w, 1.6e5 * w], pre: (120.0 * w) as usize, enough: [i(40.0), i(90.0), i(120.0), i(160.0)], crowd: (150_000, 1.2e8 * effort), rough: true }
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let names: Vec<String> = a[1].split(',').map(|s| s.to_string()).collect();
    let style = |s: &str| match s {
        "gto" => Style::Gto,
        "adaptive" => Style::Adaptive,
        "tag" => Style::Tag,
        "lag" => Style::Lag,
        "nit" => Style::Nit,
        "station" => Style::Station,
        "maniac" => Style::Maniac,
        _ => panic!("unknown style {s}"),
    };
    let n = names.len();
    let (deals, seed): (usize, u64) = (a[2].parse().unwrap(), a[3].parse().unwrap());
    let threads: usize = a.get(4).map(|x| x.parse().unwrap()).unwrap_or(2);
    let players: Vec<Player> = names.iter().enumerate().map(|(i, s)| Player { id: i as u64 + 1, style: Some(style(s)) }).collect();
    let depth = env("DEPTH", 100.0);
    let warm = env("WARM", 0.0) as usize;
    let limits = fast(env("EFFORT", 1.0));
    let dir = std::env::var("CHARTS").unwrap_or("../public/charts".into());
    let files: Vec<Vec<u8>> = std::fs::read_dir(&dir)
        .map(|d| d.map(|f| std::fs::read(f.unwrap().path()).unwrap()).collect())
        .unwrap_or_default();
    let next = AtomicUsize::new(0);
    let t = Instant::now();
    let parts: Vec<(Vec<Stats>, Vec<f64>)> = std::thread::scope(|scope| {
        let hs: Vec<_> = (0..threads)
            .map(|w| {
                let (players, limits, files, next) = (&players, &limits, &files, &next);
                scope.spawn(move || {
                    let mut brain = Brain::new(limits.clone());
                    files.iter().filter_map(|f| Chart::from_bytes(f)).for_each(|c| brain.lib.add(c));
                    let mut stats = vec![Stats::default(); n];
                    let mut per_deal = vec![];
                    let stacks = vec![(100.0 * depth) as i32; n];
                    let play = |brain: &mut Brain, k: u64, stats: Option<&mut Vec<Stats>>| -> Vec<f32> {
                        let mut r = Rng::new(k.wrapping_mul(0x5851_F42D_4C95_7F2D) + 77);
                        let d = deck(&mut r);
                        let mut sum = vec![0f32; n];
                        let mut keep = stats;
                        for turn in 0..n {
                            let seated = rotate(players, turn);
                            let h = play_hand(brain, &stacks, (50, 100), 10, &seated, &d, &mut r);
                            for seat in 0..n {
                                let who = (seat + turn) % n;
                                sum[who] += h.net[seat] / 100.0;
                                if let Some(s) = keep.as_deref_mut() {
                                    s[who].add(&h, seat, 100, n);
                                }
                            }
                        }
                        sum
                    };
                    for k in 0..warm {
                        play(&mut brain, seed * 1_000_003 + 9_000_000 + (w * warm + k) as u64, None);
                    }
                    loop {
                        let k = next.fetch_add(1, Ordering::Relaxed);
                        if k >= deals {
                            return (stats, per_deal);
                        }
                        let s = play(&mut brain, seed * 1_000_003 + k as u64, Some(&mut stats));
                        per_deal.push(s[0] as f64 / n as f64);
                        if w == 0 && k % 200 < threads && k > 0 {
                            eprintln!("{k} deals, {:.0?}", t.elapsed());
                        }
                    }
                })
            })
            .collect();
        hs.into_iter().map(|h| h.join().unwrap()).collect()
    });
    let mut total: BTreeMap<String, Stats> = BTreeMap::new();
    for (s, _) in &parts {
        for (i, x) in s.iter().enumerate() {
            total.entry(names[i].clone()).or_default().merge(x);
        }
    }
    println!("{} seats, {deals} deals x {n} rotations, {depth} bb, {:.0?}", n, t.elapsed());
    for (name, s) in &total {
        println!("{name:9}{}", s.line());
    }
    // The spread between deals is what is left of the luck after rotating.
    let d: Vec<f64> = parts.iter().flat_map(|p| p.1.iter().copied()).collect();
    let mean = d.iter().sum::<f64>() / d.len() as f64;
    let var = d.iter().map(|x| (x - mean) * (x - mean)).sum::<f64>() / d.len() as f64;
    println!("first player ({}): {:+.1} ±{:.1} bb/100 after removing the luck of the cards", names[0], 100.0 * mean, 100.0 * (var / d.len() as f64).sqrt());
}
