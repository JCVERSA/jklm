import { Flame, Sparkles, Users } from 'lucide-react';
import { LANGUAGE_LABELS, PublicRoomSummary } from '../shared/types';

interface VoxelTicketCardProps {
  room: PublicRoomSummary;
  index: number;
  onJoin: (code: string) => void;
}

export function VoxelTicketCard({ room, index, onJoin }: VoxelTicketCardProps) {
  const isPlaying = room.phase === 'PLAYING';
  const tiltClass =
    index % 3 === 0
      ? '-rotate-[0.55deg]'
      : index % 3 === 1
        ? 'rotate-[0.5deg]'
        : '-rotate-[0.3deg]';

  return (
    <button
      type="button"
      onClick={() => onJoin(room.code)}
      style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
      className={`group relative text-left rounded-md bg-[#261D3E] hover:bg-[#2E244B] border-2 border-[#473870] hover:border-[#4BB8B2] voxel-ticket p-1.5 hover:rotate-0 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4BB8B2] animate-ticket-enter ${tiltClass}`}
    >
      {/* Die-cut semicircle ticket notches */}
      <span
        aria-hidden="true"
        className="absolute -top-2.5 right-[56px] w-4 h-4 rounded-full bg-[#161124] border-b-2 border-[#473870] group-hover:border-[#4BB8B2] transition-colors"
      />
      <span
        aria-hidden="true"
        className="absolute -bottom-2.5 right-[56px] w-4 h-4 rounded-full bg-[#161124] border-t-2 border-[#473870] group-hover:border-[#4BB8B2] transition-colors"
      />

      <div className="rounded-sm border border-dashed border-[#4D3D77] group-hover:border-[#4BB8B2]/55 flex items-stretch min-h-[84px] transition-colors">
        <div className="flex-1 min-w-0 px-3.5 py-2.5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-base font-bold text-[#F6EFE9] group-hover:text-[#FFE488] underline decoration-[#8C6282]/70 underline-offset-4 truncate transition-colors">
              {room.name}
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-xs font-extrabold text-[#4BB8B2] tabular-nums shrink-0">
              <Users className="w-3.5 h-3.5" />
              <span>{room.seatedCount}</span>
            </span>
          </div>

          <div className="mt-2 flex items-center gap-2 text-xs font-semibold text-[#C6B9D8] tabular-nums">
            <span>{LANGUAGE_LABELS[room.language]}</span>
            <span aria-hidden="true" className="text-[#695694]">·</span>
            <span className="truncate">Host: {room.hostName}</span>
            <span aria-hidden="true" className="text-[#695694]">·</span>
            <span
              className={`inline-flex items-center gap-1 shrink-0 ${
                isPlaying ? 'text-[#F2B84B]' : 'text-[#73D2AC]'
              }`}
            >
              {isPlaying ? (
                <Flame className="w-3.5 h-3.5 animate-ember-flicker" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{isPlaying ? 'In Round' : 'Open'}</span>
            </span>
          </div>

          {(room.gameMode === 'sudden_death' ||
            room.fuseRange !== 'normal' ||
            (room.bannedLetters?.length ?? 0) > 0) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              {room.gameMode === 'sudden_death' && (
                <span className="px-1.5 py-0.5 rounded-[3px] bg-rose-950/80 border border-rose-500/60 text-[10px] font-bold uppercase tracking-wide text-rose-300">
                  Sudden Death
                </span>
              )}
              {room.fuseRange !== 'normal' && (
                <span className="px-1.5 py-0.5 rounded-[3px] bg-[#2D224A] border border-[#F2B84B]/55 text-[10px] font-bold uppercase tracking-wide text-[#F2B84B]">
                  {room.fuseRange} fuse
                </span>
              )}
              {(room.bannedLetters?.length ?? 0) > 0 && (
                <span className="px-1.5 py-0.5 rounded-[3px] bg-[#1D1531] border border-[#E8A4B4]/55 text-[10px] font-mono font-bold text-[#E8A4B4]">
                  No {room.bannedLetters.join(',')}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Perforated Amber-on-Indigo Room Code Stub */}
        <div className="w-[56px] bg-[#1B142E] group-hover:bg-[#211938] border-l-2 border-dashed border-[#4D3D77] group-hover:border-[#4BB8B2]/55 flex items-center justify-center shrink-0 rounded-r-xs transition-colors">
          <span className="font-mono text-sm font-extrabold tracking-[0.18em] text-[#F2B84B] group-hover:text-[#FFE488] -rotate-90 whitespace-nowrap select-none transition-colors">
            {room.code}
          </span>
        </div>
      </div>
    </button>
  );
}
