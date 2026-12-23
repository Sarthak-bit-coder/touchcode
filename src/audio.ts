import { PER_TYPE } from './sim/neurons.ts';
import type { Train } from './sim/scan.ts';

let audio: AudioContext | undefined;

export const isOn = () => audio?.state === 'running';

/** Browsers only allow sound after a click, so call this from one. */
export async function setSound(on: boolean) {
  audio ??= new AudioContext();
  await (on ? audio.resume() : audio.suspend());
}

/** A soft click per spike, like the audio monitor in a nerve lab. Lower pitch = slower neuron type. */
export function click(neuron: number, delay: number) {
  if (!audio || audio.state !== 'running') return;
  const start = audio.currentTime + delay;
  const tone = audio.createOscillator(), volume = audio.createGain();
  tone.frequency.value = [220, 520, 1300][Math.floor(neuron / PER_TYPE)];
  volume.gain.setValueAtTime(0.025, start);
  volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.015);
  tone.connect(volume).connect(audio.destination);
  tone.start(start);
  tone.stop(start + 0.02);
}

/** Play recorded spikes `slow` times slower than real life. */
export const play = (trains: Train[], slow: number) => trains.forEach((train, i) => train.t.forEach((t) => click(i, t * slow)));
