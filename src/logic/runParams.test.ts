import { describe, expect, it } from 'vitest';
import { RUN } from '../config';
import { parseRunParams } from './runParams';

describe('parseRunParams', () => {
  it('uses the defaults for an empty query', () => {
    expect(parseRunParams('')).toEqual({
      params: { seed: RUN.defaultSeed, speed: RUN.defaultSpeed, debug: false, playground: false, session: 'playback', sfx: 'webaudio', voice: 'clips' },
      warnings: [],
    });
  });

  it('reads seed, speed and debug, with or without the leading ?', () => {
    const expected = {
      params: { seed: 123, speed: 10, debug: true, playground: false, session: 'playback', sfx: 'webaudio', voice: 'clips' },
      warnings: [],
    };
    expect(parseRunParams('?seed=123&speed=10&debug=1')).toEqual(expected);
    expect(parseRunParams('seed=123&speed=10&debug=true')).toEqual(expected);
  });

  it('opens the playground', () => {
    expect(parseRunParams('?playground=1').params.playground).toBe(true);
    expect(parseRunParams('?playground=0').params.playground).toBe(false);
  });

  it('reads the audio switches', () => {
    expect(parseRunParams('?session=auto&webaudio=0').params).toMatchObject({ session: 'auto', sfx: 'off' });
    expect(parseRunParams('?session=playback&webaudio=false').params).toMatchObject({
      session: 'playback',
      sfx: 'off',
    });
    expect(parseRunParams('?webaudio=1').params.sfx).toBe('webaudio');
    expect(parseRunParams('?voice=tts').params).toMatchObject({ voice: 'tts', sfx: 'idle' });
    expect(parseRunParams('?voice=tts&sfx=webaudio').params).toMatchObject({ voice: 'tts', sfx: 'webaudio' });
    expect(parseRunParams('?voice=loud')).toMatchObject({
      params: { voice: 'clips' },
      warnings: ['?voice=loud is not clips or tts; using clips'],
    });
    expect(parseRunParams('?sfx=webaudio').params.sfx).toBe('webaudio');
    expect(parseRunParams('?sfx=idle').params.sfx).toBe('idle');
    expect(parseRunParams('?sfx=html5').params.sfx).toBe('html5');
    expect(parseRunParams('?sfx=off').params.sfx).toBe('off');
    expect(parseRunParams('?sfx=loud')).toMatchObject({
      params: { sfx: 'webaudio' },
      warnings: ['?sfx=loud is not webaudio, idle, html5, off; using webaudio'],
    });
    expect(parseRunParams('?session=loud')).toMatchObject({
      params: { session: 'playback' },
      warnings: ['?session=loud is not playback or auto; using playback'],
    });
  });

  it('accepts seeds from 0 to the largest 32-bit value', () => {
    expect(parseRunParams('?seed=0').params.seed).toBe(0);
    expect(parseRunParams('?seed=4294967295').params.seed).toBe(4294967295);
  });

  it.each(['', 'abc', '1.5', '-1', '4294967296'])('ignores ?seed=%s with a warning', (text) => {
    const { params, warnings } = parseRunParams(`?seed=${text}`);
    expect(params.seed).toBe(RUN.defaultSeed);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('?seed=');
  });

  it('accepts fractional speeds', () => {
    expect(parseRunParams('?speed=0.5').params.speed).toBe(0.5);
  });

  it.each(['', 'fast', '0', '-2', 'Infinity'])('ignores ?speed=%s with a warning', (text) => {
    const { params, warnings } = parseRunParams(`?speed=${text}`);
    expect(params.speed).toBe(RUN.defaultSpeed);
    expect(warnings).toHaveLength(1);
  });

  it('keeps the speed in range, with a warning', () => {
    expect(parseRunParams('?speed=1000')).toMatchObject({ params: { speed: RUN.fastestSpeed } });
    expect(parseRunParams('?speed=0.001')).toMatchObject({ params: { speed: RUN.slowestSpeed } });
    expect(parseRunParams('?speed=1000').warnings).toHaveLength(1);
  });

  it.each(['0', 'yes', ''])('leaves debug off for ?debug=%s', (text) => {
    expect(parseRunParams(`?debug=${text}`).params.debug).toBe(false);
  });
});
