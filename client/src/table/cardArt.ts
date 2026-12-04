// Original "Midnight Observatory" card art, drawn once with Canvas 2D:
// ink-blue faces engraved in gold, number pips joined like constellations,
// court cards as celestial bodies (King = sun, Queen = moon, Jack = comet,
// Ace = ringed planet) and a star-chart back.
import { CanvasSource, Texture } from "pixi.js";
import type { Card } from "../engine/protocol";
import { rankOf, suitOf, isRed, SUITS, type SuitLetter } from "../game/cards";

/** Logical card size. Textures are drawn at a higher resolution for sharpness. */
export const CARD_W = 200;
export const CARD_H = 280;
const RES = 2;

export const GOLD = "#d8b46a";
export const GOLD_HI = "#f3dca0";
export const GOLD_LO = "#8a6d35";
/** Suit inks on the dark faces. */
export const WARM = "#ff8466";
export const PALE = "#efe2bd";
const FACE_TOP = "#18245a";
const FACE_BOTTOM = "#0b1233";

const DISPLAY = `"Cormorant Garamond", Georgia, serif`;
const MONO = `"DM Mono", ui-monospace, monospace`;

export const suitInk = (s: SuitLetter) => (isRed(s) ? WARM : PALE);

// Suit shapes in a 100×100 box.
const SUIT_PATHS: Record<SuitLetter, () => Path2D> = {
  H: () => new Path2D("M50 90 C22 66 4 50 9 29 C14 10 39 7 50 28 C61 7 86 10 91 29 C96 50 78 66 50 90 Z"),
  D: () => new Path2D("M50 3 Q64 30 86 50 Q64 70 50 97 Q36 70 14 50 Q36 30 50 3 Z"),
  S: () =>
    new Path2D(
      "M50 4 C62 25 93 39 90 62 C88 78 67 82 55 70 C57 82 61 90 69 96 L31 96 C39 90 43 82 45 70 C33 82 12 78 10 62 C7 39 38 25 50 4 Z",
    ),
  C: () => {
    const p = new Path2D();
    p.arc(50, 27, 18.5, 0, Math.PI * 2);
    p.moveTo(46.5, 58);
    p.arc(28, 58, 18.5, 0, Math.PI * 2);
    p.moveTo(90.5, 58);
    p.arc(72, 58, 18.5, 0, Math.PI * 2);
    p.moveTo(43, 40);
    p.rect(42, 38, 16, 26);
    p.moveTo(46, 60);
    p.bezierCurveTo(46, 78, 40, 90, 31, 96);
    p.lineTo(69, 96);
    p.bezierCurveTo(60, 90, 54, 78, 54, 60);
    p.closePath();
    return p;
  },
};
const suitPathCache = new Map<SuitLetter, Path2D>();
export function suitPath(s: SuitLetter): Path2D {
  let p = suitPathCache.get(s);
  if (!p) suitPathCache.set(s, (p = SUIT_PATHS[s]()));
  return p;
}

/** A suit symbol. `engraved` adds hatching and an outline, for large symbols. */
export function drawSuit(
  ctx: CanvasRenderingContext2D,
  suit: SuitLetter,
  cx: number,
  cy: number,
  size: number,
  opts: { flip?: boolean; color?: string; engraved?: boolean } = {},
) {
  const color = opts.color ?? suitInk(suit);
  ctx.save();
  ctx.translate(cx, cy);
  if (opts.flip) ctx.rotate(Math.PI);
  ctx.scale(size / 100, size / 100);
  ctx.translate(-50, -50);
  const path = suitPath(suit);
  ctx.fillStyle = color;
  ctx.fill(path);
  if (opts.engraved) {
    ctx.save();
    ctx.clip(path);
    ctx.strokeStyle = "rgba(10,14,40,0.38)";
    ctx.lineWidth = 1.6;
    for (let d = -100; d < 200; d += 6) {
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d - 60, 100);
      ctx.stroke();
    }
    // A highlight along the upper left.
    const g = ctx.createLinearGradient(0, 0, 100, 100);
    g.addColorStop(0, "rgba(255,255,255,0.35)");
    g.addColorStop(0.5, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fill(path);
    ctx.restore();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = GOLD_HI;
    ctx.stroke(path);
  }
  ctx.restore();
}

/** A four-pointed sparkle. */
export function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color = GOLD_HI) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
  ctx.restore();
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function seedOf(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function makeCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = CARD_W * RES;
  canvas.height = CARD_H * RES;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(RES, RES);
  return [canvas, ctx];
}

function toTexture(canvas: HTMLCanvasElement): Texture {
  return new Texture({ source: new CanvasSource({ resource: canvas, resolution: RES, autoGenerateMipmaps: true }) });
}

function frame(ctx: CanvasRenderingContext2D, seed: number) {
  const g = ctx.createLinearGradient(0, 0, 0, CARD_H);
  g.addColorStop(0, FACE_TOP);
  g.addColorStop(1, FACE_BOTTOM);
  ctx.beginPath();
  ctx.roundRect(1, 1, CARD_W - 2, CARD_H - 2, 14);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(0,0,0,0.6)";
  ctx.stroke();

  // Star dust.
  const r = rng(seed);
  for (let i = 0; i < 60; i++) {
    const x = 12 + r() * (CARD_W - 24), y = 12 + r() * (CARD_H - 24);
    ctx.fillStyle = `rgba(243,220,160,${0.08 + r() * 0.25})`;
    ctx.fillRect(x, y, r() < 0.85 ? 1 : 1.6, r() < 0.85 ? 1 : 1.6);
  }

  // Gold double rule with corner sparkles.
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(8, 8, CARD_W - 16, CARD_H - 16, 9);
  ctx.stroke();
  ctx.lineWidth = 0.6;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.roundRect(12, 12, CARD_W - 24, CARD_H - 24, 6);
  ctx.stroke();
  ctx.globalAlpha = 1;
  for (const [x, y] of [[8, 8], [CARD_W - 8, 8], [8, CARD_H - 8], [CARD_W - 8, CARD_H - 8]]) {
    ctx.fillStyle = FACE_BOTTOM;
    ctx.beginPath();
    ctx.arc(x, y, 5.5, 0, Math.PI * 2);
    ctx.fill();
    sparkle(ctx, x, y, 5.5);
  }
}

function cornerIndex(ctx: CanvasRenderingContext2D, rank: string, suit: SuitLetter) {
  const ink = suitInk(suit);
  for (const flip of [false, true]) {
    ctx.save();
    if (flip) {
      ctx.translate(CARD_W, CARD_H);
      ctx.rotate(Math.PI);
    }
    ctx.fillStyle = ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.font = `700 ${rank === "10" ? 34 : 40}px ${DISPLAY}`;
    ctx.fillText(rank, 30, 50);
    drawSuit(ctx, suit, 30, 66, 20);
    ctx.restore();
  }
}

// Pip layouts for 7–10 (x 0..1, y 0..1) and the constellation lines joining them.
const PIPS: Record<string, [number, number][]> = {
  "7": [[0, 0], [1, 0], [0.5, 0.25], [0, 0.5], [1, 0.5], [0, 1], [1, 1]],
  "8": [[0, 0], [1, 0], [0.5, 0.25], [0, 0.5], [1, 0.5], [0.5, 0.75], [0, 1], [1, 1]],
  "9": [[0, 0], [1, 0], [0, 0.333], [1, 0.333], [0.5, 0.5], [0, 0.667], [1, 0.667], [0, 1], [1, 1]],
  "10": [[0, 0], [1, 0], [0.5, 0.17], [0, 0.333], [1, 0.333], [0, 0.667], [1, 0.667], [0.5, 0.83], [0, 1], [1, 1]],
};
const LINES: Record<string, [number, number][]> = {
  "7": [[0, 2], [2, 1], [0, 3], [3, 5], [1, 4], [4, 6], [3, 4]],
  "8": [[0, 2], [2, 1], [0, 3], [1, 4], [3, 5], [5, 4], [3, 6], [4, 7]],
  "9": [[0, 2], [1, 3], [2, 4], [4, 3], [2, 5], [3, 6], [5, 7], [6, 8], [4, 5]],
  "10": [[0, 2], [2, 1], [0, 3], [1, 4], [3, 5], [4, 6], [5, 7], [7, 6], [5, 8], [6, 9]],
};

function pips(ctx: CanvasRenderingContext2D, rank: string, suit: SuitLetter) {
  const x0 = 66, x1 = 134, y0 = 62, y1 = 218;
  const pts = PIPS[rank].map(([px, py]) => [x0 + px * (x1 - x0), y0 + py * (y1 - y0)] as const);
  ctx.save();
  ctx.strokeStyle = "rgba(216,180,106,0.45)";
  ctx.lineWidth = 0.9;
  ctx.setLineDash([2, 3]);
  for (const [a, b] of LINES[rank]) {
    ctx.beginPath();
    ctx.moveTo(pts[a][0], pts[a][1]);
    ctx.lineTo(pts[b][0], pts[b][1]);
    ctx.stroke();
  }
  ctx.restore();
  PIPS[rank].forEach(([, py], i) => {
    const [x, y] = pts[i];
    // A soft halo, as if each pip were a star.
    const halo = ctx.createRadialGradient(x, y, 2, x, y, 22);
    halo.addColorStop(0, "rgba(243,220,160,0.18)");
    halo.addColorStop(1, "rgba(243,220,160,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(x - 22, y - 22, 44, 44);
    drawSuit(ctx, suit, x, y, 30, { flip: py > 0.5 });
  });
}

function rays(ctx: CanvasRenderingContext2D, cx: number, cy: number, r0: number, r1: number, n: number, wavy = false) {
  ctx.save();
  ctx.strokeStyle = GOLD;
  ctx.fillStyle = GOLD;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const long = i % 2 === 0;
    const r = long ? r1 : r0 + (r1 - r0) * 0.6;
    if (wavy && long) {
      const w = 0.07;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a - w) * r0, cy + Math.sin(a - w) * r0);
      ctx.quadraticCurveTo(
        cx + Math.cos(a + 0.12) * (r0 + r) / 2,
        cy + Math.sin(a + 0.12) * (r0 + r) / 2,
        cx + Math.cos(a) * r,
        cy + Math.sin(a) * r,
      );
      ctx.quadraticCurveTo(
        cx + Math.cos(a - 0.12) * (r0 + r) / 2,
        cy + Math.sin(a - 0.12) * (r0 + r) / 2,
        cx + Math.cos(a + w) * r0,
        cy + Math.sin(a + w) * r0,
      );
      ctx.fill();
    } else {
      ctx.lineWidth = long ? 1.4 : 0.8;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function hatchCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  for (let y = cy - r; y < cy + r; y += 4) {
    // Lines thicken towards the shadowed lower right, like an engraving.
    const t = (y - (cy - r)) / (2 * r);
    ctx.globalAlpha = 0.25 + t * 0.55;
    ctx.beginPath();
    ctx.moveTo(cx - r, y);
    ctx.lineTo(cx + r, y + r * 0.35);
    ctx.stroke();
  }
  ctx.restore();
}

/** Ace: a ringed planet carrying the suit. */
function ace(ctx: CanvasRenderingContext2D, suit: SuitLetter) {
  const cx = CARD_W / 2, cy = CARD_H / 2 + 4;
  const ink = suitInk(suit);
  ctx.save();
  // Back half of the ring.
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 78, 20, -0.35, Math.PI, Math.PI * 2);
  ctx.stroke();
  // The planet.
  const g = ctx.createRadialGradient(cx - 18, cy - 20, 6, cx, cy, 54);
  g.addColorStop(0, "#2b3a7a");
  g.addColorStop(1, "#0d1438");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 50, 0, Math.PI * 2);
  ctx.fill();
  hatchCircle(ctx, cx, cy, 50, "rgba(216,180,106,0.5)");
  ctx.strokeStyle = GOLD_HI;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, 50, 0, Math.PI * 2);
  ctx.stroke();
  drawSuit(ctx, suit, cx, cy, 52, { engraved: true, color: ink });
  // Front half of the ring, and its moon.
  ctx.strokeStyle = GOLD_HI;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 78, 20, -0.35, 0, Math.PI);
  ctx.stroke();
  ctx.fillStyle = PALE;
  ctx.beginPath();
  ctx.arc(cx + 70, cy + 4, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  sparkle(ctx, cx - 64, cy - 66, 6);
  sparkle(ctx, cx + 58, cy + 64, 4);
}

/** King: the sun. */
function king(ctx: CanvasRenderingContext2D, suit: SuitLetter) {
  const cx = CARD_W / 2, cy = 132;
  rays(ctx, cx, cy, 44, 76, 24, true);
  const g = ctx.createRadialGradient(cx - 10, cy - 12, 4, cx, cy, 44);
  g.addColorStop(0, "#fff1c4");
  g.addColorStop(0.6, GOLD);
  g.addColorStop(1, GOLD_LO);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(30,20,10,0.55)";
  ctx.lineWidth = 1;
  for (const r of [34, 26]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawSuit(ctx, suit, cx, cy, 34, { color: isRed(suit) ? "#b8321c" : "#1a1f45" });
  crestLabel(ctx, "ROI · SOL", 228);
}

/** Queen: the crescent moon. */
function queen(ctx: CanvasRenderingContext2D, suit: SuitLetter) {
  const cx = CARD_W / 2 + 6, cy = 130;
  ctx.save();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 56, 0, Math.PI * 2);
  ctx.arc(cx + 26, cy - 14, 50, 0, Math.PI * 2, true);
  ctx.clip("evenodd");
  const g = ctx.createLinearGradient(cx - 56, cy, cx + 20, cy);
  g.addColorStop(0, "#fff3d0");
  g.addColorStop(1, GOLD);
  ctx.fillStyle = g;
  ctx.fillRect(cx - 60, cy - 60, 120, 120);
  hatchCircle(ctx, cx, cy, 56, "rgba(60,40,10,0.45)");
  ctx.restore();
  ctx.strokeStyle = GOLD_HI;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(cx, cy, 56, Math.PI * 0.35, Math.PI * 1.75);
  ctx.stroke();
  ctx.restore();
  // The suit sits in the moon's embrace.
  drawSuit(ctx, suit, cx + 16, cy - 4, 40, { engraved: true });
  sparkle(ctx, cx + 46, cy - 52, 7);
  sparkle(ctx, cx + 54, cy + 30, 4);
  sparkle(ctx, cx - 64, cy - 46, 3.5);
  crestLabel(ctx, "REINE · LUNA", 228);
}

/** Jack: a comet. */
function jack(ctx: CanvasRenderingContext2D, suit: SuitLetter) {
  const hx = 128, hy = 102;
  ctx.save();
  // Tail: tapered streaks sweeping to the lower left.
  for (let i = 0; i < 9; i++) {
    const spread = (i - 4) * 5;
    const g = ctx.createLinearGradient(hx, hy, 40, 216);
    g.addColorStop(0, `rgba(243,220,160,${0.75 - Math.abs(i - 4) * 0.12})`);
    g.addColorStop(1, "rgba(243,220,160,0)");
    ctx.strokeStyle = g;
    ctx.lineWidth = i === 4 ? 3 : 1.2;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.quadraticCurveTo(hx - 40 + spread, hy + 50, 38 + spread * 1.6, 220 - spread);
    ctx.stroke();
  }
  ctx.restore();
  const halo = ctx.createRadialGradient(hx, hy, 4, hx, hy, 46);
  halo.addColorStop(0, "rgba(255,240,200,0.9)");
  halo.addColorStop(0.35, "rgba(243,220,160,0.35)");
  halo.addColorStop(1, "rgba(243,220,160,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(hx, hy, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#0e1640";
  ctx.beginPath();
  ctx.arc(hx, hy, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = GOLD_HI;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  drawSuit(ctx, suit, hx, hy, 30, { engraved: true });
  sparkle(ctx, 62, 74, 5);
  sparkle(ctx, 150, 180, 3.5);
  crestLabel(ctx, "VALET · COMETA", 236);
}

function crestLabel(ctx: CanvasRenderingContext2D, text: string, y: number) {
  ctx.save();
  ctx.fillStyle = GOLD;
  ctx.font = `500 8.5px ${MONO}`;
  ctx.textAlign = "center";
  (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "2px";
  ctx.fillText(text, CARD_W / 2, y);
  ctx.strokeStyle = "rgba(216,180,106,0.5)";
  ctx.lineWidth = 0.7;
  const w = ctx.measureText(text).width / 2 + 10;
  ctx.beginPath();
  ctx.moveTo(CARD_W / 2 - w - 20, y - 3);
  ctx.lineTo(CARD_W / 2 - w, y - 3);
  ctx.moveTo(CARD_W / 2 + w, y - 3);
  ctx.lineTo(CARD_W / 2 + w + 20, y - 3);
  ctx.stroke();
  ctx.restore();
}

export function drawFace(card: Card): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas();
  const rank = rankOf(card);
  const suit = suitOf(card);
  frame(ctx, seedOf(card));
  if (rank === "A") ace(ctx, suit);
  else if (rank === "K") king(ctx, suit);
  else if (rank === "Q") queen(ctx, suit);
  else if (rank === "J") jack(ctx, suit);
  else pips(ctx, rank, suit);
  cornerIndex(ctx, rank, suit);
  return canvas;
}

/** The back: a gold star chart on deep navy. */
export function drawBack(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas();
  const g = ctx.createRadialGradient(CARD_W / 2, CARD_H / 2, 8, CARD_W / 2, CARD_H / 2, CARD_H * 0.65);
  g.addColorStop(0, "#1b2866");
  g.addColorStop(1, "#070c26");
  ctx.beginPath();
  ctx.roundRect(1, 1, CARD_W - 2, CARD_H - 2, 14);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(0,0,0,0.6)";
  ctx.stroke();

  const cx = CARD_W / 2, cy = CARD_H / 2;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(12, 12, CARD_W - 24, CARD_H - 24, 6);
  ctx.clip();
  const r = rng(77);
  for (let i = 0; i < 140; i++) {
    ctx.fillStyle = `rgba(243,220,160,${0.1 + r() * 0.45})`;
    const s = r() < 0.9 ? 1 : 1.8;
    ctx.fillRect(12 + r() * (CARD_W - 24), 12 + r() * (CARD_H - 24), s, s);
  }
  // Meridians and parallels.
  ctx.strokeStyle = "rgba(216,180,106,0.22)";
  ctx.lineWidth = 0.7;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 200, cy + Math.sin(a) * 200);
    ctx.lineTo(cx - Math.cos(a) * 200, cy - Math.sin(a) * 200);
    ctx.stroke();
  }
  for (const rr of [30, 52, 74, 96, 118]) {
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Zodiac ring with ticks.
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.4;
  for (const rr of [62, 74]) {
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const len = i % 6 === 0 ? 12 : 5;
    ctx.lineWidth = i % 6 === 0 ? 1.2 : 0.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 62, cy + Math.sin(a) * 62);
    ctx.lineTo(cx + Math.cos(a) * (62 + len), cy + Math.sin(a) * (62 + len));
    ctx.stroke();
  }
  // A little constellation inside.
  const stars: [number, number][] = [[-30, -18], [-8, -34], [16, -20], [28, 6], [6, 26], [-22, 16]];
  ctx.strokeStyle = "rgba(243,220,160,0.6)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  stars.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(cx + x, cy + y) : ctx.lineTo(cx + x, cy + y)));
  ctx.closePath();
  ctx.stroke();
  stars.forEach(([x, y], i) => sparkle(ctx, cx + x, cy + y, i % 2 ? 3 : 4.5));
  sparkle(ctx, cx, cy, 9);

  // Frame.
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(8, 8, CARD_W - 16, CARD_H - 16, 9);
  ctx.stroke();
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.roundRect(12, 12, CARD_W - 24, CARD_H - 24, 6);
  ctx.stroke();
  for (const [x, y] of [[8, 8], [CARD_W - 8, 8], [8, CARD_H - 8], [CARD_W - 8, CARD_H - 8]]) {
    ctx.fillStyle = "#070c26";
    ctx.beginPath();
    ctx.arc(x, y, 5.5, 0, Math.PI * 2);
    ctx.fill();
    sparkle(ctx, x, y, 5.5);
  }
  return canvas;
}

export interface CardTextures {
  face: Map<Card, Texture>;
  back: Texture;
}

let cached: CardTextures | null = null;

/** Draws all 33 textures. Call after the fonts have loaded. */
export function cardTextures(): CardTextures {
  if (cached) return cached;
  const face = new Map<Card, Texture>();
  for (const s of SUITS) {
    for (const r of ["7", "8", "9", "10", "J", "Q", "K", "A"]) {
      const card = `${r}${s}`;
      face.set(card, toTexture(drawFace(card)));
    }
  }
  cached = { face, back: toTexture(drawBack()) };
  return cached;
}
