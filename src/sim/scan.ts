import { DT, makeFinger, step } from './neurons.ts';
import { makeRng } from './random.ts';
import type { Rng } from './random.ts';
import { height, type Texture } from './textures.ts';

export const WINDOW = 0.5; // seconds of touch the AI gets for one guess
export const WARM_UP = 0.1; // seconds discarded while the filters settle
const SKIN_NOISE = 0.05;

/** One neuron's spikes: when each happened (s) and how far the finger had moved by then (mm). */
export type Train = { t: number[]; x: number[] };

/** Skin movement for height h at force F: F * h, plus the steady push of the finger. */
export const press = (force: number, h: number, noise: number) => force * (1 + h) + SKIN_NOISE * (noise - 0.5);

export function scan(texture: Texture, speed: number, force: number, seed: number): Train[] {
  const rng = makeRng(seed);
  return feel((t) => press(force, height(texture, speed * t), rng()), speed, rng);
}

/** Half a second of spikes from any skin movement. `skinAt` is asked for times from -WARM_UP to WINDOW, in order. */
export function feel(skinAt: (t: number) => number, speed: number, rng: Rng): Train[] {
  const finger = makeFinger();
  const trains: Train[] = finger.map(() => ({ t: [], x: [] }));
  const warm = Math.round(WARM_UP / DT), steps = Math.round(WINDOW / DT);
  for (let i = -warm; i < steps; i++) {
    const t = i * DT;
    const skin = skinAt(t);
    for (let n = 0; n < finger.length; n++) {
      if (step(finger[n], skin, rng) && i >= 0) { trains[n].t.push(t); trains[n].x.push(speed * t); }
    }
  }
  return trains;
}
