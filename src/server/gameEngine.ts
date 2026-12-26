import { WebSocket } from 'ws';
import {
  ALLOWED_REACTIONS,
  BotDifficulty,
  ChatMessage,
  ClientEvent,
  DEFAULT_BONUS_ALPHABET,
  DEFAULT_RULES,
  FuseUrgency,
  GuestProfile,
  Language,
  MissedPromptEntry,
  PlayerState,
  PodiumEntry,
  PowerUpType,
  PublicRoomSummary,
  RecentWordEntry,
  RoomPhase,
  RoomRules,
  RoomSnapshot,
  RoundAward,
  ServerEvent,
  TeamId,
  Visibility,
  WinnerSummary,
} from '../shared/types.ts';
import { dictionaryHub, normalizeWord } from './dictionaries.ts';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const BOT_NAMES: Record<Language, string[]> = {
  en: ['SparkyBot', 'LexiBot', 'FuseBot', 'TurboWord', 'BlitzBot', 'EchoBot', 'NitroBot', 'ZetaBot'],
  fr: ['MotsBot', 'FuseeBot', 'LutinBot', 'PlumeBot', 'EclairBot', 'VifBot', 'VoltBot', 'CarambaBot'],
  es: ['ChispaBot', 'LetraBot', 'RayoBot', 'PlumaBot', 'VelozBot', 'EcoBot', 'BravoBot', 'DeltaBot'],
};
const BOT_AVATARS = ['bot_spark', 'bot_cube', 'bot_owl', 'bot_fox', 'bot_knight', 'bot_sage'];
const BOT_COLORS = ['#4BB8B2', '#F2B84B', '#E88B9C', '#8FA858', '#9D83D6', '#E87A24'];
// API-created bot rooms stay listed and alive without any human connected;
// they are destroyed after this much idle time with zero humans.
const BOT_ROOM_IDLE_MS = 30 * 60_000;

const BOT_BANTER = {
  join: [
    'Warming up my circuits!',
    'Ready to pass the bomb.',
    'May the fastest fingers win!',
    'Let me crack my pixel knuckles.',
  ],
  clutch: [
    'Whew, right on the wire!',
    'Too close for comfort!',
    'Still ticking!',
  ],
  eliminated: [
    'Oof, short-circuited.',
    'GG, that syllable got me!',
    'I will be back next round!',
  ],
  win: [
    'Beep boop, victory achieved!',
    'Good match everyone!',
    'Not bad for a cube of pixels.',
  ],
};

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function sanitizeBannedLetters(raw?: string[]): string[] {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const ch = item.trim().toUpperCase();
    if (ch.length === 1 && ch >= 'A' && ch <= 'Z') {
      unique.add(ch);
      if (unique.size >= 4) break;
    }
  }
  return Array.from(unique).sort();
}

function sanitizeWordList(raw?: string[]): string[] {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const norm = normalizeWord(item);
    if (norm.length >= 2 && norm.length <= 28) {
      unique.add(norm);
      if (unique.size >= 40) break;
    }
  }
  return Array.from(unique);
}

function pickBalancedTeam(players: InternalPlayer[]): TeamId {
  let countA = 0;
  let countB = 0;
  for (const p of players) {
    if (!p.isSeated) continue;
    if (p.team === 'B') countB++;
    else countA++;
  }
  return countA <= countB ? 'A' : 'B';
}

const POWER_UP_POOL: PowerUpType[] = ['shield', 'heart', 'freeze'];

interface InternalPlayer extends PlayerState {
  disconnectTimer?: ReturnType<typeof setTimeout>;
  bonusProgress?: Record<string, number>;
}

interface InternalRoom {
  code: string;
  name: string;
  visibility: Visibility;
  language: Language;
  hostId: string;
  phase: RoomPhase;
  countdownSeconds: number;
  rules: RoomRules;
  players: InternalPlayer[];
  activePlayerId: string | null;
  currentPrompt: string;
  promptWordCount: number;
  activePowerUp: PowerUpType | null;
  promptFailCount: number;
  turnId: number;
  streakCount: number;
  turnStartedAt: number;
  bombExplodesAt: number;
  fuseDurationMs: number;
  fuseUrgency: FuseUrgency;
  usedWords: Set<string>;
  recentWords: RecentWordEntry[];
  missedPrompts: MissedPromptEntry[];
  podium: PodiumEntry[];
  awards: RoundAward[];
  nextRoundVotes: Record<string, string>;
  roundStartedAt?: number;
  lastExplodedTurnId?: number;
  winner: WinnerSummary | null;
  winningTeam: TeamId | null;
  chatMessages: ChatMessage[];
  sockets: Map<string, WebSocket>; // playerId -> ws
  tickInterval?: ReturnType<typeof setInterval>;
  countdownInterval?: ReturnType<typeof setInterval>;
  botTimer?: ReturnType<typeof setTimeout>;
  cleanupTimer?: ReturnType<typeof setTimeout>;
  /** True when created via the API with seeded bots — stays listed/alive with zero humans. */
  botRoom?: boolean;
}

function makeId(): string {
  return Math.random().toString(36).slice(2, 10);
}

function randomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

function sanitizeName(name: string, fallback = 'Player'): string {
  const cleaned = name.trim().replace(/\s+/g, ' ').slice(0, 18);
  return cleaned || fallback;
}

function getMissingBonusLetters(collected: string[], bonusAlphabet: Record<string, number>): string[] {
  const have = new Set(collected);
  return ALPHABET.filter((ch) => (bonusAlphabet[ch] ?? 0) > 0 && !have.has(ch));
}

function sanitizeBonusAlphabet(raw?: Record<string, number>): Record<string, number> {
  const next: Record<string, number> = { ...DEFAULT_BONUS_ALPHABET };
  if (!raw) return next;
  for (const ch of ALPHABET) {
    if (typeof raw[ch] === 'number' && Number.isFinite(raw[ch])) {
      next[ch] = Math.max(0, Math.min(3, Math.floor(raw[ch])));
    }
  }
  return next;
}

export class GameEngine {
  private rooms = new Map<string, InternalRoom>();
  private socketRoomMap = new Map<WebSocket, { roomCode: string; playerId: string }>();

  public getPublicRooms(): PublicRoomSummary[] {
    const list: PublicRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.visibility !== 'public') continue;
      const connectedHumans = room.players.filter((p) => !p.isBot && p.connected).length;
      // Bot rooms (created via the API with seeded bots) stay listed even
      // with zero humans so players can find and join them.
      if (!room.botRoom && connectedHumans === 0 && room.players.every((p) => p.isBot || !p.connected)) continue;
      const host = room.players.find((p) => p.id === room.hostId);
      list.push({
        code: room.code,
        name: room.name,
        language: room.language,
        phase: room.phase,
        gameMode: room.rules.gameMode,
        fuseRange: room.rules.fuseRange,
        bannedLetters: [...room.rules.bannedLetters],
        playerCount: room.botRoom
          ? room.players.filter((p) => p.isSeated).length
          : room.players.filter((p) => !p.isBot).length,
        seatedCount: room.players.filter((p) => p.isSeated).length,
        maxSeats: room.rules.maxPlayers,
        hostName: host?.name ?? 'Host',
      });
    }
    return list.sort((a, b) => b.playerCount - a.playerCount);
  }

  public getLobbyStats(): {
    totalPlayers: number;
    publicRoomsCount: number;
    privateRoomsCount: number;
  } {
    let totalPlayers = 0;
    let publicRoomsCount = 0;
    let privateRoomsCount = 0;

    for (const room of this.rooms.values()) {
      const activeHumans = room.players.filter((p) => !p.isBot && p.connected).length;
      if (activeHumans === 0) continue;
      totalPlayers += activeHumans;
      if (room.visibility === 'public') {
        publicRoomsCount += 1;
      } else {
        privateRoomsCount += 1;
      }
    }

    return { totalPlayers, publicRoomsCount, privateRoomsCount };
  }

  public createRoom(params: {
    name?: string;
    language?: Language;
    visibility?: Visibility;
    rules?: Partial<RoomRules>;
  /** Seed this many CPU bots at creation (0 = none). */
  bots?: number;
  /** Difficulty of the seeded bots (default 'medium'). */
  botDifficulty?: BotDifficulty;
  /** Requested 4-char code. If the room already exists, it is reused as-is
   *  (idempotent — safe for a cron that keeps a bot room alive). */
  code?: string;
  }): { code: string; reused?: boolean } {
    let code = randomCode();
    if (params.code) {
      const wanted = String(params.code).trim().toUpperCase();
      // Requested codes may use the full alphabet (O/0, I/1 ambiguity only
      // matters for randomly generated codes).
      if (/^[A-Z0-9]{4}$/.test(wanted)) {
        if (this.rooms.has(wanted)) {
          return { code: wanted, reused: true };
        }
        code = wanted;
      }
    }
    while (this.rooms.has(code)) {
      code = randomCode();
    }

    const language: Language =
      params.language === 'fr' || params.language === 'es' ? params.language : 'en';
    const visibility: Visibility = params.visibility === 'private' ? 'private' : 'public';
    const roomName = sanitizeName(params.name ?? '', `${language.toUpperCase()} BombParty`);

    const rules: RoomRules = {
      startingLives: Math.max(1, Math.min(10, params.rules?.startingLives ?? DEFAULT_RULES.startingLives)),
      maxLives: Math.max(1, Math.min(10, params.rules?.maxLives ?? DEFAULT_RULES.maxLives)),
      minTurnSeconds: Math.max(1, Math.min(15, params.rules?.minTurnSeconds ?? DEFAULT_RULES.minTurnSeconds)),
      maxPromptAge: Math.max(1, Math.min(10, params.rules?.maxPromptAge ?? DEFAULT_RULES.maxPromptAge)),
      maxPlayers: Math.max(2, Math.min(16, params.rules?.maxPlayers ?? DEFAULT_RULES.maxPlayers)),
      fuseRange: params.rules?.fuseRange ?? DEFAULT_RULES.fuseRange,
      gameMode:
        params.rules?.gameMode === 'sudden_death' || params.rules?.gameMode === 'teams'
          ? params.rules.gameMode
          : 'classic',
      bannedLetters: sanitizeBannedLetters(params.rules?.bannedLetters),
      powerUpsEnabled: params.rules?.powerUpsEnabled ?? DEFAULT_RULES.powerUpsEnabled,
      customWords: sanitizeWordList(params.rules?.customWords),
      bannedWords: sanitizeWordList(params.rules?.bannedWords),
      promptDifficulty: params.rules?.promptDifficulty ?? DEFAULT_RULES.promptDifficulty,
      alphabetBonusEnabled: params.rules?.alphabetBonusEnabled ?? DEFAULT_RULES.alphabetBonusEnabled,
      bonusAlphabet: sanitizeBonusAlphabet(params.rules?.bonusAlphabet),
    };
    if (rules.maxLives < rules.startingLives) {
      rules.maxLives = rules.startingLives;
    }

    const botCount = Math.max(0, Math.min(Number(params.bots ?? 0) || 0, rules.maxPlayers));
    const botDifficulty: BotDifficulty =
      params.botDifficulty === 'easy' || params.botDifficulty === 'hard'
        ? params.botDifficulty
        : 'medium';

    const room: InternalRoom = {
      code,
      name: roomName,
      visibility,
      language,
      hostId: '',
      phase: 'LOBBY',
      countdownSeconds: 0,
      rules,
      players: [],
      activePlayerId: null,
      currentPrompt: '',
      promptWordCount: 0,
      activePowerUp: null,
      promptFailCount: 0,
      turnId: 0,
      streakCount: 0,
      turnStartedAt: 0,
      bombExplodesAt: 0,
      fuseDurationMs: 12000,
      fuseUrgency: 'calm',
      usedWords: new Set<string>(),
      recentWords: [],
      missedPrompts: [],
      podium: [],
      awards: [],
      nextRoundVotes: {},
      winner: null,
      winningTeam: null,
      chatMessages: [
        {
          id: makeId(),
          type: 'system',
          text: `Room ${code} created. Take a seat and press Start Round when ready!`,
          timestamp: Date.now(),
        },
      ],
      sockets: new Map(),
      botRoom: botCount > 0 ? true : undefined,
    };

    // Seed CPU bots (quiet: no auto-countdown — the game starts when the
    // first human joins, matching normal lobby behavior).
    for (let i = 0; i < botCount; i++) {
      this.addBot(room, botDifficulty, true);
    }

    // Auto-expire rooms nobody ever connects to: 60s for normal rooms,
    // 30 min idle for bot rooms (they are listed in the lobby meanwhile).
    room.cleanupTimer = setTimeout(() => {
      if (room.players.filter((p) => !p.isBot && p.connected).length === 0) {
        this.destroyRoom(code);
      }
    }, room.botRoom ? BOT_ROOM_IDLE_MS : 60_000);

    this.rooms.set(code, room);
    return { code };
  }

  public roomExists(code: string): boolean {
    return this.rooms.has(code.trim().toUpperCase());
  }

  private destroyRoom(code: string) {
    const room = this.rooms.get(code);
    if (!room) return;
    if (room.tickInterval) clearInterval(room.tickInterval);
    if (room.countdownInterval) clearInterval(room.countdownInterval);
    if (room.botTimer) clearTimeout(room.botTimer);
    if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
    for (const p of room.players) {
      if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
    }
    this.rooms.delete(code);
  }

  public handleConnection(ws: WebSocket) {
    ws.on('message', (raw) => {
      let event: ClientEvent;
      try {
        event = JSON.parse(raw.toString()) as ClientEvent;
      } catch {
        return;
      }
      this.handleClientEvent(ws, event);
    });

    ws.on('close', () => {
      this.handleDisconnect(ws);
    });
  }

  private send(ws: WebSocket, event: ServerEvent) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(event));
    }
  }

  private broadcast(room: InternalRoom, event: ServerEvent) {
    const payload = JSON.stringify(event);
    for (const ws of room.sockets.values()) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(payload);
      }
    }
  }

  private snapshot(room: InternalRoom): RoomSnapshot {
    return {
      code: room.code,
      name: room.name,
      visibility: room.visibility,
      language: room.language,
      hostId: room.hostId,
      phase: room.phase,
      countdownSeconds: room.countdownSeconds,
      rules: {
        ...room.rules,
        bannedLetters: [...room.rules.bannedLetters],
        customWords: [...room.rules.customWords],
        bannedWords: [...room.rules.bannedWords],
        bonusAlphabet: { ...room.rules.bonusAlphabet },
      },
      players: room.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatarId: p.avatarId,
        color: p.color,
        isBot: p.isBot,
        botDifficulty: p.botDifficulty,
        isSeated: p.isSeated,
        team: p.team,
        hasShield: Boolean(p.hasShield),
        connected: p.connected,
        lives: p.lives,
        maxLives: p.maxLives,
        eliminated: p.eliminated,
        eliminatedAt: p.eliminatedAt,
        bonusLetters: [...p.bonusLetters],
        liveInput: p.liveInput,
        lastWord: p.lastWord,
        wordsPlayed: p.wordsPlayed,
        streak: p.streak ?? 0,
        longestWord: p.longestWord,
        fastestWordMs: p.fastestWordMs,
        criticalSaves: p.criticalSaves,
        alphabetCompletions: p.alphabetCompletions,
      })),
      activePlayerId: room.activePlayerId,
      currentPrompt: room.currentPrompt,
      promptWordCount: room.promptWordCount,
      activePowerUp: room.activePowerUp,
      turnId: room.turnId,
      streakCount: room.streakCount,
      fuseUrgency: room.fuseUrgency,
      fuseRemainingMs:
        room.phase === 'PLAYING' ? Math.max(0, room.bombExplodesAt - Date.now()) : undefined,
      fuseDurationMs: room.phase === 'PLAYING' ? room.fuseDurationMs : undefined,
      usedWordsCount: room.usedWords.size,
      recentWords: [...room.recentWords],
      missedPrompts: [...room.missedPrompts],
      podium: [...room.podium],
      awards: [...room.awards],
      nextRoundVotes: { ...(room.nextRoundVotes as Record<string, 'classic' | 'sudden_death' | 'teams'>) },
      roundStartedAt: room.roundStartedAt,
      winner: room.winner ? { ...room.winner } : null,
      winningTeam: room.winningTeam,
      chatMessages: room.chatMessages.slice(-60),
    };
  }

  private broadcastState(room: InternalRoom) {
    this.broadcast(room, { type: 'room:state', room: this.snapshot(room) });
  }

  private pushSystemMessage(room: InternalRoom, text: string) {
    const message: ChatMessage = {
      id: makeId(),
      type: 'system',
      text,
      timestamp: Date.now(),
    };
    room.chatMessages.push(message);
    if (room.chatMessages.length > 100) room.chatMessages.shift();
    this.broadcast(room, { type: 'chat:message', message });
  }

  private pushBotBanter(room: InternalRoom, bot: InternalPlayer, line: string) {
    const message: ChatMessage = {
      id: makeId(),
      type: 'user',
      senderId: bot.id,
      senderName: bot.name,
      senderColor: bot.color,
      text: line,
      timestamp: Date.now(),
    };
    room.chatMessages.push(message);
    if (room.chatMessages.length > 100) room.chatMessages.shift();
    this.broadcast(room, { type: 'chat:message', message });
  }

  private handleClientEvent(ws: WebSocket, event: ClientEvent) {
    if (event.type === 'room:join') {
      this.joinRoom(ws, event.code, event.player);
      return;
    }

    const session = this.socketRoomMap.get(ws);
    if (!session) return;
    const room = this.rooms.get(session.roomCode);
    if (!room) return;
    const player = room.players.find((p) => p.id === session.playerId);
    if (!player) return;

    switch (event.type) {
      case 'room:leave':
        this.removePlayer(room, player.id, true);
        this.socketRoomMap.delete(ws);
        break;

      case 'room:updateProfile': {
        player.name = sanitizeName(event.name, player.name);
        player.avatarId = event.avatarId || player.avatarId;
        player.color = event.color || player.color;
        this.broadcastState(room);
        break;
      }

      case 'seat:toggle': {
        if (room.phase === 'PLAYING') return;
        const seatedCount = room.players.filter((p) => p.isSeated).length;
        if (event.seated && !player.isSeated && seatedCount >= room.rules.maxPlayers) {
          this.send(ws, {
            type: 'room:error',
            message: `All ${room.rules.maxPlayers} seats are full.`,
          });
          return;
        }
        player.isSeated = event.seated;
        if (event.seated && !player.team) {
          player.team = pickBalancedTeam(room.players);
        }
        const nextSeated = room.players.filter((p) => p.isSeated).length;
        if (room.phase === 'LOBBY' && nextSeated >= 2) {
          this.startCountdown(room, 10);
          return;
        }
        if (room.phase === 'COUNTDOWN' && nextSeated < 2) {
          this.cancelCountdownToLobby(room);
          return;
        }
        this.broadcastState(room);
        break;
      }

      case 'team:set': {
        if (room.phase === 'PLAYING') return;
        player.team = event.team === 'B' ? 'B' : 'A';
        this.broadcastState(room);
        break;
      }

      case 'bot:add': {
        if (player.id !== room.hostId) return;
        if (room.phase === 'PLAYING') return;
        const seatedCount = room.players.filter((p) => p.isSeated).length;
        if (seatedCount >= room.rules.maxPlayers) {
          this.send(ws, {
            type: 'room:error',
            message: `Table is full (max ${room.rules.maxPlayers} seats).`,
          });
          return;
        }
        this.addBot(room, event.difficulty);
        break;
      }

      case 'bot:remove': {
        if (player.id !== room.hostId) return;
        if (room.phase === 'PLAYING') return;
        room.players = room.players.filter((p) => p.id !== event.botId);
        const nextSeated = room.players.filter((p) => p.isSeated).length;
        if (room.phase === 'COUNTDOWN' && nextSeated < 2) {
          this.cancelCountdownToLobby(room);
          return;
        }
        this.broadcastState(room);
        break;
      }

      case 'host:kick': {
        if (player.id !== room.hostId || event.targetId === player.id) return;
        const target = room.players.find((p) => p.id === event.targetId);
        if (!target) return;
        const targetWs = room.sockets.get(target.id);
        if (targetWs) {
          this.send(targetWs, {
            type: 'room:error',
            message: `You were removed from ${room.code} by the host.`,
          });
          this.socketRoomMap.delete(targetWs);
          targetWs.close();
        }
        this.removePlayer(room, target.id, true);
        this.pushSystemMessage(room, `${target.name} was removed by the host.`);
        this.broadcastState(room);
        break;
      }

      case 'host:transfer': {
        if (player.id !== room.hostId || event.targetId === player.id) return;
        const target = room.players.find((p) => p.id === event.targetId && !p.isBot);
        if (!target) return;
        room.hostId = target.id;
        this.pushSystemMessage(room, `${target.name} is now the room host.`);
        this.broadcastState(room);
        break;
      }

      case 'vote:mode': {
        if (
          event.mode !== 'classic' &&
          event.mode !== 'sudden_death' &&
          event.mode !== 'teams'
        ) {
          return;
        }
        room.nextRoundVotes[player.id] = event.mode;
        this.broadcastState(room);
        break;
      }

      case 'rules:update': {
        if (player.id !== room.hostId) return;
        if (room.phase === 'PLAYING') return;
        if (event.name !== undefined) room.name = sanitizeName(event.name, room.name);
        if (event.visibility) room.visibility = event.visibility;
        if (event.language) room.language = event.language;
        if (event.rules) {
          if (event.rules.startingLives !== undefined) {
            room.rules.startingLives = Math.max(1, Math.min(10, event.rules.startingLives));
            if (room.rules.maxLives < room.rules.startingLives) {
              room.rules.maxLives = room.rules.startingLives;
            }
          }
          if (event.rules.maxLives !== undefined) {
            room.rules.maxLives = Math.max(room.rules.startingLives, Math.min(10, event.rules.maxLives));
          }
          if (event.rules.minTurnSeconds !== undefined) {
            room.rules.minTurnSeconds = Math.max(1, Math.min(15, event.rules.minTurnSeconds));
          }
          if (event.rules.maxPromptAge !== undefined) {
            room.rules.maxPromptAge = Math.max(1, Math.min(10, event.rules.maxPromptAge));
          }
          if (event.rules.maxPlayers !== undefined) {
            room.rules.maxPlayers = Math.max(2, Math.min(16, event.rules.maxPlayers));
          }
          if (event.rules.fuseRange) room.rules.fuseRange = event.rules.fuseRange;
          if (
            event.rules.gameMode === 'classic' ||
            event.rules.gameMode === 'sudden_death' ||
            event.rules.gameMode === 'teams'
          ) {
            room.rules.gameMode = event.rules.gameMode;
          }
          if (Array.isArray(event.rules.bannedLetters)) {
            room.rules.bannedLetters = sanitizeBannedLetters(event.rules.bannedLetters);
          }
          if (event.rules.powerUpsEnabled !== undefined) {
            room.rules.powerUpsEnabled = Boolean(event.rules.powerUpsEnabled);
          }
          if (Array.isArray(event.rules.customWords)) {
            room.rules.customWords = sanitizeWordList(event.rules.customWords);
          }
          if (Array.isArray(event.rules.bannedWords)) {
            room.rules.bannedWords = sanitizeWordList(event.rules.bannedWords);
          }
          if (event.rules.promptDifficulty) room.rules.promptDifficulty = event.rules.promptDifficulty;
          if (event.rules.bonusAlphabet) {
            room.rules.bonusAlphabet = sanitizeBonusAlphabet(event.rules.bonusAlphabet);
            const anyRequired = ALPHABET.some((ch) => room.rules.bonusAlphabet[ch] > 0);
            room.rules.alphabetBonusEnabled = anyRequired;
          } else if (event.rules.alphabetBonusEnabled !== undefined) {
            room.rules.alphabetBonusEnabled = event.rules.alphabetBonusEnabled;
          }
          const effectiveLives =
            room.rules.gameMode === 'sudden_death' ? 1 : room.rules.startingLives;
          const effectiveMaxLives =
            room.rules.gameMode === 'sudden_death' ? 1 : room.rules.maxLives;
          for (const p of room.players) {
            p.lives = effectiveLives;
            p.maxLives = effectiveMaxLives;
          }
        }
        this.broadcastState(room);
        break;
      }

      case 'game:start': {
        if (player.id !== room.hostId) return;
        if (room.phase === 'PLAYING') return;
        const seated = room.players.filter((p) => p.isSeated);
        if (seated.length < 2) {
          this.send(ws, {
            type: 'room:error',
            message: 'Need at least 2 seated players (or add a CPU bot) to start.',
          });
          return;
        }
        if (room.phase === 'COUNTDOWN') {
          if (room.countdownInterval) {
            clearInterval(room.countdownInterval);
            room.countdownInterval = undefined;
          }
          this.startPlaying(room);
          return;
        }
        this.startCountdown(room, 10);
        break;
      }

      case 'game:reset': {
        if (player.id !== room.hostId) return;
        this.resetToLobby(room);
        break;
      }

      case 'turn:typing': {
        if (room.phase !== 'PLAYING' || room.activePlayerId !== player.id) return;
        const safeText = event.text.slice(0, 32);
        player.liveInput = safeText;
        this.broadcast(room, { type: 'player:typing', playerId: player.id, text: safeText });
        break;
      }

      case 'turn:submit': {
        if (room.phase !== 'PLAYING') return;
        if (room.activePlayerId !== player.id) {
          this.send(ws, { type: 'word:rejected', playerId: player.id, reason: 'not_your_turn' });
          return;
        }
        this.handleWordSubmission(room, player, event.word);
        break;
      }

      case 'chat:send': {
        const text = event.text.trim().slice(0, 240);
        if (!text) return;
        const message: ChatMessage = {
          id: makeId(),
          type: 'user',
          senderId: player.id,
          senderName: player.name,
          senderColor: player.color,
          text,
          timestamp: Date.now(),
        };
        room.chatMessages.push(message);
        if (room.chatMessages.length > 100) room.chatMessages.shift();
        this.broadcast(room, { type: 'chat:message', message });
        break;
      }

      case 'reaction:send': {
        if (!ALLOWED_REACTIONS.includes(event.emoji)) return;
        this.broadcast(room, {
          type: 'reaction:burst',
          burst: {
            id: makeId(),
            playerId: player.id,
            emoji: event.emoji,
            timestamp: Date.now(),
          },
        });
        break;
      }
    }
  }

  private joinRoom(ws: WebSocket, rawCode: string, profile: GuestProfile) {
    const code = rawCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      this.send(ws, { type: 'room:error', message: `Room "${code}" was not found.` });
      return;
    }

    // Leave any prior room attached to this socket
    const prev = this.socketRoomMap.get(ws);
    if (prev && prev.roomCode !== code) {
      const prevRoom = this.rooms.get(prev.roomCode);
      if (prevRoom) this.removePlayer(prevRoom, prev.playerId, true);
    }

    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = undefined;
    }

    const playerId = profile.id || makeId();
    const existing = room.players.find((p) => p.id === playerId);
    const seatedCount = room.players.filter((p) => p.isSeated).length;

    if (existing) {
      if (existing.disconnectTimer) {
        clearTimeout(existing.disconnectTimer);
        existing.disconnectTimer = undefined;
      }
      existing.connected = true;
      existing.name = sanitizeName(profile.name, existing.name);
      existing.avatarId = profile.avatarId || existing.avatarId;
      existing.color = profile.color || existing.color;
    } else {
      const autoSeat = room.phase === 'LOBBY' && seatedCount < room.rules.maxPlayers;
      const newPlayer: InternalPlayer = {
        id: playerId,
        name: sanitizeName(profile.name, 'Guest'),
        avatarId: profile.avatarId || 'px1',
        color: profile.color || '#F59E0B',
        isBot: false,
        isSeated: autoSeat,
        team: pickBalancedTeam(room.players),
        hasShield: false,
        connected: true,
        lives: room.rules.startingLives,
        maxLives: room.rules.maxLives,
        eliminated: false,
        bonusLetters: [],
        liveInput: '',
        wordsPlayed: 0,
        streak: 0,
      };
      room.players.push(newPlayer);
      this.pushSystemMessage(room, `${newPlayer.name} joined the room.`);
    }

    if (!room.hostId || !room.players.some((p) => p.id === room.hostId && !p.isBot && p.connected)) {
      room.hostId = playerId;
    }

    // A human connected — cancel any pending idle-expiry of the room.
    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = undefined;
    }

    room.sockets.set(playerId, ws);
    this.socketRoomMap.set(ws, { roomCode: code, playerId });

    const nextSeated = room.players.filter((p) => p.isSeated).length;
    if (room.phase === 'LOBBY' && nextSeated >= 2) {
      this.startCountdown(room, 10);
      return;
    }

    this.broadcastState(room);
  }

  private handleDisconnect(ws: WebSocket) {
    const session = this.socketRoomMap.get(ws);
    if (!session) return;
    this.socketRoomMap.delete(ws);

    const room = this.rooms.get(session.roomCode);
    if (!room) return;

    const currentSocket = room.sockets.get(session.playerId);
    if (currentSocket === ws) {
      room.sockets.delete(session.playerId);
    }

    const player = room.players.find((p) => p.id === session.playerId);
    if (!player) return;

    player.connected = false;
    // Allow 10s grace window for quick refreshes
    player.disconnectTimer = setTimeout(() => {
      this.removePlayer(room, player.id, false);
    }, 10_000);

    this.broadcastState(room);
  }

  private removePlayer(room: InternalRoom, playerId: string, immediateLeave: boolean) {
    const idx = room.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return;
    const player = room.players[idx];
    if (player.disconnectTimer) clearTimeout(player.disconnectTimer);

    room.sockets.delete(playerId);
    room.players.splice(idx, 1);

    const remainingHumans = room.players.filter((p) => !p.isBot);
    if (remainingHumans.length === 0) {
      room.cleanupTimer = setTimeout(() => {
        if (room.players.filter((p) => !p.isBot).length === 0) {
          this.destroyRoom(room.code);
        }
      }, room.botRoom ? BOT_ROOM_IDLE_MS : immediateLeave ? 1000 : 15_000);
      return;
    }

    if (room.hostId === playerId) {
      const nextHost = remainingHumans.find((p) => p.connected) ?? remainingHumans[0];
      if (nextHost) {
        room.hostId = nextHost.id;
        this.pushSystemMessage(room, `${nextHost.name} is now the room host.`);
      }
    }

    this.pushSystemMessage(room, `${player.name} left the room.`);

    if (room.phase === 'COUNTDOWN') {
      const nextSeated = room.players.filter((p) => p.isSeated).length;
      if (nextSeated < 2) {
        this.cancelCountdownToLobby(room);
        return;
      }
    }

    // If active turn belonged to removed player during a round, advance turn or end round
    if (room.phase === 'PLAYING') {
      const alive = room.players.filter((p) => p.isSeated && !p.eliminated);
      if (alive.length <= 1) {
        this.finishRound(room, alive[0] ?? null);
        return;
      }
      if (room.activePlayerId === playerId) {
        this.advanceTurn(room, idx - 1, true);
        return;
      }
    }

    this.broadcastState(room);
  }

  private addBot(room: InternalRoom, difficulty: BotDifficulty, quiet = false) {
    const existingNames = new Set(room.players.map((p) => p.name));
    const candidates = BOT_NAMES[room.language];
    const baseName =
      candidates.find((n) => !existingNames.has(n)) ??
      `Bot-${Math.floor(10 + Math.random() * 89)}`;
    const color = BOT_COLORS[room.players.length % BOT_COLORS.length];
    const botAvatar = BOT_AVATARS[room.players.filter((p) => p.isBot).length % BOT_AVATARS.length];
    const effectiveLives =
      room.rules.gameMode === 'sudden_death' ? 1 : room.rules.startingLives;
    const effectiveMaxLives =
      room.rules.gameMode === 'sudden_death' ? 1 : room.rules.maxLives;

    const bot: InternalPlayer = {
      id: `bot_${makeId()}`,
      name: baseName,
      avatarId: botAvatar,
      color,
      isBot: true,
      botDifficulty: difficulty,
      isSeated: true,
      team: pickBalancedTeam(room.players),
      hasShield: false,
      connected: true,
      lives: effectiveLives,
      maxLives: effectiveMaxLives,
      eliminated: false,
      bonusLetters: [],
      streak: 0,
      liveInput: '',
      wordsPlayed: 0,
    };
    room.players.push(bot);
    this.pushSystemMessage(room, `${bot.name} (${difficulty}) joined the table.`);
    this.pushBotBanter(room, bot, pickRandom(BOT_BANTER.join));

    const nextSeated = room.players.filter((p) => p.isSeated).length;
    if (!quiet && room.phase === 'LOBBY' && nextSeated >= 2) {
      this.startCountdown(room, 10);
      return;
    }

    if (!quiet) {
      this.broadcastState(room);
    }
  }

  private cancelCountdownToLobby(room: InternalRoom) {
    if (room.countdownInterval) {
      clearInterval(room.countdownInterval);
      room.countdownInterval = undefined;
    }
    room.phase = 'LOBBY';
    room.countdownSeconds = 0;
    this.broadcastState(room);
  }

  private startCountdown(room: InternalRoom, seconds = 10) {
    if (room.countdownInterval) clearInterval(room.countdownInterval);
    if (room.tickInterval) clearInterval(room.tickInterval);
    if (room.botTimer) clearTimeout(room.botTimer);

    room.phase = 'COUNTDOWN';
    room.countdownSeconds = seconds;
    room.winner = null;
    room.usedWords.clear();
    room.recentWords = [];
    this.broadcastState(room);

    room.countdownInterval = setInterval(() => {
      room.countdownSeconds -= 1;
      if (room.countdownSeconds <= 0) {
        if (room.countdownInterval) clearInterval(room.countdownInterval);
        room.countdownInterval = undefined;
        this.startPlaying(room);
      } else {
        this.broadcastState(room);
      }
    }, 1000);
  }

  private resetFuseDurationMs(rules: RoomRules, turnId = 1): number {
    if (rules.gameMode === 'sudden_death') {
      const shrink = Math.min(3500, turnId * 280);
      const base =
        rules.fuseRange === 'fast' ? 6200 : rules.fuseRange === 'chaotic' ? 4500 : 8800;
      const spread =
        rules.fuseRange === 'chaotic' ? 11000 : rules.fuseRange === 'fast' ? 4200 : 5200;
      return Math.max(3800, base - shrink + Math.floor(Math.random() * spread));
    }
    if (rules.fuseRange === 'fast') {
      return 7000 + Math.floor(Math.random() * 8000); // 7..15s
    }
    if (rules.fuseRange === 'chaotic') {
      return 5000 + Math.floor(Math.random() * 21000); // 5..26s
    }
    return 12000 + Math.floor(Math.random() * 13000); // 12..25s
  }

  private startPlaying(room: InternalRoom) {
    if (room.tickInterval) {
      clearInterval(room.tickInterval);
      room.tickInterval = undefined;
    }
    if (room.countdownInterval) {
      clearInterval(room.countdownInterval);
      room.countdownInterval = undefined;
    }
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = undefined;
    }

    const seated = room.players.filter((p) => p.isSeated);
    if (seated.length < 2) {
      room.phase = 'LOBBY';
      this.broadcastState(room);
      return;
    }

    const isSuddenDeath = room.rules.gameMode === 'sudden_death';
    const isTeams = room.rules.gameMode === 'teams';
    const startLives = isSuddenDeath ? 1 : room.rules.startingLives;
    const maxLives = isSuddenDeath ? 1 : room.rules.maxLives;

    // Balance teams when starting a teams match if anyone is unassigned or all on one team
    if (isTeams) {
      const hasA = seated.some((p) => p.team === 'A');
      const hasB = seated.some((p) => p.team === 'B');
      if (!hasA || !hasB) {
        seated.forEach((p, idx) => {
          p.team = idx % 2 === 0 ? 'A' : 'B';
        });
      }
    }

    for (const p of room.players) {
      p.lives = startLives;
      p.maxLives = maxLives;
      p.hasShield = false;
      p.eliminated = !p.isSeated;
      p.eliminatedAt = undefined;
      p.bonusLetters = [];
      p.bonusProgress = {};
      p.liveInput = '';
      p.lastWord = undefined;
      p.wordsPlayed = 0;
      p.streak = 0;
      p.longestWord = undefined;
      p.fastestWordMs = undefined;
      p.criticalSaves = 0;
      p.alphabetCompletions = 0;
    }

    room.phase = 'PLAYING';
    room.turnId = 1;
    room.streakCount = 0;
    room.activePowerUp = null;
    room.turnStartedAt = Date.now();
    room.lastExplodedTurnId = 0;
    room.promptFailCount = 0;
    room.roundStartedAt = Date.now();
    room.usedWords.clear();
    room.recentWords = [];
    room.missedPrompts = [];
    room.podium = [];
    room.awards = [];
    room.nextRoundVotes = {};
    room.winner = null;
    room.winningTeam = null;
    room.activePlayerId = seated[0].id;
    room.currentPrompt = dictionaryHub.pickPrompt(
      room.language,
      room.rules.promptDifficulty,
      undefined,
      room.rules.bannedLetters
    );
    room.promptWordCount = dictionaryHub.countMatchingWords(
      room.language,
      room.currentPrompt,
      room.rules.bannedLetters
    );
    const firstFuse = this.resetFuseDurationMs(room.rules, 1);
    room.fuseDurationMs = firstFuse;
    room.bombExplodesAt = Date.now() + firstFuse;
    room.fuseUrgency = 'calm';

    const modeTag = isSuddenDeath ? ' [Sudden Death]' : isTeams ? ' [2v2 Teams]' : '';
    const banTag =
      room.rules.bannedLetters.length > 0
        ? ` · No ${room.rules.bannedLetters.join('/')}`
        : '';
    this.pushSystemMessage(
      room,
      `Round started in ${room.language.toUpperCase()}${modeTag}${banTag}!`
    );
    this.broadcastState(room);

    room.tickInterval = setInterval(() => this.onRoomTick(room), 250);
    this.scheduleBotTurnIfNeeded(room);
  }

  private onRoomTick(room: InternalRoom) {
    if (room.phase !== 'PLAYING') return;
    const now = Date.now();
    const remaining = room.bombExplodesAt - now;

    if (remaining <= 0) {
      this.handleBombExplosion(room);
      return;
    }

    const nextUrgency: FuseUrgency =
      remaining <= 3200 ? 'critical' : remaining <= 6500 ? 'warm' : 'calm';
    if (nextUrgency !== room.fuseUrgency) {
      room.fuseUrgency = nextUrgency;
      this.broadcast(room, { type: 'fuse:urgency', level: nextUrgency });
    }
  }

  private handleBombExplosion(room: InternalRoom) {
    if (room.phase !== 'PLAYING' || room.lastExplodedTurnId === room.turnId) return;
    room.lastExplodedTurnId = room.turnId;

    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = undefined;
    }

    const activeIdx = room.players.findIndex((p) => p.id === room.activePlayerId);
    const active = activeIdx >= 0 ? room.players[activeIdx] : undefined;
    const sampleWords = dictionaryHub.findSampleWords(
      room.language,
      room.currentPrompt,
      3,
      room.usedWords,
      room.rules.bannedLetters
    );
    const sampleUpper = sampleWords[0];

    if (active) {
      active.liveInput = '';
      active.streak = 0;
      room.streakCount = 0;
      room.promptFailCount += 1;

      let shieldBlocked = false;
      if (active.hasShield) {
        active.hasShield = false;
        shieldBlocked = true;
        this.pushSystemMessage(room, `${active.name}'s Shield absorbed the blast!`);
      } else {
        active.lives = Math.max(0, active.lives - 1);
        room.missedPrompts.unshift({
          prompt: room.currentPrompt,
          playerName: active.name,
          sampleWord: sampleUpper,
          sampleWords,
          turnNumber: room.turnId,
        });
        if (room.missedPrompts.length > 16) room.missedPrompts.pop();

        if (active.lives <= 0) {
          active.eliminated = true;
          active.eliminatedAt = Date.now();
          this.pushSystemMessage(room, `${active.name} was eliminated!`);
          if (active.isBot && Math.random() < 0.75) {
            this.pushBotBanter(room, active, pickRandom(BOT_BANTER.eliminated));
          }
        } else {
          this.pushSystemMessage(
            room,
            `Boom! ${active.name} lost a life (${active.lives} left).`
          );
        }
      }

      this.broadcast(room, {
        type: 'bomb:exploded',
        playerId: active.id,
        livesRemaining: active.lives,
        eliminated: active.eliminated,
        shieldBlocked,
        sampleWord: shieldBlocked ? undefined : sampleUpper,
      });
    }

    const alive = room.players.filter((p) => p.isSeated && !p.eliminated);
    if (room.rules.gameMode === 'teams') {
      const aliveTeams = new Set(alive.map((p) => p.team ?? 'A'));
      if (aliveTeams.size <= 1) {
        const winTeam = alive[0]?.team ?? 'A';
        room.winningTeam = winTeam;
        this.finishRound(room, alive[0] ?? null);
        return;
      }
    } else if (alive.length <= 1) {
      room.winningTeam = null;
      this.finishRound(room, alive[0] ?? null);
      return;
    }

    this.advanceTurn(room, activeIdx, true);
  }

  private handleWordSubmission(room: InternalRoom, player: InternalPlayer, rawWord: string) {
    const norm = normalizeWord(rawWord);
    const displayWord = rawWord.trim().toUpperCase();
    const ws = room.sockets.get(player.id);

    if (!norm) {
      if (ws)
        this.send(ws, {
          type: 'word:rejected',
          playerId: player.id,
          word: displayWord,
          reason: 'empty',
        });
      return;
    }
    if (!norm.includes(room.currentPrompt.toLowerCase())) {
      if (ws)
        this.send(ws, {
          type: 'word:rejected',
          playerId: player.id,
          word: displayWord,
          reason: 'missing_prompt',
        });
      return;
    }
    if (room.usedWords.has(norm)) {
      if (ws)
        this.send(ws, {
          type: 'word:rejected',
          playerId: player.id,
          word: displayWord,
          reason: 'already_used',
        });
      return;
    }
    const upper = norm.toUpperCase();
    if (
      room.rules.bannedLetters.length > 0 &&
      room.rules.bannedLetters.some((ch) => upper.includes(ch))
    ) {
      if (ws)
        this.send(ws, {
          type: 'word:rejected',
          playerId: player.id,
          word: displayWord,
          reason: 'contains_banned_letter',
        });
      return;
    }
    if (room.rules.bannedWords.includes(norm)) {
      if (ws)
        this.send(ws, {
          type: 'word:rejected',
          playerId: player.id,
          word: displayWord,
          reason: 'word_banned',
        });
      return;
    }
    const isCustomHouseWord = room.rules.customWords.includes(norm);
    if (!isCustomHouseWord && !dictionaryHub.isValidWord(room.language, norm)) {
      if (ws)
        this.send(ws, {
          type: 'word:rejected',
          playerId: player.id,
          word: displayWord,
          reason: 'not_in_dictionary',
        });
      return;
    }

    // Valid word!
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = undefined;
    }

    const now = Date.now();
    const responseMs = Math.max(120, now - (room.turnStartedAt || now));
    const savedOnCritical = room.fuseUrgency === 'critical';

    room.usedWords.add(norm);
    room.promptFailCount = 0;
    room.streakCount += 1;
    player.streak = (player.streak ?? 0) + 1;
    player.liveInput = '';
    player.lastWord = upper;
    player.wordsPlayed += 1;
    if (!player.longestWord || upper.length > player.longestWord.length) {
      player.longestWord = upper;
    }
    if (player.fastestWordMs === undefined || responseMs < player.fastestWordMs) {
      player.fastestWordMs = responseMs;
    }
    if (savedOnCritical) {
      player.criticalSaves = (player.criticalSaves ?? 0) + 1;
      if (player.isBot && Math.random() < 0.45) {
        this.pushBotBanter(room, player, pickRandom(BOT_BANTER.clutch));
      }
    }

    let earnedLife = false;
    const claimedPowerUp = room.activePowerUp;
    room.activePowerUp = null;
    if (claimedPowerUp === 'shield') {
      player.hasShield = true;
      this.pushSystemMessage(room, `${player.name} claimed a Shield!`);
    } else if (claimedPowerUp === 'heart' && player.lives < room.rules.maxLives) {
      player.lives += 1;
      earnedLife = true;
      this.pushSystemMessage(room, `${player.name} grabbed a Bonus Heart (+1 life)!`);
    } else if (claimedPowerUp === 'freeze') {
      room.bombExplodesAt += 4000;
      room.fuseDurationMs = Math.max(room.fuseDurationMs, room.bombExplodesAt - now);
      this.pushSystemMessage(room, `${player.name} triggered Time Freeze (+4s)!`);
    }

    const requiredLetters = ALPHABET.filter((ch) => (room.rules.bonusAlphabet[ch] ?? 0) > 0);
    if (
      room.rules.gameMode !== 'sudden_death' &&
      room.rules.alphabetBonusEnabled &&
      requiredLetters.length > 0
    ) {
      if (!player.bonusProgress) player.bonusProgress = {};
      const seenInWord = new Set<string>();
      for (const ch of upper) {
        if (ch >= 'A' && ch <= 'Z' && !seenInWord.has(ch)) {
          seenInWord.add(ch);
          const req = room.rules.bonusAlphabet[ch] ?? 0;
          if (req > 0) {
            player.bonusProgress[ch] = Math.min(req, (player.bonusProgress[ch] ?? 0) + 1);
          }
        }
      }

      const completedLetters = requiredLetters.filter(
        (ch) => (player.bonusProgress?.[ch] ?? 0) >= (room.rules.bonusAlphabet[ch] ?? 1)
      );

      if (completedLetters.length >= requiredLetters.length) {
        player.bonusProgress = {};
        player.bonusLetters = [];
        player.alphabetCompletions = (player.alphabetCompletions ?? 0) + 1;
        if (player.lives < room.rules.maxLives) {
          player.lives += 1;
          earnedLife = true;
          this.pushSystemMessage(room, `${player.name} completed the alphabet for +1 life!`);
        } else {
          this.pushSystemMessage(room, `${player.name} completed the alphabet!`);
        }
      } else {
        player.bonusLetters = completedLetters;
      }
    }

    room.recentWords.unshift({
      word: upper,
      playerId: player.id,
      playerName: player.name,
      earnedLife,
      powerUp: claimedPowerUp ?? undefined,
    });
    if (room.recentWords.length > 8) room.recentWords.pop();

    // Bump fuse up to minimum turn duration if below threshold
    const minMs = room.rules.minTurnSeconds * 1000;
    if (room.bombExplodesAt - now < minMs) {
      room.bombExplodesAt = now + minMs;
      room.fuseDurationMs = Math.max(room.fuseDurationMs, minMs);
    }

    this.broadcast(room, {
      type: 'word:accepted',
      playerId: player.id,
      word: upper,
      earnedLife,
      powerUp: claimedPowerUp,
      streakCount: room.streakCount,
      bonusLetters: [...player.bonusLetters],
      lives: player.lives,
    });

    const activeIdx = room.players.findIndex((p) => p.id === player.id);
    this.advanceTurn(room, activeIdx, false);
  }

  private advanceTurn(room: InternalRoom, fromIdx: number, resetFuse: boolean) {
    const total = room.players.length;
    let nextPlayer: InternalPlayer | null = null;
    for (let offset = 1; offset <= total; offset++) {
      const candidate = room.players[(fromIdx + offset + total) % total];
      if (candidate && candidate.isSeated && !candidate.eliminated) {
        nextPlayer = candidate;
        break;
      }
    }

    if (!nextPlayer) {
      this.finishRound(room, null);
      return;
    }

    room.activePlayerId = nextPlayer.id;
    room.turnId += 1;
    room.turnStartedAt = Date.now();
    if (!resetFuse || room.promptFailCount >= room.rules.maxPromptAge) {
      room.promptFailCount = 0;
      room.currentPrompt = dictionaryHub.pickPrompt(
        room.language,
        room.rules.promptDifficulty,
        room.currentPrompt,
        room.rules.bannedLetters
      );
      room.promptWordCount = dictionaryHub.countMatchingWords(
        room.language,
        room.currentPrompt,
        room.rules.bannedLetters
      );
    }
    nextPlayer.liveInput = '';

    if (resetFuse) {
      const nextFuse = this.resetFuseDurationMs(room.rules, room.turnId);
      room.fuseDurationMs = nextFuse;
      room.bombExplodesAt = Date.now() + nextFuse;
    }

    // Spawn a power-up syllable periodically in Classic & Teams modes
    if (
      room.rules.powerUpsEnabled &&
      room.rules.gameMode !== 'sudden_death' &&
      room.turnId > 2 &&
      room.turnId % 4 === 0
    ) {
      room.activePowerUp = pickRandom(POWER_UP_POOL);
    } else if (resetFuse) {
      room.activePowerUp = null;
    }

    const rem = room.bombExplodesAt - Date.now();
    const nextUrgency: FuseUrgency =
      rem <= 3200 ? 'critical' : rem <= 6500 ? 'warm' : 'calm';
    room.fuseUrgency = nextUrgency;

    this.broadcastState(room);
    this.scheduleBotTurnIfNeeded(room);
  }

  private scheduleBotTurnIfNeeded(room: InternalRoom) {
    if (room.phase !== 'PLAYING') return;
    const active = room.players.find((p) => p.id === room.activePlayerId);
    if (!active || !active.isBot) return;

    const turnIdSnapshot = room.turnId;
    const difficulty = active.botDifficulty ?? 'medium';
    const missing =
      room.rules.gameMode !== 'sudden_death' && room.rules.alphabetBonusEnabled
        ? getMissingBonusLetters(active.bonusLetters, room.rules.bonusAlphabet)
        : undefined;

    const word = dictionaryHub.findMatchingWord(
      room.language,
      room.currentPrompt,
      room.usedWords,
      difficulty,
      missing,
      room.rules.bannedLetters
    );

    if (!word) return;

    // Easy bots occasionally stall on tight fuses so players can actually defeat them
    const thinkDelay =
      difficulty === 'hard'
        ? 300 + Math.random() * 380
        : difficulty === 'medium'
          ? 550 + Math.random() * 650
          : 950 + Math.random() * 1450;

    const charDelay =
      difficulty === 'hard'
        ? 45 + Math.random() * 35
        : difficulty === 'medium'
          ? 90 + Math.random() * 55
          : 150 + Math.random() * 85;

    let charIndex = 0;

    const typeNext = () => {
      if (room.phase !== 'PLAYING' || room.turnId !== turnIdSnapshot) return;
      if (charIndex < word.length) {
        charIndex += 1;
        active.liveInput = word.slice(0, charIndex);
        this.broadcast(room, {
          type: 'player:typing',
          playerId: active.id,
          text: active.liveInput,
        });
        room.botTimer = setTimeout(typeNext, charDelay);
      } else {
        room.botTimer = setTimeout(() => {
          if (room.phase !== 'PLAYING' || room.turnId !== turnIdSnapshot) return;
          this.handleWordSubmission(room, active, word);
        }, 120);
      }
    };

    room.botTimer = setTimeout(typeNext, thinkDelay);
  }

  private finishRound(room: InternalRoom, winnerPlayer: InternalPlayer | null) {
    if (room.tickInterval) {
      clearInterval(room.tickInterval);
      room.tickInterval = undefined;
    }
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = undefined;
    }

    const seated = room.players.filter((p) => p.isSeated);
    const ranked = [...seated].sort((a, b) => {
      const aAlive = !a.eliminated ? 1 : 0;
      const bAlive = !b.eliminated ? 1 : 0;
      if (aAlive !== bAlive) return bAlive - aAlive;
      const aTime = a.eliminatedAt ?? Number.MAX_SAFE_INTEGER;
      const bTime = b.eliminatedAt ?? Number.MAX_SAFE_INTEGER;
      if (aTime !== bTime) return bTime - aTime;
      return b.wordsPlayed - a.wordsPlayed;
    });

    room.podium = ranked.map((p, idx) => ({
      rank: idx + 1,
      id: p.id,
      name: p.name,
      avatarId: p.avatarId,
      color: p.color,
      isBot: p.isBot,
      team: p.team,
      wordsPlayed: p.wordsPlayed,
      longestWord: p.longestWord,
      survived: !p.eliminated,
    }));

    const awards: RoundAward[] = [];
    const longestHolder = [...seated]
      .filter((p) => p.longestWord)
      .sort((a, b) => (b.longestWord?.length ?? 0) - (a.longestWord?.length ?? 0))[0];
    if (longestHolder?.longestWord) {
      awards.push({
        id: 'longest_word',
        title: 'Wordsmith',
        playerName: longestHolder.name,
        playerColor: longestHolder.color,
        detail: `${longestHolder.longestWord} (${longestHolder.longestWord.length})`,
      });
    }

    const mostWords = [...seated]
      .filter((p) => p.wordsPlayed > 0)
      .sort((a, b) => b.wordsPlayed - a.wordsPlayed)[0];
    if (mostWords) {
      awards.push({
        id: 'most_words',
        title: 'Chatterbox',
        playerName: mostWords.name,
        playerColor: mostWords.color,
        detail: `${mostWords.wordsPlayed} ${mostWords.wordsPlayed === 1 ? 'word' : 'words'}`,
      });
    }

    const fastest = [...seated]
      .filter((p) => p.fastestWordMs !== undefined)
      .sort((a, b) => (a.fastestWordMs ?? 99999) - (b.fastestWordMs ?? 99999))[0];
    if (fastest?.fastestWordMs !== undefined) {
      awards.push({
        id: 'speed_demon',
        title: 'Quick Draw',
        playerName: fastest.name,
        playerColor: fastest.color,
        detail: `${(fastest.fastestWordMs / 1000).toFixed(1)}s`,
      });
    }

    const clutch = [...seated]
      .filter((p) => (p.criticalSaves ?? 0) > 0)
      .sort((a, b) => (b.criticalSaves ?? 0) - (a.criticalSaves ?? 0))[0];
    if (clutch) {
      awards.push({
        id: 'clutch_survivor',
        title: 'Clutch Save',
        playerName: clutch.name,
        playerColor: clutch.color,
        detail: `${clutch.criticalSaves} critical`,
      });
    }

    const ace = [...seated]
      .filter((p) => (p.alphabetCompletions ?? 0) > 0)
      .sort((a, b) => (b.alphabetCompletions ?? 0) - (a.alphabetCompletions ?? 0))[0];
    if (ace) {
      awards.push({
        id: 'alphabet_ace',
        title: 'Alphabet Ace',
        playerName: ace.name,
        playerColor: ace.color,
        detail: `×${ace.alphabetCompletions}`,
      });
    }
    room.awards = awards;

    room.phase = 'ROUND_OVER';
    room.activePlayerId = null;
    room.activePowerUp = null;
    room.fuseUrgency = 'calm';
    room.winner = winnerPlayer
      ? {
          id: winnerPlayer.id,
          name: winnerPlayer.name,
          avatarId: winnerPlayer.avatarId,
          color: winnerPlayer.color,
          team: winnerPlayer.team,
          wordsPlayed: winnerPlayer.wordsPlayed,
          longestWord: winnerPlayer.longestWord,
        }
      : null;

    if (room.winningTeam) {
      this.pushSystemMessage(room, `Team ${room.winningTeam} won the match!`);
    } else if (winnerPlayer) {
      this.pushSystemMessage(room, `${winnerPlayer.name} won the round!`);
      if (winnerPlayer.isBot) {
        this.pushBotBanter(room, winnerPlayer, pickRandom(BOT_BANTER.win));
      }
    } else {
      this.pushSystemMessage(room, 'Round ended.');
    }

    this.broadcastState(room);
  }

  private resetToLobby(room: InternalRoom) {
    if (room.tickInterval) {
      clearInterval(room.tickInterval);
      room.tickInterval = undefined;
    }
    if (room.countdownInterval) {
      clearInterval(room.countdownInterval);
      room.countdownInterval = undefined;
    }
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = undefined;
    }

    room.phase = 'LOBBY';
    room.activePlayerId = null;
    room.currentPrompt = '';
    room.activePowerUp = null;
    room.streakCount = 0;
    room.roundStartedAt = undefined;
    room.winner = null;
    room.winningTeam = null;
    room.usedWords.clear();
    room.recentWords = [];
    room.missedPrompts = [];
    room.podium = [];
    room.awards = [];
    room.fuseUrgency = 'calm';

    const effectiveLives =
      room.rules.gameMode === 'sudden_death' ? 1 : room.rules.startingLives;
    const effectiveMaxLives =
      room.rules.gameMode === 'sudden_death' ? 1 : room.rules.maxLives;

    for (const p of room.players) {
      p.lives = effectiveLives;
      p.maxLives = effectiveMaxLives;
      p.hasShield = false;
      p.eliminated = false;
      p.eliminatedAt = undefined;
      p.bonusLetters = [];
      p.liveInput = '';
      p.lastWord = undefined;
      p.wordsPlayed = 0;
      p.streak = 0;
      p.longestWord = undefined;
      p.fastestWordMs = undefined;
      p.criticalSaves = 0;
      p.alphabetCompletions = 0;
    }

    this.broadcastState(room);
  }
}

export const gameEngine = new GameEngine();
