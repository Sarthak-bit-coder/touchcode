# TouchCode

A simulated bionic fingertip turns texture into nerve-style spikes, and a small neural network learns to read them. The question: does that code still work when the hand moves at a different speed?

**Try it: https://touchcode-nine.vercel.app**

**Watch the 88-second video: https://youtu.be/DaQj7A5ALIw**

[![The TouchCode robot fingertip](docs/screenshots/0-thumbnail.png)](https://youtu.be/DaQj7A5ALIw)

## Run it

```
npm install
npm run dev
```

`npm test` runs the unit tests. `npm run experiment` repeats the experiment, then trains the AI used on the page, and gives the same numbers every time. It takes a few minutes. `npm run train` repeats only the second part. `npm run test:browser` checks the page in Microsoft Edge and Chrome, and `npm run screenshots` remakes the pictures in `docs/screenshots/` after a build.

## Results

Percent correct on unseen simulated surfaces, mean ± standard deviation over 5 seeds. Chance is 12.5%. Every network trained only at 80 mm/s and force 1.

| Speed (mm/s) | 40 | 60 | 80 | 100 | 120 | 160 |
|---|---|---|---|---|---|---|
| count | 51.4 ± 1.3 | 72.8 ± 2.4 | 99.9 ± 0.2 | 67.8 ± 2.8 | 54.1 ± 4.1 | 34.7 ± 1.7 |
| timing | 37.8 ± 4.6 | 38.5 ± 5.3 | 99.8 ± 0.3 | 41.0 ± 1.9 | 24.8 ± 5.0 | 24.0 ± 5.6 |
| corrected | 82.7 ± 2.4 | 85.0 ± 1.6 | 99.8 ± 0.3 | 90.8 ± 2.8 | 74.5 ± 2.5 | 65.4 ± 5.7 |

| Force | 0.5 | 0.75 | 1 | 1.25 | 1.5 |
|---|---|---|---|---|---|
| count | 12.5 ± 0.0 | 12.5 ± 0.0 | 99.8 ± 0.3 | 12.5 ± 0.0 | 12.5 ± 0.0 |
| timing | 75.1 ± 4.0 | 92.4 ± 2.1 | 99.6 ± 0.4 | 87.7 ± 0.6 | 90.5 ± 4.5 |
| corrected | 75.1 ± 4.0 | 92.4 ± 2.1 | 99.6 ± 0.4 | 87.7 ± 0.6 | 90.5 ± 4.5 |

- **count**: how many spikes each neuron fired
- **timing**: the rhythm of the spikes, in cycles per second
- **corrected**: the same rhythm, in cycles per millimeter of finger movement

Correcting for speed helps at every untrained speed, but does not fully solve the problem. There are two likely reasons, and we have not tested which matters more. The neurons' own filters stay fixed in cycles per second, so a new speed changes which neurons respond. And in the same half second a faster finger covers more surface, which makes the peaks in the pattern narrower. Timing and corrected score the same in the force test because they are the same measurement at 80 mm/s.

The eight textures are simulated versions of everyday materials: corduroy, denim, knit, wood grain, brick, sandpaper, mosaic tile and paper. They replaced a first set of plainer patterns on December 22, 2026. The new definitions were committed before any accuracy was measured with them, the experiment was then run once, and nothing was adjusted afterward. The first set led to the same conclusion: speed-corrected timing beat both others at every untrained speed.

## More practice

The page uses a second AI. It has the same design and the same speed-corrected timing, but it learned from 12,000 simulated touches at random speeds (30 to 200 mm/s) and forces (0.5 to 1.5). Percent correct on 400 new surfaces per row, the same surfaces for both:

| Speed (mm/s) | Force | First AI (seed 1) | After more practice |
|---|---|---|---|
| 40 | 1 | 84.3 | 99.3 |
| 60 | 1 | 83.8 | 99.0 |
| 80 | 1 | 99.8 | 99.8 |
| 100 | 1 | 86.0 | 99.8 |
| 120 | 1 | 73.5 | 99.0 |
| 160 | 1 | 62.3 | 100.0 |
| 200 | 1 | 56.5 | 94.8 |
| 80 | 0.5 | 74.8 | 94.5 |
| 80 | 1.5 | 90.8 | 99.3 |

These speeds and forces are inside the range the second AI practiced on, so this is not a test of new speeds. It is one training run. It got both more touches and more variety, so we cannot say which helped more, and we did not check whether more practice would help spike count or raw timing.

## Use it with a sensor

The "Use it with a real sensor" section of the page reads a CSV file with the columns `time_s` and `force`. It needs at least 0.6 seconds and 100 readings a second. Bumps are scaled to a standard height because sensor units differ, so do not expect paper, the only nearly smooth texture, as an answer.

`public/ability_hand_recorder.py` makes such a file from a [PSYONIC Ability Hand](https://github.com/psyonicinc/ability-hand-api), using PSYONIC's MIT-licensed library. It sends only read-only requests, never a movement command. It was tested against a fake hand in software, **never on a real one**, and must not be used on a hand someone is wearing. The steps are at the top of the file.

## Feel it

**Feel it** turns the surface under the finger into a hum: the real vibration, played at 6 times its pitch so small speakers can manage it. In browsers that let web pages vibrate a phone (Chrome on Android), the phone also buzzes once for each bump, in step with the slowed-down picture. A phone motor is only on or off, so this is a simple stand-in for real vibration. The buzzing has not been tried on a real phone.

## The pictures

The robot fingertip is modeled in `cad/fingertip.py` with build123d. That program also writes `public/touchcode-finger.glb`, the 3D model that visitors can turn and download, and `cad/render.mjs` makes the flat picture `src/finger.webp`. The page draws the 3D model with its own WebGL code (`src/sections/finger3d.ts`). It is our own design, not a copy of a real hand. The materials are painted from the same formulas the neurons feel (`src/material.ts`). Only the front edge is what the finger feels. The colors and everything behind the edge are decoration. The finger rides up and down on that edge. It also leans the way it travels, bends at its joint and squashes its rubber tip, and corduroy, denim, knit and paper sink under it. All of that is only drawn: the neurons do not feel it.

## The video

`npm run video` films the real site and makes the demo video. The narrator is an AI voice, Kokoro, that runs on your own computer. Setup steps and licenses are in [video/README.md](video/README.md).

## Limits

- Textures and neurons are simplified models. The material names say what each one imitates. Nothing here was measured on real materials or people.
- The correction assumes the finger's speed is known exactly.
- The live demo gives the AI only spikes from when the finger moves at speeds the AI practiced on, and makes no new guess after too little of that. A still finger puts every spike in one place, which used to give confident wrong answers. Uneven hand movement can still fool it sometimes.
- All neurons feel one point on the surface, so the model has no spatial pattern across the skin.
- Model SA1 neurons do not fire more for coarse textures, as real ones are reported to. Only their rhythm changes.
- The AI has learned from simulated touch only. It has not been checked on any real sensor.
- In the experiment, training used a single force and a single speed, which makes spike count look especially fragile.

One neuron setting changed during development: the SA1 filter was widened to make SA1 more sensitive to coarse texture, before any accuracy was measured. Nothing was changed afterward.

## Credits

Ideas and prior work: [Weber et al., PNAS 2013](https://pmc.ncbi.nlm.nih.gov/articles/PMC3800989), [Mackevicius et al., J Neurosci 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC3752122), [Oddo et al., eLife 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4798967/), [George et al., Science Robotics 2019](https://doi.org/10.1126/scirobotics.aax2352).

Built with Claude Code, Vite, TypeScript, Vitest, Playwright and axe-core. The finger was made with build123d and three.js, which the page itself does not load. Fonts: Familjen Grotesk and Atkinson Hyperlegible Next, through Fontsource. The simulation, neural network and charts use no outside libraries.

MIT license. See [LICENSE](LICENSE).
