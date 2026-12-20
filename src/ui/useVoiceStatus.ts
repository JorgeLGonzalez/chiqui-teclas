import { useSyncExternalStore } from 'react';
import { speech, type VoiceStatus } from '../audio/speech';
import type { Language } from '../logic/letterNames';
import type { VoiceInfo } from '../logic/voices';

/** Whether the device has a voice for `language`, kept current as the voice list loads. */
export function useVoiceStatus(language: Language): VoiceStatus {
  return useSyncExternalStore(speech.subscribe, () => speech.status(language));
}

/** The device's voices for `language`, best first, kept current as the voice list loads. */
export function useVoices(language: Language): readonly VoiceInfo[] {
  return useSyncExternalStore(speech.subscribe, () => speech.voices(language));
}
