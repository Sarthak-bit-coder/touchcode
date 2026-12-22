// Simulated surface profiles. These are NOT measurements of real materials.
// Each is a sum of sine waves, so its finest detail is known exactly:
// MAX_FREQ x the top speed (200 mm/s) = 900 Hz, safely below the 2000 Hz limit of a 0.25 ms step.
import { between, type Rng } from './random.ts';

export const MAX_FREQ = 4.5; // cycles per mm

export type Wave = { freq: number; amp: number; phase: number };
export type Texture = Wave[];

export const TEXTURES = [
  { id: 'fine-grating', name: 'Fine grating' },
  { id: 'coarse-grating', name: 'Coarse grating' },
  { id: 'weave', name: 'Weave' },
  { id: 'twill', name: 'Twill (denim-like)' },
  { id: 'fine-grit', name: 'Fine grit' },
  { id: 'coarse-grit', name: 'Coarse grit' },
  { id: 'dots', name: 'Raised dots' },
  { id: 'smooth', name: 'Nearly smooth' },
] as const;

const TAU = 2 * Math.PI;

export function height(texture: Texture, x: number): number {
  let h = 0;
  for (const w of texture) h += w.amp * Math.sin(TAU * w.freq * x + w.phase);
  return h;
}

/** A repeating bump: harmonics of one base frequency that share a start point. */
function repeating(rng: Rng, freq: number, amps: number[]): Texture {
  const start = rng() * TAU;
  return amps.map((amp, i) => ({ freq: freq * (i + 1), amp, phase: (i + 1) * start + Math.PI / 2 }));
}

/** Random roughness: many unrelated waves spread over a band. */
function rough(rng: Rng, lo: number, hi: number, count = 30): Texture {
  return Array.from({ length: count }, () => ({
    freq: between(rng, lo, hi), amp: between(rng, 0.3, 1), phase: rng() * TAU,
  }));
}

/** One random sample of texture `kind` (an index into TEXTURES). All values chosen by us. */
export function makeTexture(kind: number, rng: Rng): Texture {
  const vary = between(rng, 0.94, 1.06); // each sample is stretched a little
  let size = between(rng, 0.8, 1.2); // and is a little deeper or shallower
  let waves: Texture;
  switch (TEXTURES[kind].id) {
    case 'fine-grating': waves = repeating(rng, 2 * vary, [1, 0.2]); break;
    case 'coarse-grating': waves = repeating(rng, 0.5 * vary, [1, 0, -0.33, 0, 0.2]); break;
    case 'weave': waves = [...repeating(rng, 1.2 * vary, [1]), ...repeating(rng, 1.9 * vary, [0.8])]; break;
    case 'twill': waves = [...repeating(rng, 0.8 * vary, [1, 0.5, 0.33]), ...rough(rng, 2.5, 4, 8).map((w) => ({ ...w, amp: w.amp * 0.15 }))]; break;
    case 'fine-grit': waves = rough(rng, 1.5, MAX_FREQ); break;
    case 'coarse-grit': waves = rough(rng, 0.2, 1.3); break;
    case 'dots': waves = repeating(rng, 0.36 * vary, [1, 0.85, 0.65, 0.45, 0.28, 0.15]); break;
    case 'smooth': waves = rough(rng, 0.3, MAX_FREQ); size *= 0.12; break;
  }
  // Same overall roughness (RMS = size) for every kind, so depth alone does not give the answer away.
  const rms = Math.sqrt(waves.reduce((sum, w) => sum + (w.amp * w.amp) / 2, 0));
  return waves.map((w) => ({ ...w, amp: (w.amp * size) / rms }));
}
