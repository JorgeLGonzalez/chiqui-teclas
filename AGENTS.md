# Chiqui Teclas: agent instructions

A browser typing game for a 5-year-old in a Spanish-first, bilingual Puerto Rican
family. Letters fall; the child types each one before it reaches the bottom.
Static site with no server of its own (v2 sends usage rows to a Google Sheet),
deployed to GitHub Pages.

`SPEC.md` is the source of truth for behavior. Read the sections your task names
before you start. If your change alters behavior, update `SPEC.md` in the same PR.

## Commands

- `npm run dev`: dev server at http://localhost:5173/
- `npm run check:fast`: typecheck, lint and unit tests. Run it often.
- `npm run check`: everything CI runs (`check:fast`, then `test:smoke`). Your
  work is done when it passes.
- `npm run test:smoke`: the production build, then the Playwright smoke test
  (`e2e/`, Chromium only) against `vite preview` on port 4317. Run
  `npx playwright install chromium` once per machine first.
- `npm run test`: Vitest once. `npx vitest <file>` for one file.
- `npm run build` then `npm run preview`: the built site at
  http://localhost:4173/chiqui-teclas/ (the same path as on GitHub Pages).

## The one rule

Nothing that changes every frame goes into Redux. Letter positions, speeds and
the list of letters on screen live inside the Phaser scene. Redux gets only
discrete events (hit, miss, wrong key, level-up, game over), a few per second
at most.

## Where code lives

- `src/logic/`: pure logic. No Phaser, React or DOM imports. Fully unit-tested.
- `src/state/`: Redux Toolkit store, slices, typed hooks, listener middleware.
- `src/game/`: Phaser only. The play scene, its effects and sounds.
- `src/audio/`: the shared audio unlock (`unlock.ts`) and Web Audio context
  (`audioContext.ts`), for sound effects and the voice, and the voice
  (`speech.ts`), which says caught letters and the Title's prompt with the
  recorded clips (`voiceClips.ts`, `clipVoice.ts`) or, with `?voice=tts`, the
  browser's speech.
- `scripts/`: Node scripts. `sounds.ts` synthesizes the sound effects into
  `public/sounds/` (`npm run sounds`); `garden.ts` and `stickers.ts` draw the
  garden and the stickers into `public/garden/` and `public/stickers/` (`npm
  run garden`, `npm run stickers`); `make-voice.ts` makes the voice clips in
  `public/voice/` with the Mac's voices (`npm run voice`, macOS only; `npm run
  voice -- level-` makes only the clips whose names start with `level-`);
  `import-voice.ts` splits one long recording of a person into clips (`npm run
  voice:import -- es letters recording.m4a`), with the splitting in `takes.ts`.
  Never commit a person's recording without the owner's OK: the repo is public.
- `src/analytics/`: usage analytics in the browser: the listener that turns
  session actions and page visibility into rows, and the beacon. The rows
  themselves are built and checked in `src/logic/analytics.ts`.
- `analytics/apps-script.js`: the Google Apps Script web app that adds the rows
  to the sheet. Its checks must match `src/logic/analytics.ts`; a test runs it.
- `src/ui/`: React screens (title, setup, pause, game over, HUD, keyboard hint).
- `src/debug/`: the `?debug=1` hook (`window.__chiqui`) and event log.
- `src/ui/Playground.tsx`, `src/logic/playback.ts`: the playground (`?playground=1`),
  a menu that plays back any reward or sound and saves nothing (SPEC: Playground).
- `e2e/`: the one Playwright smoke test.
- `src/config.ts`: every tuning number (speeds, timings, caps, lives), and the
  look (palette, outline, effects).
- `public/speech-lab.html`: the speech lab, a plain diagnostic page apart from the
  game for finding out what a device's voice needs (SPEC: Speech lab).
- `public/fonts/andika/`: the bundled Andika font and its license, credited in
  `CREDITS.md` with every other asset.
- Tests sit next to the code they test, as `*.test.ts`.

## Conventions

- Strict TypeScript. No `any`, no non-null assertions to silence the compiler.
- Current RTK: `createSlice`, a typed store, typed hooks via `.withTypes()`,
  listener middleware for side effects. No RTK Query.
- React and Phaser talk only through the typed event bus. The scene reads
  settings once when it starts and never subscribes to the store.
- All randomness goes through the seeded generator in `src/logic/` (task 1).
  Never call `Math.random()` in game code.
- On-screen text comes only from the string table, in Spanish and English.
- Tuning numbers live only in `src/config.ts`.
- Don't add a dependency without asking. Phaser stays pinned to an exact version.
- Phaser is version 4. Check the current Phaser docs or the types in
  `node_modules/phaser/types/phaser.d.ts`; much of what you remember is Phaser 3.
- American English in code, comments, commits and PRs. Spanish only in
  user-facing strings and letter names.

## Workflow

- One issue, one branch, one PR. Don't build ahead of the issue's scope.
- Never push to `main`; it's protected. Open a PR with `gh pr create` and fill in
  the template: what changed, how you verified it, a screenshot for visual
  changes, and whether it needs a device check.
- Label a PR `needs-device-check` if it touches audio, speech, iPad input,
  `dvh` or rotation. Safari and the iPad are checked by hand.

## Verifying gameplay

Load the page with `?debug=1&seed=…` (and `&speed=…` to speed up real time),
then read and drive the game through `window.__chiqui`; `src/debug/hook.ts`
documents it. Never judge game state from canvas pixels.

- Every bus event is logged to the console as `[chiqui] {json}`.
- `pause()` holds the real-time clock; then `step(ms)` moves the game exactly
  that far at once and returns the events it caused. Play this way: a hidden
  preview pane draws about one frame a second, so waiting on frames is slow
  and not repeatable.
- Start and type by sending key events to the window:
  `window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))`.
  A letter key turns tap mode's Automatic setting off for the page; in tap
  mode, `tap(char)` taps a key of the on-screen keyboard instead.
- Leaving the game alone (20 s of game time with no key, or 3 letters in a row
  falling) pauses it with "¿Sigues ahí?": `step()` stops at the `idlePause`
  and throws until a Space key event resumes it.
