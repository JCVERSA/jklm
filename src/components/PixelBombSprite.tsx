import type { FuseUrgency } from '../shared/types';

interface PixelBombSpriteProps {
  mode: 'idle' | 'active';
  urgency?: FuseUrgency;
  isMyTurn?: boolean;
  progress?: number; // 0..1 remaining fuse ratio for pixel ring
  showRing?: boolean;
  className?: string;
}

const TOTAL_RING_PIPS = 24;

/**
 * Hand-crafted stepped Dusk Voxel pixel bomb (32x32 grid) matching the lobby palette.
 * Includes animated stepped fuse spark, rising embers, bevel highlights, rivets,
 * and an optional pixel-segmented fuse progress ring.
 */
export function PixelBombSprite({
  mode,
  urgency = 'calm',
  isMyTurn = false,
  progress = 1,
  showRing = false,
  className = 'w-full h-full',
}: PixelBombSpriteProps) {
  const isCritical = mode === 'active' && urgency === 'critical';
  const isWarm = mode === 'active' && urgency === 'warm';

  const outlineColor = isCritical
    ? '#4A0F1F'
    : isMyTurn && mode === 'active'
      ? '#0F3638'
      : '#0E091A';

  const rimColor = isCritical
    ? '#FB7185'
    : isMyTurn && mode === 'active'
      ? '#4BB8B2'
      : isWarm
        ? '#F2B84B'
        : '#4E3F77';

  const rimLight = isCritical
    ? '#FFC1CB'
    : isMyTurn && mode === 'active'
      ? '#A8FFF6'
      : isWarm
        ? '#FFE488'
        : '#7D6BA8';

  const bodyMain = isCritical ? '#2C1427' : '#211837';
  const bodyShade = isCritical ? '#1D0C19' : '#161026';
  const bodyInner = isCritical ? '#38182E' : '#292044';

  const sparkOuter = isCritical ? '#FB7185' : '#E87A24';
  const sparkMid = isCritical ? '#FFE488' : '#F2B84B';
  const sparkCore = '#FFF9D6';

  const sparkClassA = isCritical ? 'animate-pixel-spark-a-fast' : 'animate-pixel-spark-a';
  const sparkClassB = isCritical ? 'animate-pixel-spark-b-fast' : 'animate-pixel-spark-b';

  const ringActiveColor = isCritical
    ? '#FB7185'
    : isWarm
      ? '#F2B84B'
      : '#4BB8B2';

  const clampedProgress = Math.max(0, Math.min(1, progress));
  const litPips = Math.ceil(clampedProgress * TOTAL_RING_PIPS);

  return (
    <svg
      viewBox="0 0 36 40"
      className={`${className} block [shape-rendering:crispEdges] drop-shadow-[0_10px_18px_rgba(8,4,18,0.68)]`}
      aria-hidden="true"
    >
      {/* Optional segmented pixel-pip fuse progress ring (exact 4-way quadrant symmetry) */}
      {showRing && (
        <g>
          {Array.from({ length: TOTAL_RING_PIPS }).map((_, i) => {
            const angle = (i / TOTAL_RING_PIPS) * Math.PI * 2 - Math.PI / 2;
            const px = Math.round(18 + Math.cos(angle) * 16) - 1;
            const py = Math.round(21 + Math.sin(angle) * 16) - 1;
            const lit = i < litPips;
            return (
              <rect
                key={i}
                x={px}
                y={py}
                width="2"
                height="2"
                fill={lit ? ringActiveColor : '#2B2046'}
                opacity={lit ? 1 : 0.72}
              />
            );
          })}
        </g>
      )}

      {/* Ground contact shadow for idle waiting bomb */}
      {mode === 'idle' && (
        <g transform="translate(1, 0.5)">
          <rect x="11" y="33" width="12" height="1" fill="#0E091A" opacity="0.65" />
          <rect x="13" y="34" width="8" height="1" fill="#0E091A" opacity="0.4" />
        </g>
      )}

      {/* Animated stepped bomb body group */}
      <g transform="translate(1, 0.5)">
        <g className={mode === 'idle' ? 'animate-pixel-bomb-hover' : undefined}>
        {/* Stepped Pixel Collar / Cap */}
        <rect x="14" y="8" width="6" height="1" fill={outlineColor} />
        <rect x="13" y="9" width="8" height="2" fill={outlineColor} />
        <rect x="14" y="9" width="6" height="1" fill="#5D4B85" />
        <rect x="14" y="10" width="6" height="1" fill="#3B2E59" />
        {/* Tiny brass collar rivet pixels */}
        <rect x="14" y="9" width="1" height="1" fill="#F2B84B" />
        <rect x="19" y="9" width="1" height="1" fill="#F2B84B" />

        {/* Stepped Pixel Fuse Cord curving up-right */}
        <rect x="19" y="7" width="2" height="2" fill="#7D4F2F" />
        <rect x="20" y="6" width="2" height="1" fill="#B07950" />
        <rect x="21" y="5" width="2" height="2" fill="#7D4F2F" />
        <rect x="22" y="4" width="2" height="1" fill="#F2B84B" />
        <rect x="23" y="3" width="2" height="2" fill="#B07950" />
        <rect x="24" y="4" width="1" height="1" fill="#F2B84B" />

        {/* Rising tiny pixel embers from fuse tip */}
        <rect
          x="26"
          y="2"
          width="1"
          height="1"
          fill={sparkMid}
          className="animate-fire-spark"
        />
        <rect
          x="24"
          y="1"
          width="1"
          height="1"
          fill={sparkCore}
          className="animate-fire-spark"
          style={{ animationDelay: '0.6s' }}
        />

        {/* Animated Pixel Sparkler — Frame A (plus starburst) */}
        <g className={sparkClassA}>
          <rect x="25" y="1" width="1" height="1" fill={sparkOuter} />
          <rect x="25" y="5" width="1" height="1" fill={sparkOuter} />
          <rect x="23" y="3" width="1" height="1" fill={sparkOuter} />
          <rect x="27" y="3" width="1" height="1" fill={sparkOuter} />
          <rect x="24" y="2" width="3" height="3" fill={sparkMid} />
          <rect x="25" y="3" width="1" height="1" fill={sparkCore} />
        </g>

        {/* Animated Pixel Sparkler — Frame B (diagonal X burst) */}
        <g className={sparkClassB}>
          <rect x="23" y="1" width="1" height="1" fill={sparkMid} />
          <rect x="27" y="1" width="1" height="1" fill={sparkMid} />
          <rect x="23" y="5" width="1" height="1" fill={sparkMid} />
          <rect x="27" y="5" width="1" height="1" fill={sparkMid} />
          <rect x="25" y="2" width="1" height="3" fill={sparkOuter} />
          <rect x="24" y="3" width="3" height="1" fill={sparkOuter} />
          <rect x="25" y="3" width="1" height="1" fill={sparkCore} />
        </g>

        {/* Chunky Stepped Voxel Bomb Sphere — Outer Dark Outline */}
        <rect x="12" y="10" width="10" height="1" fill={outlineColor} />
        <rect x="10" y="11" width="14" height="1" fill={outlineColor} />
        <rect x="8" y="12" width="18" height="2" fill={outlineColor} />
        <rect x="7" y="14" width="20" height="2" fill={outlineColor} />
        <rect x="6" y="16" width="22" height="9" fill={outlineColor} />
        <rect x="7" y="25" width="20" height="2" fill={outlineColor} />
        <rect x="8" y="27" width="18" height="2" fill={outlineColor} />
        <rect x="10" y="29" width="14" height="1" fill={outlineColor} />
        <rect x="12" y="30" width="10" height="1" fill={outlineColor} />

        {/* Colored Inner Rim Ring (reactive to turn/urgency) */}
        <rect x="12" y="11" width="10" height="1" fill={rimColor} />
        <rect x="10" y="12" width="14" height="1" fill={rimColor} />
        <rect x="9" y="13" width="16" height="1" fill={rimColor} />
        <rect x="8" y="14" width="18" height="2" fill={rimColor} />
        <rect x="7" y="16" width="20" height="9" fill={rimColor} />
        <rect x="8" y="25" width="18" height="2" fill={rimColor} />
        <rect x="9" y="27" width="16" height="1" fill={rimColor} />
        <rect x="10" y="28" width="14" height="1" fill={rimColor} />
        <rect x="12" y="29" width="10" height="1" fill={rimColor} />

        {/* Matte Dusk Body Fill */}
        <rect x="12" y="12" width="10" height="1" fill={bodyMain} />
        <rect x="10" y="13" width="14" height="1" fill={bodyMain} />
        <rect x="9" y="14" width="16" height="2" fill={bodyMain} />
        <rect x="8" y="16" width="18" height="9" fill={bodyMain} />
        <rect x="9" y="25" width="16" height="2" fill={bodyMain} />
        <rect x="10" y="27" width="14" height="1" fill={bodyMain} />
        <rect x="12" y="28" width="10" height="1" fill={bodyMain} />

        {/* Slightly lighter central faceplate for ultra-crisp syllable readability */}
        <rect x="10" y="15" width="14" height="10" fill={bodyInner} />
        <rect x="11" y="14" width="12" height="12" fill={bodyInner} />

        {/* Bottom-right shadow bevel inside bomb */}
        <rect x="24" y="17" width="2" height="8" fill={bodyShade} />
        <rect x="23" y="25" width="2" height="2" fill={bodyShade} />
        <rect x="12" y="27" width="11" height="1" fill={bodyShade} />
        <rect x="14" y="28" width="8" height="1" fill={bodyShade} />

        {/* Subtle Top-Left Stepped Voxel Specular Highlight */}
        <rect x="12" y="12" width="4" height="1" fill={rimLight} opacity="0.65" />
        <rect x="10" y="13" width="3" height="1" fill={rimLight} opacity="0.72" />
        <rect x="9" y="14" width="2" height="2" fill={rimLight} opacity="0.65" />
        <rect x="9" y="17" width="1" height="2" fill={rimLight} opacity="0.4" />
        {/* Tiny blinking pixel glint dot */}
        <rect
          x="11"
          y="14"
          width="1"
          height="1"
          fill="#F4ECE6"
          className="animate-pixel-step"
        />

        {/* Decorative Dusk Voxel belt studs at left/right equators */}
        <rect x="8" y="20" width="1" height="1" fill={rimColor} />
        <rect x="25" y="20" width="1" height="1" fill={rimColor} />

        {/* Idle decorative tiny pixel skull/spark mark in center (only when waiting) */}
        {mode === 'idle' && (
          <g opacity="0.9">
            <rect x="16" y="18" width="2" height="1" fill="#F2B84B" className="animate-pixel-step" />
            <rect x="15" y="19" width="4" height="2" fill="#F2B84B" className="animate-pixel-step" />
            <rect x="16" y="21" width="2" height="1" fill="#F2B84B" className="animate-pixel-step" />
            <rect x="16" y="19" width="2" height="2" fill="#FFF6C8" className="animate-pixel-step" />
          </g>
        )}
        </g>
      </g>
    </svg>
  );
}

interface PixelTurnArrowProps {
  isMyTurn: boolean;
  urgency?: FuseUrgency;
}

/**
 * Stepped pixel-art Dusk Voxel spear arrow pointing toward the active player.
 */
export function PixelTurnArrow({ isMyTurn, urgency = 'calm' }: PixelTurnArrowProps) {
  const isCritical = urgency === 'critical';
  const outline = isCritical ? '#4A0F1F' : isMyTurn ? '#0F3638' : '#0E091A';
  const body = isCritical ? '#FB7185' : isMyTurn ? '#FFE488' : '#F2B84B';
  const shade = isCritical ? '#C93A52' : isMyTurn ? '#D99B26' : '#C98924';
  const highlight = isCritical ? '#FFD1DA' : isMyTurn ? '#FFFFFF' : '#FFF6C8';
  const collar = isMyTurn ? '#4BB8B2' : isCritical ? '#FFF6C8' : '#8C6282';

  return (
    <svg
      viewBox="0 0 60 60"
      className="w-full h-full block [shape-rendering:crispEdges] drop-shadow-[0_4px_8px_rgba(8,4,18,0.72)]"
      aria-hidden="true"
    >
      {/* Shaft dark outline */}
      <rect x="27" y="12" width="6" height="39" fill={outline} />

      {/* Tail fletching behind the bomb */}
      <rect x="25" y="48" width="10" height="3" fill={outline} />
      <rect x="26" y="49" width="8" height="2" fill={shade} />
      <rect x="27" y="49" width="6" height="1" fill={body} />
      <rect x="28" y="47" width="4" height="2" fill={collar} />

      {/* Shaft body bevel */}
      <rect x="28" y="12" width="4" height="36" fill={body} />
      <rect x="31" y="12" width="1" height="36" fill={shade} />
      <rect x="29" y="12" width="1" height="36" fill={highlight} />

      {/* Animated marching energy chevron pixels pointing upward */}
      <g className="animate-pixel-arrow-chevron">
        <rect x="29" y="14" width="2" height="1" fill={highlight} />
        <rect x="28" y="15" width="1" height="1" fill={collar} />
        <rect x="31" y="15" width="1" height="1" fill={collar} />
      </g>
      <g className="animate-pixel-arrow-chevron" style={{ animationDelay: '0.28s' }}>
        <rect x="29" y="17" width="2" height="1" fill={highlight} />
        <rect x="28" y="18" width="1" height="1" fill={collar} />
        <rect x="31" y="18" width="1" height="1" fill={collar} />
      </g>

      {/* Stepped pixel spear arrowhead */}
      <rect x="29" y="2" width="2" height="2" fill={outline} />
      <rect x="27" y="4" width="6" height="2" fill={outline} />
      <rect x="25" y="6" width="10" height="2" fill={outline} />
      <rect x="23" y="8" width="14" height="2" fill={outline} />
      <rect x="21" y="10" width="18" height="3" fill={outline} />
      <rect x="23" y="13" width="14" height="1" fill={outline} />

      {/* Arrowhead fill */}
      <rect x="29" y="4" width="2" height="2" fill={body} />
      <rect x="27" y="6" width="6" height="2" fill={body} />
      <rect x="25" y="8" width="10" height="2" fill={body} />
      <rect x="23" y="10" width="14" height="2" fill={body} />

      {/* Arrowhead bevel highlights & shade */}
      <rect x="29" y="4" width="1" height="7" fill={highlight} />
      <rect x="27" y="6" width="2" height="2" fill={highlight} />
      <rect x="25" y="8" width="2" height="2" fill={highlight} />
      <rect x="33" y="8" width="2" height="2" fill={shade} />
      <rect x="34" y="10" width="3" height="2" fill={shade} />

      {/* Accent collar bar right below arrowhead */}
      <rect x="27" y="12" width="6" height="1" fill={collar} />
    </svg>
  );
}
