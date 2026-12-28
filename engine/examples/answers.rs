//! What the coach expects others to do after a raise before the flop, next to
//! what the bots at the table do there.
//! usage: answers CASES [STYLE...], env CHARTS as for selfplay. CASES is a file
//! with lines "players depth | what happened | hands | raises", such as
//! "6 100 | 2.5 c f | AJs 99 | 10 14". A fifth part gives other styles for that
//! line, "gto,gto,gto,station" by seat from the small blind on.
use poker_engine::cards::*;
use poker_engine::charts::*;
use poker_engine::equity169::*;
use poker_engine::session::*;
use poker_engine::style::{styled, Moment, Style};
use poker_engine::tree::*;

const BB: i32 = 200;

fn action(s: &Session, word: &str) -> Action {
    let seat = s.to_act().unwrap();
    let b = &s.betting;
    match word {
        "f" => Action::new(Kind::Fold, b.commit[seat]),
        "x" => Action::new(Kind::Check, b.commit[seat]),
        "c" => Action::new(Kind::Call, b.call_to(seat)),
        "a" => Action::new(Kind::Raise, b.max_to(seat)),
        n => Action::new(Kind::Raise, (n.parse::<f32>().unwrap() * BB as f32).round() as i32),
    }
}

fn ready(s: &mut Session, lib: &Library, wanted: Option<Action>) {
    while !s.locate(lib, wanted) {
        s.run(20, 0.0);
    }
}

fn table(limits: Limits, players: usize, depth: f32, path: &[&str], lib: &Library, styles: Option<(Vec<Option<Style>>, u8)>) -> Session {
    let mut s = Session::new(&vec![(depth * BB as f32) as i32; players], BB / 2, BB, 20, limits, 7);
    if let Some((of, adapts)) = styles {
        s.set_styles(of, adapts);
    }
    for w in path {
        let a = action(&s, w);
        ready(&mut s, lib, None);
        s.act(a, lib);
    }
    s
}

fn class(name: &str) -> usize {
    (0..N).find(|&h| class_name(h) == name).unwrap_or_else(|| panic!("{name}?"))
}

fn bot(s: &mut Session, lib: &Library, style: Style) -> Policy {
    ready(s, lib, None);
    let p = s.policy(lib, true, true).unwrap();
    let at = Moment { street: 0, raises: s.line.raises as usize, pot: s.pot(), bb: s.bb };
    let limp_to = s.betting.call_to(p.seat);
    if style.is_human_like() { styled(p, style, at, limp_to) } else { p }
}

/// The hands each opponent holds in turn, and how often they fold them, as long
/// as everybody else has folded.
type Answers = Vec<(Vec<f32>, Vec<f32>)>;

fn truth(players: usize, depth: f32, path: &[&str], raise: &str, lib: &Library, styles: &[Style]) -> Answers {
    let mut s = Session::new(&vec![(depth * BB as f32) as i32; players], BB / 2, BB, 20, Limits::play(), 3);
    let mut held = vec![vec![1.0f32; NUM_COMBOS]; players];
    for w in path {
        let a = action(&s, w);
        let style = styles[s.to_act().unwrap()];
        let p = bot(&mut s, lib, style);
        if let Some(i) = most_like(&a, &p.actions) {
            let took = &p.freq[i * NUM_COMBOS..(i + 1) * NUM_COMBOS];
            if (0..NUM_COMBOS).any(|h| held[p.seat][h] * took[h] > 0.01) {
                held[p.seat].iter_mut().zip(took).for_each(|(x, f)| *x *= f);
            }
        }
        s.act(a, lib);
    }
    let me = s.to_act().unwrap();
    ready(&mut s, lib, None);
    let a = action(&s, raise);
    s.act(a, lib);
    let mut out = vec![];
    while let Some(seat) = s.to_act().filter(|&i| i != me) {
        let p = bot(&mut s, lib, styles[seat]);
        out.push((held[seat].clone(), p.freq[..NUM_COMBOS].to_vec()));
        s.act(p.actions[0], lib);
    }
    out
}

/// How often everybody folds, and what `combo` wins if one does not.
fn against(answers: &Answers, combo: usize) -> (f32, f32) {
    let (mut still, mut called, mut won) = (1f32, 0f32, 0f32);
    for (held, folds) in answers {
        let free = |h: &usize| combo_mask(*h) & combo_mask(combo) == 0;
        let all: f32 = (0..NUM_COMBOS).filter(free).map(|h| held[h]).sum();
        let gone: f32 = (0..NUM_COMBOS).filter(free).map(|h| held[h] * folds[h]).sum();
        let stays: Vec<f32> = held.iter().zip(folds).map(|(x, f)| x * (1.0 - f)).collect();
        let go = still * (1.0 - gone / all);
        if go > 1e-6 {
            won += go * equity_vs_ranges(combo, &[&stays], &[]);
        }
        called += go;
        still *= gone / all;
    }
    (still, won / called.max(1e-9))
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let mut lib = Library::default();
    let dir = std::env::var("CHARTS").unwrap_or("target/charts".into());
    for f in std::fs::read_dir(dir).unwrap() {
        let path = f.unwrap().path();
        if path.extension().is_some_and(|x| x == "bin") {
            lib.add(Chart::from_bytes(&std::fs::read(path).unwrap()).unwrap());
        }
    }
    let named = [("gto", Style::Gto), ("tag", Style::Tag), ("lag", Style::Lag), ("nit", Style::Nit), ("station", Style::Station), ("maniac", Style::Maniac)];
    let find = |n: &str| named.iter().find(|x| x.0 == n).unwrap_or_else(|| panic!("{n}?")).1;
    let by_default: Vec<&str> = if a.len() < 3 { named.iter().map(|x| x.0).collect() } else { a[2..].iter().map(|x| x.as_str()).collect() };
    for case in std::fs::read_to_string(&a[1]).unwrap().lines().filter(|l| l.contains('|')) {
        let part: Vec<Vec<&str>> = case.split('|').map(|x| x.split_whitespace().collect()).collect();
        let (players, depth) = (part[0][0].parse::<usize>().unwrap(), part[0][1].parse::<f32>().unwrap());
        println!("== {case}");
        let me = table(Limits::play(), players, depth, &part[1], &lib, None).to_act().unwrap();
        for raise in &part[3] {
            for name in part.get(4).unwrap_or(&by_default) {
                // "gto,station,..." names the style of every seat, small blind first.
                let list: Vec<Style> = name.split(',').map(find).collect();
                let styles: Vec<Style> = (0..players).map(|i| if i == me { Style::Gto } else { list[i % list.len()] }).collect();
                let is_known = styles.iter().any(|s| s.is_human_like());
                let known = is_known.then(|| (styles.iter().map(|s| s.is_human_like().then_some(*s)).collect(), 1u8 << me));
                let limits = if is_known { Limits::scout() } else { Limits::review() };
                let mut s = table(limits, players, depth, &part[1], &lib, known);
                let w = action(&s, raise);
                ready(&mut s, &lib, Some(w));
                let answers = truth(players, depth, &part[1], raise, &lib, &styles);
                for hand in &part[2] {
                    let h = class(hand);
                    let combo = (0..NUM_COMBOS).find(|&c| CLASS_OF[c] as usize == h).unwrap();
                    let f = s.facts(&lib, combo, Some(w));
                    let i = f.actions.iter().position(|x| *x == w).unwrap();
                    let r = f.response[i].unwrap_or_default();
                    let (fold, won) = against(&answers, combo);
                    let options: Vec<String> = f.actions.iter().enumerate().map(|(k, a)| format!("{}{} {:.0}% {:+.2}", &format!("{:?}", a.kind)[..1], a.to as f32 / BB as f32, 100.0 * f.freq[k], f.ev[k] / BB as f32)).collect();
                    println!("{raise:>5} {hand:4} {name:8} folds {:3.0}% true {:3.0}% | wins {:3.0}% true {:3.0}% | {}", 100.0 * r.fold, 100.0 * fold, 100.0 * r.equity_called, 100.0 * won, options.join("  "));
                }
            }
        }
    }
}
