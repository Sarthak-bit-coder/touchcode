import { $, INK, percent, QUIET } from '../canvas.ts';
import { READOUTS, TRAIN_SPEED, type Readout } from '../sim/readouts.ts';
import { accuracy, type ByReadout, type SeedResult } from '../trial.ts';

type Cell = { mean: number; sd: number; confusion: number[][] };
type Results = {
  textures: string[]; chance: number; seeds: number[]; trainPerTexture: number; testPerTexture: number;
  speeds: number[]; forces: number[]; speed: ByReadout<Cell[]>; force: ByReadout<Cell[]>;
  moreTraining: { trainTouches: number; testTouches: number; tests: { speed: number; force: number; before: number; after: number }[] };
};
const NAMES: Record<Readout, string> = { count: 'Spike count', timing: 'Raw timing', corrected: 'Speed-corrected' };
const BARS: Record<Readout, string> = { corrected: 'Spike timing, corrected for speed', count: 'Counting spikes', timing: 'Spike timing, not corrected' };
// Told apart by line style, marker and label, not by color alone.
const LOOK: Record<Readout, { stroke: string; width: number; dash: string }> = {
  count: { stroke: '#7b828a', width: 2, dash: '2 5' },
  timing: { stroke: '#7b828a', width: 2, dash: '9 5' },
  corrected: { stroke: INK, width: 3.5, dash: '' },
};

function marker(r: Readout, x: number, y: number) {
  const fill = `fill="${LOOK[r].stroke}" stroke="#f7f8f6" stroke-width="2"`;
  if (r === 'count') return `<rect x="${x - 5}" y="${y - 5}" width="10" height="10" ${fill}/>`;
  if (r === 'timing') return `<path d="M${x} ${y - 7}l7 12h-14z" ${fill}/>`;
  return `<circle cx="${x}" cy="${y}" r="6" ${fill}/>`;
}

function chart(box: HTMLElement, xs: number[], data: ByReadout<Cell[]>, chance: number, xLabel: string, shown: { r: Readout; name: string }[]) {
  const svg = box.querySelector('svg')!, tip = box.querySelector('output')!;
  const draw = () => {
    const w = svg.clientWidth, h = 330, left = 50, right = w - 14, top = 14, bottom = h - 46;
    const px = (v: number) => left + ((v - xs[0]) / (xs.at(-1)! - xs[0])) * (right - left - 12) + 6;
    const py = (v: number) => bottom - v * (bottom - top);
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.innerHTML = [0, 0.25, 0.5, 0.75, 1].map((v) =>
      `<line x1="${left}" x2="${right}" y1="${py(v)}" y2="${py(v)}" stroke="#dfe2de"/><text x="${left - 8}" y="${py(v) + 5}" text-anchor="end">${percent(v)}</text>`).join('')
      + xs.map((v) => `<text x="${px(v)}" y="${bottom + 22}" text-anchor="middle">${v}</text>`).join('')
      + `<text x="${(left + right) / 2}" y="${h - 4}" text-anchor="middle">${xLabel}</text>`
      + `<line x1="${left}" x2="${right}" y1="${py(chance)}" y2="${py(chance)}" stroke="${QUIET}" stroke-width="1.5"/>`
      + shown.map(({ r }) => {
        const cells = data[r], { stroke, width, dash } = LOOK[r];
        const band = [...cells.map((c, i) => `${px(xs[i])},${py(Math.min(1, c.mean + c.sd))}`), ...cells.map((c, i) => `${px(xs[i])},${py(Math.max(0, c.mean - c.sd))}`).reverse()].join(' ');
        return `<polygon points="${band}" fill="${stroke}" opacity="0.13"/><polyline points="${cells.map((c, i) => `${px(xs[i])},${py(c.mean)}`).join(' ')}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-dasharray="${dash}"/>`
          + cells.map((c, i) => marker(r, px(xs[i]), py(c.mean))).join('');
      }).join('')
      + `<line class="cross" y1="${top}" y2="${bottom}" stroke="${INK}" visibility="hidden"/>`;
    svg.onpointermove = (e) => {
      const x = e.clientX - svg.getBoundingClientRect().left;
      const i = xs.reduce((best, v, k) => (Math.abs(px(v) - x) < Math.abs(px(xs[best]) - x) ? k : best), 0);
      const cross = svg.querySelector('.cross')!;
      cross.setAttribute('x1', String(px(xs[i])));
      cross.setAttribute('x2', String(px(xs[i])));
      cross.setAttribute('visibility', 'visible');
      tip.textContent = `${xLabel.split(' (')[0]} ${xs[i]}: ${shown.map(({ r, name }) => `${name} ${percent(data[r][i].mean)}`).join(', ')}`;
    };
    svg.onpointerleave = () => { svg.querySelector('.cross')!.setAttribute('visibility', 'hidden'); tip.textContent = 'Point at the chart to read exact values.'; };
  };
  tip.textContent = 'Point at the chart to read exact values.';
  box.querySelector('.key')!.innerHTML = shown.map(({ r, name }) =>
    `<li><svg width="46" height="16" aria-hidden="true"><line x1="0" x2="46" y1="8" y2="8" stroke="${LOOK[r].stroke}" stroke-width="${LOOK[r].width}" stroke-dasharray="${LOOK[r].dash}"/>${marker(r, 23, 8)}</svg>${name}</li>`).join('')
    + `<li><svg width="46" height="16" aria-hidden="true"><line x1="0" x2="46" y1="8" y2="8" stroke="${QUIET}" stroke-width="1.5"/></svg>Random guessing (${(chance * 100).toFixed(1)}%)</li>`;
  new ResizeObserver(draw).observe(svg);
}

const table = (head: string, xs: number[], data: ByReadout<Cell[]>) =>
  `<table><thead><tr><th scope="col">${head}</th>${xs.map((x) => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${READOUTS.map((r) =>
    `<tr><th scope="row">${NAMES[r]}</th>${data[r].map((c) => `<td>${(c.mean * 100).toFixed(1)} <small>± ${(c.sd * 100).toFixed(1)}</small></td>`).join('')}</tr>`).join('')}</tbody></table>`;

function initConfusion(results: Results) {
  const readout = $<HTMLSelectElement>('matrixReadout'), speed = $<HTMLSelectElement>('matrixSpeed');
  readout.innerHTML = READOUTS.map((r) => `<option value="${r}">${NAMES[r]}</option>`).join('');
  speed.innerHTML = results.speeds.map((v, i) => `<option value="${i}">${v} mm/s</option>`).join('');
  readout.value = 'corrected';
  speed.value = String(results.speeds.indexOf(120));
  const draw = () => {
    const cells = results.speed[readout.value as Readout][+speed.value].confusion;
    const each = results.testPerTexture * results.seeds.length;
    let worst = { n: 0, t: 0, g: 0 };
    cells.forEach((row, t) => row.forEach((n, g) => { if (t !== g && n > worst.n) worst = { n, t, g }; }));
    $('matrix').innerHTML = `<thead><tr><th scope="col">Texture touched</th>${results.textures.map((t) => `<th scope="col"><span>${t}</span></th>`).join('')}</tr></thead><tbody>${cells.map((row, t) =>
      `<tr><th scope="row">${results.textures[t]}</th>${row.map((n, g) => {
        const share = n / each;
        return `<td class="${t === g ? 'right' : ''}" style="background:rgb(22 25 29 / ${(share * 0.9).toFixed(3)});color:${share > 0.636 ? '#fff' : '#000'}">${n ? Math.round(share * 100) : ''}</td>`;
      }).join('')}</tr>`).join('')}</tbody>`;
    $('matrixNote').textContent = worst.n
      ? `Most common mistake: ${results.textures[worst.t].toLowerCase()} read as ${results.textures[worst.g].toLowerCase()}, ${percent(worst.n / each)} of the time.`
      : 'No mistakes at this setting.';
  };
  readout.onchange = speed.onchange = draw;
  draw();
}

function initLive() {
  const button = $<HTMLButtonElement>('runLive'), bar = $<HTMLProgressElement>('liveBar'), out = $('liveResult');
  const speeds = [40, 80, 160];
  button.onclick = () => {
    const seed = 1000 + Math.floor(Math.random() * 1000); // new surfaces every time
    const worker = new Worker(new URL('../worker.ts', import.meta.url), { type: 'module' });
    button.disabled = true;
    bar.hidden = false;
    bar.value = 0;
    out.textContent = 'Making new surfaces, then training three networks in your browser.';
    const finish = () => { worker.terminate(); button.disabled = false; bar.hidden = true; };
    worker.onmessage = ({ data }: MessageEvent<{ done?: number; speed?: SeedResult['speed'] }>) => {
      if (data.done !== undefined) bar.value = data.done;
      if (!data.speed) return;
      finish();
      const score = data.speed;
      out.innerHTML = `<table><thead><tr><th scope="col">Finger speed</th>${speeds.map((v) => `<th scope="col">${v} mm/s</th>`).join('')}</tr></thead><tbody>${READOUTS.map((r) =>
        `<tr><th scope="row">${NAMES[r]}</th>${score[r].map((c) => `<td>${percent(accuracy(c))}</td>`).join('')}</tr>`).join('')}</tbody></table>
        <p>Your run: 160 new surfaces to learn from, 80 to test at each speed. It is much smaller than the main experiment, so expect different numbers.</p>`;
    };
    worker.onerror = () => { finish(); out.textContent = 'The live run could not start in this browser. The results above are not affected.'; };
    worker.postMessage({ seed, speeds, forces: [], trainPerTexture: 20, testPerTexture: 10 });
  };
}

export async function initResults() {
  initLive();
  let results: Results;
  try {
    const reply = await fetch('./results.json');
    if (!reply.ok) throw new Error(String(reply.status));
    results = await reply.json();
  } catch {
    $('finding').textContent = 'The results file did not load. Reload the page to try again.';
    return;
  }
  // Average over the speeds the networks never trained on.
  const others = results.speeds.map((v, i) => ({ v, i })).filter(({ v }) => v !== TRAIN_SPEED);
  const mean = (r: Readout) => others.reduce((a, { i }) => a + results.speed[r][i].mean, 0) / others.length;
  $('trainCount').textContent = String(results.trainPerTexture * results.textures.length);
  const bars = [...(['corrected', 'count', 'timing'] as const).map((r) => ({ name: BARS[r], v: mean(r) })), { name: 'Random guessing (1 in 8)', v: results.chance }];
  $('homeBars').innerHTML = bars.map(({ name, v }) => `<li><span>${name}</span><b>${percent(v)}</b><i style="--p:${v}"></i></li>`).join('');
  const last = results.speeds.length - 1;
  $('finding').textContent = `At speeds it never trained on, the AI was right ${percent(mean('corrected'))} of the time with speed-corrected timing, ${percent(mean('count'))} with spike counts and ${percent(mean('timing'))} with raw timing.`;
  $('caveat').textContent = `The correction helps at every new speed, but it is not a full fix: at ${results.speeds[last]} mm/s it falls to ${percent(results.speed.corrected[last].mean)}. There are two likely reasons. A new speed changes which neurons respond at all, and in the same half second a faster finger covers more surface, which changes the shape of the pattern. We have not tested which matters more.`;
  chart($('speedChart'), results.speeds, results.speed, results.chance, 'Finger speed (mm/s)', READOUTS.map((r) => ({ r, name: NAMES[r] })));
  chart($('forceChart'), results.forces, results.force, results.chance, 'Finger force (1 = training force)',
    [{ r: 'count', name: NAMES.count }, { r: 'corrected', name: 'Raw and corrected timing (identical here)' }]);
  $('tables').innerHTML = table('Speed (mm/s)', results.speeds, results.speed) + table('Force', results.forces, results.force);
  initConfusion(results);

  const { trainTouches, testTouches, tests } = results.moreTraining, fast = tests.find((t) => t.speed === 120)!;
  const exact = (v: number) => `${(v * 100).toFixed(1)}%`; // so 99.8% is not shown as perfect
  $('moreHome').textContent = `The AI on this page then practiced on ${trainTouches.toLocaleString('en-US')} touches at many speeds. At 120 mm/s, its right answers went from ${exact(fast.before)} to ${exact(fast.after)}.`;
  $('more').innerHTML = `<thead><tr><th scope="col">Speed (mm/s)</th><th scope="col">Force</th><th scope="col">First AI</th><th scope="col">After more practice</th></tr></thead><tbody>${tests.map((t) =>
    `<tr><th scope="row">${t.speed}</th><td>${t.force}</td><td>${exact(t.before)}</td><td><strong>${exact(t.after)}</strong></td></tr>`).join('')}</tbody>`;
  $('moreNote').textContent = `Each row is ${testTouches} new simulated surfaces, the same ones for both AIs. The speeds and forces are inside the range the second AI practiced on, so this is not a test of surprises. Both AIs use speed-corrected timing. We did not check whether more practice would help the other two readings.`;
}
