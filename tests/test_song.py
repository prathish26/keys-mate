import asyncio, json
import pytest
from aiohttp.test_utils import TestClient, TestServer
from engine.song import split_lines, Follower, recognise, Book
from engine.server import App, make, check
def S(text, t0=0, title="x"):
    lines = []; t = t0
    for l in text.split("/"):
        w = []
        for x in l.split(): w.append([t, t + .5, x]); t += .6
        lines.append(w); t += 1
    return {"title": title, "lines": lines, "length": t, "key": [7, ""], "chords": [[0, 4, 7, ""]], "tempo": 76}
A = S("காலை நேரம் உம்மைத் தேடுவேன் / நல்ல தேவா உம்மைப் பாடுவேன் / நன்றி சொல்வேன் நன்றி சொல்வேன் / எந்தன் வாழ்வில் ஒளி தந்தவர் / நன்றி சொல்வேன் நன்றி சொல்வேன்", title="one"); B = S("வானம் பூமி யாவும் படைத்தவர் / மலைகள் மேலே நிற்கிறார் நம் ராஜா", title="two")
def test_lines(): r = split_lines([[[i * .5, i * .5 + .4, f"w{i}"] for i in range(12)]]); assert len(r) == 2 and all(len(x) <= 7 for x in r)
def test_follow_misheard_and_repeats():
    f = Follower(A); w = [x for l in A["lines"] for x in l]
    assert f.heard(["நல்ல", "தேவ", "உம்மை"], 100, 100) and abs(f.now(100) - w[6][1]) < .01 and abs(f.now(102) - w[6][1] - 2) < .01
    f.at = 0; f.pos = A["lines"][4][0][0]; assert f.heard(["நன்றி", "சொல்வேன்"], 1, 1) and f.now(1) > A["lines"][3][0][0]  # the second time, not the first
    p = f.pos; assert not f.heard(["வேறு", "எதுவோ", "இங்கே"], 2, 2) and f.pos == p
def test_recognise(): assert recognise("எந்தன் வாழ்வில் ஒளி தந்தவன்".split(), [A, B])["title"] == "one" and recognise("மலைகள் மேல நிற்கிறார் நம்".split(), [A, B])["title"] == "two" and recognise("இது வேறு பாடல் புதிய வரிகள்".split(), [A, B]) is None
def test_book(tmp_path):
    b = Book(tmp_path); s = b.save(dict(A)); assert b.get(s["id"])["title"] == "one" and len(b.all()) == 1
    with pytest.raises(ValueError): b.get("../../x")
    b.delete(s["id"]); assert b.all() == []
def test_server(tmp_path):
    async def go():
        app = App(tmp_path)
        async with TestClient(TestServer(make(app))) as c:
            assert (await c.get("/ws", headers={"Origin": "http://evil.example"})).status == 403 and (await c.get("/")).status == 200
            async with c.ws_connect("/ws") as w:
                async def until(k):
                    while k not in (m := await w.receive_json(timeout=5)): pass
                    return m[k]
                assert (await w.receive_json())["songs"] == []
                await w.send_json({"do": "save", "song": A}); i = await until("saved"); await w.send_json({"do": "open", "id": i}); s = await until("song"); assert s["lines"][0][0][2] == "காலை" and app.live.follow
                await w.send_json({"do": "open", "id": "../settings"}); assert "no such song" in await until("error")
                await w.send_json({"do": "delete", "id": i}); assert await until("songs") == []
    asyncio.run(go())
