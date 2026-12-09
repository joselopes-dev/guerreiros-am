import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ClipboardPaste,
  Copy,
  Globe,
  Info,
  Loader2,
  PlusCircle,
  Radio,
  RefreshCw,
  Share2,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { OnlineClientState, OnlineQuality } from '../game/onlineClient';
import { normalizeRoomCode } from '../game/onlineTypes';

interface OnlineLobbyScreenProps {
  onlineState: OnlineClientState;
  initialInviteCode?: string;
  onRefreshStatus: () => void;
  onCreateRoom: (playerName: string) => Promise<void>;
  onJoinRoom: (roomCode: string, playerName: string) => Promise<void>;
  onLeaveRoom: () => void;
  onBackToMenu: () => void;
}

export function formatTransportLabel(mode: OnlineClientState['transportMode']): string {
  switch (mode) {
    case 'webrtc_p2p':
      return 'P2P Direto (WebRTC)';
    case 'webrtc_turn':
      return 'WebRTC via TURN';
    case 'ws_relay':
      return 'Relay Servidor (WS)';
    default:
      return 'Negociando P2P...';
  }
}

export function formatQualityLabel(quality: OnlineQuality): string {
  switch (quality) {
    case 'excelente':
      return 'EXCELENTE';
    case 'boa':
      return 'BOA';
    case 'instavel':
      return 'INSTÁVEL';
    default:
      return 'DESCONECTADO';
  }
}

export function formatConnectionBadge(status: OnlineClientState['connectionStatus']): {
  label: string;
  tone: string;
} {
  switch (status) {
    case 'connected':
      return { label: 'CONECTADO', tone: 'border-[#36d69d]/60 bg-[#0d2d25] text-[#7ff5c8]' };
    case 'waiting_opponent':
      return { label: 'AGUARDANDO ADVERSÁRIO', tone: 'border-[#f4c553]/65 bg-[#2a200b] text-[#ffe599]' };
    case 'connecting':
      return { label: 'CONECTANDO', tone: 'border-[#48b8ff]/60 bg-[#0d2236] text-[#8fe2ff]' };
    case 'unstable':
      return { label: 'CONEXÃO INSTÁVEL', tone: 'border-[#ff9b42]/70 bg-[#2d1a0a] text-[#ffc480]' };
    case 'reconnecting':
      return { label: 'RECONECTANDO', tone: 'border-[#f4c553]/70 bg-[#2b1e0a] text-[#ffe599]' };
    case 'opponent_disconnected':
      return { label: 'ADVERSÁRIO DESCONECTADO', tone: 'border-[#ff5468]/70 bg-[#2f1018] text-[#ff9aa6]' };
    case 'disconnected':
      return { label: 'DESCONECTADO', tone: 'border-[#ff5468]/60 bg-[#2b1016] text-[#ff9aa6]' };
    default:
      return { label: 'PRONTO PARA CONECTAR', tone: 'border-white/20 bg-white/5 text-[#d7cbb8]' };
  }
}

export const OnlineLobbyScreen: React.FC<OnlineLobbyScreenProps> = ({
  onlineState,
  initialInviteCode = '',
  onRefreshStatus,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onBackToMenu,
}) => {
  const [playerName, setPlayerName] = useState('Guerreiro');
  const [joinCode, setJoinCode] = useState(initialInviteCode);
  const [busy, setBusy] = useState(false);
  const [copiedFlag, setCopiedFlag] = useState<'code' | 'invite' | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (initialInviteCode) {
      setJoinCode(normalizeRoomCode(initialInviteCode));
    }
  }, [initialInviteCode]);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const room = onlineState.room;
  const connBadge = formatConnectionBadge(onlineState.connectionStatus);
  const remainingSec = room ? Math.max(0, Math.floor((room.expiresAt - nowMs) / 1000)) : 0;
  const remainingMin = Math.floor(remainingSec / 60);
  const remainingRemSec = remainingSec % 60;

  const handleCreate = async () => {
    setBusy(true);
    try {
      await onCreateRoom(playerName);
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    try {
      await onJoinRoom(joinCode, playerName);
    } finally {
      setBusy(false);
    }
  };

  const handlePasteCode = async () => {
    try {
      const txt = await navigator.clipboard.readText();
      if (txt) {
        const match = txt.toUpperCase().match(/AM-[A-Z0-9]{4}/);
        setJoinCode(normalizeRoomCode(match ? match[0] : txt));
      }
    } catch {
      // Clipboard API permission unavailable — user can paste directly into input
    }
  };

  const handleCopyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.roomCode);
      setCopiedFlag('code');
      window.setTimeout(() => setCopiedFlag(null), 2200);
    } catch {
      // ignore
    }
  };

  const handleShareInvite = async () => {
    if (!room) return;
    const url = new URL(window.location.href);
    url.searchParams.set('sala', room.roomCode);
    const shareText = `Venha jogar 1 contra 1 em Chefões do Amazonas! Código da sala: ${room.roomCode}`;

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Chefões do Amazonas — Duelo Online 1v1',
          text: shareText,
          url: url.toString(),
        });
        setCopiedFlag('invite');
        window.setTimeout(() => setCopiedFlag(null), 2200);
        return;
      } catch {
        // User cancelled or share unsupported, fall back to clipboard copy
      }
    }

    try {
      await navigator.clipboard.writeText(`${shareText}\n${url.toString()}`);
      setCopiedFlag('invite');
      window.setTimeout(() => setCopiedFlag(null), 2500);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#060a14]/92 p-3 backdrop-blur-md sm:p-5"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex max-h-full w-full max-w-[920px] flex-col overflow-y-auto rounded-2xl border border-[#f4c553]/60 bg-[#0b1121]/98 p-4 shadow-[0_24px_80px_rgba(0,0,0,0.92)] sm:p-6">
        <div className="amazon-border-pattern mb-4 h-1 w-full shrink-0 rounded-full" />

        {/* Header + Server & Connection Status */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
          <div>
            <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#36d69d]">
              <Globe className="h-3.5 w-3.5" />
              <span>MULTIPLAYER ONLINE · 1 CONTRA 1 PELA INTERNET</span>
            </div>
            <h2 className="font-display mt-0.5 text-xl font-black tracking-[0.12em] text-[#ffe7a3] sm:text-2xl">
              ARENA ONLINE DO AMAZONAS
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Server Status */}
            <div
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider ${
                onlineState.serverOnline
                  ? 'border-[#36d69d]/50 bg-[#0d2820] text-[#8ef5cf]'
                  : 'border-[#ff5468]/50 bg-[#2c1118] text-[#ff9aa6]'
              }`}
            >
              {onlineState.serverOnline ? (
                <Wifi className="h-3.5 w-3.5" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
              <span>{onlineState.serverOnline ? 'Servidor Online' : 'Servidor Offline'}</span>
              <button
                type="button"
                onClick={onRefreshStatus}
                title="Atualizar status do servidor"
                className="ml-1 rounded p-0.5 hover:bg-white/10"
              >
                <RefreshCw className="h-3 w-3" />
              </button>
            </div>

            {/* Connection Indicator */}
            <div
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider ${connBadge.tone}`}
            >
              <Radio className="h-3 w-3" />
              <span>{connBadge.label}</span>
              {onlineState.pingMs !== null && (
                <span className="font-mono-num text-white/85">· {onlineState.pingMs}ms</span>
              )}
            </div>
          </div>
        </div>

        {/* Error / Room Closed Feedback */}
        {(onlineState.errorMessage || onlineState.lastClosedReason) && (
          <div className="mt-3 rounded-xl border border-[#ff5468]/60 bg-[#2a1019]/90 px-3.5 py-2.5 text-xs font-bold text-[#ffb0ba]">
            {onlineState.errorMessage || onlineState.lastClosedReason}
          </div>
        )}

        {/* Waiting Room View (P1 created room & awaits P2) */}
        {room && room.phase === 'waiting' ? (
          <div className="mt-4 flex flex-col items-center rounded-2xl border border-[#f4c553]/55 bg-gradient-to-b from-[#131d36] to-[#0c1222] p-5 text-center">
            <div className="inline-flex items-center gap-2 rounded-lg border border-[#f4c553]/50 bg-[#f4c553]/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#ffe599]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>AGUARDANDO ADVERSÁRIO</span>
            </div>

            <p className="mt-2.5 text-xs text-[#dfd2be]">
              Envie este código exclusivo para seu amigo em outro celular ou computador:
            </p>

            <div className="mt-3 rounded-xl border-2 border-[#f4c553] bg-[#070c18] px-8 py-3 font-mono-num text-3xl font-black tracking-[0.22em] text-[#ffe99e] shadow-[0_0_28px_rgba(244,197,83,0.28)] sm:text-4xl">
              {room.roomCode}
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-center gap-3 text-[11px] font-semibold text-[#9ffae0]">
              <span>Jogador 1: {room.p1?.name}</span>
              <span className="text-white/30">·</span>
              <span className="font-mono-num text-[#ffe399]">
                Validade: {String(remainingMin).padStart(2, '0')}:
                {String(remainingRemSec).padStart(2, '0')}
              </span>
              <span className="text-white/30">·</span>
              <span>Máx. 2 jogadores</span>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-2 rounded-lg border border-[#36d69d]/60 bg-[#0e2d24] px-4 py-2.5 text-xs font-black uppercase tracking-wider text-[#9ffae0] transition hover:border-[#36d69d] hover:bg-[#133b30]"
              >
                {copiedFlag === 'code' ? (
                  <>
                    <Check className="h-4 w-4 text-[#36d69d]" />
                    CÓDIGO COPIADO!
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    COPIAR CÓDIGO
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleShareInvite}
                className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#d95b4c] via-[#eb9b38] to-[#f4c553] px-4 py-2.5 text-xs font-black uppercase tracking-wider text-[#140e1a] shadow-lg transition hover:brightness-110"
              >
                {copiedFlag === 'invite' ? (
                  <>
                    <Check className="h-4 w-4" />
                    CONVITE PRONTO!
                  </>
                ) : (
                  <>
                    <Share2 className="h-4 w-4" />
                    COMPARTILHAR CONVITE
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={onLeaveRoom}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/5 px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#f0e3cc] transition hover:border-[#ff7684]/60 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Cancelar Sala
            </button>
          </div>
        ) : (
          <>
            {/* Player Nickname Input */}
            <div className="mt-4 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
              <label
                htmlFor="online-player-name"
                className="text-xs font-extrabold uppercase tracking-wider text-[#ffe599]"
              >
                Seu Nome na Arena:
              </label>
              <input
                id="online-player-name"
                type="text"
                maxLength={18}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Ex.: Guerreiro"
                className="w-full rounded-lg border border-[#f4c553]/45 bg-[#080d1a] px-3.5 py-2 text-sm font-bold text-[#fff2cf] outline-none transition focus:border-[#36d69d] sm:w-72"
              />
            </div>

            {/* Two Primary Online Alternatives */}
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Create Room Card */}
              <div className="flex flex-col justify-between rounded-xl border border-[#f4c553]/45 bg-gradient-to-b from-[#151e34] to-[#0e1424] p-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#ffe7a3]">
                    <PlusCircle className="h-4 w-4 text-[#f4c553]" />
                    <span>CRIAR SALA ONLINE</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#cfc3ae]">
                    Gere um código exclusivo de 2 jogadores (ex.: <span className="font-mono-num text-[#ffe599]">AM-8421</span>),
                    compartilhe com seu adversário e escolha a arena do duelo.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCreate}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#d95b4c] via-[#eb9b38] to-[#f4c553] px-4 py-2.5 text-xs font-black uppercase tracking-[0.14em] text-[#140e1a] shadow-[0_6px_22px_rgba(244,197,83,0.35)] transition hover:brightness-110 disabled:opacity-55"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlusCircle className="h-4 w-4" />}
                  CRIAR SALA ONLINE
                </button>
              </div>

              {/* Join Room Card */}
              <form
                onSubmit={handleJoin}
                className="flex flex-col justify-between rounded-xl border border-[#36d69d]/45 bg-gradient-to-b from-[#102523] to-[#0c1619] p-4"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#9ffae0]">
                    <ShieldCheck className="h-4 w-4 text-[#36d69d]" />
                    <span>ENTRAR EM UMA SALA</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#cfc3ae]">
                    Digite ou cole o código recebido do Jogador 1 para entrar diretamente na seleção de lutadores.
                  </p>

                  <div className="mt-3 flex items-center gap-2">
                    <input
                      type="text"
                      value={joinCode}
                      onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
                      placeholder="AM-8421"
                      maxLength={10}
                      aria-label="Código da sala"
                      className="min-w-0 flex-1 rounded-lg border border-[#36d69d]/50 bg-[#070d14] px-3 py-2 font-mono-num text-base font-black uppercase tracking-[0.18em] text-[#ffe99e] outline-none focus:border-[#f4c553]"
                    />
                    <button
                      type="button"
                      onClick={handlePasteCode}
                      title="Colar código da área de transferência"
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/20 bg-white/5 px-2.5 py-2 text-[11px] font-bold uppercase text-[#e6d9c3] transition hover:border-[#36d69d]/60 hover:bg-white/10"
                    >
                      <ClipboardPaste className="h-3.5 w-3.5" />
                      Colar
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy || joinCode.trim().length < 4}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg border-2 border-[#36d69d] bg-[#134538] px-4 py-2 text-xs font-black uppercase tracking-[0.14em] text-[#a7ffdf] transition hover:brightness-110 disabled:opacity-50"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  ENTRAR EM UMA SALA
                </button>
              </form>
            </div>

            {/* How Online Works + Network Architecture Note */}
            <div className="mt-4 rounded-xl border border-white/10 bg-[#070c17]/85 p-3.5 text-left">
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#f4c553]">
                <Info className="h-3.5 w-3.5" />
                <span>Como funciona o Modo Online</span>
              </div>
              <ul className="mt-1.5 grid grid-cols-1 gap-1 text-[11px] text-[#cfc3ae] sm:grid-cols-2 sm:gap-x-4">
                <li>1. Um jogador cria a sala e compartilha o código exclusivo (máximo 2 pessoas).</li>
                <li>2. O segundo jogador entra pelo código e ambos escolhem seus lutadores ao vivo.</li>
                <li>3. Cada dispositivo controla apenas o seu próprio lutador em Melhor de 3 Rounds.</li>
                <li>
                  4. Conexão em tempo real via WebRTC P2P com fallback automático para Relay no servidor ({onlineState.turnConfigured ? 'TURN ativo' : 'STUN + Relay WS ativo'}).
                </li>
              </ul>
            </div>
          </>
        )}

        {/* Footer */}
        <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
          <div className="text-[10px] font-semibold text-[#b8ac98]">
            Transporte: <span className="text-[#ffe399]">{formatTransportLabel(onlineState.transportMode)}</span>
          </div>
          <button
            type="button"
            onClick={onBackToMenu}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/5 px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#f0e3cc] transition hover:border-[#f4c553]/60 hover:bg-white/10"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            VOLTAR AO MENU
          </button>
        </div>
      </div>
    </div>
  );
};
