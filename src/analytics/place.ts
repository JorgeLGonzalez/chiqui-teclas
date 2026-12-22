/**
 * The session's region and country, from an IP lookup (SPEC: Analytics,
 * Region). One lookup a page at most: the answer is kept in
 * `sessionStorage`, so the tab's later sessions don't ask again. It never
 * throws and never waits past `waitMs`: a failed, blocked or slow lookup is
 * an empty place, and the row goes without it.
 */
import { NO_PLACE, placeFromLookup, type Place } from '../logic/analytics';

/** Where the answer is kept for the tab. */
export const PLACE_KEY = 'chiqui-teclas:place';

export interface PlaceLookupDeps {
  /** The lookup's URL; empty makes no lookup. */
  readonly url: string;
  readonly waitMs: number;
  /** The tab's `sessionStorage`, or null when there's none. */
  readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  readonly fetch: (url: string, init: { readonly signal: AbortSignal }) => Promise<{ json(): Promise<unknown> }>;
}

/** A function that gives the place: the kept one at once, or a lookup's answer within `waitMs`. */
export function placeLookup(deps: PlaceLookupDeps): () => Place | Promise<Place> {
  let asked: Promise<Place> | null = null;
  return () => {
    const kept = readKept(deps.storage);
    if (kept !== null) return kept;
    if (deps.url === '') return NO_PLACE;
    asked ??= lookUp(deps);
    return asked;
  };
}

async function lookUp(deps: PlaceLookupDeps): Promise<Place> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), deps.waitMs);
  try {
    const response = await deps.fetch(deps.url, { signal: controller.signal });
    const place = placeFromLookup(await response.json());
    try {
      deps.storage?.setItem(PLACE_KEY, JSON.stringify(place));
    } catch {
      // Storage full or blocked: the next session asks again.
    }
    return place;
  } catch {
    // Failed, blocked (an ad blocker), rate limited or too slow.
    return NO_PLACE;
  } finally {
    clearTimeout(timer);
  }
}

function readKept(storage: PlaceLookupDeps['storage']): Place | null {
  try {
    const saved = storage?.getItem(PLACE_KEY);
    if (saved === null || saved === undefined) return null;
    const place = placeFromLookup(JSON.parse(saved));
    return place.country === '' && place.region === '' ? null : place;
  } catch {
    return null;
  }
}
