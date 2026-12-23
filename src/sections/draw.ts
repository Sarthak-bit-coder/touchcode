import { $, begin, drawRaster, INK, onResize, percent } from '../canvas.ts';
import model from '../model.json';
import { predict } from '../nn/network.ts';
import { PER_TYPE, TYPES } from '../sim/neurons.ts';
import { features, mainPeak, spectrum, STEP, TRAIN_SPEED } from '../sim/readouts.ts';
import { scan, WINDOW } from '../sim/scan.ts';
import { MAX_FREQ, TEXTURES, type Texture } from '../sim/textures.ts';

const LENGTH = 10; // mm drawn; the finger feels it over and over
const POINTS = 256;

/** Turn a drawn line into the same kind of texture the simulator uses: a sum of waves (a Fourier series). */
export function toTexture(drawn: number[]): Texture {
  const n = drawn.length, tilt = (drawn[n - 1] - drawn[0]) / (n - 1);
  const flat = drawn.map((h, i) => h - tilt * i); // remove the slope so the ends meet
  const waves: Texture = [];
  for (let k = 1; k <= MAX_FREQ * LENGTH; k++) {
    let re = 0, im = 0;
    flat.forEach((h, i) => { const a = (2 * Math.PI * k * i) / n; re += h * Math.cos(a); im += h * Math.sin(a); });
    waves.push({ freq: k / LENGTH, amp: (2 * Math.hypot(re, im)) / n, phase: Math.atan2(re, im) });
  }
  const rms = Math.sqrt(waves.reduce((a, w) => a + w.amp ** 2 / 2, 0));
  // Same overall roughness as our own textures. A nearly flat line stays nearly smooth.
  const size = rms < 0.02 ? 0.12 : 1;
  return waves.map((w) => ({ ...w, amp: rms > 1e-6 ? (w.amp * size) / rms : 0 }));
}

// Heights from -1 to 1 across the strip.
const EXAMPLES: ((u: number) => number)[] = [
  (u) => 0.6 * Math.sin(2 * Math.PI * 5 * u),
  (u) => 1.4 * Math.exp(-((((u * 4) % 1) - 0.5) ** 2) / 0.008) - 0.5,
  (u) => 0.7 * Math.sin(2 * Math.PI * 20 * u),
  (u) => 0.5 * Math.sin(41 * u) + 0.3 * Math.sin(67 * u + 1) + 0.25 * Math.sin(23 * u + 2),
];

export function initDraw() {
  const canvas = $<HTMLCanvasElement>('pad'), raster = $<HTMLCanvasElement>('padRaster');
  let line: number[] = [], example = 0, trains = scan([], TRAIN_SPEED, 1, 1);
  let last: { i: number; h: number } | undefined;

  function draw() {
    const { g, w, h } = begin(canvas);
    g.fillStyle = INK;
    g.beginPath();
    g.moveTo(0, h);
    line.forEach((v, i) => g.lineTo((i / (POINTS - 1)) * w, h * 0.55 - v * h * 0.38));
    g.lineTo(w, h);
    g.fill();
  }

  function feel() {
    const flat = Math.max(...line) - Math.min(...line) < 0.01;
    trains = scan(toTexture(line), TRAIN_SPEED, 1, 1);
    drawRaster(raster, trains, WINDOW);
    const probs = predict(model, features(trains, 'corrected'));
    const best = probs.indexOf(Math.max(...probs));
    const groups = TYPES.map((type, g) => {
      const group = trains.slice(g * PER_TYPE, (g + 1) * PER_TYPE);
      const sum = new Float64Array(336);
      group.forEach((train) => spectrum(train.x, STEP).forEach((v, k) => { sum[k] += v / PER_TYPE; }));
      const peak = mainPeak(sum, 7); // from 0.1 per mm, the longest wave a drawing can hold
      return { type, rate: Math.round(group.reduce((a, t) => a + t.t.length, 0) / PER_TYPE / WINDOW), top: sum[peak] ?? 0, gap: 1 / ((peak + 1) * STEP) };
    });
    const clearest = groups.reduce((a, b) => (b.top > a.top ? b : a));
    raster.setAttribute('aria-label', `Spikes from your surface. Average firing per second: ${groups.map((g) => `${g.type} ${g.rate}`).join(', ')}.`);
    $('feels').textContent = `Feels most like ${TEXTURES[best].name.toLowerCase()} (${percent(probs[best])} sure).`;
    $('reason').textContent = flat || clearest.top < 0.1
      ? `Why: no neuron type found a clear rhythm. Average firing per second was ${groups.map((g) => `${g.type} ${g.rate}`).join(', ')}.`
      : `Why: ${clearest.type} neurons had the clearest rhythm, repeating every ${clearest.gap.toFixed(1)} mm. Average firing per second was ${groups.map((g) => `${g.type} ${g.rate}`).join(', ')}.`;
  }

  const show = () => { draw(); feel(); };
  const shape = (f: (u: number) => number) => { line = Array.from({ length: POINTS }, (_, i) => f(i / POINTS)); show(); };

  const point = (e: PointerEvent) => {
    const i = Math.max(0, Math.min(POINTS - 1, Math.round((e.offsetX / canvas.clientWidth) * (POINTS - 1))));
    const h = Math.max(-1, Math.min(1, (canvas.clientHeight * 0.55 - e.offsetY) / (canvas.clientHeight * 0.38)));
    const from = last ?? { i, h }, steps = Math.max(1, Math.abs(i - from.i));
    for (let s = 0; s <= steps; s++) line[Math.round(from.i + ((i - from.i) * s) / steps)] = from.h + ((h - from.h) * s) / steps;
    last = { i, h };
    draw();
  };
  canvas.onpointerdown = (e) => { canvas.setPointerCapture(e.pointerId); last = undefined; point(e); };
  canvas.onpointermove = (e) => { if (canvas.hasPointerCapture(e.pointerId)) point(e); };
  canvas.onpointerup = canvas.onpointercancel = () => { if (last) feel(); last = undefined; };
  $('padExample').onclick = () => { example = (example + 1) % EXAMPLES.length; shape(EXAMPLES[example]); };
  $('padClear').onclick = () => shape(() => 0);

  shape(EXAMPLES[0]);
  onResize(canvas, draw);
  onResize(raster, () => drawRaster(raster, trains, WINDOW));
}

