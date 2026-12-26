export type Language = 'en' | 'fr' | 'es';
export type Visibility = 'public' | 'private';
export type RoomPhase = 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'ROUND_OVER';
export type BotDifficulty = 'easy' | 'medium' | 'hard';
export type FuseRange = 'normal' | 'fast' | 'chaotic';
export type GameMode = 'classic' | 'sudden_death' | 'teams';
export type TeamId = 'A' | 'B';
export type PowerUpType = 'shield' | 'heart' | 'freeze';
export type PromptDifficulty = 'easy' | 'medium' | 'hard';
export type FuseUrgency = 'calm' | 'warm' | 'critical';

export interface RoomRules {
  startingLives: number;
  maxLives: number;
  minTurnSeconds: number;
  maxPromptAge: number;
  maxPlayers: number;
  fuseRange: FuseRange;
  gameMode: GameMode;
  bannedLetters: string[];
  powerUpsEnabled: boolean;
  customWords: string[];
  bannedWords: string[];
  promptDifficulty: PromptDifficulty;
  alphabetBonusEnabled: boolean;
  bonusAlphabet: Record<string, number>;
}

export interface PlayerState {
  id: string;
  name: string;
  avatarId: string;
  color: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  isSeated: boolean;
  team?: TeamId;
  hasShield?: boolean;
  connected: boolean;
  lives: number;
  maxLives: number;
  eliminated: boolean;
  eliminatedAt?: number;
  bonusLetters: string[];
  liveInput: string;
  lastWord?: string;
  wordsPlayed: number;
  streak?: number;
  longestWord?: string;
  fastestWordMs?: number;
  criticalSaves?: number;
  alphabetCompletions?: number;
}

export interface ChatMessage {
  id: string;
  type: 'user' | 'system';
  senderId?: string;
  senderName?: string;
  senderColor?: string;
  text: string;
  timestamp: number;
}

export interface RecentWordEntry {
  word: string;
  playerId: string;
  playerName: string;
  earnedLife?: boolean;
  powerUp?: PowerUpType;
}

export interface MissedPromptEntry {
  prompt: string;
  playerName: string;
  sampleWord?: string;
  sampleWords?: string[];
  turnNumber: number;
}

export interface PodiumEntry {
  rank: number;
  id: string;
  name: string;
  avatarId: string;
  color: string;
  isBot: boolean;
  team?: TeamId;
  wordsPlayed: number;
  longestWord?: string;
  survived: boolean;
}

export interface RoundAward {
  id: 'longest_word' | 'most_words' | 'speed_demon' | 'clutch_survivor' | 'alphabet_ace';
  title: string;
  playerName: string;
  playerColor: string;
  detail: string;
}

export interface WinnerSummary {
  id: string;
  name: string;
  avatarId: string;
  color: string;
  team?: TeamId;
  wordsPlayed: number;
  longestWord?: string;
}

export interface RoomSnapshot {
  code: string;
  name: string;
  visibility: Visibility;
  language: Language;
  hostId: string;
  phase: RoomPhase;
  countdownSeconds: number;
  rules: RoomRules;
  players: PlayerState[];
  activePlayerId: string | null;
  currentPrompt: string;
  promptWordCount?: number;
  activePowerUp?: PowerUpType | null;
  turnId: number;
  streakCount: number;
  fuseUrgency: FuseUrgency;
  fuseRemainingMs?: number;
  fuseDurationMs?: number;
  usedWordsCount: number;
  recentWords: RecentWordEntry[];
  missedPrompts: MissedPromptEntry[];
  podium: PodiumEntry[];
  awards: RoundAward[];
  nextRoundVotes: Record<string, GameMode>;
  roundStartedAt?: number;
  winner: WinnerSummary | null;
  winningTeam?: TeamId | null;
  chatMessages: ChatMessage[];
}

export interface PublicRoomSummary {
  code: string;
  name: string;
  language: Language;
  phase: RoomPhase;
  gameMode: GameMode;
  fuseRange: FuseRange;
  bannedLetters: string[];
  playerCount: number;
  seatedCount: number;
  maxSeats: number;
  hostName: string;
}

export interface LobbyStats {
  totalPlayers: number;
  publicRoomsCount: number;
  privateRoomsCount: number;
}

export interface ReactionBurst {
  id: string;
  playerId: string;
  emoji: string;
  timestamp: number;
}

export interface GuestProfile {
  id: string;
  name: string;
  avatarId: string;
  color: string;
}

export type WordRejectReason =
  | 'empty'
  | 'missing_prompt'
  | 'already_used'
  | 'not_in_dictionary'
  | 'not_your_turn'
  | 'contains_banned_letter'
  | 'word_banned';

export type ClientEvent =
  | { type: 'room:join'; code: string; player: GuestProfile }
  | { type: 'room:leave' }
  | { type: 'room:updateProfile'; name: string; avatarId: string; color: string }
  | { type: 'seat:toggle'; seated: boolean }
  | { type: 'team:set'; team: TeamId }
  | { type: 'bot:add'; difficulty: BotDifficulty }
  | { type: 'bot:remove'; botId: string }
  | { type: 'host:kick'; targetId: string }
  | { type: 'host:transfer'; targetId: string }
  | { type: 'vote:mode'; mode: GameMode }
  | {
      type: 'rules:update';
      rules?: Partial<RoomRules>;
      language?: Language;
      visibility?: Visibility;
      name?: string;
    }
  | { type: 'game:start' }
  | { type: 'game:reset' }
  | { type: 'turn:typing'; text: string }
  | { type: 'turn:submit'; word: string }
  | { type: 'chat:send'; text: string }
  | { type: 'reaction:send'; emoji: string };

export type ServerEvent =
  | { type: 'room:state'; room: RoomSnapshot }
  | { type: 'room:error'; message: string }
  | { type: 'player:typing'; playerId: string; text: string }
  | {
      type: 'word:accepted';
      playerId: string;
      word: string;
      earnedLife: boolean;
      powerUp?: PowerUpType | null;
      streakCount: number;
      bonusLetters: string[];
      lives: number;
    }
  | { type: 'word:rejected'; playerId: string; word?: string; reason: WordRejectReason }
  | {
      type: 'bomb:exploded';
      playerId: string;
      livesRemaining: number;
      eliminated: boolean;
      shieldBlocked?: boolean;
      sampleWord?: string;
    }
  | { type: 'chat:message'; message: ChatMessage }
  | { type: 'reaction:burst'; burst: ReactionBurst }
  | { type: 'fuse:urgency'; level: FuseUrgency };

export const DEFAULT_BONUS_ALPHABET: Record<string, number> = {
  A: 1, B: 1, C: 1, D: 1, E: 1, F: 1, G: 1, H: 1, I: 1, J: 1, K: 1, L: 1, M: 1,
  N: 1, O: 1, P: 1, Q: 1, R: 1, S: 1, T: 1, U: 1, V: 1, W: 1, X: 0, Y: 1, Z: 0,
};

export const DEFAULT_RULES: RoomRules = {
  startingLives: 2,
  maxLives: 3,
  minTurnSeconds: 5,
  maxPromptAge: 2,
  maxPlayers: 16,
  fuseRange: 'normal',
  gameMode: 'classic',
  bannedLetters: [],
  powerUpsEnabled: true,
  customWords: [],
  bannedWords: [],
  promptDifficulty: 'easy',
  alphabetBonusEnabled: true,
  bonusAlphabet: { ...DEFAULT_BONUS_ALPHABET },
};

export const LANGUAGE_LABELS: Record<Language, string> = {
  en: 'English',
  fr: 'Français',
  es: 'Español',
};

export const FUSE_LABELS: Record<FuseRange, string> = {
  normal: 'Normal',
  fast: 'Fast',
  chaotic: 'Chaotic',
};

export const MODE_LABELS: Record<GameMode, string> = {
  classic: 'Classic',
  sudden_death: 'Sudden Death',
  teams: '2v2 Teams',
};

export const ALLOWED_REACTIONS: string[] = [
  '👏',
  '🔥',
  '💀',
  '🤯',
  '❤️',
  '😂',
  '👑',
  '💣',
  '⏱️',
  '🎯',
  '👻',
  '🎉',
];
