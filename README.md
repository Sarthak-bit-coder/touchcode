# TouchCode

A simulated bionic fingertip turns texture into nerve-style spikes, and a small neural network learns to read them. The question: does that code still work when the hand moves at a different speed?

## Run it

```
npm install
npm run dev
```

`npm test` runs the unit tests. `npm run experiment` repeats the experiment and gives the same numbers every time. `npm run test:browser` checks the page in Microsoft Edge, and `npm run screenshots` remakes the pictures in `docs/screenshots/` after a build.

## Results

Percent correct on unseen simulated surfaces, mean ± standard deviation over 5 seeds. Chance is 12.5%. Every network trained only at 80 mm/s and force 1.

| Speed (mm/s) | 40 | 60 | 80 | 100 | 120 | 160 |
|---|---|---|---|---|---|---|
| count | 37.9 ± 0.7 | 48.9 ± 2.7 | 99.8 ± 0.3 | 57.2 ± 7.4 | 42.3 ± 2.1 | 28.3 ± 1.6 |
| timing | 26.6 ± 5.9 | 35.0 ± 0.9 | 99.6 ± 0.2 | 34.6 ± 0.7 | 21.9 ± 0.7 | 15.4 ± 2.1 |
| corrected | 78.4 ± 3.7 | 80.0 ± 5.1 | 99.6 ± 0.2 | 92.9 ± 1.4 | 75.8 ± 2.5 | 60.7 ± 4.5 |

| Force | 0.5 | 0.75 | 1 | 1.25 | 1.5 |
|---|---|---|---|---|---|
| count | 12.5 ± 0.0 | 12.5 ± 0.0 | 99.8 ± 0.3 | 15.3 ± 4.2 | 14.4 ± 2.7 |
| timing | 60.8 ± 3.1 | 93.0 ± 1.7 | 99.7 ± 0.7 | 89.0 ± 1.4 | 90.8 ± 3.0 |
| corrected | 60.8 ± 3.1 | 93.0 ± 1.7 | 99.7 ± 0.7 | 89.0 ± 1.4 | 90.8 ± 3.0 |

- **count**: how many spikes each neuron fired
- **timing**: the rhythm of the spikes, in cycles per second
- **corrected**: the same rhythm, in cycles per millimeter of finger movement

Correcting for speed helps at every untrained speed, but does not fully solve the problem. There are two likely reasons, and we have not tested which matters more. The neurons' own filters stay fixed in cycles per second, so a new speed changes which neurons respond. And in the same half second a faster finger covers more surface, which makes the peaks in the pattern narrower. Timing and corrected score the same in the force test because they are the same measurement at 80 mm/s.

## Limits

- Textures and neurons are simplified models. Nothing here was measured on real materials or people.
- The correction assumes the finger's speed is known exactly.
- All neurons feel one point on the surface, so the model has no spatial pattern across the skin.
- Model SA1 neurons do not fire more for coarse textures, as real ones are reported to. Only their rhythm changes.
- Training used a single force and a single speed, which makes spike count look especially fragile.

One neuron setting changed during development: the SA1 filter was widened to make SA1 more sensitive to coarse texture, before any accuracy was measured. Nothing was changed afterward.

## Credits

Ideas and prior work: [Weber et al., PNAS 2013](https://pmc.ncbi.nlm.nih.gov/articles/PMC3800989), [Mackevicius et al., J Neurosci 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC3752122), [Oddo et al., eLife 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4798967/), [George et al., Science Robotics 2019](https://doi.org/10.1126/scirobotics.aax2352).

Built with Claude Code, Vite, TypeScript, Vitest, Playwright and axe-core. Fonts: Familjen Grotesk and Atkinson Hyperlegible Next, through Fontsource. The simulation, neural network and charts use no outside libraries.
