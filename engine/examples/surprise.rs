//! How well a bet that balanced play never makes is judged after the usual
//! number of rounds, compared with a very long solve of the same problem.
//!
//! usage: surprise ROUNDS LONG
use poker_engine::cards::*;
use poker_engine::solver::*;
use poker_engine::street::*;
use poker_engine::tree::*;
use Kind::*;

fn main() {
    let a: Vec<u32> = std::env::args().skip(1).map(|x| x.parse().unwrap()).collect();
    let (rounds, long) = (a[0], a[1]);
    let oop = parse_range("22-JJ,A2s-AQs,K8s+,Q9s+,J8s+,T8s+,97s+,87s,76s,65s,ATo-AQo,KTo+,QTo+,JTo").unwrap();
    let ip = parse_range("22+,A2s+,K7s+,Q8s+,J8s+,T8s+,97s+,86s+,76s,65s,54s,A8o+,KTo+,QTo+,JTo").unwrap();
    let spots = [
        ("Ks 8d 3c", 800), ("9h 8h 5c", 1500), ("Ks 8d 3c 5h", 3000), ("Qh Th 6h 2d", 3600), ("Jc 7d 2s 7h", 120), ("As 9d 4c Kh", 2400),
        ("Kd 9s 4c 7h 2s", 3600), ("Qh Jh 6s 2c 3h", 150), ("8c 8d 5s Tc Ah", 5000), ("Ad Kc 6h 6d 2s", 9000),
    ];
    let results: Vec<(f32, f32, String)> = std::thread::scope(|sc| {
        let jobs: Vec<_> = spots
            .iter()
            .map(|&(text, to)| {
                let (oop, ip) = (&oop, &ip);
                sc.spawn(move || {
                    let board = parse_cards(text).unwrap();
                    let dead = cards_mask(&board);
                    let ranges = vec![expand_range(oop, dead), expand_range(ip, dead)];
                    let street = board.len() - 2;
                    let menu = Sizes::new(&[0.33, 0.75], &[0.7], 3, 1.0);
                    let later = Sizes::new(&[0.75], &[], 1, 0.9);
                    let mut cfg = SolverConfig::new(TreeConfig { sizes: [Sizes::none(), menu.clone(), if street == 2 { menu.clone() } else { later.clone() }, if street == 3 { menu } else { later }], bet_streets: 3 });
                    cfg.track_values = true;
                    cfg.tremble = 0.01;
                    let root = Root::heads_up(street as u8, 1200, 9000, 200, 10);
                    let bet = Action::new(Bet, to);
                    let solve = |first: u32, more: u32, seed: u64| {
                        let mut c = cfg.clone();
                        c.seed = seed;
                        let mut s = Street::new(root.clone(), &board, ranges.clone(), c, &[], &[]);
                        s.run(first);
                        let due = s.push(bet, first * 15 / 100);
                        s.run(if due { more } else { 0 });
                        let k = (0..).position(|i| s.play(0).1[i] == bet).unwrap();
                        let ev = s.values(0);
                        let n = s.play(0).1.len();
                        // Bet against the best alternative.
                        let gap: Vec<f32> = (0..NUM_COMBOS)
                            .map(|c| ev[k * NUM_COMBOS + c] - (0..n).filter(|&i| i != k).map(|i| ev[i * NUM_COMBOS + c]).fold(f32::MIN, f32::max))
                            .collect();
                        let f = s.facts(0, s.solver.combos[0] as usize);
                        let p = s.play_balanced(0).2[k * NUM_COMBOS..(k + 1) * NUM_COMBOS].to_vec();
                        (gap, f.response[k].unwrap().fold, 100.0 * f.range_freq[k], p)
                    };
                    let (truth, f0, often0, p0) = solve(long, long, 99);
                    let (mut never, mut ten, mut some) = (0f32, 0f32, 0f32);
                    let mut often = 0f32;
                    let (mut err, mut w, mut good, mut fold) = (0f32, 0f32, 0f32, 0f32);
                    for seed in 1..=3 {
                        let (x, f, o, p) = solve(rounds, rounds / 2, seed);
                        for c in (0..NUM_COMBOS).filter(|&c| p0[c] < 0.02) {
                            never += ranges[0][c];
                            ten += ranges[0][c] * (p[c] >= 0.1) as i32 as f32;
                            some += ranges[0][c] * (p[c] >= 0.035) as i32 as f32;
                        }
                        often += o / 3.0;
                        fold += f / 3.0;
                        for c in 0..NUM_COMBOS {
                            err += ranges[0][c] * (x[c] - truth[c]).powi(2);
                            // Bets that look better than anything else by 2% of the pot or more.
                            good += ranges[0][c] * (x[c] > 24.0) as i32 as f32;
                            w += ranges[0][c];
                        }
                    }
                    let t = ranges[0].iter().zip(&truth).map(|(w, x)| w * (*x > 24.0) as i32 as f32).sum::<f32>() / ranges[0].iter().sum::<f32>();
                    let rms = (err / w).sqrt() / 1200.0;
                    (rms, good / w, format!("{text:15} bet {to:5}: off by {:4.1}% of the pot, looks better than the rest with {:4.1}% of hands (long {:4.1}%), folds {fold:.2} ({f0:.2}), {often:.1}% of the range ({often0:.1}%), wrongly 10%+ {:.1}% 3.5%+ {:.1}%", 100.0 * rms, 100.0 * good / w, 100.0 * t, 100.0 * ten / never, 100.0 * some / never))
                })
            })
            .collect();
        jobs.into_iter().map(|j| j.join().unwrap()).collect()
    });
    for r in &results {
        println!("{}", r.2);
    }
    let n = results.len() as f32;
    println!("average: off by {:.2}% of the pot, better with {:.1}%", 100.0 * results.iter().map(|r| r.0).sum::<f32>() / n, 100.0 * results.iter().map(|r| r.1).sum::<f32>() / n);
}
