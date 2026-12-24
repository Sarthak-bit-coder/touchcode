import art from './finger.webp';
import { PER_TYPE, TYPES, type NeuronType } from './sim/neurons.ts';
import { WINDOW, type Train } from './sim/scan.ts';

export const COLORS: Record<NeuronType, string> = { SA1: '#0060a8', RA: '#b84300', PC: '#007a5e' };
export const LIT: Record<NeuronType, string> = { SA1: '#4db2ff', RA: '#ff8a3d', PC: '#2fe0ae' }; // the same three hues, bright enough for the dark finger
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

/**
 * Carries the finger over a surface: up on a bump, down in a valley, leaning with the slope.
 * It follows the one point under the middle of the tip, which is what the neurons feel. Soft skin smooths the ride.
 */
export function makeRide() {
  let y: number | undefined, lean = 0;
  return (surface: (px: number) => number, x: number, seconds: number) => {
    const height = surface(x), slope = calm.matches ? 0 : Math.max(-0.07, Math.min(0.07, (surface(x + 10) - surface(x - 10)) * 0.006));
    const follow = y === undefined || calm.matches ? 1 : 1 - Math.exp(-seconds / 0.035);
    y = (y ?? height) + (height - (y ?? height)) * follow;
    lean += (slope - lean) * follow;
    return { y, lean };
  };
}

/** Draw a painted block, pushed down by up to `dent` px around `x`, where the finger presses on it. */
export function drawBlock(g: CanvasRenderingContext2D, block: HTMLCanvasElement, left: number, width: number, h: number, x: number, dent: number) {
  const k = block.width / width, reach = HALF * 3;
  const part = (from: number, to: number, down: number) => {
    const a = Math.max(left, from), b = Math.min(left + width, to);
    if (b > a) g.drawImage(block, (a - left) * k, 0, (b - a) * k, block.height, a, down, b - a, h);
  };
  if (!dent) return part(left, left + width, 0);
  part(left, x - reach + 1, 0);
  part(x + reach, left + width, 0);
  for (let d = -reach; d < reach; d += 2) part(x + d, x + d + 3, dent * (0.5 + 0.5 * Math.cos((Math.PI * (d + 1)) / reach))); // 1 px of overlap hides the seams
}

/** How brightly a type's light glows, 0 to 1: more of its 8 neurons firing just now means brighter. */
export function glow(trains: Train[], type: NeuronType, now: number) {
  const row = TYPES.indexOf(type), group = trains.slice(row * PER_TYPE, (row + 1) * PER_TYPE);
  return Math.min(1, 1.3 * group.reduce((a, train) => a + Math.exp(-(now - (train.t.findLast((t) => t <= now) ?? -1)) / 0.02), 0) / PER_TYPE);
}

/** The fingertip, with one light per neuron type that glows as more of its neurons fire. Draw it after the surface. */
export function drawFinger(g: CanvasRenderingContext2D, x: number, y: number, trains: Train[], now: number, lean = 0) {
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
  g.save();
  g.translate(x, y);
  g.rotate(lean);
  g.translate(-x, -y);
  g.drawImage(picture, x - 8.5 * MM, y - 46 * MM, 17 * MM, 46.5 * MM); // BOX in cad/render.mjs
  g.font = '700 14px Atkinson, sans-serif';
  TYPES.forEach((type, row) => {
    const cx = x - 3.2 * MM, cy = y - (13 + 3.2 * row) * MM; // the sockets in cad/fingertip.py
    g.beginPath();
    g.arc(cx, cy, 1.2 * MM, 0, 7);
    g.fillStyle = '#5d656e';
    g.fill();
    g.globalAlpha = glow(trains, type, now);
    g.fillStyle = LIT[type];
    g.fill();
    g.globalAlpha = 1;
    g.fillStyle = '#fff';
    g.fillText(type, cx + 15, cy + 1);
  });
  g.restore();
}
