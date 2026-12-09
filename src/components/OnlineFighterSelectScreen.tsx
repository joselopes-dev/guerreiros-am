import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Dice5,
  Lock,
  MapPin,
  Radio,
  Shield,
  Swords,
  Zap,
} from 'lucide-react';
import { ARENA_LIST, ArenaId } from '../game/arenas';
import { FIGHTER_LIST, FighterId, getFighterConfig } from '../game/fighters';
import type { OnlineClientState } from '../game/onlineClient';
import { formatConnectionBadge, formatTransportLabel } from './OnlineLobbyScreen';
import { FighterPortrait } from './FighterPortrait';

interface OnlineFighterSelectScreenProps {
  onlineState: OnlineClientState;
  onSelectFighter: (fighterId: FighterId) => void;
  onSetReady: (ready: boolean) => void;
  onSelectArena: (arenaId: ArenaId) => void;
  onLeaveRoom: () => void;
}

export const OnlineFighterSelectScreen: React.FC<OnlineFighterSelectScreenProps> = ({
  onlineState,
  onSelectFighter,
  onSetReady,
  onSelectArena,
  onLeaveRoom,
}) => {
  const [randomizing, setRandomizing] = useState(false);

  const room = onlineState.room;
  if (!room || !room.p1 || !room.p2 || !onlineState.slot) return null;

  const isHost = onlineState.slot === 'p1';
  const myPlayer = onlineState.slot === 'p1' ? room.p1 : room.p2;
  const oppPlayer = onlineState.slot === 'p1' ? room.p2 : room.p1;
  const p1Fighter = getFighterConfig(room.p1.fighterId);
  const p2Fighter = getFighterConfig(room.p2.fighterId);
  const connBadge = formatConnectionBadge(onlineState.connectionStatus);

  const handleRandomArena = () => {
    if (!isHost || randomizing) return;
    setRandomizing(true);
    const pick = ARENA_LIST[Math.floor(Math.random() * ARENA_LIST.length)].id;
    onSelectArena(pick);
    window.setTimeout(() => setRandomizing(false), 320);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#050912]/94 p-2.5 backdrop-blur-md sm:p-4"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex max-h-full w-full max-w-[1100px] flex-col overflow-y-auto rounded-2xl border border-[#f4c553]/60 bg-[#0b1121]/98 p-3.5 shadow-[0_24px_80px_rgba(0,0,0,0.92)] sm:p-5">
        <div className="amazon-border-pattern mb-3 h-1 w-full shrink-0 rounded-full" />

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#36d69d]">
              SALA {room.roomCode} · DUELO 1 CONTRA 1 · MELHOR DE 3 ROUNDS
            </div>
            <h2 className="font-display text-lg font-black tracking-[0.12em] text-[#ffe7a3] sm:text-2xl">
              ESCOLHA SEU LUTADOR
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] font-bold text-[#e5d8c2]">
              {formatTransportLabel(onlineState.transportMode)}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[10px] font-extrabold uppercase ${connBadge.tone}`}
            >
              <Radio className="h-3 w-3" />
              {connBadge.label}
              {onlineState.pingMs !== null && ` · ${onlineState.pingMs}ms`}
            </span>
          </div>
        </div>

        {onlineState.errorMessage && (
          <div className="mt-2.5 rounded-lg border border-[#ff5468]/60 bg-[#2a1019] px-3 py-2 text-xs font-bold text-[#ffb0ba]">
            {onlineState.errorMessage}
          </div>
        )}

        {/* Live Synced VS Banner */}
        <div className="mt-3 grid grid-cols-1 items-center gap-2.5 rounded-xl border border-white/12 bg-[#080d19]/90 p-3 sm:grid-cols-[1fr_auto_1fr]">
          {/* P1 Card */}
          <div
            className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${
              room.p1.ready
                ? 'border-[#36d69d] bg-[#0f2b23]'
                : 'border-white/15 bg-[#101729]'
            }`}
          >
            <FighterPortrait fighterId={p1Fighter.id} className="h-14 w-12 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#7ff5c8]">
                  JOGADOR 1 {onlineState.slot === 'p1' ? '(VOCÊ)' : ''}
                </span>
                {room.p1.ready && (
                  <span className="inline-flex items-center gap-0.5 rounded bg-[#36d69d] px-1.5 py-0.5 text-[9px] font-black text-[#061812]">
                    <Check className="h-2.5 w-2.5 stroke-[3]" /> PRONTO
                  </span>
                )}
              </div>
              <div className="truncate text-xs font-bold text-white">{room.p1.name}</div>
              <div className="font-display truncate text-xs font-black text-[#ffe7a3]">
                {p1Fighter.name}
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center px-2">
            <Swords className="h-5 w-5 text-[#f4c553]" />
            <span className="font-display text-xs font-black text-[#f4c553]">VS</span>
          </div>

          {/* P2 Card */}
          <div
            className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${
              room.p2.ready
                ? 'border-[#36d69d] bg-[#0f2b23]'
                : 'border-white/15 bg-[#101729]'
            }`}
          >
            <div className="min-w-0 flex-1 text-right">
              <div className="flex items-center justify-end gap-1.5">
                {room.p2.ready && (
                  <span className="inline-flex items-center gap-0.5 rounded bg-[#36d69d] px-1.5 py-0.5 text-[9px] font-black text-[#061812]">
                    <Check className="h-2.5 w-2.5 stroke-[3]" /> PRONTO
                  </span>
                )}
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#ff9aa6]">
                  JOGADOR 2 {onlineState.slot === 'p2' ? '(VOCÊ)' : ''}
                </span>
              </div>
              <div className="truncate text-xs font-bold text-white">{room.p2.name}</div>
              <div className="font-display truncate text-xs font-black text-[#ffe7a3]">
                {p2Fighter.name}
              </div>
            </div>
            <FighterPortrait fighterId={p2Fighter.id} className="h-14 w-12 shrink-0" flipX />
          </div>
        </div>

        {/* 11 Playable Fighters Grid */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6">
          {FIGHTER_LIST.map((f) => {
            const isMine = myPlayer.fighterId === f.id;
            const isOpp = oppPlayer.fighterId === f.id;
            return (
              <button
                key={f.id}
                type="button"
                disabled={myPlayer.ready}
                onClick={() => onSelectFighter(f.id)}
                className={`relative flex flex-col items-center rounded-xl border-2 p-2 text-center transition ${
                  isMine
                    ? 'border-[#f4c553] bg-[#1a2542] shadow-[0_0_20px_rgba(244,197,83,0.35)]'
                    : isOpp
                      ? 'border-[#ff6b7a]/70 bg-[#231420]'
                      : 'border-white/12 bg-[#101729] hover:border-[#f4c553]/50'
                } disabled:cursor-not-allowed`}
              >
                {isMine && (
                  <span className="absolute top-1 left-1 rounded bg-[#f4c553] px-1 py-0.2 text-[8px] font-black text-[#140e1a]">
                    VOCÊ
                  </span>
                )}
                {isOpp && (
                  <span className="absolute top-1 right-1 rounded bg-[#ff5468] px-1 py-0.2 text-[8px] font-black text-white">
                    RIVAL
                  </span>
                )}
                <FighterPortrait fighterId={f.id} className="mt-1 h-16 w-14" />
                <div className="font-display mt-1 line-clamp-1 text-[10px] font-extrabold tracking-wide text-[#ffe9ad]">
                  {f.shortName}
                </div>
                <div className="mt-0.5 flex items-center gap-2 font-mono-num text-[9px] text-[#c8bda9]">
                  <span className="inline-flex items-center gap-0.5">
                    <Swords className="h-2.5 w-2.5 text-[#ff8a70]" />
                    {f.stats.strength}
                  </span>
                  <span className="inline-flex items-center gap-0.5">
                    <Zap className="h-2.5 w-2.5 text-[#36d69d]" />
                    {f.stats.speed}
                  </span>
                  <span className="inline-flex items-center gap-0.5">
                    <Shield className="h-2.5 w-2.5 text-[#6ad1ff]" />
                    {f.stats.resistance}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Synchronized Arena Selection (Host Picks, Both See Live) */}
        <div className="mt-3 rounded-xl border border-white/12 bg-[#080e1b]/90 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#ffe599]">
              <MapPin className="h-3.5 w-3.5 text-[#f4c553]" />
              <span>
                {isHost
                  ? 'CENÁRIO DA PARTIDA (VOCÊ ESCOLHE)'
                  : 'CENÁRIO DA PARTIDA (ESCOLHIDO PELO JOGADOR 1)'}
              </span>
            </div>

            {isHost ? (
              <button
                type="button"
                onClick={handleRandomArena}
                className="inline-flex items-center gap-1 rounded-md border border-[#36d69d]/50 bg-[#0e2a23] px-2.5 py-1 text-[10px] font-black uppercase text-[#9ffae0] hover:border-[#36d69d]"
              >
                <Dice5 className={`h-3 w-3 ${randomizing ? 'animate-spin' : ''}`} />
                CENÁRIO ALEATÓRIO
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#bfb5a4]">
                <Lock className="h-3 w-3 text-[#f4c553]" />
                Sincronizado em tempo real
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ARENA_LIST.map((arena) => {
              const selected = room.arenaId === arena.id;
              return (
                <button
                  key={arena.id}
                  type="button"
                  disabled={!isHost}
                  onClick={() => onSelectArena(arena.id)}
                  className={`relative flex items-center gap-2 overflow-hidden rounded-lg border p-1.5 text-left transition ${
                    selected
                      ? 'border-[#f4c553] bg-[#1b2744] shadow-[0_0_14px_rgba(244,197,83,0.3)]'
                      : 'border-white/12 bg-[#0e1526] opacity-75 hover:opacity-100'
                  } disabled:cursor-default`}
                >
                  <img
                    src={arena.imageSrc}
                    alt={arena.name}
                    className="h-10 w-16 shrink-0 rounded object-cover"
                  />
                  <div className="min-w-0">
                    <div className="font-display line-clamp-2 text-[10px] font-extrabold leading-tight text-[#ffe9ad]">
                      {arena.name}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer Confirm / Ready Action */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/5 px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#f0e3cc] transition hover:border-[#ff7684]/60 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            SAIR DA SALA
          </button>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold text-[#d6c9b8]">
              {myPlayer.ready
                ? oppPlayer.ready
                  ? 'Iniciando duelo...'
                  : `Aguardando ${oppPlayer.name} confirmar...`
                : 'Escolha seu lutador e clique em CONFIRMAR'}
            </span>

            <button
              type="button"
              onClick={() => onSetReady(!myPlayer.ready)}
              className={`inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-xs font-black uppercase tracking-[0.14em] shadow-lg transition ${
                myPlayer.ready
                  ? 'border border-[#36d69d] bg-[#11372d] text-[#9ffae0] hover:bg-[#16493c]'
                  : 'bg-gradient-to-r from-[#d95b4c] via-[#eb9b38] to-[#f4c553] text-[#140e1a] hover:brightness-110'
              }`}
            >
              <Check className="h-4 w-4 stroke-[3]" />
              {myPlayer.ready ? 'PRONTO ✓ (ALTERAR)' : 'CONFIRMAR LUTADOR'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
