# The demo video

`npm run video` builds the site, films it, and makes `video/out/touchcode-demo.mp4`: 88 seconds, 1920 x 1080, with captions. It takes several minutes. Leave the computer alone while it films, so the picture stays smooth.

Every shot of the site is a real recording of the built site doing what it really does. The AI's guesses are its own. Uneven movement can fool it, so it sometimes says "Wood grain" on brick for a moment. The voiceover says "brick", so the script films the Touch scene again when that happens, says so, and stops after three wrong takes.

## Setting up on Windows

1. Install [Node 24](https://nodejs.org) and Google Chrome.
2. `npm install`
3. `winget install Gyan.FFmpeg`
4. `npm install --prefix video` gets the AI voice. It is kept apart from the site, which uses none of it. The first run also downloads its 326 MB model

The narrator is an AI voice, Kokoro (`af_heart`), made on this computer. The script is not sent online.

## Use your own voice

1. Open `video/out/voiceover-script.txt`. It has the 23 lines.
2. Record them in one go in a quiet room, for example with Windows Sound Recorder. **Stay quiet for 2 full seconds after each line.**
3. `npm run video:voice -- path\to\my.wav` (m4a works too)

It cleans the sound, finds your lines, and puts each one at its time. If it does not hear 23 lines, it uses your recording exactly as it is and tells you. Your voice replaces the AI voice in the same file. `npm run video:voice` with no file brings the AI voice back.

## The files

| File | What it does |
|---|---|
| `scenes.json` | When each scene starts and ends, and what is said. Change timing and words here |
| `record.mjs` | Films each scene with Chrome. `node video/record.mjs speed play` films only those two. Also draws the two cards and `docs/screenshots/0-thumbnail.png` |
| `card.html`, `card.js` | The title and closing cards, using the site's own 3D finger |
| `assemble.mjs` | Adds the voice, hum, captions, zoom and rings, and writes the `.mp4` and `.srt` |
| `check.mjs` | Checks length, format, silence, loudness and the spoken numbers against `public/results.json`, and saves stills to `video/out/stills.png` |
| `tools.mjs` | Finds and runs FFmpeg |

`video/out/` and `video/frames/` are not in git.

## Tools and licenses

| Tool | License |
|---|---|
| [FFmpeg](https://ffmpeg.org), Gyan build | GPL 3.0 |
| [Playwright](https://playwright.dev) | Apache 2.0 |
| [Vite](https://vite.dev) | MIT |
| Atkinson Hyperlegible Next and Familjen Grotesk fonts | SIL Open Font License 1.1 |
| [Kokoro 82M](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) voice and [kokoro-js](https://www.npmjs.com/package/kokoro-js) | Apache 2.0 |

There is no music. The only other sound is the hum the page makes when **Feel it** is on.
