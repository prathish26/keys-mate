"""Compares the browser chord engine and word matching with the Python ones on the test songs."""
import json, subprocess, sys, tempfile, time; from pathlib import Path
import numpy as np
from engine import music as M; from engine.listen import read_audio; from engine.phonetic import key
n = sys.argv[1]; x = read_audio(Path(f"tests/audio/{n}.flac"), M.SR).astype(np.float32)
with tempfile.TemporaryDirectory() as d:
    d = Path(d); x.tofile(d / "a.f32"); ws = [w for l in open("tests/synth.py", encoding="utf-8").read().split("\n") for w in l.split()][:400] + "கர்த்தர் என் மேய்ப்பராயிருக்கிறார் நான் தாழ்ச்சியடையேன் யேசுவே உம்மை ஆராதிப்பேன் സ്തുതി യേശുവേ అందరూ hallelujah praise church chorus".split()
    (d / "w.json").write_text(json.dumps(ws), encoding="utf-8")
    js = f"""import*as M from'{Path('online/music.js').resolve().as_uri()}';import{{sound}}from'{Path('online/words.js').resolve().as_uri()}';import fs from'node:fs';const b=fs.readFileSync(process.argv[2]),x=new Float32Array(b.buffer,b.byteOffset,b.length/4);const t=performance.now(),[A,L]=M.frames(x.subarray(0,16000*40),.1),f=performance.now()-t,r=M.analyse(x);console.log(JSON.stringify({{A:A.map(a=>[...a]),L,r,f,all:performance.now()-t,k:JSON.parse(fs.readFileSync(process.argv[3])).map(sound)}}))"""
    (d / "t.mjs").write_text(js, encoding="utf-8"); o = json.loads(subprocess.run(["node", d / "t.mjs", d / "a.f32", d / "w.json"], capture_output=True, encoding="utf-8", check=True).stdout)
A, L = M.frames(x[:16000 * 40], .1); r = M.analyse(x); J = o["r"]
print(n, "biggest note difference", float(np.abs(A - np.array(o["A"])).max()).__round__(5), "loudness", float(np.abs(L - np.array(o["L"])).max()).__round__(7), "| sound keys different", sum(key(w) != k for w, k in zip(ws, o["k"])), "of", len(ws), "| ms for one step", round(o["f"] / len(L), 2))
at = lambda s, t: next(((c[2], c[3]) for c in s if c[0] <= t < c[1]), None); P = [[a, b, *c] for a, b, c in r["chords"]]; T = np.arange(0, len(x) / M.SR, .1)
print("  python", r["key"], r["solo"], r["tempo"], round(r["tuning"], 4), len(P), "| browser", J["key"], J["solo"], J["tempo"], round(J["tuning"], 4), len(J["chords"]), "| same chord", round(float(np.mean([at(P, t) == at(J["chords"], t) for t in T])), 3))
