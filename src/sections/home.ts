import { $, begin, calm, drawFinger, drawRaster, drawSurface, onResize, percent, restOn } from '../canvas.ts';
import model from '../model.json';
import { predict } from '../nn/network.ts';
import { makeRng } from '../sim/random.ts';
import { features, TRAIN_SPEED } from '../sim/readouts.ts';
import { scan, WINDOW } from '../sim/scan.ts';
import { height, makeTexture, TEXTURES } from '../sim/textures.ts';

const SLOW = 8; // times slower than real touch, like the demo below
const HOLD = 0.25; // simulated seconds the answer stays up
const ORDER = [3, 1, 6, 0, 5, 2, 4, 7]; // texture order, so neighbors look different

/** The three pictures on the home page: a finger, its spikes and the AI's answer, all from the real model. */
export function initHome() {
  const finger = $<HTMLCanvasElement>('homeFinger'), spikes = $<HTMLCanvasElement>('homeSpikes'), pause = $('homePause');
  let turn = 0, time = WINDOW, last = 0, playing = !calm.matches, visible = false, running = false;
  const touch = () => {
    const kind = ORDER[turn % ORDER.length], id = 70_000_000 + kind; // a surface the network never trained on
    const texture = makeTexture(kind, makeRng(id));
    const trains = scan(texture, TRAIN_SPEED, 1, id + 500_000);
    const probs = predict(model, features(trains, 'corrected'));
    const sure = Math.max(...probs);
    return { kind, texture, trains, guess: probs.indexOf(sure), sure };
  };
  let now = touch();

  function draw() {
    const t = Math.min(time, WINDOW);
    const { g, w, h } = begin(finger);
    const scale = w / 11; // 11 mm of surface in view
    const surface = (px: number) => h * 0.76 - 9 * height(now.texture, TRAIN_SPEED * t + (px - w / 2) / scale);
    drawSurface(g, w, h, surface);
    drawFinger(g, w / 2, h * 0.76 - 6, 56, now.trains, t);
    drawRaster(spikes, now.trains.map((train) => ({ ...train, t: train.t.filter((s) => s <= t) })), WINDOW);
    const done = time >= WINDOW;
    $('homeAnswer').textContent = done ? TEXTURES[now.guess].name : 'Reading';
    $('homeSure').textContent = done
      ? `${percent(now.sure)} sure. ${now.guess === now.kind ? 'It is right.' : `It is wrong: this was ${TEXTURES[now.kind].name.toLowerCase()}.`}`
      : 'The answer comes after half a second of touch.';
  }

  function frame(at: number) {
    running = playing && visible;
    if (!running) return;
    time += Math.min(0.05, (at - last) / 1000) / SLOW;
    last = at;
    if (time > WINDOW + HOLD) { turn++; now = touch(); time = 0; }
    draw();
    requestAnimationFrame(frame);
  }
  const start = () => {
    pause.textContent = playing ? 'Pause' : 'Play';
    if (running || !playing || !visible) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  };
  pause.onclick = () => { playing = !playing; start(); };
  onResize(finger, draw);
  onResize(spikes, draw);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; start(); }).observe(finger);
  start();
}
