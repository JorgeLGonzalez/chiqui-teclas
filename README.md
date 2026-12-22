# Chiqui Teclas

A browser typing game that teaches young kids where the letters are on a
keyboard. Letters fall from the top of the screen; type each one before it
reaches the bottom. Spanish first, with English too.

Play it at https://jorgelgonzalez.github.io/chiqui-teclas/.

The full behavior is in [`SPEC.md`](SPEC.md). How to work on the code, for
people and AI agents alike, is in [`AGENTS.md`](AGENTS.md).

## Development

Requires Node 24 (see `.nvmrc`).

```bash
npm install
npx playwright install chromium   # once, for the smoke test
npm run dev        # http://localhost:5173/
npm run check      # everything CI runs
```

Add `?seed=123` to replay the same game, `?speed=10` to speed it up, and
`?debug=1` for the debug hook (`window.__chiqui`) and the `[chiqui]` event log.

## For parents

### Setting up

1. Open https://jorgelgonzalez.github.io/chiqui-teclas/ in Chrome, Safari or
   Edge. Nothing to install and no account; settings stay in this browser.
2. Tap the gear in the top-right corner to open **Ajustes** (Setup). Changes are
   saved as you make them:
   - **Modo:** **Relajado** has no lives and never ends; every 50 letters
     caught it goes up a gentle level, and it steps back down after 3 misses in
     a row. **Reto** has 5 lives, gets faster, and keeps a best score.
   - **Niveles:** each game starts one level below the best your child has
     reached in that mode on this device, with a garden along the bottom
     that grows a plant at each level. **Volver al nivel 1** starts both
     modes over.
   - **Letras:** all letters, the vowels, one keyboard row, or **Mi nombre**: type
     your child's name and only its letters fall.
   - **El teclado tiene Ñ:** turn it on if the keyboard has an Ñ key.
   - **Idioma** (Español or English) sets both the on-screen words and the voice.
   - **Teclado de ayuda** (the keyboard hint at the bottom): **Se va quitando**
     (the default) helps less at each level: the key lights later, then not at
     all, and in Reto the keys go away; two misses in a row bring the help
     back. **Siempre** keeps the key lit at every level; **Apagado** hides it.
   - Uppercase or lowercase, when the voice speaks, and sound.
   - **Qué voz:** voices differ by device. **Automático** picks a Latin
     American one if it can; if the letters don't sound right, choose another
     voice from the list and press **Probar** to hear a few letter names.
   - **Jugar tocando la pantalla** (tap mode): on an iPad with no keyboard, the
     keyboard hint grows into the keyboard your child taps. **Automático** turns
     it on for a touch screen until a letter is typed on a real keyboard; **Sí**
     and **No** set it either way.
   - **Enviar estadísticas de uso a la familia** (usage stats, on by default):
     when and how long the game is played goes to the family's Google Sheet
     (see [Usage analytics](#usage-analytics)). No names and nothing typed for
     **Mi nombre**: only that that set was chosen. Turn it off and nothing is sent.
3. Press **Listo** (Done). Your child presses Space, or taps the big Play button.

To stop, press **Esc**, or in tap mode tap the pause button in the top-right
corner: the game pauses, and the pause screen has a button back to the start. The game also pauses by itself when you switch tabs or windows.

### Kid mode (Mac, Chromebook, Windows)

Press the full-screen button in the top-left corner of the start screen (or the
pause screen) before you hand over the keyboard.

- In **Chrome, Edge and on a Chromebook**, the game also takes over the keyboard,
  so Esc and most system keys stay in the game. Esc just pauses. **To get out,
  press and hold Esc** for about two seconds.
- In **Safari and Firefox**, the page can't take the keyboard: a single Esc
  leaves full screen.
- Nothing can block Cmd+Q, Cmd+W or Cmd+Tab on a Mac. Stay nearby.

### Kid mode on an iPad: Guided Access

Safari on the iPad can't hold the game in full screen, so use the iPad's
**Guided Access**, which keeps the child in one app until you enter a passcode.

1. Turn it on once: **Settings → Accessibility → Guided Access**, switch it on,
   and set a passcode under **Passcode Settings**.
2. Open the game in Safari. Tip: **Share → Add to Home Screen** gives it its own
   icon and hides Safari's address bar.
3. Triple-click the top button (or the Home button on older iPads), then tap
   **Start**.
4. To end it, triple-click again and enter the passcode.

The game needs a keyboard connected to the iPad: the on-screen keyboard
isn't supported yet. If there's no sound, tap the big Play button: on an iPad,
a key press may not count as permission to play sound, but a tap does.

## Usage analytics

The game sends a few rows to a Google Sheet: when a session starts and ends
(the page shown, then hidden), and each game's counts. The full list of fields
is in [`SPEC.md`](SPEC.md#analytics). Nothing is sent until the sheet's web app
URL is in `src/config.ts`, and never in dev, with `?debug=1` (the rows are
logged to the console as `analytics` lines instead), under automation, when the
browser sends Global Privacy Control, or when Setup turns usage stats off.

**Privacy note:** to record roughly where a session is, the game asks
[ipinfo.io](https://ipinfo.io)'s public API once per browser tab, which sends
that service the device's IP address. Only the state or region and the
country are kept (for example "Puerto Rico, PR"): never the IP address, the
city or coordinates. The rows also have the browser, the operating system,
the kind of device and the time zone, and a random visitor ID kept in the
browser. When nothing is sent (above), the lookup isn't made either.

### Setting up the sheet (once)

Everything below works on a phone in a web browser (Safari or Chrome), not the
Sheets app; on a computer the steps are the same. On a phone, the Apps Script
editor needs the desktop site: in Safari tap **aA** in the address bar, then
**Request Desktop Website**; in Chrome tap **⋮**, then check **Desktop site**.

1. **Make the sheet.** With the desktop site on, go to https://sheets.new,
   signed in to the Google account that should own the data. A blank spreadsheet opens. Tap its name
   (**Untitled spreadsheet**) and call it `Chiqui Teclas usage`.
2. **Add the script.**
   1. In the sheet's menu choose **Extensions → Apps Script**. The editor opens in a new tab with a
      file called `Code.gs`.
   2. Tap **Untitled project** at the top and name it `Chiqui Teclas usage`.
   3. In another tab, open
      https://raw.githubusercontent.com/JorgeLGonzalez/chiqui-teclas/main/analytics/apps-script.js,
      select all of it and copy it.
   4. Back in the editor, select everything in `Code.gs`, delete it, paste the
      script, and tap the save (disk) icon.
   5. In the toolbar's function list, pick **setUp**, then tap **Run**. Google
      asks for permission: **Review permissions**, pick the account, then on
      "Google hasn't verified this app" tap **Advanced**, then **Go to Chiqui
      Teclas usage (unsafe)**, then **Allow**. (It's your own script; it can
      only reach this spreadsheet.) The log says "Execution completed", and the
      sheet now has a **Usage** tab with a header row.
3. **Deploy it as a web app anyone can reach.**
   1. Tap **Deploy → New deployment**.
   2. Tap the gear next to **Select type** and choose **Web app**.
   3. Description: `v1`. **Execute as:** **Me**. **Who has access:**
      **Anyone** (not "Anyone with Google account": the game's visitors aren't
      signed in).
   4. Tap **Deploy**. Copy the **Web app URL**; it starts with
      `https://script.google.com/macros/s/` and ends with `/exec`.
   5. Check it: open that URL in a new tab. It should say
      `Chiqui Teclas usage: ok`.
4. **Put the URL in `src/config.ts`.** On GitHub, open
   https://github.com/JorgeLGonzalez/chiqui-teclas/edit/main/src/config.ts,
   find `ANALYTICS` near the end, and paste the URL between the quotes of
   `url: ''`. Tap **Commit changes…**, choose **Create a new branch for this
   commit and start a pull request**, then **Propose changes** and **Create
   pull request**. Merge it once its check passes; the site deploys by itself.
5. **See it work.** Open the game (without `?debug=1`), play a short game, then
   switch to another app. Within a minute the **Usage** tab has a
   `session_start`, a `game_end` and a `session_end` row.

Times show in the spreadsheet's time zone: on the desktop site, **File →
Settings → Time zone** (for Puerto Rico, `(GMT-04:00) Puerto Rico`).

### Changing the script later

After `analytics/apps-script.js` changes, paste it into the editor again as in
step 2, save, then **Deploy → Manage deployments**, tap the pencil, set
**Version** to **New version**, and tap **Deploy**. The URL stays the same, so
`src/config.ts` doesn't change. (A **New deployment** would make a new URL.)

## Manual checklist

The smoke test covers Chrome on a computer; the rest is checked by hand. Run
it on each device below before calling a release done, and again after a change
that touches sound, the voice, iPad input, full screen or the screen's size.

### Every device

- [ ] The title and letters are in the rounded Andika font (a one-story `a` and
      `g`), sharp at the edges, not blurry.
- [ ] Play a Relajado game for a minute: hits pop with a +1, misses flash at the
      bottom, a wrong key makes a soft boop, and the game never ends.
- [ ] The score (with the progress bar) sits right of M and the level (a
      sprout and its number) left of Z, readable and clear of the keys, in
      landscape and portrait. With the keyboard hint off, the score in the
      top-left corner stays readable when a letter falls behind it.
- [ ] Misses bring clouds over the sun in the top-right corner and dim the sky;
      in Relajado 5 hits in a row blow one away, and in Reto it rains on the
      fifth, behind the game over screen.
- [ ] The garden along the bottom has a plant per level and grows one at a
      level-up; it fits above tap mode's keyboard in portrait and landscape.
- [ ] The coquí sits in the bromeliad, hops at each hit, puffs its throat and
      sings "co-quí" at a cheer, and looks up while there are clouds.
- [ ] Every 50th hit is a level-up: the letters hold for a moment, flowers
      fall, the coquí jumps, the jingle plays, "¡Nivel N!" shows, and the
      voice says it. Nothing stutters on the first one.
- [ ] Gold keys: a letter caught 30 times turns its key gold, with a shine.
      Setup's Teclas de oro row lists the gold letters and starts them over.
- [ ] Stickers: 30 hits in a row, a level-up or a new best earns one, which
      pops in at the top. "Mis calcomanías" on the title screen opens the
      book; tapping a sticker wiggles it and says its name.
- [ ] The keyboard hint lights the key of the lowest letter. At higher levels it
      lights later, then not at all, and two misses in a row light it at once.
- [ ] Sound: the pop, bonk, boop, level-up jingle, the coquí's song at a cheer
      and the game-over sound all play,
      softly, with no harsh buzzer. Turning **Sonido** off silences them.
- [ ] Voice in Español: caught letters are spoken by their names (*bé*, *hache*,
      *doble u*), in a Latin American voice if the device has one.
- [ ] Voice in English: the same, with English names (*bee*, *aitch*).
- [ ] Every 10th hit is a cheer: stars burst from the letter, a big colorful
      phrase shows below the sun for about 1.5 seconds, and the voice says it
      *after* the letter's name (*¡Muy bien!*, *Great job!*), in Español and
      English. Keys
      and taps under the phrase still work.
- [ ] A Reto game ends after 5 misses and shows the best score.
- [ ] **Mi nombre** with an accented name (José) drops the accent; with
      **El teclado tiene Ñ** on, Ñ falls and the hint shows it after L.
- [ ] Key mashing, holding a key down, Caps Lock, and the accent key followed by
      a vowel (á) don't break anything.
- [ ] Mashing the keys (or a palm on the keyboard) catches nothing: a soft
      falling whoop plays, the voice says *¡Despacio!* (*Slow down!* in
      English), the keyboard hint dims, and keys do nothing for about 2
      seconds. Then they work again. No points or lives are lost.
- [ ] Switching to another tab or app pauses the game, and the letters haven't
      moved when you come back. Space resumes.
- [ ] Esc pauses, and the pause screen goes back to the start.
- [ ] Start a game and leave it alone: within about 20 seconds (sooner in
      Reto, on the third letter to fall) **¿Sigues ahí?** comes up and the
      voice asks it. **¡Sigo aquí!**, Space or a click goes on; its other
      button goes back to the start.
- [ ] Resizing the window (or rotating the iPad) mid-game keeps the letters in
      place and nothing is cut off.

### Mac Chrome

- [ ] Kid mode: the full-screen button fills the screen; a quick Esc pauses the
      game without leaving full screen; holding Esc leaves it.
- [ ] On a Retina screen, the letters and the keyboard hint are crisp.
- [ ] **Qué voz:** choose "Google español" and press **Probar**: B sounds like
      *bé*, not the English *bee*, and V like *ve*. Play a game: caught letters
      use that voice.

### Mac Safari

- [ ] Andika loads (not a fallback font) and the letters are sharp on Retina.
- [ ] The first key press (Space) starts the sound; if not, a click on Play does.
- [ ] Kid mode: the full-screen button works; a single Esc leaves full screen
      (expected in Safari).
- [ ] Both voices speak; the Spanish one isn't a Spain voice if a Latin American
      one is installed.

### Chromebook

- [ ] Kid mode: Esc pauses without leaving full screen, holding Esc leaves it,
      and the launcher (Search) key doesn't take the child out.
- [ ] Sound and both voices.

### iPad with a keyboard

- [ ] Audio unlock: does the first key press (Space) start sound and the voice?
      If not, does a tap on the big Play button? Note which one worked.
- [ ] Sound effects and both voices, Español and English.
- [ ] **Qué voz:** **Probar** with a couple of voices speaks in each one.
- [ ] Rotate the iPad mid-game: the letters stay in place, the hint and HUD
      resize, and nothing hides under Safari's toolbars.
- [ ] The letters are sharp, not blurry.
- [ ] Switching apps pauses the game.
- [ ] Guided Access keeps the child in the game, and the passcode ends it.
- [ ] Tap mode stays off on its Automatic setting once a letter key is typed:
      the Title says **Presiona Espacio para jugar**, and the next game shows
      the small hint.

### iPad with no keyboard

- [ ] The Title says **Toca para jugar**, on screen and in the voice, with no
      Space bar picture; a tap on **¡A jugar!** starts a game with sound.
- [ ] Play a whole game by tapping the keys, in portrait and in landscape: the
      keys are big enough for a child's finger, each tap counts once and shows
      a quick press, two fingers at once count as two keys, and the lit key
      follows the lowest letter.
- [ ] Tapping and holding, double-tapping and dragging on the keys never zoom,
      scroll, select text or open a callout.
- [ ] The pop and boop play on taps, and the voice says caught letters, with
      the ring/silent switch on and off.
- [ ] A hand flat on the keys brings the calm down: the whoop, *¡Despacio!*
      and the dimmed keyboard, and taps do nothing for about 2 seconds.
- [ ] The pause button in the top-right corner pauses, and **Seguir** resumes.
- [ ] Put the iPad down mid-game: **¿Sigues ahí?** comes up and the voice asks
      it. A tap anywhere, even on the keyboard, goes on without typing a key.
- [ ] Rotate mid-game: the keyboard resizes and the letters stay in place.
- [ ] Usage rows reach the sheet: a `session_start` when the game opens, a
      `game_end` after quitting a game, and a `session_end` when the app is
      closed from the app switcher and when the screen locks.

## License

Chiqui Teclas is free to play, copy, change and share for any noncommercial
purpose, under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). Using
it, or any part of it, in something sold or run to make money is not allowed.

That covers everything in this repo except what `CREDITS.md` lists under a
license of its own: the Andika font (SIL Open Font License) and the sound
effects (CC0). The libraries the game is built on keep their own licenses.
