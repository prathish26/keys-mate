"""How good are chords suggested from the voice alone? Compared with the chords the instruments really play in the same song."""
import numpy as np, sys
from engine import music as M
from engine.listen import Models, read_audio
m = Models(); m.load(); D = {}
for n in ("song_G_11", "song_G_12", "voice_D_11", "voice_D_12"):
    v, i = m.split(read_audio(f"tests/audio/{n}.flac", 44100, True)); D[n] = (v, i)
at = lambda sp, t: next((c for a, b, c in sp if a <= t < b), None)
src = open(M.__file__, encoding="utf-8").read()
ref = {n: M.analyse(D[n][1], solo=False) for n in ("song_G_11", "song_G_12")}
for stay in (7.0, 5.0, 3.5, 2.5, 1.8):
  for win in (25, 41):
    ns = {"__name__": "m2", "__file__": M.__file__}; exec(compile(src.replace("np.hanning(25)", f"np.hanning({win})").replace("stay = 7.0", f"stay = {stay}"), "m2", "exec"), ns); row = []
    for n, (v, i) in D.items():
        r = ns["analyse"](v, solo=True); A, L = M.frames(v, M.tuning(v)); ok = A.sum(1) > 1e-3; note = (A.argmax(1) + M.LOW) % 12; T = M.WIN / 2 / M.SR + np.arange(len(A)) * M.STEP
        fit = np.mean([note[j] in {c[0], (c[0] + (3 if c[1] else 4)) % 12, (c[0] + 7) % 12} for j in np.where(ok)[0][::3] if (c := at(r["chords"], T[j]))]); s = f"{n[-4:]} {M.name(r['key'])} n{len(r['chords'])} fit{fit:.2f}"
        if n in ref: s += f" same{np.mean([at(r['chords'], t) == at(ref[n]['chords'], t) for t in np.arange(5, 40, .25) if at(ref[n]['chords'], t) and at(r['chords'], t)]):.2f}"
        row.append(s)
    print(stay, win, " | ".join(row))
