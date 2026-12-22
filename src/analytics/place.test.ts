import { afterEach, describe, expect, it, vi } from 'vitest';
import { NO_PLACE } from '../logic/analytics';
import { PLACE_KEY, placeLookup, type PlaceLookupDeps } from './place';

/** A tab's `sessionStorage`. */
function memoryStorage(): Pick<Storage, 'getItem' | 'setItem'> & { readonly items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
  };
}

const answering =
  (answer: unknown): PlaceLookupDeps['fetch'] =>
  () =>
    Promise.resolve({ json: () => Promise.resolve(answer) });

function deps(overrides: Partial<PlaceLookupDeps> = {}): PlaceLookupDeps {
  return {
    url: 'https://ipinfo.io/json',
    waitMs: 3000,
    storage: memoryStorage(),
    fetch: answering({ ip: '203.0.113.7', city: 'Cambridge', region: 'Massachusetts', country: 'US', loc: '42.3,-71.1' }),
    ...overrides,
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('placeLookup', () => {
  it('looks up the region and the country, and keeps only those for the tab', async () => {
    const storage = memoryStorage();
    const place = placeLookup(deps({ storage }));
    await expect(place()).resolves.toEqual({ region: 'Massachusetts', country: 'US' });
    expect(JSON.parse(storage.items.get(PLACE_KEY) ?? 'null')).toEqual({ region: 'Massachusetts', country: 'US' });
  });

  it('asks once: the tab’s later sessions get the kept place at once', async () => {
    const fetch = vi.fn(answering({ region: 'Puerto Rico', country: 'PR' }));
    const storage = memoryStorage();
    const place = placeLookup(deps({ fetch, storage }));
    await place();
    expect(place()).toEqual({ region: 'Puerto Rico', country: 'PR' });
    // A new page in the same tab reads it too.
    expect(placeLookup(deps({ fetch, storage }))()).toEqual({ region: 'Puerto Rico', country: 'PR' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('shares one lookup between sessions that start before it answers', async () => {
    const fetch = vi.fn(answering({ region: 'Puerto Rico', country: 'PR' }));
    const place = placeLookup(deps({ fetch }));
    const first = place();
    const second = place();
    expect(second).toBe(first);
    await first;
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('is empty, without throwing, when the lookup fails or is blocked', async () => {
    const place = placeLookup(deps({ fetch: () => Promise.reject(new TypeError('Failed to fetch')) }));
    await expect(place()).resolves.toEqual(NO_PLACE);
    const broken = placeLookup(deps({ fetch: () => Promise.resolve({ json: () => Promise.reject(new SyntaxError('not JSON')) }) }));
    await expect(broken()).resolves.toEqual(NO_PLACE);
  });

  it('gives up after waitMs', async () => {
    vi.useFakeTimers();
    let aborted = false;
    const slow: PlaceLookupDeps['fetch'] = (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          aborted = true;
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    const answer = placeLookup(deps({ fetch: slow, waitMs: 3000 }))();
    await vi.advanceTimersByTimeAsync(3000);
    await expect(answer).resolves.toEqual(NO_PLACE);
    expect(aborted).toBe(true);
  });

  it('makes no lookup with no URL, and works with no storage', async () => {
    const fetch = vi.fn(answering({ region: 'Puerto Rico', country: 'PR' }));
    expect(placeLookup(deps({ url: '', fetch }))()).toEqual(NO_PLACE);
    expect(fetch).not.toHaveBeenCalled();
    await expect(placeLookup(deps({ storage: null }))()).resolves.toEqual({ region: 'Massachusetts', country: 'US' });
  });

  it('ignores a kept place it can’t read', async () => {
    const storage = memoryStorage();
    storage.setItem(PLACE_KEY, '{not json');
    await expect(placeLookup(deps({ storage }))()).resolves.toEqual({ region: 'Massachusetts', country: 'US' });
  });
});
