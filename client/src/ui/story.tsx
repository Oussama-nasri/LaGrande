// The story before the first screen, once, for somebody new: under a minute of
// cards in the night sky, with a score of its own ("Thirty-Two Stars" in
// music.ts). No people, only the cards, as their art draws them: the Kings'
// suns, the Queens' moons, the Jacks' comets, the Aces' planets. Then the one
// that burns, what he costs, how every hand tries to get rid of him, and the
// rule that makes it matter. It ends on the title, with the King of Hearts in
// the player's hand, which is where the first screen picks it up.
//
// The first tap wakes the sound (browsers keep it asleep until then). Each shot
// lasts whole bars of the music, so the cards land on it. Skip, or Escape, at
// any moment. With reduced motion nothing flies or shakes: the cards appear.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import gsap from "gsap";
import { STORY_BPM } from "../audio/music";
import { play } from "../audio/sound";
import { t } from "../i18n";
import { storyWords } from "../i18n/story";
import { backImage, cardImage, SUIT_GLOW } from "../table/cardArt";
import type { SuitLetter } from "../game/cards";

const SUITS: SuitLetter[] = ["S", "H", "D", "C"];
const RANKS = ["A", "K", "Q", "J", "10", "9", "8", "7"];
const DECK = SUITS.flatMap((s) => RANKS.map((r) => r + s));
/** The hand the first screen deals: the King of Hearts in the middle. */
const FAN = ["QS", "AC", "KH", "JD", "10S"];
/** The four hands' points when the chase stops: the King of Hearts' hand pays. */
const SCORES = ["4", "18", "60", "11"];

/** One bar of the score, in seconds. */
const BAR = (8 * 30) / STORY_BPM;
const EIGHTH = BAR / 8;

/** A small seeded random, so the sky is the same every time. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sizes and places, in pixels from the middle of the stage. */
function measure(root: HTMLElement) {
  const W = root.clientWidth, H = root.clientHeight;
  const lb = Math.round(Math.max(26, H * 0.08));
  const say = Math.max(84, H * 0.17);
  const top = lb + 10, bottom = H - lb - say;
  const Hs = bottom - top, cy = top + Hs / 2;
  /** A phone held upright: the deck lines up in four columns of eight, and +60 goes above. */
  const tall = W < Hs;
  const cw = tall ? Math.min(W / 4 / 1.3, Hs / 8 / 1.4 / 1.08) : Math.min(W * 0.09, Hs / 4 / 1.4 / 1.12);
  const hand = Math.min(cw * 1.05, W * 0.1);
  const fan = Math.min(cw * 1.9, W * 0.19);
  // The sky: a loose grid of thirty-two places, shaken, and the cards dealt to it at random.
  const rand = rng(32);
  const slots = Array.from({ length: 32 }, (_, i) => {
    const c = i % 8, r = Math.floor(i / 8);
    return {
      x: (-0.44 + (0.88 * (c + 0.5)) / 8 + (rand() - 0.5) * 0.06) * W,
      y: (-0.5 + (r + 0.5) / 4 + (rand() - 0.5) * 0.12) * Hs * 0.92,
      r: (rand() - 0.5) * 50,
      /** How near the star is: the far ones small, the near ones big. */
      z: 0.55 + rand() * 0.6,
    };
  });
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  return {
    W, H, lb, cy, Hs, cw, hand, fan, slots, tall,
    star: cw * 0.62,
    gx: cw * 1.14,
    gy: cw * 1.4 * (tall ? 1.06 : 1.1),
    duo: Math.min(W * 0.36, (Hs * 0.7) / 1.4),
    solo: Math.min(W * 0.5, (Hs * 0.86) / 1.4),
    rx: Math.min(W / 2 - hand * 1.2, Hs * 0.95),
    ry: Hs / 2 - hand * 0.75,
    fanY: Hs / 2 - fan * 0.75,
  };
}
type Layout = ReturnType<typeof measure>;

/** The hands at the table's four sides, you at the bottom, then clockwise. */
const SIDES = [0, 90, 180, 270];
const handAt = (L: Layout, h: number) => [[0, L.ry], [-L.rx, 0], [0, -L.ry], [L.rx, 0]][h] as [number, number];

/** A line of the story as words, each fading in after the one before. */
function Line({ text, at }: { text: string; at: number }) {
  const parts = text.split(/(\[[^\]]*\]|\{[^}]*\})/).filter(Boolean);
  let n = 0;
  return (
    <p className={`st-line${at === 5 ? " big" : ""}`}>
      {parts.flatMap((part, i) => {
        const tone = part.startsWith("[") ? " bad" : part.startsWith("{") ? " good" : "";
        const words = (tone ? part.slice(1, -1) : part).split(/(\s+)/);
        return words.map((word, j) =>
          /^\s+$/.test(word) ? word : word ? <span key={`${i}-${j}`} className={`st-word${tone}`} style={{ "--w": n++ } as CSSProperties}>{word}</span> : null,
        );
      })}
    </p>
  );
}

export function Story({ onStart, onDone }: { onStart: () => void; onDone: () => void }) {
  const w = storyWords();
  const [rolling, setRolling] = useState(false);
  const [line, setLine] = useState(-1);
  const root = useRef<HTMLDivElement>(null);
  const timeline = useRef<gsap.core.Timeline | null>(null);
  const layout = useRef<Layout | null>(null);
  const over = useRef(false);

  const finish = useCallback(() => {
    if (over.current) return;
    over.current = true;
    timeline.current?.kill();
    onDone();
  }, [onDone]);

  // The stage before the first tap: the deck face down, breathing.
  const setStage = useCallback(() => {
    const el = root.current!;
    const L = (layout.current = measure(el));
    el.style.setProperty("--cy", `${L.cy}px`);
    el.style.setProperty("--lb", `${L.lb}px`);
    const q = (s: string) => el.querySelectorAll<HTMLElement>(s);
    gsap.set(q(".st-card"), { xPercent: -50, yPercent: -50, x: 0, y: 0, rotation: 0, opacity: 0, width: L.cw });
    gsap.set(q(".st-deck"), { opacity: 1, width: L.cw * 1.5 });
    gsap.set(q(".st-pop"), { xPercent: -50, yPercent: -50, opacity: 0 });
    gsap.set(q(".st-bar"), { scaleY: 0 });
  }, []);

  useLayoutEffect(() => {
    setStage();
    const resized = () => { if (!timeline.current) setStage(); };
    addEventListener("resize", resized);
    return () => removeEventListener("resize", resized);
  }, [setStage]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") finish(); };
    addEventListener("keydown", key);
    return () => { removeEventListener("keydown", key); timeline.current?.kill(); };
  }, [finish]);

  const begin = () => {
    if (rolling) return;
    setRolling(true);
    onStart();
    timeline.current = shoot(root.current!, layout.current!, setLine, finish);
  };

  return (
    <div className={`st-film${rolling ? " rolling" : ""}`} ref={root} role="dialog" aria-modal="true" aria-label="La Grande">
      <div className="st-sky" aria-hidden="true" />
      <div className="st-flash" aria-hidden="true" />
      <div className="st-stage" aria-hidden="true">
        {DECK.map((card, i) => (
          <div key={card} className="st-card" data-card={card} style={{ "--glow": SUIT_GLOW[card.slice(-1) as SuitLetter], "--tw": `${-((i * 0.37) % 2.4)}s` } as CSSProperties}>
            <img src={cardImage(card)} alt="" draggable={false} />
          </div>
        ))}
        {SIDES.map((_, h) => [0, 1, 2].map((k) => (
          <div key={`${h}${k}`} className="st-card st-back" data-hand={h}>
            <img src={backImage()} alt="" draggable={false} />
          </div>
        )))}
        <div className="st-card st-back st-deck">
          <img src={backImage()} alt="" draggable={false} />
        </div>
        <div className="st-pop st-cost">+60</div>
        {SCORES.map((n, h) => <div key={h} className="st-pop st-score" data-score={h}>{n}</div>)}
        <div className="st-pop st-title" dir="ltr">
          <span className="st-la">LA</span>
          <span className="st-grande">{"GRANDE".split("").map((ch, i) => <i key={i}>{ch}</i>)}</span>
        </div>
      </div>
      <div className="st-bar top" aria-hidden="true" />
      <div className="st-bar bottom" aria-hidden="true" />
      <div className="st-say" aria-live="polite">
        {line >= 0 && <Line key={line} text={w.lines[line]} at={line} />}
      </div>
      {!rolling && (
        <button type="button" className="btn primary big st-begin" autoFocus onClick={begin}>
          {w.begin}
        </button>
      )}
      <button type="button" className="st-skip" onClick={finish}>
        {t("warm.skip")} <span aria-hidden="true">▸▸</span>
      </button>
    </div>
  );
}

/** The whole film, as one timeline. */
function shoot(el: HTMLElement, L: Layout, say: (n: number) => void, end: () => void): gsap.core.Timeline {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** How long a move takes: none at all with reduced motion. */
  const M = (d: number) => (still ? 0 : d);
  const T = (bars: number) => bars * BAR;
  const one = (s: string) => el.querySelector<HTMLElement>(s)!;
  const many = (s: string) => [...el.querySelectorAll<HTMLElement>(s)];
  const card = (c: string) => one(`[data-card="${c}"]`);
  const cards = DECK.map(card);
  const others = (...keep: string[]) => DECK.filter((c) => !keep.includes(c)).map(card);
  const hand = (h: number) => many(`[data-hand="${h}"]`);
  const KH = card("KH");
  const stage = one(".st-stage"), flash = one(".st-flash"), words = one(".st-say");
  const mark = (els: HTMLElement | HTMLElement[], add: string, remove = "") => {
    for (const e of [els].flat()) {
      if (remove) e.classList.remove(...remove.split(" "));
      if (add) e.classList.add(...add.split(" "));
    }
  };

  const tl = gsap.timeline({ delay: 0.15, onComplete: end });
  /** The line under the picture: the old one fades, the new one comes in word by word. */
  const line = (n: number, at: number) => {
    tl.to(words, { opacity: 0, duration: 0.25 }, at - 0.25).call(say, [n], at).set(words, { opacity: 1 }, at);
  };
  const shake = (at: number, size: number) => {
    if (!still) tl.fromTo(stage, { x: size }, { x: 0, duration: 0.6, ease: "elastic.out(1.2, 0.25)" }, at);
  };
  const flare = (at: number, strength: number) => {
    if (!still) tl.fromTo(flash, { opacity: strength }, { opacity: 0, duration: 0.7, ease: "power2.out" }, at);
  };
  /** Back to their own star in the sky. */
  const toSky = (els: HTMLElement[], at: number, opacity = 0.22) => {
    for (const e of els) {
      const s = L.slots[cards.indexOf(e)];
      tl.to(e, { x: s.x, y: s.y, rotation: s.r, width: L.star * s.z, opacity, duration: M(0.8), ease: "power3.inOut" }, at);
    }
    tl.call(mark, [els, "", "hero sun moon comet planet"], at);
  };
  /** Two cards of the court, side by side, each with its own light behind it. */
  const court = (pair: [string, string], lights: [string, string], at: number) => {
    const gap = Math.max(16, L.W * 0.03);
    pair.forEach((c, i) => {
      const side = i ? 1 : -1;
      tl.call(mark, [card(c), `hero ${lights[i]}`], at);
      tl.to(card(c), { x: side * (L.duo / 2 + gap / 2), y: 0, rotation: side * 5, width: L.duo, opacity: 1, duration: M(0.9), ease: "back.out(1.3)" }, at + i * 0.3);
    });
    tl.to(others(...pair), { opacity: 0.22, duration: 0.6 }, at);
  };

  // The frame closes in like a cinema's.
  tl.to(many(".st-bar"), { scaleY: 1, duration: 0.9, ease: "power2.out" }, 0);

  // 0-1 · The deck flares and comes apart into thirty-two stars.
  const deck = one(".st-deck");
  tl.to(deck, { y: -10, duration: M(0.35), ease: "power2.out" }, 0);
  tl.to(deck, { opacity: 0, width: L.cw * 2.4, duration: 0.35, ease: "power2.in" }, 0.35);
  flare(0.55, 0.18);
  tl.call(play, ["shuffle", { volume: 0.5 }], 0.5);
  cards.forEach((e, i) => {
    const s = L.slots[i];
    tl.fromTo(e, { x: 0, y: 0, width: L.star * 0.5, opacity: 0, rotation: 0 }, { x: s.x, y: s.y, rotation: s.r, width: L.star * s.z, opacity: 0.55 + s.z * 0.4, duration: M(1.2), ease: "expo.out" }, 0.55 + i * 0.03);
  });
  tl.call(mark, [cards, "star"], 0.55);
  if (!still) tl.to(cards, { y: "+=random(-10, 10)", x: "+=random(-8, 8)", duration: T(2) - 2, ease: "sine.inOut" }, 2);
  line(0, 1);

  // 2-3 · The Kings' suns, the Queens' moons.
  court(["KS", "QD"], ["sun", "moon"], T(2));
  line(1, T(2) + 0.2);

  // 4-5 · The Jacks' comets, the Aces' planets.
  toSky([card("KS"), card("QD")], T(4));
  court(["JC", "AS"], ["comet", "planet"], T(4));
  line(2, T(4) + 0.2);

  // 6 · All of them shine: the sky lines up in its four suits.
  tl.call(mark, [[card("JC"), card("AS")], "", "hero comet planet"], T(6));
  tl.call(play, ["deal"], T(6));
  cards.forEach((e, i) => {
    const suit = Math.floor(i / 8), rank = i % 8;
    const [col, row, cols, rows] = L.tall ? [suit, rank, 4, 8] : [rank, suit, 8, 4];
    tl.to(e, { x: (col - (cols - 1) / 2) * L.gx, y: (row - (rows - 1) / 2) * L.gy, rotation: 0, width: L.cw, opacity: 1, duration: M(1.1), ease: "power3.inOut" }, T(6) + (col + row) * 0.035);
  });
  tl.call(mark, [cards, "shine"], T(6) + 1.2);
  line(3, T(6) + 0.2);

  // 7 · One of them burns.
  tl.call(mark, [others("KH"), "ash", "shine"], T(7));
  tl.to(others("KH"), { opacity: 0.28, duration: 0.8 }, T(7));
  tl.call(mark, [KH, "burn", "shine star"], T(7));
  line(4, T(7));

  // 8 · The King of Hearts. The court leaves him alone in the sky.
  tl.to(KH, { x: 0, y: 0, width: L.solo, duration: M(0.5), ease: "power4.out" }, T(8));
  tl.to(others("KH"), { y: L.H, rotation: "random(-50, 50)", opacity: 0, duration: M(1.3), ease: "power2.in", stagger: { amount: 0.5, from: "random" } }, T(8));
  flare(T(8), 0.32);
  shake(T(8), 14);
  line(5, T(8) + 0.15);

  // 9-10 · What he costs: +60 lands on the music's blow.
  tl.to(KH, { x: L.tall ? 0 : -L.solo * 0.32, y: L.tall ? L.solo * 0.22 : 0, width: L.solo * 0.85, rotation: -4, duration: M(0.7), ease: "power2.inOut" }, T(9));
  line(6, T(9) + 0.1);
  const cost = one(".st-cost");
  const blow = T(9) + 4 * EIGHTH;
  tl.set(cost, L.tall ? { x: L.solo * 0.12, y: -L.solo * 0.78, rotation: -8 } : { x: L.solo * 0.38, y: -L.solo * 0.22, rotation: -8 }, blow - 0.01);
  tl.fromTo(cost, { opacity: 0, scale: still ? 1 : 2.6 }, { opacity: 1, scale: 1, duration: M(0.3), ease: "back.out(2.2)" }, blow - 0.12);
  tl.call(play, ["penalty_big"], blow);
  flare(blow, 0.14);
  shake(blow, 9);
  if (!still) tl.to(cost, { scale: 1.08, duration: BAR / 4, ease: "sine.inOut", yoyo: true, repeat: 5 }, blow + 0.4);

  // 11-12 · Every hand tries to get rid of him.
  const chase = T(11);
  tl.to(cost, { opacity: 0, duration: 0.3 }, chase);
  line(7, chase + 0.2);
  SIDES.forEach((side, h) => {
    const [hx, hy] = handAt(L, h), r = (side * Math.PI) / 180;
    hand(h).forEach((e, k) => {
      const off = (k - 1) * L.hand * 0.45;
      tl.fromTo(e,
        { x: hx * 1.25 + Math.cos(r) * off, y: hy * 1.25 + Math.sin(r) * off, rotation: side + (k - 1) * 10, width: L.hand, opacity: 0 },
        { x: hx + Math.cos(r) * off, y: hy + Math.sin(r) * off + (k === 1 ? 0 : 3), opacity: 1, duration: M(0.6), ease: "power2.out" },
        chase + h * 0.08 + k * 0.04);
    });
  });
  /** The King of Hearts on top of hand h, a little toward the middle. */
  const onHand = (h: number) => {
    const [hx, hy] = handAt(L, h);
    return { x: hx * 0.86, y: hy * 0.86 };
  };
  tl.call(mark, [KH, "", "burn"], chase);
  tl.to(KH, { ...onHand(0), rotation: 0, width: L.hand * 1.05, duration: M(0.6), ease: "power3.inOut" }, chase);
  const hops = [1, 2, 3, 0, 1, 2];
  const lengths = [0.95, 0.82, 0.7, 0.6, 0.52, 0.45];
  let at = chase + 0.75, from = 0;
  hops.forEach((h, i) => {
    const a = onHand(from), b = onHand(h), d = lengths[i];
    if (still) {
      tl.set(KH, { ...b, rotation: SIDES[h] }, at + d);
    } else {
      tl.to(KH, { x: (a.x + b.x) * 0.25, y: (a.y + b.y) * 0.25, rotation: `+=${150}`, duration: d / 2, ease: "power1.in" }, at);
      tl.to(KH, { ...b, rotation: SIDES[h] + 360 * (i + 1), duration: d / 2, ease: "power1.out" }, at + d / 2);
      // The hand that receives him gives a little, outward.
      tl.to(hand(h), { x: `+=${Math.sign(b.x) * 6}`, y: `+=${Math.sign(b.y) * 6}`, duration: 0.08, yoyo: true, repeat: 1 }, at + d);
    }
    tl.call(play, ["pass", { rate: 1 + i * 0.07, volume: 0.7 }], at + d);
    at += d;
    from = h;
  });

  // 13-14 · Because here, the fewest points win.
  const rule = T(13);
  line(8, rule + 0.2);
  SCORES.forEach((_, h) => {
    const [hx, hy] = handAt(L, h);
    const s = one(`[data-score="${h}"]`);
    tl.set(s, { x: hx * 0.86 - Math.sign(hx) * L.hand * 1.2, y: hy * 0.86 - Math.sign(hy) * L.hand * 1.25 }, rule);
    tl.fromTo(s, { opacity: 0, scale: still ? 1 : 0.4 }, { opacity: 1, scale: 1, duration: M(0.35), ease: "back.out(2)" }, rule + 0.1 + h * 0.18);
  });
  tl.call(mark, [one('[data-score="2"]'), "bad"], rule + 0.5);
  tl.call(mark, [[one('[data-score="0"]'), ...hand(0)], "good"], rule + 1.4);
  tl.to([1, 3].map((h) => one(`[data-score="${h}"]`)), { opacity: 0.45, duration: 0.5 }, rule + 1.4);
  tl.call(play, ["chime"], rule + 1.4);
  if (!still) tl.fromTo(one('[data-score="0"]'), { scale: 1 }, { scale: 1.5, duration: 0.35, ease: "back.out(3)" }, rule + 1.4);

  // 15-16 · Tonight, he is in your hand.
  const yours = T(15);
  tl.to(many(".st-score"), { opacity: 0, duration: 0.4 }, yours);
  [1, 2, 3].forEach((h) => {
    const [hx, hy] = handAt(L, h);
    tl.to(hand(h), { x: `+=${hx * 0.3}`, y: `+=${hy * 0.3}`, opacity: 0, duration: M(0.9), ease: "power2.in" }, yours + 0.1);
  });
  tl.to(hand(0), { y: `+=${L.hand}`, opacity: 0, duration: M(0.6), ease: "power2.in" }, yours + 0.5);
  tl.call(mark, [hand(0), "", "good"], yours + 1.1);
  FAN.forEach((c, i) => {
    const e = card(c);
    // Each card over the one on its left; the King of Hearts is over them all (styles.css).
    tl.set(e, { zIndex: i + 1 }, yours);
    const place = { x: (i - 2) * L.fan * 0.7, y: L.fanY + Math.abs(i - 2) * L.fan * 0.06 - (c === "KH" ? L.fan * 0.14 : 0), rotation: (i - 2) * 7, width: L.fan };
    if (c === "KH") {
      // Half a turn more than the chase left him with, and he lies straight.
      tl.to(e, { ...place, rotation: place.rotation + 360 * (hops.length + 1), duration: M(1.2), ease: "power2.inOut" }, yours + 0.2);
      tl.set(e, { rotation: place.rotation }, yours + 1.45);
    } else {
      tl.call(mark, [e, "", "ash star shine"], yours);
      tl.fromTo(e, { x: place.x, y: L.H * 0.6, rotation: place.rotation, width: L.fan, opacity: 0 }, { ...place, opacity: 1, duration: M(0.8), ease: "power3.out" }, yours + 0.6 + i * 0.08);
    }
  });
  tl.call(play, ["deal"], yours + 0.6);
  tl.call(mark, [KH, "burn"], yours + 1.3);
  line(9, yours + 0.6);

  // 17-18 · The title.
  const title = T(17);
  tl.to(words, { opacity: 0, duration: 0.4 }, title - 0.2);
  const name = one(".st-title");
  tl.set(name, { y: -L.Hs * 0.16, opacity: 1 }, title - 0.01);
  tl.to(FAN.map(card), { y: `+=${L.fan * 0.25}`, duration: M(0.8), ease: "power2.out" }, title);
  tl.fromTo(one(".st-la"), { opacity: 0, y: still ? 0 : -30 }, { opacity: 1, y: 0, duration: M(0.4), ease: "back.out(2)" }, title);
  tl.fromTo(many(".st-grande i"), { opacity: 0, y: still ? 0 : -60 }, { opacity: 1, y: 0, duration: M(0.45), ease: "back.out(2.4)", stagger: 0.07 }, title + 0.15);
  shake(title + 0.15, 6);
  flare(title, 0.12);
  tl.to(el, { opacity: 0, duration: 0.9, ease: "power1.in" }, T(19) - 0.6);
  // While developing, any shot can be looked at: storyTimeline.pause(seconds).
  if (import.meta.env.DEV) Object.assign(window, { storyTimeline: tl });
  return tl;
}
