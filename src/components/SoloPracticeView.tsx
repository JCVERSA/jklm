import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Flame,
  Heart,
  Play,
  RotateCcw,
  Shield,
  Snowflake,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  Language,
  LANGUAGE_LABELS,
  PowerUpType,
  PromptDifficulty,
} from '../shared/types';
import { PixelBombSprite } from './PixelBombSprite';

interface SoloPracticeViewProps {
  initialLanguage: Language;
  onExit: () => void;
}

interface SoloMissedItem {
  prompt: string;
  sampleWords: string[];
}

interface SoloBestStats {
  bestStreak: number;
  bestScore: number;
  longestWord: string;
}

const STORAGE_KEY = 'bombparty_solo_best_v1';

function loadBestStats(): SoloBestStats {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestStreak: 0, bestScore: 0, longestWord: '' };
    const parsed = JSON.parse(raw) as Partial<SoloBestStats>;
    return {
      bestStreak: Number(parsed.bestStreak) || 0,
      bestScore: Number(parsed.bestScore) || 0,
      longestWord: typeof parsed.longestWord === 'string' ? parsed.longestWord : '',
    };
  } catch {
    return { bestStreak: 0, bestScore: 0, longestWord: '' };
  }
}

function saveBestStats(next: SoloBestStats) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

function normalizeClient(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]/g, '');
}

function renderHighlightedInput(text: string, prompt: string) {
  if (!text) return null;
  const upper = text.toUpperCase();
  const target = prompt.toUpperCase();
  const idx = target ? upper.indexOf(target) : -1;
  if (idx === -1) return <span className="text-[#F4ECE6]">{text}</span>;
  return (
    <>
      <span className="text-[#F4ECE6]">{text.slice(0, idx)}</span>
      <span className="text-[#161124] bg-[#4BB8B2] rounded-[3px]">
        {text.slice(idx, idx + target.length)}
      </span>
      <span className="text-[#F4ECE6]">{text.slice(idx + target.length)}</span>
    </>
  );
}

const FUSE_SECONDS = 12;

export function SoloPracticeView({ initialLanguage, onExit }: SoloPracticeViewProps) {
  const [language, setLanguage] = useState<Language>(initialLanguage);
  const [difficulty, setDifficulty] = useState<PromptDifficulty>('easy');
  const [phase, setPhase] = useState<'READY' | 'PLAYING' | 'OVER'>('READY');
  const [muted, setMuted] = useState(() => sfx.isMuted());

  const [prompt, setPrompt] = useState('');
  const [wordCount, setWordCount] = useState(0);
  const [sampleWords, setSampleWords] = useState<string[]>([]);
  const [activePowerUp, setActivePowerUp] = useState<PowerUpType | null>(null);

  const [input, setInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [popText, setPopText] = useState<{ label: string; id: number } | null>(null);
  const [burstId, setBurstId] = useState(0);
  const [shaking, setShaking] = useState(false);

  const [lives, setLives] = useState(3);
  const [hasShield, setHasShield] = useState(false);
  const [streak, setStreak] = useState(0);
  const [score, setScore] = useState(0);
  const [longestWord, setLongestWord] = useState('');
  const [usedWords, setUsedWords] = useState<Set<string>>(() => new Set());
  const [missed, setMissed] = useState<SoloMissedItem[]>([]);
  const [bestStats, setBestStats] = useState<SoloBestStats>(loadBestStats);

  const [timeLeftMs, setTimeLeftMs] = useState(FUSE_SECONDS * 1000);
  const deadlineRef = useRef<number>(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const usedRef = useRef<Set<string>>(new Set());
  const turnCountRef = useRef(0);

  const fetchNextPrompt = useCallback(
    async (lang: Language, diff: PromptDifficulty, prevPrompt?: string) => {
      try {
        const res = await fetch(
          `/api/dictionary/prompt?lang=${lang}&diff=${diff}${prevPrompt ? `&prev=${encodeURIComponent(prevPrompt)}` : ''}`
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          prompt: string;
          wordCount: number;
          sampleWords: string[];
        };
        setPrompt(data.prompt);
        setWordCount(data.wordCount);
        setSampleWords(data.sampleWords);

        turnCountRef.current += 1;
        if (turnCountRef.current > 2 && turnCountRef.current % 4 === 0) {
          const pool: PowerUpType[] = ['shield', 'heart', 'freeze'];
          setActivePowerUp(pool[Math.floor(Math.random() * pool.length)]);
        } else {
          setActivePowerUp(null);
        }

        const speedBonus = Math.min(4500, turnCountRef.current * 250);
        const dur = Math.max(6000, FUSE_SECONDS * 1000 - speedBonus);
        deadlineRef.current = Date.now() + dur;
        setTimeLeftMs(dur);
      } catch {
        setErrorMsg('Could not reach dictionary server.');
      }
    },
    []
  );

  const updateBestIfNeeded = useCallback(
    (nextStreak: number, nextScore: number, nextLongest: string) => {
      setBestStats((prev) => {
        const updated: SoloBestStats = {
          bestStreak: Math.max(prev.bestStreak, nextStreak),
          bestScore: Math.max(prev.bestScore, nextScore),
          longestWord:
            nextLongest.length > prev.longestWord.length ? nextLongest : prev.longestWord,
        };
        if (
          updated.bestStreak !== prev.bestStreak ||
          updated.bestScore !== prev.bestScore ||
          updated.longestWord !== prev.longestWord
        ) {
          saveBestStats(updated);
        }
        return updated;
      });
    },
    []
  );

  const startRun = async () => {
    sfx.unlock();
    sfx.playStartFanfare();
    usedRef.current = new Set();
    turnCountRef.current = 0;
    setUsedWords(new Set());
    setMissed([]);
    setLives(3);
    setHasShield(false);
    setStreak(0);
    setScore(0);
    setLongestWord('');
    setInput('');
    setErrorMsg(null);
    setPopText(null);
    setPhase('PLAYING');
    await fetchNextPrompt(language, difficulty);
    setTimeout(() => inputRef.current?.focus(), 20);
  };

  useEffect(() => {
    if (phase !== 'PLAYING') return;
    let rafId = 0;
    const tick = () => {
      const rem = Math.max(0, deadlineRef.current - Date.now());
      setTimeLeftMs(rem);
      if (rem <= 0 && prompt) {
        if (hasShield) {
          setHasShield(false);
          sfx.playExtraLife();
          setPopText({ label: 'SHIELD SAVED!', id: Date.now() });
          setInput('');
          setErrorMsg(null);
          void fetchNextPrompt(language, difficulty, prompt);
        } else {
          sfx.playExplosion();
          setShaking(true);
          setTimeout(() => setShaking(false), 300);
          setMissed((prev) => [{ prompt, sampleWords }, ...prev].slice(0, 14));
          setStreak(0);
          setLives((l) => {
            const nextLives = l - 1;
            if (nextLives <= 0) {
              setPhase('OVER');
              sfx.playVictory();
            } else {
              void fetchNextPrompt(language, difficulty, prompt);
            }
            return nextLives;
          });
        }
        return;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [phase, prompt, hasShield, language, difficulty, sampleWords, fetchNextPrompt]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phase !== 'PLAYING' || submitting) return;
    const raw = input.trim();
    const norm = normalizeClient(raw);
    if (!norm) return;

    if (!norm.includes(prompt.toLowerCase())) {
      sfx.playWordRejected();
      setErrorMsg(`Must contain "${prompt}"`);
      setShaking(true);
      setTimeout(() => setShaking(false), 240);
      return;
    }
    if (usedRef.current.has(norm)) {
      sfx.playWordRejected();
      setErrorMsg('Already used in this run');
      setShaking(true);
      setTimeout(() => setShaking(false), 240);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/dictionary/check?lang=${language}&q=${encodeURIComponent(norm)}&limit=1`
      );
      const data = (await res.json()) as { exactMatch: boolean };
      if (!data.exactMatch) {
        sfx.playWordRejected();
        setErrorMsg(`"${raw.toUpperCase()}" not in dictionary`);
        setShaking(true);
        setTimeout(() => setShaking(false), 240);
        return;
      }

      const upper = norm.toUpperCase();
      usedRef.current.add(norm);
      setUsedWords(new Set(usedRef.current));
      setInput('');
      setErrorMsg(null);

      const nextStreak = streak + 1;
      const pts = 10 + upper.length * 2 + Math.min(20, nextStreak * 2);
      const nextScore = score + pts;
      const nextLongest = upper.length > longestWord.length ? upper : longestWord;

      setStreak(nextStreak);
      setScore(nextScore);
      setLongestWord(nextLongest);
      updateBestIfNeeded(nextStreak, nextScore, nextLongest);

      let note = `+${pts}`;
      if (activePowerUp === 'shield') {
        setHasShield(true);
        note = 'SHIELD!';
        sfx.playExtraLife();
      } else if (activePowerUp === 'heart') {
        setLives((l) => Math.min(4, l + 1));
        note = '+1 HEART!';
        sfx.playExtraLife();
      } else if (activePowerUp === 'freeze') {
        deadlineRef.current += 4000;
        note = 'FREEZE +4s!';
        sfx.playExtraLife();
      } else {
        sfx.playWordAccepted(nextStreak);
      }

      setPopText({ label: nextStreak >= 3 ? `${nextStreak}x · ${note}` : note, id: Date.now() });
      setBurstId(Date.now());
      await fetchNextPrompt(language, difficulty, prompt);
      inputRef.current?.focus();
    } catch {
      setErrorMsg('Network error checking word.');
    } finally {
      setSubmitting(false);
    }
  };

  const progress = Math.max(0, Math.min(1, timeLeftMs / (FUSE_SECONDS * 1000)));
  const soloUrgency = progress < 0.28 ? 'critical' : progress < 0.55 ? 'warm' : 'calm';

  return (
    <div className="min-h-dvh bg-[#161124] text-[#F4ECE6] flex flex-col">
      {/* Header */}
      <header className="h-12 px-3 sm:px-5 bg-[#211837] border-b-2 border-[#3E3061] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="w-8 h-8 rounded-md hover:bg-[#342856] flex items-center justify-center transition-colors shrink-0"
            aria-label="Back to lobby"
          >
            <ArrowLeft className="w-4 h-4 text-[#DFD5EB]" />
          </button>
          <span className="font-display text-sm sm:text-base font-bold text-[#F4ECE6] truncate">
            Solo Practice
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#181229] border border-[#3E3061] text-[11px] font-mono text-[#F2B84B] tabular-nums">
            <Trophy className="w-3 h-3" />
            Best: {bestStats.bestStreak} streak
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            const next = !muted;
            setMuted(next);
            sfx.setMuted(next);
            if (!next) sfx.unlock();
          }}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="w-8 h-8 rounded-md hover:bg-[#342856] flex items-center justify-center transition-colors"
        >
          {muted ? (
            <VolumeX className="w-4 h-4 text-[#BFB2D1]" />
          ) : (
            <Volume2 className="w-4 h-4 text-[#4BB8B2]" />
          )}
        </button>
      </header>

      {/* Main Arena */}
      <main className="flex-1 flex flex-col items-center justify-center p-4 sm:p-6">
        {phase === 'READY' ? (
          <div className="w-full max-w-md rounded-md voxel-panel border-2 border-[#4E3F77] bg-[#1D1531] p-5 sm:p-6 space-y-5">
            <div className="text-center space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[4px] bg-[#2D224A] border border-[#4E3F77] text-[11px] font-bold uppercase tracking-wider text-[#F2B84B]">
                <Flame className="w-3 h-3" />
                Solo Challenge
              </div>
              <h1 className="font-display text-2xl font-extrabold text-[#F4ECE6]">
                Build your streak
              </h1>
              <p className="text-xs text-[#BFB2D1]">
                No opponents, no lobby wait. Beat your personal best saved locally in this browser.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-md bg-[#181229] border border-[#382C59]">
                <div className="text-[10px] font-bold uppercase text-[#9C8EB3]">Best Streak</div>
                <div className="font-mono text-lg font-extrabold text-[#F2B84B] tabular-nums">
                  {bestStats.bestStreak}
                </div>
              </div>
              <div className="p-2.5 rounded-md bg-[#181229] border border-[#382C59]">
                <div className="text-[10px] font-bold uppercase text-[#9C8EB3]">High Score</div>
                <div className="font-mono text-lg font-extrabold text-[#4BB8B2] tabular-nums">
                  {bestStats.bestScore}
                </div>
              </div>
              <div className="p-2.5 rounded-md bg-[#181229] border border-[#382C59]">
                <div className="text-[10px] font-bold uppercase text-[#9C8EB3]">Longest</div>
                <div className="font-mono text-xs font-extrabold text-[#73D2AC] truncate pt-1">
                  {bestStats.longestWord || '—'}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wide text-[#BFB2D1] mb-1.5">
                  Language
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['en', 'fr', 'es'] as Language[]).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setLanguage(code)}
                      className={`voxel-btn py-2 rounded-md border-2 text-xs font-bold transition-colors ${
                        language === code
                          ? 'bg-[#2D8E8C] border-[#4BB8B2] text-[#F4ECE6]'
                          : 'bg-[#241B3B] border-[#3F3163] text-[#BFB2D1] hover:text-[#F4ECE6]'
                      }`}
                    >
                      {LANGUAGE_LABELS[code]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-bold uppercase tracking-wide text-[#BFB2D1] mb-1.5">
                  Difficulty
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['easy', 'medium', 'hard'] as PromptDifficulty[]).map((diff) => (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => setDifficulty(diff)}
                      className={`voxel-btn py-2 rounded-md border-2 text-xs font-bold capitalize transition-colors ${
                        difficulty === diff
                          ? 'bg-[#F2B84B] border-[#FFE28A] text-[#161124]'
                          : 'bg-[#241B3B] border-[#3F3163] text-[#BFB2D1] hover:text-[#F4ECE6]'
                      }`}
                    >
                      {diff}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={startRun}
              className="w-full voxel-btn min-h-[44px] rounded-md bg-[#F2B84B] hover:bg-[#FFD173] text-[#161124] font-extrabold text-sm inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start Practice</span>
            </button>
          </div>
        ) : phase === 'PLAYING' ? (
          <div className={`w-full max-w-lg flex flex-col items-center gap-6 ${shaking ? 'animate-shake-x' : ''}`}>
            {/* HUD Strip */}
            <div className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-[#211837] border-2 border-[#3E3061]">
              <div className="flex items-center gap-1.5">
                {Array.from({ length: Math.max(3, lives) }).map((_, i) => (
                  <Heart
                    key={i}
                    className={`w-4 h-4 ${
                      i < lives ? 'text-rose-400 fill-rose-500' : 'text-[#BFB2D1]/25'
                    }`}
                  />
                ))}
                {hasShield && (
                  <span className="ml-1 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[4px] bg-[#123A3D] border border-[#4BB8B2] text-[10px] font-bold text-[#4BB8B2]">
                    <Shield className="w-3 h-3" />
                    SHIELD
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3 font-mono text-xs font-bold tabular-nums">
                <span className="text-[#F2B84B] inline-flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5" />
                  {streak}x
                </span>
                <span className="text-[#4BB8B2]">{score} pts</span>
              </div>
            </div>

            {/* Animated Dusk Voxel Pixel Bomb with Segmented Fuse Ring */}
            <div
              className={`relative flex items-center justify-center w-[184px] h-[206px] select-none ${
                soloUrgency === 'critical' ? 'animate-bomb-pulse' : ''
              }`}
            >
              {burstId > 0 && (
                <div
                  key={`burst-${burstId}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center z-30"
                >
                  {[
                    [-48, -32, '#4BB8B2'],
                    [46, -28, '#F2B84B'],
                    [-42, 34, '#FFE28A'],
                    [44, 30, '#73D2AC'],
                    [0, -56, '#E8A4B4'],
                    [0, 56, '#4BB8B2'],
                  ].map(([dx, dy, color], idx) => (
                    <span
                      key={idx}
                      style={{
                        backgroundColor: String(color),
                        ['--tx' as string]: `${dx}px`,
                        ['--ty' as string]: `${dy}px`,
                      }}
                      className="absolute w-2.5 h-2.5 rounded-[2px] animate-pixel-burst"
                    />
                  ))}
                </div>
              )}

              <PixelBombSprite
                mode="active"
                urgency={soloUrgency}
                isMyTurn
                progress={progress}
                showRing
              />

              <div className="pointer-events-none absolute left-1/2 top-[54%] -translate-x-1/2 -translate-y-1/2 flex flex-col items-center justify-center">
                {activePowerUp && (
                  <span className="mb-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] bg-[#2D224A] border border-[#F2B84B] text-[9px] font-bold uppercase text-[#F2B84B]">
                    {activePowerUp === 'shield' && <Shield className="w-2.5 h-2.5" />}
                    {activePowerUp === 'heart' && <Heart className="w-2.5 h-2.5 text-rose-400" />}
                    {activePowerUp === 'freeze' && <Snowflake className="w-2.5 h-2.5 text-[#4BB8B2]" />}
                    {activePowerUp}
                  </span>
                )}
                <span className="font-display text-3xl font-extrabold tracking-widest text-[#F4ECE6] drop-shadow-[0_2px_0_#0E091A]">
                  {prompt || '...'}
                </span>
                <span className="mt-0.5 font-mono text-[10px] font-bold text-[#C6B9D8] tabular-nums">
                  {(timeLeftMs / 1000).toFixed(1)}s · {wordCount.toLocaleString()}w
                </span>
              </div>

              {popText && (
                <div
                  key={`pop-${popText.id}`}
                  className="absolute -top-4 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-[4px] bg-[#4BB8B2] text-[#110C1D] font-mono text-xs font-extrabold whitespace-nowrap animate-word-pop"
                >
                  {popText.label}
                </div>
              )}
            </div>

            {/* Highlighted Typing Input */}
            <form onSubmit={handleSubmit} className="w-full space-y-2">
              <div className="flex items-center gap-2">
                <div
                  className={`relative flex-1 min-w-0 min-h-[44px] rounded-md voxel-well overflow-hidden transition-colors ${
                    errorMsg
                      ? 'border-rose-500 ring-2 ring-rose-400/35'
                      : 'focus-within:border-[#4BB8B2] focus-within:ring-2 focus-within:ring-[#4BB8B2]/35'
                  }`}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center px-4 font-mono text-base font-bold tracking-wide overflow-hidden whitespace-pre"
                  >
                    {renderHighlightedInput(input, prompt)}
                  </div>
                  <input
                    ref={inputRef}
                    type="text"
                    value={input}
                    onChange={(e) => {
                      const cleaned = e.target.value
                        .replace(/[^a-zA-Z\u00C0-\u017F'-]/g, '')
                        .slice(0, 28);
                      setInput(cleaned);
                      sfx.playKeyTap();
                    }}
                    placeholder={`Word containing "${prompt}"...`}
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    className="relative w-full min-h-[44px] px-4 py-2 bg-transparent font-mono text-base font-bold tracking-wide text-transparent caret-[#F2B84B] placeholder:font-sans placeholder:font-medium placeholder:tracking-normal placeholder:text-[#8E7FA3] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="voxel-btn min-h-[44px] px-5 rounded-md bg-[#2D8E8C] hover:bg-[#3AA7A4] text-[#F4ECE6] font-bold text-sm shrink-0"
                >
                  Send
                </button>
              </div>
              {errorMsg && (
                <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-rose-400">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </form>

            <div className="text-[11px] font-mono text-[#9C8EB3] tabular-nums">
              {usedWords.size} words played · Best streak: {bestStats.bestStreak}
            </div>
          </div>
        ) : (
          /* Game Over Summary */
          <div className="w-full max-w-md rounded-md voxel-panel border-2 border-[#4E3F77] bg-[#1D1531] overflow-hidden">
            <div className="px-4 py-3 bg-[#251D3C] border-b-2 border-[#3E3061] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[#F2B84B]" />
                <span className="font-display text-base font-bold">Practice Complete</span>
              </div>
              <span className="font-mono text-xs font-bold text-[#4BB8B2] tabular-nums">
                {score} pts
              </span>
            </div>

            <div className="p-4 space-y-4">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-md bg-[#181229] border border-[#382C59]">
                  <div className="text-[10px] uppercase font-bold text-[#9C8EB3]">Words</div>
                  <div className="font-mono text-lg font-extrabold text-[#F4ECE6] tabular-nums">
                    {usedWords.size}
                  </div>
                </div>
                <div className="p-2.5 rounded-md bg-[#181229] border border-[#382C59]">
                  <div className="text-[10px] uppercase font-bold text-[#9C8EB3]">Best Streak</div>
                  <div className="font-mono text-lg font-extrabold text-[#F2B84B] tabular-nums">
                    {bestStats.bestStreak}
                  </div>
                </div>
                <div className="p-2.5 rounded-md bg-[#181229] border border-[#382C59]">
                  <div className="text-[10px] uppercase font-bold text-[#9C8EB3]">Longest</div>
                  <div className="font-mono text-xs font-extrabold text-[#73D2AC] truncate pt-1">
                    {longestWord || '—'}
                  </div>
                </div>
              </div>

              {missed.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#BFB2D1]">
                    Missed Syllables
                  </div>
                  <div className="max-h-[190px] overflow-y-auto thin-scrollbar divide-y divide-[#382C59] rounded-md bg-[#181229] border-2 border-[#382C59]">
                    {missed.map((item, idx) => (
                      <div key={idx} className="px-3 py-2 flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded-[4px] bg-[#2D224A] border border-[#4E3F77] font-mono text-xs font-extrabold text-[#F2B84B]">
                          {item.prompt}
                        </span>
                        <div className="flex flex-wrap justify-end gap-1">
                          {item.sampleWords.map((w) => (
                            <span
                              key={w}
                              className="px-1.5 py-0.5 rounded-[3px] bg-[#211837] border border-[#382C59] font-mono text-[11px] font-bold text-[#4BB8B2]"
                            >
                              {w}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={startRun}
                  className="voxel-btn min-h-[40px] rounded-md bg-[#F2B84B] hover:bg-[#FFD173] text-[#161124] font-extrabold text-xs inline-flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Play Again</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPhase('READY')}
                  className="voxel-btn min-h-[40px] rounded-md bg-[#2A2044] hover:bg-[#382B59] border-2 border-[#4E3F77] text-[#F4ECE6] font-bold text-xs inline-flex items-center justify-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#4BB8B2]" />
                  <span>Settings</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
