import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { FuseRange, Language, PromptDifficulty, RoomRules, Visibility } from '../shared/types';

interface RulesModalProps {
  isOpen: boolean;
  isHost: boolean;
  roomName: string;
  language: Language;
  visibility: Visibility;
  rules: RoomRules;
  canEdit: boolean;
  onClose: () => void;
  onSave: (payload: {
    name: string;
    language: Language;
    visibility: Visibility;
    rules: RoomRules;
  }) => void;
}

export function RulesModal({
  isOpen,
  isHost,
  roomName,
  language,
  visibility,
  rules,
  canEdit,
  onClose,
  onSave,
}: RulesModalProps) {
  const [name, setName] = useState(roomName);
  const [lang, setLang] = useState<Language>(language);
  const [vis, setVis] = useState<Visibility>(visibility);
  const [draft, setDraft] = useState<RoomRules>({ ...rules });

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const editable = isHost && canEdit;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editable) {
      onClose();
      return;
    }
    onSave({
      name: name.trim() || roomName,
      language: lang,
      visibility: vis,
      rules: {
        ...draft,
        maxLives: Math.max(draft.startingLives, draft.maxLives),
      },
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 animate-backdrop-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl overflow-hidden animate-modal-enter">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
          <div>
            <h2 id="rules-modal-title" className="font-display text-lg font-bold text-white">
              Table Rules
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {editable
                ? 'Configure BombParty rules for the next match'
                : isHost
                  ? 'Stop or finish the current match to adjust rules'
                  : 'Viewing host rule settings'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-white hover:bg-white/5 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            aria-label="Close rules"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[75vh] overflow-y-auto thin-scrollbar">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="rules-room-name" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Table Name
              </label>
              <input
                id="rules-room-name"
                type="text"
                value={name}
                disabled={!editable}
                maxLength={24}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm text-white disabled:opacity-55 focus:outline-none focus:border-amber-400 focus-visible:ring-2 focus-visible:ring-amber-400/40"
              />
            </div>
            <div>
              <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Dictionary Language
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
                {(['en', 'fr', 'es'] as Language[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    disabled={!editable}
                    onClick={() => setLang(code)}
                    className={`py-2 text-xs font-semibold rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                      lang === code
                        ? 'bg-amber-500 text-[#0E1012]'
                        : 'text-[var(--text-muted)] hover:text-white disabled:opacity-55'
                    }`}
                  >
                    {code.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Visibility
            </span>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
              <button
                type="button"
                disabled={!editable}
                onClick={() => setVis('public')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  vis === 'public' ? 'bg-[var(--bg-well)] text-white' : 'text-[var(--text-muted)] hover:text-white'
                }`}
              >
                Public Directory
              </button>
              <button
                type="button"
                disabled={!editable}
                onClick={() => setVis('private')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  vis === 'private' ? 'bg-[var(--bg-well)] text-white' : 'text-[var(--text-muted)] hover:text-white'
                }`}
              >
                Private Code Only
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-medium text-[var(--text-secondary)]">Starting Lives</span>
                <span className="font-mono font-bold text-amber-400 tabular-nums">
                  {draft.startingLives}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={5}
                disabled={!editable}
                value={draft.startingLives}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setDraft((prev) => ({
                    ...prev,
                    startingLives: val,
                    maxLives: Math.max(prev.maxLives, val),
                  }));
                }}
                className="w-full craft-range"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-medium text-[var(--text-secondary)]">Max Lives</span>
                <span className="font-mono font-bold text-emerald-400 tabular-nums">
                  {draft.maxLives}
                </span>
              </div>
              <input
                type="range"
                min={draft.startingLives}
                max={5}
                disabled={!editable}
                value={draft.maxLives}
                onChange={(e) => setDraft((prev) => ({ ...prev, maxLives: Number(e.target.value) }))}
                className="w-full craft-range"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-medium text-[var(--text-secondary)]">Minimum Turn Duration</span>
              <span className="font-mono font-bold text-white tabular-nums">
                {draft.minTurnSeconds}s
              </span>
            </div>
            <input
              type="range"
              min={3}
              max={10}
              disabled={!editable}
              value={draft.minTurnSeconds}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, minTurnSeconds: Number(e.target.value) }))
              }
              className="w-full craft-range"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Bomb Fuse Pace
            </span>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
              {(['normal', 'fast', 'chaotic'] as FuseRange[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  disabled={!editable}
                  onClick={() => setDraft((prev) => ({ ...prev, fuseRange: mode }))}
                  className={`py-2 text-xs font-semibold rounded-md capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    draft.fuseRange === mode
                      ? 'bg-amber-500 text-[#0E1012]'
                      : 'text-[var(--text-muted)] hover:text-white'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Prompt Difficulty
            </span>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
              {(['easy', 'medium', 'hard'] as PromptDifficulty[]).map((diff) => (
                <button
                  key={diff}
                  type="button"
                  disabled={!editable}
                  onClick={() => setDraft((prev) => ({ ...prev, promptDifficulty: diff }))}
                  className={`py-2 text-xs font-semibold rounded-md capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    draft.promptDifficulty === diff
                      ? 'bg-emerald-500 text-[#0E1012]'
                      : 'text-[var(--text-muted)] hover:text-white'
                  }`}
                >
                  {diff}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between p-3.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
            <div>
              <div className="text-sm font-semibold text-white">Alphabet Bonus Board</div>
              <div className="text-xs text-[var(--text-muted)]">
                Light all 26 letters A–Z across words to earn +1 extra life
              </div>
            </div>
            <input
              type="checkbox"
              disabled={!editable}
              checked={draft.alphabetBonusEnabled}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, alphabetBonusEnabled: e.target.checked }))
              }
              className="w-5 h-5 accent-emerald-500 rounded"
            />
          </label>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2.5 text-sm font-medium text-[var(--text-muted)] hover:text-white rounded-lg hover:bg-white/5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              Close
            </button>
            {editable && (
              <button
                type="submit"
                className="min-h-[42px] px-5 py-2.5 text-sm font-semibold bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-[#0B0D10] rounded-lg transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                Save Rules
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
