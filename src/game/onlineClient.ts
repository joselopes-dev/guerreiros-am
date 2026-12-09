import type { ArenaId } from './arenas.ts';
import type { FighterId } from './fighters.ts';
import {
  emptyInputMask,
  normalizeRoomCode,
  type ClientIceConfigResponse,
  type ClientToServerMessage,
  type OnlineConnectionStatus,
  type OnlineInputPacket,
  type OnlineMatchSnapshot,
  type OnlinePlayerInputMask,
  type OnlineRoomSnapshot,
  type OnlineSlot,
  type OnlineTransportMode,
  type ServerToClientMessage,
} from './onlineTypes.ts';

export type OnlineQuality = 'excelente' | 'boa' | 'instavel' | 'desconectado';

export interface OnlineClientState {
  connectionStatus: OnlineConnectionStatus;
  transportMode: OnlineTransportMode;
  quality: OnlineQuality;
  pingMs: number | null;
  serverOnline: boolean;
  turnConfigured: boolean;
  stunConfigured: boolean;
  room: OnlineRoomSnapshot | null;
  slot: OnlineSlot | null;
  playerId: string | null;
  matchSnapshot: OnlineMatchSnapshot | null;
  errorMessage: string | null;
  lastClosedReason: string | null;
}

export interface OnlineClientCallbacks {
  onStateChange?: (state: OnlineClientState) => void;
  onMatchSnapshot?: (snapshot: OnlineMatchSnapshot) => void;
  onOpponentInputHint?: (packet: OnlineInputPacket) => void;
}

export class OnlineMultiplayerClient {
  private ws: WebSocket | null = null;
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private iceConfig: ClientIceConfigResponse | null = null;
  private iceConfigFetchedAt = 0;
  private callbacks: OnlineClientCallbacks;

  private reconnectToken: string | null = null;
  private reconnectAttempt = 0;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private rtcFallbackTimer: number | null = null;
  private intentClose = false;
  private pendingIceCandidates: RTCIceCandidateInit[] = [];
  private remoteDescSet = false;
  private rtcNegotiatedForRoom: string | null = null;
  private forceWsRelayOnly = false;

  private seq = 0;
  private lastPeerHintSeq = 0;
  private lastSentInputJson = '';

  public state: OnlineClientState = {
    connectionStatus: 'idle',
    transportMode: 'connecting',
    quality: 'desconectado',
    pingMs: null,
    serverOnline: false,
    turnConfigured: false,
    stunConfigured: false,
    room: null,
    slot: null,
    playerId: null,
    matchSnapshot: null,
    errorMessage: null,
    lastClosedReason: null,
  };

  constructor(callbacks: OnlineClientCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public setForceRelayOnly(force: boolean): void {
    this.forceWsRelayOnly = force;
    if (force) {
      this.teardownRtc();
      this.patchState({ transportMode: 'ws_relay' });
    }
  }

  private getApiBaseUrl(): string {
    const raw = (import.meta.env.VITE_ONLINE_SERVER_URL as string | undefined)?.trim();
    if (!raw) return '';
    try {
      const u = new URL(raw);
      if (u.protocol === 'http:' || u.protocol === 'https:') {
        return u.origin;
      }
    } catch {
      // ignore invalid URL; fall back to same-origin
    }
    return '';
  }

  public async checkServerStatus(): Promise<void> {
    try {
      const base = this.getApiBaseUrl();
      const [statusRes, iceRes] = await Promise.all([
        fetch(`${base}/api/online/status`, { cache: 'no-store' }),
        fetch(`${base}/api/online/ice-config`, { cache: 'no-store' }),
      ]);
      if (statusRes.ok && iceRes.ok) {
        const statusData = (await statusRes.json()) as { online?: boolean };
        const iceData = (await iceRes.json()) as ClientIceConfigResponse;
        this.iceConfig = iceData;
        this.iceConfigFetchedAt = Date.now();
        this.patchState({
          serverOnline: Boolean(statusData.online),
          turnConfigured: Boolean(iceData.turnConfigured),
          stunConfigured: Boolean(iceData.stunConfigured),
        });
      } else {
        this.patchState({ serverOnline: false });
      }
    } catch {
      this.patchState({ serverOnline: false });
    }
  }

  private getWsUrl(): string {
    const wsPath = this.iceConfig?.wsPath || '/ws';
    const base = this.getApiBaseUrl();
    if (base) {
      const u = new URL(base);
      const wsProto = u.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProto}//${u.host}${wsPath}`;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}${wsPath}`;
  }

  public async connectSocket(): Promise<void> {
    const iceStale = !this.iceConfig || Date.now() - this.iceConfigFetchedAt > 300_000;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      if (iceStale) await this.checkServerStatus();
      return;
    }
    if (iceStale) {
      await this.checkServerStatus();
    }

    this.intentClose = false;
    this.patchState({
      connectionStatus:
        this.reconnectToken && this.state.room ? 'reconnecting' : 'connecting',
      errorMessage: null,
      lastClosedReason: null,
    });

    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(this.getWsUrl());
      this.ws = ws;

      const timeout = window.setTimeout(() => {
        if (ws.readyState !== WebSocket.OPEN) {
          ws.close();
          reject(new Error('Tempo esgotado ao conectar ao servidor online.'));
        }
      }, 7000);

      ws.onopen = () => {
        window.clearTimeout(timeout);
        this.reconnectAttempt = 0;
        this.startPingLoop();
        this.patchState({
          serverOnline: true,
          connectionStatus:
            this.state.room?.phase === 'waiting' ? 'waiting_opponent' : 'connected',
          quality: 'excelente',
        });

        if (this.reconnectToken && this.state.room && this.state.playerId) {
          this.sendWs({
            type: 'reconnect_room',
            roomCode: this.state.room.roomCode,
            playerId: this.state.playerId,
            reconnectToken: this.reconnectToken,
          });
        }
        resolve();
      };

      ws.onmessage = (ev) => {
        this.handleWsMessage(String(ev.data));
      };

      ws.onerror = () => {
        window.clearTimeout(timeout);
        this.patchState({
          serverOnline: false,
          errorMessage: 'Falha de conexão com o servidor multiplayer.',
        });
        reject(new Error('Erro na conexão WebSocket.'));
      };

      ws.onclose = () => {
        window.clearTimeout(timeout);
        this.stopPingLoop();
        if (this.ws === ws) this.ws = null;
        if (!this.intentClose && this.state.room && this.reconnectToken) {
          this.teardownRtc();
          this.rtcNegotiatedForRoom = null;
          this.patchState({
            connectionStatus: 'reconnecting',
            quality: 'desconectado',
            transportMode: 'ws_relay',
          });
          this.scheduleReconnect();
        } else if (!this.intentClose) {
          this.patchState({
            connectionStatus: 'disconnected',
            quality: 'desconectado',
          });
        }
      };
    });
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null || this.intentClose) return;
    const delay = Math.min(5000, 700 * Math.pow(1.6, this.reconnectAttempt));
    this.reconnectAttempt++;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connectSocket().catch(() => {
        if (!this.intentClose && this.state.room && this.reconnectToken) {
          this.scheduleReconnect();
        }
      });
    }, delay);
  }

  public async createRoom(playerName: string): Promise<void> {
    await this.connectSocket();
    this.resetMatchCounters();
    this.sendWs({ type: 'create_room', playerName });
  }

  public async joinRoom(roomCode: string, playerName: string): Promise<void> {
    const clean = normalizeRoomCode(roomCode);
    if (!clean || clean.length < 4) {
      this.patchState({ errorMessage: 'Digite um código de sala válido (ex.: AM-8421).' });
      return;
    }
    await this.connectSocket();
    this.resetMatchCounters();
    this.sendWs({ type: 'join_room', roomCode: clean, playerName });
  }

  public selectFighter(fighterId: FighterId): void {
    this.sendWs({ type: 'select_fighter', fighterId });
  }

  public setReady(ready: boolean): void {
    this.sendWs({ type: 'set_ready', ready });
  }

  public selectArena(arenaId: ArenaId): void {
    this.sendWs({ type: 'select_arena', arenaId });
  }

  public startMatch(): void {
    this.sendWs({ type: 'start_match' });
  }

  public requestPause(paused: boolean): void {
    this.sendWs({ type: 'request_pause', paused });
  }

  public requestRematch(): void {
    this.sendWs({ type: 'request_rematch' });
  }

  public sendPlayerInput(input: OnlinePlayerInputMask, round: 1 | 2 | 3, force = false): void {
    if (!this.state.room || !this.state.playerId || !this.state.slot) return;
    const serialized = `${Number(input.l)}${Number(input.r)}${Number(input.j)}${Number(input.s)}${Number(input.kick)}${Number(input.guard)}${Number(input.special)}${Number(input.dash)}${Number(input.a)}`;
    if (!force && serialized === this.lastSentInputJson) return;
    this.lastSentInputJson = serialized;

    this.seq++;
    const packet: OnlineInputPacket = {
      type: 'input',
      roomCode: this.state.room.roomCode,
      playerId: this.state.playerId,
      slot: this.state.slot,
      seq: this.seq,
      round,
      clientTime: Math.round(performance.now()),
      input: { ...input },
    };

    // Always send to authoritative server over WS
    this.sendWs(packet);

    // Mirror over WebRTC DataChannel when open for ultra-low-latency peer hint
    if (this.dc && this.dc.readyState === 'open') {
      try {
        this.dc.send(JSON.stringify(packet));
      } catch {
        this.fallbackToRelay();
      }
    }
  }

  public clearInputs(round: 1 | 2 | 3): void {
    this.sendPlayerInput(emptyInputMask(), round, true);
  }

  public leaveRoom(): void {
    this.intentClose = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendWs({ type: 'leave_room' });
    }
    this.cleanupRoomSession(null);
  }

  public disconnect(): void {
    this.intentClose = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopPingLoop();
    this.teardownRtc();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.cleanupRoomSession(null);
    this.patchState({
      connectionStatus: 'idle',
      transportMode: 'connecting',
      quality: 'desconectado',
      pingMs: null,
    });
  }

  private cleanupRoomSession(closedReason: string | null): void {
    this.teardownRtc();
    this.reconnectToken = null;
    this.rtcNegotiatedForRoom = null;
    this.resetMatchCounters();
    this.patchState({
      room: null,
      slot: null,
      playerId: null,
      matchSnapshot: null,
      lastClosedReason: closedReason,
      connectionStatus: this.ws?.readyState === WebSocket.OPEN ? 'connected' : 'idle',
    });
  }

  private resetMatchCounters(): void {
    this.seq = 0;
    this.lastPeerHintSeq = 0;
    this.lastSentInputJson = '';
  }

  private handleWsMessage(raw: string): void {
    let msg: ServerToClientMessage;
    try {
      msg = JSON.parse(raw) as ServerToClientMessage;
    } catch {
      return;
    }

    switch (msg.type) {
      case 'room_joined': {
        this.reconnectToken = msg.reconnectToken;
        this.patchState({
          slot: msg.slot,
          playerId: msg.playerId,
          room: msg.room,
          errorMessage: null,
          lastClosedReason: null,
          connectionStatus: this.deriveStatusFromRoom(msg.room),
        });
        this.maybeStartWebRtc(msg.room, msg.slot);
        break;
      }

      case 'room_state': {
        const previousPhase = this.state.room?.phase;
        const nextSnapshot =
          msg.room.phase === 'selecting' && previousPhase === 'match_over'
            ? null
            : this.state.matchSnapshot;
        if (nextSnapshot === null && previousPhase === 'match_over') {
          this.resetMatchCounters();
        }
        this.patchState({
          room: msg.room,
          matchSnapshot: nextSnapshot,
          connectionStatus: this.deriveStatusFromRoom(msg.room),
        });
        if (this.state.slot) {
          const other = this.state.slot === 'p1' ? msg.room.p2 : msg.room.p1;
          if (other && !other.connected && this.rtcNegotiatedForRoom === msg.room.roomCode) {
            this.teardownRtc();
            this.rtcNegotiatedForRoom = null;
          }
          this.maybeStartWebRtc(msg.room, this.state.slot);
        }
        break;
      }

      case 'match_snapshot': {
        this.state.matchSnapshot = msg.snapshot;
        this.callbacks.onMatchSnapshot?.(msg.snapshot);
        this.callbacks.onStateChange?.({ ...this.state });
        break;
      }

      case 'opponent_input_hint': {
        if (msg.packet.seq > this.lastPeerHintSeq) {
          this.lastPeerHintSeq = msg.packet.seq;
          this.callbacks.onOpponentInputHint?.(msg.packet);
        }
        break;
      }

      case 'rtc_signal': {
        void this.handleRtcSignal(msg.signalType, msg.payload);
        break;
      }

      case 'pong': {
        const rtt = Math.max(1, Math.round(performance.now() - msg.clientTime));
        const smoothed =
          this.state.pingMs === null
            ? rtt
            : Math.round(this.state.pingMs * 0.65 + rtt * 0.35);
        const quality: OnlineQuality =
          smoothed <= 80 ? 'excelente' : smoothed <= 175 ? 'boa' : 'instavel';
        const baseStatus = this.state.room
          ? this.deriveStatusFromRoom(this.state.room)
          : 'connected';
        const connectionStatus: OnlineConnectionStatus =
          baseStatus === 'connected' && smoothed > 220 ? 'unstable' : baseStatus;
        this.patchState({ pingMs: smoothed, quality, connectionStatus });
        break;
      }

      case 'error': {
        this.patchState({ errorMessage: msg.message });
        break;
      }

      case 'room_closed': {
        this.cleanupRoomSession(msg.reason);
        break;
      }
    }
  }

  private deriveStatusFromRoom(room: OnlineRoomSnapshot): OnlineConnectionStatus {
    if (room.phase === 'waiting') return 'waiting_opponent';
    const other = this.state.slot === 'p1' ? room.p2 : room.p1;
    if (other && !other.connected) return 'opponent_disconnected';
    if (this.state.pingMs !== null && this.state.pingMs > 220) return 'unstable';
    return 'connected';
  }

  private maybeStartWebRtc(room: OnlineRoomSnapshot, mySlot: OnlineSlot): void {
    if (this.forceWsRelayOnly || typeof RTCPeerConnection === 'undefined') {
      this.patchState({ transportMode: 'ws_relay' });
      return;
    }
    if (!room.p1?.connected || !room.p2?.connected) return;
    if (this.rtcNegotiatedForRoom === room.roomCode && this.pc) return;

    this.rtcNegotiatedForRoom = room.roomCode;
    this.setupPeerConnection(mySlot);
  }

  private setupPeerConnection(mySlot: OnlineSlot): void {
    this.teardownRtc();
    const servers = this.iceConfig?.iceServers ?? [
      { urls: 'stun:stun.l.google.com:19302' },
    ];
    try {
      const pc = new RTCPeerConnection({ iceServers: servers });
      this.pc = pc;
      this.remoteDescSet = false;
      this.pendingIceCandidates = [];
      this.patchState({ transportMode: 'connecting' });

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          this.sendWs({
            type: 'rtc_signal',
            signalType: 'ice',
            payload: ev.candidate.toJSON(),
          });
        }
      };

      pc.oniceconnectionstatechange = () => {
        const st = pc.iceConnectionState;
        if (st === 'failed' || st === 'disconnected' || st === 'closed') {
          this.fallbackToRelay();
        }
      };

      pc.onconnectionstatechange = () => {
        const st = pc.connectionState;
        if (st === 'failed' || st === 'disconnected' || st === 'closed') {
          this.fallbackToRelay();
        }
      };

      if (mySlot === 'p1') {
        const dc = pc.createDataChannel('combat-inputs', {
          ordered: false,
          maxRetransmits: 0,
        });
        this.attachDataChannel(dc, pc);
        pc.createOffer()
          .then((offer) => pc.setLocalDescription(offer))
          .then(() => {
            if (pc.localDescription) {
              this.sendWs({
                type: 'rtc_signal',
                signalType: 'offer',
                payload: pc.localDescription,
              });
            }
          })
          .catch(() => this.fallbackToRelay());
      } else {
        pc.ondatachannel = (ev) => {
          this.attachDataChannel(ev.channel, pc);
        };
      }

      // Auto-fallback to WebSocket relay if DataChannel does not connect within 4.5s
      this.rtcFallbackTimer = window.setTimeout(() => {
        if (!this.dc || this.dc.readyState !== 'open') {
          this.fallbackToRelay();
        }
      }, 4500);
    } catch {
      this.fallbackToRelay();
    }
  }

  private attachDataChannel(dc: RTCDataChannel, pc: RTCPeerConnection): void {
    this.dc = dc;
    dc.onopen = () => {
      if (this.rtcFallbackTimer !== null) {
        window.clearTimeout(this.rtcFallbackTimer);
        this.rtcFallbackTimer = null;
      }
      void this.inspectActiveIceTransport(pc);
    };
    dc.onclose = () => {
      if (this.state.room) this.fallbackToRelay();
    };
    dc.onerror = () => {
      this.fallbackToRelay();
    };
    dc.onmessage = (ev) => {
      try {
        const packet = JSON.parse(String(ev.data)) as OnlineInputPacket;
        if (packet.type === 'input' && packet.seq > this.lastPeerHintSeq) {
          this.lastPeerHintSeq = packet.seq;
          this.callbacks.onOpponentInputHint?.(packet);
        }
      } catch {
        // ignore malformed peer datagrams
      }
    };
  }

  private async inspectActiveIceTransport(pc: RTCPeerConnection): Promise<void> {
    try {
      const stats = await pc.getStats();
      let isTurn = false;
      const candidates = new Map<string, { candidateType?: string }>();
      let selectedPairId: string | null = null;

      stats.forEach((report) => {
        if (report.type === 'remote-candidate' || report.type === 'local-candidate') {
          candidates.set(report.id, report as { candidateType?: string });
        }
        if (report.type === 'transport' && 'selectedCandidatePairId' in report) {
          selectedPairId = String((report as { selectedCandidatePairId?: string }).selectedCandidatePairId || '');
        }
        if (
          report.type === 'candidate-pair' &&
          ((report as { nominated?: boolean; state?: string }).nominated ||
            (report as { state?: string }).state === 'succeeded')
        ) {
          if (!selectedPairId || report.id === selectedPairId) {
            const local = candidates.get(String((report as { localCandidateId?: string }).localCandidateId));
            const remote = candidates.get(String((report as { remoteCandidateId?: string }).remoteCandidateId));
            if (local?.candidateType === 'relay' || remote?.candidateType === 'relay') {
              isTurn = true;
            }
          }
        }
      });

      this.patchState({
        transportMode: isTurn ? 'webrtc_turn' : 'webrtc_p2p',
      });
    } catch {
      this.patchState({ transportMode: 'webrtc_p2p' });
    }
  }

  private async handleRtcSignal(
    signalType: 'offer' | 'answer' | 'ice',
    payload: unknown
  ): Promise<void> {
    if (this.forceWsRelayOnly) return;
    if (!this.pc && this.state.slot) {
      this.setupPeerConnection(this.state.slot);
    }
    const pc = this.pc;
    if (!pc) return;

    try {
      if (signalType === 'offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(payload as RTCSessionDescriptionInit));
        this.remoteDescSet = true;
        await this.flushPendingIce(pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (pc.localDescription) {
          this.sendWs({
            type: 'rtc_signal',
            signalType: 'answer',
            payload: pc.localDescription,
          });
        }
      } else if (signalType === 'answer') {
        await pc.setRemoteDescription(new RTCSessionDescription(payload as RTCSessionDescriptionInit));
        this.remoteDescSet = true;
        await this.flushPendingIce(pc);
      } else if (signalType === 'ice' && payload) {
        const cand = payload as RTCIceCandidateInit;
        if (!this.remoteDescSet) {
          this.pendingIceCandidates.push(cand);
        } else {
          await pc.addIceCandidate(new RTCIceCandidate(cand));
        }
      }
    } catch {
      this.fallbackToRelay();
    }
  }

  private async flushPendingIce(pc: RTCPeerConnection): Promise<void> {
    while (this.pendingIceCandidates.length > 0) {
      const next = this.pendingIceCandidates.shift()!;
      await pc.addIceCandidate(new RTCIceCandidate(next));
    }
  }

  private fallbackToRelay(): void {
    this.teardownRtc();
    if (this.state.room) {
      this.patchState({ transportMode: 'ws_relay' });
    }
  }

  private teardownRtc(): void {
    if (this.rtcFallbackTimer !== null) {
      window.clearTimeout(this.rtcFallbackTimer);
      this.rtcFallbackTimer = null;
    }
    if (this.dc) {
      this.dc.onopen = null;
      this.dc.onclose = null;
      this.dc.onerror = null;
      this.dc.onmessage = null;
      try {
        this.dc.close();
      } catch {
        // ignore
      }
      this.dc = null;
    }
    if (this.pc) {
      this.pc.onicecandidate = null;
      this.pc.oniceconnectionstatechange = null;
      this.pc.onconnectionstatechange = null;
      this.pc.ondatachannel = null;
      try {
        this.pc.close();
      } catch {
        // ignore
      }
      this.pc = null;
    }
    this.pendingIceCandidates = [];
    this.remoteDescSet = false;
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    const sendPing = () => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.sendWs({ type: 'ping', clientTime: performance.now() });
      }
    };
    sendPing();
    this.pingTimer = window.setInterval(sendPing, 2000);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private sendWs(msg: ClientToServerMessage): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify(msg));
  }

  private patchState(partial: Partial<OnlineClientState>): void {
    this.state = { ...this.state, ...partial };
    this.callbacks.onStateChange?.({ ...this.state });
  }
}
