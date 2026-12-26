import { useEffect, useState } from 'react';
import {
  Ban,
  BookOpen,
  Flame,
  Gauge,
  Grid2x2,
  Heart,
  Plus,
  Repeat,
  Shield,
  Shuffle,
  Sparkles,
  Timer,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_BONUS_ALPHABET,
  FUSE_LABELS,
  FuseRange,
  GameMode,
  Language,
  LANGUAGE_LABELS,
  MODE_LABELS,
  PromptDifficulty,
  RoomRules,
} from '../shared/types';

const FIRST_ROW = 'ABCDEFGHIJKLMN'.split('');
const SECOND_ROW = 'OPQRSTUVWXYZ'.split('');
const ALL_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

interface RulePreset {
  id: string;
  label: string;
  patch: Partial<RoomRules>;
}

const RULE_PRESETS: RulePreset[] = [
  {
    id: 'classic',
    label: 'Classic',
    patch: {
      gameMode: 'classic',
      fuseRange: 'normal',
      startingLives: 2,
      maxLives: 3,
      minTurnSeconds: 5,
      promptDifficulty: 'easy',
      powerUpsEnabled: true,
      alphabetBonusEnabled: true,
      bannedLetters: [],
    },
  },
  {
    id: 'blitz',
    label: 'Blitz',
    patch: {
      gameMode: 'classic',
      fuseRange: 'fast',
      startingLives: 2,
      maxLives: 2,
      minTurnSeconds: 3,
      promptDifficulty: 'easy',
      powerUpsEnabled: true,
      bannedLetters: [],
    },
  },
  {
    id: 'sudden_death',
    label: 'Sudden Death',
    patch: {
      gameMode: 'sudden_death',
      fuseRange: 'fast',
      startingLives: 1,
      maxLives: 1,
      minTurnSeconds: 4,
      promptDifficulty: 'medium',
      powerUpsEnabled: false,
      alphabetBonusEnabled: false,
    },
  },
  {
    id: 'chaos',
    label: 'Chaos',
    patch: {
      gameMode: 'classic',
      fuseRange: 'chaotic',
      startingLives: 3,
      maxLives: 4,
      minTurnSeconds: 2,
      promptDifficulty: 'hard',
      powerUpsEnabled: true,
      alphabetBonusEnabled: true,
    },
  },
  {
    id: 'teams',
    label: '2v2 Teams',
    patch: {
      gameMode: 'teams',
      fuseRange: 'normal',
      startingLives: 2,
      maxLives: 3,
      minTurnSeconds: 5,
      promptDifficulty: 'easy',
      powerUpsEnabled: true,
      alphabetBonusEnabled: true,
      bannedLetters: [],
    },
  },
];

interface EditRulesPanelProps {
  isHost: boolean;
  canEdit: boolean;
  language: Language;
  rules: RoomRules;
  onClose: () => void;
  onUpdateRules: (payload: {
    language?: Language;
    rules?: Partial<RoomRules>;
  }) => void;
}

function clamp(val: number, min: number, max: number): number {
  if (Number.isNaN(val)) return min;
  return Math.max(min, Math.min(max, Math.round(val)));
}

interface RuleNumberInputProps {
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  ariaLabel: string;
  className: string;
  onCommit: (nextValue: number) => void;
}

function RuleNumberInput({
  value,
  min,
  max,
  disabled,
  ariaLabel,
  className,
  onCommit,
}: RuleNumberInputProps) {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(String(value));
    }
  }, [value, focused]);

  return (
    <input
      type="number"
      min={min}
      max={max}
      disabled={disabled}
      aria-label={ariaLabel}
      value={text}
      onFocus={() => setFocused(true)}
      onChange={(e) => {
        const raw = e.target.value;
        setText(raw);
        if (raw.trim() === '') return;
        const parsed = Number(raw);
        if (!Number.isNaN(parsed)) {
          onCommit(clamp(parsed, min, max));
        }
      }}
      onBlur={() => {
        setFocused(false);
        const parsed = Number(text);
        if (text.trim() === '' || Number.isNaN(parsed)) {
          setText(String(value));
        } else {
          const clamped = clamp(parsed, min, max);
          setText(String(clamped));
          onCommit(clamped);
        }
      }}
      className={className}
    />
  );
}

export function EditRulesPanel({
  isHost,
  canEdit,
  language,
  rules,
  onClose,
  onUpdateRules,
}: EditRulesPanelProps) {
  const editable = isHost && canEdit;
  const [setAllVal, setSetAllVal] = useState(0);
  const [customWordInput, setCustomWordInput] = useState('');
  const [bannedWordInput, setBannedWordInput] = useState('');

  const bonusMap = rules.bonusAlphabet ?? DEFAULT_BONUS_ALPHABET;
  const bannedLetters = rules.bannedLetters ?? [];
  const customWords = rules.customWords ?? [];
  const bannedWords = rules.bannedWords ?? [];
  const isSuddenDeath = rules.gameMode === 'sudden_death';
  const isTeams = rules.gameMode === 'teams';
  const powerUpsEnabled = !isSuddenDeath && (rules.powerUpsEnabled ?? true);

  const toggleBannedLetter = (letter: string) => {
    if (!editable) return;
    const exists = bannedLetters.includes(letter);
    if (exists) {
      updateRule({ bannedLetters: bannedLetters.filter((l) => l !== letter) });
    } else if (bannedLetters.length < 4) {
      updateRule({ bannedLetters: [...bannedLetters, letter].sort() });
    }
  };

  const randomizeBannedLetters = () => {
    if (!editable) return;
    // Prefer common playable letters excluding overly rare letters (Q, X, Z, J)
    const pool = 'ABCDEFGHIKLMNOPRSTUW'.split('');
    const picked: string[] = [];
    while (picked.length < 2 && pool.length > 0) {
      const idx = Math.floor(Math.random() * pool.length);
      picked.push(pool.splice(idx, 1)[0]);
    }
    updateRule({ bannedLetters: picked.sort() });
  };

  const [dictStats, setDictStats] = useState<
    Record<Language, { words: number; prompts: Record<PromptDifficulty, number> }> | undefined
  >();

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((res) => res.json())
      .then(
        (data: {
          dictionaryDetails?: Record<
            Language,
            { words: number; prompts: Record<PromptDifficulty, number> }
          >;
        }) => {
          if (active && data.dictionaryDetails) setDictStats(data.dictionaryDetails);
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const updateRule = (partial: Partial<RoomRules>) => {
    if (!editable) return;
    onUpdateRules({ rules: partial });
  };

  const applyPreset = (preset: RulePreset) => {
    if (!editable) return;
    updateRule(preset.patch);
  };

  const addWordTags = (field: 'customWords' | 'bannedWords', raw: string) => {
    if (!editable) return;
    const current = field === 'customWords' ? customWords : bannedWords;
    const tokens = raw
      .split(/[\s,;]+/)
      .map((w) => w.trim().toLowerCase().replace(/[^a-z\u00C0-\u017F'-]/g, ''))
      .filter((w) => w.length >= 2 && w.length <= 30);
    if (tokens.length === 0) return;
    const merged = Array.from(new Set([...current, ...tokens])).slice(0, 40);
    updateRule({ [field]: merged });
  };

  const removeWordTag = (field: 'customWords' | 'bannedWords', word: string) => {
    if (!editable) return;
    const current = field === 'customWords' ? customWords : bannedWords;
    updateRule({ [field]: current.filter((w) => w !== word) });
  };

  const updateBonusLetter = (letter: string, rawVal: number) => {
    if (!editable) return;
    const nextCount = clamp(rawVal, 0, 3);
    const nextMap: Record<string, number> = {
      ...bonusMap,
      [letter]: nextCount,
    };
    onUpdateRules({
      rules: {
        bonusAlphabet: nextMap,
        alphabetBonusEnabled: ALL_LETTERS.some((ch) => (nextMap[ch] ?? 0) > 0),
      },
    });
  };

  const handleSetAllBonus = (rawVal: number) => {
    const nextCount = clamp(rawVal, 0, 3);
    setSetAllVal(nextCount);
    if (!editable) return;
    const nextMap: Record<string, number> = {};
    for (const ch of ALL_LETTERS) {
      nextMap[ch] = nextCount;
    }
    onUpdateRules({
      rules: {
        bonusAlphabet: nextMap,
        alphabetBonusEnabled: nextCount > 0,
      },
    });
  };

  const renderLetterCell = (letter: string) => {
    const count = bonusMap[letter] ?? 0;
    return (
      <div key={letter} className="flex flex-col items-center gap-1">
        <span className="text-[11px] font-bold text-[#BFB2D1] leading-none">
          {letter}
        </span>
        <RuleNumberInput
          min={0}
          max={3}
          disabled={!editable}
          ariaLabel={`Bonus count for letter ${letter}`}
          value={count}
          onCommit={(nextVal) => updateBonusLetter(letter, nextVal)}
          className="w-11 h-7 px-1 rounded-md voxel-well text-center text-xs font-mono font-bold text-[#F4ECE6] tabular-nums disabled:opacity-55 focus:outline-none focus:border-[#F2B84B]"
        />
      </div>
    );
  };

  return (
    <div className="w-full h-full flex flex-col bg-[#1A132C] overflow-y-auto thin-scrollbar">
      {/* Centered Close Rules Voxel Button */}
      <div className="py-3 flex items-center justify-center shrink-0 bg-[#211837] border-b-2 border-[#3E3061]">
        <button
          type="button"
          onClick={onClose}
          className="voxel-btn min-h-[34px] px-4 py-1 rounded-md bg-[#2E234B] hover:bg-[#3A2C5D] border-2 border-[#4E3F77] text-xs font-bold text-[#F4ECE6] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4BB8B2]"
        >
          Close rules
        </button>
      </div>

      {/* HOW TO PLAY */}
      <section className="bg-[#1F1735] border-b-2 border-[#382C59] px-4 py-3 text-left shrink-0">
        <h2 className="text-xs font-extrabold tracking-wide text-[#F2B84B] uppercase">
          HOW TO PLAY
        </h2>
        <p className="mt-1.5 text-xs text-[#DFD5EB] leading-relaxed">
          Type a word that contains the prompt. Be quick! If the bomb explodes during your turn, you lose a life.
        </p>
        <p className="mt-1 text-xs text-[#DFD5EB] leading-relaxed">
          Use all the bonus letters to earn a life back.
        </p>
      </section>

      {!editable && (
        <div className="bg-[#291E43] border-b-2 border-[#382C59] px-4 py-2 text-xs text-[#F2B84B]">
          {isHost
            ? 'Stop or finish the current match to modify rules.'
            : 'Only the room host can edit the rules.'}
        </div>
      )}

      {/* Quick Mode Presets */}
      <section className="shrink-0">
        <div className="bg-[#2B2046] border-y-2 border-[#3F3163] px-4 py-1.5 flex items-center gap-2 text-xs font-bold text-[#F4ECE6]">
          <Sparkles className="w-3.5 h-3.5 text-[#F2B84B] shrink-0" />
          <span>Quick presets</span>
        </div>
        <div className="bg-[#1B142E] px-4 py-2.5 flex flex-wrap gap-1.5">
          {RULE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              disabled={!editable}
              onClick={() => applyPreset(preset)}
              className="voxel-btn min-h-[32px] px-3 py-1 rounded-md bg-[#2A2044] hover:bg-[#382B59] border-2 border-[#4E3F77] text-xs font-bold text-[#F4ECE6] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </section>

      {/* Game Mode */}
      <section className="shrink-0">
        <div className="bg-[#2B2046] border-y-2 border-[#3F3163] px-4 py-1.5 flex items-center gap-2 text-xs font-bold text-[#F4ECE6]">
          <Flame className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span>Game mode</span>
        </div>
        <div className="bg-[#1B142E] px-4 py-3 space-y-2">
          <div className="grid grid-cols-3 gap-2">
            {(['classic', 'sudden_death', 'teams'] as GameMode[]).map((mode) => {
              const active = (rules.gameMode ?? 'classic') === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  disabled={!editable}
                  onClick={() => updateRule({ gameMode: mode })}
                  className={`voxel-btn min-h-[38px] px-2 py-1.5 rounded-md border-2 text-xs font-bold transition-colors disabled:opacity-55 whitespace-nowrap ${
                    active
                      ? mode === 'sudden_death'
                        ? 'bg-rose-900/75 border-rose-400 text-[#FFE8EC]'
                        : mode === 'teams'
                          ? 'bg-[#3C2F66] border-[#F2B84B] text-[#FFE28A]'
                          : 'bg-[#2D8E8C] border-[#4BB8B2] text-[#F4ECE6]'
                      : 'bg-[#241B3B] border-[#3F3163] text-[#BFB2D1] hover:text-[#F4ECE6]'
                  }`}
                >
                  {MODE_LABELS[mode]}
                </button>
              );
            })}
          </div>
          <p className="text-xs italic text-[#BFB2D1]">
            {isSuddenDeath
              ? '1 life only, no bonus hearts or power-ups, and the fuse speeds up every turn.'
              : isTeams
                ? 'Team A vs Team B sharing an alternating turn order — last team standing wins.'
                : 'Standard rules with customizable lives, power-ups, and bonus alphabet.'}
          </p>
        </div>
      </section>

      {/* Power-up Syllables */}
      <section className="shrink-0">
        <div className="bg-[#2B2046] border-y-2 border-[#3F3163] px-4 py-1.5 flex items-center gap-2 text-xs font-bold text-[#F4ECE6]">
          <Shield className="w-3.5 h-3.5 text-[#4BB8B2] shrink-0" />
          <span>Power-up syllables</span>
        </div>
        <div className="bg-[#1B142E] px-4 py-3 flex items-center justify-between gap-3">
          <p className="text-xs italic text-[#BFB2D1]">
            {isSuddenDeath
              ? 'Disabled in Sudden Death mode.'
              : 'Every 4th turn spawns a Shield, Bonus Heart, or Freeze (+4s) syllable.'}
          </p>
          <button
            type="button"
            disabled={!editable || isSuddenDeath}
            aria-pressed={powerUpsEnabled}
            onClick={() => updateRule({ powerUpsEnabled: !(rules.powerUpsEnabled ?? true) })}
            className={`voxel-btn min-h-[32px] px-3.5 py-1 rounded-md border-2 text-xs font-extrabold transition-colors disabled:opacity-45 shrink-0 ${
              powerUpsEnabled
                ? 'bg-[#2D8E8C] border-[#4BB8B2] text-[#F4ECE6]'
                : 'bg-[#241B3B] border-[#3F3163] text-[#BFB2D1]'
            }`}
          >
            {powerUpsEnabled ? 'ON' : 'OFF'}
          </button>
        </div>
      </section>

      {/* Fuse Speed */}
      <section className="shrink-0">
        <div className="bg-[#2B2046] border-y-2 border-[#3F3163] px-4 py-1.5 flex items-center gap-2 text-xs font-bold text-[#F4ECE6]">
          <Zap className="w-3.5 h-3.5 text-[#F2B84B] shrink-0" />
          <span>Fuse speed</span>
        </div>
        <div className="bg-[#1B142E] px-4 py-3 space-y-2">
          <div className="grid grid-cols-3 gap-2">
            {(['normal', 'fast', 'chaotic'] as FuseRange[]).map((speed) => {
              const active = (rules.fuseRange ?? 'normal') === speed;
              return (
                <button
                  key={speed}
                  type="button"
                  disabled={!editable}
                  onClick={() => updateRule({ fuseRange: speed })}
                  className={`voxel-btn min-h-[36px] px-2.5 py-1.5 rounded-md border-2 text-xs font-bold transition-colors disabled:opacity-55 ${
                    active
                      ? 'bg-[#F2B84B] border-[#FFE28A] text-[#161124]'
                      : 'bg-[#241B3B] border-[#3F3163] text-[#BFB2D1] hover:text-[#F4ECE6]'
                  }`}
                >
                  {FUSE_LABELS[speed]}
                </button>
              );
            })}
          </div>
          <p className="text-xs italic text-[#BFB2D1]">
            {rules.fuseRange === 'chaotic'
              ? 'Wildly unpredictable fuses — short surprises mixed with longer turns.'
              : rules.fuseRange === 'fast'
                ? 'Tighter bomb timers for rapid-fire turns.'
                : 'Balanced fuse duration range.'}
          </p>
        </div>
      </section>

      {/* Dictionary */}
      <section className="shrink-0">
        <div className="bg-[#2B2046] border-y-2 border-[#3F3163] px-4 py-1.5 flex items-center gap-2 text-xs font-bold text-[#F4ECE6]">
          <BookOpen className="w-3.5 h-3.5 text-[#4BB8B2] shrink-0" />
          <span>Dictionary</span>
        </div>
        <div className="bg-[#1B142E] px-4 py-3 space-y-2">
          <select
            aria-label="Dictionary language"
            disabled={!editable}
            value={language}
            onChange={(e) => onUpdateRules({ language: e.target.value as Language })}
            className="w-full min-h-[38px] px-3 py-2 rounded-md voxel-well text-sm text-[#F4ECE6] disabled:opacity-55 focus:outline-none focus:border-[#4BB8B2]"
          >
            {(['en', 'fr', 'es'] as Language[]).map((langCode) => (
              <option key={langCode} value={langCode}>
                {LANGUAGE_LABELS[langCode]}
              </option>
            ))}
          </select>
          {dictStats?.[language] && (
            <p className="text-[11px] font-mono text-[#9C8EB3] tabular-nums">
              {dictStats[language].words.toLocaleString()} words ·{' '}
              {dictStats[language].prompts[rules.promptDifficulty].toLocaleString()}{' '}
              {rules.promptDifficulty} prompts
            </p>
          )}
        </div>
      </section>

      {/* Prompt difficulty */}
      <section className="shrink-0">
        <div className="bg-[#2B2046] border-y-2 border-[#3F3163] px-4 py-1.5 flex items-center gap-2 text-xs font-bold text-[#F4ECE6]">
          <Gauge className="w-3.5 h-3.5 text-[#F2B84B] shrink-0" />
          <span>Prompt difficulty</span>
        </div>
        <div className="bg-[#1B142E] px-4 py-3 space-y-2">
          <p className="text-xs italic text-[#BFB2D1]">
            How common should the syllable prompts be.
          </p>
          <select
            aria-label="Prompt difficulty"
            disabled={!editable}
            value={rules.promptDifficulty}
            onChange={(e) =>
              updateRule({ promptDifficulty: e.target.value as PromptDifficulty })
            }
            className="w-full min-h-[38px] px-3 py-2 rounded-md voxel-well text-sm text-[#F4ECE6] disabled:opacity-55 focus:outline-none focus:border-[#4BB8B2]"
          >
            <option value="easy">Beginner (at least 500 words per prompt)</option>
            <option value="medium">Standard (balanced syllables)</option>
            <option value="hard">Hard (rare syllables)</option>
          </select>
        </div>
      </section>

      {/* Minimum turn duration (seconds) */}
      <section className="shrink-0">
        <div className="bg-[#2B2046] border-y-2 border-[#3F3163] px-4 py-1.5 flex items-center gap-2 text-xs font-bold text-[#F4ECE6]">
          <Timer className="w-3.5 h-3.5 text-[#4BB8B2] shrink-0" />
          <span>Minimum turn duration (seconds)</span>
        </div>
        <div className="bg-[#1B142E] px-4 py-3 space-y-2">
          <p className="text-xs italic text-[#BFB2D1]">
            Bomb lasts at least this long for each player.
          </p>
          <div className="flex items-center gap-3">
            <RuleNumberInput
              min={1}
              max={15}
              disabled={!editable}
              ariaLabel="Minimum turn duration in seconds"
              value={rules.minTurnSeconds}
              onCommit={(nextVal) => updateRule({ minTurnSeconds: nextVal })}
              className="w-14 sm:w-16 h-8 px-2 rounded-md voxel-well text-sm text-[#F4ECE6] font-mono tabular-nums disabled:opacity-55 focus:outline-none focus:border-[#F2B84B]"
            />
            <input
              type="range"
              min={1}
              max={15}
              disabled={!editable}
              aria-label="Minimum turn duration slider"
              value={rules.minTurnSeconds}
              onChange={(e) =>
                updateRule({ minTurnSeconds: clamp(Number(e.target.value), 1, 15) })
              }
              className="flex-1 craft-range"
            />
          </div>
        </div>
      </section>

      {/* Maximum prompt age (turns) */}
      <section className="shrink-0">
        <div className="bg-[#2B2046] border-y-2 border-[#3F3163] px-4 py-1.5 flex items-center gap-2 text-xs font-bold text-[#F4ECE6]">
          <Repeat className="w-3.5 h-3.5 text-[#E8A4B4] shrink-0" />
          <span>Maximum prompt age (turns)</span>
        </div>
        <div className="bg-[#1B142E] px-4 py-3 space-y-2">
          <p className="text-xs italic text-[#BFB2D1]">
            If this many players fail, the prompt changes.
          </p>
          <div className="flex items-center gap-3">
            <RuleNumberInput
              min={1}
              max={10}
              disabled={!editable}
              ariaLabel="Maximum prompt age in turns"
              value={rules.maxPromptAge}
              onCommit={(nextVal) => updateRule({ maxPromptAge: nextVal })}
              className="w-14 sm:w-16 h-8 px-2 rounded-md voxel-well text-sm text-[#F4ECE6] font-mono tabular-nums disabled:opacity-55 focus:outline-none focus:border-[#F2B84B]"
            />
            <input
              type="range"
              min={1}
              max={10}
              disabled={!editable}
              aria-label="Maximum prompt age slider"
              value={rules.maxPromptAge}
              onChange={(e) =>
                updateRule({ maxPromptAge: clamp(Number(e.target.value), 1, 10) })
              }
              className="flex-1 craft-range"
            />
          </div>
        </div>
      </section>

      {/* Lives */}
      <section className="shrink-0">
        <div className="bg-[#2B2046] border-y-2 border-[#3F3163] px-4 py-1.5 flex items-center gap-2 text-xs font-bold text-[#F4ECE6]">
          <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400 shrink-0" />
          <span>Lives</span>
        </div>
        <div className="bg-[#1B142E] px-4 py-3 space-y-2.5">
          {isSuddenDeath && (
            <p className="text-xs font-semibold text-rose-300">
              Locked to 1 life in Sudden Death mode.
            </p>
          )}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <span className="w-16 sm:w-24 text-xs text-[#DFD5EB] shrink-0">Starting:</span>
            <RuleNumberInput
              min={1}
              max={10}
              disabled={!editable || isSuddenDeath}
              ariaLabel="Starting lives"
              value={isSuddenDeath ? 1 : rules.startingLives}
              onCommit={(nextStart) =>
                updateRule({
                  startingLives: nextStart,
                  maxLives: Math.max(rules.maxLives, nextStart),
                })
              }
              className="w-14 sm:w-16 h-8 px-2 rounded-md voxel-well text-sm text-[#F4ECE6] font-mono tabular-nums disabled:opacity-55 focus:outline-none focus:border-[#F2B84B]"
            />
            <input
              type="range"
              min={1}
              max={10}
              disabled={!editable || isSuddenDeath}
              aria-label="Starting lives slider"
              value={isSuddenDeath ? 1 : rules.startingLives}
              onChange={(e) => {
                const nextStart = clamp(Number(e.target.value), 1, 10);
                updateRule({
                  startingLives: nextStart,
                  maxLives: Math.max(rules.maxLives, nextStart),
                });
              }}
              className="flex-1 min-w-0 craft-range disabled:opacity-45"
            />
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <span className="w-16 sm:w-24 text-xs text-[#DFD5EB] shrink-0">Max:</span>
            <RuleNumberInput
              min={rules.startingLives}
              max={10}
              disabled={!editable || isSuddenDeath}
              ariaLabel="Maximum lives"
              value={isSuddenDeath ? 1 : rules.maxLives}
              onCommit={(nextMax) => updateRule({ maxLives: nextMax })}
              className="w-14 sm:w-16 h-8 px-2 rounded-md voxel-well text-sm text-[#F4ECE6] font-mono tabular-nums disabled:opacity-55 focus:outline-none focus:border-[#F2B84B]"
            />
            <input
              type="range"
              min={1}
              max={10}
              disabled={!editable || isSuddenDeath}
              aria-label="Maximum lives slider"
              value={isSuddenDeath ? 1 : rules.maxLives}
              onChange={(e) =>
                updateRule({
                  maxLives: clamp(Number(e.target.value), rules.startingLives, 10),
                })
              }
              className="flex-1 min-w-0 craft-range disabled:opacity-45"
            />
          </div>
        </div>
      </section>

      {/* Maximum players */}
      <section className="shrink-0">
        <div className="bg-[#2B2046] border-y-2 border-[#3F3163] px-4 py-1.5 flex items-center gap-2 text-xs font-bold text-[#F4ECE6]">
          <Users className="w-3.5 h-3.5 text-[#F2B84B] shrink-0" />
          <span>Maximum players</span>
        </div>
        <div className="bg-[#1B142E] px-4 py-3 space-y-2">
          <p className="text-xs italic text-[#BFB2D1]">
            The amount of players that can join the game.
          </p>
          <div className="flex items-center gap-3">
            <RuleNumberInput
              min={2}
              max={16}
              disabled={!editable}
              ariaLabel="Maximum players"
              value={rules.maxPlayers}
              onCommit={(nextVal) => updateRule({ maxPlayers: nextVal })}
              className="w-14 sm:w-16 h-8 px-2 rounded-md voxel-well text-sm text-[#F4ECE6] font-mono tabular-nums disabled:opacity-55 focus:outline-none focus:border-[#F2B84B]"
            />
            <input
              type="range"
              min={2}
              max={16}
              disabled={!editable}
              aria-label="Maximum players slider"
              value={rules.maxPlayers}
              onChange={(e) =>
                updateRule({ maxPlayers: clamp(Number(e.target.value), 2, 16) })
              }
              className="flex-1 craft-range"
            />
          </div>
        </div>
      </section>

      {/* Banned Letters Challenge */}
      <section className="shrink-0">
        <div className="bg-[#2B2046] border-y-2 border-[#3F3163] px-4 py-1.5 flex items-center justify-between gap-2 text-xs font-bold text-[#F4ECE6]">
          <div className="flex items-center gap-2">
            <Ban className="w-3.5 h-3.5 text-[#E8A4B4] shrink-0" />
            <span>Banned letters challenge</span>
          </div>
          <span className="font-mono text-[10px] text-[#BFB2D1] tabular-nums">
            {bannedLetters.length}/4
          </span>
        </div>
        <div className="bg-[#1B142E] px-4 py-3 space-y-2.5">
          <p className="text-xs italic text-[#BFB2D1]">
            Pick up to 4 forbidden letters that cannot appear in any submitted word.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {ALL_LETTERS.map((letter) => {
              const banned = bannedLetters.includes(letter);
              const capped = !banned && bannedLetters.length >= 4;
              return (
                <button
                  key={letter}
                  type="button"
                  disabled={!editable || capped}
                  onClick={() => toggleBannedLetter(letter)}
                  aria-pressed={banned}
                  aria-label={`Ban letter ${letter}`}
                  className={`w-8 h-8 rounded-[4px] border-2 font-mono text-xs font-extrabold transition-colors disabled:opacity-40 ${
                    banned
                      ? 'bg-rose-900/80 border-rose-400 text-[#FFE8EC]'
                      : 'bg-[#241B3B] border-[#3F3163] text-[#DFD5EB] hover:border-[#E8A4B4]'
                  }`}
                >
                  {letter}
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-center gap-2 pt-0.5">
            <button
              type="button"
              disabled={!editable}
              onClick={randomizeBannedLetters}
              className="voxel-btn min-h-[30px] px-3 py-1 rounded-md bg-[#2E234B] hover:bg-[#3A2C5D] border-2 border-[#4E3F77] disabled:opacity-50 text-xs font-semibold text-[#F4ECE6] inline-flex items-center gap-1.5 transition-colors"
            >
              <Shuffle className="w-3 h-3 text-[#F2B84B]" />
              <span>Random 2</span>
            </button>
            <button
              type="button"
              disabled={!editable || bannedLetters.length === 0}
              onClick={() => updateRule({ bannedLetters: [] })}
              className="voxel-btn min-h-[30px] px-3 py-1 rounded-md bg-[#241B3B] hover:bg-[#332752] border-2 border-[#3F3163] disabled:opacity-45 text-xs font-semibold text-[#BFB2D1] hover:text-[#F4ECE6] inline-flex items-center gap-1 transition-colors"
            >
              <X className="w-3 h-3" />
              <span>Clear</span>
            </button>
          </div>
        </div>
      </section>

      {/* House Words & Banned Words */}
      <section className="shrink-0">
        <div className="bg-[#2B2046] border-y-2 border-[#3F3163] px-4 py-1.5 flex items-center justify-between gap-2 text-xs font-bold text-[#F4ECE6]">
          <div className="flex items-center gap-2">
            <BookOpen className="w-3.5 h-3.5 text-[#F2B84B] shrink-0" />
            <span>House words & banned words</span>
          </div>
          <span className="font-mono text-[10px] text-[#BFB2D1] tabular-nums">
            +{customWords.length} / −{bannedWords.length}
          </span>
        </div>
        <div className="bg-[#1B142E] px-4 py-3 space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-[#4BB8B2]">
              <span>Allow extra house words ({customWords.length}/40)</span>
              {customWords.length > 0 && editable && (
                <button
                  type="button"
                  onClick={() => updateRule({ customWords: [] })}
                  className="text-[10px] text-[#BFB2D1] hover:text-[#F4ECE6] underline"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                disabled={!editable || customWords.length >= 40}
                value={customWordInput}
                onChange={(e) => setCustomWordInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    addWordTags('customWords', customWordInput);
                    setCustomWordInput('');
                  }
                }}
                placeholder="Add inside jokes or slang (Enter)..."
                className="flex-1 min-w-0 h-8 px-2.5 rounded-md voxel-well text-xs text-[#F4ECE6] placeholder:text-[#8E7FA3] disabled:opacity-50 focus:outline-none focus:border-[#4BB8B2]"
              />
              <button
                type="button"
                disabled={!editable || !customWordInput.trim() || customWords.length >= 40}
                onClick={() => {
                  addWordTags('customWords', customWordInput);
                  setCustomWordInput('');
                }}
                aria-label="Add house word"
                className="voxel-btn h-8 px-2.5 rounded-md bg-[#2D8E8C] hover:bg-[#38A8A5] disabled:opacity-45 text-[#F4ECE6] inline-flex items-center gap-1 text-xs font-bold shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
            {customWords.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {customWords.map((word) => (
                  <span
                    key={word}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#162D2F] border border-[#4BB8B2]/70 font-mono text-[11px] font-bold text-[#7DE2DC]"
                  >
                    {word}
                    {editable && (
                      <button
                        type="button"
                        onClick={() => removeWordTag('customWords', word)}
                        aria-label={`Remove house word ${word}`}
                        className="hover:text-white"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-1.5 pt-2 border-t border-[#382C59]">
            <div className="flex items-center justify-between text-[11px] font-bold text-[#E8A4B4]">
              <span>Ban specific words ({bannedWords.length}/40)</span>
              {bannedWords.length > 0 && editable && (
                <button
                  type="button"
                  onClick={() => updateRule({ bannedWords: [] })}
                  className="text-[10px] text-[#BFB2D1] hover:text-[#F4ECE6] underline"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                disabled={!editable || bannedWords.length >= 40}
                value={bannedWordInput}
                onChange={(e) => setBannedWordInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    addWordTags('bannedWords', bannedWordInput);
                    setBannedWordInput('');
                  }
                }}
                placeholder="Ban cliché words (Enter)..."
                className="flex-1 min-w-0 h-8 px-2.5 rounded-md voxel-well text-xs text-[#F4ECE6] placeholder:text-[#8E7FA3] disabled:opacity-50 focus:outline-none focus:border-[#E8A4B4]"
              />
              <button
                type="button"
                disabled={!editable || !bannedWordInput.trim() || bannedWords.length >= 40}
                onClick={() => {
                  addWordTags('bannedWords', bannedWordInput);
                  setBannedWordInput('');
                }}
                aria-label="Ban word"
                className="voxel-btn h-8 px-2.5 rounded-md bg-rose-900/80 hover:bg-rose-800 border border-rose-400/70 disabled:opacity-45 text-[#FFE8EC] inline-flex items-center gap-1 text-xs font-bold shrink-0"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Ban</span>
              </button>
            </div>
            {bannedWords.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {bannedWords.map((word) => (
                  <span
                    key={word}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#2D1826] border border-rose-400/70 font-mono text-[11px] font-bold text-rose-200"
                  >
                    {word}
                    {editable && (
                      <button
                        type="button"
                        onClick={() => removeWordTag('bannedWords', word)}
                        aria-label={`Unban word ${word}`}
                        className="hover:text-white"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Bonus Alphabet */}
      <section className="shrink-0">
        <div className="bg-[#2B2046] border-y-2 border-[#3F3163] px-4 py-1.5 flex items-center gap-2 text-xs font-bold text-[#F4ECE6]">
          <Grid2x2 className="w-3.5 h-3.5 text-[#4BB8B2] shrink-0" />
          <span>Bonus Alphabet</span>
        </div>
        <div className="bg-[#1B142E] px-4 py-4 space-y-3">
          {isSuddenDeath && (
            <p className="text-xs font-semibold text-rose-300 text-center">
              Bonus letters are disabled in Sudden Death mode.
            </p>
          )}
          {/* Desktop 14 + 12 layout; clean wrap on narrow viewports */}
          <div className={`hidden md:flex flex-col items-center gap-2.5 ${isSuddenDeath ? 'opacity-45 pointer-events-none' : ''}`}>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              {FIRST_ROW.map(renderLetterCell)}
            </div>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              {SECOND_ROW.map(renderLetterCell)}
            </div>
          </div>

          <div className={`flex md:hidden flex-wrap items-center justify-center gap-2 ${isSuddenDeath ? 'opacity-45 pointer-events-none' : ''}`}>
            {ALL_LETTERS.map(renderLetterCell)}
          </div>

          <div className="pt-1 flex items-center justify-center gap-2.5">
            <button
              type="button"
              disabled={!editable || isSuddenDeath}
              onClick={() => handleSetAllBonus(setAllVal)}
              className="voxel-btn min-h-[30px] px-3 py-1 rounded-md bg-[#2E234B] hover:bg-[#3A2C5D] border-2 border-[#4E3F77] disabled:opacity-55 text-xs font-semibold text-[#F4ECE6] transition-colors whitespace-nowrap"
            >
              Set all to:
            </button>
            <input
              type="number"
              min={0}
              max={3}
              disabled={!editable || isSuddenDeath}
              aria-label="Set all bonus alphabet letters to"
              value={setAllVal}
              onChange={(e) => handleSetAllBonus(Number(e.target.value))}
              className="w-12 h-7 px-1 rounded-md voxel-well text-center text-xs font-mono font-bold text-[#F4ECE6] tabular-nums disabled:opacity-55 focus:outline-none focus:border-[#F2B84B]"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
