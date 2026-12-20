# Chiqui Teclas: v1 spec

A browser game that teaches young kids where the letters are on a keyboard. Letters fall from the top of the screen; type each one before it reaches the bottom. It's a static site with no backend.

## Players and devices

- **Primary player:** a 5-year-old in a Puerto Rican family who speaks Spanish first and is becoming bilingual. A parent sets the game up, and the child plays.
- **Devices:** laptops and Chromebooks with a physical keyboard, and iPads with a physical keyboard.
- **iPad with no keyboard:** not in v1; see the roadmap. The game exists to teach the physical keyboard, and the iPad's on-screen keyboard covers half the screen and has a different layout.

## Stack

| Concern | Choice |
| --- | --- |
| Language | TypeScript, strict |
| Build | Vite |
| Game engine | Phaser, latest stable, pinned version |
| UI shell | React (current major) |
| State | Redux Toolkit |
| Font | Andika (SIL Open Font License), bundled with the site, not loaded from a CDN |
| Tests | Vitest |
| Hosting | GitHub Pages, deployed by GitHub Actions on push to `main` |
| Storage | `localStorage` only |

Start from Phaser's official React + TypeScript + Vite template if it's still maintained, since it already handles mounting Phaser inside React (including React StrictMode's double mount). Check the current Phaser docs rather than relying on memory, because the API differs between major versions.

## Architecture

**React owns every screen except gameplay:** title, setup, pause overlay, in-game HUD (heads-up display: score and lives, plus the keyboard hint), and game-over summary. **Phaser owns only the play scene:** spawning, falling, input matching, effects and sound.

### The one rule

**Nothing that changes every frame goes into Redux.** Letter positions, speeds and the list of letters on screen live inside the Phaser scene. Redux gets only discrete events (a hit, a miss, a level-up, game over), a few per second at most.

### Redux slices

- `settings`: language, letter case, letter set (with the name for "My name"), "Keyboard has Ñ", mode, voice timing, sound on/off, keyboard hint on/off. Persisted to `localStorage` by listener middleware. The defaults are Spanish, uppercase, all letters, Ñ off, Relajado, the voice speaking when a letter is caught, sound on and the keyboard hint on. "My name" can only be chosen with a name that makes a set, and the name is kept when another set is chosen.
- `session`: status (`idle | playing | paused | over`), score, lives, level, and counts of misses and wrong keys this game. The scene owns the game's progress, since it needs the level and never reads the store: it runs the scoring logic, and its events carry the results (the score after a hit; lives and level after a miss; the new level; the final score). A wrong key carries nothing and only adds to its count. The slice mirrors them rather than running the rules a second time. Actions that don't fit the status, such as a hit while paused, change nothing.
- `records`: best score per mode, updated at game over. Persisted.

Saved settings and records are checked field by field when the page loads: a field that is missing or not valid falls back to its default, and the rest keep their saved values. If `localStorage` can't be read or written, the game runs on the defaults and saves nothing.

Use the current RTK conventions: `createSlice`, a typed store, typed hooks via `.withTypes()`, and listener middleware for side effects such as persistence. There's no RTK Query, because there's no backend.

### Bridge between Phaser and React

- A typed event bus. The scene emits `hit`, `miss`, `wrongKey`, `levelUp` and `gameOver`; a small adapter turns each into a Redux action.
- The scene also emits `targetChanged` when the lowest letter on screen changes, with that letter and its color (or none), so the keyboard hint can light up its key. A letter that falls again counts as a change, since it may have a new color. That's still only a few events per second.
- The scene gets its settings once, when a game starts: React sends `start` with the mode, the active letters, the letter case and the seed. The scene does not subscribe to the store.
- Pause and resume go from React to the scene through the same bus, as does `quit`, which ends a game without a game over when a parent goes back to the title screen and clears the screen. React owns Space and Esc; the scene handles only letter keys.
- The scene listens to the bus from the moment it is created, before Phaser has finished loading it, so Space pressed on the title screen always starts the game.
- The adapter leaves `targetChanged` on the bus; the keyboard hint listens there.
- The scene also emits `sound` with the cue's name each time it plays a sound effect, for the debug event log. Nothing else listens to it, and with sound off it never comes.
- The voice (`src/audio/speech.ts`, outside the scene) listens for `hit` and says the letter's name, and emits `speak` with the text, the language and the voice chosen each time it is asked to say something, for the debug event log.

### Pure logic (no Phaser or React imports, fully unit-tested)

- Picking the next letter: from the active set, never one already on screen.
- Picking a horizontal spot that doesn't overlap a letter already on screen.
- Scoring.
- The difficulty curve: speed, time between letters, and how many letters are on screen at once, by level and mode.
- Normalizing key input (see Input below).
- Building letter sets, including "my name".
- Letter-name tables for speech, Spanish and English.

## Screens

1. **Title:** "Chiqui Teclas", with "Press Space to play" in the current language. The voice says it too, with a picture of the Space bar, because the player can't read yet. It says it each time the Title appears; on a page that hasn't had a key press or click yet, which the browser wouldn't let speak, it says it just after the first one that doesn't start the game. Leaving the Title stops it. A gear button opens Setup. A big Play button also starts the game with a tap, for iPads where a key press may not unlock sound.
2. **Setup** (for the parent): mode, letter set (with the "Keyboard has Ñ" toggle), language, uppercase or lowercase, when the voice speaks, keyboard hint on/off, and sound on/off.
3. **Play:** falling letters, with the score and lives (hearts) in a corner, and the keyboard hint along the bottom. The score and hearts draw over the letters on a see-through dark backing, so they stay readable when a letter falls behind them and the letter still shows.
4. **Pause:** shown automatically when the window loses focus or the tab is hidden. Space resumes, and so does a Keep playing button, for a tap. Esc pauses too. The pause screen has a button back to the title screen, which is how a parent leaves Relajado.
5. **Game over** (Challenge mode only): score, best score, and "Space to play again", with buttons to play again and to go back to the title screen.

Setup changes are saved as they're made. "My name" is chosen by typing a name in Setup; a name that can't make a set changes nothing, and Setup says why. In Setup, Space belongs to its text box and checkboxes, and Esc closes it.

All on-screen text comes in Spanish and English and follows the language setting, which defaults to Spanish. A small typed string table is enough; no i18n library is needed.

## Mechanics

- **Spawning:** a letter appears at the top at a random spot that doesn't overlap another letter, and it's never a letter already on screen. If every letter in the set is already on screen, the next one waits, so a small set (like a short name) never gets stuck. "Doesn't overlap" means the new letter shares no horizontal space with any letter on screen (they may touch), so letters falling at different speeds never run into each other. If no such spot is free, the next letter waits too.
- **Falling:** each letter falls at the level's base speed plus or minus a random amount (a fraction of the base speed, set in the config), but never faster than the fall-speed cap. Speed is in screen heights per second, so it's the same on any screen size.
- **Screen size:** the game fills the window at any size or shape, with no letterboxing. The scene stores each letter's position as a fraction of the play area, so resizing the window or rotating an iPad mid-game redraws everything in place. Letter size follows the shorter side of the screen, and the bottom of the play area is the top of the keyboard hint: the space for the hint is kept at the bottom whenever the hint is on, and the play area takes the whole height when it's off. The page uses the dynamic viewport height (`dvh`) so iPad Safari's toolbars don't cut it off, and the game draws at the device's pixel ratio so text stays sharp. Phaser's resize scale mode draws one pixel per CSS pixel, which a Retina screen or an iPad blurs, so the game sizes its canvas itself, in device pixels, whenever the window or the pixel ratio changes.
- **Look:** large bold letters in the Andika font. Each letter gets a random bright color from a palette chosen to stand out on a sky-blue background, like the original game, never a color another letter on screen already has. Each letter has a dark outline so light colors like yellow still read clearly, and a soft shadow. Uppercase by default, with lowercase available in Setup. The React screens use Andika too, and the title is drawn in the letters' colors.
- **Keyboard hint:** a picture of the keyboard along the bottom of the screen, with the key for the lowest letter lit up, so the child learns where to look. It shows only the letter keys, in QWERTY rows staggered like a real keyboard, labeled in the letter case from Setup. The other keys are quiet, a little lighter than the sky; the lit key takes the falling letter's color and the letters' dark outline, sits a little raised, and glows and gently pulses (it holds still if the device asks for reduced motion). It's a Setup option, on by default, and shows the Spanish layout, with Ñ right after L, when the "Keyboard has Ñ" toggle is on. It's shown while a game is playing or paused. React draws it from the scene's `targetChanged` event, in the space kept for it at the bottom. The tap mode on the roadmap can reuse it as its on-screen keyboard.
- **Hit:** a correct key clears the letter that matches it, with a pop (scale up and fade out), a pop sound, and +1 point. A "+1" appears where the letter was, floats up a little and fades out over about half a second.
- **Miss:** when a letter reaches the bottom, it flashes there, just above the keyboard hint, a soft "bonk" plays, and in Challenge mode the player loses a life.
- **Wrong key:** a gentle, neutral "boop" plays so the child knows the key press registered. There's no penalty. Avoid harsh buzzer sounds.
- **Leveling up:** every 10 hits, play a chime. Fall speed goes up about 10%, the time between letters goes down about 10%, and the most letters allowed on screen goes up by 1, each up to a cap. In Relajado, leveling stops at a low cap and steps back down a level after 3 misses in a row, so it stays relaxed. A hit ends a run of misses, and whenever the level changes, the count of hits toward the next level starts over.
- **Pausing:** the scene's clock stops while the game is paused or the tab is hidden, so letters don't pour in all at once on resume.

### Modes

| Setting | Relaxed (Relajado) | Challenge (Reto) |
| --- | --- | --- |
| Time for a letter to fall the screen | ~10 s | ~6 s |
| Time between new letters | 2.5 s | 1.8 s |
| Most letters on screen at the start | 1 | 2 |
| Highest level | 3, and it drops a level after 3 misses in a row | no limit beyond each setting's cap |
| Lives | none, never ends | 5 |

All of these numbers live in one config module so they're easy to tune.

In code the modes are `relaxed` and `challenge`. On screen they're Relajado and Reto in Spanish, and Relaxed and Challenge in English.

### Letter sets (chosen in Setup)

- All letters
- Vowels (A E I O U)
- Home row (A S D F G H J K L), top row (Q W E R T Y U I O P), bottom row (Z X C V B N M). These rows are the same on US and Spanish keyboards, apart from Ñ.
- My name: type a name, and the set is the distinct letters in it, in the order they first appear. Accents are dropped (José gives J, O, S, E), and spaces and other characters are ignored, including any that aren't A to Z or Ñ once accents are dropped (such as ß or ø). A name that is empty, or has no letters in it, can't be used.
- **Ñ:** a separate "Keyboard has Ñ" toggle, off by default because we don't know whether their keyboards have the key. When it's on, Ñ joins the "All letters" set and can appear in "My name". When it's off, a name with Ñ uses N in its place. When it's on, Ñ also joins the home row, where it sits on a Spanish keyboard.

Numbers, punctuation and a custom letter picker come later (see the roadmap).

## Input

- Handle **keydown**, not keyup: feedback must feel instant.
- Ignore `event.repeat`, so holding a key down does nothing extra.
- Ignore any key pressed together with Ctrl, Cmd or Alt.
- These two rules cover Space and Esc as well as letters.
- Use `event.key` and normalize it to uppercase, so Shift and Caps Lock don't matter. `event.key` gives the character the keyboard layout produces, so Ñ works on Spanish keyboards.
- Strip accents, so the accent key on a Spanish keyboard followed by a vowel (á) counts as that vowel. The accent key by itself (`event.key` is `Dead`) is ignored. Keep Ñ: Unicode decomposition splits it into N plus a tilde, so handle Ñ before stripping.
- Only letters in the active set count as hits. Any other letter, or a letter not currently on screen, counts as a wrong key.
- Keys that aren't a letter, Space or Esc (digits, punctuation, Shift, Tab, arrows…) do nothing: no hit and no wrong-key sound.
- Call `preventDefault()` on keys the game handles, such as Space so the page doesn't scroll.
- Esc pauses the game (see Screens).

## Audio

### Sound effects

Pop on a hit, bonk on a miss, boop on a wrong key, a chime on level-up, and a short sound at game over. They are soft and rounded, with no harsh buzzer, and the wrong-key boop is the quietest. Use CC0 (public domain) sounds, such as Kenney's audio packs or sounds generated with jsfxr, and credit every file in `CREDITS.md`. v1's sounds are synthesized from sine tones by a script in the repo (`scripts/sounds.ts`, `npm run sounds`), and a unit test checks that the files in `public/sounds/` are what it makes. Phaser plays the sounds. The sound setting, read when a game starts, turns them all off.

The first key press, click or tap unlocks audio, as browsers require. On iPad Safari it isn't certain that a hardware-keyboard key press counts, for sound or for speech, so the unlock tries again on every key press, click and tap until the audio is running; then the Play button's tap unlocks it if a key press didn't. One shared unlock (`src/audio/unlock.ts`) serves the sound effects and the spoken letters. A sound cue that comes while the audio is still locked is skipped rather than held, so held sounds never all play at once on the first tap.

**Silent Mode.** On an iPad, every browser gives a page's sound the `ambient` audio session by default, which goes quiet in Silent Mode, and a page can't detect Silent Mode. So when the page starts it sets `navigator.audioSession.type` to `playback` where the browser has it (`src/audio/session.ts`), and the game plays through Silent Mode the way a video does.

### Spoken letters

- Use the browser's built-in speech (Web Speech API `speechSynthesis`). No audio files are needed.
- Language is Español (the default) or English, and it controls both the voice and the on-screen text.
- **Don't have the voice read the bare letter.** TTS can read "A" as the English word "a". Speak the letter's name from a table instead: Spanish `be`, `hache`, `jota`, `eñe`…; English `bee`, `aitch`, `jay`…
- **Spanish letter names follow Puerto Rican usage**, which is Latin American: W is `doble u`, Y is `i griega`, V is `ve`. Keep the table in one file (`src/logic/letterNames.ts`) so the family can correct it.
- English names are spelled the way they sound, for the voice to read (`ay` for A, `ee` for E, `why` for Y), not the way a dictionary spells them. Ñ in English is `enye`.
- **Spanish voice:** prefer a Latin American voice, trying `es-US` first, then `es-MX` or any other `es-419` voice, then any Spanish voice. Use a Spain (`es-ES`) voice only as a last resort.
- **English voice:** prefer `en-US`, then any English voice.
- Within a language's best region, a natural-sounding voice beats an older robotic one, then a voice on the device beats one from a server (it answers sooner), then the system's default voice. Joke voices (macOS's "Bubbles", "Zarvox"…) are used only when there is no other voice for the language. The ranking is pure logic (`src/logic/voices.ts`).
- Voice timing: off, or when a letter is caught (the default). Speaking each letter as it appears gets noisy at higher levels, so v1 doesn't offer it. Off silences the voice everywhere, including the Title's "Press Space to play".
- **The sound setting doesn't silence the voice.** Sound turns off the sound effects only; the voice timing setting alone controls speech. A parent may want letter names without the pops, or the reverse, and each choice sits on its own line in Setup.
- Choose the best voice installed for the language. If there isn't one, speak nothing and say so in Setup, under the voice setting. Voices load after the page does (the `voiceschanged` event), so wait for them, up to a few seconds, before deciding there isn't one; something asked to be said while they load is said once they come.
- Don't let speech pile up: cancel speech that hasn't played yet when a new letter needs to be spoken.
- Browsers speak only after a user gesture, and iPad Safari only once something has been said inside one, so the shared audio unlock says nothing, silently, on each gesture until the page has had one.

No background music in v1.

## Kid mode

- A full-screen button. In Chromium browsers (Chrome, Edge, Chromebooks) it also calls `navigator.keyboard.lock()`, so Esc and similar keys go to the game instead of leaving full screen. Holding Esc down still leaves full screen, which is how a parent gets out.
- The button sits in the top-left corner of the title screen and the pause screen (a parent who held Esc to leave full screen lands on Pause), and it leaves full screen when pressed again. It's left out where the browser has no full-screen support, such as iPhone Safari.
- iPad: Safari's full-screen support is limited. The README tells parents to use iPadOS **Guided Access** to keep the child in the game.
- Cmd+Q and Cmd+W can never be blocked. That's expected.

## Hosting and repo

- A personal GitHub repo named `chiqui-teclas`, served by GitHub Pages. It's public, because Pages on a free personal account needs a public repo, and Actions minutes are free there.
- Set Vite's `base` to the repo's path on Pages.
- A GitHub Actions workflow builds and deploys on every push to `main`.
- CI also runs `npm run check` on every pull request, and `main` requires it to pass before a merge.

## Testing

- Vitest covers all the pure logic and the Redux slices.
- No automated tests for rendering in v1; the browser smoke test checks game state, not pixels.
- The README has a parent guide (setup, kid mode, Guided Access on iPad) and a short manual checklist for each device: Mac Chrome, Mac Safari, a Chromebook, and an iPad with a keyboard. It's the one list for everything the smoke test can't check: sound and speech, the iPad's audio unlock and rotation, Andika and sharp letters on Retina and Safari, full screen, and the hidden-tab pause in a real browser.

## Built for AI agents

AI agents will write most of this code, so the repo is set up for them to work in it and check their own work. These pieces are cheap on day one and costly to retrofit.

- **Agent instructions:** an `AGENTS.md` at the root, with `CLAUDE.md` whose first line imports it (`@AGENTS.md`), because Claude Code reads `AGENTS.md` on its own only when there's no `CLAUDE.md`. It covers the commands, the one rule, where each kind of code lives, and the RTK conventions. It stays short, and a PR that changes any of those updates it too.
- **Source of truth:** `SPEC.md` in the repo is the spec agents read. It was reviewed as a Claude Doc and copied here before the first task; from then on it's the only copy, and a PR that changes behavior updates `SPEC.md` in the same PR.
- **One check command:** `npm run check` runs the typecheck, lint, unit tests, build and smoke test. CI runs the same command, and an agent's work is done when it passes. `npm run check:fast` (typecheck, lint, unit tests) is the quick version for hooks and tight loops.
- **Repeatable games:** all randomness (letter, spot, color, speed) goes through one seeded random generator. `?seed=123` fixes it and `?speed=10` speeds up time, so any run can be replayed exactly. For that to hold on any machine, the scene advances game logic in fixed time steps from an accumulator, not by each frame's own delta. The game itself is a pure `Round` in `src/logic/round.ts` that the scene steps and draws, so it can be unit-tested with a seed.
- **Debug hook:** `?debug=1`, in any build, turns on `window.__chiqui`. It exposes the letters on screen with their positions, the Redux state and the last bus events, and it can pause, step or spawn a given letter. Agents read the game there instead of from canvas pixels. Its API lives in `src/debug/`: `state()`, `letters()` (positions as fractions of the play area, and each letter's color), `events(n)`, `pause()`, `resume()`, `step(ms)` and `spawn(char, x?)`. `pause()` holds the scene's real-time clock rather than opening the pause screen, so keys still work. `step(ms)` then moves the game exactly that much game time at once, in the fixed steps, without waiting for frames, and returns the events it caused. That way a game plays the same in a page that draws few or no frames, such as a hidden preview pane. `spawn()` is a normal spawn with a chosen letter (and spot), so it replays too. `?speed=` scales real time only; `step(ms)` ignores it.
- **Event log:** with `?debug=1`, every bus event is logged to the console on one line (a `[chiqui]` prefix, then JSON with the event's number, name and payload), so an agent can follow a game from the console. The `start` line carries the seed and speed, which is all it takes to replay the game. Each sound effect played logs a `sound` line with its cue (`pop`, `bonk`, `boop`, `chime` or `gameOver`), and each thing the voice says logs a `speak` line with the text, the language, and the name and language tag of the voice chosen (null for both when the device has no voice for it, and then nothing is heard), so an agent can check the sounds and the voice without hearing them.
- **Browser smoke test:** one Playwright test loads the built site from `vite preview` with a fixed seed, types the letters it reads from the debug hook, and checks a hit, a miss in Reto, and pausing when the tab is hidden, all in under 30 seconds. It also walks Title → Play → Pause → Title in Spanish and then in English, changing the language in Setup. For the keyboard hint, it plays a seeded Reto game with the Spanish layout in lowercase through several hits and misses and checks after every step and key that the lit key is the lowest letter in `letters()`, then checks that the hint has no Ñ by default and is gone when Setup turns it off. It plays Relajado past level 3 and checks that the level stops at 3, then lets three letters fall in a row and checks that the third miss drops it to 2. It checks that the HUD draws over a letter in its corner on a see-through backing, and that the full-screen button goes full screen, calls the keyboard lock, keeps Esc pausing, and leaves full screen again. Headless Chromium never hides a page, so the test hides it as the browser would: it sets the page's visibility to hidden and sends the `visibilitychange` event. It covers Chrome; Safari and the iPad stay on the manual checklist.
- **Repo templates:** an issue template (Goal, Spec, Done when, Out of scope, Manual check) and a PR template (what changed, how it was verified, a screenshot, whether a device check is needed).
- **Claude Code setup:** `.claude/launch.json` starts the dev server for previews, and `.claude/settings.json` allows the npm scripts without permission prompts and denies risky commands. A Stop hook runs the quick checks when an agent finishes, and a `/play-check` project skill plays a seeded game in the preview and reports what it saw.

## Done when

- The game is live on GitHub Pages and plays on all four devices in the manual checklist.
- Relaxed mode never ends, and Challenge mode ends after 5 misses and shows the best score.
- Esc pauses, and a parent can get from any game back to the title screen.
- Resizing the window and rotating an iPad mid-game don't break anything.
- Every letter set works, including "My name" and Ñ.
- Spanish and English both work for the on-screen text and the voice.
- Key mashing, holding a key down, Caps Lock, the accent key, and switching away from the tab don't break anything.
- The pure-logic unit tests pass in CI, and every push to `main` deploys.
- `npm run check` passes in CI, and an agent can play a seeded game through the debug hook.
- Each v1 task was merged through a PR that passed CI.

## Roadmap (not v1)

- **iPad with no keyboard:** a "tap mode" with an on-screen QWERTY keyboard drawn by the game, so it still teaches where the keys are.
- **Advanced levels:** numbers, then punctuation, then Spanish syllables (ma me mi mo mu) and short words.
- **Recorded voices:** family members recording the letter names in place of TTS.
- Background music, rewards and stickers, a mascot, and progress tracked over time.
- A profile for each child, and a custom letter picker.
- An installable web app (PWA) that works offline.

## Open questions

- **Ñ key:** do their computers have Spanish keyboards with an Ñ key? If so, turn the Ñ toggle on by default.
- **Relajado cap:** is level 3 the right ceiling? Tune it after watching the player.
- **Relajado best score:** records update at game over, and Relajado never ends, so its best score stays at 0. Should leaving a Relajado game for the title screen count as finishing it?
