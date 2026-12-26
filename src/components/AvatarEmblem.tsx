import { useState } from 'react';
import {
  Award,
  Bomb,
  Clock,
  Crown,
  Flame,
  Ghost,
  Heart,
  PartyPopper,
  Skull,
  Smile,
  Target,
  User,
  Zap,
} from 'lucide-react';

interface AvatarEmblemProps {
  avatarId: string;
  color?: string;
  className?: string;
  alt?: string;
  shape?: 'circle' | 'square';
}

function PixelPortrait({ id, accent }: { id: string; accent: string }) {
  switch (id) {
    case 'px1':
    case 'bot_cube':
      return (
        <svg viewBox="0 0 16 16" className="w-full h-full block [shape-rendering:crispEdges]" aria-hidden="true">
          <rect width="16" height="16" fill="#211837" />
          <rect y="12" width="16" height="4" fill="#2E224C" />
          <rect x="7" y="1" width="2" height="1" fill={accent} />
          <rect x="6" y="2" width="4" height="1" fill="#1D5D5E" />
          <rect x="3" y="3" width="10" height="9" fill="#123A3D" />
          <rect x="4" y="4" width="8" height="7" fill="#2D8E8C" />
          <rect x="4" y="4" width="8" height="1" fill="#56C4BD" />
          <rect x="6" y="6" width="5" height="4" fill="#122225" />
          <rect x="7" y="7" width="3" height="2" fill="#F49D22" />
          <rect x="8" y="7" width="2" height="1" fill="#FFE488" />
          <rect x="4" y="12" width="2" height="2" fill="#1A5456" />
          <rect x="10" y="12" width="2" height="2" fill="#1A5456" />
        </svg>
      );
    case 'px2':
    case 'bot_fox':
      return (
        <svg viewBox="0 0 16 16" className="w-full h-full block [shape-rendering:crispEdges]" aria-hidden="true">
          <rect width="16" height="16" fill="#251B3B" />
          <rect y="12" width="16" height="4" fill="#35264E" />
          <rect x="3" y="2" width="2" height="3" fill="#B55832" />
          <rect x="11" y="2" width="2" height="3" fill="#B55832" />
          <rect x="4" y="3" width="1" height="2" fill="#F2D1B3" />
          <rect x="11" y="3" width="1" height="2" fill="#F2D1B3" />
          <rect x="3" y="5" width="10" height="7" fill="#D9733C" />
          <rect x="4" y="5" width="8" height="1" fill="#EE9A64" />
          <rect x="4" y="9" width="8" height="3" fill="#F4ECE6" />
          <rect x="5" y="7" width="2" height="2" fill="#1B142C" />
          <rect x="9" y="7" width="2" height="2" fill="#1B142C" />
          <rect x="7" y="9" width="2" height="1" fill="#2E1A18" />
          <rect x="3" y="12" width="10" height="1" fill={accent} />
        </svg>
      );
    case 'px3':
    case 'bot_owl':
      return (
        <svg viewBox="0 0 16 16" className="w-full h-full block [shape-rendering:crispEdges]" aria-hidden="true">
          <rect width="16" height="16" fill="#1D1633" />
          <rect y="12" width="16" height="4" fill="#2A2046" />
          <rect x="3" y="2" width="2" height="2" fill="#6F5685" />
          <rect x="11" y="2" width="2" height="2" fill="#6F5685" />
          <rect x="3" y="4" width="10" height="9" fill="#7D6296" />
          <rect x="4" y="4" width="8" height="1" fill="#A184BA" />
          <rect x="4" y="6" width="3" height="3" fill="#F2B84B" />
          <rect x="9" y="6" width="3" height="3" fill="#F2B84B" />
          <rect x="5" y="7" width="1" height="2" fill="#181229" />
          <rect x="10" y="7" width="1" height="2" fill="#181229" />
          <rect x="7" y="9" width="2" height="2" fill="#E87A24" />
          <rect x="5" y="11" width="6" height="2" fill={accent} opacity="0.8" />
        </svg>
      );
    case 'px4':
    case 'bot_sage':
      return (
        <svg viewBox="0 0 16 16" className="w-full h-full block [shape-rendering:crispEdges]" aria-hidden="true">
          <rect width="16" height="16" fill="#1B132C" />
          <rect y="12" width="16" height="4" fill="#2B1F43" />
          <rect x="6" y="1" width="4" height="2" fill="#8C6282" />
          <rect x="4" y="3" width="8" height="2" fill="#A6749B" />
          <rect x="2" y="5" width="12" height="1" fill="#6F4A68" />
          <rect x="4" y="6" width="8" height="6" fill="#140D22" />
          <rect x="5" y="7" width="2" height="2" fill={accent} />
          <rect x="9" y="7" width="2" height="2" fill={accent} />
          <rect x="4" y="12" width="8" height="2" fill="#8C6282" />
          <rect x="6" y="12" width="4" height="1" fill="#F2B84B" />
        </svg>
      );
    case 'px5':
      return (
        <svg viewBox="0 0 16 16" className="w-full h-full block [shape-rendering:crispEdges]" aria-hidden="true">
          <rect width="16" height="16" fill="#1A1530" />
          <rect y="12" width="16" height="4" fill="#2E2244" />
          <rect x="7" y="1" width="2" height="3" fill="#6D8C3F" />
          <rect x="4" y="2" width="3" height="2" fill="#8CA852" />
          <rect x="9" y="2" width="3" height="2" fill="#799144" />
          <rect x="3" y="4" width="10" height="8" fill="#799144" />
          <rect x="4" y="4" width="8" height="1" fill="#B2C96B" />
          <rect x="5" y="7" width="2" height="2" fill="#181229" />
          <rect x="9" y="7" width="2" height="2" fill="#181229" />
          <rect x="4" y="9" width="2" height="1" fill="#E8A4B4" />
          <rect x="10" y="9" width="2" height="1" fill="#E8A4B4" />
          <rect x="4" y="12" width="8" height="2" fill={accent} opacity="0.85" />
        </svg>
      );
    case 'px6':
    case 'bot_knight':
      return (
        <svg viewBox="0 0 16 16" className="w-full h-full block [shape-rendering:crispEdges]" aria-hidden="true">
          <rect width="16" height="16" fill="#181229" />
          <rect y="12" width="16" height="4" fill="#261D3E" />
          <rect x="6" y="1" width="4" height="2" fill={accent} />
          <rect x="4" y="3" width="8" height="9" fill="#5E6085" />
          <rect x="4" y="3" width="8" height="2" fill="#8E91B8" />
          <rect x="5" y="7" width="6" height="3" fill="#130E21" />
          <rect x="6" y="8" width="1" height="1" fill="#F2B84B" />
          <rect x="9" y="8" width="1" height="1" fill="#F2B84B" />
          <rect x="5" y="12" width="6" height="2" fill="#424466" />
        </svg>
      );
    case 'bot_spark':
    case 'robot':
    default:
      return (
        <svg viewBox="0 0 16 16" className="w-full h-full block [shape-rendering:crispEdges]" aria-hidden="true">
          <rect width="16" height="16" fill="#1D1531" />
          <rect y="12" width="16" height="4" fill="#2A2046" />
          <rect x="7" y="1" width="2" height="2" fill="#F2B84B" />
          <rect x="3" y="4" width="10" height="8" fill="#322854" />
          <rect x="4" y="4" width="8" height="1" fill={accent} />
          <rect x="5" y="6" width="6" height="4" fill="#120D22" />
          <rect x="6" y="7" width="1" height="2" fill="#4BB8B2" />
          <rect x="9" y="7" width="1" height="2" fill="#4BB8B2" />
          <rect x="2" y="7" width="1" height="2" fill={accent} />
          <rect x="13" y="7" width="1" height="2" fill={accent} />
          <rect x="5" y="12" width="6" height="2" fill="#241C3D" />
        </svg>
      );
  }
}

export function AvatarEmblem({
  avatarId,
  color = '#4BB8B2',
  alt = 'Player profile picture',
  shape = 'circle',
}: AvatarEmblemProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const radiusClass = shape === 'square' ? 'rounded-[4px]' : 'rounded-full';

  if (avatarId.startsWith('data:image/') && !imgFailed) {
    return (
      <div className={`w-full h-full ${radiusClass} overflow-hidden bg-[#181229]`}>
        <img
          src={avatarId}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  if (avatarId.startsWith('data:image/') && imgFailed) {
    return (
      <div className={`w-full h-full ${radiusClass} flex items-center justify-center bg-[#181229]`}>
        <User className="w-1/2 h-1/2" style={{ color }} strokeWidth={2} aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className={`w-full h-full ${radiusClass} overflow-hidden bg-[#181229]`}>
      <PixelPortrait id={avatarId} accent={color} />
    </div>
  );
}

export function ReactionGlyph({ code, className = 'w-4 h-4' }: { code: string; className?: string }) {
  switch (code) {
    case '👏':
      return <Award className={`${className} text-[#F2B84B]`} strokeWidth={2.2} />;
    case '🔥':
      return <Flame className={`${className} text-[#E87A24]`} strokeWidth={2.2} />;
    case '💀':
      return <Skull className={`${className} text-[#C8BCD8]`} strokeWidth={2.2} />;
    case '🤯':
      return <Zap className={`${className} text-[#4BB8B2]`} strokeWidth={2.2} />;
    case '❤️':
      return <Heart className={`${className} text-rose-400 fill-rose-400/30`} strokeWidth={2.2} />;
    case '👑':
      return <Crown className={`${className} text-[#FFE28A]`} strokeWidth={2.2} />;
    case '💣':
      return <Bomb className={`${className} text-[#F43F5E]`} strokeWidth={2.2} />;
    case '⏱️':
      return <Clock className={`${className} text-[#F49D22]`} strokeWidth={2.2} />;
    case '🎯':
      return <Target className={`${className} text-[#56C4BD]`} strokeWidth={2.2} />;
    case '👻':
      return <Ghost className={`${className} text-[#C6B9D8]`} strokeWidth={2.2} />;
    case '🎉':
      return <PartyPopper className={`${className} text-[#E88B9C]`} strokeWidth={2.2} />;
    case '😂':
    default:
      return <Smile className={`${className} text-[#73D2AC]`} strokeWidth={2.2} />;
  }
}
