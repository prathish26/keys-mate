"""Microphone, voice splitter and Tamil words."""
import os, queue, subprocess, sys, tempfile, threading, time, traceback
from pathlib import Path
import numpy as np, soxr
SR = 16000
for _p in sys.path:
    for _d in ("cublas", "cudnn"):
        _b = Path(_p) / "nvidia" / _d / "bin"
        if _b.is_dir(): os.add_dll_directory(str(_b)); os.environ["PATH"] = f"{_b};" + os.environ["PATH"]
PROMPT = {"ta": "இது ஒரு தமிழ் கிறிஸ்தவ பாடல். இயேசுவே, தேவா, கர்த்தர், நன்றி, ஸ்தோத்திரம், அல்லேலூயா.", "en": "A Christian worship song.", "ml": "ഇത് ഒരു മലയാളം ക്രിസ്തീയ ഗാനം.", "te": "ఇది ఒక తెలుగు క్రైస్తవ పాట."}
def read_audio(path, rate=SR, stereo=False):
    import soundfile as sf
    try: a, r = sf.read(str(path), dtype="float32", always_2d=True)
    except Exception:  # phone recordings and videos
        with tempfile.TemporaryDirectory() as d:
            w = Path(d) / "a.wav"; subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-vn", "-ar", "44100", str(w)], check=True, timeout=300); a, r = sf.read(str(w), dtype="float32", always_2d=True)
    if stereo: a = a[:, :2] if a.shape[1] > 1 else np.repeat(a, 2, 1)
    else: a = a.mean(1)
    return soxr.resample(a, r, rate).astype(np.float32) if r != rate else a
def devices():
    import sounddevice as sd
    out, seen = [], set(); apis = sd.query_hostapis()
    for want in ("Windows WASAPI", "MME"):
        for i, d in enumerate(sd.query_devices()):
            if d["max_input_channels"] and apis[d["hostapi"]]["name"] == want and "Mapper" not in d["name"] and d["name"][:28] not in seen: seen.add(d["name"][:28]); out.append({"id": i, "name": d["name"]})
    return out
class Models:
    def __init__(self): self.w = self.d = None; self.lock = threading.Lock()
    def load(self, status=lambda t: None):
        with self.lock:
            if self.w: return
            status("Loading the listening model…")
            from faster_whisper import WhisperModel
            try: self.w = WhisperModel("large-v3", device="cuda", compute_type="int8_float16"); self.dev = "cuda"
            except Exception: self.w = WhisperModel("small", device="cpu", compute_type="int8"); self.dev = "cpu"
            from demucs.pretrained import get_model
            self.d = get_model("htdemucs").to(self.dev).eval()
    def split(self, stereo44):
        """(samples, 2) at 44.1 kHz -> voice and instruments without drums, both mono 16 kHz."""
        import torch; from demucs.apply import apply_model
        x = torch.from_numpy(stereo44.T.copy())[None]; ref = x.mean(1); mu, sd = ref.mean(), ref.std() + 1e-6
        with torch.no_grad(): y = (apply_model(self.d, (x - mu) / sd, device=self.dev, split=True, overlap=.1, shifts=0)[0] * sd + mu).numpy()
        s = dict(zip(self.d.sources, y)); f = lambda a: soxr.resample(a.mean(0), 44100, SR).astype(np.float32)
        return f(s["vocals"]), f(s["bass"] + s["other"])
    def words(self, audio, lang="ta", t0=0.0, beam=5):
        """[(start, end, word)] grouped in sung lines."""
        seg, _ = self.w.transcribe(audio, language=lang, beam_size=beam, condition_on_previous_text=False, initial_prompt=PROMPT.get(lang), word_timestamps=True, temperature=[0.0, .2], no_repeat_ngram_size=0, max_new_tokens=180, hallucination_silence_threshold=2.0)
        lines = []
        for s in seg:
            if s.compression_ratio > 4 or (s.no_speech_prob > .6 and s.avg_logprob < -.8) or s.avg_logprob < -1.3: continue
            ws = [[t0 + w.start, t0 + w.end, w.word.strip()] for w in s.words or [] if w.word.strip()]
            if ws: lines.append(ws)
        return lines
