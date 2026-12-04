// The deck, as pixel art: cheap-paper faces with flat four-colour suits, and
// for the aces and court cards a little window onto the night sky (planet,
// sun, moon, comet). Drawn pixel by pixel at 70 × 98 and shown at 200 × 280
// with hard edges. A faint print misregistration is baked in on purpose.
import type { Texture } from "pixi.js";
import { rankOf, suitOf, type SuitLetter } from "../game/cards";
import { CROWN, P, Pix, RANK, SPARK_3, SPARK_5, SUIT_BIG, SUIT_SMALL, flipV, pixelTextureFrom, rng, type Bitmap } from "./pixel";

/** Size of a card on the table, in design units. */
export const CARD_W = 200;
export const CARD_H = 280;
/** Size of the pixel art. */
const W = 70;
const H = 98;

/** Suit ink on paper (four colours, so suits read at a glance). */
export const SUIT_INK: Record<SuitLetter, string> = { S: P.indigo, H: P.crimson, D: P.amber, C: P.teal };
/** Suit colour on the night sky: brighter versions. */
export const SUIT_GLOW: Record<SuitLetter, string> = { S: "#9b8cff", H: "#ff5470", D: "#ffa43a", C: "#3fe3bf" };
/** The faint second impression of a misaligned print run. */
const SUIT_GHOST: Record<SuitLetter, string> = { S: "#c9c1e6", H: "#f6b9bd", D: "#f8cf9f", C: "#a9d9cc" };

const RANKS = ["A", "K", "Q", "J", "10", "9", "8", "7"];
const SUITS: SuitLetter[] = ["S", "H", "D", "C"];

/** Is (x, y) inside the card's rounded rectangle? */
function inside(x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= W || y >= H) return false;
  const r = 3;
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
      else p.px(x, y, speck && rand() < 0.018 ? speck : fill);
    }
  }
  return p;
}

/** Glyph width for a rank string ("10" is two glyphs). */
function rankWidth(rank: string): number {
  return rank === "10" ? 11 : 6;
}

/** Draws the corner index (rank over suit) with fake-bold strokes. */
function index(p: Pix, rank: string, suit: SuitLetter, x: number, y: number) {
  const ink = SUIT_INK[suit];
  const glyphs = rank === "10" ? ["1", "0"] : [rank];
  let gx = x;
  for (const g of glyphs) {
    p.bitmap(RANK[g], gx, y, ink);
    p.bitmap(RANK[g], gx + 1, y, ink);
    gx += RANK[g][0].length + 2;
  }
  p.bitmap(SUIT_SMALL[suit], x + Math.floor((rankWidth(rank) - 5) / 2), y + 9, ink);
}

/** A suit stamped twice, the second slightly off register. */
function stamp(p: Pix, b: Bitmap, x: number, y: number, suit: SuitLetter, scale = 1) {
  p.bitmap(b, x - 1, y, SUIT_GHOST[suit], scale);
  p.bitmap(b, x, y, SUIT_INK[suit], scale);
}

const COLS = [22, 35, 48];
const PIPS: Record<string, [number, number][]> = {
  "7": [[0, 22], [2, 22], [1, 35], [0, 49], [2, 49], [0, 76], [2, 76]],
  "8": [[0, 22], [2, 22], [1, 35], [0, 49], [2, 49], [1, 63], [0, 76], [2, 76]],
  "9": [[0, 22], [2, 22], [0, 40], [2, 40], [1, 49], [0, 58], [2, 58], [0, 76], [2, 76]],
  "10": [[0, 22], [2, 22], [1, 31], [0, 40], [2, 40], [0, 58], [2, 58], [1, 67], [0, 76], [2, 76]],
};

function pips(p: Pix, rank: string, suit: SuitLetter) {
  const big = SUIT_BIG[suit];
  for (const [col, cy] of PIPS[rank]) {
    const b = cy > 49 ? flipV(big) : big;
    stamp(p, b, COLS[col] - 3, cy - Math.floor(b.length / 2), suit);
  }
}

// The sky window of the aces and court cards.
const WX = 17, WY = 11, WW = 36, WH = 76;

function skyWindow(p: Pix, seed: number) {
  const rand = rng(seed * 7 + 3);
  p.rect(WX - 1, WY - 1, WW + 2, WH + 2, P.ink);
  for (let y = 0; y < WH; y++) {
    for (let x = 0; x < WW; x++) {
      // A dithered gradient: deeper at the top.
      const t = y / WH;
      const deep = t < 0.25 || (t < 0.45 && (x + y) % 2 === 0) || (t < 0.6 && (x + y) % 4 === 0);
      p.px(WX + x, WY + y, deep ? P.skyDeep : P.sky);
    }
  }
  for (let i = 0; i < 16; i++) {
    const x = WX + 1 + Math.floor(rand() * (WW - 2)), y = WY + 1 + Math.floor(rand() * (WH - 2));
    p.px(x, y, rand() < 0.3 ? P.goldPale : "#8f88c9");
  }
}

function sparkleAt(p: Pix, x: number, y: number, big = false) {
  if (big) p.bitmap(SPARK_5, x - 2, y - 2, P.goldPale);
  else p.bitmap(SPARK_3, x - 1, y - 1, P.goldPale);
}

/** Ace: a ringed planet with the suit as its body. */
function ace(p: Pix, suit: SuitLetter) {
  const b = SUIT_BIG[suit];
  const s = 3, bw = 7 * s, bh = b.length * s;
  const cx = 35, cy = 49;
  p.ring(cx, cy + 1, 16, 5, P.goldDeep, -1);
  p.ring(cx, cy, 16, 5, P.gold, -1);
  p.outlined(b, cx - Math.floor(bw / 2), cy - Math.floor(bh / 2), SUIT_GLOW[suit], P.ink, s);
  p.ring(cx, cy + 1, 16, 5, P.goldDeep, 1);
  p.ring(cx, cy, 16, 5, P.gold, 1);
  sparkleAt(p, 24, 22, true);
  sparkleAt(p, 46, 76);
}

/** King: a crowned sun. */
function king(p: Pix, suit: SuitLetter) {
  const cx = 35, cy = 50, r = 10;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const len = i % 2 ? 3 : 5;
    for (let k = 0; k < len; k++) {
      p.px(cx + Math.cos(a) * (r + 2 + k) - 0.5, cy + Math.sin(a) * (r + 2 + k) - 0.5, k === len - 1 ? P.goldDeep : P.gold);
    }
  }
  p.disc(cx, cy, r + 1, () => P.ink);
  p.disc(cx, cy, r, (dx, dy) => (dx + dy > r * 0.75 ? P.goldDeep : dx + dy < -r * 0.9 ? P.goldPale : P.gold));
  p.outlined(CROWN, cx - 4, cy - r - 11, P.gold, P.ink);
  const b = SUIT_BIG[suit];
  p.bitmap(b, cx - 7, cy - b.length, SUIT_INK[suit], 2);
  sparkleAt(p, 23, 76, true);
  sparkleAt(p, 47, 20);
}

/** Queen: the crescent moon cradling the suit. */
function queen(p: Pix, suit: SuitLetter) {
  const cx = 33, cy = 48, r = 13;
  p.disc(cx, cy, r + 1, (dx, dy) => ((dx - 6) ** 2 + (dy + 4) ** 2 <= 11 * 11 ? null : P.ink));
  p.disc(cx, cy, r, (dx, dy) => {
    if ((dx - 6) ** 2 + (dy + 4) ** 2 <= 12 * 12) return null;
    return dx < -r * 0.55 ? P.moonShade : P.moon;
  });
  p.outlined(SUIT_BIG[suit], cx + 3, cy - 3, SUIT_GLOW[suit], P.ink, 2);
  sparkleAt(p, 46, 22, true);
  sparkleAt(p, 23, 74);
  sparkleAt(p, 47, 72);
}

/** Jack: a comet streaking past. */
function jack(p: Pix, suit: SuitLetter) {
  const hx = 42, hy = 34;
  // The tail: a dithered streak toward the upper left.
  for (let y = WY; y < WY + WH; y++) {
    for (let x = WX; x < WX + WW; x++) {
      const vx = x - hx, vy = y - hy;
      const along = -(vx * 0.8 + vy * 0.6);
      if (along < 0 || along > 30) continue;
      const across = Math.abs(-vx * 0.6 + vy * 0.8);
      const width = 4 - along * 0.11;
      if (across > width) continue;
      const fade = along / 30;
      if ((x + y) % 2 === 0 && fade > 0.55) continue;
      if ((x + y) % 4 !== 0 && fade > 0.8) continue;
      p.px(x, y, across < width * 0.4 && fade < 0.5 ? P.white : P.cyan);
    }
  }
  p.disc(hx, hy, 4.5, () => P.ink);
  p.disc(hx, hy, 3.6, (dx, dy) => (dx + dy > 2 ? P.cyan : P.white));
  p.outlined(SUIT_BIG[suit], 28, 54, SUIT_GLOW[suit], P.ink, 2);
  sparkleAt(p, 24, 44);
  sparkleAt(p, 47, 66, true);
}

const COURT = { A: ace, K: king, Q: queen, J: jack } as const;

function face(card: string): HTMLCanvasElement {
  const rank = rankOf(card);
  const suit = suitOf(card);
  const seed = RANKS.indexOf(rank) * 4 + SUITS.indexOf(suit) + 11;
  const p = blank(seed, P.paper, P.paperShade, P.paperSpeck);
  if (rank in COURT) {
    skyWindow(p, seed);
    COURT[rank as keyof typeof COURT](p, suit);
  } else {
    pips(p, rank, suit);
  }
  // Corner indices: top left, and the same turned round at the bottom right.
  const tag = Pix.make(14, 17);
  index(tag, rank, suit, 0, 0);
  p.ctx.drawImage(tag.canvas, 4, 4);
  p.ctx.save();
  p.ctx.translate(W, H);
  p.ctx.rotate(Math.PI);
  p.ctx.drawImage(tag.canvas, 4, 4);
  p.ctx.restore();
  return p.canvas;
}

function back(): HTMLCanvasElement {
  const p = blank(5, "#2b1f6b", "#1f1652", null);
  // A cream border, then a lattice of tiny stars.
  for (let y = 4; y < H - 4; y++) {
    for (let x = 4; x < W - 4; x++) {
      const border = x < 6 || y < 6 || x >= W - 6 || y >= H - 6;
      if (border) p.px(x, y, P.paper);
      else if ((x + y) % 6 === 0 && (x - y + 600) % 6 === 0) p.px(x, y, "#4a3a9e");
    }
  }
  const cx = 35, cy = 49;
  p.disc(cx, cy, 19, (dx, dy) => (dx * dx + dy * dy > 16.5 * 16.5 ? P.gold : null));
  p.disc(cx, cy, 16.5, () => "#1d1550");
  p.ring(cx, cy, 12, 12, P.goldDeep);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    p.px(cx + Math.cos(a) * 14 - 0.5, cy + Math.sin(a) * 14 - 0.5, P.goldPale);
  }
  // The great four-pointed star in the middle.
  for (let k = -9; k <= 9; k++) {
    const w = Math.max(0, 2 - Math.floor(Math.abs(k) / 4));
    for (let j = -w; j <= w; j++) {
      p.px(cx + k, cy + j, Math.abs(k) < 3 ? P.white : P.gold);
      p.px(cx + j, cy + k, Math.abs(k) < 3 ? P.white : P.gold);
    }
  }
  p.bitmap(SPARK_3, 10, 11, P.gold);
  p.bitmap(SPARK_3, W - 13, H - 14, P.gold);
  p.bitmap(SPARK_3, W - 13, 11, P.goldDeep);
  p.bitmap(SPARK_3, 10, H - 14, P.goldDeep);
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

/** A suit glyph as a small pixel canvas (for the ladder rows). */
export function suitCanvas(suit: SuitLetter): HTMLCanvasElement {
  const b = SUIT_BIG[suit];
  const p = Pix.make(9, b.length + 2);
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
