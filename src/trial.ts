// One full run of the experiment for one seed. Used by `npm run experiment` and by "Run it yourself".
import { predict, train, type Network } from './nn/network.ts';
import { features, READOUTS, TRAIN_SPEED, type Readout } from './sim/readouts.ts';
import { makeRng } from './sim/random.ts';
import { scan } from './sim/scan.ts';
import { makeTexture, TEXTURES } from './sim/textures.ts';

export type ByReadout<T> = Record<Readout, T>;
export const perReadout = <T>(f: (r: Readout) => T) => Object.fromEntries(READOUTS.map((r) => [r, f(r)])) as ByReadout<T>;

export type Plan = { seed: number; speeds: number[]; forces: number[]; trainPerTexture: number; testPerTexture: number };
/** confusion[condition][true texture][guess] = number of samples */
export type SeedResult = { nets: ByReadout<Network>; speed: ByReadout<number[][][]>; force: ByReadout<number[][][]> };

export const accuracy = (c: number[][]) => c.reduce((a, row, i) => a + row[i], 0) / c.flat().reduce((a, b) => a + b, 0);

export function runSeed(plan: Plan, onProgress: (done: number) => void = () => {}): SeedResult {
  const { seed, speeds, forces, trainPerTexture, testPerTexture } = plan;
  const total = TEXTURES.length * (trainPerTexture + testPerTexture * (speeds.length + forces.length));
  // Every sample is a brand new surface with its own seed, so no test surface was ever trained on.
  const first = seed * 1_000_000;
  let next = first;
  const collect = (perTexture: number, speed: number, force: number) =>
    TEXTURES.flatMap((_, label) => Array.from({ length: perTexture }, () => {
      const id = next++;
      const trains = scan(makeTexture(label, makeRng(id)), speed, force, id + 500_000);
      onProgress((next - first) / total);
      return { label, x: perReadout((r) => features(trains, r)) };
    }));

  const data = collect(trainPerTexture, TRAIN_SPEED, 1);
  const nets = perReadout((r) => train(data.map((d) => d.x[r]), data.map((d) => d.label), TEXTURES.length, makeRng(seed)));

  const test = (speed: number, force: number) => {
    const samples = collect(testPerTexture, speed, force);
    return perReadout((r) => {
      const confusion = TEXTURES.map(() => TEXTURES.map(() => 0));
      for (const s of samples) {
        const p = predict(nets[r], s.x[r]);
        confusion[s.label][p.indexOf(Math.max(...p))]++;
      }
      return confusion;
    });
  };
  const speed = speeds.map((v) => test(v, 1)), force = forces.map((f) => test(TRAIN_SPEED, f));
  return { nets, speed: perReadout((r) => speed.map((c) => c[r])), force: perReadout((r) => force.map((c) => c[r])) };
}
