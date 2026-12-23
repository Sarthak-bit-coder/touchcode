// Three ways to read the SAME spikes. Timing and corrected share all their code:
// the only difference is whether a spike is placed by its time or by its position.
import { PER_TYPE, TYPES } from './neurons.ts';
import { WINDOW, type Train } from './scan.ts';

export const TRAIN_SPEED = 80; // mm/s
export const READOUTS = ['count', 'timing', 'corrected'] as const;
export type Readout = (typeof READOUTS)[number];

export const STEP = 0.0125; // cycles per mm between spectrum samples
const LINES = 336; // so the spectrum ends at 4.2 cycles/mm, or 336 Hz at 80 mm/s
const BINS = 20;
// Bin edges are evenly spaced on a log scale from 0.1 to 4.2 cycles/mm.
export const EDGES = Array.from({ length: BINS + 1 }, (_, i) => Math.round((0.1 * 42 ** (i / BINS)) / STEP));

/**
 * How strongly spikes repeat at step, 2*step, 3*step ... (0 = no rhythm, 1 = perfect rhythm).
 * This is pairwise phase consistency: |sum|^2 with each spike's match to itself removed,
 * so firing more often does not raise the score by itself.
 */
export function spectrum(events: number[], step: number, lines = LINES): Float64Array {
  const re = new Float64Array(lines), im = new Float64Array(lines);
  const n = events.length;
  if (n < 2) return re;
  for (const e of events) {
    const c = Math.cos(2 * Math.PI * step * e), s = Math.sin(2 * Math.PI * step * e);
    let x = c, y = s;
    for (let k = 0; k < lines; k++) {
      re[k] += x; im[k] += y;
      const next = x * c - y * s; // rotate to the next frequency, cheaper than calling sin again
      y = x * s + y * c;
      x = next;
    }
  }
  for (let k = 0; k < lines; k++) re[k] = (re[k] ** 2 + im[k] ** 2 - n) / (n * (n - 1));
  return re;
}

export function features(trains: Train[], readout: Readout): number[] {
  if (readout === 'count') return trains.map((train) => train.t.length / WINDOW);
  return TYPES.flatMap((_, type) => {
    const sum = new Float64Array(LINES);
    for (const train of trains.slice(type * PER_TYPE, (type + 1) * PER_TYPE)) {
      const s = readout === 'timing' ? spectrum(train.t, STEP * TRAIN_SPEED) : spectrum(train.x, STEP);
      for (let k = 0; k < LINES; k++) sum[k] += s[k] / PER_TYPE;
    }
    return Array.from({ length: BINS }, (_, b) => {
      // Line k holds frequency (k + 1) * step. Average, so bin width does not matter.
      const bin = sum.subarray(EDGES[b] - 1, EDGES[b + 1] - 1);
      return Math.sqrt(Math.max(0, bin.reduce((a, v) => a + v, 0) / bin.length));
    });
  });
}

/** Index of the main rhythm in a spectrum: the slowest strong peak, because echoes repeat at 2x, 3x. For display only. */
export function mainPeak(curve: ArrayLike<number>, from: number) {
  const values = Array.from(curve), top = Math.max(...values.slice(from));
  let i = values.findIndex((v, k) => k >= from && v > top / 2);
  while (values[i + 1] > values[i]) i++;
  return i;
}
