"""Plays a recording through the live path. usage: evaluate.py name [follow]"""
import sys, time; from pathlib import Path
from engine import music as M; from engine.live import Live; from engine.listen import Models; from engine.song import from_recording, Follower, recognise
n = sys.argv[1]; f = Path(f"tests/audio/{n}.flac"); m = Models(); m.load(); log = []; t0 = [0]
song = from_recording(f, m); print("IMPORT key", M.name(song["key"]), "tempo", song["tempo"], "lines", [" ".join(w[2] for w in l) for l in song["lines"]], "\n  chords", [f"{c[0]:.0f}:{M.name(c[2:])}" for c in song["chords"]])
l = Live(m, lambda x: log.append((time.time() - l.start_t, x))); l.book = lambda: [{**song, "id": "x", "title": "T"}]
if "follow" in sys.argv: l.follow = Follower(song)
l.begin(file=f, speed=1.0); time.sleep(1)
while l.on: time.sleep(.2)
time.sleep(1.5); mu = [(t, x["music"]) for t, x in log if "music" in x]
first = next((round(t, 1) for t, x in mu if x["key"] and M.name(x["key"]) == M.name(song["key"])), None); print("LIVE key", M.name(mu[-1][1]["key"]), "first right after", first, "s; changes", len({M.name(x["key"]) for _, x in mu if x["key"]}), "tempo", mu[-1][1]["tempo"])
ref = [(c[0], c[1], tuple(c[2:])) for c in song["chords"]]; at = lambda s, t: next((c[2] for c in s if c[0] <= t < c[1]), None)
for lag in (0, .5, 1, 1.5): print("  live chord equals the imported chord, shown", lag, "s late:", round(sum(x["chord"] is not None and tuple(x["chord"]) == at(ref, t - lag) for t, x in mu) / len(mu), 2), end="")
print("\n  words", [" ".join(w[2] for w in x) for x in l.lines]); d = [t - (x["words"]["partial"] or x["words"]["lines"])[-1][-1][1] for t, x in log if "words" in x and (x["words"]["partial"] or x["words"]["lines"])]; print("  words appear", round(sum(d) / len(d), 1), "s after they are sung")
g = next((round(t, 1) for t, x in log if "guess" in x), None); print("  recognised as the saved song after", g, "s")
if l.follow: e = [round(x["place"]["pos"] - t, 1) for t, x in log if "place" in x]; print("  place in song, error in seconds:", e)
