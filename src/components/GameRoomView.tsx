import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bot,
  Check,
  ClipboardList,
  Copy,
  Crown,
  Flame,
  Globe,
  Heart,
  HeartCrack,
  Hourglass,
  Link2,
  Lock,
  MessageSquare,
  Play,
  RotateCcw,
  Send,
  Shield,
  Timer,
  Trash2,
  UserPlus,
  Users,
  UserX,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  ALLOWED_REACTIONS,
  BotDifficulty,
  FUSE_LABELS,
  GameMode,
  GuestProfile,
  Language,
  LANGUAGE_LABELS,
  PlayerState,
  PowerUpType,
  PromptDifficulty,
  ReactionBurst,
  RoomRules,
  RoomSnapshot,
  TeamId,
  Visibility,
  WordRejectReason,
} from '../shared/types';
import { AvatarEmblem, ReactionGlyph } from './AvatarEmblem';
import { BombCenter } from './BombCenter';
import { BombPartyLogo } from './BombPartyLogo';
import { EditRulesPanel } from './EditRulesPanel';
import { ReactionPicker } from './ReactionPicker';
import { RoundPodiumCard } from './RoundPodiumCard';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

const DIFFICULTY_SUMMARY: Record<PromptDifficulty, string> = {
  easy: 'min. 500 wpp',
  medium: 'standard',
  hard: 'hard',
};

const REJECT_LABELS: Record<WordRejectReason, string> = {
  empty: 'Type a word first',
  missing_prompt: 'Must contain the prompt letters',
  already_used: 'Already played this round',
  not_in_dictionary: 'Not found in dictionary',
  not_your_turn: 'Wait for your turn',
  contains_banned_letter: 'Contains a banned letter!',
  word_banned: 'This word is banned in this room!',
};

function formatRoundClock(startedAt?: number, nowMs = Date.now()): string {
  if (!startedAt) return '00:00:00';
  const totalSec = Math.max(0, Math.floor((nowMs - startedAt) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

interface GameRoomViewProps {
  room: RoomSnapshot;
  profile: GuestProfile;
  connected: boolean;
  rejectInfo: { word?: string; reason: WordRejectReason; at: number } | null;
  explosionFlash: { playerId: string; sampleWord?: string; shieldBlocked?: boolean; at: number } | null;
  acceptedFlash: {
    playerId: string;
    word: string;
    earnedLife: boolean;
    powerUp?: PowerUpType | null;
    streakCount: number;
    at: number;
  } | null;
  reactions: ReactionBurst[];
  onLeave: () => void;
  onToggleSeat: (seated: boolean) => void;
  onSetTeam: (team: TeamId) => void;
  onAddBot: (difficulty: BotDifficulty) => void;
  onRemoveBot: (botId: string) => void;
  onKickPlayer: (targetId: string) => void;
  onTransferHost: (targetId: string) => void;
  onVoteMode: (mode: GameMode) => void;
  onUpdateRules: (payload: {
    name?: string;
    language?: Language;
    visibility?: Visibility;
    rules?: Partial<RoomRules>;
  }) => void;
  onStartGame: () => void;
  onResetGame: () => void;
  onSendTyping: (text: string) => void;
  onSubmitWord: (word: string) => void;
  onSendChat: (text: string) => void;
  onSendReaction: (emoji: string) => void;
  /** Public base URL from APP_URL (server /api/config); falls back to window.location.origin. */
  appUrl?: string | null;
}

function HighlightedTyping({ text, prompt }: { text: string; prompt: string }) {
  if (!text) return null;
  const upperText = text.toUpperCase();
  const upperPrompt = prompt.toUpperCase();
  const idx = upperPrompt ? upperText.indexOf(upperPrompt) : -1;
  if (idx === -1) {
    return <span className="font-mono text-xs font-semibold text-[#F4ECE6]">{upperText}</span>;
  }
  const before = upperText.slice(0, idx);
  const match = upperText.slice(idx, idx + upperPrompt.length);
  const after = upperText.slice(idx + upperPrompt.length);
  return (
    <span className="font-mono text-xs font-semibold">
      <span className="text-[#F4ECE6]">{before}</span>
      <span className="text-[#4BB8B2] underline decoration-[#4BB8B2]/80 underline-offset-2">
        {match}
      </span>
      <span className="text-[#F4ECE6]">{after}</span>
    </span>
  );
}

export function GameRoomView({
  room,
  profile,
  connected,
  rejectInfo,
  explosionFlash,
  acceptedFlash,
  reactions,
  onLeave,
  onToggleSeat,
  onSetTeam,
  onAddBot,
  onRemoveBot,
  onKickPlayer,
  onTransferHost,
  onVoteMode,
  onUpdateRules,
  onStartGame,
  onResetGame,
  onSendTyping,
  onSubmitWord,
  onSendChat,
  onSendReaction,
  appUrl,
}: GameRoomViewProps) {
  const [wordInput, setWordInput] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [sidebarTab, setSidebarTab] = useState<'chat' | 'players'>('chat');
  const [rulesOpen, setRulesOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [muted, setMuted] = useState(() => sfx.isMuted());
  const [volume, setVolume] = useState(() => sfx.getVolume());
  const [shaking, setShaking] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 768
  );
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [unreadChat, setUnreadChat] = useState(0);
  const prevChatLenRef = useRef(room.chatMessages.length);

  const wordInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const me = room.players.find((p) => p.id === profile.id);
  const isHost = room.hostId === profile.id;
  const seatedPlayers = useMemo(() => room.players.filter((p) => p.isSeated), [room.players]);
  const spectators = useMemo(() => room.players.filter((p) => !p.isSeated), [room.players]);
  const isMyTurn = room.phase === 'PLAYING' && room.activePlayerId === profile.id;
  const playersNeeded = Math.max(0, 2 - seatedPlayers.length);
  const showRadialTable =
    room.phase !== 'LOBBY' || seatedPlayers.length >= 1;

  const myBonusSet = useMemo(() => new Set(me?.bonusLetters ?? []), [me?.bonusLetters]);
  const requiredBonusLetters = useMemo(
    () => ALPHABET.filter((ch) => (room.rules.bonusAlphabet?.[ch] ?? 1) > 0),
    [room.rules.bonusAlphabet]
  );

  const showSideAlphabet =
    room.phase === 'PLAYING' &&
    room.rules.gameMode !== 'sudden_death' &&
    room.rules.alphabetBonusEnabled &&
    requiredBonusLetters.length > 0 &&
    Boolean(me?.isSeated);

  // Split bonus alphabet into right (first half A..M) and left (second half N..Z) vertical columns like jklm.fun
  const [bonusColLeft, bonusColRight] = useMemo(() => {
    const mid = Math.ceil(requiredBonusLetters.length / 2);
    return [requiredBonusLetters.slice(mid), requiredBonusLetters.slice(0, mid)];
  }, [requiredBonusLetters]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (mobileDrawerOpen) {
      setUnreadChat(0);
    } else if (room.chatMessages.length > prevChatLenRef.current) {
      setUnreadChat((c) => c + (room.chatMessages.length - prevChatLenRef.current));
    }
    prevChatLenRef.current = room.chatMessages.length;
  }, [room.chatMessages.length, mobileDrawerOpen]);

  // Keep live round stopwatch ticking every second while PLAYING
  useEffect(() => {
    if (room.phase !== 'PLAYING' || !room.roundStartedAt) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [room.phase, room.roundStartedAt]);

  useEffect(() => {
    if (isMyTurn) {
      setWordInput('');
      setTimeout(() => {
        wordInputRef.current?.focus();
      }, 20);
    }
  }, [isMyTurn, room.turnId]);

  useEffect(() => {
    if (!rejectInfo) return;
    setShaking(true);
    const t = setTimeout(() => setShaking(false), 240);
    return () => clearTimeout(t);
  }, [rejectInfo?.at]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [room.chatMessages.length]);

  // Quick emote hotkeys (1-6 outside inputs, Alt+1..6 anywhere) & instant focus (/ or Space)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inField =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        Boolean(target?.isContentEditable);

      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key >= '1' && e.key <= '6') {
        const emoji = ALLOWED_REACTIONS[Number(e.key) - 1];
        if (emoji) {
          e.preventDefault();
          onSendReaction(emoji);
        }
        return;
      }

      if (inField) return;

      if (!e.ctrlKey && !e.metaKey && e.key >= '1' && e.key <= '6') {
        const emoji = ALLOWED_REACTIONS[Number(e.key) - 1];
        if (emoji) {
          e.preventDefault();
          onSendReaction(emoji);
        }
        return;
      }

      if ((e.key === '/' || e.key === ' ') && isMyTurn) {
        e.preventDefault();
        wordInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMyTurn, onSendReaction]);

  const seatPositions = useMemo(() => {
    const count = seatedPlayers.length;
    const centerX = isMobile ? 50 : showSideAlphabet ? 43 : 50;
    const centerY = isMobile ? 54 : 52;

    if (count === 1) {
      return [
        {
          player: seatedPlayers[0],
          xPct: isMobile ? 76 : centerX + 22,
          yPct: centerY,
          pointerDeg: 90,
        },
      ];
    }

    if (count === 2) {
      // Face-to-face left & right across the bomb with crisp arrow tip clearance
      const spreadX = isMobile ? 31 : 26;
      return [
        {
          player: seatedPlayers[0],
          xPct: centerX + spreadX,
          yPct: centerY,
          pointerDeg: 90,
        },
        {
          player: seatedPlayers[1],
          xPct: centerX - spreadX,
          yPct: centerY,
          pointerDeg: 270,
        },
      ];
    }

    const baseRx = isMobile
      ? count <= 4
        ? 36
        : 40
      : count <= 4
        ? 34
        : count <= 8
          ? 38
          : 41;
    const rx = !isMobile && showSideAlphabet ? baseRx * 0.92 : baseRx;
    const ry = isMobile
      ? count <= 4
        ? 30
        : 33
      : count <= 4
        ? 32
        : count <= 8
          ? 36
          : 39;

    return seatedPlayers.map((player, index) => {
      const angleRad = -Math.PI / 2 + (index * 2 * Math.PI) / count;
      const xPct = centerX + rx * Math.cos(angleRad);
      const yPct = centerY + ry * Math.sin(angleRad);
      const pointerDeg = (angleRad * 180) / Math.PI + 90;
      return { player, xPct, yPct, pointerDeg };
    });
  }, [seatedPlayers, showSideAlphabet, isMobile]);

  const activePointerDeg = useMemo(() => {
    if (room.phase !== 'PLAYING' || !room.activePlayerId) return null;
    const found = seatPositions.find((s) => s.player.id === room.activePlayerId);
    return found ? found.pointerDeg : null;
  }, [room.phase, room.activePlayerId, seatPositions]);

  const activePlayer = seatedPlayers.find((p) => p.id === room.activePlayerId) ?? null;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      sfx.playCopyPing();
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyInvite = async () => {
    const base = (appUrl && appUrl.trim()) || window.location.origin;
    const url = `${base.replace(/\/$/, '')}/?room=${room.code}`;
    try {
      await navigator.clipboard.writeText(url);
      sfx.playCopyPing();
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    sfx.setMuted(next);
    if (!next) sfx.unlock();
  };

  const handleVolumeChange = (nextVol: number) => {
    setVolume(nextVol);
    sfx.setVolume(nextVol);
    if (nextVol > 0 && muted) {
      setMuted(false);
      sfx.setMuted(false);
    }
    sfx.unlock();
  };

  const handleWordChange = (val: string) => {
    const cleaned = val.replace(/[^a-zA-Z\u00C0-\u017F'-]/g, '').slice(0, 30);
    setWordInput(cleaned);
    sfx.playKeyTap();
    onSendTyping(cleaned);
  };

  const handleWordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMyTurn) return;
    const trimmed = wordInput.trim();
    if (!trimmed) return;
    onSubmitWord(trimmed);
    setWordInput('');
    onSendTyping('');
    wordInputRef.current?.focus();
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    onSendChat(trimmed);
    setChatInput('');
  };

  const isWaitingStage = room.phase === 'LOBBY' || room.phase === 'COUNTDOWN';
  const compactSeats = seatedPlayers.length >= 9;

  return (
    <div className="h-dvh overflow-hidden bg-[#161124] text-[#F4ECE6] flex flex-col">
      {/* Dusk Voxel Top Room Header */}
      <header className="h-12 px-2 sm:px-4 bg-[#211837] border-b-2 border-[#3E3061] text-[#F4ECE6] flex items-center justify-between gap-2 sm:gap-4 shrink-0 shadow-[inset_0_1px_0_rgba(164,138,214,0.16)] z-30">
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1 overflow-hidden h-full pr-1">
          <button
            type="button"
            onClick={onLeave}
            title="Return to Lobby"
            aria-label="Return to Lobby"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-md hover:bg-[#342856] flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4BB8B2]"
          >
            <ArrowLeft className="w-4 h-4 text-[#DFD5EB]" />
          </button>

          <button
            type="button"
            onClick={handleCopyCode}
            title="Copy room code"
            className="h-full px-2.5 sm:px-3 bg-[#2D224A] hover:bg-[#392B5D] border-x border-[#3F3163] flex items-center gap-1.5 sm:gap-2 font-mono text-xs sm:text-sm font-extrabold tracking-wide text-[#F4ECE6] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4BB8B2]"
          >
            <span>
              {copiedCode ? (
                `COPIED ${room.code}`
              ) : (
                <>
                  <span className="hidden sm:inline text-[#BFB2D1]">BOMBPARTY / </span>
                  <span className="text-[#F2B84B]">{room.code}</span>
                </>
              )}
            </span>
            {copiedCode ? (
              <Check className="w-3.5 h-3.5 text-[#4BB8B2]" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-[#BFB2D1]" />
            )}
          </button>

          <button
            type="button"
            onClick={handleCopyInvite}
            title="Copy full invite link"
            aria-label="Copy invite link"
            className="voxel-btn h-8 px-2 sm:px-2.5 rounded-md bg-[#2A2044] hover:bg-[#382B59] border border-[#4E3F77] flex items-center gap-1.5 text-[11px] font-bold text-[#F4ECE6] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4BB8B2]"
          >
            {copiedInvite ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#73D2AC]" />
                <span className="hidden sm:inline text-[#73D2AC]">Link Copied</span>
              </>
            ) : (
              <>
                <Link2 className="w-3.5 h-3.5 text-[#4BB8B2]" />
                <span className="hidden sm:inline">Invite</span>
              </>
            )}
          </button>

          <span
            className="hidden sm:inline-flex items-center justify-center text-[#4BB8B2] shrink-0"
            title={room.visibility === 'public' ? 'Public room' : 'Private room'}
          >
            {room.visibility === 'public' ? (
              <Globe className="w-4 h-4" />
            ) : (
              <Lock className="w-4 h-4 text-[#F2B84B]" />
            )}
          </span>

          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 pl-0.5 sm:pl-1 shrink">
            <span className="w-5 h-5 rounded-[4px] bg-[#2D224A] border border-[#4E3F77] text-[#F2B84B] text-[11px] font-mono font-bold flex items-center justify-center tabular-nums shrink-0">
              {seatedPlayers.length}
            </span>
            <h1 className="hidden lg:block text-xs sm:text-sm font-semibold text-[#F4ECE6] truncate">
              {room.name}
            </h1>
          </div>

          {room.phase === 'PLAYING' && room.roundStartedAt && (
            <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] bg-[#181229] border border-[#382C59] text-[11px] sm:text-xs font-mono text-[#BFB2D1] tabular-nums whitespace-nowrap shrink-0">
              <Timer className="w-3.5 h-3.5 text-[#4BB8B2] shrink-0" />
              <span>
                {formatRoundClock(room.roundStartedAt, nowMs)}
                <span className="hidden xl:inline">
                  {' '}({room.usedWordsCount} {room.usedWordsCount === 1 ? 'word' : 'words'})
                </span>
                <span className="inline xl:hidden text-[#9C8EB3]"> · {room.usedWordsCount}w</span>
              </span>
            </div>
          )}

          {!connected && (
            <span className="text-[11px] sm:text-xs font-semibold text-[#F2B84B] whitespace-nowrap shrink-0">
              Reconnecting...
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {isHost && room.phase === 'PLAYING' && (
            <button
              type="button"
              onClick={onResetGame}
              title="Stop round"
              aria-label="Stop round"
              className="voxel-btn md:hidden h-8 px-2.5 rounded-md bg-[#2D224A] hover:bg-[#3A2C5D] border border-[#4E3F77] text-xs font-bold text-[#F4ECE6] inline-flex items-center gap-1 transition-colors shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#F2B84B]" />
              <span>Stop</span>
            </button>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-md hover:bg-[#342856] flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4BB8B2]"
            >
              {muted || volume === 0 ? (
                <VolumeX className="w-4 h-4 text-[#BFB2D1]" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#4BB8B2]" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
              aria-label="Master sound volume"
              className="hidden sm:block w-24 h-1.5 accent-[#F2B84B] cursor-pointer"
            />
          </div>

          {isHost && (
            <span
              className="hidden sm:flex w-8 h-8 rounded-md bg-[#2D224A] border border-[#4E3F77] items-center justify-center"
              title="You are the room host"
            >
              <Crown className="w-4 h-4 text-[#F2B84B]" />
            </span>
          )}

          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Open Chat and Scoreboard"
            className="voxel-btn lg:hidden relative h-8 px-2.5 rounded-md bg-[#2D224A] hover:bg-[#3A2C5D] border border-[#4E3F77] flex items-center gap-1.5 text-xs font-bold text-[#F4ECE6] transition-colors shrink-0"
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#4BB8B2]" />
            <span className="hidden sm:inline">Chat</span>
            {unreadChat > 0 && (
              <span className="px-1.5 py-0.5 leading-none rounded-[4px] bg-[#F2B84B] text-[#161124] text-[10px] font-extrabold tabular-nums">
                {unreadChat > 9 ? '9+' : unreadChat}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* BODY: LEFT GAME STAGE + RIGHT SIDEBAR */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* LEFT STAGE */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Top Status Strip (visible during LOBBY & COUNTDOWN) */}
          {isWaitingStage && (
            <div className="px-4 py-2.5 bg-[#251D3C] border-b-2 border-[#3E3061] flex items-center justify-center gap-2 text-sm font-medium text-[#DFD5EB] shrink-0">
              {rulesOpen ? (
                <>
                  <ClipboardList className="w-4 h-4 text-[#F2B84B] shrink-0" />
                  <span>Close the rules to start the game...</span>
                </>
              ) : room.phase === 'COUNTDOWN' ? (
                <>
                  <Timer className="w-4 h-4 text-[#4BB8B2] shrink-0" />
                  <span className="tabular-nums">
                    Round will start in {room.countdownSeconds}s!
                  </span>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => {
                        sfx.unlock();
                        onStartGame();
                      }}
                      className="ml-1 underline underline-offset-2 text-[#F2B84B] hover:text-[#FFE28A] font-semibold transition-colors whitespace-nowrap"
                    >
                      Start now
                    </button>
                  )}
                </>
              ) : (
                <>
                  <Hourglass className="w-4 h-4 text-[#F2B84B] shrink-0" />
                  <span className="tabular-nums">
                    {playersNeeded > 0
                      ? `Waiting for ${playersNeeded} more ${playersNeeded === 1 ? 'player' : 'players'}...`
                      : `Ready to play · ${seatedPlayers.length} players seated`}
                  </span>
                </>
              )}
            </div>
          )}

          {/* MAIN ARENA OR INLINE EDIT RULES */}
          {rulesOpen && isWaitingStage ? (
            <div className="relative flex-1 min-h-0 flex flex-col">
              <EditRulesPanel
                isHost={isHost}
                canEdit={true}
                language={room.language}
                rules={room.rules}
                onClose={() => setRulesOpen(false)}
                onUpdateRules={(payload) => onUpdateRules(payload)}
              />
            </div>
          ) : (
            <div
              className={`relative flex-1 min-h-0 bg-[#1A132B] flex flex-col items-center justify-center overflow-hidden ${
                explosionFlash ? 'animate-shake-x' : ''
              }`}
            >
              {/* Crisp stepped tabletop frame ring (clear of side alphabet rail) */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-4 sm:inset-7 rounded-lg border border-dashed border-[#342856] ${
                  showSideAlphabet ? 'md:right-[84px]' : ''
                }`}
              />

              {/* Top Rules Bar inside Stage */}
              <div
                className={`absolute top-2.5 sm:top-3.5 -translate-x-1/2 z-30 px-2.5 py-0.5 rounded-md bg-[#1A132B] flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 max-w-[92%] ${
                  showSideAlphabet ? 'left-1/2 md:left-[calc(50%-30px)]' : 'left-1/2'
                }`}
              >
                <span className="text-xs sm:text-sm font-medium text-[#DFD5EB] whitespace-nowrap">
                  {LANGUAGE_LABELS[room.language]} ({DIFFICULTY_SUMMARY[room.rules.promptDifficulty]})
                </span>
                {room.rules.gameMode === 'sudden_death' && (
                  <span className="px-1.5 py-0.5 rounded-[4px] bg-rose-950/90 border border-rose-500/70 text-[10px] font-bold uppercase tracking-wide text-rose-300 whitespace-nowrap">
                    Sudden Death
                  </span>
                )}
                {room.rules.gameMode === 'teams' && (
                  <span className="px-1.5 py-0.5 rounded-[4px] bg-[#302454] border border-[#F2B84B]/70 text-[10px] font-bold uppercase tracking-wide text-[#FFE28A] whitespace-nowrap">
                    2v2 Teams
                  </span>
                )}
                {room.rules.fuseRange !== 'normal' && (
                  <span className="px-1.5 py-0.5 rounded-[4px] bg-[#2D224A] border border-[#F2B84B]/65 text-[10px] font-bold uppercase tracking-wide text-[#F2B84B] whitespace-nowrap">
                    {FUSE_LABELS[room.rules.fuseRange]} Fuse
                  </span>
                )}
                {(room.rules.bannedLetters?.length ?? 0) > 0 && (
                  <span className="px-1.5 py-0.5 rounded-[4px] bg-[#241935] border border-[#E8A4B4]/70 text-[10px] font-mono font-bold text-[#E8A4B4] whitespace-nowrap">
                    No: {room.rules.bannedLetters.join(', ')}
                  </span>
                )}
                {room.phase === 'PLAYING' && typeof room.promptWordCount === 'number' && room.promptWordCount > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-[4px] border text-[10px] font-mono font-bold whitespace-nowrap tabular-nums ${
                      room.promptWordCount < 100
                        ? 'bg-rose-950/90 border-rose-500/70 text-rose-300'
                        : 'bg-[#1D1531] border-[#4BB8B2]/60 text-[#4BB8B2]'
                    }`}
                    title="Valid words containing the current prompt"
                  >
                    {room.promptWordCount.toLocaleString()} {room.promptWordCount === 1 ? 'word' : 'words'}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setRulesOpen(true)}
                  className="voxel-btn min-h-[30px] sm:min-h-[32px] px-3 sm:px-3.5 py-0.5 sm:py-1 rounded-md bg-[#2A2044] hover:bg-[#382B59] border-2 border-[#4E3F77] text-xs font-bold text-[#F4ECE6] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4BB8B2]"
                >
                  {room.phase === 'PLAYING' ? 'Show rules' : 'Edit rules'}
                </button>
              </div>

              {room.phase === 'ROUND_OVER' ? (
                <div className="w-full h-full flex items-center justify-center pt-12 pb-3 px-2">
                  <RoundPodiumCard
                    winner={room.winner}
                    winningTeam={room.winningTeam}
                    podium={room.podium ?? []}
                    awards={room.awards ?? []}
                    missedPrompts={room.missedPrompts ?? []}
                    nextRoundVotes={room.nextRoundVotes}
                    myPlayerId={profile.id}
                    onVoteMode={onVoteMode}
                  />
                </div>
              ) : !showRadialTable ? (
                /* 0 PLAYERS SEATED -> BOMBPARTY LOGO */
                <div className="z-10 py-8 px-4 flex flex-col items-center">
                  <BombPartyLogo />
                </div>
              ) : isMobile && seatedPlayers.length > 8 ? (
                /* MOBILE CROWDED FALLBACK (9..16 players) */
                <div className="z-20 w-full h-full flex flex-col items-center justify-between pt-11 pb-2 px-2 overflow-y-auto">
                  <div className="scale-[0.72] -my-6 shrink-0">
                    <BombCenter
                      phase={room.phase}
                      currentPrompt={room.currentPrompt}
                      turnId={room.turnId}
                      fuseUrgency={room.fuseUrgency}
                      fuseRemainingMs={room.fuseRemainingMs}
                      fuseDurationMs={room.fuseDurationMs}
                      activePowerUp={room.activePowerUp}
                      streakCount={room.streakCount}
                      pointerAngleDeg={activePointerDeg}
                      explosionFlash={explosionFlash}
                      acceptedFlash={acceptedFlash}
                      winner={room.winner}
                      isMyTurn={isMyTurn}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 max-w-full">
                    {seatedPlayers.map((player) => (
                      <PlayerSeatCard
                        key={player.id}
                        player={player}
                        showLives={room.phase === 'PLAYING' || room.phase === 'ROUND_OVER'}
                        showTeams={room.rules.gameMode === 'teams'}
                        isHost={player.id === room.hostId}
                        isSelf={player.id === profile.id}
                        isActive={room.phase === 'PLAYING' && room.activePlayerId === player.id}
                        prompt={room.currentPrompt}
                        exploded={explosionFlash?.playerId === player.id}
                        accepted={
                          acceptedFlash?.playerId === player.id ? acceptedFlash : null
                        }
                        compact={true}
                        reactions={reactions.filter((r) => r.playerId === player.id)}
                        canRemoveBot={isHost && player.isBot && room.phase !== 'PLAYING'}
                        onRemoveBot={() => onRemoveBot(player.id)}
                      />
                    ))}
                  </div>
                </div>
              ) : (
                /* RADIAL TABLETOP FOR BOTH DESKTOP & MOBILE (1..8 on mobile, 1..16 on desktop) */
                <>
                  <div
                    className={`z-20 ${
                      isMobile
                        ? 'scale-[0.72] translate-y-2'
                        : showSideAlphabet
                          ? 'md:-translate-x-12'
                          : ''
                    }`}
                  >
                    <BombCenter
                      phase={room.phase}
                      currentPrompt={room.currentPrompt}
                      turnId={room.turnId}
                      fuseUrgency={room.fuseUrgency}
                      fuseRemainingMs={room.fuseRemainingMs}
                      fuseDurationMs={room.fuseDurationMs}
                      activePowerUp={room.activePowerUp}
                      streakCount={room.streakCount}
                      pointerAngleDeg={activePointerDeg}
                      explosionFlash={explosionFlash}
                      acceptedFlash={acceptedFlash}
                      winner={room.winner}
                      isMyTurn={isMyTurn}
                    />
                  </div>

                  {/* Unified Radial Seats matching pointerAngleDeg on mobile & desktop */}
                  <div className="absolute inset-0 pointer-events-none z-20">
                    {seatPositions.map(({ player, xPct, yPct }) => (
                      <div
                        key={player.id}
                        className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-auto"
                        style={{ left: `${xPct}%`, top: `${yPct}%` }}
                      >
                        <PlayerSeatCard
                          player={player}
                          showLives={room.phase === 'PLAYING' || room.phase === 'ROUND_OVER'}
                          showTeams={room.rules.gameMode === 'teams'}
                          isHost={player.id === room.hostId}
                          isSelf={player.id === profile.id}
                          isActive={room.phase === 'PLAYING' && room.activePlayerId === player.id}
                          prompt={room.currentPrompt}
                          exploded={explosionFlash?.playerId === player.id}
                          accepted={
                            acceptedFlash?.playerId === player.id ? acceptedFlash : null
                          }
                          compact={isMobile || compactSeats}
                          reactions={reactions.filter((r) => r.playerId === player.id)}
                          canRemoveBot={isHost && player.isBot && room.phase !== 'PLAYING'}
                          onRemoveBot={() => onRemoveBot(player.id)}
                        />
                      </div>
                    ))}
                  </div>
                </>
              )}

              {/* Right-Side Vertical Bonus Alphabet Columns during active play (Desktop) */}
              {showSideAlphabet && (
                <div
                  className="hidden md:flex items-start gap-1.5 absolute right-3 top-1/2 -translate-y-1/2 z-30 select-none"
                  aria-label="Bonus Alphabet progress"
                >
                  <div className="flex flex-col gap-1">
                    {bonusColLeft.map((letter) => {
                      const lit = myBonusSet.has(letter);
                      return (
                        <span
                          key={letter}
                          className={`w-7 h-7 rounded-[4px] font-mono text-xs font-extrabold flex items-center justify-center border-2 transition-all ${
                            lit
                              ? 'bg-[#181229]/85 text-[#BFB2D1]/35 border-[#382C59] scale-95'
                              : 'bg-[#F2B84B] text-[#161124] border-[#FFE28A] shadow-[inset_0_-2px_0_rgba(140,88,16,0.45)]'
                          }`}
                        >
                          {letter}
                        </span>
                      );
                    })}
                  </div>
                  <div className="flex flex-col gap-1">
                    {bonusColRight.map((letter) => {
                      const lit = myBonusSet.has(letter);
                      return (
                        <span
                          key={letter}
                          className={`w-7 h-7 rounded-[4px] font-mono text-xs font-extrabold flex items-center justify-center border-2 transition-all ${
                            lit
                              ? 'bg-[#181229]/85 text-[#BFB2D1]/35 border-[#382C59] scale-95'
                              : 'bg-[#F2B84B] text-[#161124] border-[#FFE28A] shadow-[inset_0_-2px_0_rgba(140,88,16,0.45)]'
                          }`}
                        >
                          {letter}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Mobile Horizontal Bonus Strip */}
          {showSideAlphabet && (
            <div className="md:hidden px-2 py-1.5 bg-[#1D1531] border-t-2 border-[#3E3061] flex flex-wrap items-center justify-center gap-1 shrink-0">
              {requiredBonusLetters.map((letter) => {
                const lit = myBonusSet.has(letter);
                return (
                  <span
                    key={letter}
                    className={`w-[22px] h-[22px] rounded-[4px] font-mono text-[10px] font-extrabold flex items-center justify-center border-2 transition-all ${
                      lit
                        ? 'bg-[#161124] text-[#BFB2D1]/35 border-[#382C59]'
                        : 'bg-[#F2B84B] text-[#161124] border-[#FFE28A]'
                    }`}
                  >
                    {letter}
                  </span>
                );
              })}
            </div>
          )}

          {/* BOTTOM BAR */}
          <div className="px-2.5 sm:px-4 py-2.5 sm:py-3 bg-[#211837] border-t-2 border-[#3E3061] shrink-0">
            {isWaitingStage ? (
              <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
                {me && !me.isSeated ? (
                  <button
                    type="button"
                    disabled={seatedPlayers.length >= room.rules.maxPlayers}
                    onClick={() => {
                      sfx.unlock();
                      onToggleSeat(true);
                    }}
                    className="voxel-btn min-h-[38px] px-6 py-1.5 rounded-md bg-[#2D8E8C] hover:bg-[#38A8A5] disabled:opacity-45 disabled:cursor-not-allowed text-[#F4ECE6] text-sm font-bold transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4BB8B2]"
                  >
                    Join game
                  </button>
                ) : (
                  me && (
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {room.rules.gameMode === 'teams' && (
                        <div className="flex items-center gap-1 rounded-md bg-[#181229] border border-[#3E3061] p-0.5">
                          {(['A', 'B'] as TeamId[]).map((team) => {
                            const active = (me.team ?? 'A') === team;
                            return (
                              <button
                                key={team}
                                type="button"
                                onClick={() => onSetTeam(team)}
                                className={`min-h-[30px] px-2.5 rounded-[4px] text-xs font-extrabold transition-colors whitespace-nowrap ${
                                  active
                                    ? team === 'A'
                                      ? 'bg-[#2D8E8C] text-[#F4ECE6]'
                                      : 'bg-[#F2B84B] text-[#161124]'
                                    : 'text-[#BFB2D1] hover:text-[#F4ECE6]'
                                }`}
                              >
                                Team {team}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleSeat(false)}
                        className="voxel-btn min-h-[36px] px-5 py-1.5 rounded-md bg-[#D64564] hover:bg-[#E45473] text-white text-xs sm:text-sm font-bold transition-all whitespace-nowrap shrink-0"
                      >
                        Leave
                      </button>
                    </div>
                  )
                )}

                {isHost && (
                  <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                    {(room.phase === 'LOBBY' || room.phase === 'COUNTDOWN') && (
                      <button
                        type="button"
                        onClick={() => {
                          sfx.unlock();
                          onStartGame();
                        }}
                        disabled={seatedPlayers.length < 2 || rulesOpen}
                        title={rulesOpen ? 'Close the rules to start the game' : undefined}
                        className="voxel-btn min-h-[36px] px-4 py-1.5 rounded-md bg-[#F2B84B] hover:bg-[#FFD173] disabled:opacity-45 disabled:cursor-not-allowed text-[#161124] text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>{room.phase === 'COUNTDOWN' ? 'Start now' : 'Start game'}</span>
                      </button>
                    )}

                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-[#BFB2D1] hidden sm:inline">Add CPU:</span>
                      {(['easy', 'medium', 'hard'] as BotDifficulty[]).map((diff) => (
                        <button
                          key={diff}
                          type="button"
                          onClick={() => onAddBot(diff)}
                          disabled={seatedPlayers.length >= room.rules.maxPlayers}
                          className="voxel-btn min-h-[34px] px-2.5 sm:px-3 py-1 rounded-md bg-[#2D224A] hover:bg-[#3A2C5D] border border-[#4E3F77] disabled:opacity-40 text-xs font-semibold text-[#F4ECE6] capitalize inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                        >
                          <UserPlus className="w-3 h-3 text-[#4BB8B2]" />
                          <span>{diff}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : room.phase === 'PLAYING' ? (
              <div className="flex items-center justify-between gap-2 sm:gap-3 min-w-0">
                {/* Left spacer or Spectator badge */}
                <div className="hidden md:flex items-center min-w-[96px] shrink-0">
                  {!me?.isSeated && (
                    <span className="px-3 py-1.5 rounded-md voxel-well text-xs font-semibold text-[#BFB2D1]">
                      Spectating
                    </span>
                  )}
                </div>

                {/* Center Turn Prompt / Typing Capsule */}
                <div className="flex-1 min-w-0 max-w-2xl mx-auto">
                  {isMyTurn ? (
                    <form onSubmit={handleWordSubmit} className="w-full min-w-0">
                      <div className={`flex items-center gap-2 min-w-0 ${shaking ? 'animate-shake-x' : ''}`}>
                        <div
                          className={`relative flex-1 min-w-0 min-h-[40px] sm:min-h-[42px] rounded-md voxel-well overflow-hidden transition-colors ${
                            rejectInfo
                              ? 'border-rose-500 ring-2 ring-rose-400/35'
                              : 'border-[#3F3163] focus-within:border-[#4BB8B2] focus-within:ring-2 focus-within:ring-[#4BB8B2]/35'
                          }`}
                        >
                          {/* Mirror layer highlighting matching prompt syllable live inside the box */}
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 flex items-center px-3.5 sm:px-5 text-sm sm:text-base font-mono font-bold tracking-wide whitespace-pre overflow-hidden"
                          >
                            {(() => {
                              if (!wordInput) return null;
                              const upperWord = wordInput.toUpperCase();
                              const upperPrompt = room.currentPrompt.toUpperCase();
                              const idx = upperPrompt ? upperWord.indexOf(upperPrompt) : -1;
                              if (idx === -1) {
                                return <span className="text-[#F4ECE6]">{wordInput}</span>;
                              }
                              return (
                                <>
                                  <span className="text-[#F4ECE6]">{wordInput.slice(0, idx)}</span>
                                  <span className="text-[#161124] bg-[#4BB8B2] rounded-[3px]">
                                    {wordInput.slice(idx, idx + upperPrompt.length)}
                                  </span>
                                  <span className="text-[#F4ECE6]">
                                    {wordInput.slice(idx + upperPrompt.length)}
                                  </span>
                                </>
                              );
                            })()}
                          </div>
                          <input
                            ref={wordInputRef}
                            type="text"
                            value={wordInput}
                            onChange={(e) => handleWordChange(e.target.value)}
                            placeholder={`Type a word containing "${room.currentPrompt}"...`}
                            autoComplete="off"
                            autoCapitalize="off"
                            spellCheck={false}
                            className="relative w-full min-h-[40px] sm:min-h-[42px] px-3.5 sm:px-5 py-2 bg-transparent text-sm sm:text-base font-mono font-bold tracking-wide text-transparent caret-[#F2B84B] placeholder:font-sans placeholder:font-medium placeholder:tracking-normal placeholder:text-[#8E7FA3] focus:outline-none"
                          />
                        </div>
                        <button
                          type="submit"
                          className="voxel-btn min-h-[40px] sm:min-h-[42px] px-3.5 sm:px-4 py-2 rounded-md bg-[#2D8E8C] hover:bg-[#3AA7A4] text-[#F4ECE6] font-bold text-xs sm:text-sm transition-all whitespace-nowrap shrink-0"
                        >
                          Send
                        </button>
                      </div>
                      {rejectInfo ? (
                        <div className="mt-1 px-3 flex items-center justify-center gap-1.5 text-xs font-medium text-rose-400" role="status" aria-live="polite">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {rejectInfo.word ? `${rejectInfo.word} · ` : ''}
                            {REJECT_LABELS[rejectInfo.reason]}
                          </span>
                        </div>
                      ) : (room.rules.bannedLetters?.length ?? 0) > 0 ? (
                        <div className="mt-1 px-3 text-center text-[11px] font-mono text-[#E8A4B4]">
                          Banned letters: {room.rules.bannedLetters.join(', ')}
                        </div>
                      ) : null}
                    </form>
                  ) : (
                    <div className="min-h-[40px] sm:min-h-[42px] flex items-center justify-between md:justify-center gap-2 px-1">
                      <span className="text-xs sm:text-sm font-medium text-[#DFD5EB] truncate">
                        {activePlayer ? `${activePlayer.name} is up.` : 'Turn in progress...'}
                      </span>
                      <div className="flex md:hidden items-center shrink-0">
                        <ReactionPicker onSendReaction={onSendReaction} compact={true} align="right" />
                      </div>
                    </div>
                  )}
                </div>

                {/* Desktop Right Reactions + Host Stop */}
                <div className="hidden md:flex items-center gap-1.5 shrink-0">
                  <ReactionPicker onSendReaction={onSendReaction} align="right" />
                  {isHost && (
                    <button
                      type="button"
                      onClick={onResetGame}
                      className="voxel-btn min-h-[36px] px-3 py-1.5 rounded-md bg-[#2D224A] hover:bg-[#3A2C5D] border border-[#4E3F77] text-xs font-semibold text-[#F4ECE6] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-[#F2B84B]" />
                      <span>Stop</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              /* ROUND_OVER */
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  {me && (
                    <button
                      type="button"
                      onClick={() => onToggleSeat(!me.isSeated)}
                      className={`voxel-btn min-h-[38px] px-5 py-1.5 rounded-md text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                        me.isSeated
                          ? 'bg-[#D64564] hover:bg-[#E45473] text-white'
                          : 'bg-[#2D8E8C] hover:bg-[#3AA7A4] text-[#F4ECE6]'
                      }`}
                    >
                      {me.isSeated ? 'Leave' : 'Join game'}
                    </button>
                  )}

                  {isHost ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          sfx.unlock();
                          onStartGame();
                        }}
                        disabled={seatedPlayers.length < 2}
                        className="voxel-btn min-h-[38px] px-5 py-1.5 rounded-md bg-[#F2B84B] hover:bg-[#FFD173] disabled:opacity-45 disabled:cursor-not-allowed text-[#161124] font-extrabold text-sm inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Play Again</span>
                      </button>

                      <div className="flex items-center gap-1.5 pl-1">
                        {(['easy', 'medium', 'hard'] as BotDifficulty[]).map((diff) => (
                          <button
                            key={diff}
                            type="button"
                            onClick={() => onAddBot(diff)}
                            disabled={seatedPlayers.length >= room.rules.maxPlayers}
                            className="voxel-btn min-h-[36px] px-3 py-1 rounded-md bg-[#2D224A] hover:bg-[#3A2C5D] border border-[#4E3F77] disabled:opacity-40 text-xs font-semibold text-[#F4ECE6] capitalize inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                          >
                            <UserPlus className="w-3 h-3 text-[#4BB8B2]" />
                            <span>{diff}</span>
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <span className="text-sm text-[#BFB2D1]">
                      Waiting for the host to start the next round...
                    </span>
                  )}
                </div>

                <ReactionPicker onSendReaction={onSendReaction} compact={isMobile} align="right" />
              </div>
            )}
          </div>
        </div>

        {/* RIGHT RAIL (Desktop permanent, Mobile slide-over drawer) */}
        <aside
          className={`${
            mobileDrawerOpen
              ? 'fixed inset-0 z-50 flex justify-end bg-[#0B0714]/75 lg:static lg:inset-auto lg:bg-transparent'
              : 'hidden lg:flex'
          } lg:w-[340px] xl:w-[372px] lg:h-full shrink-0`}
          onClick={(e) => {
            if (mobileDrawerOpen && e.target === e.currentTarget) {
              setMobileDrawerOpen(false);
            }
          }}
        >
          <div className="w-[88vw] max-w-[360px] lg:w-full lg:max-w-none h-full border-l-2 border-[#3E3061] bg-[#1A132C] flex flex-col">
            {mobileDrawerOpen && (
              <div className="lg:hidden px-3.5 py-2.5 bg-[#211837] border-b-2 border-[#3E3061] text-[#F4ECE6] flex items-center justify-between shrink-0">
                <span className="text-xs font-bold tracking-wide uppercase text-[#F2B84B]">
                  Room Chat & Scoreboard
                </span>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Close drawer"
                  className="w-8 h-8 rounded-md hover:bg-[#342856] flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          {room.phase === 'PLAYING' && (
            <div className="max-h-[168px] overflow-y-auto thin-scrollbar bg-[#151024] border-b-2 border-[#3E3061] shrink-0">
              <table className="w-full text-[11px] text-center border-collapse">
                <thead className="bg-[#211837] text-[#BFB2D1] border-b border-[#382C59] sticky top-0">
                  <tr>
                    <th className="py-1.5 px-2 text-left font-semibold">Player</th>
                    <th className="py-1.5 px-1.5 font-semibold">Words</th>
                    <th className="py-1.5 px-1.5 font-semibold">Alpha</th>
                    <th className="py-1.5 px-1.5 font-semibold">Long</th>
                    <th className="py-1.5 px-2 font-semibold">Lives</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#382C59]/60 tabular-nums">
                  {seatedPlayers.map((p) => (
                    <tr
                      key={p.id}
                      className={
                        p.eliminated
                          ? 'text-[#BFB2D1]/35'
                          : p.id === room.activePlayerId
                            ? 'bg-[#2D8E8C]/20 text-[#F4ECE6]'
                            : 'text-[#DFD5EB]'
                      }
                    >
                      <td className="py-1.5 px-2 text-left font-semibold truncate max-w-[100px]">
                        <span className={p.id === profile.id ? 'text-[#4BB8B2]' : ''}>
                          {p.name}
                        </span>
                      </td>
                      <td className="py-1.5 px-1.5">{p.wordsPlayed}</td>
                      <td className="py-1.5 px-1.5">
                        {p.bonusLetters.length}/{requiredBonusLetters.length}
                      </td>
                      <td className="py-1.5 px-1.5">{p.longestWord?.length ?? 0}</td>
                      <td className="py-1.5 px-2 text-rose-400 font-semibold">
                        {p.lives}/{p.maxLives}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="grid grid-cols-2 bg-[#251D3C] border-b-2 border-[#3E3061] shrink-0">
            <button
              type="button"
              onClick={() => setSidebarTab('chat')}
              className={`min-h-[40px] px-3 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                sidebarTab === 'chat'
                  ? 'bg-[#1A132C] text-[#F4ECE6] border-b-2 border-[#4BB8B2]'
                  : 'text-[#BFB2D1] hover:text-[#F4ECE6]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Chat</span>
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('players')}
              className={`min-h-[40px] px-3 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors tabular-nums whitespace-nowrap ${
                sidebarTab === 'players'
                  ? 'bg-[#1A132C] text-[#F4ECE6] border-b-2 border-[#4BB8B2]'
                  : 'text-[#BFB2D1] hover:text-[#F4ECE6]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Players ({room.players.length})</span>
            </button>
          </div>

          {sidebarTab === 'chat' ? (
            <>
              <div className="flex-1 overflow-y-auto p-3.5 space-y-2 thin-scrollbar">
                {room.chatMessages.map((msg) => (
                  <div key={msg.id} className="text-sm leading-snug break-words">
                    {msg.type === 'system' ? (
                      <div className="text-xs text-[#9C8EB3] py-0.5">{msg.text}</div>
                    ) : (
                      <div>
                        <span
                          className="font-semibold mr-1.5"
                          style={{ color: msg.senderColor || '#F2B84B' }}
                        >
                          {msg.senderName}:
                        </span>
                        <span className="text-[#DFD5EB]">{msg.text}</span>
                      </div>
                    )}
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>

              <form
                onSubmit={handleChatSubmit}
                className="border-t-2 border-[#3E3061] flex items-center bg-[#181229] shrink-0"
              >
                <input
                  type="text"
                  value={chatInput}
                  maxLength={240}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Type here to chat"
                  className="flex-1 min-h-[44px] px-3.5 py-2.5 bg-transparent text-sm text-[#F4ECE6] placeholder:text-[#8E7FA3] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim()}
                  aria-label="Send chat message"
                  className="w-10 h-10 mr-1 rounded-md flex items-center justify-center text-[#BFB2D1] hover:text-[#4BB8B2] disabled:opacity-35 disabled:cursor-not-allowed transition-colors shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 overflow-y-auto p-4 space-y-5 thin-scrollbar">
              <div>
                <h3 className="text-xs font-semibold text-[#BFB2D1] mb-2.5">
                  Seated at Table ({seatedPlayers.length}/{room.rules.maxPlayers})
                </h3>
                {seatedPlayers.length === 0 ? (
                  <p className="text-xs text-[#8E7FA3]">No players seated yet.</p>
                ) : (
                  <div className="divide-y divide-[#382C59] rounded-md bg-[#181229] border-2 border-[#382C59]">
                    {seatedPlayers.map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-2 px-3 py-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="w-8 h-8 rounded-md p-0.5 flex items-center justify-center border shrink-0"
                            style={{ borderColor: p.color, backgroundColor: `${p.color}22` }}
                          >
                            <AvatarEmblem avatarId={p.avatarId} color={p.color} className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-semibold text-[#F4ECE6] truncate">{p.name}</span>
                              {p.id === room.hostId && (
                                <Crown className="w-3.5 h-3.5 text-[#F2B84B] shrink-0" />
                              )}
                              {p.isBot && <Bot className="w-3.5 h-3.5 text-[#4BB8B2] shrink-0" />}
                              {room.rules.gameMode === 'teams' && p.team && (
                                <span
                                  className={`px-1 py-0.5 rounded-[3px] text-[9px] font-extrabold leading-none ${
                                    p.team === 'A'
                                      ? 'bg-[#2D8E8C] text-[#F4ECE6]'
                                      : 'bg-[#F2B84B] text-[#161124]'
                                  }`}
                                >
                                  {p.team}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[#BFB2D1] tabular-nums">
                              {p.isBot
                                ? `CPU · ${p.botDifficulty}`
                                : p.connected
                                  ? 'Online'
                                  : 'Reconnecting'}{' '}
                              · {p.lives}/{p.maxLives} lives
                            </div>
                          </div>
                        </div>

                        {isHost && p.id !== profile.id && (
                          <div className="flex items-center gap-0.5 shrink-0">
                            {!p.isBot && (
                              <button
                                type="button"
                                onClick={() => onTransferHost(p.id)}
                                title={`Transfer host to ${p.name}`}
                                aria-label={`Transfer host to ${p.name}`}
                                className="w-8 h-8 rounded-md flex items-center justify-center text-[#BFB2D1] hover:text-[#F2B84B] hover:bg-[#2B2046] transition-colors"
                              >
                                <Crown className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {p.isBot && room.phase !== 'PLAYING' ? (
                              <button
                                type="button"
                                onClick={() => onRemoveBot(p.id)}
                                title={`Remove ${p.name}`}
                                aria-label={`Remove ${p.name}`}
                                className="w-8 h-8 rounded-md flex items-center justify-center text-[#BFB2D1] hover:text-rose-400 hover:bg-[#2B2046] transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onKickPlayer(p.id)}
                                title={`Kick ${p.name}`}
                                aria-label={`Kick ${p.name}`}
                                className="w-8 h-8 rounded-md flex items-center justify-center text-[#BFB2D1] hover:text-rose-400 hover:bg-[#2B2046] transition-colors"
                              >
                                <UserX className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {spectators.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-[#BFB2D1] mb-2">
                    Spectators ({spectators.length})
                  </h3>
                  <div className="space-y-1.5">
                    {spectators.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-md bg-[#181229] border-2 border-[#382C59] text-xs text-[#DFD5EB]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-5 h-5 rounded-[4px] shrink-0">
                            <AvatarEmblem avatarId={s.avatarId} color={s.color} className="w-3.5 h-3.5" />
                          </div>
                          <span className="truncate">{s.name}</span>
                        </div>
                        {isHost && s.id !== profile.id && (
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onTransferHost(s.id)}
                              title={`Transfer host to ${s.name}`}
                              aria-label={`Transfer host to ${s.name}`}
                              className="w-7 h-7 rounded-md flex items-center justify-center text-[#BFB2D1] hover:text-[#F2B84B] hover:bg-[#2B2046] transition-colors"
                            >
                              <Crown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onKickPlayer(s.id)}
                              title={`Kick ${s.name}`}
                              aria-label={`Kick ${s.name}`}
                              className="w-7 h-7 rounded-md flex items-center justify-center text-[#BFB2D1] hover:text-rose-400 hover:bg-[#2B2046] transition-colors"
                            >
                              <UserX className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {room.recentWords.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-[#BFB2D1] mb-2">Recent Words</h3>
                  <div className="divide-y divide-[#382C59] rounded-md bg-[#181229] border-2 border-[#382C59]">
                    {room.recentWords.map((entry, idx) => (
                      <div
                        key={`${entry.word}-${idx}`}
                        className="flex items-center justify-between px-3 py-2 text-xs"
                      >
                        <span className="font-mono font-bold text-[#4BB8B2]">{entry.word}</span>
                        <span className="text-[#BFB2D1] truncate max-w-[140px]">
                          {entry.playerName}
                          {entry.earnedLife ? ' · +1 life' : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          </div>
        </aside>
      </div>

      {/* Rules Popup when opened during PLAYING or ROUND_OVER */}
      {rulesOpen && !isWaitingStage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0714]/80 backdrop-blur-xs p-4 animate-backdrop-enter"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRulesOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Room Rules"
        >
          <div className="w-full max-w-3xl max-h-[85vh] rounded-md overflow-hidden border-2 border-[#4E3F77] shadow-2xl flex flex-col animate-modal-enter">
            <EditRulesPanel
              isHost={isHost}
              canEdit={room.phase === 'ROUND_OVER'}
              language={room.language}
              rules={room.rules}
              onClose={() => setRulesOpen(false)}
              onUpdateRules={(payload) => onUpdateRules(payload)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

interface PlayerSeatCardProps {
  player: PlayerState;
  showLives: boolean;
  showTeams: boolean;
  isHost: boolean;
  isSelf: boolean;
  isActive: boolean;
  prompt: string;
  exploded: boolean;
  accepted: { word: string; earnedLife: boolean; powerUp?: PowerUpType | null; at: number } | null;
  compact: boolean;
  reactions: ReactionBurst[];
  canRemoveBot: boolean;
  onRemoveBot: () => void;
}

function PlayerSeatCard({
  player,
  showLives,
  showTeams,
  isHost,
  isSelf,
  isActive,
  prompt,
  exploded,
  accepted,
  compact,
  reactions,
  canRemoveBot,
  onRemoveBot,
}: PlayerSeatCardProps) {
  return (
    <div
      className={`relative flex flex-col items-center transition-opacity duration-200 ${
        compact ? 'w-[76px] sm:w-[96px]' : 'w-[126px]'
      } ${player.eliminated ? 'opacity-40 grayscale' : 'opacity-100'}`}
    >
      {/* Expanding red circular damage aura on bomb hit (matching jklm.fun screenshot) */}
      {exploded && (
        <div
          aria-hidden="true"
          className="absolute left-1/2 top-1/2 w-36 h-36 rounded-full bg-red-500/35 border border-red-400/30 pointer-events-none z-0 animate-damage-aura"
        />
      )}

      {/* Floating broken heart rising above damaged player */}
      {exploded && (
        <span
          aria-hidden="true"
          className="absolute -top-7 left-1/2 -translate-x-1/2 pointer-events-none z-30 animate-broken-heart-rise"
        >
          <HeartCrack className="w-7 h-7 text-rose-400 fill-rose-500/40 drop-shadow" />
        </span>
      )}

      {/* Floating accepted word + extra life toast */}
      {accepted && (
        <div
          key={accepted.at}
          aria-hidden="true"
          className="absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-0.5 rounded-[4px] bg-[#4BB8B2] text-[#110C1D] border border-[#FFE28A]/60 font-mono text-[11px] font-extrabold shadow-md pointer-events-none z-30 inline-flex items-center gap-1 animate-word-pop"
        >
          <span>{accepted.word}</span>
          {accepted.earnedLife && (
            <span className="inline-flex items-center gap-0.5 text-rose-800">
              +1
              <Heart className="w-3 h-3 fill-rose-700 text-rose-700" />
            </span>
          )}
        </div>
      )}

      {/* Quick reactions */}
      {reactions.map((burst) => (
        <span
          key={burst.id}
          className="absolute -top-7 left-1/2 pointer-events-none animate-reaction-float z-30 p-1.5 rounded-md bg-[#251D3C] border-2 border-[#4E3F77] shadow-lg"
        >
          <ReactionGlyph code={burst.emoji} className="w-4 h-4" />
        </span>
      ))}

      {/* Name above avatar & hearts (italic muted if eliminated) */}
      <div className="relative z-10 flex items-center justify-center gap-1 max-w-full mb-1">
        {showTeams && player.team && (
          <span
            className={`px-1 py-0.5 rounded-[3px] text-[9px] font-extrabold leading-none shrink-0 ${
              player.team === 'A'
                ? 'bg-[#2D8E8C] text-[#F4ECE6]'
                : 'bg-[#F2B84B] text-[#161124]'
            }`}
          >
            {player.team}
          </span>
        )}
        <span
          className={`text-xs sm:text-sm font-semibold truncate drop-shadow-xs ${
            player.eliminated
              ? 'italic text-[#BFB2D1]/45'
              : isSelf
                ? 'text-[#F4ECE6]'
                : 'text-[#DFD5EB]'
          }`}
        >
          {player.name}
        </span>
        {isHost && <Crown className="w-3 h-3 text-[#F2B84B] shrink-0" />}
        {canRemoveBot && (
          <button
            type="button"
            onClick={onRemoveBot}
            aria-label={`Remove ${player.name}`}
            className="text-[#BFB2D1]/60 hover:text-rose-400 transition-colors shrink-0"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Heart row right above the square avatar */}
      {showLives && (
        <div className="relative z-10 flex items-center justify-center gap-0.5 mb-1">
          {player.maxLives <= 5 ? (
            Array.from({ length: player.maxLives }).map((_, i) => (
              <Heart
                key={i}
                className={`w-3.5 h-3.5 transition-colors ${
                  i < player.lives
                    ? 'text-rose-400 fill-rose-500 drop-shadow-xs'
                    : 'text-[#BFB2D1]/25 fill-transparent'
                }`}
              />
            ))
          ) : (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] bg-[#161124]/80 border border-[#382C59] text-[11px] font-mono font-bold text-rose-400 tabular-nums">
              <Heart className="w-3 h-3 fill-rose-500 text-rose-400" />
              {player.lives}/{player.maxLives}
            </span>
          )}
        </div>
      )}

      {/* Square voxel pixel-art / profile avatar box */}
      <div className="relative z-10">
        <div
          className={`rounded-md overflow-hidden shadow-[0_6px_14px_rgba(8,4,18,0.55)] transition-all duration-200 ${
            compact ? 'w-11 h-11' : 'w-14 h-14'
          } ${
            isActive
              ? 'ring-2 ring-[#F2B84B] scale-105'
              : accepted
                ? 'ring-2 ring-[#4BB8B2]'
                : 'ring-2 ring-[#3E3061]'
          }`}
        >
          <AvatarEmblem
            avatarId={player.avatarId}
            color={player.color}
            shape="square"
            className="w-6 h-6"
          />
        </div>
        {player.hasShield && !player.eliminated && (
          <span
            title="Shield active"
            className="absolute -bottom-1 -right-1 w-5 h-5 rounded-[4px] bg-[#2D8E8C] border-2 border-[#7DE2DC] flex items-center justify-center"
          >
            <Shield className="w-3 h-3 text-[#F4ECE6]" />
          </span>
        )}
        {(player.streak ?? 0) >= 3 && !player.eliminated && (
          <span
            title={`${player.streak} word streak`}
            className="absolute -top-1 -left-1 px-1 py-0.5 rounded-[4px] bg-[#F2B84B] border border-[#FFE28A] text-[#161124] font-mono text-[9px] font-extrabold leading-none inline-flex items-center gap-0.5 tabular-nums"
          >
            <Flame className="w-2.5 h-2.5" />
            {player.streak}
          </span>
        )}
      </div>

      {/* Live typing / last played word below avatar */}
      <div className="relative z-10 mt-1.5 min-h-[20px] flex items-center justify-center w-full">
        {isActive && player.liveInput ? (
          <div className="px-2.5 py-0.5 rounded-md voxel-well border-[#4BB8B2]/75 max-w-[140px] truncate shadow-md">
            <HighlightedTyping text={player.liveInput} prompt={prompt} />
          </div>
        ) : player.lastWord ? (
          <span className="text-[11px] font-mono text-[#BFB2D1]/65 truncate max-w-[115px]">
            {player.lastWord}
          </span>
        ) : null}
      </div>
    </div>
  );
}
