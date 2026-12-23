import { $, begin, calm, COLORS, INK, onResize } from '../canvas.ts';
import { izhikevich } from '../sim/neurons.ts';
import { height } from '../sim/textures.ts';

const SPEED = 20; // mm/s, slow enough for this neuron to mark every ridge
const GAIN = 14; // input current per unit of height, chosen by us
const LOOP = 4; // simulated seconds
const shown = (w: number) => (w < 600 ? 0.25 : 0.5); // seconds in view, fewer on a phone so pulses stay apart
const SLOW = 6;

export function initNerve() {
  const canvas = $<HTMLCanvasElement>('pulses');
  const texture = [1.3, -0.43, 0.26].map((amp, i) => ({ freq: 0.5 * (2 * i + 1), amp, phase: Math.PI / 2 })); // a coarse grating: square ridges 2 mm apart
  const skin = (t: number) => height(texture, SPEED * t);
  const spikes = izhikevich((ms) => GAIN * Math.max(0, skin(ms / 1000)), LOOP * 1000).map((ms) => ms / 1000);

  function draw(start: number) {
    const { g, w, h } = begin(canvas);
    const rows = ['Skin movement', 'Neuron spikes', 'Nerve pulses'], rowH = h / 3;
    const px = (t: number) => ((t - start) / shown(w)) * w;
    rows.forEach((name, i) => {
      g.font = '700 15px Atkinson, sans-serif';
      g.fillStyle = INK;
      g.fillText(name, 0, i * rowH + 12);
      g.strokeStyle = '#c9cec8';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(0, (i + 0.65) * rowH); g.lineTo(w, (i + 0.65) * rowH); g.stroke();
    });
    g.strokeStyle = INK;
    g.lineWidth = 2;
    g.beginPath();
    for (let x = 0; x <= w; x += 2) g.lineTo(x, rowH * 0.65 - skin(start + (x / w) * shown(w)) * rowH * 0.17);
    g.stroke();
    for (const t of spikes) {
      const x = px(t);
      if (x < -20 || x > w + 20) continue;
      g.fillStyle = COLORS.SA1;
      g.fillRect(x - 1.5, rowH * 1.28, 3, rowH * 0.37);
      // One pulse per spike: down, then an equal up, so no charge is left behind. Drawn far wider than real pulses.
      g.strokeStyle = COLORS.RA;
      g.lineWidth = 2.5;
      const y = rowH * 2.65, a = rowH * 0.24, half = Math.max(1.5, w * 0.003);
      g.beginPath();
      g.moveTo(x - half, y); g.lineTo(x - half, y + a); g.lineTo(x, y + a); g.lineTo(x, y - a); g.lineTo(x + half, y - a); g.lineTo(x + half, y);
      g.stroke();
    }
  }

  let at = 0, last = 0, running = false;
  function frame(now: number) {
    if (!running) return;
    at = (at + Math.min(0.05, (now - last) / 1000) / SLOW) % (LOOP - 0.5);
    last = now;
    draw(at);
    requestAnimationFrame(frame);
  }
  onResize(canvas, () => draw(at));
  new IntersectionObserver(([e]) => { // rest while off screen
    const go = e.isIntersecting && !calm.matches;
    if (go && !running) { last = performance.now(); requestAnimationFrame(frame); }
    running = go;
  }).observe(canvas);
}
