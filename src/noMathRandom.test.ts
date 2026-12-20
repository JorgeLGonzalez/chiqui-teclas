import { describe, expect, it } from 'vitest';

// Every source file under src/, as text. Vite reads them; nothing is executed.
const sources = import.meta.glob<string>('./**/*.{ts,tsx,js,jsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
});

// Built from parts so this file doesn't match itself.
const forbidden = new RegExp(['Math', 'random'].join(String.raw`\s*(?:\.|\?\.|\[\s*['"\x60])\s*`));

describe('randomness', () => {
  it('scans the source files', () => {
    expect(Object.keys(sources)).toContain('./logic/random.ts');
  });

  it('never uses the unseeded Math random function under src/', () => {
    // All randomness goes through the seeded generator in src/logic/random.ts.
    const offenders = Object.entries(sources)
      .filter(([, text]) => forbidden.test(text))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });
});
