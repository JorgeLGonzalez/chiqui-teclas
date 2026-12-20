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
   - **Modo:** **Relajado** has no lives and never ends; the letters speed up a
     little, but only to level 3, and slow back down after 3 misses in a row.
     **Reto** has 5 lives and keeps a best score.
   - **Letras:** all letters, the vowels, one keyboard row, or **Mi nombre**: type
     your child's name and only its letters fall.
   - **El teclado tiene Ñ:** turn it on if the keyboard has an Ñ key.
   - **Idioma** (Español or English) sets both the on-screen words and the voice.
   - Uppercase or lowercase, when the voice speaks, the keyboard hint at the
     bottom, and sound.
   - **Qué voz:** voices differ by device. **Automático** picks a Latin
     American one if it can; if the letters don't sound right, choose another
     voice from the list and press **Probar** to hear a few letter names.
   - **Jugar tocando la pantalla** (tap mode): on an iPad with no keyboard, the
     keyboard hint grows into the keyboard your child taps. **Automático** turns
     it on for a touch screen until a letter is typed on a real keyboard; **Sí**
     and **No** set it either way.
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

## Manual checklist

The smoke test covers Chrome on a computer; the rest is checked by hand. Run
it on each device below before calling a release done, and again after a change
that touches sound, the voice, iPad input, full screen or the screen's size.

### Every device

- [ ] The title and letters are in the rounded Andika font (a one-story `a` and
      `g`), sharp at the edges, not blurry.
- [ ] Play a Relajado game for a minute: hits pop with a +1, misses flash at the
      bottom, a wrong key makes a soft boop, and the game never ends.
- [ ] The score in the top-left corner stays readable when a letter falls
      behind it.
- [ ] Misses bring clouds over the sun in the top-right corner and dim the sky;
      in Relajado 5 hits in a row blow one away, and in Reto it rains on the
      fifth, behind the game over screen.
- [ ] The keyboard hint lights the key of the lowest letter.
- [ ] Sound: the pop, bonk, boop, level-up chime and game-over sound all play,
      softly, with no harsh buzzer. Turning **Sonido** off silences them.
- [ ] Voice in Español: caught letters are spoken by their names (*bé*, *hache*,
      *doble u*), in a Latin American voice if the device has one.
- [ ] Voice in English: the same, with English names (*bee*, *aitch*).
- [ ] Every 10th hit is a cheer: stars burst from the letter, a big colorful
      phrase shows below the sun for about 1.5 seconds, and the voice says it
      *after* the letter's name (*¡Muy bien!*, *Great job!*), in Español and
      English. In Reto the 10th hit also levels up: one chime, not two. Keys
      and taps under the phrase still work.
- [ ] A Reto game ends after 5 misses and shows the best score.
- [ ] **Mi nombre** with an accented name (José) drops the accent; with
      **El teclado tiene Ñ** on, Ñ falls and the hint shows it after L.
- [ ] Key mashing, holding a key down, Caps Lock, and the accent key followed by
      a vowel (á) don't break anything.
- [ ] Switching to another tab or app pauses the game, and the letters haven't
      moved when you come back. Space resumes.
- [ ] Esc pauses, and the pause screen goes back to the start.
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
- [ ] The pause button in the top-right corner pauses, and **Seguir** resumes.
- [ ] Rotate mid-game: the keyboard resizes and the letters stay in place.
