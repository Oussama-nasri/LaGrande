// The skies, a fragment shader each: the nebula of the menu and the choosing, and
// a place for each of the eight games. Everything is drawn at low
// resolution in flat dithered bands, so it reads as pixel art once scaled up.
//
// Shared by every scene:
//   p  the pixel, y up, the screen 1 high and 2*H wide, (0, 0) in its middle
//   c  the same, measured from the middle of the table
//   U  the astrolabe's radius in those units, so scenes can wrap around it
//   T  seconds;  G  how far the game has come, from 0 to 1
//   W  shrinks side scenery on narrow screens
// They stay dark where the cards lie: the cards are always the brightest thing.
import type { Contract } from "../engine/protocol";

/** Each game's place in SKY_FRAGMENTS; 0 is the nebula. */
export const SCENE: Record<Contract, number> = {
  diamond_rush: 1,
  kill_the_king: 2,
  cursed_eight: 3,
  last_call: 4,
  ladies_night: 5,
  greedy_hands: 6,
  la_grande: 7,
  jacks_ladder: 8,
};

const COMMON = /* glsl */ `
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
uniform float uWipe;
uniform vec3 uEdge;
uniform vec3 uTable;
uniform float uProgress;

float H, B, T, G, U, W;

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
/** Cuts a value into n flat steps, dithered where they meet. */
float steps(float t, float n) { return floor(clamp(t, 0.0, 1.0) * n + B * 0.85 + 0.08) / n; }
vec3 ramp(float t, vec3 a, vec3 b, vec3 c, vec3 d) {
  t = clamp(t, 0.0, 1.0) * 3.0;
  return t < 1.0 ? mix(a, b, t) : t < 2.0 ? mix(b, c, t - 1.0) : mix(c, d, t - 2.0);
}
float segment(vec2 p, vec2 a, vec2 b) {
  vec2 q = p - a, d = b - a;
  return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0));
}
/** Sparse twinkling star pixels. */
vec3 stars(vec2 pix, float amount) {
  // Hashed twice: once leaves the stars in visible rows.
  float h = hash(pix + 61.0 * hash(pix.yx * 0.37));
  return h > 1.0 - 0.0035 * amount ? vec3(1.0, 0.92, 0.75) * (0.55 + 0.45 * sin(T * 2.4 + h * 9100.0)) : vec3(0.0);
}
`;

const NEBULA = /* glsl */ `
// A slow vortex of paint: polar twist toward the centre and two layers of
// domain warping.
vec3 nebula(vec2 p0, vec2 pix) {
  float r = length(p0 * vec2(0.85, 1.0));
  float a = atan(p0.y, p0.x) + uTwist / (r + 0.42) + T * 0.035;
  vec2 p = vec2(cos(a), sin(a)) * r;
  vec2 q = vec2(fbm(p * 2.3 + T * 0.02), fbm(p * 2.3 + vec2(4.7, 1.9) - T * 0.017));
  vec2 w = vec2(fbm(p * 1.7 + 2.2 * q + vec2(1.3, 8.2)), fbm(p * 1.7 + 2.2 * q + T * 0.01));
  float n = fbm(p * 1.5 + 2.6 * w);
  float arms = 0.5 + 0.5 * sin(a * 2.0 - r * 7.0 + n * 5.0);
  float t = clamp(n * 1.05 + arms * 0.28 - r * 0.42, 0.0, 1.0);
  t = floor(t * 5.0 + B * 0.55 + 0.2) / 5.0;
  vec3 col = mix(uDeep, uMid, smoothstep(0.1, 0.55, t));
  col = mix(col, uGlow, smoothstep(0.6, 1.0, t) * 0.85);
  return col + stars(pix, 1.0);
}
`;

const DIAMOND = /* glsl */ `
// Diamond Rush: a cave of amber crystals. More of them glow with every trick.
// One row of crystals growing up from y = 0; returns their light, or -1.
float crystals(vec2 q, float seed, float dens, float lo, float hi) {
  float lit = -1.0, front = -1.0, k = floor(q.x * dens);
  for (int i = -1; i <= 1; i++) {
    float id = k + float(i);
    float r1 = hash(vec2(id, seed)), r2 = hash(vec2(id, seed + 7.0)), r3 = hash(vec2(id, seed + 13.0));
    float side = min(abs(id + 0.5) / dens / H, 1.0);
    float h = mix(lo, hi, r1) * mix(0.4, 1.25, side * side);
    float w = (0.3 + 0.36 * r2) / dens;
    float dx = (q.x - (id + 0.5 + (r3 - 0.5) * 0.6) / dens - (r2 - 0.5) * 0.6 * q.y) / w;
    float tip = h - w * 1.3;
    if (abs(dx) < 1.0 && q.y < h - abs(dx - (r3 - 0.5) * 0.5) * w * 1.3 && r2 > front) {
      front = r2;
      // Three faces of a cut stone, and a brighter bevel at the point.
      lit = dx < -0.35 ? 0.62 : dx < 0.3 ? 0.4 : 0.16;
      if (q.y > tip) lit += 0.2;
      lit *= 0.55 + 0.45 * q.y / h;
      // Some hold a light of their own, which wakes as the game goes on.
      lit += step(r1, G * 0.9) * (0.2 + 0.1 * sin(T * 1.3 + r3 * 20.0));
      // Bright edges where two faces meet.
      float line = 0.7 / uRes.y / w;
      if (abs(dx + 0.35) < line || abs(dx - 0.3) < line) lit += 0.22;
      if (1.0 - abs(dx) < line * 1.6) lit *= 0.45;
    }
  }
  return lit;
}
vec3 diamond(vec2 p, vec2 c) {
  // The far wall, cut into flat facets by three sets of lines.
  vec2 q = p * 5.0;
  float f = hash(vec2(floor(dot(q, vec2(0.96, 0.28))), 1.0)) + hash(vec2(floor(dot(q, vec2(-0.5, 0.87))), 2.0)) + hash(vec2(floor(dot(q, vec2(0.36, 0.93)) * 1.2), 3.0));
  float glow = exp(-length(c * vec2(0.7, 1.0)) * 3.2);
  vec3 col = ramp(steps(f * 0.17 + glow * 0.42, 9.0), vec3(0.035, 0.02, 0.06), vec3(0.11, 0.05, 0.1), vec3(0.3, 0.12, 0.06), vec3(0.5, 0.22, 0.06));
  // A gleam runs across the cave now and then.
  float gleam = step(abs(dot(p, vec2(0.83, 0.55)) - (fract(T * 0.085) * 4.0 - 2.0)), 0.03);
  col += gleam * 0.05;
  float back = max(crystals(vec2(p.x + 0.07, p.y + 0.5), 3.0, 7.0, 0.14, 0.42), crystals(vec2(p.x, 0.5 - p.y), 5.0, 8.0, 0.14, 0.34));
  if (back >= 0.0) col = ramp(steps(back * 0.7 + gleam * 0.3, 8.0), vec3(0.06, 0.03, 0.08), vec3(0.2, 0.08, 0.09), vec3(0.42, 0.17, 0.06), vec3(0.7, 0.36, 0.1));
  float front = crystals(vec2(p.x, p.y + 0.54), 11.0, 4.6, 0.16, 0.5);
  if (front < 0.0) front = crystals(vec2(p.x + 0.03, 0.52 - p.y), 17.0, 5.6, 0.1, 0.34) * 0.8;
  if (front >= 0.0) col = ramp(steps(front + gleam * 0.45, 9.0), vec3(0.1, 0.04, 0.08), vec3(0.42, 0.16, 0.06), vec3(0.82, 0.4, 0.09), vec3(1.0, 0.82, 0.46));
  return col;
}
`;

const KING = /* glsl */ `
// Kill the King: a throne hall. A slow red sunburst, columns, banners with the
// heart, and torches that burn higher as the game goes on.
float heart(vec2 q) {
  q.x = abs(q.x);
  q.y += 0.12;
  return length(vec2(q.x - 0.42, q.y - 0.32)) < 0.46 || (q.y < 0.42 && q.y > -0.75 && q.x < (q.y + 0.75) * 0.75) ? 1.0 : 0.0;
}
vec3 king(vec2 p, vec2 c) {
  float ax = abs(p.x), r = length(c), a = atan(c.y, c.x);
  float fall = exp(-r * 2.1);
  float ray = step(0.0, sin(a * 12.0 + T * 0.1));
  float t = 0.06 + ray * 0.26 * fall + fall * 0.42 + 0.1 * noise(p * 5.0 + T * 0.05);
  vec3 col = ramp(steps(t, 9.0), vec3(0.04, 0.01, 0.035), vec3(0.17, 0.025, 0.07), vec3(0.42, 0.06, 0.1), vec3(0.72, 0.17, 0.13));
  // Torches on the inner columns.
  float flick = 0.8 + 0.2 * noise(vec2(T * 7.0, sign(p.x) * 5.0));
  vec2 torch = vec2(ax - H * 0.7, p.y - 0.1);
  float fire = exp(-length(torch) * (7.5 - 2.5 * G)) * flick;
  // Two columns a side.
  for (int i = 0; i < 2; i++) {
    float w = (i == 0 ? 0.04 : 0.055) * W, d = (ax - H * (i == 0 ? 0.7 : 0.965)) / w;
    float cap = p.y > 0.33 ? 1.35 + step(0.36, p.y) * 0.25 : p.y < -0.25 ? 1.35 : 1.0;
    if (abs(d) < cap && p.y > -0.31) {
      // Fluted stone, lit from the middle of the hall.
      float lit = 0.46 + 0.34 * sqrt(max(0.0, 1.0 - d * d / (cap * cap))) - 0.26 * d - 0.16 * step(0.5, fract(d * 2.5)) * step(cap, 1.01);
      col = ramp(steps(lit * (0.62 + 0.75 * fire), 8.0), vec3(0.05, 0.015, 0.04), vec3(0.2, 0.05, 0.09), vec3(0.45, 0.14, 0.14), vec3(0.8, 0.36, 0.2));
    }
  }
  col += vec3(0.75, 0.26, 0.06) * steps(fire * 0.55, 7.0);
  // The banners.
  float bw = 0.075 * W, sway = sin(T * 0.8 + p.y * 6.0 + sign(p.x)) * 0.007 * (0.5 - p.y);
  vec2 b = vec2((ax - H * 0.45 - sway) / bw, p.y);
  float foot = -0.02 + 0.05 * W * (1.0 - abs(b.x));
  if (abs(b.x) < 1.0 && p.y > foot) {
    float fold = 0.5 + 0.2 * sin(b.x * 5.0 + p.y * 7.0 + T * 0.8);
    vec3 cloth = ramp(steps(fold, 5.0), vec3(0.13, 0.01, 0.05), vec3(0.3, 0.03, 0.08), vec3(0.5, 0.06, 0.12), vec3(0.64, 0.12, 0.16));
    float trim = step(0.84, abs(b.x)) + step(p.y, foot + 0.014);
    cloth = mix(cloth, vec3(0.62, 0.33, 0.1), min(trim, 1.0));
    vec2 e = vec2(b.x, (p.y - 0.14) / bw) * 1.75;
    cloth = mix(cloth, vec3(0.78, 0.46, 0.14), heart(e));
    // A crown over the heart.
    vec2 k = vec2(b.x * 1.75, (p.y - 0.14) / bw * 1.75 - 1.25);
    float kx = abs(k.x), point = max(0.0, 1.0 - min(kx, abs(kx - 0.72)) * 3.0);
    if (kx < 0.84 && k.y > 0.0 && k.y < 0.24 + 0.62 * point && abs(k.y - 0.2) > 0.045) cloth = vec3(0.86, 0.54, 0.18);
    col = cloth * (0.62 + 0.5 * fire + 0.25 * fall);
  }
  // The flames themselves.
  vec2 fl = vec2(torch.x + (noise(vec2(p.y * 24.0 - T * 5.0, sign(p.x))) - 0.5) * 0.02, torch.y);
  float size = (0.045 + 0.02 * G) * flick;
  float body = fl.y < 0.0 ? length(fl) / 0.016 : abs(fl.x) / (0.016 * max(0.0, 1.0 - fl.y / size) + 0.0001);
  if (body < 1.0 && fl.y < size) col = body < 0.5 ? vec3(1.0, 0.82, 0.42) : vec3(0.95, 0.42, 0.1);
  if (abs(torch.x) < 0.012 && torch.y < -0.012 && torch.y > -0.05) col = vec3(0.3, 0.14, 0.07);
  // A floor of checks running to the horizon, with a carpet.
  float depth = -0.3 - p.y;
  if (depth > 0.0) {
    float z = 0.12 / (depth + 0.035), x = p.x * z;
    float check = mod(floor(x * 3.2) + floor(z * 4.0 + 0.5), 2.0);
    float near = smoothstep(0.0, 0.2, depth);
    col = mix(vec3(0.09, 0.02, 0.05), vec3(0.22, 0.05, 0.09), check * (0.4 + 0.6 * B)) * (0.6 + 0.6 * near);
    if (abs(x) < 0.34) col = vec3(0.34, 0.04, 0.09) * (0.7 + 0.4 * near);
    if (abs(abs(x) - 0.32) < 0.02) col = vec3(0.5, 0.26, 0.09);
    col += vec3(0.3, 0.09, 0.03) * steps(exp(-length(vec2(ax - H * 0.7, depth * 2.0)) * 6.0) * flick, 5.0);
  }
  return col;
}
`;

const CURSED = /* glsl */ `
// The Cursed Eight: a swamp at midnight. A huge 8 of pale fire hangs in the
// fog behind the table, and the fog thickens.
vec3 cursed(vec2 p, vec2 c, vec2 pix) {
  float n = fbm(p * vec2(1.8, 3.0) + vec2(T * 0.035, -T * 0.012));
  float m = fbm(p * vec2(3.2, 5.0) + n * 1.6 - vec2(T * 0.05, 0.0));
  float fog = n * m * (1.15 + 0.75 * G) + 0.12 * smoothstep(0.1, -0.5, p.y);
  // Two rings of cold fire, the lower one larger. They waver.
  float R = min(0.2, H * 0.62), wob = (noise(p * 9.0 + vec2(0.0, -T * 0.9)) - 0.5) * 0.035;
  float top = abs(length(c - vec2(0.0, R * 1.02)) - R + wob), low = abs(length(c + vec2(0.0, R * 1.1)) - R * 1.12 + wob);
  float d = min(top, low), pulse = 0.78 + 0.22 * sin(T * 1.1) * sin(T * 0.37 + 1.0);
  float eight = (smoothstep(0.034, 0.004, d) * 0.5 + 0.34 * exp(-d * 13.0)) * pulse * (0.72 + 0.4 * G);
  // Licks of flame rise off it.
  eight += smoothstep(0.075, 0.0, d) * step(0.66, noise(vec2(p.x * 22.0, p.y * 9.0 - T * 1.6))) * 0.22 * pulse;
  vec3 col = ramp(steps(0.08 + fog * 0.55 + eight, 10.0), vec3(0.012, 0.03, 0.03), vec3(0.04, 0.13, 0.08), vec3(0.14, 0.36, 0.12), vec3(0.62, 0.95, 0.36));
  // Black water, with the glow broken into ripples.
  float shore = -0.33 + 0.015 * sin(p.x * 9.0) + 0.02 * noise(vec2(p.x * 14.0, 2.0));
  if (p.y < shore) {
    float rip = noise(vec2(p.x * 7.0 + sin(T * 0.5 + p.y * 40.0) * 0.5, p.y * 60.0 + T * 0.4));
    float under = exp(-abs(c.x) * 5.0) * 0.55 * pulse + 0.14;
    col = ramp(steps(step(0.55, rip) * under, 6.0), vec3(0.008, 0.025, 0.025), vec3(0.03, 0.1, 0.06), vec3(0.12, 0.3, 0.1), vec3(0.3, 0.6, 0.2));
  }
  // Bare trees lean in from both sides.
  float s = sign(p.x), j = s * 0.03 + (noise(p * 16.0) - 0.5) * 0.022;
  vec2 q = vec2((H - abs(p.x)) / W + j, p.y);
  float tree = segment(q, vec2(0.02, -0.5), vec2(0.07, -0.05)) - 0.034;
  tree = min(tree, segment(q, vec2(0.07, -0.05), vec2(0.04 + s * 0.02, 0.3)) - 0.02);
  tree = min(tree, segment(q, vec2(0.065, -0.02), vec2(0.19, 0.16 + s * 0.04)) - 0.012);
  tree = min(tree, segment(q, vec2(0.14, 0.09), vec2(0.28, 0.1 - s * 0.05)) - 0.007);
  tree = min(tree, segment(q, vec2(0.19, 0.16 + s * 0.04), vec2(0.23, 0.33)) - 0.006);
  tree = min(tree, segment(q, vec2(0.05, 0.16), vec2(0.15, 0.36 - s * 0.03)) - 0.009);
  tree = min(tree, segment(q, vec2(0.04, -0.28), vec2(0.17, -0.5)) - 0.016);
  if (tree < 0.0) col = tree > -0.006 && s * (noise(p * 30.0) - 0.4) > 0.0 ? vec3(0.06, 0.16, 0.08) : vec3(0.01, 0.022, 0.024);
  // A veil of mist in front of everything, low down.
  float veil = fbm(vec2(p.x * 2.4 - T * 0.06, p.y * 7.0)) * smoothstep(-0.02, -0.42, p.y);
  return mix(col, vec3(0.1, 0.25, 0.13), steps(veil * (0.7 + 0.7 * G), 5.0) * 0.6);
}
`;

const DUSK = /* glsl */ `
// Last Call: a colossal hourglass in the desert. The sun goes down and the
// sand runs out with the tricks, so the last one is played in the dark.
vec3 dusk(vec2 p, vec2 pix) {
  float hy = -0.17, t = clamp((p.y - hy) / (0.5 - hy), 0.0, 1.0);
  float night = smoothstep(0.1, 1.0, G);
  float b = steps(t, 11.0);
  vec3 day = ramp(b, vec3(0.86, 0.4, 0.2), vec3(0.6, 0.2, 0.29), vec3(0.28, 0.12, 0.34), vec3(0.11, 0.07, 0.25));
  vec3 dark = ramp(b, vec3(0.3, 0.12, 0.25), vec3(0.11, 0.06, 0.22), vec3(0.045, 0.035, 0.14), vec3(0.02, 0.018, 0.07));
  vec3 col = mix(day * 0.8, dark, night);
  if (b > 0.25) col += stars(pix, 0.4 + 2.0 * night) * (0.35 + 0.65 * night);
  // The sun.
  vec2 sp = p - vec2(H * 0.47, mix(0.1, -0.34, G));
  float sun = length(sp);
  col += vec3(0.8, 0.3, 0.08) * steps(exp(-sun * 5.5) * 0.7, 7.0) * (1.0 - 0.6 * night);
  if (sun < 0.115 * mix(1.0, W, 0.5)) col = mix(vec3(1.0, 0.45, 0.2), vec3(1.0, 0.8, 0.45), steps(sp.y * 4.0 + 0.6, 4.0));
  // Thin clouds lying along the horizon.
  float cl = noise(vec2(p.x * 2.6 + T * 0.02, p.y * 30.0));
  if (cl > 0.74 && t > 0.06 && t < 0.62) col = mix(col, mix(vec3(0.95, 0.5, 0.34), vec3(0.2, 0.12, 0.3), night), 0.45);
  // The hourglass.
  float k = mix(0.72, 1.0, W);
  vec2 q = (p - vec2(-H * 0.5, 0.06)) / k;
  float ay = abs(q.y), qx = abs(q.x), wall = 0.012 + 0.098 * smoothstep(0.0, 0.17, ay);
  vec3 rock = mix(vec3(0.26, 0.11, 0.19), vec3(0.07, 0.04, 0.12), night), edge = mix(vec3(0.95, 0.52, 0.3), vec3(0.36, 0.2, 0.38), night);
  if (ay < 0.23) {
    if (qx < wall) {
      float left = 1.0 - G;
      bool sand = q.y > 0.0 ? q.y < 0.2 * left - 0.02 * (1.0 - qx / wall) * step(0.02, left) : q.y < -0.23 + 0.17 * G + 0.05 * step(0.01, G) * (1.0 - qx / 0.11);
      bool stream = q.y < 0.02 && qx < 0.0045 && left > 0.01;
      col = mix(col, vec3(0.5, 0.4, 0.6), 0.16);
      if (sand || stream) col = (hash(pix + floor(T * 6.0) * (stream ? 1.0 : 0.0)) > 0.5 ? vec3(1.0, 0.72, 0.36) : vec3(0.86, 0.5, 0.22)) * mix(1.0, 0.62, night);
    } else if (qx < wall + 0.009) col = mix(vec3(0.95, 0.74, 0.62), vec3(0.45, 0.36, 0.62), night);
  }
  if (abs(qx - 0.135) < 0.009 && ay < 0.24) col = q.x > 0.0 ? mix(rock, edge, 0.55) : rock;
  if (ay > 0.23 && ay < 0.268 && qx < 0.16) col = ay < 0.238 || ay > 0.26 ? mix(rock, edge, 0.7) : q.x > 0.1 ? mix(rock, edge, 0.5) : rock;
  // Three lines of dunes, darker as they come near.
  for (int i = 0; i < 3; i++) {
    float f = float(i);
    float h = hy - 0.012 - f * 0.1 + 0.035 * sin(p.x * (3.1 + f * 1.3) + f * 2.3 + 0.8) + 0.016 * sin(p.x * (8.0 + f * 2.0) - f);
    if (p.y < h) {
      vec3 lit = mix(vec3(0.62, 0.28, 0.24), vec3(0.16, 0.08, 0.22), night), shade = mix(vec3(0.2, 0.08, 0.17), vec3(0.035, 0.025, 0.08), night);
      float slope = 0.5 + 0.5 * cos(p.x * (3.1 + f * 1.3) + f * 2.3 + 0.8);
      float rip = 0.12 * step(0.6, fract((h - p.y) * 34.0 + 0.25 * sin(p.x * 22.0)));
      col = mix(shade, lit, steps(slope * 0.5 + rip - (h - p.y) * 1.5 + 0.1, 6.0)) * (1.0 - 0.27 * f);
      if (h - p.y < 0.006) col = mix(lit, edge, 0.6) * (1.0 - 0.25 * f);
    }
  }
  // In the dark, the last light beats like a clock.
  return col + vec3(0.12, 0.04, 0.05) * step(0.95, G) * exp(-fract(T) * 4.0) * smoothstep(0.3, -0.3, p.y);
}
`;

const BALL = /* glsl */ `
// Ladies' Night: a ballroom open to a huge moon. Velvet curtains, a polished
// floor, and the lights of a mirror ball turning over the walls.
vec3 velvet(float f) { return ramp(steps(f, 7.0), vec3(0.1, 0.015, 0.11), vec3(0.28, 0.035, 0.2), vec3(0.52, 0.08, 0.3), vec3(0.8, 0.24, 0.44)); }
vec3 ball(vec2 p, vec2 c, vec2 pix) {
  float ax = abs(p.x);
  vec2 mp = vec2(H * 0.42, 0.14);
  float r = 0.125 * mix(0.65, 1.0, W), md = length(p - mp);
  float t = 0.12 + 0.34 * fbm(p * 2.2 + vec2(T * 0.012, 0.0)) + 0.5 * exp(-md * 4.2) + 0.12 * exp(-length(c) * 4.0);
  vec3 col = ramp(steps(t, 10.0), vec3(0.03, 0.012, 0.08), vec3(0.14, 0.04, 0.22), vec3(0.36, 0.1, 0.38), vec3(0.75, 0.36, 0.62));
  if (p.y > 0.0) col += stars(pix, 1.6) * 0.8;
  // The crescent, with a few craters, and the dark of the moon faint beside it.
  if (md < r) {
    float bite = length(p - mp - vec2(0.42, 0.22) * r);
    vec2 m = (p - mp) / r;
    float crater = min(min(length(m - vec2(-0.72, -0.05)) - 0.1, length(m - vec2(-0.5, -0.55)) - 0.14), length(m - vec2(-0.55, 0.5)) - 0.08);
    col = bite > r * 0.84 ? (crater < 0.0 ? vec3(0.85, 0.66, 0.66) : mix(vec3(1.0, 0.84, 0.74), vec3(1.0, 0.96, 0.86), steps(md / r, 3.0))) : mix(col, vec3(0.3, 0.12, 0.36), 0.6);
  }
  // Tall arched windows between the curtains: thin dark bars.
  float bar = abs(fract(p.x / (H * 0.36) + 0.5) - 0.5) * H * 0.36;
  if (bar < 0.007 && md > r && p.y > -0.3) col *= 0.45;
  // The mirror ball's lights, two rings turning against each other.
  for (int i = 0; i < 2; i++) {
    float f = float(i), dir = 1.0 - 2.0 * f;
    vec2 q = vec2(asin(clamp(p.x / (H * 1.05), -1.0, 1.0)) * 5.2 + T * 0.13 * dir, p.y * 8.0 + f * 0.5);
    vec2 cell = floor(q);
    q.x += 0.5 * mod(cell.y, 2.0);
    cell = floor(q);
    float h = hash(cell + f * 31.0);
    vec2 o = (fract(q) - 0.5 - (h - 0.5) * 0.4) * vec2(1.0, 1.15);
    if (h > 0.5 && abs(o.x) + abs(o.y) < 0.115) col += (f < 0.5 ? vec3(0.62, 0.26, 0.5) : vec3(0.4, 0.34, 0.78)) * (0.5 + 0.4 * sin(T * 1.7 + h * 40.0)) * smoothstep(0.1, 0.3, length(c));
  }
  // The floor, with the moon in it.
  float floorY = -0.29;
  if (p.y < floorY) {
    float depth = floorY - p.y, z = 0.1 / (depth + 0.03);
    float lines = step(0.9, fract(p.x * z * 5.0)) + step(0.88, fract(z * 3.0));
    col = ramp(steps(0.16 + 0.22 * exp(-ax * 2.0) + depth * 0.6 - 0.1 * lines, 8.0), vec3(0.04, 0.012, 0.09), vec3(0.15, 0.04, 0.22), vec3(0.34, 0.1, 0.36), vec3(0.6, 0.25, 0.5));
    float streak = abs(p.x - mp.x + 0.012 * sin(p.y * 90.0 + T * 1.4));
    if (streak < 0.07 * (0.5 + depth) && fract(p.y * 46.0 + T * 0.1) > 0.35) col = mix(col, vec3(1.0, 0.82, 0.8), 0.42);
    if (depth < 0.006) col = vec3(0.5, 0.2, 0.4);
  }
  // Curtains, held by gold cords.
  float w = (0.16 + 0.12 * smoothstep(-0.12, 0.5, p.y) + 0.05 * smoothstep(-0.12, -0.5, p.y)) * W * 1.05, edge = H - w - 0.004 * sin(T * 0.7 + p.y * 5.0);
  if (ax > edge) {
    float u = (ax - edge) / w;
    float fold = 0.5 + 0.42 * sin(u * 21.0 + p.y * 2.0 + sin(T * 0.5 + p.y * 3.0) * 0.25);
    col = velvet(fold * (0.85 - 0.35 * u));
    if (abs(p.y + 0.12 + u * 0.05) < 0.011) col = fold > 0.5 ? vec3(0.95, 0.66, 0.3) : vec3(0.6, 0.34, 0.16);
  }
  // The drape along the top.
  float sc = abs(sin(p.x * 3.14159 / (H * 0.4))), hem = 0.4 - 0.075 * sqrt(sc) * mix(0.6, 1.0, W);
  if (p.y > hem) {
    col = velvet(0.3 + 0.35 * sin((p.y - hem) * 70.0 * (1.2 - sc * 0.5)) + 0.2 * sc);
    if (p.y < hem + 0.01) col = fract(pix.x * 0.5) < 0.5 ? vec3(0.95, 0.66, 0.3) : vec3(0.6, 0.34, 0.16);
  }
  return col;
}
`;

const VAULT = /* glsl */ `
// Greedy Hands: inside a vault. Steel plates, a great round door behind the
// astrolabe whose eight bolts light up one by one, and gold that piles up.
vec3 vault(vec2 p, vec2 c, vec2 pix) {
  float r = length(c) / U, a = atan(c.y, c.x);
  // Plates with rivets, lit by one lamp overhead.
  vec2 q = p / 0.2 + vec2(0.5, 0.2);
  vec2 f = fract(q), id = floor(q);
  float lamp = exp(-length((p - vec2(0.0, 0.42)) * vec2(0.8, 1.0)) * 1.7);
  float lit = 0.1 + 0.12 * hash(id) + 0.55 * lamp + 0.08 * noise(p * vec2(60.0, 3.0));
  float seam = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
  if (seam < 0.035) lit *= 0.35;
  else if (f.y > 0.93 || f.x < 0.065) lit += 0.12;
  vec2 rv = abs(f - 0.5) - 0.38;
  if (length(rv) < 0.04) lit += rv.y * (f.y - 0.5) > 0.0 ? 0.25 : 0.08;
  vec3 col = ramp(steps(lit, 10.0), vec3(0.015, 0.025, 0.05), vec3(0.05, 0.1, 0.17), vec3(0.14, 0.25, 0.36), vec3(0.4, 0.56, 0.68));
  // The door: a toothed ring that turns a little with each trick.
  float turn = a + G * 2.4 + T * 0.02;
  float tooth = step(0.0, sin(turn * 20.0));
  if (r < 1.66 + 0.1 * tooth && r > 1.0) {
    float sheen = 0.5 + 0.3 * sin(a * 2.0 + 1.2) + 0.18 * sin(a * 5.0 - 0.7);
    float ring = r > 1.6 ? 0.34 : r > 1.53 ? 0.12 : r > 1.2 ? 0.46 : r > 1.14 ? 0.1 : 0.34;
    col = ramp(steps(ring * (0.55 + sheen), 10.0), vec3(0.02, 0.035, 0.065), vec3(0.08, 0.14, 0.22), vec3(0.22, 0.34, 0.46), vec3(0.6, 0.74, 0.82));
    // Its bolts: steel while shut, gold once their trick is taken.
    float k = floor((a + 1.5708) / 0.7854 + 0.5), ba = k * 0.7854 - 1.5708;
    vec2 bp = c / U - vec2(cos(ba), sin(ba)) * 1.365;
    float bolt = length(bp);
    if (bolt < 0.125) col = vec3(0.015, 0.025, 0.05);
    if (bolt < 0.095) {
      bool on = mod(8.0 - k, 8.0) < G * 8.0 - 0.01;
      float s = bp.y - bp.x > 0.03 ? 1.0 : 0.6;
      col = (on ? vec3(1.0, 0.74, 0.26) : vec3(0.26, 0.38, 0.5)) * s;
    }
  }
  // The gold: higher at the sides, and higher with every trick.
  for (int i = 0; i < 2; i++) {
    float n = float(i), side = abs(p.x) / H;
    float pile = -0.5 + 0.05 + 0.15 * G + (0.1 + 0.16 * G) * side * side + 0.05 * noise(vec2(p.x * 7.0 + n * 9.0, n)) - n * 0.055;
    if (p.y < pile) {
      // Round coins lying over each other: the nearest row that covers the pixel wins.
      float s = 0.06, base = floor(p.y / 0.021);
      for (int j = 2; j >= 0; j--) {
        float row = base - float(j) + 1.0, x = p.x / 0.056 + 0.5 * mod(row, 2.0) + 0.35 * hash(vec2(row, n));
        float own = hash(vec2(floor(x), row + n * 50.0));
        vec2 e = vec2((fract(x) - 0.5) * 2.0, (p.y - (row + 0.5 + 0.5 * (own - 0.5)) * 0.021) / (0.02 + 0.006 * own));
        float d = dot(e, e);
        if (d < 1.0) {
          // Rim, face, and the light from the lamp along its upper edge.
          s = d > 0.72 ? (e.y > 0.1 ? 0.86 : 0.2) : d > 0.46 ? 0.34 : 0.56 + 0.16 * (own - 0.5) + 0.12 * e.y;
          if (own > 0.9 && e.y > -0.1) s += 0.5 * step(0.7, sin(T * 1.8 + own * 900.0));
          break;
        }
      }
      s *= 0.98 - (pile - p.y) * 1.1 - 0.25 * (1.0 - n);
      col = ramp(steps(s, 9.0), vec3(0.08, 0.035, 0.03), vec3(0.4, 0.2, 0.05), vec3(0.8, 0.5, 0.13), vec3(1.0, 0.9, 0.55));
    }
  }
  return col;
}
`;

const ECLIPSE = /* glsl */ `
// La Grande: an eclipse. The astrolabe is the moon, and it slides over the sun
// as the tricks are taken. Around it turn seven worlds, one for each of the
// other games, and when the last trick is played they stand in a line.
vec3 world(int i) {
  return i == 0 ? vec3(0.96, 0.56, 0.16) : i == 1 ? vec3(0.93, 0.26, 0.32) : i == 2 ? vec3(0.5, 0.86, 0.32) : i == 3 ? vec3(0.98, 0.66, 0.46)
    : i == 4 ? vec3(0.94, 0.5, 0.8) : i == 5 ? vec3(0.5, 0.7, 0.92) : vec3(0.36, 0.9, 0.82);
}
vec3 eclipse(vec2 p, vec2 c, vec2 pix) {
  float len = length(c), r = len / U, a = atan(c.y, c.x);
  vec2 dir = c / max(len, 0.001);
  // Deep space, stained with red.
  float n = fbm(p * 1.7 + vec2(T * 0.008, 3.0)), n2 = fbm(p * 2.6 + n * 2.0 - T * 0.01);
  vec3 col = ramp(steps(n * n2 * 1.5, 9.0), vec3(0.012, 0.006, 0.03), vec3(0.075, 0.018, 0.085), vec3(0.2, 0.035, 0.11), vec3(0.4, 0.09, 0.12));
  col += stars(pix, 2.2) * (0.5 + 0.5 * G);
  // The corona: streams of fire that reach further the darker it gets.
  float big = fbm(dir * 2.2 + vec2(T * 0.04, -T * 0.03));
  float fine = noise(dir * 8.0 + vec2(r * 0.5 - T * 0.16, T * 0.05)) * 0.6 + noise(dir * 19.0 - vec2(r * 0.7 - T * 0.1, 0.0)) * 0.4;
  float reach = 0.55 + 1.5 * big + 0.9 * G;
  float out1 = max(0.0, r - 1.0);
  float fire = pow(max(0.0, 1.0 - out1 / reach), 2.2) * (0.35 + 0.95 * fine) * (0.5 + 0.55 * G);
  // Eight long rays, one more with each trick.
  float k = floor((a + 1.5708) / 0.7854 + 0.5), ra = a + 1.5708 - k * 0.7854;
  float on = step(mod(8.0 - k, 8.0) + 0.5, G * 8.0);
  float ray = max(0.0, 1.0 - abs(sin(ra)) * len / (0.02 + 0.012 * sin(T * 1.2 + k))) * exp(-out1 * 0.75);
  fire += ray * on * 0.42;
  // The glow breathes.
  fire += 0.22 * exp(-out1 * 1.5) * (0.85 + 0.15 * sin(T * 0.9));
  float f = steps(fire, 12.0);
  col = mix(col, ramp(f, vec3(0.16, 0.02, 0.1), vec3(0.62, 0.11, 0.12), vec3(0.98, 0.5, 0.12), vec3(1.0, 0.92, 0.66)), smoothstep(0.02, 0.28, f));
  // The worlds and their orbits; upright on a tall screen.
  vec2 o = H < 0.5 ? c.yx : c;
  o = mat2(0.985, 0.174, -0.174, 0.985) * o / U;
  float e = length(o * vec2(1.0, 2.7)), align = smoothstep(0.0, 1.0, G);
  for (int i = 0; i < 7; i++) {
    float g = float(i), R = 1.72 + g * 0.36;
    if (r > 1.04 && abs(e - R) < 0.018 && fract(atan(o.y * 2.7, o.x) * 14.0) < 0.45) col = mix(col, vec3(0.95, 0.62, 0.42), 0.26);
    float home = mod(g, 2.0) * 3.14159;
    float th = home + (1.0 - align) * (1.1 + g * 0.83 + 0.5 * sin(T * 0.05 + g)) * (mod(g, 2.0) < 0.5 ? 1.0 : -1.0) + 0.03 * sin(T * 0.4 + g);
    vec2 w = o - vec2(cos(th) * R, sin(th) * R / 2.7);
    float pr = 0.085 + 0.04 * hash(vec2(g, 4.0)), d = length(w);
    if (d < pr && r > 1.0) {
      // Lit by the fire at the centre.
      float s = dot(w / pr, -normalize(o)) * 0.5 + 0.5;
      col = world(i) * (0.3 + 0.75 * steps(s, 3.0));
    } else if (i == 4 && abs(length(w * vec2(1.0, 3.2)) - pr * 1.7) < 0.022 && (w.y < 0.0 || d > pr)) col = world(i) * 0.8;
  }
  // What is left of the sun: a crescent, then a thread of light.
  vec2 away = normalize(vec2(-0.72, 0.69));
  float sun = length(c / U - away * (1.0 - G) * 0.34);
  if (sun < 1.055 && r > 0.98) col = sun > 1.0 ? vec3(1.0, 0.72, 0.3) : vec3(1.0, 0.93, 0.7);
  // The last bead of sunlight at totality.
  vec2 bead = c / U + away * 1.03;
  float flare = smoothstep(0.93, 1.0, G) * (0.8 + 0.2 * sin(T * 3.0));
  float star = max(0.0, 1.0 - length(bead) * 3.4) + max(0.0, 1.0 - abs(bead.x) * 26.0) * max(0.0, 1.0 - abs(bead.y) * 1.5) + max(0.0, 1.0 - abs(bead.y) * 26.0) * max(0.0, 1.0 - abs(bead.x) * 1.5);
  col += vec3(1.0, 0.94, 0.8) * steps(star * flare * 0.9, 6.0);
  // The moon itself is drawn by the astrolabe; under it, nothing.
  if (r < 0.97) col = vec3(0.012, 0.006, 0.02);
  return col;
}
`;

const LADDER = /* glsl */ `
// Jack's Ladder: stairs that climb out of the clouds toward the northern
// lights. The clouds sink as the cards are laid.
vec3 ladder(vec2 p, vec2 pix) {
  float ax = abs(p.x), up = G * 0.5;
  float t = p.y + 0.5;
  vec3 col = ramp(steps(1.0 - t * 0.9, 11.0), vec3(0.02, 0.03, 0.1), vec3(0.025, 0.075, 0.19), vec3(0.04, 0.17, 0.27), vec3(0.09, 0.3, 0.36));
  col += stars(pix + vec2(0.0, floor(up * uRes.y)), 2.0) * smoothstep(0.1, 0.6, t);
  // Three curtains of light.
  float light = 0.0;
  for (int i = 0; i < 3; i++) {
    float f = float(i);
    float base = 0.06 + f * 0.1 - 0.06 * G + 0.07 * sin(p.x * (2.2 + f) + T * 0.13 + f * 2.1) + 0.05 * (noise(vec2(p.x * 3.0 + f * 7.0, T * 0.12)) - 0.5);
    float v = p.y - base;
    float strand = 0.35 + 0.65 * noise(vec2(p.x * 26.0 + f * 9.0 + sin(T * 0.2) * 2.0, T * 0.35 + v * 1.5));
    float band = smoothstep(-0.015, 0.025, v) * exp(-max(v, 0.0) * 6.5) * strand * (0.5 + 0.45 * G);
    col += (i == 0 ? vec3(0.1, 0.62, 0.46) : i == 1 ? vec3(0.1, 0.46, 0.62) : vec3(0.4, 0.22, 0.66)) * steps(band, 7.0) * 0.8;
    light += band;
  }
  // Clouds in three rows.
  for (int i = 0; i < 3; i++) {
    float f = float(i), x = p.x * (1.0 + f * 0.35) + T * (0.006 + f * 0.005) + f * 3.7;
    float puff = 0.055 * abs(sin(x * 5.3)) + 0.035 * abs(sin(x * 11.7 + 1.0)) + 0.015 * noise(vec2(x * 30.0, f));
    float h = -0.2 - f * 0.1 - up * (0.5 + f * 0.25) + puff + 0.1 * ax * ax;
    if (p.y < h) {
      vec3 dark = mix(vec3(0.05, 0.17, 0.27), vec3(0.025, 0.07, 0.15), f * 0.5), lit = mix(vec3(0.2, 0.5, 0.55), vec3(0.1, 0.3, 0.42), f * 0.5);
      col = mix(lit, dark, steps((h - p.y) * 7.5 + 0.1, 5.0));
    }
  }
  // A flight of stone stairs on each side, climbing outward.
  float span = min(0.34, H * 0.6) * mix(0.75, 1.0, W), u = (ax - (H - span)) / span;
  if (u > 0.0) {
    float n = 7.0, k = floor(u * n), fu = fract(u * n);
    float top = -0.5 + (k + 1.0) * 0.078 - 0.02;
    if (p.y < top) {
      float d = top - p.y;
      float brick = step(0.1, fract(d * 26.0)) * step(0.08, fract(u * n * 1.5 + 0.5 * mod(floor(d * 26.0), 2.0)));
      col = mix(vec3(0.03, 0.06, 0.14), vec3(0.07, 0.15, 0.25), brick * (0.5 + 0.5 * hash(vec2(k, floor(d * 26.0))))) * (1.1 - d * 1.2);
      if (d < 0.013) col = mix(vec3(0.24, 0.62, 0.68), vec3(0.5, 0.95, 0.88), steps(light + 0.3 * G, 3.0));
      else if (d < 0.02) col = vec3(0.09, 0.25, 0.34);
      if (fu < 0.05 && d < 0.09) col = vec3(0.14, 0.36, 0.44);
      // A lamp on every other step, lit as you pass it.
      vec2 l = vec2((fu - 0.5) * span / n, d - 0.045);
      if (mod(k, 2.0) < 0.5 && max(abs(l.x), abs(l.y)) < 0.011) col = (k + 0.5) / n < G + 0.1 ? vec3(1.0, 0.82, 0.45) : vec3(0.03, 0.05, 0.1);
    }
  }
  return col;
}
`;

const main = (scene: string) => /* glsl */ `
void main() {
  vec2 pix = floor(vUV * uRes);
  vec2 p = (pix + 0.5 - 0.5 * uRes) / uRes.y;
  p.y = -p.y;
  H = 0.5 * uRes.x / uRes.y;
  W = clamp(H / 0.72, 0.35, 1.0);
  B = bayer(pix);
  T = uTime;
  G = uProgress;
  U = uTable.z;
  vec2 c = p - uTable.xy;
  // A new sky opens out of the astrolabe, over the old one, like the iris of an old cartoon.
  float far = length(vec2(H, 0.62) + abs(uTable.xy)), ring = length(c) / far - (uWipe * 1.12 - 0.06) + (B - 0.5) * 0.06;
  if (uWipe < 1.0 && ring > 0.02) discard;
  vec3 col = ${scene};
  col *= 1.0 - 0.5 * smoothstep(0.5, 1.1, length(p));
  if (uWipe < 1.0 && ring > -0.02) col = uEdge;
  col = mix(col, uFlashColor, uFlash);
  finalColor = vec4(col, 1.0);
}`;

/**
 * One fragment shader for each scene, by its number. They are separate programs
 * because all nine in one take seconds to compile on some graphics drivers.
 */
export const SKY_FRAGMENTS: string[] = [
  COMMON + NEBULA + main("nebula(p, pix)"),
  COMMON + DIAMOND + main("diamond(p, c)"),
  COMMON + KING + main("king(p, c)"),
  COMMON + CURSED + main("cursed(p, c, pix)"),
  COMMON + DUSK + main("dusk(p, pix)"),
  COMMON + BALL + main("ball(p, c, pix)"),
  COMMON + VAULT + main("vault(p, c, pix)"),
  COMMON + ECLIPSE + main("eclipse(p, c, pix)"),
  COMMON + LADDER + main("ladder(p, pix)"),
];
