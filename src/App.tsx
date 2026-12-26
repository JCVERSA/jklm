import { useEffect, useState } from 'react';
import { GameRoomView } from './components/GameRoomView';
import { LobbyView } from './components/LobbyView';
import { SoloPracticeView } from './components/SoloPracticeView';
import { useBombPartySocket } from './hooks/useBombPartySocket';
import { useGuestProfile } from './hooks/useGuestProfile';
import type { Language, RoomRules, Visibility } from './shared/types';

export default function App() {
  const { profile, updateProfile } = useGuestProfile();
  const socket = useBombPartySocket(profile);
  const [soloLanguage, setSoloLanguage] = useState<Language | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [appUrl, setAppUrl] = useState<string | null>(null);

  // Learn the public APP_URL (if configured server-side) so invite links use the
  // externally reachable base even when the app runs behind a tunnel/proxy.
  useEffect(() => {
    let cancelled = false;
    fetch('/api/config')
      .then((r) => (r.ok ? (r.json() as Promise<{ appUrl: string | null }>) : null))
      .then((data) => {
        if (!cancelled && data?.appUrl) setAppUrl(data.appUrl);
      })
      .catch(() => {
        /* fall back to window.location.origin in GameRoomView */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Sync profile edits to active room if currently connected
  const handleUpdateProfile = (patch: Partial<Omit<typeof profile, 'id'>>) => {
    updateProfile(patch);
    if (socket.room) {
      socket.syncProfile({
        ...profile,
        ...patch,
      });
    }
  };

  // Support joining directly via ?room=CODE query parameter
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam && roomParam.trim().length === 4) {
      socket.joinRoom(roomParam.trim().toUpperCase());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleJoinByCode = async (code: string) => {
    const upper = code.trim().toUpperCase();
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(upper)}/exists`);
      if (res.ok) {
        const data = (await res.json()) as { exists: boolean };
        if (!data.exists) {
          socket.joinRoom(upper); // triggers clean server room:error message
          return;
        }
      }
    } catch {
      // fall through to socket join
    }
    window.history.replaceState(null, '', `?room=${upper}`);
    socket.joinRoom(upper);
  };

  const handleCreateRoom = async (payload: {
    name: string;
    language: Language;
    visibility: Visibility;
    rules: RoomRules;
  }) => {
    setCreateError(null);
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        setCreateError('Could not create room right now. Please try again.');
        return;
      }
      const { code } = (await res.json()) as { code: string };
      window.history.replaceState(null, '', `?room=${code}`);
      socket.joinRoom(code);
    } catch {
      setCreateError('Network error creating room. Please try again.');
    }
  };

  const handleLeaveRoom = () => {
    window.history.replaceState(null, '', window.location.pathname);
    socket.leaveRoom();
  };

  if (soloLanguage && !socket.room) {
    return (
      <SoloPracticeView
        initialLanguage={soloLanguage}
        onExit={() => setSoloLanguage(null)}
      />
    );
  }

  if (socket.room) {
    return (
      <GameRoomView
        room={socket.room}
        profile={profile}
        connected={socket.connected}
        rejectInfo={socket.rejectInfo}
        explosionFlash={socket.explosionFlash}
        acceptedFlash={socket.acceptedFlash}
        reactions={socket.reactions}
        onLeave={handleLeaveRoom}
        onToggleSeat={socket.toggleSeat}
        onSetTeam={socket.setTeam}
        onAddBot={socket.addBot}
        onRemoveBot={socket.removeBot}
        onKickPlayer={socket.kickPlayer}
        onTransferHost={socket.transferHost}
        onVoteMode={socket.voteMode}
        onUpdateRules={socket.updateRules}
        onStartGame={socket.startGame}
        onResetGame={socket.resetGame}
        onSendTyping={socket.sendTyping}
        onSubmitWord={socket.submitWord}
        onSendChat={socket.sendChat}
        onSendReaction={socket.sendReaction}
        appUrl={appUrl}
      />
    );
  }

  return (
    <LobbyView
      profile={profile}
      onUpdateProfile={handleUpdateProfile}
      onCreateRoom={handleCreateRoom}
      onJoinByCode={handleJoinByCode}
      onStartSolo={(lang) => setSoloLanguage(lang)}
      joinError={socket.errorMsg}
      onClearJoinError={socket.clearError}
      createError={createError}
      onClearCreateError={() => setCreateError(null)}
    />
  );
}
