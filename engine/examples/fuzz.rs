//! Random tables, random (legal) plays: nothing may panic, every strategy must
//! add up, and chips must be conserved.
//!
//! usage: fuzz HANDS SEED [CHART_DIR]
use poker_engine::arena::*;
use poker_engine::brain::*;
use poker_engine::cards::*;
use poker_engine::charts::Chart;
use poker_engine::rng::Rng;
use poker_engine::session::*;
use poker_engine::style::Style;
use poker_engine::tree::*;

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let (hands, seed): (usize, u64) = (a[1].parse().unwrap(), a[2].parse().unwrap());
    let mut brain = Brain::new(Limits { post: [0.0, 6e4, 4e4, 4e4], raised_flop: 0.0, pre: 60, enough: [6, 6, 8, 8], crowd: (150_000, 1e7), rough: true });
    if let Some(d) = a.get(3) {
        for f in std::fs::read_dir(d).unwrap() {
            brain.lib.add(Chart::from_bytes(&std::fs::read(f.unwrap().path()).unwrap()).unwrap());
        }
    }
    let mut r = Rng::new(seed);
    let mut spent = [[0f64; 6]; 4];
    let (mut acts, mut odd, mut streets) = (0usize, 0usize, [0usize; 4]);
    let mut review = Brain::new(Limits { post: [0.0, 6e4, 4e4, 4e4], raised_flop: 0.0, pre: 60, enough: [4, 4, 4, 4], crowd: (300_000, 6e6), rough: false });
    review.lib = std::mem::take(&mut brain.lib);
    for hand in 0..hands {
        std::mem::swap(&mut brain.lib, &mut review.lib);
        let n = 2 + r.below(7) as usize;
        let bb = [100, 200, 500, 1000][r.below(4) as usize];
        let chip = bb / 10;
        let stacks: Vec<i32> = (0..n)
            .map(|_| match r.below(6) {
                0 => chip * (1 + r.below(30) as i32),
                1 => bb * (3 + r.below(20) as i32),
                2 => bb * (200 + r.below(400) as i32) + chip * r.below(10) as i32,
                _ => bb * 100 + chip * (r.below(400) as i32 - 200),
            })
            .collect();
        let styles = [Style::Gto, Style::Adaptive, Style::Tag, Style::Lag, Style::Nit, Style::Station, Style::Maniac];
        let players: Vec<Player> = (0..n)
            .map(|i| Player { id: i as u64, style: if i == 0 { None } else { Some(styles[r.below(7) as usize]) } })
            .collect();
        let d = deck(&mut r);
        let log = std::env::var("LOG").is_ok();
        if log {
            println!("hand {hand}: bb {bb} stacks {stacks:?} {:?}", players.iter().map(|p| p.style).collect::<Vec<_>>());
        }
        brain.new_hand(&stacks, bb / 2, bb, chip, players.clone(), hand as u64);
        let wild = r.below(3) == 0;
        loop {
            let s = brain.session.as_ref().unwrap();
            if s.betting.live_count() < 2 {
                break;
            }
            let Some(seat) = s.to_act() else {
                if s.street == 3 || s.betting.active_count() < 2 {
                    break;
                }
                let at = 2 * n + [0, 3, 4][s.street];
                let cards = d[at..at + if s.street == 0 { 3 } else { 1 }].to_vec();
                let t = std::time::Instant::now();
                brain.deal(&cards);
                spent[brain.session.as_ref().unwrap().street][0] += t.elapsed().as_secs_f64();
                continue;
            };
            streets[s.street] += 1;
            let combo = combo_index(d[2 * seat], d[2 * seat + 1]);
            let st = brain.session.as_ref().unwrap().street;
            let t = std::time::Instant::now();
            think(&mut brain, combo);
            spent[st][1] += t.elapsed().as_secs_f64();
            let t = std::time::Instant::now();
            let p = brain.policy().unwrap();
            assert_eq!(p.seat, seat);
            spent[st][2] += t.elapsed().as_secs_f64();
            let b = brain.session.as_ref().unwrap().betting.clone();
            let board = cards_mask(&brain.session.as_ref().unwrap().board);
            for act in &p.actions {
                legal(&b, seat, *act, chip);
            }
            for c in (0..NUM_COMBOS).filter(|&c| combo_mask(c) & board == 0) {
                let sum: f32 = (0..p.actions.len()).map(|i| p.freq[i * NUM_COMBOS + c]).sum();
                assert!(sum == 0.0 || (sum - 1.0).abs() < 2e-3, "{} plays {sum}", class_name(CLASS_OF[c] as usize));
            }
            assert!(p.ev.iter().all(|x| x.is_finite()));
            let de = brain.decide(combo, r.f32()).unwrap();
            // Either what the bot wants or something arbitrary but legal.
            let act = if wild || r.below(5) == 0 {
                odd += 1;
                random_action(&b, seat, chip, &mut r)
            } else {
                de.action
            };
            let t = std::time::Instant::now();
            if r.below(4) == 0 {
                let s = brain.session.as_mut().unwrap();
                // The coach asks about what was really done, whatever it was.
                while !s.locate(&brain.lib, Some(act)) {
                    s.run(3, 0.0);
                }
                let f = s.facts(&brain.lib, combo, Some(act));
                assert!(f.ev.iter().chain(&f.freq).chain(&f.noise).all(|x| x.is_finite()));
                assert!((0.0..=1.0001).contains(&f.equity), "{}", f.equity);
                let e = s.hand_equity(seat, combo);
                assert!((0.0..=1.0).contains(&e));
            }
            if log {
                println!("  street {} seat {seat} {act:?}", brain.session.as_ref().unwrap().street);
            }
            spent[st][3] += t.elapsed().as_secs_f64();
            let t = std::time::Instant::now();
            brain.act(act);
            spent[st][4] += t.elapsed().as_secs_f64();
            acts += 1;
        }
        let s = brain.session.as_ref().unwrap();
        let holes: Vec<(Card, Card)> = (0..n).map(|i| (d[2 * i], d[2 * i + 1])).collect();
        let back = settle(&s.betting, &holes, &d[2 * n..2 * n + 5]);
        let put: i32 = (0..n).map(|i| s.betting.put_since_root(i)).sum();
        assert!((back.iter().sum::<f32>() - put as f32).abs() < 0.5, "{back:?} from {put}");
        std::mem::swap(&mut brain.lib, &mut review.lib);
    }
    println!("seconds per street: deal, think, policy, facts, act");
    for s in spent {
        println!("  {:6.2} {:6.2} {:6.2} {:6.2} {:6.2}", s[0], s[1], s[2], s[3], s[4]);
    }
    println!("{hands} hands, {acts} actions ({odd} arbitrary), decisions per street {streets:?}: all fine");
}

fn legal(b: &Betting, i: usize, a: Action, chip: i32) {
    let ok = match a.kind {
        Kind::Fold => b.to_call(i) > 0,
        Kind::Check => b.to_call(i) == 0,
        Kind::Call => b.to_call(i) > 0 && a.to == b.call_to(i),
        Kind::Bet => b.bet == 0 && b.can_raise(i) && a.to <= b.stacks[i],
        Kind::Raise => b.bet > 0 && b.can_raise(i) && a.to <= b.stacks[i] && (a.to >= b.min_raise_to(i) || a.to == b.stacks[i] || a.to == b.max_to(i)),
    };
    assert!(ok, "seat {i} cannot {a:?} in {b:?}");
    assert!(!a.kind.aggressive() || a.to % chip == 0 || a.to == b.stacks[i] || a.to == b.max_to(i), "{a:?} is not a whole number of chips");
}

fn random_action(b: &Betting, i: usize, chip: i32, r: &mut Rng) -> Action {
    let call = b.to_call(i);
    let x = r.below(10);
    if b.can_raise(i) && x < 3 {
        let (lo, hi) = (b.min_raise_to(i).min(b.stacks[i]), b.stacks[i]);
        let kind = if b.bet == 0 { Kind::Bet } else { Kind::Raise };
        let to = match r.below(4) {
            0 => hi,
            1 => lo,
            _ => (lo + chip * r.below(((hi - lo) / chip).max(0) as u32 / 4 + 1) as i32).min(hi),
        };
        return Action::new(kind, to);
    }
    if call == 0 {
        Action::new(Kind::Check, b.commit[i])
    } else if x < 5 {
        Action::new(Kind::Fold, b.commit[i])
    } else {
        Action::new(Kind::Call, b.call_to(i))
    }
}
