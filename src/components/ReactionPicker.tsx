import { useEffect, useRef, useState } from 'react';
import { SmilePlus } from 'lucide-react';
import { ALL_REACTIONS, QUICK_REACTIONS, REACTION_META } from '../data/avatars';
import { ReactionGlyph } from './AvatarEmblem';

interface ReactionPickerProps {
  onSendReaction: (code: string) => void;
  compact?: boolean;
  align?: 'left' | 'right';
}

export function ReactionPicker({
  onSendReaction,
  compact = false,
  align = 'right',
}: ReactionPickerProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const btnSize = compact ? 'w-7 h-7' : 'w-8 h-8';
  const iconSize = compact ? 'w-3.5 h-3.5' : 'w-4 h-4';

  return (
    <div ref={wrapRef} className="relative flex items-center gap-0.5 shrink-0">
      {!compact &&
        QUICK_REACTIONS.map((code) => (
          <button
            key={code}
            type="button"
            onClick={() => onSendReaction(code)}
            title={REACTION_META[code]?.label ?? 'React'}
            aria-label={`React: ${REACTION_META[code]?.label ?? code}`}
            className={`${btnSize} rounded-md hover:bg-[#342856] active:scale-90 flex items-center justify-center transition-all`}
          >
            <ReactionGlyph code={code} className={iconSize} />
          </button>
        ))}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="More emotes"
        title="More emotes"
        className={`${btnSize} rounded-md border flex items-center justify-center transition-colors ${
          open
            ? 'bg-[#3A2C5D] border-[#F2B84B] text-[#F2B84B]'
            : 'bg-[#2A2044] hover:bg-[#382B59] border-[#4E3F77] text-[#DFD5EB]'
        }`}
      >
        <SmilePlus className={iconSize} strokeWidth={2.2} />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Emote picker"
          className={`absolute bottom-full mb-2.5 ${
            align === 'left' ? 'left-0' : 'right-0'
          } z-50 w-[232px] p-2 rounded-md voxel-panel border-2 border-[#4E3F77] bg-[#1D1531] shadow-[0_12px_28px_rgba(8,4,18,0.75)] animate-modal-enter`}
        >
          <div className="px-1 pb-1.5 mb-1.5 border-b border-[#382C59] flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#F2B84B]">
              Emotes
            </span>
            <span className="text-[10px] font-mono text-[#9C8EB3] tabular-nums">
              {ALL_REACTIONS.length}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {ALL_REACTIONS.map((code) => {
              const label = REACTION_META[code]?.label ?? code;
              return (
                <button
                  key={code}
                  type="button"
                  role="menuitem"
                  onClick={() => onSendReaction(code)}
                  title={label}
                  aria-label={`React: ${label}`}
                  className="py-1.5 px-1 rounded-[4px] bg-[#241B3B] hover:bg-[#342856] border border-[#382C59] hover:border-[#4BB8B2] active:scale-90 flex flex-col items-center justify-center gap-0.5 transition-all"
                >
                  <ReactionGlyph code={code} className="w-4 h-4" />
                  <span className="text-[9px] font-semibold text-[#C6B9D8] leading-none truncate max-w-full">
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
