import { useEffect, useState } from 'react';
import { Flame, Heart, Shield, Snowflake } from 'lucide-react';
import type { FuseUrgency, PowerUpType, RoomPhase, WinnerSummary } from '../shared/types';
import { AvatarEmblem } from './AvatarEmblem';
import { PixelBombSprite, PixelTurnArrow } from './PixelBombSprite';

interface BombCenterProps {
  phase: RoomPhase;
  currentPrompt: string;
  turnId: number;
  fuseUrgency: FuseUrgency;
  fuseRemainingMs?: number;
  fuseDurationMs?: number;
  activePowerUp?: PowerUpType | null;
  streakCount?: number;
  pointerAngleDeg: number | null;
  explosionFlash: { playerId: string; sampleWord?: string; shieldBlocked?: boolean; at: number } | null;
  acceptedFlash?: { at: number; earnedLife: boolean; powerUp?: PowerUpType | null; streakCount: number } | null;
  winner: WinnerSummary | null;
  isMyTurn: boolean;
}

function getComboLabel(streak: number): string | null {
  if (streak >= 12) return `${streak}x LEGENDARY`;
  if (streak >= 8) return `${streak}x UNSTOPPABLE`;
  if (streak >= 5) return `${streak}x ON FIRE`;
  if (streak >= 3) return `${streak}x STREAK`;
  return null;
}

export function BombCenter({
  phase,
  currentPrompt,
  turnId,
  fuseUrgency,
  fuseRemainingMs,
  fuseDurationMs,
  activePowerUp,
  streakCount = 0,
  pointerAngleDeg,
  explosionFlash,
  acceptedFlash,
  winner,
  isMyTurn,
}: BombCenterProps) {
  // Smooth client-side fuse progress ring animated between server snapshots
  const [ringProgress, setRingProgress] = useState(1);

  useEffect(() => {
    if (phase !== 'PLAYING' || !fuseDurationMs || fuseRemainingMs === undefined) {
      setRingProgress(1);
      return;
    }
    const startAt = performance.now();
    const startRemaining = fuseRemainingMs;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startAt;
      const rem = Math.max(0, startRemaining - elapsed);
      setRingProgress(Math.max(0, Math.min(1, rem / fuseDurationMs)));
      if (rem > 0) rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [phase, turnId, fuseRemainingMs, fuseDurationMs]);

  if (phase === 'ROUND_OVER' && winner) {
    return (
      <div className="relative flex flex-col items-center justify-center text-center px-7 py-6 rounded-md voxel-panel border-[#F2B84B]/65 max-w-[280px] animate-modal-enter z-20">
        <div
          className="w-14 h-14 rounded-md p-0.5 flex items-center justify-center mb-3 border-2 shadow-md"
          style={{ borderColor: winner.color, backgroundColor: '#181229' }}
        >
          <AvatarEmblem avatarId={winner.avatarId} color={winner.color} shape="square" className="w-7 h-7" />
        </div>
        <div className="text-xs font-bold uppercase tracking-wider text-[#F2B84B]">Table Winner</div>
        <div className="font-display text-xl font-bold text-[#F4ECE6] truncate max-w-[220px] mt-0.5">
          {winner.name}
        </div>
      </div>
    );
  }

  /* IDLE ANIMATED PIXEL BOMB FOR 1+ PLAYERS WAITING OR COUNTDOWN */
  if (phase === 'LOBBY' || phase === 'COUNTDOWN') {
    return (
      <div
        className="relative flex items-center justify-center w-32 h-36 select-none"
        aria-label="Idle pixel bomb"
      >
        <PixelBombSprite mode="idle" urgency={phase === 'COUNTDOWN' ? 'warm' : 'calm'} />
      </div>
    );
  }

  const comboLabel = getComboLabel(streakCount);

  return (
    <div className="relative flex items-center justify-center w-[240px] h-[240px] select-none">
      {/* Flat pixel particle burst on word accept / shield / life save */}
      {acceptedFlash && (
        <div
          key={`accept-${acceptedFlash.at}`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center z-30"
        >
          {[
            [-58, -42, '#4BB8B2'],
            [56, -38, '#F2B84B'],
            [-52, 42, '#FFE28A'],
            [54, 40, '#73D2AC'],
            [0, -68, acceptedFlash.earnedLife ? '#FB7185' : '#E8A4B4'],
            [0, 68, '#4BB8B2'],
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

      {/* Power-up syllable pill above the bomb */}
      {activePowerUp && (
        <div className="absolute -top-4 left-1/2 -translate-x-1/2 z-30 px-2.5 py-0.5 rounded-[4px] bg-[#2D224A] border-2 border-[#F2B84B] text-[10px] font-bold uppercase tracking-wider text-[#F2B84B] inline-flex items-center gap-1 whitespace-nowrap">
          {activePowerUp === 'shield' && <Shield className="w-3 h-3 text-[#4BB8B2]" />}
          {activePowerUp === 'heart' && <Heart className="w-3 h-3 text-rose-400 fill-rose-400" />}
          {activePowerUp === 'freeze' && <Snowflake className="w-3 h-3 text-[#4BB8B2]" />}
          <span>
            {activePowerUp === 'shield'
              ? 'Shield Turn'
              : activePowerUp === 'heart'
                ? 'Bonus Heart'
                : 'Freeze +4s'}
          </span>
        </div>
      )}

      {/* Streak combo badge */}
      {comboLabel && (
        <div className="absolute -top-11 left-1/2 -translate-x-1/2 z-30 px-2 py-0.5 rounded-[4px] bg-[#181229] border border-[#F2B84B]/80 text-[10px] font-mono font-extrabold text-[#F2B84B] inline-flex items-center gap-1 whitespace-nowrap">
          <Flame className="w-3 h-3 text-[#E87A24]" />
          <span>{comboLabel}</span>
        </div>
      )}

      {/* Stepped pixel explosion starburst behind bomb on detonation */}
      {explosionFlash && !explosionFlash.shieldBlocked && (
        <div
          key={`blast-${explosionFlash.at}`}
          className="absolute inset-0 flex items-center justify-center pointer-events-none z-0 animate-blast-starburst"
          aria-hidden="true"
        >
          <svg viewBox="0 0 32 32" className="w-[224px] h-[224px] [shape-rendering:crispEdges]">
            {/* Outer crimson-plum stepped burst */}
            <rect x="13" y="1" width="6" height="30" fill="#7C2232" />
            <rect x="1" y="13" width="30" height="6" fill="#7C2232" />
            <rect x="5" y="5" width="22" height="22" fill="#9D2948" />
            <rect x="3" y="9" width="26" height="14" fill="#9D2948" />
            <rect x="9" y="3" width="14" height="26" fill="#9D2948" />
            {/* Mid coral-orange blast */}
            <rect x="7" y="7" width="18" height="18" fill="#D95336" />
            <rect x="4" y="11" width="24" height="10" fill="#D95336" />
            <rect x="11" y="4" width="10" height="24" fill="#D95336" />
            {/* Bright amber core */}
            <rect x="10" y="10" width="12" height="12" fill="#F2B84B" />
            <rect x="8" y="12" width="16" height="8" fill="#F2B84B" />
            <rect x="12" y="8" width="8" height="16" fill="#F2B84B" />
            {/* Hot cream center */}
            <rect x="12" y="12" width="8" height="8" fill="#FFF9D6" />
          </svg>
        </div>
      )}

      {/* Rotating stepped pixel spear arrow pointing straight at the active player */}
      {pointerAngleDeg !== null && (
        <div
          className="absolute inset-0 pointer-events-none z-10 transition-transform duration-300 [transition-timing-function:var(--ease-spring)]"
          style={{ transform: `rotate(${pointerAngleDeg}deg)` }}
          aria-hidden="true"
        >
          <PixelTurnArrow isMyTurn={isMyTurn} urgency={fuseUrgency} />
        </div>
      )}

      {/* Center animated Dusk Voxel pixel bomb + segmented fuse pip ring + prompt */}
      <div
        className={`relative z-20 flex items-center justify-center w-[156px] h-[174px] ${
          fuseUrgency === 'critical' ? 'animate-bomb-pulse' : ''
        }`}
      >
        <PixelBombSprite
          mode="active"
          urgency={fuseUrgency}
          isMyTurn={isMyTurn}
          progress={ringProgress}
          showRing
        />

        {/* Centered syllable prompt aligned squarely on the bomb body faceplate */}
        <div
          key={turnId}
          className="pointer-events-none absolute left-1/2 top-[54%] -translate-x-1/2 -translate-y-1/2 flex items-center justify-center animate-prompt-pop"
        >
          <span className="font-display font-extrabold text-[22px] tracking-[0.08em] text-[#F4ECE6] drop-shadow-[0_2px_0_#0E091A]">
            {currentPrompt}
          </span>
        </div>
      </div>

      {explosionFlash?.shieldBlocked ? (
        <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap px-3 py-1 rounded-md voxel-well border-[#4BB8B2] text-[11px] font-bold text-[#4BB8B2] shadow-lg z-30 inline-flex items-center gap-1 animate-modal-enter">
          <Shield className="w-3.5 h-3.5" />
          <span>Shield absorbed blast!</span>
        </div>
      ) : explosionFlash?.sampleWord ? (
        <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap px-3 py-1 rounded-md voxel-well border-rose-400/55 text-[11px] text-[#F4ECE6] shadow-lg z-30 animate-modal-enter">
          Missed · e.g.{' '}
          <span className="font-mono font-bold text-[#F2B84B]">{explosionFlash.sampleWord}</span>
        </div>
      ) : null}
    </div>
  );
}
