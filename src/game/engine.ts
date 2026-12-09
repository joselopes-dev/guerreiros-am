import {
  ARENA_LIST,
  ArenaId,
  DEFAULT_ARENA_ID,
  getArenaConfig,
} from './arenas';
import { gameAudio } from './audio';
import {
  createInitialAnimState,
  FighterAnimState,
  resolveNextMove,
  resolveVisualAction,
  startMove,
  stepAnimState,
  triggerReaction,
} from './comboController';
import {
  DEFAULT_FIGHTER_ID,
  FighterConfig,
  FighterId,
  getFighterConfig,
  ProjectileStyle,
} from './fighters';
import {
  BOSS1_SPRITE_SRC,
  BOSS2_FRAMES_SRC,
  BOSS3_FRAMES_SRC,
  BOSS4_SPRITE_SRC,
} from './legacyAssets';
import { getSpriteLibrary, SpriteLibrary } from './regionalSprites';
import {
  advanceToNextRound,
  beginRoundFight,
  createInitialRoundState,
  resolveRoundWinner,
  RoundMatchState,
} from './rounds';
import {
  AttackMoveId,
  drawArticulatedFighter,
  drawRealSpriteGhost,
  MoveDefinition,
} from './skeletalAnimator';
import { preloadAllFighterSprites } from './spriteProcessor';
import type {
  OnlineFighterSnapshot,
  OnlineInputPacket,
  OnlineMatchSnapshot,
  OnlinePlayerInputMask,
  OnlineSlot,
} from './onlineTypes';
import {
  BOSS_CONFIGS,
  ControlKey,
  GameMode,
  GameScreen,
  HudSnapshot,
  RegionalFoodKind,
  TournamentMatchOutcome,
  UpgradesState,
} from './types';

export const LOGICAL_W = 800;
export const LOGICAL_H = 400;
export const GROUND_Y = 340;

const PLATFORMS = [
  { x: 130, y: 262, w: 110 },
  { x: 310, y: 200, w: 110 },
];

const HIGH_SCORE_KEY = 'chefoes_amazonas_highscore_v1';

interface PlayerState {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  f: 1 | -1;
  hp: number;
  inv: number;
  cd: number;
  hold: number;
  on: number;
  dash: number;
  dashCD: number;
  squash: number;
  muzzle: number;
  attackAnim: number;
  hurtAnim: number;
  postDashTimer: number;
  guardSpark: number;
}

interface BossState {
  x: number;
  y: number;
  vy: number;
  hp: number;
  maxHp: number;
  trailHp: number;
  dir: 1 | -1;
  st: 'walk' | 'charge' | 'kick' | 'rush';
  t: number;
  thr: number;
  ult: number;
  flash: number;
  mouth: number;
  slap: number;
  glow: number;
  said: number;
  attackAnim: number;
  dash: number;
  jumpCd: number;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy?: number;
  damage: number;
  color: string;
  glow: string;
  style: ProjectileStyle;
  size: number;
  dead?: boolean;
  life: number;
}

interface OpponentProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  glow: string;
  style: ProjectileStyle;
  radius: number;
  damage: number;
  life: number;
  dead?: boolean;
}

interface FoodProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  kind: RegionalFoodKind;
  rot: number;
  vrot: number;
  scale: number;
  trail: Array<{ x: number; y: number }>;
  dead?: boolean;
}

interface ShockWave {
  x: number;
  v: number;
  age: number;
}

interface FloatingPop {
  x: number;
  y: number;
  t: number;
  maxT: number;
  txt: string;
  c: string;
  s: number;
}

interface MachinePickup {
  x: number;
  life: number;
}

interface ThrownMachine {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dead?: boolean;
}

interface HealPickup {
  x: number;
  y: number;
  life: number;
}

interface GameRainItem {
  x: number;
  y: number;
  vy: number;
  type: 0 | 1;
  spin: number;
  life: number;
  dead?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'circle' | 'spark' | 'ring' | 'leaf';
  rot?: number;
  vrot?: number;
}

interface DashGhost {
  x: number;
  y: number;
  f: 1 | -1;
  life: number;
}

interface VisualImpactFood {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: RegionalFoodKind;
  rot: number;
  vrot: number;
  life: number;
  maxLife: number;
}

export class AmazonasBossEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sprites: SpriteLibrary;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onTournamentMatchComplete?: (outcome: TournamentMatchOutcome) => void;

  // Image assets (all 4 independent arena backdrops preloaded upfront)
  private arenaImages: Map<ArenaId, HTMLImageElement> = new Map();
  private boss1Img: HTMLImageElement;
  private boss2Imgs: HTMLImageElement[];
  private boss3Imgs: HTMLImageElement[];
  private boss4Img: HTMLImageElement;

  // Core game loop
  private rafId: number | null = null;
  private lastTime = 0;
  private acc = 0;
  private tick = 0;
  private hudSyncCounter = 0;

  // Input state
  private keys: Record<ControlKey, boolean> = {
    l: false,
    r: false,
    j: false,
    s: false,
    a: false,
    dash: false,
    kick: false,
    guard: false,
    special: false,
  };
  private queued: Record<ControlKey, boolean> = {
    l: false,
    r: false,
    j: false,
    s: false,
    a: false,
    dash: false,
    kick: false,
    guard: false,
    special: false,
  };

  // Articulated 2D Skeletal Animation & Combo Controllers
  private playerAnim: FighterAnimState = createInitialAnimState();
  private bossAnim: FighterAnimState = createInitialAnimState();
  private specialCD = 0;
  private bossVx = 0;
  private prevBossX = 650;
  private bossGuarding = 0;

  // Game state
  private screen: GameScreen = 'title';
  private gameMode: GameMode = 'campaign';
  private paused = false;
  private stage = 1;
  private selectedArenaId: ArenaId = DEFAULT_ARENA_ID;
  private playerFighterId: FighterId = DEFAULT_FIGHTER_ID;
  private opponentFighterId: FighterId | null = null;
  private activeTournamentMatchId: string | null = null;
  private activeTournamentStageLabel = '';
  private matchStartScore = 0;
  private arenaSelectReturnScreen: 'title' | 'win' | 'lose' | 'play' = 'title';
  private pendingNextStage = false;
  private shake = 0;
  private endAt = 0;
  private introTimer = 0;
  private readonly introDuration = 95; // ~1.6s dramatic boss entrance on Round 1
  private roundState: RoundMatchState = createInitialRoundState();
  private roundBannerTimer = 0;
  private roundBannerDuration = 95;

  private score = 0;
  private highScore = 0;
  private combo = 0;
  private comboTimer = 0;
  private lastFoodLabel = '';

  private upgrades: UpgradesState = { damage: 0, fire: 0, maxHp: 0 };

  private P!: PlayerState;
  private B!: BossState;
  private bullets: Bullet[] = [];
  private oppProjectiles: OpponentProjectile[] = [];
  private foods: FoodProjectile[] = [];
  private waves: ShockWave[] = [];
  private pops: FloatingPop[] = [];
  private machines: MachinePickup[] = [];
  private thrown: ThrownMachine[] = [];
  private heals: HealPickup[] = [];
  private gameRain: GameRainItem[] = [];
  private particles: Particle[] = [];
  private dashGhosts: DashGhost[] = [];
  private impactFoods: VisualImpactFood[] = [];

  private foodBag: RegionalFoodKind[] = [];
  private tm = 300;
  private healTimer = 260;
  private sword: { x: number } | null = null;
  private swordTimer = 100;
  private swordActive = 0;
  private meleeAnim = 0;
  private rainTick = 12;
  private renderScale = 2;

  // Online 1v1 authoritative snapshot state & interpolation
  private onlineLocalSlot: OnlineSlot = 'p1';
  private onlineSnapshot: OnlineMatchSnapshot | null = null;
  private onlineRenderP1: { x: number; y: number } = { x: 110, y: GROUND_Y - 36 };
  private onlineRenderP2: { x: number; y: number } = { x: 668, y: GROUND_Y - 36 };
  private onlineProcessedEventIds: Set<number> = new Set();
  private onlineMatchEndTimer = 0;
  private onlineInputEmitter:
    | ((mask: OnlinePlayerInputMask, round: 1 | 2 | 3) => void)
    | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    onHudUpdate: (hud: HudSnapshot) => void,
    onTournamentMatchComplete?: (outcome: TournamentMatchOutcome) => void
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.onHudUpdate = onHudUpdate;
    this.onTournamentMatchComplete = onTournamentMatchComplete;
    this.sprites = getSpriteLibrary();
    preloadAllFighterSprites();

    try {
      const saved = localStorage.getItem(HIGH_SCORE_KEY);
      if (saved) this.highScore = Math.max(0, parseInt(saved, 10) || 0);
    } catch {
      // ignore storage errors
    }

    // Preload all 4 independent high-resolution arena backdrops to avoid mid-game stutter
    for (const arena of ARENA_LIST) {
      const img = new Image();
      img.decoding = 'async';
      img.src = arena.imageSrc;
      this.arenaImages.set(arena.id, img);
    }

    // Load preserved boss sprites
    this.boss1Img = new Image();
    this.boss1Img.src = BOSS1_SPRITE_SRC;

    this.boss2Imgs = BOSS2_FRAMES_SRC.map((src) => {
      const im = new Image();
      im.src = src;
      return im;
    });

    this.boss3Imgs = BOSS3_FRAMES_SRC.map((src) => {
      const im = new Image();
      im.src = src;
      return im;
    });

    this.boss4Img = new Image();
    this.boss4Img.src = BOSS4_SPRITE_SRC;

    this.resizeCanvas();
    this.resetMatchState();
    this.emitHud();
  }

  public resizeCanvas(): void {
    const dpr = Math.min(2.5, Math.max(2, window.devicePixelRatio || 2));
    this.renderScale = dpr;
    this.canvas.width = Math.round(LOGICAL_W * dpr);
    this.canvas.height = Math.round(LOGICAL_H * dpr);
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const step = (now: number) => {
      const dt = Math.min(now - this.lastTime, 100);
      this.lastTime = now;
      this.acc += dt;

      while (this.acc >= 16.67) {
        if (!this.paused) {
          this.tick++;
          if (this.screen === 'play') {
            this.update();
          } else {
            this.updateAmbientParticles();
          }
          if (this.shake > 0) this.shake--;
        }
        this.clearQueued();
        this.acc -= 16.67;
      }

      this.draw();

      this.hudSyncCounter++;
      if (this.hudSyncCounter >= 3) {
        this.hudSyncCounter = 0;
        this.emitHud();
      }

      this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public setControl(key: ControlKey, pressed: boolean): void {
    if (pressed && !this.keys[key]) {
      this.queued[key] = true;
    }
    this.keys[key] = pressed;
  }

  public togglePause(): void {
    if (this.screen !== 'play' || this.gameMode === 'online') return;
    this.paused = !this.paused;
    this.emitHud();
  }

  public selectArena(arenaId: ArenaId): void {
    const valid = getArenaConfig(arenaId);
    this.selectedArenaId = valid.id;
    gameAudio.init();
    gameAudio.tone(520, 0.06, 'triangle', 0.03, 90);
    this.emitHud();
  }

  public getSelectedArena(): ArenaId {
    return this.selectedArenaId;
  }

  public openArenaSelect(returnTo?: 'title' | 'win' | 'lose' | 'play'): void {
    const prevScreen = this.screen;
    if (returnTo) {
      this.arenaSelectReturnScreen = returnTo;
    } else if (
      prevScreen === 'win' ||
      prevScreen === 'lose' ||
      prevScreen === 'title' ||
      prevScreen === 'play'
    ) {
      this.arenaSelectReturnScreen = prevScreen;
    } else {
      this.arenaSelectReturnScreen = 'title';
    }
    this.pendingNextStage = prevScreen === 'win';
    this.paused = false;
    this.screen = 'arena_select';
    this.emitHud();
  }

  public cancelArenaSelect(): void {
    if (this.screen !== 'arena_select') return;
    this.pendingNextStage = false;
    this.screen = this.arenaSelectReturnScreen;
    if (this.screen === 'play') {
      this.paused = true;
    }
    this.emitHud();
  }

  public confirmArenaAndStart(): void {
    if (this.screen !== 'arena_select') return;

    if (this.pendingNextStage) {
      this.advanceStageProgress();
      this.pendingNextStage = false;
    }

    this.beginBattleInSelectedArena();
  }

  private advanceStageProgress(): void {
    if (this.stage === 1) this.stage = 2;
    else if (this.stage === 2) this.stage = 3;
    else if (this.stage === 3) this.stage = 4;
    else if (this.stage === 4) {
      this.stage = 1;
      this.score = 0;
      this.upgrades = { damage: 0, fire: 0, maxHp: 0 };
    }
  }

  private beginBattleInSelectedArena(): void {
    // Ensure a valid arena is always selected (defaults to Teatro Amazonas)
    this.selectedArenaId = getArenaConfig(this.selectedArenaId).id;
    this.paused = false;
    this.resetMatchState();
    this.screen = 'play';
    gameAudio.init();
    gameAudio.unlockSpeech();
    gameAudio.sfxBossIntro();
    this.emitHud();
  }

  public setPlayerFighter(fighterId: FighterId): void {
    this.playerFighterId = getFighterConfig(fighterId).id;
    this.emitHud();
  }

  public getPlayerFighter(): FighterId {
    return this.playerFighterId;
  }

  public getGameMode(): GameMode {
    return this.gameMode;
  }

  public startTournamentMatch(params: {
    matchId: string;
    playerFighterId: FighterId;
    opponentFighterId: FighterId;
    arenaId: ArenaId;
    stageLabel: string;
  }): void {
    this.gameMode = 'tournament';
    this.activeTournamentMatchId = params.matchId;
    this.activeTournamentStageLabel = params.stageLabel;
    this.playerFighterId = getFighterConfig(params.playerFighterId).id;
    const opp = getFighterConfig(params.opponentFighterId);
    this.opponentFighterId = opp.id;
    this.selectedArenaId = getArenaConfig(params.arenaId).id;
    this.stage = opp.legacyBossStage ?? 1;
    this.upgrades = { damage: 0, fire: 0, maxHp: 0 };
    this.matchStartScore = this.score;
    this.paused = false;
    this.resetMatchState();
    this.screen = 'play';
    gameAudio.init();
    gameAudio.unlockSpeech();
    gameAudio.sfxBossIntro();
    this.emitHud();
  }

  public startOnlineMatch(params: {
    localSlot: OnlineSlot;
    initialSnapshot: OnlineMatchSnapshot;
    onLocalInput: (mask: OnlinePlayerInputMask, round: 1 | 2 | 3) => void;
  }): void {
    this.gameMode = 'online';
    this.onlineLocalSlot = params.localSlot;
    this.onlineInputEmitter = params.onLocalInput;
    this.onlineProcessedEventIds.clear();
    this.onlineSnapshot = null;
    this.onlineMatchEndTimer = 0;
    this.particles = [];
    this.pops = [];
    this.dashGhosts = [];
    this.impactFoods = [];

    const localSnap =
      params.localSlot === 'p1' ? params.initialSnapshot.p1 : params.initialSnapshot.p2;
    const remoteSnap =
      params.localSlot === 'p1' ? params.initialSnapshot.p2 : params.initialSnapshot.p1;
    this.playerFighterId = getFighterConfig(localSnap.fighterId).id;
    this.opponentFighterId = getFighterConfig(remoteSnap.fighterId).id;
    this.selectedArenaId = getArenaConfig(params.initialSnapshot.arenaId).id;
    this.stage = 1;
    this.upgrades = { damage: 0, fire: 0, maxHp: 0 };
    this.paused = params.initialSnapshot.paused;
    this.resetMatchState();
    this.onlineRenderP1 = { x: params.initialSnapshot.p1.x, y: params.initialSnapshot.p1.y };
    this.onlineRenderP2 = { x: params.initialSnapshot.p2.x, y: params.initialSnapshot.p2.y };
    this.screen = 'play';
    this.applyOnlineSnapshot(params.initialSnapshot);
    gameAudio.init();
    gameAudio.unlockSpeech();
    gameAudio.sfxRoundStart();
    this.emitHud();
  }

  public applyOnlineSnapshot(snapshot: OnlineMatchSnapshot): void {
    if (this.gameMode !== 'online') return;
    const prevRoundPhase = this.onlineSnapshot?.roundPhase;
    this.onlineSnapshot = snapshot;
    if (snapshot.roundPhase === 'match_end') {
      if (prevRoundPhase !== 'match_end') {
        this.onlineMatchEndTimer = 105;
      }
    } else {
      this.onlineMatchEndTimer = 0;
    }
    this.selectedArenaId = getArenaConfig(snapshot.arenaId).id;
    this.paused = snapshot.paused;

    const localFighter = this.onlineLocalSlot === 'p1' ? snapshot.p1 : snapshot.p2;
    const oppFighter = this.onlineLocalSlot === 'p1' ? snapshot.p2 : snapshot.p1;
    this.playerFighterId = getFighterConfig(localFighter.fighterId).id;
    this.opponentFighterId = getFighterConfig(oppFighter.fighterId).id;

    // Reset smooth interpolation immediately if a new round begins (large positional reset)
    if (
      Math.abs(this.onlineRenderP1.x - snapshot.p1.x) > 150 ||
      prevRoundPhase === 'round_end'
    ) {
      this.onlineRenderP1 = { x: snapshot.p1.x, y: snapshot.p1.y };
    }
    if (
      Math.abs(this.onlineRenderP2.x - snapshot.p2.x) > 150 ||
      prevRoundPhase === 'round_end'
    ) {
      this.onlineRenderP2 = { x: snapshot.p2.x, y: snapshot.p2.y };
    }

    this.roundState = {
      currentRound: snapshot.currentRound,
      playerRounds: this.onlineLocalSlot === 'p1' ? snapshot.p1Rounds : snapshot.p2Rounds,
      bossRounds: this.onlineLocalSlot === 'p1' ? snapshot.p2Rounds : snapshot.p1Rounds,
      roundHistory: [],
      roundPhase: snapshot.roundPhase,
      lastRoundWinner:
        snapshot.lastRoundWinner === null
          ? null
          : this.onlineLocalSlot === 'p1'
            ? snapshot.lastRoundWinner
            : snapshot.lastRoundWinner === 'player'
              ? 'boss'
              : 'player',
      matchWinner:
        snapshot.matchWinner === null
          ? null
          : this.onlineLocalSlot === 'p1'
            ? snapshot.matchWinner
            : snapshot.matchWinner === 'player'
              ? 'boss'
              : 'player',
      isTieBreaker: snapshot.isTieBreaker,
    };
    this.roundBannerDuration = 100;
    this.roundBannerTimer = Math.round(snapshot.roundBannerProgress * 100);
    this.score = localFighter.score;
    this.combo = localFighter.combo;
    this.specialCD = localFighter.specialCD;
    this.P.hp = localFighter.hp;
    this.P.dashCD = localFighter.dashCD;
    this.P.hold = localFighter.holdingMachine ? 1 : 0;
    this.B.hp = oppFighter.hp;
    this.B.maxHp = oppFighter.maxHp;
    this.B.trailHp = oppFighter.trailHp;

    for (const ev of snapshot.events) {
      if (this.onlineProcessedEventIds.has(ev.id)) continue;
      this.onlineProcessedEventIds.add(ev.id);
      if (this.onlineProcessedEventIds.size > 200) {
        const first = this.onlineProcessedEventIds.values().next().value;
        if (first !== undefined) this.onlineProcessedEventIds.delete(first);
      }

      if (ev.kind === 'fight_start') {
        this.pop(LOGICAL_W / 2, 165, 'LUTE!', '#ffe57a', 30);
        gameAudio.sfxFightStart();
      } else if (ev.kind === 'hit') {
        this.shake = ev.crit ? 18 : 7;
        this.spawnBurst(
          ev.x,
          ev.y,
          ev.crit ? ['#ffd954', '#ff7b3d', '#36d69d', '#ffffff'] : ['#ffe47a', '#ff9b54', '#ffffff'],
          ev.crit ? 20 : 8,
          ev.crit ? 6.5 : 3.8,
          0.13
        );
        if (ev.crit) {
          this.spawnRing(ev.x, ev.y, '#ffd954', 56);
        }
        if (ev.label) {
          this.pop(ev.x, ev.y - 16, ev.label, ev.color || '#ff5c74', ev.crit ? 22 : 17);
        }
        gameAudio.sfxHitBoss(Boolean(ev.crit));
      } else if (ev.kind === 'block') {
        this.spawnBurst(ev.x, ev.y, ['#ffe588', '#36d69d', '#ffffff'], 9, 3.6, 0.1);
        if (ev.label) {
          this.pop(ev.x, ev.y - 22, ev.label, '#ffe588', 14);
        }
        gameAudio.tone(360, 0.08, 'triangle', 0.05, -80);
      } else if (ev.kind === 'special') {
        this.spawnRing(ev.x, ev.y + 20, ev.color || '#f4c553', 44);
        if (ev.label) {
          this.pop(ev.x, ev.y - 14, ev.label, ev.color || '#f4c553', 15);
        }
        gameAudio.sfxDash();
      } else if (ev.kind === 'dash') {
        this.spawnBurst(ev.x, ev.y, [ev.color || '#60a5fa', '#ffffff'], 8, 3.5, 0.05);
        gameAudio.sfxDash();
      } else if (ev.kind === 'pickup' && ev.label) {
        this.pop(ev.x, ev.y - 14, ev.label, '#7cf7e4', 15);
        gameAudio.tone(540, 0.09, 'sine', 0.045, 200);
      } else if (ev.kind === 'throw') {
        gameAudio.tone(420, 0.1, 'triangle', 0.04, 180);
      } else if (ev.kind === 'round_ko') {
        this.shake = 28;
        this.spawnBurst(ev.x, ev.y, ['#f4c553', '#36d69d', '#ff6b57', '#ffffff'], 32, 7.2, 0.12);
        this.spawnRing(ev.x, ev.y, '#f4c553', 92);
        if (ev.slot === this.onlineLocalSlot) {
          if (snapshot.roundPhase === 'match_end') gameAudio.sfxBossDefeat();
          else gameAudio.sfxRoundWin();
        } else {
          if (snapshot.roundPhase === 'match_end') gameAudio.sfxMatchLose();
          else gameAudio.sfxRoundLose();
        }
      }
    }

    this.emitHud();
  }

  public applyOpponentInputHint(packet: OnlineInputPacket): void {
    if (this.gameMode !== 'online' || !this.onlineSnapshot) return;
    if (packet.slot === this.onlineLocalSlot) return;
    const renderPos = packet.slot === 'p1' ? this.onlineRenderP1 : this.onlineRenderP2;
    const mv = (packet.input.r ? 1 : 0) - (packet.input.l ? 1 : 0);
    if (mv !== 0) {
      renderPos.x = Math.max(16, Math.min(LOGICAL_W - 38, renderPos.x + mv * 1.4));
    }
  }

  public exitToTitle(): void {
    this.paused = false;
    this.gameMode = 'campaign';
    this.opponentFighterId = null;
    this.activeTournamentMatchId = null;
    this.activeTournamentStageLabel = '';
    this.onlineSnapshot = null;
    this.onlineInputEmitter = null;
    this.onlineProcessedEventIds.clear();
    this.pendingNextStage = false;
    this.screen = 'title';
    this.resetMatchState();
    this.emitHud();
  }

  public restartCurrentRun(): void {
    this.paused = false;
    this.gameMode = 'campaign';
    this.opponentFighterId = null;
    this.activeTournamentMatchId = null;
    this.activeTournamentStageLabel = '';
    this.onlineSnapshot = null;
    this.onlineInputEmitter = null;
    this.onlineProcessedEventIds.clear();
    this.stage = 1;
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.upgrades = { damage: 0, fire: 0, maxHp: 0 };
    this.pendingNextStage = false;
    this.arenaSelectReturnScreen = 'title';
    this.resetMatchState();
    this.screen = 'arena_select';
    gameAudio.init();
    this.emitHud();
  }

  public startOrContinue(): void {
    if (this.gameMode === 'tournament' || this.gameMode === 'online') return;
    if (this.screen === 'upgrade') return;
    if (this.screen === 'arena_select') {
      this.confirmArenaAndStart();
      return;
    }
    if (this.screen !== 'play' && performance.now() - this.endAt > 450) {
      if (this.screen === 'title') {
        // Show scenario selector before beginning the fight (Teatro Amazonas pre-selected by default)
        this.openArenaSelect('title');
        return;
      }
      if (this.screen === 'win') {
        if (this.stage === 4) {
          // Completed full run: start new game at Stage 1 and allow choosing another arena
          this.stage = 1;
          this.score = 0;
          this.upgrades = { damage: 0, fire: 0, maxHp: 0 };
          this.pendingNextStage = false;
          this.arenaSelectReturnScreen = 'title';
          this.resetMatchState();
          this.screen = 'arena_select';
          this.emitHud();
          return;
        }
        this.advanceStageProgress();
      } else if (this.screen === 'lose') {
        // Retry current stage from Round 1 preserving upgrades, score, and chosen arena
        this.combo = 0;
      }
      this.beginBattleInSelectedArena();
    }
  }

  public chooseUpgrade(index: number): void {
    if (this.screen !== 'upgrade' || index < 0 || index > 2) return;
    if (index === 0) this.upgrades.damage++;
    if (index === 1) this.upgrades.fire++;
    if (index === 2) this.upgrades.maxHp++;
    gameAudio.init();
    gameAudio.sfxHeal();
    this.screen = 'win';
    this.endAt = performance.now() - 350;
    this.emitHud();
  }

  public getScreen(): GameScreen {
    return this.screen;
  }

  public getStage(): number {
    return this.stage;
  }

  private clearQueued(): void {
    this.queued.l = false;
    this.queued.r = false;
    this.queued.j = false;
    this.queued.s = false;
    this.queued.a = false;
    this.queued.dash = false;
    this.queued.kick = false;
    this.queued.guard = false;
    this.queued.special = false;
  }

  private nextRegionalFood(): RegionalFoodKind {
    if (this.foodBag.length === 0) {
      const list = [...this.sprites.foodList];
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
      this.foodBag = list;
    }
    return this.foodBag.pop()!;
  }

  private resetMatchState(): void {
    this.roundState = createInitialRoundState();
    this.introTimer = this.introDuration;
    this.roundBannerDuration = this.introDuration;
    this.roundBannerTimer = this.introDuration;
    this.resetRoundState();
  }

  private getActiveOpponentMeta(): {
    name: string;
    subtitle: string;
    maxHp: number;
    accentColor: string;
    secondaryColor: string;
    legacyStage: 1 | 2 | 3 | 4 | null;
    fighter: FighterConfig | null;
  } {
    if (this.gameMode === 'tournament' && this.opponentFighterId) {
      const opp = getFighterConfig(this.opponentFighterId);
      // Fair, intense Best-of-3 tournament HP scaled by opponent's resistance stat (105..155 HP)
      const tournamentMaxHp = 85 + opp.stats.resistance * 7;
      return {
        name: opp.name,
        subtitle: opp.title,
        maxHp: tournamentMaxHp,
        accentColor: opp.accentColor,
        secondaryColor: opp.secondaryColor,
        legacyStage: opp.legacyBossStage ?? null,
        fighter: opp,
      };
    }
    const cfg = BOSS_CONFIGS[this.stage] || BOSS_CONFIGS[1];
    return {
      name: cfg.name,
      subtitle: cfg.subtitle,
      maxHp: cfg.maxHp,
      accentColor: cfg.accentColor,
      secondaryColor: cfg.secondaryColor,
      legacyStage: this.stage as 1 | 2 | 3 | 4,
      fighter: null,
    };
  }

  private isDashEnabled(): boolean {
    if (this.gameMode === 'tournament') return true;
    const fighter = getFighterConfig(this.playerFighterId);
    return this.stage >= 3 || fighter.combat.dashAlwaysEnabled;
  }

  private resetRoundState(): void {
    const oppMeta = this.getActiveOpponentMeta();
    const fighter = getFighterConfig(this.playerFighterId);
    const maxPlayerHp = Math.min(9, fighter.combat.baseHp + this.upgrades.maxHp);
    this.P = {
      x: 60,
      y: GROUND_Y - 36,
      w: 22,
      h: 36,
      vx: 0,
      vy: 0,
      f: 1,
      hp: maxPlayerHp,
      inv: 0,
      cd: 0,
      hold: 0,
      on: 1,
      dash: 0,
      dashCD: 0,
      squash: 0,
      muzzle: 0,
      attackAnim: 0,
      hurtAnim: 0,
      postDashTimer: 0,
      guardSpark: 0,
    };
    this.B = {
      x: 650,
      y: GROUND_Y,
      vy: 0,
      hp: oppMeta.maxHp,
      maxHp: oppMeta.maxHp,
      trailHp: oppMeta.maxHp,
      dir: -1,
      st: 'walk',
      t: 0,
      thr: 75,
      ult:
        oppMeta.legacyStage === 1
          ? 620
          : oppMeta.legacyStage === 2
            ? 340
            : oppMeta.legacyStage === 3
              ? 250
              : 290,
      flash: 0,
      mouth: 0,
      slap: 0,
      glow: 0,
      said: 0,
      attackAnim: 0,
      dash: 0,
      jumpCd: 95,
    };
    this.bullets = [];
    this.oppProjectiles = [];
    this.foods = [];
    this.waves = [];
    this.pops = [];
    this.machines = [];
    this.thrown = [];
    this.heals = [];
    this.gameRain = [];
    this.particles = [];
    this.dashGhosts = [];
    this.impactFoods = [];
    this.foodBag = [];
    this.healTimer = 260;
    this.tm = 300;
    this.sword = null;
    this.swordTimer = 100;
    this.swordActive = 0;
    this.meleeAnim = 0;
    this.rainTick = 12;
    this.lastFoodLabel = '';
    this.combo = 0;
    this.comboTimer = 0;
    this.playerAnim = createInitialAnimState();
    this.bossAnim = createInitialAnimState();
    this.specialCD = 0;
    this.bossVx = 0;
    this.prevBossX = this.B.x;
    this.bossGuarding = 0;
  }

  private addScore(points: number): void {
    this.score += Math.round(points);
    if (this.score > this.highScore) {
      this.highScore = this.score;
      try {
        localStorage.setItem(HIGH_SCORE_KEY, String(this.highScore));
      } catch {
        // ignore
      }
    }
  }

  private pop(x: number, y: number, txt: string, c = '#fff6dc', s = 15): void {
    this.pops.push({ x, y, t: 58, maxT: 58, txt, c, s });
  }

  private spawnBurst(
    x: number,
    y: number,
    colors: string[],
    count: number,
    speed = 4.2,
    gravity = 0.16
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.9) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 1.2,
        g: gravity,
        size: 2.5 + Math.random() * 4.5,
        color: colors[i % colors.length],
        alpha: 1,
        life: 24 + Math.floor(Math.random() * 20),
        maxLife: 44,
        kind: i % 3 === 0 ? 'spark' : 'circle',
      });
    }
  }

  private spawnRing(x: number, y: number, color: string, maxSize = 36): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      g: 0,
      size: maxSize,
      color,
      alpha: 0.9,
      life: 18,
      maxLife: 18,
      kind: 'ring',
    });
  }

  private spawnRegionalImpactScatter(x: number, y: number, count = 4): void {
    for (let i = 0; i < count; i++) {
      const kind = this.nextRegionalFood();
      const ang = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
      const spd = 3.5 + Math.random() * 4;
      this.impactFoods.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 2,
        kind,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() < 0.5 ? -1 : 1) * (0.15 + Math.random() * 0.15),
        life: 40,
        maxLife: 40,
      });
    }
  }

  private finishRound(winner: 'player' | 'boss'): void {
    if (this.roundState.roundPhase !== 'fighting') return;

    this.roundState = resolveRoundWinner(this.roundState, winner);

    // Clear active hazards so no post-round damage or double KO can occur
    this.bullets = [];
    this.oppProjectiles = [];
    this.foods = [];
    this.waves = [];
    this.thrown = [];
    this.gameRain = [];
    this.P.inv = 0;
    this.P.dash = 0;
    this.P.hold = 0;
    this.P.vx = 0;
    this.P.vy = 0;
    this.P.y = Math.min(this.P.y, GROUND_Y - this.P.h);

    if (winner === 'player') {
      this.B.hp = 0;
      const matchWon = this.roundState.roundPhase === 'match_end';
      this.addScore((matchWon ? 1000 : 500) * this.stage);
      this.spawnBurst(
        this.B.x,
        GROUND_Y - 110,
        ['#f4c553', '#36d69d', '#ff6b57', '#ffffff'],
        matchWon ? 44 : 28,
        matchWon ? 8.2 : 6.4,
        0.12
      );
      this.spawnRing(this.B.x, GROUND_Y - 110, '#f4c553', matchWon ? 115 : 82);

      if (matchWon) {
        this.roundBannerDuration = 155;
        this.roundBannerTimer = 155;
        this.shake = 42;
        gameAudio.sfxBossDefeat();
      } else {
        const dur = this.roundState.isTieBreaker ? 135 : 105;
        this.roundBannerDuration = dur;
        this.roundBannerTimer = dur;
        this.shake = 24;
        gameAudio.sfxRoundWin();
      }
    } else {
      this.P.hp = 0;
      const bossWonMatch = this.roundState.roundPhase === 'match_end';
      this.spawnBurst(
        this.P.x + 11,
        this.P.y + 18,
        ['#ff5c74', '#ffd166', '#ffffff'],
        bossWonMatch ? 30 : 20,
        6,
        0.14
      );
      this.spawnRing(this.P.x + 11, this.P.y + 18, '#ff5c74', bossWonMatch ? 80 : 54);

      if (bossWonMatch) {
        this.roundBannerDuration = 155;
        this.roundBannerTimer = 155;
        this.shake = 32;
        gameAudio.sfxMatchLose();
      } else {
        const dur = this.roundState.isTieBreaker ? 135 : 105;
        this.roundBannerDuration = dur;
        this.roundBannerTimer = dur;
        this.shake = 18;
        gameAudio.sfxRoundLose();
      }
    }

    this.emitHud();
  }

  private hurt(n: number): void {
    if (this.roundState.roundPhase !== 'fighting') return;
    if (this.P.inv > 0) return;
    const fighter = getFighterConfig(this.playerFighterId);
    const activeGuard =
      this.keys.guard && this.P.on === 1 && !this.P.hold && !this.playerAnim.activeMove;

    let appliedDmg = n;
    if (activeGuard) {
      this.P.guardSpark = 18;
      // Active two-arm guard blocks light attacks completely and halves heavy impacts
      appliedDmg = n <= 1 ? 0 : 1;
      this.P.inv = appliedDmg === 0 ? 28 : 65;
      this.P.x = Math.max(0, Math.min(LOGICAL_W - this.P.w, this.P.x - this.P.f * 10));
      this.spawnBurst(this.P.x + 11 + this.P.f * 12, this.P.y + 10, ['#ffe588', '#36d69d', '#ffffff'], 9, 3.6, 0.1);
      this.pop(
        this.P.x + 11,
        this.P.y - 26,
        appliedDmg === 0 ? 'BLOQUEIO!' : 'GUARDA! -1',
        '#ffe588',
        14
      );
      gameAudio.tone(360, 0.08, 'triangle', 0.05, -80);
      if (appliedDmg === 0) return;
    } else if (fighter.combat.guardDefense && n >= 2 && this.P.attackAnim > 0) {
      appliedDmg = 1;
      this.P.guardSpark = 18;
      this.pop(this.P.x + 11, this.P.y - 26, 'GUARDA!', '#ffe082', 14);
    }

    this.P.hp = Math.max(0, this.P.hp - appliedDmg);
    this.P.inv = 85 + Math.round(fighter.stats.resistance * 1.4);
    this.P.hurtAnim = 18;
    triggerReaction(this.playerAnim, appliedDmg >= 2 ? 'hit_heavy' : 'hit_head', appliedDmg >= 2 ? 22 : 16);
    this.P.vy = -5.4;
    this.shake = 12;
    this.combo = 0;
    this.comboTimer = 0;
    this.pop(this.P.x + 11, this.P.y - 10, `-${appliedDmg}`, '#ff5c74', 20);
    this.spawnBurst(this.P.x + 11, this.P.y + 18, ['#ff5c74', '#ffd166', '#ffffff'], 12, 4.5, 0.18);
    this.spawnRing(this.P.x + 11, this.P.y + 18, '#ff5c74', 32);
    gameAudio.tone(150, 0.15, 'sawtooth', 0.06, -90);

    if (this.P.hp <= 0) {
      this.finishRound('boss');
    }
  }

  private hitBoss(
    n: number,
    crit: boolean,
    hitX?: number,
    hitY?: number,
    reaction: 'hit_head' | 'hit_body' | 'hit_heavy' = crit ? 'hit_heavy' : 'hit_body'
  ): void {
    if (this.roundState.roundPhase !== 'fighting') return;
    this.B.hp -= n;
    this.B.flash = crit ? 14 : 6;
    // Trigger articulated skeletal impact reaction on boss/opponent
    if (!this.bossAnim.activeMove || crit) {
      triggerReaction(this.bossAnim, reaction, crit ? 18 : 11);
    }
    this.combo++;
    this.comboTimer = 140;

    const mult = 1 + Math.min(2, Math.floor(this.combo / 6) * 0.25);
    this.addScore((crit ? 450 : 25 * n) * mult);
    gameAudio.sfxHitBoss(crit);

    const ix = hitX ?? this.B.x;
    const iy = hitY ?? GROUND_Y - 120;

    if (crit) {
      this.shake = 22;
      this.pop(this.B.x - 20, GROUND_Y - 210, `CRÍTICO! -${n}`, '#ffd954', 24);
      this.spawnBurst(ix, iy, ['#ffd954', '#ff7b3d', '#36d69d', '#fff8d6'], 26, 7.0, 0.14);
      this.spawnRing(ix, iy, '#ffd954', 64);
      this.spawnRegionalImpactScatter(ix, iy - 10, 4);
    } else {
      this.spawnBurst(ix, iy, ['#ffe47a', '#ff9b54', '#ffffff'], 8, 3.8, 0.12);
    }

    if (this.B.hp <= 0) {
      this.finishRound('player');
    }
  }

  private throwRegionalFood(): void {
    const sx = this.B.x - 16;
    const sy = GROUND_Y - 155;
    const T2 = 50 + Math.random() * 30;
    const g = 0.25;
    const px = this.P.x + 11;
    const py = this.P.y + 18;
    const kind = this.nextRegionalFood();
    this.lastFoodLabel = this.sprites.foods[kind].label;

    this.foods.push({
      x: sx,
      y: sy,
      vx: (px - sx) / T2,
      vy: (py - sy - 0.5 * g * T2 * T2) / T2,
      g,
      kind,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() < 0.5 ? -1 : 1) * (0.12 + Math.random() * 0.12),
      scale: 1,
      trail: [],
    });
  }

  private updateAmbientParticles(): void {
    // Gentle fireflies / golden embers drifting in the sunset air on menus
    if (this.tick % 16 === 0 && this.particles.length < 24) {
      this.particles.push({
        x: Math.random() * LOGICAL_W,
        y: 60 + Math.random() * 270,
        vx: (Math.random() - 0.5) * 0.35,
        vy: -0.25 - Math.random() * 0.35,
        g: 0,
        size: 1.5 + Math.random() * 2,
        color: Math.random() < 0.65 ? '#ffd978' : '#7ff5c0',
        alpha: 0.7,
        life: 90,
        maxLife: 90,
        kind: 'circle',
      });
    }
    this.stepParticles();
  }

  private stepParticles(): void {
    for (const p of this.particles) {
      p.life--;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.g;
      if (p.rot !== undefined && p.vrot !== undefined) {
        p.rot += p.vrot;
      }
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    for (const g of this.dashGhosts) {
      g.life--;
    }
    this.dashGhosts = this.dashGhosts.filter((g) => g.life > 0);

    for (const f of this.impactFoods) {
      f.life--;
      f.x += f.vx;
      f.y += f.vy;
      f.vy += 0.22;
      f.rot += f.vrot;
    }
    this.impactFoods = this.impactFoods.filter((f) => f.life > 0);
  }

  private update(): void {
    if (this.gameMode === 'online') {
      this.updateOnlineClientFrame();
      return;
    }
    if (this.introTimer > 0) this.introTimer--;

    // Smooth boss HP damage trail in all phases
    if (this.B.trailHp > this.B.hp) {
      this.B.trailHp = Math.max(
        this.B.hp,
        this.B.trailHp - Math.max(0.35, (this.B.trailHp - this.B.hp) * 0.08)
      );
    }

    // Handle Round Presentation ("ROUND 1 / 2 / 3 — PREPARE-SE!")
    if (this.roundState.roundPhase === 'round_intro') {
      if (this.roundBannerTimer > 0) this.roundBannerTimer--;
      this.updateAmbientParticles();
      if (this.roundBannerTimer <= 0) {
        this.roundState = beginRoundFight(this.roundState);
        this.pop(LOGICAL_W / 2, 165, 'LUTE!', '#ffe57a', 30);
        gameAudio.sfxFightStart();
        this.emitHud();
      }
      return;
    }

    // Handle Round End transition ("VITÓRIA DO JOGADOR!" / "VITÓRIA DO CHEFÃO!" / 1-1 Tiebreaker)
    if (this.roundState.roundPhase === 'round_end') {
      if (this.roundBannerTimer > 0) this.roundBannerTimer--;
      if (this.tick % 14 === 0) {
        const cx = this.roundState.lastRoundWinner === 'player' ? this.P.x + 11 : this.B.x;
        const cy = this.roundState.lastRoundWinner === 'player' ? this.P.y + 10 : GROUND_Y - 120;
        const colors =
          this.roundState.lastRoundWinner === 'player'
            ? ['#36d69d', '#f4c553', '#ffffff']
            : ['#ff5c74', '#ffae38', '#ffe47a'];
        this.spawnBurst(cx, cy, colors, 10, 4.4, 0.1);
      }
      this.stepParticles();
      if (this.roundBannerTimer <= 0) {
        this.roundState = advanceToNextRound(this.roundState);
        this.resetRoundState();
        this.introTimer = 0;
        this.roundBannerDuration = 95;
        this.roundBannerTimer = 95;
        gameAudio.sfxRoundStart();
        this.emitHud();
      }
      return;
    }

    // Handle Match Final Victory Celebration ("VITÓRIA FINAL!")
    if (this.roundState.roundPhase === 'match_end') {
      if (this.roundBannerTimer > 0) this.roundBannerTimer--;
      if (this.tick % 10 === 0) {
        const fx = 110 + Math.random() * (LOGICAL_W - 220);
        const fy = 65 + Math.random() * 170;
        const colors =
          this.roundState.matchWinner === 'player'
            ? ['#f4c553', '#36d69d', '#66e3ff', '#ffffff']
            : ['#ff5468', '#ffae38', '#c084fc', '#ffffff'];
        this.spawnBurst(fx, fy, colors, 18, 5.6, 0.08);
        this.spawnRing(fx, fy, colors[0], 54);
      }
      this.stepParticles();
      if (this.roundBannerTimer <= 0) {
        if (
          this.gameMode === 'tournament' &&
          this.activeTournamentMatchId &&
          this.opponentFighterId &&
          this.roundState.matchWinner
        ) {
          const outcome: TournamentMatchOutcome = {
            matchId: this.activeTournamentMatchId,
            playerFighterId: this.playerFighterId,
            opponentFighterId: this.opponentFighterId,
            winner: this.roundState.matchWinner,
            playerRounds: this.roundState.playerRounds,
            opponentRounds: this.roundState.bossRounds,
            arenaId: this.selectedArenaId,
            scoreEarned: Math.max(250, this.score - this.matchStartScore),
          };
          this.activeTournamentMatchId = null;
          this.screen = 'title';
          this.endAt = performance.now();
          this.emitHud();
          this.onTournamentMatchComplete?.(outcome);
          return;
        }
        if (this.roundState.matchWinner === 'player') {
          this.screen = 'upgrade';
        } else {
          this.screen = 'lose';
        }
        this.endAt = performance.now();
        this.emitHud();
      }
      return;
    }

    if (this.comboTimer > 0) {
      this.comboTimer--;
      if (this.comboTimer === 0) this.combo = 0;
    }

    const oppMeta = this.getActiveOpponentMeta();
    const fighter = getFighterConfig(this.playerFighterId);
    const isCampaignStage4 = this.gameMode === 'campaign' && this.stage === 4;
    const ph = this.B.hp < oppMeta.maxHp / 2 ? 2 : 1;

    const mv = (this.keys.r ? 1 : 0) - (this.keys.l ? 1 : 0);
    const isGuarding =
      this.P.on === 1 && this.keys.guard && !this.P.hold && this.P.dash <= 0 && !this.playerAnim.activeMove;
    if (mv && this.P.dash <= 0 && !this.playerAnim.activeMove) this.P.f = mv as 1 | -1;

    if (this.P.dashCD > 0) this.P.dashCD--;
    if (this.specialCD > 0) this.specialCD--;
    if (this.P.postDashTimer > 0) this.P.postDashTimer--;
    if (this.P.attackAnim > 0) this.P.attackAnim--;
    if (this.P.hurtAnim > 0) this.P.hurtAnim--;
    if (this.P.guardSpark > 0) this.P.guardSpark--;

    if (this.queued.dash && this.isDashEnabled() && this.P.dashCD <= 0) {
      const oppDir = this.B.x >= this.P.x + this.P.w / 2 ? 1 : -1;
      const dodgingBack = mv !== 0 && mv !== oppDir;
      this.P.dash = 12;
      this.P.dashCD = fighter.combat.dashCooldown;
      this.P.inv = Math.max(this.P.inv, 16);
      if (fighter.combat.postDashBurst) {
        this.P.postDashTimer = 34;
      }
      if (dodgingBack) {
        triggerReaction(this.playerAnim, 'dodge_back', 14);
      } else if (fighter.combat.canRoll) {
        triggerReaction(this.playerAnim, 'roll', 15);
      } else {
        triggerReaction(this.playerAnim, 'dodge_fwd', 14);
      }
      gameAudio.sfxDash();
      this.spawnBurst(
        this.P.x + 11,
        this.P.y + 20,
        [fighter.accentColor, '#ffffff', fighter.secondaryColor],
        10,
        3.8,
        0.04
      );
    }

    const baseMoveSpeed = this.P.hold
      ? Math.min(2.7, fighter.combat.moveSpeed * 0.6)
      : isGuarding
        ? fighter.combat.moveSpeed * 0.22
        : this.playerAnim.activeMove
          ? fighter.combat.moveSpeed * 0.45
          : fighter.combat.moveSpeed;

    this.P.vx = this.P.dash > 0 ? this.P.f * fighter.combat.dashSpeed : mv * baseMoveSpeed;
    if (this.P.dash > 0) {
      this.P.dash--;
      if (this.P.dash % 2 === 0) {
        this.dashGhosts.push({ x: this.P.x, y: this.P.y, f: this.P.f, life: 12 });
      }
    }

    const wasOnGround = this.P.on === 1;
    if (this.queued.j && this.P.on) {
      this.P.vy = fighter.combat.jumpVelocity;
      this.P.on = 0;
      this.P.squash = -0.22;
      this.spawnBurst(this.P.x + 11, this.P.y + this.P.h, ['#f4d4a4', '#ffffff'], 6, 2.2, 0.08);
    }

    this.P.vy += 0.6;
    this.P.x = Math.max(0, Math.min(LOGICAL_W - this.P.w, this.P.x + this.P.vx));
    const pb = this.P.y + this.P.h;
    this.P.y += this.P.vy;
    this.P.on = 0;

    if (this.P.y + this.P.h >= GROUND_Y) {
      this.P.y = GROUND_Y - this.P.h;
      this.P.vy = 0;
      this.P.on = 1;
    }
    for (const p of PLATFORMS) {
      if (
        this.P.vy >= 0 &&
        pb <= p.y + 1 &&
        this.P.y + this.P.h >= p.y &&
        this.P.x + this.P.w > p.x &&
        this.P.x < p.x + p.w
      ) {
        this.P.y = p.y - this.P.h;
        this.P.vy = 0;
        this.P.on = 1;
      }
    }
    if (!wasOnGround && this.P.on === 1) {
      this.P.squash = 0.24;
      if (!this.playerAnim.activeMove) {
        triggerReaction(this.playerAnim, 'land', 9);
      }
      this.spawnBurst(this.P.x + 11, this.P.y + this.P.h, ['#f0d1a8', '#d9a477'], 5, 1.8, 0.08);
    }
    this.P.squash *= 0.78;
    if (this.P.muzzle > 0) this.P.muzzle--;
    if (this.P.inv > 0) this.P.inv--;
    if (this.P.cd > 0) this.P.cd--;

    const distToBoss = Math.abs(this.P.x + this.P.w / 2 - this.B.x);
    const closeRange = distToBoss < 105;
    const speedBonusFrames = Math.min(4, this.upgrades.fire * 2 + (fighter.stats.speed >= 9 ? 1 : 0));

    // Campaign Stage 4 melee / sword (100% preserved with articulated skeletal swings)
    if (isCampaignStage4 && (this.keys.s || this.queued.kick) && this.P.cd <= 0) {
      this.P.cd = this.swordActive > 0 ? 17 : 21;
      this.meleeAnim = 12;
      this.P.attackAnim = 13;
      const moveId = this.queued.kick ? 'front_kick' : this.swordActive > 0 ? 'hook' : 'jab';
      startMove(this.playerAnim, moveId, speedBonusFrames, this.swordActive > 0 ? 'ESPADA!' : undefined);
      gameAudio.sfxSword(this.swordActive > 0);
      if (
        Math.abs(this.P.x + this.P.w / 2 - this.B.x) < (this.swordActive > 0 ? 115 : 77) &&
        Math.abs(this.P.y + this.P.h - GROUND_Y + 80) < 95 &&
        this.P.f === (this.B.x > this.P.x + this.P.w / 2 ? 1 : -1)
      ) {
        if (this.swordActive > 0) {
          this.hitBoss(
            Math.round(5 + this.upgrades.damage + fighter.combat.damageBonus),
            false,
            this.B.x - this.P.f * 20,
            GROUND_Y - 120,
            'hit_heavy'
          );
          this.pop(this.B.x, GROUND_Y - 150, 'ESPADA!', '#fff099', 18);
          this.spawnRing(this.B.x - this.P.f * 20, GROUND_Y - 120, '#8fe8ff', 42);
        } else {
          this.hurt(1);
          this.pop(this.P.x + 11, this.P.y - 35, 'OSSO DURO!', '#ff8596', 15);
        }
      }
    }

    // Articulated Punch / Kick / Grab / Special Combo System (Campaign Stages 1-3 & ALL Tournament matches)
    if (!isCampaignStage4 && !this.P.hold) {
      const animOpts = {
        fighterId: fighter.id,
        crouching: this.keys.guard && this.P.on === 1,
        inAir: this.P.on === 0,
        closeRange,
      };

      // Special Attack (e.g. FÚRIA DO JAGUAR) or Grapple when holding Guard up close
      if (this.queued.special && this.specialCD <= 0) {
        this.P.f = this.B.x >= this.P.x + this.P.w / 2 ? 1 : -1;
        const doGrab = closeRange && (this.keys.guard || (fighter.id === 'guerreiro_jaguar' && distToBoss < 84));
        const specMove: AttackMoveId = doGrab ? 'grab' : 'special';
        const specLabel = doGrab ? 'AGARRAMENTO!' : fighter.combat.specialName.toUpperCase();
        if (this.playerAnim.activeMove) {
          this.playerAnim.bufferedInput = doGrab ? 'grab' : 'special';
        } else {
          startMove(this.playerAnim, specMove, 0, specLabel);
        }
        this.specialCD = doGrab ? 110 : 155;
        this.P.dash = Math.max(this.P.dash, doGrab ? 5 : 9);
        this.P.inv = Math.max(this.P.inv, 14);
        this.pop(this.P.x + 11, this.P.y - 38, specLabel, fighter.accentColor, 15);
        this.spawnRing(this.P.x + 11, this.P.y + 8, fighter.accentColor, 44);
        gameAudio.sfxDash();
      } else if (this.queued.kick || (this.keys.kick && !this.playerAnim.activeMove && this.P.cd <= 0)) {
        if (this.playerAnim.activeMove) {
          this.playerAnim.bufferedInput = 'kick';
        } else {
          const nextMove = resolveNextMove(this.playerAnim, 'kick', animOpts);
          startMove(this.playerAnim, nextMove, speedBonusFrames);
        }
      } else if (this.queued.s || (this.keys.s && !this.playerAnim.activeMove && this.P.cd <= 0)) {
        if (this.playerAnim.activeMove) {
          this.playerAnim.bufferedInput = 'punch';
        } else {
          const nextMove = resolveNextMove(this.playerAnim, 'punch', animOpts);
          startMove(this.playerAnim, nextMove, speedBonusFrames);
        }
      }
    }

    // Step Player Skeletal Animation & Execute Synchronized Hit on Exact hitFrame
    const { hitNow } = stepAnimState(this.playerAnim, {
      fighterId: fighter.id,
      crouching: this.keys.guard && this.P.on === 1,
      inAir: this.P.on === 0,
      closeRange,
      speedBonusFrames,
      specialLabel: fighter.combat.specialName.toUpperCase(),
    });

    if (hitNow && !isCampaignStage4 && !this.P.hold) {
      this.executePlayerStrike(hitNow, fighter, oppMeta);
    }

    // Pickup / Throw Juice Machine (Stages 1-3 & Tournament) — or Grapple if close with no machine
    if (!isCampaignStage4 && this.queued.a) {
      if (this.P.hold) {
        this.P.hold = 0;
        this.thrown.push({
          x: this.P.x + 11,
          y: this.P.y - 14,
          vx: this.P.f * 9,
          vy: -8,
          r: 0,
        });
        startMove(this.playerAnim, 'cross', 2, 'ARREMESSO!');
        this.P.attackAnim = 12;
        gameAudio.tone(420, 0.1, 'triangle', 0.04, 180);
      } else {
        const mIdx = this.machines.findIndex(
          (m) => Math.abs(m.x - (this.P.x + 11)) < 45 && this.P.y + this.P.h >= GROUND_Y - 45
        );
        if (mIdx >= 0) {
          this.machines.splice(mIdx, 1);
          this.P.hold = 1;
          this.pop(this.P.x + 11, this.P.y - 32, 'ARREMESSE!', '#7cf7e4', 15);
          gameAudio.tone(540, 0.09, 'sine', 0.045, 200);
        } else if (closeRange && !this.playerAnim.activeMove && this.specialCD <= 25) {
          // Close-range grapple shortcut when not picking up juice machine
          this.P.f = this.B.x >= this.P.x + this.P.w / 2 ? 1 : -1;
          startMove(this.playerAnim, 'grab', 0, 'AGARRAMENTO!');
          this.specialCD = 95;
          this.pop(this.P.x + 11, this.P.y - 34, 'AGARRAMENTO!', fighter.accentColor, 14);
        }
      }
    }

    // Stage 3 healing fruit baskets (Campaign Stage 3)
    if (this.gameMode === 'campaign' && this.stage === 3) {
      if (--this.healTimer <= 0) {
        if (this.heals.length < 2) {
          this.heals.push({ x: 65 + Math.random() * 660, y: GROUND_Y - 22, life: 650 });
        }
        this.healTimer = 300 + Math.random() * 160;
      }
      for (const h of this.heals) {
        h.life--;
        if (Math.abs(this.P.x + 11 - h.x) < 24 && this.P.y + this.P.h > GROUND_Y - 48) {
          this.P.hp = Math.min(fighter.combat.baseHp + this.upgrades.maxHp, this.P.hp + 1);
          h.life = 0;
          this.addScore(150);
          this.pop(h.x, h.y - 25, '+1 VIDA', '#8dffb6', 19);
          this.spawnBurst(h.x, h.y, ['#52f29c', '#ffe47a', '#ffffff'], 16, 4.2, 0.08);
          gameAudio.sfxHeal();
        }
      }
      this.heals = this.heals.filter((h) => h.life > 0);
    }

    // Campaign Stage 4 sword & game rain
    if (isCampaignStage4) {
      if (this.meleeAnim > 0) this.meleeAnim--;
      if (this.swordActive > 0) {
        this.swordActive--;
        if (this.swordActive === 0) {
          this.swordTimer = 600;
          this.rainTick = 6;
          this.pop(this.P.x + 11, this.P.y - 30, 'ESPADA SUMIU!', '#ffe49b', 14);
        }
      } else if (this.sword) {
        if (Math.abs(this.P.x + 11 - this.sword.x) < 27 && this.P.y + this.P.h > GROUND_Y - 55) {
          const sx = this.sword.x;
          this.sword = null;
          this.swordActive = 300;
          this.gameRain = [];
          this.addScore(200);
          this.pop(this.P.x + 11, this.P.y - 30, 'ESPADA 5s!', '#fff0a1', 18);
          this.spawnBurst(sx, GROUND_Y - 26, ['#8fe8ff', '#ffe47a', '#ffffff'], 20, 5.2, 0.08);
          gameAudio.sfxSword(true);
        }
      } else if (--this.swordTimer <= 0) {
        this.sword = { x: 80 + Math.random() * 630 };
      }
      this.updateGameRain();
    }

    // Juice machine spawning (Campaign Stages 1-3 & Tournament)
    if (!isCampaignStage4) this.tm--;
    if (!isCampaignStage4 && this.tm <= 0 && !this.machines.length && !this.P.hold) {
      this.machines.push({ x: 80 + Math.random() * 300, life: 620 });
      this.tm = 700 + Math.random() * 300;
    }
    this.machines.forEach((m) => m.life--);
    this.machines = this.machines.filter((m) => m.life > 0);

    // Bullets vs Boss / Tournament Opponent
    for (const b of this.bullets) {
      b.x += b.vx;
      if (b.vy) b.y += b.vy;
      b.life++;
      const oppBottomY = oppMeta.legacyStage ? GROUND_Y : this.B.y;
      const hitW = oppMeta.legacyStage === 1 ? 70 : oppMeta.legacyStage === 2 ? 55 : 49;
      const hitH = oppMeta.legacyStage === 1 ? 190 : oppMeta.legacyStage === 2 ? 165 : 155;
      if (Math.abs(b.x - this.B.x) < hitW && b.y > oppBottomY - hitH && b.y < oppBottomY + 12) {
        b.dead = true;
        this.hitBoss(b.damage, false, b.x, b.y);
      }
    }
    this.bullets = this.bullets.filter((b) => !b.dead && b.x > -20 && b.x < LOGICAL_W + 20);

    // Thrown Juice Machine vs Boss / Tournament Opponent
    for (const t of this.thrown) {
      t.vy += 0.28;
      t.x += t.vx;
      t.y += t.vy;
      t.r += 0.24;
      const oppBottomY = oppMeta.legacyStage ? GROUND_Y : this.B.y;
      const hitH = oppMeta.legacyStage === 1 ? 195 : oppMeta.legacyStage === 2 ? 155 : 155;
      if (t.x > this.B.x - 75 && t.x < this.B.x + 75 && t.y > oppBottomY - hitH && t.y < oppBottomY + 10) {
        t.dead = true;
        this.hitBoss(this.gameMode === 'tournament' ? 24 : 30, true, t.x, t.y);
      } else if (t.y > GROUND_Y) {
        t.dead = true;
        this.pop(t.x, GROUND_Y - 22, 'SPLASH!', '#ffd87a', 14);
        this.spawnBurst(t.x, GROUND_Y - 4, ['#ffd859', '#f08c24', '#88e3ec', '#ffffff'], 16, 4.5, 0.18);
        gameAudio.sfxSplash();
      }
    }
    this.thrown = this.thrown.filter((t) => !t.dead);

    // Track opponent horizontal velocity & step boss/opponent skeletal animation state
    const prevOppX = this.B.x;

    // Opponent AI (Campaign Bosses OR Tournament Fighter AI)
    if (this.gameMode === 'tournament' && oppMeta.fighter && !oppMeta.legacyStage) {
      this.updateTournamentFighterAI(oppMeta.fighter, ph);
    } else if (oppMeta.legacyStage === 4) {
      this.updateStage4CaveiraMan();
      if (this.gameMode === 'tournament') {
        this.updateGameRain();
      }
    } else if (oppMeta.legacyStage === 3) {
      this.updateStage3Rhallison(ph);
    } else if (oppMeta.legacyStage === 2) {
      this.updateStage2Noah(ph);
    } else {
      this.updateStage1Junior(ph);
    }

    this.bossVx = this.B.x - prevOppX;
    this.prevBossX = this.B.x;
    if (this.bossGuarding > 0) this.bossGuarding--;

    const oppFighterId: FighterId =
      oppMeta.fighter?.id ??
      (oppMeta.legacyStage === 1
        ? 'junior'
        : oppMeta.legacyStage === 2
          ? 'noah'
          : oppMeta.legacyStage === 3
            ? 'rhallison'
            : 'caveira_man');
    stepAnimState(this.bossAnim, {
      fighterId: oppFighterId,
      crouching: false,
      inAir: this.B.y < GROUND_Y - 2,
      closeRange: Math.abs(this.P.x + 11 - this.B.x) < 95,
      speedBonusFrames: 0,
      specialLabel: oppMeta.name,
    });

    // Update Tournament Opponent Projectiles
    if (this.oppProjectiles.length > 0) {
      this.updateOpponentProjectiles();
    }

    // Phase-2 ambient boss flames/embers
    if (ph === 2 && this.tick % 6 === 0) {
      this.particles.push({
        x: this.B.x + (Math.random() - 0.5) * 90,
        y: (oppMeta.legacyStage ? GROUND_Y : this.B.y) - 20 - Math.random() * 140,
        vx: (Math.random() - 0.5) * 0.8,
        vy: -1.4 - Math.random() * 1.4,
        g: -0.02,
        size: 3 + Math.random() * 3,
        color: Math.random() < 0.5 ? oppMeta.accentColor : oppMeta.secondaryColor,
        alpha: 0.9,
        life: 24,
        maxLife: 24,
        kind: 'circle',
      });
    }

    this.stepParticles();
  }

  /**
   * Executes synchronized melee hit + martial energy wave on the exact hitFrame of a skeletal attack.
   */
  private executePlayerStrike(
    move: MoveDefinition,
    fighter: FighterConfig,
    oppMeta: ReturnType<AmazonasBossEngine['getActiveOpponentMeta']>
  ): void {
    const pxCenter = this.P.x + this.P.w / 2;
    const pyCenter = this.P.y + 10;
    const bx = this.P.x + (this.P.f > 0 ? this.P.w + 8 : -8);
    const by = move.id === 'low_kick' ? this.P.y + 26 : move.id === 'high_kick' || move.id === 'uppercut' ? this.P.y - 6 : pyCenter;
    const inAir = this.P.on === 0;
    const baseDmg =
      (1 +
        this.upgrades.damage +
        fighter.combat.damageBonus +
        (inAir ? fighter.combat.aerialDamageBonus : 0)) *
      move.damageMult;

    this.P.muzzle = 5;
    this.P.attackAnim = 11;
    this.P.cd = Math.max(4, fighter.combat.fireCooldown - this.upgrades.fire * 2);

    if (move.isKick) {
      gameAudio.sfxKick();
    } else if (move.id === 'special' || move.id === 'grab') {
      gameAudio.sfxSword(true);
    } else {
      gameAudio.sfxShot();
    }

    // 1. Synchronized close-range martial melee check
    const oppBottomY = oppMeta.legacyStage ? GROUND_Y : this.B.y;
    const oppHalfW = oppMeta.legacyStage === 1 ? 66 : 48;
    const facingOpp = this.P.f === (this.B.x >= pxCenter ? 1 : -1);
    const inMeleeRange =
      facingOpp &&
      Math.abs(this.B.x - pxCenter) <= move.reach + oppHalfW &&
      Math.abs(pyCenter - (oppBottomY - 68)) < 115;

    if (inMeleeRange) {
      const meleeDmg = Math.max(2, Math.round(baseDmg * 1.45));
      const isHeavyFinisher =
        move.id === 'special' ||
        move.id === 'grab' ||
        move.id === 'uppercut' ||
        move.id === 'spin_kick' ||
        this.playerAnim.comboStep >= 3;

      const hitX = this.B.x - this.P.f * 18;
      const hitY = move.hitReaction === 'hit_head' ? oppBottomY - 125 : oppBottomY - 82;
      this.hitBoss(meleeDmg, isHeavyFinisher, hitX, hitY, move.hitReaction);

      // Physical knockback synced to strike impact
      const pushedX = this.B.x + this.P.f * move.knockback;
      this.B.x = Math.max(48, Math.min(LOGICAL_W - 48, pushedX));

      if (isHeavyFinisher) {
        this.pop(
          hitX,
          hitY - 26,
          move.id === 'special' ? fighter.combat.specialName.toUpperCase() + '!' : move.label + '!',
          fighter.accentColor,
          16
        );
      }
    }

    // 2. Signature martial energy wave (preserves ranged Boss fighting compatibility)
    if (move.firesProjectile && !inMeleeRange) {
      const shotStyle =
        move.isKick && fighter.combat.projectileStyle !== 'jaguar_claw'
          ? 'crescent_kick'
          : fighter.combat.projectileStyle;
      const shotSize =
        move.id === 'special'
          ? 1.65
          : shotStyle === 'jungle_heavy' || shotStyle === 'jaguar_claw'
            ? 1.38
            : shotStyle === 'boxer_shock' || shotStyle === 'crescent_kick'
              ? 1.24
              : 1;

      this.bullets.push({
        x: bx,
        y: by,
        vx: this.P.f * (fighter.combat.projectileSpeed + (move.id === 'special' ? 2.2 : 0)),
        damage: Math.max(1, Number(baseDmg.toFixed(1))),
        color: fighter.combat.projectileColor,
        glow: fighter.combat.projectileGlow,
        style: shotStyle,
        size: shotSize,
        life: 0,
      });

      // Signature Special fires a fan burst (e.g. FÚRIA DO JAGUAR triple claw wave!)
      if (move.id === 'special') {
        for (const vyOff of [-1.7, 1.7]) {
          this.bullets.push({
            x: bx - this.P.f * 6,
            y: by + vyOff * 6,
            vx: this.P.f * (fighter.combat.projectileSpeed + 1.4),
            vy: vyOff,
            damage: Math.max(1, Number((baseDmg * 0.65).toFixed(1))),
            color: fighter.secondaryColor,
            glow: fighter.accentColor,
            style: shotStyle,
            size: 1.25,
            life: 0,
          });
        }
      }

      // Combatente Veloz surprise twin burst right after Dash!
      if (fighter.combat.postDashBurst && this.P.postDashTimer > 0) {
        this.P.postDashTimer = 0;
        this.bullets.push({
          x: bx - this.P.f * 10,
          y: by - 10,
          vx: this.P.f * (fighter.combat.projectileSpeed + 1.6),
          damage: Math.max(1, Number((baseDmg * 0.9).toFixed(1))),
          color: fighter.secondaryColor,
          glow: fighter.accentColor,
          style: 'twin_bolt',
          size: 1.15,
          life: 0,
        });
        this.pop(this.P.x + 11, this.P.y - 26, 'ATAQUE SURPRESA!', '#7dd3fc', 13);
      } else if (inAir && fighter.combat.aerialDamageBonus >= 0.8) {
        this.spawnRing(bx, by, fighter.accentColor, 26);
      }
    } else if (move.id === 'special' && inMeleeRange) {
      // Special melee shockwave burst
      this.spawnBurst(bx, by, [fighter.accentColor, fighter.secondaryColor, '#ffffff'], 20, 5.8, 0.1);
      this.spawnRing(bx, by, fighter.accentColor, 56);
    }
  }

  // TOURNAMENT 1v1 FIGHTER AI (for all 7 fighters when fighting as CPU opponent)
  private updateTournamentFighterAI(opp: FighterConfig, ph: number): void {
    if (this.B.flash > 0) this.B.flash--;
    if (this.B.attackAnim > 0) this.B.attackAnim--;
    if (this.B.jumpCd > 0) this.B.jumpCd--;
    if (this.B.dash > 0) this.B.dash--;

    const px = this.P.x + this.P.w / 2;
    const py = this.P.y + this.P.h / 2;
    const dx = px - this.B.x;
    this.B.dir = dx < 0 ? -1 : 1;

    // Opponent gravity & ground landing
    this.B.vy += 0.56;
    this.B.y += this.B.vy;
    if (this.B.y >= GROUND_Y) {
      this.B.y = GROUND_Y;
      this.B.vy = 0;
    }

    const spdBase = 1.4 + (opp.stats.speed / 10) * 1.65;
    const moveSpd = ph === 2 ? spdBase * 1.25 : spdBase;

    if (this.B.st === 'walk') {
      // Maintain dynamic fighting range (close for Boxe/Selva, mid-range for Agile/Marcial)
      const preferredDist = opp.stats.strength >= 9 ? 135 : 230;
      if (Math.abs(dx) > preferredDist + 35) {
        this.B.x += this.B.dir * moveSpd;
      } else if (Math.abs(dx) < preferredDist - 55) {
        this.B.x -= this.B.dir * moveSpd * 0.72;
      } else {
        this.B.x += Math.sin(this.tick * 0.04) * moveSpd * 0.6;
      }
      this.B.x = Math.max(55, Math.min(LOGICAL_W - 55, this.B.x));

      // Agile jump to dodge incoming player bullets or launch aerial attacks
      const incomingThreat = this.bullets.some(
        (b) => Math.abs(b.x - this.B.x) < 110 && Math.abs(b.y - (this.B.y - 60)) < 60
      );
      if (
        this.B.y >= GROUND_Y - 1 &&
        this.B.jumpCd <= 0 &&
        (incomingThreat || (opp.stats.speed >= 8 && Math.random() < 0.015))
      ) {
        this.B.vy = -10.4 - (opp.stats.speed / 10) * 1.8;
        this.B.jumpCd = 78 - opp.stats.speed * 3;
      }

      // Standard signature martial attack (alternates punches, kicks, and combos)
      if (--this.B.thr <= 0) {
        this.B.attackAnim = 18;
        const aiMoves: AttackMoveId[] =
          opp.id === 'mestre_do_boxe'
            ? ['jab', 'cross', 'hook', 'uppercut']
            : opp.id === 'mestra_artes_marciais'
              ? ['front_kick', 'high_kick', 'spin_kick', 'side_kick']
              : opp.id === 'guerreiro_jaguar'
                ? ['cross', 'uppercut', 'side_kick', 'spin_kick', 'knee']
                : ['jab', 'cross', 'front_kick', 'side_kick', 'low_kick'];
        const chosenMove = aiMoves[Math.floor(Math.random() * aiMoves.length)];
        startMove(this.bossAnim, chosenMove, 0);

        const projSpd = 5.4 + (opp.stats.speed / 10) * 2.4 + (ph === 2 ? 0.9 : 0);
        const startY = this.B.y - 84;
        const ang = Math.atan2(py - startY, px - this.B.x);
        const vx = Math.cos(ang) * projSpd;
        const vy = Math.max(-2.6, Math.min(2.6, Math.sin(ang) * projSpd * 0.65));

        this.oppProjectiles.push({
          x: this.B.x + this.B.dir * 34,
          y: startY,
          vx,
          vy,
          color: opp.combat.projectileColor,
          glow: opp.combat.projectileGlow,
          style: opp.combat.projectileStyle,
          radius: opp.stats.strength >= 9 ? 15 : 11,
          damage: 1,
          life: 0,
        });

        // Fast fighters fire a staggered second strike in phase 2
        if (ph === 2 && opp.stats.speed >= 9) {
          this.oppProjectiles.push({
            x: this.B.x + this.B.dir * 20,
            y: startY - 22,
            vx: vx * 1.08,
            vy: vy * 0.85,
            color: opp.secondaryColor,
            glow: opp.accentColor,
            style: opp.combat.projectileStyle,
            radius: 10,
            damage: 1,
            life: 0,
          });
        }

        gameAudio.sfxShot();
        this.B.thr = Math.max(42, (ph === 2 ? 56 : 82) - opp.stats.speed * 2 + Math.random() * 24);
      }

      // Special Rush / Charge Burst
      if (--this.B.ult <= 0) {
        this.B.st = opp.stats.strength >= 9 ? 'rush' : 'charge';
        this.B.t = 0;
        startMove(this.bossAnim, 'special', 0, opp.combat.specialName.toUpperCase());
        this.pop(this.B.x, this.B.y - 165, opp.combat.specialName.toUpperCase() + '!', opp.accentColor, 14);
        gameAudio.sfxDash();
      }
    } else if (this.B.st === 'rush') {
      // Heavy Boxer / Jungle / Jaguar Warrior dashing rush strike
      this.B.t++;
      if (this.B.t < 24) {
        if (this.B.t % 8 === 0) {
          this.spawnRing(this.B.x, this.B.y - 80, opp.accentColor, 46);
        }
      } else if (this.B.t < 58) {
        const rushSpd = 5.4 + (opp.stats.speed / 10) * 2.2;
        this.B.x = Math.max(46, Math.min(LOGICAL_W - 46, this.B.x + this.B.dir * rushSpd));
        this.B.attackAnim = 8;
        if (this.B.t === 26 || this.B.t === 42) {
          startMove(this.bossAnim, this.B.t === 26 ? 'hook' : 'uppercut', 0);
        }
        if (this.B.t % 4 === 0) {
          this.spawnBurst(this.B.x - this.B.dir * 20, this.B.y - 40, [opp.accentColor, opp.secondaryColor], 4, 2.8, 0.08);
        }
        if (
          this.P.inv <= 0 &&
          Math.abs(px - this.B.x) < 58 &&
          Math.abs(py - (this.B.y - 68)) < 75
        ) {
          this.hurt(1);
        }
      } else {
        this.B.st = 'walk';
        this.B.t = 0;
        this.B.ult = ph === 2 ? 210 : 285;
      }
    } else if (this.B.st === 'charge') {
      // Agile / Martial Arts triple-fan special burst
      this.B.t++;
      if (this.B.t % 12 === 0 && this.B.t < 46) {
        this.spawnRing(this.B.x, this.B.y - 90, opp.accentColor, 54);
      }
      if (this.B.t === 48) {
        this.B.attackAnim = 22;
        startMove(this.bossAnim, 'spin_kick', 0);
        this.shake = 14;
        const angles = [-0.26, 0, 0.26];
        const baseDir = this.B.dir > 0 ? 0 : Math.PI;
        for (const offset of angles) {
          const ang = baseDir + offset;
          this.oppProjectiles.push({
            x: this.B.x + this.B.dir * 32,
            y: this.B.y - 85,
            vx: Math.cos(ang) * 6.8,
            vy: Math.sin(ang) * 4.5,
            color: opp.accentColor,
            glow: opp.secondaryColor,
            style: opp.combat.projectileStyle,
            radius: 13,
            damage: 1,
            life: 0,
          });
        }
        this.spawnBurst(this.B.x + this.B.dir * 24, this.B.y - 85, [opp.accentColor, '#ffffff', opp.secondaryColor], 18, 5.2, 0.1);
        gameAudio.sfxKick();
      }
      if (this.B.t >= 72) {
        this.B.st = 'walk';
        this.B.t = 0;
        this.B.ult = ph === 2 ? 220 : 300;
      }
    }
  }

  private updateOpponentProjectiles(): void {
    const px = this.P.x + this.P.w / 2;
    const py = this.P.y + this.P.h / 2;

    for (const p of this.oppProjectiles) {
      p.x += p.vx;
      p.y += p.vy;
      p.life++;

      if (this.P.inv <= 0 && Math.hypot(p.x - px, p.y - py) < p.radius + 13) {
        p.dead = true;
        this.hurt(p.damage);
        this.spawnBurst(p.x, p.y, [p.color, p.glow, '#ffffff'], 12, 4.2, 0.12);
      } else if (p.y > GROUND_Y - 2) {
        p.dead = true;
        this.spawnBurst(p.x, GROUND_Y - 4, [p.color, p.glow], 6, 2.8, 0.14);
      }
    }

    this.oppProjectiles = this.oppProjectiles.filter(
      (p) => !p.dead && p.x > -40 && p.x < LOGICAL_W + 40 && p.y > -40 && p.life < 240
    );
  }

  // STAGE 1: JÚNIOR (preserves exact Stage 1 AI + throws/rains Tambaqui, Pirarucu, Abacaxi, Banana, Cupuaçu, Tucumã)
  private updateStage1Junior(ph: number): void {
    if (this.B.mouth > 0) this.B.mouth--;
    if (this.B.flash > 0) this.B.flash--;

    if (this.B.st === 'walk') {
      this.B.x += this.B.dir * 0.5 * ph;
      if (this.B.x < 600) this.B.dir = 1;
      if (this.B.x > 700) this.B.dir = -1;

      if (--this.B.thr <= 0) {
        this.throwRegionalFood();
        startMove(this.bossAnim, Math.random() < 0.5 ? 'hook' : 'cross', 0);
        this.B.thr = (ph === 2 ? 50 : 85) + Math.random() * 30;
        this.B.mouth = 12;
      }
      if (--this.B.ult <= 0) {
        this.B.st = 'charge';
        this.B.t = 0;
      }
    } else {
      this.B.t++;
      if (this.B.t === 10) gameAudio.shout();
      if (this.B.t % 12 === 0 && this.B.t < 150) {
        this.spawnRing(this.B.x, GROUND_Y - 110, '#f4c553', 55);
      }
      if (this.B.t >= 150) {
        startMove(this.bossAnim, 'special', 0);
        this.waves.push({ x: this.B.x - 70, v: -4.5, age: 0 });
        this.shake = 40;
        this.B.mouth = 30;
        this.spawnBurst(this.B.x - 65, GROUND_Y - 12, ['#f4c553', '#ff7b3d', '#ffffff'], 24, 6.2, 0.16);
        for (let i = 0; i < 7; i++) {
          const kind = this.nextRegionalFood();
          this.foods.push({
            x: 24 + Math.random() * (this.B.x - 130),
            y: -24 - Math.random() * 125,
            vx: (Math.random() - 0.5) * 0.4,
            vy: 2,
            g: 0.05,
            kind,
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() < 0.5 ? -1 : 1) * (0.09 + Math.random() * 0.09),
            scale: 1,
            trail: [],
          });
        }
        this.B.ult = ph === 2 ? 500 : 720;
        this.B.st = 'walk';
      }
    }

    // Update regional food projectiles
    for (const f of this.foods) {
      f.trail.push({ x: f.x, y: f.y });
      if (f.trail.length > 7) f.trail.shift();

      f.vy += f.g;
      f.x += f.vx;
      f.y += f.vy;
      f.rot += f.vrot;

      const meta = this.sprites.foods[f.kind];

      // Hit player check (exact radius 20)
      if (this.P.inv <= 0 && Math.hypot(f.x - (this.P.x + 11), f.y - (this.P.y + 18)) < 20) {
        f.dead = true;
        this.hurt(1);
        this.spawnBurst(f.x, f.y, meta.splashColors, 16, 4.8, 0.18);
        this.spawnRing(f.x, f.y, meta.splashColors[0], 30);
        this.pop(f.x, f.y - 16, meta.label.toUpperCase() + '!', meta.splashColors[0], 13);
        gameAudio.sfxSplash();
      } else if (f.y >= GROUND_Y - 4) {
        // Ground splash visual effect
        f.dead = true;
        this.spawnBurst(f.x, GROUND_Y - 4, meta.splashColors, 10, 3.6, 0.2);
      }
    }
    this.foods = this.foods.filter((f) => !f.dead && f.y < GROUND_Y + 10 && f.x > -40);

    // Shockwaves
    for (const w of this.waves) {
      w.x += w.v;
      w.age++;
      if (w.age % 3 === 0) {
        this.particles.push({
          x: w.x + 8,
          y: GROUND_Y - 6,
          vx: 1 + Math.random(),
          vy: -1.2 - Math.random() * 1.4,
          g: 0.1,
          size: 3 + Math.random() * 2.5,
          color: '#ffd86b',
          alpha: 0.85,
          life: 16,
          maxLife: 16,
          kind: 'circle',
        });
      }
      if (this.P.y + this.P.h > GROUND_Y - 26 && Math.abs(this.P.x + 11 - w.x) < 18) {
        this.hurt(2);
      }
    }
    this.waves = this.waves.filter((w) => w.x > -45);
  }

  // STAGE 2: NOAH (preserves exact Stage 2 AI — arena chase, slap, "Eu ru!", glow back-turn)
  private updateStage2Noah(ph: number): void {
    if (this.B.flash > 0) this.B.flash--;
    if (this.B.slap > 0) {
      this.B.slap--;
      if (this.B.slap === 9) {
        this.spawnBurst(this.B.x + this.B.dir * 52, GROUND_Y - 72, ['#ffe082', '#36d69d', '#ffffff'], 12, 4.4, 0.12);
        if (Math.abs(this.P.x + 11 - this.B.x) < 105 && this.P.y + this.P.h > GROUND_Y - 112) {
          this.hurt(1);
        }
      }
    }
    if (this.B.glow > 0) this.B.glow--;
    if (this.B.said > 0) this.B.said--;

    if (this.B.st === 'walk') {
      const dx = this.P.x + this.P.w / 2 - this.B.x;
      if (Math.abs(dx) > 64) this.B.dir = (Math.sign(dx) || 1) as 1 | -1;
      this.B.x = Math.max(62, Math.min(LOGICAL_W - 62, this.B.x + this.B.dir * (ph === 2 ? 1.8 : 1.25)));

      if (--this.B.thr <= 0) {
        this.B.dir = this.P.x + 11 < this.B.x ? -1 : 1;
        this.B.slap = 25;
        startMove(this.bossAnim, Math.random() < 0.5 ? 'hook' : 'front_kick', 0);
        this.B.thr = ph === 2 ? 75 : 115;
      }
      if (--this.B.ult <= 0) {
        this.B.st = 'charge';
        this.B.t = 0;
        this.B.glow = 0;
      }
      if (Math.random() < 0.0017) {
        this.B.said = 75;
        gameAudio.speakEuRu();
      }
    } else {
      this.B.t++;
      if (this.B.t === 12) {
        this.B.said = 75;
        gameAudio.speakEuRu();
      }
      if (this.B.t === 65) {
        this.B.glow = 85;
        startMove(this.bossAnim, 'special', 0);
        this.shake = 14;
        this.spawnRing(this.B.x, GROUND_Y - 95, '#fff3a6', 140);
        this.spawnBurst(this.B.x, GROUND_Y - 95, ['#fff7b8', '#f4c553', '#36d69d'], 24, 6.5, 0.06);
        const front = this.P.f === (this.B.x > this.P.x + this.P.w / 2 ? 1 : -1);
        if (Math.abs(this.P.x + this.P.w / 2 - this.B.x) < 590 && this.P.y + this.P.h > GROUND_Y - 170) {
          if (front) {
            this.hurt(2);
          } else {
            this.hurt(1);
            this.addScore(120);
            this.pop(this.P.x + 11, this.P.y - 24, 'COSTAS: DANO REDUZIDO!', '#8effd8', 14);
          }
        }
      }
      if (this.B.t >= 150) {
        this.B.st = 'walk';
        this.B.ult = ph === 2 ? 300 : 430;
        this.B.t = 0;
      }
    }
  }

  // STAGE 3: RHALLISON (preserves exact Stage 3 AI — chase, kick, rush, horse audio)
  private updateStage3Rhallison(ph: number): void {
    if (this.B.flash > 0) this.B.flash--;
    if (this.B.slap > 0) this.B.slap--;
    const dx = this.P.x + this.P.w / 2 - this.B.x;
    this.B.dir = dx < 0 ? -1 : 1;

    if (this.B.st === 'walk') {
      this.B.x = Math.max(45, Math.min(LOGICAL_W - 45, this.B.x + this.B.dir * (ph === 2 ? 3.05 : 2.3)));
      if (--this.B.thr <= 0) {
        this.B.st = 'kick';
        this.B.t = 0;
        startMove(this.bossAnim, Math.random() < 0.5 ? 'spin_kick' : 'side_kick', 0);
        this.B.thr = ph === 2 ? 75 : 115;
      }
      if (--this.B.ult <= 0) {
        this.B.st = 'rush';
        this.B.t = 0;
        this.B.ult = ph === 2 ? 225 : 325;
        this.B.dir = dx < 0 ? -1 : 1;
        gameAudio.sfxHorse();
      }
    } else if (this.B.st === 'kick') {
      this.B.t++;
      if (this.B.t === 9) gameAudio.sfxHorse();
      if (this.B.t === 23) {
        gameAudio.sfxKick();
        this.shake = 10;
        this.spawnBurst(this.B.x + this.B.dir * 45, GROUND_Y - 50, ['#48b8ff', '#ffd966', '#ffffff'], 16, 5.5, 0.15);
        this.spawnRing(this.B.x + this.B.dir * 45, GROUND_Y - 50, '#48b8ff', 48);
        if (Math.abs(this.P.x + 11 - this.B.x) < 110 && this.P.y + this.P.h > GROUND_Y - 95) {
          this.hurt(1);
        }
      }
      if (this.B.t >= 39) {
        this.B.st = 'walk';
        this.B.t = 0;
      }
    } else if (this.B.st === 'rush') {
      this.B.t++;
      this.B.x = Math.max(38, Math.min(LOGICAL_W - 38, this.B.x + this.B.dir * (ph === 2 ? 7.8 : 6.2)));
      if (this.B.t % 16 === 0) {
        startMove(this.bossAnim, 'knee', 0);
      }
      if (this.B.t % 3 === 0) {
        this.particles.push({
          x: this.B.x - this.B.dir * 32,
          y: GROUND_Y - 12 - Math.random() * 20,
          vx: -this.B.dir * 2.5,
          vy: -0.8 - Math.random() * 1.2,
          g: 0.08,
          size: 4 + Math.random() * 3,
          color: '#6ad1ff',
          alpha: 0.85,
          life: 16,
          maxLife: 16,
          kind: 'circle',
        });
      }
      if (this.B.t % 16 === 0) {
        gameAudio.sfxKick();
        if (Math.abs(this.P.x + 11 - this.B.x) < 65 && this.P.y + this.P.h > GROUND_Y - 90) {
          this.hurt(1);
        }
      }
      if (this.B.t >= 50 || this.B.x <= 38 || this.B.x >= LOGICAL_W - 38) {
        this.B.st = 'walk';
        this.B.t = 0;
      }
    }
  }

  // STAGE 4: CAVEIRA MAN (preserves exact Stage 4 AI + game rain)
  private updateStage4CaveiraMan(): void {
    if (this.B.flash > 0) this.B.flash--;
    this.B.dir = this.P.x + 11 < this.B.x ? -1 : 1;
    if (Math.abs(this.P.x + 11 - this.B.x) > 85) {
      this.B.x = Math.max(50, Math.min(LOGICAL_W - 50, this.B.x + this.B.dir * 0.48));
    }
  }

  private updateGameRain(): void {
    if (this.swordActive > 0) {
      this.gameRain.length = 0;
      return;
    }
    const enraged = this.B.hp < BOSS_CONFIGS[4].maxHp / 2;
    if (--this.rainTick <= 0) {
      const count = (enraged ? 3 : 2) + (Math.random() < 0.4 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        const aim = Math.random() < 0.4;
        const x = Math.max(
          25,
          Math.min(
            LOGICAL_W - 25,
            aim ? this.P.x + 11 + (Math.random() - 0.5) * 155 : 25 + Math.random() * (LOGICAL_W - 50)
          )
        );
        this.gameRain.push({
          x,
          y: -25 - Math.random() * 125,
          vy: 5.6 + Math.random() * 2.7 + (enraged ? 1.4 : 0),
          type: Math.random() < 0.65 ? 0 : 1,
          spin: Math.random() * 6.28,
          life: 0,
        });
      }
      this.rainTick = enraged ? 10 + Math.random() * 5 : 13 + Math.random() * 6;
      if (this.gameRain.length > 48) this.gameRain.splice(0, this.gameRain.length - 48);
    }

    for (const o of this.gameRain) {
      o.life++;
      o.y += o.vy;
      o.spin += 0.1;
      const r = o.type === 0 ? 13 : 17;
      if (
        !o.dead &&
        o.x + r > this.P.x &&
        o.x - r < this.P.x + this.P.w &&
        o.y + r > this.P.y &&
        o.y - r < this.P.y + this.P.h
      ) {
        o.dead = true;
        if (this.P.inv <= 0) {
          this.hurt(2);
          this.pop(this.P.x + 11, this.P.y - 24, '-2 VIDA!', '#ff8f85', 16);
        }
      }
      if (o.y > GROUND_Y - 8) {
        o.dead = true;
        this.spawnBurst(o.x, GROUND_Y - 6, ['#c084fc', '#f4c553', '#8ca0c9'], 6, 3.2, 0.18);
        if (Math.random() < 0.25) {
          this.pop(o.x, GROUND_Y - 18, 'CRASH!', '#f5c78a', 11);
        }
      }
    }
    this.gameRain = this.gameRain.filter((o) => !o.dead && o.y < GROUND_Y + 30);
  }

  // ==================== HIGH-RESOLUTION RENDERING ====================

  private draw(): void {
    const x = this.ctx;
    x.save();
    x.setTransform(this.renderScale, 0, 0, this.renderScale, 0, 0);
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'high';

    if (this.shake > 0) {
      const mag = (this.shake / 40) * 9;
      x.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    // 1. Selected Amazonian Arena Cinematic Backdrop
    this.drawArenaBackdrop(x);

    // 2. Colonial Belle Époque Floating Platforms
    this.drawPlatforms(x);

    if (this.gameMode === 'online' && this.onlineSnapshot) {
      this.drawOnlineScene(x, this.onlineSnapshot);
      x.restore();
      return;
    }

    // 3. Pickups & Arena Props
    this.drawPickups(x);

    // 4. Bosses (with shadows, aura, entrance effect & floating nameplate)
    this.drawCurrentBoss(x);

    // 5. Stage 4 Game Rain (Campaign Stage 4 or Tournament vs Caveira Man)
    const oppMeta = this.getActiveOpponentMeta();
    if (oppMeta.legacyStage === 4) {
      this.drawGameRain(x);
    }

    // 6. Shockwaves
    this.drawWaves(x);

    // 7. Thrown Amazonian Regional Foods (with trail, rotation, shadow)
    this.drawRegionalFoods(x);

    // 8. Thrown Juice Machine
    this.drawThrownMachines(x);

    // 9. Player & Opponent Projectiles
    this.drawOpponentProjectiles(x);
    this.drawBullets(x);

    // 10. Dash Afterimages & HD Articulated / Sprite Player
    this.drawDashGhosts(x);
    this.drawPlayer(x);

    // 11. Impact Fruits & Dynamic Particles
    this.drawImpactFoods(x);
    this.drawParticles(x);

    // 12. Floating Combat Callouts & Telegraph Warnings
    this.drawCombatCallouts(x);

    x.restore();
  }

  private updateOnlineClientFrame(): void {
    if (!this.onlineSnapshot) return;
    if (this.onlineInputEmitter && this.onlineSnapshot.roundPhase === 'fighting') {
      this.onlineInputEmitter(
        {
          l: this.keys.l,
          r: this.keys.r,
          j: this.keys.j,
          s: this.keys.s,
          kick: this.keys.kick,
          guard: this.keys.guard,
          special: this.keys.special,
          dash: this.keys.dash,
          a: this.keys.a,
        },
        this.onlineSnapshot.currentRound
      );
    }

    const lerp = 0.45;
    this.onlineRenderP1.x += (this.onlineSnapshot.p1.x - this.onlineRenderP1.x) * lerp;
    this.onlineRenderP1.y += (this.onlineSnapshot.p1.y - this.onlineRenderP1.y) * lerp;
    this.onlineRenderP2.x += (this.onlineSnapshot.p2.x - this.onlineRenderP2.x) * lerp;
    this.onlineRenderP2.y += (this.onlineSnapshot.p2.y - this.onlineRenderP2.y) * lerp;

    if (this.onlineSnapshot.roundPhase === 'match_end' && this.onlineMatchEndTimer > 0) {
      this.onlineMatchEndTimer--;
      if (this.onlineMatchEndTimer <= 13 || this.onlineMatchEndTimer % 10 === 0) {
        this.emitHud();
      }
    }

    if (this.onlineSnapshot.roundPhase === 'round_intro') {
      this.updateAmbientParticles();
    } else {
      this.stepParticles();
    }
  }

  private drawOnlineScene(x: CanvasRenderingContext2D, snap: OnlineMatchSnapshot): void {
    const bob = Math.sin(this.tick * 0.08) * 3.5;

    // Juice machines on arena floor
    for (const m of snap.machines) {
      x.fillStyle = 'rgba(0, 0, 0, 0.38)';
      x.beginPath();
      x.ellipse(m.x, GROUND_Y + 1, 18, 4.5, 0, 0, Math.PI * 2);
      x.fill();
      x.drawImage(this.sprites.juiceMachine, m.x - 20, GROUND_Y - 48, 40, 50);
      this.drawLabelPill(x, m.x, GROUND_Y - 56 + bob * 0.5, 'PEGAR ▼', '#8fffe6');
    }

    // Thrown machines
    for (const t of snap.thrownMachines) {
      x.save();
      x.translate(t.x, t.y);
      x.rotate(t.r);
      x.shadowColor = 'rgba(255, 214, 96, 0.7)';
      x.shadowBlur = 12;
      x.drawImage(this.sprites.juiceMachine, -19, -24, 38, 48);
      x.restore();
    }

    // Online projectiles (reuse exact martial projectile renderer)
    const prevBullets = this.bullets;
    this.bullets = snap.projectiles.map((p) => ({
      x: p.x,
      y: p.y,
      vx: p.vx,
      vy: p.vy,
      damage: 1,
      color: p.color,
      glow: p.glow,
      style: p.style,
      size: p.size,
      life: 1,
    }));
    this.drawBullets(x);
    this.bullets = prevBullets;

    // Draw P1 and P2 articulated fighters
    this.drawOnlineFighter(x, snap.p1, this.onlineRenderP1);
    this.drawOnlineFighter(x, snap.p2, this.onlineRenderP2);

    this.drawParticles(x);
    this.drawCombatCallouts(x);
  }

  private drawOnlineFighter(
    x: CanvasRenderingContext2D,
    f: OnlineFighterSnapshot,
    renderPos: { x: number; y: number }
  ): void {
    const fighter = getFighterConfig(f.fighterId);
    const invBlinkAlpha = f.inv > 0 && (f.inv >> 2) % 2 ? 0.58 : 1;
    const cx = renderPos.x + 11;
    const cy = renderPos.y + 36;

    const groundDist = Math.max(0.35, 1 - (GROUND_Y - cy) / 220);
    x.fillStyle = `rgba(8, 6, 18, ${0.48 * groundDist})`;
    x.beginPath();
    x.ellipse(cx, GROUND_Y + 2, 28 * groundDist, 5.5 * groundDist, 0, 0, Math.PI * 2);
    x.fill();

    if (f.action === 'victory') {
      const aura = x.createRadialGradient(cx, cy - 62, 10, cx, cy - 62, 78);
      aura.addColorStop(0, 'rgba(244, 197, 83, 0.52)');
      aura.addColorStop(0.6, 'rgba(54, 214, 157, 0.24)');
      aura.addColorStop(1, 'rgba(54, 214, 157, 0)');
      x.fillStyle = aura;
      x.beginPath();
      x.arc(cx, cy - 62, 78, 0, Math.PI * 2);
      x.fill();
    }

    const resolved = this.resolveLegacyBossSprite(fighter.id, false);
    const { topY } = drawArticulatedFighter(x, {
      fighterId: fighter.id,
      x: cx,
      y: cy,
      facing: f.facing,
      targetHeight: fighter.renderHeight,
      action: f.action,
      actionProgress: f.actionProgress,
      tick: this.tick,
      isGrounded: cy >= GROUND_Y - 2,
      flashHit: f.flashHit > 0,
      glowAura: f.action === 'victory' || f.activeMoveId === 'special',
      alpha: invBlinkAlpha,
      holdingMachineCanvas: f.holdingMachine ? this.sprites.juiceMachine : null,
      guardSpark: f.guardSpark,
      activeMoveId: f.activeMoveId,
      overrideSprite: resolved.sprite,
      overrideNativeFacing: resolved.nativeFacing,
    });

    const isLocal = f.slot === this.onlineLocalSlot;
    const tagColor = isLocal ? '#36d69d' : '#ff8a97';
    const clampedX = Math.max(60, Math.min(LOGICAL_W - 60, cx));
    this.drawLabelPill(
      x,
      clampedX,
      Math.max(64, topY - 6),
      `${f.name}${isLocal ? ' (VOCÊ)' : ''}`,
      tagColor,
      !isLocal
    );
  }

  private drawArenaBackdrop(x: CanvasRenderingContext2D): void {
    const arena = getArenaConfig(this.selectedArenaId);
    const activeImg =
      this.arenaImages.get(arena.id) || this.arenaImages.get(DEFAULT_ARENA_ID);

    if (activeImg && activeImg.complete && activeImg.naturalWidth > 0) {
      // Uniform aspect-preserving 16:9 cover crop aligned so each arena's floor sits cleanly at GROUND_Y (340)
      const iw = activeImg.naturalWidth;
      const ih = activeImg.naturalHeight;
      const scale = Math.max(LOGICAL_W / iw, LOGICAL_H / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      const dx = (LOGICAL_W - dw) * 0.5;
      const maxOffset = Math.max(6, dh - LOGICAL_H);
      const clampedOffset = Math.min(maxOffset, Math.max(0, arena.cropOffsetY));
      const dy = Math.min(0, LOGICAL_H - dh + clampedOffset);
      x.drawImage(activeImg, dx, dy, dw, dh);
    } else {
      const sky = x.createLinearGradient(0, 0, 0, LOGICAL_H);
      sky.addColorStop(0, '#10244a');
      sky.addColorStop(0.65, '#c45b42');
      sky.addColorStop(1, '#231926');
      x.fillStyle = sky;
      x.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    }

    // Subtle stage-tuned atmospheric color grade so every arena stays vibrant while foreground fighters stay crisp
    const stageOverlay: Record<number, string> = {
      1: 'rgba(18, 12, 26, 0.16)',
      2: 'rgba(8, 28, 32, 0.22)',
      3: 'rgba(10, 22, 42, 0.24)',
      4: 'rgba(24, 10, 36, 0.30)',
    };
    x.fillStyle = stageOverlay[this.stage] || 'rgba(14, 14, 24, 0.18)';
    x.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Top HUD readability gradient (clean, unobtrusive)
    const topScrim = x.createLinearGradient(0, 0, 0, 88);
    topScrim.addColorStop(0, 'rgba(8, 12, 22, 0.74)');
    topScrim.addColorStop(0.6, 'rgba(8, 12, 22, 0.28)');
    topScrim.addColorStop(1, 'rgba(8, 12, 22, 0)');
    x.fillStyle = topScrim;
    x.fillRect(0, 0, LOGICAL_W, 88);

    // Subtle ground-zone contrast band at GROUND_Y (340) so combat floor, footing & shadows read effortlessly on all 4 arenas
    const floorGrad = x.createLinearGradient(0, GROUND_Y - 12, 0, LOGICAL_H);
    floorGrad.addColorStop(0, 'rgba(14, 10, 20, 0)');
    floorGrad.addColorStop(0.24, 'rgba(16, 12, 22, 0.38)');
    floorGrad.addColorStop(1, 'rgba(10, 8, 18, 0.68)');
    x.fillStyle = floorGrad;
    x.fillRect(0, GROUND_Y - 12, LOGICAL_W, LOGICAL_H - GROUND_Y + 12);

    // Crisp illuminated ground line separating the combat arena floor
    const lineGrad = x.createLinearGradient(0, GROUND_Y, LOGICAL_W, GROUND_Y);
    lineGrad.addColorStop(0, 'rgba(244, 197, 83, 0.22)');
    lineGrad.addColorStop(0.5, arena.groundGlowColor);
    lineGrad.addColorStop(1, 'rgba(244, 197, 83, 0.22)');
    x.fillStyle = lineGrad;
    x.fillRect(0, GROUND_Y, LOGICAL_W, 2.5);

    // Boss Stage 2 glow flash illuminates the active arena
    if (this.stage === 2 && this.B.glow > 0) {
      const a = Math.min(0.42, (this.B.glow / 85) * 0.42);
      const glowGrad = x.createRadialGradient(this.B.x, GROUND_Y - 95, 10, this.B.x, GROUND_Y - 95, 420);
      glowGrad.addColorStop(0, `rgba(255, 246, 175, ${a})`);
      glowGrad.addColorStop(0.5, `rgba(244, 197, 83, ${a * 0.45})`);
      glowGrad.addColorStop(1, 'rgba(244, 197, 83, 0)');
      x.fillStyle = glowGrad;
      x.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    }
  }

  private drawPlatforms(x: CanvasRenderingContext2D): void {
    for (const p of PLATFORMS) {
      // Soft drop shadow on scene
      x.fillStyle = 'rgba(10, 8, 18, 0.42)';
      x.beginPath();
      x.roundRect(p.x + 3, p.y + 6, p.w, 16, 6);
      x.fill();

      // Ornate Teatro rose-stone balcony deck
      const deckGrad = x.createLinearGradient(p.x, p.y, p.x, p.y + 15);
      deckGrad.addColorStop(0, '#f7d694');
      deckGrad.addColorStop(0.26, '#d97a66');
      deckGrad.addColorStop(1, '#753838');
      x.fillStyle = deckGrad;
      x.strokeStyle = '#26141d';
      x.lineWidth = 2;
      x.beginPath();
      x.roundRect(p.x, p.y, p.w, 15, 5);
      x.fill();
      x.stroke();

      // Top highlight edge
      x.fillStyle = 'rgba(255, 248, 214, 0.85)';
      x.fillRect(p.x + 5, p.y + 1.5, p.w - 10, 2);

      // Architectural corbel notches
      x.fillStyle = 'rgba(42, 18, 24, 0.55)';
      for (let nx = p.x + 12; nx < p.x + p.w - 12; nx += 18) {
        x.fillRect(nx, p.y + 7, 9, 4);
      }
    }
  }

  private drawPickups(x: CanvasRenderingContext2D): void {
    const bob = Math.sin(this.tick * 0.08) * 3.5;

    // Stage 4 Amazonian Sword
    if (this.stage === 4 && this.sword) {
      const sx = this.sword.x;
      const halo = x.createRadialGradient(sx, GROUND_Y - 30 + bob, 4, sx, GROUND_Y - 30 + bob, 36);
      halo.addColorStop(0, 'rgba(143, 232, 255, 0.55)');
      halo.addColorStop(1, 'rgba(143, 232, 255, 0)');
      x.fillStyle = halo;
      x.beginPath();
      x.arc(sx, GROUND_Y - 30 + bob, 36, 0, Math.PI * 2);
      x.fill();

      x.drawImage(this.sprites.sword, sx - 16, GROUND_Y - 62 + bob, 32, 64);
      this.drawLabelPill(x, sx, GROUND_Y - 68 + bob, 'ESPADA', '#fff099');
    }

    // Stage 3 Healing Pickups
    for (const h of this.heals) {
      const hy = h.y + Math.sin(this.tick * 0.1 + h.x) * 3;
      x.drawImage(this.sprites.healBasket, h.x - 19, hy - 19, 38, 38);
    }

    // Juice Machine Pickups (Stages 1-3)
    for (const m of this.machines) {
      const pulse = 0.35 + Math.sin(this.tick * 0.12) * 0.16;
      const aura = x.createRadialGradient(m.x, GROUND_Y - 22, 6, m.x, GROUND_Y - 22, 34);
      aura.addColorStop(0, `rgba(116, 245, 224, ${pulse})`);
      aura.addColorStop(1, 'rgba(116, 245, 224, 0)');
      x.fillStyle = aura;
      x.beginPath();
      x.arc(m.x, GROUND_Y - 22, 34, 0, Math.PI * 2);
      x.fill();

      // Ground shadow
      x.fillStyle = 'rgba(0, 0, 0, 0.38)';
      x.beginPath();
      x.ellipse(m.x, GROUND_Y + 1, 18, 4.5, 0, 0, Math.PI * 2);
      x.fill();

      x.drawImage(this.sprites.juiceMachine, m.x - 20, GROUND_Y - 48, 40, 50);
      this.drawLabelPill(x, m.x, GROUND_Y - 56 + bob * 0.5, 'PEGAR ▼', '#8fffe6');
    }
  }

  private drawCurrentBoss(x: CanvasRenderingContext2D): void {
    const oppMeta = this.getActiveOpponentMeta();
    const phase2 = this.B.hp < oppMeta.maxHp / 2;
    const introOffset = this.introTimer > 0 ? Math.pow(this.introTimer / this.introDuration, 2) * 140 : 0;
    const bx = this.B.x + introOffset;
    const isCustomFighterOpp =
      this.gameMode === 'tournament' && oppMeta.fighter !== null && oppMeta.legacyStage === null;
    const oppCelebrating =
      this.screen === 'play' &&
      ((this.roundState.roundPhase === 'match_end' && this.roundState.matchWinner === 'boss') ||
        (this.roundState.roundPhase === 'round_end' && this.roundState.lastRoundWinner === 'boss'));
    const oppDefeated = this.B.hp <= 0;
    const byBase = isCustomFighterOpp ? this.B.y : GROUND_Y;

    // Grounded soft shadow tracking opponent position & jump height
    const oppAirScale = Math.max(0.45, 1 - (GROUND_Y - byBase) / 260);
    x.fillStyle = `rgba(8, 6, 16, ${0.52 * oppAirScale})`;
    x.beginPath();
    x.ellipse(
      bx,
      GROUND_Y + 2,
      (oppMeta.legacyStage === 1 ? 58 : 44) * oppAirScale,
      8 * oppAirScale,
      0,
      0,
      Math.PI * 2
    );
    x.fill();

    // Phase-2 / Charge Aura Glow behind Boss / Tournament Opponent
    if (phase2 || this.B.st === 'charge' || this.B.st === 'rush' || oppCelebrating) {
      const auraColor =
        this.B.st === 'charge' || oppCelebrating
          ? 'rgba(255, 212, 84, 0.38)'
          : 'rgba(255, 102, 54, 0.30)';
      const r = this.B.st === 'charge' ? 115 + Math.sin(this.tick * 0.25) * 14 : 95;
      const g = x.createRadialGradient(bx, byBase - 95, 16, bx, byBase - 95, r);
      g.addColorStop(0, auraColor);
      g.addColorStop(1, 'rgba(255, 102, 54, 0)');
      x.fillStyle = g;
      x.beginPath();
      x.arc(bx, byBase - 95, r, 0, Math.PI * 2);
      x.fill();
    }

    const oppFighterId: FighterId =
      oppMeta.fighter?.id ??
      (oppMeta.legacyStage === 1
        ? 'junior'
        : oppMeta.legacyStage === 2
          ? 'noah'
          : oppMeta.legacyStage === 3
            ? 'rhallison'
            : 'caveira_man');

    const oppFacing: 1 | -1 =
      oppMeta.legacyStage === 1
        ? -1
        : this.B.dir === 1
          ? 1
          : -1;

    const targetHeight =
      oppMeta.fighter?.opponentHeight ??
      (oppMeta.legacyStage === 1
        ? 188
        : oppMeta.legacyStage === 2
          ? 162
          : oppMeta.legacyStage === 3
            ? 158
            : 170);

    const visual = resolveVisualAction(this.bossAnim, {
      hp: this.B.hp,
      maxHp: oppMeta.maxHp,
      vx: this.B.st === 'rush' ? 6 : this.bossVx,
      vy: this.B.vy,
      isGrounded: byBase >= GROUND_Y - 2,
      isGuarding: this.bossGuarding > 0,
      isCrouching: this.B.st === 'charge' && this.B.t < 45,
      isVictory: oppCelebrating,
      isDefeat: oppDefeated,
    });

    const resolvedBoss = this.resolveLegacyBossSprite(oppFighterId, true);

    const { topY } = drawArticulatedFighter(x, {
      fighterId: oppFighterId,
      x: bx,
      y: byBase,
      facing: oppFacing,
      targetHeight,
      action: visual.action,
      actionProgress: visual.progress,
      tick: this.tick,
      isGrounded: byBase >= GROUND_Y - 2,
      flashHit: this.B.flash > 0,
      glowAura: phase2 || this.B.st === 'charge' || oppCelebrating,
      activeMoveId: visual.activeMoveId,
      overrideSprite: resolvedBoss.sprite,
      overrideNativeFacing: resolvedBoss.nativeFacing,
      chargePulse: resolvedBoss.chargePulse,
    });

    const bossTopY = topY;

    // Preserved Noah "Eu ru!" speech bubble
    if (oppMeta.legacyStage === 2 && this.B.said > 0) {
      this.drawSpeechBubble(x, bx - 10, bossTopY - 22, 'Eu ru!');
    }

    // Hit flash highlight pulse
    if (this.B.flash > 0) {
      x.save();
      x.globalAlpha = 0.25;
      const fg = x.createRadialGradient(bx, byBase - 90, 10, bx, byBase - 90, 82);
      fg.addColorStop(0, '#fff9d6');
      fg.addColorStop(1, 'rgba(255, 249, 214, 0)');
      x.fillStyle = fg;
      x.beginPath();
      x.arc(bx, byBase - 90, 82, 0, Math.PI * 2);
      x.fill();
      x.restore();
    }

    // Crisp in-world identification tag above opponent during active combat
    if (this.screen === 'play') {
      const clampedX = Math.max(76, Math.min(LOGICAL_W - 76, bx));
      const tagY = Math.max(82, bossTopY - 6);
      this.drawLabelPill(x, clampedX, tagY, oppMeta.name, oppMeta.accentColor, true);
    }
  }

  private drawRegionalFoods(x: CanvasRenderingContext2D): void {
    for (const f of this.foods) {
      const meta = this.sprites.foods[f.kind];

      // Subtle motion trail behind flying regional item
      for (let i = 0; i < f.trail.length; i++) {
        const pt = f.trail[i];
        const ratio = (i + 1) / f.trail.length;
        x.fillStyle = meta.trailColor;
        x.globalAlpha = ratio * 0.32;
        x.beginPath();
        x.arc(pt.x, pt.y, 4 + ratio * 5, 0, Math.PI * 2);
        x.fill();
      }
      x.globalAlpha = 1;

      // Ground drop shadow hint if falling from above
      if (f.y < GROUND_Y - 15) {
        const dist = Math.max(0, 1 - (GROUND_Y - f.y) / 360);
        x.fillStyle = `rgba(10, 8, 20, ${0.14 + dist * 0.24})`;
        x.beginPath();
        x.ellipse(f.x, GROUND_Y + 1, 8 + dist * 9, 2.5 + dist * 2, 0, 0, Math.PI * 2);
        x.fill();
      }

      // Crisp rotating high-res sprite
      x.save();
      x.translate(f.x, f.y);
      x.rotate(f.rot);
      x.shadowColor = 'rgba(0, 0, 0, 0.45)';
      x.shadowBlur = 6;
      x.shadowOffsetY = 2;
      x.drawImage(meta.canvas, -meta.drawW / 2, -meta.drawH / 2, meta.drawW, meta.drawH);
      x.restore();
    }
  }

  private drawImpactFoods(x: CanvasRenderingContext2D): void {
    for (const f of this.impactFoods) {
      const meta = this.sprites.foods[f.kind];
      x.save();
      x.globalAlpha = Math.max(0, f.life / f.maxLife);
      x.translate(f.x, f.y);
      x.rotate(f.rot);
      x.drawImage(meta.canvas, -meta.drawW * 0.35, -meta.drawH * 0.35, meta.drawW * 0.7, meta.drawH * 0.7);
      x.restore();
    }
  }

  private drawThrownMachines(x: CanvasRenderingContext2D): void {
    for (const t of this.thrown) {
      x.save();
      x.translate(t.x, t.y);
      x.rotate(t.r);
      x.shadowColor = 'rgba(255, 214, 96, 0.7)';
      x.shadowBlur = 12;
      x.drawImage(this.sprites.juiceMachine, -19, -24, 38, 48);
      x.restore();
    }
  }

  private drawWaves(x: CanvasRenderingContext2D): void {
    for (const w of this.waves) {
      x.save();
      x.translate(w.x, GROUND_Y);

      // Fiery golden Amazonian shockwave crest
      const grad = x.createRadialGradient(0, -18, 4, 0, -18, 30);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.35, '#ffe57a');
      grad.addColorStop(0.75, '#f26c3a');
      grad.addColorStop(1, 'rgba(242, 108, 58, 0)');
      x.fillStyle = grad;
      x.beginPath();
      x.arc(0, -18, 30, 0, Math.PI * 2);
      x.fill();

      // Crescent energy blade shape
      x.fillStyle = '#fff5c2';
      x.strokeStyle = '#ff7b3d';
      x.lineWidth = 3;
      x.beginPath();
      x.moveTo(-18, 0);
      x.quadraticCurveTo(-22, -32, 4, -36);
      x.quadraticCurveTo(-4, -18, 12, 0);
      x.closePath();
      x.fill();
      x.stroke();

      x.restore();
    }
  }

  private drawGameRain(x: CanvasRenderingContext2D): void {
    for (const o of this.gameRain) {
      // Warning target mark on plaza floor
      x.fillStyle = 'rgba(255, 136, 112, 0.34)';
      x.beginPath();
      x.ellipse(o.x, GROUND_Y + 1, 14, 3.5, 0, 0, Math.PI * 2);
      x.fill();

      x.save();
      x.translate(o.x, o.y);
      x.rotate(o.spin);
      x.shadowColor = 'rgba(192, 132, 252, 0.4)';
      x.shadowBlur = 6;
      if (o.type === 0) {
        x.drawImage(this.sprites.gamepad, -20, -14, 40, 28);
      } else {
        x.drawImage(this.sprites.consoleBox, -22, -15, 44, 30);
      }
      x.restore();
    }
  }

  private drawOpponentProjectiles(x: CanvasRenderingContext2D): void {
    for (const p of this.oppProjectiles) {
      x.save();
      x.translate(p.x, p.y);
      const ang = Math.atan2(p.vy, p.vx);
      x.rotate(ang);
      x.shadowColor = p.glow;
      x.shadowBlur = 12;

      if (p.style === 'crescent_kick' || p.style === 'emerald_slash') {
        x.strokeStyle = p.color;
        x.lineWidth = 4;
        x.beginPath();
        x.arc(-4, 0, p.radius, -1.0, 1.0);
        x.stroke();
        x.strokeStyle = '#ffffff';
        x.lineWidth = 1.8;
        x.beginPath();
        x.arc(-2, 0, p.radius * 0.72, -0.85, 0.85);
        x.stroke();
      } else if (p.style === 'jungle_heavy' || p.style === 'boxer_shock') {
        const g = x.createRadialGradient(0, 0, 2, 0, 0, p.radius);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.45, p.color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = g;
        x.beginPath();
        x.arc(0, 0, p.radius * 1.2, 0, Math.PI * 2);
        x.fill();
      } else {
        x.fillStyle = p.color;
        x.beginPath();
        x.roundRect(-p.radius, -4.5, p.radius * 2, 9, 4.5);
        x.fill();
        x.fillStyle = '#ffffff';
        x.beginPath();
        x.roundRect(-p.radius * 0.5, -2, p.radius, 4, 2);
        x.fill();
      }
      x.restore();
    }
  }

  private drawBullets(x: CanvasRenderingContext2D): void {
    for (const b of this.bullets) {
      x.save();
      x.translate(b.x, b.y);
      const dir = b.vx >= 0 ? 1 : -1;
      x.scale(dir * b.size, b.size);
      x.shadowColor = b.glow;
      x.shadowBlur = 10;

      if (b.style === 'jaguar_claw') {
        // Triple golden-amber & emerald Jaguar Claw slash wave
        for (let i = -1; i <= 1; i++) {
          x.strokeStyle = i === 0 ? '#fef08a' : b.color;
          x.lineWidth = i === 0 ? 3.2 : 2.5;
          x.beginPath();
          x.arc(-3, i * 4.2, 11, -0.9, 0.9);
          x.stroke();
        }
        x.strokeStyle = b.glow;
        x.lineWidth = 1.6;
        x.beginPath();
        x.arc(-6, 0, 13, -0.75, 0.75);
        x.stroke();
      } else if (b.style === 'crescent_kick' || b.style === 'emerald_slash') {
        x.strokeStyle = b.color;
        x.lineWidth = 3.8;
        x.beginPath();
        x.arc(-4, 0, 11, -1.05, 1.05);
        x.stroke();
        x.strokeStyle = '#ffffff';
        x.lineWidth = 1.6;
        x.beginPath();
        x.arc(-2, 0, 8, -0.85, 0.85);
        x.stroke();
      } else if (b.style === 'jungle_heavy') {
        const g = x.createRadialGradient(0, 0, 2, 0, 0, 11);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.5, b.color);
        g.addColorStop(1, 'rgba(34, 197, 94, 0.15)');
        x.fillStyle = g;
        x.beginPath();
        x.arc(0, 0, 10, 0, Math.PI * 2);
        x.fill();
      } else if (b.style === 'boxer_shock') {
        x.fillStyle = b.color;
        x.beginPath();
        x.roundRect(-8, -5.5, 16, 11, 5);
        x.fill();
        x.strokeStyle = '#ffe588';
        x.lineWidth = 2;
        x.beginPath();
        x.arc(2, 0, 9, -0.9, 0.9);
        x.stroke();
      } else {
        // Classic blaster / speed dart / twin bolt
        const grad = x.createLinearGradient(-10, 0, 10, 0);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.15)');
        grad.addColorStop(0.5, b.color);
        grad.addColorStop(1, '#ffffff');
        x.fillStyle = grad;
        x.beginPath();
        x.roundRect(-9, -3.5, 18, 7, 3.5);
        x.fill();

        x.fillStyle = '#ffffff';
        x.beginPath();
        x.roundRect(-4, -1.8, 10, 3.6, 2);
        x.fill();
      }
      x.restore();
    }
  }

  private resolveLegacyBossSprite(
    fighterId: FighterId,
    isBossSlot: boolean
  ): {
    sprite: HTMLImageElement | null;
    nativeFacing?: 1 | -1;
    chargePulse?: number;
  } {
    if (fighterId === 'junior') {
      const chargePulse =
        isBossSlot && (this.B.st === 'charge' || this.B.mouth > 0)
          ? Math.sin(this.tick * 0.45) * 0.045
          : 0;
      return {
        sprite: null, // uses processed solid Júnior sprite from spriteProcessor
        nativeFacing: -1,
        chargePulse,
      };
    }

    if (fighterId === 'noah') {
      let frameIdx = Math.floor(this.tick / 10) % 2;
      if (isBossSlot) {
        if (this.B.glow > 0) frameIdx = 5;
        else if (this.B.st === 'charge') frameIdx = 4;
        else if (this.B.slap > 0) frameIdx = this.B.slap > 12 ? 2 : 3;
      } else if (this.playerAnim.activeMove) {
        frameIdx = this.playerAnim.activeMove === 'special' ? 5 : 3;
      }
      const im = this.boss2Imgs[frameIdx] || this.boss2Imgs[0];
      return {
        sprite: im && im.complete && im.naturalWidth > 0 ? im : null,
        nativeFacing: 1,
      };
    }

    if (fighterId === 'rhallison') {
      let frameIdx = Math.floor(this.tick / 8) % 3;
      if (isBossSlot) {
        if (this.B.st === 'rush') frameIdx = 5 + (Math.floor(this.tick / 4) % 2);
        else if (this.B.st === 'kick') frameIdx = this.B.t < 18 ? 3 : 4;
      } else if (this.playerAnim.activeMove) {
        frameIdx = this.playerAnim.activeMove === 'special' ? 6 : 4;
      }
      const im = this.boss3Imgs[frameIdx] || this.boss3Imgs[0];
      return {
        sprite: im && im.complete && im.naturalWidth > 0 ? im : null,
        nativeFacing: -1,
      };
    }

    if (fighterId === 'caveira_man') {
      return {
        sprite: this.boss4Img.complete && this.boss4Img.naturalWidth > 0 ? this.boss4Img : null,
        nativeFacing: 1,
      };
    }

    return { sprite: null };
  }

  private drawDashGhosts(x: CanvasRenderingContext2D): void {
    const fighter = getFighterConfig(this.playerFighterId);
    const resolvedPlayer = this.resolveLegacyBossSprite(fighter.id, false);
    for (const g of this.dashGhosts) {
      drawRealSpriteGhost(
        x,
        fighter.id,
        g.x + 11,
        g.y + 36,
        g.f,
        fighter.renderHeight,
        (g.life / 12) * 0.36,
        resolvedPlayer.sprite,
        resolvedPlayer.nativeFacing
      );
    }
  }

  // Renders EVERY playable fighter (Guerreiro Jaguar, 6 new warriors, & playable bosses) using 100% real high-res artwork
  private drawPlayer(x: CanvasRenderingContext2D): void {
    const invBlinkAlpha = this.P.inv > 0 && (this.P.inv >> 2) % 2 ? 0.58 : 1;

    const fighter = getFighterConfig(this.playerFighterId);
    const maxPlayerHp = Math.min(9, fighter.combat.baseHp + this.upgrades.maxHp);
    const celebrating =
      this.screen === 'play' &&
      ((this.roundState.roundPhase === 'match_end' && this.roundState.matchWinner === 'player') ||
        (this.roundState.roundPhase === 'round_end' && this.roundState.lastRoundWinner === 'player'));
    const defeated = this.P.hp <= 0;

    const cx = this.P.x + 11;
    const cy = this.P.y + 36;

    // Grounded shadow beneath player dynamically scaled by jump altitude
    const groundDist = Math.max(0.35, 1 - (GROUND_Y - cy) / 220);
    x.fillStyle = `rgba(8, 6, 18, ${0.48 * groundDist})`;
    x.beginPath();
    x.ellipse(cx, GROUND_Y + 2, 28 * groundDist, 5.5 * groundDist, 0, 0, Math.PI * 2);
    x.fill();

    // Victory golden aura when player celebrates a round or final win
    if (celebrating) {
      const aura = x.createRadialGradient(cx, cy - 62, 10, cx, cy - 62, 78);
      aura.addColorStop(0, 'rgba(244, 197, 83, 0.52)');
      aura.addColorStop(0.6, 'rgba(54, 214, 157, 0.24)');
      aura.addColorStop(1, 'rgba(54, 214, 157, 0)');
      x.fillStyle = aura;
      x.beginPath();
      x.arc(cx, cy - 62, 78, 0, Math.PI * 2);
      x.fill();
    }

    const isGuarding =
      this.P.on === 1 && this.keys.guard && !this.P.hold && this.P.dash <= 0 && !this.playerAnim.activeMove;

    const visual = resolveVisualAction(this.playerAnim, {
      hp: this.P.hp,
      maxHp: maxPlayerHp,
      vx: this.P.vx,
      vy: this.P.vy,
      isGrounded: this.P.on === 1,
      isGuarding,
      isCrouching: false,
      isVictory: celebrating,
      isDefeat: defeated,
    });

    const isStage4Sword = this.gameMode === 'campaign' && this.stage === 4 && this.swordActive > 0;
    const swordSwing = this.meleeAnim > 0 ? 0.95 - (this.meleeAnim / 12) * 1.4 : -0.25;
    const resolvedPlayer = this.resolveLegacyBossSprite(fighter.id, false);

    const { topY } = drawArticulatedFighter(x, {
      fighterId: fighter.id,
      x: cx,
      y: cy,
      facing: this.P.f,
      targetHeight: fighter.renderHeight,
      action: visual.action,
      actionProgress: visual.progress,
      tick: this.tick,
      isGrounded: this.P.on === 1,
      flashHit: this.P.hurtAnim > 10,
      glowAura: celebrating || this.playerAnim.activeMove === 'special',
      alpha: invBlinkAlpha,
      holdingMachineCanvas: this.P.hold ? this.sprites.juiceMachine : null,
      swordCanvas: isStage4Sword ? this.sprites.sword : null,
      swordSwing,
      guardSpark: this.P.guardSpark,
      activeMoveId: visual.activeMoveId,
      overrideSprite: resolvedPlayer.sprite,
      overrideNativeFacing: resolvedPlayer.nativeFacing,
    });

    // Subtle fighter tag in Tournament matches or active combo callout
    if (this.screen === 'play' && this.gameMode === 'tournament') {
      const clampedX = Math.max(54, Math.min(LOGICAL_W - 54, cx));
      this.drawLabelPill(x, clampedX, Math.max(66, topY - 6), fighter.shortName, fighter.accentColor);
    }
  }

  private drawParticles(x: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const ratio = Math.max(0, p.life / p.maxLife);
      x.save();
      x.globalAlpha = ratio * p.alpha;
      if (p.kind === 'ring') {
        const radius = (1 - ratio) * p.size + 6;
        x.strokeStyle = p.color;
        x.lineWidth = 3.5 * ratio;
        x.beginPath();
        x.arc(p.x, p.y, radius, 0, Math.PI * 2);
        x.stroke();
      } else if (p.kind === 'spark') {
        x.fillStyle = p.color;
        x.translate(p.x, p.y);
        x.rotate(Math.atan2(p.vy, p.vx));
        x.fillRect(-p.size * 1.4, -p.size * 0.4, p.size * 2.8, p.size * 0.8);
      } else {
        x.fillStyle = p.color;
        x.beginPath();
        x.arc(p.x, p.y, p.size * (0.4 + 0.6 * ratio), 0, Math.PI * 2);
        x.fill();
      }
      x.restore();
    }
  }

  private drawCombatCallouts(x: CanvasRenderingContext2D): void {
    // Floating damage / status popups
    for (const p of this.pops) {
      p.t--;
      p.y -= 0.65;
      const alpha = Math.min(1, p.t / 18);
      x.save();
      x.globalAlpha = alpha;
      x.font = `800 ${p.s}px "Plus Jakarta Sans", system-ui, sans-serif`;
      x.textAlign = 'center';
      x.lineWidth = 4;
      x.strokeStyle = 'rgba(12, 8, 22, 0.9)';
      x.strokeText(p.txt, p.x, p.y);
      x.fillStyle = p.c;
      x.fillText(p.txt, p.x, p.y);
      x.restore();
    }
    this.pops = this.pops.filter((p) => p.t > 0);

    // Dramatic telegraph callout for Júnior & Noah ultimate charges
    if (
      this.screen === 'play' &&
      this.roundState.roundPhase === 'fighting' &&
      this.stage !== 3 &&
      this.B.st === 'charge' &&
      this.B.t > 10
    ) {
      const pulse = 1 + Math.sin(this.tick * 0.35) * 0.06;
      const txt = this.stage === 1 ? 'OLHA ELE HEIN!' : 'OLHE A BARRIGA!';
      x.save();
      x.translate(LOGICAL_W / 2, 138);
      x.scale(pulse, pulse);
      x.font = `900 ${this.stage === 1 ? 34 : 28}px "Cinzel", Georgia, serif`;
      x.textAlign = 'center';
      x.lineWidth = 6;
      x.strokeStyle = 'rgba(18, 10, 26, 0.92)';
      x.strokeText(txt, 0, 0);
      x.fillStyle = '#ffe169';
      x.fillText(txt, 0, 0);
      x.restore();
    }
  }

  private drawSpeechBubble(x: CanvasRenderingContext2D, cx: number, cy: number, text: string): void {
    x.save();
    x.font = '800 13px "Plus Jakarta Sans", sans-serif';
    const w = Math.max(66, x.measureText(text).width + 20);
    x.fillStyle = '#fff6df';
    x.strokeStyle = '#241830';
    x.lineWidth = 2.2;
    x.beginPath();
    x.roundRect(cx - w / 2, cy - 16, w, 24, 8);
    x.fill();
    x.stroke();
    x.fillStyle = '#241830';
    x.textAlign = 'center';
    x.fillText(text, cx, cy);
    x.restore();
  }

  private drawLabelPill(
    x: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    text: string,
    color: string,
    isBoss = false
  ): void {
    x.save();
    x.font = isBoss
      ? '800 11px "Cinzel", Georgia, serif'
      : '800 10px "Plus Jakarta Sans", sans-serif';
    const tw = x.measureText(text).width;
    const padX = isBoss ? 10 : 7;
    const bw = tw + padX * 2;
    const bh = isBoss ? 20 : 17;

    x.fillStyle = 'rgba(11, 15, 28, 0.78)';
    x.strokeStyle = color;
    x.lineWidth = 1.4;
    x.beginPath();
    x.roundRect(cx - bw / 2, cy - bh / 2, bw, bh, 4);
    x.fill();
    x.stroke();

    x.fillStyle = color;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(text, cx, cy + 0.5);
    x.restore();
  }

  private emitHud(): void {
    const arenaCfg = getArenaConfig(this.selectedArenaId);
    const playerFighter = getFighterConfig(this.playerFighterId);

    if (this.gameMode === 'online' && this.onlineSnapshot) {
      const snap = this.onlineSnapshot;
      const localSnap = this.onlineLocalSlot === 'p1' ? snap.p1 : snap.p2;
      const oppSnap = this.onlineLocalSlot === 'p1' ? snap.p2 : snap.p1;
      const oppCfg = getFighterConfig(oppSnap.fighterId);
      const dashCdMax = Math.max(1, playerFighter.combat.dashCooldown);

      this.onHudUpdate({
        screen: this.screen,
        gameMode: 'online',
        paused: snap.paused,
        stage: 1,
        selectedArenaId: arenaCfg.id,
        selectedArenaName: arenaCfg.name,
        playerFighterId: playerFighter.id,
        playerFighterName: localSnap.name,
        opponentFighterId: oppCfg.id,
        tournamentStageLabel: 'ONLINE 1v1',
        bossName: oppSnap.name,
        bossSubtitle: oppCfg.name,
        bossHp: oppSnap.hp,
        bossMaxHp: oppSnap.maxHp,
        bossTrailHp: oppSnap.trailHp,
        bossEnraged: oppSnap.hp < oppSnap.maxHp / 2,
        bossAccentColor: oppCfg.accentColor,
        bossSecondaryColor: oppCfg.secondaryColor,
        bossIntroProgress: 0,
        currentRound: this.roundState.currentRound,
        playerRounds: this.roundState.playerRounds,
        bossRounds: this.roundState.bossRounds,
        roundPhase: this.roundState.roundPhase,
        roundBannerProgress:
          snap.roundPhase === 'match_end'
            ? Number((this.onlineMatchEndTimer / 105).toFixed(3))
            : snap.roundBannerProgress,
        lastRoundWinner: this.roundState.lastRoundWinner,
        matchWinner: this.roundState.matchWinner,
        isTieBreaker: this.roundState.isTieBreaker,
        playerHp: localSnap.hp,
        playerMaxHp: localSnap.maxHp,
        score: localSnap.score,
        highScore: this.highScore,
        combo: localSnap.combo,
        dashEnabled: true,
        dashReady: localSnap.dashCD <= 0,
        dashCooldownRatio: localSnap.dashCD / dashCdMax,
        dashCooldownSec: Math.ceil((localSnap.dashCD / 60) * 10) / 10,
        specialReady: localSnap.specialCD <= 0,
        specialCooldownSec: Math.ceil((localSnap.specialCD / 60) * 10) / 10,
        isGuarding: localSnap.guarding,
        activeMoveLabel: localSnap.activeMoveLabel,
        holdingMachine: localSnap.holdingMachine,
        swordActiveSec: 0,
        swordAvailable: false,
        swordSpawnSec: 0,
        upgrades: { ...this.upgrades },
        lastFoodLabel: '',
      });
      return;
    }

    const oppMeta = this.getActiveOpponentMeta();
    const maxPlayerHp = Math.min(9, playerFighter.combat.baseHp + this.upgrades.maxHp);
    const dashCdMax = Math.max(1, playerFighter.combat.dashCooldown);

    this.onHudUpdate({
      screen: this.screen,
      gameMode: this.gameMode,
      paused: this.paused,
      stage: this.stage,
      selectedArenaId: arenaCfg.id,
      selectedArenaName: arenaCfg.name,
      playerFighterId: playerFighter.id,
      playerFighterName: playerFighter.name,
      opponentFighterId: this.opponentFighterId,
      tournamentStageLabel: this.activeTournamentStageLabel,
      bossName: oppMeta.name,
      bossSubtitle: oppMeta.subtitle,
      bossHp: Math.max(0, Math.ceil(this.B.hp)),
      bossMaxHp: oppMeta.maxHp,
      bossTrailHp: Math.max(0, Math.ceil(this.B.trailHp)),
      bossEnraged: this.B.hp < oppMeta.maxHp / 2,
      bossAccentColor: oppMeta.accentColor,
      bossSecondaryColor: oppMeta.secondaryColor,
      bossIntroProgress: this.introTimer / this.introDuration,
      currentRound: this.roundState.currentRound,
      playerRounds: this.roundState.playerRounds,
      bossRounds: this.roundState.bossRounds,
      roundPhase: this.roundState.roundPhase,
      roundBannerProgress:
        this.roundBannerDuration > 0 ? this.roundBannerTimer / this.roundBannerDuration : 0,
      lastRoundWinner: this.roundState.lastRoundWinner,
      matchWinner: this.roundState.matchWinner,
      isTieBreaker: this.roundState.isTieBreaker,
      playerHp: Math.max(0, this.P.hp),
      playerMaxHp: maxPlayerHp,
      score: this.score,
      highScore: this.highScore,
      combo: this.combo,
      dashEnabled: this.isDashEnabled(),
      dashReady: this.P.dashCD <= 0,
      dashCooldownRatio: this.P.dashCD / dashCdMax,
      dashCooldownSec: Math.ceil((this.P.dashCD / 60) * 10) / 10,
      specialReady: this.specialCD <= 0,
      specialCooldownSec: Math.ceil((this.specialCD / 60) * 10) / 10,
      isGuarding:
        this.P.on === 1 && this.keys.guard && !this.P.hold && this.P.dash <= 0 && !this.playerAnim.activeMove,
      activeMoveLabel: this.playerAnim.activeLabel,
      holdingMachine: this.P.hold === 1,
      swordActiveSec: this.swordActive > 0 ? Number((this.swordActive / 60).toFixed(1)) : 0,
      swordAvailable: this.sword !== null,
      swordSpawnSec: Math.ceil(this.swordTimer / 60),
      upgrades: { ...this.upgrades },
      lastFoodLabel: this.lastFoodLabel,
    });
  }
}
