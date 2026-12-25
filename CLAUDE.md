# TouchCode

NeuroAI Hackathon entry. Due December 27, 2026, 8:45 PM Pacific.

## Commands
- `npm run dev`: the site
- `npm test`: unit tests
- `npm run experiment`: rewrites `public/results.json` and `src/model-one-speed.json`, then runs `train` (minutes)
- `npm run train`: trains the page's AI on many speeds. Writes `src/model.json`, the `moreTraining` part of `public/results.json`, and the download files in `public/`
- `npm run test:browser`: Playwright and axe tests in Edge and Chrome
- `npm run screenshots`: remakes `docs/screenshots/` (build first)
- `npm run video`: films the built site and makes `video/out/touchcode-demo.mp4` (minutes, needs FFmpeg). `npm run video:voice -- my.wav` swaps in a recorded voice. See `video/README.md`
- `npm run build`: type-check, then build to `dist/`

## Layout
- `src/sim/`: textures, neurons, scanning, readouts. Pure functions, no DOM.
- `src/nn/network.ts`: the neural network and its training
- `src/trial.ts`: one seed of the experiment, shared with the browser worker (`src/worker.ts`)
- `src/experiment.ts`: runs every seed and writes the results
- `src/recording.ts`: reads sensor recordings (`time_s,force` CSV)
- `public/ability_hand_recorder.py`: records touch from a PSYONIC Ability Hand
- `src/material.ts`: paints a texture as a lit block. Only its front edge is what the neurons feel
- `src/feel.ts`: the hum and the phone buzz
- `cad/`: the finger model (build123d) and its renderer. They make `src/finger.webp` and `public/touchcode-finger.glb` (shown by `src/sections/finger3d.ts`); the socket and outline sizes are shared with `src/canvas.ts`
- `src/sections/`: one file per page section; `src/canvas.ts` holds shared drawing
- `e2e/`: browser tests
- `src/main.ts`, `src/style.css`, `index.html`: the page

Node runs the TypeScript directly, so imports end in `.ts` and there are no enums.

## Science rules
- Every result shown on the site comes from `public/results.json`.
- Textures are always "simulated", never measurements of real materials.
- Never tune textures, neurons or training to make a readout win. Neuron settings were frozen before the first experiment. If one must change, say so in the README. The everyday materials were committed before their one experiment run (December 22, 2026).
- Mark each parameter "from a source" (with the link) or "chosen by us".
- The hand recorder must only read. Never add a movement command, and keep the "not tried on a real hand" and "never on a hand someone is wearing" warnings.
- Speeds the page's AI practiced on are not "new speeds". Only the experiment tests those.
- Never claim the stimulation output was tested on people or is safe.
- What SA1, RA and PC do comes from OpenStax Biology 2e section 36.2 and Wikipedia's Mechanoreceptor page, both opened December 22, 2026.
- Read in full: Oddo 2016. Abstract only: Weber 2013, Mackevicius 2012, George 2019. Check any detail from those three against the full text before putting it on the site.

## Milestones
Done: all sections built, with a home page first. Live at https://touchcode-nine.vercel.app: Vercel rebuilds it on every push to `main`, so test before pushing.
The code is public at https://github.com/Sarthak-bit-coder/touchcode.
The demo video is on YouTube, unlisted: https://youtu.be/DaQj7A5ALIw
Left: submit on Devpost.
Cut in this order if short of time: draw a texture, run it yourself, hear the neurons, game.
