import { useState } from 'react';
import { Award, Bot, BookOpen, Crown, Flame, Medal, Sparkles, Timer, Trophy, Vote } from 'lucide-react';
import {
  GameMode,
  MissedPromptEntry,
  MODE_LABELS,
  PodiumEntry,
  RoundAward,
  TeamId,
  WinnerSummary,
} from '../shared/types';
import { AvatarEmblem } from './AvatarEmblem';

interface RoundPodiumCardProps {
  winner: WinnerSummary | null;
  winningTeam?: TeamId | null;
  podium: PodiumEntry[];
  awards: RoundAward[];
  missedPrompts: MissedPromptEntry[];
  nextRoundVotes?: Record<string, GameMode>;
  myPlayerId?: string;
  onVoteMode?: (mode: GameMode) => void;
}

function AwardIcon({ id }: { id: RoundAward['id'] }) {
  switch (id) {
    case 'longest_word':
      return <BookOpen className="w-3.5 h-3.5 text-[#4BB8B2] shrink-0" />;
    case 'most_words':
      return <Sparkles className="w-3.5 h-3.5 text-[#F2B84B] shrink-0" />;
    case 'speed_demon':
      return <Timer className="w-3.5 h-3.5 text-[#E8A4B4] shrink-0" />;
    case 'clutch_survivor':
      return <Flame className="w-3.5 h-3.5 text-rose-400 shrink-0" />;
    case 'alphabet_ace':
      return <Award className="w-3.5 h-3.5 text-[#73D2AC] shrink-0" />;
  }
}

function rankBadgeClass(rank: number): string {
  if (rank === 1) return 'bg-[#F2B84B] text-[#161124] border-[#FFE28A]';
  if (rank === 2) return 'bg-[#C9C3D8] text-[#161124] border-[#ECE8F5]';
  if (rank === 3) return 'bg-[#C97B55] text-[#161124] border-[#E7A27E]';
  return 'bg-[#251D3C] text-[#BFB2D1] border-[#3F3163]';
}

export function RoundPodiumCard({
  winner,
  winningTeam,
  podium,
  awards,
  missedPrompts,
  nextRoundVotes = {},
  myPlayerId,
  onVoteMode,
}: RoundPodiumCardProps) {
  const [tab, setTab] = useState<'podium' | 'missed'>('podium');

  const voteCounts: Record<GameMode, number> = { classic: 0, sudden_death: 0, teams: 0 };
  for (const mode of Object.values(nextRoundVotes)) {
    if (mode in voteCounts) voteCounts[mode] += 1;
  }
  const myVote = myPlayerId ? nextRoundVotes[myPlayerId] : undefined;

  return (
    <div className="relative z-30 w-[92%] max-w-[448px] max-h-[80%] flex flex-col rounded-md voxel-panel border-2 border-[#4E3F77] bg-[#1D1531] text-[#F4ECE6] overflow-hidden animate-modal-enter">
      {/* Header */}
      <div className="px-4 py-3 bg-[#251D3C] border-b-2 border-[#3E3061] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Trophy className="w-4 h-4 text-[#F2B84B] shrink-0" />
          <span className="font-display text-sm sm:text-base font-bold tracking-wide text-[#F4ECE6] truncate">
            {winningTeam
              ? `Team ${winningTeam} wins!`
              : winner
                ? `${winner.name} wins!`
                : 'Round Complete'}
          </span>
        </div>
        <span className="px-2 py-0.5 rounded-[4px] bg-[#181229] border border-[#3F3163] font-mono text-[10px] font-bold uppercase tracking-wider text-[#BFB2D1] shrink-0">
          Summary
        </span>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-2 bg-[#19122B] border-b-2 border-[#3E3061] shrink-0">
        <button
          type="button"
          onClick={() => setTab('podium')}
          className={`min-h-[38px] px-3 py-1.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            tab === 'podium'
              ? 'bg-[#211837] text-[#F2B84B] border-b-2 border-[#F2B84B]'
              : 'text-[#BFB2D1] hover:text-[#F4ECE6]'
          }`}
        >
          <Medal className="w-3.5 h-3.5" />
          <span>Podium & Awards</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('missed')}
          className={`min-h-[38px] px-3 py-1.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors tabular-nums whitespace-nowrap ${
            tab === 'missed'
              ? 'bg-[#211837] text-[#4BB8B2] border-b-2 border-[#4BB8B2]'
              : 'text-[#BFB2D1] hover:text-[#F4ECE6]'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Missed ({missedPrompts.length})</span>
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto thin-scrollbar p-3.5 space-y-3">
        {tab === 'podium' ? (
          <>
            {winner && (
              <div className="p-3 rounded-md bg-[#261D3E] border-2 border-[#F2B84B]/70 flex items-center gap-3">
                <div
                  className="w-12 h-12 rounded-md overflow-hidden border-2 shrink-0 bg-[#181229]"
                  style={{ borderColor: winner.color }}
                >
                  <AvatarEmblem
                    avatarId={winner.avatarId}
                    color={winner.color}
                    shape="square"
                    className="w-6 h-6"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 text-[#F2B84B] shrink-0" />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#F2B84B]">
                      {winningTeam ? `Team ${winningTeam} Champions` : 'Table Winner'}
                    </span>
                  </div>
                  <div className="font-display text-lg font-bold text-[#F4ECE6] truncate">
                    {winner.name}
                  </div>
                  <div className="text-xs text-[#BFB2D1] flex items-center gap-2 tabular-nums">
                    <span>
                      {winner.wordsPlayed} {winner.wordsPlayed === 1 ? 'word' : 'words'}
                    </span>
                    {winner.longestWord && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-bold text-[#4BB8B2] truncate">
                          {winner.longestWord}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}

            {awards.length > 0 && (
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#BFB2D1] mb-1.5">
                  Round Awards
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {awards.map((award) => (
                    <div
                      key={award.id}
                      className="px-2.5 py-2 rounded-md bg-[#181229] border border-[#382C59] flex items-start gap-2 min-w-0"
                    >
                      <div className="mt-0.5">
                        <AwardIcon id={award.id} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] font-bold uppercase tracking-wide text-[#DFD5EB] truncate">
                          {award.title}
                        </div>
                        <div
                          className="text-xs font-bold truncate"
                          style={{ color: award.playerColor }}
                        >
                          {award.playerName}
                        </div>
                        <div className="text-[11px] font-mono text-[#BFB2D1] truncate">
                          {award.detail}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {podium.length > 0 && (
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#BFB2D1] mb-1.5">
                  Final Standings
                </div>
                <div className="divide-y divide-[#382C59] rounded-md bg-[#181229] border-2 border-[#382C59] overflow-hidden">
                  {podium.map((entry) => (
                    <div
                      key={entry.id}
                      className="px-2.5 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-[4px] border font-mono text-xs font-extrabold flex items-center justify-center shrink-0 tabular-nums ${rankBadgeClass(entry.rank)}`}
                        >
                          {entry.rank}
                        </span>
                        <div
                          className="w-7 h-7 rounded-[4px] overflow-hidden border shrink-0 bg-[#151024]"
                          style={{ borderColor: entry.color }}
                        >
                          <AvatarEmblem
                            avatarId={entry.avatarId}
                            color={entry.color}
                            shape="square"
                            className="w-4 h-4"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-xs font-bold text-[#F4ECE6] truncate">
                              {entry.name}
                            </span>
                            {entry.team && winningTeam && (
                              <span
                                className={`px-1 rounded-[3px] text-[9px] font-mono font-bold border ${
                                  entry.team === 'A'
                                    ? 'bg-[#123A3D] border-[#4BB8B2]/70 text-[#4BB8B2]'
                                    : 'bg-[#3A2818] border-[#F2B84B]/70 text-[#F2B84B]'
                                }`}
                              >
                                {entry.team}
                              </span>
                            )}
                            {entry.isBot && (
                              <Bot className="w-3 h-3 text-[#4BB8B2] shrink-0" />
                            )}
                          </div>
                          <div className="text-[11px] text-[#BFB2D1] tabular-nums">
                            {entry.survived ? (
                              <span className="text-[#73D2AC] font-semibold">Survived</span>
                            ) : (
                              <span>Eliminated</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-xs font-mono font-bold text-[#F4ECE6]">
                          {entry.wordsPlayed}w
                        </div>
                        {entry.longestWord && (
                          <div className="text-[10px] font-mono text-[#4BB8B2] max-w-[92px] truncate">
                            {entry.longestWord}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : missedPrompts.length === 0 ? (
          <div className="py-8 text-center space-y-1.5">
            <div className="font-display text-sm font-bold text-[#F4ECE6]">
              No missed syllables!
            </div>
            <p className="text-xs text-[#BFB2D1]">
              Nobody got caught by the bomb during this round.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#382C59] rounded-md bg-[#181229] border-2 border-[#382C59] overflow-hidden">
            {missedPrompts.map((item, idx) => (
              <div
                key={`${item.turnNumber}-${item.prompt}-${idx}`}
                className="px-3 py-2.5 flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="px-2 py-1 rounded-[4px] bg-[#2D224A] border border-[#4E3F77] font-mono text-xs font-extrabold tracking-wider text-[#F2B84B] shrink-0">
                    {item.prompt}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#DFD5EB] truncate">
                      {item.playerName}
                    </div>
                    <div className="text-[10px] font-mono text-[#9C8EB3] tabular-nums">
                      Turn #{item.turnNumber}
                    </div>
                  </div>
                </div>

                {(item.sampleWords && item.sampleWords.length > 0) || item.sampleWord ? (
                  <div className="text-right shrink-0 max-w-[54%]">
                    <div className="text-[10px] uppercase tracking-wider text-[#9C8EB3] font-bold mb-0.5">
                      Try
                    </div>
                    <div className="flex flex-wrap justify-end gap-1">
                      {(item.sampleWords && item.sampleWords.length > 0
                        ? item.sampleWords
                        : item.sampleWord
                          ? [item.sampleWord]
                          : []
                      ).map((w) => (
                        <span
                          key={w}
                          className="px-1.5 py-0.5 rounded-[3px] bg-[#211837] border border-[#382C59] font-mono text-[11px] font-bold text-[#4BB8B2]"
                        >
                          {w}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <span className="text-[11px] text-[#9C8EB3] italic shrink-0">No example</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Next-Round Mode Vote Footer */}
      {onVoteMode && (
        <div className="px-3.5 py-2.5 bg-[#19122B] border-t-2 border-[#3E3061] shrink-0 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#BFB2D1]">
            <Vote className="w-3 h-3 text-[#4BB8B2]" />
            <span>Vote next mode</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(['classic', 'sudden_death', 'teams'] as GameMode[]).map((mode) => {
              const voted = myVote === mode;
              const count = voteCounts[mode];
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onVoteMode(mode)}
                  className={`voxel-btn py-1.5 px-2 rounded-[4px] border text-[10px] font-bold flex items-center justify-center gap-1 transition-colors ${
                    voted
                      ? 'bg-[#2D8E8C] border-[#4BB8B2] text-[#F4ECE6]'
                      : 'bg-[#241B3B] border-[#3F3163] text-[#BFB2D1] hover:text-[#F4ECE6]'
                  }`}
                >
                  <span className="truncate">{MODE_LABELS[mode]}</span>
                  {count > 0 && (
                    <span className="px-1 rounded-[3px] bg-[#161124] font-mono text-[9px] text-[#F2B84B] tabular-nums">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
