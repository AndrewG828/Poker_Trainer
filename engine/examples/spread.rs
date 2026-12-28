use poker_engine::cards::*;
use poker_engine::charts::*;
use poker_engine::rng::Rng;
use poker_engine::session::*;
use poker_engine::street::Facts;
use poker_engine::tree::*;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

const BB: i32 = 100;

struct Hand {
    holes: Vec<usize>,
    board: Vec<Card>,
    line: Vec<Action>,
}

fn table(limits: Limits, seed: u64) -> Session {
    let mut s = Session::new(&[100 * BB; 2], BB / 2, BB, 10, limits, seed);
    s.keep_all();
    s
}

fn next_cards(s: &Session, board: &[Card]) -> Vec<Card> {
    if s.street == 0 { board[..3].to_vec() } else { vec![board[s.street + 2]] }
}

fn is_over(s: &Session) -> bool {
    s.betting.live_count() < 2 || s.to_act().is_none() && (s.street == 3 || (0..2).any(|i| s.betting.behind(i) == 0))
}

fn play(lib: &Library, deal: u64) -> Hand {
    let mut rng = Rng::new(500 + deal);
    let mut deck: Vec<Card> = (0..52).collect();
    rng.shuffle(&mut deck);
    let holes = vec![combo_index(deck[0], deck[1]), combo_index(deck[2], deck[3])];
    let board = deck[4..9].to_vec();
    let mut s = table(Limits::play(), deal);
    let mut line = vec![];
    while !is_over(&s) {
        let Some(seat) = s.to_act() else {
            s.deal(&next_cards(&s, &board));
            continue;
        };
        while !s.locate(lib, None) {
            s.run(20, 0.0);
        }
        let p = s.policy(lib, true, false).unwrap();
        let often: Vec<f32> = (0..p.actions.len()).map(|i| p.freq[i * NUM_COMBOS + holes[seat]]).collect();
        let a = p.actions[rng.weighted(&often)];
        line.push(a);
        s.act(a, lib);
    }
    Hand { holes, board, line }
}
fn review(lib: &Library, hand: &Hand, seed: u64) -> Vec<(usize, Facts)> {
    let mut s = table(Limits::review(), seed);
    let mut out = vec![];
    let mut seats = vec![];
    let look = |s: &mut Session, seats: &mut Vec<usize>, out: &mut Vec<(usize, Facts)>| {
        while !seats.is_empty() && s.done() < 1.0 {
            s.run((s.enough(1.0) - s.iterations()).max(1), 0.0);
        }
        for (upto, seat) in seats.drain(..).enumerate() {
            out.push((s.street, s.facts_at(upto, hand.holes[seat])));
        }
    };
    for &a in &hand.line {
        if s.to_act().is_none() {
            look(&mut s, &mut seats, &mut out);
            s.deal(&next_cards(&s, &hand.board));
        }
        while !s.locate(lib, Some(a)) {
            s.run(20, 0.0);
        }
        if s.street > 0 {
            seats.push(s.to_act().unwrap());
        }
        s.act(a, lib);
    }
    look(&mut s, &mut seats, &mut out);
    out
}
fn gaps(f: &Facts) -> Vec<f32> {
    let is_quiet = |a: &Action| matches!(a.kind, Kind::Check | Kind::Call);
    let committed = f.actions.iter().find(|a| is_quiet(a)).map_or(0, |a| a.to - f.to_call);
    let best = (0..f.actions.len()).max_by(|&i, &j| f.ev[i].total_cmp(&f.ev[j])).unwrap();
    (0..f.actions.len())
        .filter(|&i| f.actions[i].kind != Kind::Fold && f.actions[best].kind != Kind::Fold)
        .map(|i| {
            let added = f.actions[i].to.max(f.actions[best].to) - committed;
            (f.ev[best] - f.ev[i]) / (f.pot + 2 * added - f.to_call) as f32
        })
        .collect()
}

fn variance(x: &[f32]) -> f32 {
    let mean = x.iter().sum::<f32>() / x.len() as f32;
    x.iter().map(|v| (v - mean).powi(2)).sum::<f32>() / (x.len() - 1) as f32
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    assert!(a.len() > 1, "usage: spread HANDS [SEEDS] [THREADS], env CHARTS as for selfplay");
    let number = |i: usize, usual: usize| a.get(i).map_or(usual, |x| x.parse().unwrap());
    let (hands, seeds, threads) = (number(1, 100), number(2, 4), number(3, 1));
    let mut lib = Library::default();
    let dir = std::env::var("CHARTS").unwrap_or("target/charts".into());
    for f in std::fs::read_dir(dir).unwrap() {
        lib.add(Chart::from_bytes(&std::fs::read(f.unwrap().path()).unwrap()).unwrap());
    }
    let next = AtomicUsize::new(0);
    let found: Mutex<[[Vec<f32>; 2]; 4]> = Mutex::default();
    std::thread::scope(|scope| {
        for _ in 0..threads {
            scope.spawn(|| loop {
                let d = next.fetch_add(1, Ordering::Relaxed);
                if d >= hands {
                    break;
                }
                let hand = play(&lib, d as u64);
                let looks: Vec<_> = (0..seeds as u64).map(|k| review(&lib, &hand, 7 + 1000 * k)).collect();
                for i in 0..looks[0].len() {
                    let same: Vec<&Facts> = looks.iter().map(|l| &l[i].1).collect();
                    let mut all = found.lock().unwrap();
                    let [wins, gives] = &mut all[looks[0][i].0];
                    wins.push(variance(&same.iter().map(|f| f.equity).collect::<Vec<_>>()));
                    let of: Vec<Vec<f32>> = same.iter().map(|f| gaps(f)).collect();
                    if of.iter().all(|g| g.len() == of[0].len()) {
                        gives.extend((0..of[0].len()).map(|k| variance(&of.iter().map(|g| g[k]).collect::<Vec<_>>())));
                    }
                }
            });
        }
    });
    println!("{hands} hands, {seeds} reviews of each");
    let found = found.into_inner().unwrap();
    for (street, [wins, gives]) in ["", "flop", "turn", "river"].iter().zip(&found).skip(1) {
        let off = |v: &[f32]| 100.0 * (v.iter().sum::<f32>() / v.len().max(1) as f32).sqrt();
        println!("{street:6} {:4} decisions: chance to win {:4.1} points, gap {:4.2}% of the pot to come", wins.len(), off(wins), off(gives));
    }
}
