use poker_engine::cards::*;
use poker_engine::equity169::*;
use poker_engine::runout::RiverOrder;
use poker_engine::rng::Rng;
// True multiway shares through sampled boards (all classes at once), compared with models.
fn main() {
    let rs = ["22+,A2s+,K9s+,QTs+,JTs,T9s,98s,ATo+,KJo+",
        "22-TT,A2s-AJs,K8s+,Q9s+,J9s+,T8s+,97s+,86s+,75s+,65s,54s,A9o-AJo,KTo+,QTo+,JTo",
        "77+,ATs+,KQs,AQo+", "88+,AJs+,AKo", "22+,A2s+,K2s+,Q2s+,J2s+,T2s+,92s+,82s+,72s+,62s+,52s+,42s+,32s,A2o+,K2o+,Q2o+,J2o+,T2o+,92o+,82o+,72o+,62o+,52o+,42o+,32o"];
    let sets: Vec<Vec<usize>> = vec![vec![0,1], vec![2,3], vec![1,3], vec![4,4], vec![0,4], vec![0,1,3], vec![4,4,4], vec![0,1,1,2]];
    let t = tables();
    let mut rng = Rng::new(5);
    let nb = 12000;
    let mut num = vec![vec![0f64; N]; sets.len()];
    let mut den = vec![vec![0f64; N]; sets.len()];
    for _ in 0..nb {
        let mut b = vec![];
        while b.len() < 5 { let c = rng.below(52) as u8; if !b.contains(&c) { b.push(c); } }
        let dead = cards_mask(&b);
        let ids: Vec<usize> = (0..NUM_COMBOS).filter(|&i| combo_mask(i) & dead == 0).collect();
        let hands: Vec<_> = ids.iter().map(|&i| COMBOS[i]).collect();
        let o = RiverOrder::new(&hands, &b);
        let n = o.len();
        for (si, set) in sets.iter().enumerate() {
            let rv: Vec<Vec<f32>> = set.iter().map(|&r| { let w = parse_range(rs[r]).unwrap(); o.idx.iter().map(|&k| w[CLASS_OF[ids[k as usize]] as usize]).collect() }).collect();
            let own = vec![1f32; n];
            let mut refs: Vec<&[f32]> = vec![&own]; for r in &rv { refs.push(r); }
            let np = refs.len();
            let mut w = vec![0f32; n]; let mut a = vec![0f32; n];
            poker_engine::showdown::showdown_multiway(&o, 0, np, &refs, &[poker_engine::tree::Layer{amount:1.0, eligible:(1<<np)-1}], 0.0, (1<<np)-1, &mut w);
            poker_engine::showdown::showdown_multiway(&o, 0, np, &refs, &[], -1.0, (1<<np)-1, &mut a);
            for k in 0..n { let c = CLASS_OF[ids[o.idx[k] as usize]] as usize; num[si][c] += w[k] as f64; den[si][c] += a[k] as f64; }
        }
    }
    for (si, set) in sets.iter().enumerate() {
        let rv: Vec<_> = set.iter().map(|&r| parse_range(rs[r]).unwrap()).collect();
        let refs: Vec<&[f32]> = rv.iter().map(|x| &x[..]).collect();
        let mut hist = [0f32; N];
        multiway_share(&refs, &mut hist);
        let mut prod = [1f32; N];
        for r in &refs { let mut a=[0f32;N]; let mut b=[0f32;N]; mat_vec(&t.deal_cols, r, &mut a); mat_vec(&t.deal_eq_cols, r, &mut b); for h in 0..N { prod[h] *= b[h]/a[h]; } }
        println!("set {set:?}");
        for th in [0.4f32, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 1.0] {
            let mut x = [0f32; N];
            multiway_share_with(&refs, th, &mut x);
            let (mut e, mut mx, mut bias) = (0f64, 0f64, 0f64);
            for h in 0..N { let s = num[si][h]/den[si][h]; let d = x[h] as f64 - s; e += d.abs(); bias += d; mx = mx.max(d.abs()); }
            print!("  th {th}: {:.4}/{:.3}/{:+.4}", e/169.0, mx, bias/169.0);
        }
        println!();
        let (mut e1, mut e2, mut mx1, mut mx2) = (0f64,0f64,0f64,0f64);
        for h in 0..N { let s = num[si][h]/den[si][h]; let (d1,d2)=((prod[h] as f64 - s).abs(), (hist[h] as f64 - s).abs()); e1+=d1; e2+=d2; mx1=mx1.max(d1); mx2=mx2.max(d2); }
        println!("  mean abs err: product {:.4} (max {:.3})  hist {:.4} (max {:.3})", e1/169.0, mx1, e2/169.0, mx2);
        for h in ["AA","QQ","88","22","AKs","AQo","KJo","JTs","76s","A5s","T8o","72o"] {
            let c = class_from_name(h).unwrap(); let s = num[si][c]/den[si][c];
            print!("  {h}: true {:.3} prod {:.3} hist {:.3} |", s, prod[c], hist[c]);
        }
        println!();
    }
}
