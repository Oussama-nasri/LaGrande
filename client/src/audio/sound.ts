// Sound effects through Howler.js. Files are synthesized by scripts/gen_sounds.py.
import { Howl, Howler } from "howler";

export type SoundName =
  | "play"
  | "deal"
  | "shuffle"
  | "collect"
  | "penalty"
  | "penalty_big"
  | "turn"
  | "pass"
  | "chime"
  | "choose"
  | "click"
  | "win"
  | "lose";

const NAMES: SoundName[] = [
  "play", "deal", "shuffle", "collect", "penalty", "penalty_big",
  "turn", "pass", "chime", "choose", "click", "win", "lose",
];

const howls = new Map<SoundName, Howl>();
let lastDeal = 0;

export function initSounds() {
  const base = import.meta.env.BASE_URL;
  for (const name of NAMES) {
    howls.set(name, new Howl({ src: [`${base}sounds/${name}.wav`], preload: true, pool: name === "deal" ? 12 : 4 }));
  }
}

export function play(name: SoundName, opts: { rate?: number; volume?: number } = {}) {
  // The deal fires 32 times quickly: thin it out a little.
  if (name === "deal") {
    const now = performance.now();
    if (now - lastDeal < 30) return;
    lastDeal = now;
  }
  const h = howls.get(name);
  if (!h) return;
  const id = h.play();
  h.rate(opts.rate ?? 0.94 + Math.random() * 0.12, id);
  if (opts.volume !== undefined) h.volume(opts.volume, id);
}

export function setVolume(volume: number, muted: boolean) {
  Howler.volume(volume);
  Howler.mute(muted);
}
