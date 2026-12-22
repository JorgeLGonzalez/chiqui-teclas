import { Scene, Sound, type GameObjects, type Time, type Tweens } from 'phaser';
import { runningGate, type SoundGate } from '../../audio/soundGate';
import { CLOCK, EFFECTS, LOOK, MASHING, PLAYGROUND, REWARDS, SOUND_EFFECTS, WEATHER, type SoundCue } from '../../config';
import type { DebuggableScene, SceneLink } from '../../debug/sceneLink';
import { cheerShow, type CheerShow } from '../../logic/cheerShows';
import { normalizeKey } from '../../logic/input';
import { pointsText } from '../../logic/scoring';
import { playLayout, type PlayLayout } from '../../logic/layout';
import { ALL_LETTERS, type Letter } from '../../logic/letters';
import type { ScenePlayback } from '../../logic/playback';
import { balloon, butterflyLetter, fireworksLetter, fireworksSpark, jelly, snackLetter, spinBounce, type Box, type Pose } from '../../logic/fancyMotion';
import { createRandom } from '../../logic/random';
import { CHEER_PHRASES, rewardsRandom, type FancyEffect } from '../../logic/rewards';
import { burstCenter, type KeepOut, type Point } from '../../logic/starBurst';
import { Round, type FallingLetter, type RoundEvent } from '../../logic/round';
import { SUNNY } from '../../logic/weather';
import type { EventBus, GameSetup } from '../bus';
import { CheerShows, loadParrots } from '../cheerShows';
import { LevelUpShows, loadLevelUpShows } from '../levelUpShows';
import { Garden, loadGarden } from '../garden';
import { reducedMotion, Sky } from '../sky';

/**
 * The play scene (SPEC: Mechanics; Bridge between Phaser and React). It owns
 * the game in progress: a `Round` that it steps on a fixed clock, and one
 * text object per falling letter. It gets its settings once, in the bus's
 * `start` event, and never reads the store; what happens goes out on the bus.
 *
 * Space and Esc belong to React, which sends `start`, `pause`, `resume` and
 * `quit`. The scene handles only letter keys, typed or (tap mode) tapped on
 * the keyboard hint, which sends `keyTapped`.
 *
 * The look (SPEC: Mechanics, Look, Hit and Miss): each letter in Andika, in
 * its own bright color with a dark outline; a hit pops the letter and floats
 * its points ("+N", its level), and a miss flashes it. The effects run on real frames and change
 * nothing in the game, so they never affect a replay.
 *
 * The cheer (SPEC: Rewards, Cheer every 10 hits): on the round's every 10th
 * hit, stars burst out from where the letter was caught, the coquí sings
 * its song (unless the hit also leveled up: the celebration has it), and
 * `cheer` goes out on the bus for React's banner and the voice.
 *
 * The level-up celebration (SPEC: Rewards, Level-up celebration): the round
 * holds the letters and ignores keys until `celebrationOver`; meanwhile the
 * jingle plays, the round's pick of the shows goes on (flowers, fireworks, a
 * coquí choir, kites or a parranda; not with reduced motion), the coquí jumps
 * and sings, and the new plant grows. React shows "¡Nivel N!" and the voice
 * says it.
 *
 * Fancy hits (SPEC: Rewards, Fancy hits): about 1 hit in 8, the round marks
 * the hit with an effect, and the caught letter spins and bounces, floats off
 * like a balloon, bursts into fireworks or wobbles like jelly in place of the
 * pop, behind the falling letters and a little see-through; `fancyHit` goes
 * out on the bus. The points and the pop sound are the same as for any hit. With
 * reduced motion there are no fancy effects: the hit pops as usual.
 *
 * The weather (SPEC: Rewards, Weather): the round's clouds, dimming sky and
 * rain are drawn behind the letters by a `Sky`, and each change goes out on
 * the bus as `weather`.
 *
 * The garden (SPEC: Rewards, Garden): grass along the bottom of the play
 * area and a plant for each level, drawn behind the letters by a `Garden`.
 * It grows a plant at each level-up, loses one at a level drop, and droops
 * under the clouds. The coquí in it hops at each hit, sings at each cheer
 * (its song plays), and looks up while there are clouds.
 *
 * Key mashing (SPEC: Mechanics, Key mashing): the round notices it and
 * starts a calm down, when keys and taps do nothing; the whoop plays, and
 * `calmDown` and then `calmOver` go out on the bus for React and the voice.
 *
 * Nobody playing (SPEC: Mechanics, Nobody playing): when the round says
 * nobody is playing, the scene pauses itself, drops the time it hadn't
 * stepped yet, and sends `idlePause` on the bus; React shows "¿Sigues ahí?"
 * and sends `resume` as from any pause, which tells the round someone is there.
 *
 * Sound (SPEC: Audio, Sound effects): a pop, bonk, boop, jingle, coquí, whoop or
 * game-over sound for each hit, miss, wrong key, level-up, cheer, calm down and game over,
 * unless the setup turns sound off. Each cue is also sent on the bus as
 * `sound`, for the debug event log. `createGame` unlocks the audio on the first gesture.
 *
 * Game time runs at `setup.speed` times real time (`?speed=`). It also
 * attaches a handle to the scene link for the `?debug=1` hook, which can hold
 * the real-time clock and step the game itself.
 */
export class PlayScene extends Scene {
  readonly #bus: EventBus;
  readonly #link: SceneLink;
  readonly #gate: SoundGate | null;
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
  /** Popping, floating and flashing texts that are no longer letters in the game, a cheer's stars and fireworks' sparks. */
  readonly #effects = new Set<Effect>();
  /** The counter tween that moves each fancy effect, so ending the effect early stops it too. */
  readonly #drivers = new Map<Effect, Tweens.Tween>();
  /** The weather behind the letters; null before `create()`. */
  #sky: Sky | null = null;
  /** The garden along the bottom; null before `create()`. */
  #garden: Garden | null = null;
  /** The level-up's shows, made when the scene starts; null before `create()`. */
  #levelUps: LevelUpShows | null = null;
  /** The cheers' rainbow and parrots; null before `create()`. */
  #shows: CheerShows | null = null;

  /** The playground's level, clouds and letters so far. */
  #playground = { level: 1, clouds: 0, letters: 0 };
  /** The playground's letters and sounds still to come. */
  readonly #waiting = new Set<Time.TimerEvent>();

  /** Stops listening to the bus. */
  readonly #stopBus: () => void;

  /** `gate` decides when a sound effect may play (`src/audio/soundGate.ts`); by default, once the audio runs. */
  constructor(bus: EventBus, link: SceneLink, gate?: SoundGate) {
    super('Play');
    this.#bus = bus;
    this.#link = link;
    this.#gate = gate ?? null;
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
        // Whoever resumed is playing: the wait for nobody playing starts over.
        if (this.#paused) this.#round?.playerSeen();
        this.#paused = false;
      }),
      bus.on('quit', () => this.#quit()),
      // Tap mode: a tapped key is that letter's key press (SPEC: Input, Tap mode).
      bus.on('keyTapped', ({ key }) => this.#type(key)),
      bus.on('playback', (play) => this.#playback(play)),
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

  /** Loads the sound effects; Phaser runs `create()` once they're in. */
  preload() {
    if (this.#retired) {
      return;
    }
    for (const [cue, { file }] of Object.entries(SOUND_EFFECTS)) {
      // `instances`: the audio elements HTML5 audio (`?sfx=html5`) makes, to play one cue over itself.
      this.load.audio(cue, `${import.meta.env.BASE_URL}${file}`, { instances: 4 });
    }
    loadGarden(this);
    loadParrots(this);
    loadLevelUpShows(this);
  }

  create() {
    if (this.#retired) {
      return;
    }
    // Straight from the window rather than Phaser's keyboard plugin, which
    // holds key events until the next frame: a hit should feel instant.
    const onKeyDown = (event: KeyboardEvent) => this.#onKeyDown(event);
    window.addEventListener('keydown', onKeyDown);
    this.#sky = new Sky(this, () => this.#playLayout().playHeight);
    this.#garden = new Garden(this, () => this.#playLayout().playHeight);
    this.#levelUps = new LevelUpShows(this, () => this.#playLayout().playHeight);
    this.#shows = new CheerShows(this, () => this.#playLayout().playHeight);
    // A game started before the scene was created (the bus keeps a start sent early) gets its garden now.
    if (this.#round !== null) this.#garden.show(this.#round.progress.level, { grow: false });
    const onResize = () => {
      this.#sky?.layout();
      this.#garden?.layout();
      this.#layout();
    };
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

  update(time: number, deltaMs: number) {
    // The sun shines and the rain keeps falling behind the pause and game over screens.
    this.#sky?.update(time);
    this.#garden?.update(time);
    const round = this.#round;
    if (round === null || round.over || this.#paused || this.#clockHeld || this.#retired || this.#setup?.playground === true) {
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
    const { letterWidth } = this.#playLayout();
    while (this.#accumulator >= CLOCK.stepSeconds && !round.over && !this.#paused) {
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
      weather: () => this.#round?.weather ?? SUNNY,
      garden: () => this.#garden?.plants() ?? [],
      butterflies: () => this.#garden?.butterflies() ?? [],
      levelUpShow: () => this.#levelUps?.showing ?? null,
      cheerShow: () => (this.#garden?.dancing === true ? 'dance' : (this.#shows?.showing ?? null)),
      sun: () => this.#sky?.sunMove ?? null,
      coqui: () => this.#garden?.coqui.look ?? null,
      coquiAt: () => this.#garden?.coqui.at ?? null,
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
        const events = round.spawn(letter, this.#playLayout().letterWidth, x);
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
    this.#endPlayback(setup.startLevel);
    this.#clearTexts();
    this.#sky?.reset();
    this.#setup = setup;
    this.#round = new Round(createRandom(setup.seed), setup.mode, setup.letters, rewardsRandom(setup.seed), {
      startLevel: setup.startLevel,
      hintFades: setup.hintFades,
    });
    this.#garden?.reset();
    this.#garden?.show(setup.startLevel, { grow: false });
    this.#levelUps?.reset();
    this.#shows?.reset();
    this.#paused = false;
    this.#accumulator = 0;
  }

  #onKeyDown(event: KeyboardEvent) {
    const command = normalizeKey(event);
    if (command.kind !== 'letter') return;
    if (this.#type(command.letter)) event.preventDefault();
  }

  /**
   * A letter's key, pressed or tapped: a hit, a wrong key, or key mashing; nothing
   * during a calm down. False when no game is taking keys.
   */
  #type(letter: Letter): boolean {
    const round = this.#round;
    // Before `create()` (a tap can't come then, but the bus is heard) there's nothing to draw with.
    if (round === null || round.over || this.#paused || this.#retired || this.#cleanUp === null || this.#setup?.playground === true) {
      return false;
    }
    this.#handle(round.type(letter));
    return true;
  }

  /**
   * The playground plays something back (SPEC: Built for AI agents,
   * Playground): it makes the round's events for it and handles them as a
   * game's, so it looks and sounds just as it does in one.
   */
  #playback(play: ScenePlayback) {
    if (this.#round === null || this.#cleanUp === null || this.#setup?.playground !== true) return;
    const now = this.#playground;
    switch (play.kind) {
      case 'hit':
        this.#catchSoon((letter) => [this.#playbackHit(letter, play.fancy)]);
        break;
      case 'cheer':
        this.#catchSoon((letter) => [this.#playbackHit(letter, null), this.#playbackCheer(letter, cheerShow(play.at))]);
        break;
      case 'levelUp':
        this.#catchSoon((letter) => {
          // Past the last plant and back to the first, so each one has a plant to grow.
          now.level = now.level >= PLAYGROUND.mostLevel ? 2 : now.level + 1;
          return [
            this.#playbackHit(letter, null),
            { type: 'levelUp', mode: 'relaxed', level: now.level, show: play.show },
            this.#playbackCheer(letter, null),
          ];
        });
        break;
      case 'sound':
        this.#later(PLAYGROUND.soundAfterMs, () => this.#play(play.cue));
        break;
      case 'miss':
        this.#catchSoon((letter) => [{ type: 'miss', letter, lives: null, level: now.level }]);
        break;
      case 'wrongKey':
        this.#handle([{ type: 'wrongKey', key: 'X' }]);
        break;
      case 'calmDown':
        this.#handle([{ type: 'calmDown' }]);
        this.#later(MASHING.calmDownSeconds * 1000, () => this.#handle([{ type: 'calmOver' }]));
        break;
      case 'grow':
        now.level = now.level >= PLAYGROUND.mostLevel ? 1 : now.level + 1;
        this.#garden?.show(now.level);
        break;
      case 'wilt':
        now.level = Math.max(1, now.level - 1);
        this.#garden?.show(now.level);
        break;
      case 'cloud':
        this.#playbackWeather(Math.min(now.clouds + 1, WEATHER.darkestAtClouds), false);
        break;
      case 'rain':
        this.#playbackWeather(WEATHER.darkestAtClouds, true);
        break;
      case 'sunny':
        this.#playbackWeather(0, false);
        break;
      case 'gameOver':
        this.#handle([{ type: 'gameOver', mode: 'challenge', score: PLAYGROUND.gameOverScore }]);
        break;
      case 'idle':
        this.#handle([{ type: 'idle', lives: null }]);
        break;
    }
  }

  /** Shows a letter, then a moment later catches it (or drops it) with these events. */
  #catchSoon(events: (letter: FallingLetter) => readonly RoundEvent[]) {
    const count = this.#playground.letters++;
    const { letterAcross, letterDown, catchAfterMs } = PLAYGROUND;
    const letter: FallingLetter = {
      // Never a round's: those count up from 0.
      id: -1 - count,
      letter: ALL_LETTERS[count % ALL_LETTERS.length] ?? 'A',
      x: letterAcross[count % letterAcross.length] ?? 0.5,
      y: letterDown,
      speed: 0,
      color: LOOK.letterColors[count % LOOK.letterColors.length] ?? LOOK.letterColors[0],
    };
    this.#handle([{ type: 'spawned', letter }]);
    const { fallHeight, fontSize } = this.#playLayout();
    const text = this.#texts.get(letter.id);
    if (text !== undefined) {
      styleText(text, fontSize);
      text.setPosition(letter.x * this.scale.width, letter.y * fallHeight);
    }
    this.#later(catchAfterMs, () => this.#handle(events(letter)));
  }

  #later(ms: number, run: () => void) {
    const timer = this.time.delayedCall(ms, () => {
      this.#waiting.delete(timer);
      run();
    });
    this.#waiting.add(timer);
  }

  #playbackHit(letter: FallingLetter, fancy: FancyEffect | null): RoundEvent {
    return { type: 'hit', letter, score: this.#playground.letters, points: 1, towardLevel: 0, fancy };
  }

  #playbackCheer(letter: FallingLetter, show: CheerShow | null): RoundEvent {
    const { letters } = this.#playground;
    return { type: 'cheer', phrase: CHEER_PHRASES[letters % CHEER_PHRASES.length] ?? 'great', hits: letters, show, letter };
  }

  #playbackWeather(clouds: number, raining: boolean) {
    this.#playground.clouds = clouds;
    this.#handle([{ type: 'weather', clouds, raining }]);
  }

  #endPlayback(level: number) {
    for (const timer of this.#waiting) timer.remove();
    this.#waiting.clear();
    this.#playground = { level, clouds: 0, letters: this.#playground.letters };
  }

  /** Draws the round's events and passes them on to the bus. */
  #handle(events: readonly RoundEvent[]) {
    // A cheer on a hit that also leveled up has only the level-up's jingle: one celebration, not two.
    let celebrated = false;
    for (const event of events) {
      switch (event.type) {
        case 'spawned':
          this.#addText(event.letter);
          break;
        case 'hit': {
          const fancy = event.fancy !== null && !reducedMotion() ? event.fancy : null;
          if (fancy === null) {
            this.#pop(event.letter, event.points);
          } else {
            this.#fancy(event.letter, fancy, event.points);
          }
          this.#play('pop');
          this.#garden?.coqui.hop(event.letter.x);
          this.#sky?.shine('stretch');
          this.#bus.emit('hit', { letter: event.letter.letter, score: event.score, towardLevel: event.towardLevel });
          if (fancy !== null) this.#bus.emit('fancyHit', { effect: fancy });
          break;
        }
        case 'miss':
          this.#flash(event.letter);
          this.#play('bonk');
          // In Relajado, a miss can drop a level, and a plant with it.
          this.#garden?.show(event.level);
          this.#bus.emit('miss', { letter: event.letter.letter, lives: event.lives, level: event.level });
          break;
        case 'wrongKey':
          this.#play('boop');
          this.#bus.emit('wrongKey', { key: event.key });
          break;
        case 'levelUp':
          this.#play('jingle');
          celebrated = true;
          this.#garden?.show(event.level);
          this.#garden?.coqui.celebrate();
          this.#sky?.shine('celebrate');
          if (!reducedMotion()) {
            this.#levelUps?.play(event.show);
            // These two bring their own music, after the jingle.
            if (event.show === 'choir' || event.show === 'parranda') this.#play(event.show);
          }
          this.#bus.emit('levelUp', { mode: event.mode, level: event.level });
          break;
        case 'cheer':
          this.#burstStars(event.letter);
          // The coquí sings; on a level-up's hit, it's already singing, and the jingle played for both.
          if (!celebrated) {
            this.#garden?.coqui.sing();
            this.#sky?.shine('spin');
            if (event.show === 'dance') this.#garden?.dance();
            else if (event.show !== null) this.#shows?.play(event.show);
            this.#play('coqui');
          }
          celebrated = true;
          this.#bus.emit('cheer', { phrase: event.phrase, hits: event.hits });
          break;
        case 'calmDown':
          this.#play('whoop');
          this.#bus.emit('calmDown');
          break;
        case 'calmOver':
          this.#bus.emit('calmOver');
          break;
        case 'celebrationOver':
          this.#bus.emit('celebrationOver');
          break;
        case 'idle':
          // Nobody is playing: hold the game here until React sends `resume`.
          this.#paused = true;
          this.#accumulator = 0;
          this.#bus.emit('idlePause', { lives: event.lives });
          break;
        case 'gameOver':
          this.#clearTexts({ keepEffects: true });
          this.#play('gameOver');
          this.#bus.emit('gameOver', { mode: event.mode, score: event.score });
          break;
        case 'weather':
          this.#sky?.show(event);
          this.#garden?.weather(event.clouds);
          this.#garden?.coqui.weather(event.clouds);
          this.#bus.emit('weather', { clouds: event.clouds, raining: event.raining });
          break;
        case 'healed':
          this.#bus.emit('healed', { lives: event.lives });
          break;
        case 'targetChanged':
          this.#bus.emit(
            'targetChanged',
            event.letter === null
              ? { letter: null, color: null, lit: false, help: event.help }
              : { letter: event.letter, color: event.color, lit: event.lit, help: event.help },
          );
          break;
      }
    }
  }

  #addText(letter: FallingLetter) {
    const text = this.add
      .text(0, 0, this.#display(letter.letter), { fontFamily: LOOK.fontFamily, fontStyle: 'bold', color: letter.color })
      .setOrigin(0.5);
    this.#texts.set(letter.id, text);
    this.#layout();
  }

  /** Hit: the letter grows and fades, and its points ("+N") in its color float up from where it was. */
  #pop(letter: FallingLetter, points: number) {
    const text = this.#takeText(letter.id);
    if (text === undefined) return;
    const { fallHeight, fontSize } = this.#playLayout();
    text.setPosition(letter.x * this.scale.width, letter.y * fallHeight);
    this.tweens.add({
      targets: text,
      scale: EFFECTS.popScale,
      alpha: 0,
      duration: EFFECTS.popMs,
      ease: 'Quad.easeOut',
      onComplete: () => this.#endEffect(text),
    });
    this.#points(letter.color, text, fontSize, points);
  }

  /**
   * Fancy hit: the letter does `effect` in place of the pop, behind the
   * falling letters and a little see-through, and its points float up as
   * for any hit. Spin and bounce and the balloon stay in the play area.
   */
  #fancy(letter: FallingLetter, effect: FancyEffect, points: number) {
    const text = this.#takeText(letter.id);
    if (text === undefined) return;
    const { width } = this.scale;
    const { fallHeight, fontSize } = this.#playLayout();
    const from: Point = { x: letter.x * width, y: letter.y * fallHeight };
    text.setPosition(from.x, from.y).setDepth(FANCY_DEPTH);
    this.#points(letter.color, from, fontSize, points);
    const half = fontSize / 2;
    const box: Box = { left: half, top: half, right: width - half, bottom: fallHeight };
    switch (effect) {
      case 'spinBounce':
        this.#drive(text, (t) => spinBounce(t, from, box));
        break;
      case 'balloon':
        this.#drive(text, (t) => balloon(t, from, box, fontSize));
        break;
      case 'fireworks':
        this.#fireworks(text, letter.color, from, fontSize);
        break;
      case 'butterfly':
        this.#drive(text, (t) => butterflyLetter(t, from));
        this.#garden?.addButterfly(from, fontSize, letter.color);
        break;
      case 'snack': {
        const coqui = this.#garden?.coqui;
        coqui?.snack(from);
        this.#drive(text, (t) => snackLetter(t, from, coqui?.mouth() ?? from));
        break;
      }
      case 'jelly':
        this.#drive(text, (t) => jelly(t, from));
        break;
    }
  }

  /**
   * Fireworks: the letter swells and is gone as sparks in its color, with the
   * letters' outline, fly out and fall. Like a cheer's stars, the sparks
   * burst from a center moved just enough to keep their ring on screen and
   * clear of the sun and the pause button's corner.
   */
  #fireworks(text: GameObjects.Text, color: string, from: Point, fontSize: number) {
    const { sparks, sparkOfFontSize, reachOfFontSize, dropOfFontSize } = REWARDS.fancy.fireworks;
    this.#drive(text, (t) => fireworksLetter(t, from));
    const radius = Math.max(2, fontSize * sparkOfFontSize);
    const outline = Math.max(1, Math.round(radius * 0.4));
    const reach = fontSize * reachOfFontSize;
    const center = burstCenter(
      from,
      reach + radius + outline,
      this.scale.width,
      this.#playLayout().playHeight,
      this.#keepOut(),
    );
    for (let i = 0; i < sparks; i += 1) {
      const spark = this.add
        .circle(center.x, center.y, radius, hexColor(color))
        .setStrokeStyle(outline, hexColor(LOOK.outline))
        .setDepth(FANCY_DEPTH);
      this.#effects.add(spark);
      this.#drive(spark, (t) => fireworksSpark(t, center, i, sparks, reach, fontSize * dropOfFontSize));
    }
  }

  /**
   * Moves a fancy effect through `pose` over `REWARDS.fancy.ms`, at the fancy
   * effects' see-through, then ends it.
   */
  #drive(effect: GameObjects.Text | GameObjects.Arc, pose: (t: number) => Pose) {
    const apply = (t: number) => {
      const p = pose(t);
      effect
        .setPosition(p.x, p.y)
        .setAngle(p.angle)
        .setScale(p.scaleX, p.scaleY)
        .setAlpha(p.alpha * REWARDS.fancy.alpha);
    };
    apply(0);
    const driver = this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: REWARDS.fancy.ms,
      onUpdate: (tween) => apply(tween.getValue() ?? 1),
      onComplete: () => this.#endEffect(effect),
    });
    this.#drivers.set(effect, driver);
  }

  /** The hit's points ("+N") in the letter's color float up from `at` and fade, as for every hit. */
  #points(color: string, at: Point, fontSize: number, points: number) {
    const plusOne = this.add
      .text(at.x, at.y, pointsText(points), { fontFamily: LOOK.fontFamily, fontStyle: 'bold', color })
      .setOrigin(0.5);
    styleText(plusOne, fontSize * EFFECTS.plusOneSize);
    this.#effects.add(plusOne);
    this.tweens.add({
      targets: plusOne,
      y: at.y - fontSize * EFFECTS.plusOneRise,
      duration: EFFECTS.plusOneMs,
      ease: 'Cubic.easeOut',
    });
    this.tweens.add({
      targets: plusOne,
      alpha: 0,
      delay: EFFECTS.plusOneHoldMs,
      duration: EFFECTS.plusOneMs - EFFECTS.plusOneHoldMs,
      onComplete: () => this.#endEffect(plusOne),
    });
  }

  /**
   * Cheer: stars in the letters' colors and outline burst out from where the
   * letter was caught, spinning, and fade. With reduced motion they fade in
   * and out in a ring around it instead of flying.
   */
  #burstStars(letter: FallingLetter) {
    const { stars } = REWARDS;
    const { width } = this.scale;
    const { playHeight, fallHeight, fontSize } = this.#playLayout();
    const outer = fontSize * stars.sizeOfFontSize;
    const outline = Math.max(2, Math.round(outer * stars.outlineOfSize));
    const still = reducedMotion();
    const reach = fontSize * (still ? stars.stillReachOfFontSize : stars.reachOfFontSize);
    const { x, y } = burstCenter(
      { x: letter.x * width, y: letter.y * fallHeight },
      reach + outer + outline,
      width,
      playHeight,
      this.#keepOut(),
    );
    for (let i = 0; i < stars.count; i += 1) {
      // Evenly round the circle, from the top, each in the next letter color.
      const angle = (i / stars.count) * Math.PI * 2 - Math.PI / 2;
      const color = LOOK.letterColors[i % LOOK.letterColors.length] ?? LOOK.outline;
      const star = this.add
        .star(x, y, 5, outer * stars.innerOfOuter, outer, hexColor(color))
        .setStrokeStyle(outline, hexColor(LOOK.outline))
        .setDepth(STAR_DEPTH);
      this.#effects.add(star);
      const endX = x + Math.cos(angle) * reach;
      const endY = y + Math.sin(angle) * reach;
      if (still) {
        star.setPosition(endX, endY).setAlpha(0);
        this.tweens.chain({
          targets: star,
          tweens: [
            { alpha: 1, duration: stars.stillMs / 3 },
            { alpha: 1, duration: stars.stillMs / 3 },
            { alpha: 0, duration: stars.stillMs / 3 },
          ],
          onComplete: () => this.#endEffect(star),
        });
        continue;
      }
      star.setScale(0.4);
      this.tweens.add({
        targets: star,
        x: endX,
        y: endY,
        scale: 1,
        angle: 360 * stars.spinTurns * (i % 2 === 0 ? 1 : -1),
        duration: stars.flyMs,
        ease: 'Cubic.easeOut',
      });
      this.tweens.add({
        targets: star,
        alpha: 0,
        delay: stars.flyMs - stars.fadeMs,
        duration: stars.fadeMs,
        onComplete: () => this.#endEffect(star),
      });
    }
  }

  /** What a cheer's stars and fireworks' sparks keep clear of, in device pixels: the sun, and the pause button's corner. */
  #keepOut(): KeepOut[] {
    const { inset, size } = REWARDS.stars.cornerButtonCss;
    const cssPixel = this.scale.zoom > 0 ? 1 / this.scale.zoom : 1;
    const half = (size / 2) * cssPixel;
    const corner: KeepOut = {
      x: this.scale.width - inset * cssPixel - half,
      y: inset * cssPixel + half,
      radius: half * Math.SQRT2,
    };
    return this.#sky === null ? [corner] : [this.#sky.sunArea(), corner];
  }

  /** Miss: the letter blinks where it landed, on the grass, then fades. */
  #flash(letter: FallingLetter) {
    const text = this.#takeText(letter.id);
    if (text === undefined) return;
    const { fallHeight } = this.#playLayout();
    text.setPosition(letter.x * this.scale.width, fallHeight);
    this.tweens.chain({
      targets: text,
      tweens: [
        {
          alpha: EFFECTS.missBlinkAlpha,
          duration: EFFECTS.missBlinkMs / 2,
          yoyo: true,
          repeat: EFFECTS.missBlinks - 1,
        },
        { alpha: 0, duration: EFFECTS.missFadeMs },
      ],
      onComplete: () => this.#endEffect(text),
    });
  }

  /**
   * Plays a sound effect, unless the setup turned sound off, and logs the cue
   * on the bus. While the audio is still locked (no gesture yet) the cue is
   * logged but not played: a Web Audio sound started then would only wait,
   * and every waiting sound would play at once on the first tap.
   */
  #play(cue: SoundCue) {
    if (this.#setup?.sound !== true) return;
    this.#bus.emit('sound', { cue });
    const { sound } = this;
    const gate =
      this.#gate ?? runningGate(() => (sound instanceof Sound.WebAudioSoundManager ? sound.context : null));
    if (!this.cache.audio.exists(cue) || !gate.canPlay()) return;
    const { volume, delay = 0 }: { readonly volume: number; readonly delay?: number } = SOUND_EFFECTS[cue];
    sound.play(cue, { volume, delay });
    const clip: unknown = this.cache.audio.get(cue);
    gate.played(clip instanceof AudioBuffer ? (delay + clip.duration) * 1000 : 0);
  }

  /** Takes a letter's text out of the game's letters, to become an effect. */
  #takeText(id: number): GameObjects.Text | undefined {
    const text = this.#texts.get(id);
    this.#texts.delete(id);
    if (text !== undefined) this.#effects.add(text);
    return text;
  }

  #endEffect(effect: Effect) {
    this.#effects.delete(effect);
    this.#drivers.get(effect)?.stop();
    this.#drivers.delete(effect);
    this.tweens.killTweensOf(effect);
    effect.destroy();
  }

  /** Ends the round with no game over, as when a parent goes back to Title. */
  #quit() {
    this.#endPlayback(1);
    this.#clearTexts();
    this.#sky?.reset();
    this.#garden?.reset();
    this.#levelUps?.reset();
    this.#shows?.reset();
    this.#round = null;
    this.#paused = false;
    this.#accumulator = 0;
  }

  /** Removes the letters, and the effects too unless `keepEffects` (game over lets the last miss finish flashing). */
  #clearTexts({ keepEffects = false } = {}) {
    for (const text of this.#texts.values()) text.destroy();
    this.#texts.clear();
    if (keepEffects) return;
    for (const text of [...this.#effects]) this.#endEffect(text);
  }

  #display(letter: Letter): string {
    return this.#setup?.letterCase === 'lower' ? letter.toLocaleLowerCase('es') : letter;
  }

  /**
   * The screen's layout now, in device pixels (the canvas is sized at the
   * device's pixel ratio, shown at a zoom of one over it; see `createGame`).
   */
  #playLayout(): PlayLayout {
    const cssPixel = this.scale.zoom > 0 ? 1 / this.scale.zoom : 1;
    return playLayout(this.scale.width, this.scale.height, this.#setup?.keyboard ?? 'hint', cssPixel);
  }

  /** Puts every letter where its fractional position says, at the current size. */
  #layout() {
    const round = this.#round;
    if (round === null) return;
    const { width } = this.scale;
    const { fallHeight, fontSize } = this.#playLayout();
    for (const letter of round.letters) {
      const text = this.#texts.get(letter.id);
      if (text === undefined) continue;
      styleText(text, fontSize);
      text.setPosition(letter.x * width, letter.y * fallHeight);
    }
  }
}

/** Something drawn for an effect only, after its letter left the game. */
type Effect = GameObjects.Text | GameObjects.Star | GameObjects.Arc;

/** A cheer's stars draw over the letters, which are at depth 0. */
const STAR_DEPTH = 10;

/** A fancy hit's letter and sparks draw behind the falling letters, and in front of the sky (`sky.ts`). */
const FANCY_DEPTH = -5;

/** A `#rrggbb` color as the number Phaser's shapes take. */
function hexColor(color: string): number {
  return Number.parseInt(color.slice(1), 16);
}

/** Sizes a text and its outline and shadow, which grow with it. Does nothing if the size is the same. */
function styleText(text: GameObjects.Text, fontSize: number) {
  const size = Math.round(fontSize);
  if (text.style.fontSize === `${size}px`) return;
  const outline = Math.max(2, Math.round(size * LOOK.outlineOfFontSize));
  const shadow = Math.max(1, Math.round(size * LOOK.shadowOfFontSize));
  text.setFontSize(size);
  text.setStroke(LOOK.outline, outline);
  text.setShadow(0, shadow, LOOK.shadowColor, 0, true, true);
  // Room for the outline and the shadow, which Phaser doesn't measure.
  text.setPadding(outline, outline, outline, outline + shadow);
}
