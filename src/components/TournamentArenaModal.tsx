import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Dice5, Lock, MapPin, Play, Swords } from 'lucide-react';
import { ARENA_LIST, ArenaId, DEFAULT_ARENA_ID, getArenaConfig } from '../game/arenas';
import { gameAudio } from '../game/audio';
import { FighterId, getFighterConfig } from '../game/fighters';
import { getRandomArenaId } from '../game/tournament';
import { FighterPortrait } from './FighterPortrait';

interface TournamentArenaModalProps {
  stageLabel: string;
  playerFighterId: FighterId;
  opponentFighterId: FighterId;
  onConfirmArena: (arenaId: ArenaId) => void;
  onCancel: () => void;
}

export const TournamentArenaModal: React.FC<TournamentArenaModalProps> = ({
  stageLabel,
  playerFighterId,
  opponentFighterId,
  onConfirmArena,
  onCancel,
}) => {
  const [selectionMode, setSelectionMode] = useState<'manual' | 'random'>('manual');
  const [selectedArenaId, setSelectedArenaId] = useState<ArenaId>(DEFAULT_ARENA_ID);
  const [isRolling, setIsRolling] = useState(false);

  const playerFighter = getFighterConfig(playerFighterId);
  const opponentFighter = getFighterConfig(opponentFighterId);
  const activeArena = getArenaConfig(selectedArenaId);

  useEffect(() => {
    if (!isRolling) return;
    let step = 0;
    const interval = window.setInterval(() => {
      step++;
      const pick = ARENA_LIST[step % ARENA_LIST.length].id;
      setSelectedArenaId(pick);
      gameAudio.init();
      gameAudio.tone(420 + step * 35, 0.045, 'triangle', 0.025, 40);
      if (step >= 10) {
        window.clearInterval(interval);
        const finalPick = getRandomArenaId();
        setSelectedArenaId(finalPick);
        setIsRolling(false);
        gameAudio.tone(660, 0.14, 'triangle', 0.05, 160);
      }
    }, 65);
    return () => window.clearInterval(interval);
  }, [isRolling]);

  const handleSelectManual = () => {
    setIsRolling(false);
    setSelectionMode('manual');
  };

  const handleTriggerRandom = () => {
    setSelectionMode('random');
    setIsRolling(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050912]/90 p-3 backdrop-blur-md sm:p-5"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex max-h-full w-full max-w-[980px] flex-col overflow-y-auto rounded-2xl border border-[#f4c553]/60 bg-[#0b1121]/98 p-4 shadow-[0_24px_80px_rgba(0,0,0,0.92)] sm:p-6">
        <div className="amazon-border-pattern mb-4 h-1 w-full shrink-0 rounded-full" />

        {/* Matchup Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 rounded-xl border border-[#36d69d]/35 bg-[#0e1f22] px-2.5 py-1.5">
              <FighterPortrait fighterId={playerFighter.id} className="h-12 w-10" />
              <div className="text-left">
                <div className="text-[9px] font-bold uppercase tracking-widest text-[#36d69d]">
                  SEU LUTADOR
                </div>
                <div className="font-display text-xs font-extrabold text-[#ffe9ad] sm:text-sm">
                  {playerFighter.shortName}
                </div>
              </div>
            </div>

            <div className="flex flex-col items-center px-1">
              <Swords className="h-4 w-4 text-[#f4c553]" />
              <span className="font-display text-xs font-black text-[#f4c553]">VS</span>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-[#ff6b7a]/35 bg-[#24111b] px-2.5 py-1.5">
              <div className="text-right">
                <div className="text-[9px] font-bold uppercase tracking-widest text-[#ff8a97]">
                  ADVERSÁRIO
                </div>
                <div className="font-display text-xs font-extrabold text-[#ffe9ad] sm:text-sm">
                  {opponentFighter.shortName}
                </div>
              </div>
              <FighterPortrait fighterId={opponentFighter.id} className="h-12 w-10" flipX />
            </div>
          </div>

          <div className="text-left sm:text-right">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#36d69d]">
              {stageLabel} · MELHOR DE 3 ROUNDS
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-[#e5d8c2] sm:justify-end">
              <Lock className="h-3.5 w-3.5 text-[#f4c553]" />
              <span>Cenário fixo durante todos os 3 rounds desta luta</span>
            </div>
          </div>
        </div>

        {/* Two Required Choice Modes: ESCOLHER CENÁRIO vs CENÁRIO ALEATÓRIO */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={handleSelectManual}
            className={`flex items-center justify-center gap-2.5 rounded-xl border-2 px-4 py-3 text-xs font-black uppercase tracking-[0.14em] transition ${
              selectionMode === 'manual'
                ? 'border-[#f4c553] bg-[#f4c553]/18 text-[#ffe9ad] shadow-[0_0_20px_rgba(244,197,83,0.25)]'
                : 'border-white/15 bg-white/5 text-[#d7cbb8] hover:border-[#f4c553]/50'
            }`}
          >
            <MapPin className="h-4 w-4 shrink-0 text-[#f4c553]" />
            <span>ESCOLHER CENÁRIO</span>
          </button>

          <button
            type="button"
            onClick={handleTriggerRandom}
            className={`flex items-center justify-center gap-2.5 rounded-xl border-2 px-4 py-3 text-xs font-black uppercase tracking-[0.14em] transition ${
              selectionMode === 'random'
                ? 'border-[#36d69d] bg-[#36d69d]/18 text-[#9ffae0] shadow-[0_0_20px_rgba(54,214,157,0.28)]'
                : 'border-white/15 bg-white/5 text-[#d7cbb8] hover:border-[#36d69d]/60'
            }`}
          >
            <Dice5 className={`h-4 w-4 shrink-0 text-[#36d69d] ${isRolling ? 'animate-spin' : ''}`} />
            <span>{isRolling ? 'SORTEANDO CENÁRIO...' : 'CENÁRIO ALEATÓRIO'}</span>
          </button>
        </div>

        {/* Arena Grid (manual pick or random reveal highlight) */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {ARENA_LIST.map((arena) => {
            const isSelected = arena.id === selectedArenaId;
            return (
              <button
                key={arena.id}
                type="button"
                disabled={isRolling}
                onClick={() => {
                  setSelectionMode('manual');
                  setSelectedArenaId(arena.id);
                  gameAudio.init();
                  gameAudio.tone(520, 0.05, 'triangle', 0.03, 70);
                }}
                className={`group relative flex flex-col overflow-hidden rounded-xl border-2 text-left transition-all ${
                  isSelected
                    ? 'scale-[1.01] border-[#f4c553] bg-[#18233e] shadow-[0_0_22px_rgba(244,197,83,0.38)]'
                    : 'border-white/12 bg-[#101729] opacity-80 hover:border-[#f4c553]/50 hover:opacity-100'
                }`}
              >
                <div className="relative aspect-video w-full overflow-hidden bg-[#070b14]">
                  <img
                    src={arena.imageSrc}
                    alt={arena.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b1121]/85 via-transparent to-black/20" />
                  {isSelected && (
                    <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 rounded bg-[#36d69d] px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#071a14]">
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                      {selectionMode === 'random' ? 'SORTEADO' : 'ATIVO'}
                    </span>
                  )}
                </div>
                <div className="p-2.5">
                  <div className="font-display text-[11px] font-extrabold leading-tight tracking-wider text-[#ffe9ad]">
                    {arena.name}
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#bfb5a4]">{arena.location}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/20 bg-white/5 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#f0e3cc] transition hover:border-[#f4c553]/60 hover:bg-white/10"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar à Chave
          </button>

          <div className="flex flex-wrap items-center gap-3">
            <div className="hidden text-right sm:block">
              <div className="text-[9px] font-bold uppercase tracking-widest text-[#8ef5cf]">
                ARENA CONFIRMADA
              </div>
              <div className="font-display text-xs font-extrabold text-[#ffe7a3]">
                {activeArena.name}
              </div>
            </div>

            <button
              type="button"
              disabled={isRolling}
              onClick={() => onConfirmArena(selectedArenaId)}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#d95b4c] via-[#eb9b38] to-[#f4c553] px-6 py-2.5 text-xs font-black uppercase tracking-[0.14em] text-[#140e1a] shadow-[0_8px_28px_rgba(244,197,83,0.42)] transition hover:brightness-110 disabled:opacity-60"
            >
              <Play className="h-4 w-4 fill-current" />
              Iniciar Luta (Melhor de 3)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
