// Checks the finished video and saves 10 stills to video/out/stills.png. Fails if anything is off.
import { readFileSync, statSync } from 'node:fs';
import { ffmpeg, LENGTH, lines, run, seconds } from './tools.mjs';

const file = process.argv[2] ?? 'video/out/touchcode-demo.mp4', problems = [];
const check = (ok, text) => { console.log(ok ? 'ok ' : 'BAD', text); if (!ok) problems.push(text); };
const long = seconds(file), size = statSync(file).size / 1e6;
check(long >= 85 && long <= 90, `${long.toFixed(2)} seconds long`);
check(size < 200, `${size.toFixed(0)} MB`);
const streams = JSON.parse(run('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', file])).streams, [v, a] = ['video', 'audio'].map((t) => streams.find((s) => s.codec_type === t));
check(v.codec_name === 'h264' && a.codec_name === 'aac' && v.width === 1920 && v.height === 1080 && v.r_frame_rate === '30/1', `${v.width}x${v.height}, ${v.r_frame_rate} frames a second, ${v.codec_name} and ${a.codec_name}`);
const heard = ffmpeg('-i', file, '-af', 'silencedetect=noise=-45dB:d=2,ebur128=peak=true', '-f', 'null', '-');
check(!/silence_start/.test(heard), `no silence of 2 seconds or more ${[...heard.matchAll(/silence_start: [\d.]+|silence_duration: [\d.]+/g)].join(', ')}`);
const loud = +heard.split('Summary:')[1].match(/I:\s+(-[\d.]+)/)[1], peak = +heard.split('Summary:')[1].match(/Peak:\s+(-?[\d.]+)/)[1];
check(Math.abs(loud + 16) < 1.5 && peak < -0.5, `loudness ${loud} LUFS, loudest moment ${peak} dB`);
const black = ffmpeg('-i', file, '-vf', 'blackdetect=d=0.1', '-an', '-f', 'null', '-');
check(!/black_start/.test(black), 'no black frames');
// Every score spoken must be one the experiment measured, in the order the script says them.
const { speed, speeds } = JSON.parse(readFileSync('public/results.json', 'utf8')), score = (kind, mm) => String(Math.round(speed[kind][speeds.indexOf(mm)].mean * 100));
const said = lines.flatMap((l) => l.say.match(/\d+/g) ?? []), real = [score('corrected', 120), score('count', 120), score('corrected', 160)];
check(said.join() === real.join(), `spoken numbers ${said} match results.json ${real}`);
const stills = [2.5, 11, 18, 23.5, 31, 40, 50, 59, 70, 80, 84, 87];
ffmpeg(stills.flatMap((t) => ['-ss', Math.min(t, LENGTH - 0.2), '-i', file]), '-filter_complex', `${stills.map((_, i) => `[${i}:v]trim=end_frame=1,scale=640:360[s${i}]`).join(';')};${stills.map((_, i) => `[s${i}]`).join('')}xstack=inputs=${stills.length}:layout=${stills.map((_, i) => `${(i % 3) * 640}_${Math.floor(i / 3) * 360}`).join('|')}`, '-frames:v', 1, 'video/out/stills.png');
process.exit(problems.length ? 1 : 0);
