// npm run experiment: trains at one speed, tests at others, writes public/results.json.
// Each seed gets its own thread, its own texture samples and its own starting weights.
import { writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { predict, train, type Network } from './nn/network.ts';
import { features, READOUTS, TRAIN_SPEED, type Readout } from './sim/readouts.ts';
import { makeRng } from './sim/random.ts';
import { scan } from './sim/scan.ts';
import { makeTexture, TEXTURES } from './sim/textures.ts';

const SEEDS = [1, 2, 3, 4, 5];
const SPEEDS = [40, 60, 80, 100, 120, 160]; // mm/s, at force 1
const FORCES = [0.5, 0.75, 1, 1.25, 1.5]; // at the training speed
const TRAIN_PER_TEXTURE = 60, TEST_PER_TEXTURE = 25;

type ByReadout<T> = Record<Readout, T>;
type SeedResult = { nets: ByReadout<Network>; speed: ByReadout<number[][][]>; force: ByReadout<number[][][]> };
const perReadout = <T>(f: (r: Readout) => T) => Object.fromEntries(READOUTS.map((r) => [r, f(r)])) as ByReadout<T>;

function runSeed(seed: number): SeedResult {
  // Every sample is a brand new surface with its own seed, so no test surface was ever trained on.
  let next = seed * 1_000_000;
  const collect = (perTexture: number, speed: number, force: number) =>
    TEXTURES.flatMap((_, label) => Array.from({ length: perTexture }, () => {
      const id = next++;
      const trains = scan(makeTexture(label, makeRng(id)), speed, force, id + 500_000);
      return { label, x: perReadout((r) => features(trains, r)) };
    }));

  const data = collect(TRAIN_PER_TEXTURE, TRAIN_SPEED, 1);
  const nets = perReadout((r) => train(data.map((d) => d.x[r]), data.map((d) => d.label), TEXTURES.length, makeRng(seed)));

  /** confusion[true texture][guess] = number of samples */
  const test = (speed: number, force: number) => {
    const samples = collect(TEST_PER_TEXTURE, speed, force);
    return perReadout((r) => {
      const confusion = TEXTURES.map(() => TEXTURES.map(() => 0));
      for (const s of samples) {
        const p = predict(nets[r], s.x[r]);
        confusion[s.label][p.indexOf(Math.max(...p))]++;
      }
      return confusion;
    });
  };
  const speed = SPEEDS.map((v) => test(v, 1)), force = FORCES.map((f) => test(TRAIN_SPEED, f));
  return { nets, speed: perReadout((r) => speed.map((c) => c[r])), force: perReadout((r) => force.map((c) => c[r])) };
}

if (!isMainThread) {
  parentPort!.postMessage(runSeed(workerData));
} else {
  const runs = await Promise.all(SEEDS.map((seed) => new Promise<SeedResult>((done, fail) => {
    new Worker(new URL(import.meta.url), { workerData: seed }).on('message', done).on('error', fail);
  })));

  const accuracy = (c: number[][]) => c.reduce((a, row, i) => a + row[i], 0) / c.flat().reduce((a, b) => a + b, 0);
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
  // The live demo uses the speed-corrected network from the first seed, exactly as tested.
  writeFileSync('src/model.json', JSON.stringify(runs[0].nets.corrected, (_, v) => (typeof v === 'number' ? +v.toFixed(4) : v)));

  const show = (title: string, xs: number[], table: ByReadout<{ mean: number; sd: number }[]>) =>
    console.table(Object.fromEntries(READOUTS.map((r) => [`${title}: ${r}`, Object.fromEntries(
      xs.map((x, i) => [`x${x}`.slice(1) + ' ', `${(100 * table[r][i].mean).toFixed(1)} ± ${(100 * table[r][i].sd).toFixed(1)}`]))])));
  show('mm/s', SPEEDS, results.speed);
  show('force', FORCES, results.force);
}
