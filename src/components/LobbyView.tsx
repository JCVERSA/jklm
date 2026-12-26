import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  Flame,
  Globe,
  HelpCircle,
  Lock,
  Play,
  RefreshCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  DEFAULT_RULES,
  GuestProfile,
  Language,
  LANGUAGE_LABELS,
  LobbyStats,
  PublicRoomSummary,
  RoomRules,
  Visibility,
} from '../shared/types';
import { AvatarEmblem } from './AvatarEmblem';
import { CardTopGlowParticles } from './CardTopGlowParticles';
import { DictionaryModal } from './DictionaryModal';
import { DuskEmptyRoomsDiorama } from './DuskEmptyRoomsDiorama';
import { DuskFloatingMotes } from './DuskFloatingMotes';
import { DuskVoxelScene } from './DuskVoxelScene';
import { HowToPlayModal } from './HowToPlayModal';
import { PixelRobotMascot } from './PixelRobotMascot';
import { PixelSectionDivider } from './PixelSectionDivider';
import { ProfilePopover } from './ProfilePopover';
import { VoxelTicketCard } from './VoxelTicketCard';

interface LobbyViewProps {
  profile: GuestProfile;
  onUpdateProfile: (patch: Partial<Omit<GuestProfile, 'id'>>) => void;
  onCreateRoom: (payload: {
    name: string;
    language: Language;
    visibility: Visibility;
    rules: RoomRules;
  }) => Promise<void>;
  onJoinByCode: (code: string) => Promise<void>;
  onStartSolo: (language: Language) => void;
  joinError: string | null;
  onClearJoinError: () => void;
  createError?: string | null;
  onClearCreateError?: () => void;
}

const LANG_SHORT: Record<Language, string> = {
  en: 'EN',
  fr: 'FR',
  es: 'ES',
};

export function LobbyView({
  profile,
  onUpdateProfile,
  onCreateRoom,
  onJoinByCode,
  onStartSolo,
  joinError,
  onClearJoinError,
  createError,
  onClearCreateError,
}: LobbyViewProps) {
  const [rooms, setRooms] = useState<PublicRoomSummary[]>([]);
  const [stats, setStats] = useState<LobbyStats>({
    totalPlayers: 0,
    publicRoomsCount: 0,
    privateRoomsCount: 0,
  });
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [filterText, setFilterText] = useState('');

  // Inline Create Room controls
  const [roomName, setRoomName] = useState(() => `${profile.name}'s room`);
  const [roomNameEdited, setRoomNameEdited] = useState(false);
  const [language, setLanguage] = useState<Language>('en');
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [creating, setCreating] = useState(false);

  // Join by code controls
  const [codeInput, setCodeInput] = useState('');
  const [joiningCode, setJoiningCode] = useState(false);

  // Header & modal states
  const [profileOpen, setProfileOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [dictOpen, setDictOpen] = useState(false);
  const [muted, setMuted] = useState(() => sfx.isMuted());

  useEffect(() => {
    if (!roomNameEdited) {
      setRoomName(`${profile.name || 'Guest'}'s room`);
    }
  }, [profile.name, roomNameEdited]);

  const fetchRooms = useCallback(async (signal?: AbortSignal) => {
    setLoadingRooms(true);
    try {
      const res = await fetch('/api/rooms', { signal });
      if (res.ok && !signal?.aborted) {
        const data = (await res.json()) as {
          rooms: PublicRoomSummary[];
          stats?: LobbyStats;
        };
        setRooms(data.rooms ?? []);
        if (data.stats) {
          setStats(data.stats);
        }
      }
    } catch {
      // ignore transient or aborted network errors during background polling
    } finally {
      if (!signal?.aborted) {
        setLoadingRooms(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetchRooms(controller.signal);
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchRooms(controller.signal);
      }
    }, 6000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [fetchRooms]);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    sfx.setMuted(next);
    if (!next) {
      sfx.unlock();
      sfx.playTurnStart();
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    sfx.unlock();
    setCreating(true);
    if (createError && onClearCreateError) onClearCreateError();
    try {
      await onCreateRoom({
        name: roomName.trim() || `${profile.name || 'Guest'}'s room`,
        language,
        visibility,
        rules: { ...DEFAULT_RULES },
      });
    } catch {
      // handled in parent
    } finally {
      setCreating(false);
    }
  };

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = codeInput.trim().toUpperCase();
    if (!cleaned || joiningCode) return;
    sfx.unlock();
    setJoiningCode(true);
    try {
      await onJoinByCode(cleaned);
    } finally {
      setJoiningCode(false);
    }
  };

  const query = filterText.trim().toLowerCase();
  const filteredRooms = query
    ? rooms.filter(
        (r) =>
          r.name.toLowerCase().includes(query) ||
          r.code.toLowerCase().includes(query) ||
          r.hostName.toLowerCase().includes(query) ||
          LANGUAGE_LABELS[r.language].toLowerCase().includes(query)
      )
    : rooms;

  const handleQuickPlay = () => {
    if (rooms.length === 0) return;
    const openRooms = rooms.filter((r) => r.phase !== 'PLAYING');
    const pool = openRooms.length > 0 ? openRooms : rooms;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    sfx.unlock();
    onJoinByCode(pick.code);
  };

  return (
    <div className="min-h-screen bg-[#161124] text-[#F4ECE6] flex flex-col">
      {/* Dusk Header Bar */}
      <header className="relative z-40 bg-[#211837] border-b-2 border-[#3E3061] text-white shadow-[0_4px_14px_rgba(8,4,18,0.35)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <a
            href="#top"
            className="h-full px-3.5 -ml-3 bg-[#2D224A] hover:bg-[#392B5D] border-x border-[#493874]/60 flex items-center font-display text-2xl font-extrabold tracking-tight text-[#F6EFE9] whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4BB8B2]"
          >
            BombParty
          </a>

          <div className="relative flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-profile-trigger="true"
              onClick={() => setProfileOpen((v) => !v)}
              aria-expanded={profileOpen}
              aria-label="Customize nickname and profile picture"
              className="min-h-[40px] pl-3.5 pr-1.5 py-1 rounded-md voxel-well hover:border-[#4BB8B2] flex items-center gap-2.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4BB8B2]"
            >
              <ChevronDown className="w-3.5 h-3.5 text-[#C6B9D8]" />
              <span className="text-sm font-semibold text-[#F6EFE9] max-w-[130px] truncate">
                {profile.name || 'Guest'}
              </span>
              <span
                className="w-8 h-8 rounded-md p-0.5 border-2 shrink-0"
                style={{ borderColor: profile.color, backgroundColor: '#141022' }}
              >
                <AvatarEmblem avatarId={profile.avatarId} color={profile.color} />
              </span>
            </button>

            <ProfilePopover
              isOpen={profileOpen}
              profile={profile}
              muted={muted}
              onToggleMute={handleToggleMute}
              onUpdateProfile={onUpdateProfile}
              onClose={() => setProfileOpen(false)}
            />
          </div>
        </div>
      </header>

      {/* Animated Dusk Voxel Header Banner */}
      <DuskVoxelScene />

      {/* Main Workbench: Start Room + Join Code */}
      <main id="top" className="relative flex-1 flex flex-col overflow-hidden">
        <DuskFloatingMotes />

        <section className="relative z-10 w-full bg-[#1B142C]">
          <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-7">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* LEFT: START A NEW ROOM */}
              <form
                onSubmit={handleCreateSubmit}
                className="lg:col-span-8 rounded-lg voxel-panel p-2.5 flex flex-col"
              >
                <div className="flex-1 rounded-md border border-dashed border-[#4D3E75] p-4 sm:p-5 flex flex-col gap-3.5">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#3C2F5C]">
                    <h2 className="font-display text-sm font-extrabold tracking-wide uppercase text-[#F4ECE6]">
                      Start a New Room
                    </h2>
                    <span className="font-mono text-[11px] font-semibold text-[#A798BE]">
                      Voxel Dusk Arena
                    </span>
                  </div>

                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch">
                    {/* Left: Interactive Pixel Robot Mascot */}
                    <div className="sm:col-span-4 flex min-h-[148px]">
                      <PixelRobotMascot
                        language={language}
                        visibility={visibility}
                        muted={muted}
                      />
                    </div>

                    {/* Right: Room Setup Controls */}
                    <div className="sm:col-span-8 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="new-room-name-input"
                          className="block text-[11px] font-bold uppercase tracking-wide text-[#BFB2D1]"
                        >
                          Room Name
                        </label>
                        <input
                          id="new-room-name-input"
                          type="text"
                          value={roomName}
                          maxLength={24}
                          onChange={(e) => {
                            setRoomName(e.target.value);
                            setRoomNameEdited(true);
                          }}
                          placeholder="Room name"
                          className="w-full min-h-[40px] px-3.5 py-2 rounded-md voxel-well text-sm font-semibold text-[#F6EFE9] placeholder:text-[#86799C] focus:outline-none focus:border-[#4BB8B2] focus-visible:ring-2 focus-visible:ring-[#4BB8B2]/30"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <span className="block text-[11px] font-bold uppercase tracking-wide text-[#BFB2D1]">
                          Word Dictionary
                        </span>
                        <div className="grid grid-cols-3 gap-2">
                          {(['en', 'fr', 'es'] as Language[]).map((lang) => {
                            const active = language === lang;
                            return (
                              <button
                                key={lang}
                                type="button"
                                onClick={() => setLanguage(lang)}
                                className={`min-h-[42px] rounded-md border-2 px-2.5 py-1.5 flex items-center justify-center gap-2 transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4BB8B2] ${
                                  active
                                    ? 'bg-[#312652] border-[#4BB8B2] text-white -translate-y-0.5 shadow-[inset_0_2px_0_rgba(75,184,178,0.28),inset_0_-3px_0_rgba(10,6,20,0.55)]'
                                    : 'bg-[#1D1531] border-[#392C5A] text-[#BFB2D1] hover:bg-[#261D40] hover:border-[#53427D] shadow-[inset_0_-2px_0_rgba(10,6,20,0.45)]'
                                }`}
                              >
                                <span
                                  className={`font-mono text-[10px] font-extrabold px-1.5 py-0.5 rounded-xs ${
                                    active
                                      ? 'bg-[#2D8E8C] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]'
                                      : 'bg-[#2D2347] text-[#C8BCD8]'
                                  }`}
                                >
                                  {LANG_SHORT[lang]}
                                </span>
                                <span className="text-xs font-bold">{LANGUAGE_LABELS[lang]}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-0.5">
                        <div className="inline-flex rounded-md p-0.5 voxel-well shrink-0">
                          <button
                            type="button"
                            onClick={() => setVisibility('public')}
                            className={`flex-1 sm:flex-initial justify-center min-h-[38px] px-3.5 py-1.5 rounded-xs text-xs font-bold inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                              visibility === 'public'
                                ? 'bg-[#2D8E8C] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),inset_0_-2px_0_rgba(8,4,18,0.3)]'
                                : 'text-[#BFB2D1] hover:text-white'
                            }`}
                          >
                            <Globe className="w-3.5 h-3.5" />
                            <span>Public</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setVisibility('private')}
                            className={`flex-1 sm:flex-initial justify-center min-h-[38px] px-3.5 py-1.5 rounded-xs text-xs font-bold inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                              visibility === 'private'
                                ? 'bg-[#8C6282] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),inset_0_-2px_0_rgba(8,4,18,0.3)]'
                                : 'text-[#BFB2D1] hover:text-white'
                            }`}
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>Private</span>
                          </button>
                        </div>

                        <button
                          type="submit"
                          disabled={creating}
                          className="flex-1 min-h-[42px] px-6 py-2 rounded-md bg-[#249A5D] hover:bg-[#29AE69] voxel-btn disabled:opacity-55 text-white font-bold text-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4BB8B2]"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>{creating ? 'Starting...' : 'Create & Play'}</span>
                        </button>
                      </div>
                      {createError && (
                        <p className="inline-flex items-center gap-1 text-xs font-semibold text-[#F58D8D]" role="alert">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{createError}</span>
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </form>

              {/* RIGHT: JOIN A PRIVATE ROOM */}
              <div className="lg:col-span-4 rounded-lg voxel-panel p-2.5 flex flex-col">
                <div className="flex-1 rounded-md border border-dashed border-[#4D3E75] p-4 sm:p-5 flex flex-col justify-between gap-4">
                  <div>
                    <h2 className="font-display text-sm font-extrabold tracking-wide uppercase text-[#F4ECE6]">
                      Join a Private Room
                    </h2>

                    <form onSubmit={handleCodeSubmit} className="mt-4 flex items-center gap-2">
                      <label htmlFor="room-code-input" className="text-sm font-bold text-[#CFC3DF] shrink-0">
                        Code:
                      </label>
                      <input
                        id="room-code-input"
                        type="text"
                        value={codeInput}
                        maxLength={4}
                        onChange={(e) => {
                          setCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                          if (joinError) onClearJoinError();
                        }}
                        placeholder="XKCD"
                        className="flex-1 min-w-0 min-h-[42px] px-3 py-2 rounded-md voxel-well font-mono text-base font-extrabold tracking-[0.22em] uppercase text-center text-[#F2B84B] placeholder:text-[#6E6085] focus:outline-none focus:border-[#4BB8B2] focus-visible:ring-2 focus-visible:ring-[#4BB8B2]/30"
                      />
                      <button
                        type="submit"
                        disabled={codeInput.trim().length < 4 || joiningCode}
                        className="min-h-[42px] px-5 py-2 rounded-md bg-[#249A5D] hover:bg-[#29AE69] voxel-btn disabled:opacity-45 disabled:cursor-not-allowed text-white font-bold text-sm whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4BB8B2]"
                      >
                        {joiningCode ? '...' : 'Join'}
                      </button>
                    </form>

                    <div className="min-h-[20px] mt-2 flex items-center">
                      {joinError && (
                        <p className="inline-flex items-center gap-1 text-xs font-semibold text-[#F58D8D]" role="alert">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{joinError}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#3C2F5C] flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-semibold text-[#BFB2D1]">
                    <button
                      type="button"
                      onClick={() => setRulesOpen(true)}
                      className="min-h-[36px] inline-flex items-center gap-1.5 text-[#F2B84B] hover:text-[#FFE078] hover:underline underline-offset-4 whitespace-nowrap"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>How to Play</span>
                    </button>
                    <span aria-hidden="true" className="text-[#56467A]">·</span>
                    <button
                      type="button"
                      onClick={handleToggleMute}
                      className="min-h-[36px] inline-flex items-center gap-1.5 text-[#D2C6E0] hover:text-white whitespace-nowrap"
                    >
                      {muted ? (
                        <VolumeX className="w-3.5 h-3.5 text-[#9A8DB0]" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-[#4BB8B2]" />
                      )}
                      <span>{muted ? 'Sound Muted' : 'Sound On'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <PixelSectionDivider />

        {/* Bottom Public Rooms Section with Dusk Voxel Ticket Cards */}
        <section className="relative z-10 flex-1 bg-transparent">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-8 pt-6">
            <div className="relative rounded-lg voxel-panel p-2.5">
              <CardTopGlowParticles />
              <div className="rounded-md border border-dashed border-[#4D3E75] p-4 sm:p-5 space-y-4">
                {/* Panel Header: Title + Live Stats on Left, Utility Actions on Right */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#3C2F5C]">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0">
                    <h2 className="font-display text-sm font-extrabold tracking-wide uppercase text-[#F4ECE6]">
                      Public Rooms
                    </h2>
                    <span className="font-mono text-[11px] font-semibold text-[#A798BE] tabular-nums">
                      {stats.totalPlayers} {stats.totalPlayers === 1 ? 'player' : 'players'} ·{' '}
                      {stats.publicRoomsCount} public · {stats.privateRoomsCount} private
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        sfx.unlock();
                        onStartSolo(language);
                      }}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-md bg-[#F2B84B] hover:bg-[#FFD173] voxel-btn text-[#161124] text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE28A]"
                    >
                      <Flame className="w-3.5 h-3.5 fill-current" />
                      <span>Solo Practice</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDictOpen(true)}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-md bg-[#2A2044] hover:bg-[#382B59] border-2 border-[#4E3F77] voxel-btn text-[#F4ECE6] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4BB8B2]"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-[#4BB8B2]" />
                      <span>Dictionary</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void fetchRooms()}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-md bg-[#2D8E8C] hover:bg-[#35A3A0] voxel-btn text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4BB8B2]"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                      <span>Refresh</span>
                    </button>
                  </div>
                </div>

                {/* Search & Quick Play Row (shown when rooms exist or user is filtering) */}
                {(rooms.length > 0 || filterText.trim().length > 0) && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <input
                      type="text"
                      value={filterText}
                      onChange={(e) => setFilterText(e.target.value)}
                      placeholder="Filter rooms by name, code, host, or language..."
                      aria-label="Filter public rooms"
                      className="flex-1 min-w-0 min-h-[40px] px-3.5 py-1.5 rounded-md voxel-well text-sm text-[#F4ECE6] placeholder:text-[#8E80A3] focus:outline-none focus:border-[#4BB8B2]"
                    />
                    {rooms.length > 0 && (
                      <button
                        type="button"
                        onClick={handleQuickPlay}
                        className="min-h-[40px] px-5 py-2 rounded-md bg-[#249A5D] hover:bg-[#29AE69] voxel-btn text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4BB8B2]"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Quick Play</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Room Grid or Recessed Empty State */}
                {filteredRooms.length === 0 ? (
                  <DuskEmptyRoomsDiorama
                    embedded
                    hasFilterQuery={Boolean(query)}
                    onStartPublicRoom={() => {
                      sfx.unlock();
                      void onCreateRoom({
                        name: roomName.trim() || `${profile.name || 'Guest'}'s room`,
                        language,
                        visibility: 'public',
                        rules: { ...DEFAULT_RULES },
                      }).catch(() => {});
                    }}
                  />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredRooms.map((room, index) => (
                      <VoxelTicketCard
                        key={room.code}
                        room={room}
                        index={index}
                        onJoin={(code) => {
                          sfx.unlock();
                          onJoinByCode(code);
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      <HowToPlayModal isOpen={rulesOpen} onClose={() => setRulesOpen(false)} />
      <DictionaryModal
        isOpen={dictOpen}
        initialLanguage={language}
        onClose={() => setDictOpen(false)}
      />
    </div>
  );
}
