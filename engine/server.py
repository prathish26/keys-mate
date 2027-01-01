"""Keys Mate server."""
import asyncio, json, os, secrets, sys, tempfile, threading, webbrowser
from pathlib import Path
from urllib.parse import urlparse
from aiohttp import web, WSMsgType
from .listen import Models, devices
from .live import Live
from .song import Book, Follower, from_recording
ROOT = Path(__file__).parents[1]; PORT = int(os.environ.get("KEYS_PORT", 4520))
BASE = {"device": None, "lang": "ta", "mode": "auto", "network": False, "code": ""}
def check(s):
    """Keeps only well-formed song data from the page."""
    num = lambda x: float(x); pc = lambda x: int(x) % 12; q = lambda x: x if x in ("", "m") else ""
    return {"id": s.get("id") or None, "title": str(s.get("title") or "")[:80], "key": [pc(s["key"][0]), q(s["key"][1])] if s.get("key") else None, "tempo": int(s["tempo"]) if s.get("tempo") else None, "suggested": bool(s.get("suggested")), "lang": str(s.get("lang") or "ta")[:2], "length": num(s.get("length") or 0),
            "chords": sorted([num(a), num(b), pc(r), q(k)] for a, b, r, k in s.get("chords", [])[:5000]), "lines": [[[num(a), num(b), str(t)[:60]] for a, b, t in l] for l in s.get("lines", [])[:2000] if l]}
class App:
    def __init__(self, folder=None):
        d = Path(folder or ROOT / "data"); self.file = d / "settings.json"; self.book = Book(d / "songs"); self.s = dict(BASE); self.clients = set(); self.loop = None; self.state = {}; self.busy = False
        if self.file.exists(): self.s |= {k: v for k, v in json.loads(self.file.read_text(encoding="utf-8")).items() if k in BASE}
        self.s["code"] = self.s["code"] or secrets.token_urlsafe(6); self.models = Models(); self.live = Live(self.models, self.tell); self.live.book = lambda: [self.book.get(x["id"]) for x in self.book.all()]; self.open_id = None
    def tell(self, m):  # also called from the listening threads
        if self.loop: self.loop.call_soon_threadsafe(self._send, m)
    def _send(self, m):
        for k in ("status", "music"):
            if k in m: self.state[k] = m[k]
        t = json.dumps(m, ensure_ascii=False)
        for w in list(self.clients): asyncio.ensure_future(self._one(w, t))
    async def _one(self, w, t):
        try: await w.send_str(t)
        except Exception: self.clients.discard(w)
    def save(self): self.file.parent.mkdir(parents=True, exist_ok=True); self.file.write_text(json.dumps(self.s), encoding="utf-8")
    async def command(self, m, reply):
        do = m.get("do"); L = self.live
        if do == "listen":
            if m["on"]: L.lang, L.mode = self.s["lang"], self.s["mode"]; L.follow = Follower(self.book.get(self.open_id)) if self.open_id else None; self._send({"fresh": True}); L.begin(self.s["device"], file=os.environ.get("KEYS_TEST_FILE")); L.status("Starting…")
            else: L.stop(); L.status("Not listening")
        elif do == "set":
            self.s |= {k: v for k, v in m["values"].items() if k in BASE and k != "code"}; L.lang, L.mode = self.s["lang"], self.s["mode"]; self.save(); self._send({"settings": self.s})
            if "device" in m["values"] and L.on: await self.command({"do": "listen", "on": True}, reply)
        elif do == "lock": L.locked = tuple(m["key"]) if m.get("key") else None; L.key = L.locked or L.key
        elif do == "open": s = self.book.get(m["id"]); self.open_id = s["id"]; L.follow = Follower(s); await reply({"song": s})
        elif do == "close": self.open_id = None; L.follow = None; L.guess = None
        elif do == "keep":  # save what was just heard
            s = check({"title": m.get("title"), "key": L.key, "tempo": L.tempo, "suggested": L.solo, "lang": self.s["lang"], "chords": L.chords, "lines": L.lines + L.partial, "length": L.n / 44100}); s = self.book.save(s); self._send({"songs": self.book.all()}); self.open_id = s["id"]; L.follow = Follower(s); await reply({"song": s})
        elif do == "save": s = self.book.save(check(m["song"])); self._send({"songs": self.book.all()}); await reply({"saved": s["id"]}); L.follow = Follower(s) if self.open_id == s["id"] else L.follow
        elif do == "delete":
            self.book.delete(m["id"]); self._send({"songs": self.book.all()})
            if self.open_id == m["id"]: self.open_id = None; L.follow = None
    async def add(self, path, name, title):
        try:
            s = await asyncio.to_thread(from_recording, path, self.models, self.s["lang"], self.s["mode"], lambda t: self.tell({"import": {"text": t}}))
            s = self.book.save(check({**s, "title": title or Path(name).stem})); self._send({"songs": self.book.all(), "import": {"done": s["id"]}})
        except Exception as e: self._send({"import": {"error": f"This recording could not be read: {str(e)[:120]}"}})
        finally: self.busy = False; Path(path).unlink(missing_ok=True)
def make(app):
    def allowed(r):
        o = r.headers.get("Origin"); same = not o or urlparse(o).netloc == r.host
        here = r.remote in ("127.0.0.1", "::1") and r.host.split(":")[0] in ("localhost", "127.0.0.1")
        return same and (here or (app.s["network"] and secrets.compare_digest(r.query.get("code", ""), app.s["code"])))
    def page(f):
        async def go(r): return web.FileResponse(ROOT / "web" / f, headers={"Cache-Control": "no-cache"})
        return go
    async def ws(r):
        if not allowed(r): raise web.HTTPForbidden(text="Open the page with the full address shown in Settings.")
        w = web.WebSocketResponse(heartbeat=20, max_msg_size=4_000_000); await w.prepare(r); app.clients.add(w); reply = lambda m: w.send_str(json.dumps(m, ensure_ascii=False))
        try: dev = await asyncio.to_thread(devices)
        except Exception: dev = []
        await reply({"settings": app.s, "songs": app.book.all(), "devices": dev, "status": app.state.get("status", {"text": "Not listening", "ok": True, "on": False}), "addresses": addresses(), "words": {"lines": app.live.lines, "from": 0, "partial": []}, **({"song": app.book.get(app.open_id)} if app.open_id else {})})
        try:
            async for m in w:
                if m.type == WSMsgType.TEXT:
                    try: await app.command(json.loads(m.data), reply)
                    except Exception as e: await reply({"error": f"{type(e).__name__}: {e}"})
        finally: app.clients.discard(w)
        return w
    async def upload(r):
        if not allowed(r): raise web.HTTPForbidden()
        if app.busy: return web.json_response({"error": "Another recording is still being read."}, status=409)
        app.busy = True; f = None
        try:
            part = await (await r.multipart()).next(); name = part.filename or "song"; f = tempfile.NamedTemporaryFile(delete=False, suffix=Path(name).suffix[:8])
            while chunk := await part.read_chunk(1 << 18): f.write(chunk)
            f.close()
        except BaseException: app.busy = False; raise
        asyncio.ensure_future(app.add(f.name, name, r.query.get("title", ""))); return web.json_response({"ok": True})
    async def up(a): app.loop = asyncio.get_running_loop()
    async def down(a): app.live.stop()
    a = web.Application(client_max_size=300 << 20); a.add_routes([web.get("/", page("index.html")), web.get("/theory.js", page("theory.js")), web.get("/app.js", page("app.js")), web.get("/lyrics.js", page("lyrics.js")), web.get("/words.js", page("../online/words.js")), web.static("/fonts", ROOT / "web/fonts"), web.get("/ws", ws), web.post("/upload", upload)]); a.on_startup.append(up); a.on_cleanup.append(down); return a
def addresses():
    import socket
    try: return [x for x in {i[4][0] for i in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)} if x.startswith(("192.168.", "10.", "172."))]
    except OSError: return []
def main():
    import socket
    with socket.socket() as x:
        if x.connect_ex(("127.0.0.1", PORT)) == 0: print("Keys Mate is already running. Opening it in the browser."); webbrowser.open(f"http://localhost:{PORT}"); return
    app = App(); app.save(); print(f"\n  Keys Mate is running:  http://localhost:{PORT}\n\n  Keep this window open. Close it to stop.\n")
    if "--no-browser" not in sys.argv: threading.Timer(1.5, lambda: webbrowser.open(f"http://localhost:{PORT}")).start()
    web.run_app(make(app), host="0.0.0.0" if app.s["network"] else "127.0.0.1", port=PORT, print=None)
if __name__ == "__main__": main()
