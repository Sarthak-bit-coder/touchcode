// Films the real built site, one clip per scene, and draws the two cards. `node video/record.mjs [scene ...]` redoes only those.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createServer, preview } from 'vite';
import { fade, scenes, seconds } from './tools.mjs';

const only = process.argv.slice(2), wanted = scenes.filter((s) => !only.length || only.includes(s.id));
const lasts = (s) => s.end - s.start + (s === scenes.at(-1) ? 0 : fade);
mkdirSync('video/out/clips', { recursive: true });

async function card(scene, server) {
  const dir = `video/frames/${scene.id}`, frames = Math.round(lasts(scene) * 30);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' }), page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => { throw e; });
  await page.goto(`${server.resolvedUrls.local[0]}video/card.html`, { waitUntil: 'networkidle' });
  await page.evaluate((id) => { window.setCard(id); return document.fonts.ready; }, scene.id);
  for (let i = 0; i < frames; i++) {
    await page.evaluate(([t, step]) => window.drawCard(t, step), [i / 30, i ? 0.75 / 30 : 0]);
    await page.screenshot({ path: `${dir}/${String(i).padStart(4, '0')}.png` });
  }
  if (await page.locator('#finger3d').isHidden()) throw new Error('The 3D finger did not load');
  if (scene.id === 'opening') { // the Devpost thumbnail: the same picture at 3:2
    const small = await browser.newPage({ viewport: { width: 1620, height: 1080 }, deviceScaleFactor: 1500 / 1620 });
    await small.goto(page.url(), { waitUntil: 'networkidle' });
    await small.evaluate(() => { document.body.style.width = '1620px'; document.getElementById('words').style.width = '830px'; window.setCard('opening'); window.drawCard(9, 0); return document.fonts.ready; });
    await small.evaluate(() => window.drawCard(9.2, 0));
    await small.screenshot({ path: 'docs/screenshots/0-thumbnail.png' });
  }
  await browser.close();
  console.log(scene.id, 'drawn');
}

class WrongGuess extends Error {}

/** What happens in each scene. `at(s)` waits until second s of the clip; frame() scrolls so an element sits `top` px down. */
const ACTIONS = {
  home: {
    before: async ({ jump }) => jump('#homeFinger', 235),
    film: async ({ at, glide, mid, page }) => { for (const [s, id] of [[3, '#homeFinger'], [5, '#homeSpikes'], [7.6, '#homeAnswer']]) { await at(s); await glide(...await mid(page.locator(id), 0.8, 0.7), 0.9); } },
  },
  touch: {
    before: async ({ jump }) => jump('#texture', 90),
    film: async ({ at, glide, click, frame, page, clip }) => {
      await at(0.5);
      await click(page.locator('#texture label', { hasText: 'Brick' }), 0.7);
      await at(2);
      await frame('#stage', -120);
      await at(2.7);
      await click(page.locator('#feel'), 0.5);
      if (await page.locator('#feel').getAttribute('aria-pressed') !== 'true') throw new Error('Feel it did not turn on');
      const r = await page.locator('#stage').boundingBox(), mm = r.width / 28, y = r.y + r.height * 0.65, path = (s) => { const d = ((s * 100) / 8) % 36; return r.x + (5 + Math.min(d, 36 - d)) * mm; }; // 100 mm/s
      await glide(path(0), y, 0.4);
      await page.mouse.down();
      const began = Date.now(), said = new Set();
      while (clip() < 12.2) {
        await glide(path((Date.now() - began) / 1000), y, 0);
        if (clip() > 7.2) said.add(await page.locator('#guess li').first().textContent().then((t) => t.replace(/[\d%\s]+/g, ' ').trim()));
        await page.waitForTimeout(6);
      }
      if ([...said].join() !== 'Brick') throw new WrongGuess(`The AI said ${[...said].join(' and ')}, so the voiceover would be wrong`);
    },
  },
  neurons: {
    before: async ({ jump }) => jump('#meet', 70),
    film: async ({ at, glide, mid, page }) => {
      await at(0.3);
      const [x, y] = await mid(page.locator('#finger3d'));
      await glide(x - 120, y, 0.5);
      await page.mouse.down();
      await glide(x + 160, y, 4);
      await glide(x - 90, y, 4);
    },
  },
  speed: {
    before: async ({ jump }) => jump('#correct', 105),
    film: async ({ at, glide, click, mid, page }) => {
      const chart = page.locator('#spectrum');
      await at(2.4); await glide(...await mid(chart, 0.44, 0.72), 0.9);
      await at(4.6); await glide(...await mid(chart, 0.66, 0.3), 0.9);
      await at(11.4); await click(page.locator('#correct'), 0.8);
      await at(13); await glide(...await mid(chart, 0.62, 0.4), 0.8);
    },
  },
  results: {
    before: async ({ jump }) => jump('.charts', 70),
    film: async ({ at, glide, page, notes }) => {
      // The two points at 120 mm/s, for the ring that assemble.mjs draws.
      const points = await page.locator('#speedChart svg[role=img]').evaluate((svg) => {
        const box = svg.getBoundingClientRect(), k = box.width / svg.viewBox.baseVal.width;
        const tick = [...svg.querySelectorAll('text')].find((t) => t.textContent === '120'), x = +tick.getAttribute('x');
        const ys = [...svg.querySelectorAll('circle, rect')].map((m) => { const b = m.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }).filter((m) => Math.abs(m.x - box.x - x * k) < 3);
        return ys;
      });
      notes.points = points;
      await at(1); await glide(points[0].x, Math.max(...points.map((m) => m.y)) + 125, 1.2);
    },
  },
  play: {
    before: async ({ jump }) => jump('#game', 45),
    film: async ({ at, click, page }) => { await at(2.6); await click(page.locator('#choices button').nth(1), 1); },
  },
  nerve: {
    before: async ({ jump }) => jump('#flow', 122),
    film: async ({ at, glide, mid, page }) => { await at(0.8); await glide(...await mid(page.locator('#flow > p').nth(0), 0.6, 0.75), 0.8); await at(3); await glide(...await mid(page.locator('#flow > div > p').nth(1), 0.85, 0.7), 1.2); await at(6); await glide(...await mid(page.locator('#pulses'), 0.8, 0.45), 1); },
  },
};

async function film(scene) {
  // 1280 x 720 page pixels drawn 1.5 times larger, so the text is readable on a phone and the picture is still 1080p.
  const browser = await chromium.launch({ channel: 'chrome', args: ['--auto-accept-this-tab-capture', '--autoplay-policy=no-user-gesture-required', '--force-device-scale-factor=1.5', '--window-size=1280,720'] });
  try {
    const context = await browser.newContext({ viewport: null, acceptDownloads: true }), page = await context.newPage();
    const cdp = await context.newCDPSession(page), { windowId } = await cdp.send('Browser.getWindowForTarget');
    const [w, h, W, H] = await page.evaluate(() => [innerWidth, innerHeight, outerWidth, outerHeight]);
    await cdp.send('Browser.setWindowBounds', { windowId, bounds: { width: W + 1280 - w, height: H + 720 - h } });
    await page.addInitScript(() => { // copy the page's own sound into the recording
      const Real = AudioContext, app = new Real(), mix = new Real(), out = mix.createMediaStreamDestination(), tap = app.createMediaStreamDestination(), connect = AudioNode.prototype.connect;
      const source = mix.createMediaStreamSource(tap.stream);
      connect.call(source, out);
      window.keep = { app, mix, source, tap, out }; // or the browser throws them away and the sound stops
      AudioNode.prototype.connect = function (to, ...rest) { if (to === app.destination) connect.call(this, tap); return connect.call(this, to, ...rest); };
      window.AudioContext = function () { return app; };
    });
    page.on('pageerror', (e) => { console.error(scene.id, e.message); process.exitCode = 1; });
    await page.goto('http://localhost:4273/');
    await page.locator('#finding').filter({ hasText: '%' }).waitFor();
    await page.waitForTimeout(800);
    await page.evaluate(() => { // a cursor for the camera only: recordings leave the real one out
      const dot = document.createElement('div');
      dot.style.cssText = 'position:fixed;left:-13px;top:-13px;width:20px;height:20px;border-radius:50%;background:#16191d;border:3px solid #fff;box-shadow:0 1px 5px #0007;z-index:99999;pointer-events:none';
      document.body.append(dot);
      addEventListener('pointermove', (e) => { dot.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; }, true);
      addEventListener('pointerdown', () => dot.animate([{ boxShadow: '0 0 0 0 #ffc61a' }, { boxShadow: '0 0 0 22px #ffc61a00' }], 500), true);
    });
    let x = 900, y = 330, start = 0;
    await page.mouse.click(1262, 300); // sound needs one click
    await page.mouse.move(x, y);
    const place = (selector, top, behavior) => page.evaluate(([s, t, b]) => { if (b === 'instant') document.documentElement.style.scrollBehavior = 'auto'; scrollTo({ top: document.querySelector(s).getBoundingClientRect().top + scrollY - t, behavior: b }); }, [selector, top, behavior]);
    const clip = () => (Date.now() - start) / 1000;
    const glide = async (toX, toY, seconds) => {
      const fromX = x, fromY = y, began = Date.now();
      for (let k = 0; k < 1;) {
        k = seconds ? Math.min(1, (Date.now() - began) / 1000 / seconds) : 1;
        const e = k * k * (3 - 2 * k);
        await page.mouse.move(fromX + (toX - fromX) * e, fromY + (toY - fromY) * e - Math.sin(Math.PI * e) * 0.04 * Math.abs(toX - fromX) * (seconds ? 1 : 0));
        if (seconds) await page.waitForTimeout(8);
      }
      [x, y] = [toX, toY];
    };
    const mid = async (locator, fx = 0.5, fy = 0.5) => { const r = await locator.boundingBox(); return [r.x + r.width * fx, r.y + r.height * fy]; };
    const click = async (locator, seconds) => { await glide(...await mid(locator), seconds); await page.mouse.down(); await page.waitForTimeout(70); await page.mouse.up(); };
    const tools = { page, clip, glide, mid, click, jump: (s, top) => place(s, top, 'instant'), frame: (s, top) => place(s, top, 'smooth'), at: (s) => page.waitForTimeout(Math.max(0, (s - clip()) * 1000)), notes: {} };
    const { before, film: act } = ACTIONS[scene.id];
    await before(tools);
    await page.waitForTimeout(700);
    const size = await page.evaluate(async () => {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30, width: 1920, height: 1080 }, audio: false, preferCurrentTab: true });
      stream.addTrack(window.keep.out.stream.getAudioTracks()[0]);
      window.bits = [];
      window.rec = new MediaRecorder(stream, { mimeType: 'video/mp4;codecs=avc1.640032,mp4a.40.2', videoBitsPerSecond: 16e6, audioBitsPerSecond: 160000 });
      window.rec.ondataavailable = (e) => window.bits.push(e.data);
      await new Promise((ok) => { window.rec.onstart = ok; window.rec.start(1000); });
      return `${innerWidth}x${innerHeight}`;
    });
    await page.waitForTimeout(1500); // let the recorder settle. assemble.mjs cuts this off
    start = Date.now();
    await act(tools);
    await tools.at(lasts(scene) + 0.4);
    const download = page.waitForEvent('download'), stopped = clip();
    await page.evaluate(() => { window.rec.onstop = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(window.bits)); a.download = 'clip.mp4'; a.click(); }; window.rec.stop(); });
    await (await download).saveAs(`video/out/clips/${scene.id}.mp4`);
    tools.notes.lead = seconds(`video/out/clips/${scene.id}.mp4`) - stopped; // recorded before the action began
    writeFileSync(`video/out/clips/${scene.id}.json`, JSON.stringify(tools.notes));
    console.log(`${scene.id} filmed, page ${size}, ${tools.notes.lead.toFixed(2)} s to cut from the start`);
  } finally { await browser.close(); }
}

const site = await preview({ preview: { port: 4273, strictPort: true } });
for (const scene of wanted.filter((s) => ACTIONS[s.id])) {
  for (let take = 1; ; take++) {
    try { await film(scene); break; } catch (e) {
      if (!(e instanceof WrongGuess) || take === 3) throw e;
      console.log(`${scene.id}, take ${take}: ${e.message}. Filming it again.`);
    }
  }
}
const cards = await createServer({ server: { port: 4275, strictPort: true }, logLevel: 'error' });
await cards.listen();
await Promise.all(wanted.filter((s) => !ACTIONS[s.id]).map((s) => card(s, cards)));
await cards.close();
await site.close();
process.exit();
