import { ArenaId, getArenaConfig } from './arenas';
import { FIGHTER_LIST, FighterId, getFighterConfig } from './fighters';
import { TournamentStageKey, TournamentState } from './tournament';

const RANKING_STORAGE_KEY = 'chefoes_amazonas_ranking_v1';
const HISTORY_STORAGE_KEY = 'chefoes_amazonas_history_v1';

export interface FighterRankingEntry {
  fighterId: FighterId;
  name: string;
  wins: number;
  losses: number;
  championships: number;
  totalScore: number;
  bestPlacementRank: number; // 1=Campeão, 2=Vice, 3=Semifinal, 4=Primeira Fase, 5=Preliminar, 99=Sem registro
  bestPlacementLabel: string;
  matchesPlayed: number;
}

export interface HistoryMatchRecord {
  id: string;
  stageKey: TournamentStageKey;
  stageLabel: string;
  fighterAId: FighterId | null;
  fighterAName: string;
  fighterBId: FighterId | null;
  fighterBName: string;
  winnerId: FighterId | null;
  winnerName: string;
  roundsA: number;
  roundsB: number;
  arenaId: ArenaId | null;
  arenaName: string;
  isBye: boolean;
}

export interface TournamentHistoryRecord {
  id: string;
  dateIso: string;
  playerFighterId: FighterId;
  playerFighterName: string;
  participantIds: FighterId[];
  participantNames: string[];
  championId: FighterId;
  championName: string;
  runnerUpId: FighterId;
  runnerUpName: string;
  championWins: number;
  grandFinalScore: string;
  grandFinalArenaName: string;
  arenasUsed: string[];
  matches: HistoryMatchRecord[];
}

function createEmptyEntry(fighterId: FighterId): FighterRankingEntry {
  const cfg = getFighterConfig(fighterId);
  return {
    fighterId,
    name: cfg.name,
    wins: 0,
    losses: 0,
    championships: 0,
    totalScore: 0,
    bestPlacementRank: 99,
    bestPlacementLabel: '—',
    matchesPlayed: 0,
  };
}

function placementForStageLoss(stageKey: TournamentStageKey): { rank: number; label: string } {
  switch (stageKey) {
    case 'final':
      return { rank: 2, label: 'Vice-Campeão' };
    case 'semifinal':
      return { rank: 3, label: 'Semifinal' };
    case 'primeira_fase':
      return { rank: 4, label: 'Primeira Fase' };
    case 'preliminar':
    default:
      return { rank: 5, label: 'Preliminar' };
  }
}

export function loadRankingMap(): Record<FighterId, FighterRankingEntry> {
  const base = {} as Record<FighterId, FighterRankingEntry>;
  for (const f of FIGHTER_LIST) {
    base[f.id] = createEmptyEntry(f.id);
  }

  if (typeof window === 'undefined') return base;
  try {
    const raw = localStorage.getItem(RANKING_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<Record<FighterId, Partial<FighterRankingEntry>>>;
    for (const f of FIGHTER_LIST) {
      const saved = parsed[f.id];
      if (saved) {
        base[f.id] = {
          fighterId: f.id,
          name: f.name,
          wins: Number(saved.wins) || 0,
          losses: Number(saved.losses) || 0,
          championships: Number(saved.championships) || 0,
          totalScore: Number(saved.totalScore) || 0,
          bestPlacementRank:
            typeof saved.bestPlacementRank === 'number' ? saved.bestPlacementRank : 99,
          bestPlacementLabel: saved.bestPlacementLabel || '—',
          matchesPlayed: Number(saved.matchesPlayed) || 0,
        };
      }
    }
  } catch {
    // ignore storage corruption
  }
  return base;
}

function saveRankingMap(map: Record<FighterId, FighterRankingEntry>): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(RANKING_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

export function getSortedRanking(): FighterRankingEntry[] {
  const map = loadRankingMap();
  return Object.values(map).sort((a, b) => {
    if (b.championships !== a.championships) return b.championships - a.championships;
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (a.bestPlacementRank !== b.bestPlacementRank) {
      return a.bestPlacementRank - b.bestPlacementRank;
    }
    return a.name.localeCompare(b.name, 'pt-BR');
  });
}

export function recordMatchToRanking(params: {
  winnerId: FighterId;
  loserId: FighterId;
  winnerScore: number;
  loserScore: number;
  stageKey?: TournamentStageKey;
  isGrandFinal?: boolean;
}): FighterRankingEntry[] {
  const map = loadRankingMap();
  const winner = map[params.winnerId] ?? createEmptyEntry(params.winnerId);
  const loser = map[params.loserId] ?? createEmptyEntry(params.loserId);

  winner.wins += 1;
  winner.matchesPlayed += 1;
  winner.totalScore += Math.max(0, Math.round(params.winnerScore));

  loser.losses += 1;
  loser.matchesPlayed += 1;
  loser.totalScore += Math.max(0, Math.round(params.loserScore));

  if (params.isGrandFinal) {
    winner.championships += 1;
    winner.bestPlacementRank = 1;
    winner.bestPlacementLabel = 'Campeão';
  } else if (params.stageKey) {
    // Advancing past a stage improves placement floor
    const nextRank =
      params.stageKey === 'semifinal'
        ? { rank: 2, label: 'Finalista' }
        : params.stageKey === 'primeira_fase'
          ? { rank: 3, label: 'Semifinal' }
          : { rank: 4, label: 'Primeira Fase' };
    if (nextRank.rank < winner.bestPlacementRank) {
      winner.bestPlacementRank = nextRank.rank;
      winner.bestPlacementLabel = nextRank.label;
    }
  }

  if (params.stageKey) {
    const loserPlace = placementForStageLoss(params.stageKey);
    if (loserPlace.rank < loser.bestPlacementRank) {
      loser.bestPlacementRank = loserPlace.rank;
      loser.bestPlacementLabel = loserPlace.label;
    }
  }

  map[params.winnerId] = winner;
  map[params.loserId] = loser;
  saveRankingMap(map);
  return getSortedRanking();
}

function normalizeFighterId(id: string | null | undefined): FighterId | null {
  if (!id) return null;
  if (id === 'aventureiro') return 'guerreiro_jaguar';
  return getFighterConfig(id).id;
}

export function loadTournamentHistory(): TournamentHistoryRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as TournamentHistoryRecord[]).map((rec) => {
      const champId = normalizeFighterId(rec.championId) ?? 'guerreiro_jaguar';
      const runnerId = normalizeFighterId(rec.runnerUpId) ?? 'guerreiro_jaguar';
      const playerId = normalizeFighterId(rec.playerFighterId) ?? 'guerreiro_jaguar';
      return {
        ...rec,
        playerFighterId: playerId,
        playerFighterName: getFighterConfig(playerId).name,
        championId: champId,
        championName: getFighterConfig(champId).name,
        runnerUpId: runnerId,
        runnerUpName: getFighterConfig(runnerId).name,
        participantIds: (rec.participantIds || []).map(
          (pid) => normalizeFighterId(pid) ?? 'guerreiro_jaguar'
        ),
        participantNames: (rec.participantIds || []).map(
          (pid) => getFighterConfig(normalizeFighterId(pid)).name
        ),
      };
    });
  } catch {
    return [];
  }
}

export function saveTournamentToHistory(tournament: TournamentState): TournamentHistoryRecord[] {
  if (!tournament.championId || !tournament.runnerUpId) {
    return loadTournamentHistory();
  }

  const existing = loadTournamentHistory();
  // Avoid saving duplicates for the same tournament ID
  if (existing.some((item) => item.id === tournament.id)) {
    return existing;
  }

  const orderedMatches: HistoryMatchRecord[] = [];
  const arenasUsedSet = new Set<string>();

  for (const col of tournament.columns) {
    for (const mid of col.matchIds) {
      const m = tournament.matches[mid];
      if (!m) continue;
      const arenaName = m.arenaId ? getArenaConfig(m.arenaId).name : 'Vaga Automática';
      if (m.arenaId) arenasUsedSet.add(arenaName);

      orderedMatches.push({
        id: m.id,
        stageKey: m.stageKey,
        stageLabel: m.stageLabel,
        fighterAId: m.fighterAId,
        fighterAName: m.fighterAId ? getFighterConfig(m.fighterAId).name : '—',
        fighterBId: m.fighterBId,
        fighterBName: m.fighterBId ? getFighterConfig(m.fighterBId).name : 'Vaga Automática',
        winnerId: m.winnerId,
        winnerName: m.winnerId ? getFighterConfig(m.winnerId).name : '—',
        roundsA: m.roundsA,
        roundsB: m.roundsB,
        arenaId: m.arenaId,
        arenaName,
        isBye: m.status === 'bye',
      });
    }
  }

  const gf = tournament.matches[tournament.grandFinalMatchId];
  const gfArena = gf?.arenaId ? getArenaConfig(gf.arenaId).name : getArenaConfig('teatro_amazonas').name;
  const gfScore = gf ? `${gf.roundsA} × ${gf.roundsB}` : '2 × 0';

  const record: TournamentHistoryRecord = {
    id: tournament.id,
    dateIso: tournament.completedAt || new Date().toISOString(),
    playerFighterId: tournament.playerFighterId,
    playerFighterName: getFighterConfig(tournament.playerFighterId).name,
    participantIds: tournament.participantIds,
    participantNames: tournament.participantIds.map((id) => getFighterConfig(id).name),
    championId: tournament.championId,
    championName: getFighterConfig(tournament.championId).name,
    runnerUpId: tournament.runnerUpId,
    runnerUpName: getFighterConfig(tournament.runnerUpId).name,
    championWins: tournament.championWins,
    grandFinalScore: gfScore,
    grandFinalArenaName: gfArena,
    arenasUsed: Array.from(arenasUsedSet),
    matches: orderedMatches,
  };

  const next = [record, ...existing].slice(0, 40);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }
  return next;
}

export function formatHistoryDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}
