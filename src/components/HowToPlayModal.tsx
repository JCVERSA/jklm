import { useEffect } from 'react';
import { X } from 'lucide-react';

interface HowToPlayModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function HowToPlayModal({ isOpen, onClose }: HowToPlayModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0917]/75 backdrop-blur-[2px] p-4 animate-backdrop-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-play-title"
    >
      <div className="w-full max-w-md rounded-lg voxel-panel text-[#F4ECE6] overflow-hidden animate-modal-enter">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#3E3061]">
          <h2 id="how-to-play-title" className="font-display text-lg font-extrabold text-[#F6EFE9]">
            How to Play BombParty
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rules"
            className="w-10 h-10 rounded-md flex items-center justify-center text-[#BFB2D1] hover:text-white hover:bg-[#322652] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm text-[#CFC3DF]">
          <div>
            <h3 className="font-display font-bold text-[#4BB8B2]">01. Match the Prompt</h3>
            <p className="mt-1 leading-relaxed">
              When the bomb points to you, type any valid English, French, or Spanish word
              containing the 2–3 letter syllable prompt and press Enter. Accents are optional.
            </p>
          </div>
          <div>
            <h3 className="font-display font-bold text-[#F2B84B]">02. Light A–Z for +1 Life</h3>
            <p className="mt-1 leading-relaxed">
              Accepted words light up letters on your 26-key strip. Complete the entire alphabet to
              recover an extra heart up to the room limit.
            </p>
          </div>
          <div>
            <h3 className="font-display font-bold text-[#E88B9C]">03. Beat the Hidden Fuse</h3>
            <p className="mt-1 leading-relaxed">
              Words cannot be repeated during a match. If the fuse runs out on your turn, you lose a
              heart—last survivor wins the table.
            </p>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-[#1B142E] border-t border-[#3E3061] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 rounded-md bg-[#249A5D] hover:bg-[#29AE69] voxel-btn text-white text-sm font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4BB8B2]"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
