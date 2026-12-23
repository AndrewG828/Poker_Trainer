//! Card, combo and starting-hand-class indexing shared by the whole engine
//! (and mirrored in `src/poker/cards.ts` on the TypeScript side).
//!
//! * card   = rank * 4 + suit, rank 0..=12 is 2..=A, suit 0..=3 is c d h s
//! * combo  = index of an unordered pair of cards, 0..1326
//! * class  = cell of the familiar 13x13 grid, row/col 0 is the ace;
//!            suited hands above the diagonal, offsuit below, 0..169

pub type Card = u8;

pub const NUM_CARDS: usize = 52;
pub const NUM_COMBOS: usize = 1326;
pub const NUM_CLASSES: usize = 169;

pub const RANK_CHARS: &[u8; 13] = b"23456789TJQKA";
pub const SUIT_CHARS: &[u8; 4] = b"cdhs";

#[inline(always)]
pub const fn rank(c: Card) -> u8 {
    c >> 2
}

#[inline(always)]
pub const fn suit(c: Card) -> u8 {
    c & 3
}

#[inline(always)]
pub const fn combo_index(a: Card, b: Card) -> usize {
    let (lo, hi) = if a < b { (a as usize, b as usize) } else { (b as usize, a as usize) };
    hi * (hi - 1) / 2 + lo
}

const fn build_combos() -> [(Card, Card); NUM_COMBOS] {
    let mut out = [(0u8, 0u8); NUM_COMBOS];
    let mut hi = 1usize;
    let mut i = 0usize;
    while hi < 52 {
        let mut lo = 0usize;
        while lo < hi {
            out[i] = (lo as u8, hi as u8);
            i += 1;
            lo += 1;
        }
        hi += 1;
    }
    out
}

/// combo index -> its two cards, low card first.
pub static COMBOS: [(Card, Card); NUM_COMBOS] = build_combos();

/// Grid cell of a two-card hand.
#[inline]
pub const fn class_of_cards(a: Card, b: Card) -> usize {
    let (ra, rb) = (12 - rank(a) as usize, 12 - rank(b) as usize); // 0 = ace
    let (hi, lo) = if ra < rb { (ra, rb) } else { (rb, ra) }; // hi = stronger rank
    if suit(a) == suit(b) {
        hi * 13 + lo
    } else {
        lo * 13 + hi
    }
}

const fn build_class_of() -> [u8; NUM_COMBOS] {
    let combos = build_combos();
    let mut out = [0u8; NUM_COMBOS];
    let mut i = 0;
    while i < NUM_COMBOS {
        out[i] = class_of_cards(combos[i].0, combos[i].1) as u8;
        i += 1;
    }
    out
}

/// combo index -> grid class.
pub static CLASS_OF: [u8; NUM_COMBOS] = build_class_of();

/// Number of combos in a class: 6 for pairs, 4 suited, 12 offsuit.
#[inline]
pub const fn class_combos(class: usize) -> usize {
    let (r, c) = (class / 13, class % 13);
    if r == c {
        6
    } else if r < c {
        4
    } else {
        12
    }
}

pub fn class_name(class: usize) -> String {
    let (r, c) = (class / 13, class % 13);
    let ch = |i: usize| RANK_CHARS[12 - i] as char;
    if r == c {
        format!("{}{}", ch(r), ch(r))
    } else if r < c {
        format!("{}{}s", ch(r), ch(c))
    } else {
        format!("{}{}o", ch(c), ch(r))
    }
}

pub fn class_from_name(name: &str) -> Option<usize> {
    (0..NUM_CLASSES).find(|&i| class_name(i) == name)
}

pub fn card_name(c: Card) -> String {
    format!("{}{}", RANK_CHARS[rank(c) as usize] as char, SUIT_CHARS[suit(c) as usize] as char)
}

pub fn parse_card(s: &str) -> Option<Card> {
    let b = s.as_bytes();
    if b.len() != 2 {
        return None;
    }
    let r = RANK_CHARS.iter().position(|&x| x == b[0].to_ascii_uppercase())?;
    let u = SUIT_CHARS.iter().position(|&x| x == b[1].to_ascii_lowercase())?;
    Some((r * 4 + u) as Card)
}

/// Parses "Kh7d2c" or "Kh 7d 2c".
pub fn parse_cards(s: &str) -> Option<Vec<Card>> {
    let t: String = s.chars().filter(|c| !c.is_whitespace()).collect();
    if t.len() % 2 != 0 {
        return None;
    }
    (0..t.len() / 2).map(|i| parse_card(&t[2 * i..2 * i + 2])).collect()
}

#[inline(always)]
pub const fn card_bit(c: Card) -> u64 {
    1u64 << c
}

pub fn cards_mask(cards: &[Card]) -> u64 {
    cards.iter().fold(0, |m, &c| m | card_bit(c))
}

#[inline(always)]
pub fn combo_mask(combo: usize) -> u64 {
    let (a, b) = COMBOS[combo];
    card_bit(a) | card_bit(b)
}

/// Parses standard range notation, e.g. "22+,A2s+,KTs+,QJs,T9s,ATo+,KQo,A5s:0.5".
/// Returns one weight per grid class.
pub fn parse_range(s: &str) -> Option<[f32; NUM_CLASSES]> {
    let mut w = [0f32; NUM_CLASSES];
    let ri = |c: u8| RANK_CHARS.iter().position(|&x| x == c.to_ascii_uppercase()).map(|r| 12 - r);
    for part in s.split(',').map(|p| p.trim()).filter(|p| !p.is_empty()) {
        let (body, weight) = match part.split_once(':') {
            Some((b, w)) => (b, w.parse::<f32>().ok()?),
            None => (part, 1.0),
        };
        let plus = body.ends_with('+');
        let body = body.trim_end_matches('+');
        // Dash ranges such as "A9s-A6s" or "77-44".
        if let Some((x, y)) = body.split_once('-') {
            let (x, y) = (x.as_bytes(), y.as_bytes());
            let (a, b) = (ri(x[0])?, ri(x[1])?);
            let (c, d) = (ri(y[0])?, ri(y[1])?);
            if a == b && c == d {
                for i in a.min(c)..=a.max(c) {
                    w[i * 13 + i] = weight;
                }
            } else {
                if a != c {
                    return None;
                }
                let suited = *x.get(2)? == b's';
                for k in b.min(d)..=b.max(d) {
                    w[if suited { a * 13 + k } else { k * 13 + a }] = weight;
                }
            }
            continue;
        }
        let b = body.as_bytes();
        if b.len() < 2 {
            return None;
        }
        let (mut hi, mut lo) = (ri(b[0])?, ri(b[1])?);
        if hi == lo {
            for i in (if plus { 0 } else { hi })..=hi {
                w[i * 13 + i] = weight;
            }
            continue;
        }
        if hi > lo {
            std::mem::swap(&mut hi, &mut lo);
        }
        let kinds: &[bool] = match b.get(2) {
            Some(b's') => &[true],
            Some(b'o') => &[false],
            None => &[true, false],
            _ => return None,
        };
        for &suited in kinds {
            let from = if plus { hi + 1 } else { lo };
            for k in from..=lo {
                w[if suited { hi * 13 + k } else { k * 13 + hi }] = weight;
            }
        }
    }
    Some(w)
}

/// Expands class weights to combo weights, zeroing combos that hit `dead`.
pub fn expand_range(class_w: &[f32; NUM_CLASSES], dead: u64) -> Vec<f32> {
    (0..NUM_COMBOS)
        .map(|i| if combo_mask(i) & dead != 0 { 0.0 } else { class_w[CLASS_OF[i] as usize] })
        .collect()
}

/// Share of all 1326 hands that a class-weight vector contains (0..1).
pub fn range_fraction(class_w: &[f32; NUM_CLASSES]) -> f32 {
    (0..NUM_CLASSES).map(|c| class_w[c] * class_combos(c) as f32).sum::<f32>() / NUM_COMBOS as f32
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn combo_index_is_a_bijection() {
        for i in 0..NUM_COMBOS {
            let (a, b) = COMBOS[i];
            assert!(a < b);
            assert_eq!(combo_index(a, b), i);
            assert_eq!(combo_index(b, a), i);
        }
    }

    #[test]
    fn class_sizes_add_up() {
        let mut n = [0usize; NUM_CLASSES];
        for i in 0..NUM_COMBOS {
            n[CLASS_OF[i] as usize] += 1;
        }
        for c in 0..NUM_CLASSES {
            assert_eq!(n[c], class_combos(c), "{}", class_name(c));
        }
    }

    #[test]
    fn names_round_trip() {
        assert_eq!(class_name(0), "AA");
        assert_eq!(class_name(1), "AKs");
        assert_eq!(class_name(13), "AKo");
        assert_eq!(class_name(168), "22");
        for c in 0..NUM_CLASSES {
            assert_eq!(class_from_name(&class_name(c)), Some(c));
        }
        assert_eq!(card_name(parse_card("Ts").unwrap()), "Ts");
        assert_eq!(parse_cards("Kh 7d2c").unwrap().len(), 3);
    }

    #[test]
    fn range_notation() {
        let r = parse_range("22+").unwrap();
        assert_eq!((0..13).filter(|i| r[i * 14] == 1.0).count(), 13);
        let r = parse_range("A2s+,KTs+,QJs,ATo+,A5o:0.5").unwrap();
        assert_eq!(r[class_from_name("A2s").unwrap()], 1.0);
        assert_eq!(r[class_from_name("KQs").unwrap()], 1.0);
        assert_eq!(r[class_from_name("KTs").unwrap()], 1.0);
        assert_eq!(r[class_from_name("K9s").unwrap()], 0.0);
        assert_eq!(r[class_from_name("QJs").unwrap()], 1.0);
        assert_eq!(r[class_from_name("QTs").unwrap()], 0.0);
        assert_eq!(r[class_from_name("AKo").unwrap()], 1.0);
        assert_eq!(r[class_from_name("A9o").unwrap()], 0.0);
        assert_eq!(r[class_from_name("A5o").unwrap()], 0.5);
        let r = parse_range("A5s-A2s,99-77").unwrap();
        assert_eq!(r.iter().filter(|&&x| x > 0.0).count(), 7);
    }
}
