import { useId, useState, type ReactNode } from 'react';
import type { Mode } from '../config';
import type { Language } from '../logic/letterNames';
import { nameLetters, type FixedLetterSet } from '../logic/letters';
import type { TapModeSetting } from '../logic/tapMode';
import { useAppDispatch, useAppSelector } from '../state/hooks';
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
  voiceTimingChanged,
  type LetterCase,
  type LetterSetChoice,
  type VoiceTiming,
} from '../state/settingsSlice';
import { LANGUAGE_NAMES, type StringKey } from './strings';
import { useText } from './useText';
import { useVoiceStatus } from './useVoiceStatus';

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
          note={voiceStatus === 'none' ? text.voiceMissing : undefined}
        />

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

        <div className="setting toggles">
          <Toggle checked={settings.keyboardHint} onChange={(on) => dispatch(keyboardHintChanged(on))}>
            {text.keyboardHint}
          </Toggle>
          <Toggle checked={settings.sound} onChange={(on) => dispatch(soundChanged(on))}>
            {text.sound}
          </Toggle>
        </div>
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

/** One setting with a few choices, as a group of radio buttons drawn as pills. */
function Choice<T extends string>({
  legend,
  value,
  options,
  onChange,
  note,
}: {
  legend: string;
  value: T;
  options: readonly ChoiceOption<T>[];
  onChange: (value: T) => void;
  /** A warning under the choices, such as a missing voice. */
  note?: string;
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
    </fieldset>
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
