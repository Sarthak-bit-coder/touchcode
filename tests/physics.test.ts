// Checks the surfaces and vibrations against physics worked out on paper,
// over many random cases (all seeded, so a failure repeats).
import { expect, test } from 'vitest';
import { DT, filterStep, makeNeuron, step, type NeuronType } from '../src/sim/neurons.ts';
import { between, makeRng } from '../src/sim/random.ts';
import { spectrum, STEP } from '../src/sim/readouts.ts';
import { press, scan } from '../src/sim/scan.ts';
import { height, makeTexture, TEXTURES } from '../src/sim/textures.ts';

const TAU = 2 * Math.PI;

/** Size of one frequency in a signal sampled every DT. */
function strength(signal: number[], hz: number) {
  let re = 0, im = 0;
  signal.forEach((s, i) => { re += s * Math.cos(TAU * hz * i * DT); im += s * Math.sin(TAU * hz * i * DT); });
  return (2 * Math.hypot(re, im)) / signal.length;
}

test('vibration (Hz) = surface detail (cycles/mm) x speed (mm/s), for 50 random pairs', () => {
  const rng = makeRng(11);
  for (let i = 0; i < 50; i++) {
    const freq = between(rng, 0.3, 4.5), v = between(rng, 20, 200), phase = rng() * TAU;
    const skin = Array.from({ length: 1 / DT }, (_, k) => height([{ freq, amp: 1, phase }], v * k * DT));
    expect(strength(skin, freq * v)).toBeCloseTo(1, 1); // all of the wave is at the predicted frequency
    expect(strength(skin, freq * v + 7.5)).toBeLessThan(0.15); // and almost none beside it
  }
});

test('surfaces have the roughness they claim: RMS 0.8 to 1.2, or 12% of that when nearly smooth', () => {
  TEXTURES.forEach((t, kind) => {
    for (let seed = 0; seed < 10; seed++) {
      const texture = makeTexture(kind, makeRng(seed));
      let sum = 0;
      for (let i = 0; i < 40000; i++) sum += height(texture, i * 0.05) ** 2;
      const rms = Math.sqrt(sum / 40000) / (t.id === 'smooth' ? 0.12 : 1);
      expect(rms).toBeGreaterThan(0.76);
      expect(rms).toBeLessThan(1.24);
    }
  });
}, 30_000); // 80 surfaces of 40,000 points: slow on a busy computer

test('pressing twice as hard moves the skin twice as far', () => {
  const rng = makeRng(12);
  for (let i = 0; i < 50; i++) {
    const h = between(rng, -2, 2), f = between(rng, 0.5, 1.5);
    expect(press(2 * f, h, 0.5)).toBeCloseTo(2 * press(f, h, 0.5), 10);
  }
});

test('neuron filters follow the textbook curves', () => {
  const low = (f: number, c: number) => 1 / Math.sqrt(1 + (f / c) ** 2), high = (f: number, c: number) => (f / c) * low(f, c);
  const theory: Record<NeuronType, (f: number) => number> = {
    SA1: (f) => low(f, 45) ** 2, RA: (f) => high(f, 15) * low(f, 60), PC: (f) => high(f, 150) ** 2 * low(f, 400),
  };
  const measured = (type: NeuronType, hz: number) => {
    const n = makeNeuron(type);
    const out = Array.from({ length: 1 / DT }, (_, i) => filterStep(n, Math.sin(TAU * hz * i * DT)));
    return strength(out.slice(out.length / 2), hz);
  };
  // Compared relative to 30 Hz, well below the 2000 Hz limit where digital filters drift from theory.
  for (const type of ['SA1', 'RA', 'PC'] as const) {
    for (const hz of [10, 20, 60, 100, 200]) {
      const ratio = measured(type, hz) / measured(type, 30) / (theory[type](hz) / theory[type](30));
      expect(Math.abs(ratio - 1), `${type} at ${hz} Hz`).toBeLessThan(0.15);
    }
  }
});

test('firing rate matches the leaky integrate-and-fire formula', () => {
  for (const push of [1.2, 1.5, 2, 3]) {
    const n = makeNeuron('SA1');
    let spikes = 0;
    for (let i = 0; i < 3 / DT; i++) if (step(n, push, () => 0.5) && i >= 1 / DT) spikes++; // 0.5 = no noise
    const drive = 1.4 * push, leak = 0.008, rest = 0.002;
    const formula = 1 / (rest + leak * Math.log(drive / (drive - 1)));
    expect(Math.abs(spikes / 2 / formula - 1), `push ${push}`).toBeLessThan(0.06);
  }
});

test('speed correction lines up one grating at five speeds; raw timing does not', () => {
  const grating = [{ freq: 2, amp: 1.4, phase: 0 }];
  const peak = (s: Float64Array) => s.indexOf(Math.max(...s)) + 1;
  for (const v of [60, 80, 100, 120, 160]) {
    const pc = scan(grating, v, 1, 5)[16];
    expect(peak(spectrum(pc.x, STEP)) * STEP, `${v} mm/s`).toBeCloseTo(2, 1);
    expect(Math.abs(peak(spectrum(pc.t, 1, 400)) - 2 * v), `${v} mm/s`).toBeLessThanOrEqual(2);
  }
});
