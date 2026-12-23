import { isOn, play, setSound } from '../audio.ts';
import { $, drawRaster, onResize } from '../canvas.ts';
import model from '../model.json';
import { predict } from '../nn/network.ts';
import { PER_TYPE, TYPES } from '../sim/neurons.ts';
import { makeRng } from '../sim/random.ts';
import { features } from '../sim/readouts.ts';
import { scan, WINDOW, type Train } from '../sim/scan.ts';
import { makeTexture, TEXTURES } from '../sim/textures.ts';

const ROUNDS = 5;
const SPEEDS = [60, 80, 100, 120, 160]; // mostly speeds the AI never trained on, so it can lose too

export function initGame() {
  const canvas = $<HTMLCanvasElement>('gameRaster'), choices = $('choices'), next = $<HTMLButtonElement>('next');
  let trains: Train[] = [], answer = 0, round = 0, you = 0, ai = 0;
  const pick = (n: number) => Math.floor(Math.random() * n);

  function deal() {
    round++;
    answer = pick(TEXTURES.length);
    const seed = 80_000_000 + pick(1_000_000), speed = SPEEDS[pick(SPEEDS.length)];
    trains = scan(makeTexture(answer, makeRng(seed)), speed, 1, seed);
    drawRaster(canvas, trains, WINDOW);
    const rate = (group: number) => Math.round(trains.slice(group * PER_TYPE, (group + 1) * PER_TYPE).reduce((a, t) => a + t.t.length, 0) / PER_TYPE / WINDOW);
    canvas.setAttribute('aria-label', `Mystery spikes. Average firing per second: ${TYPES.map((t, i) => `${t} ${rate(i)}`).join(', ')}.`);
    const options = new Set([answer]);
    while (options.size < 4) options.add(pick(TEXTURES.length));
    choices.innerHTML = [...options].sort((a, b) => a - b).map((i) => `<button type="button" data-i="${i}">${TEXTURES[i].name}</button>`).join('');
    $('round').textContent = `Round ${round} of ${ROUNDS}. The finger is moving at ${speed} mm/s.`;
    $('reveal').textContent = 'Which texture made these spikes?';
    next.hidden = true;
    $('share').hidden = true;
  }

  choices.onclick = (e) => {
    const button = (e.target as HTMLElement).closest('button');
    if (!button || button.disabled) return;
    const mine = +button.dataset.i!;
    const probs = predict(model, features(trains, 'corrected'));
    const theirs = probs.indexOf(Math.max(...probs));
    if (mine === answer) you++;
    if (theirs === answer) ai++;
    choices.querySelectorAll('button').forEach((b) => {
      b.disabled = true;
      if (+b.dataset.i! === answer) b.classList.add('answer');
    });
    const name = (i: number) => TEXTURES[i].name.toLowerCase();
    $('reveal').textContent = `${mine === answer ? 'Right' : 'Not quite'}: it was ${name(answer)}. The AI said ${name(theirs)}${theirs === answer ? ' too' : ', so it missed'}. Score: you ${you}, AI ${ai}.`;
    if (round === ROUNDS) {
      $('reveal').textContent += ` ${you > ai ? 'You beat the AI.' : you === ai ? 'A tie.' : 'The AI wins this time.'}`;
      $('share').hidden = false;
    }
    next.textContent = round === ROUNDS ? 'Play again' : 'Next round';
    next.hidden = false;
    next.focus();
  };
  next.onclick = () => {
    if (round === ROUNDS) round = you = ai = 0;
    deal();
    choices.querySelector('button')!.focus();
  };
  $('listen').onclick = async () => {
    const before = isOn();
    await setSound(true);
    play(trains, 4); // two seconds
    if (!before) setTimeout(() => { if ($('sound').getAttribute('aria-pressed') !== 'true') setSound(false); }, 2300);
  };
  $('share').onclick = async () => {
    const text = `I scored ${you} out of ${ROUNDS} reading touch from nerve spikes. The AI got ${ai}. Try it: ${location.href.split('#')[0]}#game`;
    try {
      await navigator.clipboard.writeText(text);
      $('shared').textContent = 'Copied. Paste it anywhere.';
    } catch {
      $('shared').textContent = text; // copying was blocked, so show it to copy by hand
    }
  };
  deal();
  onResize(canvas, () => drawRaster(canvas, trains, WINDOW));
}
