import React, { useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ChevronDown,
  ChevronUp,
  History,
  MapPin,
  Trophy,
  Users,
} from 'lucide-react';
import { formatHistoryDate, TournamentHistoryRecord } from '../game/storage';
import { FighterPortrait } from './FighterPortrait';

interface HistoryModalProps {
  records: TournamentHistoryRecord[];
  onClose: () => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({ records, onClose }) => {
  const [expandedId, setExpandedId] = useState<string | null>(records[0]?.id ?? null);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050912]/90 p-2.5 backdrop-blur-md sm:p-5"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex h-full max-h-[820px] w-full max-w-[1060px] flex-col overflow-hidden rounded-2xl border border-[#f4c553]/60 bg-[#0b1121]/98 shadow-[0_24px_80px_rgba(0,0,0,0.92)]">
        <div className="amazon-border-pattern h-1 w-full shrink-0" />

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[#f0e3cc] transition hover:border-[#f4c553]/60 hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar
            </button>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#36d69d]">
                REGISTROS SALVOS PERMANENTEMENTE
              </div>
              <h2 className="font-display flex items-center gap-2 text-lg font-black tracking-[0.14em] text-[#ffe7a3] sm:text-2xl">
                <History className="h-5 w-5 text-[#36d69d]" />
                HISTÓRICO DE CAMPEONATOS
              </h2>
            </div>
          </div>

          <div className="font-mono-num text-xs font-bold text-[#c7bca7]">
            {records.length} campeonato{records.length === 1 ? '' : 's'} concluído
            {records.length === 1 ? '' : 's'}
          </div>
        </div>

        {/* Records List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {records.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-[#080d18] p-6 text-center">
              <Trophy className="h-10 w-10 text-[#f4c553]/45" />
              <div className="font-display mt-3 text-base font-extrabold tracking-wider text-[#ffe7a3]">
                Nenhum campeonato concluído ainda
              </div>
              <p className="mt-1 max-w-md text-xs text-[#b8ae9c]">
                Inicie o Modo Campeonato, avance pelas fases e conquiste o troféu para registrar cada chaveamento, resultado e cenário aqui.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {records.map((rec) => {
                const isOpen = expandedId === rec.id;
                return (
                  <div
                    key={rec.id}
                    className="overflow-hidden rounded-xl border border-[#f4c553]/30 bg-[#0f172a]"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : rec.id)}
                      className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-white/[0.03]"
                    >
                      <div className="flex items-center gap-3">
                        <FighterPortrait
                          fighterId={rec.championId}
                          className="h-14 w-12 shrink-0 rounded-lg border border-[#f4c553]/40 bg-[#090e1c] p-1"
                        />
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[#8ef5cf]">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              {formatHistoryDate(rec.dateIso)}
                            </span>
                            <span className="text-white/30">·</span>
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3 w-3" />
                              {rec.participantIds.length} participantes
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <span className="font-display inline-flex items-center gap-1.5 text-sm font-black tracking-wider text-[#ffe68a] sm:text-base">
                              <Trophy className="h-4 w-4 text-[#f4c553]" />
                              {rec.championName}
                            </span>
                            <span className="text-xs text-[#c7bca7]">
                              venceu{' '}
                              <strong className="text-white">{rec.runnerUpName}</strong> (
                              <span className="font-mono-num text-[#7ff5c8]">
                                {rec.grandFinalScore}
                              </span>
                              )
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-xs font-bold text-[#f4c553]">
                        <span>{isOpen ? 'Ocultar detalhes' : 'Ver chaveamento'}</span>
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="space-y-4 border-t border-white/10 bg-[#080d18] p-4">
                        {/* Summary Row */}
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div className="rounded-lg border border-white/10 bg-[#0e1628] p-3">
                            <div className="text-[10px] font-bold uppercase tracking-widest text-[#f4c553]">
                              CAMPEÃO / VICE
                            </div>
                            <div className="mt-1 text-xs font-bold text-white">
                              1º {rec.championName} ({rec.championWins} vitórias)
                            </div>
                            <div className="text-xs text-[#cfc3ae]">2º {rec.runnerUpName}</div>
                          </div>

                          <div className="rounded-lg border border-white/10 bg-[#0e1628] p-3">
                            <div className="text-[10px] font-bold uppercase tracking-widest text-[#36d69d]">
                              PARTICIPANTES
                            </div>
                            <div className="mt-1 text-xs leading-relaxed text-[#e5d8c2]">
                              {rec.participantNames.join(' · ')}
                            </div>
                          </div>

                          <div className="rounded-lg border border-white/10 bg-[#0e1628] p-3">
                            <div className="text-[10px] font-bold uppercase tracking-widest text-[#38bdf8]">
                              CENÁRIOS UTILIZADOS
                            </div>
                            <div className="mt-1 flex flex-wrap gap-1.5 text-xs text-[#e5d8c2]">
                              {rec.arenasUsed.length > 0
                                ? rec.arenasUsed.join(' · ')
                                : rec.grandFinalArenaName}
                            </div>
                          </div>
                        </div>

                        {/* Bracket Matches Table */}
                        <div className="overflow-x-auto rounded-lg border border-white/10">
                          <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                            <thead>
                              <tr className="border-b border-white/10 bg-[#10182b] text-[10px] font-extrabold uppercase tracking-wider text-[#f4c553]">
                                <th className="px-3 py-2">Etapa</th>
                                <th className="px-3 py-2">Confronto</th>
                                <th className="px-3 py-2 text-center">Placar</th>
                                <th className="px-3 py-2">Vencedor</th>
                                <th className="px-3 py-2">Cenário</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/8">
                              {rec.matches.map((m) => (
                                <tr key={m.id} className="hover:bg-white/[0.02]">
                                  <td className="px-3 py-2 font-bold text-[#8ef5cf]">
                                    {m.stageLabel}
                                  </td>
                                  <td className="px-3 py-2 text-[#f3e6cf]">
                                    {m.fighterAName} <span className="text-white/40">×</span>{' '}
                                    {m.fighterBName}
                                  </td>
                                  <td className="font-mono-num px-3 py-2 text-center font-black text-[#ffe68a]">
                                    {m.isBye ? 'BYE' : `${m.roundsA} × ${m.roundsB}`}
                                  </td>
                                  <td className="font-display px-3 py-2 font-bold text-[#7ff5c8]">
                                    {m.winnerName}
                                  </td>
                                  <td className="px-3 py-2 text-[#cfc3ae]">
                                    <span className="inline-flex items-center gap-1">
                                      <MapPin className="h-3 w-3 text-[#f4c553]" />
                                      {m.arenaName}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
