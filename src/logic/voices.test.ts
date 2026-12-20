import { describe, expect, it } from 'vitest';
import {
  chooseVoice,
  findChosenVoice,
  parseLang,
  pickVoice,
  qualityRank,
  rankVoices,
  regionRank,
  uniqueVoices,
  voiceId,
  type VoiceInfo,
} from './voices';

function voice(name: string, lang: string, extra: Partial<VoiceInfo> = {}): VoiceInfo {
  return { name, lang, localService: true, default: false, ...extra };
}

describe('parseLang', () => {
  it.each([
    ['es-US', 'es', 'US'],
    ['es_MX', 'es', 'MX'],
    ['es-419', 'es', '419'],
    ['ES-es', 'es', 'ES'],
    ['es-Latn-PR', 'es', 'PR'],
    ['es', 'es', null],
    ['en-us', 'en', 'US'],
  ])('reads %s', (lang, language, region) => {
    expect(parseLang(lang)).toEqual({ language, region });
  });
});

describe('regionRank', () => {
  it('orders Spanish: US, then Latin America, then any Spanish, then Spain', () => {
    expect(regionRank('es-US', 'es')).toBe(0);
    expect(regionRank('es-MX', 'es')).toBe(1);
    expect(regionRank('es-419', 'es')).toBe(1);
    expect(regionRank('es-PR', 'es')).toBe(1);
    expect(regionRank('es', 'es')).toBe(2);
    expect(regionRank('es-ES', 'es')).toBe(3);
  });

  it('orders English: US, then any English', () => {
    expect(regionRank('en-US', 'en')).toBe(0);
    expect(regionRank('en-GB', 'en')).toBe(1);
    expect(regionRank('en', 'en')).toBe(1);
  });

  it('rejects other languages', () => {
    expect(regionRank('en-US', 'es')).toBeNull();
    expect(regionRank('es-US', 'en')).toBeNull();
    expect(regionRank('pt-BR', 'es')).toBeNull();
  });
});

describe('qualityRank', () => {
  it('puts enhanced voices first and joke voices last', () => {
    expect(qualityRank('Paulina (Enhanced)')).toBe(0);
    expect(qualityRank('Microsoft Aria Online (Natural) - English (United States)')).toBe(0);
    expect(qualityRank('Paulina')).toBe(1);
    expect(qualityRank('Eddy (Spanish (Mexico))')).toBe(2);
    expect(qualityRank('Bubbles')).toBe(3);
    expect(qualityRank('Bad News')).toBe(3);
  });

  it('matches names whole, not as a prefix of another name', () => {
    expect(qualityRank('Fredrik')).toBe(1);
    expect(qualityRank('Albertina')).toBe(1);
  });
});

describe('pickVoice', () => {
  it('returns null with no voice for the language', () => {
    expect(pickVoice([], 'es')).toBeNull();
    expect(pickVoice([voice('Samantha', 'en-US')], 'es')).toBeNull();
  });

  it('prefers es-US, then es-MX or es-419, then any Spanish, then es-ES', () => {
    const spain = voice('Mónica', 'es-ES');
    const plain = voice('Plain', 'es');
    const mexico = voice('Paulina', 'es-MX');
    const us = voice('Google español de Estados Unidos', 'es-US', { localService: false });
    expect(pickVoice([spain, plain, mexico, us], 'es')).toBe(us);
    expect(pickVoice([spain, plain, mexico], 'es')).toBe(mexico);
    expect(pickVoice([spain, plain], 'es')).toBe(plain);
    expect(pickVoice([spain], 'es')).toBe(spain);
  });

  it('counts es-419 the same as es-MX', () => {
    const latam = voice('Latam', 'es-419');
    const mexico = voice('Paulina', 'es-MX');
    expect(pickVoice([latam, mexico], 'es')).toBe(latam);
    expect(pickVoice([mexico, latam], 'es')).toBe(mexico);
  });

  it('prefers en-US, then any English', () => {
    const uk = voice('Daniel', 'en-GB');
    const us = voice('Samantha', 'en-US');
    expect(pickVoice([uk, us], 'en')).toBe(us);
    expect(pickVoice([uk, voice('Paulina', 'es-MX')], 'en')).toBe(uk);
  });

  it('never picks a joke voice while another voice exists, even from a worse region', () => {
    const albert = voice('Albert', 'en-US');
    const daniel = voice('Daniel', 'en-GB');
    expect(pickVoice([albert, daniel], 'en')).toBe(daniel);
    expect(pickVoice([albert], 'en')).toBe(albert);
  });

  it('prefers a natural voice over a robotic one in the same region, but not over a better region', () => {
    const eddy = voice('Eddy (Spanish (Mexico))', 'es-MX');
    const paulina = voice('Paulina', 'es-MX');
    const enhanced = voice('Paulina (Enhanced)', 'es-MX');
    expect(pickVoice([eddy, paulina], 'es')).toBe(paulina);
    expect(pickVoice([eddy, paulina, enhanced], 'es')).toBe(enhanced);
    const spain = voice('Mónica', 'es-ES');
    expect(pickVoice([spain, eddy], 'es')).toBe(eddy);
  });

  it('then prefers a voice on the device, then the default voice, then the first listed', () => {
    const remote = voice('Remote', 'en-US', { localService: false, default: true });
    const local = voice('Local', 'en-US');
    const localDefault = voice('Local default', 'en-US', { default: true });
    expect(pickVoice([remote, local], 'en')).toBe(local);
    expect(pickVoice([remote, local, localDefault], 'en')).toBe(localDefault);
    const other = voice('Other', 'en-US');
    expect(pickVoice([local, other], 'en')).toBe(local);
  });

  it('reads underscore tags as Android writes them', () => {
    const us = voice('Android', 'es_US');
    expect(pickVoice([voice('Mónica', 'es-ES'), us], 'es')).toBe(us);
  });
});

describe('rankVoices', () => {
  it('lists the language’s voices best first, without other languages', () => {
    const googleUs = voice('Google español de Estados Unidos', 'es-US', { localService: false });
    const googleEs = voice('Google español', 'es-ES', { localService: false });
    const paulina = voice('Paulina', 'es-MX');
    const eddy = voice('Eddy (Spanish (Mexico))', 'es-MX');
    const bubbles = voice('Bubbles', 'es-MX');
    const samantha = voice('Samantha', 'en-US');
    expect(rankVoices([bubbles, googleEs, samantha, eddy, paulina, googleUs], 'es')).toEqual([
      googleUs,
      paulina,
      eddy,
      googleEs,
      bubbles,
    ]);
    expect(rankVoices([bubbles, googleEs, samantha], 'en')).toEqual([samantha]);
    expect(rankVoices([], 'es')).toEqual([]);
  });

  it('puts the ranking’s pick first', () => {
    const voices = [voice('Mónica', 'es-ES'), voice('Paulina', 'es-MX'), voice('Jorge', 'es-ES')];
    expect(rankVoices(voices, 'es')[0]).toBe(pickVoice(voices, 'es'));
  });
});

describe('chooseVoice', () => {
  const googleUs = voice('Google español de Estados Unidos', 'es-US', { localService: false });
  const googleEs = voice('Google español', 'es-ES', { localService: false });
  const samantha = voice('Samantha', 'en-US');
  const voices = [googleUs, googleEs, samantha];

  it('uses the chosen voice when the device has it', () => {
    expect(chooseVoice(voices, 'es', 'Google español')).toBe(googleEs);
    expect(findChosenVoice(voices, 'es', 'Google español')).toBe(googleEs);
  });

  it('uses the ranking’s pick for Automático', () => {
    expect(chooseVoice(voices, 'es', null)).toBe(googleUs);
    expect(findChosenVoice(voices, 'es', null)).toBeNull();
  });

  it('falls back to the ranking’s pick when the chosen voice is missing on this device', () => {
    expect(chooseVoice(voices, 'es', 'Paulina')).toBe(googleUs);
    expect(findChosenVoice(voices, 'es', 'Paulina')).toBeNull();
  });

  it('never uses a chosen voice in another language', () => {
    expect(chooseVoice(voices, 'es', 'Samantha')).toBe(googleUs);
    expect(chooseVoice(voices, 'en', 'Google español')).toBe(samantha);
  });

  it('has nothing when the language has no voice', () => {
    expect(chooseVoice([samantha], 'es', 'Google español')).toBeNull();
  });
});

describe('iPad Safari’s voice ids', () => {
  const compact = voice('Paulina', 'es-MX', { voiceURI: 'com.apple.voice.compact.es-MX.Paulina' });
  const enhanced = voice('Paulina', 'es-MX', { voiceURI: 'com.apple.voice.enhanced.es-MX.Paulina' });
  const eddyMx = voice('Eddy', 'es-MX', { voiceURI: 'com.apple.eloquence.es-MX.Eddy' });
  const eddyEs = voice('Eddy', 'es-ES', { voiceURI: 'com.apple.eloquence.es-ES.Eddy' });

  it('names a voice by its id, or by its name without one', () => {
    expect(voiceId(eddyEs)).toBe('com.apple.eloquence.es-ES.Eddy');
    expect(voiceId(voice('Google español', 'es-ES'))).toBe('Google español');
    expect(voiceId(voice('Mónica', 'es-ES', { voiceURI: '' }))).toBe('Mónica');
  });

  it('ranks an enhanced or premium download above a compact one', () => {
    expect(qualityRank('Paulina', enhanced.voiceURI)).toBe(0);
    expect(qualityRank('Paulina', 'com.apple.voice.premium.es-MX.Paulina')).toBe(0);
    expect(qualityRank('Paulina', compact.voiceURI)).toBe(1);
  });

  it('keeps one voice for each name and language, the better download, in the list’s order', () => {
    expect(uniqueVoices([eddyMx, compact, eddyEs, enhanced, compact])).toEqual([eddyMx, eddyEs, enhanced]);
    expect(uniqueVoices([enhanced, compact])).toEqual([enhanced]);
  });

  it('finds the chosen voice by id, telling apart voices with the same name', () => {
    expect(findChosenVoice([eddyMx, eddyEs], 'es', eddyEs.voiceURI ?? null)).toBe(eddyEs);
  });

  it('still finds a choice saved by name', () => {
    expect(findChosenVoice([eddyMx, eddyEs], 'es', 'Eddy')).toBe(eddyMx);
  });
});
