import { createRequire } from 'node:module';
import type { BotDifficulty, Language, PromptDifficulty } from '../shared/types.ts';
import { EXTRA_WORDS } from './extraVocabulary.ts';

const require = createRequire(import.meta.url);

interface LanguageDictionary {
  wordSet: Set<string>;
  wordList: string[];
  readableList: string[];
  promptPools: Record<PromptDifficulty, string[]>;
  promptCountCache: Map<string, number>;
}

export interface DictionaryStatsDetail {
  words: number;
  prompts: Record<PromptDifficulty, number>;
}

export interface DictionarySearchResult {
  language: Language;
  query: string;
  normalizedQuery: string;
  exactMatch: boolean;
  totalMatches: number;
  matches: string[];
}

const FAST_ASCII_RE = /^[a-z]{2,28}$/;

export function normalizeWord(raw: string): string {
  if (FAST_ASCII_RE.test(raw)) return raw;
  return raw
    .trim()
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]/g, '');
}

function isReadableWord(word: string): boolean {
  if (word.length < 3 || word.length > 9) return false;
  // Avoid obscure triple-consonant repeats or heavy X/Z/Q stacks for example hints
  if (/(.)\1\1/.test(word)) return false;
  const rareCount = (word.match(/[qxzj]/g) ?? []).length;
  return rareCount <= 1;
}

function buildLanguageDictionary(rawWords: string[], extraWords: string[]): LanguageDictionary {
  const wordSet = new Set<string>();
  const subCounts = new Map<string, number>();

  for (let i = 0; i < rawWords.length; i++) {
    const raw = rawWords[i];
    const norm = FAST_ASCII_RE.test(raw) ? raw : normalizeWord(raw);
    if (norm.length < 2 || norm.length > 28) continue;
    wordSet.add(norm);
  }

  for (const extra of extraWords) {
    const norm = normalizeWord(extra);
    if (norm.length >= 2 && norm.length <= 28) {
      wordSet.add(norm);
    }
  }

  const wordList = Array.from(wordSet);
  const readableList: string[] = [];

  for (let i = 0; i < wordList.length; i++) {
    const w = wordList[i];
    if (isReadableWord(w)) readableList.push(w);
  }

  // Sample up to 120,000 words evenly for accurate, fast syllable frequency indexing
  const step = Math.max(1, Math.floor(wordList.length / 120_000));
  let sampledWords = 0;

  for (let i = 0; i < wordList.length; i += step) {
    const word = wordList[i];
    sampledWords++;
    const seen = new Set<string>();
    for (let len = 2; len <= 3; len++) {
      if (word.length < len) continue;
      for (let idx = 0; idx <= word.length - len; idx++) {
        const sub = word.slice(idx, idx + len);
        if (!seen.has(sub)) {
          seen.add(sub);
          subCounts.set(sub, (subCounts.get(sub) ?? 0) + 1);
        }
      }
    }
  }

  // Curated thresholds scaled to sample size so easy/medium/hard tiers stay balanced across EN/FR/ES
  const scale = sampledWords / 80_000;
  const easyMin = Math.max(110, Math.round(320 * scale));
  const medMin = Math.max(24, Math.round(70 * scale));
  const medMax = Math.max(150, Math.round(480 * scale));
  const hardMin = Math.max(10, Math.round(20 * scale));
  const hardMax = Math.max(45, Math.round(115 * scale));

  const easy: string[] = [];
  const medium: string[] = [];
  const hard: string[] = [];

  for (const [sub, count] of subCounts.entries()) {
    if (count >= easyMin) easy.push(sub.toUpperCase());
    if (count >= medMin && count <= medMax) medium.push(sub.toUpperCase());
    if (count >= hardMin && count <= hardMax) hard.push(sub.toUpperCase());
  }

  if (easy.length === 0) easy.push('AR', 'ON', 'ER', 'IN', 'AL', 'AN');
  if (medium.length === 0) medium.push(...easy);
  if (hard.length === 0) hard.push(...medium);

  return {
    wordSet,
    wordList,
    readableList: readableList.length > 0 ? readableList : wordList,
    promptPools: { easy, medium, hard },
    promptCountCache: new Map<string, number>(),
  };
}

class DictionaryHub {
  private dicts: Record<Language, LanguageDictionary>;

  constructor() {
    const enRaw = require('an-array-of-english-words') as string[];
    const frRaw = require('an-array-of-french-words') as string[];
    const esRaw = require('an-array-of-spanish-words') as string[];

    this.dicts = {
      en: buildLanguageDictionary(enRaw, EXTRA_WORDS.en),
      fr: buildLanguageDictionary(frRaw, EXTRA_WORDS.fr),
      es: buildLanguageDictionary(esRaw, EXTRA_WORDS.es),
    };
  }

  public getStats(): Record<Language, number> {
    return {
      en: this.dicts.en.wordSet.size,
      fr: this.dicts.fr.wordSet.size,
      es: this.dicts.es.wordSet.size,
    };
  }

  public getDetailedStats(): Record<Language, DictionaryStatsDetail> {
    return {
      en: {
        words: this.dicts.en.wordSet.size,
        prompts: {
          easy: this.dicts.en.promptPools.easy.length,
          medium: this.dicts.en.promptPools.medium.length,
          hard: this.dicts.en.promptPools.hard.length,
        },
      },
      fr: {
        words: this.dicts.fr.wordSet.size,
        prompts: {
          easy: this.dicts.fr.promptPools.easy.length,
          medium: this.dicts.fr.promptPools.medium.length,
          hard: this.dicts.fr.promptPools.hard.length,
        },
      },
      es: {
        words: this.dicts.es.wordSet.size,
        prompts: {
          easy: this.dicts.es.promptPools.easy.length,
          medium: this.dicts.es.promptPools.medium.length,
          hard: this.dicts.es.promptPools.hard.length,
        },
      },
    };
  }

  public isValidWord(language: Language, normalizedWord: string): boolean {
    return this.dicts[language].wordSet.has(normalizedWord);
  }

  public countMatchingWords(
    language: Language,
    prompt: string,
    bannedLetters?: string[]
  ): number {
    const target = normalizeWord(prompt);
    if (!target) return 0;

    const bannedLower =
      bannedLetters && bannedLetters.length > 0
        ? Array.from(new Set(bannedLetters.map((c) => c.toLowerCase()))).sort()
        : [];
    const cacheKey = `${target}|${bannedLower.join('')}`;
    const dict = this.dicts[language];
    const cached = dict.promptCountCache.get(cacheKey);
    if (cached !== undefined) return cached;

    let count = 0;
    const list = dict.wordList;
    for (let i = 0; i < list.length; i++) {
      const w = list[i];
      if (!w.includes(target)) continue;
      if (bannedLower.length > 0 && bannedLower.some((ch) => w.includes(ch))) continue;
      count++;
    }

    // Bound cache size cleanly for stateless memory hygiene
    if (dict.promptCountCache.size > 1200) {
      dict.promptCountCache.clear();
    }
    dict.promptCountCache.set(cacheKey, count);
    return count;
  }

  public searchWords(
    language: Language,
    rawQuery: string,
    limit = 24,
    bannedLetters?: string[]
  ): DictionarySearchResult {
    const norm = normalizeWord(rawQuery);
    const safeLimit = Math.max(1, Math.min(48, Math.round(limit)));
    if (!norm) {
      return {
        language,
        query: rawQuery,
        normalizedQuery: '',
        exactMatch: false,
        totalMatches: 0,
        matches: [],
      };
    }

    const dict = this.dicts[language];
    const bannedLower =
      bannedLetters && bannedLetters.length > 0
        ? bannedLetters.map((c) => c.toLowerCase()).filter(Boolean)
        : [];
    const exactMatch =
      dict.wordSet.has(norm) &&
      (bannedLower.length === 0 || !bannedLower.some((ch) => norm.includes(ch)));

    const preferred: string[] = [];
    const fallback: string[] = [];
    let totalMatches = 0;

    const list = dict.wordList;
    for (let i = 0; i < list.length; i++) {
      const w = list[i];
      if (!w.includes(norm)) continue;
      if (bannedLower.length > 0 && bannedLower.some((ch) => w.includes(ch))) continue;
      totalMatches++;
      if (preferred.length < safeLimit) {
        if (isReadableWord(w) && w.length <= 8) {
          preferred.push(w);
        } else if (fallback.length < safeLimit) {
          fallback.push(w);
        }
      }
    }

    const combined = [...preferred];
    for (let i = 0; i < fallback.length && combined.length < safeLimit; i++) {
      combined.push(fallback[i]);
    }
    combined.sort((a, b) => a.length - b.length || a.localeCompare(b));

    return {
      language,
      query: rawQuery,
      normalizedQuery: norm,
      exactMatch,
      totalMatches,
      matches: combined.map((w) => w.toUpperCase()),
    };
  }

  public pickPrompt(
    language: Language,
    difficulty: PromptDifficulty,
    previousPrompt?: string,
    bannedLetters?: string[]
  ): string {
    const pool = this.dicts[language].promptPools[difficulty];
    if (pool.length <= 1) return pool[0] ?? 'AR';
    const bannedUpper =
      bannedLetters && bannedLetters.length > 0
        ? bannedLetters.map((c) => c.toUpperCase())
        : [];
    const matchesBanned = (sub: string) =>
      bannedUpper.some((ch) => sub.includes(ch));

    // When banned letters are active, verify enough valid playable words actually exist
    const minPlayableWords = bannedUpper.length > 0 ? 12 : 1;

    for (let attempt = 0; attempt < 36; attempt++) {
      const candidate = pool[Math.floor(Math.random() * pool.length)];
      if (candidate === previousPrompt) continue;
      if (bannedUpper.length > 0 && matchesBanned(candidate)) continue;
      if (
        minPlayableWords > 1 &&
        this.countMatchingWords(language, candidate, bannedUpper) < minPlayableWords
      ) {
        continue;
      }
      return candidate;
    }

    const cleanPool =
      bannedUpper.length > 0 ? pool.filter((sub) => !matchesBanned(sub)) : pool;
    const finalPool = cleanPool.length > 0 ? cleanPool : pool;
    return finalPool[Math.floor(Math.random() * finalPool.length)];
  }

  public findSampleWords(
    language: Language,
    prompt: string,
    limit = 3,
    usedWords: Set<string> = new Set(),
    bannedLetters?: string[]
  ): string[] {
    const dict = this.dicts[language];
    const target = prompt.toLowerCase();
    const list = dict.readableList;
    const total = list.length;
    if (total === 0) return [];

    const bannedLower =
      bannedLetters && bannedLetters.length > 0
        ? bannedLetters.map((c) => c.toLowerCase())
        : [];

    const results: string[] = [];
    const seen = new Set<string>();
    const start = Math.floor(Math.random() * total);
    const maxScan = Math.min(total, 65_000);

    for (let step = 0; step < maxScan && results.length < limit; step++) {
      const word = list[(start + step) % total];
      if (!word.includes(target) || usedWords.has(word) || seen.has(word)) continue;
      if (bannedLower.length > 0 && bannedLower.some((ch) => word.includes(ch))) continue;
      if (word.length >= 3 && word.length <= 8) {
        seen.add(word);
        results.push(word.toUpperCase());
      }
    }

    if (results.length < limit) {
      const full = dict.wordList;
      const fullStart = Math.floor(Math.random() * full.length);
      const fullMax = Math.min(full.length, 40_000);
      for (let step = 0; step < fullMax && results.length < limit; step++) {
        const word = full[(fullStart + step) % full.length];
        if (!word.includes(target) || usedWords.has(word) || seen.has(word)) continue;
        if (bannedLower.length > 0 && bannedLower.some((ch) => word.includes(ch))) continue;
        seen.add(word);
        results.push(word.toUpperCase());
      }
    }

    return results.sort((a, b) => a.length - b.length);
  }

  public findMatchingWord(
    language: Language,
    prompt: string,
    usedWords: Set<string>,
    preferDifficulty?: BotDifficulty,
    missingBonusLetters?: string[],
    bannedLetters?: string[]
  ): string | null {
    const dict = this.dicts[language];
    const target = prompt.toLowerCase();
    // Easy/medium bots & hint lookups prefer readable everyday words first
    const preferReadable =
      preferDifficulty === 'easy' || preferDifficulty === 'medium' || !preferDifficulty;
    const list = preferReadable ? dict.readableList : dict.wordList;
    const total = list.length;
    if (total === 0) return null;

    const start = Math.floor(Math.random() * total);
    const maxScan = Math.min(total, 85_000);
    let fallback: string | null = null;
    let bestBonusMatch: string | null = null;
    let bestBonusScore = -1;

    const missingSet =
      missingBonusLetters && missingBonusLetters.length > 0
        ? new Set(missingBonusLetters.map((c) => c.toLowerCase()))
        : null;

    const bannedLower =
      bannedLetters && bannedLetters.length > 0
        ? bannedLetters.map((c) => c.toLowerCase())
        : [];

    for (let step = 0; step < maxScan; step++) {
      const word = list[(start + step) % total];
      if (!word.includes(target) || usedWords.has(word)) continue;
      if (bannedLower.length > 0 && bannedLower.some((ch) => word.includes(ch))) continue;

      if (!fallback) fallback = word;

      if (preferDifficulty === 'easy') {
        if (word.length <= 7) return word;
      } else if (preferDifficulty === 'medium') {
        if (word.length >= 4 && word.length <= 10) return word;
      } else if (preferDifficulty === 'hard') {
        if (missingSet) {
          let score = 0;
          for (const ch of new Set(word)) {
            if (missingSet.has(ch)) score++;
          }
          if (score > bestBonusScore) {
            bestBonusScore = score;
            bestBonusMatch = word;
          }
          if (score >= 4 && step > 4000) return bestBonusMatch;
        } else if (word.length >= 6) {
          return word;
        }
      } else {
        if (word.length >= 4 && word.length <= 8) return word;
      }
    }

    if (bestBonusMatch ?? fallback) return bestBonusMatch ?? fallback;

    // Fallback to full dictionary if readableList had no match (very rare syllable)
    if (preferReadable) {
      const full = dict.wordList;
      const fullStart = Math.floor(Math.random() * full.length);
      for (let step = 0; step < full.length; step++) {
        const word = full[(fullStart + step) % full.length];
        if (!word.includes(target) || usedWords.has(word)) continue;
        if (bannedLower.length > 0 && bannedLower.some((ch) => word.includes(ch))) continue;
        return word;
      }
    }

    return null;
  }
}

export const dictionaryHub = new DictionaryHub();
