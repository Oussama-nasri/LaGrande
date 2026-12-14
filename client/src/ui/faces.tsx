// The three rivals' faces: one 20×20 head each, and a 12×8 window over it for
// every mood. The table draws them on the name plates, the menus as crisp SVG.
// People make their own face instead (see avatar.ts); both are drawn from here.
import { decode, drawAvatar, type Gaze } from "./avatar";
import { BACKS } from "./avatarArt";

/** 0 = Nadia the hunter, 1 = Karim the grudge, 2 = Sofia the trickster. */
export type Rival = 0 | 1 | 2;
/** Whose face: a rival, or the code of a face somebody made. */
export type Who = Rival | string;
export type Mood = "calm" | "think" | "happy" | "hurt" | "smug" | "mad";

export const FACE_SIZE = 20;

/** What every face shares; each rival adds hair, skin and clothes. */
const SHARED: Record<string, string> = { k: "#15102e", w: "#fffaf0", r: "#e8364f", p: "#ff8fa8" };

const COLORS: Record<string, string>[] = [
  // Nadia: black bob, a cyan star pin, a violet collar.
  { ...SHARED, H: "#2a2360", h: "#5a4fb0", S: "#e8b48c", s: "#c08562", c: "#4fe0ff", V: "#9b8cff", v: "#6254b8", m: "#8f2f4a", b: "#2a2360" },
  // Karim: teal wool hat, heavy brows, a big beard.
  { ...SHARED, H: "#4a2a1c", h: "#6e4228", S: "#c98a5c", s: "#9c6340", c: "#3fe3bf", C: "#1f9a82", V: "#d9821f", v: "#a55c12", m: "#5a1a22", b: "#2c1710" },
  // Sofia: a cloud of copper curls, freckles, gold hoops, a pink scarf.
  { ...SHARED, H: "#d9622b", h: "#ff9a4d", S: "#ffd9b8", s: "#e0a67f", f: "#e08a5c", g: "#ffc23d", V: "#ff8fa8", v: "#c9506e", m: "#a3293f", b: "#9c3d14" },
];

/** Behind the head, so it reads on a dark plate and on a gold one. */
const RIVAL_BACK = ["#3b3289", "#14544f", "#6b2a58"];
export const faceBack = (who: Who): string => (typeof who === "number" ? RIVAL_BACK[who] : BACKS[decode(who)?.back ?? 0]);

const HEAD: string[][] = [
  [
    "......kkkkkkkk......",
    "....kkHHHHHHHHkk....",
    "...kHHHhhhhHHHHHk...",
    "..kHHhhHHHHHHHcHHk..",
    "..kHhHHHHHHHHcwcHk..",
    ".kHHhHHHHHHHHHcHHHk.",
    ".kHHHHHHHHHHHHHHHHk.",
    ".kHHSSSSSSSSSSSSHHk.",
    ".kHHSSSSSSSSSSSSHHk.",
    ".kHHSSSSSSSSSSSSHHk.",
    ".kHHSSSSSSSSSSSSHHk.",
    ".kHHSSSSSSSSSSSSHHk.",
    ".kHHSSSSSSSSSSSSHHk.",
    ".kHHSSSSSSSSSSSSHHk.",
    ".kHHsSSSSSSSSSSsHHk.",
    ".kHHksSSSSSSSSskHHk.",
    "..kkkkssSSSSsskkkk..",
    "....kVksssssskVk....",
    "...kVVVksssskVVVk...",
    "..kVVVVVkkkkVVVVVk..",
  ],
  [
    "........kkkk........",
    "......kkcccckk......",
    "....kkccCccCcckk....",
    "...kccCccCcCccCck...",
    "..kccCccCccCccCcck..",
    "..kcCccCccCccCccCk..",
    ".kCCCCCCCCCCCCCCCCk.",
    ".kcCcCcCcCcCcCcCcCk.",
    ".kkSSSSSSSSSSSSSSkk.",
    ".kSSSSSSSSSSSSSSSSk.",
    ".kSSSSSSSSSSSSSSSSk.",
    ".kHSSSSSSSSSSSSSSHk.",
    ".kHHSSSSSSSSSSSSHHk.",
    ".kHHHHHHHHHHHHHHHHk.",
    ".kHHHHHHHHHHHHHHHHk.",
    ".kHhHHHHHHHHHHHHhHk.",
    "..kHHhHHHHHHHHhHHk..",
    "..kkHHHhHHHHhHHHkk..",
    ".kVVkHHHHHHHHHHkVVk.",
    "kVVVVkkHHHHHHkkVVVVk",
  ],
  [
    "...kkkk.kkkk.kkkk...",
    "..kHhHHkHhHHkHhHHk..",
    ".kHhHHHHhHHHHhHHHHk.",
    "kHHHHhHHHHHhHHHHhHHk",
    "kHhHHHHHHHHHHHHHHHHk",
    "kHHHHHHHHHHHHHHHHhHk",
    ".kHHHHSSSSSSSSHHHHk.",
    "kHHHSSSSSSSSSSSSHHHk",
    "kHhHSSSSSSSSSSSSHhHk",
    "kHHHSSSSSSSSSSSSHHHk",
    ".kHHSSSSSSSSSSSSHHk.",
    "kHHHSSSSSSSSSSSSHHHk",
    "kHhHSSSSSSSSSSSSHhHk",
    "kHHHSSSSSSSSSSSSHHHk",
    ".kHgsSSSSSSSSSSsgHk.",
    "..kgksSSSSSSSSskgk..",
    "...kkkksssssskkkk...",
    "...kVVVVVVVVVVVVk...",
    "..kVVvVVVVVVVVvVVk..",
    "..kVVVvvvvvvvvVVVk..",
  ],
];

/** Where the mood window sits, by rival. */
const WINDOW: [number, number][] = [[4, 7], [4, 8], [4, 7]];

const MOODS: Record<Mood, string[]>[] = [
  {
    calm: [
      "............",
      "..bbb..bbb..",
      "............",
      ".kkkk..kkkk.",
      "..wk....wk..",
      "............",
      ".....ss.....",
      "....mmmm....",
    ],
    think: [
      "..bbb.......",
      ".......bbb..",
      ".kkkk..kkkk.",
      "..kw....kw..",
      "..kw....kw..",
      "............",
      ".....ss.....",
      ".....mmm....",
    ],
    happy: [
      "............",
      "..bbb..bbb..",
      "............",
      "..kk....kk..",
      ".k..k..k..k.",
      "............",
      "...m....m...",
      "....mmmm....",
    ],
    hurt: [
      "...bb..bb...",
      "..b......b..",
      "..ww....ww..",
      "..wk....kw..",
      "..ww....ww..",
      "............",
      "....mmmm....",
      "...m....m...",
    ],
    smug: [
      ".......bbb..",
      "..bbb.......",
      "............",
      ".kkkk..kkkk.",
      "...k....wk..",
      "............",
      "........m...",
      "....mmmm....",
    ],
    mad: [
      "..b......b..",
      "...bb..bb...",
      "..kkk..kkk..",
      "..wk....kw..",
      "............",
      "............",
      "....mmmm....",
      "............",
    ],
  },
  {
    calm: [
      ".bbbb..bbbb.",
      "............",
      "..wk....wk..",
      "..wk....wk..",
      ".....ss.....",
      "....HHHH....",
      "....kkkk....",
      "............",
    ],
    think: [
      ".......bbbb.",
      ".bbbb.......",
      "..kw....kw..",
      "..ww....ww..",
      ".....ss.....",
      "....HHHH....",
      ".....kkk....",
      "............",
    ],
    happy: [
      ".bbbb..bbbb.",
      "............",
      "..kk....kk..",
      ".k..k..k..k.",
      ".....ss.....",
      "...HHHHHH...",
      "...wwwwww...",
      "....mrrm....",
    ],
    hurt: [
      "...bb..bb...",
      ".bbb....bbb.",
      "..ww....ww..",
      "..wk....kw..",
      ".....ss.....",
      "....HHHH....",
      "....mmmm....",
      "...mrrrrm...",
    ],
    smug: [
      ".bbbb..bbbb.",
      "............",
      ".kkkk..kkkk.",
      "..wk....wk..",
      ".....ss.....",
      "....HHHH.w..",
      "....wwwww...",
      "............",
    ],
    mad: [
      ".bb......bb.",
      "..bbb..bbb..",
      "..wkb..bkw..",
      "..wk....kw..",
      ".....ss.....",
      "...HHHHHH...",
      "...wkwkwk...",
      "...kkkkkk...",
    ],
  },
  {
    calm: [
      "..bb....bb..",
      "............",
      "..kk....kk..",
      "..wk....wk..",
      "..kk....kk..",
      ".f.f.ss.f.f.",
      "p..m....m..p",
      "....mmmm....",
    ],
    think: [
      "..bb........",
      "........bb..",
      "..kw....kw..",
      "..kk....kk..",
      "..kk....kk..",
      ".f.f.ss.f.f.",
      "p..........p",
      "....mmm.....",
    ],
    happy: [
      "..bb....bb..",
      "............",
      "...k....k...",
      "..k.k..k.k..",
      "............",
      ".f.mmmmmm.f.",
      "p..mwwwwm..p",
      "....mrrm....",
    ],
    hurt: [
      "...b....b...",
      "..b......b..",
      "..kw....kw..",
      "..kk....kk..",
      "..kk....kk..",
      ".f.f.ss.f.f.",
      "....mmmm....",
      "...m....m...",
    ],
    smug: [
      "..bb....bb..",
      "............",
      "..kk........",
      "..wk...kkk..",
      "..kk........",
      ".f.f.ss.f.f.",
      "p..m....m..p",
      "....mmrr....",
    ],
    mad: [
      "..b......b..",
      "...bb..bb...",
      "..kk....kk..",
      "..wk....kw..",
      "............",
      "pf.f.ss.f.fp",
      "....mmmm....",
      "............",
    ],
  },
];

/** The eyes shut for a blink: which rows of the window the eyes fill. */
const EYES: [number, number][] = [[3, 4], [2, 3], [2, 4]];

const cache = new Map<string, (string | null)[][]>();

/** A face as rows of colours, null where nothing is drawn. */
export function facePixels(who: Who, mood: Mood, blink = false, gaze: Gaze = 0): (string | null)[][] {
  const key = `${who}${mood}${blink}${gaze}`;
  const known = cache.get(key);
  if (known) return known;
  if (typeof who === "string") {
    const look = decode(who);
    const made = look ? drawAvatar(look, mood, blink, gaze) : [];
    // The face maker tries hundreds of faces: forget them now and then.
    if (cache.size > 600) cache.clear();
    cache.set(key, made);
    return made;
  }
  const rows = HEAD[who].map((r) => [...r]);
  const [x0, y0] = WINDOW[who];
  MOODS[who][mood].forEach((row, y) => {
    const [from, to] = EYES[who];
    const eyes = y >= from && y <= to;
    [...row].forEach((c, x) => {
      if (blink && eyes) c = y === to && ((x >= 2 && x <= 3) || (x >= 8 && x <= 9)) ? "k" : ".";
      if (c !== ".") rows[y0 + y][x0 + x] = c;
    });
  });
  const out = rows.map((r) => r.map((c) => COLORS[who][c] ?? null));
  cache.set(key, out);
  return out;
}

export function Face({ who, mood = "calm", size = 3, className = "" }: { who: Who; mood?: Mood; size?: number; className?: string }) {
  const rects = facePixels(who, mood).flatMap((row, y) => {
    const out = [];
    for (let x = 0; x < row.length; ) {
      let end = x + 1;
      while (end < row.length && row[end] === row[x]) end++;
      if (row[x]) out.push(<rect key={`${x},${y}`} x={x} y={y} width={end - x + 0.02} height={1.02} fill={row[x]!} />);
      x = end;
    }
    return out;
  });
  return (
    <svg viewBox={`0 0 ${FACE_SIZE} ${FACE_SIZE}`} width={FACE_SIZE * size} height={FACE_SIZE * size} shapeRendering="crispEdges" className={`face ${className}`} style={{ background: faceBack(who) }} aria-hidden>
      {rects}
    </svg>
  );
}
