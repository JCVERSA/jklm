export function FairgroundBanner() {
  return (
    <div className="relative w-full h-[140px] sm:h-[168px] overflow-hidden bg-[#92CDE8] border-b border-[#6DB486] select-none">
      <svg
        viewBox="0 0 1200 180"
        preserveAspectRatio="xMidYMax slice"
        className="w-full h-full block"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8CCCE9" />
            <stop offset="100%" stopColor="#B8E4F7" />
          </linearGradient>
        </defs>

        {/* Sky & Distant Hills */}
        <rect width="1200" height="180" fill="url(#skyGrad)" />
        <path
          d="M0 132 Q 160 88, 340 122 T 720 118 T 1060 124 T 1200 112 L 1200 180 L 0 180 Z"
          fill="#9ED3E3"
        />
        <path
          d="M0 144 Q 210 108, 440 134 T 880 126 T 1200 138 L 1200 180 L 0 180 Z"
          fill="#8BC4D8"
        />

        {/* Soft Clouds */}
        <g fill="#F4EBD0" opacity="0.88">
          <path d="M125 56 h54 a13 13 0 0 0 0-26 a18 18 0 0 0-34-4 a15 15 0 0 0-20 30 z" />
          <path d="M445 36 h42 a10 10 0 0 0 0-20 a14 14 0 0 0-26-3 a12 12 0 0 0-16 23 z" />
          <path d="M725 46 h52 a12 12 0 0 0 0-24 a17 17 0 0 0-32-4 a14 14 0 0 0-20 28 z" />
          <path d="M1015 32 h40 a10 10 0 0 0 0-20 a14 14 0 0 0-26-2 a12 12 0 0 0-14 22 z" />
        </g>

        {/* Ferris Wheel Silhouette (Left) with Smooth Rotation */}
        <g transform="translate(335, 96)">
          <line x1="0" y1="0" x2="-24" y2="56" stroke="#76AEBE" strokeWidth="4" strokeLinecap="round" />
          <line x1="0" y1="0" x2="24" y2="56" stroke="#76AEBE" strokeWidth="4" strokeLinecap="round" />
          <g className="animate-wheel-spin">
            <circle cx="0" cy="0" r="48" fill="none" stroke="#80B8C9" strokeWidth="3.5" />
            <circle cx="0" cy="0" r="32" fill="none" stroke="#80B8C9" strokeWidth="1.5" />
            {Array.from({ length: 12 }).map((_, i) => {
              const deg = i * 30;
              const rad = (deg * Math.PI) / 180;
              const gx = Math.cos(rad) * 48;
              const gy = Math.sin(rad) * 48;
              return (
                <g key={deg}>
                  <line x1="0" y1="0" x2={gx} y2={gy} stroke="#80B8C9" strokeWidth="1.6" />
                  <rect
                    x={gx - 4}
                    y={gy - 2}
                    width="8"
                    height="7"
                    rx="2"
                    fill="#67A2B4"
                  />
                </g>
              );
            })}
            <circle cx="0" cy="0" r="5" fill="#67A2B4" />
          </g>
        </g>

        {/* Roller Coaster Track (Right) */}
        <g fill="none">
          <path
            d="M 790 156 C 835 80, 880 62, 920 96 C 955 126, 985 110, 1020 84 C 1065 50, 1110 86, 1170 156"
            stroke="#8B7D7B"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line x1="840" y1="95" x2="840" y2="156" stroke="#8B7D7B" strokeWidth="2.5" />
          <line x1="885" y1="74" x2="885" y2="156" stroke="#8B7D7B" strokeWidth="2.5" />
          <line x1="935" y1="106" x2="935" y2="156" stroke="#8B7D7B" strokeWidth="2.5" />
          <line x1="985" y1="105" x2="985" y2="156" stroke="#8B7D7B" strokeWidth="2.5" />
          <line x1="1038" y1="75" x2="1038" y2="156" stroke="#8B7D7B" strokeWidth="2.5" />
          <line x1="1095" y1="86" x2="1095" y2="156" stroke="#8B7D7B" strokeWidth="2.5" />
        </g>

        {/* Festive Streamers & Bunting Flags */}
        <path d="M 0 28 Q 220 74, 520 2" fill="none" stroke="#4FA8D5" strokeWidth="5" />
        <path d="M 670 2 Q 920 74, 1200 22" fill="none" stroke="#E471AC" strokeWidth="5" />
        <path d="M 0 58 Q 280 96, 540 10" fill="none" stroke="#F0A543" strokeWidth="2.5" />
        <path d="M 655 10 Q 930 96, 1200 50" fill="none" stroke="#715CC8" strokeWidth="2.5" />

        {/* Bunting Triangles Left */}
        {[
          { x: 24, y: 63, c: '#E63961' },
          { x: 64, y: 68, c: '#F4C430' },
          { x: 104, y: 71, c: '#38A3E0' },
          { x: 144, y: 73, c: '#4EC26B' },
          { x: 184, y: 72, c: '#E63961' },
          { x: 224, y: 70, c: '#F4C430' },
          { x: 264, y: 67, c: '#38A3E0' },
          { x: 304, y: 62, c: '#4EC26B' },
          { x: 344, y: 56, c: '#E63961' },
          { x: 384, y: 49, c: '#F4C430' },
          { x: 424, y: 40, c: '#38A3E0' },
          { x: 464, y: 30, c: '#4EC26B' },
          { x: 504, y: 20, c: '#E63961' },
        ].map((flag, i) => (
          <polygon
            key={`fl-${i}`}
            points={`${flag.x - 8},${flag.y} ${flag.x + 8},${flag.y - 2} ${flag.x + 1},${flag.y + 15}`}
            fill={flag.c}
          />
        ))}

        {/* Bunting Triangles Right */}
        {[
          { x: 696, y: 22, c: '#F4C430' },
          { x: 736, y: 32, c: '#38A3E0' },
          { x: 776, y: 41, c: '#4EC26B' },
          { x: 816, y: 49, c: '#E63961' },
          { x: 856, y: 56, c: '#F4C430' },
          { x: 896, y: 61, c: '#38A3E0' },
          { x: 936, y: 65, c: '#4EC26B' },
          { x: 976, y: 67, c: '#E63961' },
          { x: 1016, y: 68, c: '#F4C430' },
          { x: 1056, y: 67, c: '#38A3E0' },
          { x: 1096, y: 64, c: '#4EC26B' },
          { x: 1136, y: 60, c: '#E63961' },
          { x: 1176, y: 54, c: '#F4C430' },
        ].map((flag, i) => (
          <polygon
            key={`fr-${i}`}
            points={`${flag.x - 8},${flag.y - 2} ${flag.x + 8},${flag.y} ${flag.x - 1},${flag.y + 15}`}
            fill={flag.c}
          />
        ))}

        {/* Meadow Turf */}
        <rect x="0" y="148" width="1200" height="32" fill="#63CD82" />
        <ellipse cx="600" cy="176" rx="76" ry="8" fill="#D4A66A" />

        {/* Trees & Bushes */}
        <g fill="#41AF3F">
          <ellipse cx="78" cy="144" rx="28" ry="16" />
          <ellipse cx="145" cy="142" rx="34" ry="20" />
          <ellipse cx="204" cy="146" rx="22" ry="14" />
          <ellipse cx="890" cy="148" rx="24" ry="13" />
          <ellipse cx="945" cy="144" rx="36" ry="18" />
          <ellipse cx="1015" cy="146" rx="24" ry="14" />
          <ellipse cx="1115" cy="146" rx="26" ry="15" />
        </g>
        {/* Pine Trees on Outer Edges */}
        <g transform="translate(26, 98)">
          <rect x="11" y="42" width="6" height="16" fill="#6E4E37" />
          <polygon points="14,0 2,24 26,24" fill="#3EA73D" />
          <polygon points="14,14 0,44 28,44" fill="#359534" />
        </g>
        <g transform="translate(1148, 96)">
          <rect x="11" y="44" width="6" height="16" fill="#6E4E37" />
          <polygon points="14,0 2,26 26,26" fill="#3EA73D" />
          <polygon points="14,15 0,46 28,46" fill="#359534" />
        </g>

        {/* Central Striped Carnival Tent */}
        <g transform="translate(600, 152)">
          {/* Guy ropes */}
          <line x1="-102" y1="-34" x2="-154" y2="2" stroke="#4D3D88" strokeWidth="2" />
          <line x1="102" y1="-34" x2="154" y2="2" stroke="#4D3D88" strokeWidth="2" />

          {/* Flagpole & waving pennant */}
          <line x1="0" y1="-124" x2="0" y2="-152" stroke="#534296" strokeWidth="3" />
          <g transform="translate(1, -150)" className="animate-flag-wave">
            <polygon points="0,0 32,7 0,15" fill="#EF3C69" />
          </g>

          {/* Tent Body */}
          <path d="M -108 -34 L -102 10 L 102 10 L 108 -34 Z" fill="#6A57B8" />
          <path d="M -72 -34 L -68 10 L -34 10 L -36 -34 Z" fill="#B5A7E9" />
          <path d="M -14 -34 L -14 10 L 14 10 L 14 -34 Z" fill="#B5A7E9" />
          <path d="M 36 -34 L 34 10 L 68 10 L 72 -34 Z" fill="#B5A7E9" />

          {/* Tent Canopy */}
          <path d="M 0 -126 C -26 -82, -72 -56, -118 -32 L 118 -32 C 72 -56, 26 -82, 0 -126 Z" fill="#7C69C9" />
          <path d="M 0 -126 C -16 -84, -44 -56, -78 -32 L -44 -32 C -24 -58, -10 -86, 0 -126 Z" fill="#C4B8F1" />
          <path d="M 0 -126 C -6 -84, -14 -56, -18 -32 L 18 -32 C 14 -56, 6 -84, 0 -126 Z" fill="#C4B8F1" />
          <path d="M 0 -126 C 10 -86, 24 -58, 44 -32 L 78 -32 C 44 -56, 16 -84, 0 -126 Z" fill="#C4B8F1" />

          {/* Dark Tent Entrance */}
          <path d="M -24 10 L -20 -18 C -20 -26, 20 -26, 20 -18 L 24 10 Z" fill="#3B2D6D" />
          <path d="M -16 10 L -14 -14 C -14 -19, 14 -19, 14 -14 L 16 10 Z" fill="#231947" />
        </g>
      </svg>
    </div>
  );
}
