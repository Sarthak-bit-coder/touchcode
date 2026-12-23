// Lets a visitor feel the surface: phones that can vibrate buzz, and every device plays a hum. Both chosen by us.
import { context, rest } from './audio.ts';
import { height, type Texture } from './sim/textures.ts';

export const RAISE = 6; // the hum is this many times higher than the real vibration, so small speakers can play it
const SPAN = 480; // mm of surface in one loop of the hum
const RATE = 22050; // samples a second
const CHUNK = 200; // ms between buzz patterns
const SHORTEST = 10; // ms, a guess at the shortest buzz a phone can make

let hum: { source: AudioBufferSourceNode; volume: GainNode; of: Texture } | undefined;
let feeling = false, buzzed = 0;
export const isFeeling = () => feeling;

/**
 * Buzz once for each bump about to pass under the finger: [on, off, on ...] in ms, as navigator.vibrate wants.
 * A motor is only on or off, so it runs while the finger climbs steeply: more than 0.5 / force in the next 0.25 mm.
 * Flat tile stays still until a gap, and paper almost always does.
 */
export function buzz(texture: Texture, at: number, mmPerMs: number, force: number, ms = CHUNK): number[] {
  const pattern = [0], ahead = 0.25 * Math.sign(mmPerMs);
  for (let t = 0; t < ms; t += SHORTEST) {
    const x = at + mmPerMs * t, on = force * (height(texture, x + ahead) - height(texture, x)) > 0.5;
    if (on !== (pattern.length % 2 === 1)) pattern.push(0);
    pattern[pattern.length - 1] += SHORTEST;
  }
  return pattern.length === 1 && !pattern[0] ? [] : pattern;
}

/** The surface itself as sound: one loop of heights, played faster when the finger moves faster. */
function start(texture: Texture) {
  const audio = context(), length = RATE, buffer = audio.createBuffer(1, length, RATE), data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    const x = (i / length) * SPAN, blend = Math.max(0, (x - SPAN + 10) / 10); // the last 10 mm fade into the start, so the loop has no click
    data[i] = 0.3 * (height(texture, x) * (1 - blend) + (blend && height(texture, x - SPAN) * blend));
  }
  const source = audio.createBufferSource(), volume = audio.createGain();
  source.buffer = buffer;
  source.loop = true;
  volume.gain.value = 0;
  source.connect(volume).connect(audio.destination);
  source.start();
  return { source, volume, of: texture };
}

/** Call on every frame while the finger is on screen. `speed` is in mm/s and `slow` is how much the picture is slowed. */
export function feelSurface(texture: Texture, at: number, speed: number, force: number, slow: number) {
  if (!feeling) return;
  const real = Math.abs(speed);
  if (real < 3) return quiet();
  if (hum?.of !== texture) {
    hum?.source.stop();
    hum = start(texture);
  }
  const now = context().currentTime;
  hum.source.playbackRate.setTargetAtTime((real * RAISE) / SPAN, now, 0.03);
  hum.volume.gain.setTargetAtTime(0.35 * force, now, 0.03);
  const ms = performance.now();
  if (ms - buzzed < CHUNK) return;
  buzzed = ms;
  // A little longer than the wait for the next pattern, so a late frame leaves no gap.
  navigator.vibrate?.(buzz(texture, at, speed / slow / 1000, force, CHUNK + 60));
}

/** Silence now, but stay ready: the finger stopped, or it is out of sight. */
export function quiet() {
  if (!hum && !buzzed) return;
  hum?.volume.gain.setTargetAtTime(0, context().currentTime, 0.02);
  if (buzzed) navigator.vibrate?.(0);
  buzzed = 0;
}

/** Browsers only allow sound and buzzing after a click, so call this from one. */
export async function setFeeling(on: boolean) {
  feeling = on;
  if (on) return context().resume();
  quiet();
  hum?.source.stop();
  hum = undefined;
  await rest();
}
