// Each game is a place in the night sky. This file says what belongs to it: the
// colour of the light that opens it, how the astrolabe is engraved, and what
// drifts through the air. The sky itself is painted in scenes.ts, the music is
// in audio/music.ts, and the colours of the interface are the `tone` rules in
// styles.css.
import { Texture } from "pixi.js";
import type { Contract } from "../engine/protocol";
import type { AirKind } from "./weather";
import { P, pixelate } from "./pixel";

type Ctx = CanvasRenderingContext2D;

export interface Theme {
  /** The bright edge of the iris that opens this sky. */
  edge: string;
  /** Colours of the pixel dust when a card lands. */
  dust: [string, string];
  /** Pixi twinkles and shooting stars show through (only where there is open sky). */
  open: boolean;
  air: AirKind[];
  dial: Dial;
}

interface Dial {
  /** The disc, its rim and its ticks. */
  fill: string;
  rim: string;
  tick: string;
  /** The faint engraving under the turning part. */
  etch: string;
  /** The turning part, and how strongly it shows. */
  draw(ctx: Ctx, r: number): void;
  alpha: number;
  /** How it turns: radians a second, or jumps once a second like a clock hand. */
  spin: number | "ticks";
}

/** The astrolabe's radius in design units. */
export const DIAL_R = 182;
const TAU = Math.PI * 2;

const circle = (ctx: Ctx, x: number, y: number, r: number, fill = false) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  if (fill) ctx.fill();
  else ctx.stroke();
};
const path = (ctx: Ctx, pts: [number, number][], close = true, fill = false) => {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (close) ctx.closePath();
  if (fill) ctx.fill();
  else ctx.stroke();
};
const polar = (a: number, r: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r];
/** Draws the same thing n times around the middle. */
const around = (ctx: Ctx, n: number, draw: (i: number) => void) => {
  for (let i = 0; i < n; i++) {
    ctx.save();
    ctx.rotate((i / n) * TAU);
    draw(i);
    ctx.restore();
  }
};

/** The observatory's own dial, before a game is chosen. */
const CALM: Dial = {
  fill: "rgba(9,6,30,0.82)",
  rim: "#8a6531",
  tick: "#6a4c28",
  etch: "rgba(143,136,201,0.3)",
  alpha: 0.3,
  spin: 0.12,
  draw(ctx) {
    ctx.strokeStyle = P.cyan;
    ctx.lineWidth = 3;
    circle(ctx, 0, -34, 110);
    ctx.strokeStyle = "rgba(79,224,255,0.6)";
    circle(ctx, 0, 0, 60);
    const pointers: [number, number][] = [[0.3, 128], [1.4, 150], [2.2, 118], [3.3, 146], [4.1, 132], [5.2, 152], [5.8, 104]];
    ctx.strokeStyle = P.cyan;
    for (const [a, r] of pointers) {
      const [x, y] = polar(a, r);
      ctx.beginPath();
      ctx.moveTo(...polar(a, 62));
      ctx.quadraticCurveTo(...polar(a + 0.2, r * 0.8), x, y);
      ctx.stroke();
      ctx.fillStyle = P.white;
      ctx.fillRect(x - 4, y - 4, 8, 8);
    }
  },
};

/** A brilliant-cut stone seen from above. */
const GEM: Dial = {
  fill: "rgba(24,9,14,0.84)",
  rim: "#b5651d",
  tick: "#7a3f1c",
  etch: "rgba(240,150,60,0.16)",
  alpha: 0.42,
  spin: 0.06,
  draw(ctx) {
    ctx.strokeStyle = "#ffab4a";
    ctx.lineWidth = 3;
    const ring = (r: number, off: number) => Array.from({ length: 8 }, (_, i) => polar((i / 8) * TAU + off, r));
    const girdle = ring(152, 0), star = ring(104, TAU / 16), table = ring(62, 0);
    path(ctx, girdle);
    path(ctx, table);
    for (let i = 0; i < 8; i++) {
      path(ctx, [girdle[i], star[i], girdle[(i + 1) % 8]], false);
      path(ctx, [table[i], star[i], table[(i + 1) % 8]], false);
    }
    ctx.fillStyle = "#ffe2ae";
    for (const [x, y] of star) ctx.fillRect(x - 4, y - 4, 8, 8);
  },
};

/** A king's sun: a crown of twelve points. */
const CROWN: Dial = {
  fill: "rgba(26,4,14,0.84)",
  rim: "#c0862e",
  tick: "#7d2a2c",
  etch: "rgba(232,54,79,0.18)",
  alpha: 0.42,
  spin: 0.05,
  draw(ctx) {
    ctx.strokeStyle = "#ff7a6b";
    ctx.fillStyle = "#ffc46b";
    ctx.lineWidth = 3;
    circle(ctx, 0, 0, 86);
    circle(ctx, 0, 0, 74);
    around(ctx, 12, (i) => {
      const tall = i % 2 ? 122 : 146;
      path(ctx, [[-20, -88], [-9, -104], [0, -tall], [9, -104], [20, -88]], false);
      ctx.fillRect(-4, -tall - 5, 8, 8);
    });
    around(ctx, 6, () => path(ctx, [[0, -68], [9, -52], [0, -36], [-9, -52]]));
  },
};

/** Two loops that never end, and a clover at each turn. */
const EIGHT: Dial = {
  fill: "rgba(3,17,14,0.86)",
  rim: "#4c7a3a",
  tick: "#2f5230",
  etch: "rgba(143,224,74,0.13)",
  alpha: 0.46,
  spin: -0.1,
  draw(ctx) {
    ctx.strokeStyle = "#a5f066";
    ctx.lineWidth = 5;
    circle(ctx, 0, -62, 56);
    circle(ctx, 0, 66, 62);
    ctx.lineWidth = 2;
    circle(ctx, 0, -62, 42);
    circle(ctx, 0, 66, 48);
    ctx.fillStyle = "#d8ffb0";
    for (const [x, y] of [[-112, -70], [112, -70], [-118, 74], [118, 74]] as const) {
      circle(ctx, x, y - 8, 7, true);
      circle(ctx, x - 8, y + 2, 7, true);
      circle(ctx, x + 8, y + 2, 7, true);
      ctx.fillRect(x - 2, y + 2, 4, 15);
    }
  },
};

/** A clock with twelve hours and one hand that ticks. */
const CLOCK: Dial = {
  fill: "rgba(20,9,30,0.84)",
  rim: "#c07a4a",
  tick: "#7a4460",
  etch: "rgba(255,160,110,0.13)",
  alpha: 0.5,
  spin: "ticks",
  draw(ctx) {
    ctx.strokeStyle = "#ffb07a";
    ctx.fillStyle = "#ffd9a8";
    ctx.lineWidth = 3;
    circle(ctx, 0, 0, 120);
    around(ctx, 12, (i) => ctx.fillRect(i % 3 ? -2 : -4, -150, i % 3 ? 4 : 8, i % 3 ? 16 : 24));
    // A little hourglass rides on the hand.
    path(ctx, [[-16, -104], [16, -104], [-16, -64], [16, -64]]);
    ctx.fillRect(-19, -108, 38, 5);
    ctx.fillRect(-19, -65, 38, 5);
    path(ctx, [[-11, -69], [11, -69], [0, -80]], true, true);
    ctx.fillRect(-1.5, -60, 3, 46);
  },
};

/** The moon's eight faces round a rose. */
const MOONS: Dial = {
  fill: "rgba(24,6,36,0.84)",
  rim: "#c9789c",
  tick: "#7d3f78",
  etch: "rgba(255,159,214,0.14)",
  alpha: 0.46,
  spin: 0.07,
  draw(ctx) {
    ctx.strokeStyle = "#ff9fd6";
    ctx.lineWidth = 3;
    circle(ctx, 0, 0, 92);
    around(ctx, 8, (i) => {
      // New, waxing, full, waning.
      const lit = 1 - Math.abs(i - 4) / 4, side = i < 4 ? 1 : -1;
      ctx.translate(0, -126);
      ctx.rotate(-(i / 8) * TAU);
      circle(ctx, 0, 0, 16);
      if (!lit) return;
      ctx.fillStyle = "#ffe6cf";
      ctx.beginPath();
      ctx.arc(0, 0, 14, -Math.PI / 2, Math.PI / 2, side < 0);
      ctx.ellipse(0, 0, 14 * Math.abs(1 - 2 * lit), 14, 0, Math.PI / 2, -Math.PI / 2, lit > 0.5 ? side < 0 : side > 0);
      ctx.fill();
    });
    ctx.beginPath();
    for (let k = 0; k <= 160; k++) {
      const a = (k / 160) * TAU;
      ctx.lineTo(...polar(a, 46 + 26 * Math.cos(a * 6)));
    }
    ctx.stroke();
    circle(ctx, 0, 0, 16);
  },
};

/** The wheel of a vault door: five spokes with knobs. */
const WHEEL: Dial = {
  fill: "rgba(6,14,26,0.88)",
  rim: "#7f9cb4",
  tick: "#46627a",
  etch: "rgba(156,200,238,0.16)",
  alpha: 0.42,
  spin: 0.09,
  draw(ctx) {
    ctx.strokeStyle = ctx.fillStyle = "#9cc8ee";
    ctx.lineWidth = 8;
    circle(ctx, 0, 0, 88);
    ctx.lineWidth = 3;
    circle(ctx, 0, 0, 34);
    around(ctx, 5, () => {
      ctx.fillStyle = "#9cc8ee";
      ctx.fillRect(-5, -138, 10, 106);
      ctx.fillStyle = "#ffd873";
      circle(ctx, 0, -144, 12, true);
    });
    around(ctx, 10, () => ctx.fillRect(-2, -28, 4, 7));
  },
};

/** The dark moon of the eclipse, ringed with gold, with a mark for every rule. */
const MOON: Dial = {
  fill: "rgba(5,2,10,1)",
  rim: "#ffcf6b",
  tick: "#a8632a",
  etch: "rgba(255,170,90,0.1)",
  alpha: 0.5,
  spin: 0.035,
  draw(ctx) {
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#ffd27a";
    circle(ctx, 0, 0, 100);
    // The eight-pointed star of La Grande's own sigil.
    around(ctx, 8, (i) => {
      const tip = i % 2 ? 72 : 94;
      path(ctx, [[-12, -29], [0, -tip], [12, -29]], false);
    });
    // Seven worlds on the ring: one for each rule.
    const worlds = ["#f58f29", "#ed4252", "#80db52", "#faa875", "#f080cc", "#80b3eb", "#5ce6d1"];
    worlds.forEach((color, i) => {
      const [x, y] = polar((i / 7) * TAU - Math.PI / 2, 132);
      ctx.fillStyle = color;
      circle(ctx, x, y, 10, true);
      ctx.strokeStyle = "rgba(255,210,122,0.5)";
      circle(ctx, x, y, 17);
    });
  },
};

const THEMES: Record<Contract, Theme> = {
  diamond_rush: { edge: "#ffb54a", dust: ["#ffd9a0", "#f07d14"], open: false, air: ["glint", "shard"], dial: GEM },
  kill_the_king: { edge: "#ff6a4a", dust: ["#ffc46b", "#e8364f"], open: false, air: ["ember"], dial: CROWN },
  cursed_eight: { edge: "#b4ff6a", dust: ["#d8ffb0", "#5fae3a"], open: false, air: ["wisp", "eyes"], dial: EIGHT },
  last_call: { edge: "#ffcb8a", dust: ["#ffd9a8", "#d9825a"], open: false, air: ["sand"], dial: CLOCK },
  ladies_night: { edge: "#ffb3df", dust: ["#ffe6cf", "#e56aa8"], open: false, air: ["petal"], dial: MOONS },
  greedy_hands: { edge: "#ffe08a", dust: ["#ffe08a", "#9cc8ee"], open: false, air: ["coin", "glint"], dial: WHEEL },
  la_grande: { edge: "#fff3cf", dust: ["#fff3cf", "#ff8a3a"], open: true, air: ["spark", "meteor"], dial: MOON },
  jacks_ladder: { edge: "#a8fff0", dust: ["#d8fff6", "#4fe0c8"], open: true, air: ["mote"], dial: { ...CALM, rim: "#4a8f98", tick: "#2f6470", etch: "rgba(127,240,224,0.2)" } },
};

const NONE: Theme = { edge: "#9b8cff", dust: [P.goldPale, P.cyan], open: true, air: [], dial: CALM };

export const themeOf = (game: Contract | null): Theme => (game ? THEMES[game] : NONE);

const dials = new Map<Dial, { base: Texture; turning: Texture }>();

/** The two layers of a dial, drawn the first time they are needed. */
export function dialTextures(dial: Dial): { base: Texture; turning: Texture } {
  let made = dials.get(dial);
  if (made) return made;
  const R = DIAL_R, whole = Math.PI / 180;
  const base = pixelate(R * 2 + 20, R * 2 + 20, 3, (ctx) => {
    ctx.translate(R + 10, R + 10);
    ctx.fillStyle = dial.fill;
    circle(ctx, 0, 0, R, true);
    ctx.strokeStyle = dial.rim;
    ctx.lineWidth = 4;
    circle(ctx, 0, 0, R - 2);
    ctx.lineWidth = 3;
    circle(ctx, 0, 0, R - 24);
    ctx.strokeStyle = dial.tick;
    for (let i = 0; i < 360; i += 6) {
      const long = i % 30 === 0;
      ctx.lineWidth = long ? 3 : 2;
      path(ctx, [polar(i * whole, R - 24), polar(i * whole, R - 24 + (long ? 14 : 7))], false);
    }
    ctx.strokeStyle = dial.etch;
    ctx.lineWidth = 3;
    for (let k = 1; k <= 5; k++) circle(ctx, 0, 18 + k * 6, 28 * k);
    path(ctx, [[-(R - 24), 0], [R - 24, 0]], false);
    path(ctx, [[0, -(R - 24)], [0, R - 24]], false);
  }, 0.3);
  const turning = pixelate(R * 2, R * 2, 3, (ctx) => {
    ctx.translate(R, R);
    dial.draw(ctx, R);
  });
  dials.set(dial, (made = { base, turning }));
  return made;
}
