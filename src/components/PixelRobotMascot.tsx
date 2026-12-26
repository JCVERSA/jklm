import { useEffect, useRef, useState } from 'react';
import { sfx } from '../audio/sfx';
import type { Language, Visibility } from '../shared/types';

interface PixelRobotMascotProps {
  language: Language;
  visibility: Visibility;
  muted: boolean;
}

type MascotState = 'alive' | 'exploding' | 'gone';

const RESPAWN_DELAY_MS = 5_000;
const EXPLOSION_DURATION_MS = 1060;

const LANG_ACCENT: Record<Language, string> = {
  en: '#4BB8B2',
  fr: '#F2B84B',
  es: '#E88B9C',
};

const DEBRIS_PIECES: Array<{
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  dx: string;
  dy: string;
  delay: string;
}> = [
  { x: 16, y: 10, w: 3, h: 3, fill: '#2D8E8C', dx: '-12px', dy: '-9px', delay: '0ms' },
  { x: 19, y: 9, w: 3, h: 2, fill: '#56C4BD', dx: '11px', dy: '-10px', delay: '10ms' },
  { x: 17, y: 12, w: 2, h: 2, fill: '#F49D22', dx: '5px', dy: '-12px', delay: '0ms' },
  { x: 15, y: 13, w: 2, h: 2, fill: '#122225', dx: '-9px', dy: '-5px', delay: '20ms' },
  { x: 20, y: 12, w: 3, h: 2, fill: '#1B5E61', dx: '13px', dy: '-4px', delay: '15ms' },
  { x: 17, y: 6, w: 2, h: 1, fill: '#FFE488', dx: '-2px', dy: '-13px', delay: '0ms' },
  { x: 13, y: 15, w: 2, h: 2, fill: '#144144', dx: '-14px', dy: '-2px', delay: '25ms' },
  { x: 21, y: 15, w: 2, h: 2, fill: '#2D8E8C', dx: '10px', dy: '-2px', delay: '30ms' },
  { x: 18, y: 11, w: 1, h: 1, fill: '#FFF9D6', dx: '-6px', dy: '-11px', delay: '0ms' },
  { x: 19, y: 14, w: 2, h: 1, fill: '#D95336', dx: '7px', dy: '-8px', delay: '10ms' },
];

export function PixelRobotMascot({ language, visibility, muted }: PixelRobotMascotProps) {
  const [hopTick, setHopTick] = useState(0);
  const [eyeSpark, setEyeSpark] = useState(false);
  const [mascotState, setMascotState] = useState<MascotState>('alive');
  const [blastKey, setBlastKey] = useState(0);

  const didMountRef = useRef(false);
  const mascotStateRef = useRef<MascotState>('alive');
  mascotStateRef.current = mascotState;
  const eyeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const goneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const respawnTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearMascotTimers = () => {
    if (eyeTimerRef.current) clearTimeout(eyeTimerRef.current);
    if (goneTimerRef.current) clearTimeout(goneTimerRef.current);
    if (respawnTimerRef.current) clearTimeout(respawnTimerRef.current);
    eyeTimerRef.current = null;
    goneTimerRef.current = null;
    respawnTimerRef.current = null;
  };

  useEffect(() => clearMascotTimers, []);

  // Trigger a playful hop when language or visibility changes while the robot is present
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    if (mascotStateRef.current !== 'alive') return;
    setHopTick((n) => n + 1);
    setEyeSpark(true);
    if (eyeTimerRef.current) clearTimeout(eyeTimerRef.current);
    eyeTimerRef.current = setTimeout(() => setEyeSpark(false), 380);
  }, [language, visibility]);

  const handleMascotClick = () => {
    if (mascotStateRef.current !== 'alive') return;

    clearMascotTimers();
    setEyeSpark(false);
    setBlastKey((k) => k + 1);
    setMascotState('exploding');

    if (!muted) {
      sfx.unlock();
      sfx.playExplosion();
    }

    goneTimerRef.current = setTimeout(() => {
      setMascotState('gone');
    }, EXPLOSION_DURATION_MS);

    respawnTimerRef.current = setTimeout(() => {
      setMascotState('alive');
      setHopTick((n) => n + 1);
      setEyeSpark(true);
      eyeTimerRef.current = setTimeout(() => setEyeSpark(false), 450);
    }, RESPAWN_DELAY_MS);
  };

  const accentHex = LANG_ACCENT[language];
  const isExploding = mascotState === 'exploding';
  const isAlive = mascotState === 'alive';

  return (
    <button
      type="button"
      onClick={handleMascotClick}
      aria-label="BombParty pixel robot mascot"
      className={`group relative w-full h-full rounded-md bg-[#1D1531] border-2 border-[#3E3163] p-4 flex flex-col items-center justify-center text-center shadow-[inset_0_2px_0_rgba(164,138,214,0.12),inset_0_-3px_0_rgba(8,4,18,0.65)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4BB8B2] ${
        isAlive ? 'hover:bg-[#231A3B] cursor-pointer' : 'cursor-default'
      }`}
    >
      {/* Hand-crafted Stepped Pixel Diorama Frame (zero blur/gradient) */}
      <div
        key={isExploding ? `shake-${blastKey}` : 'frame'}
        className={`relative z-10 w-24 h-16 mb-2 rounded-xs bg-[#161026] border-2 border-[#342856] px-2 pt-1 flex items-end justify-center overflow-hidden ${
          isExploding ? 'animate-shake-x' : ''
        }`}
      >
        <svg
          viewBox="0 0 36 24"
          className="w-full h-full block [shape-rendering:crispEdges]"
          aria-hidden="true"
        >
          {/* Stepped distant indigo voxel silhouettes & dusk sky bands */}
          <rect x="0" y="0" width="36" height="6" fill="#211839" />
          <rect x="0" y="6" width="36" height="6" fill="#291E45" />
          <rect x="0" y="12" width="36" height="8" fill="#1D1533" />

          {/* Tiny crisp dusk moon */}
          <rect x="6" y="2" width="3" height="3" fill="#F4ECE6" opacity="0.88" />
          <rect x="7" y="2" width="2" height="2" fill="#211839" />

          {/* Drifting stepped pixel clouds */}
          <g className="animate-pixel-cloud">
            <rect x="20" y="3" width="6" height="1" fill="#3B2D63" />
            <rect x="19" y="4" width="8" height="1" fill="#2E224E" />
          </g>
          <g className="animate-pixel-cloud" style={{ animationDelay: '-8s' }}>
            <rect x="1" y="7" width="5" height="1" fill="#35285A" />
            <rect x="2" y="6" width="3" height="1" fill="#42336E" />
          </g>

          {/* Distant voxel skyline towers */}
          <rect x="2" y="10" width="5" height="10" fill="#2E224E" />
          <rect x="4" y="8" width="4" height="12" fill="#35285A" />
          <rect x="5" y="11" width="1" height="1" fill="#F2B84B" className="animate-pixel-step" style={{ animationDelay: '0.4s' }} />
          <rect x="28" y="9" width="6" height="11" fill="#2E224E" />
          <rect x="30" y="7" width="3" height="13" fill="#35285A" />
          <rect x="31" y="10" width="1" height="1" fill={accentHex} className="animate-pixel-step" style={{ animationDelay: '0.9s' }} />

          {/* Staggered crisp dusk stars */}
          <rect x="4" y="3" width="1" height="1" fill="#C9A8BD" className="animate-pixel-step" />
          <rect x="30" y="2" width="1" height="1" fill={accentHex} className="animate-pixel-step" style={{ animationDelay: '0.5s' }} />
          <rect x="12" y="2" width="1" height="1" fill="#8C6282" />
          <rect x="25" y="1" width="1" height="1" fill="#FFE488" className="animate-pixel-step" style={{ animationDelay: '0.8s' }} />

          {/* Grass & earth voxel ledge anchored at bottom */}
          <rect x="0" y="20" width="36" height="1" fill="#799144" />
          <rect x="0" y="21" width="36" height="1" fill="#536731" />
          <rect x="0" y="22" width="36" height="2" fill="#5F3227" />
          <rect x="5" y="22" width="4" height="1" fill="#723F32" />
          <rect x="24" y="22" width="5" height="1" fill="#4B241D" />

          {/* Swaying grass tufts & tiny dusk flower */}
          <g className="animate-grass-sway">
            <rect x="2" y="19" width="1" height="1" fill="#8CA852" />
            <rect x="4" y="19" width="1" height="1" fill="#799144" />
          </g>
          <g className="animate-grass-sway" style={{ animationDelay: '0.6s' }}>
            <rect x="32" y="19" width="1" height="1" fill="#E8A4B4" />
            <rect x="33" y="19" width="1" height="1" fill="#8CA852" />
          </g>

          {/* Grounded contact shadow & robot (removed when exploded / gone so only background remains) */}
          {isAlive && (
            <>
              <rect
                x="12"
                y="20"
                width="12"
                height="1"
                fill="#2B3619"
                className="animate-robot-shadow"
              />

              <g className="animate-mascot-idle">
                <g key={hopTick} className={hopTick > 0 ? 'animate-mascot-hop' : undefined}>
                  {/* Click / toggle / respawn pixel burst sparks */}
                  {hopTick > 0 && (
                    <g aria-hidden="true">
                      <rect
                        x="17"
                        y="1"
                        width="1"
                        height="1"
                        fill="#FFE488"
                        className="animate-click-spark"
                        style={{ ['--sx' as string]: '-5px', ['--sy' as string]: '-4px' }}
                      />
                      <rect
                        x="18"
                        y="1"
                        width="1"
                        height="1"
                        fill={accentHex}
                        className="animate-click-spark"
                        style={{ ['--sx' as string]: '0px', ['--sy' as string]: '-5px' }}
                      />
                      <rect
                        x="19"
                        y="1"
                        width="1"
                        height="1"
                        fill="#FFFFFF"
                        className="animate-click-spark"
                        style={{ ['--sx' as string]: '5px', ['--sy' as string]: '-4px' }}
                      />
                    </g>
                  )}

                  {/* Antenna & stepped blinking signal tip */}
                  <rect
                    x="17"
                    y="2"
                    width="2"
                    height="1"
                    fill={eyeSpark ? '#FFE488' : accentHex}
                    className="animate-pixel-step"
                  />
                  {eyeSpark && (
                    <>
                      <rect x="15" y="1" width="1" height="1" fill={accentHex} />
                      <rect x="20" y="1" width="1" height="1" fill={accentHex} />
                    </>
                  )}
                  <rect x="15" y="3" width="6" height="1" fill="#1E6668" />

                  {/* Rising pixel ember spark beside robot */}
                  <rect
                    x="26"
                    y="6"
                    width="2"
                    height="2"
                    fill={visibility === 'private' ? '#E88B9C' : '#F2B84B'}
                    className="animate-fire-spark"
                  />
                  <rect
                    x="27"
                    y="4"
                    width="1"
                    height="1"
                    fill="#FFF6C8"
                    className="animate-fire-spark"
                    style={{ animationDelay: '0.7s' }}
                  />

                  {/* Tiny side ear bolts / vents */}
                  <rect x="10" y="9" width="1" height="3" fill="#1B5E61" />
                  <rect x="10" y="10" width="1" height="1" fill={accentHex} />
                  <rect x="25" y="9" width="1" height="3" fill="#1B5E61" />
                  <rect x="25" y="10" width="1" height="1" fill={accentHex} />

                  {/* Cube body outline */}
                  <rect x="11" y="4" width="14" height="13" fill="#123A3D" />
                  {/* Main teal body */}
                  <rect x="12" y="5" width="12" height="11" fill="#2D8E8C" />
                  {/* Top & left pixel bevels */}
                  <rect x="12" y="5" width="12" height="1" fill="#56C4BD" />
                  <rect x="12" y="6" width="1" height="9" fill="#3BA8A2" />
                  {/* Bottom & right shadow bevels */}
                  <rect x="12" y="15" width="12" height="1" fill="#1B5E61" />
                  <rect x="23" y="6" width="1" height="9" fill="#1B5E61" />
                  {/* Panel seam & corner rivets */}
                  <rect x="13" y="13" width="10" height="1" fill="#237575" />
                  <rect x="13" y="14" width="2" height="1" fill={accentHex} className="animate-pixel-step" style={{ animationDelay: '0.3s' }} />
                  <rect x="13" y="7" width="1" height="1" fill="#56C4BD" />

                  {/* Dark visor recess */}
                  <rect x="15" y="7" width="7" height="5" fill="#122225" />
                  <rect x="15" y="7" width="7" height="1" fill="#1E363A" />

                  {/* Single round amber eye (happy chevron glint on tap) */}
                  {eyeSpark ? (
                    <g>
                      <rect x="16" y="9" width="1" height="1" fill="#FFE488" />
                      <rect x="17" y="8" width="3" height="1" fill="#FFF9D6" />
                      <rect x="20" y="9" width="1" height="1" fill="#FFE488" />
                      <rect x="18" y="9" width="1" height="1" fill="#F49D22" />
                    </g>
                  ) : (
                    <g className="animate-pixel-blink">
                      <rect x="17" y="7" width="3" height="5" fill="#D97B18" />
                      <rect x="16" y="8" width="5" height="3" fill="#F49D22" />
                      <rect x="17" y="8" width="3" height="3" fill="#FFE488" />
                      <rect x="19" y="8" width="1" height="1" fill="#FFF9D6" />
                    </g>
                  )}

                  {/* Short stepped alternating voxel legs */}
                  <g className="animate-robot-foot-a">
                    <rect x="13" y="17" width="3" height="3" fill="#144144" />
                    <rect x="14" y="17" width="1" height="2" fill="#2A7F82" />
                  </g>
                  <g className="animate-robot-foot-b">
                    <rect x="20" y="17" width="3" height="3" fill="#144144" />
                    <rect x="21" y="17" width="1" height="2" fill="#2A7F82" />
                  </g>
                </g>
              </g>
            </>
          )}

          {/* Stepped Voxel Bomb Explosion Sequence */}
          {isExploding && (
            <g key={`blast-${blastKey}`}>
              {/* Expanding crisp square shockwave ring */}
              <rect
                x="11"
                y="5"
                width="14"
                height="14"
                fill="none"
                stroke="#FFE488"
                strokeWidth="1"
                className="animate-pixel-blast-ring"
              />

              {/* Layered stepped blast flash core */}
              <g className="animate-pixel-blast-flash">
                <rect x="10" y="8" width="16" height="8" fill="#7C2232" />
                <rect x="12" y="6" width="12" height="12" fill="#D95336" />
                <rect x="11" y="9" width="14" height="6" fill="#F2B84B" />
                <rect x="14" y="7" width="8" height="10" fill="#F2B84B" />
                <rect x="15" y="9" width="6" height="6" fill="#FFF9D6" />
              </g>

              {/* Rising flat pixel smoke puffs */}
              <rect
                x="12"
                y="12"
                width="5"
                height="4"
                fill="#4E3F63"
                className="animate-pixel-blast-smoke"
                style={{ ['--mx' as string]: '-4px', animationDelay: '90ms' }}
              />
              <rect
                x="19"
                y="12"
                width="5"
                height="4"
                fill="#5A4B6F"
                className="animate-pixel-blast-smoke"
                style={{ ['--mx' as string]: '4px', animationDelay: '120ms' }}
              />
              <rect
                x="15"
                y="10"
                width="6"
                height="5"
                fill="#806D96"
                className="animate-pixel-blast-smoke"
                style={{ ['--mx' as string]: '0px', animationDelay: '60ms' }}
              />

              {/* Flying pixel robot debris chunks */}
              {DEBRIS_PIECES.map((p, idx) => (
                <rect
                  key={`debris-${blastKey}-${idx}`}
                  x={p.x}
                  y={p.y}
                  width={p.w}
                  height={p.h}
                  fill={p.fill}
                  className="animate-pixel-debris"
                  style={{
                    ['--dx' as string]: p.dx,
                    ['--dy' as string]: p.dy,
                    animationDelay: p.delay,
                  }}
                />
              ))}
            </g>
          )}
        </svg>
      </div>

      <div className="relative z-10 font-display text-base font-extrabold leading-tight text-[#F6EFE9]">
        BombParty
      </div>
      <div className="relative z-10 text-xs text-[#C6B9D8] mt-0.5">
        Explosive word game
      </div>
    </button>
  );
}
