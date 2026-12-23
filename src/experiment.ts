// npm run experiment: trains at one speed, tests at others, writes public/results.json.
// Each seed gets its own thread, its own texture samples and its own starting weights.
import { writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { READOUTS, TRAIN_SPEED } from './sim/readouts.ts';
import { TEXTURES } from './sim/textures.ts';
import { accuracy, perReadout, runSeed, type ByReadout, type SeedResult } from './trial.ts';

const SEEDS = [1, 2, 3, 4, 5];
const SPEEDS = [40, 60, 80, 100, 120, 160]; // mm/s, at force 1
const FORCES = [0.5, 0.75, 1, 1.25, 1.5]; // at the training speed
const TRAIN_PER_TEXTURE = 60, TEST_PER_TEXTURE = 25;

if (!isMainThread) {
  parentPort!.postMessage(runSeed({
    seed: workerData, speeds: SPEEDS, forces: FORCES, trainPerTexture: TRAIN_PER_TEXTURE, testPerTexture: TEST_PER_TEXTURE,
  }));
} else {
  const runs = await Promise.all(SEEDS.map((seed) => new Promise<SeedResult>((done, fail) => {
    new Worker(new URL(import.meta.url), { workerData: seed }).on('message', done).on('error', fail);
  })));

  const summary = (kind: 'speed' | 'force', count: number) => perReadout((r) =>
    Array.from({ length: count }, (_, i) => {
      const bySeed = runs.map((run) => accuracy(run[kind][r][i]));
      const mean = bySeed.reduce((a, b) => a + b, 0) / bySeed.length;
      const sd = Math.sqrt(bySeed.reduce((a, b) => a + (b - mean) ** 2, 0) / (bySeed.length - 1));
      const confusion = TEXTURES.map((_, t) => TEXTURES.map((_, g) => runs.reduce((a, run) => a + run[kind][r][i][t][g], 0)));
      return { mean, sd, bySeed, confusion };
    }));

  const results = {
    textures: TEXTURES.map((t) => t.name), chance: 1 / TEXTURES.length, seeds: SEEDS,
    trainSpeed: TRAIN_SPEED, trainPerTexture: TRAIN_PER_TEXTURE, testPerTexture: TEST_PER_TEXTURE,
    speeds: SPEEDS, forces: FORCES,
    speed: summary('speed', SPEEDS.length), force: summary('force', FORCES.length),
  };
  writeFileSync('public/results.json', JSON.stringify(results));
  // The first seed's speed-corrected network. `npm run train` compares the app's AI with it.
  writeFileSync('src/model-one-speed.json', JSON.stringify(runs[0].nets.corrected, (_, v) => (typeof v === 'number' ? +v.toFixed(4) : v)));

  const show = (title: string, xs: number[], table: ByReadout<{ mean: number; sd: number }[]>) =>
    console.table(Object.fromEntries(READOUTS.map((r) => [`${title}: ${r}`, Object.fromEntries(
      xs.map((x, i) => [`x${x}`.slice(1) + ' ', `${(100 * table[r][i].mean).toFixed(1)} ± ${(100 * table[r][i].sd).toFixed(1)}`]))])));
  show('mm/s', SPEEDS, results.speed);
  show('force', FORCES, results.force);
}
