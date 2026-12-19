// Screen effects: the sky behind the table (a shader rendered at low resolution
// and scaled up with hard pixels; its scenes are in scenes.ts) and a CRT pass
// over everything (curved glass, colour fringes that flare on big moments).
import { Filter, Geometry, GlProgram, Mesh, RenderTexture, Shader, Sprite, UniformGroup, type Renderer, type WebGLRenderer } from "pixi.js";
import gsap from "gsap";
import type { Contract } from "../engine/protocol";
import { SCENE, SKY_FRAGMENTS } from "./scenes";

const SKY_VERTEX = /* glsl */ `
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

/** The nebula's colours behind the menu, and at the table before a game is chosen. */
const MOODS = {
  calm: { deep: "#080618", mid: "#1e1648", glow: "#174a66" },
  menu: { deep: "#0a0620", mid: "#32175f", glow: "#93471c" },
} as const;
type Mood = keyof typeof MOODS;

export class Sky {
  readonly sprite: Sprite;
  private geometry = new Geometry({
    attributes: { aPosition: [0, 0, 1, 0, 1, 1, 0, 1], aUV: [0, 0, 1, 0, 1, 1, 0, 1] },
    indexBuffer: [0, 1, 2, 0, 2, 3],
  });
  /** One mesh for each scene, made when its shader is first needed. */
  private meshes: Mesh<Geometry, Shader>[] = [];
  /** The scenes compiled or compiling. The nebula is there from the first frame. */
  private ready: (Promise<void> | undefined)[] = [Promise.resolve()];
  private group: UniformGroup;
  private target: RenderTexture;
  private u: Record<string, unknown>;
  private colors = { deep: rgb(MOODS.menu.deep), mid: rgb(MOODS.menu.mid), glow: rgb(MOODS.menu.glow) };
  private mood: Mood = "menu";
  private flashState = { v: 0, color: rgb("#ffffff") };
  private time = Math.random() * 100;
  /** Extra twist of the nebula, raised briefly on big moments. */
  private twist = { v: 0.9 };
  /** The scene on show, the one before it, and how far the new one has opened. */
  private scene = 0;
  private prev = 0;
  /** The scene asked for: it opens as soon as its shader is compiled. */
  private wanted = 0;
  private wipe = { v: 1 };
  private progress = { v: 0 };
  /** The progress last told, for a sky that is still compiling. */
  private hour: number | null = null;
  private table: [number, number, number] = [0, 0, 0.21];

  private w = 1;
  private h = 1;
  private screen = { w: 1, h: 1 };
  private level: readonly [number, number] = [320, 200];

  constructor(private renderer: Renderer) {
    this.group = new UniformGroup({
      uTime: { value: 0, type: "f32" },
      uRes: { value: new Float32Array([1, 1]), type: "vec2<f32>" },
      uDeep: { value: new Float32Array(this.colors.deep), type: "vec3<f32>" },
      uMid: { value: new Float32Array(this.colors.mid), type: "vec3<f32>" },
      uGlow: { value: new Float32Array(this.colors.glow), type: "vec3<f32>" },
      uFlashColor: { value: new Float32Array([1, 1, 1]), type: "vec3<f32>" },
      uFlash: { value: 0, type: "f32" },
      uTwist: { value: 0.9, type: "f32" },
      uWipe: { value: 1, type: "f32" },
      uEdge: { value: new Float32Array([1, 1, 1]), type: "vec3<f32>" },
      uTable: { value: new Float32Array(this.table), type: "vec3<f32>" },
      uProgress: { value: 0, type: "f32" },
    });
    this.u = this.group.uniforms as unknown as Record<string, unknown>;
    this.target = RenderTexture.create({ width: 1, height: 1, scaleMode: "nearest" });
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
    (u.uTable as Float32Array).set(this.table);
    u.uFlash = this.flashState.v;
    u.uTwist = this.twist.v;
    u.uProgress = this.progress.v;
    const opening = this.wipe.v < 1;
    if (opening) {
      u.uWipe = 1;
      this.draw(this.prev, true);
    }
    u.uWipe = this.wipe.v;
    this.draw(this.scene, !opening);
  }

  private draw(scene: number, clear: boolean) {
    this.renderer.render({ container: this.mesh(scene), target: this.target, clear });
  }

  private mesh(scene: number) {
    let mesh = this.meshes[scene];
    if (!mesh) {
      const shader = Shader.from({ gl: { vertex: SKY_VERTEX, fragment: SKY_FRAGMENTS[scene] }, resources: { sky: this.group } });
      mesh = this.meshes[scene] = new Mesh({ geometry: this.geometry, shader });
      mesh.scale.set(this.w, this.h);
    }
    return mesh;
  }

  /** Compiles the skies of the games one after the other, while the menu is up. */
  async warm() {
    for (let scene = 1; scene < SKY_FRAGMENTS.length; scene++) await this.prepare(scene);
  }

  /**
   * Compiles one scene without stopping the page. A driver can take half a second
   * over a shader, and Pixi waits for it; so a twin of the program is compiled on
   * the side first, and Pixi's own then comes out of the browser's cache.
   */
  private prepare(scene: number) {
    return (this.ready[scene] ??= this.compile(scene));
  }

  private async compile(scene: number) {
    const gl = (this.renderer as WebGLRenderer).gl, aside = gl?.getExtension("KHR_parallel_shader_compile");
    const mesh = this.mesh(scene), source = mesh.shader!.glProgram;
    if (aside) {
      const twin = gl.createProgram()!;
      for (const [type, code] of [[gl.VERTEX_SHADER, source.vertex!], [gl.FRAGMENT_SHADER, source.fragment!]] as const) {
        const part = gl.createShader(type)!;
        gl.shaderSource(part, code);
        gl.compileShader(part);
        gl.attachShader(twin, part);
        gl.deleteShader(part);
      }
      const done = async () => {
        gl.linkProgram(twin);
        while (!gl.isContextLost() && !gl.getProgramParameter(twin, aside.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 30));
      };
      await done();
      // Pixi links a second time, with the attributes in alphabetical order.
      gl.bindAttribLocation(twin, 0, "aPosition");
      gl.bindAttribLocation(twin, 1, "aUV");
      await done();
      gl.deleteProgram(twin);
    }
    // Drawn once, out of sight, so that the first real frame has nothing left to do.
    const spot = RenderTexture.create({ width: 1, height: 1 });
    this.renderer.render({ container: mesh, target: spot });
    spot.destroy(true);
  }

  /**
   * Opens the sky of a game out of the middle of the table, or the nebula again
   * between games. `progress` is how far the game has already come.
   */
  show(game: Contract | null, edge: string, progress = 0, quick = false) {
    const scene = game ? SCENE[game] : 0;
    if (scene === this.wanted) return;
    this.wanted = scene;
    void this.prepare(scene).then(() => {
      // Something else may have been asked for while it compiled.
      if (this.wanted === scene && this.scene !== scene) this.openSky(scene, edge, game ? this.hour ?? progress : null, quick);
    });
    this.hour = null;
  }

  private openSky(scene: number, edge: string, progress: number | null, quick: boolean) {
    this.prev = this.scene;
    this.scene = scene;
    (this.u.uEdge as Float32Array).set(rgb(edge));
    // The old sky keeps the hour it had while the nebula closes over it.
    if (progress !== null) {
      gsap.killTweensOf(this.progress);
      this.progress.v = progress;
    }
    gsap.fromTo(this.wipe, { v: 0 }, { v: 1, duration: quick ? 0.01 : 1.5, ease: "power2.inOut" });
  }

  /** How far the game has come, 0 to 1: the sun sets, the gold piles up. */
  advance(progress: number) {
    this.hour = progress;
    // A sky still compiling opens at the right hour by itself.
    if (this.wanted !== this.scene) return;
    gsap.to(this.progress, { v: progress, duration: 1.8, ease: "sine.inOut", overwrite: true });
  }

  /** The nebula's colours: the menu's, or the calmer ones of the table. */
  setMood(mood: Mood) {
    if (mood === this.mood) return;
    this.mood = mood;
    for (const key of ["deep", "mid", "glow"] as const) {
      const to = rgb(MOODS[mood][key]);
      gsap.to(this.colors[key], { 0: to[0], 1: to[1], 2: to[2], duration: 1.6, ease: "sine.inOut" });
    }
  }

  /** A brief wash of colour over the whole sky. */
  flash(color: string, strength = 0.4) {
    this.flashState.color = rgb(color);
    gsap.fromTo(this.flashState, { v: strength }, { v: 0, duration: 0.9, ease: "power2.out" });
    gsap.fromTo(this.twist, { v: 0.9 + strength * 1.5 }, { v: 0.9, duration: 2.2, ease: "power2.out" });
  }

  /** How coarse the sky is: the pixels of a landscape screen (fewer look chunkier). */
  setResolution(level: readonly [number, number]) {
    this.level = level;
    this.fit();
  }

  /** Fills a screen of the given size. `table` is the astrolabe on it: middle and radius. */
  cover(width: number, height: number, table: { x: number; y: number; r: number }) {
    this.screen = { w: width, h: height };
    this.table = [(table.x - width / 2) / height, (height / 2 - table.y) / height, table.r / height];
    this.fit();
  }

  /** One sky pixel is a whole square on screen, whatever the window's shape. */
  private fit() {
    const { w: width, h: height } = this.screen, [a, b] = this.level;
    const size = width >= height ? Math.max(width / a, height / b) : Math.max(width / b, height / a);
    const w = Math.max(1, Math.ceil(width / size)), h = Math.max(1, Math.ceil(height / size));
    if (w !== this.w || h !== this.h) {
      this.w = w;
      this.h = h;
      for (const mesh of this.meshes) mesh?.scale.set(w, h);
      (this.u.uRes as Float32Array).set([w, h]);
      const old = this.target;
      this.target = RenderTexture.create({ width: w, height: h, scaleMode: "nearest" });
      this.sprite.texture = this.target;
      old.destroy(true);
    }
    this.sprite.scale.set(size);
    this.sprite.position.set((width - w * size) / 2, (height - h * size) / 2);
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
