import { ARENA_LIST, ArenaId } from './arenas';
import { FighterId, getFighterConfig } from './fighters';

export type TournamentStageKey = 'preliminar' | 'primeira_fase' | 'semifinal' | 'final';

export type MatchStatus = 'pending' | 'ready' | 'completed' | 'bye';

export interface TournamentMatch {
  id: string;
  stageKey: TournamentStageKey;
  stageLabel: string;
  matchIndex: number;
  fighterAId: FighterId | null;
  fighterBId: FighterId | null;
  winnerId: FighterId | null;
  loserId: FighterId | null;
  roundsA: number;
  roundsB: number;
  arenaId: ArenaId | null;
  status: MatchStatus;
  nextMatchId: string | null;
  nextSlot: 'A' | 'B' | null;
  isPlayerMatch: boolean;
}

export interface TournamentRoundColumn {
  stageKey: TournamentStageKey;
  stageLabel: string;
  matchIds: string[];
}

export interface TournamentState {
  id: string;
  createdAt: string;
  completedAt: string | null;
  playerFighterId: FighterId;
  participantIds: FighterId[];
  columns: TournamentRoundColumn[];
  matches: Record<string, TournamentMatch>;
  championId: FighterId | null;
  runnerUpId: FighterId | null;
  championWins: number;
  grandFinalMatchId: string;
  playerEliminated: boolean;
  totalPlayerScore: number;
}

export type FighterTournamentStatus =
  | 'campeao'
  | 'vice'
  | 'classificado'
  | 'eliminado'
  | 'em_disputa';

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getRandomArenaId(): ArenaId {
  const idx = Math.floor(Math.random() * ARENA_LIST.length);
  return ARENA_LIST[idx].id;
}

function makeMatch(
  id: string,
  stageKey: TournamentStageKey,
  stageLabel: string,
  matchIndex: number,
  nextMatchId: string | null,
  nextSlot: 'A' | 'B' | null,
  playerFighterId: FighterId
): TournamentMatch {
  return {
    id,
    stageKey,
    stageLabel,
    matchIndex,
    fighterAId: null,
    fighterBId: null,
    winnerId: null,
    loserId: null,
    roundsA: 0,
    roundsB: 0,
    arenaId: null,
    status: 'pending',
    nextMatchId,
    nextSlot,
    isPlayerMatch: false,
  };
}

function syncMatchStatus(match: TournamentMatch, playerFighterId: FighterId): void {
  match.isPlayerMatch =
    match.fighterAId === playerFighterId || match.fighterBId === playerFighterId;
  if (match.status === 'completed' || match.status === 'bye') return;
  if (match.fighterAId && match.fighterBId) {
    match.status = 'ready';
  } else {
    match.status = 'pending';
  }
}

/**
 * Creates a single-elimination bracket cleanly adapted to 4..11 participants:
 * - 4 participants: Semifinal (2) -> Grande Final (1)
 * - 5..8 participants: Primeira Fase (4, with automatic BYEs if <8) -> Semifinal (2) -> Grande Final (1)
 * - 9..11 participants: Preliminar (N-8 play-in matches) -> Primeira Fase (4) -> Semifinal (2) -> Grande Final (1)
 */
export function createTournament(
  playerFighterId: FighterId,
  selectedParticipants: FighterId[]
): TournamentState {
  // Ensure player is always included and list is unique
  const uniqueSet = new Set<FighterId>([playerFighterId, ...selectedParticipants]);
  const others = shuffle([...uniqueSet].filter((id) => id !== playerFighterId));
  // Place player in slot 0 so player always has a clear path in the top half of the bracket
  const participants: FighterId[] = [playerFighterId, ...others];
  const n = participants.length;

  const matches: Record<string, TournamentMatch> = {};
  const columns: TournamentRoundColumn[] = [];

  const finalId = 'final_0';
  matches[finalId] = makeMatch(
    finalId,
    'final',
    'GRANDE FINAL',
    0,
    null,
    null,
    playerFighterId
  );

  // Semifinals (2 matches feeding into Grande Final)
  const sfIds: string[] = [];
  for (let i = 0; i < 2; i++) {
    const id = `sf_${i}`;
    sfIds.push(id);
    matches[id] = makeMatch(
      id,
      'semifinal',
      'SEMIFINAL',
      i,
      finalId,
      i === 0 ? 'A' : 'B',
      playerFighterId
    );
  }

  if (n <= 4) {
    // Direct 4-fighter bracket (Semifinal -> Grande Final)
    matches['sf_0'].fighterAId = participants[0] ?? null;
    matches['sf_0'].fighterBId = participants[1] ?? null;
    matches['sf_1'].fighterAId = participants[2] ?? null;
    matches['sf_1'].fighterBId = participants[3] ?? null;

    columns.push(
      { stageKey: 'semifinal', stageLabel: 'SEMIFINAL', matchIds: sfIds },
      { stageKey: 'final', stageLabel: 'GRANDE FINAL', matchIds: [finalId] }
    );
  } else if (n <= 8) {
    // 5..8 fighters: Primeira Fase (4 matches, automatic BYEs for empty slots) -> Semifinal -> Grande Final
    const qfIds: string[] = [];
    for (let i = 0; i < 4; i++) {
      const id = `qf_${i}`;
      qfIds.push(id);
      matches[id] = makeMatch(
        id,
        'primeira_fase',
        'PRIMEIRA FASE',
        i,
        sfIds[Math.floor(i / 2)],
        i % 2 === 0 ? 'A' : 'B',
        playerFighterId
      );
    }

    // Seed participants into the 4 quarter-final matches so player ALWAYS gets a real Round 1 opponent
    // Slot distribution: first fill A of all 4 matches, then fill B starting from match 0 (player's match!)
    for (let i = 0; i < 4; i++) {
      matches[qfIds[i]].fighterAId = participants[i] ?? null;
    }
    for (let i = 4; i < n; i++) {
      matches[qfIds[i - 4]].fighterBId = participants[i] ?? null;
    }

    columns.push(
      { stageKey: 'primeira_fase', stageLabel: 'PRIMEIRA FASE', matchIds: qfIds },
      { stageKey: 'semifinal', stageLabel: 'SEMIFINAL', matchIds: sfIds },
      { stageKey: 'final', stageLabel: 'GRANDE FINAL', matchIds: [finalId] }
    );
  } else {
    // 9..11 fighters: Preliminar (play-in matches for extra fighters) -> Primeira Fase (4) -> Semifinal (2) -> Grande Final (1)
    const prelimCount = n - 8; // 1, 2, or 3 preliminary matches
    const qfIds: string[] = [];
    for (let i = 0; i < 4; i++) {
      const id = `qf_${i}`;
      qfIds.push(id);
      matches[id] = makeMatch(
        id,
        'primeira_fase',
        'PRIMEIRA FASE',
        i,
        sfIds[Math.floor(i / 2)],
        i % 2 === 0 ? 'A' : 'B',
        playerFighterId
      );
    }

    const prelimIds: string[] = [];
    // Assign direct Primeira Fase slots first (8 - prelimCount direct entrants, always including player!)
    const directCount = 8 - prelimCount;
    const directFighters = participants.slice(0, directCount);
    const prelimFighters = participants.slice(directCount); // length = 2 * prelimCount

    // Build 8 slots of Primeira Fase: (qf_0.A, qf_0.B, qf_1.A, qf_1.B, qf_2.A, qf_2.B, qf_3.A, qf_3.B)
    const qfSlots: Array<{ matchId: string; slot: 'A' | 'B' }> = [
      { matchId: 'qf_0', slot: 'A' },
      { matchId: 'qf_0', slot: 'B' },
      { matchId: 'qf_1', slot: 'A' },
      { matchId: 'qf_1', slot: 'B' },
      { matchId: 'qf_2', slot: 'A' },
      { matchId: 'qf_2', slot: 'B' },
      { matchId: 'qf_3', slot: 'A' },
      { matchId: 'qf_3', slot: 'B' },
    ];

    // Fill direct entrants into the first slots (player gets qf_0.A and a direct opponent in qf_0.B!)
    for (let i = 0; i < directFighters.length; i++) {
      const target = qfSlots[i];
      if (target.slot === 'A') matches[target.matchId].fighterAId = directFighters[i];
      else matches[target.matchId].fighterBId = directFighters[i];
    }

    // Remaining slots come from Preliminar matches
    for (let p = 0; p < prelimCount; p++) {
      const target = qfSlots[directCount + p];
      const pid = `pre_${p}`;
      prelimIds.push(pid);
      const pm = makeMatch(
        pid,
        'preliminar',
        'FASE PRELIMINAR',
        p,
        target.matchId,
        target.slot,
        playerFighterId
      );
      pm.fighterAId = prelimFighters[p * 2] ?? null;
      pm.fighterBId = prelimFighters[p * 2 + 1] ?? null;
      matches[pid] = pm;
    }

    columns.push(
      { stageKey: 'preliminar', stageLabel: 'PRELIMINAR', matchIds: prelimIds },
      { stageKey: 'primeira_fase', stageLabel: 'PRIMEIRA FASE', matchIds: qfIds },
      { stageKey: 'semifinal', stageLabel: 'SEMIFINAL', matchIds: sfIds },
      { stageKey: 'final', stageLabel: 'GRANDE FINAL', matchIds: [finalId] }
    );
  }

  // Resolve any BYE matches automatically in the opening stage
  const firstCol = columns[0];
  for (const mid of firstCol.matchIds) {
    const m = matches[mid];
    if (m.fighterAId && !m.fighterBId) {
      m.winnerId = m.fighterAId;
      m.status = 'bye';
      if (m.nextMatchId && m.nextSlot) {
        const nextM = matches[m.nextMatchId];
        if (m.nextSlot === 'A') nextM.fighterAId = m.winnerId;
        else nextM.fighterBId = m.winnerId;
      }
    } else if (!m.fighterAId && m.fighterBId) {
      m.winnerId = m.fighterBId;
      m.status = 'bye';
      if (m.nextMatchId && m.nextSlot) {
        const nextM = matches[m.nextMatchId];
        if (m.nextSlot === 'A') nextM.fighterAId = m.winnerId;
        else nextM.fighterBId = m.winnerId;
      }
    }
  }

  // Sync all match readiness & player flags
  Object.values(matches).forEach((m) => syncMatchStatus(m, playerFighterId));

  return {
    id: `torneio_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    createdAt: new Date().toISOString(),
    completedAt: null,
    playerFighterId,
    participantIds: participants,
    columns,
    matches,
    championId: null,
    runnerUpId: null,
    championWins: 0,
    grandFinalMatchId: finalId,
    playerEliminated: false,
    totalPlayerScore: 0,
  };
}

/**
 * Returns the next ready match prioritizing the earliest stage, and the player's own match first.
 */
export function getNextReadyMatch(tournament: TournamentState): TournamentMatch | null {
  if (tournament.championId) return null;

  for (const col of tournament.columns) {
    const readyInCol = col.matchIds
      .map((id) => tournament.matches[id])
      .filter((m) => m && m.status === 'ready');
    if (readyInCol.length > 0) {
      const playerMatch = readyInCol.find((m) => m.isPlayerMatch);
      return playerMatch ?? readyInCol[0];
    }
  }
  return null;
}

export function getReadyAiMatchesInCurrentStage(tournament: TournamentState): TournamentMatch[] {
  if (tournament.championId) return [];
  for (const col of tournament.columns) {
    const readyInCol = col.matchIds
      .map((id) => tournament.matches[id])
      .filter((m) => m && m.status === 'ready');
    if (readyInCol.length > 0) {
      return readyInCol.filter((m) => !m.isPlayerMatch);
    }
  }
  return [];
}

/**
 * Records a completed Best-of-3 match, automatically advancing the winner into the next round.
 */
export function applyMatchResult(
  tournament: TournamentState,
  matchId: string,
  winnerId: FighterId,
  roundsA: number,
  roundsB: number,
  arenaId: ArenaId,
  playerScoreDelta = 0
): TournamentState {
  const prevMatch = tournament.matches[matchId];
  if (!prevMatch || !prevMatch.fighterAId || !prevMatch.fighterBId) return tournament;
  if (prevMatch.status === 'completed') return tournament;

  const loserId =
    winnerId === prevMatch.fighterAId ? prevMatch.fighterBId : prevMatch.fighterAId;

  const nextMatches: Record<string, TournamentMatch> = {};
  for (const [k, v] of Object.entries(tournament.matches)) {
    nextMatches[k] = { ...v };
  }

  const updated = nextMatches[matchId];
  updated.winnerId = winnerId;
  updated.loserId = loserId;
  updated.roundsA = roundsA;
  updated.roundsB = roundsB;
  updated.arenaId = arenaId;
  updated.status = 'completed';

  // Propagate winner into next bracket stage automatically
  if (updated.nextMatchId && updated.nextSlot) {
    const nextM = nextMatches[updated.nextMatchId];
    if (updated.nextSlot === 'A') {
      nextM.fighterAId = winnerId;
    } else {
      nextM.fighterBId = winnerId;
    }
    syncMatchStatus(nextM, tournament.playerFighterId);
  }

  const isGrandFinal = matchId === tournament.grandFinalMatchId;
  const championId = isGrandFinal ? winnerId : tournament.championId;
  const runnerUpId = isGrandFinal ? loserId : tournament.runnerUpId;
  const playerEliminated =
    tournament.playerEliminated || loserId === tournament.playerFighterId;

  // Count how many actual matches the champion won
  let championWins = tournament.championWins;
  if (championId) {
    championWins = Object.values(nextMatches).filter(
      (m) => m.status === 'completed' && m.winnerId === championId
    ).length;
  }

  return {
    ...tournament,
    matches: nextMatches,
    championId,
    runnerUpId,
    championWins,
    completedAt: isGrandFinal ? new Date().toISOString() : tournament.completedAt,
    playerEliminated,
    totalPlayerScore: tournament.totalPlayerScore + playerScoreDelta,
  };
}

/**
 * Simulates an AI vs AI Best-of-3 match using fighter stats + controlled variance.
 */
export function simulateAiMatch(
  fighterAId: FighterId,
  fighterBId: FighterId,
  forcedArenaId?: ArenaId
): {
  winnerId: FighterId;
  loserId: FighterId;
  roundsA: number;
  roundsB: number;
  arenaId: ArenaId;
  winnerPoints: number;
  loserPoints: number;
} {
  const a = getFighterConfig(fighterAId);
  const b = getFighterConfig(fighterBId);

  const powerA = a.stats.strength * 1.1 + a.stats.speed * 1.05 + a.stats.resistance * 1.0;
  const powerB = b.stats.strength * 1.1 + b.stats.speed * 1.05 + b.stats.resistance * 1.0;
  const probA = powerA / (powerA + powerB);

  let roundsA = 0;
  let roundsB = 0;
  while (roundsA < 2 && roundsB < 2) {
    if (Math.random() < probA) roundsA++;
    else roundsB++;
  }

  const winnerId = roundsA === 2 ? fighterAId : fighterBId;
  const loserId = winnerId === fighterAId ? fighterBId : fighterAId;
  const arenaId = forcedArenaId ?? getRandomArenaId();

  return {
    winnerId,
    loserId,
    roundsA,
    roundsB,
    arenaId,
    winnerPoints: 900 + Math.floor(Math.random() * 450),
    loserPoints: 300 + (Math.min(roundsA, roundsB) === 1 ? 250 : 0),
  };
}

export function getFighterBracketStatus(
  tournament: TournamentState,
  fighterId: FighterId
): FighterTournamentStatus {
  if (tournament.championId === fighterId) return 'campeao';
  if (tournament.runnerUpId === fighterId) return 'vice';

  const allMatches = Object.values(tournament.matches);
  const lost = allMatches.some(
    (m) => m.status === 'completed' && m.loserId === fighterId
  );
  if (lost) return 'eliminado';

  const wonAny = allMatches.some(
    (m) => (m.status === 'completed' || m.status === 'bye') && m.winnerId === fighterId
  );
  if (wonAny) return 'classificado';

  return 'em_disputa';
}
