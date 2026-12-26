import { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, Search, X, XCircle } from 'lucide-react';
import { Language, LANGUAGE_LABELS } from '../shared/types';

interface DictionaryModalProps {
  isOpen: boolean;
  initialLanguage?: Language;
  onClose: () => void;
}

interface LookupResponse {
  language: Language;
  query: string;
  normalizedQuery: string;
  exactMatch: boolean;
  totalMatches: number;
  matches: string[];
}

interface HealthDetailsResponse {
  dictionaryDetails?: Record<
    Language,
    {
      words: number;
      prompts: { easy: number; medium: number; hard: number };
    }
  >;
}

const SAMPLE_PROMPTS: Record<Language, string[]> = {
  en: ['ING', 'TH', 'QU', 'ST', 'CH', 'OW'],
  fr: ['EU', 'CH', 'ON', 'TR', 'AI', 'OU'],
  es: ['AR', 'ER', 'CO', 'PL', 'QU', 'ON'],
};

export function DictionaryModal({
  isOpen,
  initialLanguage = 'en',
  onClose,
}: DictionaryModalProps) {
  const [lang, setLang] = useState<Language>(initialLanguage);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<LookupResponse | null>(null);
  const [stats, setStats] = useState<HealthDetailsResponse['dictionaryDetails']>();

  useEffect(() => {
    if (!isOpen) return;
    setLang(initialLanguage);
    fetch('/api/health')
      .then((res) => res.json())
      .then((data: HealthDetailsResponse) => {
        if (data.dictionaryDetails) setStats(data.dictionaryDetails);
      })
      .catch(() => {});
  }, [isOpen, initialLanguage]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResult(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/dictionary/check?lang=${lang}&q=${encodeURIComponent(trimmed)}&limit=24`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data = (await res.json()) as LookupResponse;
          setResult(data);
        }
      } catch {
        // ignore aborted fetch
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isOpen, lang, query]);

  if (!isOpen) return null;

  const currentStats = stats?.[lang];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0714]/80 p-4 animate-backdrop-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Dictionary Lookup"
    >
      <div className="w-full max-w-lg max-h-[84vh] flex flex-col rounded-md voxel-panel border-2 border-[#4E3F77] bg-[#1D1531] text-[#F4ECE6] overflow-hidden animate-modal-enter">
        {/* Header */}
        <div className="px-4 py-3 bg-[#251D3C] border-b-2 border-[#3E3061] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#4BB8B2]" />
            <h2 className="font-display text-base font-bold text-[#F4ECE6]">
              Word & Syllable Checker
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dictionary lookup"
            className="w-8 h-8 rounded-md hover:bg-[#342856] flex items-center justify-center text-[#BFB2D1] hover:text-[#F4ECE6] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Language Selector + Live Stats */}
        <div className="px-4 py-3 bg-[#19122B] border-b-2 border-[#3E3061] space-y-2.5 shrink-0">
          <div className="grid grid-cols-3 gap-2">
            {(['en', 'fr', 'es'] as Language[]).map((code) => {
              const active = lang === code;
              const wordCount = stats?.[code]?.words;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`voxel-btn py-1.5 px-2 rounded-md border-2 text-center transition-colors ${
                    active
                      ? 'bg-[#2D8E8C] border-[#4BB8B2] text-[#F4ECE6]'
                      : 'bg-[#241B3B] border-[#3F3163] text-[#BFB2D1] hover:text-[#F4ECE6]'
                  }`}
                >
                  <div className="text-xs font-bold">{LANGUAGE_LABELS[code]}</div>
                  {wordCount !== undefined && (
                    <div className="font-mono text-[10px] opacity-85 tabular-nums">
                      {wordCount.toLocaleString()}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#9C8EB3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value.slice(0, 28))}
              placeholder={`Check a word or syllable in ${LANGUAGE_LABELS[lang]}...`}
              autoComplete="off"
              spellCheck={false}
              className="w-full min-h-[40px] pl-9 pr-9 py-2 rounded-md voxel-well text-sm font-mono font-semibold text-[#F4ECE6] placeholder:font-sans placeholder:font-normal placeholder:text-[#8E7FA3] focus:outline-none focus:border-[#4BB8B2]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="w-7 h-7 rounded-[4px] hover:bg-[#342856] flex items-center justify-center text-[#9C8EB3] hover:text-[#F4ECE6] absolute right-1.5 top-1/2 -translate-y-1/2"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto thin-scrollbar p-4 space-y-3">
          {!query.trim() ? (
            <div className="space-y-3">
              <p className="text-xs text-[#BFB2D1] leading-relaxed">
                Test whether a word is accepted (including accents like <span className="font-mono text-[#F4ECE6]">café</span> or <span className="font-mono text-[#F4ECE6]">piñata</span>), or type a 2–3 letter syllable to see how many matching words exist.
              </p>

              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#9C8EB3] mb-1.5">
                  Try a syllable
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SAMPLE_PROMPTS[lang].map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setQuery(sub)}
                      className="voxel-btn px-2.5 py-1 rounded-[4px] bg-[#2D224A] hover:bg-[#3A2C5D] border border-[#4E3F77] font-mono text-xs font-extrabold text-[#F2B84B] transition-colors"
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              </div>

              {currentStats && (
                <div className="p-3 rounded-md bg-[#181229] border-2 border-[#382C59] grid grid-cols-3 gap-2 text-center">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-[#9C8EB3]">Easy Prompts</div>
                    <div className="font-mono text-sm font-extrabold text-[#73D2AC] tabular-nums">
                      {currentStats.prompts.easy.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-[#9C8EB3]">Standard</div>
                    <div className="font-mono text-sm font-extrabold text-[#F2B84B] tabular-nums">
                      {currentStats.prompts.medium.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-[#9C8EB3]">Hard</div>
                    <div className="font-mono text-sm font-extrabold text-[#E8A4B4] tabular-nums">
                      {currentStats.prompts.hard.toLocaleString()}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : loading && !result ? (
            <div className="py-8 text-center text-xs text-[#BFB2D1]">Searching dictionary...</div>
          ) : result ? (
            <div className="space-y-3">
              {/* Exact word status banner */}
              <div
                className={`px-3 py-2.5 rounded-md border-2 flex items-center gap-2.5 ${
                  result.exactMatch
                    ? 'bg-[#122F30] border-[#4BB8B2] text-[#E3FAF9]'
                    : 'bg-[#2B1726] border-[#6E3B59] text-[#F4D9E4]'
                }`}
              >
                {result.exactMatch ? (
                  <CheckCircle2 className="w-4 h-4 text-[#4BB8B2] shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                )}
                <div className="min-w-0 flex-1 text-xs">
                  <span className="font-mono font-extrabold mr-1.5">
                    {result.normalizedQuery.toUpperCase()}
                  </span>
                  <span>
                    {result.exactMatch
                      ? `is valid in ${LANGUAGE_LABELS[lang]}!`
                      : `is not a standalone word in ${LANGUAGE_LABELS[lang]}.`}
                  </span>
                </div>
              </div>

              {/* Syllable matches */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#DFD5EB]">
                    Words containing &ldquo;{result.normalizedQuery.toUpperCase()}&rdquo;
                  </span>
                  <span className="font-mono font-bold text-[#F2B84B] tabular-nums">
                    {result.totalMatches.toLocaleString()} total
                  </span>
                </div>

                {result.matches.length === 0 ? (
                  <p className="text-xs text-[#9C8EB3] py-3 text-center">
                    No matching words found.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {result.matches.map((word) => (
                      <span
                        key={word}
                        className="px-2 py-1 rounded-[4px] bg-[#181229] border border-[#382C59] font-mono text-xs font-semibold text-[#4BB8B2]"
                      >
                        {word}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
