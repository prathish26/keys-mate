"""Test sound with known answers: a simple piano-like instrument and a voice-like tone."""
import numpy as np
SR = 16000; PC = {n: i for i, n in enumerate("C C# D D# E F F# G G# A A# B".split())}
def parse(c): m = c.endswith("m"); return PC[c[:-1] if m else c], "m" if m else ""
def note(p, d, kind="piano", amp=.2, cents=0, rng=np.random):
    t = np.arange(int(d * SR)) / SR; f = 440 * 2 ** ((p - 69 + cents / 100) / 12)
    if kind == "voice":
        ph = 2 * np.pi * np.cumsum(f * 2 ** (.35 / 12 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(t / .3, 1))) / SR
        x = sum(a * np.sin(h * ph) for h, a in enumerate((1, .7, .8, .45, .25, .15, .1), 1) if h * f < SR / 2); e = np.minimum(t / .05, 1) * np.minimum((d - t) / .05, 1)
    else:
        x = sum(.6 ** (h - 1) * np.sin(2 * np.pi * h * f * (1 + 2e-4 * h * h) * t) * np.exp(-t * (1 + .5 * h)) for h in range(1, 9) if h * f < SR / 2); e = np.minimum(t / .005, 1) * np.minimum((d - t) / .02, 1)
    return amp * x * np.clip(e, 0, 1)
def song(chords, beat=.75, beats=4, drums=False, melody=None, cents=0, seed=0):
    g = np.random.default_rng(seed); bar = beat * beats; y = np.zeros(int(len(chords) * bar * SR) + SR); truth = []
    def add(t, x): i = int(t * SR); y[i:i + len(x)] += x[:len(y) - i]
    for k, c in enumerate(chords):
        r, q = parse(c); tri = [r, r + (3 if q else 4), r + 7]; inv = g.integers(0, 3); rh = [60 + p % 12 + (0 if j >= inv else 12) for j, p in enumerate(tri)]
        truth.append((k * bar, (k + 1) * bar, (r, q)))
        for b in range(beats):
            add(k * bar + b * beat, sum(note(p, beat, cents=cents, amp=.14) for p in rh))
            if b % 2 == 0: add(k * bar + b * beat, note(36 + r, beat * 2, cents=cents, amp=.25))
            if drums: n = g.standard_normal(1600) * np.exp(-np.arange(1600) / 250); add(k * bar + b * beat, n * (.12 if b % 2 else .2))
    if melody: [add(t, note(p, d, "voice", .22, cents)) for t, d, p in melody]
    return (y / abs(y).max() * .7).astype(np.float32), truth
def sing(notes, beat=.6, cents=0):
    t = 0; y = []
    for p, b in notes: y.append(note(p, b * beat, "voice", .3, cents)); t += b * beat
    return np.concatenate(y + [np.zeros(SR // 2)]).astype(np.float32)
def overlap(found, truth):
    """Share of the time with the right chord."""
    ok = tot = 0
    for t in np.arange(0, truth[-1][1], .05):
        w = next(c for a, b, c in truth if a <= t < b); f = next((c for a, b, c in found if a <= t < b), None); tot += 1; ok += f == w
    return ok / tot
