"""Key, chords, sung melody and tempo from sound. Pitch classes: 0 = C ... 11 = B."""
import numpy as np
from scipy.optimize import nnls
SR, WIN, HOP = 16000, 8192, 1600          # one step = 0.1 s
STEP = HOP / SR
LOW, HIGH = 33, 92                         # A1 .. G#6
NOTE = "C C# D D# E F F# G G# A A# B".split()
_f = np.fft.rfftfreq(WIN, 1 / SR); _w = np.hanning(WIN).astype(np.float32)
PER = 3                                    # three narrow bands for each semitone
def _bank(tune=0.0):
    c = np.arange((LOW - 1) * PER, (HIGH + 30) * PER) / PER
    with np.errstate(divide="ignore"): m = 69 + 12 * np.log2(_f / 440) - tune
    b = np.exp(-.5 * ((m[None] - c[:, None]) / .22) ** 2); b[~np.isfinite(b)] = 0
    return (b / np.maximum(b.sum(1, keepdims=True), 1e-6)).astype(np.float32), c
_c = _bank()[1]
def _dictionary():
    d = np.zeros((len(_c), HIGH - LOW + 1))
    for i, p in enumerate(range(LOW, HIGH + 1)):
        for h in range(1, 9): d[:, i] += .72 ** (h - 1) * np.exp(-.5 * ((_c - p - 12 * np.log2(h)) / .3) ** 2)
    return d / np.linalg.norm(d, axis=0)
DICT = _dictionary()
CHORDS = [(r, q) for q in ("", "m") for r in range(12)]
TEMPL = np.array([[1.0 if (p - r) % 12 in ((0, 4, 7) if q == "" else (0, 3, 7)) else 0 for p in range(12)] for r, q in CHORDS]); TEMPL /= np.linalg.norm(TEMPL, axis=1, keepdims=True)
MAJ = np.array([5.0, 2.0, 3.5, 2.0, 4.5, 4.0, 2.0, 4.5, 2.0, 3.5, 1.5, 4.0]); MIN = np.array([5.0, 2.0, 3.5, 4.5, 2.0, 4.0, 2.0, 4.5, 3.5, 2.0, 3.0, 3.0])
KEYS = [(r, q) for q in ("", "m") for r in range(12)]
PROF = np.array([np.roll(MAJ if q == "" else MIN, r) for r, q in KEYS]); PROF = (PROF - PROF.mean(1, keepdims=True)) / PROF.std(1, keepdims=True)
def name(x): return NOTE[x[0]] + x[1]
def family(key):
    """The diatonic chords of a key with a weight for how usual each one is."""
    r, q = key
    steps = {0: ("", 1), 2: ("m", .6), 4: ("m", .5), 5: ("", 1), 7: ("", 1), 9: ("m", .8), 10: ("", .3)} if q == "" else {0: ("m", 1), 3: ("", .8), 5: ("m", .9), 7: ("m", .6), 8: ("", .8), 10: ("", .9)}
    out = {((r + s) % 12, k): w for s, (k, w) in steps.items()}
    if q: out[((r + 7) % 12, "")] = .9
    return out
def frames(audio, tune=0.0):
    """Notes heard at every step: (steps, notes), and the loudness."""
    bank = _bank(tune)[0]; n = max(0, (len(audio) - WIN) // HOP + 1)
    A = np.zeros((n, HIGH - LOW + 1), np.float32); L = np.zeros(n, np.float32)
    for i in range(n):
        x = audio[i * HOP:i * HOP + WIN]; L[i] = np.sqrt((x[WIN // 4:-WIN // 4] ** 2).mean())
        if L[i] < 1e-3: continue
        s = bank @ np.abs(np.fft.rfft(x * _w)); s = np.sqrt(s / (s.max() + 1e-9))
        k = 2 * PER * 6 + 1; s = np.maximum(s - np.convolve(np.pad(s, k // 2, "edge"), np.ones(k) / k, "valid") * .9, 0)
        A[i] = nnls(DICT, s)[0]
    return A, L
def tuning(audio):
    """How far the song is from A = 440, in semitones (-0.5 .. 0.5)."""
    s = np.zeros(0); a = []
    for i in range(0, max(1, len(audio) - WIN), WIN * 2):
        m = np.abs(np.fft.rfft(audio[i:i + WIN] * _w)) if len(audio) >= i + WIN else None
        if m is None: break
        pk = np.where((m[1:-1] > m[:-2]) & (m[1:-1] > m[2:]) & (m[1:-1] > m.max() * .1))[0] + 1
        for p in pk[(_f[pk] > 100) & (_f[pk] < 1500)]:
            l, c, r = np.log(m[p - 1:p + 2] + 1e-9); f = (p + .5 * (l - r) / (l - 2 * c + r)) * SR / WIN
            a.append((np.exp(2j * np.pi * (69 + 12 * np.log2(f / 440))) * m[p] / m.max()))
    if len(a) < 12: return 0.0
    z = np.sum(a) / np.sum(np.abs(a)); return float(np.angle(z) / 2 / np.pi) if abs(z) > .25 else 0.0
def chroma(A, lo=LOW, hi=HIGH):
    c = np.zeros((len(A), 12))
    for p in range(max(lo, LOW), min(hi, HIGH) + 1): c[:, p % 12] += A[:, p - LOW]
    return c
def is_solo(A):
    """True when a single voice sings (about one note at a time), False for an instrument playing chords."""
    t = A.sum(1); ok = t > 1e-3
    return None if ok.sum() < 5 else bool(((A[ok] / t[ok, None]) > .12).sum(1).mean() < 1.9)
def find_key(c, chords=None):
    """c: 12 pitch weights; chords: {chord: seconds}. Returns (key, confidence 0..1)."""
    if c.sum() < 1e-6: return None, 0.0
    x = np.sqrt(c / c.max()); x = (x - x.mean()) / (x.std() + 1e-9); s = PROF @ x / 12
    if chords and (tot := sum(chords.values())) > 4:
        for i, k in enumerate(KEYS):
            f = family(k); s[i] += .9 * sum(t * (.6 + .4 * f[ch] if ch in f else -.5) for ch, t in chords.items()) / tot
            s[i] += .25 * chords.get(k, 0) / tot
    o = np.argsort(-s); return KEYS[o[0]], float(np.clip((s[o[0]] - s[o[1]]) * 4 + .2, 0, 1))
def _viterbi(em, key, stay):
    """em: (steps, 24) evidence. Smooth chord path."""
    T, K = em.shape; fam = family(key) if key else {}
    prior = np.array([np.log(.35 + fam[c]) if c in fam else -1.6 for c in CHORDS]) * .5 if key else np.zeros(K)
    d = em[0] + prior; back = np.zeros((T, K), int)
    for t in range(1, T):
        j = int(d.argmax()); jump = d[j] - stay + prior; keep = jump <= d
        back[t] = np.where(keep, np.arange(K), j); d = np.where(keep, d, jump) + em[t]
    p = [int(d.argmax())]
    for t in range(T - 1, 0, -1): p.append(int(back[t, p[-1]]))
    return np.array(p[::-1])
def chord_path(A, L, key=None, solo=False):
    """Chord number for every step (-1 = quiet)."""
    if not len(A): return np.zeros(0, int), np.zeros(0)
    if solo:  # harmonise the sung notes: which chord holds most of the notes of the last and next second
        i = A.argmax(1); m = np.zeros((len(A), 12)); ok = A.sum(1) > 1e-3; m[np.arange(len(A))[ok], (i[ok] + LOW) % 12] = 1
        k = np.hanning(25); m = np.stack([np.convolve(m[:, p], k / k.sum(), "same") for p in range(12)], 1)
        em = (m @ (TEMPL > 0).T) * 1.0 + .15 * m[:, [r for r, _ in CHORDS]]; stay = 3.5
    else:
        c = chroma(A, 45); b = chroma(A, LOW, 52); c = np.sqrt(c / (c.max(1, keepdims=True) + 1e-9)); b = b / (b.max(1, keepdims=True) + 1e-9)
        k = np.ones(3) / 3; c = np.stack([np.convolve(c[:, p], k, "same") for p in range(12)], 1)
        n = c / (np.linalg.norm(c, axis=1, keepdims=True) + 1e-9); em = 3.0 * (n @ TEMPL.T) + .5 * b[:, [r for r, _ in CHORDS]]; stay = 3.2
    if key: em = em + np.array([.0 if c in family(key) else -.12 for c in CHORDS])  # a chord from outside the key needs clear evidence
    p = _viterbi(em, key, stay); best = np.sort(em, 1); conf = em[np.arange(len(p)), p] - best[:, -2]
    p = p.copy(); p[L < max(1e-3, np.percentile(L, 90) * .04)] = -1
    return p, conf
def spans(path, t0=0.0, least=.4):
    """[(start, end, chord)] with very short flickers joined to the one before."""
    out = []
    for i, c in enumerate(path):
        if out and out[-1][2] == c: out[-1][1] = i + 1
        else: out.append([i, i + 1, c])
    clean = []
    for s in out:
        if clean and ((s[1] - s[0]) * STEP < least or s[2] == clean[-1][2]): clean[-1][1] = s[1]
        else: clean.append(s)
    return [(t0 + a * STEP, t0 + b * STEP, CHORDS[c]) for a, b, c in clean if c >= 0]
def analyse(audio, key=None, solo=None):
    """Whole recording: key, chords, tempo."""
    tune = tuning(audio); A, L = frames(audio, tune); off = WIN / 2 / SR
    if solo is None: solo = bool(is_solo(A))
    c = chroma(A).sum(0); given = key; conf = 1.0
    if not given: key, conf = find_key(c)
    for _ in range(2):
        p, _q = chord_path(A, L, key, solo); sp = spans(p, off, .8 if solo else .4)
        if not given:
            t = {}
            for a, b, ch in sp: t[ch] = t.get(ch, 0) + b - a
            key, conf = find_key(c, None if solo else t)
    return {"key": key, "key_confidence": conf, "solo": solo, "chords": sp, "tempo": tempo(audio), "tuning": tune}
def tempo(audio):
    """Beats per minute, or None when the beat is not clear."""
    h = 320; n = (len(audio) - 1024) // h
    if n < 400: return None
    w = np.hanning(1024); S = np.stack([np.log1p(50 * np.abs(np.fft.rfft(audio[i * h:i * h + 1024] * w))) for i in range(n)])
    o = np.maximum(np.diff(S, axis=0), 0).sum(1); o -= np.convolve(o, np.ones(51) / 51, "same"); o = np.maximum(o, 0)
    F = np.fft.rfft(o - o.mean(), 2 * len(o)); ac = np.fft.irfft(np.abs(F) ** 2)[:len(o)]; ac /= ac[0] + 1e-9
    bpm = np.arange(50, 161, .5); lag = 60 * SR / h / bpm; v = sum(np.interp(lag * k, np.arange(len(ac)), ac) / k ** .5 for k in (1, 2, 4))
    v = v * np.exp(-.5 * (np.log2(bpm / 84) / .55) ** 2); i = int(v.argmax()); return round(float(bpm[i])) if v[i] > .28 else None
