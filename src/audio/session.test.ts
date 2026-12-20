import { describe, expect, it, vi } from 'vitest';
import { playThroughSilentMode } from './session';

describe('playThroughSilentMode', () => {
  it('sets the session to playback where there is one', () => {
    const nav = { audioSession: { type: 'auto' } };
    expect(playThroughSilentMode(nav)).toBe(true);
    expect(nav.audioSession.type).toBe('playback');
  });

  it('does nothing where the browser has no audio session', () => {
    expect(playThroughSilentMode({})).toBe(false);
  });

  it('warns and goes on if setting the session throws', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const nav = {
      audioSession: {
        get type() {
          return 'auto';
        },
        set type(_value: string) {
          throw new Error('not allowed');
        },
      },
    };
    expect(playThroughSilentMode(nav)).toBe(false);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});
