// The deck, as pixel art: cheap-paper faces with flat four-colour suits. The
// court cards are traditional double-headed portraits (King, Queen, Jack)
// standing in a window onto the night sky, each with its own celestial body:
// the King's sun, the Queen's moon, the Jack's comet. The aces are ringed
// planets. Drawn pixel by pixel at 100 × 140 and shown at 200 × 280 with hard
// edges.
import type { Texture } from "pixi.js";
import { rankOf, suitOf, type SuitLetter } from "../game/cards";
import { P, PIP, Pix, RANK, SPARK_3, SPARK_5, SUIT_SMALL, flipV, pixelTextureFrom, rng } from "./pixel";

/** Size of a card on the table, in design units. */
export const CARD_W = 200;
export const CARD_H = 280;
/** Size of the pixel art. */
const W = 100;
const H = 140;

/** Suit ink on paper (four colours, so suits read at a glance). */
export const SUIT_INK: Record<SuitLetter, string> = { S: P.spade, H: P.crimson, D: P.amber, C: P.club };
/** Suit colour on the night sky: brighter versions. */
export const SUIT_GLOW: Record<SuitLetter, string> = { S: "#9b8cff", H: "#ff5470", D: "#ffa43a", C: "#56d95c" };

const RANKS = ["A", "K", "Q", "J", "10", "9", "8", "7"];
const SUITS: SuitLetter[] = ["S", "H", "D", "C"];

/** Is (x, y) inside the card's rounded rectangle? */
function inside(x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= W || y >= H) return false;
  const r = 4;
  const cx = x < r ? r : x >= W - r ? W - r - 1 : x;
  const cy = y < r ? r : y >= H - r ? H - r - 1 : y;
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= r * r + 1;
}

function blank(seed: number, fill: string, shade: string, speck: string | null): Pix {
  const p = Pix.make(W, H);
  const rand = rng(seed);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!inside(x, y)) continue;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      if (edge) p.px(x, y, P.ink);
      else if (!inside(x + 2, y) || !inside(x, y + 2)) p.px(x, y, shade); // paper thickness
      else p.px(x, y, speck && rand() < 0.015 ? speck : fill);
    }
  }
  return p;
}

// ---------- corner index ----------

const TAG_W = 20, TAG_H = 30;

/** The corner index: a big rank, its suit below, as big (a fan shows little else). */
function tag(rank: string, suit: SuitLetter): HTMLCanvasElement {
  const t = Pix.make(TAG_W, TAG_H);
  const ink = SUIT_INK[suit];
  const glyphs = rank === "10" ? ["1", "0"] : [rank];
  const width = glyphs.reduce((w, g) => w + RANK[g][0].length * 2, 0) + (glyphs.length - 1);
  let gx = rank === "10" ? 0 : 1;
  for (const g of glyphs) {
    t.bitmap(RANK[g], gx, 0, ink, 2);
    gx += RANK[g][0].length * 2 + 1;
  }
  const pip = PIP[suit];
  const left = rank === "10" ? 0 : 1;
  t.bitmap(pip, Math.max(0, left + Math.round((width - pip[0].length) / 2)), 17, ink);
  return t.canvas;
}

// ---------- number cards ----------

const COLS = [34, 50, 66];
const PIPS: Record<string, [number, number][]> = {
  "7": [[0, 29], [2, 29], [1, 50], [0, 70], [2, 70], [0, 111], [2, 111]],
  "8": [[0, 29], [2, 29], [1, 50], [0, 70], [2, 70], [1, 90], [0, 111], [2, 111]],
  "9": [[0, 29], [2, 29], [0, 56], [2, 56], [1, 70], [0, 84], [2, 84], [0, 111], [2, 111]],
  "10": [[0, 29], [2, 29], [1, 42], [0, 56], [2, 56], [0, 84], [2, 84], [1, 98], [0, 111], [2, 111]],
};

function pips(p: Pix, rank: string, suit: SuitLetter) {
  for (const [col, cy] of PIPS[rank]) {
    const b = cy > 70 ? flipV(PIP[suit]) : PIP[suit];
    p.bitmap(b, COLS[col] - (b[0].length - 1) / 2, cy - Math.floor(b.length / 2), SUIT_INK[suit]);
  }
}

// ---------- the sky window ----------

const WX = 21, WY = 12, WW = 58, HALF = 58, WH = HALF * 2;

/** A patch of night sky: a dithered gradient (deeper at the top) and stars. */
function sky(p: Pix, x0: number, y0: number, w: number, h: number, seed: number, stars: number) {
  const rand = rng(seed * 7 + 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = y / h;
      const deep = t < 0.3 || (t < 0.55 && (x + y) % 2 === 0) || (t < 0.75 && (x + y) % 4 === 0);
      p.px(x0 + x, y0 + y, deep ? P.skyDeep : P.sky);
    }
  }
  for (let i = 0; i < stars; i++) {
    const x = x0 + 1 + Math.floor(rand() * (w - 2)), y = y0 + 1 + Math.floor(rand() * (h - 2));
    p.px(x, y, rand() < 0.3 ? P.goldPale : "#8f88c9");
  }
}

function frame(p: Pix) {
  p.rect(WX - 1, WY - 1, WW + 2, WH + 2, P.ink);
}

function sparkleAt(p: Pix, x: number, y: number, big = false) {
  if (big) p.bitmap(SPARK_5, x - 2, y - 2, P.goldPale);
  else p.bitmap(SPARK_3, x - 1, y - 1, P.goldPale);
}

/** Ace: a ringed planet with the suit as its body. */
function ace(p: Pix, suit: SuitLetter, seed: number) {
  frame(p);
  sky(p, WX, WY, WW, WH, seed, 26);
  const b = PIP[suit];
  const s = 3, bw = b[0].length * s, bh = b.length * s;
  const cx = 50, cy = 70;
  p.ring(cx, cy + 1, 26, 7, P.goldDeep, -1);
  p.ring(cx, cy, 26, 7, P.gold, -1);
  p.outlined(b, cx - Math.floor(bw / 2), cy - Math.floor(bh / 2), SUIT_GLOW[suit], P.ink, s);
  p.ring(cx, cy + 1, 26, 7, P.goldDeep, 1);
  p.ring(cx, cy, 26, 7, P.gold, 1);
  sparkleAt(p, 33, 30, true);
  sparkleAt(p, 67, 110);
  sparkleAt(p, 68, 27);
}

// ---------- court portraits ----------
// Each portrait is drawn on a 58 × 58 half-window, shoulders at the bottom
// edge, then repeated upside down below it, as on a traditional deck.

const SKIN = "#f6c79d", SKIN_SHADE = "#d9936b", CHEEK = "#f09a86", LIP = "#c8283f";
const STEEL = "#e3e9f5", STEEL_SHADE = "#a9b3c9", WOOD = "#7a4424";
const HAIR: Record<"K" | "Q" | "J", [string, string]> = {
  K: ["#eee8d8", "#b8ad94"],
  Q: ["#6a3420", "#43200f"],
  J: ["#e09a3a", "#a5611a"],
};

function robe(f: Pix, suit: SuitLetter) {
  const main = SUIT_GLOW[suit], deep = SUIT_INK[suit];
  f.poly(
    [[19, 39], [39, 39], [47, 42], [53, 48], [56, 58], [2, 58], [5, 48], [11, 42]],
    (x, y) => (x > 38 + (y - 40) * 0.6 ? deep : main),
  );
  // A placket down the middle, and the suit embroidered on the chest.
  f.rect(28, 46, 3, 12, deep);
  for (let y = 48; y < 58; y += 3) f.px(29, y, P.gold);
  const badge = SUIT_SMALL[suit];
  f.bitmap(badge, 15 - (badge[0].length - 1) / 2, 49, P.paper);
}

function head(f: Pix) {
  f.rect(25, 33, 9, 8, SKIN_SHADE);
  f.ellipse(29, 27, 8, 9.5, (dx) => (dx > 5 ? SKIN_SHADE : SKIN));
}

function features(f: Pix, brow: string, mouthY = 32) {
  f.rect(25, 26, 2, 1, P.ink);
  f.rect(32, 26, 2, 1, P.ink);
  f.rect(25, 24, 3, 1, brow);
  f.rect(31, 24, 3, 1, brow);
  f.px(29, 28, SKIN_SHADE);
  f.px(29, 29, SKIN_SHADE);
  f.px(30, 29, SKIN_SHADE);
  f.px(24, 30, CHEEK);
  f.px(34, 30, CHEEK);
  f.rect(28, mouthY, 3, 1, LIP);
}

/** A sleeve reaching to a hand at (hx, hy). */
function arm(f: Pix, suit: SuitLetter, side: -1 | 1, hx: number, hy: number) {
  const sx = side < 0 ? 18 : 40;
  f.poly(
    [[sx, 41], [sx + side * -5, 46], [hx + side * 3, hy + 5], [hx - side * 1, hy - 1]],
    SUIT_GLOW[suit],
  );
  f.ellipse(hx, hy, 3, 2.5, SKIN);
}

/** The King: white beard, a crown topped with a little sun, a sword. */
function kingFigure(f: Pix, suit: SuitLetter) {
  const [hair, hairShade] = HAIR.K;
  f.rect(8, 4, 3, 34, STEEL);
  f.rect(10, 4, 1, 34, STEEL_SHADE);
  f.px(9, 3, STEEL);
  robe(f, suit);
  // Ermine collar and a gold chain with a medallion.
  f.poly([[14, 39], [44, 39], [48, 45], [10, 45]], P.paper);
  for (const x of [15, 20, 25, 33, 38, 43]) f.px(x, 42, P.ink);
  for (let i = 0; i < 6; i++) {
    f.px(23 + i, 46 + i, P.gold);
    f.px(35 - i, 46 + i, P.gold);
  }
  f.ellipse(29, 53, 2.5, 2.5, P.gold);
  f.px(29, 53, P.cyan);
  head(f);
  f.rect(20, 21, 3, 13, hair);
  f.rect(36, 21, 3, 13, hairShade);
  f.ellipse(29, 34, 9, 8, (dx, dy) => (dy < -2 ? null : dx > 5 ? hairShade : hair));
  features(f, hairShade, 33);
  f.rect(26, 31, 3, 1, hairShade);
  f.rect(30, 31, 3, 1, hairShade);
  // The crown.
  f.rect(20, 15, 19, 4, P.gold);
  f.rect(20, 18, 19, 1, P.goldDeep);
  for (const px of [21, 25, 29, 33, 37]) {
    for (let y = 10; y < 15; y++) {
      const half = Math.floor((y - 10) / 2);
      f.rect(px - half, y, half * 2 + 1, 1, P.gold);
    }
  }
  f.px(25, 16, P.crimson);
  f.px(29, 16, P.cyan);
  f.px(33, 16, P.crimson);
  f.ellipse(29, 8, 2.2, 2.2, P.goldPale);
  // A hand on the sword.
  arm(f, suit, -1, 9, 44);
  f.rect(5, 38, 9, 2, P.gold);
  f.rect(8, 47, 3, 4, WOOD);
  f.rect(7, 51, 5, 2, P.gold);
}

/** The Queen: dark hair, a tiara with a crescent moon, a star flower. */
function queenFigure(f: Pix, suit: SuitLetter) {
  const [hair, hairShade] = HAIR.Q;
  f.ellipse(29, 26, 10.5, 11, (dx) => (dx > 6 ? hairShade : hair));
  f.rect(18, 26, 4, 16, hair);
  f.rect(37, 26, 4, 16, hairShade);
  robe(f, suit);
  f.poly([[22, 40], [37, 40], [34, 47], [25, 47]], P.paper);
  f.rect(22, 40, 15, 1, P.gold);
  f.px(26, 43, P.gold);
  f.px(29, 44, P.cyan);
  f.px(32, 43, P.gold);
  head(f);
  f.ellipse(29, 20, 8.5, 4, (_dx, dy) => (dy > 1 ? null : hair));
  features(f, hairShade);
  f.px(27, 32, LIP);
  f.px(31, 32, LIP);
  f.rect(22, 16, 15, 2, P.gold);
  f.ellipse(29, 12, 3.6, 3.6, (dx, dy) => ((dx - 1.7) ** 2 + (dy + 0.7) ** 2 < 7 ? null : P.moon));
  f.px(21, 31, P.cyan);
  f.px(37, 31, P.cyan);
  // A star flower held up in her hand.
  f.line(47, 31, 46, 45, P.teal);
  f.bitmap(SPARK_5, 45, 25, P.goldPale);
  f.px(47, 27, P.gold);
  arm(f, suit, 1, 46, 46);
}

/** The Jack: a bob of hair, a cap with a comet for a feather, a starred staff. */
function jackFigure(f: Pix, suit: SuitLetter) {
  const [hair, hairShade] = HAIR.J;
  f.rect(8, 10, 2, 48, P.goldDeep);
  f.bitmap(SPARK_5, 7, 4, P.gold);
  f.px(9, 6, P.white);
  f.ellipse(29, 27, 9.5, 10, (dx, dy) => (dy < -3 ? null : dx > 6 ? hairShade : hair));
  f.rect(19, 30, 3, 6, hair);
  f.rect(37, 30, 3, 6, hairShade);
  robe(f, suit);
  f.poly([[18, 38], [40, 38], [42, 42], [16, 42]], P.paper);
  for (let x = 18; x <= 40; x += 3) f.px(x, 41, P.paperShade);
  head(f);
  f.ellipse(29, 20, 8.5, 3.5, (_dx, dy) => (dy > 0.5 ? null : hair));
  features(f, hairShade);
  // The cap, and its comet plume.
  f.ellipse(27, 16, 12, 4.5, (_dx, dy) => (dy > 1.5 ? SUIT_INK[suit] : SUIT_GLOW[suit]));
  f.rect(18, 19, 22, 2, P.gold);
  for (let i = 0; i <= 18; i++) {
    const x = 36 + i, y = 14 - i * 0.6;
    f.rect(x, y, 1, 2, i < 12 ? P.cyan : P.white);
    if (i > 4 && i < 15) f.px(x, y + 2, P.cyan);
  }
  f.ellipse(54.5, 3.5, 2.4, 2.4, P.white);
  arm(f, suit, -1, 9, 45);
}

const FIGURES = { K: kingFigure, Q: queenFigure, J: jackFigure } as const;

/** The celestial body behind each portrait. */
function backdrop(h: Pix, rank: "K" | "Q" | "J") {
  if (rank === "K") {
    const cx = 29, cy = 24;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const len = i % 2 ? 4 : 7;
      for (let k = 0; k < len; k++) {
        h.px(cx + Math.cos(a) * (14 + k) - 0.5, cy + Math.sin(a) * (14 + k) - 0.5, k > len - 3 ? P.goldDeep : P.gold);
      }
    }
    h.ellipse(cx, cy, 13, 13, (dx, dy) => (dx + dy > 9 ? P.goldDeep : dx + dy < -12 ? P.goldPale : P.gold));
  } else if (rank === "Q") {
    h.ellipse(11, 12, 8, 8, (dx, dy) => ((dx - 3.5) ** 2 + (dy + 2) ** 2 < 38 ? null : dx < -5 ? P.moonShade : P.moon));
  } else {
    sparkleAt(h, 47, 22, true);
  }
}

function courtHalf(rank: "K" | "Q" | "J", suit: SuitLetter, seed: number): HTMLCanvasElement {
  const h = Pix.make(WW, HALF);
  sky(h, 0, 0, WW, HALF, seed, 14);
  backdrop(h, rank);
  const f = Pix.make(WW, HALF);
  FIGURES[rank](f, suit);
  f.outline(P.ink);
  h.ctx.drawImage(f.canvas, 0, 0);
  return h.canvas;
}

function court(p: Pix, rank: "K" | "Q" | "J", suit: SuitLetter, seed: number) {
  frame(p);
  const half = courtHalf(rank, suit, seed);
  p.ctx.drawImage(half, WX, WY);
  p.ctx.save();
  p.ctx.translate(WX + WW, WY + WH);
  p.ctx.rotate(Math.PI);
  p.ctx.drawImage(half, 0, 0);
  p.ctx.restore();
  p.rect(WX, WY + HALF - 1, WW, 3, P.ink);
  p.rect(WX, WY + HALF, WW, 1, P.gold);
}

function face(card: string): HTMLCanvasElement {
  const rank = rankOf(card);
  const suit = suitOf(card);
  const seed = RANKS.indexOf(rank) * 4 + SUITS.indexOf(suit) + 11;
  const p = blank(seed, P.paper, P.paperShade, P.paperSpeck);
  if (rank === "A") ace(p, suit, seed);
  else if (rank === "K" || rank === "Q" || rank === "J") court(p, rank, suit, seed);
  else pips(p, rank, suit);
  // Corner indices: top left, and the same turned round at the bottom right.
  const t = tag(rank, suit);
  const tx = rank === "10" ? 2 : 3;
  p.ctx.drawImage(t, tx, 5);
  p.ctx.save();
  p.ctx.translate(W, H);
  p.ctx.rotate(Math.PI);
  p.ctx.drawImage(t, tx, 5);
  p.ctx.restore();
  return p.canvas;
}

function back(): HTMLCanvasElement {
  const p = blank(5, "#2b1f6b", "#1f1652", null);
  // A cream border, then a lattice of tiny stars.
  for (let y = 5; y < H - 5; y++) {
    for (let x = 5; x < W - 5; x++) {
      const border = x < 8 || y < 8 || x >= W - 8 || y >= H - 8;
      if (border) p.px(x, y, P.paper);
      else if ((x + y) % 6 === 0 && (x - y + 600) % 6 === 0) p.px(x, y, "#4a3a9e");
    }
  }
  const cx = 50, cy = 70;
  p.disc(cx, cy, 27, (dx, dy) => (dx * dx + dy * dy > 23.5 * 23.5 ? P.gold : null));
  p.disc(cx, cy, 23.5, () => "#1d1550");
  p.ring(cx, cy, 17, 17, P.goldDeep);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    p.px(cx + Math.cos(a) * 20 - 0.5, cy + Math.sin(a) * 20 - 0.5, P.goldPale);
  }
  // The great four-pointed star in the middle.
  for (let k = -13; k <= 13; k++) {
    const w = Math.max(0, 3 - Math.floor(Math.abs(k) / 4));
    for (let j = -w; j <= w; j++) {
      p.px(cx + k, cy + j, Math.abs(k) < 4 ? P.white : P.gold);
      p.px(cx + j, cy + k, Math.abs(k) < 4 ? P.white : P.gold);
    }
  }
  p.bitmap(SPARK_5, 13, 13, P.gold);
  p.bitmap(SPARK_5, W - 18, H - 18, P.gold);
  p.bitmap(SPARK_5, W - 18, 13, P.goldDeep);
  p.bitmap(SPARK_5, 13, H - 18, P.goldDeep);
  return p.canvas;
}

export interface CardTextures {
  face: Map<string, Texture>;
  back: Texture;
}

let cached: CardTextures | null = null;

export function cardTextures(): CardTextures {
  if (cached) return cached;
  const faceMap = new Map<string, Texture>();
  for (const s of SUITS) for (const r of RANKS) faceMap.set(r + s, pixelTextureFrom(face(r + s), CARD_W));
  cached = { face: faceMap, back: pixelTextureFrom(back(), CARD_W) };
  return cached;
}

const images = new Map<string, string>();

/** A card face as an image URL, for the HTML overlays (shown with hard pixels). */
export function cardImage(card: string): string {
  let url = images.get(card);
  if (!url) {
    url = face(card).toDataURL();
    images.set(card, url);
  }
  return url;
}

/** The back of a card, the same way. */
export function backImage(): string {
  let url = images.get("back");
  if (!url) {
    url = back().toDataURL();
    images.set("back", url);
  }
  return url;
}

/** A suit glyph as a small pixel canvas (for the ladder rows). */
export function suitCanvas(suit: SuitLetter): HTMLCanvasElement {
  const b = PIP[suit];
  const p = Pix.make(b[0].length + 2, b.length + 2);
  p.outlined(b, 1, 1, SUIT_GLOW[suit], P.ink);
  return p.canvas;
}

/** Every face and the back on one sheet, for checking the art. */
export function contactSheet(): HTMLCanvasElement {
  const p = Pix.make((W + 4) * 8 + 4, (H + 4) * 5 + 4);
  p.rect(0, 0, p.w, p.h, P.night);
  SUITS.forEach((s, j) => RANKS.forEach((r, i) => p.ctx.drawImage(face(r + s), 4 + i * (W + 4), 4 + j * (H + 4))));
  p.ctx.drawImage(back(), 4, 4 + 4 * (H + 4));
  return p.canvas;
}
