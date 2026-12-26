export function PixelSectionDivider() {
  return (
    <div
      className="relative z-10 w-full h-[14px] overflow-hidden select-none pointer-events-none bg-[#161124]"
      aria-hidden="true"
    >
      {/* Seamless stepped scrolling square-pixel Bayer dither transition (#1B142C -> #161124) */}
      <div className="absolute inset-y-0 left-0 w-[calc(100%+64px)] animate-pixel-seam-drift">
        <svg
          className="w-full h-full block [shape-rendering:crispEdges]"
          width="100%"
          height="14"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern
              id="dusk-pixel-seam"
              x="0"
              y="0"
              width="64"
              height="14"
              patternUnits="userSpaceOnUse"
            >
              {/* Top band matching Section 1 (#1B142C) */}
              <rect x="0" y="0" width="64" height="2" fill="#1B142C" />

              {/* Lower background matching Section 2 (#161124) */}
              <rect x="0" y="2" width="64" height="12" fill="#161124" />

              {/* Stepped violet seam ridge echoing dusk voxel terrain */}
              <rect x="0" y="2" width="64" height="2" fill="#382C58" />
              <rect x="6" y="0" width="4" height="2" fill="#382C58" />
              <rect x="18" y="4" width="6" height="2" fill="#382C58" />
              <rect x="34" y="0" width="6" height="2" fill="#382C58" />
              <rect x="48" y="4" width="4" height="2" fill="#382C58" />

              {/* Subtle top bevel highlight pixels on ridge */}
              <rect x="8" y="2" width="6" height="2" fill="#4A3B73" />
              <rect x="26" y="2" width="4" height="2" fill="#4A3B73" />
              <rect x="42" y="2" width="4" height="2" fill="#4A3B73" />
              <rect x="56" y="2" width="4" height="2" fill="#4A3B73" />

              {/* Row 4-6: transitioning #1B142C blocks */}
              <rect x="0" y="4" width="6" height="2" fill="#1B142C" />
              <rect x="10" y="4" width="6" height="2" fill="#1B142C" />
              <rect x="26" y="4" width="6" height="2" fill="#1B142C" />
              <rect x="36" y="4" width="8" height="2" fill="#1B142C" />
              <rect x="54" y="4" width="6" height="2" fill="#1B142C" />

              {/* Row 6-8: crisp 2x2 Bayer checkerboard dither */}
              <rect x="2" y="6" width="2" height="2" fill="#1B142C" />
              <rect x="6" y="6" width="2" height="2" fill="#1B142C" />
              <rect x="14" y="6" width="2" height="2" fill="#1B142C" />
              <rect x="20" y="6" width="2" height="2" fill="#2A2044" />
              <rect x="24" y="6" width="2" height="2" fill="#1B142C" />
              <rect x="30" y="6" width="2" height="2" fill="#1B142C" />
              <rect x="38" y="6" width="2" height="2" fill="#1B142C" />
              <rect x="44" y="6" width="2" height="2" fill="#1B142C" />
              <rect x="50" y="6" width="2" height="2" fill="#2A2044" />
              <rect x="56" y="6" width="2" height="2" fill="#1B142C" />
              <rect x="60" y="6" width="2" height="2" fill="#1B142C" />

              {/* Row 8-10: sparse stepped tail pixels */}
              <rect x="8" y="8" width="2" height="2" fill="#241B3B" />
              <rect x="28" y="8" width="2" height="2" fill="#241B3B" />
              <rect x="42" y="8" width="2" height="2" fill="#241B3B" />
              <rect x="58" y="8" width="2" height="2" fill="#241B3B" />

              {/* Discrete dusk sparkle dots */}
              <rect x="16" y="8" width="2" height="2" fill="#2D8E8C" opacity="0.45" />
              <rect x="48" y="10" width="2" height="2" fill="#382C58" opacity="0.7" />
            </pattern>
          </defs>
          <rect x="0" y="0" width="100%" height="14" fill="url(#dusk-pixel-seam)" />
        </svg>
      </div>

      {/* Traveling flat pixel sparks gliding along the seam ridge */}
      <div className="absolute top-[2px] flex items-center animate-pixel-spark-right">
        <span className="w-[4px] h-[2px] bg-[#D97B18]/45" />
        <span className="w-[4px] h-[2px] bg-[#F2B84B]" />
        <span className="w-[4px] h-[2px] bg-[#FFF6C8]" />
      </div>
      <div
        className="absolute top-[2px] flex items-center animate-pixel-spark-left"
        style={{ animationDelay: '-3.5s' }}
      >
        <span className="w-[4px] h-[2px] bg-[#A8FFF6]" />
        <span className="w-[4px] h-[2px] bg-[#4BB8B2]" />
        <span className="w-[4px] h-[2px] bg-[#2D8E8C]/45" />
      </div>

      {/* Tiny centered stepped pixel jewel with symmetric heartbeat pulse */}
      <div className="absolute inset-x-0 top-[2px] flex items-center justify-center gap-[2px]">
        <span
          className="w-[2px] h-[2px] bg-[#4BB8B2] animate-pixel-jewel-wave"
          style={{ animationDelay: '0.6s' }}
        />
        <span className="w-[4px] h-[2px] bg-[#2D8E8C]" />
        <span
          className="w-[4px] h-[2px] bg-[#4BB8B2] animate-pixel-jewel-wave"
          style={{ animationDelay: '0.25s' }}
        />
        <span className="w-[4px] h-[4px] bg-[#F2B84B] -mt-[1px] animate-pixel-step" />
        <span
          className="w-[4px] h-[2px] bg-[#4BB8B2] animate-pixel-jewel-wave"
          style={{ animationDelay: '0.25s' }}
        />
        <span className="w-[4px] h-[2px] bg-[#2D8E8C]" />
        <span
          className="w-[2px] h-[2px] bg-[#4BB8B2] animate-pixel-jewel-wave"
          style={{ animationDelay: '0.6s' }}
        />
      </div>
    </div>
  );
}
