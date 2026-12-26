import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { DEFAULT_RULES, Language, LANGUAGE_LABELS, RoomRules, Visibility } from '../shared/types';

interface CreateRoomModalProps {
  isOpen: boolean;
  defaultPlayerName: string;
  onClose: () => void;
  onCreate: (payload: {
    name: string;
    language: Language;
    visibility: Visibility;
    rules: RoomRules;
  }) => Promise<void>;
}

export function CreateRoomModal({
  isOpen,
  defaultPlayerName,
  onClose,
  onCreate,
}: CreateRoomModalProps) {
  const [name, setName] = useState(`${defaultPlayerName}'s Table`);
  const [language, setLanguage] = useState<Language>('en');
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      await onCreate({
        name: name.trim() || `${defaultPlayerName}'s Table`,
        language,
        visibility,
        rules: { ...DEFAULT_RULES },
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 animate-backdrop-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-room-title"
    >
      <div className="w-full max-w-md rounded-xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl overflow-hidden animate-modal-enter">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
          <h2 id="create-room-title" className="font-display text-lg font-bold text-white">
            Open a BombParty Table
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-white hover:bg-white/5 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label htmlFor="create-room-name" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Table Name
            </label>
            <input
              id="create-room-name"
              type="text"
              value={name}
              maxLength={24}
              onChange={(e) => setName(e.target.value)}
              placeholder="Late Night Word Sprint"
              className="w-full min-h-[42px] px-3.5 py-2.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-sm text-white placeholder:text-[var(--text-subtle)] focus:outline-none focus:border-amber-400 focus-visible:ring-2 focus-visible:ring-amber-400/40 transition-colors"
              autoFocus
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Dictionary Language
            </span>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
              {(['en', 'fr', 'es'] as Language[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setLanguage(lang)}
                  className={`min-h-[38px] py-2 text-xs font-semibold rounded-md transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    language === lang
                      ? 'bg-amber-500 text-[#0B0D10]'
                      : 'text-[var(--text-muted)] hover:text-white'
                  }`}
                >
                  {LANGUAGE_LABELS[lang]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Visibility
            </span>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => setVisibility('public')}
                className={`min-h-[38px] py-2 text-xs font-semibold rounded-md transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  visibility === 'public'
                    ? 'bg-[var(--bg-well)] text-white'
                    : 'text-[var(--text-muted)] hover:text-white'
                }`}
              >
                Public Directory
              </button>
              <button
                type="button"
                onClick={() => setVisibility('private')}
                className={`min-h-[38px] py-2 text-xs font-semibold rounded-md transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  visibility === 'private'
                    ? 'bg-[var(--bg-well)] text-white'
                    : 'text-[var(--text-muted)] hover:text-white'
                }`}
              >
                Private Code Only
              </button>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1.5">
              {visibility === 'public'
                ? 'Listed openly in the Public Tables directory.'
                : 'Hidden from the directory; joinable only with your 4-letter code.'}
            </p>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2.5 text-sm font-medium text-[var(--text-muted)] hover:text-white rounded-lg hover:bg-white/5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[42px] px-5 py-2.5 text-sm font-semibold bg-amber-500 hover:bg-amber-400 active:scale-[0.98] disabled:opacity-50 text-[#0B0D10] rounded-lg transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              {submitting ? 'Creating...' : 'Create & Enter'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
