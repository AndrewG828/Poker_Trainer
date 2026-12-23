//! Speed and quality of the postflop solver on typical spots.
use poker_engine::cards::*;
use poker_engine::solver::*;
use poker_engine::tree::*;
use std::time::Instant;

pub const BTN: &str = "22+,A2s+,K2s+,Q4s+,J6s+,T6s+,95s+,85s+,74s+,64s+,53s+,43s,A2o+,K8o+,Q9o+,J9o+,T8o+,98o";
pub const BB: &str = "22-99,A2s-ATs,K2s-KTs,Q2s-QTs,J5s-JTs,T6s-T9s,96s-98s,85s-87s,74s-76s,64s-65s,53s-54s,43s,A2o-AJo,K8o-KJo,Q8o-QJo,J8o-JTo,T8o-T9o,97o-98o,87o,76o";

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let which = args.get(1).map(|s| s.as_str()).unwrap_or("all");
    let bb = 20;
    let ranges = |board: &[Card]| {
        let dead = cards_mask(board);
        vec![expand_range(&parse_range(BB).unwrap(), dead), expand_range(&parse_range(BTN).unwrap(), dead)]
    };
    let river = |b: &str, pot: i32, stack: i32, iters: &[u32]| {
        let board = parse_cards(b).unwrap();
        let root = Root::heads_up(3, pot, stack, bb, 1);
        let s = Sizes::new(&[0.33, 0.75, 1.3], &[0.6, 1.2], 3, 2.5);
        let cfg = SolverConfig::new(TreeConfig { sizes: [Sizes::none(), Sizes::none(), Sizes::none(), s], bet_streets: 1 });
        run("river", b, &root, &board, &ranges(&board), &cfg, iters);
    };
    let turn = |b: &str, pot: i32, stack: i32, iters: &[u32]| {
        let board = parse_cards(b).unwrap();
        let root = Root::heads_up(2, pot, stack, bb, 1);
        let t = Sizes::new(&[0.5, 1.0], &[0.6], 3, 1.5);
        let r = Sizes::new(&[0.6, 1.2], &[0.8], 2, 1.0);
        let cfg = SolverConfig::new(TreeConfig { sizes: [Sizes::none(), Sizes::none(), t, r], bet_streets: 2 });
        run("turn", b, &root, &board, &ranges(&board), &cfg, iters);
    };
    let flop = |b: &str, pot: i32, stack: i32, iters: &[u32]| {
        let board = parse_cards(b).unwrap();
        let root = Root::heads_up(1, pot, stack, bb, 1);
        let f = Sizes::new(&[0.33, 0.75], &[0.6], 2, 1.0);
        let t = Sizes::new(&[0.75], &[0.7], 2, 0.8);
        let r = Sizes::new(&[0.85], &[], 1, 0.8);
        let cfg = SolverConfig::new(TreeConfig { sizes: [Sizes::none(), f, t, r], bet_streets: 3 });
        run("flop", b, &root, &board, &ranges(&board), &cfg, iters);
    };
    if which == "all" || which == "river" {
        river("Kh7d2c9s4h", 220, 1890, &[50, 100, 200, 400, 800, 1600]);
        river("QhTh6h2d3s", 800, 1600, &[50, 100, 200, 400, 800, 1600]);
    }
    if which == "all" || which == "turn" {
        turn("Kh7d2c9s", 110, 1945, &[100, 200, 400, 800, 1600, 3200]);
        turn("QhTh6h2d", 300, 1850, &[100, 200, 400, 800, 1600, 3200]);
    }
    if which == "all" || which == "flop" {
        flop("Kh7d2c", 110, 1945, &[100, 200, 400, 800, 1600, 3200]);
        flop("9h8h6c", 110, 1945, &[100, 200, 400, 800, 1600, 3200]);
    }
}

fn run(kind: &str, b: &str, root: &Root, board: &[Card], ranges: &[Vec<f32>], cfg: &SolverConfig, iters: &[u32]) {
    let t0 = Instant::now();
    let mut s = Solver::new(root, board, ranges, cfg, &[], &[]);
    let nodes = s.tree.nodes.len();
    println!(
        "\n{kind} {b}: pot {} hands {} nodes {} (decisions {}, terminals {}, deals {}), mem {:.1} MB, setup {:?}",
        root.pot(),
        s.num_hands(),
        nodes,
        s.tree.count(NodeKind::Decision),
        s.tree.terminals.len(),
        s.tree.count(NodeKind::Deal),
        s.memory_bytes() as f64 / 1e6,
        t0.elapsed()
    );
    let mut done = 0;
    let mut spent = 0.0;
    for &it in iters {
        let t = Instant::now();
        s.run(it - done);
        spent += t.elapsed().as_secs_f64();
        done = it;
        let t = Instant::now();
        let ex = s.exploitability();
        let ev = s.expected_values();
        println!(
            "  it {it:5}  {:7.0} ms  exploitability {:.3}% pot   ev {:.1}/{:.1}  (check took {:.2}s)",
            spent * 1000.0,
            100.0 * ex / root.pot() as f64,
            ev[0],
            ev[1],
            t.elapsed().as_secs_f64()
        );
    }
    let id = 0;
    let acts: Vec<Action> = s.tree.children(id).map(|c| s.tree.nodes[c].action).collect();
    summary(&mut s, id, &acts);
    // In position after a check.
    if let Some(id) = s.tree.child_by_action(0, Action::new(Kind::Check, 0)) {
        let acts: Vec<Action> = s.tree.children(id).map(|c| s.tree.nodes[c].action).collect();
        summary(&mut s, id, &acts);
    }
}

fn summary(s: &mut Solver, id: usize, acts: &[Action]) {
    let who = s.tree.nodes[id].player as usize;
    let m = s.num_hands();
    let w = s.range[who].clone();
    let st = s.strategy(id).to_vec();
    let line: Vec<String> = acts
        .iter()
        .enumerate()
        .map(|(i, a)| {
            let f: f32 = (0..m).map(|k| w[k] * st[i * m + k]).sum();
            format!("{:?} {} {:.1}%", a.kind, a.to, f * 100.0)
        })
        .collect();
    println!("  player {who}: {}", line.join("  "));
}
