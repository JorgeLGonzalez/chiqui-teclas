import { expect, test, type Page } from '@playwright/test';
import type {} from '../src/debug/hook';
import { LANGUAGE_NAMES, STRINGS } from '../src/ui/strings';

// One seeded game in Reto, and a walk through the screens in both languages,
// read and driven through the ?debug=1 hook and the page's text, never from
// canvas pixels (SPEC: Built for AI agents, Browser smoke test).

const SEED = 1234;

/** Waits until the play scene has loaded and is linked to the debug hook. */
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

/** Throws unless no game is running in the scene (as on Title). */
async function expectNoRound(page: Page) {
  const message = await page.evaluate(() => {
    try {
      window.__chiqui?.step(0);
      return 'a game is running';
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  });
  expect(message).toMatch(/^No game is running/);
}

function session(page: Page) {
  return page.evaluate(() => window.__chiqui?.state().session);
}

test('a seeded game: a hit scores, a miss in Reto costs a life, a hidden tab pauses', async ({ page }) => {
  // Reto, through saved settings, as Setup leaves them.
  await page.addInitScript(() => {
    localStorage.setItem('chiqui-teclas:settings', JSON.stringify({ mode: 'challenge' }));
  });
  const logLines: string[] = [];
  page.on('console', (message) => {
    if (message.text().startsWith('[chiqui] ')) logLines.push(message.text());
  });

  await page.goto(`?debug=1&seed=${SEED}`);

  // Hold the clock so only step() moves the game, then start with Space as
  // soon as Title shows, without waiting for the play scene to load: the
  // scene still gets the start.
  await expect(page.getByText(STRINGS.es.pressSpaceToPlay)).toBeVisible();
  await page.evaluate(() => window.__chiqui?.pause());
  await page.keyboard.press('Space');
  await expect.poll(() => session(page)).toMatchObject({ status: 'playing', mode: 'challenge', lives: 5 });
  await waitForScene(page);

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

test('Title → Play → Pause → Title, in Spanish and then in English', async ({ page }) => {
  await page.goto(`?debug=1&seed=${SEED}`);
  await waitForScene(page);
  await page.evaluate(() => window.__chiqui?.pause());

  for (const language of ['es', 'en'] as const) {
    const text = STRINGS[language];
    if (language === 'en') {
      // Change the language in Setup, from the Spanish Title's gear.
      await page.getByRole('button', { name: STRINGS.es.openSetup }).click();
      await expect(page.getByRole('heading', { name: STRINGS.es.setupTitle })).toBeVisible();
      await page.locator('label', { hasText: LANGUAGE_NAMES.en }).click();
      await expect(page.getByRole('heading', { name: text.setupTitle })).toBeVisible();
      await page.getByRole('button', { name: text.done }).click();
    }

    // Title
    await expect(page.getByRole('heading', { name: text.title })).toBeVisible();
    await expect(page.getByText(text.pressSpaceToPlay)).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', language);

    // Play, with the big button
    await page.getByRole('button', { name: text.play }).click();
    await expect.poll(async () => (await session(page))?.status).toBe('playing');
    await expect(page.getByText(text.score, { exact: true })).toBeVisible();
    await page.evaluate(() => window.__chiqui?.step(500));
    expect(await page.evaluate(() => window.__chiqui?.letters().length)).toBeGreaterThan(0);

    // Pause with Esc; Space resumes; Esc again
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: text.paused })).toBeVisible();
    await expect(page.getByText(text.pressSpaceToResume)).toBeVisible();
    await page.keyboard.press('Space');
    await expect(page.getByRole('heading', { name: text.paused })).toBeHidden();
    expect((await session(page))?.status).toBe('playing');
    await page.keyboard.press('Escape');

    // Back to Title, with the game gone from the scene
    await page.getByRole('button', { name: text.backToTitle }).click();
    await expect(page.getByText(text.pressSpaceToPlay)).toBeVisible();
    expect((await session(page))?.status).toBe('idle');
    expect(await page.evaluate(() => window.__chiqui?.letters())).toEqual([]);
    await expectNoRound(page);
  }

  // Setup saved the language.
  const saved = await page.evaluate(() => localStorage.getItem('chiqui-teclas:settings'));
  expect(JSON.parse(saved ?? '{}')).toMatchObject({ language: 'en' });
});
