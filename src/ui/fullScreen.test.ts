import { describe, expect, it, vi } from 'vitest';
import {
  canGoFullScreen,
  enterFullScreen,
  exitFullScreen,
  isFullScreen,
  type FullScreenDocument,
  type FullScreenNavigator,
} from './fullScreen';

function fakeDocument({ enabled = true, refuse = false } = {}) {
  const page = {} as Element;
  const doc = {
    fullscreenEnabled: enabled,
    fullscreenElement: null as Element | null,
    documentElement: {
      requestFullscreen: vi.fn(() => {
        if (refuse) return Promise.reject(new TypeError('Permissions check failed'));
        doc.fullscreenElement = page;
        return Promise.resolve();
      }),
    },
    exitFullscreen: vi.fn(() => {
      doc.fullscreenElement = null;
      return Promise.resolve();
    }),
  } satisfies FullScreenDocument;
  return doc;
}

function chromium() {
  const calls: string[] = [];
  const nav = {
    keyboard: {
      lock: vi.fn(() => {
        calls.push('lock');
        return Promise.resolve();
      }),
      unlock: vi.fn(() => {
        calls.push('unlock');
      }),
    },
  } satisfies FullScreenNavigator;
  return { nav, calls };
}

describe('kid mode full screen', () => {
  it('needs a browser that allows full screen', () => {
    expect(canGoFullScreen(fakeDocument())).toBe(true);
    expect(canGoFullScreen(fakeDocument({ enabled: false }))).toBe(false);
  });

  it('in Chromium, goes full screen and then locks every key, so Esc reaches the game', async () => {
    const doc = fakeDocument();
    const { nav } = chromium();
    await enterFullScreen(doc, nav);
    expect(isFullScreen(doc)).toBe(true);
    expect(nav.keyboard.lock).toHaveBeenCalledOnce();
    expect(nav.keyboard.lock).toHaveBeenCalledWith();
  });

  it('goes full screen without a lock where the browser has none (Safari, Firefox)', async () => {
    const doc = fakeDocument();
    await enterFullScreen(doc, {});
    expect(isFullScreen(doc)).toBe(true);
  });

  it('locks nothing when full screen is refused', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const doc = fakeDocument({ refuse: true });
    const { nav } = chromium();
    await enterFullScreen(doc, nav);
    expect(isFullScreen(doc)).toBe(false);
    expect(nav.keyboard.lock).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('stays in full screen when only the lock is refused', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const doc = fakeDocument();
    const nav = { keyboard: { lock: () => Promise.reject(new Error('Not allowed')) } };
    await enterFullScreen(doc, nav);
    expect(isFullScreen(doc)).toBe(true);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it('leaving releases the lock, then leaves full screen', async () => {
    const doc = fakeDocument();
    const { nav, calls } = chromium();
    await enterFullScreen(doc, nav);
    await exitFullScreen(doc, nav);
    expect(isFullScreen(doc)).toBe(false);
    expect(calls).toEqual(['lock', 'unlock']);
    expect(doc.exitFullscreen).toHaveBeenCalledOnce();
  });
});
