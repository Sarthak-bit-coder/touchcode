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
const REACH = HALF * 3; // how far from the finger a soft surface moves
const PIN = 25.6, NECK = 10.2, FOOT = 22; // mm above the tip in cad/fingertip.py: the joint, the top of the rubber, where the fork is hidden

export type Pose = { y: number; lean: number; squash: number };

/**
 * Carries the finger over a surface at `velocity` mm/s, positive to the right.
 * The rubber tip rests on the 20 px under its middle, so it skips narrow gaps. The neurons feel only the point at `x`.
 * The heavier hand above follows
 * more slowly, so the rubber squashes on the way up a bump and stretches into a valley. Friction holds the tip back, so
 * the finger leans the way it travels and swings over when it turns. All of this is only drawn.
 */
export function makeRide() {
  let y: number | undefined, hand = 0, lean = 0, swing = 0;
  return (surface: (px: number) => number, x: number, velocity: number, seconds: number): Pose => {
    const height = [-10, -5, 0, 5, 10].reduce((sum, d) => sum + surface(x + d) / 5, 0);
    if (y === undefined || calm.matches) {
      y = hand = height;
      return { y, lean: 0, squash: 0 };
    }
    y += (height - y) * (1 - Math.exp(-seconds / 0.035));
    hand += (y - hand) * (1 - Math.exp(-seconds / 0.08));
    hand = Math.max(y - 7, Math.min(y + 7, hand));
    const slope = Math.max(-0.05, Math.min(0.05, (surface(x + 10) - surface(x - 10)) * 0.004));
    swing += ((0.11 * Math.tanh(velocity / 50) + slope - lean) * 260 - swing * 13) * seconds; // a spring that swings a little too far, then settles
    lean += swing * seconds;
    return { y, lean, squash: hand - y };
  };
}

/** Px a soft surface sinks at `d` px from the finger. It piles up a little on the side the finger leans to. */
export function sag(d: number, dent: number, lean: number) {
  const a = (Math.PI * d) / REACH;
  if (Math.abs(d) >= REACH) return 0;
  const ahead = Math.max(0, Math.min(1, (lean / 0.11) * Math.sign(d)));
  return dent * (0.5 + 0.5 * Math.cos(a) - 0.45 * ahead * Math.sin(a) ** 2);
}

/** Draw a painted block, pushed down by up to `dent` px around `x`, where the finger presses on it. */
export function drawBlock(g: CanvasRenderingContext2D, block: HTMLCanvasElement, left: number, width: number, h: number, x: number, dent: number, lean: number) {
  const k = block.width / width;
  const part = (from: number, to: number, down: number) => {
    const a = Math.max(left, from), b = Math.min(left + width, to);
    if (b > a) g.drawImage(block, (a - left) * k, 0, (b - a) * k, block.height, a, down, b - a, h);
    if (b > a && down < 0) g.drawImage(block, (a - left) * k, block.height - 1, (b - a) * k, 1, a, h + down, b - a, -down); // where it piles up, fill in below
  };
  if (!dent) return part(left, left + width, 0);
  part(left, x - REACH + 1, 0);
  part(x + REACH, left + width, 0);
  for (let d = -REACH; d < REACH; d += 2) part(x + d, x + d + 3, sag(d + 1, dent, lean)); // 1 px of overlap hides the seams
}

/** How brightly a type's light glows, 0 to 1: more of its 8 neurons firing just now means brighter. */
export function glow(trains: Train[], type: NeuronType, now: number) {
  const row = TYPES.indexOf(type), group = trains.slice(row * PER_TYPE, (row + 1) * PER_TYPE);
  return Math.min(1, 1.3 * group.reduce((a, train) => a + Math.exp(-(now - (train.t.findLast((t) => t <= now) ?? -1)) / 0.02), 0) / PER_TYPE);
}

/**
 * The fingertip, with one light per neuron type that glows as more of its neurons fire. Draw it after the surface.
 * `surface` is the height of the surface as drawn, in px, and `press` how far the hand pushes the rubber together.
 */
export function drawFinger(g: CanvasRenderingContext2D, x: number, surface: (px: number) => number, { y, lean, squash }: Pose, press: number, trains: Train[], now: number) {
  const k = picture.naturalWidth / 17, short = Math.max(-5, squash + press);
  /** Draw the picture between two heights in mm, from `top` px to `bottom` px, `wide` times its width. BOX in cad/render.mjs. */
  const slice = (high: number, low: number, top: number, bottom: number, wide = 1) =>
    g.drawImage(picture, 0, (46 - high) * k, 17 * k, (high - low) * k, -8.5 * MM * wide, top, 17 * MM * wide, bottom - top);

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

  g.save(); // the hand's side of the joint stays upright, wherever the joint has moved to
  const arm = PIN * MM - short;
  g.translate(x + arm * Math.sin(lean), y - arm * Math.cos(lean));
  slice(46, FOOT, (PIN - 46) * MM, (PIN - FOOT) * MM);
  g.restore();

  g.save();
  g.beginPath(); // the rubber takes the shape of the surface: nothing is drawn below it
  g.moveTo(x - HALF * 2, y - 60 * MM);
  for (let d = -HALF * 2; d <= HALF * 2; d += 2) g.lineTo(x + d, Math.min(surface(x + d) + 1, y + 6)); // rubber is too stiff to fill a deep gap
  g.lineTo(x + HALF * 2, y - 60 * MM);
  g.clip();
  g.translate(x, y);
  g.rotate(lean); // the tip stays where the neurons feel
  slice(PIN, NECK, short - PIN * MM, short - NECK * MM);
  const tall = NECK * MM - short + 4, strips = 24; // 4 px past the surface, so the round tip meets it over a patch
  for (let i = 0; i < strips; i++) {
    const from = i / strips, to = (i + 1) / strips;
    slice(NECK * (1 - from), NECK * (1 - to), 4 - tall * (1 - from), 4 - tall * (1 - to) + (i < strips - 1 ? 0.7 : 0), 1 + 0.012 * short * Math.sin(Math.PI * from ** 0.7));
  }
  g.font = '700 14px Atkinson, sans-serif';
  TYPES.forEach((type, row) => {
    const cx = -3.2 * MM, cy = short - (13 + 3.2 * row) * MM; // the sockets in cad/fingertip.py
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
