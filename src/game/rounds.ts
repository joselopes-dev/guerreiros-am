export type RoundWinner = 'player' | 'boss';

export type RoundPhase = 'round_intro' | 'fighting' | 'round_end' | 'match_end';

export interface RoundMatchState {
  currentRound: 1 | 2 | 3;
  playerRounds: number;
  bossRounds: number;
  roundHistory: RoundWinner[];
  roundPhase: RoundPhase;
  lastRoundWinner: RoundWinner | null;
  matchWinner: RoundWinner | null;
  isTieBreaker: boolean;
}

export const ROUNDS_TO_WIN = 2;
export const MAX_ROUNDS = 3;

export function createInitialRoundState(): RoundMatchState {
  return {
    currentRound: 1,
    playerRounds: 0,
    bossRounds: 0,
    roundHistory: [],
    roundPhase: 'round_intro',
    lastRoundWinner: null,
    matchWinner: null,
    isTieBreaker: false,
  };
}

export function beginRoundFight(state: RoundMatchState): RoundMatchState {
  if (state.roundPhase !== 'round_intro') return state;
  return {
    ...state,
    roundPhase: 'fighting',
  };
}

export function resolveRoundWinner(
  state: RoundMatchState,
  winner: RoundWinner
): RoundMatchState {
  // Strictly ignore duplicate or out-of-phase resolutions (prevents ties or double-counting)
  if (state.roundPhase !== 'fighting' || state.matchWinner !== null) {
    return state;
  }

  const playerRounds = state.playerRounds + (winner === 'player' ? 1 : 0);
  const bossRounds = state.bossRounds + (winner === 'boss' ? 1 : 0);
  const roundHistory = [...state.roundHistory, winner];

  // First fighter to reach 2 round wins immediately wins the match
  if (playerRounds >= ROUNDS_TO_WIN) {
    return {
      ...state,
      playerRounds,
      bossRounds,
      roundHistory,
      roundPhase: 'match_end',
      lastRoundWinner: winner,
      matchWinner: 'player',
      isTieBreaker: false,
    };
  }

  if (bossRounds >= ROUNDS_TO_WIN) {
    return {
      ...state,
      playerRounds,
      bossRounds,
      roundHistory,
      roundPhase: 'match_end',
      lastRoundWinner: winner,
      matchWinner: 'boss',
      isTieBreaker: false,
    };
  }

  // Otherwise match continues to next round (1-0, 0-1, or 1-1 tiebreaker)
  return {
    ...state,
    playerRounds,
    bossRounds,
    roundHistory,
    roundPhase: 'round_end',
    lastRoundWinner: winner,
    matchWinner: null,
    isTieBreaker: playerRounds === 1 && bossRounds === 1,
  };
}

export function advanceToNextRound(state: RoundMatchState): RoundMatchState {
  if (state.roundPhase !== 'round_end' || state.matchWinner !== null) {
    return state;
  }

  const nextRound = Math.min(MAX_ROUNDS, state.currentRound + 1) as 1 | 2 | 3;

  return {
    ...state,
    currentRound: nextRound,
    roundPhase: 'round_intro',
    isTieBreaker: state.playerRounds === 1 && state.bossRounds === 1,
  };
}

export function formatRoundsCount(count: number): string {
  return count === 1 ? '1 ROUND' : `${count} ROUNDS`;
}
