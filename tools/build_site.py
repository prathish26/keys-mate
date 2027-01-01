"""Makes the web version in site/ from web/ and online/."""
import hashlib, shutil
from pathlib import Path
R = Path(__file__).parents[1]; S = R / "site"; shutil.rmtree(S, ignore_errors=True); S.mkdir()
t = (R / "web/index.html").read_text(encoding="utf-8"); a = '<script type="module" src="/app.js">'; assert t.count(a) == 1
(S / "index.html").write_text(t.replace(a, '<script type="module" src="page.js">'), encoding="utf-8", newline="\n")
for f in ("web/app.js", "web/theory.js", "web/lyrics.js", *(f"online/{n}.js" for n in ("page", "engine", "music", "words", "tap", "pcm", "speech"))): shutil.copy(R / f, S)
shutil.copytree(R / "web/fonts", S / "fonts"); h = hashlib.sha1(b"".join(p.read_bytes() for p in sorted(S.rglob("*")) if p.is_file())).hexdigest()[:10]; (S / "sw.js").write_text((R / "online/sw.js").read_text().replace("BUILD", h), newline="\n"); (S / ".nojekyll").touch(); print("site", h)
