/**
 * The on-screen debug log (SPEC: Built for AI agents, On-screen log), on
 * with `?debug=1`. An iPad has no console to read without a Mac, so this
 * shows the lines that matter for the voice and for freezes right on the
 * page, over the game, newest first: hits, what the voice was asked to say
 * and what became of it, giving up, voice lists, and long frames with the
 * events in them. "copy log" opens every line kept, oldest first, in a box
 * to select from, and tries to copy them.
 *
 * It never takes a tap from the game: only its two buttons take taps, and
 * they don't pass them on. Debug-only,
 * so its few words are English, like the console's.
 */
import { LOG_PREFIX } from './eventLog';

/** How many lines are kept for Copy, and how many are shown. */
const KEPT = 300;
const SHOWN = 30;

/**
 * The short line the screen shows for one debug-log line, or null for lines
 * it leaves out. `seconds` is the time since the page loaded.
 */
export function screenLine(line: string, seconds: number): string | null {
  if (!line.startsWith(`${LOG_PREFIX} `)) return null;
  let entry: unknown;
  try {
    entry = JSON.parse(line.slice(LOG_PREFIX.length + 1));
  } catch {
    return null;
  }
  if (typeof entry !== 'object' || entry === null) return null;
  const text = describe(entry);
  return text === null ? null : `${seconds.toFixed(1)} ${text}`;
}

function describe(entry: object): string | null {
  if ('longFrame' in entry) {
    const frame = entry.longFrame;
    if (typeof frame !== 'object' || frame === null) return null;
    const ms = 'ms' in frame ? String(frame.ms) : '?';
    const events = 'events' in frame && Array.isArray(frame.events) ? frame.events : [];
    const names = events.map((e: unknown) => (typeof e === 'object' && e !== null && 'name' in e ? String(e.name) : '?'));
    return `LONG FRAME ${ms}ms [${names.join(', ')}]`;
  }
  if (!('name' in entry) || typeof entry.name !== 'string') return null;
  const payload: Record<string, unknown> =
    'payload' in entry && typeof entry.payload === 'object' && entry.payload !== null
      ? (entry.payload as Record<string, unknown>)
      : {};
  const quoted = (key: string) => JSON.stringify(payload[key] ?? '');
  switch (entry.name) {
    case 'hit':
      return `hit ${String(payload.letter)}`;
    case 'sound':
      return `♪ ${String(payload.cue)}`;
    case 'audio':
      return `  ♪ ${String(payload.note)}`;
    case 'speak':
      return `say ${quoted('text')} ${String(payload.voice ?? 'no voice')} ${String(payload.voiceLang ?? '')}`.trimEnd();
    case 'utterance':
      return payload.outcome === 'error'
        ? `  ✗ ${String(payload.error)} ${quoted('text')}`
        : `  ${payload.outcome === 'start' ? '▶ start' : '■ end'} ${quoted('text')}${payload.error ? ` (${String(payload.error)})` : ''}`;
    case 'speechGaveUp':
      return `VOICE GAVE UP after ${String(payload.failures)} failures`;
    case 'voices':
      return `voices: ${String(payload.listed)} listed, ${String(payload.count)} kept`;
    case 'idlePause':
    case 'calmDown':
    case 'gameOver':
      return entry.name;
    default:
      return null;
  }
}

export interface ScreenLog {
  /** Takes one debug-log line; shows it if it is one the screen shows. */
  add(line: string): void;
}

/** Puts the log on `doc`'s page. `now` is milliseconds since the page loaded. */
export function createScreenLog(doc: Document, now: () => number): ScreenLog {
  const lines: string[] = [];
  const panel = doc.createElement('div');
  panel.className = 'debug-screen-log';
  panel.setAttribute('aria-hidden', 'true');
  Object.assign(panel.style, {
    position: 'fixed',
    left: '8px',
    top: '96px',
    zIndex: '1000',
    width: 'min(44vw, 380px)',
    pointerEvents: 'none',
    font: '12px/1.3 ui-monospace, Menlo, monospace',
    color: '#1f3a5f',
  });
  const bar = doc.createElement('div');
  // Keeps the game from taking taps on `element` as play (a tap resumes "¿Sigues ahí?").
  const keepTaps = (element: HTMLElement) => {
    for (const name of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'click']) {
      element.addEventListener(name, (event) => event.stopPropagation());
    }
  };
  const button = (label: string, onClick: () => void) => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.textContent = label;
    Object.assign(b.style, { pointerEvents: 'auto', font: 'inherit', marginRight: '6px', padding: '4px 8px' });
    keepTaps(b);
    b.addEventListener('click', onClick);
    return b;
  };
  const body = doc.createElement('pre');
  Object.assign(body.style, {
    margin: '4px 0 0',
    padding: '4px 6px',
    background: 'rgba(255, 255, 255, 0.85)',
    borderRadius: '6px',
    whiteSpace: 'pre-wrap',
    maxHeight: '45vh',
    overflow: 'hidden',
  });

  // "copy log" opens every line kept in a box over the game, and tries to copy
  // it. A page can't always copy on an iPad, so the box stays open for
  // selecting and copying by hand, until "close".
  const sheet = doc.createElement('div');
  sheet.className = 'debug-screen-log-copy';
  Object.assign(sheet.style, {
    display: 'none',
    position: 'fixed',
    inset: '5vh 5vw',
    zIndex: '1001',
    flexDirection: 'column',
    gap: '6px',
    padding: '8px',
    background: '#ffffff',
    border: '2px solid #1f3a5f',
    borderRadius: '8px',
    pointerEvents: 'auto',
    font: '13px/1.3 ui-monospace, Menlo, monospace',
    color: '#1f3a5f',
  });
  keepTaps(sheet);
  const status = doc.createElement('div');
  const copyBox = doc.createElement('textarea');
  copyBox.readOnly = true;
  Object.assign(copyBox.style, { flex: '1', font: 'inherit', userSelect: 'text', webkitUserSelect: 'text' });
  const close = button('close', () => {
    sheet.style.display = 'none';
    copyBox.blur();
  });
  const sheetBar = doc.createElement('div');
  sheetBar.append(close, status);
  Object.assign(sheetBar.style, { display: 'flex', alignItems: 'center', gap: '6px' });
  sheet.append(sheetBar, copyBox);

  const toggle = button('hide log', () => {
    const hidden = body.style.display === 'none';
    body.style.display = hidden ? '' : 'none';
    toggle.textContent = hidden ? 'hide log' : 'show log';
  });
  const copy = button('copy log', () => {
    const text = lines.join('\n');
    copyBox.value = text;
    sheet.style.display = 'flex';
    status.textContent = 'copying…';
    const done = (copied: boolean) => {
      status.textContent = copied
        ? 'Copied. If not, select all in the box and copy.'
        : 'Select all in the box and copy.';
    };
    // Both inside the tap: the clipboard API first, then the old way.
    copyBox.readOnly = false;
    copyBox.focus();
    copyBox.setSelectionRange(0, text.length);
    let copied: boolean;
    try {
      copied = doc.execCommand('copy');
    } catch {
      copied = false;
    }
    copyBox.readOnly = true;
    copyBox.blur();
    const clipboard = doc.defaultView?.navigator.clipboard;
    if (clipboard === undefined) {
      done(copied);
      return;
    }
    clipboard.writeText(text).then(
      () => done(true),
      () => done(copied),
    );
  });
  bar.append(toggle, copy);
  panel.append(bar, body);
  doc.body.append(panel, sheet);

  return {
    add(line) {
      const shown = screenLine(line, now() / 1000);
      if (shown === null) return;
      lines.push(shown);
      if (lines.length > KEPT) lines.splice(0, lines.length - KEPT);
      body.textContent = lines.slice(-SHOWN).reverse().join('\n');
    },
  };
}
