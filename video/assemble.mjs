// Joins the clips, captions and voice into video/out/touchcode-demo.mp4.
//   node video/assemble.mjs              uses the free Kokoro AI voice
//   node video/assemble.mjs my-voice.wav uses your recording
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { fade, ffmpeg, LENGTH, lines, run, scenes, seconds, talking } from './tools.mjs';

const mine = process.argv[2], OUT = 'video/out', WORK = `${OUT}/work`;
mkdirSync(WORK, { recursive: true });

// 1. The voice: one file per line.
const clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
writeFileSync(`${OUT}/voiceover-script.txt`, `Read each line, then stay quiet for 2 full seconds before the next one.\nIf you make a mistake, start the recording again.\n\n${lines.map((l, i) => `${String(i + 1).padStart(2)}.  ${clock(l.at)}  ${l.say}`).join('\n')}\n`);
// Each line keeps its own file, so only new or changed lines are spoken again.
const spokenFile = (say) => `${WORK}/kokoro-${createHash('sha1').update(say).digest('hex').slice(0, 12)}.wav`;
const unsaid = lines.filter((l) => !existsSync(spokenFile(l.say)));
if (unsaid.length) {
  const { KokoroTTS } = await import('kokoro-js'), voice = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'fp32', device: 'cpu' });
  for (const { say } of unsaid) await (await voice.generate(say.replaceAll('TouchCode', 'Touch Code'), { voice: 'af_heart' })).save(spokenFile(say));
}
const tidy = 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse';
let voices = lines.map((l, i) => { ffmpeg('-i', spokenFile(l.say), '-af', tidy, '-ar', 48000, '-ac', 1, `${WORK}/line-${i}.wav`); return { file: `${WORK}/line-${i}.wav`, at: lines[i].at }; });
if (mine) {
  ffmpeg('-i', mine, '-af', 'highpass=f=80,afftdn=nr=10:nf=-40,loudnorm=I=-16:TP=-2', '-ar', 48000, '-ac', 1, `${WORK}/mine.wav`);
  const parts = talking(`${WORK}/mine.wav`);
  if (parts.length === lines.length) {
    voices = parts.map(([a, b], i) => { const file = `${WORK}/mine-${i}.wav`; ffmpeg('-ss', Math.max(0, a - 0.05), '-t', b - a + 0.15, '-i', `${WORK}/mine.wav`, file); return { file, at: lines[i].at }; });
    console.log(`Found all ${lines.length} of your lines and put each one at its time.`);
  } else {
    voices = [{ file: `${WORK}/mine.wav`, at: 0 }];
    console.log(`Heard ${parts.length} separate lines, not ${lines.length}, so your recording was used exactly as it is, starting at 0:00.\nTo have the lines placed for you, leave 2 quiet seconds after each line.`);
  }
}
const spoken = lines.map((l, i) => {
  const room = (lines[i + 1]?.at ?? LENGTH) - l.at - 0.15, voice = voices.length === lines.length ? voices[i] : undefined;
  let long = seconds(voice?.file ?? `${WORK}/line-${i}.wav`);
  if (voice && long > room) {
    const faster = Math.min(1.25, long / room);
    ffmpeg('-i', voice.file, '-af', `atempo=${faster}`, `${WORK}/fit-${i}.wav`);
    voice.file = `${WORK}/fit-${i}.wav`;
    console.log(`Line ${i + 1} was too long for its place, so it plays ${faster.toFixed(2)} times faster${long / room > 1.25 ? ' and STILL overlaps the next line: read it quicker or give it more time in scenes.json' : ''}.`);
    long /= faster;
  }
  return { ...l, until: l.at + long };
});

// 2. Captions: long lines are shown in parts, each for its share of the line.
const captions = spoken.flatMap(({ say, at, until, onCard }) => {
  const words = say.split(' '), count = Math.ceil(say.length / 80), parts = [];
  for (let i = 0; i < count; i++) { let part = ''; while (words.length && (i === count - 1 || part.length < say.length / count)) part += `${words.shift()} `; parts.push(part.trim()); }
  let from = at;
  return parts.map((text) => { const start = from; from += ((until - at) * text.length) / parts.join('').length; return { text, start, end: text === parts.at(-1) ? until + 0.25 : from, onCard }; });
});
captions.forEach((c, i) => { c.end = Math.min(c.end, captions[i + 1]?.start ?? LENGTH); });
const stamp = (t) => new Date(Math.round(t * 1000)).toISOString().slice(11, 23).replace('.', ',');
writeFileSync(`${OUT}/touchcode-demo.srt`, captions.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${c.text}\n`).join('\n'));

const font = readFileSync('node_modules/@fontsource/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-700-normal.woff2').toString('base64');
const browser = await chromium.launch({ channel: 'chrome' }), page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const picture = async (name, body) => { await page.setContent(`<style>@font-face{font-family:A;src:url(data:font/woff2;base64,${font})}body{margin:0;font:700 46px/1.25 A;text-align:center}div{position:absolute;left:0;right:0}span{display:inline-block;padding:14px 34px;border-radius:12px;max-width:1500px;text-wrap:balance}</style>${body}`); await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: `${WORK}/${name}.png`, omitBackground: true }); };
const shown = captions.filter((c) => !c.onCard);
for (const [i, c] of shown.entries()) await picture(`caption-${i}`, `<div style="bottom:36px"><span style="background:#101316eb;color:#fff">${c.text}</span></div>`);
const overlays = shown.map((c, i) => ({ file: `${WORK}/caption-${i}.png`, start: c.start, end: c.end }));
for (const s of scenes.filter((v) => v.label)) {
  await picture(`label-${s.id}`, `<div style="top:84px"><span style="background:#ffc61a;color:#16191d">${s.label}</span></div>`);
  overlays.push({ file: `${WORK}/label-${s.id}.png`, start: s.start + 0.5, end: s.end });
}
const notes = (id) => JSON.parse(readFileSync(`${OUT}/clips/${id}.json`, 'utf8'));
const { points } = notes('results'); // page pixels, 1.5 to a video pixel
const px = points.map((p) => ({ x: p.x * 1.5 + 2, y: p.y * 1.5 })), top = px.reduce((a, b) => (b.y < a.y ? b : a)), second = px.filter((p) => p !== top).reduce((a, b) => (b.y < a.y ? b : a)); // corrected, then counting
await picture('ring', [top, second].map((p) => `<i style="position:absolute;box-sizing:border-box;left:${p.x - 27}px;top:${p.y - 27}px;width:54px;height:54px;border-radius:50%;border:6px solid #d1495b"></i>`).join(''));
await browser.close();

// 3. Each scene at exactly 30 frames a second and the right length. The browser records 1916 pixels wide, so its edge pixels fill the last 4.
scenes.forEach((s, i) => {
  const long = s.end - s.start + (i === scenes.length - 1 ? 0 : fade), filmed = !['opening', 'closing'].includes(s.id);
  const input = filmed ? ['-ss', notes(s.id).lead, '-i', `${OUT}/clips/${s.id}.mp4`] : ['-framerate', 30, '-i', `video/frames/${s.id}/%04d.png`];
  const even = 'setpts=PTS-STARTPTS,fps=30,scale=-2:1080,pad=1920:1080:(ow-iw)/2:0,fillborders=left=2:right=2:mode=smear,setsar=1,tpad=stop_mode=clone:stop_duration=2';
  const zoom = `1+0.32*(1-cos(PI*clip((on-60)/120,0,1)))/2`, aim = { x: 330, y: (top.y + second.y) / 2 };
  const close = `[a][1]overlay=enable='gte(t,1.6)',scale=3840:2160,zoompan=z='${zoom}':x='${aim.x * 2}*(1-1/zoom)':y='${aim.y * 2}*(1-1/zoom)':d=1:s=1920x1080:fps=30`;
  const graph = s.id === 'results' ? `[0:v]${even}[a];${close}` : `[0:v]${filmed ? even : 'setsar=1,tpad=stop_mode=clone:stop_duration=1'}`;
  ffmpeg(input, s.id === 'results' ? ['-i', `${WORK}/ring.png`] : [], '-filter_complex', `${graph},trim=duration=${long},format=yuv420p[v]`, '-map', '[v]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', 12, '-r', 30, `${WORK}/scene-${s.id}.mp4`);
});

// 4. Sound: the voice, and the page's own hum under the Touch scene, brought to about -16 LUFS.
const touch = scenes.find((s) => s.id === 'touch');
const tracks = voices.map((v, i) => `[${i}]aresample=48000,adelay=${Math.round(v.at * 1000)}:all=1[v${i}]`);
const hum = `[${voices.length}]aresample=48000,pan=mono|c0=0.5*c0+0.5*c1,atrim=start=${notes('touch').lead}:duration=${touch.end - touch.start},asetpts=PTS-STARTPTS,afade=t=out:st=${touch.end - touch.start - 0.6}:d=0.6,volume=0.3,adelay=${touch.start * 1000}:all=1[hum]`;
ffmpeg([...voices.map((v) => v.file), `${OUT}/clips/touch.mp4`].flatMap((f) => ['-i', f]), '-filter_complex', `${tracks.join(';')};${hum};${voices.map((_, i) => `[v${i}]`).join('')}[hum]amix=inputs=${voices.length + 1}:normalize=0,apad,atrim=duration=${LENGTH}`, '-ar', 48000, `${WORK}/mix.wav`);
const loud = +/"input_i" : "(-?[\d.]+)"/.exec(ffmpeg('-i', `${WORK}/mix.wav`, '-af', 'loudnorm=print_format=json', '-f', 'null', '-'))[1];

// 5. Everything together.
let graph = '', last = '[0:v]';
scenes.slice(1).forEach((s, i) => { graph += `${last}[${i + 1}:v]xfade=transition=fade:duration=${fade}:offset=${s.start}[x${i}];`; last = `[x${i}]`; });
overlays.forEach((o, i) => { graph += `${last}[${scenes.length + i}]overlay=enable='between(t,${o.start.toFixed(3)},${o.end.toFixed(3)})'[o${i}];`; last = `[o${i}]`; });
const sound = scenes.length + overlays.length;
graph += `${last}format=yuv420p[v];[${sound}]volume=${-16 - loud}dB,alimiter=limit=0.8:level=0[a]`;
ffmpeg(scenes.flatMap((s) => ['-i', `${WORK}/scene-${s.id}.mp4`]), overlays.flatMap((o) => ['-i', o.file]), '-i', `${WORK}/mix.wav`, '-filter_complex', graph, '-map', '[v]', '-map', '[a]', '-t', LENGTH, '-r', 30, '-c:v', 'libx264', '-preset', 'medium', '-crf', 18, '-c:a', 'aac', '-b:a', '192k', '-ar', 48000, '-ac', 2, '-movflags', '+faststart', `${OUT}/touchcode-demo.mp4`);
console.log(`Made ${OUT}/touchcode-demo.mp4`);
spoken.forEach((l, i) => console.log(`${clock(l.at)} to ${clock(l.until)}  then ${((spoken[i + 1]?.at ?? LENGTH) - l.until).toFixed(1)} s quiet  ${l.say}`));
