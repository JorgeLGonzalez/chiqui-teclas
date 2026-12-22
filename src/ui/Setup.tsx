import { useId, useState, type ReactNode } from 'react';
import { GOLD, type Mode } from '../config';
import { speech, type SpeechReport, type VoiceStatus } from '../audio/speech';
import { goldLetters } from '../logic/gold';
import { voiceSample, type Language } from '../logic/letterNames';
import { nameLetters, type FixedLetterSet } from '../logic/letters';
import type { TapModeSetting } from '../logic/tapMode';
import { findChosenVoice, voiceId, type VoiceInfo } from '../logic/voices';
import { startingLevel } from '../logic/difficulty';
import { useAppDispatch, useAppSelector } from '../state/hooks';
import { caughtReset } from '../state/caughtSlice';
import { levelsReset } from '../state/levelsSlice';
import {
  activeLetters,
  fixedLetterSetChosen,
  hasEnyeChanged,
  keyboardHintChanged,
  languageChanged,
  letterCaseChanged,
  modeChanged,
  nameChosen,
  soundChanged,
  tapModeChanged,
  usageStatsChanged,
  voiceChosen,
  voiceTimingChanged,
  type KeyboardHintSetting,
  type LetterCase,
  type LetterSetChoice,
  type VoiceTiming,
} from '../state/settingsSlice';
import { PLAYGROUND_STRINGS, LANGUAGE_NAMES, type StringKey } from './strings';
import type { Strings } from './strings';
import { useText } from './useText';
import { useVoices, useVoiceStatus } from './useVoiceStatus';
import { BuildStamp } from './BuildStamp';

const FIXED_SETS: readonly { readonly value: FixedLetterSet; readonly label: StringKey }[] = [
  { value: 'all', label: 'letterSetAll' },
  { value: 'vowels', label: 'letterSetVowels' },
  { value: 'homeRow', label: 'letterSetHomeRow' },
  { value: 'topRow', label: 'letterSetTopRow' },
  { value: 'bottomRow', label: 'letterSetBottomRow' },
];

/**
 * Setup, for the parent (SPEC: Screens, Setup; Letter sets). Every change goes
 * straight to the `settings` slice, which saves it. "My name" is chosen by
 * typing a name; one that can't make a set changes nothing and says why.
 */
export function Setup({ onDone }: { onDone: () => void }) {
  const text = useText();
  const dispatch = useAppDispatch();
  const settings = useAppSelector((state) => state.settings);
  const levels = useAppSelector((state) => state.levels);
  const caught = useAppSelector((state) => state.caught);
  const [nameDraft, setNameDraft] = useState(settings.name);
  // "My name" was picked, even if the name typed so far can't be used yet.
  const [wantsName, setWantsName] = useState(settings.letterSet === 'name');
  const nameInputId = useId();
  const voiceStatus = useVoiceStatus(settings.language);

  const draftLetters = nameLetters(nameDraft, settings.hasEnye);
  const nameProblem =
    wantsName && draftLetters.kind === 'rejected'
      ? text[draftLetters.problem === 'empty' ? 'nameEmpty' : 'nameNoLetters']
      : null;
  const shownSet: LetterSetChoice = wantsName ? 'name' : settings.letterSet;
  const inPlay = activeLetters(settings)
    .map((letter) => (settings.letterCase === 'lower' ? letter.toLocaleLowerCase('es') : letter))
    .join(' ');

  const chooseName = (name: string) => {
    setWantsName(true);
    setNameDraft(name);
    dispatch(nameChosen(name));
  };

  return (
    <div className="screen setup-screen">
      <div className="setup-panel">
        <header className="setup-header">
          <h2>{text.setupTitle}</h2>
          <button type="button" className="big-button play-button done-button" onClick={onDone}>
            {text.done}
          </button>
        </header>

        <Choice<Mode>
          legend={text.mode}
          value={settings.mode}
          onChange={(mode) => dispatch(modeChanged(mode))}
          options={[
            { value: 'relaxed', label: text.modeRelaxed, help: text.modeRelaxedHelp },
            { value: 'challenge', label: text.modeChallenge, help: text.modeChallengeHelp },
          ]}
        />

        <LevelsSetting
          text={text}
          relaxed={startingLevel(levels.relaxed)}
          challenge={startingLevel(levels.challenge)}
          onReset={() => dispatch(levelsReset())}
        />

        <GoldSetting
          text={text}
          letters={goldLetters(caught).map((letter) =>
            settings.letterCase === 'lower' ? letter.toLocaleLowerCase('es') : letter,
          )}
          onReset={() => dispatch(caughtReset())}
        />

        <fieldset className="setting">
          <legend>{text.letters}</legend>
          <div className="options">
            {FIXED_SETS.map(({ value, label }) => (
              <Option
                key={value}
                group="letterSet"
                checked={shownSet === value}
                onSelect={() => {
                  setWantsName(false);
                  dispatch(fixedLetterSetChosen(value));
                }}
              >
                {text[label]}
              </Option>
            ))}
            <Option group="letterSet" checked={shownSet === 'name'} onSelect={() => chooseName(nameDraft)}>
              {text.letterSetName}
            </Option>
          </div>
          <div className="name-row">
            <label htmlFor={nameInputId} className="visually-hidden">
              {text.letterSetName}
            </label>
            <input
              id={nameInputId}
              type="text"
              className="name-input"
              value={nameDraft}
              placeholder={text.namePlaceholder}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => chooseName(event.target.value)}
            />
            {nameProblem !== null && (
              <span className="name-problem" role="alert">
                {nameProblem}
              </span>
            )}
          </div>
          <Toggle checked={settings.hasEnye} onChange={(on) => dispatch(hasEnyeChanged(on))}>
            {text.hasEnye}
          </Toggle>
          <p className="letters-in-play">
            {text.lettersInPlay}: <span data-testid="letters-in-play">{inPlay}</span>
          </p>
        </fieldset>

        <Choice<Language>
          legend={text.language}
          value={settings.language}
          onChange={(language) => dispatch(languageChanged(language))}
          options={[
            { value: 'es', label: LANGUAGE_NAMES.es, lang: 'es' },
            { value: 'en', label: LANGUAGE_NAMES.en, lang: 'en' },
          ]}
        />

        <Choice<LetterCase>
          legend={text.letterCase}
          value={settings.letterCase}
          onChange={(letterCase) => dispatch(letterCaseChanged(letterCase))}
          options={[
            { value: 'upper', label: text.letterCaseUpper },
            { value: 'lower', label: text.letterCaseLower },
          ]}
        />

        <Choice<VoiceTiming>
          legend={text.voice}
          value={settings.voiceTiming}
          onChange={(timing) => dispatch(voiceTimingChanged(timing))}
          options={[
            { value: 'off', label: text.voiceOff },
            { value: 'onCatch', label: text.voiceOnCatch },
          ]}
          note={voiceNote(voiceStatus, text)}
        >
          <VoicePicker
            key={settings.language}
            language={settings.language}
            chosen={settings.voice[settings.language]}
          />
        </Choice>

        <Choice<TapModeSetting>
          legend={text.tapMode}
          value={settings.tapMode}
          onChange={(tapMode) => dispatch(tapModeChanged(tapMode))}
          options={[
            { value: 'auto', label: text.tapModeAuto, help: text.tapModeAutoHelp },
            { value: 'on', label: text.tapModeOn, help: text.tapModeOnHelp },
            { value: 'off', label: text.tapModeOff, help: text.tapModeOffHelp },
          ]}
        />

        <Choice<KeyboardHintSetting>
          legend={text.keyboardHint}
          value={settings.keyboardHint}
          onChange={(hint) => dispatch(keyboardHintChanged(hint))}
          options={[
            { value: 'off', label: text.keyboardHintOff, help: text.keyboardHintOffHelp },
            { value: 'on', label: text.keyboardHintOn, help: text.keyboardHintOnHelp },
            { value: 'always', label: text.keyboardHintAlways, help: text.keyboardHintAlwaysHelp },
          ]}
        />

        <div className="setting toggles">
          <Toggle checked={settings.sound} onChange={(on) => dispatch(soundChanged(on))}>
            {text.sound}
          </Toggle>
          <Toggle checked={settings.usageStats} onChange={(on) => dispatch(usageStatsChanged(on))}>
            {text.usageStats}
          </Toggle>
          <p className="setting-help">{text.usageStatsHelp}</p>
        </div>

        <a className="playground-link" href="?playground=1">
          {PLAYGROUND_STRINGS[settings.language].open}
        </a>
        <BuildStamp className="setup-build-stamp" />
      </div>
    </div>
  );
}

interface ChoiceOption<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly help?: string;
  /** The option's own language, when it differs from the page's (a language name). */
  readonly lang?: string;
}

/**
 * Where each mode's next game starts (one level below its best), and a button
 * that starts both over from level 1 (SPEC: Mechanics, Leveling up).
 */
function LevelsSetting({
  text,
  relaxed,
  challenge,
  onReset,
}: {
  text: Strings;
  relaxed: number;
  challenge: number;
  onReset: () => void;
}) {
  return (
    <fieldset className="setting">
      <legend>{text.levels}</legend>
      <p className="levels-start" data-testid="levels-start">
        {text.modeRelaxed} {text.startsAtLevel} {relaxed} · {text.modeChallenge} {text.startsAtLevel} {challenge}
      </p>
      <button
        type="button"
        className="try-voice-button"
        onClick={onReset}
        disabled={relaxed === 1 && challenge === 1}
      >
        {text.levelsReset}
      </button>
    </fieldset>
  );
}

/** A gold key's look, from the config, for the gold letters in Setup. */
const GOLD_STYLE = {
  background: `linear-gradient(${GOLD.fillTop}, ${GOLD.fillBottom})`,
  borderColor: GOLD.border,
  color: GOLD.label,
} as const;

/**
 * The letters whose keys are gold, for the parent to see which she knows and
 * which still need practice, and a button that starts them over (SPEC:
 * Rewards, Gold keys).
 */
function GoldSetting({ text, letters, onReset }: { text: Strings; letters: readonly string[]; onReset: () => void }) {
  return (
    <fieldset className="setting">
      <legend>{text.gold}</legend>
      <p className="gold-help">{text.goldHelp.replace('{catches}', String(GOLD.catches))}</p>
      <p className="gold-letters" data-testid="gold-letters">
        {letters.length === 0
          ? text.goldNone
          : letters.map((letter) => (
              <span key={letter} className="gold-letter" style={GOLD_STYLE}>
                {letter}
              </span>
            ))}
      </p>
      <button type="button" className="try-voice-button" onClick={onReset} disabled={letters.length === 0}>
        {text.goldReset}
      </button>
    </fieldset>
  );
}

/** One setting with a few choices, as a group of radio buttons drawn as pills. */
function Choice<T extends string>({
  legend,
  value,
  options,
  onChange,
  note,
  children,
}: {
  legend: string;
  value: T;
  options: readonly ChoiceOption<T>[];
  onChange: (value: T) => void;
  /** A warning under the choices, such as a missing voice. */
  note?: string;
  /** More controls under the choices, such as the voice picker. */
  children?: ReactNode;
}) {
  const group = useId();
  const help = options.find((option) => option.value === value)?.help;
  return (
    <fieldset className="setting">
      <legend>{legend}</legend>
      <div className="options">
        {options.map((option) => (
          <Option
            key={option.value}
            group={group}
            checked={option.value === value}
            lang={option.lang}
            onSelect={() => onChange(option.value)}
          >
            {option.label}
          </Option>
        ))}
      </div>
      {help !== undefined && <p className="setting-help">{help}</p>}
      {note !== undefined && (
        <p className="setting-note" role="status">
          {note}
        </p>
      )}
      {children}
    </fieldset>
  );
}

/** How a voice is named in the list: its name, and its language tag unless the name already says it, as Chrome's "Eddy (Spanish (Mexico))" does. */
function voiceLabel(voice: VoiceInfo): string {
  return voice.name.includes('(') ? voice.name : `${voice.name} (${voice.lang})`;
}

/** The warning under the voice setting: no voice for the language, or one that kept failing. */
function voiceNote(status: VoiceStatus, text: Strings): string | undefined {
  if (status === 'none') return text.voiceMissing;
  if (status === 'failed') return text.voiceFailed;
  return undefined;
}

/**
 * What "Probar" shows of what became of its sample: speaking, spoke, or
 * didn't, and why; and which voice it asked to speak ("the system voice"
 * when no voice was set, after the voices failed).
 */
function testMessage(report: SpeechReport, text: Strings): string {
  if (report.error === 'noVoice' || report.error === 'noSpeech') return `${text.voiceTestFailed} (${report.error}).`;
  const voice = report.voice ?? text.voiceSystem;
  if (report.outcome === 'start') return `${voice}: ${text.voiceTestStarted}`;
  if (report.outcome === 'end') return `${voice}: ${text.voiceTestEnded}`;
  return `${voice}: ${text.voiceTestFailed} (${report.error ?? '?'}).`;
}

/**
 * The voice for the current language (SPEC: Screens, Setup; Choosing the
 * voice): Automático, the ranking's pick, first, then the device's voices best
 * first. A saved voice this device doesn't have shows as Automático. "Probar"
 * says a few letter names in the selected voice, inside its click, and shows
 * under it whether the voice spoke, so a silent device can be told apart from
 * a failing voice. It is disabled until its test has ended or failed.
 */
function VoicePicker({ language, chosen }: { language: Language; chosen: string | null }) {
  const text = useText();
  const dispatch = useAppDispatch();
  const voices = useVoices(language);
  const selectId = useId();
  const [result, setResult] = useState<{ readonly message: string; readonly failed: boolean } | null>(null);
  const [testing, setTesting] = useState(false);
  if (voices.length === 0) return null;
  const automatic = voices[0];
  const found = findChosenVoice(voices, language, chosen);
  const selected = found === null ? '' : voiceId(found);
  const tryVoice = () => {
    setTesting(true);
    setResult({ message: text.voiceTesting, failed: false });
    speech.test(voiceSample(language), language, (report) => {
      setResult({ message: testMessage(report, text), failed: report.outcome === 'error' });
      if (report.outcome !== 'start') setTesting(false);
    });
  };
  return (
    <>
      <div className="voice-row">
        <label htmlFor={selectId}>{text.voiceChoice}</label>
        <select
          id={selectId}
          className="voice-select"
          value={selected}
          onChange={(event) => {
            const voice = event.target.value === '' ? null : event.target.value;
            dispatch(voiceChosen({ language, voice }));
          }}
        >
          <option value="">
            {automatic === undefined ? text.voiceAuto : `${text.voiceAuto}: ${voiceLabel(automatic)}`}
          </option>
          {voices.map((voice) => (
            <option key={voiceId(voice)} value={voiceId(voice)}>
              {voiceLabel(voice)}
            </option>
          ))}
        </select>
        <button type="button" className="try-voice-button" onClick={tryVoice} disabled={testing}>
          {text.voiceTry}
        </button>
      </div>
      {result !== null && (
        <p className={result.failed ? 'voice-test voice-test-failed' : 'voice-test'} role="status">
          {result.message}
        </p>
      )}
    </>
  );
}

function Option({
  group,
  checked,
  lang,
  onSelect,
  children,
}: {
  group: string;
  checked: boolean;
  lang?: string;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <label className={checked ? 'option selected' : 'option'} lang={lang}>
      <input type="radio" name={group} checked={checked} onChange={onSelect} />
      {children}
    </label>
  );
}

function Toggle({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      {children}
    </label>
  );
}
