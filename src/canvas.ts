import art from './finger.webp';
import { PER_TYPE, TYPES, type NeuronType } from './sim/neurons.ts';
import { WINDOW, type Train } from './sim/scan.ts';

export const COLORS: Record<NeuronType, string> = { SA1: '#0060a8', RA: '#b84300', PC: '#007a5e' };
const LIT: Record<NeuronType, string> = { SA1: '#4db2ff', RA: '#ff8a3d', PC: '#2fe0ae' }; // the same three hues, bright enough for the dark finger
export const INK = '#16191d', PAPER = '#f7f8f6', YELLOW = '#ffc61a', QUIET = '#555b63';

export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const percent = (v: number) => `${Math.round(v * 100)}%`;

const picture = new Image();
picture.src = art;
const ready = Promise.all([document.fonts.ready, picture.decode()]);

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

/** Call `draw` once the fonts and the finger are loaded, and whenever the canvas changes size. */
export function onResize(canvas: HTMLElement, draw: () => void) {
  new ResizeObserver(draw).observe(canvas);
  ready.then(draw);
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

const MM = 7; // px on the page for each mm of the finger model in cad/fingertip.py
const HALF = 8 * MM; // half the finger's width

/** Where a round fingertip rests: bumps lift it less the further they are from its center. */
export function restOn(surface: (px: number) => number, x: number, half = HALF) {
  let y = Infinity;
  for (let d = -half; d <= half; d += 2) y = Math.min(y, surface(x + d) + (0.2 * d * d) / half + half * (d / half) ** 8);
  return y;
}

/** The fingertip, with one light per neuron type that glows as more of its neurons fire. Draw it after the surface. */
export function drawFinger(g: CanvasRenderingContext2D, x: number, y: number, trains: Train[], now: number) {
  const shadow = g.createRadialGradient(0, 0, 0, 0, 0, HALF * 1.15);
  shadow.addColorStop(0, 'rgb(10 12 14 / 0.6)');
  shadow.addColorStop(1, 'rgb(10 12 14 / 0)');
  g.save();
  g.translate(x + 8, y - 8);
  g.scale(1, 0.3); // lies flat on the surface, behind the tip
  g.fillStyle = shadow;
  g.beginPath();
  g.arc(0, 0, HALF * 1.15, Math.PI, 0);
  g.fill();
  g.restore();
  g.drawImage(picture, x - 8.5 * MM, y - 46 * MM, 17 * MM, 46.5 * MM); // BOX in cad/render.mjs
  g.font = '700 14px Atkinson, sans-serif';
  TYPES.forEach((type, row) => {
    const group = trains.slice(row * PER_TYPE, (row + 1) * PER_TYPE);
    const glow = Math.min(1, 1.3 * group.reduce((a, train) => a + Math.exp(-(now - (train.t.findLast((t) => t <= now) ?? -1)) / 0.02), 0) / PER_TYPE);
    const cx = x - 3.2 * MM, cy = y - (13 + 3.2 * row) * MM; // the sockets in cad/fingertip.py
    g.beginPath();
    g.arc(cx, cy, 1.2 * MM, 0, 7);
    g.fillStyle = '#5d656e';
    g.fill();
    g.globalAlpha = glow;
    g.fillStyle = LIT[type];
    g.fill();
    g.globalAlpha = 1;
    g.fillStyle = '#fff';
    g.fillText(type, cx + 15, cy + 1);
  });
}
