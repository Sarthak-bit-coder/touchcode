import './style.css';
import { click, isOn, setSound } from './audio.ts';
import { $, begin, calm, drawBlock, drawFinger, drawRaster, makeRide, sag } from './canvas.ts';
import { feelSurface, isFeeling, quiet, setFeeling } from './feel.ts';
import { BUMP, edge, paint, sink } from './material.ts';
import model from './model.json';
import { predict } from './nn/network.ts';
import { initDraw } from './sections/draw.ts';
import { initFinger3d } from './sections/finger3d.ts';
import { initGame } from './sections/game.ts';
import { initHome } from './sections/home.ts';
import { initNerve } from './sections/nerve.ts';
import { initNeurons } from './sections/neurons.ts';
import { initResults } from './sections/results.ts';
import { initSpeed } from './sections/speed.ts';
import { initUse } from './sections/use.ts';
import { DT, makeFinger, step, type NeuronType } from './sim/neurons.ts';
import { makeRng } from './sim/random.ts';
import { features } from './sim/readouts.ts';
import { press, WINDOW, type Train } from './sim/scan.ts';
import { height, makeTexture, TEXTURES, type Texture } from './sim/textures.ts';

const SLOW = 8; // the page runs this many times slower than real touch
const MIN_SPEED = 30, MAX_SPEED = 200; // mm/s, the speeds this AI practiced on (src/train.ts)
const TURN = 0.012; // simulated seconds to change direction, about 0.1 s on screen
const FADE = 0.35; // seconds for one surface to become the next
const stage = $<HTMLCanvasElement>('stage'), raster = $<HTMLCanvasElement>('raster'), cardRaster = $<HTMLCanvasElement>('cardRaster'), model3d = $<HTMLCanvasElement>('finger3d');
const textures = $('texture');
const forceInput = $<HTMLInputElement>('force'), speedInput = $<HTMLInputElement>('speed');

// ---- State ----
const rng = makeRng(7);
const finger = makeFinger();
const trains: Train[] = finger.map(() => ({ t: [], x: [] }));
// What the AI gets: the same spikes, without those from a finger that is still or slower than the AI practiced on.
// A still finger puts every spike in one place, which looks like a perfect rhythm at every spacing.
const judged: Train[] = finger.map(() => ({ t: [], x: [] }));
const skin: { t: number; s: number; mm: number }[] = []; // mm: how far the finger moved in this step, 0 when too slow to judge
let kind = 0, force = 1, steadySpeed = 80;
let texture: Texture;
let block: { canvas: HTMLCanvasElement; of: Texture; size: string } | undefined; // the painted surface
let before: HTMLCanvasElement | undefined; // the surface being replaced, while it fades
let fade = 1; // 0 = still the old surface, 1 = fully the new one
let dent = 0; // px the surface sinks under the finger
const ride = makeRide();
let steady = !calm.matches;
let heading = 1; // steady scan direction
let time = 0, travel = 0; // simulated seconds, and mm moved in total
let at = 8, target = 8; // finger position and where the hand wants it, mm
let velocity = 0; // mm/s, negative when moving left
let only: NeuronType | undefined; // show one neuron type in the second raster

const DEPTH = 84; // px of the surface's top in view
const span = () => (stage.clientWidth < 600 ? 14 : 28); // mm of surface on screen

// ---- Simulation ----
/** Run the same neurons as the experiment for `steps` steps of DT. */
function advance(steps: number, sound = true) {
  const from = at, seconds = steps * DT;
  if (steady) {
    // Slow down and turn near each end, as a hand does, instead of bouncing.
    const edge = span() * 0.08 + steadySpeed * TURN;
    if (at > span() - edge) heading = -1;
    if (at < edge) heading = 1;
    velocity += (heading * steadySpeed - velocity) * (1 - Math.exp(-seconds / TURN));
    at = Math.max(0, Math.min(span(), at + velocity * seconds));
    target = at;
  } else {
    // The finger follows the hand, but never faster than MAX_SPEED.
    const most = MAX_SPEED * seconds;
    at += Math.max(-most, Math.min(most, (target - at) * (1 - Math.exp(-seconds * 80))));
    velocity = (at - from) / seconds;
  }
  const fast = Math.abs(velocity) >= 0.9 * MIN_SPEED; // a little slack, because a hand is never perfectly steady
  for (let i = 1; i <= steps; i++) {
    time += DT;
    travel += Math.abs(at - from) / steps;
    const s = press(force, height(texture, from + ((at - from) * i) / steps), rng());
    skin.push({ t: time, s: s - force, mm: fast ? Math.abs(at - from) / steps : 0 });
    finger.forEach((n, j) => {
      if (!step(n, s, rng)) return;
      for (const train of fast ? [trains[j], judged[j]] : [trains[j]]) { train.t.push(time); train.x.push(travel); }
      if (sound) click(j, (i / steps) * seconds * SLOW);
    });
  }
  const old = time - WINDOW;
  for (const train of [...trains, ...judged]) {
    const drop = train.t.findIndex((t) => t > old);
    const n = drop < 0 ? train.t.length : drop;
    train.t.splice(0, n); train.x.splice(0, n);
  }
  skin.splice(0, Math.max(0, skin.findIndex((p) => p.t > old)));
}

// ---- Drawing ----
function drawStage(real: number) {
  const { g, w, h } = begin(stage);
  const scale = w / span(), top = h * 0.76, size = `${w} ${h} ${devicePixelRatio}`;
  if (block?.of !== texture || block.size !== size) { // painting is slow, so only when something changed
    before = block?.size === size ? block.canvas : undefined;
    fade = before && !calm.matches ? 0 : 1;
    block = { canvas: paint(kind, texture, w, h, scale, top, DEPTH), of: texture, size };
  }
  fade = Math.min(1, fade + real / FADE);
  if (before && fade < 1) g.drawImage(before, 0, 0, w, h);
  g.globalAlpha = fade;
  dent += (sink(kind, force) - dent) * (calm.matches ? 1 : 1 - Math.exp(-real / 0.1));
  const x = at * scale, front = (px: number) => edge(texture, top, px / scale), pose = ride(front, x, velocity, real);
  drawBlock(g, block.canvas, 0, w, h, x, dent, pose.lean);
  g.globalAlpha = 1;

  let press = force * 6; // pressing harder squashes the rubber
  // While feeling, the finger also shakes with the skin, drawn at the size of the bumps.
  if (isFeeling() && !calm.matches && Math.abs(velocity) > 3) press -= (skin.at(-1)?.s ?? 0) * BUMP * 0.3;
  drawFinger(g, x, (px) => front(px) + sag(px - x, dent, pose.lean), { ...pose, y: pose.y + dent }, press, trains, time);
}

// ---- AI guess ----
function showGuess() {
  $('state').textContent = Math.abs(velocity) < 3 ? 'Still' : `${Math.round(Math.abs(velocity))} mm/s`;
  stage.setAttribute('aria-valuemax', String(span()));
  stage.setAttribute('aria-valuenow', at.toFixed(0));
  // It practiced on half a second of steady sliding, so it needs enough surface, and not all of it in one quick flick.
  const good = skin.filter((p) => p.mm);
  if (good.length < skin.length / 4 || good.reduce((sum, p) => sum + p.mm, 0) < 0.8 * MIN_SPEED * WINDOW) {
    $('verdict').textContent = `No new guess yet. Keep sliding, at ${MIN_SPEED} mm/s or faster.`;
    return;
  }
  const probs = predict(model, features(judged, 'corrected'));
  const top = probs.map((p, i) => ({ p, i })).sort((a, b) => b.p - a.p).slice(0, 3);
  top.forEach(({ p, i }, row) => { // the rows stay put, so the bars can glide to their new length
    const [name, percent, bar] = $('guess').children[row].children as unknown as HTMLElement[];
    name.textContent = TEXTURES[i].name;
    percent.textContent = `${Math.round(p * 100)}%`;
    bar.style.setProperty('--p', String(p));
  });
  const name = TEXTURES[kind].name.toLowerCase();
  $('verdict').textContent = top[0].i === kind ? `Right. The finger is on ${name}.` : `Not this time. The finger is on ${name}.`;
}

// ---- Controls ----
/** Feel half a second of the new surface at once, so spikes and guess never mix two textures. */
function feel() {
  for (const train of [...trains, ...judged]) { train.t.length = 0; train.x.length = 0; }
  const now = { steady, at, heading, target, velocity };
  steady = true;
  velocity = heading * steadySpeed;
  for (let i = 0; i < 100; i++) advance(WINDOW / DT / 100, false);
  ({ steady, at, heading, target, velocity } = now); // the finger on screen has not moved
  showGuess();
}

function setTexture(next: number) {
  kind = next;
  texture = makeTexture(kind, makeRng(90_000_000 + kind)); // a surface the network never trained on
  textures.querySelectorAll('input')[kind].checked = true;
  raster.setAttribute('aria-label', `Live skin vibration and spikes from 8 SA1, 8 RA and 8 PC model neurons touching ${TEXTURES[kind].name.toLowerCase()}.`);
  feel();
}

function sync() {
  forceInput.value = String(force);
  speedInput.value = String(steadySpeed);
  $('forceOut').textContent = force.toFixed(2);
  $('speedOut').textContent = `${steadySpeed} mm/s`;
  $('steady').setAttribute('aria-pressed', String(steady));
  $('feel').setAttribute('aria-pressed', String(isFeeling()));
}

/** The link remembers texture, speed and force: #denim-80-100 means 80 mm/s at force 1.00. */
function save() {
  sync();
  history.replaceState(null, '', `#${TEXTURES[kind].id}-${steadySpeed}-${Math.round(force * 100)}`);
}

/** Read the link. Menu links such as #results are not settings, so they change nothing. */
function load() {
  const [, id, v, f] = location.hash.match(/^#([a-z-]+)-(\d+)-(\d+)$/) ?? [];
  const found = TEXTURES.findIndex((t) => t.id === id);
  if (found < 0) return;
  steadySpeed = Math.max(MIN_SPEED, Math.min(MAX_SPEED, +v));
  force = Math.max(0.5, Math.min(1.5, +f / 100));
  setTexture(found);
  sync();
}

textures.insertAdjacentHTML('beforeend', TEXTURES.map((t, i) => `<label><input type="radio" name="texture" value="${i}"><span></span>${t.name}</label>`).join(''));
textures.querySelectorAll('span').forEach((swatch, i) => swatch.append(paint(i, makeTexture(i, makeRng(90_000_000 + i)), 132, 84, 20, 84, 96, 0, 3.5)));
textures.onchange = (e) => { setTexture(+(e.target as HTMLInputElement).value); save(); };
$('random').onclick = () => { setTexture((kind + 1 + Math.floor(Math.random() * (TEXTURES.length - 1))) % TEXTURES.length); save(); };
forceInput.oninput = () => { force = +forceInput.value; save(); };
speedInput.oninput = () => { steadySpeed = +speedInput.value; steady = true; save(); };
$('steady').onclick = () => { steady = !steady; target = at; sync(); };
$('feel').onclick = async () => { await setFeeling(!isFeeling()); sync(); };
$('sound').onclick = async () => {
  await setSound(!isOn());
  $('sound').setAttribute('aria-pressed', String(isOn()));
};
$('controls').onsubmit = (e) => e.preventDefault();

const reach = (mm: number) => { steady = false; target = Math.max(0, Math.min(span(), mm)); sync(); };
const follow = (e: PointerEvent) => reach((e.offsetX / stage.clientWidth) * span());
stage.onpointerdown = (e) => { stage.setPointerCapture(e.pointerId); follow(e); };
stage.onpointermove = (e) => { if (stage.hasPointerCapture(e.pointerId)) follow(e); };
stage.onkeydown = (e) => {
  const move = { ArrowLeft: -2, ArrowDown: -2, ArrowRight: 2, ArrowUp: 2 }[e.key];
  if (!move) return;
  e.preventDefault();
  reach(target + move);
};
addEventListener('hashchange', load);

// ---- Run ----
setTexture(0);
sync();
load();
initHome();
initNeurons((type) => { only = type; });
const drawFinger3d = initFinger3d();
initGame();
initSpeed();
initResults();
initDraw();
initNerve();
initUse();

// The fingertip rests while neither it nor its spikes are on screen.
const seen = new Set<Element>();
const watcher = new IntersectionObserver((entries) => {
  const wasIdle = seen.size === 0;
  for (const e of entries) e.isIntersecting ? seen.add(e.target) : seen.delete(e.target);
  if (!seen.has(stage)) quiet();
  if (wasIdle && seen.size) { last = performance.now(); requestAnimationFrame(frame); }
});
let last = performance.now(), sinceGuess = 0, owed = 0;
function frame(now: number) {
  if (!seen.size) return;
  const real = Math.max(0, Math.min(0.05, (now - last) / 1000)); // after a hidden tab, carry on instead of catching up
  last = now;
  // Only whole steps run. The remainder waits for the next frame, so speed is right at any refresh rate.
  owed += real / SLOW / DT;
  const steps = Math.floor(owed);
  owed -= steps;
  at = Math.min(at, span()); // the strip gets shorter if the window narrows
  // With reduced motion, nothing scrolls until the visitor moves the finger.
  const resting = calm.matches && !steady && Math.abs(target - at) < 0.05;
  if (steps > 0 && !resting) advance(steps);
  if (resting) velocity = 0;
  if (seen.has(stage)) {
    drawStage(real);
    feelSurface(texture, at, velocity, force, SLOW);
  }
  if (seen.has(raster)) drawRaster(raster, trains, time, skin);
  if (seen.has(model3d)) drawFinger3d(trains, time, only, real);
  if (seen.has(cardRaster)) drawRaster(cardRaster, trains, time, [], only);
  sinceGuess += real;
  if (sinceGuess > 0.3) {
    sinceGuess = 0;
    showGuess();
  }
  requestAnimationFrame(frame);
}
[stage, raster, cardRaster, model3d].forEach((canvas) => watcher.observe(canvas));
document.addEventListener('visibilitychange', () => { if (document.hidden) quiet(); });
