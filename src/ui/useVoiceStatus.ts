import { useSyncExternalStore } from 'react';
import { speech, type VoiceStatus } from '../audio/speech';
import type { Language } from '../logic/letterNames';

/** Whether the device has a voice for `language`, kept current as the voice list loads. */
export function useVoiceStatus(language: Language): VoiceStatus {
  return useSyncExternalStore(speech.subscribe, () => speech.status(language));
}
