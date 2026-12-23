// Paints a simulated texture as a lit block of material. The front edge is exactly height(), the line the neurons feel.
// Everything behind that edge, and the colors, are decoration chosen by us. The model never feels them.
import { height, TEXTURES, type Texture } from './sim/textures.ts';

export const BUMP = 7; // px drawn for one unit of height
const TILT = 0.42; // how flat the top looks: px up the screen for each px of depth

type Rgb = [number, number, number];
type Look = {
  low: Rgb; high: Rgb; // colors of the valleys and the peaks
  span?: [number, number]; // heights where those colors are reached
  lean?: (freq: number, i: number) => number; // cycles per mm along the depth, for each wave
  relief?: number; // how tall the bumps behind the front edge are drawn, against the edge itself
  soft?: number; // px it sinks under a finger pressing with force 1. Hard materials stay put
  bend?: (z: number) => number; // mm that the pattern shifts sideways at depth z. Must be 0 at the front edge
};
const chance = (i: number) => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5; return v - Math.floor(v); };
const scattered = (freq: number, i: number) => freq * (chance(i) * 2.4 - 1.2);
const LOOKS: Record<(typeof TEXTURES)[number]['id'], Look> = {
  corduroy: { low: [104, 54, 26], high: [201, 126, 70], soft: 16 },
  denim: { low: [34, 58, 98], high: [142, 168, 204], lean: (freq, i) => (i < 3 ? freq : scattered(freq, i)), relief: 0.45, soft: 14 },
  knit: { low: [40, 78, 58], high: [136, 178, 138], soft: 24, bend: (z) => 1.1 * (1 - Math.abs(((z / 2.6) % 1) * 2 - 1)) },
  wood: { low: [134, 82, 38], high: [221, 176, 112], lean: (freq, i) => freq * (chance(i) * 0.08 - 0.04), relief: 0.3 },
  brick: { low: [112, 46, 32], high: [204, 112, 84], lean: scattered, relief: 0.6 },
  sandpaper: { low: [120, 88, 46], high: [226, 194, 138], lean: scattered, relief: 0.3 },
  tile: { low: [214, 208, 194], high: [62, 140, 138], span: [-2.2, -0.6], relief: 0.6 },
  paper: { low: [226, 221, 208], high: [255, 253, 246], lean: scattered, relief: 0.4, soft: 8 },
};

/** Paint `width` x `h` px. `scale` is px per mm, `top` the resting height of the front edge, `depth` the px of top surface. */
export function paint(kind: number, texture: Texture, width: number, h: number, scale: number, top: number, depth: number, from = 0, bump = BUMP) {
  const { low, high, span = [-1.3, 1.3], lean = () => 0, relief = 1, bend = () => 0 } = LOOKS[TEXTURES[kind].id];
  const tiled = TEXTURES[kind].id === 'tile';
  const ratio = Math.min(1.5, devicePixelRatio); // sharper costs more time than it shows
  const W = Math.round(width * ratio), H = Math.round(h * ratio);
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d')!, image = g.createImageData(W, H), px = image.data;
  const TAU = 2 * Math.PI, mm = 1 / (scale * ratio);
  // sin(a + b) splits into a part for the column and a part for the row, so each pixel only multiplies.
  const sin = texture.map((w) => Float32Array.from({ length: W }, (_, x) => w.amp * Math.sin(TAU * w.freq * (from + x * mm) + w.phase)));
  const cos = texture.map((w) => Float32Array.from({ length: W }, (_, x) => w.amp * Math.cos(TAU * w.freq * (from + x * mm) + w.phase)));
  const filled = new Int32Array(W).fill(H); // the highest row painted so far in each column
  let row = new Float32Array(W), nearer = new Float32Array(W);
  for (let j = 0; j <= depth * ratio; j++) { // front to back, so nearer bumps hide farther ones
    const z = (j * mm) / TILT, tall = bump * (relief + (1 - relief) * Math.exp(-z / 0.3));
    row.fill(0);
    texture.forEach((w, i) => {
      const b = TAU * (w.freq * bend(z) + lean(w.freq, i) * z), c = Math.cos(b), s = Math.sin(b), S = sin[i], C = cos[i];
      for (let x = 0; x < W; x++) row[x] += S[x] * c + C[x] * s;
    });
    if (tiled) { // gaps across the depth too, so the tiles are square
      const off = (z + 2.5) % 5, gap = 3.2 * Math.exp(-((Math.min(off, 5 - off) / 0.3) ** 2));
      if (z > 1) for (let x = 0; x < W; x++) row[x] = Math.min(row[x], 0.6 - gap);
    }
    for (let x = 0; x < W; x++) {
      const y = Math.max(0, Math.round((top - tall * row[x]) * ratio - j));
      if (y >= filled[x]) continue;
      if (j === 0) { // the cut front of the block
        for (let q = y; q < H; q++) {
          const at = (q * W + x) * 4, dim = 0.5 - 0.22 * Math.min(1, (q - y) / (70 * ratio));
          for (let k = 0; k < 3; k++) px[at + k] = low[k] * dim;
          px[at + 3] = 255;
        }
      } else {
        // Light from the upper left. Slopes use the same scale as the drawn bumps.
        const steep = tall * ratio, dx = (row[Math.min(W - 1, x + 1)] - row[Math.max(0, x - 1)]) * 0.5 * steep, dz = (row[x] - nearer[x]) * steep * TILT;
        const light = Math.max(0, 0.45 * dx + 0.3 * dz + 0.84) / Math.sqrt(1 + dx * dx + dz * dz);
        const t = Math.max(0, Math.min(1, (row[x] - span[0]) / (span[1] - span[0]))), shade = 0.42 + 0.72 * light;
        for (let q = y; q < filled[x]; q++) {
          const at = (q * W + x) * 4;
          for (let k = 0; k < 3; k++) px[at + k] = (low[k] + (high[k] - low[k]) * t) * shade;
          px[at + 3] = 255;
        }
      }
      filled[x] = y;
    }
    [row, nearer] = [nearer, row];
  }
  g.putImageData(image, 0, 0);
  return canvas;
}

/** How far a material sinks under the finger, in px. Only drawn: the neurons feel the same surface either way. */
export const sink = (kind: number, force: number) => (LOOKS[TEXTURES[kind].id].soft ?? 0) * force;

/** The front edge in px, for anything that rests on the block. */
export const edge = (texture: Texture, top: number, x: number) => top - BUMP * height(texture, x);
