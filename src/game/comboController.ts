import { FighterId } from './fighters';
import { AttackMoveId, CombatAction, MOVE_CATALOG, MoveDefinition } from './skeletalAnimator';

export type ComboInputKind = 'punch' | 'kick' | 'special' | 'grab';

export interface FighterAnimState {
  activeMove: AttackMoveId | null;
  moveFrame: number;
  moveDuration: number;
  hitTriggered: boolean;
  bufferedInput: ComboInputKind | null;
  comboStep: number;
  comboWindow: number; // frames remaining after move ends to keep combo sequence alive
  lastMove: AttackMoveId | null;
  reaction: 'hit_head' | 'hit_body' | 'hit_heavy' | 'land' | 'dodge_fwd' | 'dodge_back' | 'roll' | null;
  reactionFrame: number;
  reactionDuration: number;
  activeLabel: string;
  labelTimer: number;
}

export function createInitialAnimState(): FighterAnimState {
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

/**
 * Selects the next martial move in a fluid, character-authentic combo chain:
 * - Punch + Punch + Punch: Jab -> Direto -> Cruzado / Uppercut
 * - Kick + Kick + Kick: Chute Frontal -> Chute Lateral -> Chute Giratório / Chute Alto
 * - Mixed Punch + Kick: Jab -> Chute Lateral -> Chute Giratório / Joelhada
 * - Crouching + Punch = Uppercut; Crouching + Kick = Chute Baixo
 * - Mid-air + Kick = Chute Alto
 */
export function resolveNextMove(
  state: FighterAnimState,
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

  // Kick chain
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

export function startMove(
  state: FighterAnimState,
  moveId: AttackMoveId,
  speedBonusFrames = 0,
  customLabel?: string
): MoveDefinition {
  const def = MOVE_CATALOG[moveId];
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

export function triggerReaction(
  state: FighterAnimState,
  reaction: NonNullable<FighterAnimState['reaction']>,
  duration: number
): void {
  // Impact reactions interrupt ongoing attacks cleanly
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

/**
 * Advances the combat animation state machine by 1 frame (1/60s).
 * Returns the MoveDefinition on the exact hitFrame so the engine can deliver
 * synchronized melee/projectile strikes with zero double-hits or animation overlap.
 */
export function stepAnimState(
  state: FighterAnimState,
  opts: {
    fighterId: FighterId;
    crouching: boolean;
    inAir: boolean;
    closeRange: boolean;
    speedBonusFrames: number;
    specialLabel: string;
  }
): { hitNow: MoveDefinition | null } {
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
    const def = MOVE_CATALOG[state.activeMove];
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

    // Execute buffered combo follow-up cleanly at cancel window (prevents overlapping animations)
    if (state.bufferedInput && state.moveFrame >= scaledCancel) {
      const nextInput = state.bufferedInput;
      const nextId = resolveNextMove(state, nextInput, opts);
      startMove(
        state,
        nextId,
        opts.speedBonusFrames,
        nextId === 'special' ? opts.specialLabel : undefined
      );
      return { hitNow };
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

  return { hitNow };
}

/**
 * Resolves the exact visual CombatAction + 0..1 progress to send to the 2D skeletal renderer.
 */
export function resolveVisualAction(
  state: FighterAnimState,
  ctx: {
    hp: number;
    maxHp: number;
    vx: number;
    vy: number;
    isGrounded: boolean;
    isGuarding: boolean;
    isCrouching: boolean;
    isVictory: boolean;
    isDefeat: boolean;
  }
): { action: CombatAction; progress: number; activeMoveId: AttackMoveId | null } {
  if (ctx.isDefeat) {
    return { action: 'defeat', progress: 1, activeMoveId: null };
  }
  if (ctx.isVictory) {
    return { action: 'victory', progress: 0.5, activeMoveId: null };
  }
  if (
    state.reaction === 'hit_head' ||
    state.reaction === 'hit_body' ||
    state.reaction === 'hit_heavy'
  ) {
    return {
      action: state.reaction,
      progress: state.reactionFrame / Math.max(1, state.reactionDuration),
      activeMoveId: null,
    };
  }
  if (state.reaction === 'roll' || state.reaction === 'dodge_fwd' || state.reaction === 'dodge_back') {
    return {
      action: state.reaction,
      progress: state.reactionFrame / Math.max(1, state.reactionDuration),
      activeMoveId: null,
    };
  }
  if (state.activeMove) {
    return {
      action: state.activeMove,
      progress: state.moveFrame / Math.max(1, state.moveDuration),
      activeMoveId: state.activeMove,
    };
  }
  if (!ctx.isGrounded) {
    return {
      action: ctx.vy < 0 ? 'jump_rise' : 'jump_fall',
      progress: 0.5,
      activeMoveId: null,
    };
  }
  if (state.reaction === 'land') {
    return {
      action: 'land',
      progress: state.reactionFrame / Math.max(1, state.reactionDuration),
      activeMoveId: null,
    };
  }
  if (ctx.isGuarding) {
    return { action: 'guard', progress: 0.5, activeMoveId: null };
  }
  if (ctx.isCrouching) {
    return { action: 'crouch', progress: 0.5, activeMoveId: null };
  }
  const speed = Math.abs(ctx.vx);
  if (speed > 3.1) {
    return { action: 'run', progress: 0.5, activeMoveId: null };
  }
  if (speed > 0.25) {
    return { action: 'walk', progress: 0.5, activeMoveId: null };
  }
  if (ctx.maxHp > 0 && ctx.hp / ctx.maxHp <= 0.25) {
    return { action: 'tired', progress: 0.5, activeMoveId: null };
  }
  return { action: 'idle', progress: 0.5, activeMoveId: null };
}
