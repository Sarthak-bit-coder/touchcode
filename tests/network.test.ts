import { expect, test } from 'vitest';
import { addGradient, HIDDEN, makeNetwork, predict, train } from '../src/nn/network.ts';
import { makeRng } from '../src/sim/random.ts';

const zeros = (rows: number, cols: number) => Array.from({ length: rows }, () => Array(cols).fill(0) as number[]);

test('backprop slopes match slopes measured by nudging each weight', () => {
  const net = makeNetwork(4, 3, makeRng(1));
  const x = [0.5, -1, 0.3, 2];
  const g1 = zeros(HIDDEN, 5), g2 = zeros(3, HIDDEN + 1);
  addGradient(net, x, 2, g1, g2);
  const loss = () => -Math.log(predict(net, x)[2]);
  for (const [w, g] of [[net.w1, g1], [net.w2, g2]]) {
    w.forEach((row, r) => row.forEach((value, c) => {
      row[c] = value + 1e-5; const up = loss();
      row[c] = value - 1e-5; const down = loss();
      row[c] = value;
      expect(g[r][c]).toBeCloseTo((up - down) / 2e-5, 6);
    }));
  }
});

test('it learns a problem no straight line can split (XOR), the same way every time', () => {
  const rng = makeRng(2);
  const xs = Array.from({ length: 200 }, () => [rng() - 0.5, rng() - 0.5]);
  const labels = xs.map(([a, b]) => (a * b > 0 ? 1 : 0));
  const net = train(xs, labels, 2, makeRng(3));
  const right = xs.filter((x, i) => (predict(net, x)[1] > 0.5 ? 1 : 0) === labels[i]).length;
  expect(right / xs.length).toBeGreaterThan(0.9);
  expect(train(xs, labels, 2, makeRng(3))).toEqual(net);
});
