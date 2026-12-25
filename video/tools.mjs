import { spawnSync } from 'node:child_process';
import { existsSync, globSync, readFileSync } from 'node:fs';

export const { fade, scenes } = JSON.parse(readFileSync('video/scenes.json', 'utf8'));
export const LENGTH = scenes.at(-1).end;
export const lines = scenes.flatMap((s) => s.lines);

// Winget adds FFmpeg to PATH only for programs started afterwards, so look in its folder too.
const packages = `${process.env.LOCALAPPDATA ?? ''}/Microsoft/WinGet/Packages`.replaceAll('\\', '/');
const found = existsSync(packages) ? globSync('Gyan.FFmpeg*/**/bin/ffmpeg.exe', { cwd: packages })[0] : undefined;
const folder = found && `${packages}/${found.replaceAll('\\', '/').replace('ffmpeg.exe', '')}`;

/** Runs a program, stops on failure, and returns everything it printed. */
export function run(name, args) {
  const program = folder && name.startsWith('ff') ? `${folder}${name}.exe` : name;
  const { status, stdout, stderr, error } = spawnSync(program, args, { encoding: 'utf8', maxBuffer: 1e9 });
  if (error) throw new Error(`${name} did not start. Is it installed? ${error.message}`);
  if (status) throw new Error(`${name} failed:\n${stderr.slice(-1500)}`);
  return stdout + stderr;
}
export const ffmpeg = (...args) => run('ffmpeg', ['-y', '-hide_banner', ...args.flat().map(String)]);
export const seconds = (file) => +run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);

/** The stretches of talking in a recording, as [start, end] in seconds. Pauses shorter than a second stay inside a stretch. */
export function talking(file) {
  const log = ffmpeg('-i', file, '-af', 'silencedetect=noise=-38dB:d=1', '-f', 'null', '-'), end = seconds(file);
  const starts = [...log.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Math.max(0, +m[1])), ends = [...log.matchAll(/silence_end: ([\d.]+)/g)].map((m) => +m[1]);
  const quiet = starts.map((s, i) => [s, ends[i] ?? end]);
  return [...quiet, [end, end]].map(([s], i) => [i ? quiet[i - 1][1] : 0, s]).filter(([a, b]) => b - a > 0.25);
}
