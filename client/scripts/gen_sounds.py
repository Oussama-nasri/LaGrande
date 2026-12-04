"""Synthesizes the game's sound effects into public/sounds/*.wav.

Pure Python standard library, deterministic (fixed seed), so the sounds are
original and reproducible. Run from client/: python scripts/gen_sounds.py
"""

import math
import random
import struct
import wave
from pathlib import Path

RATE = 22050
OUT = Path(__file__).resolve().parent.parent / "public" / "sounds"
rng = random.Random(1337)


def silence(seconds):
    return [0.0] * int(RATE * seconds)


def noise_burst(seconds, decay, highpass=0.0, gain=1.0):
    """White noise with an exponential decay; highpass by mixing in the difference."""
    n = int(RATE * seconds)
    out, prev = [], 0.0
    for i in range(n):
        x = rng.uniform(-1, 1)
        y = x - highpass * prev
        prev = x
        out.append(y * math.exp(-i / (RATE * decay)) * gain)
    return out


def lowpass(samples, alpha):
    out, y = [], 0.0
    for x in samples:
        y += alpha * (x - y)
        out.append(y)
    return out


def tone(freq, seconds, decay, gain=1.0, harmonics=((1, 1.0),), slide=0.0, attack=0.004):
    n = int(RATE * seconds)
    out, phase = [], 0.0
    for i in range(n):
        t = i / RATE
        f = freq * (1 + slide * t / seconds)
        phase += 2 * math.pi * f / RATE
        v = sum(a * math.sin(phase * h) for h, a in harmonics)
        env = min(1.0, t / attack) * math.exp(-t / decay)
        out.append(v * env * gain)
    return out


def mix(*tracks):
    n = max(len(offset_samples) + offset for offset, offset_samples in tracks)
    out = [0.0] * n
    for offset, samples in tracks:
        for i, v in enumerate(samples):
            out[offset + i] += v
    return out


def at(seconds):
    return int(RATE * seconds)


def write(name, samples, volume=0.8):
    peak = max(1e-9, max(abs(s) for s in samples))
    scale = volume / peak
    # Short fade-out so nothing clicks.
    fade = min(len(samples), at(0.01))
    for i in range(fade):
        samples[-1 - i] *= i / fade
    OUT.mkdir(parents=True, exist_ok=True)
    with wave.open(str(OUT / f"{name}.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, s * scale)) * 32767)) for s in samples))
    print(f"{name}.wav  {len(samples) / RATE:.2f}s")


def reverb(samples, wet=0.35, room=0.82, tail=1.2):
    """A small Schroeder reverb: four combs in parallel, two allpasses in series."""
    dry = samples + [0.0] * at(tail)
    n = len(dry)
    combs = [1557, 1617, 1491, 1422]
    acc = [0.0] * n
    for d in combs:
        d = int(d * RATE / 44100)
        buf = [0.0] * n
        for i in range(n):
            fb = buf[i - d] if i >= d else 0.0
            buf[i] = dry[i] + room * fb
            acc[i] += buf[i] * 0.25
    for d, g in ((225, 0.5), (556, 0.5)):
        d = int(d * RATE / 44100)
        out = [0.0] * n
        for i in range(n):
            xd = acc[i - d] if i >= d else 0.0
            yd = out[i - d] if i >= d else 0.0
            out[i] = -g * acc[i] + xd + g * yd
        acc = out
    return [x * (1 - wet) + y * wet for x, y in zip(dry, acc)]


GLASS = ((1, 1.0), (2.76, 0.32), (5.4, 0.12), (8.93, 0.04))
CELESTA = ((1, 1.0), (2, 0.18), (3.01, 0.08), (4.1, 0.05))


def bell(freq, seconds, decay, gain=1.0, partials=GLASS):
    return tone(freq, seconds, decay, gain=gain, harmonics=partials, attack=0.002)


def whoosh(seconds, rise=0.35, gain=1.0, bright=0.4):
    """Filtered noise whose cutoff opens and closes: air moving past."""
    n = at(seconds)
    out, y = [], 0.0
    for i in range(n):
        u = i / n
        alpha = 0.02 + bright * math.sin(math.pi * u) ** 2
        y += alpha * (rng.uniform(-1, 1) - y)
        env = (u / rise) if u < rise else ((1 - u) / (1 - rise))
        out.append(y * env ** 1.6 * gain)
    return out


def card_snap():
    body = lowpass(noise_burst(0.07, 0.01, highpass=0.6), 0.45)
    ping = bell(1760, 0.25, 0.06, gain=0.12)
    return mix((0, body), (0, ping))


def main():
    # A card laid on the table: a soft snap with a faint glass ping.
    write("play", reverb(card_snap(), wet=0.25, tail=0.4), 0.7)
    # A card dealt: a tiny flick of air.
    write("deal", lowpass(noise_burst(0.045, 0.007, highpass=0.8), 0.55), 0.4)
    # Shuffle: a riffle of flicks under a shimmering sweep.
    flicks = []
    t = 0.0
    while t < 0.7:
        flicks.append((at(t), lowpass(noise_burst(0.03, 0.006, highpass=0.7, gain=rng.uniform(0.4, 0.9)), 0.5)))
        t += rng.uniform(0.018, 0.035)
    flicks.append((0, whoosh(0.8, rise=0.5, gain=0.35, bright=0.15)))
    write("shuffle", reverb(mix(*flicks), wet=0.2, tail=0.5), 0.5)
    # A trick spiralling into the winner's sky: a whoosh and a high sparkle.
    write("collect", reverb(mix(
        (0, whoosh(0.45, rise=0.4, gain=0.8, bright=0.3)),
        (at(0.3), bell(2093, 0.4, 0.1, gain=0.18)),
    ), wet=0.35, tail=0.8), 0.45)
    # Points taken (heard, never shown): a low, hollow gong.
    write("penalty", reverb(mix(
        (0, whoosh(0.4, rise=0.4, gain=0.5, bright=0.25)),
        (at(0.25), bell(146.8, 0.9, 0.35, gain=0.9, partials=((1, 1), (2.0, 0.3), (2.92, 0.2), (4.2, 0.08)))),
    ), wet=0.4, tail=1.2), 0.7)
    # K♥ or 8♣: a deeper gong with a dark second strike.
    write("penalty_big", reverb(mix(
        (0, whoosh(0.4, rise=0.4, gain=0.5, bright=0.25)),
        (at(0.25), bell(110, 1.3, 0.5, partials=((1, 1), (2.0, 0.35), (2.92, 0.25), (4.2, 0.1)))),
        (at(0.5), bell(82.4, 1.3, 0.55, gain=0.7, partials=((1, 1), (2.0, 0.3), (3.0, 0.15)))),
    ), wet=0.45, tail=1.6), 0.8)
    # Your turn: one clear glass bell.
    write("turn", reverb(bell(1318.5, 0.9, 0.3, gain=0.6), wet=0.4, tail=1.0), 0.32)
    # Pass: two soft falling celesta notes.
    write("pass", reverb(mix(
        (0, bell(784, 0.35, 0.12, partials=CELESTA)),
        (at(0.12), bell(587.3, 0.45, 0.16, partials=CELESTA)),
    ), wet=0.35, tail=0.8), 0.4)
    # Good news: a rising arpeggio of glass, like stars coming out.
    chime = [(at(i * 0.08), bell(f, 0.9, 0.35, gain=0.8)) for i, f in enumerate([783.99, 987.77, 1174.66, 1567.98])]
    write("chime", reverb(mix(*chime), wet=0.45, tail=1.4), 0.5)
    # Game chosen: a struck fifth with a swell of air.
    write("choose", reverb(mix(
        (0, whoosh(0.5, rise=0.6, gain=0.4, bright=0.2)),
        (at(0.25), bell(392, 1.0, 0.4, partials=CELESTA)),
        (at(0.25), bell(587.3, 1.0, 0.4, gain=0.7, partials=CELESTA)),
        (at(0.25), bell(1568, 0.6, 0.2, gain=0.15)),
    ), wet=0.45, tail=1.4), 0.5)
    # Button click: a brass detent.
    write("click", mix(
        (0, lowpass(noise_burst(0.02, 0.003, highpass=0.9), 0.7)),
        (0, bell(2637, 0.08, 0.02, gain=0.15)),
    ), 0.3)
    # Match won (or a grand sweep): a cascade of bells over a held fifth.
    notes = [(0.0, 523.25), (0.12, 659.25), (0.24, 783.99), (0.36, 1046.5), (0.52, 1318.5), (0.68, 1567.98)]
    fan = [(at(t), bell(f, 1.4, 0.5, gain=0.7)) for t, f in notes]
    fan += [(0, bell(261.63, 2.0, 0.9, gain=0.5, partials=CELESTA)), (0, bell(392, 2.0, 0.9, gain=0.35, partials=CELESTA))]
    write("win", reverb(mix(*fan), wet=0.45, tail=1.8), 0.6)
    # Match lost: a slow descent that fades into the dark.
    notes = [(0.0, 659.25), (0.28, 587.33), (0.56, 493.88), (0.9, 440.0)]
    write("lose", reverb(mix(*[(at(t), bell(f, 1.0, 0.4, partials=CELESTA)) for t, f in notes]), wet=0.5, tail=1.8), 0.5)


if __name__ == "__main__":
    main()
