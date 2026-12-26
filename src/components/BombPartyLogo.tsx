export function BombPartyLogo() {
  return (
    <div className="w-full max-w-[490px] px-4 select-none">
      <svg
        viewBox="0 0 640 210"
        className="w-full h-auto drop-shadow-[0_12px_22px_rgba(8,4,18,0.58)]"
        role="img"
        aria-label="BombParty"
      >
        <defs>
          <linearGradient id="bpSilver" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F8F3EE" />
            <stop offset="55%" stopColor="#E5DCF0" />
            <stop offset="100%" stopColor="#B8ABC9" />
          </linearGradient>
          <linearGradient id="bpGold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFF5D6" />
            <stop offset="55%" stopColor="#F7D07A" />
            <stop offset="100%" stopColor="#E09F36" />
          </linearGradient>
          <linearGradient id="bpArrow" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#2D8E8C" />
            <stop offset="100%" stopColor="#4BB8B2" />
          </linearGradient>
        </defs>

        {/* Diagonal Arrow Spear Behind Bomb (beveled teal spear matching pixel turn arrow) */}
        <g>
          <path
            d="M 188 184 L 106 58 L 93 66 L 96 22 L 136 40 L 122 48 L 204 174 L 195 173 Z"
            fill="url(#bpArrow)"
            stroke="#0E091A"
            strokeWidth="7"
            strokeLinejoin="miter"
          />
          <rect x="98" y="34" width="6" height="6" fill="#A8FFF6" className="animate-pixel-step" />
          <rect x="112" y="54" width="5" height="5" fill="#F2B84B" className="animate-pixel-step" style={{ animationDelay: '0.35s' }} />
        </g>

        {/* "B" */}
        <text
          x="36"
          y="148"
          fontFamily="'Bricolage Grotesque', system-ui, sans-serif"
          fontWeight="800"
          fontSize="94"
          fill="url(#bpSilver)"
          stroke="#130D22"
          strokeWidth="12"
          paintOrder="stroke fill"
          strokeLinejoin="round"
        >
          B
        </text>

        {/* Bomb as the "O" */}
        <g transform="translate(148, 118)">
          {/* Fuse & Spark */}
          <path
            d="M 12 -32 C 16 -46, 26 -50, 32 -44"
            fill="none"
            stroke="#130D22"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d="M 12 -32 C 16 -46, 26 -50, 32 -44"
            fill="none"
            stroke="#F2B84B"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <rect
            x="2"
            y="-40"
            width="16"
            height="10"
            rx="2.5"
            transform="rotate(20 10 -35)"
            fill="#3F3163"
            stroke="#130D22"
            strokeWidth="4"
          />
          {/* Animated Stepped Pixel Fuse Spark */}
          <g className="animate-pixel-spark-a">
            <rect x="28" y="-58" width="12" height="12" fill="#E87A24" />
            <rect x="30" y="-56" width="8" height="8" fill="#F2B84B" />
            <rect x="22" y="-54" width="6" height="4" fill="#F2B84B" />
            <rect x="40" y="-54" width="6" height="4" fill="#F2B84B" />
            <rect x="32" y="-64" width="4" height="6" fill="#F2B84B" />
            <rect x="32" y="-54" width="4" height="4" fill="#FFF9D6" />
          </g>
          <g className="animate-pixel-spark-b">
            <rect x="24" y="-62" width="6" height="6" fill="#F2B84B" />
            <rect x="38" y="-62" width="6" height="6" fill="#F2B84B" />
            <rect x="24" y="-44" width="6" height="6" fill="#F2B84B" />
            <rect x="38" y="-44" width="6" height="6" fill="#F2B84B" />
            <rect x="30" y="-56" width="8" height="8" fill="#E87A24" />
            <rect x="32" y="-54" width="4" height="4" fill="#FFF9D6" />
          </g>

          {/* Bomb Sphere */}
          <circle cx="0" cy="0" r="37" fill="#1D1531" stroke="#0E091A" strokeWidth="6" />
          <circle cx="0" cy="0" r="30" fill="#271D42" />
          <rect x="-20" y="-18" width="8" height="6" fill="#9B86C9" opacity="0.55" />
          <rect x="-12" y="-22" width="6" height="4" fill="#F4ECE6" opacity="0.7" className="animate-pixel-step" />
        </g>

        {/* "MB" */}
        <text
          x="192"
          y="148"
          fontFamily="'Bricolage Grotesque', system-ui, sans-serif"
          fontWeight="800"
          fontSize="94"
          letterSpacing="-2"
          fill="url(#bpSilver)"
          stroke="#130D22"
          strokeWidth="12"
          paintOrder="stroke fill"
          strokeLinejoin="round"
        >
          MB
        </text>

        {/* Teal Balloon above PARTY */}
        <g transform="translate(425, 62) rotate(6)">
          <path d="M 0 26 Q 4 36, -2 46" fill="none" stroke="#130D22" strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="0" cy="0" rx="18" ry="23" fill="#2D8E8C" stroke="#130D22" strokeWidth="5" />
          <ellipse cx="-6" cy="-8" rx="4" ry="8" transform="rotate(-18 -6 -8)" fill="rgba(255,255,255,0.32)" />
        </g>

        {/* "PARTY" slightly tilted */}
        <g transform="translate(332, 146) rotate(-3)">
          <text
            x="0"
            y="0"
            fontFamily="'Bricolage Grotesque', system-ui, sans-serif"
            fontWeight="800"
            fontSize="84"
            letterSpacing="-2"
            fill="url(#bpGold)"
            stroke="#130D22"
            strokeWidth="12"
            paintOrder="stroke fill"
            strokeLinejoin="round"
          >
            PARTY
          </text>
        </g>

        {/* Mauve-Rose Balloon */}
        <g transform="translate(306, 152) rotate(-14)">
          <path d="M 0 24 Q 4 35, 10 44" fill="none" stroke="#130D22" strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="0" cy="0" rx="17" ry="22" fill="#B55B7E" stroke="#130D22" strokeWidth="5" />
          <ellipse cx="-5" cy="-8" rx="3.8" ry="7.5" transform="rotate(-15 -5 -8)" fill="rgba(255,255,255,0.28)" />
        </g>

        {/* Amber Balloon on Right */}
        <g transform="translate(578, 124) rotate(8)">
          <path
            d="M 0 24 C -4 36, -14 40, -24 38"
            fill="none"
            stroke="#130D22"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <ellipse cx="0" cy="0" rx="18" ry="23" fill="#F2B84B" stroke="#130D22" strokeWidth="5" />
          <ellipse cx="-5" cy="-8" rx="4" ry="8" transform="rotate(-15 -5 -8)" fill="rgba(255,255,255,0.3)" />
        </g>
      </svg>
    </div>
  );
}
