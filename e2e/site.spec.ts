import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const sizes = { phone: { width: 390, height: 844 }, laptop: { width: 1280, height: 800 } };

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  (page as Page & { errors: string[] }).errors = errors;
});
test.afterEach(async ({ page }) => { expect((page as Page & { errors: string[] }).errors).toEqual([]); });

for (const [name, viewport] of Object.entries(sizes)) {
  test(`${name}: loads, fits the width and has no serious accessibility issue`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.locator('#finding')).toContainText('%');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter((v) => ['serious', 'critical'].includes(v.impact!)).map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
  });
}

test('dragging the finger over a new texture updates the guess', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#guess li').first()).toContainText('Corduroy');
  await page.getByRole('radio', { name: 'Brick' }).check({ force: true }); // the picture covers the round button
  await page.locator('#stage').scrollIntoViewIfNeeded();
  await page.waitForTimeout(600); // smooth scrolling
  const box = (await page.locator('#stage').boundingBox())!, mm = box.width / 28, verdict = page.locator('#verdict');
  /** Slide back and forth between 4 and 24 mm at `speed` mm/s. The page runs 8 times slower than real touch. */
  const slide = async (speed: number, seconds: number) => {
    for (let start = Date.now(), t = 0; t < seconds; t = (Date.now() - start) / 1000) {
      const along = ((t * speed) / 8) % 40;
      await page.mouse.move(box.x + (4 + Math.min(along, 40 - along)) * mm, box.y + 100);
    }
  };
  await page.mouse.move(box.x + 4 * mm, box.y + 100);
  await page.mouse.down();
  await slide(100, 6); // longer than the 4 seconds the AI looks back
  await expect(page.locator('#steady')).toHaveAttribute('aria-pressed', 'false');
  await expect(verdict).toHaveText('Right. The finger is on brick.');
  // Slower than it practiced, then still: it must say so and not change its mind.
  await slide(8, 5);
  await expect(verdict).toContainText('No new guess yet');
  const answer = await page.locator('#guess').textContent();
  await page.waitForTimeout(1500);
  await expect(verdict).toContainText('No new guess yet');
  expect(await page.locator('#guess').textContent()).toBe(answer);
  await page.mouse.up();
});

test('arrow keys move the finger', async ({ page }) => {
  await page.goto('/');
  await page.locator('#stage').focus();
  const at = async () => Number(await page.locator('#stage').getAttribute('aria-valuenow'));
  for (let i = 0; i < 25; i++) await page.keyboard.press('ArrowLeft');
  await expect.poll(at).toBeLessThan(3);
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight');
  await expect.poll(at).toBeGreaterThan(12);
});

test('a link restores the view, and the menu does not change it', async ({ page }) => {
  await page.goto('/#denim-120-125');
  await expect(page.locator('#speedOut')).toHaveText('120 mm/s');
  await expect(page.locator('#forceOut')).toHaveText('1.25');
  await page.getByRole('link', { name: 'Results', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Denim' })).toBeChecked();
  await expect(page.locator('#results')).toBeInViewport();
});

test('the game runs five rounds and offers the score', async ({ page }) => {
  await page.goto('/');
  for (let round = 1; round <= 5; round++) {
    await expect(page.locator('#round')).toContainText(`Round ${round} of 5`);
    await page.locator('#choices button').first().click();
    await expect(page.locator('#reveal')).toContainText('Score: you');
    if (round < 5) await page.locator('#next').click();
  }
  await page.locator('#share').click();
  await expect(page.locator('#shared')).not.toBeEmpty();
  await page.locator('#next').click();
  await expect(page.locator('#round')).toContainText('Round 1 of 5');
});

test('correcting for speed lines the peaks up', async ({ page }) => {
  await page.goto('/');
  const peaks = async () => ((await page.locator('#spectrum').getAttribute('aria-label'))!.match(/[\d.]+(?= hertz| per)/g) ?? []).map(Number);
  await expect.poll(async () => (await peaks()).length).toBe(2);
  const [slow, fast] = await peaks();
  expect(fast / slow).toBeCloseTo(1.5, 1);
  await page.locator('#correct').click();
  await expect(page.locator('#axis')).toContainText('per millimeter');
  const [a, b] = await peaks();
  expect(Math.abs(a - b)).toBeLessThan(0.05);
});

test('the live experiment trains in the browser', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await page.locator('#runLive').click();
  await expect(page.locator('#liveResult table')).toBeVisible({ timeout: 50_000 });
});

test('drawing a surface gives an answer and a reason', async ({ page }) => {
  await page.goto('/');
  await page.locator('#pad').scrollIntoViewIfNeeded();
  await expect(page.locator('#reason')).toContainText('every 2.0 mm'); // the first example has 5 ridges in 10 mm
  const before = await page.locator('#reason').textContent();
  const box = (await page.locator('#pad').boundingBox())!;
  await page.mouse.move(box.x + 5, box.y + 120);
  await page.mouse.down();
  for (let i = 1; i <= 60; i++) await page.mouse.move(box.x + (i / 60) * (box.width - 5), box.y + 110 + (i % 2 ? 60 : -60));
  await page.mouse.up();
  await expect(page.locator('#feels')).toContainText('Feels most like');
  expect(await page.locator('#reason').textContent()).not.toBe(before);
  await page.locator('#padClear').click();
  await expect(page.locator('#feels')).toContainText('paper');
});

test('with reduced motion nothing moves until asked', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: sizes.laptop, baseURL });
  await page.goto('/');
  await expect(page.locator('#finding')).toContainText('%');
  await page.waitForTimeout(300);
  const shot = () => page.locator('#stage').evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const first = await shot();
  await page.waitForTimeout(500);
  expect(await shot()).toBe(first);
  await page.locator('#steady').click();
  await page.waitForTimeout(300);
  expect(await shot()).not.toBe(first);
  await page.close();
});

test('every id is unique and every menu link has a target', async ({ page }) => {
  await page.goto('/');
  const { repeated, missing } = await page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
    return {
      repeated: ids.filter((id, i) => ids.indexOf(id) !== i),
      missing: [...document.querySelectorAll('nav a')].map((a) => a.getAttribute('href')!.slice(1)).filter((id) => !ids.includes(id)),
    };
  });
  expect(repeated).toEqual([]);
  expect(missing).toEqual([]);
});

test('the home page explains the app, answers live and can be paused', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#homeBars li')).toHaveCount(4);
  await expect(page.locator('#trainCount')).toHaveText('480');
  await expect(page.locator('#homeSure')).toContainText('sure', { timeout: 15_000 });
  await page.locator('#homePause').click();
  const answer = await page.locator('#homeAnswer').textContent();
  await page.waitForTimeout(3000);
  await expect(page.locator('#homeAnswer')).toHaveText(answer!);
  await page.getByRole('link', { name: 'Try the finger' }).click();
  await expect(page.locator('#stage')).toBeInViewport();
});

test('a sensor recording is read, and a bad one is explained', async ({ page }) => {
  await page.goto('/');
  await page.locator('#useSample').click();
  await expect(page.locator('#useAnswer')).toContainText('denim');
  await expect(page.locator('#useRaster')).toBeVisible();
  const choose = (name: string, text: string) => page.locator('#useFile').setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });
  await choose('bad.csv', 'time_s,force\n0,1\n0.001,<img src=x onerror=alert(1)>\n');
  await expect(page.locator('#useWhy')).toContainText('Line 3');
  await expect(page.locator('#useRaster')).toBeHidden();
  const wave = Array.from({ length: 1000 }, (_, i) => `${i / 1000},${Math.sin(2 * Math.PI * 36 * i / 1000)}`).join('\n'); // ridges 2.2 mm apart at 80 mm/s
  await choose('ridges.csv', wave);
  await expect(page.locator('#useAnswer')).toContainText('corduroy');
  await expect(page.locator('#useWhy')).toContainText('ridges.csv: 1,000 readings');
  await page.locator('#useSpeed').fill('500');
  await page.locator('#useSpeed').blur();
  await expect(page.locator('#useWhy')).toContainText('from 20 to 200');
});

test('every download is there', async ({ page }) => {
  await page.goto('/');
  const links = page.locator('#use .files a');
  await expect(links).toHaveCount(6);
  for (const link of await links.all()) {
    const [file] = await Promise.all([page.waitForEvent('download'), link.click()]);
    expect(await file.failure()).toBeNull();
    expect(file.suggestedFilename()).toBe((await link.getAttribute('href'))!.slice(2));
  }
});

test('rapid random clicking never breaks the page', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#finding')).toContainText('%');
  await page.evaluate(async () => {
    let s = 5; // seeded, so a failure repeats
    const next = (n: number) => (s = (s * 48271) % 2147483647) % n;
    for (let i = 0; i < 300; i++) {
      const all = [...document.querySelectorAll<HTMLElement>('button:not(:disabled):not(#sound):not(#feel):not(#listen):not(#share):not(#runLive), select, input[type=range], input[type=radio]')].filter((e) => e.offsetParent);
      const e = all[next(all.length)];
      if (e instanceof HTMLSelectElement) e.selectedIndex = next(e.length);
      if (e instanceof HTMLInputElement && e.type === 'range') e.value = String(+e.min + (next(101) / 100) * (+e.max - +e.min));
      if (e instanceof HTMLButtonElement || (e as HTMLInputElement).type === 'radio') e.click();
      else for (const type of ['input', 'change']) e.dispatchEvent(new Event(type, { bubbles: true }));
      if (i % 10 === 0) await new Promise(requestAnimationFrame);
    }
  });
  await expect(page.locator('#guess li').first()).toContainText('%');
  await expect(page.locator('#round')).toContainText('of 5');
}); // the check after every test fails on any page error

test('Feel it buzzes and hums while the finger moves, and stops when it leaves the screen', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { buzzes: number[][] };
    w.buzzes = [];
    navigator.vibrate = (p) => { w.buzzes.push([p].flat() as number[]); return true; };
  });
  await page.goto('/#brick-120-100');
  const buzzes = () => page.evaluate(() => (window as unknown as { buzzes: number[][] }).buzzes);
  await page.locator('#stage').scrollIntoViewIfNeeded();
  expect(await buzzes()).toEqual([]); // never before a click
  await page.locator('#feel').click();
  await expect(page.locator('#feel')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await buzzes()).filter((p) => p.length > 1).length).toBeGreaterThan(2);
  await page.locator('#how').scrollIntoViewIfNeeded();
  await expect.poll(async () => (await buzzes()).at(-1)).toEqual([0]);
  const quiet = (await buzzes()).length;
  await page.waitForTimeout(700);
  expect((await buzzes()).length).toBe(quiet);
});

test('the finger rides up and down on bumps and stays level on paper', async ({ page }) => {
  /** Px between the highest and lowest place of the yellow tip while it crosses the surface. */
  const ride = async (id: string) => {
    await page.goto(`/#${id}-80-100`);
    await page.reload(); // the same page with another # does not load again
    await page.locator('#stage').scrollIntoViewIfNeeded();
    await page.waitForTimeout(900); // scrolling, then the first landing
    return page.locator('#stage').evaluate(async (c: HTMLCanvasElement) => {
      const lows: number[] = [];
      for (const end = performance.now() + 2000; performance.now() < end;) {
        await new Promise(requestAnimationFrame);
        const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
        let i = d.length - 4;
        while (i > 0 && !(d[i] > 200 && d[i + 1] > 150 && d[i + 2] < 60)) i -= 4;
        lows.push(Math.floor(i / 4 / c.width));
      }
      return Math.max(...lows) - Math.min(...lows);
    });
  };
  expect(await ride('corduroy')).toBeGreaterThan(10);
  expect(await ride('paper')).toBeLessThan(6);
});

test('the finger leans the way it travels and swings over when it turns', async ({ page }) => {
  await page.goto('/#tile-200-100');
  await page.locator('#stage').scrollIntoViewIfNeeded();
  const [least, most] = await page.locator('#stage').evaluate(async (c: HTMLCanvasElement) => {
    /** Middle of the yellow pixels in a part of the picture, in px. */
    const middle = (from: number, to: number) => {
      const d = c.getContext('2d')!.getImageData(0, Math.round(from * c.height), c.width, Math.round((to - from) * c.height)).data;
      let sum = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 150 && d[i + 2] < 60) { sum += (i / 4) % c.width; n++; }
      return sum / n;
    };
    const leans: number[] = [];
    for (const end = performance.now() + 4000; performance.now() < end;) {
      await new Promise(requestAnimationFrame);
      const lean = middle(0, 0.3) - middle(0.5, 1); // the hand's band against the rubber tip
      if (Number.isFinite(lean)) leans.push(lean);
    }
    return [Math.min(...leans), Math.max(...leans)];
  });
  expect(least).toBeLessThan(-5);
  expect(most).toBeGreaterThan(5);
});

test('the 3D finger turns by dragging and by arrow keys', async ({ page }) => {
  await page.goto('/');
  const finger = page.locator('#finger3d'), turned = async () => Number(await finger.getAttribute('aria-valuenow'));
  await finger.scrollIntoViewIfNeeded();
  await page.waitForTimeout(600); // smooth scrolling
  await finger.focus();
  await page.keyboard.press('ArrowRight'); // also ends the opening turn
  const start = await turned(), box = (await finger.boundingBox())!;
  await page.keyboard.press('ArrowRight');
  expect(await turned()).not.toBe(start);
  const before = await finger.screenshot();
  await page.mouse.move(box.x + 100, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 250, box.y + 100, { steps: 5 });
  await page.mouse.up();
  await expect(finger).toBeVisible(); // it hides itself if the model or WebGL fails
  await page.waitForTimeout(200);
  expect((await finger.screenshot()).equals(before)).toBe(false);
});
