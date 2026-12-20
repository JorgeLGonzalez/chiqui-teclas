import { describe, expect, it } from 'vitest';
import { buildStamp } from './buildStamp';

const BUILT_AT = '2026-12-20T20:47:00.000Z';
const ZONE = 'America/Puerto_Rico';

describe('buildStamp', () => {
  it('gives the commit and the build time in the language and time zone', () => {
    const es = buildStamp('4084091', BUILT_AT, 'es', ZONE);
    const en = buildStamp('4084091', BUILT_AT, 'en', ZONE);
    expect(es).toMatch(/^4084091 · 20 dic\.? 2026,? 4:47/);
    expect(en).toMatch(/^4084091 · Dec 20, 2026,? 4:47\sPM$/);
  });

  it('leaves just the commit when the build time is not a date', () => {
    expect(buildStamp('local', 'soon', 'es', ZONE)).toBe('local');
  });
});
