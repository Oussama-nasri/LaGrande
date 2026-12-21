// Quiet chiptune made in the browser: no files, only oscillators, played
// through Howler's own audio graph so the master volume and mute apply to it.
//
// "menu" is a slow night theme in A minor with a melody every other round.
// "table" is softer and sparser, for thinking: a low pulse, a slow arpeggio and
// now and then a high bell, like a star. Each of the eight games has a tune of
// its own, as quiet as the table's. Each bar is scheduled a moment before it
// starts, so the music keeps time even when the page is busy.
import { Howler } from "howler";
import type { Contract } from "../engine/protocol";

export type TuneName = "menu" | "table" | "story" | Contract;

/** A note: its MIDI number, when (in eighths from the bar's start), how long (eighths). */
type Note = [midi: number, at: number, len: number];

interface Tune {
  bpm: number;
  bars: number;
  /** Eighths in a bar: 8 unless it says otherwise (a waltz has 6). */
  eighths?: number;
  /** Played once when the tune comes in. */
  open?(p: Player, t: number): void;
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

// ---------- the games: one tune for each place ----------
//
// All of them stay as quiet as "Low Lamp", for thinking. `p.heat` is how far the
// game has come (0 to 1): some add a voice or a drum as it rises.

const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
const chords = (...list: [bass: string, arp: string][]) => list.map(([bass, arp]) => ({ bass: m(bass), arp: ms(arp) }));

/** Diamond Rush, "Crystal Vein": glassy arpeggios in D, and glints high above. */
const DIAMOND: Tune = (() => {
  const steps = chords(["D2", "D4 F#4 A4 E5"], ["E2", "E4 G#4 B4 D5"], ["B1", "D4 F#4 B4 C#5"], ["A1", "E4 A4 B4 C#5"]);
  const glints = ms("A5 B5 D6 E6 F#6 A6");
  return {
    bpm: 84, bars: 8, level: 0.84,
    bar(p, bar, t) {
      const c = steps[bar >> 1], e = p.eighth(this);
      p.bass(t, c.bass + 12, 3.4 * e, 0.12);
      p.bass(t + 4 * e, c.bass + 19, 2.6 * e, 0.07);
      [0, 2, 1, 3, 2, 3, 1, 2].forEach((k, i) => p.pulse(t + i * e, c.arp[k], 0.4 * e, i % 4 ? 0.026 : 0.036, 0.125, i % 4 === 3));
      for (let i = 0; i < 2 + Math.round(p.heat * 2); i++) if (Math.random() < 0.6) p.bell(t + Math.floor(Math.random() * 16) * e * 0.5, pick(glints), 0.032);
    },
  };
})();

/** Kill the King, "Red Throne": a slow march in D minor, with a low horn. */
const KING: Tune = (() => {
  const steps = chords(["D2", "D3 A3 D4 F4"], ["A#1", "D3 F3 A#3 D4"], ["G1", "D3 G3 A#3 D4"], ["A1", "C#3 E3 A3 E4"]);
  const horn = ["D4:3 E4 F4:2 A4:2", "A#4:3 A4 G4:2 F4:2", "G4:3 F4 E4:2 D4:2", "C#4:4 E4:4"].map(line);
  return {
    bpm: 66, bars: 8, level: 0.66,
    bar(p, bar, t) {
      const c = steps[bar % 4], e = p.eighth(this);
      p.bass(t, c.bass + 12, 3.6 * e, 0.15);
      p.bass(t + 4 * e, c.bass + 12, 3.4 * e, 0.11);
      // A drum for marching: one… and-a three…
      for (const [at, v] of [[0, 0.16], [3, 0.06], [3.5, 0.07], [4, 0.12]]) p.thump(t + at * e, v * (0.7 + 0.5 * p.heat));
      if (bar % 2) for (const at of [6, 6.5, 7, 7.5]) p.tick(t + at * e, 0.012 + 0.012 * p.heat);
      for (const k of [0, 1, 2]) p.pulse(t, c.arp[k], 3.2 * e, 0.014, 0.25);
      if (bar >= 4) for (const [midi, at, len] of horn[bar - 4]) p.pulse(t + at * e, midi, len * e * 0.9, 0.034, 0.5, true);
    },
  };
})();

/** The Cursed Eight, "Bog Lights": two notes that should not meet, and things that creak. */
const CURSED: Tune = (() => {
  const low = ms("E2 F2 E2 A#1"), cries = ms("E5 F5 A#5 B5 E6"), hum = [ms("E3 B3 F4"), ms("F3 C4 E4"), ms("E3 A#3 F4"), ms("A#2 F3 E4")];
  return {
    bpm: 58, bars: 4, level: 0.62,
    bar(p, bar, t) {
      const e = p.eighth(this), c = hum[bar];
      p.bass(t, low[bar] + 12, 7 * e, 0.13);
      // Beats against the bass, a hair out of tune.
      p.bass(t + 0.5 * e, low[bar] + 12.12, 6 * e, 0.06);
      c.forEach((midi, i) => p.pulse(t + (i * 8 * e) / 5, midi + (i === 2 ? -0.1 : 0), 2.2 * e, 0.024, 0.125, true));
      if (Math.random() < 0.55) {
        const at = t + Math.floor(Math.random() * 5) * e, first = pick(cries);
        p.bell(at, first, 0.036);
        p.bell(at + 0.75 * e, first - 1, 0.028);
      }
      if (Math.random() < 0.3 + 0.4 * p.heat) for (let i = 0; i < 3; i++) p.tick(t + (5 + i * 0.22) * e, 0.016);
      if (bar % 2 === 0 && p.heat > 0.4) p.thump(t, 0.08 * p.heat);
    },
  };
})();

/** Last Call, "Last Grain": a clock, and notes that run down like sand. It ticks faster at the end. */
const DUSK: Tune = (() => {
  const steps = chords(["C2", "C4 D#4 G4 A#4"], ["G#1", "C4 D#4 G4 G#4"], ["F1", "C4 F4 G4 G#4"], ["G1", "B3 D4 F4 G4"]);
  return {
    bpm: 60, bars: 8, level: 0.7,
    bar(p, bar, t) {
      const c = steps[bar >> 1], e = p.eighth(this);
      p.bass(t, c.bass + 12, 6.5 * e, 0.13);
      const rush = p.heat > 0.95 ? 1 : 2;
      for (let i = 0; i < 8; i += rush) {
        const tock = (i / rush) % 2;
        p.tick(t + i * e, tock ? 0.02 : 0.034);
        p.pulse(t + i * e, tock ? 72 : 79, 0.03, 0.012, 0.125);
      }
      const run = bar % 2 ? [3, 2, 1, 0] : [3, 1, 2, 0];
      run.forEach((k, i) => p.pulse(t + i * 1.5 * e, c.arp[k] + (bar % 4 === 3 ? 0 : 12), 1.3 * e, 0.03 - i * 0.004, 0.125, true));
      if (p.heat > 0.95) p.thump(t, 0.12);
    },
  };
})();

/** Ladies' Night, "Moon Waltz": three in a bar, with a melody every other time round. */
const WALTZ: Tune = (() => {
  const steps = chords(["F#2", "A3 C#4 F#4"], ["D2", "A3 D4 F#4"], ["B1", "B3 D4 F#4"], ["C#2", "B3 C#4 F4"], ["F#2", "A3 C#4 F#4"], ["D2", "A3 D4 F#4"], ["E2", "B3 D4 G#4"], ["A1", "A3 C#4 E4"]);
  const song = ["C#5:4 A4:2", "F#4:4 A4:2", "B4:3 C#5 D5:2", "C#5:6", "E5:4 C#5:2", "D5:3 C#5 A4:2", "B4:4 G#4:2", "A4:6"].map(line);
  return {
    bpm: 92, bars: 16, eighths: 6, level: 0.86,
    bar(p, bar, t) {
      const c = steps[bar % 8], e = p.eighth(this);
      p.bass(t, c.bass + 12, 1.8 * e, 0.15);
      for (const at of [2, 4]) for (const midi of c.arp) p.pulse(t + at * e, midi, 0.9 * e, 0.014, 0.25);
      if (bar % 2 === 0) p.tick(t + 4 * e, 0.012);
      if (bar < 8) for (const [midi, at, len] of song[bar]) p.pulse(t + at * e, midi, len * e * 0.94, 0.036, 0.25, true);
      else if (bar % 2) p.bell(t + 2 * e, c.arp[2] + 12, 0.04);
    },
  };
})();

/** Greedy Hands, "Sticky Fingers": a bass on tiptoe, plucked notes, coins. */
const GREEDY: Tune = (() => {
  const walk = ["G2 . A#2 . D3 . C#3 .", "G2 . F2 . D2 . F2 .", "C3 . D#3 . G3 . F#3 .", "D3 . C3 . A2 . F#2 ."].map(line);
  const pluck = [". . G4 . . A#4 . D5", ". C#5 . D5 . A#4 . .", ". . C5 . . D#5 . G4", ". F#4 . A4 . C5 . ."].map(line);
  const coins = ms("G5 A#5 D6 G6");
  return {
    bpm: 88, bars: 8, level: 0.9,
    bar(p, bar, t) {
      const e = p.eighth(this), at8 = (at: number) => t + (at + (at % 2 ? 0.28 : 0)) * e;
      for (const [midi, at] of walk[bar % 4]) p.bass(at8(at), midi, 0.5 * e, 0.16);
      for (const [midi, at] of pluck[bar % 4]) p.pulse(at8(at), midi, 0.14 * e, 0.034, 0.125, true);
      for (const at of [1, 3, 5, 7]) p.tick(at8(at), at === 7 ? 0.022 : 0.012);
      if (bar % 4 === 3 || Math.random() < 0.2 + 0.4 * p.heat) {
        const i = Math.floor(Math.random() * 3), at = t + 4 * e;
        p.bell(at, coins[i], 0.03);
        p.bell(at + 0.12, coins[i + 1], 0.026);
      }
    },
  };
})();

/**
 * La Grande, "Totality". It begins as a drone and a bell. The drum comes in as
 * the moon bites, then a choir of pulses, and the melody when it is dark.
 */
const GRANDE: Tune = (() => {
  const steps = chords(["D2", "A3 D4 F4 A4"], ["A#1", "A#3 D4 F4 A4"], ["F2", "A3 C4 F4 A4"], ["C2", "G3 C4 E4 G4"], ["G1", "A#3 D4 G4 A4"], ["A#1", "A#3 D4 F4 G4"], ["A1", "A3 D4 E4 A4"], ["A1", "A3 C#4 E4 G4"]);
  const song = ["A4:3 D5 F5:4", "F5:2 E5 D5 A#4:4", "C5:3 F5 A5:4", "G5:2 E5:2 C5:4", "A#4:3 D5 G5:4", "F5:2 D5:2 A#4:4", "E5:3 D5 E5:4", "C#5:4 E5:4"].map(line);
  return {
    bpm: 66, bars: 8, level: 0.66,
    open: (p, t) => p.gong(t, 0.3),
    bar(p, bar, t) {
      const c = steps[bar], e = p.eighth(this), h = p.heat;
      p.bass(t, c.bass + 12, 7.6 * e, 0.14);
      p.bass(t, c.bass + 19, 7.2 * e, 0.06);
      SLOW_ARP.forEach((k, i) => p.pulse(t + i * (8 / 6) * e, c.arp[k], 1.1 * e, 0.026, 0.125, i % 3 === 0));
      if (bar % 2 === 0) p.bell(t + 4 * e, c.arp[3] + 12, 0.04);
      if (h > 0.2) for (const [at, v] of [[0, 0.16], [6, 0.06], [7, 0.09]]) p.thump(t + at * e, v * (0.6 + 0.6 * h));
      if (h > 0.5) for (const k of [0, 1, 2, 3]) p.pulse(t, c.arp[k] + 12, 6.8 * e, 0.008, 0.5);
      if (h > 0.5) for (let i = 2; i < 8; i += 2) p.tick(t + i * e, 0.014);
      if (h > 0.8) for (const [midi, at, len] of song[bar]) p.pulse(t + at * e, midi, len * e * 0.94, 0.034, 0.25, true);
    },
  };
})();

/** Jack's Ladder, "Upward": every bar climbs a little higher than the last. */
const UPWARD: Tune = (() => {
  const steps = chords(["D2", "D3 F#3 A3 D4"], ["C#2", "E3 A3 C#4 E4"], ["B1", "F#3 B3 D4 F#4"], ["G1", "G3 B3 D4 G4"], ["D2", "A3 D4 F#4 A4"], ["E2", "B3 E4 G4 B4"], ["G1", "D4 G4 B4 D5"], ["A1", "E4 A4 C#5 E5"]);
  return {
    bpm: 80, bars: 8, level: 0.72,
    bar(p, bar, t) {
      const c = steps[bar], e = p.eighth(this);
      p.bass(t, c.bass + 12, 5 * e, 0.13);
      p.bass(t + 6 * e, c.bass + 19, 1.6 * e, 0.06);
      [0, 1, 2, 3].forEach((k, i) => p.pulse(t + i * e, c.arp[k], 0.9 * e, 0.03, 0.125));
      [1, 2, 3].forEach((k, i) => p.pulse(t + (4 + i) * e, c.arp[k] + 12, 0.9 * e, 0.018, 0.125, i === 2));
      if (bar % 2 || p.heat > 0.6) p.bell(t + 7 * e, c.arp[3] + 12, 0.04);
    },
  };
})();

// ---------- the story: "Thirty-Two Stars", 88 beats a minute ----------
// The score of the opening story (ui/story.tsx), cut to its shots: each shot
// lasts whole bars, so the cards land on the music. Bar by bar: the stars come
// out (0-1), the court (2-5), all of them shine and one burns (6-7), the King of
// Hearts (8), sixty points (9-10), every hand tries to get rid of him (11-12),
// the fewest points win (13-14), he is in your hand (15-16), the title (17-18).
// It is heard once: the story ends before it would come round again.

export const STORY_BPM = 88;

const TWINKLE = [ms("A5 E6 C6 G6 D6 E6"), ms("C6 A5 E6 G6 A6")];
const TWINKLE_AT = [[0, 1.5, 3, 4, 5.5, 7], [0.5, 2, 3.5, 5, 6.5]];
const STORY_ARPS: Record<string, number[]> = {
  Am: ms("A3 C4 E4 A4"), F: ms("F3 A3 C4 F4"), C: ms("G3 C4 E4 G4"), G: ms("G3 B3 D4 G4"), E: ms("G#3 B3 E4 G#4"), Dm: ms("A3 D4 F4 A4"),
};
const STORY_MELODY: Record<number, Note[]> = {
  2: line("E5:4 A5:2 G5:2"),
  3: line("F5:4 E5:2 C5:2"),
  4: line("G5:2 E5:2 C6:3 B5"),
  5: line("D6:4 B5:2 G5:2"),
  6: line("A5:2 C6:2 E6:4"),
  11: line("A5 C6 B5 A5 E5:2 A5:2"),
  12: line("C6 A5 F5 A5 D6:2 B5:2"),
  13: line("E5:2 G5:2 C6:4"),
  14: line("D6:2 B5:2 G5:4"),
  15: line("C6:4 A5:4"),
  16: line("B5:6 G#5:2"),
};

const STORY: Tune = {
  bpm: STORY_BPM,
  bars: 19,
  level: 1.1,
  bar(p, bar, t) {
    const e = p.eighth(this);
    const arp = (chord: string, volume: number, from = 0, to = 8) => {
      for (let i = from; i < to; i++) p.pulse(t + i * e, STORY_ARPS[chord][ARP[i]], 0.8 * e, volume, 0.125);
    };
    const tune = (volume = 0.06) => {
      for (const [midi, at, len] of STORY_MELODY[bar] ?? []) p.pulse(t + at * e, midi, len * e * 0.92, volume, 0.25, true);
    };
    const roots = (a: string, b = a) => {
      p.bass(t, m(a), 3.6 * e, 0.15);
      p.bass(t + 4 * e, m(b), 3.6 * e, 0.13);
    };
    /** A heart that beats: lub-dub, twice a bar. */
    const heart = (volume: number) => {
      for (const at of [0, 4]) {
        p.thump(t + at * e, volume);
        p.thump(t + (at + 0.55) * e, volume * 0.6);
      }
    };
    switch (bar) {
      case 0:
      case 1:
        // The stars come out, one bell each, over a low A.
        p.bass(t, m("A2"), 7.6 * e, 0.11);
        TWINKLE[bar].forEach((midi, i) => p.bell(t + TWINKLE_AT[bar][i] * e, midi, 0.045));
        break;
      case 2: case 3: case 4: case 5: {
        // The court: the night theme's chords, the melody over them.
        const chord = ["Am", "F", "C", "G"][bar - 2];
        roots({ Am: "A2", F: "F2", C: "C3", G: "G2" }[chord]!);
        arp(chord, bar < 4 ? 0.03 : 0.04);
        if (bar >= 4) for (let i = 1; i < 8; i += 2) p.tick(t + i * e, 0.016);
        tune();
        break;
      }
      case 6:
        // All of them shine: the fullest bar so far.
        roots("A2", "A3");
        arp("Am", 0.05);
        p.thump(t, 0.12);
        p.thump(t + 4 * e, 0.1);
        for (let i = 1; i < 8; i += 2) p.tick(t + i * e, 0.022);
        tune(0.07);
        p.bell(t + 6 * e, m("A6"), 0.04);
        break;
      case 7:
        // One of them burns: everything stops but a heart and a held E.
        p.bass(t, m("E2"), 7.6 * e, 0.16);
        p.pulse(t, m("G#4"), 7.4 * e, 0.025, 0.5);
        p.pulse(t, m("B4"), 7.4 * e, 0.02, 0.5);
        heart(0.16);
        break;
      case 8:
        // The King of Hearts: a gong, a low A and one dark chord.
        p.gong(t, 0.24);
        p.bass(t, m("A1"), 7.6 * e, 0.2);
        for (const n of ["A3", "C4", "E4"]) p.pulse(t, m(n), 1.5 * e, 0.045, 0.5);
        p.bell(t + 6 * e, m("A4"), 0.03);
        break;
      case 9:
        // Sixty points: a blow on the fifth eighth, where the +60 lands.
        p.bass(t, m("D2"), 7.6 * e, 0.15);
        arp("Dm", 0.025, 0, 4);
        p.thump(t + 4 * e, 0.2);
        for (const n of ["D4", "F4", "A4"]) p.pulse(t + 4 * e, m(n), 1.2 * e, 0.045, 0.5);
        p.tick(t + 4 * e, 0.04);
        break;
      case 10:
        p.bass(t, m("E2"), 7.6 * e, 0.15);
        arp("E", 0.03);
        p.thump(t, 0.12);
        heart(0.08);
        break;
      case 11:
      case 12: {
        // Every hand tries to get rid of him: the chase.
        const chords = bar === 11 ? ["Am", "Am"] : ["F", "G"];
        const lows = bar === 11 ? ["A2", "A2"] : ["F2", "G2"];
        for (let i = 0; i < 8; i++) {
          const low = m(lows[i < 4 ? 0 : 1]);
          p.bass(t + i * e, i % 2 ? low + 12 : low, 0.8 * e, 0.12);
          p.tick(t + i * e, i % 2 ? 0.03 : 0.018);
          if (i % 2 === 0) p.thump(t + i * e, 0.11);
        }
        arp(chords[0], 0.045, 0, 4);
        arp(chords[1], 0.045, 4, 8);
        tune(0.065);
        break;
      }
      case 13:
      case 14:
        // The fewest points win: the music opens into C, then G.
        roots(bar === 13 ? "C3" : "G2");
        arp(bar === 13 ? "C" : "G", 0.04);
        p.thump(t, 0.1);
        for (let i = 1; i < 8; i += 2) p.tick(t + i * e, 0.016);
        tune(0.07);
        p.bell(t + 6 * e, m(bar === 13 ? "C6" : "B5"), 0.04);
        break;
      case 15:
      case 16:
        // He is in your hand: F, then the E that waits for an answer.
        p.bass(t, m(bar === 15 ? "F2" : "E2"), 7.6 * e, 0.14);
        arp(bar === 15 ? "F" : "E", 0.028);
        if (bar === 16) heart(0.07);
        tune(0.06);
        break;
      case 17:
        // The title: a gong and A major, the night's answer.
        p.gong(t, 0.2);
        p.thump(t, 0.16);
        p.bass(t, m("A2"), 7.6 * e, 0.16);
        for (const n of ["A4", "C#5", "E5"]) p.pulse(t, m(n), 6 * e, 0.035, 0.25, true);
        p.bell(t + 2 * e, m("E6"), 0.05);
        p.bell(t + 4 * e, m("C#6"), 0.05);
        p.bell(t + 6 * e, m("A5"), 0.05);
        break;
      default:
        p.bass(t, m("A2"), 7.6 * e, 0.1);
        p.pulse(t, m("A5"), 7 * e, 0.02, 0.25, true);
        p.bell(t, m("A6"), 0.04);
        p.bell(t + 3 * e, m("E6"), 0.035);
    }
  },
};

export const TUNES: Record<TuneName, Tune> = {
  menu: MENU,
  story: STORY,
  table: TABLE,
  diamond_rush: DIAMOND,
  kill_the_king: KING,
  cursed_eight: CURSED,
  last_call: DUSK,
  ladies_night: WALTZ,
  greedy_hands: GREEDY,
  la_grande: GRANDE,
  jacks_ladder: UPWARD,
};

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

  /** How far the game has come, 0 to 1 (see the games' tunes). */
  heat = 0;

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

  /** A great gong: low partials that do not quite agree, dying away slowly. */
  gong(t: number, volume: number) {
    for (const [f, v, fall] of [[73.4, 1, 1.6], [110.6, 0.5, 1.2], [148.2, 0.4, 0.9], [233.5, 0.22, 0.6], [311.8, 0.14, 0.4], [466.1, 0.08, 0.25]]) {
      const o = this.ctx.createOscillator();
      o.frequency.value = f;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(volume * v, t + 0.015);
      g.gain.setTargetAtTime(0, t + 0.015, fall);
      g.connect(this.target());
      o.connect(g);
      o.start(t);
      o.stop(t + fall * 6);
    }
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
  private playing: { name: TuneName; bus: GainNode; bar: number; next: number; opened?: boolean } | null = null;
  private volume = 0.5;
  private timer = 0;
  /** The game on the table, whose tune takes over from the table's own. */
  private game: Contract | null = null;
  private heat = 0;

  /** Which game is being played at the table, if any, and how far it has come. */
  place(game: Contract | null, heat: number) {
    this.heat = heat;
    if (game === this.game) return;
    this.game = game;
    this.update();
  }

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
    const wanted = this.wanted === "table" ? this.game ?? "table" : this.wanted;
    const name = this.volume > 0 && !document.hidden ? wanted : null;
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
    const tune = TUNES[this.playing.name], bar = (tune.eighths ?? 8) * p.eighth(tune);
    p.heat = this.heat;
    // After a long pause (a sleeping laptop) the tune starts again on its first bar;
    // after a short stall it carries on, a little late.
    if (this.playing.next < now - 1) Object.assign(this.playing, { next: now + 0.15, bar: 0 });
    else if (this.playing.next < now) this.playing.next = now + 0.02;
    while (this.playing.next < now + AHEAD) {
      p.bus = this.playing.bus;
      if (!this.playing.opened) tune.open?.(p, this.playing.next);
      this.playing.opened = true;
      tune.bar(p, this.playing.bar, this.playing.next);
      p.bus = null;
      this.playing.next += bar;
      this.playing.bar = (this.playing.bar + 1) % tune.bars;
    }
  }
}

export const music = new Music();
