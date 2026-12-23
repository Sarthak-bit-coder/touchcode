import { PER_TYPE, TYPES, type NeuronType } from './sim/neurons.ts';
import { WINDOW, type Train } from './sim/scan.ts';

export const COLORS: Record<NeuronType, string> = { SA1: '#0060a8', RA: '#b84300', PC: '#007a5e' };
export const INK = '#16191d', PAPER = '#f7f8f6', YELLOW = '#ffc61a', QUIET = '#555b63';

export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const percent = (v: number) => `${Math.round(v * 100)}%`;

/** Clear a canvas and match it to the screen's pixels. */
export function begin(canvas: HTMLCanvasElement) {
  const w = canvas.clientWidth, h = canvas.clientHeight, ratio = devicePixelRatio;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const g = canvas.getContext('2d')!;
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, w, h);
  g.textBaseline = 'middle';
  return { g, w, h };
}

/** Call `draw` now and whenever the canvas changes size. */
export function onResize(canvas: HTMLElement, draw: () => void) {
  new ResizeObserver(draw).observe(canvas);
  document.fonts.ready.then(draw);
}

/** Spike raster: one row per neuron, one mark per spike, for the half second ending at `now`. */
export function drawRaster(canvas: HTMLCanvasElement, trains: Train[], now: number, skin: { t: number; s: number }[] = [], only?: NeuronType) {
  const { g, w, h } = begin(canvas);
  const left = skin.length ? 78 : 44, traceH = skin.length ? 70 : 4;
  const types = only ? [only] : TYPES;
  const groupH = (h - traceH - 26) / types.length, rowH = groupH / PER_TYPE;
  const px = (t: number) => left + ((t - now + WINDOW) / WINDOW) * (w - left - 4);
  g.font = '700 15px Atkinson, sans-serif';
  g.fillStyle = INK;
  if (skin.length) {
    g.fillText('Vibration', 0, traceH / 2);
    g.beginPath();
    for (const p of skin) g.lineTo(px(p.t), Math.max(2, Math.min(traceH - 2, traceH / 2 - p.s * 11)));
    g.strokeStyle = INK;
    g.lineWidth = 1.25;
    g.stroke();
  }
  types.forEach((type, group) => {
    const y = traceH + group * groupH;
    g.fillStyle = COLORS[type];
    g.fillText(type, 0, y + groupH / 2);
    for (let j = 0; j < PER_TYPE; j++) {
      for (const t of trains[TYPES.indexOf(type) * PER_TYPE + j].t) {
        g.fillRect(px(t), y + 4 + (j * (groupH - 8)) / PER_TYPE, 2, Math.max(2, rowH - 2.5));
      }
    }
  });
  g.fillStyle = QUIET;
  g.font = '14px Atkinson, sans-serif';
  g.fillText('Half a second of touch', left, h - 9);
}

/** Where a round fingertip rests: bumps lift it less the further they are from its center. */
export function restOn(surface: (px: number) => number, x: number, half: number) {
  let y = Infinity;
  for (let d = -half; d <= half; d += 2) y = Math.min(y, surface(x + d) + (0.2 * d * d) / half + half * (d / half) ** 8);
  return y;
}

export function drawSurface(g: CanvasRenderingContext2D, w: number, h: number, surface: (px: number) => number) {
  g.fillStyle = INK;
  g.beginPath();
  g.moveTo(0, h);
  for (let px = 0; px <= w; px++) g.lineTo(px, surface(px));
  g.lineTo(w, h);
  g.fill();
}

/** The fingertip, with one light per neuron type that glows as more of its neurons fire. Draw it after the surface. */
export function drawFinger(g: CanvasRenderingContext2D, x: number, y: number, half: number, trains: Train[], now: number) {
  g.fillStyle = YELLOW;
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(x - half, -10);
  g.lineTo(x - half, y - half * 1.1);
  g.bezierCurveTo(x - half, y - half * 0.2, x - half * 0.6, y, x, y);
  g.bezierCurveTo(x + half * 0.6, y, x + half, y - half * 0.2, x + half, y - half * 1.1);
  g.lineTo(x + half, -10);
  g.fill();
  g.stroke();
  g.font = '700 15px Atkinson, sans-serif';
  TYPES.forEach((type, row) => {
    const group = trains.slice(row * PER_TYPE, (row + 1) * PER_TYPE);
    const glow = group.reduce((a, train) => a + Math.exp(-(now - (train.t.findLast((t) => t <= now) ?? -1)) / 0.02), 0) / PER_TYPE;
    const cx = x - half * 0.4, cy = y - half * 0.62 - row * 25;
    g.beginPath();
    g.arc(cx, cy, 8, 0, 7);
    g.fillStyle = PAPER;
    g.fill();
    g.globalAlpha = Math.min(1, glow * 1.3);
    g.fillStyle = COLORS[type];
    g.fill();
    g.globalAlpha = 1;
    g.lineWidth = 2;
    g.strokeStyle = INK;
    g.stroke();
    g.fillStyle = INK;
    g.fillText(type, cx + 15, cy + 1);
  });
}
