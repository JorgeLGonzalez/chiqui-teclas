// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createScreenLog, screenLine } from './screenLog';

const line = (entry: object) => `[chiqui] ${JSON.stringify(entry)}`;

describe('screenLine', () => {
  it('shortens the lines that matter for the voice and for freezes', () => {
    expect(screenLine(line({ seq: 1, name: 'hit', payload: { letter: 'A', score: 1 } }), 12.34)).toBe('12.3 hit A');
    expect(
      screenLine(line({ seq: 2, name: 'speak', payload: { text: 'a', language: 'es', voice: 'Paulina', voiceLang: 'es-MX' } }), 1),
    ).toBe('1.0 say "a" Paulina es-MX');
    expect(
      screenLine(line({ seq: 3, name: 'speak', payload: { text: 'a', language: 'es', voice: null, voiceLang: null } }), 1),
    ).toBe('1.0 say "a" no voice');
    expect(screenLine(line({ seq: 4, name: 'utterance', payload: { text: 'a', outcome: 'start', error: null } }), 1)).toBe(
      '1.0   ▶ start "a"',
    );
    expect(screenLine(line({ seq: 5, name: 'utterance', payload: { text: 'a', outcome: 'end', error: null } }), 1)).toBe(
      '1.0   ■ end "a"',
    );
    expect(
      screenLine(line({ seq: 6, name: 'utterance', payload: { text: 'be', outcome: 'error', error: 'noStart' } }), 1),
    ).toBe('1.0   ✗ noStart "be"');
    expect(screenLine(line({ seq: 7, name: 'speechGaveUp', payload: { failures: 3 } }), 1)).toBe(
      '1.0 VOICE GAVE UP after 3 failures',
    );
    expect(screenLine(line({ seq: 8, name: 'voices', payload: { listed: 71, count: 69, voices: [] } }), 1)).toBe(
      '1.0 voices: 71 listed, 69 kept',
    );
    expect(
      screenLine(line({ longFrame: { ms: 640, events: [{ seq: 9, name: 'hit' }, { seq: 10, name: 'speak' }] } }), 2),
    ).toBe('2.0 LONG FRAME 640ms [hit, speak]');
    expect(screenLine(line({ seq: 11, name: 'idlePause' }), 3)).toBe('3.0 idlePause');
    expect(screenLine(line({ seq: 12, name: 'sound', payload: { cue: 'pop' } }), 3)).toBe('3.0 ♪ pop');
    expect(
      screenLine(line({ seq: 14, name: 'utterance', payload: { text: 'equis', outcome: 'end', error: 'noEnd' } }), 3),
    ).toBe('3.0   ■ end "equis" (noEnd)');
    expect(screenLine(line({ seq: 13, name: 'audio', payload: { note: 'wake (suspended, tap)' } }), 3)).toBe(
      '3.0   ♪ wake (suspended, tap)',
    );
  });

  it('leaves out other events and other lines', () => {
    expect(screenLine(line({ seq: 1, name: 'targetChanged', payload: { char: 'a' } }), 1)).toBeNull();
    expect(screenLine('Chiqui Teclas: debug hook on', 1)).toBeNull();
    expect(screenLine('[chiqui] not json', 1)).toBeNull();
  });
});

describe('createScreenLog', () => {
  it('shows the lines newest first, and lets taps through except on its buttons', () => {
    let now = 1500;
    const log = createScreenLog(document, () => now);
    log.add(line({ seq: 1, name: 'hit', payload: { letter: 'A', score: 1 } }));
    now = 2000;
    log.add(line({ seq: 2, name: 'targetChanged', payload: { char: 'b' } }));
    log.add(line({ seq: 3, name: 'hit', payload: { letter: 'B', score: 2 } }));
    const panel = document.querySelector<HTMLElement>('.debug-screen-log');
    expect(panel?.style.pointerEvents).toBe('none');
    expect(panel?.querySelector('pre')?.textContent).toBe('2.0 hit B\n1.5 hit A');
    const buttons = [...(panel?.querySelectorAll('button') ?? [])];
    expect(buttons.map((b) => b.style.pointerEvents)).toEqual(['auto', 'auto']);
    let heard = 0;
    document.body.addEventListener('click', () => (heard += 1));
    buttons[0]?.click();
    expect(heard).toBe(0);
    expect(panel?.querySelector('pre')?.style.display).toBe('none');
  });

  it('opens every line kept, oldest first, in a box that stays until closed', () => {
    const log = createScreenLog(document, () => 1000);
    log.add(line({ seq: 1, name: 'hit', payload: { letter: 'A', score: 1 } }));
    log.add(line({ seq: 2, name: 'hit', payload: { letter: 'B', score: 2 } }));
    const panels = document.querySelectorAll<HTMLElement>('.debug-screen-log');
    const buttons = [...(panels[panels.length - 1]?.querySelectorAll('button') ?? [])];
    buttons[1]?.click();
    const sheets = document.querySelectorAll<HTMLElement>('.debug-screen-log-copy');
    const sheet = sheets[sheets.length - 1];
    expect(sheet?.style.display).toBe('flex');
    expect(sheet?.querySelector('textarea')?.value).toBe('1.0 hit A\n1.0 hit B');
    sheet?.querySelector('button')?.click();
    expect(sheet?.style.display).toBe('none');
  });
});
