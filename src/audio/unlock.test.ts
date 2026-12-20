import { describe, expect, it, vi } from 'vitest';
import { createAudioUnlock, GESTURE_EVENTS, webAudioUnlocker } from './unlock';

describe('createAudioUnlock', () => {
  it('runs an unlocker on every gesture until it says it is done', () => {
    const target = new EventTarget();
    const unlock = createAudioUnlock(() => target);
    let calls = 0;
    unlock.add(() => {
      calls += 1;
      return calls === 2;
    });
    target.dispatchEvent(new Event('keydown'));
    target.dispatchEvent(new Event('click'));
    target.dispatchEvent(new Event('touchend'));
    expect(calls).toBe(2);
  });

  it.each(GESTURE_EVENTS)('counts %s as a gesture', (name) => {
    const target = new EventTarget();
    const unlocker = vi.fn(() => false);
    createAudioUnlock(() => target).add(unlocker);
    target.dispatchEvent(new Event(name));
    expect(unlocker).toHaveBeenCalledOnce();
  });

  it('listens only while it has unlockers', () => {
    const target = new EventTarget();
    const add = vi.spyOn(target, 'addEventListener');
    const remove = vi.spyOn(target, 'removeEventListener');
    const getTarget = vi.fn(() => target);
    const unlock = createAudioUnlock(getTarget);
    expect(getTarget).not.toHaveBeenCalled();

    const removeFirst = unlock.add(() => false);
    unlock.add(() => true);
    expect(add).toHaveBeenCalledTimes(GESTURE_EVENTS.length);

    target.dispatchEvent(new Event('keydown'));
    expect(remove).not.toHaveBeenCalled();
    removeFirst();
    expect(remove).toHaveBeenCalledTimes(GESTURE_EVENTS.length);
  });

  it('keeps going when an unlocker throws', () => {
    const target = new EventTarget();
    const unlock = createAudioUnlock(() => target);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const after = vi.fn(() => true);
    unlock.add(() => {
      throw new Error('no audio');
    });
    unlock.add(after);
    target.dispatchEvent(new Event('click'));
    expect(after).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('webAudioUnlocker', () => {
  function fakeContext(state: AudioContextState) {
    const source = { buffer: null as unknown, connect: vi.fn(), start: vi.fn() };
    const context = {
      state,
      sampleRate: 44100,
      destination: {},
      resume: vi.fn(() => Promise.resolve()),
      createBuffer: vi.fn(() => ({})),
      createBufferSource: vi.fn(() => source),
    };
    return { context, source, unlocker: webAudioUnlocker(() => context as unknown as AudioContext) };
  }

  it('resumes a suspended context and plays a silent sample', () => {
    const { context, source, unlocker } = fakeContext('suspended');
    expect(unlocker()).toBe(false);
    expect(context.resume).toHaveBeenCalledOnce();
    expect(context.createBuffer).toHaveBeenCalledWith(1, 1, 44100);
    expect(source.start).toHaveBeenCalledOnce();
  });

  it('is done once the context runs', () => {
    const { context, unlocker } = fakeContext('running');
    expect(unlocker()).toBe(true);
    expect(context.resume).not.toHaveBeenCalled();
  });

  it('is done when there is no context', () => {
    expect(webAudioUnlocker(() => null)()).toBe(true);
  });
});
