// npm run train: trains the AI that the page uses, on many speeds and forces.
// The experiment in experiment.ts is separate and still trains at one speed only.
// Adds its scores to public/results.json and writes the files people can download.
import { readFileSync, writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { predict, train, type Network } from './nn/network.ts';
import { between, makeRng } from './sim/random.ts';
import { sampleCsv } from './recording.ts';
import { EDGES, features, TRAIN_SPEED } from './sim/readouts.ts';
import { DT, PER_TYPE, TYPES } from './sim/neurons.ts';
import { scan, WINDOW } from './sim/scan.ts';
import { makeTexture, TEXTURES } from './sim/textures.ts';

const TRAIN = 12_000, TEST = 400; // touches: in all, and at each test setting
const SPEED = [30, 200] as const, FORCE = [0.5, 1.5] as const; // every training touch gets a random one of each
const TESTS = [[40, 1], [60, 1], [80, 1], [100, 1], [120, 1], [160, 1], [200, 1], [80, 0.5], [80, 1.5]]; // [speed, force]
const THREADS = 8;

type Touch = { id: number; speed: number; force: number };
type Sample = { label: number; x: number[] };

if (!isMainThread) {
  parentPort!.postMessage((workerData as Touch[]).map(({ id, speed, force }): Sample => {
    const label = id % TEXTURES.length;
    return { label, x: [...features(scan(makeTexture(label, makeRng(id)), speed, force, id + 500_000), 'corrected')] };
  }));
} else {
  // Surfaces come from seeds used nowhere else, so the test surfaces are new to both networks.
  const training = Array.from({ length: TRAIN }, (_, i): Touch => {
    const id = 200_000_000 + i, rng = makeRng(id + 900_000);
    return { id, speed: between(rng, ...SPEED), force: between(rng, ...FORCE) };
  });
  const testing = TESTS.flatMap(([speed, force], k) => Array.from({ length: TEST }, (_, i): Touch => ({ id: 300_000_000 + k * TEST + i, speed, force })));
  const all = [...training, ...testing], size = Math.ceil(all.length / THREADS);
  const samples = (await Promise.all(Array.from({ length: THREADS }, (_, k) => new Promise<Sample[]>((done, fail) => {
    new Worker(new URL(import.meta.url), { workerData: all.slice(k * size, (k + 1) * size) }).on('message', done).on('error', fail);
  })))).flat();

  const learn = samples.slice(0, TRAIN);
  const after = train(learn.map((s) => s.x), learn.map((s) => s.label), TEXTURES.length, makeRng(1));
  const before: Network = JSON.parse(readFileSync('src/model-one-speed.json', 'utf8'));
  const score = (net: Network, k: number) => {
    const group = samples.slice(TRAIN + k * TEST, TRAIN + (k + 1) * TEST);
    return group.filter(({ x, label }) => { const p = predict(net, x); return p.indexOf(Math.max(...p)) === label; }).length / TEST;
  };
  const tests = TESTS.map(([speed, force], k) => ({ speed, force, before: score(before, k), after: score(after, k) }));
  console.table(tests);
  const results = JSON.parse(readFileSync('public/results.json', 'utf8'));
  results.moreTraining = { trainTouches: TRAIN, testTouches: TEST, speedRange: SPEED, forceRange: FORCE, tests };
  writeFileSync('public/results.json', JSON.stringify(results));
  const round = (_: string, v: unknown) => (typeof v === 'number' ? +v.toFixed(4) : v);
  writeFileSync('src/model.json', JSON.stringify(after, round));

  // Downloads.
  writeFileSync('public/touchcode-ai.json', JSON.stringify({
    about: 'The TouchCode AI. It learned from simulated touch only. It was never tested on a real hand or on people, and it is not for medical use.',
    answers: TEXTURES.map((t) => t.name),
    trainedOn: { touches: TRAIN, speedMmPerS: SPEED, force: FORCE },
    input: {
      spikes: `${WINDOW} seconds of spikes from ${TYPES.length * PER_TYPE} model neurons: ${TYPES.map((t) => `${PER_TYPE} ${t}`).join(', ')}. The simulation step is ${DT} seconds.`,
      position: 'Place each spike by finger position in mm: its time in seconds x finger speed in mm/s.',
      rhythm: 'For each neuron with n > 1 spikes at positions x, and each frequency f in cycles per mm: (|sum of exp(2 pi i f x)|^2 - n) / (n (n - 1)). Use 0 if n < 2. Average over the 8 neurons of a type.',
      bins: 'Average the rhythm over each bin, from one edge up to but not including the next, in steps of 0.0125 cycles per mm. Replace negatives with 0, then take the square root.',
      binEdgesCyclesPerMm: EDGES.map((e) => +(e * 0.0125).toFixed(4)),
      order: `${TYPES.join(' bins, then ')} bins: ${after.mean.length} numbers in all.`,
    },
    howToRun: 'z = (input - mean) / sd, limited to -5..5. hidden = tanh(w1 z). scores = w2 hidden. Softmax gives a probability for each answer. The last number in each row of w1 and w2 is added on its own (the bias).',
    network: after,
  }, round, 1));
  writeFileSync('public/sample-touch.csv', sampleCsv());
  writeFileSync('public/sample-spikes.csv', 'simulated_texture,neuron,time_s,position_mm\n' + TEXTURES.flatMap(({ id }, kind) =>
    scan(makeTexture(kind, makeRng(95_000_000 + kind)), TRAIN_SPEED, 1, 95_500_000 + kind).flatMap((train, n) =>
      train.t.map((t, i) => `${id},${TYPES[Math.floor(n / PER_TYPE)]}-${(n % PER_TYPE) + 1},${t.toFixed(5)},${train.x[i].toFixed(3)}`))).join('\n') + '\n');
}
