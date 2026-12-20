import { useAppSelector } from '../state/hooks';
import { STRINGS, type Strings } from './strings';

/** The on-screen strings in the language chosen in Setup. */
export function useText(): Strings {
  return STRINGS[useAppSelector((state) => state.settings.language)];
}
