// Rules that must hold for any recording, tried on many seeded random files.
import { expect, test } from 'vitest';
import model from '../src/model.json' with { type: 'json' };
import { predict } from '../src/nn/network.ts';
import { feelRecording, finest, parseRecording, sampleCsv } from '../src/recording.ts';
import { between, makeRng } from '../src/sim/random.ts';
import { features } from '../src/sim/readouts.ts';
import { TEXTURES } from '../src/sim/textures.ts';

/** A random valid recording: uneven steps of 0.5 to 5 ms, any offset, size and sign. */
function randomRecording(seed: number) {
  const rng = makeRng(seed), size = 10 ** between(rng, -3, 3);
  let t = between(rng, -5, 1000);
  const time: number[] = [], force: number[] = [];
  for (const end = t + between(rng, 0.7, 2); t < end; t += between(rng, 0.0005, 0.005)) { time.push(t); force.push(between(rng, -size, size)); }
  return { time, force };
}
const toCsv = ({ time, force }: { time: number[]; force: number[] }, end = '\n') => time.map((t, i) => `${t},${force[i]}`).join(end);

test('what is written to a file is what is read back, for 100 random files', () => {
  for (let seed = 0; seed < 100; seed++) {
    const made = randomRecording(seed), csv = toCsv(made, seed % 2 ? '\r\n' : '\n');
    const read = parseRecording(seed % 3 ? csv : `\uFEFFtime_s,force\n${csv}\n\n`);
    expect({ time: read.time, force: read.force }).toEqual(made);
  }
});

test('one damaged line is always refused, and the message names it', () => {
  const damage = ['', ',', '1', '1,2,3', 'a,1', '1,', 'NaN,1', '1,Infinity', '-999999,0'];
  for (let seed = 0; seed < 90; seed++) {
    const lines = toCsv(randomRecording(seed)).split('\n'), at = 1 + Math.floor(makeRng(seed)() * (lines.length - 1));
    const bad = damage[seed % damage.length];
    if (!bad) continue; // a blank line is allowed
    lines[at] = bad;
    expect(() => parseRecording(lines.join('\n')), bad).toThrow(`Line ${at + 1} `);
  }
});

test('files that cannot work say why', () => {
  const file = (n: number, step: number, value = (i: number) => i % 7) => Array.from({ length: n }, (_, i) => `${(i * step).toFixed(5)},${value(i)}`).join('\n');
  expect(() => parseRecording('')).toThrow('at least 0.6 seconds');
  expect(() => parseRecording(file(100, 0.001))).toThrow('0.10 seconds long');
  expect(() => parseRecording(file(1000, 1))).toThrow('not milliseconds');
  const gap = (from: number) => file(1000, 0.001).split('\n').filter((_, i) => i <= from || i > from + 30).join('\n');
  expect(() => feelRecording(parseRecording(gap(500)), 80)).toThrow('missing after 0.50');
  expect(() => feelRecording(parseRecording(gap(20)), 80)).not.toThrow(); // outside the part the AI reads
  expect(() => feelRecording(parseRecording(file(1000, 0.001, () => 5)), 80)).toThrow('never changes');
});

test('the sensor unit, offset and steady drift do not change the spikes', () => {
  for (let seed = 0; seed < 5; seed++) {
    const { time, force, rate } = parseRecording(sampleCsv(seed, seed));
    const rng = makeRng(seed), size = 10 ** between(rng, -2, 3), offset = between(rng, -50, 50) * size, drift = between(rng, -5, 5) * size;
    const other = force.map((f, i) => f * size + offset + drift * time[i]);
    const count = (f: number[]) => feelRecording({ time, force: f, rate }, 80).reduce((a, train) => a + train.t.length, 0);
    expect(count(force)).toBeGreaterThan(50);
    // Rounding can move a spike by one step, so allow a tiny difference in the total.
    expect(Math.abs(count(other) - count(force))).toBeLessThanOrEqual(2);
  }
});

test('the AI names textures from recorded files, fast and slow sensors alike', () => {
  let right = 0, total = 0;
  for (const [rate, speed] of [[1000, 80], [500, 40]]) {
    for (let kind = 0; kind < TEXTURES.length - 1; kind++) { // not "nearly smooth": scaling hides how deep the bumps are
      for (let seed = 0; seed < 3; seed++) {
        const p = predict(model, features(feelRecording(parseRecording(sampleCsv(kind, 95_000_100 + seed, speed, rate)), speed), 'corrected'));
        total++;
        if (p.indexOf(Math.max(...p)) === kind) right++;
      }
    }
  }
  expect(right / total).toBeGreaterThan(0.8);
}, 30_000);

test('finest detail: 500 readings a second at 100 mm/s can show ridges 0.4 mm apart', () => expect(finest(500, 100)).toBeCloseTo(0.4));
