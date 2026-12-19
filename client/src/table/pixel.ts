// The pixel toolkit shared by the cards and the table: the palette, bitmap
// glyphs, and helpers that turn Canvas 2D drawings into crisp pixel textures.
import { CanvasSource, Texture } from "pixi.js";

/** "Night arcade" palette: near-black night, neon accents, cheap-paper cards. */
export const P = {
  night: "#0d0b1e",
  ink: "#15102e",
  sky: "#231c5a",
  skyDeep: "#17123f",
  paper: "#f3ead6",
  paperShade: "#d6c6a4",
  paperSpeck: "#e5d7b9",
  gold: "#ffc23d",
  goldDeep: "#d9821f",
  goldPale: "#ffe9a8",
  crimson: "#e8364f",
  amber: "#f07d14",
  indigo: "#2c2470",
  teal: "#11806f",
  cyan: "#4fe0ff",
  moon: "#fff1c2",
  moonShade: "#d9be7c",
  magenta: "#c84bff",
  mint: "#5dffb0",
  white: "#ffffff",
} as const;

export const hex = (c: string) => parseInt(c.slice(1), 16);

/** A 1-bit bitmap: rows of "X" (ink) and "." (empty). */
export type Bitmap = string[];

export function flipV(b: Bitmap): Bitmap {
  return [...b].reverse();
}

/** A tiny deterministic RNG, so every card looks the same on every load. */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

/** Draws pixel by pixel on a small canvas. */
export class Pix {
  readonly ctx: CanvasRenderingContext2D;
  constructor(readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
    this.ctx.imageSmoothingEnabled = false;
  }
  static make(w: number, h: number): Pix {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return new Pix(c);
  }
  get w() {
    return this.canvas.width;
  }
  get h() {
    return this.canvas.height;
  }
  px(x: number, y: number, color: string) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
  rect(x: number, y: number, w: number, h: number, color: string) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  /** Stamps a bitmap at (x, y), each bit `scale` pixels square. */
  bitmap(b: Bitmap, x: number, y: number, color: string, scale = 1) {
    this.ctx.fillStyle = color;
    b.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (row[i] === "X") this.ctx.fillRect(x + i * scale, y + j * scale, scale, scale);
    });
  }
  /** A bitmap with a 1-pixel outline around it. */
  outlined(b: Bitmap, x: number, y: number, color: string, outline: string, scale = 1) {
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) this.bitmap(b, x + dx, y + dy, outline, scale);
    this.bitmap(b, x, y, color, scale);
  }
  disc(cx: number, cy: number, r: number, color: (dx: number, dy: number) => string | null) {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) {
          const c = color(dx, dy);
          if (c) this.px(x, y, c);
        }
      }
    }
  }
  /** An ellipse outline; `half` limits it to the back (-1) or front (+1) half. */
  ring(cx: number, cy: number, rx: number, ry: number, color: string, half = 0) {
    const steps = Math.ceil((rx + ry) * 4);
    const seen = new Set<string>();
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const y = Math.sin(a) * ry;
      if (half < 0 && y > 0) continue;
      if (half > 0 && y <= 0) continue;
      const px = Math.round(cx + Math.cos(a) * rx), py = Math.round(cy + y);
      const k = `${px},${py}`;
      if (seen.has(k)) continue;
      seen.add(k);
      this.px(px, py, color);
    }
  }
  /** A filled ellipse; `color` may return null to leave a pixel alone. */
  ellipse(cx: number, cy: number, rx: number, ry: number, color: string | ((dx: number, dy: number) => string | null)) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) > 1) continue;
        const c = typeof color === "string" ? color : color(dx, dy);
        if (c) this.px(x, y, c);
      }
    }
  }
  /** A filled polygon, tested at pixel centres so nothing is antialiased. */
  poly(pts: [number, number][], color: string | ((x: number, y: number) => string | null)) {
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
    for (let y = Math.floor(Math.min(...ys)); y < Math.ceil(Math.max(...ys)); y++) {
      for (let x = Math.floor(Math.min(...xs)); x < Math.ceil(Math.max(...xs)); x++) {
        const px = x + 0.5, py = y + 0.5;
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i], [xj, yj] = pts[j];
          if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
        }
        if (!inside) continue;
        const c = typeof color === "string" ? color : color(x, y);
        if (c) this.px(x, y, c);
      }
    }
  }
  /** Rings everything drawn so far with a 1-pixel outline, the pixel-art way. */
  outline(color: string) {
    const { w, h } = this;
    const d = this.ctx.getImageData(0, 0, w, h).data;
    const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 0;
    this.ctx.fillStyle = color;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) this.ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  line(x0: number, y0: number, x1: number, y1: number, color: string) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) this.px(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, color);
  }
}

/** A texture shown at `w × h` units from a canvas of any (smaller) size, with hard pixels. */
export function pixelTextureFrom(canvas: HTMLCanvasElement, w: number): Texture {
  // Pixi divides the canvas's size by the resolution and multiplies it back. If
  // that misses the whole number by a hair it resizes the canvas, which wipes
  // it: so take the nearest resolution that comes back exactly.
  let resolution = canvas.width / w;
  for (let i = 1; i < 64 && [canvas.width, canvas.height].some((n) => (n / resolution) * resolution !== n); i++) {
    resolution = (canvas.width / w) * (1 + (i % 2 ? i : -i) * Number.EPSILON);
  }
  const source = new CanvasSource({ resource: canvas, resolution, scaleMode: "nearest" });
  return new Texture({ source });
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/**
 * Draws with ordinary Canvas 2D at 1/k scale, then makes every pixel either
 * opaque or clear with ordered dithering, so soft glows become pixel patterns
 * and thin lines become chunky. Shown at `w × h` units.
 */
export function pixelate(w: number, h: number, k: number, draw: (ctx: CanvasRenderingContext2D) => void, floor = 0.15): Texture {
  const pw = Math.ceil(w / k), ph = Math.ceil(h / k);
  const canvas = document.createElement("canvas");
  canvas.width = pw;
  canvas.height = ph;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(1 / k, 1 / k);
  draw(ctx);
  const img = ctx.getImageData(0, 0, pw, ph);
  const d = img.data;
  for (let y = 0; y < ph; y++) {
    for (let x = 0; x < pw; x++) {
      const i = (y * pw + x) * 4;
      const a = d[i + 3] / 255;
      if (a === 0) continue;
      const t = (BAYER4[(y % 4) * 4 + (x % 4)] + 0.5) / 16;
      const on = a > floor && a >= t * 0.9;
      d[i + 3] = on ? 255 : 0;
    }
  }
  ctx.putImageData(img, 0, 0);
  return pixelTextureFrom(canvas, w);
}

// ---------- glyphs ----------

export const SUIT_BIG: Record<string, Bitmap> = {
  H: [".XX.XX.", "XXXXXXX", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."],
  D: ["...X...", "..XXX..", ".XXXXX.", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."],
  S: ["...X...", "..XXX..", ".XXXXX.", "XXXXXXX", "XXXXXXX", ".XX.XX.", "...X...", "..XXX.."],
  C: ["..XXX..", "..XXX..", "XX.X.XX", "XXXXXXX", "XX.X.XX", "...X...", "..XXX.."],
};

/** The pips of the number cards: bigger, rounder suits. */
export const PIP: Record<string, Bitmap> = {
  H: [
    ".XXX...XXX.",
    "XXXXX.XXXXX",
    "XXXXXXXXXXX",
    "XXXXXXXXXXX",
    "XXXXXXXXXXX",
    ".XXXXXXXXX.",
    "..XXXXXXX..",
    "...XXXXX...",
    "....XXX....",
    ".....X.....",
  ],
  D: [
    ".....X.....",
    "....XXX....",
    "...XXXXX...",
    "..XXXXXXX..",
    ".XXXXXXXXX.",
    "XXXXXXXXXXX",
    ".XXXXXXXXX.",
    "..XXXXXXX..",
    "...XXXXX...",
    "....XXX....",
    ".....X.....",
  ],
  S: [
    ".....X.....",
    "....XXX....",
    "...XXXXX...",
    "..XXXXXXX..",
    ".XXXXXXXXX.",
    "XXXXXXXXXXX",
    "XXXXXXXXXXX",
    "XXXXXXXXXXX",
    ".XXX.X.XXX.",
    ".....X.....",
    "....XXX....",
    "...XXXXX...",
  ],
  C: [
    "....XXX....",
    "...XXXXX...",
    "...XXXXX...",
    "...XXXXX...",
    ".XXX.X.XXX.",
    "XXXXXXXXXXX",
    "XXXXXXXXXXX",
    "XXXXXXXXXXX",
    ".XXX.X.XXX.",
    ".....X.....",
    "....XXX....",
    "...XXXXX...",
  ],
};

export const SUIT_SMALL: Record<string, Bitmap> = {
  H: ["XX.XX", "XXXXX", "XXXXX", ".XXX.", "..X.."],
  D: ["..X..", ".XXX.", "XXXXX", ".XXX.", "..X.."],
  S: ["..X..", ".XXX.", "XXXXX", "..X..", ".XXX."],
  C: [".XXX.", ".XXX.", "XXXXX", "..X..", ".XXX."],
};

export const RANK: Record<string, Bitmap> = {
  A: [".XXX.", "X...X", "X...X", "XXXXX", "X...X", "X...X", "X...X"],
  K: ["X...X", "X..X.", "X.X..", "XX...", "X.X..", "X..X.", "X...X"],
  Q: [".XXX.", "X...X", "X...X", "X...X", "X.X.X", "X..X.", ".XX.X"],
  J: ["..XXX", "...X.", "...X.", "...X.", "...X.", "X..X.", ".XX.."],
  "1": [".X.", "XX.", ".X.", ".X.", ".X.", ".X.", "XXX"],
  "0": [".XXX.", "X...X", "X..XX", "X.X.X", "XX..X", "X...X", ".XXX."],
  "9": [".XXX.", "X...X", "X...X", ".XXXX", "....X", "...X.", ".XX.."],
  "8": [".XXX.", "X...X", "X...X", ".XXX.", "X...X", "X...X", ".XXX."],
  "7": ["XXXXX", "....X", "...X.", "..X..", ".X...", ".X...", ".X..."],
};

/** A four-pointed sparkle. */
export const SPARK_5: Bitmap = ["..X..", "..X..", "XXXXX", "..X..", "..X.."];
export const SPARK_3: Bitmap = [".X.", "XXX", ".X."];
export const CROWN: Bitmap = ["X...X...X", "XX.XXX.XX", "XXXXXXXXX", "XXXXXXXXX"];
