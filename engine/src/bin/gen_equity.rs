//! Exact preflop all-in equities for all 169x169 class matchups, by complete
//! enumeration of boards (up to suit symmetry), plus each class's distribution
//! of river strength percentiles. Writes data/equity169.bin.
use poker_engine::boards::canonical_boards;
use poker_engine::cards::*;
use poker_engine::equity169::QBINS;
use poker_engine::runout::RiverOrder;

const N: usize = NUM_CLASSES;

struct Acc {
    win: Vec<f64>,
    /// Win or tie.
    tie: Vec<f64>,
    any: Vec<f64>,
    hist: Vec<f64>,
}

fn main() {
    let boards = canonical_boards(5);
    println!("{} canonical boards", boards.len());
    let threads = std::thread::available_parallelism().map(|x| x.get()).unwrap_or(4);
    let parts: Vec<Acc> = std::thread::scope(|s| {
        let hs: Vec<_> = (0..threads)
            .map(|t| {
                let boards = &boards;
                s.spawn(move || {
                    let mut a = Acc { win: vec![0.0; N * N], tie: vec![0.0; N * N], any: vec![0.0; N * N], hist: vec![0.0; N * QBINS] };
                    for (b, m) in boards.iter().skip(t).step_by(threads) {
                        add_board(b, *m as f32, &mut a);
                    }
                    a
                })
            })
            .collect();
        hs.into_iter().map(|h| h.join().unwrap()).collect()
    });
    let sum = |f: fn(&Acc) -> &Vec<f64>| -> Vec<f64> {
        let mut v = f(&parts[0]).clone();
        for p in &parts[1..] {
            for (x, y) in v.iter_mut().zip(f(p)) {
                *x += y;
            }
        }
        v
    };
    let (win, tie, any, hist) = (sum(|a| &a.win), sum(|a| &a.tie), sum(|a| &a.any), sum(|a| &a.hist));
    // `tie` holds "win or tie", so win + tie/2 = (win + win-or-tie) / 2.
    let eq = |i: usize, j: usize| 0.5 * (win[i * N + j] + tie[i * N + j]) / any[i * N + j];
    for (a, b) in [("AA", "KK"), ("AKs", "QQ"), ("AKo", "22"), ("72o", "AA"), ("AKs", "AQo"), ("JTs", "22"), ("AKo", "KQo")] {
        let (i, j) = (class_from_name(a).unwrap(), class_from_name(b).unwrap());
        println!("{a} vs {b}: {:.3}%  (reverse {:.3}%)", 100.0 * eq(i, j), 100.0 * eq(j, i));
    }
    let mut out: Vec<u8> = Vec::new();
    for i in 0..N {
        for j in 0..N {
            out.extend(((eq(i, j) * 65535.0).round() as u16).to_le_bytes());
        }
    }
    for i in 0..N {
        let row = &hist[i * QBINS..(i + 1) * QBINS];
        let t: f64 = row.iter().sum();
        for x in row {
            out.extend(((x / t * 65535.0).round() as u16).to_le_bytes());
        }
    }
    std::fs::write("data/equity169.bin", &out).unwrap();
    println!("wrote data/equity169.bin, {} bytes", out.len());
}

fn add_board(board: &[Card], mult: f32, a: &mut Acc) {
    let dead = cards_mask(board);
    let ids: Vec<usize> = (0..NUM_COMBOS).filter(|&i| combo_mask(i) & dead == 0).collect();
    let hands: Vec<(Card, Card)> = ids.iter().map(|&i| COMBOS[i]).collect();
    let o = RiverOrder::new(&hands, board);
    // below[k], per class: combos already passed; bc[card][k]: those using a card.
    let mut below = [0f32; N];
    let mut bc = vec![[0f32; N]; 52];
    let mut row = [0f32; N];
    let mut total = [0f32; N];
    let mut tc = vec![[0f32; N]; 52];
    for &i in &ids {
        let c = CLASS_OF[i] as usize;
        total[c] += 1.0;
        tc[COMBOS[i].0 as usize][c] += 1.0;
        tc[COMBOS[i].1 as usize][c] += 1.0;
    }
    let n = o.len() as f32;
    let mut start = 0usize;
    for &end in &o.groups {
        let end = end as usize;
        let bin = |x: f32| ((x / n * QBINS as f32) as usize).min(QBINS - 1);
        let q = bin(start as f32 + 0.5 * (end - start) as f32);
        for k in start..end {
            let c = CLASS_OF[ids[o.idx[k] as usize]] as usize;
            a.hist[c * QBINS + q] += mult as f64;
            let (x, y) = (&bc[o.c1[k] as usize], &bc[o.c2[k] as usize]);
            for j in 0..N {
                row[j] = below[j] - x[j] - y[j];
            }
            for j in 0..N {
                a.win[c * N + j] += (row[j] * mult) as f64;
            }
        }
        for k in start..end {
            let c = CLASS_OF[ids[o.idx[k] as usize]] as usize;
            below[c] += 1.0;
            bc[o.c1[k] as usize][c] += 1.0;
            bc[o.c2[k] as usize][c] += 1.0;
        }
        for k in start..end {
            let c = CLASS_OF[ids[o.idx[k] as usize]] as usize;
            let (c1, c2) = (o.c1[k] as usize, o.c2[k] as usize);
            // At or below this strength: win or tie.
            for j in 0..N {
                row[j] = below[j] - bc[c1][j] - bc[c2][j];
            }
            row[c] += 1.0;
            for j in 0..N {
                a.tie[c * N + j] += (row[j] * mult) as f64;
            }
            for j in 0..N {
                row[j] = total[j] - tc[c1][j] - tc[c2][j];
            }
            row[c] += 1.0;
            for j in 0..N {
                a.any[c * N + j] += (row[j] * mult) as f64;
            }
        }
        start = end;
    }
}
