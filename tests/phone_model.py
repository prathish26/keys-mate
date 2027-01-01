"""Tries the phone speech model on a sound file. Reference for online/speech.js. usage: phone_model.py file [from] [to]"""
import sys, time; from pathlib import Path
import numpy as np, onnxruntime as ort
from engine.listen import read_audio
D = Path("data/model-ta"); V = [l.rsplit(" ", 1)[0] for l in (D / "vocab.txt").read_text(encoding="utf-8").splitlines()]
def mel_bank(n=80, nfft=512, sr=16000):
    hz = lambda m: np.where(m < 15, m * 200 / 3, 1000 * np.exp((m - 15) * np.log(6.4) / 27)); mel = lambda f: f / (200 / 3) if f < 1000 else 15 + np.log(f / 1000) / np.log(6.4) * 27
    p = hz(np.linspace(mel(0), mel(sr / 2), n + 2)); f = np.fft.rfftfreq(nfft, 1 / sr)
    b = np.maximum(0, np.minimum((f[None] - p[:-2, None]) / (p[1:-1] - p[:-2])[:, None], (p[2:, None] - f[None]) / (p[2:] - p[1:-1])[:, None])); return (b * (2 / (p[2:] - p[:-2]))[:, None]).astype(np.float32)
B = mel_bank(); W = np.pad(np.hanning(400), 56)
def feats(x):
    x = np.concatenate([x[:1], x[1:] - .97 * x[:-1]]); x = np.pad(x, 256); n = (len(x) - 512) // 160 + 1
    S = np.stack([np.abs(np.fft.rfft(x[i * 160:i * 160 + 512] * W)) ** 2 for i in range(n)]); m = np.log(S @ B.T + 2 ** -24)
    return ((m - m.mean(0)) / (m.std(0, ddof=1) + 1e-5)).T.astype(np.float32)
def text(lp):
    i = lp.argmax(-1); o = [(t, k) for t, k in enumerate(i) if k != len(V) - 1 and (t == 0 or i[t - 1] != k)]; return "".join(V[k] for _, k in o).replace("▁", " ").strip()
if __name__ == "__main__":
    o = ort.SessionOptions(); o.intra_op_num_threads = 4; s = ort.InferenceSession(str(D / "model.int8.onnx"), o, providers=["CPUExecutionProvider"]); print([(i.name, i.shape, i.type) for i in s.get_inputs()], [(i.name, i.shape) for i in s.get_outputs()])
    x = read_audio(Path(sys.argv[1]), 16000); a, b = (float(v) for v in (sys.argv[2:] + ["0", "1e9"])[:2]) if len(sys.argv) > 2 else (0, 1e9); x = x[int(a * 16000):int(min(b, len(x) / 16000) * 16000)]
    for k in range(0, len(x), 8 * 16000):
        f = feats(x[k:k + 8 * 16000]); t = time.time(); r = s.run(None, {s.get_inputs()[0].name: f[None], s.get_inputs()[1].name: np.array([f.shape[1]], np.int64)})[0]; print(round(k / 16000), "s", round(time.time() - t, 2), r.shape, text(r[0]))
