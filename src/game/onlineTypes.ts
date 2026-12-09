import type { ArenaId } from './arenas.ts';
import type { FighterId, ProjectileStyle } from './fighters.ts';
import type { RoundPhase, RoundWinner } from './rounds.ts';
import type { AttackMoveId, CombatAction } from './skeletalAnimator.ts';

export type OnlineSlot = 'p1' | 'p2';

export type OnlineTransportMode = 'connecting' | 'webrtc_p2p' | 'webrtc_turn' | 'ws_relay';

export type OnlineConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'waiting_opponent'
  | 'connected'
  | 'unstable'
  | 'reconnecting'
  | 'opponent_disconnected'
  | 'disconnected';

export type OnlineRoomPhase =
  | 'waiting'
  | 'selecting'
  | 'fighting'
  | 'paused'
  | 'match_over'
  | 'closed';

export interface IceServerEntry {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface ClientIceConfigResponse {
  iceServers: IceServerEntry[];
  turnConfigured: boolean;
  stunConfigured: boolean;
  wsPath: string;
}

export interface OnlinePlayerInputMask {
  l: boolean;
  r: boolean;
  j: boolean;
  s: boolean;
  kick: boolean;
  guard: boolean;
  special: boolean;
  dash: boolean;
  a: boolean;
}

export interface OnlineInputPacket {
  type: 'input';
  roomCode: string;
  playerId: string;
  slot: OnlineSlot;
  seq: number;
  round: 1 | 2 | 3;
  clientTime: number;
  input: OnlinePlayerInputMask;
}

export interface OnlineLobbyPlayerView {
  slot: OnlineSlot;
  playerId: string;
  name: string;
  fighterId: FighterId;
  ready: boolean;
  connected: boolean;
}

export interface OnlineRoomSnapshot {
  roomCode: string;
  phase: OnlineRoomPhase;
  arenaId: ArenaId;
  arenaLocked: boolean;
  createdAt: number;
  expiresAt: number;
  p1: OnlineLobbyPlayerView | null;
  p2: OnlineLobbyPlayerView | null;
  pauseReason: string | null;
  pausedBySlot: OnlineSlot | null;
  reconnectDeadlineAt: number | null;
  forfeitWinnerSlot: OnlineSlot | null;
}

export interface OnlineFighterSnapshot {
  slot: OnlineSlot;
  fighterId: FighterId;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  trailHp: number;
  inv: number;
  dash: number;
  dashCD: number;
  specialCD: number;
  guarding: boolean;
  guardSpark: number;
  flashHit: number;
  action: CombatAction;
  actionProgress: number;
  activeMoveId: AttackMoveId | null;
  activeMoveLabel: string;
  combo: number;
  score: number;
  holdingMachine: boolean;
  lastAckSeq: number;
}

export interface OnlineProjectileSnapshot {
  id: number;
  owner: OnlineSlot;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  glow: string;
  style: ProjectileStyle;
  size: number;
}

export interface OnlineMachineSnapshot {
  id: number;
  x: number;
}

export interface OnlineThrownMachineSnapshot {
  id: number;
  owner: OnlineSlot;
  x: number;
  y: number;
  r: number;
}

export interface OnlineCombatEvent {
  id: number;
  kind: 'hit' | 'block' | 'special' | 'dash' | 'pickup' | 'throw' | 'round_ko' | 'fight_start';
  slot: OnlineSlot;
  x: number;
  y: number;
  damage?: number;
  crit?: boolean;
  label?: string;
  color?: string;
}

export interface OnlineMatchSnapshot {
  tick: number;
  serverTime: number;
  roomCode: string;
  arenaId: ArenaId;
  currentRound: 1 | 2 | 3;
  roundPhase: RoundPhase;
  roundBannerProgress: number;
  p1Rounds: number;
  p2Rounds: number;
  lastRoundWinner: RoundWinner | null; // 'player' = p1, 'boss' = p2
  matchWinner: RoundWinner | null; // 'player' = p1, 'boss' = p2
  isTieBreaker: boolean;
  paused: boolean;
  pauseReason: string | null;
  reconnectDeadlineAt: number | null;
  p1: OnlineFighterSnapshot;
  p2: OnlineFighterSnapshot;
  projectiles: OnlineProjectileSnapshot[];
  machines: OnlineMachineSnapshot[];
  thrownMachines: OnlineThrownMachineSnapshot[];
  events: OnlineCombatEvent[];
}

export type ClientToServerMessage =
  | { type: 'create_room'; playerName: string }
  | { type: 'join_room'; roomCode: string; playerName: string }
  | { type: 'reconnect_room'; roomCode: string; playerId: string; reconnectToken: string }
  | { type: 'select_fighter'; fighterId: FighterId }
  | { type: 'set_ready'; ready: boolean }
  | { type: 'select_arena'; arenaId: ArenaId }
  | { type: 'start_match' }
  | { type: 'request_pause'; paused: boolean }
  | { type: 'request_rematch' }
  | { type: 'leave_room' }
  | { type: 'ping'; clientTime: number }
  | { type: 'rtc_signal'; signalType: 'offer' | 'answer' | 'ice'; payload: unknown }
  | OnlineInputPacket;

export type ServerToClientMessage =
  | {
      type: 'room_joined';
      slot: OnlineSlot;
      playerId: string;
      reconnectToken: string;
      room: OnlineRoomSnapshot;
    }
  | { type: 'room_state'; room: OnlineRoomSnapshot }
  | { type: 'match_snapshot'; snapshot: OnlineMatchSnapshot }
  | { type: 'opponent_input_hint'; packet: OnlineInputPacket }
  | { type: 'rtc_signal'; fromSlot: OnlineSlot; signalType: 'offer' | 'answer' | 'ice'; payload: unknown }
  | { type: 'pong'; clientTime: number; serverTime: number }
  | { type: 'error'; code: string; message: string }
  | { type: 'room_closed'; reason: string };

export const ONLINE_PROTOCOL_LIMITS = {
  MAX_PLAYERS_PER_ROOM: 2,
  MAX_NAME_LENGTH: 18,
  ROOM_CODE_PREFIX: 'AM',
  MAX_INPUT_PACKETS_PER_SEC: 90,
  MAX_CONTROL_MESSAGES_PER_SEC: 30,
  INPUT_ROUND_TOLERANCE: true,
} as const;

export function emptyInputMask(): OnlinePlayerInputMask {
  return {
    l: false,
    r: false,
    j: false,
    s: false,
    kick: false,
    guard: false,
    special: false,
    dash: false,
    a: false,
  };
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
}

export function sanitizePlayerName(raw: string | undefined | null, fallback: string): string {
  const cleaned = (raw ?? '')
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, ONLINE_PROTOCOL_LIMITS.MAX_NAME_LENGTH);
  return cleaned.length >= 2 ? cleaned : fallback;
}
