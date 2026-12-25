# TouchCode: Devpost draft

Every result below comes from `public/results.json`.

## Project Title

TouchCode: can an AI read touch when the finger changes speed?

## Project Description

**Inspiration.** I am building another project with robotic hands, and I wanted to see if this idea works: can a hand tell what it is touching from vibrations alone?

**Question.** Nerves send touch as short signals called spikes. Should an AI read how many spikes arrive, or when they arrive? And does correcting the timing for finger speed keep recognition working at speeds the AI never trained on?

**Solution.** TouchCode is a simulated bionic fingertip that runs in the browser. It slides over simulated everyday materials such as corduroy, brick and sandpaper, 24 model touch neurons turn the vibration into spikes, and a small neural network names the texture from the spikes alone. Visitors can choose a material, slide the finger across it at any speed, feel the vibration as a hum or a phone buzz, hear the neurons, play against the AI, draw their own surface, retrain the AI on their own device, and test a recording from a touch sensor.

**Finding.** At 120 mm/s, a speed it never trained on, the AI was right 74.5% of the time with speed-corrected timing, 54.1% with spike counts and 24.8% with uncorrected timing. Guessing would score 12.5%. The correction is not a full fix: it falls to 65.4% at 160 mm/s.

**More practice.** The AI on the page then learned from 12,000 simulated touches at many speeds and forces. At 120 mm/s, right answers rose from 73.5% (one of the five first AIs) to 99.0%. That speed is inside the range it practiced on, so this does not replace the experiment above.

**Toward real hands.** A small Python program records touch from the PSYONIC Ability Hand, which has open-source code. It only reads the sensors. It was tested with a fake hand in software and never on a real one.

## Neuroscience and AI Connection

The neuroscience shapes the AI's input. Three neuron models, named after the SA1, RA and PC types in skin, each respond to a different range of vibration. The AI gets the same spikes in three forms: a count, a rhythm per second, and a rhythm per millimeter of finger movement. Comparing them tests which form still works when the hand moves differently.

The same kind of spikes could one day drive nerve stimulation. TouchCode only illustrates that idea. It was not tested on people, and nothing here shows it is safe.

## Methodology

- **Textures:** 8 simulated materials (corduroy, denim, knit, wood grain, brick, sandpaper, mosaic tile, paper), each a sum of waves with random variation.
- **Neurons:** 8 each of SA1, RA and PC, each a filter followed by a leaky integrate-and-fire model. These settings were chosen by us and fixed before any accuracy was measured.
- **AI:** one hidden layer of 16 units, written from scratch in TypeScript.
- **Experiment training:** 60 samples per texture, all at 80 mm/s and force 1.
- **Testing:** 25 new samples per texture at each of 6 speeds and 5 forces, repeated with 5 random seeds.
- **Checks:** unit tests compare the simulation with formulas worked out separately, such as vibration frequency = ridges per mm × speed. Running the experiment again gives identical numbers.

## Potential Impact

If the result holds with real sensors, a bionic or robot hand could recognize a surface without having to move at one fixed speed. The next steps are real sensor data, then careful lab studies with people.

I hope this helps people who use a robotic arm. The vibrations in the arm's signal could let them tell what they are feeling. If I had another month, I would try building a real version and see if it works the way the simulation says.

## Supporting Materials

- Live site: https://touchcode-nine.vercel.app
- Code: https://github.com/Sarthak-bit-coder/touchcode
- Video: https://youtu.be/DaQj7A5ALIw
- Pictures: `docs/screenshots/`

**Built with:** TypeScript, Vite, Vitest, Playwright, axe-core, build123d, three.js (for the finger picture only), Fontsource (Familjen Grotesk, Atkinson Hyperlegible Next), FFmpeg and Kokoro (for the video), the PSYONIC Ability Hand library (for the recorder), Claude Code.

**How AI tools were used:** I came up with the idea and sent it to Claude Code as a brief. Claude Code wrote the code, the tests and the drafts of the text, and I watched over it as it built the app. I chose the everyday materials and the robot fingertip, and I asked for a way to feel the vibration, support for the PSYONIC Ability Hand, and more training for the AI. I checked the data, and I sent work back when the page looked messy and when the finger's movement did not look real. The video is narrated by an AI voice (Kokoro).

**Sources:** Weber et al., PNAS 2013; Mackevicius et al., J Neurosci 2012; Oddo et al., eLife 2016; George et al., Science Robotics 2019. Links are in the README. Oddo was read in full; the other three were read as abstracts.
