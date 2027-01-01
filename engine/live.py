"""Live listening: chord, scale and words while the song goes on."""
import queue, threading, time, traceback
import numpy as np, soxr
from . import music as M
from .listen import read_audio
from .song import split_lines, Follower, recognise
R = 44100
class Live:
    def __init__(self, models, send):
        self.m, self.send = models, send; self.on = False; self.stream = None; self.run_id = 0; self.locked = None; self.mode = "auto"; self.lang = "ta"; self.follow = None; self.book = lambda: []; self.reset()
    def reset(self):
        self.pcm = np.zeros(0, np.float32); self.n = 0; self.start_t = 0; self.key = None; self.chords = []; self.lines = []; self.partial = []; self.tempo = None; self.solo = False; self.guess = None
    def begin(self, device=None, file=None, speed=1.0):
        self.stop(); self.reset(); self.on = True; self.run_id += 1; self.q = queue.Queue(); self.lock = threading.Lock()
        threading.Thread(target=self._go, args=(self.run_id, device, file, speed), daemon=True).start()
    def alive(self, i): return self.on and self.run_id == i
    def status(self, t, ok=True): self.send({"status": {"text": t, "ok": ok, "on": self.on}})
    def _go(self, i, device, file, speed):
        try:
            self.m.load(self.status)
            if not self.alive(i): return
            if file is None: self._open(device)
            self.start_t = time.time(); self.status("Listening")
            ts = [threading.Thread(target=f, args=(i,), daemon=True) for f in (self._music, self._words)]; [t.start() for t in ts]
            if file is not None:
                a = read_audio(file, R); k = R // 10
                for j in range(0, len(a), k):
                    if not self.alive(i): return
                    time.sleep(max(0, self.start_t + (j + k) / R / speed - time.time())); self._add(a[j:j + k])
                time.sleep(2.5); self.on = False; [t.join(20) for t in ts]; self.status("The recording has finished")
        except Exception as e: traceback.print_exc(); self.on = False; self.status(f"Could not listen: {e}", False)
    def _add(self, x):
        with self.lock: self.pcm = np.concatenate([self.pcm, x.astype(np.float32)]); self.n += len(x); cut = max(0, len(self.pcm) - R * 60); self.pcm = self.pcm[cut:]
    def _open(self, device):
        import sounddevice as sd
        info = sd.query_devices(device, "input"); r = int(info["default_samplerate"]); rs = soxr.ResampleStream(r, R, 1, dtype="float32")
        self.stream = sd.InputStream(device=device, samplerate=r, channels=info["max_input_channels"], dtype="float32", blocksize=r // 10, callback=lambda d, n, t, s: self._add(rs.resample_chunk(d.mean(1).astype(np.float32)))); self.stream.start()
    def stop(self):
        self.on = False
        if self.stream:
            try: self.stream.stop(); self.stream.close()
            except Exception: pass
            self.stream = None
    def since(self, t0):
        """Sound from song time t0 (seconds) until now."""
        with self.lock: first = self.n - len(self.pcm); a = max(int(t0 * R), first); return self.pcm[a - first:].copy(), a / R, self.n / R
    # ---- chord and scale, twice a second
    def _music(self, i):
        A = np.zeros((0, M.HIGH - M.LOW + 1), np.float32); L = np.zeros(0, np.float32); tune = 0.0; step = 0; off = M.WIN / 2 / M.SR; last = None
        while self.alive(i):
            time.sleep(.35)
            try:
                x, a, now = self.since(len(A) * M.STEP); x16 = soxr.resample(x, R, M.SR) if len(x) > R // 2 else x[:0]
                if abs(a - len(A) * M.STEP) > .2: continue
                a2, l2 = M.frames(x16, tune); A = np.concatenate([A, a2]); L = np.concatenate([L, l2]); step += 1
                if len(A) < 8: continue
                self.send({"level": round(float(min(1, L[-1] * 6)), 2)})
                if step % 8 == 4:
                    y = self.since(now - 20)[0]; y = soxr.resample(y, R, M.SR); t = M.tuning(y)
                    if abs(t - tune) > .12 and now < 30: tune = t; x, _, _ = self.since(0); A, L = M.frames(soxr.resample(x, R, M.SR), tune) if now < 58 else (A, L)
                    else: tune = t if abs(t - tune) < .12 else tune
                    if now > 12: self.tempo = M.tempo(y) or self.tempo
                self.solo = self.mode == "voice" or (self.mode == "auto" and bool(M.is_solo(A[-80:])))
                W = 200; lo = max(0, len(A) - W); p, _c = M.chord_path(A[lo:], L[lo:], self.key, self.solo); sp = M.spans(p, lo * M.STEP + off, .8 if self.solo else .4)
                keep = [c for c in self.chords if c[1] <= lo * M.STEP + off + 1]; self.chords = keep + [[round(s0, 2), round(e, 2), c[0], c[1]] for s0, e, c in sp if not keep or s0 >= keep[-1][1] - .11]
                if self.locked: self.key, conf = tuple(self.locked), 1.0
                elif len(A) > 30:
                    w = np.exp(-np.arange(len(A))[::-1] / 450); dur = {}
                    for s0, e, r, q in self.chords: dur[(r, q)] = dur.get((r, q), 0) + e - s0
                    k, conf = M.find_key((M.chroma(A) * w[:, None]).sum(0), None if self.solo else dur)
                    if k and (self.key is None or k == self.key or conf > .45): self.key = k
                else: conf = 0
                cur = [c for c in self.chords if c[1] > now - 1.5][-1:]
                self.send({"music": {"now": round(now, 2), "chord": cur[0][2:] if cur else None, "key": self.key, "sure": round(conf, 2), "solo": self.solo, "tempo": self.tempo, "chords": self.chords[-14:], "first": max(0, len(self.chords) - 14)}})
            except Exception: traceback.print_exc()
    # ---- words, every two seconds or so
    def _words(self, i):
        cut = 0.0; done = 0.0
        while self.alive(i) or done == 0:
            last = not self.alive(i)
            x, a, now = self.since(cut)
            if not last and (now - done < 1.6 or len(x) < R * 1.5): time.sleep(.15); continue
            if last: done = -1
            else: done = now
            if len(x) < R: 
                if last: break
                continue
            try:
                v, _ = self.m.split(np.repeat(x[:, None], 2, 1)); h = 1600; e = np.sqrt((v[:len(v) // h * h].reshape(-1, h) ** 2).mean(1)); loud = np.sqrt((x ** 2).mean())
                if not len(e) or e.max() < 4e-3 or e.max() < .12 * loud: cut = max(cut, now - 1); self.partial = []; continue
                size = len(v) / M.SR; quiet = np.convolve(e, np.ones(4) / 4, "same") < .12 * e.max(); tail = int(np.argmax(~quiet[::-1])) / 10
                final = last or size > 8 or (tail > .8 and size > 2)
                end = len(v)
                if final and not last and tail < .5: j = int(len(e) * .55); end = (j + int(np.argmin(np.convolve(e, np.ones(3) / 3, "same")[j:-4]))) * h
                lines = split_lines(self.m.words(v[:end], self.lang, a, 5 if final else 1))
                if final: cut = a + end / M.SR; self.lines += lines; self.partial = []
                else: self.partial = lines
                self.send({"words": {"lines": self.lines[-len(lines):] if final and lines else [], "from": len(self.lines) - (len(lines) if final else 0), "partial": self.partial}})
                self._place([w for l in self.lines[-2:] + self.partial for w in l], now)
            except Exception: traceback.print_exc()
            if last: break
    def _place(self, ws, now):
        ws = [w for w in ws if now - w[1] < 12]
        if not ws: return
        said = [w[2] for w in ws]; wall = lambda t: self.start_t + t
        if self.follow:
            if self.follow.heard(said, wall(ws[-1][1]), time.time()): self.send({"place": {"pos": round(self.follow.now(time.time()), 2)}})
        elif not self.guess and (s := recognise(said, self.book())): self.guess = s["id"]; self.send({"guess": {"id": s["id"], "title": s["title"]}})
