import numpy as np, pytest
from engine import music as M
from tests.synth import song, sing, overlap, parse
PROG = {"G": "G C D G Em C D G", "D": "D G A D Bm G A D", "F": "F A# C F Dm A# C F", "Am": "Am F C G Am Dm Em Am", "Em": "Em C D Em Am C D Em", "A#": "A# D# F A# Gm D# F A#"}
@pytest.mark.parametrize("key", PROG)
@pytest.mark.parametrize("extra", ["plain", "drums", "voice", "detuned"])
def test_chords_and_key(key, extra):
    ch = PROG[key].split(); mel = None
    if extra == "voice":
        mel = []; g = np.random.default_rng(3)
        for i, c in enumerate(ch): r, q = parse(c); mel += [(i * 3 + j * .75, .7, 60 + (r + g.choice([0, 2, 3 if q else 4, 7])) % 12) for j in range(4)]
    a, truth = song(ch, drums=extra == "drums", melody=mel, cents=35 if extra == "detuned" else 0)
    r = M.analyse(a); acc = overlap(r["chords"], truth); print(key, extra, M.name(r["key"]), round(acc, 2), r["tempo"], round(r["tuning"], 2))
    assert M.name(r["key"]) == key and not r["solo"] and acc > .85 and (r["tempo"] is None or abs(r["tempo"] - 80) <= 2 or extra == "voice")
# a made-up tune: steps of the major scale, with lengths in beats
TUNE = [(0, 1), (0, 1), (2, 1), (4, 2), (4, 1), (2, 1), (0, 2), (5, 1), (5, 1), (4, 1), (2, 1), (7, 2), (4, 2), (7, 1), (7, 1), (5, 1), (4, 1), (2, 2), (-1, 1), (2, 1), (4, 1), (2, 1), (0, 4)]
@pytest.mark.parametrize("root", [55, 57, 60, 62, 65])
def test_singing_alone(root):
    r = M.analyse(sing([(root + s, b) for s, b in TUNE])); fam = M.family(r["key"]); print(M.name(r["key"]), [M.name(c[2]) for c in r["chords"]])
    assert r["solo"] and r["key"] == (root % 12, "") and all(c[2] in fam for c in r["chords"]) and r["chords"][-1][2] == (root % 12, "")
def test_silence(): r = M.analyse(np.zeros(16000 * 3, np.float32)); assert r["chords"] == [] and r["key"] is None
