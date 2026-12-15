// The picture a player shares at the end of a match: the night sky, the
// wordmark, their face with the sticker they earned, the four results and a
// rival's last word. Drawn pixel by pixel on a square canvas, so it looks like
// the game wherever it is posted.
import type { Remark } from "../game/rivals";
import { placeOf } from "../game/stats";
import type { Seat } from "../engine/protocol";
import { isRtl, lang, t } from "../i18n";
import { shareWords } from "../i18n/share";
import { FACE_SIZE, faceBack, facePixels, type Mood, type Who } from "./faces";
import { stickerArt, stickerFor } from "./stickers";

export interface ShareMatch {
  names: string[];
  totals: number[];
  faces: (Who | null)[];
  me: Seat;
  winners: Seat[];
  word: Remark | null;
  /** Where friends can play, under the results. */
  link: string;
}

const SIZE = 1080;
const INK = "#15102e";
const PAPER = "#f3ead6";
const GOLD = "#ffc23d";
const CYAN = "#4fe0ff";
const MUTED = "#cfc9f2";
const CRIMSON = "#a41d33";
const DISPLAY = `"Jersey 10", "Lalezar", "Pixelify Sans", monospace`;

/** The same sky for the same match: a small seeded random. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let r = Math.imul(a ^ (a >>> 15), 1 | a);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export async function drawShareCard(m: ShareMatch): Promise<HTMLCanvasElement> {
  const words = shareWords();
  await Promise.all([document.fonts.load(`40px "Jersey 10"`), isRtl() ? document.fonts.load(`40px "Lalezar"`, "ا") : null]);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  const rtl = isRtl();
  g.direction = rtl ? "rtl" : "ltr";
  /** A box from the start edge, mirrored in right-to-left languages. */
  const X = (x: number, w = 0) => (rtl ? SIZE - x - w : x);

  // The sky: bands of night, stars and a few sparks.
  const sky = g.createLinearGradient(0, 0, 0, SIZE);
  sky.addColorStop(0, "#0b0822");
  sky.addColorStop(1, "#33206a");
  g.fillStyle = sky;
  g.fillRect(0, 0, SIZE, SIZE);
  const rand = seeded(m.totals.reduce((a, b) => a * 31 + b + 7, 17));
  for (let i = 0; i < 90; i++) {
    g.globalAlpha = 0.25 + rand() * 0.6;
    g.fillStyle = rand() < 0.15 ? CYAN : PAPER;
    const s = rand() < 0.8 ? 3 : 6;
    g.fillRect(Math.floor(rand() * SIZE), Math.floor(rand() * SIZE), s, s);
  }
  g.globalAlpha = 1;
  // Sparks in the margins, clear of the words.
  for (let i = 0; i < 8; i++) spark(g, (i % 2 ? SIZE - 30 - rand() * 90 : 30 + rand() * 90), 40 + rand() * (SIZE - 120), rand() < 0.5 ? GOLD : CYAN, 4);

  // The wordmark, as on the menu: an ink outline and a crimson shadow.
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  outlined(g, "LA", SIZE / 2, 92, 62, PAPER, 4);
  g.font = `150px ${DISPLAY}`;
  for (const [dx, dy] of [[0, 22], [-6, 22], [6, 22]]) {
    g.fillStyle = CRIMSON;
    g.fillText("GRANDE", SIZE / 2 + dx, 214 + dy);
  }
  outlined(g, "GRANDE", SIZE / 2, 214, 150, GOLD, 6);

  // The player: their face and the sticker they earned.
  const meWon = m.winners.includes(m.me);
  const place = placeOf(m.totals, m.me);
  const sticker = stickerFor(m.totals, m.me);
  const mood: Mood = meWon ? "happy" : place === 4 ? "mad" : place === 3 ? "hurt" : "smug";
  const faceAt = { x: SIZE / 2 - 100, y: 270 };
  frame(g, faceAt.x, faceAt.y, 200, 200);
  drawFace(g, m.faces[m.me], m.names[m.me], mood, faceAt.x, faceAt.y, 10);
  // The sticker sits on the face's top corner, at the end of the reading line.
  const art = stickerArt(sticker), unit = 5;
  const sw = art.rows[0].length * unit, sh = art.rows.length * unit;
  drawArt(g, art.rows, art.colors, rtl ? faceAt.x - sw * 0.7 : faceAt.x + 200 - sw * 0.3, faceAt.y - sh * 0.08, unit);

  const headline = meWon ? (m.winners.length > 1 ? t("end.shared") : t("end.youKing")) : `${t("ordinal", place)} · ${t(`title.${sticker}`)}`;
  fitted(g, headline, SIZE / 2, 540, 70, SIZE - 120, meWon ? GOLD : PAPER);
  fitted(g, meWon ? `${t("title.king")} · ${t("t.pts", m.totals[m.me])}` : t("t.pts", m.totals[m.me]), SIZE / 2, 594, 44, SIZE - 160, CYAN);

  // The four results, best first.
  const order = [0, 1, 2, 3].sort((a, b) => m.totals[a] - m.totals[b]) as Seat[];
  const left = 150, width = SIZE - 300, rowH = 66;
  // Places are longer words in some languages ("الرابع"): the faces move along.
  g.font = `40px ${DISPLAY}`;
  const placeW = Math.max(66, ...order.map((seat) => g.measureText(t("ordinal", placeOf(m.totals, seat))).width));
  const faceX = left + 20 + placeW + 18, nameX = faceX + 54 + 20;
  order.forEach((seat, i) => {
    const y = 628 + i * (rowH + 8);
    const king = m.winners.includes(seat), me = seat === m.me;
    g.fillStyle = INK;
    g.fillRect(left - 4, y - 4, width + 8, rowH + 8);
    g.fillStyle = king ? GOLD : me ? CYAN : "#4a3f9a";
    g.fillRect(left - 1, y - 1, width + 2, rowH + 2);
    g.fillStyle = king ? "#3a2a10" : "#1b1442";
    g.fillRect(left + 3, y + 3, width - 6, rowH - 6);
    g.textAlign = rtl ? "right" : "left";
    g.font = `40px ${DISPLAY}`;
    g.fillStyle = king ? GOLD : MUTED;
    g.fillText(t("ordinal", placeOf(m.totals, seat)), X(left + 20), y + 46);
    frame(g, X(faceX, 54), y + 6, 54, 54);
    drawFace(g, m.faces[seat], m.names[seat], king ? "happy" : "calm", X(faceX, 54), y + 6, 2.7);
    g.textAlign = rtl ? "right" : "left";
    g.fillStyle = me ? "#ffffff" : PAPER;
    fittedAt(g, m.names[seat], X(nameX), y + 47, 44, width - (nameX - left) - 120);
    g.textAlign = rtl ? "left" : "right";
    g.fillStyle = king ? GOLD : "#ffffff";
    g.font = `44px ${DISPLAY}`;
    g.fillText(String(m.totals[seat]), X(left + width - 22), y + 47);
  });

  // A rival's last word, in a bubble.
  let bottom = 628 + 4 * (rowH + 8) + 4;
  if (m.word) {
    const text = quoted(m.word.text);
    g.font = `34px ${DISPLAY}`;
    const w = Math.min(g.measureText(text).width + 40, SIZE - 260);
    const total = 62 + 18 + w, x0 = (SIZE - total) / 2, y0 = bottom + 6;
    frame(g, X(x0, 62), y0, 62, 62);
    drawFace(g, m.word.who, "", m.winners.includes(m.word.seat) ? "smug" : "hurt", X(x0, 62), y0, 3.1);
    const bx = X(x0 + 80, w);
    g.fillStyle = INK;
    g.fillRect(bx - 4, y0 + 2, w + 8, 58);
    g.fillStyle = PAPER;
    g.fillRect(bx, y0 + 6, w, 50);
    g.fillRect(rtl ? bx + w : bx - 10, y0 + 24, 10, 12);
    g.textAlign = "center";
    g.fillStyle = INK;
    fittedAt(g, text, bx + w / 2, y0 + 42, 34, w - 24);
    bottom = y0 + 62;
  }

  // The dare, and where to play.
  g.textAlign = "center";
  fitted(g, `${words.dare}  ${m.link}`, SIZE / 2, Math.max(bottom + 54, SIZE - 34), 40, SIZE - 100, GOLD);
  return canvas;
}

/** A rival's words, in the quotation marks of the language. */
function quoted(text: string): string {
  switch (lang()) {
    case "fr": return `« ${text} »`;
    case "ar": case "es": return `«${text}»`;
    case "de": return `„${text}“`;
    default: return `“${text}”`;
  }
}

/** A face from its pixels, or the player's initial where nobody made one. */
function drawFace(g: CanvasRenderingContext2D, who: Who | null, name: string, mood: Mood, x: number, y: number, unit: number) {
  const px = FACE_SIZE * unit;
  if (who === null) {
    g.fillStyle = "#0b0820";
    g.fillRect(x, y, px, px);
    g.textAlign = "center";
    g.fillStyle = CYAN;
    g.font = `${Math.round(px * 0.8)}px ${DISPLAY}`;
    g.fillText((name.trim()[0] ?? "?").toUpperCase(), x + px / 2, y + px * 0.78);
    return;
  }
  g.fillStyle = faceBack(who);
  g.fillRect(x, y, px, px);
  facePixels(who, mood).forEach((row, py) =>
    row.forEach((c, pxl) => {
      if (!c) return;
      g.fillStyle = c;
      g.fillRect(Math.floor(x + pxl * unit), Math.floor(y + py * unit), Math.ceil(unit), Math.ceil(unit));
    }),
  );
}

/** The ink border every face sits in. */
function frame(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  g.fillStyle = INK;
  g.fillRect(x - 6, y - 6, w + 12, h + 12);
}

function drawArt(g: CanvasRenderingContext2D, rows: string[], colors: Record<string, string>, x: number, y: number, unit: number) {
  rows.forEach((row, py) =>
    [...row].forEach((c, pxl) => {
      if (c === "." || !colors[c]) return;
      g.fillStyle = colors[c];
      g.fillRect(x + pxl * unit, y + py * unit, unit, unit);
    }),
  );
}

function spark(g: CanvasRenderingContext2D, x: number, y: number, color: string, unit: number) {
  g.fillStyle = color;
  g.fillRect(x - unit / 2, y - unit * 2.5, unit, unit * 5);
  g.fillRect(x - unit * 2.5, y - unit / 2, unit * 5, unit);
  g.fillStyle = "#ffffff";
  g.fillRect(x - unit / 2, y - unit / 2, unit, unit);
}

/** Text with a blocky ink outline. */
function outlined(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, edge: number) {
  g.font = `${size}px ${DISPLAY}`;
  g.fillStyle = INK;
  for (const [dx, dy] of [[-edge, 0], [edge, 0], [0, -edge], [0, edge], [-edge, -edge], [edge, -edge], [-edge, edge], [edge, edge]]) g.fillText(text, x + dx, y + dy);
  g.fillStyle = color;
  g.fillText(text, x, y);
}

/** Centred text that shrinks until it fits, with an ink outline. */
function fitted(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, max: number, color: string) {
  g.textAlign = "center";
  let s = size;
  g.font = `${s}px ${DISPLAY}`;
  while (s > 18 && g.measureText(text).width > max) g.font = `${(s -= 2)}px ${DISPLAY}`;
  outlined(g, text, x, y, s, color, Math.max(2, Math.round(s / 18)));
}

/** Text in the current colour and alignment that shrinks until it fits. */
function fittedAt(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, max: number) {
  let s = size;
  g.font = `${s}px ${DISPLAY}`;
  while (s > 18 && g.measureText(text).width > max) g.font = `${(s -= 2)}px ${DISPLAY}`;
  g.fillText(text, x, y);
}

/** Hands the picture to the phone's share sheet, or saves it where files cannot be shared. */
export async function sharePicture(canvas: HTMLCanvasElement, text: string): Promise<"shared" | "saved" | "cancelled"> {
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!blob) return "cancelled";
  const file = new File([blob], "la-grande.png", { type: "image/png" });
  if (canSharePictures()) {
    try {
      await navigator.share({ files: [file], text });
      return "shared";
    } catch {
      return "cancelled";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "saved";
}

/** Phones (and a few desktop browsers) can send a picture straight to an app. */
export function canSharePictures(): boolean {
  try {
    const probe = new File([new Uint8Array(1)], "x.png", { type: "image/png" });
    return !!navigator.canShare?.({ files: [probe] });
  } catch {
    return false;
  }
}
