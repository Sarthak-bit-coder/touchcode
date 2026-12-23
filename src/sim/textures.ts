// Simulated surface profiles. These are NOT measurements of real materials.
// Each is a sum of sine waves, so its finest detail is known exactly:
// MAX_FREQ x the top speed (200 mm/s) = 900 Hz, safely below the 2000 Hz limit of a 0.25 ms step.
import { between, type Rng } from './random.ts';

export const MAX_FREQ = 4.5; // cycles per mm

export type Wave = { freq: number; amp: number; phase: number };
export type Texture = Wave[];

export const TEXTURES = [
  { id: 'corduroy', name: 'Corduroy' },
  { id: 'denim', name: 'Denim' },
  { id: 'knit', name: 'Knit' },
  { id: 'wood', name: 'Wood grain' },
  { id: 'brick', name: 'Brick' },
  { id: 'sandpaper', name: 'Sandpaper' },
  { id: 'tile', name: 'Mosaic tile' },
  { id: 'paper', name: 'Paper' }, // the only nearly smooth one, so keep it last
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
    case 'corduroy': waves = repeating(rng, 0.45 * vary, [1, -0.3, 0.1]); break; // wide round ridges
    case 'denim': waves = [...repeating(rng, 0.8 * vary, [1, 0.5, 0.33]), ...rough(rng, 2.5, 4, 8).map((w) => ({ ...w, amp: w.amp * 0.15 }))]; break;
    case 'knit': waves = [...repeating(rng, 0.3 * vary, [1, 0.6, 0.2]), ...repeating(rng, 1.6 * vary, [0.35])]; break; // stitches, then yarn
    case 'wood': waves = rough(rng, 1, 1.8, 10); break; // uneven, close together lines
    case 'brick': waves = rough(rng, 0.2, 1.3); break;
    case 'sandpaper': waves = rough(rng, 1.5, MAX_FREQ); break;
    case 'tile': waves = repeating(rng, 0.2 * vary, [-1, -0.95, -0.85, -0.72, -0.6, -0.48, -0.36, -0.26, -0.18, -0.12]); break; // flat, with a narrow gap every 5 mm
    case 'paper': waves = rough(rng, 0.3, MAX_FREQ); size *= 0.12; break;
  }
  // Same overall roughness (RMS = size) for every kind, so depth alone does not give the answer away.
  const rms = Math.sqrt(waves.reduce((sum, w) => sum + (w.amp * w.amp) / 2, 0));
  return waves.map((w) => ({ ...w, amp: (w.amp * size) / rms }));
}
