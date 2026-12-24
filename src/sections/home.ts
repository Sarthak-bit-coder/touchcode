import { $, begin, calm, drawBlock, drawFinger, drawRaster, makeRide, onResize, percent, sag } from '../canvas.ts';
import { edge, paint, sink } from '../material.ts';
import model from '../model.json';
import { predict } from '../nn/network.ts';
import { makeRng } from '../sim/random.ts';
import { features, TRAIN_SPEED } from '../sim/readouts.ts';
import { scan, WINDOW } from '../sim/scan.ts';
import { makeTexture, TEXTURES } from '../sim/textures.ts';

const SLOW = 8; // times slower than real touch, like the demo below
const HOLD = 0.25; // simulated seconds the answer stays up
const ORDER = [1, 6, 4, 0, 2, 5, 3, 7]; // texture order, so neighbors look different

/** The three pictures on the home page: a finger, its spikes and the AI's answer, all from the real model. */
export function initHome() {
  const finger = $<HTMLCanvasElement>('homeFinger'), spikes = $<HTMLCanvasElement>('homeSpikes'), pause = $('homePause');
  const ride = makeRide();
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
  let block: { canvas: HTMLCanvasElement; of: typeof now; width: number } | undefined;

  function draw(real = 0) {
    const t = Math.min(time, WINDOW);
    const { g, w, h } = begin(finger);
    const scale = w / 11; // 11 mm of surface in view
    const left = -w / 2 / scale, top = h * 0.78; // the block starts half a view before the finger, mm
    if (block?.of !== now || block.width !== w) {
      block = { canvas: paint(now.kind, now.texture, w + TRAIN_SPEED * WINDOW * scale, h, scale, top, 56, left), of: now, width: w };
    }
    const dent = sink(now.kind, 1), front = (px: number) => edge(now.texture, top, TRAIN_SPEED * t + (px - w / 2) / scale);
    const pose = ride(front, w / 2, time < WINDOW ? TRAIN_SPEED : 0, real);
    drawBlock(g, block.canvas, -TRAIN_SPEED * t * scale, w + TRAIN_SPEED * WINDOW * scale, h, w / 2, dent, pose.lean);
    drawFinger(g, w / 2, (px) => front(px) + sag(px - w / 2, dent, pose.lean), { ...pose, y: pose.y + dent }, 6, now.trains, t);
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
    const real = Math.min(0.05, (at - last) / 1000);
    time += real / SLOW;
    last = at;
    if (time > WINDOW + HOLD) { turn++; now = touch(); time = 0; }
    draw(real);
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
  onResize(finger, () => draw());
  onResize(spikes, () => draw());
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; start(); }).observe(finger);
  start();
}
