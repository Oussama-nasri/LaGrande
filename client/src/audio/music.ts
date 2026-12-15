// Quiet chiptune made in the browser: no files, only oscillators, played
// through Howler's own audio graph so the master volume and mute apply to it.
//
// Two tunes in A minor. "menu" is a slow night theme with a melody every other
// round. "table" is softer and sparser, for thinking: a low pulse, a slow
// arpeggio and now and then a high bell, like a star. Each bar is scheduled a
// moment before it starts, so the music keeps time even when the page is busy.
import { Howler } from "howler";

export type TuneName = "menu" | "table";

/** A note: its MIDI number, when (in eighths from the bar's start), how long (eighths). */
type Note = [midi: number, at: number, len: number];

interface Tune {
  bpm: number;
  bars: number;
  /** How loud this tune sits next to the other one. */
  level: number;
  /** Schedules bar `bar` of the tune, starting at `t`. */
  bar(p: Player, bar: number, t: number): void;
}

const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "A4" → 69, "G#3" → 56. */
const m = (name: string): number => {
  const [, letter, accidental, octave] = /^([A-G])([#b]?)(-?\d)$/.exec(name)!;
  return 12 * (Number(octave) + 1) + NOTE[letter] + (accidental === "#" ? 1 : accidental === "b" ? -1 : 0);
};
const ms = (names: string): number[] => names.split(" ").map(m);
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** A melody bar written as "E5:2 A5:2 G5 E5 D5:2", a dot for a rest; lengths in eighths, 1 if left out. */
function line(text: string): Note[] {
  const out: Note[] = [];
  let at = 0;
  for (const word of text.split(" ")) {
    const [name, len = "1"] = word.split(":");
    if (name !== ".") out.push([m(name), at, Number(len)]);
    at += Number(len);
  }
  return out;
}

// ---------- the menu: "Night Watch", 88 beats a minute ----------

const MENU_CHORDS = [
  { bass: m("A2"), arp: ms("A3 C4 E4 A4") },
  { bass: m("F2"), arp: ms("F3 A3 C4 F4") },
  { bass: m("C3"), arp: ms("G3 C4 E4 G4") },
  { bass: m("G2"), arp: ms("G3 B3 D4 G4") },
  { bass: m("A2"), arp: ms("A3 C4 E4 A4") },
  { bass: m("F2"), arp: ms("F3 A3 C4 F4") },
  { bass: m("D2"), arp: ms("A3 D4 F4 A4") },
  { bass: m("E2"), arp: ms("G#3 B3 E4 G#4") },
];

const MENU_MELODY = [
  "E5:2 A5:2 G5 E5 D5:2",
  "C5:3 D5 E5:2 .:2",
  "G4:2 C5:2 E5:2 D5:2",
  "B4:4 .:2 G4:2",
  "E5:2 A5:2 B5 A5 G5:2",
  "A5:3 G5 F5:2 E5:2",
  "D5:2 F5:2 E5:2 D5:2",
  "G#4:2 B4:2 E5:4",
].map(line);

const ARP = [0, 1, 2, 3, 2, 1, 2, 1];

const MENU: Tune = {
  bpm: 88,
  bars: 16,
  level: 1,
  bar(p, bar, t) {
    const chord = MENU_CHORDS[bar % 8], e = p.eighth(this);
    // Low and round underneath.
    p.bass(t, chord.bass, 2.6 * e, 0.16);
    p.bass(t + 3 * e, chord.bass, 0.8 * e, 0.1);
    p.bass(t + 4 * e, chord.bass + 7, 1.8 * e, 0.12);
    p.bass(t + 6 * e, chord.bass + 12, 1.6 * e, 0.1);
    ARP.forEach((k, i) => p.pulse(t + i * e, chord.arp[k], 0.8 * e, 0.045, 0.125));
    // A soft beat: a thump on one, a tick on the off-beats.
    p.thump(t, 0.12);
    for (let i = 1; i < 8; i += 2) p.tick(t + i * e, i === 3 || i === 7 ? 0.03 : 0.018);
    if (bar < 8) {
      for (const [midi, at, len] of MENU_MELODY[bar]) p.pulse(t + at * e, midi, len * e * 0.92, 0.065, 0.25, true);
    } else if (bar % 2 === 0) {
      // The second round leaves the melody out: a bell on the chord now and then.
      p.bell(t + 2 * e, chord.arp[3] + 12, 0.05);
    }
  },
};

// ---------- the table: "Low Lamp", 70 beats a minute ----------

const TABLE_CHORDS = [
  { bass: m("A2"), arp: ms("A3 C4 E4 B4") },
  { bass: m("A2"), arp: ms("A3 C4 E4 G4") },
  { bass: m("F2"), arp: ms("F3 A3 C4 E4") },
  { bass: m("F2"), arp: ms("F3 A3 C4 G4") },
  { bass: m("C3"), arp: ms("G3 C4 E4 B4") },
  { bass: m("C3"), arp: ms("G3 C4 E4 G4") },
  { bass: m("D3"), arp: ms("F3 A3 D4 F4") },
  { bass: m("E2"), arp: ms("G#3 B3 D4 E4") },
];
const STARS = ms("A5 C6 D6 E6 G6 A6");
const SLOW_ARP = [0, 2, 1, 3, 1, 2];

const TABLE: Tune = {
  bpm: 70,
  bars: 8,
  level: 0.7,
  bar(p, bar, t) {
    const chord = TABLE_CHORDS[bar], e = p.eighth(this);
    p.bass(t, chord.bass, 5.5 * e, 0.13);
    p.bass(t + 6 * e, chord.bass + 7, 1.6 * e, 0.07);
    // Six notes over eight eighths: it drifts against the beat, calm and never quite square.
    SLOW_ARP.forEach((k, i) => p.pulse(t + i * (8 / 6) * e, chord.arp[k], 1.1 * e, 0.035, 0.125));
    if (Math.random() < 0.45) p.bell(t + Math.floor(Math.random() * 7) * e, STARS[Math.floor(Math.random() * STARS.length)], 0.04);
  },
};

export const TUNES: Record<TuneName, Tune> = { menu: MENU, table: TABLE };

/** Plays notes into an audio graph: the browser's, or an offline one for measuring. */
export class Player {
  private wave: PeriodicWave[] = [];
  private noise: AudioBuffer;
  /** Notes go here; the echo for the melody and the bells goes in too. */
  readonly input: GainNode;
  private echo: GainNode;

  constructor(readonly ctx: BaseAudioContext, out: AudioNode) {
    // A gentle top cut: square waves are harsh on small speakers.
    const soft = ctx.createBiquadFilter();
    soft.type = "lowpass";
    soft.frequency.value = 3800;
    soft.Q.value = 0.4;
    soft.connect(out);
    this.input = ctx.createGain();
    this.input.connect(soft);
    // A dotted-eighth echo, darker each time round.
    const delay = ctx.createDelay(2);
    delay.delayTime.value = 0.51;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.32;
    const dark = ctx.createBiquadFilter();
    dark.type = "lowpass";
    dark.frequency.value = 2200;
    this.echo = ctx.createGain();
    this.echo.gain.value = 0.3;
    this.echo.connect(delay);
    delay.connect(dark);
    dark.connect(feedback);
    feedback.connect(delay);
    dark.connect(soft);
    this.noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  eighth(tune: Tune) {
    return 30 / tune.bpm;
  }

  /** The bus the next notes go to: each tune gets its own, to fade it out on its own. */
  bus: AudioNode | null = null;

  private target(): AudioNode {
    return this.bus ?? this.input;
  }

  /** A pulse wave of the given duty, as the old consoles made them. */
  private pulseWave(duty: number): PeriodicWave {
    const key = Math.round(duty * 1000);
    if (!this.wave[key]) {
      const n = 32, real = new Float32Array(n), imag = new Float32Array(n);
      for (let k = 1; k < n; k++) real[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
      this.wave[key] = this.ctx.createPeriodicWave(real, imag);
    }
    return this.wave[key];
  }

  private envelope(t: number, len: number, volume: number, attack: number, release: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume, t + attack);
    g.gain.setTargetAtTime(volume * 0.7, t + attack, len * 0.4);
    g.gain.setTargetAtTime(0, t + len, release / 3);
    g.connect(this.target());
    return g;
  }

  pulse(t: number, midi: number, len: number, volume: number, duty: number, echo = false) {
    const o = this.ctx.createOscillator();
    o.setPeriodicWave(this.pulseWave(duty));
    o.frequency.value = hz(midi);
    const g = this.envelope(t, len, volume, 0.006, 0.08);
    if (echo) g.connect(this.echo);
    o.connect(g);
    o.start(t);
    o.stop(t + len + 0.2);
  }

  bass(t: number, midi: number, len: number, volume: number) {
    const o = this.ctx.createOscillator();
    o.type = "triangle";
    o.frequency.value = hz(midi);
    o.connect(this.envelope(t, len, volume, 0.01, 0.1));
    o.start(t);
    o.stop(t + len + 0.3);
  }

  /** A soft bell: a triangle that fades, with its echo. */
  bell(t: number, midi: number, volume: number) {
    const o = this.ctx.createOscillator();
    o.type = "triangle";
    o.frequency.value = hz(midi);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume, t + 0.004);
    g.gain.setTargetAtTime(0, t + 0.004, 0.35);
    g.connect(this.target());
    g.connect(this.echo);
    o.connect(g);
    o.start(t);
    o.stop(t + 2.2);
  }

  /** A low drum: a sine that falls. */
  thump(t: number, volume: number) {
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, t);
    g.gain.setTargetAtTime(0, t, 0.05);
    g.connect(this.target());
    o.connect(g);
    o.start(t);
    o.stop(t + 0.4);
  }

  /** A hi-hat: a whisper of noise. */
  tick(t: number, volume: number) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const hp = this.ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 7000;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, t);
    g.gain.setTargetAtTime(0, t, 0.015);
    s.connect(hp);
    hp.connect(g);
    g.connect(this.target());
    s.start(t, Math.random() * 0.3);
    s.stop(t + 0.1);
  }
}

// ---------- the music of the page ----------

const AHEAD = 0.35, FADE = 0.7;

class Music {
  private player: Player | null = null;
  private master: GainNode | null = null;
  private wanted: TuneName | null = null;
  private playing: { name: TuneName; bus: GainNode; bar: number; next: number } | null = null;
  private volume = 0.5;
  private timer = 0;

  /** The tune for the screen shown, or none. */
  tune(name: TuneName | null) {
    this.wanted = name;
    this.update();
  }

  /** The music's own volume, 0 to 1 (the master volume and mute apply on top). */
  setVolume(volume: number) {
    this.volume = volume;
    this.update();
    if (this.master && this.player) this.master.gain.setTargetAtTime(this.gainFor(volume), this.player.ctx.currentTime, 0.15);
  }

  private gainFor(volume: number) {
    // The slider feels even when the gain grows with its square.
    return volume * volume * 0.9;
  }

  private ready(): Player | null {
    if (this.player) return this.player;
    if (!Howler.usingWebAudio || !Howler.ctx || !Howler.masterGain) return null;
    // Howler would put the audio to sleep after 30 silent seconds of its own sounds.
    Howler.autoSuspend = false;
    this.master = Howler.ctx.createGain();
    this.master.gain.value = this.gainFor(this.volume);
    this.master.connect(Howler.masterGain);
    this.player = new Player(Howler.ctx, this.master);
    document.addEventListener("visibilitychange", () => this.update());
    return this.player;
  }

  private update() {
    const name = this.volume > 0 && !document.hidden ? this.wanted : null;
    if (name === (this.playing?.name ?? null)) return this.keepTime();
    const p = this.ready();
    if (!p) return;
    if (this.playing) {
      // The old tune fades out with whatever it had already scheduled.
      const old = this.playing.bus, now = p.ctx.currentTime;
      old.gain.cancelScheduledValues(now);
      old.gain.setValueAtTime(old.gain.value, now);
      old.gain.linearRampToValueAtTime(0, now + FADE);
      setTimeout(() => old.disconnect(), (FADE + 4) * 1000);
      this.playing = null;
    }
    if (name) {
      const bus = p.ctx.createGain();
      bus.gain.value = TUNES[name].level;
      bus.connect(p.input);
      this.playing = { name, bus, bar: 0, next: 0 };
    }
    this.keepTime();
  }

  private keepTime() {
    clearInterval(this.timer);
    if (this.playing) this.timer = window.setInterval(() => this.tick(), 90);
    this.tick();
  }

  private tick() {
    const p = this.player, now = this.player?.ctx.currentTime ?? 0;
    // Before the first tap the browser keeps the sound asleep: wait for it.
    if (!p || !this.playing || p.ctx.state !== "running") return;
    const tune = TUNES[this.playing.name], bar = 8 * p.eighth(tune);
    // After a long pause (a sleeping laptop) the tune starts again on its first bar;
    // after a short stall it carries on, a little late.
    if (this.playing.next < now - 1) Object.assign(this.playing, { next: now + 0.15, bar: 0 });
    else if (this.playing.next < now) this.playing.next = now + 0.02;
    while (this.playing.next < now + AHEAD) {
      p.bus = this.playing.bus;
      tune.bar(p, this.playing.bar, this.playing.next);
      p.bus = null;
      this.playing.next += bar;
      this.playing.bar = (this.playing.bar + 1) % tune.bars;
    }
  }
}

export const music = new Music();
