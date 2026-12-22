import { expect, test } from 'vitest';
import { DT, TYPES, filterStep, izhikevich, makeNeuron, type NeuronType } from '../src/sim/neurons.ts';
import { makeRng } from '../src/sim/random.ts';
import { features, spectrum, STEP } from '../src/sim/readouts.ts';
import { scan } from '../src/sim/scan.ts';
import { height, makeTexture, MAX_FREQ, TEXTURES, type Texture } from '../src/sim/textures.ts';

const sine = (freq: number): Texture => [{ freq, amp: 1.4, phase: 0 }];
const peak = (s: Float64Array) => s.indexOf(Math.max(...s)) + 1;

test('a sine texture at speed v vibrates the skin at freq x v', () => {
  let crossings = 0; // 2 cycles/mm at 80 mm/s should be 160 Hz
  for (let i = 1; i <= 1 / DT; i++) {
    if (height(sine(2), 80 * (i - 1) * DT) < 0 && height(sine(2), 80 * i * DT) >= 0) crossings++;
  }
  expect(Math.abs(crossings - 160)).toBeLessThanOrEqual(1);
});

function response(type: NeuronType, hz: number) {
  const n = makeNeuron(type);
  let top = 0;
  for (let i = 0; i < 1 / DT; i++) {
    const y = filterStep(n, Math.sin(2 * Math.PI * hz * i * DT));
    if (i > 0.5 / DT) top = Math.max(top, y);
  }
  return top;
}

test('PC prefers fast vibration, SA1 slow, RA the middle', () => {
  expect(response('PC', 250)).toBeGreaterThan(5 * response('PC', 20));
  expect(response('SA1', 5)).toBeGreaterThan(5 * response('SA1', 250));
  expect(response('RA', 30)).toBeGreaterThan(response('RA', 3));
  expect(response('RA', 30)).toBeGreaterThan(response('RA', 300));
});

test('the same seed gives the same spikes, a new seed does not', () => {
  const run = (seed: number) => scan(makeTexture(4, makeRng(seed)), 80, 1, seed);
  expect(run(3)).toEqual(run(3));
  expect(run(3)).not.toEqual(run(4));
});

test('speed correction puts one texture on the same peak at two speeds', () => {
  const pc = TYPES.indexOf('PC') * 8;
  const [slow, fast] = [60, 120].map((v) => scan(sine(2), v, 1, 1)[pc]);
  expect(peak(spectrum(slow.t, 1))).toBeCloseTo(120, -1);
  expect(peak(spectrum(fast.t, 1))).toBeCloseTo(240, -1);
  expect(peak(spectrum(slow.x, STEP)) * STEP).toBeCloseTo(2, 1);
  expect(peak(spectrum(fast.x, STEP)) * STEP).toBeCloseTo(2, 1);
});

test('timing and corrected are identical at the training speed, different elsewhere', () => {
  const at = (v: number) => scan(makeTexture(0, makeRng(1)), v, 1, 1);
  const same = features(at(80), 'timing');
  features(at(80), 'corrected').forEach((v, i) => expect(v).toBeCloseTo(same[i], 6));
  expect(features(at(120), 'timing')).not.toEqual(features(at(120), 'corrected'));
});

test('the spectrum does not reward firing more', () => {
  const rng = makeRng(5);
  const mean = (n: number) => {
    let sum = 0;
    for (let r = 0; r < 40; r++) sum += spectrum(Array.from({ length: n }, rng), 7, 40).reduce((a, b) => a + b) / 40;
    return sum / 40;
  };
  expect(Math.abs(mean(10))).toBeLessThan(0.02);
  expect(Math.abs(mean(200))).toBeLessThan(0.02);
  expect([...spectrum([], 1), ...spectrum([0.1], 1)].every((v) => v === 0)).toBe(true);
});

test('no texture is finer than the time step can follow', () => {
  TEXTURES.forEach((_, kind) => makeTexture(kind, makeRng(kind)).forEach((w) => expect(w.freq).toBeLessThanOrEqual(MAX_FREQ)));
});

test('the Izhikevich neuron is silent at rest and fires more with more input', () => {
  const count = (i: number) => izhikevich(() => i, 1000).length;
  expect(count(0)).toBe(0);
  expect(count(20)).toBeGreaterThan(count(8));
  expect(count(8)).toBeGreaterThan(0);
});
