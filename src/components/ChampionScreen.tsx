import React, { useEffect, useMemo } from 'react';
import { Home, MapPin, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { getArenaConfig } from '../game/arenas';
import { gameAudio } from '../game/audio';
import { getFighterConfig } from '../game/fighters';
import { TournamentState } from '../game/tournament';
import { FighterPortrait } from './FighterPortrait';

interface ChampionScreenProps {
  tournament: TournamentState;
  onPlayAgainSameRoster: () => void;
  onNewTournament: () => void;
  onBackToMenu: () => void;
}

const CONFETTI_COLORS = ['#f4c553', '#36d69d', '#ff6b7a', '#38bdf8', '#fde047', '#fb923c'];

export const ChampionScreen: React.FC<ChampionScreenProps> = ({
  tournament,
  onPlayAgainSameRoster,
  onNewTournament,
  onBackToMenu,
}) => {
  const championId = tournament.championId ?? tournament.playerFighterId;
  const runnerUpId = tournament.runnerUpId;
  const champion = getFighterConfig(championId);
  const runnerUp = runnerUpId ? getFighterConfig(runnerUpId) : null;
  const grandFinal = tournament.matches[tournament.grandFinalMatchId];
  const gfArenaName = grandFinal?.arenaId
    ? getArenaConfig(grandFinal.arenaId).name
    : getArenaConfig('teatro_amazonas').name;
  const isPlayerChampion = championId === tournament.playerFighterId;

  useEffect(() => {
    gameAudio.init();
    gameAudio.sfxChampionFanfare();
  }, []);

  const confettiPieces = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => ({
        id: i,
        left: `${(i * 29 + 7) % 100}%`,
        delay: `${((i * 17) % 24) / 10}s`,
        duration: `${3.1 + ((i * 13) % 19) / 10}s`,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        size: 6 + (i % 6),
      })),
    []
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#060a14]/94 p-3 backdrop-blur-md sm:p-6"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Celebratory Golden Confetti */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {confettiPieces.map((piece) => (
          <span
            key={piece.id}
            className="champion-confetti absolute -top-6 rounded-sm opacity-90"
            style={{
              left: piece.left,
              width: `${piece.size}px`,
              height: `${piece.size * 1.6}px`,
              backgroundColor: piece.color,
              animationDelay: piece.delay,
              animationDuration: piece.duration,
            }}
          />
        ))}
      </div>

      {/* Golden Radial Spotlight */}
      <div
        className="pointer-events-none absolute inset-0 opacity-50"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(244,197,83,0.34), rgba(54,214,157,0.12) 42%, rgba(6,10,20,0.96) 76%)',
        }}
      />

      <div className="relative z-10 flex max-h-full w-full max-w-[780px] flex-col items-center overflow-y-auto rounded-2xl border-2 border-[#f4c553]/80 bg-[#0c1324]/95 px-5 py-6 text-center shadow-[0_24px_90px_rgba(244,197,83,0.28)] sm:px-9 sm:py-7">
        <div className="amazon-border-pattern mb-4 h-1 w-full rounded-full" />

        {/* Animated Golden Trophy */}
        <div className="champion-trophy-float relative mb-2 flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#f4c553] bg-gradient-to-b from-[#f4c553]/35 to-[#8f5e14]/25 shadow-[0_0_40px_rgba(244,197,83,0.55)]">
          <Trophy className="h-9 w-9 text-[#ffe68a] drop-shadow-[0_0_12px_rgba(244,197,83,0.9)]" />
          <Sparkles className="absolute -top-1.5 -right-1.5 h-5 w-5 text-[#fff2b2]" />
        </div>

        <div className="text-[11px] font-extrabold uppercase tracking-[0.28em] text-[#36d69d]">
          {isPlayerChampion ? 'CONQUISTA HISTÓRICA DA AMAZÔNIA' : 'CAMPEONATO ENCERRADO'}
        </div>

        <h2 className="font-display mt-1 text-2xl font-black tracking-[0.16em] text-[#ffe799] drop-shadow-[0_2px_20px_rgba(244,197,83,0.6)] sm:text-4xl">
          TEMOS UM CAMPEÃO!
        </h2>

        {/* Winner Full-Body Showcase */}
        <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-8">
          <div
            className="relative flex h-56 w-48 shrink-0 items-end justify-center overflow-hidden rounded-2xl border-2 border-[#f4c553]/65 p-3 shadow-[0_0_38px_rgba(244,197,83,0.26)] sm:h-64 sm:w-56"
            style={{
              background: `radial-gradient(circle at 50% 55%, ${champion.accentColor}40, #090e1c 78%)`,
            }}
          >
            <FighterPortrait fighterId={champion.id} className="h-full w-full" />
          </div>

          <div className="flex flex-col items-center text-center sm:items-start sm:text-left">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#f4c553]">
              GRANDE CAMPEÃO DO TORNEIO
            </div>
            <h3 className="font-display mt-1 text-2xl font-black tracking-[0.1em] text-white sm:text-3xl">
              {champion.name}
            </h3>
            <p className="mt-1 text-xs font-medium text-[#d7ccb8]">{champion.title}</p>

            {/* Key Tournament Stats */}
            <div className="mt-4 grid w-full grid-cols-2 gap-2.5 text-left">
              <div className="rounded-xl border border-[#f4c553]/30 bg-[#121a30] px-3.5 py-2.5">
                <div className="text-[9px] font-bold uppercase tracking-widest text-[#b8ae9c]">
                  VITÓRIAS NO TORNEIO
                </div>
                <div className="font-mono-num mt-0.5 text-xl font-black text-[#ffe68f]">
                  {tournament.championWins}
                </div>
              </div>

              <div className="rounded-xl border border-[#36d69d]/30 bg-[#121a30] px-3.5 py-2.5">
                <div className="text-[9px] font-bold uppercase tracking-widest text-[#b8ae9c]">
                  GRANDE FINAL
                </div>
                <div className="font-mono-num mt-0.5 text-xl font-black text-[#7ff5c8]">
                  {grandFinal ? `${grandFinal.roundsA} × ${grandFinal.roundsB}` : '2 × 0'}
                </div>
              </div>
            </div>

            {runnerUp && (
              <div className="mt-3 text-xs text-[#d8ccb8]">
                Vice-campeão:{' '}
                <span className="font-display font-extrabold text-[#ffe7a3]">{runnerUp.name}</span>
              </div>
            )}

            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#f4c553]">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span>Final disputada em {gfArenaName}</span>
            </div>
          </div>
        </div>

        {/* 3 Required Action Buttons */}
        <div className="mt-6 flex w-full flex-wrap items-center justify-center gap-2.5 border-t border-white/10 pt-5">
          <button
            type="button"
            onClick={onPlayAgainSameRoster}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#d95b4c] via-[#eb9b38] to-[#f4c553] px-5 py-3 text-xs font-black uppercase tracking-[0.14em] text-[#140e1a] shadow-[0_8px_28px_rgba(244,197,83,0.42)] transition hover:brightness-110"
          >
            <RotateCcw className="h-4 w-4 shrink-0" />
            JOGAR NOVAMENTE
          </button>

          <button
            type="button"
            onClick={onNewTournament}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-[#36d69d]/60 bg-[#0f2924]/85 px-5 py-3 text-xs font-black uppercase tracking-[0.14em] text-[#9ffae0] transition hover:border-[#36d69d] hover:bg-[#143730]"
          >
            <Trophy className="h-4 w-4 shrink-0" />
            NOVO CAMPEONATO
          </button>

          <button
            type="button"
            onClick={onBackToMenu}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-white/20 bg-white/5 px-5 py-3 text-xs font-bold uppercase tracking-[0.14em] text-[#f0e3cc] transition hover:border-[#f4c553]/60 hover:bg-white/10"
          >
            <Home className="h-4 w-4 shrink-0" />
            VOLTAR AO MENU
          </button>
        </div>
      </div>
    </div>
  );
};
