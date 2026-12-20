import { Scene, type GameObjects } from 'phaser';
import { CLOCK, LETTER_SIZE } from '../../config';
import { normalizeKey } from '../../logic/input';
import type { Letter } from '../../logic/letters';
import { createRandom } from '../../logic/random';
import { Round, type FallingLetter, type RoundEvent } from '../../logic/round';
import type { EventBus, GameSetup } from '../bus';

/**
 * The play scene (SPEC: Mechanics; Bridge between Phaser and React). It owns
 * the game in progress: a `Round` that it steps on a fixed clock, and one
 * text object per falling letter. It gets its settings once, in the bus's
 * `start` event, and never reads the store; what happens goes out on the bus.
 *
 * Space and Esc belong to React, which sends `start`, `pause` and `resume`.
 * The scene handles only letter keys.
 */
export class PlayScene extends Scene {
  readonly #bus: EventBus;
  #setup: GameSetup | null = null;
  #round: Round | null = null;
  #paused = false;
  /** Seconds of game time not yet stepped. */
  #accumulator = 0;
  readonly #texts = new Map<number, GameObjects.Text>();

  constructor(bus: EventBus) {
    super('Play');
    this.#bus = bus;
  }

  create() {
    const stopListening = [
      this.#bus.on('start', (setup) => this.#start(setup)),
      this.#bus.on('pause', () => {
        this.#paused = true;
      }),
      this.#bus.on('resume', () => {
        this.#paused = false;
      }),
    ];
    // Straight from the window rather than Phaser's keyboard plugin, which
    // holds key events until the next frame: a hit should feel instant.
    const onKeyDown = (event: KeyboardEvent) => this.#onKeyDown(event);
    window.addEventListener('keydown', onKeyDown);
    const onResize = () => this.#layout();
    this.scale.on('resize', onResize);

    let cleaned = false;
    const cleanUp = () => {
      if (cleaned) return;
      cleaned = true;
      for (const stop of stopListening) stop();
      window.removeEventListener('keydown', onKeyDown);
      this.scale.off('resize', onResize);
    };
    this.events.once('shutdown', cleanUp);
    this.events.once('destroy', cleanUp);
  }

  update(_time: number, deltaMs: number) {
    const round = this.#round;
    if (round === null || round.over || this.#paused) {
      return;
    }
    // Phaser's loop already stops while the tab is hidden; the cap keeps the
    // first frame back (or a slow one) from dumping a burst of steps.
    this.#accumulator += Math.min(deltaMs / 1000, CLOCK.longestFrameSeconds);
    const letterWidth = this.#letterWidth();
    while (this.#accumulator >= CLOCK.stepSeconds && !round.over) {
      this.#accumulator -= CLOCK.stepSeconds;
      this.#handle(round.step(CLOCK.stepSeconds, letterWidth));
    }
    this.#layout();
  }

  #start(setup: GameSetup) {
    for (const text of this.#texts.values()) text.destroy();
    this.#texts.clear();
    this.#setup = setup;
    this.#round = new Round(createRandom(setup.seed), setup.mode, setup.letters);
    this.#paused = false;
    this.#accumulator = 0;
  }

  #onKeyDown(event: KeyboardEvent) {
    const command = normalizeKey(event);
    const round = this.#round;
    if (command.kind !== 'letter' || round === null || round.over || this.#paused) {
      return;
    }
    event.preventDefault();
    this.#handle(round.type(command.letter));
  }

  /** Draws the round's events and passes them on to the bus. */
  #handle(events: readonly RoundEvent[]) {
    for (const event of events) {
      switch (event.type) {
        case 'spawned':
          this.#addText(event.letter);
          break;
        case 'hit':
          this.#removeText(event.letter.id);
          this.#bus.emit('hit', { letter: event.letter.letter, score: event.score });
          break;
        case 'miss':
          this.#removeText(event.letter.id);
          this.#bus.emit('miss', { letter: event.letter.letter, lives: event.lives, level: event.level });
          break;
        case 'wrongKey':
          this.#bus.emit('wrongKey', { key: event.key });
          break;
        case 'levelUp':
          this.#bus.emit('levelUp', { level: event.level });
          break;
        case 'gameOver':
          for (const text of this.#texts.values()) text.destroy();
          this.#texts.clear();
          this.#bus.emit('gameOver', { mode: event.mode, score: event.score });
          break;
        case 'targetChanged':
          this.#bus.emit('targetChanged', { letter: event.letter });
          break;
      }
    }
  }

  /** Placeholder look: plain white text with a dark outline (task 8 brings Andika and colors). */
  #addText(letter: FallingLetter) {
    const text = this.add
      .text(0, 0, this.#display(letter.letter), {
        fontFamily: 'sans-serif',
        color: '#ffffff',
        stroke: '#1f3a5f',
      })
      .setOrigin(0.5);
    this.#texts.set(letter.id, text);
    this.#layout();
  }

  #removeText(id: number) {
    this.#texts.get(id)?.destroy();
    this.#texts.delete(id);
  }

  #display(letter: Letter): string {
    return this.#setup?.letterCase === 'lower' ? letter.toLocaleLowerCase('es') : letter;
  }

  #fontSize(): number {
    return Math.round(Math.min(this.scale.width, this.scale.height) * LETTER_SIZE.ofShorterSide);
  }

  /** One letter's width, spacing included, as a fraction of the play area's width. */
  #letterWidth(): number {
    return Math.min((this.#fontSize() * LETTER_SIZE.widthPerFontSize) / this.scale.width, 1);
  }

  /** Puts every letter where its fractional position says, at the current size. */
  #layout() {
    const round = this.#round;
    if (round === null) return;
    const { width, height } = this.scale;
    const fontSize = this.#fontSize();
    for (const letter of round.letters) {
      const text = this.#texts.get(letter.id);
      if (text === undefined) continue;
      if (text.style.fontSize !== `${fontSize}px`) {
        text.setFontSize(fontSize);
        text.setStroke('#1f3a5f', Math.max(2, Math.round(fontSize / 12)));
      }
      text.setPosition(letter.x * width, letter.y * height);
    }
  }
}
