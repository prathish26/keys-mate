"""Songbook, importing a recording, and finding the place in a saved song."""
import json, re, time, uuid
from pathlib import Path
import numpy as np
from rapidfuzz import fuzz
from . import music as M
from .phonetic import key as sound
def split_lines(lines, most=7):
    out = []
    for ws in lines:
        todo = [ws]
        while todo:
            w = todo.pop(0)
            gaps = [w[i + 1][0] - w[i][1] for i in range(len(w) - 1)]
            if gaps and (max(gaps) > .9 or len(w) > most):
                mid = [g + .25 * (1 - abs(2 * (i + 1) / len(w) - 1)) + (.4 if w[i][2][-1:] in ",.!?;" else 0) for i, g in enumerate(gaps)]; i = int(np.argmax(gaps if max(gaps) > .9 else mid)) + 1
                todo = [w[:i], w[i:]] + todo
            else: out.append(w)
    return [[[round(a, 2), round(b, 2), re.sub(r"[.,!?;]+$", "", t)] for a, b, t in w] for w in out]
def from_recording(path, models, lang="ta", mode="auto", status=lambda t: None):
    from .listen import read_audio
    status("Reading the recording…"); st = read_audio(path, 44100, True)[:44100 * 900]; models.load(status)
    status("Separating the voice from the instruments…"); voice, inst = models.split(st)
    import soxr; full = soxr.resample(st.mean(1), 44100, M.SR).astype(np.float32)
    status("Finding the scale and the chords…")
    if mode == "voice" or (mode == "auto" and (inst ** 2).mean() < .08 * (voice ** 2).mean()): r = M.analyse(voice, solo=True)
    else:
        r = M.analyse(inst, solo=False if mode == "instrument" else None)
        if r["solo"]: r = M.analyse(voice, solo=True)
    status("Writing down the words…"); lines = split_lines(models.words(voice, lang)) if (voice ** 2).mean() > 1e-6 else []
    return {"key": list(r["key"]) if r["key"] else None, "tempo": r["tempo"] or M.tempo(full), "suggested": r["solo"], "lang": lang, "chords": [[round(a, 2), round(b, 2), c[0], c[1]] for a, b, c in r["chords"]], "lines": lines, "length": round(len(full) / M.SR, 1)}
class Book:
    def __init__(self, folder): self.dir = Path(folder); self.dir.mkdir(parents=True, exist_ok=True)
    def path(self, i):
        if not re.fullmatch(r"[0-9a-f]{12}", str(i)): raise ValueError("no such song")
        return self.dir / f"{i}.json"
    def all(self): return sorted((self._head(json.loads(p.read_text(encoding="utf-8"))) for p in self.dir.glob("*.json")), key=lambda s: s["title"])
    def _head(self, s): return {"id": s["id"], "title": s["title"], "key": s["key"]}
    def get(self, i): return json.loads(self.path(i).read_text(encoding="utf-8"))
    def save(self, s):
        s["id"] = s.get("id") or uuid.uuid4().hex[:12]; s["saved"] = time.strftime("%Y-%m-%d %H:%M")
        s["title"] = (s.get("title") or " ".join(w[2] for w in (s["lines"][0] if s["lines"] else [])[:4]) or "Song " + s["saved"])[:80]
        p = self.path(s["id"]); t = p.with_suffix(".tmp"); t.write_text(json.dumps(s, ensure_ascii=False), encoding="utf-8"); t.replace(p); return s
    def delete(self, i): self.path(i).unlink(missing_ok=True)
def keys(words): return [k for w in words if len(k := sound(w)) >= 3]
class Follower:
    """Keeps the place in a saved song from the words being sung."""
    def __init__(self, song):
        self.w = [(w[1], k) for l in song["lines"] for w in l if len(k := sound(w[2])) >= 3]; self.pos = None; self.at = 0; self.len = song["length"]
    def now(self, t): return None if self.pos is None else min(self.pos + t - self.at, self.len)
    def score(self, heard, i):
        """How well the last heard words fit when they end at song word i."""
        h = heard[-6:]; n = len(h); g = 0; j = i
        for k in reversed(h):
            best = max(((fuzz.ratio(k, self.w[j - d][1]) / 100 - .12 * d, d) for d in range(0, 3) if j - d >= 0), default=(0, 0))
            if best[0] > .6: g += best[0]; j = j - best[1] - 1
        return g / max(n, 3)
    def heard(self, words, t_last, t_now):
        """words: recent sung words; t_last: when the last one ended. Returns True when the place was found."""
        h = keys(words)
        if len(h) < 2 or not self.w: return False
        here = self.now(t_last); s = []
        for i in range(len(self.w)):
            x = self.score(h, i)
            if here is not None: x -= min(abs(self.w[i][0] - here) / 60, .25)  # repeated lines: stay close
            s.append(x)
        i = int(np.argmax(s))
        if s[i] < (.45 if here is not None else .55): return False
        self.pos = self.w[i][0]; self.at = t_last; return True
def recognise(words, songs):
    """Which saved song is this? (song, score) or None."""
    h = keys(words)
    if len(h) < 4: return None
    best = []
    for s in songs:
        f = Follower(s)
        if f.w: best.append((max(f.score(h, i) for i in range(len(f.w))), s))
    best.sort(key=lambda x: -x[0])
    return best[0][1] if best and best[0][0] > .68 and (len(best) < 2 or best[0][0] - best[1][0] > .08) else None
