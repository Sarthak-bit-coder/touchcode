// npm run screenshots: gallery pictures for the Devpost page. Run `npm run build` first.
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const server = await preview({ preview: { port: 4174, strictPort: true } });
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto('http://localhost:4174/');
await page.locator('#finding').filter({ hasText: '%' }).waitFor();
await page.locator('#homeSure').filter({ hasText: 'sure' }).waitFor(); // photograph the answer, not the wait for it
await page.locator('#homePause').click();
await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
await page.waitForTimeout(300);
await page.screenshot({ path: 'docs/screenshots/1-home.png' });
const jump = (id: string, extra = 0) => page.evaluate(([i, y]) => {
  document.documentElement.style.scrollBehavior = 'auto';
  scrollTo(0, document.getElementById(i as string)!.getBoundingClientRect().top + scrollY - 50 + (y as number));
}, [id, extra]);
await jump('why');
await page.locator('#correct').click();
await page.mouse.move(5, 400);
await page.waitForTimeout(1500);
await page.screenshot({ path: 'docs/screenshots/2-speed.png' });
await jump('results');
await page.waitForTimeout(400);
await page.screenshot({ path: 'docs/screenshots/3-result.png' });
await jump('game');
await page.waitForTimeout(400);
await page.screenshot({ path: 'docs/screenshots/4-game.png' });
await browser.close();
await server.close();
