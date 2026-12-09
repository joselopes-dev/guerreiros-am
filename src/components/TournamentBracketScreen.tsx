import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Crown,
  FastForward,
  History,
  MapPin,
  Medal,
  Play,
  RotateCcw,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { getArenaConfig } from '../game/arenas';
import {
  FIGHTER_LIST,
  FighterId,
  getFighterConfig,
} from '../game/fighters';
import {
  getFighterBracketStatus,
  getNextReadyMatch,
  getReadyAiMatchesInCurrentStage,
  TournamentMatch,
  TournamentState,
} from '../game/tournament';
import { FighterPortrait } from './FighterPortrait';

interface TournamentBracketScreenProps {
  playerFighterId: FighterId;
  tournament: TournamentState | null;
  onStartTournament: (participants: FighterId[]) => void;
  onLaunchPlayerMatch: (match: TournamentMatch) => void;
  onSimulateAiMatch: (match: TournamentMatch) => void;
  onSimulateStageAiMatches: () => void;
  onSimulateRemainingTournament: () => void;
  onOpenChampionScreen: () => void;
  onChangePlayerFighter: () => void;
  onResetTournament: () => void;
  onOpenRanking: () => void;
  onOpenHistory: () => void;
  onBackToMenu: () => void;
}

const PARTICIPANT_PRESETS = [4, 6, 8, 10, 11] as const;

export const TournamentBracketScreen: React.FC<TournamentBracketScreenProps> = ({
  playerFighterId,
  tournament,
  onStartTournament,
  onLaunchPlayerMatch,
  onSimulateAiMatch,
  onSimulateStageAiMatches,
  onSimulateRemainingTournament,
  onOpenChampionScreen,
  onChangePlayerFighter,
  onResetTournament,
  onOpenRanking,
  onOpenHistory,
  onBackToMenu,
}) => {
  const [targetCount, setTargetCount] = useState<number>(8);
  const [selectedRoster, setSelectedRoster] = useState<FighterId[]>(() => {
    const others = FIGHTER_LIST.map((f) => f.id).filter((id) => id !== playerFighterId);
    return [playerFighterId, ...others.slice(0, 7)];
  });

  // Keep playerFighterId always present in setup roster if changed externally
  const normalizedRoster = useMemo<FighterId[]>(() => {
    const set = new Set<FighterId>([playerFighterId, ...selectedRoster]);
    const list = Array.from(set);
    if (list.length > targetCount) {
      return [playerFighterId, ...list.filter((id) => id !== playerFighterId).slice(0, targetCount - 1)];
    }
    if (list.length < targetCount) {
      for (const f of FIGHTER_LIST) {
        if (!set.has(f.id)) {
          list.push(f.id);
          set.add(f.id);
          if (list.length === targetCount) break;
        }
      }
    }
    return list;
  }, [playerFighterId, selectedRoster, targetCount]);

  const handlePresetCount = (count: number) => {
    setTargetCount(count);
    const others = FIGHTER_LIST.map((f) => f.id).filter((id) => id !== playerFighterId);
    const kept = selectedRoster.filter((id) => id !== playerFighterId);
    const merged = Array.from(new Set([...kept, ...others]));
    setSelectedRoster([playerFighterId, ...merged.slice(0, count - 1)]);
  };

  const toggleParticipant = (id: FighterId) => {
    if (id === playerFighterId) return;
    const exists = normalizedRoster.includes(id);
    if (exists) {
      if (normalizedRoster.length <= 4) return;
      const next = normalizedRoster.filter((item) => item !== id);
      setSelectedRoster(next);
      setTargetCount(next.length);
    } else {
      if (normalizedRoster.length >= FIGHTER_LIST.length) return;
      const next = [...normalizedRoster, id];
      setSelectedRoster(next);
      setTargetCount(next.length);
    }
  };

  const playerFighter = getFighterConfig(playerFighterId);

  // ==================== VIEW 1: TOURNAMENT SETUP ====================
  if (!tournament) {
    const formatNote =
      normalizedRoster.length === 4
        ? 'Semifinal · Grande Final · Campeão'
        : normalizedRoster.length < 8
          ? `Primeira Fase (${8 - normalizedRoster.length} vaga${8 - normalizedRoster.length > 1 ? 's' : ''} automática${8 - normalizedRoster.length > 1 ? 's' : ''}) · Semifinal · Grande Final`
          : normalizedRoster.length === 8
            ? 'Primeira Fase · Semifinal · Grande Final · Campeão'
            : `Preliminar (${normalizedRoster.length - 8} confronto${normalizedRoster.length - 8 > 1 ? 's' : ''}) · Primeira Fase · Semifinal · Grande Final`;

    return (
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-[#060a14]/92 p-2.5 backdrop-blur-md sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-full max-h-[820px] w-full max-w-[1160px] flex-col overflow-hidden rounded-2xl border border-[#f4c553]/55 bg-[#0b1121]/98 shadow-[0_24px_80px_rgba(0,0,0,0.92)]">
          <div className="amazon-border-pattern h-1 w-full shrink-0" />

          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onBackToMenu}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[#f0e3cc] transition hover:border-[#f4c553]/60 hover:bg-white/10"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Menu
              </button>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#36d69d]">
                  TORNEIO ELIMINATÓRIO · MELHOR DE 3 ROUNDS
                </div>
                <h2 className="font-display text-lg font-black tracking-[0.14em] text-[#ffe7a3] sm:text-2xl">
                  MODO CAMPEONATO
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenRanking}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[#ffe7a3] transition hover:border-[#f4c553]/60"
              >
                <Medal className="h-3.5 w-3.5 text-[#f4c553]" />
                Ranking
              </button>
              <button
                type="button"
                onClick={onOpenHistory}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[#9ffae0] transition hover:border-[#36d69d]/60"
              >
                <History className="h-3.5 w-3.5 text-[#36d69d]" />
                Histórico
              </button>
            </div>
          </div>

          {/* Setup Content */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            {/* Selected Player Summary + Participant Count Selector */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[340px_1fr]">
              {/* Player Card */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#f4c553]/45 bg-[#10182d] p-3.5">
                <div className="flex items-center gap-3">
                  <div className="h-16 w-14 shrink-0 rounded-lg border border-[#f4c553]/30 bg-[#080d19] p-1">
                    <FighterPortrait fighterId={playerFighter.id} className="h-full w-full" />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-widest text-[#36d69d]">
                      SEU LUTADOR
                    </div>
                    <div className="font-display text-sm font-black tracking-wider text-[#ffe9ad]">
                      {playerFighter.name}
                    </div>
                    <div className="text-[11px] text-[#c7bca7]">{playerFighter.specialty}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onChangePlayerFighter}
                  className="shrink-0 whitespace-nowrap rounded-lg border border-[#f4c553]/50 bg-[#f4c553]/15 px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#ffe7a3] transition hover:bg-[#f4c553]/25"
                >
                  Trocar
                </button>
              </div>

              {/* Participant Count Presets */}
              <div className="flex flex-col justify-between rounded-xl border border-white/12 bg-[#10182d]/85 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#ffe7a3]">
                    <Users className="h-4 w-4 text-[#f4c553]" />
                    <span>Número de Participantes</span>
                  </div>
                  <span className="text-[11px] font-semibold text-[#8ef5cf]">{formatNote}</span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {PARTICIPANT_PRESETS.map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => handlePresetCount(num)}
                      className={`font-mono-num whitespace-nowrap rounded-lg border px-3.5 py-1.5 text-xs font-black tracking-wider transition ${
                        normalizedRoster.length === num
                          ? 'border-[#f4c553] bg-[#f4c553] text-[#140e1a] shadow-[0_0_16px_rgba(244,197,83,0.35)]'
                          : 'border-white/15 bg-white/5 text-[#e6d9c3] hover:border-[#f4c553]/60'
                      }`}
                    >
                      {num} Lutadores
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Roster Selection Grid */}
            <div className="mt-5">
              <div className="mb-2.5 flex items-center justify-between text-xs">
                <span className="font-extrabold uppercase tracking-wider text-[#ffe7a3]">
                  Participantes da Chave ({normalizedRoster.length} selecionados · mínimo 4)
                </span>
                <span className="text-[#bfb5a4]">
                  Clique nos lutadores para incluir ou remover do torneio
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {FIGHTER_LIST.map((fighter) => {
                  const isPlayer = fighter.id === playerFighterId;
                  const included = normalizedRoster.includes(fighter.id);
                  return (
                    <button
                      key={fighter.id}
                      type="button"
                      onClick={() => toggleParticipant(fighter.id)}
                      className={`relative flex flex-col items-center rounded-xl border-2 p-2.5 text-center transition ${
                        isPlayer
                          ? 'border-[#36d69d] bg-[#0e2623] shadow-[0_0_18px_rgba(54,214,157,0.28)]'
                          : included
                            ? 'border-[#f4c553]/75 bg-[#15203a]'
                            : 'border-white/10 bg-[#0d1323] opacity-50 hover:opacity-85'
                      }`}
                    >
                      <div className="mb-1 flex w-full items-center justify-between text-[9px] font-extrabold uppercase tracking-wider">
                        <span className={isPlayer ? 'text-[#7ff5c8]' : 'text-[#f4c553]/80'}>
                          {isPlayer ? 'VOCÊ' : fighter.category === 'new' ? 'NOVO' : 'ORIG.'}
                        </span>
                        {included && (
                          <span
                            className={`flex h-4 w-4 items-center justify-center rounded ${
                              isPlayer
                                ? 'bg-[#36d69d] text-[#071a14]'
                                : 'bg-[#f4c553] text-[#140e1a]'
                            }`}
                          >
                            <Check className="h-3 w-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <FighterPortrait fighterId={fighter.id} className="h-24 w-20" />
                      <div className="font-display mt-1.5 w-full truncate text-[11px] font-extrabold text-[#ffe9ad]">
                        {fighter.shortName}
                      </div>
                      <div className="font-mono-num text-[10px] text-[#b9ae9c]">
                        F:{fighter.stats.strength} · V:{fighter.stats.speed} · R:
                        {fighter.stats.resistance}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Footer CTA */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#080d18] px-4 py-3.5 sm:px-6">
            <div className="text-xs text-[#cfc3ae]">
              Chaveamento eliminatório gerado automaticamente com{' '}
              <span className="font-mono-num font-bold text-[#ffe7a3]">
                {normalizedRoster.length}
              </span>{' '}
              lutadores.
            </div>
            <button
              type="button"
              onClick={() => onStartTournament(normalizedRoster)}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#d95b4c] via-[#eb9b38] to-[#f4c553] px-6 py-2.5 text-xs font-black uppercase tracking-[0.14em] text-[#140e1a] shadow-[0_8px_28px_rgba(244,197,83,0.42)] transition hover:brightness-110"
            >
              <Trophy className="h-4 w-4 shrink-0" />
              Gerar Chaveamento e Iniciar
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== VIEW 2: ACTIVE TOURNAMENT BRACKET ====================
  const nextReadyMatch = getNextReadyMatch(tournament);
  const readyAiMatches = getReadyAiMatchesInCurrentStage(tournament);
  const championConfig = tournament.championId ? getFighterConfig(tournament.championId) : null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#060a14]/94 p-2.5 backdrop-blur-md sm:p-5"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex h-full max-h-[840px] w-full max-w-[1320px] flex-col overflow-hidden rounded-2xl border border-[#f4c553]/55 bg-[#0b1121]/98 shadow-[0_24px_80px_rgba(0,0,0,0.92)]">
        <div className="amazon-border-pattern h-1 w-full shrink-0" />

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToMenu}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[#f0e3cc] transition hover:border-[#f4c553]/60 hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Menu
            </button>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#36d69d]">
                CHAVEAMENTO ELIMINATÓRIO · {tournament.participantIds.length} LUTADORES · MELHOR DE 3
              </div>
              <h2 className="font-display text-lg font-black tracking-[0.14em] text-[#ffe7a3] sm:text-2xl">
                MODO CAMPEONATO
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenRanking}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[#ffe7a3] transition hover:border-[#f4c553]/60"
            >
              <Medal className="h-3.5 w-3.5 text-[#f4c553]" />
              Ranking
            </button>
            <button
              type="button"
              onClick={onOpenHistory}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[#9ffae0] transition hover:border-[#36d69d]/60"
            >
              <History className="h-3.5 w-3.5 text-[#36d69d]" />
              Histórico
            </button>
            <button
              type="button"
              onClick={onResetTournament}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[#f0e3cc] transition hover:border-[#ff7684]/60 hover:text-[#ff9aa4]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Novo Torneio
            </button>
          </div>
        </div>

        {/* Visual Bracket Tree (Horizontally Scrollable on Narrow Viewports) */}
        <div className="flex-1 overflow-auto p-4 sm:p-6">
          <div className="flex min-w-max items-stretch gap-5">
            {tournament.columns.map((col) => (
              <div key={col.stageKey} className="flex w-[268px] flex-col">
                <div className="mb-3 rounded-lg border border-[#f4c553]/35 bg-[#111930] px-3 py-2 text-center">
                  <div className="font-display text-xs font-black tracking-[0.18em] text-[#ffe7a3]">
                    {col.stageLabel}
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-around gap-3.5">
                  {col.matchIds.map((mid) => {
                    const m = tournament.matches[mid];
                    if (!m) return null;
                    const fighterA = m.fighterAId ? getFighterConfig(m.fighterAId) : null;
                    const fighterB = m.fighterBId ? getFighterConfig(m.fighterBId) : null;
                    const isNext = nextReadyMatch?.id === m.id;
                    const arenaLabel = m.arenaId ? getArenaConfig(m.arenaId).name : null;

                    return (
                      <div
                        key={m.id}
                        className={`relative rounded-xl border-2 p-2.5 transition ${
                          isNext
                            ? 'border-[#f4c553] bg-gradient-to-b from-[#1a2644] to-[#10182d] shadow-[0_0_24px_rgba(244,197,83,0.3)]'
                            : m.status === 'completed'
                              ? 'border-[#36d69d]/35 bg-[#0e172a]'
                              : 'border-white/12 bg-[#0d1424]'
                        }`}
                      >
                        {/* Match Top Line */}
                        <div className="mb-2 flex items-center justify-between text-[9px] font-extrabold uppercase tracking-widest">
                          <span className={m.isPlayerMatch ? 'text-[#36d69d]' : 'text-[#9ea8bc]'}>
                            {m.status === 'bye'
                              ? 'VAGA AUTOMÁTICA'
                              : m.isPlayerMatch
                                ? 'SUA LUTA'
                                : `CONFRONTO ${m.matchIndex + 1}`}
                          </span>
                          <span
                            className={
                              m.status === 'completed'
                                ? 'text-[#7ff5c8]'
                                : isNext
                                  ? 'text-[#f4c553]'
                                  : 'text-white/45'
                            }
                          >
                            {m.status === 'completed'
                              ? 'CONCLUÍDA'
                              : m.status === 'bye'
                                ? 'CLASSIFICADO'
                                : isNext
                                  ? 'PRÓXIMA LUTA'
                                  : m.status === 'ready'
                                    ? 'PRONTA'
                                    : 'AGUARDANDO'}
                          </span>
                        </div>

                        {/* Fighter A Row */}
                        <div
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 ${
                            m.winnerId && m.winnerId === m.fighterAId
                              ? 'border-[#36d69d]/60 bg-[#0d2822]'
                              : m.loserId && m.loserId === m.fighterAId
                                ? 'border-white/5 bg-[#090e1a]/70 opacity-50'
                                : 'border-white/10 bg-[#121b31]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            {fighterA ? (
                              <FighterPortrait
                                fighterId={fighterA.id}
                                className="h-8 w-7 shrink-0"
                              />
                            ) : (
                              <div className="h-8 w-7 shrink-0 rounded bg-white/5" />
                            )}
                            <div className="min-w-0">
                              <div className="font-display truncate text-[11px] font-extrabold text-[#ffe9ad]">
                                {fighterA ? fighterA.shortName : 'A definir'}
                              </div>
                              {m.winnerId === m.fighterAId && (
                                <div className="text-[9px] font-bold uppercase tracking-wider text-[#36d69d]">
                                  Classificado
                                </div>
                              )}
                              {m.loserId === m.fighterAId && (
                                <div className="text-[9px] font-bold uppercase tracking-wider text-[#ff7a89]">
                                  Eliminado
                                </div>
                              )}
                            </div>
                          </div>
                          {m.status === 'completed' && (
                            <span className="font-mono-num text-sm font-black text-[#ffe68f]">
                              {m.roundsA}
                            </span>
                          )}
                        </div>

                        {/* Fighter B Row */}
                        <div
                          className={`mt-1.5 flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 ${
                            m.winnerId && m.winnerId === m.fighterBId
                              ? 'border-[#36d69d]/60 bg-[#0d2822]'
                              : m.loserId && m.loserId === m.fighterBId
                                ? 'border-white/5 bg-[#090e1a]/70 opacity-50'
                                : 'border-white/10 bg-[#121b31]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            {fighterB ? (
                              <FighterPortrait
                                fighterId={fighterB.id}
                                className="h-8 w-7 shrink-0"
                              />
                            ) : (
                              <div className="h-8 w-7 shrink-0 rounded bg-white/5" />
                            )}
                            <div className="min-w-0">
                              <div className="font-display truncate text-[11px] font-extrabold text-[#ffe9ad]">
                                {fighterB
                                  ? fighterB.shortName
                                  : m.status === 'bye'
                                    ? 'Vaga Automática'
                                    : 'A definir'}
                              </div>
                              {m.winnerId === m.fighterBId && (
                                <div className="text-[9px] font-bold uppercase tracking-wider text-[#36d69d]">
                                  Classificado
                                </div>
                              )}
                              {m.loserId === m.fighterBId && (
                                <div className="text-[9px] font-bold uppercase tracking-wider text-[#ff7a89]">
                                  Eliminado
                                </div>
                              )}
                            </div>
                          </div>
                          {m.status === 'completed' && (
                            <span className="font-mono-num text-sm font-black text-[#ffe68f]">
                              {m.roundsB}
                            </span>
                          )}
                        </div>

                        {/* Arena used or inline play/simulate action */}
                        {arenaLabel && (
                          <div className="mt-2 flex items-center gap-1 truncate text-[10px] text-[#c7bca7]">
                            <MapPin className="h-3 w-3 shrink-0 text-[#f4c553]" />
                            <span className="truncate">{arenaLabel}</span>
                          </div>
                        )}

                        {m.status === 'ready' && (
                          <div className="mt-2">
                            {m.isPlayerMatch ? (
                              <button
                                type="button"
                                onClick={() => onLaunchPlayerMatch(m)}
                                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#d95b4c] via-[#eb9b38] to-[#f4c553] px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-[#140e1a] transition hover:brightness-110"
                              >
                                <Swords className="h-3.5 w-3.5" />
                                Lutar Agora
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onSimulateAiMatch(m)}
                                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#36d69d]/45 bg-[#0e2620]/80 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#9ffae0] transition hover:border-[#36d69d] hover:bg-[#143730]"
                              >
                                <FastForward className="h-3 w-3" />
                                Resolver Luta IA
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* 4th Column: CAMPEÃO Pedestal */}
            <div className="flex w-[240px] flex-col">
              <div className="mb-3 rounded-lg border border-[#f4c553]/65 bg-gradient-to-r from-[#2c2111] via-[#3a2a11] to-[#2c2111] px-3 py-2 text-center">
                <div className="font-display flex items-center justify-center gap-1.5 text-xs font-black tracking-[0.2em] text-[#ffe68a]">
                  <Crown className="h-3.5 w-3.5" />
                  CAMPEÃO
                </div>
              </div>

              <div className="flex flex-1 flex-col items-center justify-center">
                <div
                  className={`flex w-full flex-col items-center rounded-2xl border-2 p-4 text-center ${
                    championConfig
                      ? 'border-[#f4c553] bg-gradient-to-b from-[#231d13] to-[#0f1628] shadow-[0_0_32px_rgba(244,197,83,0.3)]'
                      : 'border-dashed border-[#f4c553]/35 bg-[#0d1424]/70'
                  }`}
                >
                  <Trophy
                    className={`h-8 w-8 ${
                      championConfig ? 'text-[#ffe68a]' : 'text-[#f4c553]/40'
                    }`}
                  />
                  {championConfig ? (
                    <>
                      <FighterPortrait fighterId={championConfig.id} className="mt-2 h-36 w-28" />
                      <div className="font-display mt-2 text-sm font-black tracking-wider text-[#ffe799]">
                        {championConfig.name}
                      </div>
                      <div className="mt-0.5 text-[10px] font-bold uppercase tracking-widest text-[#36d69d]">
                        {tournament.championWins} vitórias no torneio
                      </div>
                      <button
                        type="button"
                        onClick={onOpenChampionScreen}
                        className="mt-3 w-full rounded-lg bg-[#f4c553] px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-[#140e1a] transition hover:brightness-110"
                      >
                        Ver Premiação
                      </button>
                    </>
                  ) : (
                    <p className="mt-2 text-xs text-[#a9a08f]">
                      O vencedor da Grande Final conquistará o troféu amazônico.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Participant Status Strip (Classificados / Eliminados) */}
          <div className="mt-5 rounded-xl border border-white/10 bg-[#080d19]/90 p-3">
            <div className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#a9b3c7]">
              SITUAÇÃO DOS PARTICIPANTES
            </div>
            <div className="flex flex-wrap gap-2">
              {tournament.participantIds.map((id) => {
                const cfg = getFighterConfig(id);
                const status = getFighterBracketStatus(tournament, id);
                const statusLabel =
                  status === 'campeao'
                    ? 'Campeão'
                    : status === 'vice'
                      ? 'Vice'
                      : status === 'eliminado'
                        ? 'Eliminado'
                        : status === 'classificado'
                          ? 'Classificado'
                          : 'Em disputa';
                const statusColor =
                  status === 'campeao'
                    ? 'text-[#ffe68a]'
                    : status === 'eliminado'
                      ? 'text-[#ff7a89]'
                      : status === 'classificado'
                        ? 'text-[#36d69d]'
                        : 'text-[#d8ccb8]';
                return (
                  <div
                    key={id}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-1 text-[11px] ${
                      status === 'eliminado'
                        ? 'border-white/5 bg-white/[0.02] opacity-55'
                        : id === tournament.playerFighterId
                          ? 'border-[#36d69d]/45 bg-[#0e2420]'
                          : 'border-white/10 bg-[#10182b]'
                    }`}
                  >
                    <span className="font-display font-bold text-[#ffe9ad]">{cfg.shortName}</span>
                    <span className="text-white/30">·</span>
                    <span className={`text-[10px] font-extrabold uppercase ${statusColor}`}>
                      {statusLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#080d18] px-4 py-3.5 sm:px-6">
          <div className="text-xs text-[#d7ccb8]">
            {tournament.championId ? (
              <span>
                Campeão definido:{' '}
                <strong className="font-display text-[#ffe799]">
                  {getFighterConfig(tournament.championId).name}
                </strong>
              </span>
            ) : tournament.playerEliminated ? (
              <span className="text-[#ff9aa4]">
                Seu lutador foi eliminado. Você pode simular o restante do campeonato para coroar o campeão.
              </span>
            ) : nextReadyMatch?.isPlayerMatch ? (
              <span>
                Próximo confronto ({nextReadyMatch.stageLabel}):{' '}
                <strong className="font-display text-[#ffe7a3]">
                  {getFighterConfig(nextReadyMatch.fighterAId).shortName} ×{' '}
                  {getFighterConfig(nextReadyMatch.fighterBId).shortName}
                </strong>
              </span>
            ) : (
              <span>Resolva as lutas de IA desta fase para liberar o próximo confronto.</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!tournament.championId && readyAiMatches.length > 0 && (
              <button
                type="button"
                onClick={onSimulateStageAiMatches}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#36d69d]/55 bg-[#0e2822] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#9ffae0] transition hover:border-[#36d69d] hover:bg-[#143931]"
              >
                <FastForward className="h-4 w-4 shrink-0" />
                Simular Lutas IA ({readyAiMatches.length})
              </button>
            )}

            {!tournament.championId && tournament.playerEliminated && (
              <button
                type="button"
                onClick={onSimulateRemainingTournament}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#d95b4c] via-[#eb9b38] to-[#f4c553] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-[#140e1a] transition hover:brightness-110"
              >
                <Trophy className="h-4 w-4 shrink-0" />
                Simular Restante do Torneio
              </button>
            )}

            {!tournament.championId && nextReadyMatch?.isPlayerMatch && (
              <button
                type="button"
                onClick={() => onLaunchPlayerMatch(nextReadyMatch)}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#d95b4c] via-[#eb9b38] to-[#f4c553] px-6 py-2.5 text-xs font-black uppercase tracking-[0.14em] text-[#140e1a] shadow-[0_8px_28px_rgba(244,197,83,0.42)] transition hover:brightness-110"
              >
                <Play className="h-4 w-4 shrink-0 fill-current" />
                Iniciar Minha Luta
              </button>
            )}

            {tournament.championId && (
              <button
                type="button"
                onClick={onOpenChampionScreen}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#d95b4c] via-[#eb9b38] to-[#f4c553] px-6 py-2.5 text-xs font-black uppercase tracking-[0.14em] text-[#140e1a] shadow-[0_8px_28px_rgba(244,197,83,0.42)] transition hover:brightness-110"
              >
                <Trophy className="h-4 w-4 shrink-0" />
                Tela do Grande Campeão
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
