import React from 'react';
import { ArrowLeft, Crown, Medal, Trophy } from 'lucide-react';
import { FighterRankingEntry } from '../game/storage';
import { FighterPortrait } from './FighterPortrait';

interface RankingModalProps {
  entries: FighterRankingEntry[];
  onClose: () => void;
}

export const RankingModal: React.FC<RankingModalProps> = ({ entries, onClose }) => {
  const totalMatches = entries.reduce((sum, e) => sum + e.wins, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050912]/90 p-2.5 backdrop-blur-md sm:p-5"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex h-full max-h-[800px] w-full max-w-[1040px] flex-col overflow-hidden rounded-2xl border border-[#f4c553]/60 bg-[#0b1121]/98 shadow-[0_24px_80px_rgba(0,0,0,0.92)]">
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
                DESEMPENHO SALVO AUTOMATICAMENTE
              </div>
              <h2 className="font-display flex items-center gap-2 text-lg font-black tracking-[0.14em] text-[#ffe7a3] sm:text-2xl">
                <Medal className="h-5 w-5 text-[#f4c553]" />
                RANKING E CLASSIFICAÇÃO
              </h2>
            </div>
          </div>

          <div className="font-mono-num text-xs font-bold text-[#c7bca7]">
            {totalMatches} confronto{totalMatches === 1 ? '' : 's'} registrado
            {totalMatches === 1 ? '' : 's'}
          </div>
        </div>

        {/* Ranking Table */}
        <div className="flex-1 overflow-auto p-4 sm:p-6">
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#080d18]">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-[#10182b] text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#f4c553]">
                  <th className="px-3 py-3 text-center">#</th>
                  <th className="px-3 py-3">Lutador</th>
                  <th className="px-3 py-3 text-right">Vitórias</th>
                  <th className="px-3 py-3 text-right">Derrotas</th>
                  <th className="px-3 py-3 text-right">Campeonatos</th>
                  <th className="px-3 py-3 text-right">Pontuação Total</th>
                  <th className="px-3 py-3 text-right">Melhor Colocação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {entries.map((entry, idx) => {
                  const pos = idx + 1;
                  const isTop = pos === 1 && entry.totalScore > 0;
                  return (
                    <tr
                      key={entry.fighterId}
                      className={`transition hover:bg-white/[0.03] ${
                        isTop ? 'bg-[#f4c553]/[0.07]' : ''
                      }`}
                    >
                      <td className="px-3 py-2.5 text-center">
                        <span
                          className={`font-mono-num inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-black ${
                            pos === 1 && entry.totalScore > 0
                              ? 'bg-[#f4c553] text-[#140e1a]'
                              : pos === 2 && entry.totalScore > 0
                                ? 'bg-[#cbd5e1] text-[#0f172a]'
                                : pos === 3 && entry.totalScore > 0
                                  ? 'bg-[#d97706] text-[#140e1a]'
                                  : 'text-[#a5b0c2]'
                          }`}
                        >
                          {pos}
                        </span>
                      </td>

                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <FighterPortrait
                            fighterId={entry.fighterId}
                            className="h-10 w-8 shrink-0 rounded bg-[#10182b] p-0.5"
                          />
                          <div>
                            <div className="font-display flex items-center gap-1.5 text-xs font-extrabold tracking-wider text-[#ffe9ad]">
                              {entry.name}
                              {entry.championships > 0 && (
                                <Crown className="h-3.5 w-3.5 text-[#f4c553]" />
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="font-mono-num px-3 py-2.5 text-right font-bold text-[#7ff5c8]">
                        {entry.wins}
                      </td>
                      <td className="font-mono-num px-3 py-2.5 text-right font-bold text-[#ff8f9b]">
                        {entry.losses}
                      </td>
                      <td className="font-mono-num px-3 py-2.5 text-right font-black text-[#ffe68a]">
                        <span className="inline-flex items-center gap-1">
                          {entry.championships > 0 && <Trophy className="h-3 w-3 text-[#f4c553]" />}
                          {entry.championships}
                        </span>
                      </td>
                      <td className="font-mono-num px-3 py-2.5 text-right font-black text-white">
                        {entry.totalScore.toLocaleString('pt-BR')}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-[#e5d8c2]">
                        {entry.bestPlacementLabel}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
