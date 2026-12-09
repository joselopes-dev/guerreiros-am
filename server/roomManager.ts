import crypto from 'node:crypto';
import type { ArenaId } from '../src/game/arenas.ts';
import type { FighterId } from '../src/game/fighters.ts';
import { isValidArenaId, isValidFighterId } from '../src/game/onlineCombatCatalog.ts';
import {
  normalizeRoomCode,
  ONLINE_PROTOCOL_LIMITS,
  sanitizePlayerName,
  type ClientToServerMessage,
  type OnlineInputPacket,
  type OnlineLobbyPlayerView,
  type OnlineRoomPhase,
  type OnlineRoomSnapshot,
  type OnlineSlot,
  type ServerToClientMessage,
} from '../src/game/onlineTypes.ts';
import { AuthoritativeOnlineMatch } from './onlineMatch.ts';

export interface SocketSink {
  send: (data: string) => void;
  close?: (code?: number, reason?: string) => void;
}

interface ParticipantRecord {
  slot: OnlineSlot;
  playerId: string;
  reconnectToken: string;
  name: string;
  fighterId: FighterId;
  ready: boolean;
  connected: boolean;
  sink: SocketSink | null;
  disconnectedAt: number | null;
}

interface RateBucket {
  tokens: number;
  lastRefill: number;
}

interface RoomRecord {
  roomCode: string;
  phase: OnlineRoomPhase;
  arenaId: ArenaId;
  arenaLocked: boolean;
  createdAt: number;
  expiresAt: number;
  p1: ParticipantRecord | null;
  p2: ParticipantRecord | null;
  match: AuthoritativeOnlineMatch | null;
  pauseReason: string | null;
  pausedBySlot: OnlineSlot | null;
  reconnectDeadlineAt: number | null;
  forfeitWinnerSlot: OnlineSlot | null;
  simTimer: ReturnType<typeof setInterval> | null;
  snapshotCounter: number;
}

interface ConnectionBinding {
  sink: SocketSink;
  roomCode: string | null;
  slot: OnlineSlot | null;
  playerId: string | null;
  inputBucket: RateBucket;
  controlBucket: RateBucket;
}

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export interface RoomManagerOptions {
  roomTtlMs?: number;
  disconnectGraceMs?: number;
  autoTick?: boolean;
}

export class OnlineRoomManager {
  private rooms: Map<string, RoomRecord> = new Map();
  private connections: Map<SocketSink, ConnectionBinding> = new Map();
  private readonly roomTtlMs: number;
  private readonly disconnectGraceMs: number;
  private readonly autoTick: boolean;
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: RoomManagerOptions = {}) {
    this.roomTtlMs =
      options.roomTtlMs ??
      Math.max(30_000, Number(process.env.ONLINE_ROOM_TTL_MS || 900_000));
    this.disconnectGraceMs =
      options.disconnectGraceMs ??
      Math.max(3_000, Number(process.env.ONLINE_DISCONNECT_GRACE_MS || 25_000));
    this.autoTick = options.autoTick ?? true;

    if (this.autoTick) {
      this.cleanupTimer = setInterval(() => {
        this.sweepExpiredRooms(Date.now());
      }, 2000);
      this.cleanupTimer.unref?.();
    }
  }

  public destroy(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    for (const room of this.rooms.values()) {
      if (room.simTimer) {
        clearInterval(room.simTimer);
        room.simTimer = null;
      }
    }
    this.rooms.clear();
    this.connections.clear();
  }

  public getStats(): {
    activeRooms: number;
    waitingRooms: number;
    activeMatches: number;
    connectedSockets: number;
  } {
    let waitingRooms = 0;
    let activeMatches = 0;
    for (const room of this.rooms.values()) {
      if (room.phase === 'waiting') waitingRooms++;
      if (room.phase === 'fighting' || room.phase === 'paused') activeMatches++;
    }
    return {
      activeRooms: this.rooms.size,
      waitingRooms,
      activeMatches,
      connectedSockets: this.connections.size,
    };
  }

  public registerSocket(sink: SocketSink): void {
    this.connections.set(sink, {
      sink,
      roomCode: null,
      slot: null,
      playerId: null,
      inputBucket: { tokens: 90, lastRefill: Date.now() },
      controlBucket: { tokens: 30, lastRefill: Date.now() },
    });
  }

  public unregisterSocket(sink: SocketSink, now = Date.now()): void {
    const binding = this.connections.get(sink);
    this.connections.delete(sink);
    if (!binding || !binding.roomCode || !binding.slot) return;

    const room = this.rooms.get(binding.roomCode);
    if (!room) return;
    const participant = binding.slot === 'p1' ? room.p1 : room.p2;
    if (!participant || participant.sink !== sink) return;

    participant.connected = false;
    participant.sink = null;
    participant.disconnectedAt = now;

    const otherSlot: OnlineSlot = binding.slot === 'p1' ? 'p2' : 'p1';
    const other = otherSlot === 'p1' ? room.p1 : room.p2;

    if (room.phase === 'waiting' && binding.slot === 'p1' && !other) {
      this.closeRoom(room.roomCode, 'O criador encerrou a sala.');
      return;
    }

    if (room.phase === 'fighting' && room.match) {
      room.phase = 'paused';
      room.match.paused = true;
      room.pauseReason = `${participant.name} perdeu a conexão. Aguardando reconexão...`;
      room.pausedBySlot = binding.slot;
      room.reconnectDeadlineAt = now + this.disconnectGraceMs;
      room.match.pauseReason = room.pauseReason;
      room.match.reconnectDeadlineAt = room.reconnectDeadlineAt;
      this.broadcastSnapshot(room);
    }

    if ((!room.p1 || !room.p1.connected) && (!room.p2 || !room.p2.connected)) {
      // If both players dropped before match, shorten expiry to grace window
      room.expiresAt = Math.min(room.expiresAt, now + this.disconnectGraceMs);
    }

    this.broadcastRoomState(room);
  }

  public handleRawMessage(sink: SocketSink, raw: string, now = Date.now()): void {
    const binding = this.connections.get(sink);
    if (!binding) return;

    if (raw.length > 32_768) {
      this.sendError(sink, 'PAYLOAD_GRANDE', 'Mensagem excede o limite permitido.');
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      this.sendError(sink, 'JSON_INVALIDO', 'Formato de mensagem inválido.');
      return;
    }

    if (!parsed || typeof parsed !== 'object' || !('type' in parsed)) {
      this.sendError(sink, 'COMANDO_INVALIDO', 'Mensagem sem tipo reconhecido.');
      return;
    }

    const msg = parsed as Record<string, unknown>;
    const msgType = msg.type;

    // Anti-tamper check: reject any client attempts to dictate HP, damage, or round/match winners
    if (
      msgType === 'set_hp' ||
      msgType === 'declare_winner' ||
      msgType === 'force_damage' ||
      msgType === 'match_snapshot' ||
      'hp' in msg ||
      'matchWinner' in msg
    ) {
      this.sendError(
        sink,
        'ACAO_NAO_AUTORIZADA',
        'Alteração de vida ou resultado pelo cliente foi bloqueada pelo servidor.'
      );
      return;
    }

    if (msgType === 'input') {
      if (!this.consumeToken(binding.inputBucket, ONLINE_PROTOCOL_LIMITS.MAX_INPUT_PACKETS_PER_SEC, now)) {
        this.sendError(sink, 'RATE_LIMIT', 'Muitos comandos enviados por segundo.');
        return;
      }
    } else if (msgType !== 'ping') {
      if (!this.consumeToken(binding.controlBucket, ONLINE_PROTOCOL_LIMITS.MAX_CONTROL_MESSAGES_PER_SEC, now)) {
        this.sendError(sink, 'RATE_LIMIT', 'Muitas solicitações de controle por segundo.');
        return;
      }
    }

    this.handleMessage(sink, binding, parsed as ClientToServerMessage, now);
  }

  private consumeToken(bucket: RateBucket, perSec: number, now: number): boolean {
    const elapsed = Math.max(0, now - bucket.lastRefill) / 1000;
    bucket.tokens = Math.min(perSec, bucket.tokens + elapsed * perSec);
    bucket.lastRefill = now;
    if (bucket.tokens < 1) return false;
    bucket.tokens -= 1;
    return true;
  }

  private handleMessage(
    sink: SocketSink,
    binding: ConnectionBinding,
    msg: ClientToServerMessage,
    now: number
  ): void {
    switch (msg.type) {
      case 'ping': {
        this.send(sink, {
          type: 'pong',
          clientTime: typeof msg.clientTime === 'number' ? msg.clientTime : now,
          serverTime: now,
        });
        return;
      }

      case 'create_room': {
        if (binding.roomCode) {
          this.leaveCurrentRoom(sink, binding);
        }
        const roomCode = this.generateUniqueRoomCode();
        const playerId = crypto.randomUUID();
        const reconnectToken = crypto.randomBytes(24).toString('hex');
        const playerName = sanitizePlayerName(msg.playerName, 'Jogador 1');

        const p1: ParticipantRecord = {
          slot: 'p1',
          playerId,
          reconnectToken,
          name: playerName,
          fighterId: 'guerreiro_jaguar',
          ready: false,
          connected: true,
          sink,
          disconnectedAt: null,
        };

        const room: RoomRecord = {
          roomCode,
          phase: 'waiting',
          arenaId: 'teatro_amazonas',
          arenaLocked: false,
          createdAt: now,
          expiresAt: now + this.roomTtlMs,
          p1,
          p2: null,
          match: null,
          pauseReason: null,
          pausedBySlot: null,
          reconnectDeadlineAt: null,
          forfeitWinnerSlot: null,
          simTimer: null,
          snapshotCounter: 0,
        };

        this.rooms.set(roomCode, room);
        binding.roomCode = roomCode;
        binding.slot = 'p1';
        binding.playerId = playerId;

        this.send(sink, {
          type: 'room_joined',
          slot: 'p1',
          playerId,
          reconnectToken,
          room: this.toRoomSnapshot(room),
        });
        return;
      }

      case 'join_room': {
        const code = normalizeRoomCode(String(msg.roomCode ?? ''));
        if (!code || code.length < 4) {
          this.sendError(sink, 'CODIGO_INVALIDO', 'Informe um código de sala válido.');
          return;
        }
        const room = this.rooms.get(code);
        if (!room) {
          this.sendError(sink, 'SALA_NAO_ENCONTRADA', 'Sala não encontrada ou já encerrada.');
          return;
        }
        if (now > room.expiresAt || room.phase === 'closed') {
          this.closeRoom(room.roomCode, 'Esta sala expirou por inatividade.');
          this.sendError(sink, 'SALA_EXPIRADA', 'Esta sala expirou.');
          return;
        }
        if (binding.roomCode === code) {
          this.sendError(sink, 'DUPLICADO', 'Você já está conectado nesta sala.');
          return;
        }
        if (room.p1 && room.p2) {
          this.sendError(
            sink,
            'SALA_CHEIA',
            'Esta sala já está com 2 jogadores. Não é possível entrar um terceiro participante.'
          );
          return;
        }
        if (binding.roomCode) {
          this.leaveCurrentRoom(sink, binding);
        }

        const slot: OnlineSlot = room.p1 ? 'p2' : 'p1';
        const playerId = crypto.randomUUID();
        const reconnectToken = crypto.randomBytes(24).toString('hex');
        const playerName = sanitizePlayerName(msg.playerName, slot === 'p1' ? 'Jogador 1' : 'Jogador 2');

        const participant: ParticipantRecord = {
          slot,
          playerId,
          reconnectToken,
          name: playerName,
          fighterId: slot === 'p2' ? 'lutadora_amazonica' : 'guerreiro_jaguar',
          ready: false,
          connected: true,
          sink,
          disconnectedAt: null,
        };

        if (slot === 'p1') room.p1 = participant;
        else room.p2 = participant;

        if (room.p1 && room.p2 && room.phase === 'waiting') {
          room.phase = 'selecting';
        }
        room.expiresAt = now + this.roomTtlMs;

        binding.roomCode = code;
        binding.slot = slot;
        binding.playerId = playerId;

        this.send(sink, {
          type: 'room_joined',
          slot,
          playerId,
          reconnectToken,
          room: this.toRoomSnapshot(room),
        });
        this.broadcastRoomState(room);
        return;
      }

      case 'reconnect_room': {
        const code = normalizeRoomCode(String(msg.roomCode ?? ''));
        const room = this.rooms.get(code);
        if (!room || room.phase === 'closed') {
          this.sendError(sink, 'SALA_NAO_ENCONTRADA', 'Não foi possível reconectar: sala encerrada.');
          return;
        }
        const matchParticipant =
          room.p1?.playerId === msg.playerId
            ? room.p1
            : room.p2?.playerId === msg.playerId
              ? room.p2
              : null;

        if (!matchParticipant || matchParticipant.reconnectToken !== msg.reconnectToken) {
          this.sendError(sink, 'TOKEN_INVALIDO', 'Credencial de reconexão inválida.');
          return;
        }

        if (matchParticipant.sink && matchParticipant.sink !== sink) {
          // Disconnect stale socket cleanly
          const oldBinding = this.connections.get(matchParticipant.sink);
          if (oldBinding) {
            oldBinding.roomCode = null;
            oldBinding.slot = null;
          }
          matchParticipant.sink.close?.(4001, 'Substituído por reconexão');
        }

        matchParticipant.sink = sink;
        matchParticipant.connected = true;
        matchParticipant.disconnectedAt = null;
        binding.roomCode = code;
        binding.slot = matchParticipant.slot;
        binding.playerId = matchParticipant.playerId;

        if (
          room.phase === 'paused' &&
          room.pausedBySlot === matchParticipant.slot &&
          room.match &&
          room.p1?.connected &&
          room.p2?.connected
        ) {
          room.phase = 'fighting';
          room.pauseReason = null;
          room.pausedBySlot = null;
          room.reconnectDeadlineAt = null;
          room.match.paused = false;
          room.match.pauseReason = null;
          room.match.reconnectDeadlineAt = null;
        }

        this.send(sink, {
          type: 'room_joined',
          slot: matchParticipant.slot,
          playerId: matchParticipant.playerId,
          reconnectToken: matchParticipant.reconnectToken,
          room: this.toRoomSnapshot(room),
        });
        this.broadcastRoomState(room);
        if (room.match) {
          this.send(sink, {
            type: 'match_snapshot',
            snapshot: room.match.buildSnapshot(),
          });
        }
        return;
      }

      case 'select_fighter': {
        const ctx = this.requireRoomParticipant(sink, binding);
        if (!ctx) return;
        const { room, participant } = ctx;
        if (room.phase !== 'selecting' && room.phase !== 'waiting') {
          this.sendError(
            sink,
            'SELECAO_BLOQUEADA',
            'Não é possível trocar de lutador após o início da luta.'
          );
          return;
        }
        if (!isValidFighterId(String(msg.fighterId))) {
          this.sendError(sink, 'LUTADOR_INVALIDO', 'Lutador selecionado não existe.');
          return;
        }
        participant.fighterId = msg.fighterId;
        participant.ready = false;
        this.broadcastRoomState(room);
        return;
      }

      case 'set_ready': {
        const ctx = this.requireRoomParticipant(sink, binding);
        if (!ctx) return;
        const { room, participant } = ctx;
        if (room.phase !== 'selecting') {
          this.sendError(sink, 'ESTADO_INVALIDO', 'A sala não está em seleção de lutadores.');
          return;
        }
        participant.ready = Boolean(msg.ready);
        this.broadcastRoomState(room);
        this.maybeStartMatch(room);
        return;
      }

      case 'select_arena': {
        const ctx = this.requireRoomParticipant(sink, binding);
        if (!ctx) return;
        const { room, participant } = ctx;
        if (participant.slot !== 'p1') {
          this.sendError(sink, 'APENAS_ANFITRIAO', 'Apenas o Jogador 1 escolhe o cenário.');
          return;
        }
        if (room.arenaLocked || (room.phase !== 'selecting' && room.phase !== 'waiting')) {
          this.sendError(sink, 'CENARIO_BLOQUEADO', 'O cenário não pode ser alterado durante a luta.');
          return;
        }
        if (!isValidArenaId(String(msg.arenaId))) {
          this.sendError(sink, 'CENARIO_INVALIDO', 'Cenário inválido.');
          return;
        }
        room.arenaId = msg.arenaId;
        this.broadcastRoomState(room);
        return;
      }

      case 'start_match': {
        const ctx = this.requireRoomParticipant(sink, binding);
        if (!ctx) return;
        const { room, participant } = ctx;
        if (participant.slot !== 'p1') {
          this.sendError(sink, 'APENAS_ANFITRIAO', 'Apenas o Jogador 1 pode iniciar a partida.');
          return;
        }
        this.maybeStartMatch(room, true);
        return;
      }

      case 'input': {
        const ctx = this.requireRoomParticipant(sink, binding);
        if (!ctx) return;
        const { room, participant } = ctx;
        if (!room.match || room.phase !== 'fighting') return;

        // Enforce that a player ONLY sends inputs for their own slot and playerId
        if (msg.slot !== participant.slot || msg.playerId !== participant.playerId) {
          this.sendError(
            sink,
            'SLOT_NAO_AUTORIZADO',
            'Cada jogador só pode controlar o próprio personagem.'
          );
          return;
        }

        const packet: OnlineInputPacket = {
          type: 'input',
          roomCode: room.roomCode,
          playerId: participant.playerId,
          slot: participant.slot,
          seq: Math.max(0, Math.floor(Number(msg.seq) || 0)),
          round:
            msg.round === 1 || msg.round === 2 || msg.round === 3
              ? msg.round
              : room.match.roundState.currentRound,
          clientTime: typeof msg.clientTime === 'number' ? msg.clientTime : now,
          input: {
            l: Boolean(msg.input?.l),
            r: Boolean(msg.input?.r),
            j: Boolean(msg.input?.j),
            s: Boolean(msg.input?.s),
            kick: Boolean(msg.input?.kick),
            guard: Boolean(msg.input?.guard),
            special: Boolean(msg.input?.special),
            dash: Boolean(msg.input?.dash),
            a: Boolean(msg.input?.a),
          },
        };

        const accepted = room.match.applyInputPacket(participant.slot, packet);
        if (accepted) {
          const other = participant.slot === 'p1' ? room.p2 : room.p1;
          if (other?.sink && other.connected) {
            this.send(other.sink, { type: 'opponent_input_hint', packet });
          }
        }
        return;
      }

      case 'request_pause': {
        const ctx = this.requireRoomParticipant(sink, binding);
        if (!ctx) return;
        const { room, participant } = ctx;
        if (!room.match || (room.phase !== 'fighting' && room.phase !== 'paused')) return;
        if (room.reconnectDeadlineAt !== null) {
          this.sendError(
            sink,
            'AGUARDANDO_RECONEXAO',
            'A partida está pausada aguardando reconexão do adversário.'
          );
          return;
        }
        const wantPause = Boolean(msg.paused);
        if (wantPause && room.phase === 'fighting') {
          room.phase = 'paused';
          room.pauseReason = `Pausado por ${participant.name}`;
          room.pausedBySlot = participant.slot;
          room.match.paused = true;
          room.match.pauseReason = room.pauseReason;
        } else if (!wantPause && room.phase === 'paused') {
          room.phase = 'fighting';
          room.pauseReason = null;
          room.pausedBySlot = null;
          room.match.paused = false;
          room.match.pauseReason = null;
        }
        this.broadcastRoomState(room);
        this.broadcastSnapshot(room);
        return;
      }

      case 'request_rematch': {
        const ctx = this.requireRoomParticipant(sink, binding);
        if (!ctx) return;
        const { room, participant } = ctx;
        if (room.phase !== 'match_over') return;
        if (!room.p1?.connected || !room.p2?.connected) {
          this.sendError(sink, 'ADVERSARIO_AUSENTE', 'Aguarde ambos jogadores estarem conectados.');
          return;
        }
        participant.ready = true;
        room.arenaLocked = false;
        room.phase = 'selecting';
        room.forfeitWinnerSlot = null;
        if (room.simTimer) {
          clearInterval(room.simTimer);
          room.simTimer = null;
        }
        room.match = null;
        if (room.p1) room.p1.ready = false;
        if (room.p2) room.p2.ready = false;
        this.broadcastRoomState(room);
        return;
      }

      case 'rtc_signal': {
        const ctx = this.requireRoomParticipant(sink, binding);
        if (!ctx) return;
        const { room, participant } = ctx;
        if (
          msg.signalType !== 'offer' &&
          msg.signalType !== 'answer' &&
          msg.signalType !== 'ice'
        ) {
          return;
        }
        const target = participant.slot === 'p1' ? room.p2 : room.p1;
        if (target?.sink && target.connected) {
          this.send(target.sink, {
            type: 'rtc_signal',
            fromSlot: participant.slot,
            signalType: msg.signalType,
            payload: msg.payload,
          });
        }
        return;
      }

      case 'leave_room': {
        this.leaveCurrentRoom(sink, binding);
        return;
      }

      default: {
        this.sendError(sink, 'COMANDO_DESCONHECIDO', 'Comando desconhecido.');
      }
    }
  }

  private leaveCurrentRoom(sink: SocketSink, binding: ConnectionBinding): void {
    const code = binding.roomCode;
    const slot = binding.slot;
    binding.roomCode = null;
    binding.slot = null;
    binding.playerId = null;
    if (!code || !slot) return;

    const room = this.rooms.get(code);
    if (!room) return;
    const leaver = slot === 'p1' ? room.p1 : room.p2;
    const other = slot === 'p1' ? room.p2 : room.p1;
    const leaverName = leaver?.name ?? (slot === 'p1' ? 'Jogador 1' : 'Jogador 2');

    if (room.match && (room.phase === 'fighting' || room.phase === 'paused')) {
      const winnerSlot: OnlineSlot = slot === 'p1' ? 'p2' : 'p1';
      room.match.forceForfeit(winnerSlot);
      room.forfeitWinnerSlot = winnerSlot;
      room.phase = 'match_over';
      this.broadcastSnapshot(room);
    }

    if (other?.sink && other.connected) {
      this.send(other.sink, {
        type: 'room_closed',
        reason: `${leaverName} saiu da sala.`,
      });
    }
    this.closeRoom(code, `${leaverName} saiu da sala.`);
  }

  private maybeStartMatch(room: RoomRecord, forceCheck = false): void {
    if (!room.p1 || !room.p2 || !room.p1.connected || !room.p2.connected) {
      if (forceCheck && room.p1?.sink) {
        this.sendError(room.p1.sink, 'AGUARDANDO_ADVERSARIO', 'Aguarde o segundo jogador entrar.');
      }
      return;
    }
    if (!room.p1.ready || !room.p2.ready) {
      if (forceCheck && room.p1?.sink) {
        this.sendError(room.p1.sink, 'NAO_PRONTOS', 'Ambos jogadores precisam confirmar o lutador.');
      }
      return;
    }

    room.arenaLocked = true;
    room.phase = 'fighting';
    room.pauseReason = null;
    room.pausedBySlot = null;
    room.reconnectDeadlineAt = null;
    room.forfeitWinnerSlot = null;
    room.match = new AuthoritativeOnlineMatch({
      roomCode: room.roomCode,
      arenaId: room.arenaId,
      p1: { name: room.p1.name, fighterId: room.p1.fighterId },
      p2: { name: room.p2.name, fighterId: room.p2.fighterId },
    });

    this.broadcastRoomState(room);
    this.broadcastSnapshot(room);

    if (this.autoTick && !room.simTimer) {
      room.simTimer = setInterval(() => {
        this.stepRoomMatch(room.roomCode);
      }, 16);
      room.simTimer.unref?.();
    }
  }

  public stepRoomMatch(roomCode: string, now = Date.now()): void {
    const room = this.rooms.get(roomCode);
    if (!room || !room.match) return;

    if (room.phase === 'paused' && room.reconnectDeadlineAt !== null && now >= room.reconnectDeadlineAt) {
      const winnerSlot: OnlineSlot = room.p1?.connected ? 'p1' : 'p2';
      room.match.forceForfeit(winnerSlot);
      room.forfeitWinnerSlot = winnerSlot;
      room.phase = 'match_over';
      room.reconnectDeadlineAt = null;
      room.pauseReason = 'Vitória por W.O. (adversário não reconectou a tempo).';
      if (room.simTimer) {
        clearInterval(room.simTimer);
        room.simTimer = null;
      }
      this.broadcastRoomState(room);
      this.broadcastSnapshot(room);
      return;
    }

    if (room.phase !== 'fighting') return;

    const critical = room.match.stepFrame();
    room.snapshotCounter++;

    if (room.match.roundState.roundPhase === 'match_end') {
      room.phase = 'match_over';
      if (room.simTimer) {
        clearInterval(room.simTimer);
        room.simTimer = null;
      }
      this.broadcastRoomState(room);
      this.broadcastSnapshot(room);
      return;
    }

    // 30Hz steady snapshot stream + immediate flush on hit/KO/round transition
    if (critical || room.snapshotCounter % 2 === 0) {
      this.broadcastSnapshot(room);
    }
  }

  public sweepExpiredRooms(now = Date.now()): void {
    for (const [code, room] of this.rooms.entries()) {
      if (now >= room.expiresAt) {
        this.closeRoom(code, 'Sala encerrada por tempo de validade expirado.');
        continue;
      }
      if (room.phase === 'paused' && room.reconnectDeadlineAt !== null) {
        this.stepRoomMatch(code, now);
      }
    }
  }

  public closeRoom(roomCode: string, reason: string): void {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    room.phase = 'closed';
    if (room.simTimer) {
      clearInterval(room.simTimer);
      room.simTimer = null;
    }
    for (const participant of [room.p1, room.p2]) {
      if (participant?.sink) {
        const binding = this.connections.get(participant.sink);
        if (binding && binding.roomCode === roomCode) {
          binding.roomCode = null;
          binding.slot = null;
          binding.playerId = null;
        }
        this.send(participant.sink, { type: 'room_closed', reason });
      }
    }
    this.rooms.delete(roomCode);
  }

  public getRoomSnapshot(roomCode: string): OnlineRoomSnapshot | null {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    return room ? this.toRoomSnapshot(room) : null;
  }

  private requireRoomParticipant(
    sink: SocketSink,
    binding: ConnectionBinding
  ): { room: RoomRecord; participant: ParticipantRecord } | null {
    if (!binding.roomCode || !binding.slot) {
      this.sendError(sink, 'SEM_SALA', 'Você não está em nenhuma sala ativa.');
      return null;
    }
    const room = this.rooms.get(binding.roomCode);
    if (!room) {
      this.sendError(sink, 'SALA_NAO_ENCONTRADA', 'Sala não encontrada.');
      return null;
    }
    const participant = binding.slot === 'p1' ? room.p1 : room.p2;
    if (!participant || participant.playerId !== binding.playerId) {
      this.sendError(sink, 'PARTICIPANTE_INVALIDO', 'Participante não autorizado.');
      return null;
    }
    return { room, participant };
  }

  private generateUniqueRoomCode(): string {
    for (let attempt = 0; attempt < 32; attempt++) {
      let suffix = '';
      for (let i = 0; i < 4; i++) {
        suffix += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
      }
      const code = `${ONLINE_PROTOCOL_LIMITS.ROOM_CODE_PREFIX}-${suffix}`;
      if (!this.rooms.has(code)) return code;
    }
    return `${ONLINE_PROTOCOL_LIMITS.ROOM_CODE_PREFIX}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  }

  private toPlayerView(p: ParticipantRecord | null): OnlineLobbyPlayerView | null {
    if (!p) return null;
    return {
      slot: p.slot,
      playerId: p.playerId,
      name: p.name,
      fighterId: p.fighterId,
      ready: p.ready,
      connected: p.connected,
    };
  }

  private toRoomSnapshot(room: RoomRecord): OnlineRoomSnapshot {
    return {
      roomCode: room.roomCode,
      phase: room.phase,
      arenaId: room.arenaId,
      arenaLocked: room.arenaLocked,
      createdAt: room.createdAt,
      expiresAt: room.expiresAt,
      p1: this.toPlayerView(room.p1),
      p2: this.toPlayerView(room.p2),
      pauseReason: room.pauseReason,
      pausedBySlot: room.pausedBySlot,
      reconnectDeadlineAt: room.reconnectDeadlineAt,
      forfeitWinnerSlot: room.forfeitWinnerSlot,
    };
  }

  private broadcastRoomState(room: RoomRecord): void {
    const msg: ServerToClientMessage = {
      type: 'room_state',
      room: this.toRoomSnapshot(room),
    };
    if (room.p1?.sink && room.p1.connected) this.send(room.p1.sink, msg);
    if (room.p2?.sink && room.p2.connected) this.send(room.p2.sink, msg);
  }

  private broadcastSnapshot(room: RoomRecord): void {
    if (!room.match) return;
    const events = room.match.drainEvents();
    const snapshot = room.match.buildSnapshot(events);
    const payload = JSON.stringify({
      type: 'match_snapshot',
      snapshot,
    } satisfies ServerToClientMessage);
    if (room.p1?.sink && room.p1.connected) room.p1.sink.send(payload);
    if (room.p2?.sink && room.p2.connected) room.p2.sink.send(payload);
  }

  private send(sink: SocketSink, msg: ServerToClientMessage): void {
    try {
      sink.send(JSON.stringify(msg));
    } catch {
      // socket already closing
    }
  }

  private sendError(sink: SocketSink, code: string, message: string): void {
    this.send(sink, { type: 'error', code, message });
  }
}
