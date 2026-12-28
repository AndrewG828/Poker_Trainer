use poker_engine::cards::*;
use poker_engine::eval::*;
use poker_engine::solver::*;
use poker_engine::street::Street;
use poker_engine::tree::*;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;
use std::time::Instant;

const BB: i32 = 100;
const BOARDS: [&str; 4] = ["Ks7d2c", "9h6h2s", "Ah8d4d", "Tc9d8s"];
const DEPTHS: [i32; 3] = [50, 100, 200];
fn is_strong(h: usize, board: &[Card]) -> bool {
    let (a, b) = COMBOS[h];
    let made = category(eval_cards(&[board, &[a, b]].concat()));
    made > TWO_PAIR || made == TWO_PAIR && rank(a) != rank(b)
}

#[derive(Default, Clone)]
struct Sum {
    mass: f64,
    gap: f64,
    off: f64,
    square: f64,
    seconds: f64,
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    assert!(a.len() > 1, "usage: strong ITERATIONS_OF_THE_JUDGE [THREADS]");
    let judge_it: u32 = a[1].parse().unwrap();
    let threads: usize = a.get(2).map_or(1, |x| x.parse().unwrap());
    let button = parse_range("22+,A2s+,K2s+,Q2s+,J4s+,T6s+,96s+,85s+,74s+,64s+,53s+,43s,A5o+,K8o+,Q9o+,J9o+,T9o,98o").unwrap();
    let mut blind = parse_range("22+,A2s+,K2s+,Q2s+,J4s+,T6s+,95s+,85s+,74s+,64s+,53s+,A2o+,K5o+,Q8o+,J8o+,T8o+,97o+,87o").unwrap();
    for (h, w) in [("AA", 0.0), ("KK", 0.0), ("QQ", 0.0), ("JJ", 0.0), ("AKs", 0.0), ("AKo", 0.0), ("AQs", 0.0), ("TT", 0.33), ("A5o", 0.13), ("A5s", 0.31)] {
        blind[class_from_name(h).unwrap()] = w;
    }
    let s = Sizes::new;
    let make = |flop: Sizes, turn: Sizes, river: Sizes| TreeConfig { sizes: [Sizes::none(), flop, turn, river], bet_streets: 3 };
    let flop = |raises: u8| s(&[0.33, 0.75], &[0.6], raises, 1.0);
    let judge = make(flop(3), s(&[0.33, 0.75, 1.3], &[0.7], 3, 1.5), s(&[0.4, 0.8, 1.5], &[0.8], 3, 2.5));
    let tries = [
        ("no raises later, 1000", make(flop(3), s(&[0.75], &[], 1, 0.9), s(&[0.8], &[], 1, 0.9)), 1000),
        ("raises later, 1000", make(flop(3), s(&[0.75], &[1.0], 2, 0.9), s(&[0.8], &[1.0], 2, 0.9)), 1000),
        ("raises later, 500", make(flop(3), s(&[0.75], &[1.0], 2, 0.9), s(&[0.8], &[1.0], 2, 0.9)), 500),
        ("one raise per street, 700", make(flop(2), s(&[0.75], &[1.0], 2, 0.9), s(&[0.8], &[1.0], 2, 0.9)), 700),
    ];
    let next = AtomicUsize::new(0);
    let sums = Mutex::new(vec![Sum::default(); tries.len()]);
    std::thread::scope(|scope| {
        for _ in 0..threads {
            scope.spawn(|| loop {
                let i = next.fetch_add(1, Ordering::Relaxed);
                if i >= BOARDS.len() * DEPTHS.len() {
                    return;
                }
                let board = parse_cards(BOARDS[i % BOARDS.len()]).unwrap();
                let behind = DEPTHS[i / BOARDS.len()] * BB - 250;
                let ranges = [&blind, &button].map(|r| expand_range(r, cards_mask(&board))).to_vec();
                let solve = |menu: &TreeConfig, rounds: u32, seed: u64| {
                    let mut c = SolverConfig::new(menu.clone());
                    c.seed = seed;
                    c.track_values = true;
                    c.tremble = 0.01;
                    let mut s = Street::new(Root::heads_up(1, 550, behind, BB, 1), &board, ranges.clone(), c, &[], &[]);
                    s.run(rounds);
                    s
                };
                let mut judge = solve(&judge, judge_it, 1);
                let check = judge.play(0).1[0];
                judge.push(check, u32::MAX);
                let bets = judge.play(1).1;
                let lines = [vec![], vec![check], vec![check, bets[1]], vec![check, bets[2]]];
                let gaps = |s: &mut Street| {
                    lines.each_ref().map(|line| {
                        s.rewind(0);
                        line.iter().for_each(|&x| { s.push(x, u32::MAX); });
                        let (me, actions, _) = s.play(line.len());
                        let (reach, values) = (s.ranges_after(line.len()), s.values(line.len()));
                        let best = |h: usize, is_bold: bool| {
                            let of = (0..actions.len()).filter(|&i| actions[i].kind.aggressive() == is_bold);
                            of.map(|i| values[i * NUM_COMBOS + h]).fold(f32::MIN, f32::max)
                        };
                        let share = reach[1 - me].iter().sum::<f32>() / ranges[1 - me].iter().sum::<f32>();
                        (0..NUM_COMBOS)
                            .filter(|&h| ranges[me][h] > 0.0 && is_strong(h, &board))
                            .map(|h| ((reach[me][h] * share) as f64, ((best(h, true) - best(h, false)) / BB as f32) as f64))
                            .collect::<Vec<_>>()
                    })
                };
                let truth = gaps(&mut judge);
                for (t, (_, menu, rounds)) in tries.iter().enumerate() {
                    let begin = Instant::now();
                    let mut s = solve(menu, *rounds, 77);
                    let seconds = begin.elapsed().as_secs_f64();
                    let seen = gaps(&mut s);
                    let sum = &mut sums.lock().unwrap()[t];
                    sum.seconds += seconds;
                    for ((w, real), (_, gap)) in truth.iter().flatten().zip(seen.iter().flatten()) {
                        sum.mass += w;
                        sum.gap += w * real;
                        sum.off += w * (gap - real);
                        sum.square += w * (gap - real).powi(2);
                    }
                }
            });
        }
    });
    println!("What a bet or raise gains with a strong hand, in bb");
    for ((name, _, _), s) in tries.iter().zip(sums.into_inner().unwrap()) {
        let n = (BOARDS.len() * DEPTHS.len()) as f64;
        println!("{name:26} {:5.2} s  truly {:5.2}, off by {:5.2} on average, {:4.2} root mean square", s.seconds / n, s.gap / s.mass, s.off / s.mass, (s.square / s.mass).sqrt());
    }
}
