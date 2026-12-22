import './style.css';
import model from './model.json';
import { predict } from './nn/network.ts';
import { DT, makeFinger, PER_TYPE, step, TYPES } from './sim/neurons.ts';
import { makeRng } from './sim/random.ts';
import { features } from './sim/readouts.ts';
import { press, WINDOW, type Train } from './sim/scan.ts';
import { height, makeTexture, TEXTURES, type Texture } from './sim/textures.ts';

const SLOW = 8; // the page runs this many times slower than real touch
const MAX_SPEED = 200; // mm/s
const COLORS = { SA1: '#0060a8', RA: '#b84300', PC: '#00705a' };
const INK = '#16191d', PAPER = '#f7f8f6', YELLOW = '#ffc61a';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const stage = $<HTMLCanvasElement>('stage'), raster = $<HTMLCanvasElement>('raster');
const textureInput = $<HTMLSelectElement>('texture');
const forceInput = $<HTMLInputElement>('force'), speedInput = $<HTMLInputElement>('speed');

// ---- State ----
const rng = makeRng(7);
const finger = makeFinger();
const trains: Train[] = finger.map(() => ({ t: [], x: [] }));
const skin: { t: number; s: number }[] = [];
let kind = 0, force = 1, steadySpeed = 80;
let texture: Texture;
let steady = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let heading = 1; // steady scan direction
let time = 0, travel = 0; // simulated seconds, and mm moved in total
let at = 8, target = 8; // finger position and where the hand wants it, mm
let speed = 0;
let audio: AudioContext | undefined;

const span = () => (stage.clientWidth < 600 ? 20 : 40); // mm of surface on screen

// ---- Simulation ----
/** Run the same neurons as the experiment for `seconds` of simulated time. */
function advance(seconds: number, sound = true) {
  const from = at;
  if (steady) {
    at += heading * steadySpeed * seconds;
    const edge = span() * 0.08;
    if (at > span() - edge) { at = span() - edge; heading = -1; }
    if (at < edge) { at = edge; heading = 1; }
    target = at;
  } else {
    // The finger follows the hand, but never faster than MAX_SPEED.
    const most = MAX_SPEED * seconds;
    at += Math.max(-most, Math.min(most, (target - at) * Math.min(1, seconds * 80)));
  }
  speed = Math.abs(at - from) / seconds;
  const steps = Math.max(1, Math.round(seconds / DT));
  for (let i = 1; i <= steps; i++) {
    time += DT;
    travel += Math.abs(at - from) / steps;
    const s = press(force, height(texture, from + ((at - from) * i) / steps), rng());
    skin.push({ t: time, s: s - force });
    finger.forEach((n, j) => {
      if (!step(n, s, rng)) return;
      trains[j].t.push(time);
      trains[j].x.push(travel);
      if (sound) click(j, (i / steps) * seconds * SLOW);
    });
  }
  const old = time - WINDOW;
  for (const train of trains) {
    const drop = train.t.findIndex((t) => t > old);
    const n = drop < 0 ? train.t.length : drop;
    train.t.splice(0, n); train.x.splice(0, n);
  }
  skin.splice(0, Math.max(0, skin.findIndex((p) => p.t > old)));
}

/** A soft click per spike, like the audio monitor in a nerve lab. Lower pitch = slower neuron type. */
function click(neuron: number, delay: number) {
  if (audio?.state !== 'running') return;
  const start = audio.currentTime + delay;
  const tone = audio.createOscillator(), volume = audio.createGain();
  tone.frequency.value = [220, 520, 1300][Math.floor(neuron / PER_TYPE)];
  volume.gain.setValueAtTime(0.025, start);
  volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.015);
  tone.connect(volume).connect(audio.destination);
  tone.start(start);
  tone.stop(start + 0.02);
}

// ---- Drawing ----
function begin(canvas: HTMLCanvasElement) {
  const w = canvas.clientWidth, h = canvas.clientHeight, ratio = devicePixelRatio;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const g = canvas.getContext('2d')!;
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, w, h);
  return { g, w, h };
}

function drawStage() {
  const { g, w, h } = begin(stage);
  const scale = w / span(), top = h * 0.7;
  const surface = (px: number) => top - 9 * height(texture, px / scale);
  const x = at * scale;
  const half = Math.min(58, w * 0.13);

  // The finger rests on the highest point beneath it, and sinks as you press.
  let y = Infinity;
  for (let px = x - half * 0.5; px <= x + half * 0.5; px += 2) y = Math.min(y, surface(px));
  y += force * 7;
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

  // One dot per neuron, filled at the moment it fires.
  finger.forEach((n, j) => {
    const row = Math.floor(j / PER_TYPE), col = j % PER_TYPE;
    const age = time - (trains[j].t.at(-1) ?? -1);
    g.beginPath();
    g.arc(x + ((col - 3.5) / 3.5) * half * 0.62, y - half * (0.62 + row * 0.36), 4.5, 0, 7);
    g.fillStyle = age < 0.003 ? COLORS[n.type] : PAPER;
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = COLORS[n.type];
    g.stroke();
  });

  g.fillStyle = INK;
  g.beginPath();
  g.moveTo(0, h);
  for (let px = 0; px <= w; px++) g.lineTo(px, surface(px));
  g.lineTo(w, h);
  g.fill();
}

function drawRaster() {
  const { g, w, h } = begin(raster);
  const left = 78, traceH = 70, rowH = (h - traceH - 26) / finger.length;
  const px = (t: number) => left + ((t - time + WINDOW) / WINDOW) * (w - left - 4);
  g.font = '700 15px Atkinson, sans-serif';
  g.textBaseline = 'middle';
  g.fillStyle = INK;
  g.fillText('Vibration', 0, traceH / 2);
  g.beginPath();
  for (const p of skin) g.lineTo(px(p.t), Math.max(2, Math.min(traceH - 2, traceH / 2 - p.s * 11)));
  g.strokeStyle = INK;
  g.lineWidth = 1.25;
  g.stroke();
  TYPES.forEach((type, row) => {
    const y = traceH + row * PER_TYPE * rowH;
    g.fillStyle = COLORS[type];
    g.fillText(type, 0, y + (PER_TYPE * rowH) / 2);
    for (let j = 0; j < PER_TYPE; j++) {
      for (const t of trains[row * PER_TYPE + j].t) g.fillRect(px(t), y + 4 + j * (rowH - 1), 2, rowH - 2.5);
    }
  });
  g.fillStyle = INK;
  g.font = '14px Atkinson, sans-serif';
  g.fillText('Half a second of touch, newest at right', left, h - 9);
}

// ---- AI guess ----
function showGuess() {
  $('state').textContent = speed < 3 ? 'Still' : `${Math.round(speed)} mm/s`;
  stage.setAttribute('aria-valuemax', String(span()));
  stage.setAttribute('aria-valuenow', at.toFixed(0));
  const oldest = Math.min(...trains.map((t) => t.x[0] ?? travel));
  if (travel - oldest < 8) { // too little surface felt to judge
    $('verdict').textContent = 'Keep the finger moving to get a new guess.';
    return;
  }
  const probs = predict(model, features(trains, 'corrected'));
  const top = probs.map((p, i) => ({ p, i })).sort((a, b) => b.p - a.p).slice(0, 3);
  $('guess').innerHTML = top.map(({ p, i }) =>
    `<li><span>${TEXTURES[i].name}</span><span>${Math.round(p * 100)}%</span><i style="--p:${p * 100}%"></i></li>`).join('');
  const name = TEXTURES[kind].name.toLowerCase();
  $('verdict').textContent = top[0].i === kind ? `Right. The finger is on ${name}.` : `Not this time. The finger is on ${name}.`;
}

// ---- Controls ----
/** Feel half a second of the new surface at once, so spikes and guess never mix two textures. */
function feel() {
  for (const train of trains) { train.t.length = 0; train.x.length = 0; }
  const wasSteady = steady;
  steady = true;
  for (let i = 0; i < 100; i++) advance(WINDOW / 80, false);
  steady = wasSteady;
  showGuess();
}

function setTexture(next: number) {
  kind = next;
  texture = makeTexture(kind, makeRng(90_000_000 + kind)); // a surface the network never trained on
  textureInput.value = String(kind);
  raster.setAttribute('aria-label', `Live skin vibration and spikes from 8 SA1, 8 RA and 8 PC model neurons touching ${TEXTURES[kind].name.toLowerCase()}.`);
  feel();
}

function sync() {
  forceInput.value = String(force);
  speedInput.value = String(steadySpeed);
  $('forceOut').textContent = force.toFixed(2);
  $('speedOut').textContent = `${steadySpeed} mm/s`;
  $('steady').setAttribute('aria-pressed', String(steady));
}

/** The link remembers texture, speed and force: #twill-80-100 means 80 mm/s at force 1.00. */
function save() {
  sync();
  history.replaceState(null, '', `#${TEXTURES[kind].id}-${steadySpeed}-${Math.round(force * 100)}`);
}

function load() {
  const [, id, v, f] = location.hash.match(/^#([a-z-]+)-(\d+)-(\d+)$/) ?? [];
  const found = TEXTURES.findIndex((t) => t.id === id);
  if (found >= 0) {
    steadySpeed = Math.max(20, Math.min(MAX_SPEED, +v));
    force = Math.max(0.5, Math.min(1.5, +f / 100));
  }
  setTexture(Math.max(0, found));
  sync();
}

textureInput.innerHTML = TEXTURES.map((t, i) => `<option value="${i}">${t.name}</option>`).join('');
textureInput.onchange = () => { setTexture(+textureInput.value); save(); };
$('random').onclick = () => { setTexture((kind + 1 + Math.floor(Math.random() * (TEXTURES.length - 1))) % TEXTURES.length); save(); };
forceInput.oninput = () => { force = +forceInput.value; save(); };
speedInput.oninput = () => { steadySpeed = +speedInput.value; steady = true; save(); };
$('steady').onclick = () => { steady = !steady; target = at; sync(); };
$('sound').onclick = () => {
  if (!audio) audio = new AudioContext();
  else if (audio.state === 'running') audio.suspend();
  else audio.resume();
  audio.onstatechange = () => $('sound').setAttribute('aria-pressed', String(audio!.state === 'running'));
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
load();
let last = performance.now(), sinceGuess = 0;
function frame(now: number) {
  const real = Math.min(0.05, (now - last) / 1000); // after a hidden tab, carry on instead of catching up
  last = now;
  if (real > 0) advance(real / SLOW);
  at = Math.min(at, span()); // the strip gets shorter if the window narrows
  drawStage();
  drawRaster();
  sinceGuess += real;
  if (sinceGuess > 0.3) {
    sinceGuess = 0;
    showGuess();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
