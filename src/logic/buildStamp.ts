/**
 * The build stamp (SPEC: Screens, Build stamp): which build is running, so a
 * parent can tell whether the iPad has picked up a new version. It's the
 * commit and the time the site was built, in the page's language and the
 * device's time zone, such as "4084091 · 20 dic 2026, 4:47 p. m.".
 */
import type { Language } from './letterNames';

/** The locale each language's dates are written in. */
const LOCALES: Readonly<Record<Language, string>> = { es: 'es-PR', en: 'en-US' };

/**
 * The commit and the build time, joined with a middle dot. A build time that
 * isn't a date leaves just the commit. `timeZone` is for tests; the page uses
 * the device's own.
 */
export function buildStamp(commit: string, builtAt: string, language: Language, timeZone?: string): string {
  const time = new Date(builtAt);
  if (Number.isNaN(time.getTime())) return commit;
  const when = new Intl.DateTimeFormat(LOCALES[language], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  }).format(time);
  return `${commit} · ${when}`;
}
