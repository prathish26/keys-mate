# Keys Mate

Listens to a song and shows its scale, chords, Tamil words and what both hands play. The PC version runs fully on the computer; no sound leaves it.

**Web version: https://prathish26.github.io/keys-mate/** Works on phones, tablets and computers.

- The scale, the chords and both hands are found on the device itself, in any modern browser.
- Words on a phone (Tamil only): press *Get the words* once. The browser downloads a 138 MB model ([AI4Bharat IndicConformer](https://huggingface.co/OpenVoiceOS-Model-Exports/ai4bharat-indicconformer-ta-onnx), MIT) and keeps it. After that it works without internet and no sound leaves the phone. Open the page once more after the download for full speed.
- Words in Google Chrome on a computer: Chrome sends the sound to Google, which writes them down.
- Sung words are often only partly right. Open the saved song, press *Words* and paste the correct ones: every word is placed on the music, and Keys Mate then follows the singing much better.
- The web version does not separate the voice from the instruments, so the PC version makes better chord sheets.

**PC version** (the rest of this page):

## Set up on a new computer
Windows with an NVIDIA card. Install [uv](https://docs.astral.sh/uv/), download this project, and double-click `setup.cmd` once (it downloads about 8 GB). The program runs on that computer; GitHub only stores it.

## Start
Double-click `start.cmd` and keep the black window open. The page opens at http://localhost:4520. Choose the microphone in Settings.

## Two ways to use it
**A new song, live.** Press *Listen*. The scale and the chord appear within a few seconds. The chord follows about half a second behind, and the words about two seconds after they are sung: nobody can know a new song before it is sung. Press *Save this song* at the end.

**A song you know is coming (best).** Songs → *Add a song from a recording*. The voice and the instruments are separated and you get a full chord sheet. Correct it once with *Edit*. In church, open the song and press *Listen*: the page follows the singing by its words, scrolls by itself and shows the next chord before it comes. *Play along* is for practice without singing. Press a word to jump to it.

## Good to know
- Scale panel: the three main chords have a dark border (for G: G, C, D). Press any chord to see it on the keyboard for a few seconds.
- *Play in an easy scale* shows the chords in C major or A minor and tells you the number for the TRANSPOSE button of your keyboard.
- *Singing only* mode suggests chords that fit the tune. They are suggestions; your ear decides. In our tests they matched the chords of the real accompaniment only 35 to 48% of the time, so add a recording with instruments when you can.
- Only major and minor chords are shown. Sevenths, sus and diminished chords appear as the nearest plain chord.
- Songs are saved in `data/songs`. Copy that folder as a backup.
- Tablet as the screen: Settings → *Use a tablet or phone as the screen*, restart, and open the address shown there. Anyone with that address can control the page.

## For developers
`.venv\Scripts\python -m pytest tests` and `node --test tests/theory.test.mjs` run the checks. `python -m tests.evaluate song_G_11 follow` plays a test song through the live path. The test songs are not part of this project; put your own recordings in `tests/audio`.

`tools/build_site.py` makes the web version in `site/` from `web/` and `online/`; it is published from the `gh-pages` branch. `tests/online_match.py` compares its chord engine with the Python one, `tests/online.mjs` checks it in real Chrome (`live`, `file`, `phone`, `phonefile`, `phonewords`). The phone parts and `tests/phone_speech.mjs` need the model files in `data/model-ta`. `tests/look.mjs` takes pictures of every screen size.

Fonts in `web/fonts` are under the SIL Open Font License, see `LICENSE.txt` there.
