import { FighterId, getFighterConfig } from './fighters';
import { getProcessedFighterSprite } from './spriteProcessor';

export type CombatAction =
  | 'idle'
  | 'walk'
  | 'run'
  | 'crouch'
  | 'guard'
  | 'dodge_fwd'
  | 'dodge_back'
  | 'roll'
  | 'jump_rise'
  | 'jump_fall'
  | 'land'
  | 'tired'
  | 'jab'
  | 'cross'
  | 'hook'
  | 'uppercut'
  | 'front_kick'
  | 'side_kick'
  | 'high_kick'
  | 'low_kick'
  | 'spin_kick'
  | 'knee'
  | 'grab'
  | 'special'
  | 'hit_head'
  | 'hit_body'
  | 'hit_heavy'
  | 'victory'
  | 'defeat';

export type AttackMoveId =
  | 'jab'
  | 'cross'
  | 'hook'
  | 'uppercut'
  | 'front_kick'
  | 'side_kick'
  | 'high_kick'
  | 'low_kick'
  | 'spin_kick'
  | 'knee'
  | 'grab'
  | 'special';

export interface MoveDefinition {
  id: AttackMoveId;
  label: string;
  duration: number; // total frames at 60fps
  hitFrame: number; // exact frame when strike connects & projectile/hit triggers
  cancelStart: number; // earliest frame when next combo input can chain
  reach: number; // melee reach in logical px
  damageMult: number; // multiplier on base attack damage
  knockback: number;
  hitReaction: 'hit_head' | 'hit_body' | 'hit_heavy';
  limb: 'frontHand' | 'backHand' | 'frontFoot' | 'backFoot' | 'bothHands' | 'knee';
  firesProjectile: boolean;
  isKick: boolean;
}

export const MOVE_CATALOG: Record<AttackMoveId, MoveDefinition> = {
  jab: {
    id: 'jab',
    label: 'JAB',
    duration: 14,
    hitFrame: 5,
    cancelStart: 7,
    reach: 64,
    damageMult: 1.0,
    knockback: 4,
    hitReaction: 'hit_head',
    limb: 'frontHand',
    firesProjectile: true,
    isKick: false,
  },
  cross: {
    id: 'cross',
    label: 'DIRETO',
    duration: 17,
    hitFrame: 6,
    cancelStart: 9,
    reach: 72,
    damageMult: 1.25,
    knockback: 7,
    hitReaction: 'hit_body',
    limb: 'backHand',
    firesProjectile: true,
    isKick: false,
  },
  hook: {
    id: 'hook',
    label: 'CRUZADO',
    duration: 20,
    hitFrame: 8,
    cancelStart: 12,
    reach: 74,
    damageMult: 1.45,
    knockback: 10,
    hitReaction: 'hit_head',
    limb: 'frontHand',
    firesProjectile: true,
    isKick: false,
  },
  uppercut: {
    id: 'uppercut',
    label: 'UPPERCUT',
    duration: 23,
    hitFrame: 9,
    cancelStart: 14,
    reach: 70,
    damageMult: 1.7,
    knockback: 13,
    hitReaction: 'hit_heavy',
    limb: 'backHand',
    firesProjectile: true,
    isKick: false,
  },
  front_kick: {
    id: 'front_kick',
    label: 'CHUTE FRONTAL',
    duration: 18,
    hitFrame: 7,
    cancelStart: 10,
    reach: 80,
    damageMult: 1.2,
    knockback: 9,
    hitReaction: 'hit_body',
    limb: 'frontFoot',
    firesProjectile: true,
    isKick: true,
  },
  side_kick: {
    id: 'side_kick',
    label: 'CHUTE LATERAL',
    duration: 20,
    hitFrame: 8,
    cancelStart: 12,
    reach: 86,
    damageMult: 1.4,
    knockback: 12,
    hitReaction: 'hit_body',
    limb: 'backFoot',
    firesProjectile: true,
    isKick: true,
  },
  high_kick: {
    id: 'high_kick',
    label: 'CHUTE ALTO',
    duration: 22,
    hitFrame: 9,
    cancelStart: 13,
    reach: 84,
    damageMult: 1.55,
    knockback: 12,
    hitReaction: 'hit_head',
    limb: 'frontFoot',
    firesProjectile: true,
    isKick: true,
  },
  low_kick: {
    id: 'low_kick',
    label: 'CHUTE BAIXO',
    duration: 16,
    hitFrame: 6,
    cancelStart: 9,
    reach: 78,
    damageMult: 1.15,
    knockback: 7,
    hitReaction: 'hit_body',
    limb: 'frontFoot',
    firesProjectile: true,
    isKick: true,
  },
  spin_kick: {
    id: 'spin_kick',
    label: 'CHUTE GIRATÓRIO',
    duration: 25,
    hitFrame: 11,
    cancelStart: 16,
    reach: 90,
    damageMult: 1.85,
    knockback: 15,
    hitReaction: 'hit_heavy',
    limb: 'backFoot',
    firesProjectile: true,
    isKick: true,
  },
  knee: {
    id: 'knee',
    label: 'JOELHADA',
    duration: 17,
    hitFrame: 7,
    cancelStart: 10,
    reach: 62,
    damageMult: 1.45,
    knockback: 8,
    hitReaction: 'hit_body',
    limb: 'knee',
    firesProjectile: true,
    isKick: true,
  },
  grab: {
    id: 'grab',
    label: 'AGARRAMENTO',
    duration: 22,
    hitFrame: 8,
    cancelStart: 15,
    reach: 60,
    damageMult: 1.9,
    knockback: 14,
    hitReaction: 'hit_heavy',
    limb: 'bothHands',
    firesProjectile: false,
    isKick: false,
  },
  special: {
    id: 'special',
    label: 'ESPECIAL',
    duration: 28,
    hitFrame: 12,
    cancelStart: 20,
    reach: 98,
    damageMult: 2.35,
    knockback: 18,
    hitReaction: 'hit_heavy',
    limb: 'bothHands',
    firesProjectile: true,
    isKick: false,
  },
};

export interface ArticulatedDrawParams {
  fighterId: FighterId;
  x: number; // world center X
  y: number; // world feet ground Y
  facing: 1 | -1;
  targetHeight: number;
  action: CombatAction;
  actionProgress: number; // 0..1 for one-shot actions
  tick: number;
  isGrounded: boolean;
  flashHit?: boolean;
  glowAura?: boolean;
  alpha?: number;
  holdingMachineCanvas?: HTMLCanvasElement | null;
  swordCanvas?: HTMLCanvasElement | null;
  swordSwing?: number; // radians offset
  guardSpark?: number; // >0 draws guard impact flash
  activeMoveId?: AttackMoveId | null;
  /** Optional authentic multi-frame sprite override (e.g., Noah 6 frames, Rhallison 7 frames, Júnior, Caveira Man) */
  overrideSprite?: HTMLImageElement | HTMLCanvasElement | null;
  /** Native facing direction of overrideSprite (1 = right, -1 = left) */
  overrideNativeFacing?: 1 | -1;
  /** Optional charge / mouth pulse for boss telegraph */
  chargePulse?: number;
}

/**
 * Reusable offscreen buffer for crisp source-atop hit-flash tinting of the real character sprite
 * without ever turning the sprite into a solid rectangle.
 */
let flashBuf: HTMLCanvasElement | null = null;
let flashCtx: CanvasRenderingContext2D | null = null;

function getFlashCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  if (!flashBuf) {
    flashBuf = document.createElement('canvas');
    flashCtx = flashBuf.getContext('2d');
  }
  if (!flashCtx) return null;
  if (flashBuf.width < w || flashBuf.height < h) {
    flashBuf.width = Math.max(flashBuf.width, w);
    flashBuf.height = Math.max(flashBuf.height, h);
  }
  flashCtx.clearRect(0, 0, w, h);
  return { canvas: flashBuf, ctx: flashCtx };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / Math.max(1e-5, b - a));
  return t * t * (3 - 2 * t);
}

/** Smooth Gaussian bell centered at `center` with half-width `sigma` for anatomical zone weighting */
function band(u: number, center: number, sigma: number): number {
  const d = (u - center) / sigma;
  return Math.exp(-d * d);
}

/** Smooth attack envelope: windup coil [-0.35..0], explosive peak [1.0], crisp retract [0] */
function strikeEnvelope(p: number, peakAt = 0.36): { coil: number; snap: number } {
  const t = clamp01(p);
  if (t < peakAt * 0.55) {
    const k = smoothstep(0, peakAt * 0.55, t);
    return { coil: k, snap: 0 };
  }
  if (t < peakAt) {
    const k = smoothstep(peakAt * 0.55, peakAt, t);
    return { coil: 1 - k, snap: k };
  }
  const r = 1 - smoothstep(peakAt, 1.0, t);
  return { coil: 0, snap: r };
}

interface WholeBodyTransform {
  rootX: number; // forward (+X in facing space) offset
  rootY: number; // vertical offset (+Y down, -Y up)
  tiltRad: number; // rotation around feet pivot (+ leans forward, - leans back)
  scaleX: number; // horizontal scale (used for 3D spin kick turn & impact squash)
  scaleY: number; // vertical scale (crouch, landing flex, jump stretch)
  rollRad: number; // 360-degree somersault around center of mass
}

/**
 * Computes articulated whole-body kinematics AND per-anatomical-strip (u = 0 head .. 1 feet)
 * displacement so the REAL high-resolution character artwork bends, coils, punches, kicks,
 * guards, dodges, rolls, recoils, celebrates, and collapses organically without EVER using
 * stick figures or geometric primitives.
 */
function evaluateArticulation(
  action: CombatAction,
  p: number,
  tick: number,
  h: number
): {
  body: WholeBodyTransform;
  stripOffset: (u: number) => { dx: number; dy: number; sx: number };
  strikeVfxPower: number;
} {
  const body: WholeBodyTransform = {
    rootX: 0,
    rootY: 0,
    tiltRad: 0,
    scaleX: 1,
    scaleY: 1,
    rollRad: 0,
  };

  let headDx = 0;
  let headDy = 0;
  let chestDx = 0;
  let chestDy = 0;
  let chestSx = 0;
  let hipDx = 0;
  let kneeDx = 0;
  let kneeDy = 0;
  let legDx = 0;
  let legDy = 0;
  let legSx = 0;
  let strikeVfxPower = 0;

  const t = clamp01(p);

  switch (action) {
    case 'idle': {
      const breath = Math.sin(tick * 0.095);
      const sway = Math.sin(tick * 0.048);
      body.scaleY = 1 + breath * 0.018;
      body.scaleX = 1 - breath * 0.01;
      chestDy = -breath * h * 0.012;
      chestDx = sway * h * 0.012;
      headDy = -breath * h * 0.016;
      headDx = sway * h * 0.01;
      break;
    }

    case 'tired': {
      const heave = Math.sin(tick * 0.16);
      body.tiltRad = 0.09 + heave * 0.025;
      body.scaleY = 0.94 + heave * 0.026;
      chestDx = h * 0.03;
      chestDy = h * 0.02 + heave * h * 0.018;
      headDy = h * 0.035 + heave * h * 0.022;
      headDx = h * 0.04;
      break;
    }

    case 'walk': {
      const cyc = tick * 0.22;
      const s = Math.sin(cyc);
      const c = Math.cos(cyc);
      body.tiltRad = 0.065;
      body.rootY = -Math.abs(s) * h * 0.028;
      chestDx = c * h * 0.022;
      headDy = -Math.abs(s) * h * 0.012;
      hipDx = -c * h * 0.015;
      kneeDx = s * h * 0.045;
      legDx = s * h * 0.065;
      legDy = -Math.max(0, c) * h * 0.03;
      break;
    }

    case 'run': {
      const cyc = tick * 0.34;
      const s = Math.sin(cyc);
      const c = Math.cos(cyc);
      body.tiltRad = 0.145;
      body.rootY = -Math.abs(s) * h * 0.055;
      body.scaleX = 1.03;
      chestDx = c * h * 0.045 + h * 0.02;
      headDx = h * 0.025;
      hipDx = -c * h * 0.028;
      kneeDx = s * h * 0.085;
      legDx = s * h * 0.11;
      legDy = -Math.max(0, c) * h * 0.055;
      legSx = Math.abs(s) * 0.09;
      break;
    }

    case 'crouch': {
      body.scaleY = 0.78;
      body.scaleX = 1.08;
      body.tiltRad = 0.08;
      chestDy = h * 0.04;
      kneeDx = h * 0.045;
      break;
    }

    case 'guard': {
      const brace = Math.sin(tick * 0.14) * 0.01;
      body.scaleY = 0.9 + brace;
      body.scaleX = 0.96;
      body.tiltRad = -0.04;
      body.rootX = -h * 0.03;
      chestDx = -h * 0.025;
      headDx = -h * 0.02;
      headDy = h * 0.025;
      kneeDx = h * 0.03;
      break;
    }

    case 'dodge_fwd': {
      const env = Math.sin(t * Math.PI);
      body.tiltRad = 0.24 * env;
      body.scaleY = 1 - 0.12 * env;
      body.scaleX = 1 + 0.09 * env;
      body.rootX = h * 0.07 * env;
      chestDx = h * 0.06 * env;
      legDx = -h * 0.06 * env;
      break;
    }

    case 'dodge_back': {
      const env = Math.sin(t * Math.PI);
      body.tiltRad = -0.22 * env;
      body.scaleY = 1 - 0.08 * env;
      body.rootX = -h * 0.08 * env;
      chestDx = -h * 0.06 * env;
      headDx = -h * 0.04 * env;
      legDx = h * 0.05 * env;
      break;
    }

    case 'roll': {
      const tuck = Math.sin(t * Math.PI);
      body.scaleY = 1 - 0.28 * tuck;
      body.scaleX = 1 - 0.14 * tuck;
      body.rootY = -h * 0.08 * tuck;
      body.rollRad = t * Math.PI * 2;
      break;
    }

    case 'jump_rise': {
      body.tiltRad = 0.08;
      body.scaleY = 1.06;
      body.scaleX = 0.95;
      legDy = -h * 0.07;
      kneeDx = h * 0.05;
      break;
    }

    case 'jump_fall': {
      body.tiltRad = -0.05;
      body.scaleY = 1.02;
      body.scaleX = 0.98;
      chestDy = -h * 0.02;
      legDy = -h * 0.03;
      break;
    }

    case 'land': {
      const env = Math.sin(t * Math.PI);
      body.scaleY = 1 - 0.16 * env;
      body.scaleX = 1 + 0.1 * env;
      body.tiltRad = 0.07 * env;
      kneeDx = h * 0.04 * env;
      break;
    }

    // ==================== PUNCH ARTICULATIONS ====================
    case 'jab': {
      const { coil, snap } = strikeEnvelope(t, 0.34);
      body.rootX = (-0.03 * coil + 0.09 * snap) * h;
      body.tiltRad = -0.05 * coil + 0.11 * snap;
      chestDx = (-0.05 * coil + 0.14 * snap) * h;
      chestSx = -0.04 * coil + 0.14 * snap;
      hipDx = (-0.02 * coil + 0.06 * snap) * h;
      headDx = (-0.02 * coil + 0.05 * snap) * h;
      strikeVfxPower = snap;
      break;
    }

    case 'cross': {
      const { coil, snap } = strikeEnvelope(t, 0.36);
      body.rootX = (-0.05 * coil + 0.14 * snap) * h;
      body.tiltRad = -0.1 * coil + 0.17 * snap;
      body.scaleY = 1 - 0.04 * snap;
      chestDx = (-0.08 * coil + 0.19 * snap) * h;
      chestSx = -0.08 * coil + 0.18 * snap;
      hipDx = (-0.04 * coil + 0.09 * snap) * h;
      headDx = (-0.03 * coil + 0.07 * snap) * h;
      legDx = -0.05 * snap * h;
      strikeVfxPower = snap;
      break;
    }

    case 'hook': {
      const { coil, snap } = strikeEnvelope(t, 0.4);
      body.rootX = (-0.06 * coil + 0.13 * snap) * h;
      body.tiltRad = -0.11 * coil + 0.14 * snap;
      body.scaleX = 1 - 0.07 * coil + 0.1 * snap;
      chestDx = (-0.09 * coil + 0.18 * snap) * h;
      chestDy = -0.03 * snap * h;
      chestSx = -0.1 * coil + 0.17 * snap;
      hipDx = (-0.05 * coil + 0.11 * snap) * h;
      strikeVfxPower = snap;
      break;
    }

    case 'uppercut': {
      const { coil, snap } = strikeEnvelope(t, 0.4);
      body.rootX = (-0.02 * coil + 0.1 * snap) * h;
      body.rootY = (0.04 * coil - 0.14 * snap) * h;
      body.scaleY = 1 - 0.14 * coil + 0.1 * snap;
      body.tiltRad = 0.1 * coil - 0.14 * snap;
      chestDx = (-0.04 * coil + 0.14 * snap) * h;
      chestDy = (0.05 * coil - 0.1 * snap) * h;
      headDy = (0.05 * coil - 0.08 * snap) * h;
      strikeVfxPower = snap;
      break;
    }

    // ==================== KICK ARTICULATIONS ====================
    case 'front_kick': {
      const { coil, snap } = strikeEnvelope(t, 0.38);
      body.rootX = (-0.03 * coil + 0.1 * snap) * h;
      body.tiltRad = -0.06 * coil - 0.17 * snap;
      chestDx = (-0.03 * coil - 0.08 * snap) * h;
      headDx = -0.07 * snap * h;
      hipDx = 0.06 * snap * h;
      kneeDx = (0.06 * coil + 0.16 * snap) * h;
      kneeDy = (-0.06 * coil - 0.1 * snap) * h;
      legDx = (0.04 * coil + 0.22 * snap) * h;
      legDy = (-0.05 * coil - 0.12 * snap) * h;
      legSx = 0.14 * snap;
      strikeVfxPower = snap;
      break;
    }

    case 'side_kick': {
      const { coil, snap } = strikeEnvelope(t, 0.4);
      body.rootX = (-0.04 * coil + 0.13 * snap) * h;
      body.tiltRad = -0.08 * coil - 0.24 * snap;
      body.scaleX = 1 - 0.05 * coil + 0.08 * snap;
      chestDx = -0.1 * snap * h;
      headDx = -0.09 * snap * h;
      hipDx = 0.08 * snap * h;
      kneeDx = (0.05 * coil + 0.19 * snap) * h;
      kneeDy = -0.09 * snap * h;
      legDx = (0.03 * coil + 0.26 * snap) * h;
      legDy = -0.11 * snap * h;
      legSx = 0.18 * snap;
      strikeVfxPower = snap;
      break;
    }

    case 'high_kick': {
      const { coil, snap } = strikeEnvelope(t, 0.41);
      body.rootX = (-0.03 * coil + 0.11 * snap) * h;
      body.rootY = -0.06 * snap * h;
      body.tiltRad = -0.08 * coil - 0.3 * snap;
      chestDx = -0.12 * snap * h;
      headDx = -0.1 * snap * h;
      hipDx = 0.07 * snap * h;
      kneeDx = (0.07 * coil + 0.17 * snap) * h;
      kneeDy = (-0.08 * coil - 0.16 * snap) * h;
      legDx = (0.04 * coil + 0.24 * snap) * h;
      legDy = (-0.06 * coil - 0.2 * snap) * h;
      legSx = 0.16 * snap;
      strikeVfxPower = snap;
      break;
    }

    case 'low_kick': {
      const { coil, snap } = strikeEnvelope(t, 0.36);
      body.rootX = (-0.02 * coil + 0.1 * snap) * h;
      body.scaleY = 1 - 0.16 * (coil + snap * 0.85);
      body.tiltRad = 0.06 * coil - 0.12 * snap;
      chestDx = -0.05 * snap * h;
      kneeDx = 0.14 * snap * h;
      legDx = 0.24 * snap * h;
      legSx = 0.16 * snap;
      strikeVfxPower = snap;
      break;
    }

    case 'spin_kick': {
      const { coil, snap } = strikeEnvelope(t, 0.44);
      const spinPhase = smoothstep(0.1, 0.88, t);
      const cosSpin = Math.cos(spinPhase * Math.PI * 2);
      // Keep minimum width so the sprite looks like a smooth 3D turn without vanishing
      body.scaleX = (cosSpin >= 0 ? 1 : -1) * Math.max(0.22, Math.abs(cosSpin));
      body.rootX = (-0.04 * coil + 0.14 * snap) * h;
      body.rootY = -0.09 * Math.sin(t * Math.PI) * h;
      body.tiltRad = -0.22 * snap;
      legDx = 0.22 * snap * h;
      legDy = -0.13 * snap * h;
      strikeVfxPower = snap;
      break;
    }

    case 'knee': {
      const { coil, snap } = strikeEnvelope(t, 0.38);
      body.rootX = (-0.02 * coil + 0.14 * snap) * h;
      body.rootY = -0.07 * snap * h;
      body.tiltRad = 0.16 * snap;
      chestDx = 0.08 * snap * h;
      kneeDx = 0.19 * snap * h;
      kneeDy = -0.14 * snap * h;
      legDx = 0.1 * snap * h;
      legDy = -0.11 * snap * h;
      strikeVfxPower = snap;
      break;
    }

    case 'grab': {
      const { coil, snap } = strikeEnvelope(t, 0.36);
      body.rootX = (-0.04 * coil + 0.15 * snap) * h;
      body.tiltRad = -0.06 * coil + 0.18 * snap;
      body.scaleY = 1 - 0.06 * snap;
      chestDx = 0.16 * snap * h;
      chestSx = 0.14 * snap;
      strikeVfxPower = snap;
      break;
    }

    case 'special': {
      const { coil, snap } = strikeEnvelope(t, 0.43);
      body.rootX = (-0.08 * coil + 0.2 * snap) * h;
      body.rootY = (0.04 * coil - 0.07 * snap) * h;
      body.scaleY = 1 - 0.14 * coil + 0.06 * snap;
      body.scaleX = 1 + 0.08 * coil + 0.12 * snap;
      body.tiltRad = -0.1 * coil + 0.2 * snap;
      chestDx = (-0.08 * coil + 0.22 * snap) * h;
      chestSx = 0.18 * snap;
      hipDx = 0.1 * snap * h;
      strikeVfxPower = snap;
      break;
    }

    // ==================== HIT REACTIONS ====================
    case 'hit_head': {
      const env = Math.sin(t * Math.PI);
      body.rootX = -0.06 * env * h;
      body.tiltRad = -0.16 * env;
      headDx = -0.14 * env * h;
      headDy = -0.03 * env * h;
      chestDx = -0.07 * env * h;
      break;
    }

    case 'hit_body': {
      const env = Math.sin(t * Math.PI);
      body.rootX = -0.08 * env * h;
      body.scaleY = 1 - 0.08 * env;
      body.tiltRad = 0.08 * env;
      headDx = 0.05 * env * h;
      headDy = 0.04 * env * h;
      chestDx = -0.13 * env * h;
      hipDx = -0.11 * env * h;
      break;
    }

    case 'hit_heavy': {
      const env = Math.sin(t * Math.PI);
      body.rootX = -0.15 * env * h;
      body.rootY = -0.08 * Math.sin(Math.min(1, t * 1.4) * Math.PI) * h;
      body.tiltRad = -0.32 * env;
      headDx = -0.15 * env * h;
      chestDx = -0.12 * env * h;
      legDx = 0.09 * env * h;
      break;
    }

    // ==================== VICTORY & DEFEAT ====================
    case 'victory': {
      const hop = Math.abs(Math.sin(tick * 0.14));
      body.rootY = -hop * h * 0.1;
      body.scaleY = 1 + hop * 0.05;
      body.tiltRad = -0.06 + Math.sin(tick * 0.07) * 0.04;
      chestDy = -hop * h * 0.03;
      headDy = -hop * h * 0.035;
      break;
    }

    case 'defeat': {
      const fall = smoothstep(0, 0.72, t);
      body.tiltRad = -1.42 * fall;
      body.rootX = -0.22 * fall * h;
      body.rootY = 0.06 * fall * h;
      body.scaleY = 1 - 0.06 * fall;
      break;
    }
  }

  const stripOffset = (u: number): { dx: number; dy: number; sx: number } => {
    const wHead = band(u, 0.12, 0.14);
    const wChest = band(u, 0.34, 0.18);
    const wHip = band(u, 0.54, 0.15);
    const wKnee = band(u, 0.74, 0.16);
    const wLeg = band(u, 0.86, 0.18);

    return {
      dx: headDx * wHead + chestDx * wChest + hipDx * wHip + kneeDx * wKnee + legDx * wLeg,
      dy: headDy * wHead + chestDy * wChest + kneeDy * wKnee + legDy * wLeg,
      sx: 1 + chestSx * wChest + legSx * wLeg,
    };
  };

  return { body, stripOffset, strikeVfxPower };
}

/** Draws clean, arcade-quality martial impact crescents & claw slashes anchored to the real fighter's strikes */
function drawStrikeArcVfx(
  ctx: CanvasRenderingContext2D,
  fighterId: FighterId,
  moveId: AttackMoveId,
  power: number,
  drawW: number,
  drawH: number,
  accentColor: string,
  secondaryColor: string
): void {
  if (power <= 0.12) return;

  ctx.save();
  ctx.globalAlpha = Math.min(0.92, power * 0.95);
  ctx.lineCap = 'round';

  // Special triple jaguar claw slash for Guerreiro Jaguar's FÚRIA DO JAGUAR
  if (fighterId === 'guerreiro_jaguar' && moveId === 'special') {
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 14;
    for (let i = -1; i <= 1; i++) {
      ctx.strokeStyle = i === 0 ? '#fef08a' : i < 0 ? '#f59e0b' : '#10b981';
      ctx.lineWidth = i === 0 ? 4.2 : 3.2;
      ctx.beginPath();
      ctx.arc(drawW * 0.22, -drawH * 0.56 + i * 11, drawH * 0.42, -0.95, 0.65);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  ctx.shadowColor = accentColor;
  ctx.shadowBlur = 10;

  switch (moveId) {
    case 'jab':
    case 'cross': {
      const yPos = -drawH * 0.64;
      const startX = drawW * 0.24;
      const len = drawW * (moveId === 'cross' ? 0.55 : 0.42) * power;
      const grad = ctx.createLinearGradient(startX, yPos, startX + len, yPos);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.55, accentColor);
      grad.addColorStop(1, '#ffffff');
      ctx.strokeStyle = grad;
      ctx.lineWidth = moveId === 'cross' ? 6 : 4.2;
      ctx.beginPath();
      ctx.moveTo(startX, yPos);
      ctx.lineTo(startX + len, yPos - 2);
      ctx.stroke();
      break;
    }

    case 'hook': {
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.arc(drawW * 0.14, -drawH * 0.62, drawH * 0.34, -0.85, 0.55);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(drawW * 0.16, -drawH * 0.62, drawH * 0.31, -0.7, 0.45);
      ctx.stroke();
      break;
    }

    case 'uppercut': {
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(drawW * 0.18, -drawH * 0.55, drawH * 0.4, -1.65, -0.15);
      ctx.stroke();
      ctx.strokeStyle = '#fff9d6';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(drawW * 0.2, -drawH * 0.55, drawH * 0.36, -1.5, -0.25);
      ctx.stroke();
      break;
    }

    case 'front_kick':
    case 'side_kick': {
      const yPos = -drawH * 0.44;
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(drawW * 0.16, yPos, drawH * 0.36, -0.55, 0.6);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(drawW * 0.2, yPos, drawH * 0.33, -0.45, 0.48);
      ctx.stroke();
      break;
    }

    case 'high_kick':
    case 'spin_kick': {
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = moveId === 'spin_kick' ? 6.5 : 5.5;
      ctx.beginPath();
      ctx.arc(drawW * 0.08, -drawH * 0.56, drawH * 0.46, -1.25, 0.45);
      ctx.stroke();
      ctx.strokeStyle = secondaryColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(drawW * 0.06, -drawH * 0.56, drawH * 0.4, -1.05, 0.35);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(drawW * 0.1, -drawH * 0.56, drawH * 0.43, -1.1, 0.35);
      ctx.stroke();
      break;
    }

    case 'low_kick': {
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(drawW * 0.18, -drawH * 0.16, drawH * 0.28, -0.3, 0.72);
      ctx.stroke();
      break;
    }

    case 'knee': {
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(drawW * 0.2, -drawH * 0.42, drawH * 0.22, -1.1, 0.35);
      ctx.stroke();
      break;
    }

    case 'grab': {
      ctx.strokeStyle = '#ffe588';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(drawW * 0.34, -drawH * 0.58, drawH * 0.18 * (0.6 + 0.4 * power), 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'special': {
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(drawW * 0.18, -drawH * 0.54, drawH * 0.46, -1.1, 0.85);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(drawW * 0.22, -drawH * 0.54, drawH * 0.41, -0.95, 0.75);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

/**
 * Resolves the real high-resolution transparent sprite source for any fighter (11 playable/boss fighters).
 * Returns null only if an image hasn't finished decoding yet (never substitutes a stick figure).
 */
function resolveRealSpriteSource(
  fighterId: FighterId,
  overrideSprite?: HTMLImageElement | HTMLCanvasElement | null,
  overrideNativeFacing?: 1 | -1
): { source: HTMLImageElement | HTMLCanvasElement; srcW: number; srcH: number; nativeFacing: 1 | -1 } | null {
  const cfg = getFighterConfig(fighterId);

  if (overrideSprite) {
    const sw =
      overrideSprite instanceof HTMLImageElement
        ? overrideSprite.naturalWidth
        : overrideSprite.width;
    const sh =
      overrideSprite instanceof HTMLImageElement
        ? overrideSprite.naturalHeight
        : overrideSprite.height;
    if (sw > 0 && sh > 0) {
      return {
        source: overrideSprite,
        srcW: sw,
        srcH: sh,
        nativeFacing: overrideNativeFacing ?? cfg.nativeFacing,
      };
    }
  }

  const processed = getProcessedFighterSprite(fighterId);
  if (processed && processed.width > 0 && processed.height > 0) {
    return {
      source: processed.canvas,
      srcW: processed.width,
      srcH: processed.height,
      nativeFacing: cfg.nativeFacing,
    };
  }

  return null;
}

/**
 * Renders a translucent afterimage ghost using the fighter's REAL high-resolution sprite
 * (used during Dash / Esquiva / Roll instead of plain rectangles).
 */
export function drawRealSpriteGhost(
  ctx: CanvasRenderingContext2D,
  fighterId: FighterId,
  x: number,
  y: number,
  facing: 1 | -1,
  targetHeight: number,
  alpha: number,
  overrideSprite?: HTMLImageElement | HTMLCanvasElement | null,
  overrideNativeFacing?: 1 | -1
): void {
  const resolved = resolveRealSpriteSource(fighterId, overrideSprite, overrideNativeFacing);
  if (!resolved) return;

  const { source, srcW, srcH, nativeFacing } = resolved;
  const aspect = srcW / Math.max(1, srcH);
  const drawH = targetHeight;
  const drawW = drawH * aspect;
  const flipX = facing * nativeFacing;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flipX, 1);
  ctx.globalAlpha = Math.max(0, Math.min(0.55, alpha));
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, -drawW / 2, -drawH, drawW, drawH);
  ctx.restore();
}

/**
 * Primary character renderer for ALL 11 fighters & 4 bosses.
 * Renders 100% REAL high-resolution transparent character artwork using 32-strip anatomical
 * mesh articulation so head, torso, shoulders, arms, hips, knees, and legs animate fluidly
 * across every punch, kick, guard, crouch, run, jump, dodge, roll, hit reaction, victory, and defeat.
 *
 * ZERO stick figures. ZERO geometric line/circle limbs.
 */
export function drawArticulatedFighter(
  ctx: CanvasRenderingContext2D,
  params: ArticulatedDrawParams
): { topY: number } {
  const cfg = getFighterConfig(params.fighterId);
  const resolved = resolveRealSpriteSource(
    params.fighterId,
    params.overrideSprite,
    params.overrideNativeFacing
  );

  const drawH = params.targetHeight;
  if (!resolved) {
    // Wait gracefully for async decode (happens in <15ms on startup) — NEVER draw a stick figure
    return { topY: params.y - drawH };
  }

  const { source, srcW, srcH, nativeFacing } = resolved;
  const aspect = srcW / Math.max(1, srcH);
  const drawW = drawH * aspect;
  const chargeBoost = params.chargePulse ? 1 + params.chargePulse : 1;

  const { body, stripOffset, strikeVfxPower } = evaluateArticulation(
    params.action,
    params.actionProgress,
    params.tick,
    drawH
  );

  // Prepare optional hit-flash source-atop tinted canvas (keeps exact real silhouette, no white box)
  let renderSource: HTMLImageElement | HTMLCanvasElement = source;
  if (params.flashHit) {
    const buf = getFlashCanvas(srcW, srcH);
    if (buf) {
      buf.ctx.imageSmoothingEnabled = true;
      buf.ctx.imageSmoothingQuality = 'high';
      buf.ctx.globalCompositeOperation = 'source-over';
      buf.ctx.drawImage(source, 0, 0, srcW, srcH);
      buf.ctx.globalCompositeOperation = 'source-atop';
      buf.ctx.fillStyle = 'rgba(255, 245, 210, 0.56)';
      buf.ctx.fillRect(0, 0, srcW, srcH);
      buf.ctx.globalCompositeOperation = 'source-over';
      renderSource = buf.canvas;
    }
  }

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (params.alpha !== undefined && params.alpha < 1) {
    ctx.globalAlpha = Math.max(0.25, params.alpha);
  }

  // Position at grounded feet origin in world space, oriented to fighter's facing direction (+X = forward)
  ctx.translate(params.x + body.rootX * params.facing, params.y + body.rootY);
  ctx.scale(params.facing, 1);

  // Subtle ambient rim glow during special, rage, or victory
  if (params.glowAura) {
    ctx.save();
    const glowGrad = ctx.createRadialGradient(0, -drawH * 0.52, drawH * 0.08, 0, -drawH * 0.52, drawH * 0.68);
    glowGrad.addColorStop(0, `${cfg.accentColor}48`);
    glowGrad.addColorStop(0.65, `${cfg.secondaryColor}22`);
    glowGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(0, -drawH * 0.52, drawH * 0.68, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Apply combat somersault roll around center of mass OR standard feet-pivot body tilt
  if (Math.abs(body.rollRad) > 0.001) {
    const centerY = -drawH * 0.48;
    ctx.translate(0, centerY);
    ctx.rotate(body.rollRad);
    ctx.translate(0, -centerY);
  } else if (Math.abs(body.tiltRad) > 0.001) {
    ctx.rotate(body.tiltRad);
  }

  ctx.scale(body.scaleX * chargeBoost, body.scaleY * chargeBoost);

  const isLegacyPixelBoss = cfg.category === 'original';

  if (isLegacyPixelBoss) {
    // Crisp whole-sprite affine articulation (tilt, squash/stretch, lunge, spin, recoil)
    // preserves pixel-art sharpness of Júnior, Noah, Rhallison, and Caveira Man without strip stair-stepping.
    ctx.save();
    if (nativeFacing === -1) {
      ctx.scale(-1, 1);
    }
    ctx.drawImage(renderSource, -drawW / 2, -drawH, drawW, drawH);
    ctx.restore();
  } else {
    // 48-strip seamless anatomical ribbon mesh of the REAL high-resolution transparent character PNG
    const STRIPS = 48;
    const srcStep = srcH / STRIPS;
    const dstStep = drawH / STRIPS;
    const overlap = 1.1;

    for (let i = 0; i < STRIPS; i++) {
      const u = (i + 0.5) / STRIPS;
      const { dx, dy, sx } = stripOffset(u);

      const sy = i * srcStep;
      const sh = Math.min(srcH - sy, srcStep + 0.9);
      const dstY = -drawH + i * dstStep + dy;
      const dstH = dstStep + overlap;
      const stripW = drawW * sx;

      ctx.save();
      ctx.translate(dx, dstY);
      if (nativeFacing === -1) {
        ctx.scale(-1, 1);
      }
      ctx.drawImage(renderSource, 0, sy, srcW, sh, -stripW / 2, 0, stripW, dstH);
      ctx.restore();
    }
  }

  // Held Juice Machine prop anchored smoothly to fighter's front hands
  if (params.holdingMachineCanvas) {
    ctx.save();
    ctx.translate(drawW * 0.24, -drawH * 0.58);
    ctx.rotate(-0.12 + Math.sin(params.tick * 0.14) * 0.05);
    ctx.drawImage(params.holdingMachineCanvas, -18, -22, 36, 44);
    ctx.restore();
  }

  // Stage 4 Sacred Sword prop anchored smoothly to fighter's front hand
  if (params.swordCanvas) {
    ctx.save();
    ctx.translate(drawW * 0.26, -drawH * 0.56);
    ctx.rotate(params.swordSwing ?? -0.25);
    ctx.shadowColor = '#8fe8ff';
    ctx.shadowBlur = 10;
    ctx.drawImage(params.swordCanvas, -12, -52, 26, 62);
    ctx.restore();
  }

  // Defensive Guard curved energy shimmer in front of raised arms (subtle, never obscures the fighter)
  if (params.action === 'guard' || (params.guardSpark && params.guardSpark > 0)) {
    const sparkBoost = params.guardSpark && params.guardSpark > 0 ? 1 : 0.45;
    ctx.save();
    ctx.globalAlpha = sparkBoost;
    ctx.strokeStyle = params.guardSpark && params.guardSpark > 0 ? '#ffe588' : '#6ae0ff';
    ctx.lineWidth = params.guardSpark && params.guardSpark > 0 ? 5 : 3;
    ctx.shadowColor = '#6ae0ff';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(drawW * 0.26, -drawH * 0.56, drawH * 0.32, -0.95, 0.95);
    ctx.stroke();
    ctx.restore();
  }

  // Dynamic martial crescent / claw arc VFX synced with real strike peak
  if (params.activeMoveId && strikeVfxPower > 0.12) {
    drawStrikeArcVfx(
      ctx,
      params.fighterId,
      params.activeMoveId,
      strikeVfxPower,
      drawW,
      drawH,
      cfg.accentColor,
      cfg.secondaryColor
    );
  }

  ctx.restore();

  const visualTopY = params.y + body.rootY - drawH * body.scaleY * chargeBoost;
  return { topY: visualTopY };
}
