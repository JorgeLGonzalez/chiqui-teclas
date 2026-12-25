# Chiqui Teclas: spec

A browser game that teaches young kids where the letters are on a keyboard. Letters fall from the top of the screen; type each one, or tap its key on the game's own keyboard, before it reaches the bottom. It's a static site: no server of its own, only a Google Sheet that collects usage rows (see Analytics).

**Versions.** v1 is built and tagged `v1.0`. v2 is built too: every task in the [v2 milestone](https://github.com/JorgeLGonzalez/chiqui-teclas/milestone/1) has merged, and this spec describes the game as it is. Ideas for after v2 are in the [Later milestone](https://github.com/JorgeLGonzalez/chiqui-teclas/milestone/2).

## Players and devices

- **Primary player:** a 5-year-old in a Puerto Rican family who speaks Spanish first and is becoming bilingual. A parent sets the game up, and the child plays.
- **Devices:** an iPad with no keyboard is the main target from v2 on: she uses one all the time and may not have a physical keyboard. Laptops, Chromebooks and iPads with a physical keyboard are still supported.
- **iPad with no keyboard:** played in tap mode (see Input), on the game's own keyboard. The iPad's on-screen keyboard isn't used: it appears only for a focused text field, covers half the screen, has a different layout, and brings autocorrect and dictation with it.
- **Phones:** not supported. The game may run, but its keys are too small for a child's finger and nothing is designed or tested for a phone.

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
| Usage analytics | A Google Sheet, written by a Google Apps Script web app; the game sends it rows with `navigator.sendBeacon` |

Start from Phaser's official React + TypeScript + Vite template if it's still maintained, since it already handles mounting Phaser inside React (including React StrictMode's double mount). Check the current Phaser docs rather than relying on memory, because the API differs between major versions.

### Loading

The first screen waits for the font (up to 3 seconds, then the fallback), so the font comes first and the voice after it:

- `index.html` preloads both weights of Andika, so they download alongside the JavaScript instead of after it.
- The voice's clips load once the wait for the font is over: the Title's prompts in the language chosen in Setup, then the rest of that language, then the other language. A clip said before its turn loads then.
- The play scene loads the sound effects and the garden behind the Title.

## Architecture

**React owns every screen except gameplay:** title, setup, pause overlay, in-game HUD (heads-up display: score and lives, plus the keyboard hint), and game-over summary. **Phaser owns only the play scene:** spawning, falling, input matching, effects and sound.

### The one rule

**Nothing that changes every frame goes into Redux.** Letter positions, speeds and the list of letters on screen live inside the Phaser scene. Redux gets only discrete events (a hit, a miss, a level-up, game over), a few per second at most.

### Redux slices

- `settings`: language, letter case, letter set (with the name for "My name"), "Keyboard has Ñ", mode, voice timing, the voice for each language (a voice name, or null for Automático), sound on/off, the keyboard hint (`off`, `on` or `always`), tap mode (`auto`, `on` or `off`), and usage stats on/off. Persisted to `localStorage` by listener middleware. The defaults are Spanish, uppercase, all letters, Ñ off, Relajado, the voice speaking when a letter is caught, Automático for both languages' voices, sound on, the keyboard hint `on`, tap mode `auto` and usage stats on. "My name" can only be chosen with a name that makes a set, and the name is kept when another set is chosen.
- `session`: status (`idle | playing | paused | over`), why the game is paused (`player` for Esc, the pause button or the page; `idle` when nobody was playing), score, lives, level, the hits toward the next level (for the progress bar), and counts of misses, wrong keys, calm downs and idle pauses this game, the run of hits since the last miss, and the stickers earned this game. The scene owns the game's progress, since it needs the level and never reads the store: it runs the scoring logic, and its events carry the results (the score after a hit; lives and level after a miss; the new level; the final score). A wrong key and a calm down carry nothing and only add to their counts. The slice mirrors them rather than running the rules a second time. Actions that don't fit the status, such as a hit while paused, change nothing.
- `records`: best score per mode, updated at game over. Persisted.
- `caught`: how many times each letter has been caught on this device, over every game and both modes, counted at every hit; a letter never caught is missing. The gold keys come from it (see Rewards, Gold keys). Setup can start it over. Persisted.
- `stickers`: how many of each sticker she has on this device (see Rewards, Sticker book); a sticker she doesn't have is missing. Listener middleware earns them from the session's moments. Persisted.
- `levels`: the highest level reached in each mode on this device, updated at every level-up (Relajado never ends, so game over would be too late). A game starts one level below it (see Mechanics, Leveling up). Setup can start both modes over from level 1. Persisted.
- `device`: what the page knows for tap mode's Automatic setting: whether the main pointer is a finger (`(pointer: coarse)`, read when the page loads and whenever it changes) and whether a physical letter key has been pressed on the page. Not persisted. The `session` slice also keeps whether the game in progress is in tap mode, and which keyboard it shows at the bottom (none, the hint or tap mode's), both decided when it starts.

Saved settings, records and levels are checked field by field when the page loads: a field that is missing or not valid falls back to its default, and the rest keep their saved values. Saved catches and stickers keep each entry that is one of the game's letters (or one of the book's stickers) with a whole count above 0, and drop the rest. If `localStorage` can't be read or written, the game runs on the defaults and saves nothing.

Use the current RTK conventions: `createSlice`, a typed store, typed hooks via `.withTypes()`, and listener middleware for side effects such as persistence. There's no RTK Query, because there's no backend.

### Bridge between Phaser and React

- A typed event bus. The scene emits `hit`, `miss`, `wrongKey`, `levelUp` and `gameOver`; a small adapter turns each into a Redux action. `levelUp` carries the mode as well as the new level, as `gameOver` carries the mode with the score, so the `levels` slice knows which mode's best to raise.
- The scene also emits `targetChanged` when the lowest letter on screen changes, with that letter and its color (or none), so the keyboard hint can light up its key. A letter that falls again counts as a change, since it may have a new color. It also says whether the key is lit, and whether the hint's safety net is helping, and comes again when either changes: at higher levels the key lights only once the letter has fallen far enough, and the scene tells React when that happens, since React never sees positions (see Mechanics, Keyboard hint). That's still only a few events per second.
- The scene gets its settings once, when a game starts: React sends `start` with the mode, the level to start at, the active letters, the letter case, the keyboard at the bottom, whether the hint's help fades (not with Always lit), and the seed. The scene does not subscribe to the store.
- Pause and resume go from React to the scene through the same bus, as does `quit`, which ends a game without a game over when a parent goes back to the title screen and clears the screen. React owns Space and Esc; the scene handles only letter keys.
- The scene listens to the bus from the moment it is created, before Phaser has finished loading it, so Space pressed on the title screen always starts the game.
- The adapter leaves `targetChanged` on the bus; the keyboard hint listens there.
- The scene also emits `sound` with the cue's name each time it plays a sound effect, for the debug event log. Nothing else listens to it, and with sound off it never comes.
- The voice (`src/audio/speech.ts`, outside the scene) listens for `hit` and says the letter's name, and emits `speak` with the text, the language and the voice chosen each time it is asked to say something, for the debug event log.
- In tap mode the keyboard hint sends `keyTapped` with the letter when a key is tapped. The scene treats it exactly as a key press of that letter: a hit, or a wrong key. It is the only new way in; nothing else about the scene's input changes. `start` also tells the scene which keyboard the game shows (none, the hint, or tap mode's bigger one), since the play area ends at its top.
- The scene emits `weather` with the cloud count and whether it's raining whenever either changes (see Rewards, Weather). The adapter leaves it on the bus; it's for the debug event log and the analytics. In Reto, when a run of hits blows a cloud away, the scene emits `healed` with the lives after it, and the adapter copies them into the `session` slice.
- The scene emits `cheer` with the phrase's key and the game's hit count on every 10th hit of a game, just after the hit (and its level-up, if any; see Rewards). The adapter leaves it on the bus: React's cheer banner listens for it there, as the keyboard hint does for `targetChanged`, and so do the voice, which says the phrase, and the analytics, which count cheers.
- The scene emits `fancyHit` with the effect's name (`spinBounce`, `balloon`, `fireworks`, `jelly`, `butterfly` or `snack`) just after the hit, when a caught letter gets a fancy effect (see Rewards). None comes with reduced motion, which plays no fancy effects. The adapter leaves it on the bus; it's for the debug event log.
- The scene emits `idlePause` when nobody is playing (see Mechanics), after pausing itself, with the lives after any it gave back (null without lives). The adapter pauses the `session` slice with the reason `idle`, which counts it and takes those lives, and React shows "¿Sigues ahí?" in place of the Pause screen; resuming sends `resume` as from any pause. The voice asks the question when the screen shows, and the analytics count idle pauses from the slice.
- The scene emits `levelUp` with the mode and the new level on a level-up's hit, and `celebrationOver` when its celebration ends (see Rewards, Level-up celebration). The adapter keeps the highest level per mode in the `levels` slice; React's banner and the voice listen for `levelUp` on the bus, and `celebrationOver` is for the debug event log.
- The scene emits `calmDown` when key mashing starts a calm down and `calmOver` when it ends (see Mechanics), and `calmOver` also comes just before a game over that comes during a calm down. The adapter counts calm downs in the `session` slice and leaves both on the bus: the keyboard hint listens there and dims between the two (a new game or quitting ends the dimming too), the voice says "¡Despacio!", and the analytics count calm downs.

### Pure logic (no Phaser or React imports, fully unit-tested)

- Picking the next letter: from the active set, never one already on screen.
- Picking a horizontal spot that doesn't overlap a letter already on screen.
- Scoring.
- The difficulty curve: speed, time between letters, and how many letters are on screen at once, by level and mode.
- Normalizing key input (see Input below).
- Building letter sets, including "my name".
- Letter-name tables for speech, Spanish and English.
- The weather: the cloud count, the rain and the sky's color (`src/logic/weather.ts`).
- Rewards: when a hit is a cheer and which phrase comes next, and when a hit is fancy and which effect comes next, from the rewards' own seeded stream (`src/logic/rewards.ts`). How each fancy effect moves, as a function of time (`src/logic/fancyMotion.ts`). Where a cheer's stars burst from (`src/logic/starBurst.ts`) and where its banner sits (`cheerBand` in `src/logic/layout.ts`), both clear of the sun and the pause button.
- Whether tap mode is on, from the setting, the pointer and whether a physical letter key has been pressed (`src/logic/tapMode.ts`), and the tap keyboard's size (`src/logic/layout.ts`).
- Building an analytics row from a game or a session, and checking it (`src/logic/analytics.ts`).
- Noticing key mashing and timing its calm down, on the round's clock (`src/logic/mashing.ts`).
- Noticing that nobody is playing, on the same clock (`src/logic/idle.ts`).

## Screens

1. **Title:** "Chiqui Teclas", with "Press Space to play" in the current language. The voice says it too, with a picture of the Space bar, because the player can't read yet. It says it each time the Title appears; on a page that hasn't had a key press or click yet, which the browser wouldn't let speak, it says it just after the first one that doesn't start the game. Leaving the Title stops it. A gear button opens Setup. A "Mis calcomanías" / "My stickers" button under Play, with the coquí sticker and how many stickers she has ("5/16"), opens the sticker book (see Rewards, Sticker book). A big Play button also starts the game with a tap, for iPads where a key press may not unlock sound. In tap mode the prompt is "Toca para jugar" / "Tap to play", on screen and in the voice, and the Space bar picture is left out. A small, quiet build stamp sits in the bottom-right corner (see Build stamp below).
2. **Setup** (for the parent): mode, the level each mode's next game starts at with a button to go back to level 1 (see Mechanics, Leveling up), letter set (with the "Keyboard has Ñ" toggle), language, uppercase or lowercase, when the voice speaks and which voice (see Choosing the voice), the keyboard hint (Off, Fades or Always lit), sound on/off, tap mode (Automatic, On or Off), and usage stats on/off. The build stamp is at the bottom.
3. **Play:** falling letters, the score, the level for a parent, and the progress bar toward the next level for her (see Rewards, Progress bar), the weather's sun in the top-right, the garden along the bottom of the play area (see Rewards, Garden), and the keyboard hint below it.
   - **With a keyboard** (the hint, or tap mode's keys), the score and the level sit beside the keys, in the keyboard's bottom row, which is shorter than the rows above it (#95). The score, with the progress bar under it, fills the space right of M, up to where the top row ends; the level fills the space left of Z, as a sprout (one plant a level, like the garden) over its number. There are no words, since it's clear what they are, but screen readers still hear "Puntos" and "Nivel" ("Points", "Level"). They're on a see-through dark backing, rounded like a key, and sized from the key's height, smaller where the spot is narrow (`HUD` in `src/config.ts`). They're below the play area, so letters never fall behind them, and they take no taps. This keeps the top of the screen clear for the letters, and it fits every screen the keyboard fits, phone included.
   - **With no keyboard** (the hint off, not in tap mode), they stay in the top-left corner: the score, the level under it, small ("Nivel 3" / "Level 3"), and the progress bar under them. The corner draws over the letters on a see-through dark backing, so it stays readable when a letter falls behind it and the letter still shows.
   - In Reto the weather's clouds are the lives lost, so there are no hearts (see Rewards, Weather); the HUD still reads the lives out to screen readers. In tap mode the HUD also has a pause button, in the top-right corner, since there's no Esc to press; the sun sits clear of it.
4. **Pause:** shown automatically when the window loses focus or the tab is hidden. Space resumes, and so does a Keep playing button, for a tap. Esc pauses too. The pause screen has a button back to the title screen, which is how a parent leaves Relajado.
5. **¿Sigues ahí?** ("Are you still there?"): the pause the game makes by itself when nobody is playing (see Mechanics). The voice asks the question when it shows, since she can't read yet, unless Setup turned the voice off; leaving the screen stops it. A big "¡Sigo aquí!" / "I'm here!" button resumes, and so do Space and a tap anywhere on the screen (on pointer down, like the keyboard's keys, so the tap that resumes never also taps a key). Under the button it says "Presiona Espacio para seguir" with the Space bar picture, or in tap mode "Toca la pantalla para seguir" / "Tap the screen to keep playing". A second button goes back to the title screen, as on Pause. A window that loses focus or a hidden tab while it shows changes nothing.
6. **Game over** (Challenge mode only): score, best score, the stickers earned this game, if any (see Rewards, Sticker book), and "Space to play again", with buttons to play again and to go back to the title screen. The card is sized from the screen's height, so it all fits an iPad on its side however many stickers she earned, and scrolls if a screen is ever too small for it (#114).
7. **Sticker book:** opened from the title screen (see Rewards, Sticker book). Esc or its button goes back to the title screen; Space starts a game, as on the title screen, and the game comes back to the title screen.

Setup changes are saved as they're made. "My name" is chosen by typing a name in Setup; a name that can't make a set changes nothing, and Setup says why. In Setup, Space belongs to its text box and checkboxes, and Esc closes it.

**Build stamp.** Title and Setup show which build is running, as "Versión 4084091 · 20 dic 2026, 4:47 p. m." / "Version 4084091 · Dec 20, 2026, 4:47 PM": the commit and the time the site was built, in the device's time zone. After a deploy, a parent can see whether the iPad has picked up the new version (GitHub Pages caches the page for about 10 minutes, and an open tab keeps its version until it reloads). The commit is the same `build` the analytics rows carry.

All on-screen text comes in Spanish and English and follows the language setting, which defaults to Spanish. A small typed string table is enough; no i18n library is needed.

## Mechanics

- **Spawning:** a letter appears at the top at a random spot that doesn't overlap another letter, and it's never a letter already on screen. If every letter in the set is already on screen, the next one waits, so a small set (like a short name) never gets stuck. "Doesn't overlap" means the new letter shares no horizontal space with any letter on screen (they may touch), so letters falling at different speeds never run into each other. If no such spot is free, the next letter waits too.
- **Falling:** each letter falls at the level's base speed plus or minus a random amount, up to the level's speed spread (see Levels), but a letter never takes less than 2.5 seconds to fall the screen. Each letter keeps the speed it starts with. It falls from the top of the screen to the garden's grass and lands on it (#94): its center stops `LETTER_SIZE.landsAboveGrassOfFontSize` font sizes above the top of the grass, so its foot rests on the grass and it never sinks through it. The fall's time is the level's, as before; only the distance ends at the grass. The spread grows with the level, so at higher levels some letters are clearly faster than others. Speed is in screen heights per second, so it's the same on any screen size.
- **Screen size:** the game fills the window at any size or shape, with no letterboxing. The scene stores each letter's position as a fraction of its fall, from the top of the screen to where it lands on the grass (`fallHeight` in `src/logic/layout.ts`), so resizing the window or rotating an iPad mid-game redraws everything in place. Letter size follows the shorter side of the screen, and the bottom of the play area is the top of the keyboard hint: the space for the hint is kept at the bottom whenever the hint is on, and the play area takes the whole height when it's off. The page uses the dynamic viewport height (`dvh`) so iPad Safari's toolbars don't cut it off, and the game draws at the device's pixel ratio so text stays sharp. Phaser's resize scale mode draws one pixel per CSS pixel, which a Retina screen or an iPad blurs, so the game sizes its canvas itself, in device pixels, whenever the window or the pixel ratio changes.
- **Look:** large bold letters in the Andika font. Each letter gets a random bright color from a palette chosen to stand out on a sky-blue background, like the original game, never a color another letter on screen already has. Each letter has a dark outline so light colors like yellow still read clearly, and a soft shadow. Uppercase by default, with lowercase available in Setup. The React screens use Andika too, and the title is drawn in the letters' colors.
- **Keyboard hint:** a picture of the keyboard along the bottom of the screen, with the key for the lowest letter lit up, so the child learns where to look. It shows only the letter keys, in QWERTY rows staggered like a real keyboard, labeled in the letter case from Setup. It sits on the garden's soil (see Rewards, Garden). The other keys are cream with navy labels, which stand out on the brown; the lit key takes the falling letter's color and the letters' dark outline, with a light ring and glow around it, sits a little raised, and gently pulses (it holds still if the device asks for reduced motion). It shows the Spanish layout, with Ñ right after L, when the "Keyboard has Ñ" toggle is on. It's shown while a game is playing or paused. React draws it from the scene's `targetChanged` event, in the space kept for it at the bottom. In tap mode it is also the keyboard the child plays on (see Input).
  - **It fades as she levels up**, so she learns to find the keys herself. Each row of the level tables (see Levels) says when the key lights: at once, once the letter has fallen a quarter, half or three quarters of the way, or not at all. On a physical keyboard, Reto's highest levels then show only the row with the lowest letter, and then no keys. Relajado never takes the keyboard away. Keys that go fade out over half a second, and their space stays for the rest of the game; a game that starts at a level with no keys keeps no space for them, and the play area takes the whole height.
  - **Tap mode** always shows every key, since she plays on them; only the lighting fades.
  - **The safety net:** 2 misses in a row bring the help back: every key shows and the key lights at once, until 3 hits in a row. A wrong key doesn't count either way.
  - **Setup** has three choices: Off; Fades, the default, as above; and Always lit, which lights the key at once and shows every key at every level, as before the levels.
- **Hit:** a correct key clears the letter that matches it, with a pop (scale up and fade out), a pop sound, and points: **a hit scores its level** (#84), +1 at level 1, +3 at level 3, so the score climbs faster the higher she gets. The hit that levels up scores the level it leaves. Its points ("+1", "+3") appear where the letter was, float up a little and fade out over about half a second. Leveling up, the progress bar, cheers and stickers count hits, not points, so they don't change. Best scores set before #84 were at +1 a hit, so they're easy to beat; each new best in Reto earns its sticker as usual.
- **Miss:** when a letter reaches the bottom, standing on the grass, it flashes there, a soft "bonk" plays, and in Challenge mode the player loses a life. A cloud also comes in (see Rewards, Weather).
- **Wrong key:** a gentle, neutral "boop" plays so the child knows the key press registered. There's no penalty for a single wrong key. Avoid harsh buzzer sounds.
- **Key mashing:** smashing keys must not be a way to catch letters. The round (pure logic, on its own clock) calls it mashing when 4 wrong keys come within 1 second, or any 3 keys within 0.1 seconds (a palm or a fist; a child typing never goes that fast). Taps in tap mode count the same as keys.
  - Mashing starts a **calm down** of 2 seconds: key presses and taps do nothing (no hits, no boops), the keyboard hint dims, a soft falling "whoop" plays, and the voice says "¡Despacio!" / "Slow down!". Letters keep falling, so the letters she can't catch meanwhile are the cost. That's the whole penalty: no points are taken away, and in Reto no life is lost for the mashing itself.
  - The key that is noticed as mashing does nothing either: no hit, no boop. It only starts the calm down.
  - Keys pressed during a calm down don't make it longer. Counting starts again from nothing when it ends.
  - A hit that came just before the mashing was noticed still counts.
  - The calm down runs on game time, so it holds while the game is paused. The voice follows the voice timing setting and the whoop the sound setting, like everything else; the dimming always shows.
  - The numbers live in `src/config.ts`.
- **Leveling up:** every 50 hits, go up a level, with a celebration (see Rewards, Level-up celebration). Each level is a row of the mode's level table (see Levels): letters fall faster, come more often, more of them fit on screen, and their speeds spread wider. Past a table's last row the level keeps counting up, but the difficulty stays at the last row. Relajado's table stays gentle, and Relajado steps back down a level after 3 misses in a row, never below level 1. A hit ends a run of misses, and whenever the level changes, the count of hits toward the next level starts over.
  - **Starting level:** the game remembers the highest level reached in each mode on this device, and each game starts 1 level below it, never below level 1. So she picks up close to where she was, with a level to warm up. A parent can start both modes over from level 1 in Setup.
- **Pausing:** the scene's clock stops while the game is paused or the tab is hidden, so letters don't pour in all at once on resume.
- **Nobody playing:** if she walks away or gets interrupted, the game notices and pauses with the "¿Sigues ahí?" screen (see Screens), rather than letting letters fall to the bottom forever in Relajado or using up her lives in Reto.
  - Nobody is playing when no key and no tap has come for **20 seconds**, or **3 letters in a row** have reached the bottom with no key or tap between them, whichever comes first. Misses alone don't count as playing, since they happen without her. The misses are what protect Reto's lives: with 5 lives, a 20-second wait alone could end the game first.
  - Any key or tap counts as playing, right or wrong, and so do starting a game and resuming one: each starts the wait over.
  - **In Reto the pause gives back the lives the misses cost** (#80). Every life lost since the last key, tap, start or resume comes back as the pause screen comes up, and their clouds blow away (and the rain stops). Lives lost while she was at the keys stay lost.
  - In Reto, a miss that would end the game pauses it instead when it's the second or later letter in a row to fall with no key or tap between: she has walked away, so the game shouldn't end without her. Then the pause gives the lives back as above. With one life left, a single letter falling is still a real game over. So a Reto game with nobody at the keys doesn't end: it waits at the pause, with the lives it had when she left.
  - In Relajado the misses that led to the pause count as usual: their clouds and the level drop.
  - The wait runs on game time, on the round's own clock (pure logic), so it holds while the game is paused and works with the debug hook's `pause()` and `step()`. A calm down from key mashing isn't nobody playing: the letters that fall during one don't count, and the wait starts again when it ends.
  - The scene pauses itself and emits `idlePause`. The numbers live in `src/config.ts`; there's no Setup option for them.

### Modes

| Setting | Relaxed (Relajado) | Challenge (Reto) |
| --- | --- | --- |
| Time for a letter to fall the screen at level 1 | ~10 s | ~6 s |
| Time between new letters at level 1 | 2.5 s | 1.8 s |
| Most letters on screen at level 1 | 1 | 2 |
| Levels | a gentle table of 6 rows, and it drops a level after 3 misses in a row | a faster table of 8 rows, and it never drops |
| Lives | none, never ends | 5 |

All of these numbers live in one config module so they're easy to tune.

In code the modes are `relaxed` and `challenge`. On screen they're Relajado and Reto in Spanish, and Relaxed and Challenge in English.

### Levels

A level comes every 50 hits (see Mechanics, Leveling up). Each row sets how long a letter takes to fall the screen at the level's base speed, the time between new letters, the most letters on screen, when the keyboard hint lights the lowest letter's key and how much of it a physical keyboard shows (see Mechanics, Keyboard hint), and the speed spread: each letter's speed is the base speed times a random amount within that much of it, so ±15% means from 15% slower to 15% faster. Past the last row, the last row holds. These are first guesses, to tune by watching her play.

**Relajado**

| Level | Fall time | Time between letters | Most letters on screen | Speed spread | Key lights | Keys shown |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 10 s | 2.5 s | 1 | ±15% | at once | all |
| 2 | 9.5 s | 2.3 s | 2 | ±20% | at once | all |
| 3 | 9 s | 2.2 s | 2 | ±25% | 25% down | all |
| 4 | 8.5 s | 2 s | 3 | ±30% | 50% down | all |
| 5 | 8 s | 1.9 s | 3 | ±35% | 75% down | all |
| 6 | 7.5 s | 1.8 s | 3 | ±35% | never | all |

**Reto**

| Level | Fall time | Time between letters | Most letters on screen | Speed spread | Key lights | Keys shown |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 6 s | 1.8 s | 2 | ±15% | at once | all |
| 2 | 5.4 s | 1.6 s | 3 | ±20% | 25% down | all |
| 3 | 4.9 s | 1.45 s | 3 | ±25% | 50% down | all |
| 4 | 4.4 s | 1.3 s | 4 | ±30% | 75% down | all |
| 5 | 4 s | 1.15 s | 4 | ±35% | never | all |
| 6 | 3.6 s | 1 s | 5 | ±40% | never | row |
| 7 | 3.3 s | 0.9 s | 5 | ±40% | never | none |
| 8 | 3 s | 0.8 s | 6 | ±40% | never | none |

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

### Tap mode

For an iPad with no keyboard. The keyboard hint becomes the keyboard: tapping a key counts as pressing it.

- **When it's on:** the Setup option is Automatic (the default), On or Off. Automatic turns tap mode on when the device's main pointer is a finger (`(pointer: coarse)`), and off for the rest of the page once a physical letter key is pressed, so an iPad with a keyboard plays as in v1. A key typed into a text field (a name in Setup, on the iPad's own keyboard) doesn't count. The decision is pure logic. Each game is in tap mode or not from its start to its end, so its keyboard and pause button don't change mid-game: a letter key pressed during a game changes the Title at once and the next game.
- **The keyboard:** in tap mode the hint shows even if Setup turned it off, and it grows so each key is at least 56 CSS pixels tall and as wide as the screen allows, in portrait and landscape. The play area gets the rest of the height, as it does now. The lit key still glows on the lowest letter, so the child can always find the next key to tap.
- **Tapping:** a key counts on `pointerdown`, not on release, for the same instant feel as keydown. Each finger's touch counts once; holding a key down does nothing more, as with `event.repeat`. Several fingers at once count as several key presses. The tapped key shows a quick press (it sinks a little, then comes back). The hint sends `keyTapped` on the bus, and the scene handles it as that letter's key press: a hit, or a wrong key with its boop.
- **No browser gestures:** the hint blocks double-tap zoom, text selection, the long-press callout and scrolling (`touch-action: none`, `user-select: none`, `-webkit-touch-callout: none`).
- **Space and Esc by touch:** the Title's Play button starts a game, a pause button in the HUD pauses it, and the Pause and Game over screens already have buttons.
- **Sound:** a tap is a user gesture, so it unlocks sound and speech like a key press does.

## Audio

### Sound effects

Pop on a hit, bonk on a miss, boop on a wrong key, a jingle on level-up, the coquí's "co-quí" on a cheer (only the jingle when they come together), a choir of "co-quí"s or a parranda's drums after the jingle when the level-up brings those shows, a soft falling whoop when key mashing starts a calm down, and a short sound at game over. They are soft and rounded, with no harsh buzzer, and the wrong-key boop is the quietest. Use CC0 (public domain) sounds, such as Kenney's audio packs or sounds generated with jsfxr, and credit every file in `CREDITS.md`. The sounds are synthesized from sine tones by a script in the repo (`scripts/sounds.ts`, `npm run sounds`), and a unit test checks that the files in `public/sounds/` are what it makes. Phaser plays the sounds through Web Audio, in the page's one audio context (`src/audio/audioContext.ts`), which the recorded voice shares (see Spoken letters). The sound setting, read when a game starts, turns them all off.

The first key press, click or tap unlocks audio, as browsers require. On iPad Safari it isn't certain that a hardware-keyboard key press counts, for sound or for speech, so the unlock tries again on every key press, click and tap until the audio is running; then the Play button's tap unlocks it if a key press didn't. One shared unlock (`src/audio/unlock.ts`) serves the sound effects and the spoken letters. A sound cue that comes while the audio is still locked is skipped rather than held, so held sounds never all play at once on the first tap.

**Silent Mode.** On an iPad, every browser gives a page's sound the `ambient` audio session by default, which goes quiet in Silent Mode, and a page can't detect Silent Mode. So when the page starts it sets `navigator.audioSession.type` to `playback` where the browser has it (`src/audio/session.ts`), and the game plays through Silent Mode the way a video does.

### Spoken letters

- **The voice is recorded clips.** Each thing the game says, in each language, is a short MP3 in `public/voice/` (the letter names, the cheers, "¡Nivel 2!" to "¡Nivel 20!" and "¡Subiste de nivel!", the stickers' names, "¡Despacio!", "¿Sigues ahí?", the Title's prompts and Probar's sample; `src/audio/voiceClips.ts` lists them), played through the same Web Audio context as the sound effects. On the owner's iPad the browser's speech and Web Audio share the page's audio session, and switching between them froze the game for most of a second after each utterance and now and then dropped words (issue #52); with one player there is nothing to switch.
- Until people record them (the plan: the family's own voices), the clips are made on a Mac with its system voices by `scripts/make-voice.ts` (`npm run voice`): Mónica for Spanish (a Spain voice, which the owner liked best of those the Mac offers) and Samantha for English, at about 0.9 of their normal pace, with the silence around the speech trimmed. All of the Spanish clips are now a person's recording, which Setup lists as "Voz grabada"; the English ones are still the Mac's. `npm run voice -- level-` makes only the clips whose names start with `level-`, leaving the rest as they are. A recording saved under a clip's file name replaces it, with no code change; `npm run voice` leaves alone the ones listed in `scripts/recorded-voice.json`. A unit test checks that there is a clip for everything the game says and a file for every clip.
- **Importing a person's recording:** one recording holds a whole section (letters, prompts, cheers, levels, stickers, or Probar's sample) in one language, so nobody names files. `npm run voice:import -- es letters` prints what to read; with a recording's file name after it, it splits the recording at its pauses (0.4 s and up; `--pause` changes it), matches the takes to the list in order (the sample is one take, whatever its pauses), evens out their volume, and writes drafts to `voice-drafts/`, which git ignores, with a page that plays each beside the game's current clip. When there are too few takes it also parts the ones with the longest shorter pauses between them, and says which. When the count is still wrong there are no drafts to save; `--drop 5,9` leaves out coughs and retakes by number. A right count can still hide a wrong match, so a person listens before `--save` copies the drafts into `public/voice/` and lists them in `scripts/recorded-voice.json`. The repo and the site are public, and so is any recording pushed there.
- The clips stand in for the browser's speech behind the same voice module, so everything below about the queue, timeouts, giving up, the unlock, Probar and the debug log holds for them too. The voice list has one voice a language, the one that made its clips, which Setup lists and Probar plays. Text with no clip fails as `noClip`. The unlock wakes the audio context inside the gesture instead of speaking a space. With `?voice=tts` (see Debug, Audio switches) the game speaks with the browser's built-in speech (Web Speech API `speechSynthesis`) instead, choosing voices as below.
- Language is Español (the default) or English, and it controls both the voice and the on-screen text.
- **Don't have the voice read the bare letter.** TTS can read "A" as the English word "a". Speak the letter's name from a table instead: Spanish `bé`, `hache`, `jota`, `eñe`…; English `bee`, `aitch`, `jay`…
- **Spanish letter names follow Puerto Rican usage**, which is Latin American: W is `doble u`, Y is `i griega`, V is `ve`. B is spelled `bé`: the accent makes voices read it as the Spanish name, where some read a bare `be` almost as the English "bee". Keep the table in one file (`src/logic/letterNames.ts`) so the family can correct it.
- English names are spelled the way they sound, for the voice to read (`eigh` for A, `ee` for E, `why` for Y), not the way a dictionary spells them. A is not `ay`, which the Mac's Samantha reads as "aye", the same as I (#118). Ñ in English is `enye`.
- **Spanish voice:** prefer a Latin American voice, trying `es-US` first, then `es-MX` or any other `es-419` voice, then any Spanish voice. Use a Spain (`es-ES`) voice only as a last resort.
- **English voice:** prefer `en-US`, then any English voice.
- Within a language's best region, a natural-sounding voice beats an older robotic one, then a voice on the device beats one from a server (it answers sooner), then the system's default voice. Joke voices (macOS's "Bubbles", "Zarvox"…) are used only when there is no other voice for the language. The ranking is pure logic (`src/logic/voices.ts`).
- Voice timing: off, or when a letter is caught (the default). Speaking each letter as it appears gets noisy at higher levels, so v1 doesn't offer it. Off silences the voice everywhere, including the Title's "Press Space to play".
- **The sound setting doesn't silence the voice.** Sound turns off the sound effects only; the voice timing setting alone controls speech. A parent may want letter names without the pops, or the reverse, and each choice sits on its own line in Setup.
- Choose the voice the parent picked in Setup when the device has it, otherwise the best voice installed for the language. If there isn't one, speak nothing and say so in Setup, under the voice setting. Voices load after the page does (the `voiceschanged` event), so wait for them, up to a few seconds, before deciding there isn't one; something asked to be said while they load is said once they come.
- **Choosing the voice:** voices differ a lot by device, so the ranking's pick isn't always the one that says the letters best. Under the voice setting, Setup lists the device's voices for the current language, best first by the ranking. "Automático" (the ranking's pick) comes first and is the default. A "Probar" button says a few letter names (`a, bé, ce, cu, ve`) with the selected voice, right inside its click (a user gesture, not a frame), and shows under it what became of them and which voice spoke: the voice is speaking, it spoke (with a reminder to check the volume and Silent Mode if nothing was heard), or it didn't speak, with the browser's reason (such as `noStart`). That tells a silent device apart from a failing voice. The button is disabled until its test has ended or failed.
- The list has no repeats. iPad Safari lists a voice's compact and enhanced downloads under the same name, and some voices (Eddy, Flo…) once per locale; each voice is listed once for each name and language tag, the better download where there are two, and told apart by the browser's voice id (`voiceURI`).
- The choice is saved per language in `settings` (the voice's id, or null for automatic; a choice saved by name before still works) and checked on load like the other fields. If the saved voice isn't on this device, the game uses automatic and Setup shows Automático.
- **Never call speech inside a frame.** Saying something only queues it; the browser's `speak()` and `cancel()` are called from a timer after the frame. On the owner's iPad a failing voice froze the game for most of a second after each hit (issue #52). "Probar" is the one exception, since it speaks from a click.
- Don't let speech pile up: the browser gets one thing to say at a time, the next when it ends. Something new replaces whatever is still waiting its turn, and what is speaking finishes (a letter name is short). A cheer waits behind the letter name it follows instead (see Rewards). Nothing is cancelled to make room: WebKit drops an utterance handed over right after a cancel. When speech is stopped (the Title leaving), the next thing waits a moment after the cancel.
- **Fall back from a failing voice.** A voice that fails (an error, or no start) before it has ever spoken on the page isn't used again until the page reloads; a voice that has spoken is kept through a miss now and then (the iPad drops an utterance after a quiet spell): the next best voice for the language speaks instead, and once every voice has failed, an utterance with only the language tag (such as `es-MX`) and no voice set, which the browser speaks in its own voice for that language. "Probar" shows "La voz del sistema" then.
- **Give up on a failing voice.** Each thing said must start within 3 seconds. After 3 failures in a row (an error, an end without a start, or no start), the voice stops trying until the page reloads, logs a warning, and Setup says the voice isn't working on this device. "Probar" tries again. If the browser never says something ended, it is cut short (cancelled) after 2 seconds plus 0.1 seconds a character, and the next thing is said after the usual pause that follows a cancel; that isn't a failure, since it spoke. On the owner's iPad an utterance now and then never says it ended, and anything handed over while it is still the browser's never starts.
- Browsers speak only after a user gesture, and iPad Safari only once something has been said inside one, so the shared audio unlock says a single space at volume 0, synchronously inside the gesture, on each gesture (the events of one tap count as one) until some speech has started, for up to 3 gestures. A space rather than an empty string, which iOS may never start. Whether the page has had a gesture isn't enough: on an iPad a hardware key press may count as one without unlocking speech.
- Voice lists can change while the page is open. A list that comes empty after a full one is ignored, so Setup's warning doesn't flicker.

No background music in v1.

## Rewards

Small, frequent rewards for catching letters, and a gentle sign for missing them (the cheer, the fancy hits and the weather), and a garden that shows how far she has come. Every number here (how often, how long, how many) lives in `src/config.ts`. Choices that look random (which phrase, which effect) come from a seeded stream of their own, made from the game's seed, so adding them doesn't change which letters fall for a given seed. With reduced motion asked for, the movement is toned down: no fancy effects, and the stars and clouds fade in rather than fly.

### Cheer every 10 hits

- On every 10th hit toward the next level (10, 20, 30, 40) and on the level-up (the 50th), the scene emits `cheer`: one for each segment of the progress bar she fills (see Progress bar), so the bar and the cheers always agree. A cheer is pure logic. From the start of a game it's every 10th hit of the game; after a level drop in Relajado the count starts over with the bar's, so the next cheer is 10 hits after the drop (#83; until then cheers counted the game's hits).
- The scene bursts stars out from where the letter was caught, in the letters' colors and outline; the burst moves in just enough to keep every star on screen and clear of the sun and the pause button's corner. React shows the phrase big in the middle of the play area below the sun, in the letters' colors and outline, for about 1.5 seconds; it pops in, fades out, and never blocks a tap or a key.
- **The cheers build toward the level-up** (#110). The sun's rays spin at every one (see Sun), and each after the first adds a show: at **20** a rainbow draws itself across the sky and fades; at **30** a flock of five cotorras, Puerto Rico's green parrots, flies across; at **40** the garden's plants dance, neighbors swaying opposite ways, and the coquí hops along. A level drop starts them over, with the bar. Each lasts about 3 seconds, behind the letters, which keep falling. Which show and how it moves are pure logic (`src/logic/cheerShows.ts`); the debug hook's `cheerShow()` says which is on. With reduced motion the rainbow fades in and out whole, and there are no parrots and no dance.
- The voice says the phrase, after the caught letter's name rather than in place of it. The next letter's name drops a cheer whose turn hasn't come yet, as with letters.
- Phrases rotate through a short list in the string table, without repeating the last one: in Spanish "¡Muy bien!", "¡Fantástico!", "¡Eres una estrella!", "¡Qué rápido!", "¡Sigue así!", "¡Eso!"; in English "Great job!", "Fantastic!", "You're a star!", "So fast!", "Keep going!", "That's it!".
- A cheer's sound is the coquí's song (see Coquí). The level-up's hit is always a cheer too, and the level-up's celebration takes the cheer's place: the jingle in place of the song, and "¡Nivel N!" in place of the phrase, on the banner and in the voice. The stars still burst. One celebration, not two.
- The cheer follows the voice timing for speech and the sound setting for its sound, like everything else; the stars and the banner always show.

### Progress bar

- A bar of **5 segments, each worth 10 hits**, shows how close the next level is (#83). It sits in the HUD under the score, beside the keyboard where she's looking (or, with no keyboard, under the score and the level in the top-left corner), a little bigger than the level's text, so she can see it from where she sits.
- Each hit fills a tenth of the segment it's in, in gold; each 10th hit completes a segment, which pops, along with the cheer. The 50th hit fills the last segment and levels up: the bar glows full through the celebration, then empties for the next level.
- It counts the hits toward the next level, which the round already keeps: the `hit` event carries them (`towardLevel`, 0 on the hit that levels up), and the `session` slice keeps them. A level drop in Relajado empties the bar, since the count starts over there.
- With reduced motion the segments fill without sliding and don't pop. Screen readers read it as a progress bar ("Hacia el próximo nivel" / "Toward the next level", 0 to 50).

### Fancy hits

- About 1 hit in 8, a caught letter does something fun in place of the normal pop. Never twice in a row, and never on a cheer's hit, which has its stars. Which effect is from the rewards' stream, any one but the last.
- The effects, each about 1.5 seconds: **spin and bounce** (it spins and bounces off the play area's edges a few times, then fades); **balloon** (it floats up, swaying, and fades near the top); **fireworks** (it bursts into sparks in its own color, which keep on screen and clear of the sun and the pause button, as a cheer's stars do); **jelly** (it swells and wobbles, then shrinks away); **butterfly** (it turns into a butterfly in its own color, which flutters down to a plant in the garden and stays, see below); **snack** (the coquí shoots out its tongue, pulls the letter into its mouth, gulps, and looks pleased for a second, #107; it doesn't hop while its tongue is out, and a cheer makes it swallow at once and sing).
- **The butterflies stay for the rest of the game** (#106), slowly moving their wings, so the garden fills up as she plays. Each settles on the nearest plant with a free spot, three to a plant. There are at most 8 (fewer when the plants are full); one more, and the oldest flies away. When a level drop takes a plant away, its butterflies move to another one. Which plant is pure logic (`src/logic/butterflies.ts`), and the debug hook's `butterflies()` lists them. A new game starts with none.
- The points and the pop sound are the same as for any hit. A fancy letter draws behind the falling letters and is a little see-through, so it never hides one, and it's gone from the game's letters the moment it's caught: it can't be caught again or missed.
- It all happens in the scene; nothing per frame goes into Redux. The round marks the hit as fancy, and the scene emits `fancyHit` with the effect's name.
- With reduced motion the letter pops as usual, and no `fancyHit` comes.

### Weather

- A sunny sky to start, with the sun in the top-right corner. Each miss brings in a cloud, which drifts in from the side and covers a little more of the sun, and the sky dims a little toward gray. The darkest sky still keeps every letter color easy to read with its outline, and the palette's contrast test (`src/palette.test.ts`) covers it: the outline stands out at least 3:1 from every sky, and every letter color at least 3:1 from the outline.
- **Relajado:** clouds stop at 3, a light overcast. A run of 5 hits in a row blows the newest cloud away, and the sky brightens again, so the sun coming back is a reward in itself. Only a miss breaks the run; a wrong key doesn't.
- **Reto:** the clouds are the lives lost, so they replace the hearts: one cloud per miss. On the fifth a gentle rain starts, and the game over screen comes up over it.
- **Healing in Reto** (#81): a run of **10 hits in a row** blows the newest cloud away and gives its life back, never more than the 5 she started with, so a game that's going badly can turn around. It's Relajado's rule with a longer run, since here a cloud is a life. Only a miss breaks the run; a wrong key doesn't. The round emits `healed` with the lives after it, right after the `weather`, and the adapter copies them into the `session` slice. The pause for nobody playing gives back lives too (see Mechanics).
- The weather is pure logic (`src/logic/weather.ts`), kept by the round, drawn by the scene behind the letters, and the scene emits `weather` when it changes. No randomness: each cloud has its own spot, and the rain's drops are spread evenly (`src/logic/rain.ts`). Each drop leans down to the left and falls the way it leans, sliding along its own line, not straight down (#82).
- With reduced motion the clouds fade in and out in place rather than drift, and the rain holds still.
- A new game starts sunny.

### Sun

- The sun has short, chunky rays, long and short in turn, that slowly pulse, with a few specks of light drifting out from it (#103).
- **It reacts to her play:** each hit gives the rays a quick stretch; each cheer spins them once round; and a level-up spins them for the whole celebration, longer and in rainbow colors, before they settle back.
- They're behind the letters, the rain and the clouds, and get shorter as the sky dims, so the sun coming back is brighter too.
- How they look at each moment is pure logic (`src/logic/sunRays.ts`), with no randomness; the scene draws it on real frames, and nothing new goes on the bus. The debug hook's `sun()` says what the rays are doing. The numbers live in `src/config.ts`.
- With reduced motion the rays hold still and there are no specks; a level-up only changes their colors.

### Garden

- A tropical garden grows along the bottom of the play area, one plant for each level: level 1 has a fern (helecho), then come a bromeliad (bromelia), a hibiscus (amapola), a bougainvillea (trinitaria), a flor de maga, a heliconia, a banana plant (plátano) and a coconut palm (palma). Past level 8 it stays full. It's the level she can see, so it follows the level: each game starts with the plants for its starting level already there, a level-up grows the next plant from the ground, and in Relajado a level drop takes the newest one away again, shrinking back into the grass.
- It stands on a strip of grass, in a thin band at the bottom of the play area, above the keyboard hint: a share of the play area's height, and no more than a share of the screen's shorter side, so it stays small in tap mode and on a phone. Each plant has its own spot across the width, moved in to stay whole on a narrow screen; taller plants stand behind shorter ones. It's drawn behind the letters and in front of the sky, so letters fall into it and stay readable.
- Below the grass, behind the keyboard, is the garden's soil, a medium brown to the bottom of the screen (#102). It keeps its color under the clouds, and stays behind the pause and game over screens. With no keyboard there's no soil: the grass is the bottom of the screen.
- It reacts to the weather: under the clouds the plants droop a little and darken with the sky, and they perk up as the sun comes back.
- It's drawn by the scene, from the level in the round's events; nothing new goes on the bus. Its numbers live in `src/config.ts`.
- **The plants** are our own work: drawn as SVG in code by `scripts/garden.ts` (`npm run garden` writes them to `public/garden/`), in the letters' style, flat bright colors with the letters' dark outline. A test checks that the files match the code. An artist's drawings can replace them later, file for file.
- With reduced motion, plants fade in and out rather than grow and shrink.
- The garden is shown only during a game (and behind its pause and game over screens), not on the title screen.

### Coquí

- A coquí, Puerto Rico's little tree frog, lives in the garden: it sits in the bromeliad, a little way up its leaves, and before the bromeliad grows (level 1) it sits on the grass in the bromeliad's spot, then rises with it as it grows. It's drawn behind the letters, in front of the plants.
- **It reacts to her play:** at each hit it hops toward where the letter was caught (#85), all the way if it's near, or about a plant's spot (0.15 of the width) at a time if it's far, and it stays where it lands, so it moves left and right along the garden as she plays. It turns its eyes the way it's going for the hop and half a second after, and faces her again; a hop in place keeps facing her. Near the bromeliad's spot it sits up in the bromeliad, elsewhere on the grass. A new game puts it back home in the bromeliad. At each cheer it sings for about a second, eyes shut and its throat puffed out in a bubble, and its song plays, a "co" and a higher "quí" sliding up, synthesized like the other sounds (see Sound effects); and while there are clouds it looks up at the sky, smiling again when the sun is out.
- Like the garden, it's drawn by the scene from the round's events, and its numbers live in `src/config.ts`. Its six looks (sitting, looking up, looking to the side, singing, eating, pleased) are drawn by `scripts/garden.ts` with the plants, in the same style; the side look is drawn looking right, and the scene mirrors it for a hop to the left. The debug hook's `coqui()` says how it looks and `coquiAt()` where it sits across the screen.
- With reduced motion it doesn't hop or puff: it moves to where it lands without hopping, and only its look changes.
- It's the star of the level-up celebration (see below).

### Level-up celebration

- A level-up comes every 50 hits, so it gets a celebration of its own, about 2.5 seconds long.
- **The letters hold:** the round (pure logic, on its own clock) stops the letters where they are for 2.5 seconds of game time, spawns none, and ignores keys and taps: no hits, and no wrong key's boop. Then it emits `celebrationOver`, and the letters fall again. Like a pause, it doesn't count toward nobody playing, and it runs on game time, so it holds while the game is paused, a replay plays the same, and the debug hook's `step()` moves through it.
- **What she sees:** one of five shows, so the next one is a surprise: any but the last, from the rewards' own seeded stream (#112).
  - **Flowers** in the garden's colors rain down the play area, swaying and spinning, over the held letters.
  - **Fireworks:** the sky turns to dusk, once and softly with no flashing, and eight fireworks go up and burst.
  - **A coquí choir:** little coquís pop up along the grass and sing in turn.
  - **Chiringas** (kites) sail up across the sky on their strings.
  - **A parranda:** five coquís in pavas (straw hats), with maracas, a güiro and a pandereta, march across the garden.

  All but the flowers are behind the letters. The chiringas and the parranda finish a moment after the letters fall again. Which show and how each moves are pure logic (`src/logic/levelUpShows.ts`); the debug hook's `levelUpShow()` says which is on.
- **Every time,** the sun's rays spin in rainbow colors (see Sun). The coquí jumps for joy three times and sings all through it, and the new plant grows in the garden. React's banner shows "¡Nivel 3!" / "Level 3!" in the letters' colors, for the whole celebration, in place of that hit's cheer phrase.
- **What she hears:** a jingle, a little fanfare of bells, synthesized like the other sounds, in place of the cheer's song. As its last note holds, the choir adds its "co-quí"s and the parranda its hand drums and güiro. The voice says "¡Nivel 3!" / "Level 3!" after the caught letter's name, in place of the cheer's phrase, from a recorded clip. There are clips up to level 20; past it the voice says "¡Subiste de nivel!" / "Level up!".
- The scene makes the shows once when it starts, so the first level-up has nothing to make in the frame (issue #52's freeze on the iPad came from work done in the frame). Nothing in how they move is random.
- With reduced motion there's no show, nor its own sound, and the coquí doesn't jump; the banner only fades in and out. The letters still hold.
- It follows the sound and voice settings, like everything else. A level drop in Relajado has no celebration.

### Gold keys

- A key on the keyboard hint turns **gold** once she has caught its letter **30 times** on this device, over every game and both modes. The reward is the learning itself: the keyboard fills with gold as she learns it.
- A gold key has a gold fill, a darker gold border and a brown label. The lit key still takes the falling letter's color, gold or not, and the fading hint still hides keys as before; a hidden key shows no gold.
- When a key turns gold during a game, it shines: it grows with a golden glow and settles, over about a second. With reduced motion it only turns gold.
- The counts are kept in the `caught` slice and saved in the browser (see Redux slices). Keeping them across devices waits for the parent sign-in (#36).
- **Setup** has a Gold keys row for the parent: the gold letters, as little gold keys in the letter case from Setup (or "Ninguna todavía" / "None yet"), so a parent sees which letters she knows and which need practice, and a button that starts them all over.
- The number lives in `src/config.ts` with the colors.

### Sticker book

- A book of **16 stickers**, our own art in the garden's style with a white die-cut edge, drawn in code by `scripts/stickers.ts` into `public/stickers/` (`npm run stickers`): sol, estrella, corazón, arcoíris, mariposa, coquí, amapola, pez, tortuga, mango, piña, luna, chiringa, concha, globo and piragua.
- **Earning one:** a level-up; every 30 hits in a row with no miss (30, 60, 90… in the same run; a wrong key doesn't break it); and a new best score at game over in Reto, above 0. One hit can earn two (a level-up and a run). Stickers come in the book's order, the first she has fewest of: she fills the book in order, then gets a second copy of each, in order, and so on.
- **In a game:** a new sticker pops in at the top of the screen, turning as it lands, with "¡Calcomanía nueva!" / "New sticker!" under it, for about 2 seconds; several take turns. It takes no taps. With reduced motion it only fades in and out. Game over shows the stickers earned that game.
- **The book** (see Screens): every sticker in order. One she has shows in color with its name, and "×2" and up for copies; one she doesn't is an empty dashed slot with a "?". Tapping a sticker she has wiggles it (not with reduced motion), and the voice says its name from a recorded clip, unless Setup turned the voice off. "6 de 16" says how many she has.
- The counts are kept in the `stickers` slice and saved in the browser (see Redux slices); keeping them across devices waits for the parent sign-in (#36). There's no Setup option to clear them. The numbers live in `src/config.ts`. New stickers go at the end of the book, so saved counts stay right.

## Kid mode

- A full-screen button. In Chromium browsers (Chrome, Edge, Chromebooks) it also calls `navigator.keyboard.lock()`, so Esc and similar keys go to the game instead of leaving full screen. Holding Esc down still leaves full screen, which is how a parent gets out.
- The button sits in the top-left corner of the title screen and the pause screen (a parent who held Esc to leave full screen lands on Pause), and it leaves full screen when pressed again. It's left out where the browser has no full-screen support, such as iPhone Safari.
- iPad: Safari's full-screen support is limited. The README tells parents to use iPadOS **Guided Access** to keep the child in the game.
- Cmd+Q and Cmd+W can never be blocked. That's expected.

## Analytics

Basic usage, for the family: when she plays, for how long, how it went, and on which device and roughly where (to tell her iPad from the grandparents' computer, and Puerto Rico from Massachusetts). Nothing that identifies a person.

- **Where it goes:** a Google Sheet. A Google Apps Script web app, kept in the repo (`analytics/apps-script.js`, with setup steps in the README), receives each row in `doPost`, checks it, and appends it to the sheet. Its URL goes in `src/config.ts`; with no URL, nothing is sent.
- **How it's sent:** each row is JSON sent with `navigator.sendBeacon` as plain text, which needs no CORS preflight and still goes out when the page is closing. The script answers with a redirect, which a beacon ignores. Nothing is retried, and the game never waits for it.
- **Sessions:** a session is one stretch of the page being visible. It starts when the page loads or becomes visible again, and it ends when the page is hidden (`visibilitychange` to `hidden`, with `pagehide` as a fallback; never `unload` or `beforeunload`, which iOS Safari often skips). Each has a random ID.
- **Rows:**
  - `session_start`: the device (iPad, Mac, Chromebook or other, guessed from the user agent and the touch points), whether tap mode is on, the language, and whether the page fills the screen (full screen, or opened from the iPad's home screen). Also, from the user agent: the browser (Safari, Chrome, Edge, Firefox, Samsung Internet or other) and its major version, the operating system (iPadOS, iOS, macOS, ChromeOS, Windows, Android, Linux or other), and the kind of device (phone, tablet or desktop). iPadOS Safari says it's a Mac, so a "Mac" with touch points is an iPad. Then the device's time zone (`America/Puerto_Rico`, from `Intl`), and the region and the country (below). The time zone, region and country may be empty.
  - `game_end`, at game over, when a parent quits to the title, or when the session ends mid-game: the mode, the kind of letter set (`name` for "My name", never its letters or the name), the letter case, whether it's in tap mode, how it ended (`over`, `quit` or `hidden`), whether it continues a game from an earlier session, how long it ran (paused time left out, the "¿Sigues ahí?" screen's too), hits, misses, wrong keys, calm downs, the highest level, cheers, the most clouds, and idle pauses (times "¿Sigues ahí?" came up). An idle pause doesn't end the game or the session: only the page being hidden ends a session. Relajado never ends by itself, so a game the page leaves isn't lost: the session's end sends what was played, and if the page comes back to the same game, the rest of it is a row of its own, marked as continued.
  - `session_end`: how long the session lasted, and how many game rows it had.
  - Every row also has the event, the time, an anonymous visitor ID (a random UUID kept in `localStorage`, so it tells one browser on one device from another), the session ID, and the site's build (the commit).
- **Region:** the state or region and the two-letter country ("Massachusetts", "US"; "Puerto Rico", "PR"), from an IP lookup the browser makes to ipinfo.io's public API (`https://ipinfo.io/json`, `ANALYTICS.placeUrl`). It needs no key, answers browsers, and allows 1,000 lookups a day for each IP address. The lookup sends ipinfo.io the visitor's IP address, as any request does; its answer also has the IP address, the city and coordinates, and the game keeps only the region and the country. Nothing asks for GPS.
  - **Once a tab:** the answer is kept in `sessionStorage` (`chiqui-teclas:place`), so later sessions in the tab don't ask again.
  - **Only when rows are sent:** never in dev, with `?debug=1`, under automation, with Global Privacy Control, with usage stats off, or with no sheet URL.
  - **Never in the way:** the `session_start` row waits for the answer at most 3 s (`ANALYTICS.placeWaitMs`), keeping the time the session started. A lookup that fails, is blocked or is too slow leaves the region and the country empty, and the row still goes. If the page is hidden first, the row still goes, after the `session_end`.
- **The script checks every row:** a known event, known fields only, numbers in range and short strings (a time zone name, a region of letters only, a two-letter country). Anything else is dropped. The URL is public in the site, so this is what keeps junk out of the sheet. So a new field needs the script deployed again (README), or the rows that have it are dropped. New fields go at the end of the sheet's columns, and the script adds their headers to a sheet an older version made.
- **When it's off:** in dev builds, with `?debug=1` (each row is logged to the console as an `analytics` line instead, for agents), under automation (`navigator.webdriver`, which covers the smoke test), when the browser sends Global Privacy Control, with no URL, and when Setup turns usage stats off. With usage stats off nothing is logged either. Whether a session records is decided when it starts, and each row is checked again as it goes, so turning usage stats off stops rows at once, and turning it on starts them with the next session. The visitor ID is made only when the first row goes out.
- **Cheers** are counted from the `cheer` bus event, **calm downs** from the `calmDown` bus event, and **idle pauses** from the `session` slice's idle pause (the `idlePause` bus event, through the adapter).
- **The one rule holds:** a listener (`src/analytics/`) reads discrete events (session actions through RTK listener middleware, the `weather` and `cheer` bus events, page visibility) and builds rows from them. Nothing per frame.

## Hosting and repo

- A personal GitHub repo named `chiqui-teclas`, served by GitHub Pages. It's public, because Pages on a free personal account needs a public repo, and Actions minutes are free there.
- Set Vite's `base` to the repo's path on Pages.
- Licensed under the PolyForm Noncommercial License 1.0.0 (`LICENSE.md`): free for any noncommercial use, not for anything sold or run to make money. Assets with a license of their own (the font, the CC0 sounds) are listed in `CREDITS.md`, and new assets must allow this: our own, or CC0 or similar.
- A GitHub Actions workflow builds and deploys on every push to `main`.
- CI also runs `npm run check` on every pull request, and `main` requires it to pass before a merge.

## Testing

- Vitest covers all the pure logic and the Redux slices.
- No automated tests for rendering in v1; the browser smoke test checks game state, not pixels.
- The README has a parent guide (setup, kid mode, Guided Access on iPad) and a short manual checklist for each device: Mac Chrome, Mac Safari, a Chromebook, an iPad with a keyboard, and an iPad with no keyboard. It's the one list for everything the smoke test can't check: sound and speech, the iPad's audio unlock and rotation, tap mode in portrait and landscape, Andika and sharp letters on Retina and Safari, full screen, and the hidden-tab pause in a real browser. The iPad with no keyboard adds usage rows reaching the sheet, including when the app is closed or the screen locked. It also adds sound and the voice in Silent Mode, and the rewards.

## Built for AI agents

AI agents will write most of this code, so the repo is set up for them to work in it and check their own work. These pieces are cheap on day one and costly to retrofit.

- **Agent instructions:** an `AGENTS.md` at the root, with `CLAUDE.md` whose first line imports it (`@AGENTS.md`), because Claude Code reads `AGENTS.md` on its own only when there's no `CLAUDE.md`. It covers the commands, the one rule, where each kind of code lives, and the RTK conventions. It stays short, and a PR that changes any of those updates it too.
- **Source of truth:** `SPEC.md` in the repo is the spec agents read. It was reviewed as a Claude Doc and copied here before the first task; from then on it's the only copy, and a PR that changes behavior updates `SPEC.md` in the same PR.
- **One check command:** `npm run check` runs the typecheck, lint, unit tests, build and smoke test. CI runs the same command, and an agent's work is done when it passes. `npm run check:fast` (typecheck, lint, unit tests) is the quick version for hooks and tight loops.
- **Repeatable games:** all randomness (letter, spot, color, speed) goes through one seeded random generator. `?seed=123` fixes it and `?speed=10` speeds up time, so any run can be replayed exactly. For that to hold on any machine, the scene advances game logic in fixed time steps from an accumulator, not by each frame's own delta. The game itself is a pure `Round` in `src/logic/round.ts` that the scene steps and draws, so it can be unit-tested with a seed.
- **Debug hook:** `?debug=1`, in any build, turns on `window.__chiqui`. It exposes the letters on screen with their positions, the Redux state and the last bus events, and it can pause, step or spawn a given letter. Agents read the game there instead of from canvas pixels. Its API lives in `src/debug/`: `state()`, `letters()` (positions as fractions of the play area, and each letter's color), `events(n)`, `pause()`, `resume()`, `step(ms)` and `spawn(char, x?)`. `pause()` holds the scene's real-time clock rather than opening the pause screen, so keys still work. `step(ms)` then moves the game exactly that much game time at once, in the fixed steps, without waiting for frames, and returns the events it caused. That way a game plays the same in a page that draws few or no frames, such as a hidden preview pane. `spawn()` is a normal spawn with a chosen letter (and spot), so it replays too. `?speed=` scales real time only; `step(ms)` ignores it. `tap(char)` taps that letter's key on the keyboard hint, as a finger would, and returns the events it caused. `weather()` returns the cloud count and whether it's raining, `garden()` the garden's plants, in the order she grew them, `coqui()` how the coquí looks (`coqui`, `coquiSings`, `coquiLooksSide` or `coquiLooksUp`), and `coquiAt()` where it sits across the screen, as a fraction of the width. `longFrames()` returns the recent long frames (see Long frames). Nobody playing (see Mechanics) pauses the game in a `step()` too: the step stops at the `idlePause` and returns, and later steps throw until Space or a tap resumes the game, so a test that leaves the game alone presses Space when the status is `paused`.
- **Event log:** with `?debug=1`, every bus event is logged to the console on one line (a `[chiqui]` prefix, then JSON with the event's number, name and payload), so an agent can follow a game from the console. The `start` line carries the seed and speed, which is all it takes to replay the game. Each sound effect played logs a `sound` line with its cue (`pop`, `bonk`, `boop`, `jingle`, `coqui`, `whoop` or `gameOver`), and each thing the voice says logs a `speak` line with the text, the language, and the name and language tag of the voice chosen (null for both when the device has no voice for it, and then nothing is heard), so an agent can check the sounds and the voice without hearing them. What became of each thing said logs an `utterance` line (`start`, `end`, or `error` with the browser's code, or `noStart`), giving up on a failing voice a `speechGaveUp` line, and each voice list the browser gives a `voices` line with its size before and after repeats are dropped and its Spanish and English voices as listed (`name|lang|voiceURI`), repeats and all.
- **Speech lab:** `speech-lab.html` next to the game (on GitHub Pages, `/chiqui-teclas/speech-lab.html`) is a plain page, apart from the game, for finding out what a device's voice needs. Each button says a short Spanish word and changes one thing: inside the tap or from a timer, an empty or space unlock first, no voice with a language tag (`es-MX`, `es-ES`, `es-US`) or each Spanish voice, volume 1 or 0, empty text or a space, `cancel()` or `resume()` first, and the audio session. A "Like the game" section reloads the page with the `playback` session set at load, an AudioContext made at load and unlocked in the tap (as Phaser's is), or both, then tries the game's own sequence, a word in the tap or from a timer, and beeps through Web Audio next to speech, or eight letter names at the game's pace. Any frame over 100 ms is logged there too, as a freeze. It shows live whether speech is speaking, pending or paused, the full voice list with its flags and any repeats, and for each try when it started, ended or failed; "Copy results" copies them all, and a text box holds them too, for copying by hand.
- **Playground:** `?playground=1`, in any build, opens a menu in place of the game that plays back any reward or sound (#116): letters (a hit, each fancy hit, a miss, a wrong key, the calm down), the alphabet (a key for each letter that says its name, #119), the cheers at 10 to 40, the five level-up shows, the garden and the sky, the screens (a sticker, game over with nine stickers, pause, "¿Sigues ahí?") and every sound. A tap plays one, and "Todos" / "All" plays the whole group in turn. Typing a letter on a physical keyboard says its name too, whichever group shows. A button switches between Spanish and English, for the menu and the voice. A link at the bottom of Setup opens it. It runs the real play scene with no letters falling, through the same code as a game, and the menu sits where the keyboard goes, so it covers nothing it plays. Sound and the voice are on whatever Setup says. It reads her settings and progress but **saves nothing** and sends no usage rows. The menu's lists come from the game's own, so a new effect, show or sound appears by itself.
- **Audio switches:** query parameters for finding out what stalls the iPad. `?session=auto` leaves the page's audio session alone instead of asking for `playback` at load (the game then goes quiet in Silent Mode). `?voice=tts` speaks with the browser's speech instead of the recorded clips. `?sfx=` picks how the sound effects play: `webaudio` (the default with the clips: Phaser's own way, with the shared context always running), `idle` (the default with `?voice=tts`: Web Audio, but the context is suspended 100 ms after each effect ends on the audio's clock and woken for the next and on every gesture, an interrupted one too, put back to sleep if a tap wakes it with nothing to play or if its clock stands still for half a second, and no longer resumed by Phaser on every frame; it knows only the sound effects, so with the clips it can cut the voice short), `html5` (audio elements instead of Web Audio), or `off` (no sound effects, though the recorded voice still plays through the shared context; `?webaudio=0` says the same). Each works with `?debug=1` and its on-screen log.
- **On-screen log:** with `?debug=1`, the page also shows a small log over the game, newest first, for a device with no console to read (an iPad): hits, sound effects and what the `idle` sound gate did to the audio (woke it and why, how long that took, put it to sleep), what the voice was asked to say (with the voice) and what became of it (start, end, or the error), giving up, voice lists, idle pauses, calm downs, game overs, and long frames with the events in them. It takes no taps but its "hide log" and "copy log" buttons. "copy log" opens every line kept, oldest first, in a box over the game and tries to copy them; the box stays until "close", for selecting and copying by hand where the page can't copy. It isn't shown under automation (`navigator.webdriver`, as in the smoke test), which reads the console instead.
- **Long frames:** with `?debug=1`, any animation frame that took over 100 ms (the main thread was blocked, so the game froze) is logged as `[chiqui] {"longFrame":{"ms":…,"events":[…]}}`, with the number and name of each bus event since the frame before, and `longFrames()` on the hook returns the recent ones. Only a long frame after a normal one is logged, since a hidden page or preview pane draws about one frame a second (and may still say it is visible), so expect only a few there; frames aren't timed while the clock is held or the page is hidden, since `step()` runs a stretch of game at once.
- **Browser smoke test:** one Playwright test loads the built site from `vite preview` with a fixed seed, types the letters it reads from the debug hook, and checks a hit, a miss in Reto, and pausing when the tab is hidden, all in under 30 seconds. It also walks Title → Play → Pause → Title in Spanish and then in English, changing the language in Setup. For the keyboard hint, it plays a seeded Reto game with the Spanish layout in lowercase through several hits and misses and checks after every step and key that the lit key is the lowest letter in `letters()`, then checks that the hint has no Ñ by default and is gone when Setup turns it off. It starts Reto at level 4 and checks that the key lights only once the letter is three quarters of the way down, and that two misses in a row light it at once again; and at level 6 that only the lowest letter's row shows. It plays Relajado to level 3 and checks that the level goes up on the 50th and 100th hits, then lets three letters fall in a row and checks that the third miss drops it to 2, that the best level stays 3 and is saved, and that after a reload the next game starts at level 2. Along the way it checks the garden: one plant at level 1, a plant more at each level-up, one less after the drop, and the HUD's level. It checks that, with the keyboard hint, the score and the progress bar sit right of M and the level left of Z, in the keys' bottom row; and that with the hint off the HUD draws over a letter in its corner on a see-through backing, and that the full-screen button goes full screen, calls the keyboard lock, keeps Esc pausing, and leaves full screen again. Headless Chromium never hides a page, so the test hides it as the browser would: it sets the page's visibility to hidden and sends the `visibilitychange` event. In a touch-emulating page it plays a seeded game by tapping the hint's keys and checks hits and a wrong key, the keys' size, the HUD's pause button and the Title's prompt, checks that a physical key press turns tap mode off, and that tap mode shows the keyboard even when Setup turned the hint off. It plays Reto to game over, checking one cloud per miss and rain on the fifth. For the sticker book, it starts with one sticker saved, catches 30 letters in a row, checks that the next sticker pops in, then checks the Title's count, the book's stickers and empty slots, and that a tap says a sticker's name. For the gold keys, it starts with saved catches, catches a letter to its 30th, checks that its key turns gold beside the keys that already were, then reloads and checks Setup's gold letters and its start-over button. It checks that every 10th hit brings a `cheer`, with its banner, after the hit, with the coquí singing and its song played, and that the 50th hit's level-up plays the jingle, not the song, and shows "¡Nivel 2!" in place of the cheer's phrase. It then checks the celebration: the letters hold and a key does nothing for 2.5 seconds of game time, then `celebrationOver` comes and play goes on, and the 60th hit's cheer shows its phrase. It checks that the coquí looks up under Reto's clouds and sits in the sun again in a new game. It mashes keys to check that a calm down starts, that a matching key does nothing during it, and that it works again after. It leaves a Relajado game alone after a key and checks that `idlePause` comes after 20 seconds of game time with "¿Sigues ahí?" on screen and in the voice, that the game holds while it shows, and that Space, then a click on the screen, resume it, and its button goes back to Title; and in tap mode it lets Reto's letters fall and checks that the third in a row pauses the game with two lives left, and that a tap where the keyboard is resumes without tapping a key. It covers Chrome; Safari and the iPad stay on the manual checklist.
- **Repo templates:** an issue template (Goal, Spec, Done when, Out of scope, Manual check) and a PR template (what changed, how it was verified, a screenshot, whether a device check is needed).
- **Claude Code setup:** `.claude/launch.json` starts the dev server for previews, and `.claude/settings.json` allows the npm scripts without permission prompts and denies risky commands. A Stop hook runs the quick checks when an agent finishes, and a `/play-check` project skill plays a seeded game in the preview and reports what it saw.

## Done when

### v2

- On an iPad with no keyboard, she can play a whole game by tapping, in portrait and landscape, with sound and the voice, Silent Mode or not.
- The cheer, the fancy hits and the weather work in both modes, in both languages, and stay calm with reduced motion.
- Mashing the keys, or a hand flat on the keyboard or the screen, catches nothing and brings a calm down.
- A day of her playing shows up in the sheet as sessions and games, with nothing that identifies her.
- Everything in v1's list below still holds.

### v1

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

## Roadmap (after v2)

The [Later milestone](https://github.com/JorgeLGonzalez/chiqui-teclas/milestone/2) has an issue for each of: a coquí mascot (#32, built), gold keys for letters she has mastered (#33, built; see Rewards, Gold keys), a sticker book (#34, built; see Rewards, Sticker book), letters that turn into things (A → abeja), recorded family voices, and a parent sign-in with a profile for each child so progress is kept across devices (#36; see Keeping progress across devices, below).

It also has the next big step, from easy to hard, in four issues that build on each other:

1. **Levels** (#62), built: a level every 50 hits rather than 10, set by a table for each mode (see Levels), and each game starts one level below her best.
2. **Fading hint** (#63), built: the keyboard hint's help goes away bit by bit as she levels up. First the key lights later, then not at all. On a physical keyboard, only the letter's row shows, then none. A miss brings the help back.
3. **Garden** (#64), built: a tropical garden along the bottom that grows a plant each level (see Rewards, Garden). It shows the level, and the coquí (#32), built, lives in it.
4. **Level-up celebration** (#65), built: an animation and a jingle, now that a level-up is rarer (see Rewards, Level-up celebration).

Levels come first. The hint and the garden can follow in either order, and the celebration comes after the garden and the coquí. Anything that touched sound or speech waited for the iPad voice work (#52), which fixed the freeze.

Not yet in an issue:

- **Advanced levels:** numbers, then punctuation, then Spanish syllables (ma me mi mo mu) and short words.
- Background music, and a custom letter picker.
- An installable web app (PWA) that works offline.

### Keeping progress across devices (#36): options, not planned yet

Notes from December 2026, for whoever picks up #36. Nothing here is decided or built: progress stays in the browser. Free tiers change, so check them again first.

The aim is for gold keys, stickers and best scores to survive cleared storage and follow her from one device to another, for free, from a static site. A parent sets it up once, and the child never sees it.

**Family code (no accounts).** The game makes a long random code and saves progress under it. A parent enters the code once on each other device, by typing it, scanning a QR code or opening a link.

- For: no email, password or sign-in pop-up, and almost nothing personal is stored.
- Against: anyone with the code can see and change the progress, and a code that every device has lost can't be recovered. It isn't enough to protect anything personal, such as recorded family voices.
- It still needs a small store (Firestore, a Cloudflare Worker with D1, or the analytics Apps Script and a sheet). Codes must be too long to guess, and the store must never list them.

**Parent sign-in.**

| Option | Free tier | Main catch |
|---|---|---|
| Firebase Auth, with Firestore for the progress | 50K monthly users; 1 GiB and 50K reads a day; no card needed | A sizable dependency, so load it only when a parent opens sign-in |
| Supabase | 50K monthly users; 500 MB of Postgres | A free project pauses after a week without activity, until someone restores it by hand |
| Cloudflare Worker with D1 | 100K requests a day; 5 GB | The sign-in and session code is ours to write and maintain |
| Google sign-in with the Apps Script | Google's script quotas | Slow, and the script has to check the sign-in tokens itself |
| Clerk | 50K returning users | Sign-in only, no storage; probably needs a domain of our own (not checked) |

**Leaning:** the family code if this stays with family and a few friends. Firebase with Google sign-in if families we don't know will use it, if lost progress must be recoverable, or if anything personal is stored. Starting with the code doesn't rule out sign-in: a code could be attached to an account later.

**Either way:**

- Two devices' progress has to be merged, for example by keeping the higher count for each letter and sticker.
- Store a nickname at most for the child, and give parents a way to delete the data. Look into COPPA before opening it beyond the family.
- With Firebase, the config can be public but the Firestore access rules protect the data, so test them. Stay on the plan with no card, and skip SMS sign-in, which is paid.
- With Google sign-in, use the pop-up: Safari's tracking protection can break the redirect on `github.io`. Try it on the iPad, also when the game is opened from the home screen.

## Open questions

- **Clouds in Reto:** should a run of hits blow a cloud away and give a life back, as in Relajado? v2 started with no; yes since #81, with a run of 10 (see Rewards, Weather). Is 10 the right length? Watch her play.
- **Tuning:** a cheer every 10 hits, a fancy hit about 1 in 8, 5 hits in a row to clear a cloud, and mashing at 4 wrong keys in 1 second (or 3 keys in 0.1 seconds) with a 2-second calm down are first guesses.
- **A stronger penalty for mashing:** if the calm down isn't enough, mashing could also bring a cloud in Relajado. Not in Reto, where a cloud is a life.
- **The voice on the iPad** (resolved, #52): the audio session fix covers the sound effects. On the owner's iPad the voice was never heard, Silent Mode or not; "Probar" made no sound, and once it showed results it said `noStart` with Mónica (issue #52). In the iOS Simulator the voice speaks, with the `playback` session or without. The speech lab (`speech-lab.html`) finds out what the iPad needs to speak. With Silent Mode off, the lab and the game speak on the iPad. Each utterance in the game is followed by a freeze of about 0.8 s as it finishes; with `?sfx=off` there is no freeze, utterances end in about 0.5 s instead of 1.6 s, and none fails to start; `?session=auto` changes nothing. So the game's running Web Audio context causes it. With `?sfx=idle` the iPad played with no freeze after any utterance and none failed to start, so it became the default; `?sfx=html5` froze as badly, dropped utterances and sometimes lost sound effects. With `idle` as the default the stalls were gone but no sound effect was heard; its sleep was then timed on the audio's clock, so a slow wake no longer cuts a sound off, and the gate wakes the audio inside gestures too, in case iOS wakes it only for one. Then the sound effects were heard and nothing stalled. Waking mostly took 10–80 ms, but about 0.8 s when it came as an utterance started; three of those utterances never said they ended, and with the old 8-second wait and no cancel each cost about 11 s of silence, dropping the cheers queued behind them. After a while the context stopped sleeping, apparently with its clock standing still, and the voice was flawless from then on. Utterances that never end are now cut short in time, and a standing clock is put to sleep. Then the voice became recorded clips played through Web Audio, so the browser's speech is no longer used unless `?voice=tts` asks for it, and the sound effects went back to an always-running context, which never froze the iPad with the voice off. On 2026-12-21 the owner checked the iPad: no freeze, and the coquí's song, the level-up celebration, and the stickers and their names all play. The garden fits above tap mode's keyboard.
- **Ñ key:** do their computers have Spanish keyboards with an Ñ key? If so, turn the Ñ toggle on by default.
- **Levels:** a level every 50 hits, the rows of the level tables, and starting 1 level below the best are first guesses. In Reto, a high best could make every game start hard and end fast; if so, start from the level her last game reached instead.
- **Nobody playing:** 20 seconds or 3 letters in a row are first guesses. In Reto, should the lives lost to the misses that led to the pause be given back? v2 started with no; yes since #80, after the owner found that the pause didn't protect a Reto game (see Mechanics, Nobody playing).
- **Relajado best score:** records update at game over, and Relajado never ends, so its best score stays at 0. Should leaving a Relajado game for the title screen count as finishing it?
