//! The solver against answers that others have worked out.

use crate::cards::*;
use crate::preflop::*;
use crate::solver::*;
use crate::street::*;
use crate::tree::*;

/// Button all-in or fold, big blind call or fold: the equilibrium has been
/// published many times.
#[test]
fn all_in_or_fold_before_the_flop() {
    for (depth, jam, call) in [(5, 0.7148, 0.6207), (10, 0.5828, 0.3737), (20, 0.4024, 0.2173)] {
        let bb = 200;
        let spot = Spot::new_hand(&[depth * bb; 2], bb / 2, bb, 1);
        let sizes = PreflopSizes { open: depth as f32, limp: Limp::Never, ..Default::default() };
        let mut s = PreflopSolver::new(&spot, &sizes, &Realization::zero(), &[], usize::MAX);
        s.run(1500);
        let everything = [1.0; 169];
        assert_eq!(s.actions(0).len(), 2);
        let button = s.frequencies(0, &everything)[1];
        let blind = s.child(0, Action::new(Kind::Raise, depth * bb)).unwrap();
        let blind = s.frequencies(blind, &everything)[1];
        assert!((button - jam).abs() < 0.005, "{depth} bb: the button is all-in with {button}, published {jam}");
        assert!((blind - call).abs() < 0.005, "{depth} bb: the big blind calls with {blind}, published {call}");
    }
}

/// One bet on the flop, one raise, then the cards are turned over.
#[test]
fn a_flop_without_later_betting() {
    let board = parse_cards("Qs 8d 7h").unwrap();
    let dead = cards_mask(&board);
    let range = |text: &str| expand_range(&parse_range(text).unwrap(), dead);
    let r = vec![range("AA,KK,QQ,JJ,AKs,AQs,AJs,KQs,AKo"), range("99,88,77,66,ATs,A9s,KJs,QJs,JTs,T9s,AQo,KQo")];
    // A pot of 20 with 100 behind: bet 10, raise to 30.
    let once = Sizes::new(&[0.5], &[0.5], 2, 0.0);
    let tree = TreeConfig { sizes: [Sizes::none(), once, Sizes::none(), Sizes::none()], bet_streets: 1 };
    let mut s = Solver::new(&Root::heads_up(1, 2000, 10_000, 200, 1), &board, &r, &SolverConfig::new(tree), &[], &[]);
    s.run(4000);
    let ev = s.expected_values();
    assert!((ev[0] / 100.0 - 10.432).abs() < 0.03 && (ev[1] / 100.0 - 9.568).abs() < 0.03, "values {ev:?}, known 10.432 and 9.568");
    let m = s.num_hands();
    let (reach, play) = (s.range[0].clone(), s.play(0));
    let bets = reach.iter().zip(&play[m..]).map(|(w, p)| w * p).sum::<f32>() / reach.iter().sum::<f32>();
    assert!((bets - 0.38).abs() < 0.03, "bets {bets}, known 38%");
}

/// The big blind's value on flops from a published library: button against big
/// blind, 5.5 big blinds in the pot and 97.5 behind (see `examples/known.rs`
/// for all twenty flops, which are off by 0.5% of the pot on average).
#[test]
fn published_values_of_whole_flops() {
    let ip = parse_range("22+,A2s+,K2s+,Q2s+,J4s+,T6s+,96s+,85s+,74s+,64s+,53s+,43s,A5o+,K8o+,Q9o+,J9o+,T9o,98o").unwrap();
    let mut oop = parse_range("22+,A2s+,K2s+,Q2s+,J4s+,T6s+,95s+,85s+,74s+,64s+,53s+,A2o+,K5o+,Q8o+,J8o+,T8o+,97o+,87o").unwrap();
    for (hand, weight) in [
        ("AA", 0.0), ("KK", 0.0), ("QQ", 0.0), ("JJ", 0.0), ("AKs", 0.0), ("AKo", 0.0), ("AQs", 0.0),
        ("TT", 0.33), ("T9s", 0.04), ("JTs", 0.07), ("A5o", 0.13), ("A5s", 0.31), ("K2s", 0.57), ("K3s", 0.69),
    ] {
        oop[class_from_name(hand).unwrap()] = weight;
    }
    let tree = TreeConfig {
        sizes: [Sizes::none(), Sizes::new(&[0.33], &[1.0], 2, 0.0), Sizes::new(&[0.66], &[], 1, 0.0), Sizes::new(&[0.75], &[], 1, 100.0)],
        bet_streets: 3,
    };
    for (flop, known) in [("Ks7d2c", 2.197), ("QhTd6h", 1.950), ("9h8c6d", 2.235)] {
        let board = parse_cards(flop).unwrap();
        let dead = cards_mask(&board);
        let r = vec![expand_range(&oop, dead), expand_range(&ip, dead)];
        let mut s = Solver::new(&Root::heads_up(1, 1100, 19_500, 200, 1), &board, &r, &SolverConfig::new(tree.clone()), &[], &[]);
        s.enable_edge();
        s.run(400);
        s.restart_edges();
        s.run(1200);
        let ranges = s.range.clone();
        let share: Vec<f32> = (0..2)
            .map(|p| {
                let (edge, equity) = (s.edges(p), s.equity(p, &ranges, 3));
                let w = &s.range[p];
                (0..w.len()).map(|k| w[k] * (edge[k] + equity[k])).sum::<f32>() / w.iter().sum::<f32>()
            })
            .collect();
        // Both are estimates; together they have to be the whole pot.
        let value = 5.5 * share[0] / (share[0] + share[1]);
        assert!((value - known).abs() < 0.06, "{flop}: {value:.3} bb, published {known}");
    }
}

/// A player who folds rivers too often, or hardly ever, loses more against the
/// plan made for that habit than against balanced play.
#[test]
fn answering_a_real_habit_pays() {
    let oop = parse_range("22-QQ,A2s-AQs,K8s+,Q9s+,J8s+,T8s+,97s+,86s+,75s+,65s,54s,A8o-AQo,KTo+,QTo+,JTo").unwrap();
    let ip = parse_range("33+,A2s+,K7s+,Q8s+,J8s+,T8s+,97s+,86s+,76s,65s,54s,A5o,A8o+,KTo+,QTo+,JTo").unwrap();
    let any = Sizes::new(&[0.33, 0.75, 1.5], &[0.8], 3, 0.9);
    let mut cfg = SolverConfig::new(TreeConfig { sizes: [Sizes::none(), any.clone(), any.clone(), any], bet_streets: 1 });
    cfg.track_values = true;
    for (real, seen) in [(0.15, 0.12), (-0.15, -0.12)] {
        let mut gain = 0.0;
        for text in ["Kd 9s 4c 7h 2s", "Qh Jh 6s 2c 3h", "8c 8d 5s Tc Ah"] {
            let board = parse_cards(text).unwrap();
            let dead = cards_mask(&board);
            let ranges = vec![expand_range(&oop, dead), expand_range(&ip, dead)];
            let root = Root::heads_up(3, 2000, 5000, 200, 10);
            let solved = |shift: f32, weight: f32| {
                let mut s = Street::new(root.clone(), &board, ranges.clone(), cfg.clone(), &[], &[]);
                s.run(600);
                if shift != 0.0 {
                    assert!(s.exploit(&[Shift { fold: shift, ..Default::default() }, Shift::default()], weight));
                    s.run(300);
                }
                s
            };
            // The habit itself is the model that the plan is made against, taken at its word.
            let mut habit = solved(real, 1.0);
            let mut value = |mine: &mut Street| {
                let mut s = Solver::new(&root, &board, &ranges, &cfg, &[], &[]);
                s.lock_root_street(0, &mut habit.solver);
                s.lock_root_street(1, &mut mine.solver);
                s.expected_values()[1] / 2000.0
            };
            gain += value(&mut solved(seen, 0.8)) - value(&mut solved(0.0, 0.0));
        }
        assert!(gain / 3.0 > 0.003, "against somebody who folds {real:+} the plan gains only {:.4} of the pot", gain / 3.0);
    }
}
