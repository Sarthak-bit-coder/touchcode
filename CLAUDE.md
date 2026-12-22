# TouchCode

NeuroAI Hackathon entry. Due December 27, 2026, 8:45 PM Pacific.

## Commands
- `npm run dev`: the site
- `npm test`: unit tests
- `npm run experiment`: rewrites `public/results.json` and `src/model.json` (about 45 s)
- `npm run build`: type-check, then build to `dist/`

## Layout
- `src/sim/`: textures, neurons, scanning, readouts. Pure functions, no DOM.
- `src/nn/network.ts`: the neural network and its training
- `src/experiment.ts`: the experiment
- `src/main.ts`, `src/style.css`, `index.html`: the page

Node runs the TypeScript directly, so imports end in `.ts` and there are no enums.

## Science rules
- Every result shown on the site comes from `public/results.json`.
- Textures are always "simulated", never measurements of real materials.
- Never tune textures, neurons or training to make a readout win. Neuron settings were frozen before the first experiment. If one must change, say so in the README.
- Mark each parameter "from a source" (with the link) or "chosen by us".
- Never claim the stimulation output was tested on people or is safe.
- Read in full: Oddo 2016. Abstract only: Weber 2013, Mackevicius 2012, George 2019. Check any detail from those three against the full text before putting it on the site.

## Milestones
Done: 1 skeleton, 2 simulation, 3 experiment, 4 live demo.
Next: 5 speed problem and results, 6 remaining sections and deploy, 7 game, 8 draw a texture.
Cut in this order if short of time: draw a texture, run it yourself, hear the neurons, game.
