import type { ArenaId } from '../src/game/arenas.ts';
import type { FighterId, ProjectileStyle } from '../src/game/fighters.ts';
import {
  ONLINE_FIGHTER_SPECS,
  ONLINE_MOVE_CATALOG,
  type OnlineFighterSpec,
} from '../src/game/onlineCombatCatalog.ts';
import {
  emptyInputMask,
  type OnlineCombatEvent,
  type OnlineFighterSnapshot,
  type OnlineInputPacket,
  type OnlineMatchSnapshot,
  type OnlinePlayerInputMask,
  type OnlineSlot,
} from '../src/game/onlineTypes.ts';
import {
  advanceToNextRound,
  beginRoundFight,
  createInitialRoundState,
  resolveRoundWinner,
  type RoundMatchState,
} from '../src/game/rounds.ts';
import type { AttackMoveId, CombatAction, MoveDefinition } from '../src/game/skeletalAnimator.ts';

export const LOGICAL_W = 800;
export const GROUND_Y = 340;
export const PLATFORMS = [
  { x: 130, y: 262, w: 110 },
  { x: 310, y: 200, w: 110 },
];

type ComboInputKind = 'punch' | 'kick' | 'special' | 'grab';

interface ServerAnimState {
  activeMove: AttackMoveId | null;
  moveFrame: number;
  moveDuration: number;
  hitTriggered: boolean;
  bufferedInput: ComboInputKind | null;
  comboStep: number;
  comboWindow: number;
  lastMove: AttackMoveId | null;
  reaction: 'hit_head' | 'hit_body' | 'hit_heavy' | 'land' | 'dodge_fwd' | 'dodge_back' | 'roll' | null;
  reactionFrame: number;
  reactionDuration: number;
  activeLabel: string;
  labelTimer: number;
}

interface FighterSimState {
  slot: OnlineSlot;
  fighterId: FighterId;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  trailHp: number;
  onGround: boolean;
  inv: number;
  cd: number;
  dash: number;
  dashCD: number;
  specialCD: number;
  postDashTimer: number;
  guardSpark: number;
  flashHit: number;
  holdingMachine: boolean;
  combo: number;
  comboTimer: number;
  score: number;
  anim: ServerAnimState;
  keys: OnlinePlayerInputMask;
  prevKeys: OnlinePlayerInputMask;
  lastAckSeq: number;
}

interface SimProjectile {
  id: number;
  owner: OnlineSlot;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  color: string;
  glow: string;
  style: ProjectileStyle;
  size: number;
  life: number;
  dead: boolean;
}

interface SimMachine {
  id: number;
  x: number;
  life: number;
}

interface SimThrownMachine {
  id: number;
  owner: OnlineSlot;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dead: boolean;
}

function createAnimState(): ServerAnimState {
  return {
    activeMove: null,
    moveFrame: 0,
    moveDuration: 0,
    hitTriggered: false,
    bufferedInput: null,
    comboStep: 0,
    comboWindow: 0,
    lastMove: null,
    reaction: null,
    reactionFrame: 0,
    reactionDuration: 0,
    activeLabel: '',
    labelTimer: 0,
  };
}

function resolveNextMoveServer(
  state: ServerAnimState,
  input: ComboInputKind,
  opts: {
    fighterId: FighterId;
    crouching: boolean;
    inAir: boolean;
    closeRange: boolean;
  }
): AttackMoveId {
  if (input === 'special') return 'special';
  if (input === 'grab') return 'grab';
  const prev = state.activeMove ?? (state.comboWindow > 0 ? state.lastMove : null);

  if (input === 'punch') {
    if (opts.crouching) return 'uppercut';
    if (!prev || state.comboStep === 0) return 'jab';
    if (prev === 'jab') return 'cross';
    if (prev === 'cross') {
      if (
        opts.fighterId === 'mestre_do_boxe' ||
        opts.fighterId === 'guerreiro_da_selva' ||
        opts.fighterId === 'guerreiro_jaguar'
      ) {
        return 'uppercut';
      }
      return 'hook';
    }
    if (prev === 'hook') return 'uppercut';
    if (prev === 'front_kick' || prev === 'low_kick') return 'cross';
    if (prev === 'knee') return 'uppercut';
    return 'jab';
  }

  if (opts.crouching) return 'low_kick';
  if (opts.inAir) return 'high_kick';
  if (!prev || state.comboStep === 0) {
    return opts.closeRange && opts.fighterId === 'guerreiro_da_selva' ? 'knee' : 'front_kick';
  }
  if (prev === 'jab') return opts.closeRange ? 'knee' : 'front_kick';
  if (prev === 'cross' || prev === 'front_kick' || prev === 'low_kick') {
    return opts.closeRange ? 'knee' : 'side_kick';
  }
  if (prev === 'side_kick' || prev === 'hook' || prev === 'knee') {
    return opts.fighterId === 'mestra_artes_marciais' ||
      opts.fighterId === 'guerreiro_jaguar' ||
      opts.fighterId === 'rhallison'
      ? 'spin_kick'
      : 'high_kick';
  }
  return 'front_kick';
}

function startMoveServer(
  state: ServerAnimState,
  moveId: AttackMoveId,
  speedBonusFrames = 0,
  customLabel?: string
): MoveDefinition {
  const def = ONLINE_MOVE_CATALOG[moveId];
  const duration = Math.max(10, def.duration - speedBonusFrames);
  const chaining = state.activeMove !== null || state.comboWindow > 0;
  state.activeMove = moveId;
  state.moveFrame = 0;
  state.moveDuration = duration;
  state.hitTriggered = false;
  state.bufferedInput = null;
  state.comboStep = chaining ? Math.min(4, state.comboStep + 1) : 1;
  state.comboWindow = 22;
  state.lastMove = moveId;
  state.reaction = null;
  state.reactionFrame = 0;
  state.reactionDuration = 0;
  state.activeLabel = customLabel ?? def.label;
  state.labelTimer = Math.max(24, duration + 10);
  return def;
}

function triggerReactionServer(
  state: ServerAnimState,
  reaction: NonNullable<ServerAnimState['reaction']>,
  duration: number
): void {
  if (reaction === 'hit_head' || reaction === 'hit_body' || reaction === 'hit_heavy') {
    state.activeMove = null;
    state.bufferedInput = null;
    state.comboStep = 0;
    state.comboWindow = 0;
  }
  state.reaction = reaction;
  state.reactionFrame = 0;
  state.reactionDuration = duration;
}

function stepAnimServer(
  state: ServerAnimState,
  opts: {
    fighterId: FighterId;
    crouching: boolean;
    inAir: boolean;
    closeRange: boolean;
    speedBonusFrames: number;
    specialLabel: string;
  }
): MoveDefinition | null {
  let hitNow: MoveDefinition | null = null;
  if (state.labelTimer > 0) {
    state.labelTimer--;
    if (state.labelTimer === 0) state.activeLabel = '';
  }
  if (state.reaction) {
    state.reactionFrame++;
    if (state.reactionFrame >= state.reactionDuration) {
      state.reaction = null;
      state.reactionFrame = 0;
      state.reactionDuration = 0;
    }
  }
  if (state.activeMove) {
    const def = ONLINE_MOVE_CATALOG[state.activeMove];
    state.moveFrame++;
    const scaledHitFrame = Math.min(
      state.moveDuration - 2,
      Math.max(2, Math.round((def.hitFrame / def.duration) * state.moveDuration))
    );
    if (!state.hitTriggered && state.moveFrame >= scaledHitFrame) {
      state.hitTriggered = true;
      hitNow = def;
    }
    const scaledCancel = Math.max(
      scaledHitFrame + 1,
      Math.round((def.cancelStart / def.duration) * state.moveDuration)
    );
    if (state.bufferedInput && state.moveFrame >= scaledCancel) {
      const nextId = resolveNextMoveServer(state, state.bufferedInput, opts);
      startMoveServer(
        state,
        nextId,
        opts.speedBonusFrames,
        nextId === 'special' ? opts.specialLabel : undefined
      );
      return hitNow;
    }
    if (state.moveFrame >= state.moveDuration) {
      state.activeMove = null;
      state.moveFrame = 0;
      state.moveDuration = 0;
      state.hitTriggered = false;
      state.comboWindow = 20;
    }
  } else if (state.comboWindow > 0) {
    state.comboWindow--;
    if (state.comboWindow === 0) {
      state.comboStep = 0;
      state.lastMove = null;
    }
  }
  return hitNow;
}

function resolveVisualServer(
  f: FighterSimState,
  isVictory: boolean,
  isDefeat: boolean
): { action: CombatAction; progress: number; activeMoveId: AttackMoveId | null } {
  if (isDefeat) return { action: 'defeat', progress: 1, activeMoveId: null };
  if (isVictory) return { action: 'victory', progress: 0.5, activeMoveId: null };
  const s = f.anim;
  if (s.reaction === 'hit_head' || s.reaction === 'hit_body' || s.reaction === 'hit_heavy') {
    return {
      action: s.reaction,
      progress: s.reactionFrame / Math.max(1, s.reactionDuration),
      activeMoveId: null,
    };
  }
  if (s.reaction === 'roll' || s.reaction === 'dodge_fwd' || s.reaction === 'dodge_back') {
    return {
      action: s.reaction,
      progress: s.reactionFrame / Math.max(1, s.reactionDuration),
      activeMoveId: null,
    };
  }
  if (s.activeMove) {
    return {
      action: s.activeMove,
      progress: s.moveFrame / Math.max(1, s.moveDuration),
      activeMoveId: s.activeMove,
    };
  }
  if (!f.onGround) {
    return { action: f.vy < 0 ? 'jump_rise' : 'jump_fall', progress: 0.5, activeMoveId: null };
  }
  if (s.reaction === 'land') {
    return {
      action: 'land',
      progress: s.reactionFrame / Math.max(1, s.reactionDuration),
      activeMoveId: null,
    };
  }
  const guarding = f.onGround && f.keys.guard && !f.holdingMachine && f.dash <= 0 && !s.activeMove;
  if (guarding) return { action: 'guard', progress: 0.5, activeMoveId: null };
  const speed = Math.abs(f.vx);
  if (speed > 3.1) return { action: 'run', progress: 0.5, activeMoveId: null };
  if (speed > 0.25) return { action: 'walk', progress: 0.5, activeMoveId: null };
  if (f.maxHp > 0 && f.hp / f.maxHp <= 0.25) {
    return { action: 'tired', progress: 0.5, activeMoveId: null };
  }
  return { action: 'idle', progress: 0.5, activeMoveId: null };
}

export class AuthoritativeOnlineMatch {
  public readonly roomCode: string;
  public arenaId: ArenaId;
  public roundState: RoundMatchState;
  public tick = 0;
  public paused = false;
  public pauseReason: string | null = null;
  public reconnectDeadlineAt: number | null = null;

  private p1: FighterSimState;
  private p2: FighterSimState;
  private projectiles: SimProjectile[] = [];
  private machines: SimMachine[] = [];
  private thrownMachines: SimThrownMachine[] = [];
  private events: OnlineCombatEvent[] = [];
  private nextEntityId = 1;
  private roundBannerTimer = 95;
  private roundBannerDuration = 95;
  private machineSpawnTimer = 260;

  constructor(params: {
    roomCode: string;
    arenaId: ArenaId;
    p1: { name: string; fighterId: FighterId };
    p2: { name: string; fighterId: FighterId };
  }) {
    this.roomCode = params.roomCode;
    this.arenaId = params.arenaId;
    this.roundState = createInitialRoundState();
    this.p1 = this.createFighterState('p1', params.p1.name, params.p1.fighterId);
    this.p2 = this.createFighterState('p2', params.p2.name, params.p2.fighterId);
  }

  private createFighterState(slot: OnlineSlot, name: string, fighterId: FighterId): FighterSimState {
    const spec = ONLINE_FIGHTER_SPECS[fighterId] ?? ONLINE_FIGHTER_SPECS.guerreiro_jaguar;
    const maxHp = 85 + spec.stats.resistance * 7; // 127..155 HP balanced for Best-of-3 1v1
    return {
      slot,
      fighterId: spec.id,
      name,
      x: slot === 'p1' ? 110 : 668,
      y: GROUND_Y - 36,
      w: 22,
      h: 36,
      vx: 0,
      vy: 0,
      facing: slot === 'p1' ? 1 : -1,
      hp: maxHp,
      maxHp,
      trailHp: maxHp,
      onGround: true,
      inv: 0,
      cd: 0,
      dash: 0,
      dashCD: 0,
      specialCD: 0,
      postDashTimer: 0,
      guardSpark: 0,
      flashHit: 0,
      holdingMachine: false,
      combo: 0,
      comboTimer: 0,
      score: 0,
      anim: createAnimState(),
      keys: emptyInputMask(),
      prevKeys: emptyInputMask(),
      lastAckSeq: 0,
    };
  }

  private resetForNewRound(): void {
    const p1Score = this.p1.score;
    const p2Score = this.p2.score;
    const p1Ack = this.p1.lastAckSeq;
    const p2Ack = this.p2.lastAckSeq;
    this.p1 = this.createFighterState('p1', this.p1.name, this.p1.fighterId);
    this.p2 = this.createFighterState('p2', this.p2.name, this.p2.fighterId);
    this.p1.score = p1Score;
    this.p2.score = p2Score;
    this.p1.lastAckSeq = p1Ack;
    this.p2.lastAckSeq = p2Ack;
    this.projectiles = [];
    this.machines = [];
    this.thrownMachines = [];
    this.machineSpawnTimer = 240;
  }

  public applyInputPacket(slot: OnlineSlot, packet: OnlineInputPacket): boolean {
    const fighter = slot === 'p1' ? this.p1 : this.p2;
    if (packet.seq <= fighter.lastAckSeq) {
      return false; // Duplicate or out-of-order input packet safely discarded
    }
    if (
      this.roundState.roundPhase === 'fighting' &&
      packet.round !== this.roundState.currentRound
    ) {
      return false; // Stale input from previous round rejected
    }

    fighter.lastAckSeq = packet.seq;
    fighter.keys = {
      l: Boolean(packet.input.l),
      r: Boolean(packet.input.r),
      j: Boolean(packet.input.j),
      s: Boolean(packet.input.s),
      kick: Boolean(packet.input.kick),
      guard: Boolean(packet.input.guard),
      special: Boolean(packet.input.special),
      dash: Boolean(packet.input.dash),
      a: Boolean(packet.input.a),
    };
    return true;
  }

  public forceForfeit(winnerSlot: OnlineSlot): void {
    if (this.roundState.matchWinner !== null) return;
    const roundWinner = winnerSlot === 'p1' ? 'player' : 'boss';
    while (this.roundState.matchWinner === null) {
      if (this.roundState.roundPhase === 'round_intro') {
        this.roundState = beginRoundFight(this.roundState);
      }
      if (this.roundState.roundPhase === 'fighting') {
        this.roundState = resolveRoundWinner(this.roundState, roundWinner);
      }
      if (this.roundState.roundPhase === 'round_end') {
        this.roundState = advanceToNextRound(this.roundState);
      }
    }
    this.roundBannerDuration = 120;
    this.roundBannerTimer = 120;
    this.paused = false;
    this.pauseReason = null;
    this.reconnectDeadlineAt = null;
  }

  public stepFrame(): boolean {
    if (this.paused) return false;
    this.tick++;
    let hasCriticalEvent = false;

    for (const f of [this.p1, this.p2]) {
      if (f.trailHp > f.hp) {
        f.trailHp = Math.max(f.hp, f.trailHp - Math.max(0.35, (f.trailHp - f.hp) * 0.08));
      }
    }

    if (this.roundState.roundPhase === 'round_intro') {
      if (this.roundBannerTimer > 0) this.roundBannerTimer--;
      if (this.roundBannerTimer <= 0) {
        this.roundState = beginRoundFight(this.roundState);
        this.pushEvent({
          kind: 'fight_start',
          slot: 'p1',
          x: LOGICAL_W / 2,
          y: 165,
          label: 'LUTE!',
          color: '#ffe57a',
        });
        hasCriticalEvent = true;
      }
      this.syncPrevKeys();
      return hasCriticalEvent;
    }

    if (this.roundState.roundPhase === 'round_end') {
      if (this.roundBannerTimer > 0) this.roundBannerTimer--;
      if (this.roundBannerTimer <= 0) {
        this.roundState = advanceToNextRound(this.roundState);
        this.resetForNewRound();
        this.roundBannerDuration = 95;
        this.roundBannerTimer = 95;
        hasCriticalEvent = true;
      }
      this.syncPrevKeys();
      return hasCriticalEvent;
    }

    if (this.roundState.roundPhase === 'match_end') {
      if (this.roundBannerTimer > 0) this.roundBannerTimer--;
      this.syncPrevKeys();
      return false;
    }

    // Active Fighting Frame
    if (this.stepFighter(this.p1, this.p2)) hasCriticalEvent = true;
    if (this.stepFighter(this.p2, this.p1)) hasCriticalEvent = true;

    // Juice machine spawning
    this.machineSpawnTimer--;
    if (
      this.machineSpawnTimer <= 0 &&
      this.machines.length === 0 &&
      !this.p1.holdingMachine &&
      !this.p2.holdingMachine
    ) {
      this.machines.push({
        id: this.nextEntityId++,
        x: 180 + Math.random() * 440,
        life: 620,
      });
      this.machineSpawnTimer = 680 + Math.floor(Math.random() * 260);
    }
    for (const m of this.machines) m.life--;
    this.machines = this.machines.filter((m) => m.life > 0);

    // Projectiles simulation & hit resolution
    for (const pr of this.projectiles) {
      pr.x += pr.vx;
      pr.y += pr.vy;
      pr.life++;
      const target = pr.owner === 'p1' ? this.p2 : this.p1;
      const attacker = pr.owner === 'p1' ? this.p1 : this.p2;
      const tx = target.x + target.w / 2;
      const ty = target.y - 10;
      if (Math.abs(pr.x - tx) < 28 && Math.abs(pr.y - ty) < 58) {
        pr.dead = true;
        if (this.applyHit(attacker, target, pr.damage, false, pr.x, pr.y, 'hit_body')) {
          hasCriticalEvent = true;
        }
      }
    }
    this.projectiles = this.projectiles.filter(
      (pr) => !pr.dead && pr.x > -30 && pr.x < LOGICAL_W + 30 && pr.y > -40 && pr.y < GROUND_Y + 20
    );

    // Thrown juice machines
    for (const tm of this.thrownMachines) {
      tm.vy += 0.28;
      tm.x += tm.vx;
      tm.y += tm.vy;
      tm.r += 0.24;
      const target = tm.owner === 'p1' ? this.p2 : this.p1;
      const attacker = tm.owner === 'p1' ? this.p1 : this.p2;
      const tx = target.x + target.w / 2;
      if (Math.abs(tm.x - tx) < 36 && tm.y > target.y - 68 && tm.y < target.y + target.h + 12) {
        tm.dead = true;
        if (this.applyHit(attacker, target, 24, true, tm.x, tm.y, 'hit_heavy')) {
          hasCriticalEvent = true;
        }
      } else if (tm.y > GROUND_Y) {
        tm.dead = true;
      }
    }
    this.thrownMachines = this.thrownMachines.filter((tm) => !tm.dead);

    this.syncPrevKeys();
    return hasCriticalEvent;
  }

  private syncPrevKeys(): void {
    this.p1.prevKeys = { ...this.p1.keys };
    this.p2.prevKeys = { ...this.p2.keys };
  }

  private justPressed(f: FighterSimState, key: keyof OnlinePlayerInputMask): boolean {
    return f.keys[key] && !f.prevKeys[key];
  }

  private stepFighter(f: FighterSimState, opp: FighterSimState): boolean {
    let critical = false;
    const spec: OnlineFighterSpec =
      ONLINE_FIGHTER_SPECS[f.fighterId] ?? ONLINE_FIGHTER_SPECS.guerreiro_jaguar;

    if (f.comboTimer > 0) {
      f.comboTimer--;
      if (f.comboTimer === 0) f.combo = 0;
    }
    if (f.dashCD > 0) f.dashCD--;
    if (f.specialCD > 0) f.specialCD--;
    if (f.postDashTimer > 0) f.postDashTimer--;
    if (f.guardSpark > 0) f.guardSpark--;
    if (f.flashHit > 0) f.flashHit--;
    if (f.inv > 0) f.inv--;
    if (f.cd > 0) f.cd--;

    const mv = (f.keys.r ? 1 : 0) - (f.keys.l ? 1 : 0);
    const isGuarding = f.onGround && f.keys.guard && !f.holdingMachine && f.dash <= 0 && !f.anim.activeMove;
    if (mv !== 0 && f.dash <= 0 && !f.anim.activeMove) {
      f.facing = mv as 1 | -1;
    }

    if (this.justPressed(f, 'dash') && f.dashCD <= 0) {
      const oppDir = opp.x >= f.x ? 1 : -1;
      const dodgingBack = mv !== 0 && mv !== oppDir;
      f.dash = 12;
      f.dashCD = spec.combat.dashCooldown;
      f.inv = Math.max(f.inv, 14);
      if (spec.combat.postDashBurst) f.postDashTimer = 34;
      triggerReactionServer(
        f.anim,
        dodgingBack ? 'dodge_back' : spec.combat.canRoll ? 'roll' : 'dodge_fwd',
        14
      );
      this.pushEvent({
        kind: 'dash',
        slot: f.slot,
        x: f.x + f.w / 2,
        y: f.y + 18,
        color: spec.accentColor,
      });
    }

    const baseMoveSpeed = f.holdingMachine
      ? Math.min(2.7, spec.combat.moveSpeed * 0.6)
      : isGuarding
        ? spec.combat.moveSpeed * 0.22
        : f.anim.activeMove
          ? spec.combat.moveSpeed * 0.45
          : spec.combat.moveSpeed;

    let nextVx = f.dash > 0 ? f.facing * spec.combat.dashSpeed : mv * baseMoveSpeed;
    if (
      f.dash > 0 &&
      (f.anim.activeMove === 'special' || f.anim.activeMove === 'grab')
    ) {
      const myCenter = f.x + f.w / 2;
      const oppCenterNow = opp.x + opp.w / 2;
      const deltaToOpp = (oppCenterNow - myCenter) * f.facing;
      if (deltaToOpp <= 36) {
        nextVx = 0;
      } else if (Math.abs(nextVx) > deltaToOpp - 34) {
        nextVx = f.facing * Math.max(0, deltaToOpp - 34);
      }
    }
    f.vx = nextVx;
    if (f.dash > 0) f.dash--;

    const wasOnGround = f.onGround;
    if (this.justPressed(f, 'j') && f.onGround) {
      f.vy = spec.combat.jumpVelocity;
      f.onGround = false;
    }

    f.vy += 0.6;
    f.x = Math.max(16, Math.min(LOGICAL_W - f.w - 16, f.x + f.vx));
    const prevBottom = f.y + f.h;
    f.y += f.vy;
    f.onGround = false;

    if (f.y + f.h >= GROUND_Y) {
      f.y = GROUND_Y - f.h;
      f.vy = 0;
      f.onGround = true;
    }
    for (const p of PLATFORMS) {
      if (
        f.vy >= 0 &&
        prevBottom <= p.y + 1 &&
        f.y + f.h >= p.y &&
        f.x + f.w > p.x &&
        f.x < p.x + p.w
      ) {
        f.y = p.y - f.h;
        f.vy = 0;
        f.onGround = true;
      }
    }
    if (!wasOnGround && f.onGround && !f.anim.activeMove) {
      triggerReactionServer(f.anim, 'land', 9);
    }

    const pxCenter = f.x + f.w / 2;
    const oppCenter = opp.x + opp.w / 2;
    const distToOpp = Math.abs(pxCenter - oppCenter);
    const closeRange = distToOpp < 105;
    const speedBonusFrames = spec.stats.speed >= 9 ? 1 : 0;

    if (!f.holdingMachine) {
      const animOpts = {
        fighterId: f.fighterId,
        crouching: f.keys.guard && f.onGround,
        inAir: !f.onGround,
        closeRange,
      };
      if (this.justPressed(f, 'special') && f.specialCD <= 0) {
        f.facing = oppCenter >= pxCenter ? 1 : -1;
        const doGrab = closeRange && (f.keys.guard || (f.fighterId === 'guerreiro_jaguar' && distToOpp < 84));
        const specMove: AttackMoveId = doGrab ? 'grab' : 'special';
        const specLabel = doGrab ? 'AGARRAMENTO!' : spec.combat.specialName.toUpperCase();
        if (f.anim.activeMove) {
          f.anim.bufferedInput = doGrab ? 'grab' : 'special';
        } else {
          startMoveServer(f.anim, specMove, 0, specLabel);
        }
        f.specialCD = doGrab ? 110 : 155;
        f.dash = Math.max(f.dash, doGrab ? 5 : 8);
        f.inv = Math.max(f.inv, 12);
        this.pushEvent({
          kind: 'special',
          slot: f.slot,
          x: pxCenter,
          y: f.y - 24,
          label: specLabel,
          color: spec.accentColor,
        });
      } else if (this.justPressed(f, 'kick') || (f.keys.kick && !f.anim.activeMove && f.cd <= 0)) {
        if (f.anim.activeMove) {
          f.anim.bufferedInput = 'kick';
        } else {
          startMoveServer(f.anim, resolveNextMoveServer(f.anim, 'kick', animOpts), speedBonusFrames);
        }
      } else if (this.justPressed(f, 's') || (f.keys.s && !f.anim.activeMove && f.cd <= 0)) {
        if (f.anim.activeMove) {
          f.anim.bufferedInput = 'punch';
        } else {
          startMoveServer(f.anim, resolveNextMoveServer(f.anim, 'punch', animOpts), speedBonusFrames);
        }
      }
    }

    const hitNow = stepAnimServer(f.anim, {
      fighterId: f.fighterId,
      crouching: f.keys.guard && f.onGround,
      inAir: !f.onGround,
      closeRange,
      speedBonusFrames,
      specialLabel: spec.combat.specialName.toUpperCase(),
    });

    if (hitNow && !f.holdingMachine) {
      if (this.executeStrike(f, opp, hitNow, spec)) critical = true;
    }

    if (this.justPressed(f, 'a')) {
      if (f.holdingMachine) {
        f.holdingMachine = false;
        this.thrownMachines.push({
          id: this.nextEntityId++,
          owner: f.slot,
          x: pxCenter,
          y: f.y - 14,
          vx: f.facing * 9,
          vy: -8,
          r: 0,
          dead: false,
        });
        startMoveServer(f.anim, 'cross', 2, 'ARREMESSO!');
        this.pushEvent({ kind: 'throw', slot: f.slot, x: pxCenter, y: f.y - 14 });
      } else {
        const mIdx = this.machines.findIndex(
          (m) => Math.abs(m.x - pxCenter) < 46 && f.y + f.h >= GROUND_Y - 45
        );
        if (mIdx >= 0) {
          this.machines.splice(mIdx, 1);
          f.holdingMachine = true;
          this.pushEvent({
            kind: 'pickup',
            slot: f.slot,
            x: pxCenter,
            y: f.y - 20,
            label: 'ARREMESSE!',
            color: '#7cf7e4',
          });
        } else if (closeRange && !f.anim.activeMove && f.specialCD <= 25) {
          f.facing = oppCenter >= pxCenter ? 1 : -1;
          startMoveServer(f.anim, 'grab', 0, 'AGARRAMENTO!');
          f.specialCD = 95;
        }
      }
    }

    return critical;
  }

  private executeStrike(
    attacker: FighterSimState,
    defender: FighterSimState,
    move: MoveDefinition,
    spec: OnlineFighterSpec
  ): boolean {
    let critical = false;
    const ax = attacker.x + attacker.w / 2;
    const ay = attacker.y + 10;
    const bx = attacker.x + (attacker.facing > 0 ? attacker.w + 8 : -8);
    const by =
      move.id === 'low_kick'
        ? attacker.y + 26
        : move.id === 'high_kick' || move.id === 'uppercut'
          ? attacker.y - 6
          : ay;
    const baseDmg =
      (1 + spec.combat.damageBonus + (!attacker.onGround ? spec.combat.aerialDamageBonus : 0)) *
      move.damageMult;

    attacker.cd = Math.max(4, spec.combat.fireCooldown);

    const dx = defender.x + defender.w / 2;
    const facingDefender = attacker.facing === (dx >= ax ? 1 : -1);
    const inMeleeRange =
      facingDefender &&
      Math.abs(dx - ax) <= move.reach + 28 &&
      Math.abs(ay - (defender.y + 10)) < 96;

    if (inMeleeRange) {
      const meleeDmg = Math.max(4, Math.round(baseDmg * 5.2));
      const isHeavyFinisher =
        move.id === 'special' ||
        move.id === 'grab' ||
        move.id === 'uppercut' ||
        move.id === 'spin_kick' ||
        attacker.anim.comboStep >= 3;
      const hitX = dx - attacker.facing * 14;
      const hitY = move.hitReaction === 'hit_head' ? defender.y - 30 : defender.y - 6;

      if (this.applyHit(attacker, defender, meleeDmg, isHeavyFinisher, hitX, hitY, move.hitReaction)) {
        critical = true;
      }
      defender.x = Math.max(24, Math.min(LOGICAL_W - defender.w - 24, defender.x + attacker.facing * move.knockback));
    }

    if (move.firesProjectile && !inMeleeRange) {
      const shotStyle =
        move.isKick && spec.combat.projectileStyle !== 'jaguar_claw'
          ? 'crescent_kick'
          : spec.combat.projectileStyle;
      const shotSize =
        move.id === 'special'
          ? 1.65
          : shotStyle === 'jungle_heavy' || shotStyle === 'jaguar_claw'
            ? 1.38
            : shotStyle === 'boxer_shock' || shotStyle === 'crescent_kick'
              ? 1.24
              : 1;
      const projDmg = Math.max(2, Math.round(baseDmg * 3.1));

      this.projectiles.push({
        id: this.nextEntityId++,
        owner: attacker.slot,
        x: bx,
        y: by,
        vx: attacker.facing * (spec.combat.projectileSpeed + (move.id === 'special' ? 2.2 : 0)),
        vy: 0,
        damage: projDmg,
        color: spec.combat.projectileColor,
        glow: spec.combat.projectileGlow,
        style: shotStyle,
        size: shotSize,
        life: 0,
        dead: false,
      });

      if (move.id === 'special') {
        for (const vyOff of [-1.7, 1.7]) {
          this.projectiles.push({
            id: this.nextEntityId++,
            owner: attacker.slot,
            x: bx - attacker.facing * 6,
            y: by + vyOff * 6,
            vx: attacker.facing * (spec.combat.projectileSpeed + 1.4),
            vy: vyOff,
            damage: Math.max(2, Math.round(projDmg * 0.65)),
            color: spec.secondaryColor,
            glow: spec.accentColor,
            style: shotStyle,
            size: 1.25,
            life: 0,
            dead: false,
          });
        }
      }

      if (spec.combat.postDashBurst && attacker.postDashTimer > 0) {
        attacker.postDashTimer = 0;
        this.projectiles.push({
          id: this.nextEntityId++,
          owner: attacker.slot,
          x: bx - attacker.facing * 10,
          y: by - 10,
          vx: attacker.facing * (spec.combat.projectileSpeed + 1.6),
          vy: 0,
          damage: Math.max(2, Math.round(projDmg * 0.9)),
          color: spec.secondaryColor,
          glow: spec.accentColor,
          style: 'twin_bolt',
          size: 1.15,
          life: 0,
          dead: false,
        });
      }
    }

    return critical;
  }

  private applyHit(
    attacker: FighterSimState,
    defender: FighterSimState,
    rawDmg: number,
    crit: boolean,
    hitX: number,
    hitY: number,
    reaction: 'hit_head' | 'hit_body' | 'hit_heavy'
  ): boolean {
    if (this.roundState.roundPhase !== 'fighting') return false;
    if (defender.inv > 0) return false;

    const defenderSpec = ONLINE_FIGHTER_SPECS[defender.fighterId] ?? ONLINE_FIGHTER_SPECS.guerreiro_jaguar;
    const activeGuard =
      defender.onGround &&
      defender.keys.guard &&
      !defender.holdingMachine &&
      !defender.anim.activeMove;

    let applied = Math.max(1, Math.round(rawDmg));
    if (activeGuard) {
      defender.guardSpark = 18;
      applied = rawDmg <= 4 ? 0 : Math.max(1, Math.floor(rawDmg * (defenderSpec.combat.guardDefense ? 0.2 : 0.35)));
      defender.inv = applied === 0 ? 18 : 26;
      defender.x = Math.max(16, Math.min(LOGICAL_W - defender.w - 16, defender.x - defender.facing * 8));
      this.pushEvent({
        kind: 'block',
        slot: defender.slot,
        x: hitX,
        y: hitY,
        damage: applied,
        label: applied === 0 ? 'BLOQUEIO!' : `GUARDA! -${applied}`,
        color: '#ffe588',
      });
      if (applied === 0) return true;
    }

    defender.hp = Math.max(0, defender.hp - applied);
    defender.flashHit = crit ? 14 : 7;
    defender.inv = crit ? 22 : 12;
    triggerReactionServer(defender.anim, crit ? 'hit_heavy' : reaction, crit ? 18 : 11);

    attacker.combo++;
    attacker.comboTimer = 140;
    const mult = 1 + Math.min(2, Math.floor(attacker.combo / 6) * 0.25);
    attacker.score += Math.round((crit ? 350 : 30 * applied) * mult);

    this.pushEvent({
      kind: 'hit',
      slot: defender.slot,
      x: hitX,
      y: hitY,
      damage: applied,
      crit,
      label: crit ? `CRÍTICO! -${applied}` : `-${applied}`,
      color: crit ? '#ffd954' : '#ff5c74',
    });

    if (defender.hp <= 0) {
      const winner = attacker.slot === 'p1' ? 'player' : 'boss';
      this.roundState = resolveRoundWinner(this.roundState, winner);
      this.projectiles = [];
      this.thrownMachines = [];
      this.p1.vx = 0;
      this.p2.vx = 0;
      this.p1.vy = 0;
      this.p2.vy = 0;
      const matchWon = this.roundState.roundPhase === 'match_end';
      const dur = matchWon ? 155 : this.roundState.isTieBreaker ? 135 : 105;
      this.roundBannerDuration = dur;
      this.roundBannerTimer = dur;
      attacker.score += matchWon ? 1000 : 500;
      this.pushEvent({
        kind: 'round_ko',
        slot: attacker.slot,
        x: defender.x + defender.w / 2,
        y: defender.y - 20,
        label: matchWon ? 'VITÓRIA FINAL!' : 'K.O.!',
        color: '#f4c553',
      });
    }
    return true;
  }

  private pushEvent(ev: Omit<OnlineCombatEvent, 'id'>): void {
    this.events.push({ id: this.nextEntityId++, ...ev });
    if (this.events.length > 24) {
      this.events.splice(0, this.events.length - 24);
    }
  }

  private buildFighterSnapshot(f: FighterSimState, opp: FighterSimState): OnlineFighterSnapshot {
    const isP1 = f.slot === 'p1';
    const roundWinnerSlot: OnlineSlot | null =
      this.roundState.roundPhase === 'match_end'
        ? this.roundState.matchWinner === 'player'
          ? 'p1'
          : 'p2'
        : this.roundState.roundPhase === 'round_end'
          ? this.roundState.lastRoundWinner === 'player'
            ? 'p1'
            : 'p2'
          : null;
    const isVictory = roundWinnerSlot === f.slot;
    const isDefeat = f.hp <= 0 || (roundWinnerSlot !== null && roundWinnerSlot === opp.slot);
    const visual = resolveVisualServer(f, isVictory, isDefeat);
    const guarding =
      f.onGround && f.keys.guard && !f.holdingMachine && f.dash <= 0 && !f.anim.activeMove;

    return {
      slot: isP1 ? 'p1' : 'p2',
      fighterId: f.fighterId,
      name: f.name,
      x: Math.round(f.x * 10) / 10,
      y: Math.round(f.y * 10) / 10,
      vx: Math.round(f.vx * 10) / 10,
      vy: Math.round(f.vy * 10) / 10,
      facing: f.facing,
      hp: Math.ceil(f.hp),
      maxHp: f.maxHp,
      trailHp: Math.ceil(f.trailHp),
      inv: f.inv,
      dash: f.dash,
      dashCD: f.dashCD,
      specialCD: f.specialCD,
      guarding,
      guardSpark: f.guardSpark,
      flashHit: f.flashHit,
      action: visual.action,
      actionProgress: Number(visual.progress.toFixed(3)),
      activeMoveId: visual.activeMoveId,
      activeMoveLabel: f.anim.activeLabel,
      combo: f.combo,
      score: f.score,
      holdingMachine: f.holdingMachine,
      lastAckSeq: f.lastAckSeq,
    };
  }

  public drainEvents(): OnlineCombatEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  public buildSnapshot(eventsOverride?: OnlineCombatEvent[]): OnlineMatchSnapshot {
    return {
      tick: this.tick,
      serverTime: Date.now(),
      roomCode: this.roomCode,
      arenaId: this.arenaId,
      currentRound: this.roundState.currentRound,
      roundPhase: this.roundState.roundPhase,
      roundBannerProgress:
        this.roundBannerDuration > 0
          ? Number((this.roundBannerTimer / this.roundBannerDuration).toFixed(3))
          : 0,
      p1Rounds: this.roundState.playerRounds,
      p2Rounds: this.roundState.bossRounds,
      lastRoundWinner: this.roundState.lastRoundWinner,
      matchWinner: this.roundState.matchWinner,
      isTieBreaker: this.roundState.isTieBreaker,
      paused: this.paused,
      pauseReason: this.pauseReason,
      reconnectDeadlineAt: this.reconnectDeadlineAt,
      p1: this.buildFighterSnapshot(this.p1, this.p2),
      p2: this.buildFighterSnapshot(this.p2, this.p1),
      projectiles: this.projectiles.map((pr) => ({
        id: pr.id,
        owner: pr.owner,
        x: Math.round(pr.x * 10) / 10,
        y: Math.round(pr.y * 10) / 10,
        vx: pr.vx,
        vy: pr.vy,
        color: pr.color,
        glow: pr.glow,
        style: pr.style,
        size: pr.size,
      })),
      machines: this.machines.map((m) => ({ id: m.id, x: Math.round(m.x) })),
      thrownMachines: this.thrownMachines.map((tm) => ({
        id: tm.id,
        owner: tm.owner,
        x: Math.round(tm.x * 10) / 10,
        y: Math.round(tm.y * 10) / 10,
        r: Number(tm.r.toFixed(2)),
      })),
      events: eventsOverride ?? [],
    };
  }
}
