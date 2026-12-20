import { Scene, type GameObjects } from 'phaser';
import { CLOCK, LETTER_SIZE } from '../../config';
import type { DebuggableScene, SceneLink } from '../../debug/sceneLink';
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
 * Space and Esc belong to React, which sends `start`, `pause`, `resume` and
 * `quit`. The scene handles only letter keys.
 *
 * Game time runs at `setup.speed` times real time (`?speed=`). It also
 * attaches a handle to the scene link for the `?debug=1` hook, which can hold
 * the real-time clock and step the game itself.
 */
export class PlayScene extends Scene {
  readonly #bus: EventBus;
  readonly #link: SceneLink;
  #setup: GameSetup | null = null;
  #round: Round | null = null;
  #paused = false;
  /** Held by the debug hook: real frames don't move the game, only `advance()`. */
  #clockHeld = false;
  /** Seconds of game time not yet stepped. */
  #accumulator = 0;
  /** Set by `retire()`: the game is going away, so the scene does nothing more. */
  #retired = false;
  /** Undoes what `create()` set up; null before `create()` or after it ran. */
  #cleanUp: (() => void) | null = null;
  readonly #texts = new Map<number, GameObjects.Text>();

  /** Stops listening to the bus. */
  readonly #stopBus: () => void;

  constructor(bus: EventBus, link: SceneLink) {
    super('Play');
    this.#bus = bus;
    this.#link = link;
    // The bus is heard from now, not from `create()`: Phaser loads the scene
    // a few frames after the page, and a Space pressed on the title screen in
    // that time must still start the game. A round started early begins
    // moving at the first `update()`, after `create()`.
    const stops = [
      bus.on('start', (setup) => this.#start(setup)),
      bus.on('pause', () => {
        this.#paused = true;
      }),
      bus.on('resume', () => {
        this.#paused = false;
      }),
      bus.on('quit', () => this.#quit()),
    ];
    this.#stopBus = () => {
      for (const stop of stops) stop();
    };
  }

  /**
   * Stops listening to keys, the bus and the debug hook at once, even before
   * `create()` has run. Called when the game is about to be destroyed.
   */
  retire() {
    this.#retired = true;
    this.#stopBus();
    this.#cleanUp?.();
  }

  create() {
    if (this.#retired) {
      return;
    }
    // Straight from the window rather than Phaser's keyboard plugin, which
    // holds key events until the next frame: a hit should feel instant.
    const onKeyDown = (event: KeyboardEvent) => this.#onKeyDown(event);
    window.addEventListener('keydown', onKeyDown);
    const onResize = () => this.#layout();
    this.scale.on('resize', onResize);
    const detach = this.#link.attach(this.#debugHandle());

    const cleanUp = () => {
      if (this.#cleanUp === null) return;
      this.#cleanUp = null;
      this.#stopBus();
      window.removeEventListener('keydown', onKeyDown);
      this.scale.off('resize', onResize);
      detach();
    };
    this.#cleanUp = cleanUp;
    this.events.once('shutdown', cleanUp);
    this.events.once('destroy', cleanUp);
  }

  update(_time: number, deltaMs: number) {
    const round = this.#round;
    if (round === null || round.over || this.#paused || this.#clockHeld || this.#retired) {
      return;
    }
    // Phaser's loop already stops while the tab is hidden; the cap keeps the
    // first frame back (or a slow one) from dumping a burst of steps. The cap
    // is on real time, so `?speed=` still speeds up a slow page.
    const speed = this.#setup?.speed ?? 1;
    this.#accumulator += Math.min(deltaMs / 1000, CLOCK.longestFrameSeconds) * speed;
    this.#runSteps(round);
  }

  /** Steps the round on the fixed clock for all the time accumulated, then redraws. */
  #runSteps(round: Round) {
    const letterWidth = this.#letterWidth();
    while (this.#accumulator >= CLOCK.stepSeconds && !round.over) {
      this.#accumulator -= CLOCK.stepSeconds;
      this.#handle(round.step(CLOCK.stepSeconds, letterWidth));
    }
    this.#layout();
  }

  /** The running round, for the debug hook; it throws when there's nothing to drive. */
  #roundForDebug(): Round {
    if (this.#round === null) {
      throw new Error('No game is running; send a Space key press to start one');
    }
    if (this.#paused) {
      throw new Error('The game is paused; send a Space key press to resume');
    }
    return this.#round;
  }

  #debugHandle(): DebuggableScene {
    return {
      letters: () => this.#round?.letters ?? [],
      holdClock: (held) => {
        this.#clockHeld = held;
      },
      advance: (seconds) => {
        const round = this.#roundForDebug();
        this.#accumulator += seconds;
        this.#runSteps(round);
      },
      spawn: (letter, x) => {
        const round = this.#roundForDebug();
        const events = round.spawn(letter, this.#letterWidth(), x);
        this.#handle(events);
        const spawned = events.find((event) => event.type === 'spawned');
        if (spawned?.type !== 'spawned') {
          throw new Error('The game is over; start a new one to spawn letters');
        }
        return spawned.letter;
      },
    };
  }

  #start(setup: GameSetup) {
    this.#clearTexts();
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
          this.#clearTexts();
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

  /** Ends the round with no game over, as when a parent goes back to Title. */
  #quit() {
    this.#clearTexts();
    this.#round = null;
    this.#paused = false;
    this.#accumulator = 0;
  }

  #clearTexts() {
    for (const text of this.#texts.values()) text.destroy();
    this.#texts.clear();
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
