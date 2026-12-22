/**
 * Starts usage analytics in the browser (SPEC: Analytics): the page, the
 * device, the visitor ID and the beacon for `usage.ts`. Called once from
 * `main.tsx`.
 */
import { ANALYTICS } from '../config';
import type { EventBus } from '../game/bus';
import { browserProfile, guessDevice, isId, timeZoneOrEmpty, uuidFromBytes, type AnalyticsRow } from '../logic/analytics';
import type { RunParams } from '../logic/runParams';
import { browserStorage, STORAGE_KEYS } from '../state/persistence';
import type { AppStore } from '../state/store';
import { isFullScreen } from '../ui/fullScreen';
import { placeLookup } from './place';
import { startUsage } from './usage';

/** How a row is logged with `?debug=1`: `analytics` and the row as JSON. Not `[chiqui]`, which is for bus events. */
export const ANALYTICS_LOG_PREFIX = 'analytics';

function randomId(): string {
  return uuidFromBytes(crypto.getRandomValues(new Uint8Array(16)));
}

/** The visitor ID kept in `localStorage`, made and saved the first time. Without storage, one for this page. */
function keptVisitor(): () => string {
  let visitor: string | null = null;
  return () => {
    if (visitor !== null) return visitor;
    const storage = browserStorage();
    try {
      const saved = storage?.getItem(STORAGE_KEYS.visitor);
      if (isId(saved)) {
        visitor = saved;
        return visitor;
      }
    } catch {
      // Storage blocked: a visitor for this page only.
    }
    visitor = randomId();
    try {
      storage?.setItem(STORAGE_KEYS.visitor, visitor);
    } catch {
      // Quota exceeded or storage blocked.
    }
    return visitor;
  };
}

/** Whether the page fills the screen: the Fullscreen API, or a home-screen web app (the iPad's way). */
function fillsScreen(): boolean {
  return (
    isFullScreen(document) ||
    window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches
  );
}

/** The device's time zone, if the browser says. */
function localTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

/** The tab's `sessionStorage`, or null when it's blocked. */
function tabStorage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function startBrowserUsage(store: AppStore, bus: EventBus, run: Pick<RunParams, 'debug'>): () => void {
  const nav: Navigator & { readonly globalPrivacyControl?: boolean } = navigator;
  return startUsage({
    store,
    bus,
    page: {
      visible: () => document.visibilityState === 'visible',
      fullScreen: fillsScreen,
      listen(type, handler) {
        const target: EventTarget = type === 'visibilitychange' ? document : window;
        target.addEventListener(type, handler);
        return () => target.removeEventListener(type, handler);
      },
    },
    device: guessDevice(nav.userAgent, nav.maxTouchPoints),
    profile: browserProfile(nav.userAgent, nav.maxTouchPoints),
    timeZone: timeZoneOrEmpty(localTimeZone()),
    place: placeLookup({
      url: ANALYTICS.placeUrl,
      waitMs: ANALYTICS.placeWaitMs,
      storage: tabStorage(),
      fetch: (url, init) => fetch(url, { ...init, headers: { Accept: 'application/json' } }),
    }),
    build: __BUILD__,
    conditions: {
      debug: run.debug,
      dev: import.meta.env.DEV,
      webdriver: nav.webdriver === true,
      globalPrivacyControl: nav.globalPrivacyControl === true,
      url: ANALYTICS.url,
    },
    now: () => Date.now(),
    newId: randomId,
    visitor: keptVisitor(),
    send(row: AnalyticsRow) {
      try {
        // A string goes as text/plain, which needs no CORS preflight. Never retried.
        nav.sendBeacon(ANALYTICS.url, JSON.stringify(row));
      } catch {
        // A beacon the browser refuses is dropped; the game never waits on it.
      }
    },
    log(row: AnalyticsRow) {
      console.log(`${ANALYTICS_LOG_PREFIX} ${JSON.stringify(row)}`);
    },
  });
}
