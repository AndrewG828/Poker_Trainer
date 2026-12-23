//! Measures how much each starting hand over- or under-realises its equity in
//! every kind of pot, using the postflop solver.
//!
//! 1. solve preflop with the current tables, 2. take the ranges that reach the
//! flop in typical heads-up pots, 3. solve a sample of flops for each, 4. store
//! (value - equity) per hand class. Repeat until the charts stop moving.
//!
//! usage: calibrate PLAYERS(2|6) DEPTH_BB PREFLOP_ITERS FLOPS FLOP_ITERS SEED [mix]
//! `mix` is how much of the new measurement to blend in (default 1).
//! env REAL=file to update, env ONLY=text: just the scenarios containing it and
//! no file written, env THREADS=n, env SIZES="limp=0 open=2.5" for other preflop
//! sizes (see `PreflopSizes::with`), env RICH=n flops per pot for step 5, env
//! EXTRA=file: where step 5 puts its result, or gets it from if RICH is not set.
//!
//! What limits the accuracy is which flops are drawn, not how finely each is
//! solved: with 24 flops a class is off by 0.06 of the pot. Similar hands are
//! therefore described by a smooth function of their cards (error 0.02), and
//! most flops are solved with few bet sizes.
//! 5. These solves are quick and simple. A long one with many bet sizes gives
//! small pairs 3 to 8% of the pot more and the player in position 1% less. The
//! difference is measured on some of the flops, over all pots of similar depth
//! together, and added. (With many sizes but few rounds the difference looks four
//! times as large and hurts the big blind: weak hands lose most while a strategy
//! is unfinished. See `examples/menu_classes.rs`.)
use poker_engine::boards::canonical_boards;
use poker_engine::cards::*;
use poker_engine::charts::{chart_sizes, chart_spot};
use poker_engine::equity169::N;
use poker_engine::preflop::*;
use poker_engine::rng::Rng;
use poker_engine::solver::*;
use poker_engine::tree::*;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Instant;
use Kind::*;

/// Stack-to-pot ratios: below the first the number of bet sizes hardly matters,
/// above the second there is room for three big bets.
const SHALLOW: f32 = 2.5;
const DEEP: f32 = 8.0;
const RICH_ITERS: u32 = 1600;

struct Scenario {
    name: &'static str,
    line: Vec<Kind>,
    /// Postflop order: (out of position, in position) seats.
    seats: (usize, usize),
    weight: f32,
}

fn scenarios(players: usize) -> Vec<Scenario> {
    let s = |name, line: &[(Kind, usize)], seats, weight| Scenario {
        name,
        line: line.iter().flat_map(|&(k, n)| vec![k; n]).collect(),
        seats,
        weight,
    };
    if players == 2 {
        return vec![
            s("BTN limps, BB checks", &[(Call, 1), (Check, 1)], (0, 1), 1.0),
            s("BTN limps, BB raises, BTN calls", &[(Call, 1), (Raise, 1), (Call, 1)], (0, 1), 1.0),
            s("BTN raises, BB calls", &[(Raise, 1), (Call, 1)], (0, 1), 1.0),
            s("BB 3-bets, BTN calls", &[(Raise, 2), (Call, 1)], (0, 1), 1.0),
            s("BTN 4-bets, BB calls", &[(Raise, 3), (Call, 1)], (0, 1), 1.0),
        ];
    }
    // Six-handed: SB BB LJ HJ CO BTN = seats 0..5.
    vec![
        s("SB limps, BB checks", &[(Fold, 4), (Call, 1), (Check, 1)], (0, 1), 1.0),
        s("SB limps, BB raises, SB calls", &[(Fold, 4), (Call, 1), (Raise, 1), (Call, 1)], (0, 1), 1.0),
        s("LJ raises, BB calls", &[(Raise, 1), (Fold, 4), (Call, 1)], (1, 2), 1.0),
        s("CO raises, BB calls", &[(Fold, 2), (Raise, 1), (Fold, 2), (Call, 1)], (1, 4), 1.0),
        s("BTN raises, BB calls", &[(Fold, 3), (Raise, 1), (Fold, 1), (Call, 1)], (1, 5), 1.0),
        s("SB raises, BB calls", &[(Fold, 4), (Raise, 1), (Call, 1)], (0, 1), 1.0),
        s("LJ raises, BTN calls", &[(Raise, 1), (Fold, 2), (Call, 1), (Fold, 2)], (2, 5), 1.0),
        s("CO raises, BTN calls", &[(Fold, 2), (Raise, 1), (Call, 1), (Fold, 2)], (4, 5), 1.0),
        s("BB 3-bets LJ", &[(Raise, 1), (Fold, 4), (Raise, 1), (Call, 1)], (1, 2), 1.0),
        s("BB 3-bets BTN", &[(Fold, 3), (Raise, 1), (Fold, 1), (Raise, 1), (Call, 1)], (1, 5), 1.0),
        s("SB 3-bets BTN", &[(Fold, 3), (Raise, 2), (Fold, 1), (Call, 1)], (0, 5), 1.0),
        s("BTN 3-bets CO", &[(Fold, 2), (Raise, 2), (Fold, 2), (Call, 1)], (4, 5), 1.0),
        s("BB 3-bets SB", &[(Fold, 4), (Raise, 2), (Call, 1)], (0, 1), 1.0),
        s("BTN 4-bets BB", &[(Fold, 3), (Raise, 1), (Fold, 1), (Raise, 2), (Call, 1)], (1, 5), 1.0),
        s("CO 4-bets BTN", &[(Fold, 2), (Raise, 2), (Fold, 2), (Raise, 1), (Call, 1)], (4, 5), 1.0),
    ]
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let arg = |i: usize, d: f64| a.get(i).map(|x| x.parse::<f64>().unwrap()).unwrap_or(d);
    let players = arg(1, 6.0) as usize;
    let depth = arg(2, 100.0) as f32;
    let (pre_iters, flops, flop_iters, seed) = (arg(3, 100.0) as u32, arg(4, 32.0) as usize, arg(5, 400.0) as u32, arg(6, 1.0) as u64);
    let mix = arg(7, 1.0) as f32;
    let only = std::env::var("ONLY").ok();
    let threads: usize = std::env::var("THREADS").ok().and_then(|x| x.parse().ok()).unwrap_or(3);
    let spot = chart_spot(players, depth);
    let bb = spot.betting.big_blind;
    let file = std::env::var("REAL").unwrap_or("data/realize.bin".into());
    let old_all = Realization::from_bytes(&std::fs::read(&file).unwrap_or_default());
    let t = Instant::now();
    let sizes = chart_sizes(players, depth).with(&std::env::var("SIZES").unwrap_or_default());
    let mut pre = PreflopSolver::new(&spot, &sizes, &old_all, &[], usize::MAX);
    pre.run(pre_iters);
    println!("preflop: {} iterations, {:?}, gap {:.3} bb", pre_iters, t.elapsed(), pre.nash_gap());
    let picks = representative_flops(flops, seed);

    let mut sum = vec![[0f64; N]; 2 * POTS];
    let mut wt = vec![0f64; 2 * POTS];
    let mut sprs = [(0f32, 0f32); POTS];
    let rich_flops: usize = std::env::var("RICH").ok().and_then(|x| x.parse().ok()).unwrap_or(0);
    // Rich minus lean, for deep and for shallow pots: per position the sum over
    // combos and their number, and how often each class is really held.
    let mut extra = vec![[[[0f64; 3]; N]; 2]; 2];
    let mut tables_of: Vec<(usize, usize, f32)> = vec![];
    for s in scenarios(players).iter().filter(|s| only.as_ref().is_none_or(|o| s.name.contains(o.as_str()))) {
        let t = Instant::now();
        let Some((leaf, reach)) = pre.follow(&s.line) else {
            println!("{}: line not in the tree", s.name);
            continue;
        };
        if pre.nodes[leaf].kind != PKind::Leaf {
            println!("{}: does not end in a flop at this depth", s.name);
            continue;
        }
        let (oop, ip) = s.seats;
        // Replay the bets to learn pot and stacks.
        let mut b = spot.betting.clone();
        let mut line = spot.line;
        let mut id = 0;
        for &k in &s.line {
            let i = pre.actions(id).iter().position(|x| x.kind == k).unwrap();
            let (act, who, bet) = (pre.actions(id)[i], b.next.unwrap(), b.bet);
            b.apply(who, act);
            line = line.after(who, act, bet);
            id = pre.nodes[id].first_child as usize + i;
        }
        let kind = pot_kind(&line, Place::of(oop, players), Place::of(ip, players), line.raiser == Some(ip as u8));
        let root = Root {
            street: 1,
            stacks: vec![b.behind(oop), b.behind(ip)],
            contrib: vec![b.commit[oop], b.commit[ip]],
            dead: (0..players).filter(|&i| i != oop && i != ip).map(|i| b.commit[i]).filter(|&x| x > 0).collect(),
            big_blind: bb,
            chip: 1,
        };
        let spr = b.behind(oop).min(b.behind(ip)) as f32 / root.pot() as f32;
        if spr < 0.25 {
            println!("{:32} all-in or nearly so, nothing to measure", s.name);
            continue;
        }
        sprs[kind].0 += spr * s.weight;
        sprs[kind].1 += s.weight;
        let f = Sizes::new(&[0.5], &[0.6], 2, 1.0);
        let tn = Sizes::new(&[0.75], &[0.7], 2, 0.9);
        let rv = Sizes::new(&[0.8], &[], 1, 0.9);
        let cfg = SolverConfig::new(TreeConfig { sizes: [Sizes::none(), f, tn, rv], bet_streets: 3 });
        let next = AtomicUsize::new(0);
        let many = SolverConfig::new(TreeConfig {
            sizes: [
                Sizes::none(),
                Sizes::new(&[0.33, 0.75], &[0.6], 3, 1.0),
                Sizes::new(&[0.33, 0.75, 1.3], &[0.7], 3, 1.5),
                Sizes::new(&[0.4, 0.8, 1.5], &[0.8], 2, 1.5),
            ],
            bet_streets: 3,
        });
        let compare = if spr >= SHALLOW { rich_flops } else { 0 };
        type Part = ([[f64; N]; 2], [[f64; N]; 2], [f64; 2], [[[f64; 2]; N]; 2]);
        let parts: Vec<Part> = std::thread::scope(|scope| {
            let hs: Vec<_> = (0..threads)
                .map(|_| {
                    let (picks, next, root, cfg, many, reach) = (&picks, &next, &root, &cfg, &many, &reach);
                    scope.spawn(move || {
                        let mut diff = [[[0f64; 2]; N]; 2];
                        let mut num = [[0f64; N]; 2];
                        let mut den = [[0f64; N]; 2];
                        let mut avg = [0f64; 2];
                        loop {
                            let i = next.fetch_add(1, Ordering::Relaxed);
                            if i >= picks.len() {
                                return (num, den, avg, diff);
                            }
                            let board = &picks[i];
                            let dead = cards_mask(board);
                            let r = vec![expand_range(&reach[oop], dead), expand_range(&reach[ip], dead)];
                            // Classes neither player holds are represented by a
                            // single combo: they only need a rough value.
                            let mut seen = [false; N];
                            let mut also: Vec<usize> = vec![];
                            let mut rng = Rng::new(i as u64 * 31 + seed);
                            let mut order: Vec<usize> = (0..NUM_COMBOS).collect();
                            rng.shuffle(&mut order);
                            for c in order {
                                let h = CLASS_OF[c] as usize;
                                let held = reach[oop][h].max(reach[ip][h]) > 0.01;
                                if combo_mask(c) & dead == 0 && (held || !seen[h]) {
                                    seen[h] = true;
                                    also.push(c);
                                }
                            }
                            let solve = |c: &SolverConfig, iters: u32| {
                                let mut c = c.clone();
                                c.seed = i as u64 + 1;
                                let mut s = Solver::new(root, board, &r, &c, &[], &also);
                                s.enable_edge();
                                s.run(iters * 2 / 5);
                                s.restart_edges();
                                s.run(iters - iters * 2 / 5);
                                s
                            };
                            let mut s = solve(cfg, flop_iters);
                            if i < compare {
                                // Both start with the same cards, which cancels some of the noise.
                                let mut a = solve(many, RICH_ITERS);
                                for p in 0..2 {
                                    let (x, y) = (a.edges(p), s.edges(p));
                                    for (k, &cb) in a.combos.iter().enumerate() {
                                        let d = &mut diff[p][CLASS_OF[cb as usize] as usize];
                                        d[0] += (x[k] - y[k]) as f64;
                                        d[1] += 1.0;
                                    }
                                }
                            }
                            for p in 0..2 {
                                let e = s.edges(p);
                                for (k, &cb) in s.combos.iter().enumerate() {
                                    let h = CLASS_OF[cb as usize] as usize;
                                    num[p][h] += e[k] as f64;
                                    den[p][h] += 1.0;
                                    avg[p] += (s.range[p][k] * e[k]) as f64;
                                }
                            }
                        }
                    })
                })
                .collect();
            hs.into_iter().map(|h| h.join().unwrap()).collect()
        });
        let mut delta = [[0f64; N]; 2];
        let mut mean = [0f64; 2];
        for p in 0..2 {
            for h in 0..N {
                let (n, d) = parts.iter().fold((0.0, 0.0), |x, q| (x.0 + q.0[p][h], x.1 + q.1[p][h]));
                delta[p][h] = n / d;
            }
            mean[p] = parts.iter().map(|q| q.2[p]).sum::<f64>() / picks.len() as f64;
        }
        let pct = |r: &[f32; N]| range_fraction(r) * 100.0;
        println!(
            "{:32} pot {:5.1} SPR {:5.2}  ranges {:4.1}% / {:4.1}%   average edge OOP {:+.3} IP {:+.3}   ({:.1?})",
            s.name, root.pot() as f32 / bb as f32, spr, pct(&reach[oop]), pct(&reach[ip]), mean[0], mean[1], t.elapsed()
        );
        if only.is_some() {
            // For comparing two ways of measuring: every class, one per line.
            for h in 0..N {
                println!("{} {} {:.4} {:.4}", h, class_name(h), delta[0][h], delta[1][h]);
            }
        }
        for (p, seat) in [(0, oop), (1, ip)] {
            tables_of.push((2 * kind + p, (spr < DEEP) as usize, s.weight));
            for q in &parts {
                for h in 0..N {
                    let x = &mut extra[(spr < DEEP) as usize][p][h];
                    x[0] += q.3[p][h][0];
                    x[1] += q.3[p][h][1];
                    x[2] += q.3[p][h][1] * reach[seat][h] as f64;
                }
            }
            let d = describe(&delta[p], &reach[seat], picks.len());
            for h in 0..N {
                sum[2 * kind + p][h] += d[h] * s.weight as f64;
            }
            wt[2 * kind + p] += s.weight as f64;
        }
    }
    let extra_file = std::env::var("EXTRA").ok();
    let extra: Option<Vec<[f64; N]>> = if rich_flops > 0 {
        Some((0..4).map(|i| describe_difference(&extra[i / 2][i % 2])).collect())
    } else {
        extra_file.as_ref().map(|f| {
            let b = std::fs::read(f).unwrap();
            let all: Vec<f64> = b.chunks_exact(4).map(|x| f32::from_le_bytes(x.try_into().unwrap()) as f64).collect();
            all.chunks_exact(N).map(|c| c.try_into().unwrap()).collect()
        })
    };
    if let Some(extra) = extra {
        for (i, d) in extra.iter().enumerate() {
            let (g, p) = (i / 2, i % 2);
            let of = |h: &str| format!("{h} {:+.3}", d[class_from_name(h).unwrap()]);
            println!(
                "careful solves, {} {}: {}",
                ["deep", "shallow"][g],
                ["OOP", "IP "][p],
                ["22", "66", "TT", "AA", "A5s", "KQs", "87s", "54s", "A5o", "AJo", "KTo", "T9o"].map(of).join("  ")
            );
            for &(t, group, w) in tables_of.iter().filter(|x| x.0 % 2 == p) {
                if group == g && sprs[t / 2].0 / sprs[t / 2].1 >= SHALLOW {
                    for h in 0..N {
                        sum[t][h] += d[h] * w as f64;
                    }
                }
            }
        }
        if let (true, Some(f)) = (rich_flops > 0, &extra_file) {
            let bytes: Vec<u8> = extra.iter().flatten().flat_map(|x| (*x as f32).to_le_bytes()).collect();
            std::fs::write(f, bytes).unwrap();
        }
    }
    if only.is_some() {
        return;
    }
    let old = old_all.sets.iter().find(|s| s.heads_up == (players == 2) && (s.depth_bb - depth).abs() < 0.5).cloned();
    let mix = if old.is_some() { mix } else { 1.0 };
    let old = old.unwrap_or(RealSet::zero(depth, players == 2));
    let mut out = RealSet::zero(depth, players == 2);
    for k in 0..POTS {
        out.spr[k] = if sprs[k].1 > 0.0 { sprs[k].0 / sprs[k].1 } else { 0.0 };
        for t in [2 * k, 2 * k + 1] {
            if wt[t] == 0.0 {
                continue;
            }
            let new: Vec<f32> = sum[t].iter().map(|x| (x / wt[t]) as f32).collect();
            // A pot that could not be measured last time has nothing to blend.
            let m = if old.spr[k] > 0.0 { mix } else { 1.0 };
            for h in 0..N {
                out.delta[t][h] = old.delta[t][h] * (1.0 - m) + new[h] * m;
            }
        }
    }
    // Pots that hardly occur at this kind of table borrow from similar ones.
    let borrow: &[(usize, usize)] =
        if players == 2 { &[(1, 5), (3, 5), (4, 5), (6, 2), (7, 2), (8, 9), (10, 12), (11, 12), (13, 9)] } else { &[(2, 6)] };
    for &(k, from) in borrow {
        out.spr[k] = out.spr[from];
        out.delta[2 * k] = out.delta[2 * from];
        out.delta[2 * k + 1] = out.delta[2 * from + 1];
    }
    let mut all = old_all.clone();
    all.insert(out);
    std::fs::write(&file, all.to_bytes()).unwrap();
    println!("wrote {file}: {:?}", all.sets.iter().map(|s| (if s.heads_up { 2 } else { 6 }, s.depth_bb)).collect::<Vec<_>>());
}

/// A small set of flops that together look like all flops: many random sets
/// are drawn and the one whose ranks, suits, pairs and connectedness are closest
/// to the true frequencies is kept.
fn representative_flops(k: usize, seed: u64) -> Vec<Vec<Card>> {
    let all = canonical_boards(3);
    let w: Vec<f32> = all.iter().map(|x| x.1 as f32).collect();
    let total: f32 = w.iter().sum();
    let features = |b: &[Card]| -> Vec<f32> {
        let mut r: Vec<usize> = b.iter().map(|c| (c >> 2) as usize).collect();
        r.sort_unstable_by(|a, b| b.cmp(a));
        let mut f = vec![0f32; 13 * 3 + 6];
        for (i, &x) in r.iter().enumerate() {
            f[i * 13 + x] = 1.0;
        }
        let mut suits = [0; 4];
        b.iter().for_each(|c| suits[(c & 3) as usize] += 1);
        f[39 + *suits.iter().max().unwrap() as usize - 1] = 1.0;
        f[42] = (r[0] == r[1] || r[1] == r[2]) as u8 as f32;
        let span = r[0] - r[2];
        f[43] = (r[0] != r[1] && r[1] != r[2] && span <= 4) as u8 as f32;
        f[44] = (r[0] - r[1] == 1) as u8 as f32;
        f
    };
    let fs: Vec<Vec<f32>> = all.iter().map(|x| features(&x.0)).collect();
    let d = fs[0].len();
    let mut mean = vec![0f32; d];
    for (f, &w) in fs.iter().zip(&w) {
        for j in 0..d {
            mean[j] += f[j] * w / total;
        }
    }
    let mut rng = Rng::new(seed);
    let mut best = (f32::INFINITY, vec![]);
    for _ in 0..4000 {
        let pick: Vec<usize> = (0..k).map(|_| rng.weighted(&w)).collect();
        let score: f32 = (0..d)
            .map(|j| {
                let m = pick.iter().map(|&i| fs[i][j]).sum::<f32>() / k as f32;
                let weight = if j >= 39 { 3.0 } else { 1.0 };
                weight * (m - mean[j]).powi(2) / (mean[j] * (1.0 - mean[j]) + 1e-3)
            })
            .sum();
        if score < best.0 {
            best = (score, pick);
        }
    }
    best.1.iter().map(|&i| all[i].0.clone()).collect()
}

/// Replaces noisy measurements by a smooth function of the cards plus the part
/// of each hand's own deviation that can be trusted after this many flops.
fn describe(raw: &[f64; N], reach: &[f32; N], flops: usize) -> [f64; N] {
    const F: usize = 27;
    let features = |h: usize| -> [f64; F] {
        let (row, col) = (h / 13, h % 13);
        let (hi, lo) = (12 - row.min(col), 12 - row.max(col));
        let (x, y) = (hi as f64 / 12.0, lo as f64 / 12.0);
        let mut f = [0f64; F];
        if row == col {
            for k in 0..5 {
                f[22 + k] = x.powi(k as i32);
            }
            return f;
        }
        let is = |b: bool| b as u8 as f64;
        let s = is(row < col);
        let gap = hi - lo;
        let v = [
            1.0, x, y, x * x, y * y, x * y, x * x * x, y * y * y, s, s * x, s * y, s * x * y,
            is(gap == 1), is(gap == 2), is(gap == 3), is(gap == 4), s * is(gap == 1), s * is(gap == 2),
            is(hi == 12), is(hi == 12 && lo <= 3), is(hi == 11), s * is(hi == 12),
        ];
        f[..22].copy_from_slice(&v);
        f
    };
    // Least squares with a little ridge; hands that are actually played count most.
    let mut m = [[0f64; F + 1]; F];
    for k in 0..F {
        m[k][k] = 1.0;
    }
    for h in 0..N {
        let f = features(h);
        let w = class_combos(h) as f64 * (0.15 + reach[h] as f64);
        for i in 0..F {
            for j in 0..F {
                m[i][j] += w * f[i] * f[j];
            }
            m[i][F] += w * f[i] * raw[h];
        }
    }
    solve_linear(&mut m);
    let trust = flops as f64 / (flops as f64 + 136.0);
    let mut out = [0f64; N];
    for h in 0..N {
        let model: f64 = features(h).iter().enumerate().map(|(k, x)| x * m[k][F] / m[k][k]).sum();
        out[h] = model + trust * (raw[h] - model);
    }
    out
}

/// The same for the difference between two solves of the same flops, which has
/// far fewer reasons: (sum, combos, combos weighted by how often they are held).
fn describe_difference(sum: &[[f64; 3]; N]) -> [f64; N] {
    const F: usize = 13;
    let features = |h: usize| -> [f64; F] {
        let (row, col) = (h / 13, h % 13);
        let (hi, lo) = (12 - row.min(col), 12 - row.max(col));
        let (x, y) = (hi as f64 / 12.0, lo as f64 / 12.0);
        let mut f = [0f64; F];
        if row == col {
            (f[10], f[11], f[12]) = (1.0, x, x * x);
            return f;
        }
        let is = |b: bool| b as u8 as f64;
        let s = is(row < col);
        f[..10].copy_from_slice(&[1.0, x, y, x * y, s, s * x, s * y, is(hi - lo == 1), is(hi - lo == 2), is(hi == 12)]);
        f
    };
    let mut m = [[0f64; F + 1]; F];
    for (k, row) in m.iter_mut().enumerate() {
        row[k] = 1.0;
    }
    for h in 0..N {
        let [total, count, held] = sum[h];
        if count == 0.0 {
            continue;
        }
        let (f, w) = (features(h), 0.1 * count + held);
        for i in 0..F {
            for j in 0..F {
                m[i][j] += w * f[i] * f[j];
            }
            m[i][F] += w * f[i] * total / count;
        }
    }
    solve_linear(&mut m);
    let mut out = [0f64; N];
    for (h, o) in out.iter_mut().enumerate() {
        *o = features(h).iter().enumerate().map(|(k, x)| x * m[k][F] / m[k][k]).sum();
    }
    out
}

/// Gauss-Jordan elimination: afterwards the solution is `m[k][last] / m[k][k]`.
fn solve_linear<const R: usize, const C: usize>(m: &mut [[f64; C]; R]) {
    for k in 0..R {
        let p = (k..R).max_by(|&a, &b| m[a][k].abs().total_cmp(&m[b][k].abs())).unwrap();
        m.swap(k, p);
        for i in 0..R {
            if i != k {
                let q = m[i][k] / m[k][k];
                for j in k..C {
                    m[i][j] -= q * m[k][j];
                }
            }
        }
    }
}
