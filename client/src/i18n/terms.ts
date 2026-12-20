// The words worth noticing in every text that teaches the game: cyan for a word
// to know, red for what costs points, green for what pays. One list per language,
// so a word looks the same in the introduction, the rules, the lessons and the tips.
import { lang, type Lang } from ".";

export type Kind = "term" | "bad" | "good";
export interface Mark {
  text: string;
  kind?: Kind;
}

/** Patterns, without capturing groups. `term` words that mean the same share a line. */
interface Words {
  term: string[];
  bad: string[];
  good: string[];
  /** "60 points", "costs 60": red, or green for 0. */
  points: string;
}

/** Arabic joins "and", "for" and "the" to the word. */
const THE = "(?:[ولبف])?(?:ال|لل|ل)?";

const WORDS: Record<Lang, Words> = {
  en: {
    term: ["tricks?", "masters?", "suits?", "mini games?", "double|twice", "strongest|stronger", "weakest|weaker"],
    bad: ["punish(?:ed|ments?)", "poison", "King of Hearts|K♥", "8 of Clubs|8♣"],
    good: ["rewards?|rewarded", "fewest points|lowest total"],
    points: "\\d+ (?:penalty )?points?|costs? \\d+",
  },
  es: {
    term: ["bazas?", "maestros?", "palos?", "minijuegos?", "doble", "más fuertes?", "más débil(?:es)?"],
    bad: ["castigos?", "veneno", "Rey de corazones|K♥", "8 de tréboles|8♣"],
    good: ["premios?", "menos puntos|total más bajo"],
    points: "\\d+ puntos?|cuestan? \\d+",
  },
  pt: {
    term: ["vazas?", "mestres?", "naipes?", "minijogos?", "dobro|dobrado|duas vezes", "mais fortes?", "mais frac[ao]s?"],
    bad: ["castigos?", "veneno", "Rei de copas|K♥", "8 de paus|8♣"],
    good: ["prêmios?", "menos pontos|menor total"],
    points: "\\d+ pontos?|custam? \\d+",
  },
  fr: {
    term: ["plis?", "maîtres?", "couleurs?", "mini-jeux?", "double|deux fois", "plus fortes?", "plus faibles?"],
    bad: ["punitions?", "poison|empoisonné", "Roi de cœur|K♥", "8 de trèfle|8♣"],
    good: ["récompenses?", "moins de points|plus petit total"],
    points: "\\d+ points?|coûte(?:nt)? \\d+",
  },
  de: {
    term: ["Stich(?:en?|e?s)?", "Meisters?", "Farben?", "Minispiel(?:en?|s)?", "doppelt(?:e[ns]?)?", "stärk(?:er(?:e[nrs]?)?|ste[nrs]?)", "schwäch(?:er(?:e[nrs]?)?|ste[nrs]?)"],
    bad: ["Strafen?", "Gift", "Herz-König|K♥", "Kreuz-(?:8|Acht)|8♣"],
    good: ["Belohnung(?:en)?", "wenigsten?(?: Punkte)?|niedrigste Summe"],
    points: "\\d+ (?:Straf)?punkt(?:en?)?|kosten? \\d+|kostet \\d+",
  },
  ar: {
    term: [`${THE}أكل(?:ة|ات|تان)`, `${THE}سيّد(?:اً)?|أسياد`, `${THE}لون|${THE}ألوان`, `${THE}لعبة ${THE}صغيرة|${THE}ألعاب ${THE}صغيرة`, "مضاعف(?:ة|اً)?|مرتين", `${THE}أقوى`, `${THE}أضعف`],
    bad: [`${THE}عقوب(?:ة|ات)`, `${THE}سمّ|مسموم`, "ملك الكوبة(?: ♥)?|K♥", "ثمانية السباتي|8♣"],
    good: [`${THE}مكاف(?:أة|آت)`, "الأقل نقاطاً|أقلّ النقاط|أقلّ مجموع", "بصفر نقاط"],
    points: "\\d+ (?:نقطة|نقاط)|[يت]كلّفك? \\d+",
  },
};

interface Matcher {
  regex: RegExp;
  /** What each group of the pattern stands for. */
  kinds: (Kind | "points" | "sign")[];
}
const built = new Map<Lang, Matcher>();

function matcher(): Matcher {
  const l = lang();
  let m = built.get(l);
  if (!m) {
    const w = WORDS[l];
    const groups: [Matcher["kinds"][number], string][] = [
      ["points", w.points],
      ["sign", "[+−]\\d+"],
      ...(["term", "bad", "good"] as const).flatMap((kind) => w[kind].map((p): [Kind, string] => [kind, p])),
    ];
    // Whole words only. The start is checked by hand: older Safari has no lookbehind.
    m = { regex: new RegExp(`(?:${groups.map(([, p]) => `(${p})`).join("|")})(?![\\p{L}\\p{M}\\d])`, "giu"), kinds: groups.map(([k]) => k) };
    built.set(l, m);
  }
  return m;
}

const WORD = /[\p{L}\p{M}\d]/u;

/**
 * Cuts a text at the words to highlight. A word is marked once: `seen` remembers
 * it across the parts of one text. Prices are marked every time.
 * `wordsOnly` leaves out red and green, for pages that come before points.
 */
export function markTerms(text: string, seen = new Set<number>(), wordsOnly = false): Mark[] {
  const { regex, kinds } = matcher();
  const out: Mark[] = [];
  let from = 0;
  for (const m of text.matchAll(regex)) {
    const group = m.slice(1).findIndex((g) => g !== undefined);
    const what = kinds[group];
    if (WORD.test(m[0][0]) && WORD.test(text[m.index - 1] ?? " ")) continue;
    if (wordsOnly && what !== "term") continue;
    if (what === "term" || what === "bad" || what === "good") {
      if (seen.has(group)) continue;
      seen.add(group);
    }
    const kind: Kind = what === "sign" ? (m[0][0] === "−" ? "good" : "bad") : what === "points" ? (/^0\D/.test(m[0]) ? "good" : "bad") : what;
    if (m.index > from) out.push({ text: text.slice(from, m.index) });
    out.push({ text: m[0], kind });
    from = m.index + m[0].length;
  }
  if (from < text.length) out.push({ text: text.slice(from) });
  return out;
}
