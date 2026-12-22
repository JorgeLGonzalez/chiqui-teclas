import type { GameObjects, Scene, Tweens } from 'phaser';
import { CELEBRATION, GARDEN } from '../config';
import { gardenLayout } from '../logic/garden';
import { choirAt, duskAt, fireworkAt, kiteAt, marcherAt, type LevelUpShow } from '../logic/levelUpShows';
import { FlowerShower } from './flowerShower';

/**
 * The dusk, the fireworks and the kites are in front of the clouds (-20),
 * behind the garden (-14); the little coquís in front of ours (-9), behind
 * the butterflies (-6) and the letters (0).
 */
const DEPTH = { dusk: -17, sky: -16, coquis: -8 } as const;

const KITE = 'chiringa';
const MARCHERS = ['parrandaMaracas', 'parrandaGuiro', 'parrandaPandereta'] as const;

/** Loads the shows' pictures; call it from the scene's `preload()`. The coquí's own looks come with the garden. */
export function loadLevelUpShows(scene: Scene) {
  scene.load.svg(KITE, `${import.meta.env.BASE_URL}stickers/chiringa.svg`, { scale: CELEBRATION.shows.kites.textureScale });
  for (const key of MARCHERS) {
    scene.load.svg(key, `${import.meta.env.BASE_URL}garden/${key}.svg`, { scale: GARDEN.textureScale });
  }
}

/**
 * The level-up's shows (SPEC: Rewards, Level-up celebration): the flowers,
 * fireworks at dusk, a choir of little coquís, chiringas (kites) and a
 * parranda. How they move is pure logic (`src/logic/levelUpShows.ts`); this
 * draws them, laid out from the screen's size at each frame. Everything is
 * made once, when the scene starts, so a level-up makes nothing in its
 * frame. It runs on real frames and changes nothing in the game, and the
 * scene leaves it out with reduced motion.
 */
export class LevelUpShows {
  readonly #scene: Scene;
  readonly #playHeight: () => number;
  readonly #flowers: FlowerShower;
  readonly #dusk: GameObjects.Graphics;
  readonly #sky: GameObjects.Graphics;
  readonly #choir: readonly GameObjects.Image[];
  readonly #kites: readonly GameObjects.Image[];
  readonly #marchers: readonly GameObjects.Image[];
  #showing: LevelUpShow | null = null;
  #tween: Tweens.Tween | null = null;

  constructor(scene: Scene, playHeight: () => number) {
    const { choir, kites, parranda } = CELEBRATION.shows;
    this.#scene = scene;
    this.#playHeight = playHeight;
    this.#flowers = new FlowerShower(scene);
    this.#dusk = scene.add.graphics().setDepth(DEPTH.dusk);
    this.#sky = scene.add.graphics().setDepth(DEPTH.sky);
    const images = (count: number, key: (i: number) => string, depth: number) =>
      Array.from({ length: count }, (_, i) => scene.add.image(0, 0, key(i)).setDepth(depth).setVisible(false));
    this.#kites = images(kites.count, () => KITE, DEPTH.sky);
    this.#choir = images(choir.count, () => 'coqui', DEPTH.coquis);
    this.#marchers = images(parranda.count, (i) => MARCHERS[i % MARCHERS.length] ?? MARCHERS[0], DEPTH.coquis);
    for (const coqui of [...this.#choir, ...this.#marchers]) coqui.setOrigin(0.5, 1);
  }

  /** The show on now, for the debug hook, or null. */
  get showing(): LevelUpShow | null {
    return this.#showing;
  }

  /** Starts a show, ending the one before it. */
  play(show: LevelUpShow) {
    this.reset();
    this.#showing = show;
    if (show === 'flowers') {
      const { width, height } = this.#scene.scale;
      this.#flowers.play(width, this.#playHeight(), Math.min(width, height));
    }
    this.#tween = this.#scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: show === 'flowers' ? CELEBRATION.ms : CELEBRATION.shows[show].ms,
      onUpdate: (counter) => this.#draw(show, counter.getValue() ?? 1),
      onComplete: () => this.reset(),
    });
  }

  /** Ends it at once, for a new game or the title screen. */
  reset() {
    this.#tween?.remove();
    this.#tween = null;
    this.#showing = null;
    this.#flowers.stop();
    this.#dusk.clear();
    this.#sky.clear();
    for (const image of [...this.#choir, ...this.#kites, ...this.#marchers]) image.setVisible(false);
  }

  #draw(show: LevelUpShow, t: number) {
    const { width, height } = this.#scene.scale;
    const { band, ground } = gardenLayout(width, height, this.#playHeight());
    const coquiHeight = band * GARDEN.coqui.heightOfBand;
    if (show === 'fireworks') this.#drawFireworks(t, width, ground, Math.min(width, height));
    else if (show === 'choir') this.#drawChoir(t, width, ground, coquiHeight);
    else if (show === 'kites') this.#drawKites(t, width, ground, Math.min(width, height));
    else if (show === 'parranda') this.#drawParranda(t, width, ground, coquiHeight * CELEBRATION.shows.parranda.sizeOfCoqui);
  }

  #drawFireworks(t: number, width: number, ground: number, shorterSide: number) {
    const { count, colors, duskColor, sparks, burstOfShorterSide, sparkOfShorterSide } = CELEBRATION.shows.fireworks;
    this.#dusk.clear().fillStyle(hex(duskColor), duskAt(t)).fillRect(0, 0, width, this.#playHeight());
    this.#sky.clear();
    const spark = shorterSide * sparkOfShorterSide;
    for (let i = 0; i < count; i += 1) {
      const firework = fireworkAt(t, i);
      if (firework === null) continue;
      const x = firework.x * width;
      const y = firework.y * ground;
      const color = hex(colors[i % colors.length] ?? '#ffffff');
      const { burst } = firework;
      if (burst === null) {
        this.#sky.fillStyle(hex('#fff3c4'), 1).fillCircle(x, y, spark * 0.8);
        this.#sky.fillStyle(hex('#fff3c4'), 0.5).fillCircle(x, y + spark * 2.2, spark * 0.55);
        continue;
      }
      // Quick at first, then slowing, falling a little and fading.
      const out = 1 - (1 - burst) ** 3;
      const alpha = burst < 0.5 ? 1 : (1 - burst) * 2;
      for (const [ring, share] of [
        [0, 1],
        [1, 0.55],
      ] as const) {
        this.#sky.fillStyle(ring === 0 ? color : hex('#fff3c4'), alpha);
        const reach = shorterSide * burstOfShorterSide * share * out;
        for (let s = 0; s < sparks; s += 1) {
          const angle = ((s + ring / 2) / sparks) * Math.PI * 2;
          // A trail of two smaller sparks behind each.
          for (const [back, size] of [
            [1, 1],
            [0.82, 0.65],
            [0.66, 0.4],
          ] as const) {
            this.#sky.fillCircle(
              x + Math.cos(angle) * reach * back,
              y + Math.sin(angle) * reach * back + burst * burst * shorterSide * 0.04,
              spark * size * (1 - burst * 0.4),
            );
          }
        }
      }
    }
  }

  #drawChoir(t: number, width: number, ground: number, coquiHeight: number) {
    this.#choir.forEach((coqui, i) => {
      const { x, scale, sings } = choirAt(t, i);
      const look = sings ? 'coquiSings' : 'coqui';
      if (coqui.texture.key !== look) coqui.setTexture(look);
      coqui
        .setPosition(x * width, ground)
        .setScale((coquiHeight / coqui.height) * CELEBRATION.shows.choir.sizeOfCoqui * scale)
        .setVisible(scale > 0);
    });
  }

  #drawKites(t: number, width: number, ground: number, shorterSide: number) {
    const { sizeOfShorterSide, stringOfWidth } = CELEBRATION.shows.kites;
    this.#sky.clear().lineStyle(Math.max(1, shorterSide * 0.003), 0xffffff, 0.85);
    this.#kites.forEach((kite, i) => {
      const at = kiteAt(t, i);
      const x = at.x * width;
      const y = at.y * ground;
      this.#sky.lineBetween(x, y, x - width * stringOfWidth, ground);
      kite
        .setPosition(x, y)
        .setAngle(at.tilt)
        .setScale((shorterSide * sizeOfShorterSide) / kite.height)
        .setVisible(true);
    });
  }

  #drawParranda(t: number, width: number, ground: number, coquiHeight: number) {
    const { spacingOfCoqui, hopOfCoqui } = CELEBRATION.shows.parranda;
    // The marchers' pictures are taller (their hats), so they're scaled as the coquí's own is.
    const scale = coquiHeight / this.#scene.textures.getFrame('coqui').height;
    this.#marchers.forEach((marcher, i) => {
      const { x, lift, tilt } = marcherAt(t, i, width, coquiHeight * spacingOfCoqui);
      marcher
        .setPosition(x, ground - lift * coquiHeight * hopOfCoqui)
        .setAngle(tilt)
        .setScale(scale)
        .setVisible(true);
    });
  }
}

function hex(color: string): number {
  return Number.parseInt(color.slice(1), 16);
}
