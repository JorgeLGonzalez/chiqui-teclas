import { buildStamp } from '../logic/buildStamp';
import { useAppSelector } from '../state/hooks';
import { useText } from './useText';

/**
 * Which build is running, small and quiet, on Title and Setup (SPEC: Screens):
 * "Versión 4084091 · 20 dic 2026, 4:47 p. m.". A parent checks it after a
 * deploy to see whether the iPad has picked up the new version.
 */
export function BuildStamp({ className }: { className: string }) {
  const text = useText();
  const language = useAppSelector((state) => state.settings.language);
  return (
    <p className={`build-stamp ${className}`} data-testid="build-stamp">
      {text.version} {buildStamp(__BUILD__, __BUILT_AT__, language)}
    </p>
  );
}
