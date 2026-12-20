import { expect, test, type Page } from '@playwright/test';
import type {} from '../src/debug/hook';

// One seeded game in Reto, read and driven through the ?debug=1 hook, never
// from canvas pixels (SPEC: Built for AI agents, Browser smoke test).

const SEED = 1234;

/** Waits until the play scene has started and is linked to the debug hook. */
async function waitForScene(page: Page) {
  await page.waitForFunction(() => {
    try {
      window.__chiqui?.step(0);
      return window.__chiqui !== undefined;
    } catch (error) {
      // Before a game starts, step() says so; that means the scene is up.
      return error instanceof Error && error.message.startsWith('No game is running');
    }
  });
}

function session(page: Page) {
  return page.evaluate(() => window.__chiqui?.state().session);
}

test('a seeded game: a hit scores, a miss in Reto costs a life, a hidden tab pauses', async ({ page }) => {
  // Reto, through saved settings, as Setup would leave them (task 7 brings Setup).
  await page.addInitScript(() => {
    localStorage.setItem('chiqui-teclas:settings', JSON.stringify({ mode: 'challenge' }));
  });
  const logLines: string[] = [];
  page.on('console', (message) => {
    if (message.text().startsWith('[chiqui] ')) logLines.push(message.text());
  });

  await page.goto(`?debug=1&seed=${SEED}`);
  await waitForScene(page);

  // Hold the clock so only step() moves the game, then start with Space.
  await page.evaluate(() => window.__chiqui?.pause());
  await page.keyboard.press('Space');
  await expect.poll(() => session(page)).toMatchObject({ status: 'playing', mode: 'challenge', lives: 5 });

  // A hit: the first letter comes on the first step; type the one we read.
  const first = await page.evaluate(() => {
    window.__chiqui?.step(100);
    return window.__chiqui?.letters()[0];
  });
  expect(first).toBeDefined();
  expect(first?.y).toBeGreaterThan(0);
  expect(first?.y).toBeLessThan(1);
  await page.keyboard.press(first?.letter ?? '');
  expect(await session(page)).toMatchObject({ score: 1, wrongKeys: 0 });
  expect(await page.evaluate(() => window.__chiqui?.events(5).map((e) => e.name))).toContain('hit');

  // A miss: step until a letter reaches the bottom. In Reto it costs a life.
  const miss = await page.evaluate(() => {
    for (let ms = 0; ms < 15_000; ms += 100) {
      const found = window.__chiqui?.step(100).find((e) => e.name === 'miss');
      if (found) return found;
    }
    return null;
  });
  expect(miss).toMatchObject({ name: 'miss', payload: { lives: 4 } });
  expect(await session(page)).toMatchObject({ status: 'playing', lives: 4, misses: 1, score: 1 });

  // Hiding the tab pauses the game, and the letters stop. Headless Chromium
  // never hides a page (not even behind another tab), so this hides it the
  // way the browser would: the visibility properties, then the event.
  await page.evaluate(() => window.__chiqui?.resume());
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(async () => (await session(page))?.status).toBe('paused');
  const frozen = await page.evaluate(() => window.__chiqui?.letters());
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__chiqui?.letters())).toEqual(frozen);
  expect(await page.evaluate(() => window.__chiqui?.events(3).map((e) => e.name))).toContain('pause');

  // Every bus event went to the console as one [chiqui] JSON line.
  const logged = logLines.map((line) => (JSON.parse(line.slice('[chiqui] '.length)) as { name: string }).name);
  expect(logged).toEqual(expect.arrayContaining(['start', 'hit', 'miss', 'pause']));
  expect(logLines[0]).toContain(`"seed":${SEED}`);
});
