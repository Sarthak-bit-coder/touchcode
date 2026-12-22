// A small neural network written from scratch: inputs -> 16 tanh units -> softmax over textures.
import type { Rng } from '../sim/random.ts';

export const HIDDEN = 16;
const EPOCHS = 80, BATCH = 16, RATE = 0.03, MOMENTUM = 0.9, DECAY = 1e-3;

/** w1, w2 are rows of weights, one row per unit; the last number in each row is its bias. */
export type Network = { w1: number[][]; w2: number[][]; mean: number[]; sd: number[] };

const matrix = (rows: number, cols: number, f: () => number) =>
  Array.from({ length: rows }, () => Array.from({ length: cols }, f));

export function makeNetwork(inputs: number, outputs: number, rng: Rng): Network {
  return {
    w1: matrix(HIDDEN, inputs + 1, () => (rng() - 0.5) * 2 / Math.sqrt(inputs)),
    w2: matrix(outputs, HIDDEN + 1, () => (rng() - 0.5) * 2 / Math.sqrt(HIDDEN)),
    mean: Array(inputs).fill(0), sd: Array(inputs).fill(1),
  };
}

/** Rescale using training data only. Clipped, so one odd input cannot swamp the rest. */
const standardize = (net: Network, x: number[]) =>
  x.map((v, i) => Math.max(-5, Math.min(5, (v - net.mean[i]) / net.sd[i])));

const dot = (row: number[], x: number[]) => {
  let sum = row[x.length]; // bias
  for (let i = 0; i < x.length; i++) sum += row[i] * x[i];
  return sum;
};

function forward(net: Network, z: number[]) {
  const hidden = net.w1.map((row) => Math.tanh(dot(row, z)));
  const scores = net.w2.map((row) => dot(row, hidden));
  const top = Math.max(...scores);
  const exp = scores.map((s) => Math.exp(s - top));
  const total = exp.reduce((a, b) => a + b, 0);
  return { hidden, probs: exp.map((e) => e / total) };
}

/** Probability of each texture. */
export const predict = (net: Network, x: number[]) => forward(net, standardize(net, x)).probs;

/** Backpropagation: add the slope of the error for one example (z already standardized) to g1 and g2. */
export function addGradient(net: Network, z: number[], label: number, g1: number[][], g2: number[][]): number {
  const { hidden, probs } = forward(net, z);
  const outError = probs.map((p, k) => p - (k === label ? 1 : 0));
  outError.forEach((e, k) => {
    for (let j = 0; j < HIDDEN; j++) g2[k][j] += e * hidden[j];
    g2[k][HIDDEN] += e;
  });
  hidden.forEach((h, j) => {
    let e = 0;
    for (let k = 0; k < outError.length; k++) e += outError[k] * net.w2[k][j];
    e *= 1 - h * h;
    for (let i = 0; i < z.length; i++) g1[j][i] += e * z[i];
    g1[j][z.length] += e;
  });
  return -Math.log(probs[label]);
}

export function train(xs: number[][], labels: number[], outputs: number, rng: Rng): Network {
  const inputs = xs[0].length;
  const net = makeNetwork(inputs, outputs, rng);
  for (let i = 0; i < inputs; i++) {
    const mean = xs.reduce((a, x) => a + x[i], 0) / xs.length;
    net.mean[i] = mean;
    // An input that never varied in training gets sd 1, so it stays near zero.
    net.sd[i] = Math.sqrt(xs.reduce((a, x) => a + (x[i] - mean) ** 2, 0) / xs.length) || 1;
  }
  const zs = xs.map((x) => standardize(net, x));
  const order = xs.map((_, i) => i);
  const layers = [net.w1, net.w2];
  const speed = layers.map((w) => matrix(w.length, w[0].length, () => 0));
  for (let epoch = 0; epoch < EPOCHS; epoch++) {
    for (let i = order.length - 1; i > 0; i--) { // shuffle
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    for (let start = 0; start < order.length; start += BATCH) {
      const batch = order.slice(start, start + BATCH);
      const grads = layers.map((w) => matrix(w.length, w[0].length, () => 0));
      for (const i of batch) addGradient(net, zs[i], labels[i], grads[0], grads[1]);
      layers.forEach((w, l) => w.forEach((row, r) => row.forEach((value, c) => {
        speed[l][r][c] = MOMENTUM * speed[l][r][c] - RATE * (grads[l][r][c] / batch.length + DECAY * value);
        row[c] += speed[l][r][c];
      })));
    }
  }
  return net;
}
