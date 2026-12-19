// What drifts through the air of each game: embers, petals, sand, coins… Small
// pixel sprites behind the table, moved by hand every frame. They never pass in
// front of a card.
import { Container, Sprite, Texture } from "pixi.js";
import { Pix, pixelTextureFrom } from "./pixel";

export type AirKind = "glint" | "shard" | "ember" | "wisp" | "eyes" | "sand" | "petal" | "coin" | "spark" | "meteor" | "mote";

/** The part of the table's space that the window shows, and the astrolabe's middle. */
export interface Air {
  left: number;
  top: number;
  right: number;
  bottom: number;
  x: number;
  y: number;
}

interface Bit {
  sprite: Sprite;
  kind: AirKind;
  vx: number;
  vy: number;
  /** A number of its own between 0 and 1, so no two move alike. */
  own: number;
  size: number;
  age: number;
  life: number;
  /** Thrown by a hit: it flies, falls and is gone. */
  loose?: boolean;
}

const ART: Record<AirKind, { rows: string[]; colors: Record<string, string> }[]> = {
  glint: [{ rows: ["...w...", "...g...", "...g...", "wggwggw", "...g...", "...g...", "...w..."], colors: { w: "#fff3cf", g: "#ffb54a" } }],
  shard: [
    { rows: ["..a..", ".aab.", "aaabb", ".aab.", "..b.."], colors: { a: "#ffb54a", b: "#c4601a" } },
    { rows: [".a.", "aab", ".b."], colors: { a: "#ffd9a0", b: "#f07d14" } },
  ],
  ember: [
    { rows: ["aa", "ab"], colors: { a: "#ffc46b", b: "#f07d14" } },
    { rows: ["a"], colors: { a: "#ff7a4a" } },
    { rows: ["a."], colors: { a: "#e8364f" } },
  ],
  wisp: [{ rows: ["...bb...", "..baab..", ".baaaab.", "baawwaab", "baawwaab", ".baaaab.", "..baab..", "...bb..."], colors: { w: "#f4ffd8", a: "#b4ff6a", b: "#3f8a34" } }],
  eyes: [
    { rows: ["aa....aa", "aka..aka", ".aa..aa."], colors: { a: "#d8ff6a", k: "#0a120a" } },
    { rows: ["a...a", "a...a"], colors: { a: "#b4ff6a" } },
  ],
  sand: [
    { rows: ["a"], colors: { a: "#ffcb8a" } },
    { rows: ["aa"], colors: { a: "#d9825a" } },
  ],
  petal: [
    { rows: [".aa.", "aaab", "aabb", ".bb."], colors: { a: "#ff8fc0", b: "#b5325f" } },
    { rows: ["aa.", "aab", ".bb"], colors: { a: "#ffc0da", b: "#d9578a" } },
  ],
  coin: [{ rows: [".aaa.", "awaab", "awaab", "aaaab", "aaaab", ".bbb."], colors: { w: "#fff3cf", a: "#ffc23d", b: "#a8631a" } }],
  spark: [
    { rows: [".a.", "awa", ".a."], colors: { w: "#ffffff", a: "#ffcf6b" } },
    { rows: ["a"], colors: { a: "#fff3cf" } },
    { rows: ["a"], colors: { a: "#ff8a3a" } },
  ],
  meteor: [{ rows: ["..........bbbaaw", "......bbbbaaaaww", "..........bbbaaw"], colors: { w: "#ffffff", a: "#ffcf6b", b: "#c2401f" } }],
  mote: [
    { rows: [".a.", "awa", ".a."], colors: { w: "#f0fffb", a: "#5fd9c8" } },
    { rows: ["a"], colors: { a: "#a8fff0" } },
  ],
};

/** How many are in the air at once on a wide table. */
const COUNT: Record<AirKind, number> = { glint: 9, shard: 12, ember: 34, wisp: 7, eyes: 4, sand: 64, petal: 20, coin: 7, spark: 46, meteor: 2, mote: 28 };
/** What flies when points are taken. */
const THROWN: Partial<Record<AirKind, number>> = { shard: 16, ember: 20, wisp: 5, sand: 22, petal: 14, coin: 12, spark: 22 };

const PIXEL = 3;
const textures = new Map<string, Texture>();
function texture(kind: AirKind, i: number): Texture {
  const key = kind + i;
  let made = textures.get(key);
  if (!made) {
    const { rows, colors } = ART[kind][i];
    const pix = Pix.make(rows[0].length, rows.length);
    rows.forEach((row, y) => [...row].forEach((c, x) => colors[c] && pix.px(x, y, colors[c])));
    textures.set(key, (made = pixelTextureFrom(pix.canvas, rows[0].length * PIXEL)));
  }
  return made;
}

const R = Math.random;
const between = (a: number, b: number) => a + R() * (b - a);

export class Weather {
  readonly layer = new Container();
  private bits: Bit[] = [];
  private kinds: AirKind[] = [];
  private air: Air = { left: 0, top: 0, right: 1280, bottom: 800, x: 640, y: 392 };
  private gust = 0;
  /** People who asked their device for less motion get still air. */
  private still = matchMedia("(prefers-reduced-motion: reduce)");

  setAir(air: Air) {
    this.air = air;
  }

  /** New weather: what is in the air fades, and the new kinds drift in. */
  set(kinds: AirKind[]) {
    if (kinds === this.kinds) return;
    this.kinds = kinds;
    for (const b of this.bits) b.life = Math.min(b.life, b.age + 0.8);
    if (this.still.matches) return;
    const { left, right, top, bottom } = this.air;
    // Fewer on a small or narrow window, so the table never looks crowded.
    const room = Math.min(1, ((right - left) * (bottom - top)) / (1280 * 800)) * (right - left < bottom - top ? 0.6 : 1);
    for (const kind of kinds) for (let i = 0; i < Math.max(1, Math.round(COUNT[kind] * room)); i++) this.add(kind, true);
  }

  private add(kind: AirKind, anywhere = false) {
    const arts = ART[kind].length;
    const sprite = new Sprite(texture(kind, Math.floor(R() * arts)));
    sprite.anchor.set(0.5);
    sprite.alpha = 0;
    this.layer.addChild(sprite);
    const b: Bit = { sprite, kind, vx: 0, vy: 0, own: R(), size: 1, age: 0, life: 10 };
    this.bits.push(b);
    this.start(b, anywhere);
  }

  /** Puts one at the beginning of its way; `anywhere` scatters it along it. */
  private start(b: Bit, anywhere: boolean) {
    const { left, right, top, bottom, x, y } = this.air;
    const s = b.sprite, w = right - left, h = bottom - top;
    b.own = R();
    b.age = 0;
    b.size = 1;
    s.rotation = 0;
    s.position.set(between(left, right), between(top, bottom));
    switch (b.kind) {
      case "glint":
        b.vx = b.vy = 0;
        b.life = between(0.9, 1.8);
        b.size = between(0.6, 1.3);
        // It waits a while before it shines.
        b.age = -between(0, 5);
        break;
      case "shard":
        b.vx = between(-8, 8);
        b.vy = between(14, 34);
        b.life = h / b.vy + 1;
        if (!anywhere) s.y = top - 10;
        break;
      case "ember":
        b.vx = between(-10, 10);
        b.vy = -between(30, 80);
        b.life = between(4, 9);
        if (!anywhere) s.y = bottom - between(0, h * 0.2);
        break;
      case "wisp":
        b.life = between(9, 16);
        b.size = between(0.7, 1.4);
        s.y = between(top + h * 0.2, bottom - h * 0.1);
        break;
      case "eyes":
        b.life = between(3, 6);
        b.age = -between(0, 7);
        b.size = between(0.8, 1.2);
        s.x = R() < 0.5 ? between(left + 20, left + w * 0.2) : between(right - w * 0.2, right - 20);
        s.y = between(top + h * 0.25, bottom - h * 0.15);
        break;
      case "sand":
        b.vx = between(60, 150);
        b.vy = between(8, 40);
        b.life = between(4, 10);
        if (!anywhere) s.x = left - 10;
        break;
      case "petal":
        b.vx = between(-14, 10);
        b.vy = between(24, 52);
        b.life = h / b.vy + 2;
        b.size = between(0.8, 1.4);
        if (!anywhere) s.y = top - 10;
        break;
      case "coin":
        b.vy = between(90, 150);
        b.life = h / b.vy + 1;
        b.age = anywhere ? 0 : -between(0, 4);
        // Down the sides, where the gold piles up.
        s.x = R() < 0.5 ? between(left, left + w * 0.28) : between(right - w * 0.28, right);
        if (!anywhere) s.y = top - 20;
        break;
      case "spark": {
        // They are drawn out of the dark in a slow spiral.
        const a = R() * Math.PI * 2, d = between(190, Math.max(w, h) * 0.62);
        s.position.set(x + Math.cos(a) * d, y + Math.sin(a) * d);
        b.life = between(6, 13);
        break;
      }
      case "meteor": {
        b.age = -between(1, 9);
        b.life = 1.5;
        b.vx = between(520, 760) * (R() < 0.5 ? 1 : -1);
        b.vy = between(170, 260);
        s.x = b.vx > 0 ? between(left - 60, x - 60) : between(x + 60, right + 60);
        s.y = between(top - 60, top + h * 0.25);
        s.rotation = Math.atan2(b.vy, b.vx);
        b.size = between(0.9, 1.5);
        break;
      }
      case "mote":
        b.vy = -between(16, 46);
        b.life = between(6, 12);
        if (!anywhere) s.y = bottom + 8;
        break;
    }
    if (anywhere && b.age === 0) b.age = R() * b.life * 0.6;
  }

  tick(dt: number, clock: number) {
    if (!this.bits.length) return;
    dt = Math.min(dt, 0.1);
    this.gust = Math.max(0, this.gust - dt * 0.8);
    const { x, y, bottom } = this.air, wind = 1 + this.gust * 4;
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i], s = b.sprite, t = clock + b.own * 60;
      b.age += dt;
      if (b.age >= b.life || (s.y > bottom + 40 && b.vy > 0)) {
        if (b.loose || !this.kinds.includes(b.kind)) {
          s.destroy();
          this.bits.splice(i, 1);
        } else this.start(b, false);
        continue;
      }
      if (b.age < 0) {
        s.alpha = 0;
        continue;
      }
      const at = b.age / b.life;
      let alpha = Math.min(1, b.age * 2, (b.life - b.age) * 2), sx = 1;
      if (b.loose) {
        b.vy += 620 * dt;
        s.x += b.vx * dt;
        s.y += b.vy * dt;
        s.rotation += b.vx * 0.01 * dt;
        if (b.kind === "coin") sx = Math.cos(t * 14);
        s.alpha = Math.min(1, (b.life - b.age) * 3);
        s.scale.set(b.size * sx, b.size);
        continue;
      }
      switch (b.kind) {
        case "glint": {
          const k = Math.sin(at * Math.PI);
          s.scale.set(b.size * k);
          s.alpha = Math.round(k * 4) / 4;
          continue;
        }
        case "shard":
          s.x += (b.vx + Math.sin(t) * 6) * dt;
          s.y += b.vy * dt;
          sx = Math.cos(t * 1.4) < 0 ? 0.6 : 1;
          alpha *= 0.75;
          break;
        case "ember":
          s.x += (b.vx + Math.sin(t * 1.7) * 22) * dt;
          s.y += b.vy * wind * dt;
          alpha *= Math.sin(t * 9) > -0.4 ? 0.95 : 0.4;
          break;
        case "wisp":
          s.x += Math.sin(t * 0.5) * 26 * dt;
          s.y += Math.cos(t * 0.8) * 18 * dt;
          alpha *= 0.55 + 0.35 * Math.round(Math.sin(t * 2.2) * 2) / 2;
          break;
        case "eyes": {
          // They open, blink once or twice, and close.
          const blink = Math.abs(((b.age + b.own) % 1.9) - 0.1) < 0.09 ? 0.15 : 1;
          s.scale.set(b.size, b.size * Math.min(blink, b.age * 6, (b.life - b.age) * 6));
          s.alpha = 0.85;
          continue;
        }
        case "sand":
          s.x += b.vx * wind * dt;
          s.y += (b.vy + Math.sin(t * 2) * 14) * dt;
          alpha *= 0.7;
          break;
        case "petal":
          s.x += (b.vx + Math.sin(t * 1.3) * 34) * dt;
          s.y += b.vy * (1 + 0.4 * Math.sin(t * 2.6)) * dt;
          s.rotation = Math.round(Math.sin(t * 1.3) * 4) * 0.4;
          sx = 0.45 + 0.55 * Math.abs(Math.cos(t * 1.7));
          alpha *= 0.9;
          break;
        case "coin":
          s.y += b.vy * dt;
          sx = Math.cos(t * 6);
          break;
        case "spark": {
          const dx = s.x - x, dy = s.y - y, d = Math.hypot(dx, dy) || 1, pull = 16 + 2600 / d;
          s.x += (-dx / d * pull - dy / d * 26) * wind * dt;
          s.y += (-dy / d * pull + dx / d * 26) * wind * dt;
          if (d < 186) b.age = b.life;
          alpha *= Math.sin(t * 5) > -0.2 ? 0.95 : 0.5;
          break;
        }
        case "meteor":
          s.x += b.vx * dt;
          s.y += b.vy * dt;
          break;
        case "mote":
          s.x += Math.sin(t * 0.9) * 16 * dt;
          s.y += b.vy * dt;
          alpha *= 0.55 + 0.45 * Math.round(Math.sin(t * 2) * 2) / 2;
          break;
      }
      s.scale.set(b.size * sx, b.size);
      s.alpha = Math.max(0, alpha);
    }
  }

  /** Points were taken: a gust, and a handful of whatever is in the air flies up. */
  burst(x: number, y: number, strength = 1) {
    if (this.still.matches) return;
    this.gust = Math.min(1.5, strength);
    for (const kind of this.kinds) {
      for (let i = 0; i < Math.round((THROWN[kind] ?? 0) * strength); i++) {
        this.add(kind);
        const b = this.bits[this.bits.length - 1], a = -Math.PI / 2 + (R() - 0.5) * 2.6, v = between(180, 520);
        Object.assign(b, { loose: true, age: 0, life: between(0.9, 1.7), vx: Math.cos(a) * v, vy: Math.sin(a) * v, size: between(0.8, 1.6) });
        b.sprite.position.set(x + between(-40, 40), y + between(-30, 30));
      }
    }
  }
}
