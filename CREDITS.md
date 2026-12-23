# Credits

## Font

**Andika** 7.000, by SIL Global (https://software.sil.org/andika/), used for
the falling letters and every screen. Copyright (c) 2004-2025 SIL Global,
with Reserved Font Names "Andika" and "SIL". It is licensed under the SIL
Open Font License, Version 1.1 (https://openfontlicense.org), and the license
is bundled next to the font files in `public/fonts/andika/OFL.txt`.

The site ships SIL's own unmodified web fonts (`Andika-Regular.woff2` and
`Andika-Bold.woff2`) from the official release.

## Garden

The garden's eight plants in `public/garden/` (a fern, a bromeliad, a
hibiscus, a bougainvillea, a flor de maga, a heliconia, a banana plant and a
coconut palm), and the coquí in its three looks, were drawn for this game as SVG shapes in code, by
`scripts/garden.ts` (`npm run garden` writes them). No clip art, stock
images or generated images went into them. They are part of the game and
under its license (`LICENSE.md`).

## Stickers

The sticker book's sixteen stickers in `public/stickers/` (a sun, a star, a
heart, a rainbow, a butterfly, the coquí, a hibiscus, a fish, a turtle, a
mango, a pineapple, a moon, a kite, a seashell, a balloon and a piragua) were
drawn for this game as SVG shapes in code, by `scripts/stickers.ts` (`npm run
stickers` writes them), with the garden's drawing kit. No clip art, stock
images or generated images went into them. They are part of the game and
under its license (`LICENSE.md`).

## Sound effects

The nine sound effects in `public/sounds/` were synthesized for this game
from sine tones by `scripts/sounds.ts` (`npm run sounds` writes them). No
recordings or sound packs went into them. They are dedicated to the public
domain under CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/).

| File | Plays on | What it is |
| --- | --- | --- |
| `pop.wav` | a hit | a quick sine that slides up, like a bubble popping |
| `bonk.wav` | a miss | a soft, low sine that slides down |
| `boop.wav` | a wrong key | a short, gentle sine, softer than the others |
| `jingle.wav` | a level-up | a little fanfare of bells: up a C major chord to the high C, then G and C again, held |
| `coqui.wav` | a cheer | the coquí's song: a short steady note, then a higher one sliding up |
| `choir.wav` | a level-up's coquí choir | six of the coquí's songs in turn, each at its own pitch |
| `parranda.wav` | a level-up's parranda | hand drums (low sines that drop) and a güiro (tiny high clicks) |
| `whoop.wav` | key mashing (a calm down) | a soft sine that slides down slowly, like a slide whistle |
| `gameOver.wav` | game over | three mellow notes down a C major chord |

## Voice

The spoken clips in `public/voice/` (letter names, cheers, levels, sticker names and prompts, in
Spanish and English) were made by `scripts/make-voice.ts` (`npm run voice`)
with macOS's built-in system voices: **Mónica** (Spanish) and **Samantha**
(English), by Apple. Apple's macOS license allows the system voices for
personal, non-commercial projects; this is a free family game, and the clips
are a stopgap until the family records its own voices under the same file
names.

The clips listed in `scripts/recorded-voice.json`, now the Spanish letter
names, are a person's own voice, recorded for this game and shared here with
the owner's OK.
