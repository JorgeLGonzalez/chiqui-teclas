import { expect, test, type Page } from '@playwright/test';
import type {} from '../src/debug/hook';
import { letterName } from '../src/logic/letterNames';
import { PLAYBACK, type PlaybackGroup } from '../src/logic/playback';
import { cheerText, LANGUAGE_NAMES, PLAYGROUND_STRINGS, STRINGS } from '../src/ui/strings';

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
  // The start line carries the seed. It may not be the first line: Playwright's
  // evaluate() counts as a gesture, so a Title whose effect runs after the
  // pause() above says its prompt at once, before the game starts.
  expect(logLines.find((line) => line.includes('"name":"start"'))).toContain(`"seed":${SEED}`);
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

/**
 * Loads the page with these saved settings, holds the clock and starts a game
 * with Space. Space is a key press, but not a letter's, so tap mode stays as it was.
 */
async function startWithSettings(page: Page, settings: Record<string, unknown>) {
  await page.addInitScript((saved) => {
    localStorage.setItem('chiqui-teclas:settings', JSON.stringify(saved));
  }, settings);
  await page.goto(`?debug=1&seed=${SEED}`);
  await expect(page.locator('.title-screen')).toBeVisible();
  await page.evaluate(() => window.__chiqui?.pause());
  await page.keyboard.press('Space');
  await expect.poll(async () => (await session(page))?.status).toBe('playing');
  await waitForScene(page);
}

test('the keyboard hint lights the lowest letter’s key, through hits and misses', async ({ page }) => {
  // The Spanish layout, in lowercase, in Reto, where two letters fall at once.
  await startWithSettings(page, { mode: 'challenge', hasEnye: true, letterCase: 'lower' });

  // Steps the game, types the lowest letter except every third new one (which
  // falls), and after every step and key checks the lit key against the
  // lowest letter in letters(), once React has drawn.
  const played = await page.evaluate(async () => {
    const c = window.__chiqui;
    if (!c) throw new Error('No debug hook');
    const litKey = () => document.querySelector<HTMLElement>('.keyboard-hint [data-lit]');
    const lowest = () =>
      c
        .letters()
        .reduce<ReturnType<typeof c.letters>[number] | null>((low, l) => (low === null || l.y > low.y ? l : low), null);
    const mismatches: string[] = [];
    let checks = 0;
    const check = async () => {
      const want = lowest();
      for (let i = 0; i < 50 && (litKey()?.dataset.key ?? null) !== (want?.letter ?? null); i++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      const lit = litKey();
      checks += 1;
      if ((lit?.dataset.key ?? null) !== (want?.letter ?? null)) {
        mismatches.push(`lit ${lit?.dataset.key ?? 'none'}, lowest ${want?.letter ?? 'none'}`);
      } else if (lit && want && lit.textContent !== want.letter.toLocaleLowerCase('es')) {
        mismatches.push(`key ${want.letter} reads ${lit.textContent ?? ''}`);
      }
    };
    const seen = new Set<number>();
    for (let t = 0; t < 40_000; t += 100) {
      const { score, misses } = c.state().session;
      if (score >= 6 && misses >= 3) break;
      c.step(100);
      await check();
      const low = lowest();
      if (low && !seen.has(low.id)) {
        seen.add(low.id);
        if (seen.size % 3 !== 0) {
          window.dispatchEvent(new KeyboardEvent('keydown', { key: low.letter.toLowerCase() }));
          await check();
        }
      }
    }
    const enye = document.querySelector('.keyboard-hint [data-key="Ñ"]');
    return { checks, mismatches, session: c.state().session, enye: enye?.textContent };
  });

  expect(played.mismatches).toEqual([]);
  expect(played.checks).toBeGreaterThan(20);
  expect(played.session.score).toBeGreaterThanOrEqual(6);
  expect(played.session.misses).toBeGreaterThanOrEqual(3);
  expect(played.enye).toBe('ñ');
});

test('the keyboard hint follows Setup: no Ñ by default, and none at all when it’s off', async ({ page }) => {
  await startWithSettings(page, {});
  await page.evaluate(() => window.__chiqui?.step(500));
  await expect(page.locator('.keyboard-hint .key')).toHaveCount(26);
  await expect(page.locator('.keyboard-hint [data-key="Ñ"]')).toHaveCount(0);
  await expect(page.locator('.keyboard-hint [data-lit]')).toHaveText(/^[A-Z]$/);

  // Saved settings are set again on each load; the later one wins.
  await startWithSettings(page, { keyboardHint: false });
  await page.evaluate(() => window.__chiqui?.step(500));
  expect(await page.evaluate(() => window.__chiqui?.letters().length)).toBeGreaterThan(0);
  await expect(page.locator('.keyboard-hint')).toHaveCount(0);
});

test('gold keys: a letter caught 30 times turns its key gold, saved for the next visit and shown in Setup', async ({
  page,
}) => {
  // Vowels, with A and O already gold and I one catch short.
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded') !== null) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('chiqui-teclas:caught', JSON.stringify({ A: 30, O: 45, I: 29, E: 3 }));
  });
  await startWithSettings(page, { letterSet: 'vowels' });

  // Catch until an I falls and is caught; it turns gold then.
  const played = await page.evaluate(() => {
    const c = window.__chiqui;
    if (!c) throw new Error('No debug hook');
    for (let t = 0; t < 60_000; t += 200) {
      c.step(200);
      const lowest = [...c.letters()].sort((a, b) => b.y - a.y)[0];
      if (lowest === undefined) continue;
      window.dispatchEvent(new KeyboardEvent('keydown', { key: lowest.letter }));
      if (lowest.letter === 'I') break;
    }
    return c.state().caught;
  });
  expect(played.I).toBe(30);
  // Gold shows on a key that isn't lit; the lit key takes its letter's color.
  await expect(page.locator('.keyboard-hint [data-key="I"]')).toHaveAttribute('data-gold');
  const keys = await page.evaluate(() => ({
    lit: document.querySelector<HTMLElement>('.keyboard-hint [data-lit]')?.dataset.key ?? null,
    gold: [...document.querySelectorAll<HTMLElement>('.keyboard-hint [data-gold]')].map((k) => k.dataset.key),
  }));
  expect(keys.gold.sort()).toEqual(['A', 'I', 'O'].filter((letter) => letter !== keys.lit));
  await expect(page.locator('.keyboard-hint [data-key="E"]')).not.toHaveAttribute('data-gold');

  // The counts are saved: after a reload, Setup lists the gold letters, and can start them over.
  await page.reload();
  await expect(page.locator('.title-screen')).toBeVisible();
  await page.getByRole('button', { name: STRINGS.es.openSetup }).click();
  await expect(page.getByTestId('gold-letters')).toHaveText('AIO');
  await page.getByRole('button', { name: STRINGS.es.goldReset }).click();
  await expect(page.getByTestId('gold-letters')).toHaveText(STRINGS.es.goldNone);
  expect(await page.evaluate(() => localStorage.getItem('chiqui-teclas:caught'))).toBe('{}');
});

test('stickers: 30 hits in a row earn the next one, which pops in, then shows in the book from the title screen', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded') !== null) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('chiqui-teclas:stickers', JSON.stringify({ sol: 1 }));
  });
  await startWithSettings(page, { letterSet: 'vowels' });

  // Catch each letter as it comes, with no miss, to the 30th.
  const played = await page.evaluate(() => {
    const c = window.__chiqui;
    if (!c) throw new Error('No debug hook');
    for (let t = 0; t < 120_000 && c.state().session.score < 30; t += 200) {
      c.step(200);
      const lowest = [...c.letters()].sort((a, b) => b.y - a.y)[0];
      if (lowest !== undefined && lowest.y > 0.2) window.dispatchEvent(new KeyboardEvent('keydown', { key: lowest.letter }));
    }
    return { session: c.state().session, stickers: c.state().stickers };
  });
  expect(played.session).toMatchObject({ score: 30, misses: 0, stickers: ['estrella'] });
  expect(played.stickers).toEqual({ sol: 1, estrella: 1 });
  await expect(page.locator('.sticker-toast')).toHaveAttribute('data-sticker', 'estrella');
  await expect(page.locator('.sticker-toast')).toContainText(STRINGS.es.newSticker);

  // Back on the title screen, the book has both, and the rest are still to come.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: STRINGS.es.backToTitle }).click();
  await expect(page.getByTestId('title-sticker-count')).toHaveText('2/16');
  await page.getByRole('button', { name: new RegExp(STRINGS.es.stickerBook) }).click();
  await expect(page.getByTestId('sticker-count')).toHaveText('2 de 16');
  await expect(page.locator('.sticker-slot:not(.empty)')).toHaveCount(2);
  await expect(page.locator('.sticker-slot[data-sticker="estrella"]')).toContainText(STRINGS.es.stickerEstrella);
  await expect(page.locator('.sticker-slot[data-sticker="corazon"]')).toHaveClass(/empty/);

  // A tap says the sticker's name; Esc goes back to the title screen.
  await page.locator('.sticker-slot[data-sticker="estrella"] button').click();
  await expect
    .poll(() => page.evaluate(() => window.__chiqui?.events(5).some((e) => e.name === 'speak' && e.payload.text === 'Estrella')))
    .toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('.title-screen')).toBeVisible();
});

test('game over fits an iPad on its side in Safari, however many stickers she earned', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 735 });
  await startWithSettings(page, { mode: 'challenge', letterSet: 'vowels' });

  // Catch enough for a long row of stickers, then let the letters fall, with a wrong key now and then so she's still playing.
  const over = await page.evaluate(() => {
    const c = window.__chiqui;
    if (!c) throw new Error('No debug hook');
    const press = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key }));
    for (let i = 0; i < 20_000 && c.state().session.stickers.length < 9; i += 1) {
      c.step(100);
      const lowest = [...c.letters()].sort((a, b) => b.y - a.y)[0];
      if (lowest !== undefined && lowest.y > 0.1) press(lowest.letter);
    }
    for (let i = 0; i < 20_000 && c.state().session.status === 'playing'; i += 1) {
      if (c.step(100).some((e) => e.name === 'miss') && c.state().session.status === 'playing') press('x');
    }
    return c.state().session;
  });
  expect(over.status).toBe('over');
  expect(over.stickers.length).toBeGreaterThanOrEqual(9);

  await expect(page.getByTestId('new-stickers').locator('img')).toHaveCount(over.stickers.length);
  await expect(page.getByRole('heading', { name: STRINGS.es.gameOver })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: STRINGS.es.playAgain })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: STRINGS.es.backToTitle })).toBeInViewport({ ratio: 1 });
});

test('the hint fades with the level: lit late at level 4, lit at once after 2 misses, one row at 6, none at 7', async ({
  page,
}) => {
  // Reto's best is 5, so the game starts at level 4: the key lights three quarters of the way down.
  await page.addInitScript(() => {
    localStorage.setItem('chiqui-teclas:levels', JSON.stringify({ relaxed: 1, challenge: 5 }));
  });
  await startWithSettings(page, { mode: 'challenge' });

  const played = await page.evaluate(async () => {
    const c = window.__chiqui;
    if (!c) throw new Error('No debug hook');
    const litKey = () => document.querySelector<HTMLElement>('.keyboard-hint [data-lit]')?.dataset.key ?? null;
    const lowest = () => [...c.letters()].sort((a, b) => b.y - a.y)[0];
    /** Waits for React to show `want` as the lit key (or none), and says whether it did. */
    const shows = async (want: string | null) => {
      for (let i = 0; i < 50 && litKey() !== want; i++) await new Promise((r) => setTimeout(r, 10));
      return litKey() === want;
    };
    const level = c.state().session.level;
    const mismatches: string[] = [];
    let unlit = 0;
    let lit = 0;
    // Catches each letter late, at 85% of the way down, checking the lit key at every step.
    for (let t = 0; t < 12_000; t += 100) {
      c.step(100);
      const low = lowest();
      const want = low !== undefined && low.y >= 0.75 ? low.letter : null;
      if (!(await shows(want))) mismatches.push(`y ${low?.y.toFixed(2)}: lit ${litKey()}, want ${want}`);
      if (low !== undefined && want === null) unlit += 1;
      if (want !== null) lit += 1;
      if (low !== undefined && low.y >= 0.85) window.dispatchEvent(new KeyboardEvent('keydown', { key: low.letter }));
    }
    // Now lets letters fall: after two in a row, the key lights at once, near the top.
    let misses = 0;
    for (let t = 0; t < 20_000 && misses < 2; t += 100) {
      misses += c.step(100).filter((e) => e.name === 'miss').length;
    }
    let helped: { y: number; ok: boolean } | null = null;
    for (let t = 0; t < 5_000 && helped === null; t += 100) {
      c.step(100);
      const low = lowest();
      if (low !== undefined && low.y < 0.5) helped = { y: low.y, ok: await shows(low.letter) };
    }
    return { level, mismatches, unlit, lit, misses, helped };
  });

  expect(played.level).toBe(4);
  expect(played.mismatches).toEqual([]);
  expect(played.unlit).toBeGreaterThan(10);
  expect(played.lit).toBeGreaterThan(3);
  expect(played.misses).toBe(2);
  expect(played.helped).toMatchObject({ ok: true });

  // Level 6, from a best of 7: only the lowest letter's row shows.
  await page.addInitScript(() => {
    localStorage.setItem('chiqui-teclas:levels', JSON.stringify({ relaxed: 1, challenge: 7 }));
  });
  await startWithSettings(page, { mode: 'challenge' });
  const rows = await page.evaluate(async () => {
    const c = window.__chiqui;
    if (!c) throw new Error('No debug hook');
    const shown = () =>
      [...document.querySelectorAll<HTMLElement>('.keyboard-hint .key:not([data-hidden])')]
        .map((k) => k.dataset.key ?? '')
        .join('');
    const results: { level: number; lowest: string | null; shown: string }[] = [];
    for (let t = 0; t < 3_000; t += 300) {
      c.step(300);
      const low = [...c.letters()].sort((a, b) => b.y - a.y)[0];
      await new Promise((r) => setTimeout(r, 50));
      results.push({ level: c.state().session.level, lowest: low?.letter ?? null, shown: shown() });
    }
    return results;
  });
  const keyRows = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
  expect(rows.length).toBeGreaterThan(5);
  for (const { level, lowest, shown } of rows) {
    expect(level).toBe(6);
    expect(shown).toBe(lowest === null ? '' : (keyRows.find((row) => row.includes(lowest)) ?? 'no row'));
  }

  // Level 7, from a best of 8: no keyboard at all, and its space goes to the play area.
  await page.addInitScript(() => {
    localStorage.setItem('chiqui-teclas:levels', JSON.stringify({ relaxed: 1, challenge: 8 }));
  });
  await startWithSettings(page, { mode: 'challenge' });
  expect(await session(page)).toMatchObject({ level: 7, keyboard: 'none' });
  await page.evaluate(() => window.__chiqui?.step(500));
  await expect(page.locator('.keyboard-hint')).toHaveCount(0);
});

test('Relajado levels up every 50 hits, growing a plant, drops a level after 3 misses in a row (which pause it too), and the next game starts one below the best', async ({
  page,
}) => {
  await startWithSettings(page, { mode: 'relaxed' });
  await expect(page.getByTestId('hud-level')).toHaveText('Nivel 1');

  // Types every letter until 5 hits into level 3, then lets 3 fall in a row.
  const played = await page.evaluate(() => {
    const c = window.__chiqui;
    if (!c) throw new Error('No debug hook');
    const session = () => c.state().session;
    const gardens = [c.garden()];
    const levelsSeen: number[] = [session().level];
    const scoreAtLevelUp: number[] = [];
    let hitsAtLevel3 = 0;
    for (let t = 0; t < 900_000 && hitsAtLevel3 < 5; t += 100) {
      c.step(100);
      for (const letter of c.letters()) {
        const before = session();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: letter.letter }));
        const after = session();
        if (after.score > before.score && before.level === 3) hitsAtLevel3 += 1;
        if (after.level > before.level) {
          scoreAtLevelUp.push(after.score);
          gardens.push(c.garden());
        }
        if (!levelsSeen.includes(after.level)) levelsSeen.push(after.level);
      }
    }
    const top = session();

    const levelAfterMiss: number[] = [];
    const idleAfterMisses: number[] = [];
    for (let t = 0; t < 120_000 && levelAfterMiss.length < 3; t += 100) {
      for (const event of c.step(100)) {
        if (event.name === 'miss') levelAfterMiss.push(session().level);
        if (event.name === 'idlePause') idleAfterMisses.push(levelAfterMiss.length);
      }
    }
    gardens.push(c.garden());
    return {
      levelsSeen,
      scoreAtLevelUp,
      top,
      levelAfterMiss,
      idleAfterMisses,
      end: session(),
      best: c.state().levels,
      gardens,
    };
  });

  expect(played.levelsSeen).toEqual([1, 2, 3]);
  // Each hit scores its level: 50 hits at level 1, then 50 at level 2 (+2 each), then 5 at level 3 (+3 each).
  expect(played.scoreAtLevelUp).toEqual([50, 50 + 100]);
  expect(played.top).toMatchObject({ status: 'playing', level: 3, score: 50 + 100 + 15, misses: 0, lives: null });
  // Two misses keep the level; the third in a row drops it to 2.
  expect(played.levelAfterMiss).toEqual([3, 3, 2]);
  // Three letters in a row untouched is also nobody playing: the game pauses itself, on the third.
  expect(played.idleAfterMisses).toEqual([3]);
  expect(played.end).toMatchObject({ status: 'paused', pauseReason: 'idle', level: 2, misses: 3, lives: null });
  // The garden has a plant per level: one at the start, one more at each level-up, and one less after the drop.
  expect(played.gardens).toEqual([
    ['helecho'],
    ['helecho', 'bromelia'],
    ['helecho', 'bromelia', 'amapola'],
    ['helecho', 'bromelia'],
  ]);
  await expect(page.getByTestId('hud-level')).toHaveText('Nivel 2');
  // The best level stays at 3 through the drop, and is saved.
  expect(played.best).toEqual({ relaxed: 3, challenge: 1 });
  expect(await page.evaluate(() => localStorage.getItem('chiqui-teclas:levels'))).toBe(
    JSON.stringify({ relaxed: 3, challenge: 1 }),
  );

  // After a reload, the next Relajado game starts one level below the best; Reto's still at 1.
  await page.reload();
  await expect(page.locator('.title-screen')).toBeVisible();
  await page.keyboard.press('Space');
  await expect.poll(() => session(page)).toMatchObject({ status: 'playing', mode: 'relaxed', level: 2 });
  await expect.poll(() => page.evaluate(() => window.__chiqui?.garden())).toEqual(['helecho', 'bromelia']);
});

test('Reto’s weather: a cloud per miss, rain on the fifth, no hearts, and the coquí looks up', async ({ page }) => {
  await startWithSettings(page, { mode: 'challenge' });
  expect(await page.evaluate(() => window.__chiqui?.weather())).toEqual({ clouds: 0, raining: false });
  expect(await page.evaluate(() => window.__chiqui?.coqui())).toBe('coqui');
  // The lives are only for screen readers now; the clouds show them.
  await expect(page.locator('.hud')).toContainText(`${STRINGS.es.lives}: 5`);
  await expect(page.locator('.hud .heart')).toHaveCount(0);

  // Lets every letter fall, noting the weather after each miss, with a wrong
  // key after each: she's at the keys, so nobody-playing never pauses it (a
  // pause would give the lives back; see the nobody-playing test).
  const played = await page.evaluate(() => {
    const c = window.__chiqui;
    if (!c) throw new Error('No debug hook');
    const wrongKey = () => {
      const key = [...'ZQXWK'].find((k) => !c.letters().some((l) => l.letter === k)) ?? 'Z';
      window.dispatchEvent(new KeyboardEvent('keydown', { key }));
    };
    const afterMiss: { lives: number | null; clouds: number; raining: boolean; event: unknown }[] = [];
    const names: string[] = [];
    let idleAt: number | null = null;
    for (let t = 0; t < 120_000 && c.state().session.status !== 'over'; t += 100) {
      if (c.state().session.status === 'paused') {
        idleAt ??= afterMiss.length;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
      }
      const events = c.step(100);
      names.push(...events.map((e) => e.name).filter((n) => n === 'miss' || n === 'weather' || n === 'gameOver'));
      for (const event of events) {
        if (event.name === 'miss') {
          const weather = events.find((e) => e.seq > event.seq && e.name === 'weather');
          afterMiss.push({ lives: event.payload.lives, ...c.weather(), event: weather?.payload });
        }
      }
      if (events.some((e) => e.name === 'miss')) wrongKey();
    }
    return { afterMiss, names, idleAt, end: c.state().session, weather: c.weather(), coqui: c.coqui() };
  });

  expect(played.afterMiss).toEqual(
    [1, 2, 3, 4, 5].map((clouds) => ({
      lives: 5 - clouds,
      clouds,
      raining: clouds === 5,
      event: { clouds, raining: clouds === 5 },
    })),
  );
  expect(played.names).toEqual([...Array.from({ length: 5 }, () => ['miss', 'weather']).flat(), 'gameOver']);
  expect(played.idleAt).toBeNull();
  expect(played.end).toMatchObject({ status: 'over', lives: 0, misses: 5, idlePauses: 0 });
  expect(played.weather).toEqual({ clouds: 5, raining: true });
  // Under the clouds, the coquí looks up at the sky; it stays in the garden behind the game over screen.
  expect(played.coqui).toBe('coquiLooksUp');
  await expect(page.getByRole('heading', { name: STRINGS.es.gameOver })).toBeVisible();

  // Playing again starts sunny.
  await page.keyboard.press('Space');
  await expect.poll(async () => (await session(page))?.status).toBe('playing');
  expect(await page.evaluate(() => window.__chiqui?.weather())).toEqual({ clouds: 0, raining: false });
  expect(await page.evaluate(() => window.__chiqui?.coqui())).toBe('coqui');
});

test('the coquí hops toward each caught letter, a little at a time, and goes home for a new game', async ({ page }) => {
  await startWithSettings(page, { mode: 'relaxed' });
  const played = await page.evaluate(() => {
    const c = window.__chiqui;
    if (!c) throw new Error('No debug hook');
    const home = c.coquiAt();
    const spots: (number | null)[] = [];
    const looks: (string | null)[] = [];
    // Five letters caught at the left edge: it hops their way, at most 0.15 of the width a hop.
    for (let i = 0; i < 5; i += 1) {
      c.step(0);
      c.spawn('A', 0.05);
      c.step(300);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'A' }));
      spots.push(c.coquiAt());
      looks.push(c.coqui());
    }
    return { home, spots, looks };
  });
  if (played.home === null) throw new Error('No coquí');
  const home = played.home;
  const spots = played.spots.map((spot) => spot ?? Number.NaN);
  // Each hop goes left (or stays, once it's there), never more than its reach, and it ends where the letters were.
  const froms = spots.map((_, i) => (i === 0 ? home : (spots[i - 1] ?? home)));
  spots.forEach((spot, i) => {
    const from = froms[i] ?? home;
    expect(spot).toBeLessThanOrEqual(from);
    expect(from - spot).toBeLessThanOrEqual(0.15 + 1e-9);
  });
  expect(spots.at(-1)).toBeCloseTo(0.05);
  // It looks the way it hops, and at her for a hop in place (no cheer in the first five hits).
  expect(played.looks).toEqual(spots.map((spot, i) => ((froms[i] ?? home) - spot > 1e-6 ? 'coquiLooksSide' : 'coqui')));
  expect(played.looks[0]).toBe('coquiLooksSide');

  // A new game puts it back home in the bromeliad.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: STRINGS.es.backToTitle }).click();
  await page.keyboard.press('Space');
  await expect.poll(async () => (await session(page))?.status).toBe('playing');
  expect(await page.evaluate(() => window.__chiqui?.coquiAt())).toBeCloseTo(home);
});

test('a cheer every 10th hit, with its banner and the coquí’s song; on the 50th the level-up’s celebration takes its place', async ({
  page,
}) => {
  await startWithSettings(page, { mode: 'challenge' });

  // Types the lowest letter as each comes, keeping every event, until 50 hits.
  const played = await page.evaluate(() => {
    const c = window.__chiqui;
    if (!c) throw new Error('No debug hook');
    let lastSeq = c.events(1).at(-1)?.seq ?? 0;
    const events: ReturnType<typeof c.events> = [];
    const coquiAtCheers: (string | null)[] = [];
    const sunAtCheers: (string | null)[] = [];
    const showAtCheers: Record<number, string | null> = {};
    const towardAtScore: Record<number, number> = {};
    const collect = () => {
      const { score, towardLevel } = c.state().session;
      towardAtScore[score] = towardLevel;
      const fresh = c.events(200).filter((e) => e.seq > lastSeq);
      events.push(...fresh);
      lastSeq = fresh.at(-1)?.seq ?? lastSeq;
      if (fresh.some((e) => e.name === 'cheer')) {
        coquiAtCheers.push(c.coqui());
        sunAtCheers.push(c.sun());
        showAtCheers[towardLevel] = c.cheerShow();
      }
    };
    for (let t = 0; t < 300_000 && c.state().session.score < 50; t += 100) {
      c.step(100);
      collect();
      const lowest = [...c.letters()].sort((a, b) => b.y - a.y)[0];
      if (lowest !== undefined) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: lowest.letter }));
        collect();
      }
    }
    return { events, session: c.state().session, coquiAtCheers, sunAtCheers, showAtCheers, towardAtScore, levelUpShow: c.levelUpShow() };
  });

  expect(played.session).toMatchObject({ status: 'playing', score: 50, level: 2, towardLevel: 0 });
  // The progress bar's count: one more each hit, back to 0 at the level-up.
  expect([1, 9, 10, 13, 49, 50].map((score) => played.towardAtScore[score])).toEqual([1, 9, 10, 13, 49, 0]);
  // The bar shows full through the celebration, then empties for level 2.
  const bar = page.getByRole('progressbar', { name: STRINGS.es.toNextLevel });
  await expect(bar).toHaveAttribute('aria-valuenow', '50');
  await expect(bar.locator('.progress-segment[data-done]')).toHaveCount(5);
  // The coquí sings at every cheer.
  expect(played.coquiAtCheers).toEqual(Array.from({ length: 5 }, () => 'coquiSings'));
  // The sun's rays spin at each, and celebrate at the level-up.
  expect(played.sunAtCheers).toEqual(['spin', 'spin', 'spin', 'spin', 'celebrate']);
  // And the cheers build up: a rainbow, parrots, then a dance.
  expect(played.showAtCheers[10]).toBeNull();
  expect(played.showAtCheers[20]).toBe('rainbow');
  expect(played.showAtCheers[30]).toBe('parrots');
  expect(played.showAtCheers[40]).toBe('dance');
  const cheers = played.events.filter((e) => e.name === 'cheer');
  expect(cheers.map((e) => e.payload)).toEqual(
    [10, 20, 30, 40, 50].map((hits) => ({ phrase: expect.any(String), hits })),
  );
  // Each sound is logged just before its event.
  const aroundHit = (score: number) => {
    const at = played.events.findIndex((e) => e.name === 'hit' && e.payload.score === score);
    const next = played.events.findIndex((e, i) => i > at && e.name === 'hit');
    return played.events
      .slice(at - 1, next === -1 ? undefined : next - 1)
      .filter((e) => ['hit', 'sound', 'levelUp', 'cheer'].includes(e.name))
      .map((e) => (e.name === 'sound' ? `sound:${e.payload.cue}` : e.name));
  };
  // The 10th hit's pop, then the coquí's song for the cheer; no level-up.
  expect(aroundHit(10)).toEqual(['sound:pop', 'hit', 'sound:coqui', 'cheer']);
  // The 50th: the level-up's jingle, then the cheer, with no song on top of it.
  // The choir and the parranda, when it's their turn, have a sound of their own.
  expect(['flowers', 'fireworks', 'choir', 'kites', 'parranda']).toContain(played.levelUpShow);
  const own = ['choir', 'parranda'].includes(played.levelUpShow ?? '') ? [`sound:${played.levelUpShow}`] : [];
  expect(aroundHit(50)).toEqual(['sound:pop', 'hit', 'sound:jingle', ...own, 'levelUp', 'cheer']);

  // The banner shows "¡Nivel 2!" in place of the 50th hit's phrase, and takes no taps.
  const banner = page.locator('.cheer-banner');
  await expect(banner).toContainText('¡Nivel 2!');
  expect(await banner.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
  // After the celebration the bar empties for level 2.
  await expect(bar).toHaveAttribute('aria-valuenow', '0', { timeout: 6000 });

  // The celebration: the letters hold and keys do nothing for 2.5 seconds of game time, then it's over.
  const celebration = await page.evaluate(() => {
    const c = window.__chiqui;
    if (!c) throw new Error('No debug hook');
    const positions = () => c.letters().map((l) => `${l.letter}@${l.y}`);
    const before = positions();
    const lowest = [...c.letters()].sort((a, b) => b.y - a.y)[0];
    if (lowest !== undefined) window.dispatchEvent(new KeyboardEvent('keydown', { key: lowest.letter }));
    const scoreAfterKey = c.state().session.score;
    const held = c.step(2400);
    const after = positions();
    const over = c.step(200);
    return { before, after, scoreAfterKey, held: held.map((e) => e.name), over: over.map((e) => e.name) };
  });
  expect(celebration.after).toEqual(celebration.before);
  expect(celebration.scoreAfterKey).toBe(50);
  expect(celebration.held).toEqual([]);
  expect(celebration.over[0]).toBe('celebrationOver');
  await expect(banner).toHaveCount(0, { timeout: 5000 });

  // Then play goes on, and the 60th hit's cheer shows its phrase from the string table.
  const sixtieth = await page.evaluate(() => {
    const c = window.__chiqui;
    if (!c) throw new Error('No debug hook');
    // Ten more hits, at level 2: the 60th hit of the game.
    for (let t = 0; t < 120_000 && c.state().session.towardLevel < 10; t += 100) {
      c.step(100);
      const lowest = [...c.letters()].sort((a, b) => b.y - a.y)[0];
      if (lowest !== undefined) window.dispatchEvent(new KeyboardEvent('keydown', { key: lowest.letter }));
    }
    const cheer = c.events(50).filter((e) => e.name === 'cheer').at(-1);
    return cheer?.name === 'cheer' ? { ...cheer.payload, score: c.state().session.score } : null;
  });
  // At level 2 each hit scores 2: 50 + 10 × 2.
  expect(sixtieth).toMatchObject({ hits: 60, score: 70 });
  if (sixtieth === null) throw new Error('No cheer at 60');
  await expect(banner).toContainText(cheerText(sixtieth.phrase, 'es'));
  // It goes away after about 1.5 seconds.
  await expect(banner).toHaveCount(0, { timeout: 5000 });
});

test('butterflies: a letter with the butterfly effect settles on a plant and stays; a new game starts with none', async ({
  page,
}) => {
  await startWithSettings(page, { mode: 'relaxed' });
  const played = await page.evaluate(() => {
    const c = window.__chiqui;
    if (!c) throw new Error('No debug hook');
    let caught = 0;
    let lastSeq = 0;
    for (let t = 0; t < 600_000 && caught < 2; t += 100) {
      c.step(100);
      const [letter] = c.letters();
      if (letter !== undefined) window.dispatchEvent(new KeyboardEvent('keydown', { key: letter.letter }));
      for (const e of c.events(50)) {
        if (e.seq <= lastSeq) continue;
        lastSeq = e.seq;
        if (e.name === 'fancyHit' && e.payload.effect === 'butterfly') caught += 1;
      }
    }
    return { caught, butterflies: c.butterflies(), garden: c.garden() };
  });
  expect(played.caught).toBe(2);
  expect(played.butterflies).toHaveLength(2);
  for (const plant of played.butterflies) expect(played.garden).toContain(plant);

  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: STRINGS.es.backToTitle }).click();
  expect(await page.evaluate(() => window.__chiqui?.butterflies())).toEqual([]);
});

test('the coquí’s snack: it eats the letter with the snack effect, and is itself again after', async ({ page }) => {
  await startWithSettings(page, { mode: 'relaxed' });
  const looks = await page.evaluate(() => {
    const c = window.__chiqui;
    if (!c) throw new Error('No debug hook');
    for (let t = 0; t < 600_000; t += 100) {
      c.step(100);
      const [letter] = c.letters();
      if (letter === undefined) continue;
      window.dispatchEvent(new KeyboardEvent('keydown', { key: letter.letter }));
      const last = c.events(5).filter((e) => e.name === 'fancyHit').at(-1);
      if (last?.name === 'fancyHit' && last.payload.effect === 'snack') return { eating: c.coqui(), at: c.coquiAt() };
    }
    return null;
  });
  expect(looks?.eating).toBe('coquiEats');
  await expect.poll(() => page.evaluate(() => window.__chiqui?.coqui()), { timeout: 5000 }).toBe('coquiYum');
  await expect.poll(() => page.evaluate(() => window.__chiqui?.coqui()), { timeout: 5000 }).toBe('coqui');
  expect(await page.evaluate(() => window.__chiqui?.coquiAt())).toBe(looks?.at);
});

test('key mashing brings a calm down: keys do nothing during it, and work again after', async ({ page }) => {
  await startWithSettings(page, {});

  // Mash: three keys at the same moment, none of them a falling letter.
  const mashed = await page.evaluate(() => {
    const c = window.__chiqui;
    if (!c) throw new Error('No debug hook');
    for (let ms = 0; ms < 10_000 && c.letters().length === 0; ms += 100) c.step(100);
    const falling = c.letters().map((l) => l.letter as string);
    const lastSeq = c.events(1).at(-1)?.seq ?? 0;
    for (const key of [...'QZXJWK'].filter((k) => !falling.includes(k)).slice(0, 3)) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key }));
    }
    return c.events(50).filter((e) => e.seq > lastSeq);
  });
  // Two wrong keys, then the third is noticed as mashing: no boop for it,
  // the whoop, and the voice says "¡Despacio!". The voice's events and the
  // sound gate's notes (a key press wakes the audio) are only a log, timed
  // by the browser, so they are left out.
  const audioLog = ['speak', 'utterance', 'voices', 'speechGaveUp', 'audio'];
  const heard = mashed.filter((e) => !audioLog.includes(e.name));
  expect(heard.map((e) => (e.name === 'sound' ? `sound:${e.payload.cue}` : e.name))).toEqual([
    'sound:boop',
    'wrongKey',
    'sound:boop',
    'wrongKey',
    'sound:whoop',
    'calmDown',
  ]);
  // The voice speaks once its list is in, which may take a moment.
  await expect
    .poll(() => page.evaluate(() => window.__chiqui?.events(100).filter((e) => e.name === 'speak').map((e) => e.payload)))
    .toContainEqual(expect.objectContaining({ text: STRINGS.es.slowDown, language: 'es' }));
  await expect.poll(() => session(page)).toMatchObject({ calmDowns: 1, wrongKeys: 2, score: 0 });
  await expect(page.locator('.keyboard-hint[data-calm]')).toBeVisible();
  // It fades down to dim.
  await expect
    .poll(() => page.locator('.keyboard-hint').evaluate((el) => Number(getComputedStyle(el).opacity)))
    .toBeLessThan(0.5);

  // During the calm down, a falling letter's key does nothing, and letters keep falling.
  const during = await page.evaluate(() => {
    const c = window.__chiqui;
    if (!c) throw new Error('No debug hook');
    c.step(500);
    const lowest = [...c.letters()].sort((a, b) => b.y - a.y)[0];
    if (lowest === undefined) throw new Error('No letter falling');
    const lastSeq = c.events(1).at(-1)?.seq ?? 0;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: lowest.letter }));
    const caused = c.events(50).filter((e) => e.seq > lastSeq);
    return { caused, stillThere: c.letters().some((l) => l.id === lowest.id) };
  });
  expect({ ...during, caused: during.caused.filter((e) => !audioLog.includes(e.name)) }).toEqual({
    caused: [],
    stillThere: true,
  });
  expect(await session(page)).toMatchObject({ score: 0, wrongKeys: 2, calmDowns: 1 });

  // Two seconds after it started, it's over: the hint brightens and keys work again.
  const over = await page.evaluate(() => {
    const c = window.__chiqui;
    if (!c) throw new Error('No debug hook');
    const calmOver = c.step(1600).filter((e) => e.name === 'calmOver');
    const lowest = [...c.letters()].sort((a, b) => b.y - a.y)[0];
    if (lowest === undefined) throw new Error('No letter falling');
    const lastSeq = c.events(1).at(-1)?.seq ?? 0;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: lowest.letter }));
    return { calmOver: calmOver.length, after: c.events(50).filter((e) => e.seq > lastSeq).map((e) => e.name) };
  });
  expect(over.calmOver).toBe(1);
  expect(over.after).toContain('hit');
  await expect(page.locator('.keyboard-hint[data-calm]')).toHaveCount(0);
  await expect.poll(() => session(page)).toMatchObject({ score: 1, calmDowns: 1 });
});

test('the playground plays back everything on its menu, and saves nothing', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem('chiqui-teclas:settings', JSON.stringify({ sound: false }));
    localStorage.setItem('chiqui-teclas:stickers', JSON.stringify({ sol: 1 }));
  });
  await page.goto('?playground=1&debug=1');
  await waitForScene(page);
  const saved = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
  const before = await saved();
  const strings = PLAYGROUND_STRINGS.es;
  const tab = (group: PlaybackGroup) => page.getByRole('button', { name: strings.groups[group], exact: true }).click();
  const tap = (item: string) => page.locator(`[data-item="${item}"]`).click();

  // A few by what the scene says it's showing.
  await tab('levels');
  await tap('levelUp-parranda');
  await expect.poll(() => page.evaluate(() => window.__chiqui?.levelUpShow())).toBe('parranda');
  await tap('levelUp-fireworks');
  await expect.poll(() => page.evaluate(() => window.__chiqui?.levelUpShow())).toBe('fireworks');
  await tab('cheers');
  await tap('cheer-20');
  await expect.poll(() => page.evaluate(() => window.__chiqui?.cheerShow())).toBe('rainbow');
  await tab('garden');
  await tap('rain');
  expect(await page.evaluate(() => window.__chiqui?.events(5).some((e) => e.name === 'weather' && e.payload.raining))).toBe(true);

  // Then all of the letters, garden and sounds: none breaks the page, and every sound plays.
  for (const group of ['letters', 'garden', 'sounds'] as const) {
    await tab(group);
    for (const { id } of PLAYBACK[group]) await tap(id);
  }
  const cues = PLAYBACK.sounds.map((item) => item.id.replace('sound-', ''));
  await expect
    .poll(() => page.evaluate(() => window.__chiqui?.events(200).flatMap((e) => (e.name === 'sound' ? [e.payload.cue] : []))))
    .toEqual(expect.arrayContaining(cues));

  // A letter's key says its name, in the language showing, and so does typing it, whichever group shows.
  const said = () =>
    page.evaluate(() => window.__chiqui?.events(50).flatMap((e) => (e.name === 'speak' ? [`${e.payload.language} ${e.payload.text}`] : [])).at(-1));
  await tab('names');
  await tap('name-Ñ');
  await expect.poll(said).toBe(`es ${letterName('Ñ', 'es')}`);
  await page.getByRole('button', { name: LANGUAGE_NAMES.en }).click();
  await tap('name-B');
  await expect.poll(said).toBe(`en ${letterName('B', 'en')}`);
  await page.getByRole('button', { name: LANGUAGE_NAMES.es }).click();
  await tab('sounds');
  await page.keyboard.press('j');
  await expect.poll(said).toBe(`es ${letterName('J', 'es')}`);

  // The screens come up over the menu, and go back to it.
  await tab('screens');
  await tap('gameOver');
  await expect(page.getByTestId('new-stickers').locator('img')).toHaveCount(9);
  await page.getByRole('button', { name: STRINGS.es.playAgain }).click();
  await tap('idle');
  await page.getByTestId('idle-pause').click();
  await expect(page.getByTestId('idle-pause')).toHaveCount(0);

  expect(errors).toEqual([]);
  expect(await saved()).toBe(before);
});

test('nobody playing: 20 seconds with no key brings "¿Sigues ahí?", asked by the voice; Space or a tap goes on', async ({
  page,
}) => {
  await startWithSettings(page, { mode: 'relaxed' });

  /** Steps until the game pauses itself, up to a minute; the game time it took, and the events. */
  const untilIdle = () =>
    page.evaluate(() => {
      const c = window.__chiqui;
      if (!c) throw new Error('No debug hook');
      const names: string[] = [];
      for (let ms = 100; ms <= 60_000; ms += 100) {
        const events = c.step(100);
        names.push(...events.map((e) => e.name));
        if (events.some((e) => e.name === 'idlePause')) return { ms, names };
      }
      return { ms: null, names };
    });
  const screen = page.getByTestId('idle-pause');
  const question = page.getByRole('heading', { name: STRINGS.es.stillThere });

  // A key first, then nothing: 20 seconds of game time later it pauses itself.
  const typed = await page.evaluate(() => {
    const c = window.__chiqui;
    for (let ms = 0; ms < 10_000 && (c?.letters().length ?? 0) === 0; ms += 100) c?.step(100);
    const letter = c?.letters()[0]?.letter ?? 'A';
    window.dispatchEvent(new KeyboardEvent('keydown', { key: letter }));
    return c?.state().session.score;
  });
  expect(typed).toBe(1);
  const first = await untilIdle();
  expect(first.ms).toBe(20_000);
  expect(first.names.filter((name) => name === 'miss').length).toBeLessThan(3);
  expect(await session(page)).toMatchObject({ status: 'paused', pauseReason: 'idle', idlePauses: 1 });
  await expect(question).toBeVisible();
  await expect(page.getByRole('button', { name: STRINGS.es.imHere })).toBeVisible();
  await expect(page.getByRole('heading', { name: STRINGS.es.paused })).toHaveCount(0);
  await expect
    .poll(() => page.evaluate(() => window.__chiqui?.events(100).filter((e) => e.name === 'speak').map((e) => e.payload)))
    .toContainEqual(expect.objectContaining({ text: STRINGS.es.stillThere, language: 'es' }));

  // The game holds while it shows: step() says it's paused, and the letters stay put.
  const held = await page.evaluate(() => {
    try {
      window.__chiqui?.step(100);
      return 'stepped';
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  });
  expect(held).toMatch(/paused/);

  // Space goes on, with the full 20 seconds again.
  await page.keyboard.press('Space');
  await expect.poll(() => session(page)).toMatchObject({ status: 'playing', pauseReason: null });
  await expect(screen).toHaveCount(0);
  const second = await untilIdle();
  expect(second.ms).not.toBeNull();
  expect(second.ms ?? Infinity).toBeLessThanOrEqual(20_000);

  // A tap (here a click) anywhere on the screen goes on too.
  await expect(screen).toBeVisible();
  await page.mouse.click(12, 12);
  await expect.poll(() => session(page)).toMatchObject({ status: 'playing', idlePauses: 2 });
  await expect(screen).toHaveCount(0);

  // And its other button goes back to Title.
  expect((await untilIdle()).ms).not.toBeNull();
  await page.getByRole('button', { name: STRINGS.es.backToTitle }).click();
  await expect(page.locator('.title-screen')).toBeVisible();
  await expectNoRound(page);
});

test('with a keyboard, the HUD sits beside the keys: the score right of M, the level left of Z', async ({ page }) => {
  await startWithSettings(page, {});
  await expect(page.locator('.hud')).toHaveAttribute('data-place', 'keyboard');
  await expect(page.getByTestId('hud-score')).toHaveText('Puntos 0');
  await expect(page.getByTestId('hud-level')).toHaveText('Nivel 1');
  const box = async (selector: string) => {
    const found = await page.locator(selector).boundingBox();
    if (found === null) throw new Error(`No box for ${selector}`);
    return found;
  };
  const score = await box('.hud-score-spot');
  const level = await box('.hud-level-spot');
  const m = await box('[data-key="M"]');
  const z = await box('[data-key="Z"]');
  const p = await box('[data-key="P"]');
  const q = await box('[data-key="Q"]');
  // In M's row, after it, up to where P ends; and before Z, from where Q begins.
  expect(score.y).toBeCloseTo(m.y, 0);
  expect(score.x).toBeGreaterThanOrEqual(m.x + m.width);
  expect(score.x + score.width).toBeCloseTo(p.x + p.width, 0);
  expect(level.y).toBeCloseTo(z.y, 0);
  expect(level.x).toBeCloseTo(q.x, 0);
  expect(level.x + level.width).toBeLessThanOrEqual(z.x);
  // The progress bar is in the score's spot.
  const bar = await box('.hud-score-spot .progress-bar');
  expect(bar.x).toBeGreaterThanOrEqual(score.x);
  expect(bar.x + bar.width).toBeLessThanOrEqual(score.x + score.width);
});

test('with no keyboard, the HUD draws over the letters, on a see-through backing', async ({ page }) => {
  await startWithSettings(page, { keyboardHint: 'off' });
  await expect(page.locator('.hud')).toHaveAttribute('data-place', 'corner');
  // A letter right in the HUD's corner, where the score is.
  await page.evaluate(() => {
    window.__chiqui?.spawn('C', 0);
    window.__chiqui?.step(100);
  });
  const hud = page.locator('.hud');
  await expect(hud).toBeVisible();
  const box = await hud.boundingBox();
  expect(box).not.toBeNull();
  // Hit testing skips pointer-events: none (the screens layer), so turn it on
  // for the HUD here; then the topmost element painted there is the HUD's.
  const onTop = await page.evaluate(
    ({ x, y }) => {
      const hudElement = document.querySelector<HTMLElement>('.hud');
      if (!hudElement) return false;
      hudElement.style.pointerEvents = 'auto';
      const top = document.elementFromPoint(x, y);
      hudElement.style.pointerEvents = '';
      return top?.closest('.hud') === hudElement;
    },
    { x: (box?.x ?? 0) + (box?.width ?? 0) / 2, y: (box?.y ?? 0) + (box?.height ?? 0) / 2 },
  );
  expect(onTop).toBe(true);
  const alpha = await hud.evaluate((element) => {
    const match = /rgba?\([^)]*[,/]\s*([\d.]+%?)\s*\)/.exec(getComputedStyle(element).backgroundColor);
    const value = match?.[1] ?? '1';
    return value.endsWith('%') ? Number.parseFloat(value) / 100 : Number(value);
  });
  expect(alpha).toBeGreaterThan(0.3);
  expect(alpha).toBeLessThan(0.8);
});

test('kid mode: the full-screen button goes full screen and locks the keyboard, so Esc still pauses', async ({
  page,
}) => {
  // Count the keyboard lock calls (Chromium has the API).
  await page.addInitScript(() => {
    const keyboard = (navigator as Navigator & { keyboard?: { lock(): Promise<void>; unlock(): void } }).keyboard;
    if (!keyboard) return;
    const record = window as Window & { lockCalls?: string[] };
    record.lockCalls = [];
    const lock = keyboard.lock.bind(keyboard);
    const unlock = keyboard.unlock.bind(keyboard);
    keyboard.lock = () => {
      record.lockCalls?.push('lock');
      return lock();
    };
    keyboard.unlock = () => {
      record.lockCalls?.push('unlock');
      unlock();
    };
  });
  await startWithSettings(page, {});
  const lockCalls = () => page.evaluate(() => (window as Window & { lockCalls?: string[] }).lockCalls ?? []);

  // From Pause, where a parent lands after holding Esc.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: STRINGS.es.paused })).toBeVisible();
  await page.getByRole('button', { name: STRINGS.es.fullScreen, exact: true }).click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement !== null)).toBe(true);
  expect(await lockCalls()).toContain('lock');
  await expect(page.getByRole('button', { name: STRINGS.es.exitFullScreen })).toBeVisible();

  // Space resumes and Esc pauses again, in full screen.
  await page.keyboard.press('Space');
  await expect(page.getByRole('heading', { name: STRINGS.es.paused })).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: STRINGS.es.paused })).toBeVisible();

  // The button leaves full screen and drops the lock.
  await page.getByRole('button', { name: STRINGS.es.exitFullScreen }).click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
  expect(await lockCalls()).toContain('unlock');
  await expect(page.getByRole('button', { name: STRINGS.es.fullScreen, exact: true })).toBeVisible();
});

test.describe('tap mode, on a touch screen the size of an iPad', () => {
  // A touch screen: Chromium then reports a finger as the main pointer, so
  // Automatic turns tap mode on. Taps are real touches, through `tap()`,
  // which waits for a key to hold still: reduced motion stops the lit key's
  // pulse.
  test.use({ hasTouch: true, viewport: { width: 1024, height: 768 }, reducedMotion: 'reduce' });

  test('plays by tapping the hint’s keys, and a physical key press turns tap mode off', async ({ page }) => {
    await page.goto(`?debug=1&seed=${SEED}`);
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);

    // Title: "Toca para jugar", on screen and in the voice, with no Space bar.
    await expect(page.getByText(STRINGS.es.tapToPlay)).toBeVisible();
    await expect(page.getByText(STRINGS.es.pressSpaceToPlay)).toHaveCount(0);
    await expect(page.locator('.space-bar')).toHaveCount(0);
    // The voice waits for a first gesture that doesn't start a game: a tap on the title.
    await page.getByRole('heading', { name: STRINGS.es.title }).tap();
    await expect
      .poll(() => page.evaluate(() => window.__chiqui?.events(100).filter((e) => e.name === 'speak').map((e) => e.payload)))
      .toContainEqual(expect.objectContaining({ text: STRINGS.es.tapToPlay }));
    await page.evaluate(() => window.__chiqui?.pause());
    await page.getByRole('button', { name: STRINGS.es.play }).tap();
    await expect.poll(() => session(page)).toMatchObject({ status: 'playing', tapMode: true });
    await waitForScene(page);

    // The hint shows, as the keyboard to tap, with keys at least 56 px tall.
    const hint = page.locator('.keyboard-hint[data-tap]');
    await expect(hint).toBeVisible();
    const keyHeights = await page
      .locator('.keyboard-hint .key')
      .evaluateAll((keys) => keys.map((key) => key.getBoundingClientRect().height));
    expect(keyHeights).toHaveLength(26);
    expect(Math.min(...keyHeights)).toBeGreaterThanOrEqual(56);
    expect(await hint.evaluate((element) => getComputedStyle(element).touchAction)).toBe('none');
    expect(await hint.evaluate((element) => getComputedStyle(element).userSelect)).toBe('none');

    // Taps for hits: each letter as it comes, by a real touch on its key.
    for (let hits = 1; hits <= 3; hits++) {
      const letter = await page.evaluate(() => {
        for (let ms = 0; ms < 10_000 && (window.__chiqui?.letters().length ?? 0) === 0; ms += 100) {
          window.__chiqui?.step(100);
        }
        return window.__chiqui?.letters()[0]?.letter;
      });
      expect(letter).toBeDefined();
      await page.locator(`.keyboard-hint [data-key="${letter ?? ''}"]`).tap();
      await expect.poll(() => session(page)).toMatchObject({ score: hits, wrongKeys: 0 });
    }
    const tapped = await page.evaluate(() => window.__chiqui?.events(40).filter((e) => e.name === 'keyTapped'));
    expect(tapped).toHaveLength(3);

    // A wrong key: a letter that isn't falling, which boops and costs nothing.
    const wrong = await page.evaluate(() => {
      const c = window.__chiqui;
      c?.step(100);
      const falling: string[] = c?.letters().map((l) => l.letter) ?? [];
      return [...'ZQXJWK'].find((key) => !falling.includes(key)) ?? 'Z';
    });
    await page.locator(`.keyboard-hint [data-key="${wrong}"]`).tap();
    await expect.poll(() => session(page)).toMatchObject({ score: 3, wrongKeys: 1 });

    // The debug hook taps too, and returns what the tap caused.
    const hookTap = await page.evaluate(() => {
      const c = window.__chiqui;
      if (!c) throw new Error('No debug hook');
      c.spawn('M', 0.5);
      return c.tap('m').map((e) => e.name);
    });
    expect(hookTap).toEqual(expect.arrayContaining(['keyTapped', 'hit']));

    // The HUD's pause button pauses; the Pause screen's button resumes.
    await page.getByRole('button', { name: STRINGS.es.pause }).tap();
    await expect(page.getByRole('heading', { name: STRINGS.es.paused })).toBeVisible();
    await page.getByRole('button', { name: STRINGS.es.resume }).tap();
    await expect.poll(async () => (await session(page))?.status).toBe('playing');

    // A physical letter key: tap mode is off for the rest of the page. This
    // game keeps its keyboard; the Title and the next game go back to keys.
    await page.keyboard.press('q');
    expect(await page.evaluate(() => window.__chiqui?.state().device.letterKeyPressed)).toBe(true);
    await expect(hint).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: STRINGS.es.backToTitle }).tap();
    await expect(page.getByText(STRINGS.es.pressSpaceToPlay)).toBeVisible();
    await expect(page.locator('.space-bar')).toBeVisible();
    await page.keyboard.press('Space');
    await expect.poll(() => session(page)).toMatchObject({ status: 'playing', tapMode: false });
    await page.evaluate(() => window.__chiqui?.step(500));
    await expect(page.locator('.keyboard-hint')).toBeVisible();
    await expect(page.locator('.keyboard-hint[data-tap]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: STRINGS.es.pause })).toHaveCount(0);
  });

  test('nobody playing in Reto: the third letter in a row to fall pauses it and gives the lives back, and a tap on the keyboard goes on', async ({
    page,
  }) => {
    await startWithSettings(page, { mode: 'challenge', tapMode: 'on' });
    const played = await page.evaluate(() => {
      const c = window.__chiqui;
      if (!c) throw new Error('No debug hook');
      const lives: (number | null)[] = [];
      for (let ms = 0; ms < 60_000; ms += 100) {
        const events = c.step(100);
        for (const e of events) if (e.name === 'miss') lives.push(e.payload.lives);
        const pause = events.find((e) => e.name === 'idlePause');
        if (pause) return { lives, last: events.at(-1)?.name, back: pause.payload.lives, weather: c.weather() };
      }
      return { lives, last: null };
    });
    // Before the lives run out; nobody was playing, so the pause gives all three back, and the sky clears.
    expect(played).toEqual({ lives: [4, 3, 2], last: 'idlePause', back: 5, weather: { clouds: 0, raining: false } });
    expect(await session(page)).toMatchObject({ status: 'paused', lives: 5 });
    await expect(page.getByRole('heading', { name: STRINGS.es.stillThere })).toBeVisible();
    await expect(page.getByText(STRINGS.es.tapToResume)).toBeVisible();
    await expect(page.locator('.idle-screen .space-bar')).toHaveCount(0);

    // A tap where the keyboard is goes on, and taps no key: no wrong key, no hit.
    const key = await page.locator('.keyboard-hint [data-key="Z"]').boundingBox();
    if (key === null) throw new Error('No Z key');
    await page.touchscreen.tap(key.x + key.width / 2, key.y + key.height / 2);
    await expect.poll(() => session(page)).toMatchObject({ status: 'playing', idlePauses: 1, wrongKeys: 0, lives: 5 });
    await expect(page.getByTestId('idle-pause')).toHaveCount(0);
  });

  test('tap mode shows the keyboard even when Setup turned the hint off', async ({ page }) => {
    await startWithSettings(page, { keyboardHint: false, tapMode: 'on' });
    await page.evaluate(() => window.__chiqui?.step(500));
    await expect(page.locator('.keyboard-hint[data-tap] .key')).toHaveCount(26);
  });
});
