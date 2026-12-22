// Model touch neurons: a filter, then a leaky integrate-and-fire (LIF) unit.
// Filter and LIF values are chosen by us to give each type its known character.
import { between, makeRng, type Rng } from './random.ts';

export const DT = 0.00025; // seconds per simulation step

export const TYPES = ['SA1', 'RA', 'PC'] as const;
export type NeuronType = (typeof TYPES)[number];
export const PER_TYPE = 8;

// low / high: filter corners in Hz. leak: LIF time constant in s. gain: drive per unit of skin movement.
const PARAMS = {
  SA1: { low: 0, high: 45, leak: 0.008, gain: 1.4 },
  RA: { low: 15, high: 60, leak: 0.008, gain: 6 },
  PC: { low: 150, high: 400, leak: 0.002, gain: 6 },
};
const REFRACTORY = 0.002; // s a neuron rests after a spike
const NOISE = 1.2; // random drive, relative to a threshold of about 1

export type Neuron = {
  type: NeuronType; gain: number; threshold: number;
  a: number; b: number; c: number; // filter memory
  v: number; rest: number;
};

export function makeNeuron(type: NeuronType, gain = 1, threshold = 1): Neuron {
  return { type, gain: gain * PARAMS[type].gain, threshold, a: 0, b: 0, c: 0, v: 0, rest: 0 };
}

/** The fingertip: 8 of each type, slightly different from one another, always the same 24. */
export function makeFinger(): Neuron[] {
  const rng = makeRng(24);
  return TYPES.flatMap((type) =>
    Array.from({ length: PER_TYPE }, () => makeNeuron(type, between(rng, 0.75, 1.25), between(rng, 0.85, 1.15))));
}

const mix = (hz: number) => 1 - Math.exp(-2 * Math.PI * hz * DT);
const MIX = Object.fromEntries(TYPES.map((t) => [t, { low: mix(PARAMS[t].low), high: mix(PARAMS[t].high) }])) as
  Record<NeuronType, { low: number; high: number }>;

/** What the receptor passes on after filtering the skin movement. */
export function filterStep(n: Neuron, skin: number): number {
  const m = MIX[n.type];
  if (n.type === 'SA1') { // slow indentation: two low-pass stages
    n.a += m.high * (skin - n.a);
    n.b += m.high * (n.a - n.b);
    return n.b;
  }
  n.a += m.low * (skin - n.a); // subtracting the slow part leaves the change
  let y = skin - n.a;
  if (n.type === 'PC') { // a second stage makes PC ignore slow movement
    n.b += m.low * (y - n.b);
    y -= n.b;
  }
  n.c += m.high * (y - n.c);
  return n.c;
}

/** Advance one step of DT. Returns true if the neuron fires. */
export function step(n: Neuron, skin: number, rng: Rng): boolean {
  const drive = n.gain * Math.max(0, filterStep(n, skin)) + NOISE * (rng() - 0.5);
  if (n.rest > 0) { n.rest -= DT; return false; }
  n.v += (DT / PARAMS[n.type].leak) * (drive - n.v);
  if (n.v < n.threshold) return false;
  n.v = 0;
  n.rest = REFRACTORY;
  return true;
}

/**
 * Izhikevich neuron, the model Oddo et al. (eLife 2016) used to drive nerve pulses.
 * a, b, c, d, threshold and 0.04/5/140 are from that paper, used here in ms and mV.
 * The input current is ours to choose: their gain (K = 15,000) belongs to their sensor.
 */
export function izhikevich(current: (ms: number) => number, durationMs: number): number[] {
  const dt = DT * 1000;
  let v = -65, u = 0.2 * v;
  const spikes: number[] = [];
  for (let i = 0; i * dt < durationMs; i++) {
    const dv = 0.04 * v * v + 5 * v + 140 - u + current(i * dt);
    u += dt * 0.02 * (0.2 * v - u);
    v += dt * dv;
    if (v >= 30) { spikes.push(i * dt); v = -65; u += 8; }
  }
  return spikes;
}
