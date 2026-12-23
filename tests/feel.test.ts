import { expect, test } from 'vitest';
import { buzz } from '../src/feel.ts';
import { makeRng } from '../src/sim/random.ts';
import { makeTexture, TEXTURES } from '../src/sim/textures.ts';

test('the phone buzzes once for each ridge the finger crosses, faster when it moves faster', () => {
  const ridges = [{ freq: 0.5, amp: 1.4, phase: 0 }]; // 2 mm apart, starting on a peak
  const buzzes = (speed: number) => buzz(ridges, 0.5, speed, 1, 2000).filter((ms, i) => i % 2 === 0 && ms > 0).length;
  expect(buzzes(0.01)).toBe(10); // 20 mm
  expect(buzzes(0.02)).toBe(20);
  expect(buzzes(-0.01)).toBe(10); // moving left
});

test('a buzz pattern fills its time, and paper hardly buzzes', () => {
  TEXTURES.forEach((t, kind) => {
    const pattern = buzz(makeTexture(kind, makeRng(kind)), 3, 0.01, 1, 3000);
    if (t.id === 'paper') return expect(pattern.reduce((a, ms, i) => a + (i % 2 ? 0 : ms), 0)).toBeLessThan(150);
    expect(pattern.reduce((a, b) => a + b)).toBe(3000);
    expect(pattern.length).toBeGreaterThan(4);
    expect(pattern.reduce((a, ms, i) => a + (i % 2 ? 0 : ms), 0)).toBeLessThan(2000); // never one long buzz
  });
});
