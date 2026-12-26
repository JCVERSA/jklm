import { ALLOWED_REACTIONS } from '../shared/types';

export interface AvatarOption {
  id: string;
  label: string;
  imageUrl?: string;
}

export interface ReactionOption {
  code: string;
  label: string;
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  { id: 'px1', label: 'Teal Cube' },
  { id: 'px2', label: 'Dusk Fox' },
  { id: 'px3', label: 'Amber Owl' },
  { id: 'px4', label: 'Mauve Mage' },
  { id: 'px5', label: 'Olive Sprout' },
  { id: 'px6', label: 'Indigo Knight' },
];

export const AVATAR_COLORS: string[] = [
  '#4BB8B2', // Dusk Teal
  '#F2B84B', // Lantern Amber
  '#E88B9C', // Mauve Rose
  '#8FA858', // Olive Moss
  '#9D83D6', // Twilight Violet
  '#E87A24', // Campfire Ember
  '#73D2AC', // Meadow Mint
  '#E8D8C8', // Pale Birch
];

// Primary 6 reactions visible directly in the bar; full 12 available in the emote tray
export const QUICK_REACTIONS: string[] = ['👏', '🔥', '💀', '🤯', '❤️', '😂'];
export const ALL_REACTIONS: string[] = [...ALLOWED_REACTIONS];

export const REACTION_META: Record<string, ReactionOption> = {
  '👏': { code: '👏', label: 'Bravo' },
  '🔥': { code: '🔥', label: 'Streak' },
  '💀': { code: '💀', label: 'Boom' },
  '🤯': { code: '🤯', label: 'Clutch' },
  '❤️': { code: '❤️', label: 'Love' },
  '😂': { code: '😂', label: 'Laugh' },
  '👑': { code: '👑', label: 'King' },
  '💣': { code: '💣', label: 'Danger' },
  '⏱️': { code: '⏱️', label: 'Hurry' },
  '🎯': { code: '🎯', label: 'Snipe' },
  '👻': { code: '👻', label: 'Ghost' },
  '🎉': { code: '🎉', label: 'GG!' },
};
