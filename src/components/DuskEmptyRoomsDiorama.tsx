interface DuskEmptyRoomsDioramaProps {
  hasFilterQuery: boolean;
  embedded?: boolean;
  onStartPublicRoom: () => void;
}

export function DuskEmptyRoomsDiorama({
  hasFilterQuery,
  embedded = false,
  onStartPublicRoom,
}: DuskEmptyRoomsDioramaProps) {
  return (
    <div
      className={
        embedded
          ? 'rounded-md bg-[#1A132C] border-2 border-[#382C59] px-6 py-8 text-center flex flex-col items-center'
          : 'rounded-lg voxel-panel border-dashed border-[#4A3B73] px-6 py-8 text-center flex flex-col items-center'
      }
    >
      {/* Cozy Animated Pixel Sign & Dusk Campfire Diorama */}
      <div className="w-28 h-16 mb-3 relative" aria-hidden="true">
        <svg
          viewBox="0 0 56 32"
          className="w-full h-full block [shape-rendering:crispEdges]"
        >
          {/* Wooden sign */}
          <rect x="13" y="16" width="2" height="9" fill="#54341F" />
          <rect x="8" y="8" width="12" height="8" fill="#422716" />
          <rect x="9" y="9" width="10" height="6" fill="#94623D" />
          <rect x="9" y="9" width="10" height="1" fill="#B07950" />
          <rect x="9" y="12" width="10" height="1" fill="#7D4F2F" />

          {/* Small stone & log campfire */}
          <rect x="33" y="23" width="10" height="2" fill="#4B241D" />
          <rect x="34" y="22" width="8" height="2" fill="#6B452C" />
          <rect x="32" y="24" width="3" height="1" fill="#574B70" />
          <rect x="41" y="24" width="3" height="1" fill="#574B70" />

          {/* Grassy voxel ledge */}
          <rect x="4" y="25" width="48" height="2" fill="#799144" />
          <rect x="4" y="27" width="48" height="1" fill="#536731" />
          <rect x="5" y="28" width="46" height="4" fill="#5F3227" />
          <rect x="10" y="29" width="6" height="2" fill="#723F32" />
          <rect x="38" y="28" width="5" height="2" fill="#4B241D" />
        </svg>

        {/* Animated flickering campfire flame, smoke wisps, bounce light, fireflies & sparks */}
        <svg
          viewBox="0 0 56 32"
          className="absolute inset-0 w-full h-full block [shape-rendering:crispEdges]"
        >
          {/* Rising curling pixel smoke wisps */}
          <rect
            x="37"
            y="12"
            width="2"
            height="1"
            fill="#6D5E8C"
            className="animate-smoke-rise"
          />
          <rect
            x="38"
            y="11"
            width="3"
            height="1"
            fill="#564873"
            className="animate-smoke-rise"
            style={{ animationDelay: '0.9s' }}
          />
          <rect
            x="36"
            y="12"
            width="2"
            height="1"
            fill="#8373A3"
            className="animate-smoke-rise"
            style={{ animationDelay: '1.8s' }}
          />

          {/* Subtle stepped night stars */}
          <rect x="23" y="4" width="1" height="1" fill="#C9A8BD" className="animate-pixel-step" />
          <rect x="46" y="6" width="1" height="1" fill="#FFE28A" className="animate-pixel-step" style={{ animationDelay: '0.7s' }} />

          {/* Tiny warm bounce light hitting the wooden sign edge & nearby grass/stones */}
          <g className="animate-fire-bounce">
            <rect x="19" y="9" width="1" height="6" fill="#F2B84B" />
            <rect x="14" y="16" width="1" height="4" fill="#B07950" />
            <rect x="27" y="25" width="18" height="1" fill="#9FB85C" />
            <rect x="33" y="24" width="2" height="1" fill="#8C78AA" />
            <rect x="41" y="24" width="2" height="1" fill="#8C78AA" />
          </g>

          {/* Warm stepped ember aura */}
          <g className="animate-fire-glow">
            <rect x="32" y="16" width="12" height="7" fill="#E87A24" opacity="0.2" />
            <rect x="34" y="14" width="8" height="8" fill="#F2B84B" opacity="0.16" />
          </g>

          {/* Swaying grass tufts beside sign & fire */}
          <g className="animate-grass-sway">
            <rect x="6" y="24" width="1" height="1" fill="#8CA852" />
            <rect x="22" y="24" width="1" height="1" fill="#799144" />
          </g>
          <g className="animate-grass-sway" style={{ animationDelay: '0.8s' }}>
            <rect x="47" y="24" width="1" height="1" fill="#8CA852" />
            <rect x="49" y="24" width="1" height="1" fill="#E8A4B4" />
          </g>

          {/* Outer dancing crimson/orange-amber flame anchored to logs */}
          <g className="animate-ember-flicker">
            <rect x="34" y="19" width="8" height="3" fill="#B83B24" />
            <rect x="35" y="17" width="6" height="5" fill="#D95326" />
            <rect x="36" y="15" width="4" height="7" fill="#E87A24" />
            <rect x="35" y="15" width="1" height="2" fill="#F2B84B" />
            <rect x="37" y="13" width="2" height="3" fill="#F2B84B" />
          </g>

          {/* Secondary licking flame tongue */}
          <g className="animate-ember-flicker" style={{ animationDelay: '0.32s' }}>
            <rect x="39" y="16" width="2" height="4" fill="#F2942E" />
            <rect x="40" y="14" width="1" height="2" fill="#FFE28A" />
          </g>

          {/* Bright pulsing flame core */}
          <g className="animate-fire-core">
            <rect x="37" y="17" width="2" height="5" fill="#F2B84B" />
            <rect x="37" y="19" width="2" height="3" fill="#FFF3B8" />
            <rect x="38" y="18" width="1" height="2" fill="#FFFFFF" />
          </g>

          {/* Tiny glowing ember coals on logs */}
          <rect x="35" y="22" width="1" height="1" fill="#F2B84B" className="animate-pixel-step" />
          <rect x="40" y="22" width="1" height="1" fill="#E87A24" className="animate-pixel-step" style={{ animationDelay: '0.5s' }} />

          {/* Staggered rising voxel ember sparks */}
          <rect
            x="36"
            y="14"
            width="1"
            height="1"
            fill="#FFE28A"
            className="animate-fire-spark"
          />
          <rect
            x="39"
            y="13"
            width="1"
            height="1"
            fill="#F2B84B"
            className="animate-fire-spark"
            style={{ animationDelay: '0.45s' }}
          />
          <rect
            x="38"
            y="15"
            width="1"
            height="1"
            fill="#E87A24"
            className="animate-fire-spark"
            style={{ animationDelay: '0.9s' }}
          />
          <rect
            x="34"
            y="16"
            width="1"
            height="1"
            fill="#FFF3B8"
            className="animate-fire-spark"
            style={{ animationDelay: '1.35s' }}
          />
          <rect
            x="41"
            y="15"
            width="1"
            height="1"
            fill="#FFE28A"
            className="animate-fire-spark"
            style={{ animationDelay: '1.75s' }}
          />

          {/* Tiny drifting dusk fireflies */}
          <rect
            x="24"
            y="19"
            width="1"
            height="1"
            fill="#FFE28A"
            className="animate-firefly"
          />
          <rect
            x="46"
            y="18"
            width="1"
            height="1"
            fill="#4BB8B2"
            className="animate-firefly"
            style={{ animationDelay: '1.4s' }}
          />
          <rect
            x="10"
            y="6"
            width="1"
            height="1"
            fill="#FFE28A"
            className="animate-firefly"
            style={{ animationDelay: '2.2s' }}
          />
        </svg>
      </div>

      <p className="text-sm font-semibold text-[#E5DCF0]">
        {hasFilterQuery
          ? 'No public rooms match your filter.'
          : 'No public rooms open right now.'}
      </p>

      {!hasFilterQuery && (
        <button
          type="button"
          onClick={onStartPublicRoom}
          className="mt-4 min-h-[42px] px-6 py-2 rounded-md bg-[#249A5D] hover:bg-[#1E844F] voxel-btn text-white text-xs font-bold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4BB8B2]"
        >
          Start First Public Room
        </button>
      )}
    </div>
  );
}
