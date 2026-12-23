// Reads touch recordings made outside the page: a CSV file with the columns time_s,force.
import { DT } from './sim/neurons.ts';
import { makeRng } from './sim/random.ts';
import { TRAIN_SPEED } from './sim/readouts.ts';
import { feel, press, WARM_UP, WINDOW, type Train } from './sim/scan.ts';
import { height, makeTexture } from './sim/textures.ts';

export type Recording = { time: number[]; force: number[]; rate: number }; // seconds, any unit, readings per second

const NEED = WARM_UP + WINDOW;
const MIN_RATE = 100; // readings per second, chosen by us
const MAX_GAP = 0.02; // seconds, chosen by us

/** Throws an Error whose message tells the person how to fix the file. */
export function parseRecording(text: string): Recording {
  const time: number[] = [], force: number[] = [];
  text.replace(/^\uFEFF/, '').split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const cells = line.split(',').map((c) => (c.trim() === '' ? NaN : Number(c)));
    if (!time.length && cells.every(Number.isNaN)) return; // column names
    if (cells.length !== 2 || !cells.every(Number.isFinite)) throw new Error(`Line ${i + 1} needs two numbers, the time in seconds and the force, with a comma between them.`);
    if (time.length && cells[0] <= time.at(-1)!) throw new Error(`Line ${i + 1} goes back in time. Each time must be later than the one before.`);
    time.push(cells[0]); force.push(cells[1]);
  });
  const length = time.length < 2 ? 0 : time.at(-1)! - time[0], rate = (time.length - 1) / length;
  if (length < NEED) throw new Error(`This recording is ${length.toFixed(2)} seconds long. The AI needs at least ${NEED} seconds.`);
  if (rate < MIN_RATE) throw new Error(`This file has ${rate.toFixed(1)} readings per second and the AI needs at least ${MIN_RATE}. Check that the time is in seconds, not milliseconds.`);
  return { time, force, rate };
}

/** Spikes from the middle of a recording. Bumps are scaled to standard roughness, because sensor units differ. */
export function feelRecording({ time, force }: Recording, speed: number): Train[] {
  const start = (time[0] + time.at(-1)! - NEED) / 2, steps = Math.round(NEED / DT);
  let k = 0;
  const raw = Array.from({ length: steps }, (_, i) => {
    const t = start + i * DT;
    while (k < time.length - 2 && time[k + 1] < t) k++;
    if (time[k + 1] - time[k] > MAX_GAP) throw new Error(`Readings are missing after ${time[k].toFixed(2)} seconds, in the middle part that the AI reads. Please record again.`);
    return force[k] + ((force[k + 1] - force[k]) * (t - time[k])) / (time[k + 1] - time[k]);
  });
  // Remove the average and any steady drift, which are pressing rather than texture.
  const middle = (steps - 1) / 2, mean = raw.reduce((a, v) => a + v, 0) / steps;
  const drift = raw.reduce((a, v, i) => a + (v - mean) * (i - middle), 0) / ((steps * (steps * steps - 1)) / 12);
  const bumps = raw.map((v, i) => v - mean - drift * (i - middle));
  const rms = Math.sqrt(bumps.reduce((a, v) => a + v * v, 0) / steps);
  if (rms <= 1e-6 * Math.max(1e-6, ...raw.map(Math.abs))) throw new Error('The force never changes, so there is no texture to feel. Record while the finger is sliding.');
  let i = 0;
  return feel(() => press(1, bumps[i++] / rms, 0.5), speed, makeRng(1));
}

/** The closest together ridges can be (mm) for this many readings per second to show them. */
export const finest = (rate: number, speed: number) => (2 * speed) / rate;

/** One simulated second of a finger on a weave, as a sensor taking 1,000 readings a second would save it. */
export function sampleCsv(kind = 2, seed = 95_000_001, speed = TRAIN_SPEED, rate = 1000) {
  const rng = makeRng(seed), texture = makeTexture(kind, rng);
  return 'time_s,force\n' + Array.from({ length: rate + 1 }, (_, i) => `${(i / rate).toFixed(6)},${press(1, height(texture, (speed * i) / rate), rng()).toFixed(5)}`).join('\n') + '\n';
}
