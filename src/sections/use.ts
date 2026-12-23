import { $, drawRaster, onResize, percent } from '../canvas.ts';
import model from '../model.json';
import { predict } from '../nn/network.ts';
import { feelRecording, finest, parseRecording, sampleCsv } from '../recording.ts';
import { features, TRAIN_SPEED } from '../sim/readouts.ts';
import { WINDOW, type Train } from '../sim/scan.ts';
import { TEXTURES } from '../sim/textures.ts';

const MAX_BYTES = 20_000_000;

export function initUse() {
  const canvas = $<HTMLCanvasElement>('useRaster'), speedInput = $<HTMLInputElement>('useSpeed'), fileInput = $<HTMLInputElement>('useFile');
  let text = '', name = '', trains: Train[] = [];

  const fail = (why: string) => {
    canvas.hidden = true;
    $('useAnswer').textContent = 'This recording cannot be read';
    $('useWhy').textContent = why;
  };

  function read() {
    if (!text) return;
    const speed = speedInput.valueAsNumber;
    if (!(speed >= 20 && speed <= 200)) return fail('Enter a finger speed from 20 to 200 mm/s.');
    try {
      const recording = parseRecording(text);
      trains = feelRecording(recording, speed);
      const probs = predict(model, features(trains, 'corrected')), sure = Math.max(...probs);
      $('useAnswer').textContent = `Feels most like ${TEXTURES[probs.indexOf(sure)].name.toLowerCase()} (${percent(sure)}\u00a0sure)`;
      $('useWhy').textContent = `${name}: ${Math.round(recording.rate).toLocaleString('en-US')} readings a second. At ${speed} mm/s, that can show ridges ${finest(recording.rate, speed).toFixed(2)} mm apart or wider. Anything finer is lost. The AI always picks the closest of its eight textures, even for a surface it has never met.`;
      canvas.hidden = false;
      canvas.setAttribute('aria-label', `Spikes the model neurons made from ${name}: ${trains.reduce((a, t) => a + t.t.length, 0)} in half a second.`);
      drawRaster(canvas, trains, WINDOW);
    } catch (e) {
      fail((e as Error).message);
    }
  }

  fileInput.onchange = async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    text = '';
    if (file.size > MAX_BYTES) return fail('This file is over 20 MB. A few seconds of touch is enough.');
    text = await file.text() || ' ';
    name = file.name;
    read();
  };
  speedInput.onchange = read;
  $('useSample').onclick = () => {
    text = sampleCsv();
    name = 'Simulated sample of a weave';
    speedInput.value = String(TRAIN_SPEED);
    fileInput.value = '';
    read();
  };
  onResize(canvas, () => { if (!canvas.hidden) drawRaster(canvas, trains, WINDOW); });
}
