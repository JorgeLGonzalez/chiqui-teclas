---
name: play-check
description: Play a seeded Chiqui Teclas game in the dev preview through the ?debug=1 hook (window.__chiqui) and report what happened. Use after any change to the play scene, the bus, the Redux session, or the screens, and whenever asked to play-check or try the game.
---

# Play check

Play one seeded game in the preview and report what you saw. Read and drive
the game only through `window.__chiqui` (documented in `src/debug/hook.ts`),
never from canvas pixels.

Play with `pause()` and `step(ms)`, not by waiting. The preview pane often
runs hidden and draws a frame a second or none at all, so real-time waits
barely move the game and never replay the same way. With the clock held,
`step(ms)` moves the game exactly that far at once.

## 1. Open the game

1. Start the `dev` server from `.claude/launch.json` with `preview_start`.
   If 5173 is taken, it uses the port it reports.
2. Pick the mode, in Setup (the gear on Title) or straight in saved
   settings, from the page: for Reto,
   `localStorage.setItem('chiqui-teclas:settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('chiqui-teclas:settings') ?? '{}'), mode: 'challenge' }))`.
   Use `'relaxed'` for Relajado. This persists in the preview's browser.
3. Navigate to `http://localhost:<port>/?debug=1&seed=1234` (any seed; say
   which in the report). Leave `?speed=` out: it only scales real time.

## 2. Play

Run this with `javascript_tool` in one call. It waits for the scene, starts a
game, then plays 60 s of game time: it types most letters as they appear,
lets every fourth one fall, and presses one wrong key. Change the numbers if
the task calls for something else.

```js
const c = window.__chiqui;
if (!c) throw new Error('No window.__chiqui: load the page with ?debug=1');
const key = (k) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k }));
const status = () => c.state().session.status;

// Wait for the Title screen; Space before React has drawn it does nothing.
for (let i = 0; !document.querySelector('.title-screen'); i++) {
  if (i > 100) throw new Error(`No Title screen; the game is ${status()}`);
  await new Promise((r) => setTimeout(r, 100));
}

// Hold the clock, then start a game with Space. The scene keeps a start sent
// before it has loaded, so there's no need to wait for it first.
c.pause();
key(' ');
if (status() !== 'playing') throw new Error(`Game is ${status()} after Space`);

// Wait for the play scene. Until it loads, step() throws "has not started".
for (let i = 0; ; i++) {
  try { c.step(0); break; } catch (e) {
    if (i > 100 || !e.message.includes('has not started')) throw e;
    await new Promise((r) => setTimeout(r, 100));
  }
}
c.step(100);
key([...'ZQX'].find((k) => !c.letters().some((l) => l.letter === k))); // one wrong key

const handled = new Set();
let seen = 0;
let typed = 0;
for (let t = 0; t < 60_000 && status() !== 'over'; t += 200) {
  // A window that loses focus pauses the game, as a hidden tab would.
  if (status() === 'paused') key(' ');
  c.step(200);
  for (const l of c.letters()) {
    if (handled.has(l.id)) continue;
    handled.add(l.id);
    seen += 1;
    if (seen % 4 !== 0) { key(l.letter); typed += 1; }
  }
}

const counts = {};
for (const e of c.events(500)) counts[e.name] = (counts[e.name] ?? 0) + 1;
({ seed: c.events(500).find((e) => e.name === 'start')?.payload.seed,
   session: c.state().session, lettersSeen: seen, typed, counts,
   onScreen: c.letters(), last: c.events(5) })
```

## 3. Check

- `session.score` is the sum of each `hit` event's points, its level (`counts.hit` while the game stays at level 1), and `session.misses` equals `counts.miss`.
- `session.wrongKeys` is 1; a miss never counts as a wrong key.
- Reto: `session.lives` is 5 minus the misses, and at 0 the status is `over`
  with a `gameOver` event. Relajado: `lives` is null and it never ends.
- Every 50 hits there is a `levelUp` with the mode, and `level` follows it
  (Relajado steps down after 3 misses in a row). A game starts one level
  below `state().levels[mode]`, the best saved on the page; clear
  `chiqui-teclas:levels` in `localStorage` to start at 1. Every 10th hit
  is a `cheer`. A level-up's celebration holds the letters and ignores keys
  for 2.5 s of game time, until `celebrationOver`, so keys typed then don't
  count.
- `read_console_messages` with `onlyErrors: true` shows nothing. Each bus
  event is also a `[chiqui] {json}` line there.
- Replay: reload with the same seed and run the script again; the counts
  and the session must match exactly.

To check the screens, read the page's text (`get_page_text` or
`read_page`) and click their buttons: Esc opens Pause, its button goes back
to Title, and `step(0)` then throws "No game is running". Game over shows in
Reto when lives reach 0.

For the change you made, add checks of your own: `spawn(char, x?)` puts a
chosen letter on screen, and `step()` returns the events each step caused.

## 4. Report

Say the seed and mode, the final session (status, score, lives, level,
misses, wrong keys), the event counts, whether the replay matched, and any
console errors or check that failed. A screenshot is optional; take it last,
since it can take focus from the page and pause the game.
