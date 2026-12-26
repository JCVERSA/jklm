import { useCallback, useEffect, useRef, useState } from 'react';
import { sfx } from '../audio/sfx';
import type {
  BotDifficulty,
  ClientEvent,
  GameMode,
  GuestProfile,
  Language,
  PowerUpType,
  ReactionBurst,
  RoomRules,
  RoomSnapshot,
  ServerEvent,
  TeamId,
  Visibility,
  WordRejectReason,
} from '../shared/types';

export function useBombPartySocket(profile: GuestProfile) {
  const wsRef = useRef<WebSocket | null>(null);
  const activeCodeRef = useRef<string | null>(null);
  const profileRef = useRef<GuestProfile>(profile);
  profileRef.current = profile;

  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rejectInfo, setRejectInfo] = useState<{
    word?: string;
    reason: WordRejectReason;
    at: number;
  } | null>(null);
  const [explosionFlash, setExplosionFlash] = useState<{
    playerId: string;
    sampleWord?: string;
    shieldBlocked?: boolean;
    at: number;
  } | null>(null);
  const [acceptedFlash, setAcceptedFlash] = useState<{
    playerId: string;
    word: string;
    earnedLife: boolean;
    powerUp?: PowerUpType | null;
    streakCount: number;
    at: number;
  } | null>(null);
  const [reactions, setReactions] = useState<ReactionBurst[]>([]);

  const prevTurnIdRef = useRef<number>(0);
  const prevPhaseRef = useRef<string>('LOBBY');
  const prevCountdownRef = useRef<number>(0);
  const prevUrgencyRef = useRef<string>('calm');
  const comboRef = useRef<number>(0);

  const sendEvent = useCallback((event: ClientEvent) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(event));
    }
  }, []);

  const connectAndJoin = useCallback((code: string) => {
    const upperCode = code.trim().toUpperCase();
    activeCodeRef.current = upperCode;
    setErrorMsg(null);

    const existing = wsRef.current;
    if (existing && existing.readyState === WebSocket.OPEN) {
      existing.send(
        JSON.stringify({
          type: 'room:join',
          code: upperCode,
          player: profileRef.current,
        } satisfies ClientEvent)
      );
      return;
    }

    if (existing) {
      existing.close();
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      if (activeCodeRef.current) {
        ws.send(
          JSON.stringify({
            type: 'room:join',
            code: activeCodeRef.current,
            player: profileRef.current,
          } satisfies ClientEvent)
        );
      }
    };

    ws.onmessage = (msg) => {
      let ev: ServerEvent;
      try {
        ev = JSON.parse(msg.data as string) as ServerEvent;
      } catch {
        return;
      }

      switch (ev.type) {
        case 'room:state': {
          const next = ev.room;
          if (
            next.phase === 'COUNTDOWN' &&
            next.countdownSeconds > 0 &&
            next.countdownSeconds <= 3 &&
            next.countdownSeconds !== prevCountdownRef.current
          ) {
            sfx.playCountdownBeep(next.countdownSeconds);
          }
          if (next.phase === 'PLAYING' && prevPhaseRef.current !== 'PLAYING') {
            comboRef.current = 0;
            sfx.playStartFanfare();
          } else if (
            next.phase === 'PLAYING' &&
            next.turnId !== prevTurnIdRef.current &&
            next.activePlayerId === profileRef.current.id
          ) {
            sfx.playTurnStart();
          }
          if (next.phase === 'ROUND_OVER' && prevPhaseRef.current !== 'ROUND_OVER' && next.winner) {
            sfx.playVictory();
          }
          prevCountdownRef.current = next.countdownSeconds;
          prevTurnIdRef.current = next.turnId;
          prevPhaseRef.current = next.phase;
          prevUrgencyRef.current = next.fuseUrgency;
          setRoom(next);
          break;
        }

        case 'room:error': {
          setErrorMsg(ev.message);
          break;
        }

        case 'player:typing': {
          setRoom((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              players: prev.players.map((p) =>
                p.id === ev.playerId ? { ...p, liveInput: ev.text } : p
              ),
            };
          });
          break;
        }

        case 'word:accepted': {
          comboRef.current = ev.streakCount;
          if (ev.earnedLife || ev.powerUp === 'heart') {
            sfx.playExtraLife();
          } else {
            sfx.playWordAccepted(comboRef.current);
          }
          setAcceptedFlash({
            playerId: ev.playerId,
            word: ev.word,
            earnedLife: ev.earnedLife,
            powerUp: ev.powerUp,
            streakCount: ev.streakCount,
            at: Date.now(),
          });
          setRejectInfo(null);
          break;
        }

        case 'word:rejected': {
          if (ev.playerId === profileRef.current.id) {
            if (ev.reason === 'contains_banned_letter' || ev.reason === 'word_banned') {
              sfx.playBannedBuzz();
            } else {
              sfx.playWordRejected();
            }
            setRejectInfo({ word: ev.word, reason: ev.reason, at: Date.now() });
          }
          break;
        }

        case 'bomb:exploded': {
          comboRef.current = 0;
          if (ev.shieldBlocked) {
            sfx.playExtraLife();
          } else {
            sfx.playExplosion();
          }
          setExplosionFlash({
            playerId: ev.playerId,
            sampleWord: ev.sampleWord,
            shieldBlocked: ev.shieldBlocked,
            at: Date.now(),
          });
          setRoom((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              players: prev.players.map((p) =>
                p.id === ev.playerId
                  ? { ...p, lives: ev.livesRemaining, eliminated: ev.eliminated }
                  : p
              ),
            };
          });
          break;
        }

        case 'fuse:urgency': {
          if (ev.level === 'critical' && prevUrgencyRef.current !== 'critical') {
            sfx.playCriticalWarning();
          }
          prevUrgencyRef.current = ev.level;
          setRoom((prev) => (prev ? { ...prev, fuseUrgency: ev.level } : prev));
          break;
        }

        case 'chat:message': {
          if (ev.message.type === 'user' && ev.message.senderId !== profileRef.current.id) {
            sfx.playChatPing();
          }
          setRoom((prev) => {
            if (!prev) return prev;
            if (prev.chatMessages.some((m) => m.id === ev.message.id)) return prev;
            return {
              ...prev,
              chatMessages: [...prev.chatMessages.slice(-59), ev.message],
            };
          });
          break;
        }

        case 'reaction:burst': {
          setReactions((prev) => [...prev.slice(-15), ev.burst]);
          setTimeout(() => {
            setReactions((prev) => prev.filter((r) => r.id !== ev.burst.id));
          }, 1700);
          break;
        }
      }
    };

    ws.onclose = () => {
      setConnected(false);
      // Auto-reconnect if still in a room
      const codeToRejoin = activeCodeRef.current;
      if (codeToRejoin) {
        setTimeout(() => {
          if (activeCodeRef.current === codeToRejoin) {
            connectAndJoin(codeToRejoin);
          }
        }, 1200);
      }
    };
  }, []);

  const leaveRoom = useCallback(() => {
    activeCodeRef.current = null;
    sendEvent({ type: 'room:leave' });
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setRoom(null);
    setConnected(false);
    setErrorMsg(null);
    setRejectInfo(null);
    setExplosionFlash(null);
    setAcceptedFlash(null);
    prevTurnIdRef.current = 0;
    prevPhaseRef.current = 'LOBBY';
  }, [sendEvent]);

  // Clear explosion flash after 1.9s
  useEffect(() => {
    if (!explosionFlash) return;
    const timer = setTimeout(() => setExplosionFlash(null), 1900);
    return () => clearTimeout(timer);
  }, [explosionFlash]);

  // Clear accepted word flash after 1.3s
  useEffect(() => {
    if (!acceptedFlash) return;
    const timer = setTimeout(() => setAcceptedFlash(null), 1300);
    return () => clearTimeout(timer);
  }, [acceptedFlash]);

  // Clear word rejection banner after 2.6s
  useEffect(() => {
    if (!rejectInfo) return;
    const timer = setTimeout(() => setRejectInfo(null), 2600);
    return () => clearTimeout(timer);
  }, [rejectInfo]);

  // Synchronized ticking sound effect during active play
  useEffect(() => {
    if (!room || room.phase !== 'PLAYING') return;
    const intervalMs =
      room.fuseUrgency === 'critical' ? 260 : room.fuseUrgency === 'warm' ? 500 : 900;
    const timer = setInterval(() => {
      sfx.playTick(room.fuseUrgency);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [room?.phase, room?.fuseUrgency]);

  // Sync profile edits inside active room
  const syncProfile = useCallback(
    (next: GuestProfile) => {
      sendEvent({
        type: 'room:updateProfile',
        name: next.name,
        avatarId: next.avatarId,
        color: next.color,
      });
    },
    [sendEvent]
  );

  // Cleanup socket on unmount
  useEffect(() => {
    return () => {
      activeCodeRef.current = null;
      wsRef.current?.close();
    };
  }, []);

  return {
    connected,
    room,
    errorMsg,
    clearError: () => setErrorMsg(null),
    rejectInfo,
    explosionFlash,
    acceptedFlash,
    reactions,
    joinRoom: connectAndJoin,
    leaveRoom,
    syncProfile,
    toggleSeat: (seated: boolean) => sendEvent({ type: 'seat:toggle', seated }),
    setTeam: (team: TeamId) => sendEvent({ type: 'team:set', team }),
    addBot: (difficulty: BotDifficulty) => sendEvent({ type: 'bot:add', difficulty }),
    removeBot: (botId: string) => sendEvent({ type: 'bot:remove', botId }),
    kickPlayer: (targetId: string) => sendEvent({ type: 'host:kick', targetId }),
    transferHost: (targetId: string) => sendEvent({ type: 'host:transfer', targetId }),
    voteMode: (mode: GameMode) => sendEvent({ type: 'vote:mode', mode }),
    updateRules: (payload: {
      name?: string;
      language?: Language;
      visibility?: Visibility;
      rules?: Partial<RoomRules>;
    }) => sendEvent({ type: 'rules:update', ...payload }),
    startGame: () => sendEvent({ type: 'game:start' }),
    resetGame: () => sendEvent({ type: 'game:reset' }),
    sendTyping: (text: string) => sendEvent({ type: 'turn:typing', text }),
    submitWord: (word: string) => sendEvent({ type: 'turn:submit', word }),
    sendChat: (text: string) => sendEvent({ type: 'chat:send', text }),
    sendReaction: (emoji: string) => sendEvent({ type: 'reaction:send', emoji }),
  };
}
