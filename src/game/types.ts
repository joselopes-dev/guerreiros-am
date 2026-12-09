import type { ArenaId } from './arenas';
import type { FighterId } from './fighters';
import type { RoundPhase, RoundWinner } from './rounds';

export type GameScreen = 'title' | 'arena_select' | 'play' | 'upgrade' | 'win' | 'lose';

export type GameMode = 'campaign' | 'tournament' | 'online';

export type ControlKey = 'l' | 'r' | 'j' | 's' | 'a' | 'dash' | 'kick' | 'guard' | 'special';

export interface TournamentMatchOutcome {
  matchId: string;
  playerFighterId: FighterId;
  opponentFighterId: FighterId;
  winner: RoundWinner;
  playerRounds: number;
  opponentRounds: number;
  arenaId: ArenaId;
  scoreEarned: number;
}

export type RegionalFoodKind =
  | 'tambaqui'
  | 'pirarucu'
  | 'abacaxi'
  | 'banana'
  | 'cupuacu'
  | 'tucuma';

export interface BossConfig {
  stage: number;
  name: string;
  subtitle: string;
  maxHp: number;
  accentColor: string;
  secondaryColor: string;
  hint: string;
  nextBossName: string | null;
}

export const BOSS_CONFIGS: Record<number, BossConfig> = {
  1: {
    stage: 1,
    name: 'JÚNIOR',
    subtitle: 'Guardião do Teatro Amazonas',
    maxHp: 120,
    accentColor: '#f4c553',
    secondaryColor: '#e8684a',
    hint: 'Combine socos (J/Z), chutes (X/U), defesa (↓/S) e pule sobre a onda de impacto!',
    nextBossName: 'NOAH',
  },
  2: {
    stage: 2,
    name: 'NOAH',
    subtitle: 'Senhor do Brilho Tropical',
    maxHp: 160,
    accentColor: '#36d69d',
    secondaryColor: '#f5b041',
    hint: 'Bloqueie com ↓/S, esquive dos tapas e vire de costas quando o brilho carregar!',
    nextBossName: 'RHALLISON',
  },
  3: {
    stage: 3,
    name: 'RHALLISON',
    subtitle: 'Fúria do Rio Negro',
    maxHp: 140,
    accentColor: '#48b8ff',
    secondaryColor: '#ff7058',
    hint: 'Use SHIFT / ⚡ ESQUIVA para escapar das investidas e contra-ataque com combos!',
    nextBossName: 'CAVEIRA MAN',
  },
  4: {
    stage: 4,
    name: 'CAVEIRA MAN',
    subtitle: 'Desafio Secreto · Fase Final',
    maxHp: 250,
    accentColor: '#c084fc',
    secondaryColor: '#f4c553',
    hint: 'Desvie da chuva de videogames e pegue a Espada para atacar e parar a chuva!',
    nextBossName: null,
  },
};

export interface UpgradeOption {
  id: number;
  title: string;
  desc: string;
  detail: string;
}

export const UPGRADE_OPTIONS: UpgradeOption[] = [
  {
    id: 0,
    title: 'TIRO FORTE',
    desc: '+1 dano por golpe',
    detail: 'Aumenta o impacto de cada soco, chute e disparo contra os chefões.',
  },
  {
    id: 1,
    title: 'TIRO RÁPIDO',
    desc: 'Cadência de combos maior',
    detail: 'Reduz o intervalo entre golpes e acelera combinações contínuas.',
  },
  {
    id: 2,
    title: 'VIDA EXTRA',
    desc: '+1 vida máxima e cura',
    detail: 'Restaura sua energia e amplia sua barra de corações.',
  },
];

export interface UpgradesState {
  damage: number;
  fire: number;
  maxHp: number;
}

export interface HudSnapshot {
  screen: GameScreen;
  gameMode: GameMode;
  paused: boolean;
  stage: number;
  selectedArenaId: ArenaId;
  selectedArenaName: string;
  playerFighterId: FighterId;
  playerFighterName: string;
  opponentFighterId: FighterId | null;
  tournamentStageLabel: string;
  bossName: string;
  bossSubtitle: string;
  bossHp: number;
  bossMaxHp: number;
  bossTrailHp: number;
  bossEnraged: boolean;
  bossAccentColor: string;
  bossSecondaryColor: string;
  bossIntroProgress: number; // > 0 during entrance animation
  currentRound: 1 | 2 | 3;
  playerRounds: number;
  bossRounds: number;
  roundPhase: RoundPhase;
  roundBannerProgress: number; // 0..1 remaining progress of active round banner
  lastRoundWinner: RoundWinner | null;
  matchWinner: RoundWinner | null;
  isTieBreaker: boolean;
  playerHp: number;
  playerMaxHp: number;
  score: number;
  highScore: number;
  combo: number;
  dashEnabled: boolean;
  dashReady: boolean;
  dashCooldownRatio: number; // 0 = ready, 1 = full cooldown
  dashCooldownSec: number;
  specialReady: boolean;
  specialCooldownSec: number;
  isGuarding: boolean;
  activeMoveLabel: string;
  holdingMachine: boolean;
  swordActiveSec: number;
  swordAvailable: boolean;
  swordSpawnSec: number;
  upgrades: UpgradesState;
  lastFoodLabel: string;
}
