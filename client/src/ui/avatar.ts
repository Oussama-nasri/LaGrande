// The player's own face, built in layers: the parts that stay put (see
// avatarArt.ts), then a gesture on top (brows, eyes, mouth). Every gesture is
// drawn from the parts the player chose, so any mix of parts makes every face.
//
// A face travels as a short code (see `encode`), also between friends' browsers.
import { BACKS, BEARDS, CLOTHES, CLOTHS, HAIR, HAIRS, HATS, HAT_INK, IRISES, MARKS, NOSES, SHAPES, SKINS, type Art } from "./avatarArt";
import type { Mood } from "./faces";

const SIZE = 20;

type Grid = (string | null)[][];
/** Which way the eyes look. */
export type Gaze = -1 | 0 | 1;

const INK = "#15102e", WHITE = "#fffaf0", RED = "#e8364f", PINK = "#ff8fa8", GOLD = "#ffc23d", CYAN = "#7fe9ff";

// ---------- colours ----------

const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** `a` with a share of `b` in it. */
function mix(a: string, b: string, share: number): string {
  const x = rgb(a), y = rgb(b);
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * share).toString(16).padStart(2, "0")).join("");
}
function luminance(c: string): number {
  const [r, g, b] = rgb(c).map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
/**
 * Darkens `c` until it shows on `on`, or lightens it towards `light` when `on`
 * is too dark for that: a gesture nobody can see is no gesture.
 */
function readable(c: string, on: string, ratio: number, light = "#ffb3a8"): string {
  const to = contrast("#0c0618", on) >= ratio ? "#0c0618" : light;
  for (let i = 0; i < 14 && contrast(c, on) < ratio; i++) c = mix(c, to, 0.18);
  return c;
}

// ---------- a look, and its code ----------

export type Part =
  | "skin" | "shape" | "hair" | "hairColor" | "brows" | "eyes" | "iris" | "nose" | "mouth" | "beard"
  | "marks" | "glasses" | "hat" | "hatColor" | "ears" | "clothes" | "cloth" | "back" | "temper";
/** Which choice was made for each part. */
export type Look = Record<Part, number>;

/** How somebody reacts; the index is the `temper` of a look. */
export const TEMPER_IDS = ["sunny", "cool", "drama", "fierce", "shy", "cheeky"] as const;
export type TemperId = (typeof TEMPER_IDS)[number];

/** Every part and its number of choices, in the order of the code. Add new choices and new parts at the end only. */
export const PARTS: [Part, number][] = [
  ["skin", SKINS.length], ["shape", SHAPES.length], ["hair", HAIR.length], ["hairColor", HAIRS.length], ["brows", 5],
  ["eyes", 6], ["iris", IRISES.length], ["nose", NOSES.length], ["mouth", 7], ["beard", BEARDS.length],
  ["marks", MARKS.length], ["glasses", 8], ["hat", HATS.length], ["hatColor", CLOTHS.length], ["ears", 4],
  ["clothes", CLOTHES.length], ["cloth", CLOTHS.length], ["back", BACKS.length], ["temper", TEMPER_IDS.length],
];
export const countOf = (part: Part) => PARTS.find(([id]) => id === part)![1];

/** A look as text: a version, then one character for each part. */
export const encode = (look: Look): string => "2" + PARTS.map(([id]) => look[id].toString(36)).join("");

/** Version 1 had four more hats, all much alike: their place in today's list. */
const OLD_HATS = [0, 1, 1, 1, 1, 2, 3, 4, 5, 0, 6, 7, 8];

/** Reads a code, from this browser or a friend's: anything unknown becomes the first choice. */
export function decode(code: string | null | undefined): Look | null {
  if (typeof code !== "string" || !/^[12][0-9a-z]{1,39}$/.test(code)) return null;
  const look = {} as Look;
  PARTS.forEach(([id, count], i) => {
    const n = parseInt(code[i + 1] ?? "0", 36);
    look[id] = n < count ? n : 0;
  });
  if (code[0] === "1") look.hat = OLD_HATS[parseInt(code[1 + PARTS.findIndex(([id]) => id === "hat")] ?? "0", 36)] ?? 0;
  return look;
}

/** Some hats come in any colour; a banana peel is yellow. */
export const hatTakesColor = (i: number) => !!HATS[i]?.art.rows.some((r) => /[Ccx]/.test(r));

export function randomLook(): Look {
  const n = (count: number) => Math.floor(Math.random() * count);
  const look = Object.fromEntries(PARTS.map(([id, count]) => [id, n(count)])) as Look;
  // Few people wear everything at once, and most hair has a natural colour.
  const maybe = (id: Part, chance: number) => {
    look[id] = Math.random() < chance ? 1 + n(countOf(id) - 1) : 0;
  };
  maybe("beard", 0.3);
  maybe("marks", 0.45);
  maybe("glasses", 0.35);
  maybe("hat", 0.35);
  maybe("ears", 0.3);
  if (Math.random() < 0.7) look.hairColor = n(7);
  return look;
}

// ---------- gestures ----------

type Brow = "flat" | "up" | "one" | "down" | "worry";
type Eyes = "open" | "look" | "wide" | "smile" | "closed" | "squeeze" | "half" | "glare" | "wink" | "star";
type Mouth = "line" | "smile" | "grin" | "frown" | "wail" | "o" | "smirk" | "teeth" | "wobble" | "pout" | "tongue" | "side" | "roar";
type Extra = "blush" | "tear" | "sweat" | "steam" | "vein" | "sparkle";
interface Gesture { brow: Brow; eyes: Eyes; mouth: Mouth; extra?: Extra }

const g = (brow: Brow, eyes: Eyes, mouth: Mouth, extra?: Extra): Gesture => ({ brow, eyes, mouth, extra });

/** The same six moods, felt six ways. */
const GESTURES: Record<TemperId, Record<Mood, Gesture>> = {
  sunny: { calm: g("flat", "open", "smile"), think: g("up", "look", "side"), happy: g("up", "smile", "grin", "blush"), hurt: g("worry", "wide", "wobble"), smug: g("one", "wink", "smirk", "sparkle"), mad: g("down", "glare", "frown") },
  cool: { calm: g("flat", "half", "line"), think: g("one", "look", "line"), happy: g("up", "smile", "smirk"), hurt: g("flat", "closed", "line", "sweat"), smug: g("one", "half", "smirk", "sparkle"), mad: g("down", "half", "frown") },
  drama: { calm: g("up", "open", "smile"), think: g("one", "look", "o"), happy: g("up", "star", "grin"), hurt: g("worry", "squeeze", "wail", "tear"), smug: g("up", "closed", "grin", "sparkle"), mad: g("down", "glare", "roar", "steam") },
  fierce: { calm: g("down", "half", "line"), think: g("one", "look", "side"), happy: g("down", "smile", "roar"), hurt: g("down", "squeeze", "teeth"), smug: g("one", "glare", "smirk", "sparkle"), mad: g("down", "glare", "teeth", "vein") },
  shy: { calm: g("worry", "open", "smile", "blush"), think: g("worry", "look", "o"), happy: g("up", "smile", "grin", "blush"), hurt: g("worry", "wide", "wobble", "tear"), smug: g("flat", "closed", "smirk", "blush"), mad: g("worry", "glare", "pout", "blush") },
  cheeky: { calm: g("flat", "open", "smirk"), think: g("one", "look", "tongue"), happy: g("up", "smile", "tongue"), hurt: g("worry", "squeeze", "teeth", "sweat"), smug: g("one", "wink", "grin"), mad: g("down", "glare", "pout") },
};

const mirror = (x: number) => SIZE - 1 - x;

class Sheet {
  grid: Grid = Array.from({ length: SIZE }, () => new Array(SIZE).fill(null));
  /** Rows everything moves down, to make room over the head. */
  drop = 0;
  px(x: number, y: number, c: string) {
    y += this.drop;
    if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) this.grid[y][x] = c;
  }
  /** A run of pixels, each letter a colour; a letter without one draws nothing. */
  row(x: number, y: number, letters: string, ink: Record<string, string>) {
    [...letters].forEach((l, i) => ink[l] && this.px(x + i, y, ink[l]));
  }
  stamp(a: Art, ink: Record<string, string>) {
    a.rows.forEach((r, i) => this.row(0, a.top + i, r.length === 10 ? r + [...r].reverse().join("") : r, ink));
  }
  /** Both sides at once, given the left one. */
  both(x: number, y: number, c: string) {
    this.px(x, y, c);
    this.px(mirror(x), y, c);
  }
}

/** Everything that stays put, under the gesture. */
function drawHead(sheet: Sheet, look: Look, skin: string, shade: string, blink: boolean) {
  const hair = HAIRS[look.hairColor], cloth = CLOTHS[look.cloth], felt = CLOTHS[look.hatColor];
  const hat = HATS[look.hat];
  const covered = hat?.hair === "none";
  const base = { S: skin, s: shade, l: mix(skin, "#ffffff", 0.3), k: INK, w: WHITE, r: RED, g: GOLD };
  const hairInk = { ...base, H: hair, h: mix(hair, "#ffffff", 0.28), d: mix(hair, "#0c0618", 0.35), z: mix(hair, skin, 0.35) };

  // Hair, without what a hat covers. The part behind the head goes first.
  let cut = HAIR[look.hair];
  if (cut && hat) {
    const { top, rows } = cut;
    const from = hat.hair === "all" ? 0 : hat.hair === "none" ? SIZE : hat.hair;
    cut = { top, rows: rows.map((r, i) => (top + i < from ? "" : r)) };
  }
  if (cut) sheet.stamp(cut, { B: mix(hair, "#0c0618", 0.5) });

  const shape = SHAPES[look.shape];
  const side = shape[5][0];
  if (!covered) for (const y of [9, 10, 11]) sheet.both(side - 1, y, y === 10 ? shade : skin);
  // The neck, with the chin's shadow on it.
  for (let x = 8; x <= 11; x++) for (const y of [17, 18, 19]) sheet.px(x, y, y === 17 ? shade : skin);
  sheet.stamp(CLOTHES[look.clothes], { ...base, V: cloth, v: mix(cloth, "#0c0618", 0.35), u: mix(cloth, "#ffffff", 0.3) });
  shape.forEach(([from, to], i) => {
    for (let x = from; x <= to; x++) sheet.px(x, 4 + i, skin);
  });
  for (const i of [11, 12]) sheet.both(shape[i][0], 4 + i, shade);

  const mark = MARKS[look.marks];
  if (mark) sheet.stamp(mark, { ...base, p: mix(skin, PINK, 0.65), f: mix(skin, "#8a3412", 0.45), e: mix(skin, INK, 0.75), n: mix(skin, "#fff0ea", 0.6), t: "#e5b98a", c: "#35d6f5" });
  sheet.stamp(NOSES[look.nose], base);
  const beard = BEARDS[look.beard];
  if (beard) sheet.stamp(beard, { ...hairInk, q: mix(skin, mix(hair, "#1a1020", 0.3), 0.38) });

  if (cut) sheet.stamp(cut, hairInk);
  if (look.ears && !covered) {
    const e = side - 1;
    if (look.ears === 1) sheet.both(e, 11, GOLD);
    if (look.ears === 2) [[e, 12], [e - 1, 13], [e + 1, 13], [e, 14]].forEach(([x, y]) => sheet.both(x, y, GOLD));
    // A hearing aid, in a colour to be proud of.
    if (look.ears === 3) [[e, 8], [e - 1, 9], [e - 1, 10]].forEach(([x, y]) => sheet.both(x, y, "#35d6f5"));
  }
  const { drop } = sheet;
  sheet.drop = 0;
  if (hat) {
    const rows = hat.art.rows.map((r, i) => (blink && hat.blink?.[i]) || r);
    sheet.stamp({ top: hat.art.top, rows }, { ...base, ...HAT_INK, C: felt, c: mix(felt, "#ffffff", 0.32), x: mix(felt, "#0c0618", 0.35) });
  }

  // One outline around it all, as the rivals have.
  const solid = sheet.grid.map((r) => r.map((c) => c !== null));
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (!solid[y][x] && (solid[y - 1]?.[x] || solid[y + 1]?.[x] || solid[y][x - 1] || solid[y][x + 1])) sheet.px(x, y, INK);
    }
  }
  sheet.drop = drop;
}

/** Each brow from its outer end to the inner one, four pixels. */
const BROWS: Record<Brow, number[]> = { flat: [7, 7, 7, 7], up: [6, 6, 6, 6], one: [7, 7, 7, 7], down: [6, 7, 7, 8], worry: [7, 6, 6, 5] };

function drawBrows(sheet: Sheet, look: Look, brow: Brow, color: string) {
  const [thin, bushy, arched, joined] = [1, 2, 3, 4].map((s) => look.brows === s);
  const line = (rows: number[], flip: boolean) =>
    rows.forEach((y, i) => {
      if (thin && (i === 0 || i === 3)) return;
      const x = flip ? mirror(5 + i) : 5 + i;
      sheet.px(x, arched && i === 0 && brow !== "down" ? y + 1 : y, color);
      if (bushy) sheet.px(x, y - 1, color);
    });
  line(BROWS[brow], false);
  line(BROWS[brow === "one" ? "up" : brow], true);
  if (joined) for (const x of [9, 10]) sheet.px(x, BROWS[brow][3], color);
}

/** One eye, two pixels wide from column `x`. `out`: the side its outer corner is on. */
function drawEye(sheet: Sheet, look: Look, eyes: Eyes, x: number, out: -1 | 1, gaze: Gaze, dy: number, iris: string, lid: string) {
  const put = (dx: number, y: number, c: string) => sheet.px(x + dx, y + dy, c);
  const ink = (...at: [number, number][]) => at.forEach(([dx, y]) => put(dx, y, INK));
  const inner = out === -1 ? 1 : 0, outer = 1 - inner;
  const seen = gaze === -1 ? 0 : 1;
  const ball = (y: number, pupil: boolean, at = seen) => {
    put(0, y, pupil && at === 0 ? iris : WHITE);
    put(1, y, pupil && at === 1 ? iris : WHITE);
  };
  const [big, narrow, dots, lashes, sleepy] = [1, 2, 3, 4, 5].map((s) => look.eyes === s);
  const lash = (y: number) => lashes && ink([outer + out, y]);
  const lidLine = (y: number) => ink([-1, y], [0, y], [1, y], [2, y]);
  switch (eyes) {
    case "smile":
      ink([0, 9], [1, 9], [-1, 10], [2, 10]);
      if (lashes) ink([outer + out, 8]);
      return;
    case "closed":
      ink([-1, 9], [2, 9], [0, 10], [1, 10]);
      if (lashes) ink([outer + out, 11]);
      return;
    case "squeeze":
      return ink([outer + out, 8], [outer, 8], [inner, 9], [outer, 10], [outer + out, 10]);
    case "star":
      for (const [dx, y] of [[0, 8], [1, 8], [-1, 9], [2, 9], [0, 10], [1, 10]]) put(dx, y, GOLD);
      return ball(9, false);
    case "half":
      lidLine(9);
      if (dots) ink([0, 10], [1, 10]);
      else ball(10, true);
      lash(8);
      return;
    case "glare":
      ink([0, 9], [1, 9], [inner - out, 9]);
      if (dots) ink([0, 10], [1, 10]);
      else ball(10, true, inner);
      lash(8);
      return;
    case "wide":
      if (dots) {
        for (const y of [8, 9, 10]) ink([0, y], [1, y]);
        return put(0, 8, WHITE);
      }
      ball(8, false);
      ball(9, true, inner);
      ball(10, false);
      lash(7);
      return;
  }
  // Open, or looking up at a thought.
  const up = eyes === "look";
  if (dots) {
    for (const y of up ? [8, 9] : [9, 10]) ink([0, y], [1, y]);
    return put(seen === 0 ? 1 : 0, up ? 8 : 9, WHITE);
  }
  // A thought opens even the sleepiest eyes.
  const tall = big || up;
  if (tall) ball(8, true);
  if (narrow && !up) lidLine(9);
  else if (sleepy && !up) {
    for (const dx of [0, 1]) put(dx, 9, lid);
    ink([-1, 9], [2, 9]);
  } else ball(9, !(up && big));
  ball(10, !tall || !up);
  lash(tall ? 7 : 8);
}

/** Each mouth as rows from 13 down, columns 6 to 13: m line, w teeth, r inside, t tongue. */
const MOUTHS: Record<Mouth, string[]> = {
  line: ["", "..mmmm.."],
  smile: [".m....m.", "..mmmm.."],
  grin: [".mwwwwm.", "..mrrm.."],
  frown: ["..mmmm..", ".m....m."],
  wail: ["..mmmm..", ".mrrrrm.", ".mrttrm."],
  o: ["...mm...", "..mrrm..", "...mm..."],
  smirk: ["......m.", "..mmmm.."],
  teeth: [".mwmwmw.", ".wmwmwm."],
  wobble: ["..m..m..", ".m.mm.m."],
  pout: ["...mm...", "..m..m.."],
  tongue: [".m....m.", "..mmmm..", "....tt.."],
  side: ["", "....mmm."],
  roar: [".mwwwwm.", ".mrrrrm.", ".mwwwwm."],
};

function drawMouth(sheet: Sheet, look: Look, mouth: Mouth, skin: string) {
  const [painted, full, gap, fangs, braces, gold] = [1, 2, 3, 4, 5, 6].map((s) => look.mouth === s);
  const m = painted ? readable("#e0294f", skin, 1.7) : readable(mix(skin, "#7a1430", 0.7), skin, 2.2);
  const rows = MOUTHS[mouth];
  rows.forEach((r, y) => sheet.row(6, 13 + y, r, { m, w: WHITE, r: "#8c1330", t: "#ff7f95" }));
  const teeth = rows.findIndex((r) => r.includes("w"));
  if (full && teeth < 0) {
    // A fuller lower lip follows the lowest line.
    const y = rows.length - 1, low = mix(skin, "#e0294f", 0.45);
    [...rows[y]].forEach((c, x) => c === "m" && sheet.px(6 + x, 14 + y, low));
  }
  if (fangs) {
    // They show on a closed mouth too.
    const y = teeth >= 0 ? 14 + teeth : 13 + rows.findIndex((r) => r[2] === "m") + 1;
    if (!["o", "pout", "side"].includes(mouth)) for (const x of [8, 11]) sheet.px(x, y, WHITE);
  }
  if (teeth < 0) return;
  if (gap) sheet.px(9, 13 + teeth, INK);
  if (gold) sheet.px(10, 13 + teeth, GOLD);
  if (braces) [...rows[teeth]].forEach((c, x) => c === "w" && x % 2 === 0 && sheet.px(6 + x, 13 + teeth, "#6fb9d8"));
}

/** Dark glasses slide down the nose when the eyes have something to say. */
const PEEK: Eyes[] = ["look", "wide", "squeeze", "glare", "star"];
const SHADES = [4, 5];

/** Clear glasses go under the eyes, everything else over them. */
function drawGlasses(sheet: Sheet, kind: number, eyes: Eyes, gaze: Gaze, under: boolean) {
  const box = (xs: number[], ys: number[], draw: (x: number, y: number, edgeX: boolean, edgeY: boolean) => void) => {
    for (const x of xs) for (const y of ys) draw(x, y, x === xs[0] || x === xs[xs.length - 1], y === ys[0] || y === ys[ys.length - 1]);
  };
  if (under) {
    if (kind === 1 || kind === 2) {
      const frame = kind === 1 ? "#c98a1e" : INK;
      box([5, 6, 7, 8], [8, 9, 10, 11], (x, y, edgeX, edgeY) => {
        if ((edgeX || edgeY) && !(edgeX && edgeY && kind === 1)) sheet.both(x, y, frame);
      });
      sheet.both(9, 9, frame);
      sheet.both(4, 9, frame);
    }
    if (kind === 3) {
      // Reading glasses sit low: the eyes look over them.
      box([5, 6, 7, 8], [11, 12], (x, y, edgeX) => sheet.both(x, y, y === 11 || edgeX ? "#d9486a" : "#d8f2ff"));
      sheet.both(9, 11, "#d9486a");
    }
    return;
  }
  const down = PEEK.includes(eyes) ? 2 : 0;
  const glass = "#1d1838";
  if (kind === 4) {
    box([5, 6, 7, 8], [8, 9, 10], (x, y, edgeX) => !(edgeX && y === 10) && sheet.both(x, y + down, glass));
    sheet.both(9, 8 + down, glass);
    sheet.both(4, 8 + down, glass);
    for (const x of gaze === -1 ? [6, 12] : [7, 13]) {
      sheet.px(x, 8 + down, "#8fdcff");
      sheet.px(x - 1, 9 + down, "#4a7fb8");
    }
  }
  if (kind === 5) {
    for (const x of [5, 11]) {
      [".gg.", "gggg", "g..g"].forEach((r, y) => sheet.row(x, 8 + y + down, r, { g: GOLD }));
      sheet.px(x + (gaze === -1 ? 1 : 2), 9 + down, WHITE);
    }
    sheet.both(9, 9 + down, "#d9821f");
  }
  if (kind === 6) {
    box([11, 12, 13, 14], [8, 9, 10], (x, y, edgeX) => !(edgeX && y === 10) && sheet.px(x, y, INK));
    for (const [x, y] of [[10, 7], [9, 7], [8, 6], [7, 6], [6, 5], [5, 5], [15, 8]]) sheet.px(x, y, INK);
  }
  if (kind === 7) {
    // A monocle, until something shocking happens.
    const fallen = ["wide", "squeeze", "star"].includes(eyes);
    const [dx, dy] = fallen ? [2, 5] : [0, 0];
    box([11, 12, 13, 14], [8, 9, 10, 11], (x, y, edgeX, edgeY) => {
      if (edgeX !== edgeY) sheet.px(x + dx, y + dy, GOLD);
      else if (fallen && !edgeX) sheet.px(x + dx, y + dy, "#d8f2ff");
    });
    if (!fallen) for (const [x, y] of [[15, 11], [15, 12], [16, 13], [16, 14]]) sheet.px(x, y, "#d9821f");
  }
}

function drawExtra(sheet: Sheet, extra: Extra) {
  const put = (c: string, ...at: [number, number][]) => at.forEach(([x, y]) => sheet.px(x, y, c));
  if (extra === "tear") {
    put(CYAN, [5, 12], [14, 11], [14, 13]);
    put(WHITE, [5, 11], [14, 12]);
  }
  if (extra === "sweat") {
    put(INK, [16, 4], [15, 5], [17, 5], [14, 6], [18, 6], [15, 7], [17, 7], [16, 8]);
    put(CYAN, [16, 5], [16, 6], [17, 6], [16, 7]);
    put(WHITE, [15, 6]);
  }
  if (extra === "vein") put(RED, [14, 3], [16, 3], [15, 4], [14, 5], [16, 5]);
  if (extra === "steam") for (const [x, y] of [[0, 5], [0, 6], [1, 6], [1, 7], [2, 6]]) sheet.both(x, y, WHITE);
  if (extra === "sparkle") put(WHITE, [16, 12], [15, 13], [16, 13], [17, 13], [16, 14]);
}

/** The player's face as rows of colours, null where nothing is drawn. */
export function drawAvatar(look: Look, mood: Mood, blink: boolean, gaze: Gaze): Grid {
  const sheet = new Sheet();
  const skin = SKINS[look.skin], shade = mix(skin, "#7a1f3d", 0.3);
  const { brow, eyes, mouth, extra } = GESTURES[TEMPER_IDS[look.temper]][mood];
  sheet.drop = HATS[look.hat]?.drop ?? 0;
  drawHead(sheet, look, skin, shade, blink);
  if (extra === "blush") for (const x of [4, 5]) sheet.both(x, 12, mix(skin, "#ff5f86", 0.55));
  drawGlasses(sheet, look.glasses, eyes, gaze, true);
  // Over glasses that slid down, the eyes sit a little higher.
  const dy = SHADES.includes(look.glasses) && PEEK.includes(eyes) ? -1 : 0;
  const iris = IRISES[look.iris];
  for (const [x, out] of [[6, -1], [12, 1]] as [number, -1 | 1][]) {
    // A wink closes one eye: the one that is not under a patch.
    const winking = eyes === "wink" && x === (look.glasses === 6 ? 6 : 12);
    const kind: Eyes = winking ? "smile" : eyes === "wink" ? "open" : eyes;
    const shut = ["smile", "closed", "squeeze", "star"].includes(kind);
    if (blink && !shut) for (const dx of [0, 1]) sheet.px(x + dx, 10 + dy, INK);
    else drawEye(sheet, look, kind, x, out, gaze, dy, iris, shade);
  }
  drawBrows(sheet, look, brow, readable(mix(HAIRS[look.hairColor], "#1a0d1e", 0.4), skin, 1.9));
  drawMouth(sheet, look, mouth, skin);
  drawGlasses(sheet, look.glasses, eyes, gaze, false);
  if (extra) drawExtra(sheet, extra);
  return sheet.grid;
}
