# Twelve questions a judge might ask

1. **What does it do?** A simulated finger slides over a simulated surface, model neurons turn the shaking into spikes, and an AI names the surface from the spikes. (`src/main.ts`)
2. **Is the data real?** No. The surfaces and neurons are formulas, not measurements. Names like corduroy and brick say what each formula imitates. The results are real outputs of that simulation. (`src/sim/textures.ts`)
3. **How does a surface become a vibration?** Finger speed times ridges per millimeter gives shakes per second. Two ridges per mm at 80 mm/s is 160 shakes per second. (`src/sim/scan.ts`)
4. **What are SA1, RA and PC?** Three kinds of touch neuron. In our model SA1 responds to slow pressing, RA to flutter and PC to fast vibration. (`src/sim/neurons.ts`)
5. **How does a model neuron fire?** It charges up as the skin pushes, leaks a little all the time, and fires when it is full. This is called leaky integrate-and-fire. (`src/sim/neurons.ts`)
6. **What does speed correction do?** It measures the rhythm per millimeter instead of per second. The ridges stay the same distance apart however fast the finger goes. (`src/sim/readouts.ts`)
7. **How does the AI learn?** It guesses, compares with the right name, and nudges its weights to be less wrong. This is called backpropagation, and we wrote it without a library. (`src/nn/network.ts`)
8. **Was it a fair test?** Every test surface was new, all three readings got the same spikes and the same network size, and everything was repeated five times. Neuron settings were fixed before measuring accuracy. (`src/trial.ts`)
9. **Why isn't the correction perfect?** Two likely reasons: a new speed changes which neurons respond, and a faster finger covers more surface in the same half second. We have not tested which matters more. (`README.md`)
10. **What is new compared with Oddo 2016?** They sent spikes from an artificial fingertip to an amputee's nerve, always sliding at 10 mm/s. We ask what happens to the code when the speed changes. We did not stimulate any nerves. (`src/sections/nerve.ts`)
11. **Why are there two AIs?** The experiment's AI practiced at one speed, so we could test it on speeds it had never met. The page's AI practiced on 12,000 touches at many speeds, so it works better but cannot answer that question. (`src/train.ts`)
12. **Does it work with a real bionic hand?** Not yet known. Our recorder reads touch from a PSYONIC Ability Hand, but we only tested it with a fake hand in software. The AI has learned from simulated touch only. (`public/ability_hand_recorder.py`)
