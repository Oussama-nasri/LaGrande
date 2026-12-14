// Screen effects: the living nebula behind the table (a small shader rendered
// at low resolution and scaled up with hard pixels) and a CRT pass over the
// whole scene (curved glass, colour fringes that flare on big moments).
import { Filter, Geometry, GlProgram, Mesh, RenderTexture, Shader, Sprite, type Renderer } from "pixi.js";
import gsap from "gsap";

const NEBULA_VERTEX = /* glsl */ `
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vUV = aUV;
}`;

// A slow vortex of paint: polar twist toward the centre, two layers of domain
// warping, then the result is cut into a few flat bands with a dither between
// them, so it reads as pixel art rather than a smooth gradient.
const NEBULA_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vUV;
out vec4 finalColor;
uniform float uTime;
uniform vec2 uRes;
uniform vec3 uDeep;
uniform vec3 uMid;
uniform vec3 uGlow;
uniform vec3 uFlashColor;
uniform float uFlash;
uniform float uTwist;

float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 15731.743); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.07 + vec2(3.1, 7.7); a *= 0.5; }
  return v;
}
float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float bayer(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
void main() {
  vec2 pix = floor(vUV * uRes);
  vec2 uv = (pix - 0.5 * uRes) / uRes.y;
  float r = length(uv * vec2(0.85, 1.0));
  float a = atan(uv.y, uv.x) + uTwist / (r + 0.42) + uTime * 0.035;
  vec2 p = vec2(cos(a), sin(a)) * r;
  vec2 q = vec2(fbm(p * 2.3 + uTime * 0.02), fbm(p * 2.3 + vec2(4.7, 1.9) - uTime * 0.017));
  vec2 w = vec2(fbm(p * 1.7 + 2.2 * q + vec2(1.3, 8.2)), fbm(p * 1.7 + 2.2 * q + uTime * 0.01));
  float n = fbm(p * 1.5 + 2.6 * w);
  float arms = 0.5 + 0.5 * sin(a * 2.0 - r * 7.0 + n * 5.0);
  float t = clamp(n * 1.05 + arms * 0.28 - r * 0.42, 0.0, 1.0);
  // Flat bands, dithered at their edges.
  float bands = 5.0;
  t = floor(t * bands + bayer(pix) * 0.55 + 0.2) / bands;
  vec3 col = mix(uDeep, uMid, smoothstep(0.1, 0.55, t));
  col = mix(col, uGlow, smoothstep(0.6, 1.0, t) * 0.85);
  // Sparse twinkling star pixels.
  float h = hash(pix);
  if (h > 0.9965) col += vec3(1.0, 0.92, 0.75) * (0.55 + 0.45 * sin(uTime * 2.4 + h * 91.0));
  col *= 1.0 - 0.5 * smoothstep(0.5, 1.1, length(uv));
  col = mix(col, uFlashColor, uFlash);
  finalColor = vec4(col, 1.0);
}`;

const CRT_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uInputClamp;
uniform float uAberration;
uniform float uCurve;
uniform float uPixel;
void main() {
  vec2 span = uOutputFrame.zw * uInputSize.zw;
  vec2 uv = vTextureCoord / span;
  vec2 c = uv - 0.5;
  uv = 0.5 + c * (1.0 + uCurve * dot(c, c));
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) { finalColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec2 tc = uv * span;
  // Coarser screen pixels at the higher pixel levels.
  if (uPixel > 1.0) tc = (floor(tc * uInputSize.xy / uPixel) + 0.5) * uPixel * uInputSize.zw;
  vec2 off = c * 2.0 * uAberration * uInputSize.zw;
  float red = texture(uTexture, clamp(tc + off, uInputClamp.xy, uInputClamp.zw)).r;
  vec4 mid = texture(uTexture, tc);
  float blue = texture(uTexture, clamp(tc - off, uInputClamp.xy, uInputClamp.zw)).b;
  finalColor = vec4(red, mid.g, blue, mid.a);
}`;

type RGB = [number, number, number];
const rgb = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/**
 * Colour moods of the sky: the background tells you what kind of deal it is.
 * They stay dark during play, so the cards are always the brightest thing.
 */
export const MOODS = {
  calm: { deep: "#080618", mid: "#1e1648", glow: "#174a66" },
  grande: { deep: "#100416", mid: "#420d33", glow: "#8f2543" },
  ladder: { deep: "#031114", mid: "#0b3837", glow: "#237a63" },
  menu: { deep: "#0a0620", mid: "#32175f", glow: "#93471c" },
} as const;
export type Mood = keyof typeof MOODS;

export class NebulaSky {
  readonly sprite: Sprite;
  private mesh: Mesh<Geometry, Shader>;
  private target: RenderTexture;
  private u: Record<string, unknown>;
  private colors = { deep: rgb(MOODS.menu.deep), mid: rgb(MOODS.menu.mid), glow: rgb(MOODS.menu.glow) };
  private flashState = { v: 0, color: rgb("#ffffff") };
  private time = Math.random() * 100;
  /** Extra twist, raised briefly on big moments. */
  twist = { v: 0.9 };

  private screen = { w: 1, h: 1 };

  constructor(private renderer: Renderer, private w = 320, private h = 200) {
    const geometry = new Geometry({
      attributes: { aPosition: [0, 0, 1, 0, 1, 1, 0, 1], aUV: [0, 0, 1, 0, 1, 1, 0, 1] },
      indexBuffer: [0, 1, 2, 0, 2, 3],
    });
    const shader = Shader.from({
      gl: { vertex: NEBULA_VERTEX, fragment: NEBULA_FRAGMENT },
      resources: {
        nebula: {
          uTime: { value: 0, type: "f32" },
          uRes: { value: new Float32Array([w, h]), type: "vec2<f32>" },
          uDeep: { value: new Float32Array(this.colors.deep), type: "vec3<f32>" },
          uMid: { value: new Float32Array(this.colors.mid), type: "vec3<f32>" },
          uGlow: { value: new Float32Array(this.colors.glow), type: "vec3<f32>" },
          uFlashColor: { value: new Float32Array([1, 1, 1]), type: "vec3<f32>" },
          uFlash: { value: 0, type: "f32" },
          uTwist: { value: 0.9, type: "f32" },
        },
      },
    });
    this.mesh = new Mesh({ geometry, shader });
    this.mesh.scale.set(w, h);
    this.u = (shader.resources.nebula as { uniforms: Record<string, unknown> }).uniforms;
    this.target = RenderTexture.create({ width: w, height: h, scaleMode: "nearest" });
    this.sprite = new Sprite(this.target);
  }

  update(deltaMS: number) {
    this.time += deltaMS / 1000;
    const u = this.u;
    u.uTime = this.time;
    (u.uDeep as Float32Array).set(this.colors.deep);
    (u.uMid as Float32Array).set(this.colors.mid);
    (u.uGlow as Float32Array).set(this.colors.glow);
    (u.uFlashColor as Float32Array).set(this.flashState.color);
    u.uFlash = this.flashState.v;
    u.uTwist = this.twist.v;
    this.renderer.render({ container: this.mesh, target: this.target, clear: true });
  }

  /** Fades the sky to another mood. */
  setMood(mood: Mood) {
    const m = MOODS[mood];
    for (const key of ["deep", "mid", "glow"] as const) {
      const to = rgb(m[key]);
      gsap.to(this.colors[key], { 0: to[0], 1: to[1], 2: to[2], duration: 1.6, ease: "sine.inOut" });
    }
  }

  /** A brief wash of colour over the whole sky. */
  flash(color: string, strength = 0.4) {
    this.flashState.color = rgb(color);
    gsap.fromTo(this.flashState, { v: strength }, { v: 0, duration: 0.9, ease: "power2.out" });
    gsap.fromTo(this.twist, { v: 0.9 + strength * 1.5 }, { v: 0.9, duration: 2.2, ease: "power2.out" });
  }

  /** Renders the sky at a new size (fewer pixels look chunkier). */
  setResolution(w: number, h: number) {
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.mesh.scale.set(w, h);
    (this.u.uRes as Float32Array).set([w, h]);
    const old = this.target;
    this.target = RenderTexture.create({ width: w, height: h, scaleMode: "nearest" });
    this.sprite.texture = this.target;
    old.destroy(true);
    this.cover(this.screen.w, this.screen.h);
  }

  /** Covers a screen of the given size, cropping like CSS `cover`. */
  cover(width: number, height: number) {
    this.screen = { w: width, h: height };
    const s = Math.max(width / this.w, height / this.h);
    this.sprite.scale.set(s);
    this.sprite.position.set((width - this.w * s) / 2, (height - this.h * s) / 2);
  }
}

export class CrtFilter extends Filter {
  private u: Record<string, number>;
  private ab = { v: 0.6 };
  /** Resting colour fringe, set by the pixel level. */
  private rest = 0.6;
  constructor() {
    super({
      glProgram: GlProgram.from({
        vertex: defaultFilterVertex,
        fragment: CRT_FRAGMENT,
        name: "lagrande-crt",
      }),
      resources: {
        crt: {
          uAberration: { value: 0.6, type: "f32" },
          uCurve: { value: 0.045, type: "f32" },
          uPixel: { value: 1, type: "f32" },
        },
      },
    });
    this.u = (this.resources.crt as { uniforms: Record<string, number> }).uniforms;
  }
  /** Spikes the colour fringing, then lets it settle. */
  spike(pixels: number) {
    const v = pixels * (this.rest > 0 ? 1 : 0.4);
    gsap.fromTo(this.ab, { v }, { v: this.rest, duration: 0.8, ease: "power3.out", onUpdate: () => (this.u.uAberration = this.ab.v) });
  }

  /** Applies a pixel level: screen block size (in texels), glass curve and fringe. */
  configure(block: number, curve: number, aberration: number) {
    this.u.uPixel = block;
    this.u.uCurve = curve;
    this.rest = aberration;
    this.ab.v = aberration;
    this.u.uAberration = aberration;
  }
}

const defaultFilterVertex = /* glsl */ `
in vec2 aPosition;
out vec2 vTextureCoord;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
vec4 filterVertexPosition(void) {
  vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
  position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  return vec4(position, 0.0, 1.0);
}
vec2 filterTextureCoord(void) {
  return aPosition * (uOutputFrame.zw * uInputSize.zw);
}
void main(void) {
  gl_Position = filterVertexPosition();
  vTextureCoord = filterTextureCoord();
}`;
