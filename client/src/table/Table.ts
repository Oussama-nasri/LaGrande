// The table: a night-arcade observatory drawn with PixiJS. Each game has its own
// place behind it (themes.ts, scenes.ts, weather.ts), a pixel astrolabe in the
// middle points its needle at whoever is to play, and each player is a
// constellation whose stars light up as they win tricks. The whole scene goes
// through a CRT pass.
//
// Rendering is declarative: `render(model)` works out where every card should
// be and tweens each sprite there with GSAP, so the table can never drift from
// the engine's state. The "juice" (idle sway, hover tilt, landing punch, screen
// shake, colour flashes) sits on top and never moves a card's resting place.
import { Application, Container, Graphics, Sprite, Text, Texture, type FederatedPointerEvent, type TextStyleOptions } from "pixi.js";
import gsap from "gsap";
import type { Card, Contract, Seat } from "../engine/protocol";
import { progressOf, type TableModel } from "../game/model";
import { cardCost, strongest, verdictOf, type Verdict } from "../game/aids";
import { MARK_ART, type Mark } from "../game/marks";
import type { Gaze } from "../ui/avatar";
import { FACE_SIZE, faceBack, facePixels, type Mood as FaceMood, type Who } from "../ui/faces";
import { COLORS } from "../ui/icons";
import { LADDER_ORDER, SUITS, TRICK_ORDER, rankOf, sortHand, suitOf } from "../game/cards";
import { CARD_H, CARD_W, cardTextures, suitCanvas, type CardTextures } from "./cardArt";
import { CrtFilter, Sky } from "./fx";
import { DIAL_R, dialTextures, themeOf, type Theme } from "./themes";
import { Weather } from "./weather";
import { t } from "../i18n";
import { P, Pix, hex, pixelTextureFrom, pixelate, type Bitmap } from "./pixel";

type Point = { x: number; y: number };

/**
 * Where everything sits, in design units. The table is drawn at one of two
 * design resolutions and scaled to fit the window: a wide one for desktops,
 * laptops and phones held sideways, and a tall one for phones and tablets
 * held upright, where the opponents share the top edge and the hand runs big
 * across the bottom.
 */
interface Geometry {
  portrait: boolean;
  w: number;
  h: number;
  handScale: number;
  /** Width the hand may spread over, and the widest gap between two cards. */
  handSpread: number;
  handGap: number;
  center: Point;
  /** Positions by relative seat: 0 = you (bottom), 1 = left, 2 = top, 3 = right. */
  handAnchor: Point[];
  trickPos: Point[];
  platePos: Point[];
  /** Where the last collected trick is shown: in the winner's patch of sky. */
  skyPos: Point[];
  /** Where each player lays the card they drew for master. */
  drawPos: Point[];
  ladderDX: number;
  ladderDY: number;
  ladderScale: number;
  /** The middle of the four Jack's Ladder rows. */
  ladderCenter: Point;
  /** Width of the face-down spread in the draw for master. */
  spreadWidth: number;
}

const WIDE: Geometry = {
  portrait: false,
  w: 1280,
  h: 800,
  handScale: 0.68,
  handSpread: 640,
  handGap: 80,
  center: { x: 640, y: 392 },
  handAnchor: [{ x: 640, y: 680 }, { x: 84, y: 400 }, { x: 640, y: 64 }, { x: 1196, y: 400 }],
  trickPos: [{ x: 640, y: 474 }, { x: 546, y: 392 }, { x: 640, y: 310 }, { x: 734, y: 392 }],
  platePos: [{ x: 212, y: 722 }, { x: 108, y: 196 }, { x: 392, y: 80 }, { x: 1172, y: 196 }],
  skyPos: [{ x: 1112, y: 728 }, { x: 108, y: 610 }, { x: 888, y: 66 }, { x: 1172, y: 610 }],
  drawPos: [{ x: 640, y: 566 }, { x: 250, y: 392 }, { x: 640, y: 196 }, { x: 1030, y: 392 }],
  ladderDX: 80,
  ladderDY: 112,
  ladderScale: 0.38,
  // A little above the table centre, clear of the hand.
  ladderCenter: { x: 650, y: 358 },
  spreadWidth: 460,
};

const TALL: Geometry = {
  portrait: true,
  w: 720,
  h: 1280,
  handScale: 0.92,
  handSpread: 496,
  handGap: 84,
  center: { x: 360, y: 600 },
  handAnchor: [{ x: 360, y: 1150 }, { x: 140, y: 92 }, { x: 360, y: 92 }, { x: 580, y: 92 }],
  trickPos: [{ x: 360, y: 690 }, { x: 262, y: 600 }, { x: 360, y: 510 }, { x: 458, y: 600 }],
  platePos: [{ x: 104, y: 930 }, { x: 140, y: 236 }, { x: 360, y: 236 }, { x: 580, y: 236 }],
  skyPos: [{ x: 600, y: 960 }, { x: 140, y: 326 }, { x: 360, y: 326 }, { x: 580, y: 326 }],
  drawPos: [{ x: 360, y: 820 }, { x: 160, y: 600 }, { x: 360, y: 400 }, { x: 560, y: 600 }],
  ladderDX: 78,
  ladderDY: 126,
  ladderScale: 0.42,
  ladderCenter: { x: 372, y: 610 },
  spreadWidth: 470,
};

let G: Geometry = WIDE;

interface Target {
  x: number;
  y: number;
  rotation: number;
  scale: number;
  faceUp: boolean;
  z: number;
  playable?: boolean;
  dim?: boolean;
  /** How much the card sways while idle (0 = still). */
  sway: number;
  /** Card help: what playing it does, what it costs, and whether it is winning. */
  verdict?: Verdict | null;
  cost?: number;
  winning?: boolean;
  /** A costly card in the middle of the table burns: 1 smoulders (20 points and up), 2 burns (60). */
  burn?: number;
}

/**
 * The pixel levels: sky resolution, screen block (in card-art pixels, 0 for
 * none), glass curve and colour fringe.
 */
const PIXEL_LEVELS = [
  { sky: [960, 600], block: 0, curve: 0, fringe: 0 },
  { sky: [560, 350], block: 0, curve: 0.025, fringe: 0.3 },
  { sky: [320, 200], block: 0, curve: 0.045, fringe: 0.6 },
  { sky: [220, 138], block: 1, curve: 0.055, fringe: 0.7 },
  { sky: [150, 94], block: 1.5, curve: 0.065, fringe: 0.9 },
] as const;

/** The seat at the right of the table, seen from the player. */
const RIGHT_SEAT = 3;
const BACK_SCALE = 0.3;
const TRICK_SCALE = 0.46;
const LAST_SCALE = 0.21;
const HAND_ROTATION = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
/** How an opponent's face-down fan is turned: upright tables put them all along the top edge. */
const backRotation = (rel: number) => (G.portrait ? Math.PI : HAND_ROTATION[rel]);

/** Each seat's constellation: eight stars, one per trick. */
const CONSTELLATIONS: [number, number][][] = [
  [[-54, 6], [-36, -14], [-14, -6], [4, -22], [24, -10], [42, -24], [56, -2], [30, 12]],
  [[-50, -18], [-30, -4], [-12, -20], [6, -6], [22, 10], [40, -8], [54, 8], [-38, 14]],
  [[-56, -4], [-40, -22], [-20, -10], [-2, -24], [16, -12], [34, -26], [52, -10], [10, 10]],
  [[-52, 10], [-40, -12], [-20, -22], [0, -8], [18, -20], [36, -4], [54, -18], [-6, 12]],
];
const CONSTELLATION_LINES: [number, number][][] = [
  [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 4]],
  [[7, 0], [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [1, 7]],
  [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [4, 7]],
  [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [3, 7], [7, 0]],
];

const STAR: Bitmap = ["...X...", "...X...", "..XXX..", "XXXXXXX", "..XXX..", "...X...", "...X..."];

/** Fonts for the scripts the pixel faces lack: Arabic falls back to these. */
const FALLBACK: Record<string, string[]> = {
  "Jersey 10": ["Jersey 10", "Lalezar", "sans-serif"],
  "Pixelify Sans": ["Pixelify Sans", "Noto Kufi Arabic", "sans-serif"],
};
const ARABIC = /[؀-ۿ]/;

/** Chunky type with a hard drop shadow, never a soft glow. */
function pixelText(text: string, opts: TextStyleOptions & { shadow?: number }): Text {
  const { shadow = 3, ...style } = opts;
  const family = typeof style.fontFamily === "string" ? FALLBACK[style.fontFamily] ?? style.fontFamily : style.fontFamily;
  const label = new Text({
    text,
    style: {
      ...style,
      fontFamily: family,
      dropShadow: shadow ? { color: "#05030c", alpha: 0.9, blur: 0, distance: shadow, angle: Math.PI / 2 } : undefined,
    },
    resolution: 2,
  });
  spacing.set(label, style.letterSpacing ?? 0);
  fitScript(label);
  return label;
}

const spacing = new WeakMap<Text, number>();
/** Arabic letters join up, so letter spacing would break the words apart. */
function fitScript(label: Text) {
  label.style.letterSpacing = ARABIC.test(label.text) ? 0 : (spacing.get(label) ?? 0);
}
/** Sets a label's text, keeping its spacing right for the script. */
function setText(label: Text, text: string) {
  if (label.text === text) return;
  label.text = text;
  fitScript(label);
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

const stillMotion = matchMedia("(prefers-reduced-motion: reduce)");

let burnTexture: Texture | null = null;
/**
 * The red light around a card that costs a lot, as in the opening story where
 * the King of Hearts burns: flat bands of light, like the table's other lamps,
 * drawn once at the card art's own pixel size.
 */
function burnLight(): Texture {
  if (burnTexture) return burnTexture;
  const pad = 12, w = 100 + pad * 2, h = 140 + pad * 2;
  const p = Pix.make(w, h);
  for (const [inset, a] of [[0, 0.14], [3, 0.2], [6, 0.3], [9, 0.45]]) {
    const r = 9 - inset * 0.5, bw = w - inset * 2, bh = h - inset * 2;
    p.ctx.fillStyle = `rgba(232,54,79,${a})`;
    for (let y = 0; y < bh; y++) {
      const d = y < r ? r - y : y >= bh - r ? y - (bh - r) + 1 : 0;
      const cut = d ? Math.round(r - Math.sqrt(Math.max(0, r * r - d * d))) : 0;
      p.ctx.fillRect(inset + cut, inset + y, bw - cut * 2, 1);
    }
  }
  burnTexture = pixelTextureFrom(p.canvas, (w / 100) * CARD_W);
  return burnTexture;
}

class CardSprite extends Container {
  /** Holds the art; the juice moves this, render tweens move the card itself. */
  readonly body = new Container();
  readonly face: Sprite;
  readonly shadow: Sprite;
  private _flip = 0;
  private faceTexture: Texture | null;
  readonly phase: number;
  /** Card help drawn over the face: a gold frame, the cost, the arrow. */
  private readonly aids = new Container();
  private aidsKey = "";
  hover = 0;
  punch = 0;
  sway = 0;
  /** How hard the card burns (see Target.burn), and its light, made when first needed. */
  private burn = 0;
  private burnGlow: Sprite | null = null;
  tiltX = 0;
  tiltY = 0;

  constructor(
    readonly key: string,
    readonly card: Card | null,
    private textures: CardTextures,
    shadowTexture: Texture,
  ) {
    super();
    this.phase = hash(key) * Math.PI * 2;
    this.faceTexture = card ? textures.face.get(card)! : null;
    this.shadow = new Sprite(shadowTexture);
    this.shadow.anchor.set(0.5);
    this.shadow.position.set(10, 16);
    this.face = new Sprite(textures.back);
    this.face.anchor.set(0.5);
    this.body.addChild(this.face, this.aids);
    this.aids.eventMode = "none";
    this.addChild(this.shadow, this.body);
    this.flip = 1;
  }

  /** 0 = face up, 1 = face down; values between animate a turn. */
  get flip() {
    return this._flip;
  }
  set flip(v: number) {
    this._flip = v;
    const sx = Math.max(Math.abs(Math.cos(v * Math.PI)), 0.001);
    this.face.scale.x = sx;
    this.shadow.scale.x = sx;
    this.face.texture = v < 0.5 && this.faceTexture ? this.faceTexture : this.textures.back;
    this.aids.visible = v < 0.25;
  }

  /** Shows the card help for this card; redraws only when something changed. */
  help(verdict: Verdict | null, cost: number, winning: boolean, quiet = false) {
    // Signs on cards that cannot be played now step back with the card.
    this.aids.alpha = quiet ? 0.5 : 1;
    const key = `${verdict}|${cost}|${winning}`;
    if (key === this.aidsKey) return;
    this.aidsKey = key;
    for (const child of this.aids.removeChildren()) child.destroy({ children: true });
    // Cards in the hand overlap: everything sits over the left strip, which always shows.
    const left = -CARD_W / 2, top = -CARD_H / 2;
    if (winning) {
      const frame = new Graphics();
      frame.roundRect(left - 11, top - 11, CARD_W + 22, CARD_H + 22, 12).stroke({ width: 12, color: P.gold });
      this.aids.addChild(frame);
    }
    if (cost) {
      const label = pixelText(`${cost}`, { fontFamily: "Jersey 10", fontSize: 52, fill: "#fff3e0", shadow: 0 });
      label.anchor.set(0.5);
      const w = Math.max(58, label.width + 18);
      const chip = new Graphics();
      chip.roundRect(-w / 2 - 4, -26, w + 8, 56, 10).fill(P.ink).roundRect(-w / 2, -22, w, 44, 7).fill("#d92b4b");
      const badge = new Container();
      badge.addChild(chip, label);
      badge.position.set(left + 42, 26);
      this.aids.addChild(badge);
    }
    if (verdict) {
      const badge = arrowBadge(verdict);
      badge.position.set(left + 46, top - 26);
      this.aids.addChild(badge);
      gsap.from(badge.scale, { x: 0.2, y: 0.2, duration: 0.4, ease: "back.out(2.5)" });
    }
  }

  burning(level: number) {
    if (level === this.burn) return;
    this.burn = level;
    if (level && !this.burnGlow) {
      this.burnGlow = new Sprite(burnLight());
      this.burnGlow.anchor.set(0.5);
      this.body.addChildAt(this.burnGlow, 0);
    }
    if (this.burnGlow) this.burnGlow.scale.set(level === 2 ? 1.04 : 0.97);
  }

  /** Called every frame: idle sway, hover lift and tilt, landing punch. */
  tick(t: number) {
    if (this.burnGlow) {
      // A flicker in three hard steps, never a smooth pulse; steady with reduced motion.
      const glow = this.burnGlow, step = stillMotion.matches ? 0 : Math.floor(t * 5 + this.phase) % 3;
      glow.visible = this.burn > 0 && this._flip < 0.5;
      glow.alpha = (this.burn === 2 ? 1 : 0.6) * [1, 0.72, 0.88][step];
    }
    const s = this.sway;
    this.body.rotation = Math.sin(t * 1.5 + this.phase) * 0.03 * s;
    this.body.y = Math.sin(t * 1.1 + this.phase) * 5 * s - this.hover * 46;
    const k = 1 + this.hover * 0.12 + this.punch;
    this.body.scale.set(k);
    this.body.skew.set(this.tiltY * 0.09 * this.hover, this.tiltX * 0.09 * this.hover);
    // The shadow stays on the table, so a lifted card throws it further.
    this.shadow.position.set(10 + this.hover * 10, 16 + this.hover * 30);
    this.shadow.alpha = 0.55 - this.hover * 0.2;
  }

  kick(amount = 0.22) {
    gsap.fromTo(this, { punch: amount }, { punch: 0, duration: 0.55, ease: "elastic.out(1, 0.35)" });
  }
}

const ARROW_COLOR: Record<Verdict, string> = { under: "#2fae74", top: "#e0952b", takes: "#d92b4b" };
const ARROW_UP: Bitmap = ["...X...", "..XXX..", ".XXXXX.", "XXXXXXX", "..XXX..", "..XXX..", "..XXX.."];

/** Down: slips under. Up: takes the cards. The same two arrows as on the line of strength. */
function arrowBadge(verdict: Verdict): Container {
  const g = new Graphics(), k = 5;
  g.roundRect(-33, -33, 66, 70, 13).fill(P.ink).roundRect(-28, -28, 56, 56, 9).fill(ARROW_COLOR[verdict]);
  const rows = verdict === "under" ? [...ARROW_UP].reverse() : ARROW_UP;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === "X") g.rect((x - 3.5) * k, (y - 3.5) * k, k + 0.1, k + 0.1).fill("#fff3e0");
  });
  const c = new Container();
  c.addChild(g);
  return c;
}

/** One of the signs beside a name, as chunky pixels around (0, 0). */
function markSprite(id: keyof typeof MARK_ART): Graphics {
  const art = MARK_ART[id], k = 2.5;
  const g = new Graphics();
  art.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] !== ".") g.rect((x - row.length / 2) * k, (y - art.length / 2) * k, k + 0.05, k + 0.05).fill(COLORS[row[x]]);
    }
  });
  return g;
}

const faceTextures = new Map<string, Texture>();
function faceTexture(who: Who, mood: FaceMood, blink: boolean, gaze: Gaze): Texture {
  const key = `${who}${mood}${blink}${gaze}`;
  let texture = faceTextures.get(key);
  if (!texture) {
    const pix = Pix.make(FACE_SIZE, FACE_SIZE);
    facePixels(who, mood, blink, gaze).forEach((row, y) => row.forEach((c, x) => c && pix.px(x, y, c)));
    faceTextures.set(key, (texture = pixelTextureFrom(pix.canvas, FACE_SIZE * FACE_PIXEL)));
  }
  return texture;
}

/** Screen size of a face's pixel, and the window it looks out of at the start of the plate. */
const FACE_PIXEL = 3;
const FACE_W = FACE_SIZE * FACE_PIXEL + 4;

/** Colours of a name plate: quiet, and lit while the player is to play. */
const PLATE = { fill: "#120d30", edge: "#5a4fb0", name: "#d5cff2", total: P.white, lit: P.gold, litEdge: "#fff1c2", litText: P.ink };
const PLATE_TOP = -5, PLATE_H = 68;

/** A player's constellation, and a plate with the name and the score. */
class Constellation extends Container {
  private lines = new Graphics();
  private stars: Sprite[] = [];
  private halo: Sprite;
  private nameText: Text;
  private totalText: Text;
  private tagText: Text;
  private tagBack = new Graphics();
  private plate = new Graphics();
  private plateKey = "";
  /** The player's own plate without a face: an empty window that asks for one. */
  invite = false;
  private ask: Text;
  private active = false;
  private haloTween: gsap.core.Tween | null = null;
  /** A ring of light that ripples out of the plate while it is this player's turn. */
  private ping = new Graphics();
  private pingTween: gsap.core.Timeline | null = null;
  /** The plate's outline, for its flash when this player takes a trick. */
  private flash = new Graphics();
  private lit = 0;
  private shown = { total: 0 };
  private total = 0;
  /** Left of the name: crown, comet or both. Right of it: the master's target. */
  private markArt: Graphics | null = null;
  private mark: Mark | null = null;
  private target = markSprite("target");
  private master = false;
  /** Who looks out of the plate, how they feel for now, and where they look. */
  private who: Who | null = null;
  private gaze: Gaze = 0;
  private face = new Sprite();
  private mood: FaceMood = "calm";
  private feeling: FaceMood | null = null;
  private calmDown: gsap.core.Tween | null = null;
  private blink: gsap.core.Tween | null = null;

  constructor(private rel: number, starTexture: Texture, haloTexture: Texture) {
    super();
    this.halo = new Sprite(haloTexture);
    this.halo.anchor.set(0.5);
    this.halo.alpha = 0;
    this.halo.y = 28;
    this.halo.scale.set(1.15, 1.15);
    this.ping.alpha = 0;
    this.flash.alpha = 0;
    this.addChild(this.halo, this.ping, this.lines);
    for (const [x, y] of CONSTELLATIONS[rel]) {
      const s = new Sprite(starTexture);
      s.anchor.set(0.5);
      s.position.set(x, y - 28);
      this.stars.push(s);
      this.addChild(s);
    }
    this.nameText = pixelText("", { fontFamily: "Jersey 10", fontSize: 27, fill: PLATE.name, letterSpacing: 1, shadow: 0 });
    this.nameText.anchor.set(0.5);
    this.nameText.y = 13;
    this.totalText = pixelText("", { fontFamily: "Jersey 10", fontSize: 34, fill: PLATE.total, letterSpacing: 1, shadow: 0 });
    this.totalText.anchor.set(0.5);
    this.totalText.y = 42;
    this.tagText = pixelText("", { fontFamily: "Pixelify Sans", fontWeight: "700", fontSize: 14, fill: P.cyan, letterSpacing: 1.5, shadow: 2 });
    this.tagText.anchor.set(0.5);
    this.tagText.y = -64;
    this.target.visible = false;
    this.face.anchor.set(0.5, 1);
    this.face.visible = false;
    this.ask = pixelText("?", { fontFamily: "Jersey 10", fontSize: 46, fill: P.cyan, shadow: 0 });
    this.ask.anchor.set(0.5);
    this.ask.visible = false;
    this.addChild(this.plate, this.face, this.ask, this.nameText, this.totalText, this.flash, this.tagBack, this.tagText, this.target);
  }

  /** Seats somebody with a face behind this plate, or nobody. */
  private seat(who: Who | null) {
    if (who === this.who) return;
    this.who = who;
    this.gaze = 0;
    this.plateKey = "";
    this.feeling = null;
    this.face.visible = who !== null;
    this.blink?.kill();
    this.blink = null;
    if (who !== null) this.blinkSoon();
  }

  private blinkSoon() {
    this.blink = gsap.delayedCall(2 + Math.random() * 4, () => {
      this.drawFace(true);
      this.blink = gsap.delayedCall(0.13, () => {
        // Eyes move behind a blink, as real ones do.
        this.gaze = Math.random() < 0.35 ? -1 : 1;
        this.drawFace();
        this.blinkSoon();
      });
    });
  }

  private drawFace(blink = false) {
    if (this.who !== null) this.face.texture = faceTexture(this.who, this.feeling ?? this.mood, blink, typeof this.who === "string" ? this.gaze : 0);
  }

  /** A passing mood, with a little jump; then back to how they usually look. */
  feel(mood: FaceMood, ms: number) {
    if (this.who === null) return;
    this.calmDown?.kill();
    this.feeling = mood;
    this.drawFace();
    const up = mood === "happy" || mood === "smug";
    gsap.killTweensOf(this.face.scale);
    gsap.fromTo(this.face.scale, { x: up ? 0.85 : 1.15, y: up ? 1.2 : 0.75 }, { x: 1, y: 1, duration: 0.7, ease: "elastic.out(1, 0.35)" });
    this.calmDown = gsap.delayedCall(ms / 1000, () => {
      this.feeling = null;
      this.drawFace();
    });
  }

  private updateSigns(mark: Mark | null, master: boolean) {
    if (mark !== this.mark) {
      this.markArt?.destroy();
      this.markArt = mark && this.addChild(markSprite(mark));
      this.mark = mark;
      if (this.markArt) this.popSign(this.markArt);
    }
    if (master !== this.master) {
      this.master = this.target.visible = master;
      if (master) this.popSign(this.target);
    }
  }

  /** The plate behind the name: a quiet panel, or solid gold for whoever is to play. */
  private drawPlate(total: string) {
    const name = this.nameText;
    const wide = name.width / name.scale.x;
    this.fit = Math.min(1, 168 / wide);
    const asking = this.who === null && this.invite;
    const face = this.who === null && !asking ? 0 : FACE_W;
    const text = Math.round(Math.max(face ? 104 : 118, wide * this.fit + (face ? 24 : 30), total.length * 15 + 24));
    const w = text + face;
    const key = `${w}|${face}|${this.active}|${asking}`;
    if (key === this.plateKey) return;
    this.plateKey = key;
    this.reach = w / 2 + 8;
    const x = -w / 2, p = this.plate.clear();
    p.roundRect(x - 6, PLATE_TOP - 6, w + 12, PLATE_H + 16, 13).fill(P.ink);
    // Both grow from the plate's middle.
    const mid = PLATE_TOP + PLATE_H / 2;
    this.ping.clear().roundRect(x - 8, PLATE_TOP - 8, w + 16, PLATE_H + 16, 14).stroke({ width: 4, color: P.gold });
    this.flash.clear().roundRect(x - 3, PLATE_TOP - 3, w + 6, PLATE_H + 6, 10).fill(P.white);
    for (const g of [this.ping, this.flash]) {
      g.pivot.set(0, mid);
      g.position.set(0, mid);
    }
    p.roundRect(x - 3, PLATE_TOP - 3, w + 6, PLATE_H + 6, 10).fill(this.active ? PLATE.litEdge : PLATE.edge);
    p.roundRect(x, PLATE_TOP, w, PLATE_H, 8).fill(this.active ? PLATE.lit : PLATE.fill);
    // The face looks out of a window at the start of the plate, name and score beside it.
    if (this.who !== null) {
      p.roundRect(x, PLATE_TOP, FACE_W, PLATE_H, 8).fill(P.ink);
      p.roundRect(x, PLATE_TOP, FACE_W - 3, PLATE_H, 8).fill(faceBack(this.who));
      this.face.position.set(x + (FACE_W - 3) / 2, PLATE_TOP + PLATE_H);
    } else if (asking) {
      p.roundRect(x, PLATE_TOP, FACE_W, PLATE_H, 8).fill(P.ink);
      p.roundRect(x + 5, PLATE_TOP + 5, FACE_W - 13, PLATE_H - 10, 5).stroke({ width: 2, color: "#2f9fd1" });
      this.ask.position.set(x + (FACE_W - 3) / 2, PLATE_TOP + PLATE_H / 2 - 2);
    }
    this.ask.visible = asking;
    name.x = this.totalText.x = face / 2;
    name.style.fill = this.active ? PLATE.litText : PLATE.name;
    this.totalText.style.fill = this.active ? PLATE.litText : PLATE.total;
    // The signs sit on the plate's shoulders.
    this.markArt?.position.set(x, PLATE_TOP);
    this.target.position.set(-x, PLATE_TOP);
  }

  /** From the plate's middle to its edge. */
  reach = 70;

  /** How much a long name is squeezed to fit its plate. */
  private fit = 1;

  private popSign(sign: Graphics) {
    gsap.fromTo(sign.scale, { x: 2.6, y: 2.6 }, { x: 1, y: 1, duration: 0.7, ease: "elastic.out(1, 0.45)" });
  }

  /** `call`: the words above this player when it is their turn. */
  update(name: string, total: number, lit: number, tags: string[], active: boolean, mark: Mark | null = null, master = false, call = "", who: Who | null = null) {
    this.seat(who);
    this.mood = active ? "think" : mark === "crown" || mark === "blaze" ? "smug" : "calm";
    this.drawFace();
    setText(this.nameText, name);
    if (mark !== this.mark || master !== this.master) this.plateKey = "";
    this.updateSigns(mark, master);
    const turned = active !== this.active;
    this.active = active;
    this.drawPlate(t("t.pts", total));
    this.nameText.scale.set(this.fit);
    if (turned && active) gsap.fromTo(this.nameText.scale, { x: this.fit * 1.25, y: this.fit * 1.25 }, { x: this.fit, y: this.fit, duration: 0.5, ease: "back.out(3)" });
    const calling = active && !!call;
    setText(this.tagText, calling ? call : tags.join("  ·  "));
    this.tagText.style.fill = calling ? P.gold : P.cyan;
    this.tagText.style.fontSize = calling ? 20 : 14;
    this.tagBack.clear();
    if (this.tagText.text) {
      const w = this.tagText.width + 16, h = calling ? 26 : 20;
      this.tagBack.roundRect(-w / 2, this.tagText.y - h / 2 - 1, w, h, 5).fill({ color: P.night, alpha: 0.78 });
    }
    if (total !== this.total) {
      const up = total > this.total;
      this.total = total;
      // Count with momentum (speed up, then slow down), then pop.
      gsap.to(this.shown, {
        total,
        duration: 0.9,
        ease: "power3.inOut",
        onUpdate: () => setText(this.totalText, t("t.pts", Math.round(this.shown.total))),
        onComplete: () => {
          this.totalText.style.fill = this.active ? PLATE.litText : up ? "#ff7a8f" : P.mint;
          gsap.fromTo(this.totalText.scale, { x: 1.6, y: 1.6 }, { x: 1, y: 1, duration: 0.6, ease: "elastic.out(1, 0.4)" });
          gsap.delayedCall(1.4, () => (this.totalText.style.fill = this.active ? PLATE.litText : PLATE.total));
        },
      });
    } else {
      setText(this.totalText, t("t.pts", total));
    }
    const pts = CONSTELLATIONS[this.rel];
    this.lines.clear();
    for (const [a, b] of CONSTELLATION_LINES[this.rel]) {
      const on = a < lit && b < lit;
      // Dotted pixel lines between stars.
      const [x0, y0] = pts[a], [x1, y1] = pts[b];
      const n = Math.max(2, Math.floor(Math.hypot(x1 - x0, y1 - y0) / 5));
      for (let i = 1; i < n; i++) {
        const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 - 28 + ((y1 - y0) * i) / n);
        this.lines.rect(x - 1, y - 1, 2, 2).fill({ color: on ? hex(P.goldPale) : 0x6c63a8, alpha: on ? 0.95 : active ? 0.7 : 0.45 });
      }
    }
    this.stars.forEach((s, i) => {
      const on = i < lit;
      const scale = on ? 1 : 0.55;
      if (on && i >= this.lit) {
        // A newly lit star flares, then settles.
        gsap.fromTo(s.scale, { x: 2.4, y: 2.4 }, { x: scale, y: scale, duration: 0.7, ease: "elastic.out(1, 0.4)" });
        gsap.fromTo(s, { rotation: -0.8 }, { rotation: 0, duration: 0.5, ease: "back.out(2)" });
      } else {
        s.scale.set(scale);
      }
      s.alpha = on ? 1 : active ? 0.7 : 0.45;
      s.tint = on ? 0xffffff : 0x8f86d0;
    });
    this.lit = lit;
    this.setActive(active);
  }

  private setActive(active: boolean) {
    if (active && !this.haloTween) {
      this.halo.alpha = 0.45;
      this.haloTween = gsap.to(this.halo, { alpha: 0.9, duration: 0.7, yoyo: true, repeat: -1, ease: "steps(4)" });
      // Like sonar: a ring leaves the plate, fades, and comes again.
      this.pingTween = gsap.timeline({ repeat: -1, repeatDelay: 0.45 })
        .fromTo(this.ping, { alpha: 0.95 }, { alpha: 0, duration: 0.9, ease: "steps(6)" }, 0)
        .fromTo(this.ping.scale, { x: 1, y: 1 }, { x: 1.22, y: 1.5, duration: 0.9, ease: "power1.out" }, 0);
    } else if (!active && this.haloTween) {
      this.haloTween.kill();
      this.haloTween = null;
      this.pingTween?.kill();
      this.pingTween = null;
      this.ping.alpha = 0;
      gsap.to(this.halo, { alpha: 0, duration: 0.25 });
    }
  }

  /** This player has just taken a trick: the plate flashes white, then a ring bursts out. */
  flare() {
    gsap.fromTo(this.flash, { alpha: 0.9 }, { alpha: 0, duration: 0.55, ease: "steps(5)" });
    const ring = this.ping.clone();
    ring.pivot.copyFrom(this.ping.pivot);
    ring.position.copyFrom(this.ping.position);
    ring.tint = 0xfff1c2;
    this.addChildAt(ring, this.getChildIndex(this.ping));
    gsap.fromTo(ring, { alpha: 1 }, { alpha: 0, duration: 0.7, ease: "steps(5)", onComplete: () => ring.destroy() });
    gsap.fromTo(ring.scale, { x: 1, y: 1 }, { x: 1.45, y: 2, duration: 0.7, ease: "power2.out" });
  }
}

export interface TableHandlers {
  onCardTap(card: Card, playable: boolean): void;
  /** The last trick was clicked: show it big. */
  onLastTrickTap(): void;
  /** The table is about to show this model (for the line of strength beside it). */
  onModel?(model: TableModel): void;
  /** Whether the player may open the face maker from their own plate now. */
  canAskFace?(): boolean;
  /** The player tapped their own plate. */
  onOwnPlateTap?(): void;
}

export class Table {
  readonly app = new Application();
  private sky!: Sky;
  private weather = new Weather();
  private theme: Theme = themeOf(null);
  private game: Contract | null = null;
  private progress = 0;
  private pixelLevel = 1;
  /** Tears down a draw in progress (leaving the table mid-draw). */
  private drawAbort: (() => void) | null = null;
  private crt!: CrtFilter;
  private root = new Container();
  private twinkleLayer = new Container();
  private astrolabe = new Container();
  private limb!: Sprite;
  private rete!: Sprite;
  private alidade!: Sprite;
  private ladderGuide = new Container();
  private plateLayer = new Container();
  private cardLayer = new Container();
  private fxLayer = new Container();
  private sprites = new Map<string, CardSprite>();
  private plates: Constellation[] = [];
  private handGlow!: Sprite;
  private glowing = false;
  /** The astrolabe's beam of light, on whoever is to play. */
  private beam!: Sprite;
  private beamOn = false;
  /** Light behind the card that is taking the trick, and behind the last trick in the sky. */
  private winLight!: Sprite;
  private winFrame = new Graphics();
  private lastLight!: Sprite;
  private textures!: CardTextures;
  private shadowTexture!: Texture;
  private starTexture!: Texture;
  private streakTexture!: Texture;
  private model: TableModel | null = null;
  private handlers: TableHandlers = { onCardTap: () => {}, onLastTrickTap: () => {} };
  private currentTargets = new Map<string, Target>();
  private alidadeAngle = Math.PI / 2;
  private base = { x: 0, y: 0 };
  private shakeState = { amp: 0, t: 0 };
  private clock = 0;
  /** Animation time multiplier: 1 normal, lower is faster. */
  speed = 1;
  /** Set by the controller just before rendering a ladder card. */
  lastLadderOrigin: Point | null = null;

  async init(host: HTMLElement) {
    await this.app.init({
      resizeTo: host,
      background: P.night,
      antialias: false,
      autoDensity: true,
      preference: "webgl",
      resolution: Math.min(window.devicePixelRatio || 1, 2),
    });
    host.appendChild(this.app.canvas);
    this.textures = cardTextures();
    this.shadowTexture = makeShadowTexture();
    const star = Pix.make(7, 7);
    star.bitmap(STAR, 0, 0, P.goldPale);
    star.px(3, 3, P.white);
    this.starTexture = pixelTextureFrom(star.canvas, 21);
    this.streakTexture = pixelate(180, 12, 3, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 180, 0);
      g.addColorStop(0, "rgba(255,240,200,0)");
      g.addColorStop(1, "rgba(255,250,230,1)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(170, 3);
      ctx.arc(172, 6, 3, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(0, 6);
      ctx.fill();
    });
    const halo = pixelate(240, 130, 4, (ctx) => {
      const g = ctx.createRadialGradient(120, 65, 4, 120, 65, 110);
      g.addColorStop(0, "rgba(255,194,61,0.42)");
      g.addColorStop(0.6, "rgba(255,194,61,0.12)");
      g.addColorStop(1, "rgba(255,194,61,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(120, 65, 118, 63, 0, 0, Math.PI * 2);
      ctx.fill();
    }, 0.05);

    this.sky = new Sky(this.app.renderer);
    this.crt = new CrtFilter();
    this.app.stage.filters = [this.crt];
    this.app.stage.filterArea = this.app.screen;
    this.setPixelLevel(this.pixelLevel);

    // Flat bands of light, like a stage lamp in an old game.
    const lamp = Pix.make(200, 60);
    for (const [k, a] of [[1, 0.1], [0.86, 0.13], [0.72, 0.17], [0.58, 0.2]]) {
      lamp.ctx.fillStyle = `rgba(255,194,61,${a})`;
      for (let y = 0; y < 60; y++) {
        const half = Math.round(99 * k * Math.sqrt(Math.max(0, 1 - ((y - 29.5) / (30 * k)) ** 2)));
        if (half) lamp.ctx.fillRect(100 - half, y, half * 2, 1);
      }
    }
    this.handGlow = new Sprite(pixelTextureFrom(lamp.canvas, 800));
    this.handGlow.anchor.set(0.5);
    this.handGlow.alpha = 0;
    this.placeGlow();
    // A lighthouse beam: flat bands that widen from the astrolabe outwards.
    const beam = Pix.make(160, 48);
    for (const [k, a] of [[1, 0.11], [0.7, 0.14], [0.42, 0.19]]) {
      beam.ctx.fillStyle = `rgba(255,214,120,${a})`;
      for (let x = 0; x < 160; x++) {
        const half = Math.round((3 + (x / 160) * 21) * k);
        beam.ctx.fillRect(x, 24 - half, 1, half * 2);
      }
    }
    this.beam = new Sprite(pixelTextureFrom(beam.canvas, 640));
    this.beam.anchor.set(0, 0.5);
    this.beam.alpha = 0;
    this.beam.position.copyFrom(G.center);
    this.winLight = new Sprite(halo);
    this.winLight.anchor.set(0.5);
    this.winLight.alpha = 0;
    this.winLight.zIndex = 290;
    this.lastLight = new Sprite(halo);
    this.lastLight.anchor.set(0.5);
    this.lastLight.alpha = 0;
    this.lastLight.zIndex = 20;
    this.cardLayer.sortableChildren = true;
    this.winFrame.alpha = 0;
    this.winFrame.zIndex = 319;
    this.cardLayer.addChild(this.winLight, this.winFrame, this.lastLight);
    this.root.addChild(this.twinkleLayer, this.weather.layer, this.beam, this.astrolabe, this.ladderGuide, this.handGlow, this.plateLayer, this.cardLayer, this.fxLayer);
    this.app.stage.addChild(this.sky.sprite, this.root);
    this.buildTwinkles();
    this.buildAstrolabe();
    this.buildLadderGuide();
    this.ladderGuide.alpha = 0;
    for (let rel = 0; rel < 4; rel++) {
      const plate = new Constellation(rel, this.starTexture, halo);
      plate.position.copyFrom(G.platePos[rel]);
      plate.visible = false;
      if (rel === 0) plate.on("pointertap", () => this.handlers.canAskFace?.() && this.handlers.onOwnPlateTap?.());
      this.plates.push(plate);
      this.plateLayer.addChild(plate);
    }
    this.app.ticker.add((t) => this.frame(t.deltaMS));
    void this.sky.warm();
    this.scheduleShootingStar();
    this.app.renderer.on("resize", () => this.layout());
    this.layout();
  }

  private frame(deltaMS: number) {
    this.clock += deltaMS / 1000;
    this.sky.update(deltaMS);
    this.weather.tick(deltaMS / 1000, this.clock);
    const spin = this.theme.dial.spin;
    // A clock's hand jumps once a second, and shivers as it lands.
    if (spin === "ticks") {
      const beat = this.clock % 1;
      this.rete.rotation = (Math.floor(this.clock) * Math.PI) / 30 + 0.02 * Math.sin(beat * 50) * Math.exp(-beat * 9);
    } else this.rete.rotation += (spin * deltaMS) / 1000;
    for (const s of this.sprites.values()) s.tick(this.clock);
    // Screen shake: a decaying sine, which feels physical, not jittery.
    const sh = this.shakeState;
    let ox = 0, oy = 0;
    if (sh.amp > 0.05) {
      sh.t += deltaMS / 1000;
      ox = Math.sin(sh.t * 55) * sh.amp;
      oy = Math.cos(sh.t * 43) * sh.amp * 0.6;
      sh.amp *= Math.pow(0.0025, deltaMS / 1000);
    }
    this.root.position.set(this.base.x + ox * this.root.scale.x, this.base.y + oy * this.root.scale.y);
  }

  setHandlers(h: TableHandlers) {
    this.handlers = h;
  }

  /** Converts a seat to its place at the table relative to the human. */
  rel(seat: Seat): number {
    return ((seat - (this.model?.human ?? 0)) % 4 + 4) % 4;
  }

  /** How chunky the screen looks, from 0 (crisp, no glass) to 4 (very coarse). */
  setPixelLevel(level: number) {
    this.pixelLevel = Math.max(0, Math.min(4, Math.round(level)));
    if (!this.crt) return;
    const l = PIXEL_LEVELS[this.pixelLevel];
    this.sky.setResolution(l.sky);
    // Screen blocks follow the size of one card-art pixel on screen, so the
    // whole scene snaps to the same grid as the cards.
    const artPixel = 2 * this.root.scale.x;
    const res = typeof this.crt.resolution === "number" ? this.crt.resolution : this.app.renderer.resolution;
    const block = l.block > 0 ? Math.max(1.5, l.block * artPixel) * res : 1;
    this.crt.configure(block, l.curve, l.fringe);
  }

  private layout() {
    const { width, height } = this.app.screen;
    // The HTML top bar, whose height the stylesheet may shrink on small screens.
    const bar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--topbar-h"));
    // During a lesson the coach's strip sits under the bar: the table starts below it.
    const coach = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--coach-h"));
    const top = (Number.isFinite(bar) ? bar : 56) + 2 + (Number.isFinite(coach) ? coach : 0);
    // Upright screens get the tall table.
    const geometry = height - top > width * 1.15 ? TALL : WIDE;
    if (geometry !== G) {
      G = geometry;
      this.placeScenery();
    }
    document.documentElement.dataset.table = G.portrait ? "tall" : "wide";
    // Phones fold the small corner panels so they never cover the table.
    if (G.portrait || height < 560) document.documentElement.dataset.fold = "";
    else delete document.documentElement.dataset.fold;
    const s = Math.min(width / G.w, (height - top) / G.h);
    this.root.scale.set(s);
    this.base = { x: (width - G.w * s) / 2, y: top + (height - top - G.h * s) / 2 };
    this.root.position.copyFrom(this.base);
    this.sky.cover(width, height, { x: this.base.x + G.center.x * s, y: this.base.y + G.center.y * s, r: DIAL_R * s });
    this.weather.setAir({ left: -this.base.x / s, top: -this.base.y / s, right: (width - this.base.x) / s, bottom: (height - this.base.y) / s, ...G.center });
    this.setPixelLevel(this.pixelLevel);
    // Where the top of the human's hand is on screen, so HTML panels (the game
    // picker) can stop above it and never hide the cards.
    const handTop = this.base.y + (G.handAnchor[0].y - (CARD_H * G.handScale) / 2 - 14) * s;
    document.documentElement.style.setProperty("--hand-top", `${Math.round(handTop)}px`);
    // The table's top-right corner on screen and its scale, for the small
    // master's-games panel that sits in the empty corner above the right seat
    // (on the tall table, just under the opponents' row).
    const corner = { x: this.base.x + (G.w - 8) * s, y: this.base.y + (G.portrait ? 300 : 6) * s };
    const root = document.documentElement.style;
    // Where the line of strength goes: above the hand on the tall table, beside
    // it on the wide one.
    const line = G.portrait ? { x: 40, y: 796, w: 640 } : { x: 942, y: 512, w: 316 };
    const compact = !G.portrait && line.w * s < 190;
    const lineW = Math.max(line.w * s, compact || G.portrait ? Math.min(230, width - 16) : 0);
    let lineLeft = this.base.x + line.x * s + (line.w * s - lineW) / 2;
    let lineTop = this.base.y + line.y * s;
    // Small windows: the line needs more room than the corner has. Use the
    // edge of the screen if the hand leaves it free, else sit right above the hand.
    if (compact) {
      lineLeft = width - lineW - 8;
      const handEnd = this.base.x + (G.handAnchor[0].x + G.handSpread / 2 + CARD_W * G.handScale * 0.6) * s;
      if (lineLeft < handEnd) lineTop = handTop - 60;
    }
    // Notices go in the empty band between the far player and the cards in play.
    root.setProperty("--notice-top", `${Math.round(this.base.y + (G.portrait ? 366 : 162) * s)}px`);
    document.documentElement.dataset.line = compact ? "compact" : "";
    root.setProperty("--line-left", `${Math.round(Math.min(lineLeft, width - lineW - 8))}px`);
    root.setProperty("--line-top", `${Math.round(lineTop)}px`);
    root.setProperty("--line-width", `${Math.round(lineW)}px`);
    root.setProperty("--corner-right", `${Math.round(width - corner.x)}px`);
    root.setProperty("--corner-top", `${Math.round(corner.y)}px`);
    root.setProperty("--corner-scale", `${Math.max(0.72, Math.min(1.25, s)).toFixed(3)}`);
  }

  /** Fits the table to the window again (after the space above it changed). */
  refit() {
    this.layout();
  }

  /** The player's own plate grows with their face and name: never onto the cards, nor off the screen. */
  private placePlates() {
    this.plates.forEach((plate, rel) => {
      const p = G.platePos[rel];
      const x = rel !== 0 ? p.x : G.portrait ? Math.max(p.x, 14 + plate.reach) : Math.min(p.x, 296 - plate.reach);
      plate.position.set(x, p.y);
    });
  }

  /** Puts the fixed scenery and every card where the current geometry wants them. */
  private placeScenery() {
    this.astrolabe.position.copyFrom(G.center);
    this.beam.position.copyFrom(G.center);
    this.placeGlow();
    this.placePlates();
    const alpha = this.ladderGuide.alpha;
    for (const child of this.ladderGuide.removeChildren()) child.destroy();
    this.buildLadderGuide();
    this.ladderGuide.alpha = alpha;
    if (this.model) {
      this.currentTargets = this.targets(this.model);
      for (const [key, t] of this.currentTargets) {
        const sprite = this.sprites.get(key);
        if (!sprite) continue;
        gsap.killTweensOf([sprite, sprite.scale]);
        sprite.position.set(t.x, t.y);
        sprite.rotation = t.rotation;
        sprite.scale.set(t.scale);
        sprite.flip = t.faceUp ? 0 : 1;
      }
      this.alidadeAngle = Number.NaN;
      this.pointAt(this.model.toPlay);
      this.placeLastLight(this.model, 0);
    }
  }

  private placeGlow() {
    this.handGlow.position.set(G.handAnchor[0].x, G.handAnchor[0].y - 20);
    this.handGlow.width = G.handSpread + 250;
    this.handGlow.height = CARD_H * G.handScale * 2.3;
  }

  seatAnchor(seat: Seat): Point {
    return G.handAnchor[this.rel(seat)];
  }

  // ---------- scenery ----------

  private buildTwinkles() {
    for (let i = 0; i < 34; i++) {
      const s = new Sprite(this.starTexture);
      s.anchor.set(0.5);
      const r = Math.random;
      let x = 0, y = 0;
      do {
        x = -200 + r() * (G.w + 400);
        y = -120 + r() * (G.h + 240);
      } while (Math.hypot((x - G.center.x) / 1.6, y - G.center.y) < 240);
      s.position.set(x, y);
      s.scale.set(r() < 0.8 ? 0.5 : 1);
      s.alpha = 0;
      this.twinkleLayer.addChild(s);
      // Stepped blinking, like an old sprite animation.
      gsap.to(s, { alpha: 0.5 + r() * 0.5, duration: 1 + r() * 2.5, yoyo: true, repeat: -1, delay: r() * 3, ease: "steps(3)" });
    }
  }

  private scheduleShootingStar() {
    const fire = () => {
      this.shootingStar();
      setTimeout(fire, 9000 + Math.random() * 12000);
    };
    setTimeout(fire, 5000);
  }

  private shootingStar(from?: Point, to?: Point, bright = false) {
    const streak = new Sprite(this.streakTexture);
    streak.anchor.set(1, 0.5);
    if (bright) streak.scale.set(1.4);
    const a = from ?? { x: 100 + Math.random() * 900, y: -40 + Math.random() * 120 };
    const b = to ?? { x: a.x + 260 + Math.random() * 200, y: a.y + 140 + Math.random() * 100 };
    streak.position.copyFrom(a);
    streak.rotation = Math.atan2(b.y - a.y, b.x - a.x);
    streak.alpha = 0;
    this.twinkleLayer.addChild(streak);
    gsap
      .timeline()
      .to(streak, { alpha: 1, duration: 0.1 })
      .to(streak, { x: b.x, y: b.y, duration: bright ? 0.9 : 0.8, ease: "power1.in" }, 0)
      .to(streak, { alpha: 0, duration: 0.25 }, bright ? 0.7 : 0.55)
      .call(() => streak.destroy());
  }

  private buildAstrolabe() {
    const { base, turning } = dialTextures(this.theme.dial);
    this.limb = new Sprite(base);
    this.limb.anchor.set(0.5);
    this.rete = new Sprite(turning);
    this.rete.anchor.set(0.5);
    this.rete.alpha = this.theme.dial.alpha;
    this.alidade = new Sprite(
      pixelate(360, 33, 3, (ctx) => {
        ctx.translate(180, 16);
        ctx.fillStyle = P.goldDeep;
        ctx.beginPath();
        ctx.moveTo(-150, 0);
        ctx.lineTo(-10, -6);
        ctx.lineTo(150, -3);
        ctx.lineTo(174, 0);
        ctx.lineTo(150, 3);
        ctx.lineTo(-10, 6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = P.gold;
        ctx.fillRect(-10, -3, 170, 3);
        ctx.fillStyle = P.ink;
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = P.gold;
        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.fill();
      }),
    );
    this.alidade.anchor.set(0.5);
    this.alidade.rotation = this.alidadeAngle;
    this.astrolabe.addChild(this.limb, this.rete, this.alidade);
    this.astrolabe.position.copyFrom(G.center);
    // Hidden behind the menu; it fades in with the first deal.
    this.astrolabe.alpha = 0;
  }

  private pointAt(seat: Seat | null) {
    this.light(seat !== null && this.model?.phase === "playing");
    if (seat === null) return;
    const a = G.handAnchor[this.rel(seat)];
    let target = Math.atan2(a.y - G.center.y, a.x - G.center.x);
    // The beam reaches the player's cards.
    const reach = Math.hypot(a.x - G.center.x, a.y - G.center.y);
    gsap.to(this.beam, { width: reach, height: Math.max(150, reach * 0.42), duration: 0.6 * this.speed, ease: "power2.out" });
    if (Number.isNaN(this.alidadeAngle)) {
      this.alidadeAngle = target;
      gsap.killTweensOf([this.alidade, this.beam]);
      this.alidade.rotation = this.beam.rotation = target;
      return;
    }
    while (target - this.alidadeAngle > Math.PI) target -= Math.PI * 2;
    while (target - this.alidadeAngle < -Math.PI) target += Math.PI * 2;
    if (Math.abs(target - this.alidadeAngle) < 0.01) return;
    this.alidadeAngle = target;
    gsap.to([this.alidade, this.beam], { rotation: target, duration: 0.6 * this.speed, ease: "back.out(2.2)" });
  }

  /** The beam breathes while somebody is to play, and goes out between deals. */
  private light(on: boolean) {
    if (on === this.beamOn) return;
    this.beamOn = on;
    gsap.killTweensOf(this.beam, "alpha");
    if (on) gsap.fromTo(this.beam, { alpha: 0.7 }, { alpha: 1, duration: 0.9, yoyo: true, repeat: -1, ease: "steps(4)" });
    else gsap.to(this.beam, { alpha: 0, duration: 0.3 });
  }

  /**
   * The trick is decided: the card that takes it lights up while all four are
   * still in view. Its light goes out when the cards are collected.
   */
  showWinner(seat: Seat) {
    const card = this.model?.trick.find((x) => x.seat === seat)?.card;
    const s = card && this.sprites.get(card);
    if (!s) return;
    this.winLight.position.set(s.x, s.y);
    this.winLight.width = CARD_W * TRICK_SCALE * 3;
    this.winLight.height = CARD_H * TRICK_SCALE * 2.2;
    // A thick gold frame, like the card help's, turned with the card.
    const w = CARD_W * s.scale.x, h = CARD_H * s.scale.y;
    this.winFrame.clear()
      .roundRect(-w / 2 - 9, -h / 2 - 9, w + 18, h + 18, 9).fill(P.ink)
      .roundRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12, 8).fill(P.gold);
    this.winFrame.position.set(s.x, s.y);
    this.winFrame.rotation = s.rotation;
    gsap.killTweensOf([this.winLight, this.winFrame, this.winFrame.scale]);
    gsap.timeline()
      .fromTo(this.winLight, { alpha: 0 }, { alpha: 1, duration: 0.2, ease: "steps(3)" })
      .to(this.winLight, { alpha: 0.6, duration: 0.5, yoyo: true, repeat: -1, ease: "steps(3)" });
    gsap.fromTo(this.winFrame, { alpha: 0 }, { alpha: 1, duration: 0.15, ease: "steps(2)" });
    gsap.fromTo(this.winFrame.scale, { x: 1.25, y: 1.25 }, { x: 1, y: 1, duration: 0.45, ease: "back.out(3)" });
    // The other three step back into the shade.
    for (const { card: other } of this.model!.trick) {
      const o = this.sprites.get(other);
      if (o && other !== card) o.face.tint = 0x77719a;
    }
    s.face.tint = 0xffffff;
    s.kick(0.12);
    s.zIndex = 320;
  }

  /** After a language switch: redraw the words painted on the table. */
  relabel() {
    for (const child of this.ladderGuide.removeChildren()) child.destroy();
    this.buildLadderGuide();
  }

  private buildLadderGuide() {
    const w = 8 * G.ladderDX + 140, h = 4 * G.ladderDY + 60;
    const x0 = 100, y0 = 40;
    const guide = new Sprite(
      pixelate(w, h, 3, (ctx) => {
        SUITS.forEach((_, i) => {
          const y = y0 + i * G.ladderDY;
          ctx.fillStyle = "rgba(143,136,201,0.6)";
          ctx.fillRect(x0 - 16, y - 1.5, 7 * G.ladderDX + 32, 3);
        });
      }, 0.3),
    );
    guide.position.set(G.ladderCenter.x - 3.5 * G.ladderDX - x0, G.ladderCenter.y - 1.5 * G.ladderDY - y0);
    this.ladderGuide.addChild(guide);
    SUITS.forEach((suit, i) => {
      const y = G.ladderCenter.y + (i - 1.5) * G.ladderDY;
      const art = suitCanvas(suit);
      const glyph = new Sprite(pixelTextureFrom(art, art.width * 3));
      glyph.anchor.set(0.5);
      glyph.position.set(G.ladderCenter.x - 3.5 * G.ladderDX - 62, y);
      this.ladderGuide.addChild(glyph);
      // Each empty slot shows, in small type, which rank belongs there; a
      // placed card covers its label.
      LADDER_ORDER.forEach((rank, j) => {
        const jack = rank === "J";
        const t = pixelText(rank, { fontFamily: "Jersey 10", fontSize: jack ? 32 : 26, fill: jack ? P.gold : "#c9c3f0", letterSpacing: 1, shadow: 2 });
        t.anchor.set(0.5);
        t.position.set(G.ladderCenter.x + (j - 3.5) * G.ladderDX, y);
        this.ladderGuide.addChild(t);
      });
    });
    const label = pixelText(t("t.jacks"), { fontFamily: "Pixelify Sans", fontWeight: "700", fontSize: 13, fill: P.gold, letterSpacing: 2, shadow: 2 });
    label.anchor.set(0.5);
    label.position.set(G.ladderCenter.x + 0.5 * G.ladderDX, G.ladderCenter.y - 1.5 * G.ladderDY - (CARD_H * G.ladderScale) / 2 - 12);
    this.ladderGuide.addChild(label);
  }

  // ---------- layout of cards ----------

  private handPositions(model: TableModel): Map<Card, Target> {
    const ladder = model.contract === "jacks_ladder";
    const hand = sortHand(model.hand, ladder, !!model.help);
    const n = hand.length;
    const spacing = Math.min(G.handGap, G.handSpread / Math.max(n - 1, 1));
    const out = new Map<Card, Target>();
    const anchor = G.handAnchor[0];
    hand.forEach((card, i) => {
      const t = n > 1 ? i / (n - 1) - 0.5 : 0;
      const playable = model.playable?.includes(card) ?? false;
      const dim = model.playable !== null && !playable;
      // With only some cards allowed, those stand up out of the hand.
      const lift = playable && model.playable!.length < n ? 16 : 0;
      out.set(card, {
        x: anchor.x + (i - (n - 1) / 2) * spacing,
        y: anchor.y + t * t * 34 - lift,
        rotation: t * 0.22,
        scale: G.handScale,
        faceUp: true,
        z: 200 + i,
        playable,
        dim,
        sway: 1,
        verdict: model.help === "full" && playable && !ladder ? verdictOf(card, model.trick, model.hand) : null,
        cost: model.help ? cardCost(model.contract, card) : 0,
      });
    });
    return out;
  }

  private backPositions(seat: Seat, count: number): Target[] {
    const rel = this.rel(seat);
    const a = G.handAnchor[rel];
    const out: Target[] = [];
    for (let i = 0; i < count; i++) {
      const t = count > 1 ? i / (count - 1) - 0.5 : 0;
      const off = (i - (count - 1) / 2) * 15;
      const bow = t * t * 22;
      let x = a.x, y = a.y, rot = backRotation(rel);
      if (rel === 2 || G.portrait) {
        x -= off;
        y -= bow;
        rot -= t * 0.18;
      } else if (rel === 1) {
        y += off;
        x -= bow;
        rot += t * 0.18;
      } else {
        y += off;
        x += bow;
        rot -= t * 0.18;
      }
      out.push({ x, y, rotation: rot, scale: BACK_SCALE, faceUp: false, z: 100 + i, sway: 0.35 });
    }
    return out;
  }

  private ladderPosition(card: Card): Point {
    const row = SUITS.indexOf(suitOf(card));
    const col = LADDER_ORDER.indexOf(rankOf(card));
    return { x: G.ladderCenter.x + (col - 3.5) * G.ladderDX, y: G.ladderCenter.y + (row - 1.5) * G.ladderDY };
  }

  private targets(model: TableModel): Map<string, Target> {
    const out = new Map<string, Target>();
    for (const [card, t] of this.handPositions(model)) out.set(card, t);
    for (let seat = 0; seat < 4; seat++) {
      if (seat === model.human) continue;
      this.backPositions(seat, model.handSizes[seat]).forEach((t, i) => out.set(`back:${seat}:${i}`, t));
    }
    const best = model.help ? strongest(model.trick)?.card : undefined;
    model.trick.forEach(({ seat, card }, i) => {
      const p = G.trickPos[this.rel(seat)];
      const winning = card === best;
      out.set(card, {
        x: p.x, y: p.y, rotation: (hash(card) - 0.5) * 0.26, faceUp: true, sway: 0.6,
        scale: winning ? TRICK_SCALE * 1.1 : TRICK_SCALE,
        z: winning ? 310 : 300 + i,
        winning,
        // Another suit cannot win: it goes grey.
        dim: !!best && suitOf(card) !== suitOf(best),
        cost: model.help ? cardCost(model.contract, card) : 0,
        // What it costs is no secret: everybody sees the card. Diamonds (5) stay plain.
        burn: cardCost(model.contract, card) >= 60 ? 2 : cardCost(model.contract, card) >= 20 ? 1 : 0,
      });
    });
    model.ladder.forEach((card) => {
      out.set(card, { ...this.ladderPosition(card), rotation: 0, scale: G.ladderScale, faceUp: true, z: 50 + LADDER_ORDER.indexOf(rankOf(card)), sway: 0 });
    });
    // The last trick: small and face up in the winner's sky. Older ones are gone.
    if (model.lastTrick) {
      const rel = this.rel(model.lastTrick.winner);
      // The line of strength sits above the right-hand seat's: make room for it.
      const p = { x: G.skyPos[rel].x, y: G.skyPos[rel].y + (model.help && rel === RIGHT_SEAT && !G.portrait ? 26 : 0) };
      model.lastTrick.cards.forEach((card, i) => {
        out.set(card, { x: p.x + (i - 1.5) * 27, y: p.y, rotation: (i - 1.5) * 0.08, scale: LAST_SCALE, faceUp: true, z: 30 + i, sway: 0.25 });
      });
    }
    return out;
  }

  /** Where a card that is new to the table comes from. */
  private origin(key: string, model: TableModel, deal: boolean): Point {
    if (deal) return G.center;
    if (key.startsWith("back:")) return G.handAnchor[this.rel(Number(key.split(":")[1]))];
    const inTrick = model.trick.find((t) => t.card === key);
    if (inTrick) return G.handAnchor[this.rel(inTrick.seat)];
    if (model.ladder.includes(key)) return this.lastLadderOrigin ?? G.center;
    if (model.lastTrick?.cards.includes(key)) return G.center;
    return G.handAnchor[0];
  }

  private makeSprite(key: string, card: Card | null): CardSprite {
    const s = new CardSprite(key, card, this.textures, this.shadowTexture);
    if (card) {
      s.face.eventMode = "static";
      s.face.on("pointertap", () => {
        const t = this.currentTargets.get(key);
        if (t && this.model?.hand.includes(card)) this.handlers.onCardTap(card, !!t.playable);
        else if (t && this.model?.lastTrick?.cards.includes(card)) this.handlers.onLastTrickTap();
      });
      s.face.on("pointerover", () => {
        const t = this.currentTargets.get(key);
        if (t && this.model?.lastTrick?.cards.includes(card) && !this.model.trick.some((x) => x.card === card)) {
          s.face.cursor = "zoom-in";
          gsap.to(s, { hover: 0.6, duration: 0.3, ease: "back.out(2.5)" });
          return;
        }
        s.face.cursor = "pointer";
        if (!t || !this.model?.hand.includes(card)) return;
        gsap.to(s, { hover: t.playable ? 1 : 0.25, duration: 0.35, ease: "back.out(2.5)" });
        s.zIndex = 500;
      });
      s.face.on("pointermove", (e: FederatedPointerEvent) => {
        if (s.hover <= 0) return;
        const local = e.getLocalPosition(s.face);
        s.tiltX = Math.max(-1, Math.min(1, local.x / (CARD_W / 2)));
        s.tiltY = Math.max(-1, Math.min(1, local.y / (CARD_H / 2)));
      });
      s.face.on("pointerout", () => {
        const t = this.currentTargets.get(key);
        gsap.to(s, { hover: 0, tiltX: 0, tiltY: 0, duration: 0.45, ease: "elastic.out(1, 0.5)" });
        if (t) s.zIndex = t.z;
      });
    }
    this.cardLayer.addChild(s);
    this.sprites.set(key, s);
    return s;
  }

  /** Moves a sprite along a gentle arc. */
  private orbit(tl: gsap.core.Timeline, s: Container, to: Point, duration: number, at: number, bend = 0.22) {
    const from = { x: s.x, y: s.y };
    let cx = 0, cy = 0;
    const p = { t: 0 };
    tl.to(p, {
      t: 1,
      duration,
      ease: "power3.out",
      onStart: () => {
        if (s.destroyed) return;
        from.x = s.x;
        from.y = s.y;
        const dx = to.x - from.x, dy = to.y - from.y;
        const dist = Math.hypot(dx, dy) || 1;
        const mx = (from.x + to.x) / 2, my = (from.y + to.y) / 2;
        let nx = -dy / dist, ny = dx / dist;
        if ((mx - G.center.x) * nx + (my - G.center.y) * ny < 0) {
          nx = -nx;
          ny = -ny;
        }
        cx = mx + nx * dist * bend;
        cy = my + ny * dist * bend;
      },
      onUpdate: () => {
        if (s.destroyed) return; // the player left mid-flight
        const t = p.t, u = 1 - t;
        s.x = u * u * from.x + 2 * u * t * cx + t * t * to.x;
        s.y = u * u * from.y + 2 * u * t * cy + t * t * to.y;
      },
    }, at);
  }

  /** Spirals a sprite around the table centre into the winner's sky. */
  private spiral(tl: gsap.core.Timeline, s: Container, to: Point, duration: number, at: number) {
    const p = { t: 0 };
    let a0 = 0, r0 = 0, a1 = 0;
    const a1raw = Math.atan2(to.y - G.center.y, (to.x - G.center.x) / 1.25);
    const r1 = Math.hypot((to.x - G.center.x) / 1.25, to.y - G.center.y);
    tl.to(p, {
      t: 1,
      duration,
      ease: "power2.inOut",
      onStart: () => {
        if (s.destroyed) return;
        a0 = Math.atan2(s.y - G.center.y, (s.x - G.center.x) / 1.25);
        r0 = Math.hypot((s.x - G.center.x) / 1.25, s.y - G.center.y);
        a1 = a1raw;
        while (a1 < a0 + Math.PI * 0.6) a1 += Math.PI * 2;
        while (a1 > a0 + Math.PI * 2.6) a1 -= Math.PI * 2;
      },
      onUpdate: () => {
        if (s.destroyed) return;
        const t = p.t;
        const a = a0 + (a1 - a0) * t;
        const r = r0 + (r1 - r0) * t;
        s.x = G.center.x + Math.cos(a) * r * 1.25;
        s.y = G.center.y + Math.sin(a) * r;
      },
    }, at);
  }

  /**
   * Moves every card to where `model` says it is. Resolves when the motion ends.
   * `deal: true` gathers the old cards and deals new hands from the astrolabe.
   */
  async render(model: TableModel, opts: { deal?: boolean } = {}): Promise<void> {
    const prev = this.model;
    this.model = model;
    this.handlers.onModel?.(model);
    const sp = this.speed;

    if (opts.deal && this.sprites.size > 0) {
      const gather = gsap.timeline();
      for (const s of this.sprites.values()) {
        const d = Math.random() * 0.15 * sp;
        gather.to(s, { x: G.center.x, y: G.center.y, alpha: 0, rotation: 0, duration: 0.4 * sp, ease: "back.in(1.6)" }, d);
        gather.to(s.scale, { x: 0.05, y: 0.05, duration: 0.4 * sp, ease: "back.in(1.6)" }, d);
      }
      await finished(gather);
      for (const s of this.sprites.values()) discard(s);
      this.sprites.clear();
    }
    const tl = gsap.timeline();
    const targets = this.targets(model);
    this.currentTargets = targets;

    // Deal order: packets of four starting with the master, twice round.
    const dealDelay = new Map<string, number>();
    if (opts.deal) {
      const order: string[] = [];
      const hand = sortHand(model.hand, model.contract === "jacks_ladder", !!model.help);
      for (let round = 0; round < 2; round++) {
        for (let k = 0; k < 4; k++) {
          const seat = (model.master + k) % 4;
          for (let c = 0; c < 4; c++) {
            const idx = round * 4 + c;
            if (seat === model.human) {
              if (hand[idx]) order.push(hand[idx]);
            } else order.push(`back:${seat}:${idx}`);
          }
        }
      }
      order.forEach((key, i) => dealDelay.set(key, i * 0.034 * sp));
    }

    // Cards leaving: an older last trick bursts into pixel dust.
    for (const [key, s] of this.sprites) {
      if (targets.has(key)) continue;
      this.sprites.delete(key);
      if (prev && !key.startsWith("back:") && prev.lastTrick?.cards.includes(key)) {
        s.zIndex = 10;
        tl.to(s, { alpha: 0, rotation: s.rotation + 0.6, duration: 0.4 * sp, ease: "back.in(2)" }, 0);
        tl.to(s.scale, { x: 0.02, y: 0.02, duration: 0.4 * sp, ease: "back.in(2)" }, 0);
        const p = { x: s.x, y: s.y };
        tl.call(() => this.dust(p, 6), [], 0.35 * sp);
        tl.call(() => discard(s), [], 0.4 * sp);
      } else {
        discard(s);
      }
    }

    for (const [key, t] of targets) {
      let s = this.sprites.get(key);
      const isNew = !s;
      if (!s) {
        const card = key.startsWith("back:") ? null : key;
        s = this.makeSprite(key, card);
        const o = this.origin(key, model, !!opts.deal);
        s.position.set(o.x, o.y);
        s.flip = opts.deal || key.startsWith("back:") || !prev?.hand.includes(key) ? 1 : 0;
        s.scale.set(opts.deal ? 0.08 : BACK_SCALE);
        s.rotation = opts.deal ? Math.random() * 6 : (key.startsWith("back:") ? backRotation(this.rel(Number(key.split(":")[1]))) : 0);
        if (opts.deal) s.alpha = 0;
      }
      const sprite = s;
      if (sprite.hover === 0) sprite.zIndex = t.z;
      sprite.sway = t.sway;
      const delay = dealDelay.get(key) ?? 0;
      const wasInTrick = prev?.trick.some((x) => x.card === key) ?? false;
      const toSky = wasInTrick && !!model.lastTrick?.cards.includes(key) && model.trick.length === 0;
      const toTrick = !wasInTrick && model.trick.some((x) => x.card === key);
      const toLadder = !prev?.ladder.includes(key) && model.ladder.includes(key);
      const dur = (toSky ? 0.8 : isNew ? 0.5 : 0.34) * sp;
      if (opts.deal) tl.to(sprite, { alpha: 1, duration: 0.1 }, delay);
      if (toSky) {
        sprite.zIndex = 400;
        this.spiral(tl, sprite, t, dur, delay);
        tl.call(() => {
          if (!sprite.destroyed) sprite.zIndex = t.z;
        }, [], delay + dur);
      } else if (isNew || Math.hypot(sprite.x - t.x, sprite.y - t.y) > 30) {
        this.orbit(tl, sprite, t, dur, delay, opts.deal ? 0.35 : 0.2);
      } else {
        tl.to(sprite, { x: t.x, y: t.y, duration: dur, ease: "back.out(1.6)" }, delay);
      }
      tl.to(sprite, { rotation: t.rotation, duration: dur, ease: "back.out(1.4)" }, delay);
      tl.to(sprite.scale, { x: t.scale, y: t.scale, duration: dur, ease: "back.out(1.8)" }, delay);
      const flip = t.faceUp ? 0 : 1;
      if (sprite.flip !== flip) tl.to(sprite, { flip, duration: Math.min(dur, 0.36 * sp), ease: "none" }, delay + (opts.deal ? dur * 0.55 : 0));
      // Landing: a little punch and a puff of pixel dust.
      if (toTrick || toLadder) {
        tl.call(() => {
          if (sprite.destroyed) return;
          sprite.kick();
          this.dust({ x: t.x, y: t.y + (toLadder ? 0 : 40) }, 5);
        }, [], delay + dur * 0.85);
      }
      // A hand card that cannot be played sinks into the night; a losing card
      // on the table only steps back, since it may still cost points.
      const inHand = model.hand.includes(key);
      sprite.face.tint = t.dim ? (inHand ? 0x615a88 : 0xa29cc0) : 0xffffff;
      sprite.help(t.verdict ?? null, t.cost ?? 0, !!t.winning, inHand && !!t.dim);
      sprite.burning(t.burn ?? 0);
      sprite.face.cursor = t.playable ? "pointer" : "default";
    }

    // Whoever took the trick: their plate flashes as the cards arrive.
    const taken = !!prev?.trick.length && !model.trick.length && model.lastTrick && model.lastTrick !== prev.lastTrick;
    if (prev?.trick.length && !model.trick.length) {
      gsap.killTweensOf([this.winLight, this.winFrame]);
      gsap.to([this.winLight, this.winFrame], { alpha: 0, duration: 0.2 * sp });
    }
    if (taken) tl.call(() => this.plates[this.rel(model.lastTrick!.winner)]?.flare(), [], 0.75 * sp);
    this.placeLastLight(model, taken ? 0.7 * sp : 0);

    this.sky.setMood("calm");
    this.renderPlates(model);
    this.pointAt(model.toPlay);
    this.setGame(model.contract, progressOf(model));
    const ladder = model.contract === "jacks_ladder";
    gsap.to(this.ladderGuide, { alpha: ladder ? 1 : 0, duration: 0.4 });
    gsap.to(this.astrolabe, { alpha: ladder ? 0.2 : 1, duration: 0.5, overwrite: true });

    await finished(tl);
  }

  /**
   * The place this game is played in. A new one opens out of the astrolabe;
   * after that the place only grows older with the tricks.
   */
  private setGame(game: Contract | null, progress = 0) {
    document.documentElement.dataset.game = game ?? "";
    if (game === this.game) {
      if (game && progress !== this.progress) this.sky.advance((this.progress = progress));
      return;
    }
    this.game = game;
    this.progress = progress;
    this.theme = themeOf(game);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.sky.show(game, this.theme.edge, progress, still);
    this.weather.set(this.theme.air);
    gsap.to(this.twinkleLayer, { alpha: this.theme.open ? 1 : 0, duration: 0.8 });
    this.turnDial(still);
    if (game && !still) this.crt.spike(2);
    if (game === "la_grande" && !still) this.darken();
  }

  /** The astrolabe turns over like a coin and shows the new game's engraving. */
  private turnDial(still: boolean) {
    const show = () => {
      const { base, turning } = dialTextures(this.theme.dial);
      this.limb.texture = base;
      this.rete.texture = turning;
      this.rete.alpha = this.theme.dial.alpha;
      this.rete.rotation = 0;
    };
    gsap.killTweensOf(this.astrolabe.scale);
    if (still) {
      this.astrolabe.scale.set(1);
      return show();
    }
    gsap
      .timeline()
      .to(this.astrolabe.scale, { x: 0.02, duration: 0.22, ease: "power2.in" })
      .call(show)
      .to(this.astrolabe.scale, { x: 1, duration: 0.6, ease: "back.out(1.8)" });
  }

  /** La Grande arrives: the light goes, the ground shakes, and the stars fall inward. */
  private darken() {
    this.sky.flash("#030108", 0.92);
    this.shake(9);
    this.crt.spike(7);
    const { x, y } = G.center;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, far = 620 + Math.random() * 160;
      setTimeout(() => {
        if (this.game !== "la_grande") return;
        this.shootingStar({ x: x + Math.cos(a) * far, y: y + Math.sin(a) * far }, { x: x + Math.cos(a) * 200, y: y + Math.sin(a) * 200 }, true);
      }, 250 + i * 55);
    }
  }

  /** A soft glow behind the last trick, in the sky of whoever took it. */
  private placeLastLight(model: TableModel, delay: number) {
    const cards = model.lastTrick?.cards ?? [];
    const t = cards.map((c) => this.currentTargets.get(c)).filter((x) => !!x);
    gsap.killTweensOf(this.lastLight);
    if (!t.length) {
      gsap.to(this.lastLight, { alpha: 0, duration: 0.2 });
      return;
    }
    const x = t.reduce((a, b) => a + b.x, 0) / t.length, y = t[0].y;
    gsap.timeline({ delay })
      .set(this.lastLight, { x, y, width: 27 * 3 + CARD_W * LAST_SCALE + 90, height: CARD_H * LAST_SCALE + 70 })
      .to(this.lastLight, { alpha: 0.85, duration: 0.3, ease: "steps(3)" });
  }

  /** Light under the hand while the player is to act. */
  private glow(on: boolean) {
    if (on === this.glowing) return;
    this.glowing = on;
    gsap.killTweensOf(this.handGlow);
    if (on) gsap.fromTo(this.handGlow, { alpha: 1 }, { alpha: 0.6, duration: 0.8, yoyo: true, repeat: -1, ease: "steps(5)" });
    else gsap.to(this.handGlow, { alpha: 0, duration: 0.25 });
  }

  private renderPlates(model: TableModel) {
    const ladder = model.contract === "jacks_ladder";
    // The player's own plate opens the face maker, where that is allowed.
    const own = this.plates[0], asks = !!this.handlers.canAskFace?.();
    own.invite = asks;
    own.eventMode = asks ? "static" : "passive";
    own.cursor = asks ? "pointer" : "default";
    for (let seat = 0; seat < 4; seat++) {
      const plate = this.plates[this.rel(seat)];
      plate.visible = true;
      const out = model.finished.indexOf(seat);
      const tags: string[] = [];
      if (out >= 0) tags.push(out === 0 ? t("t.out1") : t("t.out2"));
      if (model.master === seat && !model.hideMaster) tags.push(t("t.master"));
      if (model.dealer === seat && out < 0 && model.phase !== "playing") tags.push(t("t.dealer"));
      const lit = ladder ? 8 - model.handSizes[seat] : model.tricksWon[seat];
      plate.update(
        model.names[seat],
        model.totals[seat],
        model.phase === "playing" ? lit : 0,
        tags,
        model.toPlay === seat && model.phase !== "finished",
        model.marks[seat],
        model.master === seat && !model.hideMaster,
        seat === model.human ? t("t.turn") : "",
        model.faces[seat],
      );
    }
    this.placePlates();
    this.glow(model.toPlay === model.human && model.playable !== null);
  }

  // ---------- effects ----------

  private dust(p: Point, n = 7) {
    for (let i = 0; i < n; i++) {
      const s = new Graphics().rect(-3, -3, 6, 6).fill(hex(this.theme.dust[Math.random() < 0.5 ? 0 : 1]));
      s.position.set(p.x, p.y);
      this.fxLayer.addChild(s);
      const a = Math.random() * Math.PI * 2, d = 24 + Math.random() * 40;
      gsap.to(s, {
        x: p.x + Math.cos(a) * d,
        y: p.y + Math.sin(a) * d - 10,
        alpha: 0,
        duration: 0.6 + Math.random() * 0.4,
        ease: "power3.out",
        onComplete: () => s.destroy(),
      });
      gsap.to(s.scale, { x: 0.3, y: 0.3, duration: 0.8, ease: "steps(3)" });
    }
  }

  /** Shakes the whole table: a decaying sine. */
  shake(amplitude: number) {
    this.shakeState.amp = Math.max(this.shakeState.amp, amplitude);
    this.shakeState.t = 0;
  }

  /** Feedback when a trick lands with points in it (bigger for K♥ / 8♣). */
  impact(points: number) {
    if (points > 0) this.weather.burst(G.center.x, G.center.y, points >= 60 ? 1.5 : points >= 20 ? 1 : 0.5);
    if (points >= 60) {
      this.shake(14);
      this.crt.spike(5);
      this.sky.flash("#e8364f", 0.5);
    } else if (points >= 20) {
      this.shake(7);
      this.crt.spike(2.5);
      this.sky.flash("#e8364f", 0.25);
    } else if (points > 0) {
      this.shake(3);
      this.crt.spike(1.4);
    }
  }

  /** Brief text bursting from a seat: "Pass", "Out!". */
  floatText(seat: Seat, text: string, color: string = P.goldPale, size = 40) {
    const p = G.platePos[this.rel(seat)];
    const t = pixelText(text, { fontFamily: "Jersey 10", fontSize: size, fill: color, letterSpacing: 1, shadow: 4 });
    t.anchor.set(0.5);
    const rel = this.rel(seat);
    t.position.set(p.x + (rel === 1 ? 50 : rel === 3 ? -50 : 0), p.y - 76);
    t.scale.set(0.2);
    t.rotation = (Math.random() - 0.5) * 0.3;
    this.fxLayer.addChild(t);
    gsap
      .timeline()
      .to(t.scale, { x: 1, y: 1, duration: 0.45 * this.speed, ease: "elastic.out(1.1, 0.45)" })
      .to(t, { rotation: 0, duration: 0.3 * this.speed }, 0)
      .to(t, { alpha: 0, y: t.y - 30, duration: 0.4 * this.speed, delay: 0.6 * this.speed, ease: "steps(4)" })
      .call(() => t.destroy());
  }

  /** Someone took all 32 cards: shooting stars, a gold flash, the screen jolts. */
  celebrate(seat: Seat) {
    const p = G.platePos[this.rel(seat)];
    this.sky.flash("#ffc23d", 0.55);
    this.crt.spike(6);
    this.shake(16);
    for (let i = 0; i < 8; i++) {
      setTimeout(() => {
        const from = { x: p.x - 300 + Math.random() * 200, y: p.y - 260 - Math.random() * 80 };
        this.shootingStar(from, { x: p.x + (Math.random() - 0.5) * 60, y: p.y - 20 }, true);
      }, i * 110);
    }
    setTimeout(() => this.dust(p, 18), 900);
  }

  /** A rival's passing mood. Seats with people have no face. */
  feel(seat: Seat, mood: FaceMood, ms: number) {
    this.plates[this.rel(seat)].feel(mood, ms);
  }

  /**
   * Where a rival's speech bubble hangs, in screen pixels, clear of the cards in
   * play and of notices: under the plates at the sides, beside the far one, and
   * on the tall table above them, over the face-down cards. The point is the
   * tip of its tail, by the face; `room` is the width left before the cards.
   * The player's own (online, where friends react) is over their plate.
   */
  speechSpot(seat: Seat): { x: number; y: number; side: "under" | "beside" | "over"; room: number } {
    const rel = this.rel(seat), p = G.platePos[rel], s = this.root.scale.x;
    const at = (x: number, y: number) => ({ x: Math.round(this.base.x + x * s), y: Math.round(this.base.y + y * s) });
    const half = this.plates[rel].reach, face = p.x - half + FACE_W / 2 + 6;
    const trick = G.trickPos[rel].x, free = CARD_W * TRICK_SCALE * 0.6;
    const room = (rel === RIGHT_SEAT ? face - trick - free : trick - free - face) * s;
    if (G.portrait || rel === 0) return { ...at(face, p.y - 12), side: "over", room: Infinity };
    return rel === 2 ? { ...at(p.x + half, p.y + 26), side: "beside", room: Infinity } : { ...at(face, p.y + 76), side: "under", room };
  }

  /** A short shake on a card the human may not play. */
  shakeCard(card: Card) {
    const s = this.sprites.get(card);
    const t = this.currentTargets.get(card);
    if (!s || !t) return;
    gsap.fromTo(s, { x: t.x - 10 }, { x: t.x, duration: 0.5, ease: "elastic.out(1.4, 0.25)" });
    this.crt.spike(1.5);
  }

  /** Lifts a card to suggest it (hint). */
  pulse(card: Card) {
    const s = this.sprites.get(card);
    const t = this.currentTargets.get(card);
    if (!s || !t) return;
    gsap.timeline().to(s, { hover: 0.8, duration: 0.25, ease: "back.out(3)" }).to(s, { hover: 0.4, duration: 0.35, yoyo: true, repeat: 3, ease: "sine.inOut" }).to(s, { hover: 0, duration: 0.3 });
    s.kick(0.15);
    this.dust({ x: t.x, y: t.y - 90 }, 8);
  }

  /**
   * The draw for the first master. The deck is spread face down across the
   * table; in turn, each player still drawing takes a card from it (the bots
   * reach for one, the human clicks one) and lays it in front of them. Then
   * the cards turn over one by one. Ties draw again from what is left.
   * The cards themselves were decided by the engine; which back the human
   * clicks makes no difference, just as with a shuffled deck.
   */
  async playDraw(rounds: (Card | null)[][], master: Seat, names: string[], human: Seat, autoPickMs = 0) {
    const sp = this.speed;
    const layer = new Container();
    layer.sortableChildren = true;
    this.cardLayer.addChild(layer);
    const labels = new Container();
    this.fxLayer.addChild(labels);
    let cancelled = false;
    /**
     * Takes a card off the table. It is detached rather than destroyed, so a
     * tween that is still queued on it can never touch a destroyed object;
     * the garbage collector frees it.
     */
    const scrap = (x: CardSprite) => {
      gsap.killTweensOf([x, x.body, x.scale]);
      x.removeFromParent();
    };
    const scrapAll = () => {
      for (const x of [...layer.children]) scrap(x as CardSprite);
      gsap.killTweensOf([layer, ...labels.children]);
      layer.removeFromParent();
      labels.removeFromParent();
    };
    this.drawAbort = () => {
      cancelled = true;
      scrapAll();
    };
    const wait = (ms: number) => sleep(ms * sp);
    for (let seat = 0; seat < 4; seat++) {
      const plate = this.plates[this.rel(seat)];
      plate.visible = true;
      plate.update(names[seat], 0, 0, [], false);
    }

    // The spread: every card face down in a gentle arc.
    const spread: CardSprite[] = [];
    const slot = (i: number, n: number) => {
      const t = n > 1 ? i / (n - 1) - 0.5 : 0;
      return { x: G.center.x + t * G.spreadWidth, y: G.center.y - 12 + t * t * 70, rotation: t * 0.5 };
    };
    const relayout = (duration: number) => {
      spread.forEach((s, i) => {
        const p = slot(i, spread.length);
        s.zIndex = i;
        gsap.to(s, { x: p.x, y: p.y, rotation: p.rotation, duration, ease: "power2.out" });
      });
    };
    for (let i = 0; i < 32; i++) {
      const s = new CardSprite(`spread:${i}`, null, this.textures, this.shadowTexture);
      s.position.copyFrom(G.center);
      s.scale.set(BACK_SCALE);
      s.zIndex = i;
      layer.addChild(s);
      spread.push(s);
    }
    const title = pixelText(t("t.draw"), { fontFamily: "Jersey 10", fontSize: 44, fill: P.gold, letterSpacing: 2, shadow: 4 });
    title.anchor.set(0.5);
    title.position.set(G.center.x, G.center.y - 110);
    title.scale.set(0.3);
    labels.addChild(title);
    gsap.to(title.scale, { x: 1, y: 1, duration: 0.5 * sp, ease: "elastic.out(1.1, 0.5)" });
    const opening = gsap.timeline();
    spread.forEach((s, i) => {
      const p = slot(i, spread.length);
      opening.to(s, { x: p.x, y: p.y, rotation: p.rotation, duration: 0.4 * sp, ease: "back.out(1.6)" }, i * 0.018 * sp);
    });
    await finished(opening);
    if (cancelled) return;

    const strength = (c: Card) => TRICK_ORDER.indexOf(rankOf(c));
    const prompt = pixelText(t("t.yourTurn"), { fontFamily: "Jersey 10", fontSize: 34, fill: P.cyan, letterSpacing: 1, shadow: 3 });
    prompt.anchor.set(0.5);
    prompt.position.set(G.center.x, G.center.y + 80);
    prompt.visible = false;
    labels.addChild(prompt);

    /**
     * Waits for the human to click one of the spread cards. Online, a card is
     * taken for them after `autoPickMs`, so nobody waits on a player who looked away.
     */
    const humanPick = () =>
      new Promise<number>((resolve) => {
        prompt.visible = true;
        const pulse = gsap.to(prompt, { alpha: 0.45, duration: 0.5, yoyo: true, repeat: -1, ease: "steps(3)" });
        const timer = autoPickMs > 0 ? window.setTimeout(() => done(Math.floor(Math.random() * spread.length)), autoPickMs) : 0;
        const done = (i: number) => {
          window.clearTimeout(timer);
          pulse.kill();
          prompt.visible = false;
          prompt.alpha = 1;
          spread.forEach((s) => {
            s.face.removeAllListeners();
            s.face.eventMode = "auto";
            gsap.to(s.body, { y: 0, duration: 0.15 });
          });
          resolve(i);
        };
        spread.forEach((s) => {
          s.face.eventMode = "static";
          s.face.cursor = "pointer";
          s.face.on("pointerover", () => gsap.to(s.body, { y: -26, duration: 0.18, ease: "back.out(3)" }));
          s.face.on("pointerout", () => gsap.to(s.body, { y: 0, duration: 0.25, ease: "power2.out" }));
          s.face.on("pointertap", () => done(spread.indexOf(s)));
        });
      });

    for (let r = 0; r < rounds.length; r++) {
      const round = rounds[r];
      setText(title, r === 0 ? t("t.draw") : t("t.tieAgain"));
      gsap.fromTo(title, { alpha: 0 }, { alpha: 1, duration: 0.25 * sp, ease: "steps(3)" });
      const drawn: { seat: Seat; card: Card; s: CardSprite }[] = [];
      // Clockwise from the human, among the players still drawing.
      for (let k = 0; k < 4; k++) {
        const seat = (human + k) % 4;
        const card = round[seat];
        if (!card) continue;
        let i: number;
        if (seat === human) {
          i = await humanPick();
        } else {
          // A bot's hand hovers over the spread, then takes one.
          i = Math.floor(Math.random() * spread.length);
          const near = Math.min(spread.length - 1, Math.max(0, i + (Math.random() < 0.5 ? -2 : 2)));
          await finished(gsap.timeline().to(spread[near].body, { y: -14, duration: 0.16 * sp }).to(spread[near].body, { y: 0, duration: 0.16 * sp }));
          await finished(gsap.timeline().to(spread[i].body, { y: -22, duration: 0.18 * sp, ease: "back.out(3)" }));
          await wait(120);
        }
        if (cancelled) return;
        const from = spread.splice(i, 1)[0];
        const s = new CardSprite(`draw:${r}:${seat}`, card, this.textures, this.shadowTexture);
        s.position.copyFrom(from.position);
        s.rotation = from.rotation;
        s.body.y = from.body.y;
        s.scale.set(BACK_SCALE);
        s.zIndex = 100 + drawn.length;
        layer.addChild(s);
        scrap(from);
        const to = G.drawPos[this.rel(seat)];
        relayout(0.35 * sp);
        await finished(
          gsap
            .timeline()
            .to(s.body, { y: 0, duration: 0.3 * sp }, 0)
            .to(s, { x: to.x, y: to.y, rotation: (Math.random() - 0.5) * 0.16, duration: 0.5 * sp, ease: "power2.inOut" }, 0)
            .to(s.scale, { x: TRICK_SCALE, y: TRICK_SCALE, duration: 0.5 * sp, ease: "power2.inOut" }, 0),
        );
        s.kick(0.12);
        drawn.push({ seat, card, s });
        if (cancelled) return;
      }
      // Turn them over, one by one.
      await wait(250);
      for (const d of drawn) {
        await finished(gsap.timeline().to(d.s, { flip: 0, duration: 0.3 * sp, ease: "none" }));
        await wait(260);
        if (cancelled) return;
      }
      const best = Math.max(...drawn.map((d) => strength(d.card)));
      const top = drawn.filter((d) => strength(d.card) === best);
      for (const d of drawn) {
        if (top.includes(d)) d.s.kick(0.25);
        else gsap.to(d.s, { alpha: 0.35, duration: 0.3 * sp });
      }
      if (top.length > 1) {
        for (const d of top) this.floatText(d.seat, t("t.tie"), P.cyan, 34);
        this.crt.spike(2);
      } else {
        this.floatText(master, t("t.masterBang"), P.gold, 42);
        this.sky.flash("#ffc23d", 0.3);
        this.crt.spike(3);
      }
      await wait(1400);
      if (cancelled) return;
      const out = gsap.timeline();
      for (const d of drawn) out.to(d.s, { alpha: 0, y: d.s.y - 20, duration: 0.3 * sp, ease: "steps(4)" }, 0);
      await finished(out);
      for (const d of drawn) scrap(d.s);
    }
    const end = gsap.timeline();
    end.to(title, { alpha: 0, duration: 0.25 * sp, ease: "steps(3)" }, 0);
    spread.forEach((s, i) => end.to(s, { x: G.center.x, y: G.center.y, rotation: 0, duration: 0.35 * sp, ease: "power2.in" }, i * 0.01 * sp));
    end.to(layer, { alpha: 0, duration: 0.2 * sp }, ">-0.1");
    await finished(end);
    if (!cancelled) scrapAll();
    this.drawAbort = null;
  }

  /** The menu has its own sky colours. */
  menu() {
    this.setGame(null);
    this.sky.setMood("menu");
  }

  clear() {
    this.drawAbort?.();
    this.drawAbort = null;
    for (const s of this.sprites.values()) discard(s);
    this.sprites.clear();
    this.plates.forEach((p) => (p.visible = false));
    this.glow(false);
    this.ladderGuide.alpha = 0;
    gsap.to(this.astrolabe, { alpha: 0, duration: 0.4 });
    this.model = null;
  }
}

/**
 * Removes a card for good. Any tween still moving it stops first, or GSAP would
 * touch a destroyed sprite. One target at a time: given a list, GSAP lets a
 * tween of only one of them start before it stops it.
 */
function discard(s: CardSprite) {
  if (s.destroyed) return;
  for (const part of [s, s.body, s.scale]) gsap.killTweensOf(part);
  s.destroy({ children: true });
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Resolves when a timeline ends, or after its duration plus a margin if frames
 * stop (a hidden tab), so a stalled animation can never stall the game.
 */
function finished(tl: gsap.core.Timeline): Promise<void> {
  const total = tl.duration();
  if (total === 0) {
    tl.progress(1);
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      tl.progress(1);
      resolve();
    };
    const timer = setTimeout(finish, total * 1000 + 400);
    tl.eventCallback("onComplete", finish);
  });
}

/** A hard, offset shadow: a flat dark card shape, no blur. */
function makeShadowTexture(): Texture {
  const p = Pix.make(70, 98);
  p.ctx.fillStyle = "rgba(5,3,14,0.75)";
  p.ctx.fillRect(1, 0, 68, 98);
  p.ctx.fillRect(0, 1, 70, 96);
  return pixelTextureFrom(p.canvas, CARD_W);
}
