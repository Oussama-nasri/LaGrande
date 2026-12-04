// The table: a night-sky star chart drawn with PixiJS. A brass astrolabe sits
// in the middle and its needle points at whoever is to play; each player is a
// constellation whose stars light up as they win tricks.
//
// Rendering is declarative: `render(model)` works out where every card should
// be and tweens each sprite there with GSAP along curved paths, so the table
// can never drift from the engine's state.
import { Application, CanvasSource, Container, Graphics, Sprite, Text, Texture } from "pixi.js";
import gsap from "gsap";
import type { Card, Seat } from "../engine/protocol";
import type { TableModel } from "../game/model";
import { LADDER_ORDER, SUITS, rankOf, sortHand, suitOf, type SuitLetter } from "../game/cards";
import { CARD_H, CARD_W, GOLD, GOLD_HI, cardTextures, drawSuit, sparkle, type CardTextures } from "./cardArt";

/** Design resolution; the whole table is scaled to fit the window. */
export const DESIGN_W = 1280;
export const DESIGN_H = 800;

type Point = { x: number; y: number };

interface Target {
  x: number;
  y: number;
  rotation: number;
  scale: number;
  faceUp: boolean;
  z: number;
  playable?: boolean;
  dim?: boolean;
}

const HAND_SCALE = 0.52;
const BACK_SCALE = 0.3;
const TRICK_SCALE = 0.44;
const LADDER_SCALE = 0.28;
const LAST_SCALE = 0.2;

const CENTER: Point = { x: 640, y: 392 };
/** Positions by relative seat: 0 = you (bottom), 1 = left, 2 = top, 3 = right. */
const HAND_ANCHOR: Point[] = [{ x: 640, y: 690 }, { x: 84, y: 400 }, { x: 640, y: 64 }, { x: 1196, y: 400 }];
const HAND_ROTATION = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
const TRICK_POS: Point[] = [{ x: 640, y: 474 }, { x: 546, y: 392 }, { x: 640, y: 310 }, { x: 734, y: 392 }];
const PLATE_POS: Point[] = [{ x: 228, y: 724 }, { x: 108, y: 196 }, { x: 392, y: 66 }, { x: 1172, y: 196 }];
/** Where the last collected trick is shown: in the winner's patch of sky. */
const SKY_POS: Point[] = [{ x: 1022, y: 728 }, { x: 108, y: 610 }, { x: 888, y: 66 }, { x: 1172, y: 610 }];
const LADDER_DX = 56;
const LADDER_DY = 84;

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

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, res = 1): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * res);
  canvas.height = Math.ceil(h * res);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(res, res);
  draw(ctx);
  return new Texture({ source: new CanvasSource({ resource: canvas, resolution: res }) });
}

class CardSprite extends Container {
  readonly face: Sprite;
  readonly shadow: Sprite;
  private _flip = 0;
  private faceTexture: Texture | null;

  constructor(
    readonly key: string,
    readonly card: Card | null,
    private textures: CardTextures,
    shadowTexture: Texture,
  ) {
    super();
    this.faceTexture = card ? textures.face.get(card)! : null;
    this.shadow = new Sprite(shadowTexture);
    this.shadow.anchor.set(0.5);
    this.shadow.position.set(3, 8);
    this.shadow.alpha = 0.6;
    this.face = new Sprite(textures.back);
    this.face.anchor.set(0.5);
    this.addChild(this.shadow, this.face);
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
  }
}

/** A player's constellation, name and score. */
class Constellation extends Container {
  private lines = new Graphics();
  private stars: Sprite[] = [];
  private halo: Sprite;
  private nameText: Text;
  private totalText: Text;
  private tagText: Text;
  private haloTween: gsap.core.Tween | null = null;
  private lit = 0;

  constructor(private rel: number, starTexture: Texture, haloTexture: Texture) {
    super();
    this.halo = new Sprite(haloTexture);
    this.halo.anchor.set(0.5);
    this.halo.alpha = 0;
    this.halo.y = -4;
    this.addChild(this.halo, this.lines);
    for (const [x, y] of CONSTELLATIONS[rel]) {
      const s = new Sprite(starTexture);
      s.anchor.set(0.5);
      s.position.set(x, y - 18);
      this.stars.push(s);
      this.addChild(s);
    }
    this.nameText = new Text({
      text: "",
      style: { fontFamily: "Cormorant Garamond", fontStyle: "italic", fontWeight: "600", fontSize: 24, fill: "#f6ecd2" },
    });
    this.nameText.anchor.set(0.5);
    this.nameText.y = 16;
    this.totalText = new Text({
      text: "",
      style: { fontFamily: "DM Mono", fontSize: 12, fill: GOLD, letterSpacing: 1.5 },
    });
    this.totalText.anchor.set(0.5);
    this.totalText.y = 38;
    this.tagText = new Text({
      text: "",
      style: { fontFamily: "DM Mono", fontSize: 10, fontWeight: "500", fill: GOLD_HI, letterSpacing: 2.5 },
    });
    this.tagText.anchor.set(0.5);
    this.tagText.y = -56;
    this.addChild(this.nameText, this.totalText, this.tagText);
  }

  update(name: string, total: number, lit: number, tags: string[], active: boolean) {
    this.nameText.text = name;
    this.totalText.text = `${total} PTS`;
    this.tagText.text = tags.join("  ✦  ");
    const pts = CONSTELLATIONS[this.rel];
    this.lines.clear();
    for (const [a, b] of CONSTELLATION_LINES[this.rel]) {
      const on = a < lit && b < lit;
      this.lines
        .moveTo(pts[a][0], pts[a][1] - 18)
        .lineTo(pts[b][0], pts[b][1] - 18)
        .stroke({ width: on ? 1.2 : 0.7, color: on ? 0xf3dca0 : 0x8a7a5a, alpha: on ? 0.85 : active ? 0.5 : 0.28 });
    }
    this.stars.forEach((s, i) => {
      const on = i < lit;
      const scale = on ? 0.62 : 0.3;
      if (on && i >= this.lit) {
        // A newly lit star flares, then settles.
        gsap.fromTo(s.scale, { x: 1.6, y: 1.6 }, { x: scale, y: scale, duration: 0.8, ease: "elastic.out(1, 0.4)" });
        gsap.fromTo(s, { alpha: 0.2 }, { alpha: 1, duration: 0.4 });
      } else {
        s.scale.set(scale);
        s.alpha = on ? 1 : active ? 0.6 : 0.4;
      }
      s.tint = on ? 0xffffff : 0xb9a77d;
    });
    this.lit = lit;
    this.setActive(active);
  }

  private setActive(active: boolean) {
    if (active && !this.haloTween) {
      this.halo.alpha = 0.3;
      this.haloTween = gsap.to(this.halo, { alpha: 0.85, duration: 0.9, yoyo: true, repeat: -1, ease: "sine.inOut" });
    } else if (!active && this.haloTween) {
      this.haloTween.kill();
      this.haloTween = null;
      gsap.to(this.halo, { alpha: 0, duration: 0.3 });
    }
  }
}

export interface TableHandlers {
  onCardTap(card: Card, playable: boolean): void;
}

export class Table {
  readonly app = new Application();
  private root = new Container();
  private skyLayer = new Container();
  private twinkleLayer = new Container();
  private astrolabe = new Container();
  private rete!: Sprite;
  private alidade!: Sprite;
  private ladderGuide = new Container();
  private plateLayer = new Container();
  private cardLayer = new Container();
  private fxLayer = new Container();
  private sprites = new Map<string, CardSprite>();
  private plates: Constellation[] = [];
  private textures!: CardTextures;
  private shadowTexture!: Texture;
  private starTexture!: Texture;
  private model: TableModel | null = null;
  private handlers: TableHandlers = { onCardTap: () => {} };
  private currentTargets = new Map<string, Target>();
  private alidadeAngle = Math.PI / 2;
  /** Animation time multiplier: 1 normal, lower is faster. */
  speed = 1;
  /** Set by the controller just before rendering a ladder card. */
  lastLadderOrigin: Point | null = null;

  async init(host: HTMLElement) {
    await this.app.init({
      resizeTo: host,
      background: "#050816",
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
    });
    host.appendChild(this.app.canvas);
    this.textures = cardTextures();
    this.shadowTexture = makeShadowTexture();
    this.starTexture = canvasTexture(32, 32, (ctx) => {
      const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, "rgba(255,246,220,1)");
      g.addColorStop(0.25, "rgba(243,220,160,0.6)");
      g.addColorStop(1, "rgba(243,220,160,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 32, 32);
      sparkle(ctx, 16, 16, 13, "#fff6dc");
    }, 2);
    const halo = canvasTexture(220, 120, (ctx) => {
      const g = ctx.createRadialGradient(110, 60, 4, 110, 60, 100);
      g.addColorStop(0, "rgba(243,220,160,0.35)");
      g.addColorStop(1, "rgba(243,220,160,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(110, 60, 108, 58, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    this.cardLayer.sortableChildren = true;
    this.root.addChild(this.skyLayer, this.twinkleLayer, this.astrolabe, this.ladderGuide, this.plateLayer, this.cardLayer, this.fxLayer);
    this.app.stage.addChild(this.root);
    this.skyLayer.addChild(makeSky());
    this.buildTwinkles();
    this.buildAstrolabe();
    this.buildLadderGuide();
    for (let rel = 0; rel < 4; rel++) {
      const plate = new Constellation(rel, this.starTexture, halo);
      plate.position.copyFrom(PLATE_POS[rel]);
      plate.visible = false;
      this.plates.push(plate);
      this.plateLayer.addChild(plate);
    }
    this.app.ticker.add((t) => {
      this.rete.rotation += 0.00012 * t.deltaMS;
    });
    this.scheduleShootingStar();
    this.app.renderer.on("resize", () => this.layout());
    this.layout();
  }

  setHandlers(h: TableHandlers) {
    this.handlers = h;
  }

  /** Converts a seat to its place at the table relative to the human. */
  rel(seat: Seat): number {
    return ((seat - (this.model?.human ?? 0)) % 4 + 4) % 4;
  }

  private layout() {
    const { width, height } = this.app.screen;
    const top = 58; // the HTML top bar
    const s = Math.min(width / DESIGN_W, (height - top) / DESIGN_H);
    this.root.scale.set(s);
    this.root.position.set((width - DESIGN_W * s) / 2, top + (height - top - DESIGN_H * s) / 2);
  }

  seatAnchor(seat: Seat): Point {
    return HAND_ANCHOR[this.rel(seat)];
  }

  // ---------- scenery ----------

  private buildTwinkles() {
    for (let i = 0; i < 46; i++) {
      const s = new Sprite(this.starTexture);
      s.anchor.set(0.5);
      const r = Math.random;
      // Keep the twinkles off the playing area in the middle.
      let x = 0, y = 0;
      do {
        x = -200 + r() * (DESIGN_W + 400);
        y = -120 + r() * (DESIGN_H + 240);
      } while (Math.hypot((x - CENTER.x) / 1.6, y - CENTER.y) < 240);
      s.position.set(x, y);
      s.scale.set(0.15 + r() * 0.35);
      s.alpha = 0.2;
      this.twinkleLayer.addChild(s);
      gsap.to(s, { alpha: 0.6 + r() * 0.4, duration: 1.2 + r() * 2.5, yoyo: true, repeat: -1, delay: r() * 3, ease: "sine.inOut" });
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
    const streak = new Graphics();
    const len = bright ? 160 : 110;
    for (let i = 0; i < 12; i++) {
      streak.moveTo(-len * (i / 12), 0).lineTo(-len * ((i + 1) / 12), 0).stroke({
        width: (bright ? 3 : 2) * (1 - i / 12),
        color: 0xfff3d0,
        alpha: 1 - i / 12,
      });
    }
    const a = from ?? { x: 100 + Math.random() * 900, y: -40 + Math.random() * 120 };
    const b = to ?? { x: a.x + 260 + Math.random() * 200, y: a.y + 140 + Math.random() * 100 };
    streak.position.copyFrom(a);
    streak.rotation = Math.atan2(b.y - a.y, b.x - a.x);
    streak.alpha = 0;
    this.twinkleLayer.addChild(streak);
    gsap
      .timeline()
      .to(streak, { alpha: 1, duration: 0.15 })
      .to(streak, { x: b.x, y: b.y, duration: bright ? 1.1 : 0.9, ease: "power1.in" }, 0)
      .to(streak, { alpha: 0, duration: 0.3 }, bright ? 0.8 : 0.6)
      .call(() => streak.destroy());
  }

  private buildAstrolabe() {
    const R = 182;
    const limb = new Sprite(
      canvasTexture(R * 2 + 20, R * 2 + 20, (ctx) => {
        const c = R + 10;
        ctx.translate(c, c);
        // Mater and limb.
        const g = ctx.createRadialGradient(0, 0, 20, 0, 0, R);
        g.addColorStop(0, "rgba(40,52,110,0.30)");
        g.addColorStop(1, "rgba(12,18,48,0.10)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, R, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = 2;
        for (const r of [R, R - 22]) {
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(0, 0, R - 6, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 360; i += 2) {
          const a = (i * Math.PI) / 180;
          const len = i % 30 === 0 ? 16 : i % 10 === 0 ? 10 : 5;
          ctx.lineWidth = i % 30 === 0 ? 1.4 : 0.6;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * (R - 22), Math.sin(a) * (R - 22));
          ctx.lineTo(Math.cos(a) * (R - 22 + len), Math.sin(a) * (R - 22 + len));
          ctx.stroke();
        }
        ctx.fillStyle = GOLD;
        ctx.font = `500 9px "DM Mono", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
          ctx.save();
          ctx.translate(Math.cos(a) * (R - 11), Math.sin(a) * (R - 11));
          ctx.rotate(a + Math.PI / 2);
          ctx.fillText(String(i * 30).padStart(3, "0"), 0, 0);
          ctx.restore();
        }
        // Tympan: almucantars and the horizon.
        ctx.strokeStyle = "rgba(216,180,106,0.25)";
        ctx.lineWidth = 0.7;
        for (let k = 1; k <= 6; k++) {
          ctx.beginPath();
          ctx.arc(0, 18 + k * 6, 26 * k, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(-(R - 22), 0);
        ctx.lineTo(R - 22, 0);
        ctx.moveTo(0, -(R - 22));
        ctx.lineTo(0, R - 22);
        ctx.stroke();
      }, 2),
    );
    limb.anchor.set(0.5);
    this.rete = new Sprite(
      canvasTexture(R * 2, R * 2, (ctx) => {
        ctx.translate(R, R);
        ctx.strokeStyle = "rgba(243,220,160,0.55)";
        ctx.lineWidth = 1.2;
        // Ecliptic ring, off centre.
        ctx.beginPath();
        ctx.arc(0, -34, 112, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -34, 100, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 60, 0, Math.PI * 2);
        ctx.stroke();
        // Star pointers, the rete's flames.
        const pointers: [number, number][] = [[0.3, 128], [1.4, 150], [2.2, 118], [3.3, 146], [4.1, 132], [5.2, 152], [5.8, 104]];
        for (const [a, r] of pointers) {
          const x = Math.cos(a) * r, y = Math.sin(a) * r;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 62, Math.sin(a) * 62);
          ctx.quadraticCurveTo(Math.cos(a + 0.2) * r * 0.8, Math.sin(a + 0.2) * r * 0.8, x, y);
          ctx.stroke();
          sparkle(ctx, x, y, 5, "rgba(255,240,200,0.9)");
        }
      }, 2),
    );
    this.rete.anchor.set(0.5);
    this.rete.alpha = 0.8;
    this.alidade = new Sprite(
      canvasTexture(360, 30, (ctx) => {
        ctx.translate(180, 15);
        const g = ctx.createLinearGradient(-170, 0, 170, 0);
        g.addColorStop(0, "rgba(216,180,106,0.15)");
        g.addColorStop(0.5, "rgba(243,220,160,0.75)");
        g.addColorStop(1, "rgba(255,236,190,1)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-150, 0);
        ctx.lineTo(-10, -4);
        ctx.lineTo(150, -1.5);
        ctx.lineTo(172, 0);
        ctx.lineTo(150, 1.5);
        ctx.lineTo(-10, 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#0a1030";
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = GOLD_HI;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        sparkle(ctx, 0, 0, 5);
      }, 2),
    );
    this.alidade.anchor.set(0.5);
    this.alidade.rotation = this.alidadeAngle;
    this.alidade.alpha = 0.85;
    this.astrolabe.addChild(limb, this.rete, this.alidade);
    this.astrolabe.position.copyFrom(CENTER);
    // Hidden behind the menu; it fades in with the first deal.
    this.astrolabe.alpha = 0;
  }

  private pointAt(seat: Seat | null) {
    if (seat === null) return;
    const a = HAND_ANCHOR[this.rel(seat)];
    let target = Math.atan2(a.y - CENTER.y, a.x - CENTER.x);
    // Shortest way round.
    while (target - this.alidadeAngle > Math.PI) target -= Math.PI * 2;
    while (target - this.alidadeAngle < -Math.PI) target += Math.PI * 2;
    this.alidadeAngle = target;
    gsap.to(this.alidade, { rotation: target, duration: 0.7 * this.speed, ease: "back.out(1.6)" });
  }

  private buildLadderGuide() {
    const g = new Graphics();
    const x0 = CENTER.x - 3.5 * LADDER_DX;
    SUITS.forEach((suit, i) => {
      const y = CENTER.y + (i - 1.5) * LADDER_DY;
      g.moveTo(x0 - 10, y).lineTo(x0 + 7 * LADDER_DX + 10, y).stroke({ width: 0.8, color: 0xd8b46a, alpha: 0.3 });
      for (let j = 0; j < 8; j++) {
        const x = x0 + j * LADDER_DX;
        if (j === 4) {
          const w = CARD_W * LADDER_SCALE, h = CARD_H * LADDER_SCALE;
          g.roundRect(x - w / 2, y - h / 2, w, h, 5).stroke({ width: 1.2, color: 0xf3dca0, alpha: 0.55 });
        } else {
          g.circle(x, y, 2.2).fill({ color: 0xf3dca0, alpha: 0.5 });
        }
      }
      const glyph = new Sprite(suitTexture(suit));
      glyph.anchor.set(0.5);
      glyph.position.set(x0 - 46, y);
      glyph.scale.set(0.5);
      this.ladderGuide.addChild(glyph);
    });
    const label = new Text({
      text: "JACKS OPEN THE ROWS",
      style: { fontFamily: "DM Mono", fontSize: 10, fill: GOLD, letterSpacing: 3 },
    });
    label.anchor.set(0.5);
    label.position.set(CENTER.x + 0.5 * LADDER_DX, CENTER.y - 2 * LADDER_DY - 8);
    this.ladderGuide.addChildAt(g, 0);
    this.ladderGuide.addChild(label);
    this.ladderGuide.alpha = 0;
  }

  // ---------- layout of cards ----------

  private handPositions(model: TableModel): Map<Card, Target> {
    const ladder = model.contract === "jacks_ladder";
    const hand = sortHand(model.hand, ladder);
    const n = hand.length;
    const spacing = Math.min(66, 560 / Math.max(n, 1));
    const out = new Map<Card, Target>();
    const anchor = HAND_ANCHOR[0];
    hand.forEach((card, i) => {
      const t = n > 1 ? i / (n - 1) - 0.5 : 0;
      const playable = model.playable?.includes(card) ?? false;
      out.set(card, {
        x: anchor.x + (i - (n - 1) / 2) * spacing,
        y: anchor.y + t * t * 34,
        rotation: t * 0.2,
        scale: HAND_SCALE,
        faceUp: true,
        z: 200 + i,
        playable,
        dim: model.playable !== null && !playable,
      });
    });
    return out;
  }

  private backPositions(seat: Seat, count: number): Target[] {
    const rel = this.rel(seat);
    const a = HAND_ANCHOR[rel];
    const out: Target[] = [];
    for (let i = 0; i < count; i++) {
      const t = count > 1 ? i / (count - 1) - 0.5 : 0;
      const off = (i - (count - 1) / 2) * 15;
      const bow = t * t * 22;
      let x = a.x, y = a.y, rot = HAND_ROTATION[rel];
      if (rel === 2) {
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
      out.push({ x, y, rotation: rot, scale: BACK_SCALE, faceUp: false, z: 100 + i });
    }
    return out;
  }

  private ladderPosition(card: Card): Point {
    const row = SUITS.indexOf(suitOf(card));
    const col = LADDER_ORDER.indexOf(rankOf(card));
    return { x: CENTER.x + (col - 3.5) * LADDER_DX, y: CENTER.y + (row - 1.5) * LADDER_DY };
  }

  private targets(model: TableModel): Map<string, Target> {
    const out = new Map<string, Target>();
    for (const [card, t] of this.handPositions(model)) out.set(card, t);
    for (let seat = 0; seat < 4; seat++) {
      if (seat === model.human) continue;
      this.backPositions(seat, model.handSizes[seat]).forEach((t, i) => out.set(`back:${seat}:${i}`, t));
    }
    model.trick.forEach(({ seat, card }, i) => {
      const p = TRICK_POS[this.rel(seat)];
      out.set(card, { x: p.x, y: p.y, rotation: (hash(card) - 0.5) * 0.24, scale: TRICK_SCALE, faceUp: true, z: 300 + i });
    });
    model.ladder.forEach((card) => {
      out.set(card, { ...this.ladderPosition(card), rotation: 0, scale: LADDER_SCALE, faceUp: true, z: 50 + LADDER_ORDER.indexOf(rankOf(card)) });
    });
    // The last trick: small and face up in the winner's sky. Older ones are gone.
    if (model.lastTrick) {
      const p = SKY_POS[this.rel(model.lastTrick.winner)];
      model.lastTrick.cards.forEach((card, i) => {
        out.set(card, { x: p.x + (i - 1.5) * 26, y: p.y, rotation: (i - 1.5) * 0.08, scale: LAST_SCALE, faceUp: true, z: 30 + i });
      });
    }
    return out;
  }

  /** Where a card that is new to the table comes from. */
  private origin(key: string, model: TableModel, deal: boolean): Point {
    if (deal) return CENTER;
    if (key.startsWith("back:")) return HAND_ANCHOR[this.rel(Number(key.split(":")[1]))];
    const inTrick = model.trick.find((t) => t.card === key);
    if (inTrick) return HAND_ANCHOR[this.rel(inTrick.seat)];
    if (model.ladder.includes(key)) return this.lastLadderOrigin ?? CENTER;
    if (model.lastTrick?.cards.includes(key)) return CENTER;
    return HAND_ANCHOR[0];
  }

  private makeSprite(key: string, card: Card | null): CardSprite {
    const s = new CardSprite(key, card, this.textures, this.shadowTexture);
    if (card) {
      s.face.eventMode = "static";
      s.face.on("pointertap", () => {
        const t = this.currentTargets.get(key);
        if (t && this.model?.hand.includes(card)) this.handlers.onCardTap(card, !!t.playable);
      });
      s.face.on("pointerover", () => {
        const t = this.currentTargets.get(key);
        if (t?.playable) gsap.to(s, { y: t.y - 24, duration: 0.14, ease: "power2.out" });
      });
      s.face.on("pointerout", () => {
        const t = this.currentTargets.get(key);
        if (t && this.model?.hand.includes(card)) gsap.to(s, { y: t.y, duration: 0.18 });
      });
    }
    this.cardLayer.addChild(s);
    this.sprites.set(key, s);
    return s;
  }

  /** Moves a sprite along a gentle arc, as if drifting on an orbit. */
  private orbit(tl: gsap.core.Timeline, s: Container, to: Point, duration: number, at: number, bend = 0.22) {
    const from = { x: s.x, y: s.y };
    let cx = 0, cy = 0;
    const p = { t: 0 };
    tl.to(p, {
      t: 1,
      duration,
      ease: "power2.inOut",
      onStart: () => {
        from.x = s.x;
        from.y = s.y;
        const dx = to.x - from.x, dy = to.y - from.y;
        const dist = Math.hypot(dx, dy) || 1;
        // Bend away from the centre of the table.
        const mx = (from.x + to.x) / 2, my = (from.y + to.y) / 2;
        let nx = -dy / dist, ny = dx / dist;
        if ((mx - CENTER.x) * nx + (my - CENTER.y) * ny < 0) {
          nx = -nx;
          ny = -ny;
        }
        cx = mx + nx * dist * bend;
        cy = my + ny * dist * bend;
      },
      onUpdate: () => {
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
    const a1raw = Math.atan2((to.y - CENTER.y), (to.x - CENTER.x) / 1.25);
    const r1 = Math.hypot((to.x - CENTER.x) / 1.25, to.y - CENTER.y);
    tl.to(p, {
      t: 1,
      duration,
      ease: "power2.inOut",
      onStart: () => {
        a0 = Math.atan2(s.y - CENTER.y, (s.x - CENTER.x) / 1.25);
        r0 = Math.hypot((s.x - CENTER.x) / 1.25, s.y - CENTER.y);
        // Always turn the same way, at least half a revolution.
        a1 = a1raw;
        while (a1 < a0 + Math.PI * 0.6) a1 += Math.PI * 2;
        while (a1 > a0 + Math.PI * 2.6) a1 -= Math.PI * 2;
      },
      onUpdate: () => {
        const t = p.t;
        const a = a0 + (a1 - a0) * t;
        const r = r0 + (r1 - r0) * t;
        s.x = CENTER.x + Math.cos(a) * r * 1.25;
        s.y = CENTER.y + Math.sin(a) * r;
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
    const sp = this.speed;

    if (opts.deal && this.sprites.size > 0) {
      const gather = gsap.timeline();
      for (const s of this.sprites.values()) {
        const d = Math.random() * 0.15 * sp;
        gather.to(s, { x: CENTER.x, y: CENTER.y, alpha: 0, rotation: 0, duration: 0.45 * sp, ease: "power2.in" }, d);
        gather.to(s.scale, { x: 0.05, y: 0.05, duration: 0.45 * sp, ease: "power2.in" }, d);
      }
      await finished(gather);
      for (const s of this.sprites.values()) s.destroy({ children: true });
      this.sprites.clear();
    }
    const tl = gsap.timeline();
    const targets = this.targets(model);
    this.currentTargets = targets;

    // Deal order: packets of four starting with the master, twice round.
    const dealDelay = new Map<string, number>();
    if (opts.deal) {
      const order: string[] = [];
      const hand = sortHand(model.hand, model.contract === "jacks_ladder");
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

    // Cards leaving: an older last trick fades into stardust.
    for (const [key, s] of this.sprites) {
      if (targets.has(key)) continue;
      this.sprites.delete(key);
      if (prev && !key.startsWith("back:") && prev.lastTrick?.cards.includes(key)) {
        s.zIndex = 10;
        tl.to(s, { alpha: 0, rotation: s.rotation + 0.6, duration: 0.5 * sp, ease: "power2.in" }, 0);
        tl.to(s.scale, { x: 0.02, y: 0.02, duration: 0.5 * sp, ease: "power2.in" }, 0);
        const p = { x: s.x, y: s.y };
        tl.call(() => this.dust(p), [], 0.4 * sp);
        tl.call(() => s.destroy({ children: true }), [], 0.5 * sp);
      } else {
        s.destroy({ children: true });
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
        s.rotation = opts.deal ? Math.random() * 6 : HAND_ROTATION[key.startsWith("back:") ? this.rel(Number(key.split(":")[1])) : 0];
        if (opts.deal) s.alpha = 0;
      }
      const sprite = s;
      sprite.zIndex = t.z;
      const delay = dealDelay.get(key) ?? 0;
      const wasInTrick = prev?.trick.some((x) => x.card === key) ?? false;
      const toSky = wasInTrick && !!model.lastTrick?.cards.includes(key) && model.trick.length === 0;
      const dur = (toSky ? 0.8 : isNew ? 0.48 : 0.32) * sp;
      if (opts.deal) tl.to(sprite, { alpha: 1, duration: 0.12 }, delay);
      if (toSky) {
        sprite.zIndex = 400;
        this.spiral(tl, sprite, t, dur, delay);
        tl.call(() => {
          if (!sprite.destroyed) sprite.zIndex = t.z;
        }, [], delay + dur);
      } else if (isNew || Math.hypot(sprite.x - t.x, sprite.y - t.y) > 30) {
        this.orbit(tl, sprite, t, dur, delay, opts.deal ? 0.35 : 0.2);
      } else {
        tl.to(sprite, { x: t.x, y: t.y, duration: dur, ease: "power2.out" }, delay);
      }
      tl.to(sprite, { rotation: t.rotation, duration: dur, ease: "power2.out" }, delay);
      tl.to(sprite.scale, { x: t.scale, y: t.scale, duration: dur, ease: "power2.out" }, delay);
      const flip = t.faceUp ? 0 : 1;
      if (sprite.flip !== flip) tl.to(sprite, { flip, duration: Math.min(dur, 0.4 * sp), ease: "none" }, delay + (opts.deal ? dur * 0.55 : 0));
      sprite.face.tint = t.dim ? 0x6f7290 : 0xffffff;
      sprite.face.cursor = t.playable ? "pointer" : "default";
    }

    this.renderPlates(model);
    this.pointAt(model.toPlay);
    const ladder = model.contract === "jacks_ladder";
    gsap.to(this.ladderGuide, { alpha: ladder ? 1 : 0, duration: 0.5 });
    gsap.to(this.astrolabe, { alpha: ladder ? 0.25 : 0.9, duration: 0.5, overwrite: true });

    await finished(tl);
  }

  private renderPlates(model: TableModel) {
    const ladder = model.contract === "jacks_ladder";
    for (let seat = 0; seat < 4; seat++) {
      const plate = this.plates[this.rel(seat)];
      plate.visible = true;
      const out = model.finished.indexOf(seat);
      const tags: string[] = [];
      if (out >= 0) tags.push(out === 0 ? "OUT · FIRST" : "OUT · SECOND");
      if (model.master === seat) tags.push("MASTER ×2");
      if (model.dealer === seat && out < 0 && model.phase !== "playing") tags.push("DEALER");
      // Trick games: one star per trick won. Ladder: one per card laid.
      const lit = ladder ? 8 - model.handSizes[seat] : model.tricksWon[seat];
      plate.update(
        model.names[seat],
        model.totals[seat],
        model.phase === "playing" ? lit : 0,
        tags,
        model.toPlay === seat && model.phase !== "finished",
      );
    }
  }

  // ---------- effects ----------

  private dust(p: Point) {
    for (let i = 0; i < 7; i++) {
      const s = new Sprite(this.starTexture);
      s.anchor.set(0.5);
      s.position.set(p.x, p.y);
      s.scale.set(0.25 + Math.random() * 0.25);
      this.fxLayer.addChild(s);
      const a = Math.random() * Math.PI * 2, d = 20 + Math.random() * 30;
      gsap.to(s, {
        x: p.x + Math.cos(a) * d,
        y: p.y + Math.sin(a) * d,
        alpha: 0,
        duration: 0.7 + Math.random() * 0.4,
        ease: "power2.out",
        onComplete: () => s.destroy(),
      });
    }
  }

  /** Brief text rising from a seat: "Pass", "Out!". */
  floatText(seat: Seat, text: string, color = "#f3dca0", size = 30) {
    const p = PLATE_POS[this.rel(seat)];
    const t = new Text({
      text,
      style: {
        fontFamily: "Cormorant Garamond",
        fontStyle: "italic",
        fontWeight: "700",
        fontSize: size,
        fill: color,
        stroke: { color: "#050816", width: 5 },
      },
    });
    t.anchor.set(0.5);
    const rel = this.rel(seat);
    t.position.set(p.x + (rel === 1 ? 50 : rel === 3 ? -50 : 0), p.y - 70);
    t.alpha = 0;
    this.fxLayer.addChild(t);
    gsap
      .timeline()
      .to(t, { alpha: 1, y: t.y - 14, duration: 0.25 * this.speed })
      .to(t, { alpha: 0, y: t.y - 50, duration: 0.6 * this.speed, delay: 0.7 * this.speed })
      .call(() => t.destroy());
  }

  /** A shower of shooting stars over a seat: someone took all 32 cards. */
  celebrate(seat: Seat) {
    const p = PLATE_POS[this.rel(seat)];
    for (let i = 0; i < 6; i++) {
      setTimeout(() => {
        const from = { x: p.x - 300 + Math.random() * 200, y: p.y - 260 - Math.random() * 80 };
        this.shootingStar(from, { x: p.x + (Math.random() - 0.5) * 60, y: p.y - 20 }, true);
      }, i * 140);
    }
    setTimeout(() => this.dust(p), 900);
  }

  /** A short shake on a card the human may not play. */
  shake(card: Card) {
    const s = this.sprites.get(card);
    const t = this.currentTargets.get(card);
    if (!s || !t) return;
    gsap.fromTo(s, { x: t.x - 7 }, { x: t.x, duration: 0.45, ease: "elastic.out(1.2, 0.3)" });
  }

  /** Lifts a card to suggest it (hint). */
  pulse(card: Card) {
    const s = this.sprites.get(card);
    const t = this.currentTargets.get(card);
    if (!s || !t) return;
    gsap.timeline().to(s, { y: t.y - 36, duration: 0.2 }).to(s, { y: t.y - 22, duration: 0.6, yoyo: true, repeat: 2 });
    this.dust({ x: t.x, y: t.y - 70 });
  }

  clear() {
    for (const s of this.sprites.values()) s.destroy({ children: true });
    this.sprites.clear();
    this.plates.forEach((p) => (p.visible = false));
    this.ladderGuide.alpha = 0;
    gsap.to(this.astrolabe, { alpha: 0, duration: 0.4 });
    this.model = null;
  }
}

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

const suitTextures = new Map<SuitLetter, Texture>();
function suitTexture(suit: SuitLetter): Texture {
  let t = suitTextures.get(suit);
  if (!t) {
    t = canvasTexture(64, 64, (ctx) => drawSuit(ctx, suit, 32, 32, 56, { engraved: true }), 2);
    suitTextures.set(suit, t);
  }
  return t;
}

function makeShadowTexture(): Texture {
  const pad = 24;
  return canvasTexture(CARD_W + pad * 2, CARD_H + pad * 2, (ctx) => {
    ctx.shadowColor = "rgba(0,0,8,0.95)";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "rgba(0,0,8,0.7)";
    ctx.beginPath();
    ctx.roundRect(pad, pad, CARD_W, CARD_H, 14);
    ctx.fill();
  });
}

/** The night sky: nebulae, a field of stars and faint chart lines. */
function makeSky(): Sprite {
  const W = 2600, H = 1640;
  const tex = canvasTexture(W, H, (ctx) => {
    const cx = W / 2, cy = H / 2;
    const g = ctx.createRadialGradient(cx, cy - 60, 60, cx, cy, 1300);
    g.addColorStop(0, "#16204f");
    g.addColorStop(0.4, "#0c1434");
    g.addColorStop(1, "#04060f");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Nebulae: soft clouds of violet and teal.
    const clouds: [number, number, number, string][] = [
      [cx - 520, cy - 260, 380, "rgba(120,70,170,0.16)"],
      [cx + 560, cy + 220, 420, "rgba(40,140,150,0.13)"],
      [cx + 300, cy - 380, 300, "rgba(180,90,120,0.10)"],
      [cx - 420, cy + 330, 320, "rgba(60,90,190,0.14)"],
    ];
    for (const [x, y, r, c] of clouds) {
      const n = ctx.createRadialGradient(x, y, 10, x, y, r);
      n.addColorStop(0, c);
      n.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = n;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // The Milky Way: a diagonal band of fine dust.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.42);
    for (let i = 0; i < 5000; i++) {
      const x = (Math.random() - 0.5) * W * 1.4;
      const y = (Math.random() + Math.random() + Math.random() - 1.5) * 150;
      ctx.fillStyle = `rgba(220,215,255,${Math.random() * 0.12})`;
      ctx.fillRect(x, y, 1.4, 1.4);
    }
    ctx.restore();
    // Stars.
    for (let i = 0; i < 1800; i++) {
      const x = Math.random() * W, y = Math.random() * H;
      const m = Math.random();
      const size = m < 0.92 ? 1 : m < 0.985 ? 1.8 : 2.6;
      const warm = Math.random() < 0.3;
      ctx.fillStyle = warm ? `rgba(255,230,190,${0.3 + Math.random() * 0.6})` : `rgba(210,220,255,${0.25 + Math.random() * 0.6})`;
      ctx.beginPath();
      ctx.arc(x, y, size / 2, 0, Math.PI * 2);
      ctx.fill();
      if (size > 2) {
        const h = ctx.createRadialGradient(x, y, 0, x, y, 9);
        h.addColorStop(0, "rgba(255,240,210,0.35)");
        h.addColorStop(1, "rgba(255,240,210,0)");
        ctx.fillStyle = h;
        ctx.fillRect(x - 9, y - 9, 18, 18);
      }
    }
    // Chart lines: declination circles and hour lines around the centre.
    ctx.strokeStyle = "rgba(216,180,106,0.07)";
    ctx.lineWidth = 1;
    for (let r = 260; r < 1500; r += 130) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 1.3, r, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 240 * 1.3, cy + Math.sin(a) * 240);
      ctx.lineTo(cx + Math.cos(a) * 1600 * 1.3, cy + Math.sin(a) * 1600);
      ctx.stroke();
    }
    // A dashed ecliptic sweeping across.
    ctx.setLineDash([6, 10]);
    ctx.strokeStyle = "rgba(216,180,106,0.12)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 40, 1100, 380, -0.18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  });
  const s = new Sprite(tex);
  s.anchor.set(0.5);
  s.position.set(DESIGN_W / 2, DESIGN_H / 2);
  return s;
}
