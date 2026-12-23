import { $, begin, calm, drawRaster, INK, onResize, QUIET, YELLOW } from '../canvas.ts';
import { PER_TYPE } from '../sim/neurons.ts';
import { makeRng } from '../sim/random.ts';
import { mainPeak, spectrum, TRAIN_SPEED } from '../sim/readouts.ts';
import { scan, WINDOW, type Train } from '../sim/scan.ts';
import { makeTexture } from '../sim/textures.ts';

const SLOW = 80, FAST = 120; // mm/s. Not 60 and 120: at exactly double, the echo of one hides the other.
const TOP = 336; // Hz shown
const LOWEST = 10; // Hz; below this, half a second of spikes is too short to show a rhythm
const LINES = 504; // Hz measured, so the fast curve still fills the chart once corrected

/** Average rhythm of the PC neurons, scaled so its tallest peak is 1. The main peak is the slowest strong one; echoes repeat at 2x, 3x. */
function rhythm(trains: Train[]) {
  const sum = Array<number>(LINES).fill(0);
  trains.slice(2 * PER_TYPE).forEach((train) => spectrum(train.t, 1, LINES).forEach((v, k) => { sum[k] += Math.max(0, v); }));
  sum.fill(0, 0, LOWEST);
  const top = Math.max(...sum);
  return { curve: sum.map((v) => v / top), peak: mainPeak(sum, LOWEST) + 1 };
}

export function initSpeed() {
  const texture = makeTexture(0, makeRng(90_000_000)); // the same fine grating as the demo at the top
  const runs = [SLOW, FAST].map((speed) => {
    const trains = scan(texture, speed, 1, 1);
    return { speed, trains, ...rhythm(trains) };
  });
  const rasters = [$<HTMLCanvasElement>('slowRaster'), $<HTMLCanvasElement>('fastRaster')];
  rasters.forEach((c, i) => onResize(c, () => drawRaster(c, runs[i].trains, WINDOW, [], 'PC')));

  const canvas = $<HTMLCanvasElement>('spectrum'), toggle = $('correct');
  let amount = 0, goal = 0; // 0 = raw timing, 1 = corrected for speed

  function draw() {
    const { g, w, h } = begin(canvas);
    const mid = h / 2 - 8, tall = mid - 34;
    const px = (hz: number) => (hz / TOP) * (w - 4) + 2;
    runs.forEach((run, i) => {
      const up = i === 1 ? -1 : 1; // fast finger above the line, slow finger below
      const stretch = (TRAIN_SPEED / run.speed) ** amount;
      g.beginPath();
      g.moveTo(px(0), mid);
      run.curve.forEach((v, k) => g.lineTo(px((k + 1) * stretch), mid + up * v * tall));
      g.lineTo(px(LINES * stretch), mid);
      g.fillStyle = i === 1 ? YELLOW : '#c9cec8';
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 2;
      g.stroke();
      const x = px(run.peak * stretch);
      g.font = '700 16px Atkinson, sans-serif';
      g.fillStyle = INK;
      const label = amount > 0.5 ? `${(run.peak / run.speed).toFixed(2)} per mm` : `${run.peak} Hz`;
      const text = `${i === 1 ? 'Fast' : 'Slow'}: ${label}`;
      const fits = x + 10 + g.measureText(text).width < w;
      g.textAlign = fits ? 'left' : 'right';
      g.fillText(text, x + (fits ? 10 : -10), mid + up * (tall - 6));
      g.textAlign = 'left';
    });
    g.strokeStyle = INK;
    g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, mid); g.lineTo(w, mid); g.stroke();
    g.font = '14px Atkinson, sans-serif';
    g.fillStyle = QUIET;
    const corrected = amount > 0.5;
    g.globalAlpha = Math.abs(amount - 0.5) * 2; // axis numbers fade out and back as the units change
    for (const n of corrected ? [1, 2, 3, 4] : [100, 200, 300]) {
      g.textAlign = 'center';
      g.fillText(String(n), px(corrected ? n * TRAIN_SPEED : n), h - 10);
    }
    g.textAlign = 'left';
    g.globalAlpha = 1;
    $('axis').textContent = corrected ? 'Repeats per millimeter of finger movement' : 'Repeats per second (Hz)';
    canvas.setAttribute('aria-label', corrected
      ? `Corrected for speed, both peaks sit at the same place: ${runs.map((r) => `${(r.peak / r.speed).toFixed(2)} per millimeter at ${r.speed} mm/s`).join(', ')}.`
      : `Raw timing, the peaks do not line up: ${runs.map((r) => `${r.peak} hertz at ${r.speed} mm/s`).join(', ')}.`);
  }

  let last = 0;
  function move(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    amount += (goal - amount) * (1 - Math.exp(-dt / 0.14));
    if (Math.abs(goal - amount) < 0.002) amount = goal;
    draw();
    if (amount !== goal) requestAnimationFrame(move);
  }
  toggle.onclick = () => {
    goal = goal ? 0 : 1;
    toggle.setAttribute('aria-pressed', String(goal === 1));
    $('speedNote').textContent = goal
      ? 'Lined up. Counted per millimeter, both speeds give the same answer, because it is the same surface.'
      : 'Not lined up. The same surface looks like two different ones, because a faster finger crosses the ridges faster.';
    if (calm.matches) { amount = goal; draw(); return; }
    last = performance.now();
    requestAnimationFrame(move);
  };
  onResize(canvas, draw);
}
