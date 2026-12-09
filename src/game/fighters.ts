import combatenteVelozImg from '../assets/images/combatente_veloz_1795058126017.jpg';
import guerreiraAgilImg from '../assets/images/guerreira_agil_1795058125327.jpg';
import guerreiroDaSelvaImg from '../assets/images/guerreiro_da_selva_1795058126146.jpg';
import guerreiroJaguarImg from '../assets/images/guerreiro_jaguar_1795060044781.jpg';
import lutadoraAmazonicaImg from '../assets/images/lutadora_amazonica_1795058125710.jpg';
import mestraArtesMarciaisImg from '../assets/images/mestra_artes_marciais_1795058124572.jpg';
import mestreDoBoxeImg from '../assets/images/mestre_do_boxe_1795058125035.jpg';
import {
  BOSS1_SPRITE_SRC,
  BOSS2_FRAMES_SRC,
  BOSS3_FRAMES_SRC,
  BOSS4_SPRITE_SRC,
} from './legacyAssets';

export type FighterId =
  | 'guerreiro_jaguar'
  | 'lutadora_amazonica'
  | 'mestra_artes_marciais'
  | 'guerreira_agil'
  | 'guerreiro_da_selva'
  | 'mestre_do_boxe'
  | 'combatente_veloz'
  | 'junior'
  | 'noah'
  | 'rhallison'
  | 'caveira_man';

export type FighterCategory = 'new' | 'original';
export type FighterGender = 'F' | 'M';
export type ProjectileStyle =
  | 'jaguar_claw'
  | 'blaster'
  | 'emerald_slash'
  | 'crescent_kick'
  | 'speed_dart'
  | 'jungle_heavy'
  | 'boxer_shock'
  | 'twin_bolt';

export interface FighterStats {
  strength: number; // 1..10
  speed: number; // 1..10
  resistance: number; // 1..10
}

export interface FighterCombatProfile {
  moveSpeed: number; // base is 4.25
  jumpVelocity: number; // base is -11.5
  baseHp: number; // hearts (base 5)
  damageBonus: number; // added to base shot/hit damage
  fireCooldown: number; // frames between attacks (base 9)
  dashCooldown: number; // frames between dashes (base 58)
  dashSpeed: number; // dash horizontal speed (base 12)
  dashAlwaysEnabled: boolean; // allows dash even in Stage 1-2 & Tournament
  canRoll: boolean; // uses athletic combat roll during forward dodge
  projectileSpeed: number;
  projectileStyle: ProjectileStyle;
  projectileColor: string;
  projectileGlow: string;
  aerialDamageBonus: number; // extra damage when attacking mid-air
  postDashBurst: boolean; // fires twin burst right after dash
  guardDefense: boolean; // enhanced guard mitigation & golden parry spark
  attackLabel: string;
  specialName: string;
  comboSignature: string;
}

export interface FighterConfig {
  id: FighterId;
  name: string;
  shortName: string;
  gender: FighterGender;
  category: FighterCategory;
  title: string;
  specialty: string;
  description: string;
  accentColor: string;
  secondaryColor: string;
  imageSrc: string | null;
  removeWhiteBg: boolean;
  nativeFacing: 1 | -1;
  renderHeight: number;
  opponentHeight: number;
  stats: FighterStats;
  combat: FighterCombatProfile;
  legacyBossStage?: 1 | 2 | 3 | 4;
}

export const FIGHTER_LIST: FighterConfig[] = [
  // ==================== GUERREIRO JAGUAR (SUBSTITUTO DO AVENTUREIRO AMAZÔNICO) ====================
  {
    id: 'guerreiro_jaguar',
    name: 'GUERREIRO JAGUAR',
    shortName: 'GUERREIRO JAGUAR',
    gender: 'M',
    category: 'new',
    title: 'Guardião da Onça-Pintada',
    specialty: 'Socos fortes, chutes potentes e agarramento',
    description:
      'Guerreiro de inspiração indígena amazônica com trajes em padrão de onça-pintada, braceletes artesanais e domínio de investidas rápidas, agarramentos e o golpe especial Fúria do Jaguar.',
    accentColor: '#f59e0b',
    secondaryColor: '#10b981',
    imageSrc: guerreiroJaguarImg,
    removeWhiteBg: true,
    nativeFacing: 1,
    renderHeight: 132,
    opponentHeight: 158,
    stats: { strength: 9, speed: 8, resistance: 9 },
    combat: {
      moveSpeed: 4.75,
      jumpVelocity: -12.1,
      baseHp: 6,
      damageBonus: 0.9,
      fireCooldown: 8,
      dashCooldown: 42,
      dashSpeed: 13.8,
      dashAlwaysEnabled: true,
      canRoll: true,
      projectileSpeed: 11.6,
      projectileStyle: 'jaguar_claw',
      projectileColor: '#f59e0b',
      projectileGlow: '#10b981',
      aerialDamageBonus: 0.5,
      postDashBurst: false,
      guardDefense: true,
      attackLabel: 'Garra do Jaguar',
      specialName: 'FÚRIA DO JAGUAR',
      comboSignature: 'Jab → Direto → Chute Giratório → Fúria do Jaguar',
    },
  },

  // ==================== 6 NOVOS LUTADORES (3 MULHERES + 3 HOMENS) ====================
  {
    id: 'lutadora_amazonica',
    name: 'LUTADORA AMAZÔNICA',
    shortName: 'LUTADORA AM.',
    gender: 'F',
    category: 'new',
    title: 'Guerreira da Floresta',
    specialty: 'Golpes rápidos e esquivas',
    description:
      'Visual de guerreira amazônica com traços marajoaras. Combina ataques rápidos em sequência com esquivas precisas e chutes ágeis.',
    accentColor: '#36d69d',
    secondaryColor: '#f4c553',
    imageSrc: lutadoraAmazonicaImg,
    removeWhiteBg: true,
    nativeFacing: 1,
    renderHeight: 126,
    opponentHeight: 154,
    stats: { strength: 7, speed: 9, resistance: 7 },
    combat: {
      moveSpeed: 4.85,
      jumpVelocity: -11.9,
      baseHp: 5,
      damageBonus: 0.4,
      fireCooldown: 7,
      dashCooldown: 44,
      dashSpeed: 13.4,
      dashAlwaysEnabled: true,
      canRoll: true,
      projectileSpeed: 11.4,
      projectileStyle: 'emerald_slash',
      projectileColor: '#36d69d',
      projectileGlow: '#f4c553',
      aerialDamageBonus: 0.3,
      postDashBurst: false,
      guardDefense: false,
      attackLabel: 'Golpe Esmeralda',
      specialName: 'Rajada Marajoara',
      comboSignature: 'Jab → Cruzado → Chute Lateral Veloz',
    },
  },
  {
    id: 'mestra_artes_marciais',
    name: 'MESTRA DAS ARTES MARCIAIS',
    shortName: 'MESTRA MARCIAL',
    gender: 'F',
    category: 'new',
    title: 'Disciplina e Combos Aéreos',
    specialty: 'Combos, chutes e ataques aéreos',
    description:
      'Postura atlética e técnica refinada. Seus chutes altos, giratórios e ataques no ar causam dano amplificado com precisão marcial.',
    accentColor: '#f0546a',
    secondaryColor: '#f4c553',
    imageSrc: mestraArtesMarciaisImg,
    removeWhiteBg: true,
    nativeFacing: 1,
    renderHeight: 128,
    opponentHeight: 156,
    stats: { strength: 8, speed: 8, resistance: 7 },
    combat: {
      moveSpeed: 4.65,
      jumpVelocity: -12.4,
      baseHp: 5,
      damageBonus: 0.6,
      fireCooldown: 8,
      dashCooldown: 48,
      dashSpeed: 12.8,
      dashAlwaysEnabled: true,
      canRoll: true,
      projectileSpeed: 10.8,
      projectileStyle: 'crescent_kick',
      projectileColor: '#ff5c74',
      projectileGlow: '#ffe082',
      aerialDamageBonus: 1.0,
      postDashBurst: false,
      guardDefense: false,
      attackLabel: 'Chute Crescente',
      specialName: 'Tempestade Aérea',
      comboSignature: 'Chute Frontal → Chute Alto → Chute Giratório',
    },
  },
  {
    id: 'guerreira_agil',
    name: 'GUERREIRA ÁGIL',
    shortName: 'GUERREIRA ÁGIL',
    gender: 'F',
    category: 'new',
    title: 'Relâmpago das Arenas',
    specialty: 'Dash, saltos e ataques consecutivos',
    description:
      'Estilo de combate baseado em agilidade máxima, rolamentos evasivos, saltos elevados e combinações consecutivas.',
    accentColor: '#22d3ee',
    secondaryColor: '#f59e0b',
    imageSrc: guerreiraAgilImg,
    removeWhiteBg: true,
    nativeFacing: 1,
    renderHeight: 122,
    opponentHeight: 150,
    stats: { strength: 6, speed: 10, resistance: 6 },
    combat: {
      moveSpeed: 5.25,
      jumpVelocity: -12.7,
      baseHp: 5,
      damageBonus: 0.15,
      fireCooldown: 6,
      dashCooldown: 34,
      dashSpeed: 14.5,
      dashAlwaysEnabled: true,
      canRoll: true,
      projectileSpeed: 12.6,
      projectileStyle: 'speed_dart',
      projectileColor: '#22d3ee',
      projectileGlow: '#fbbf24',
      aerialDamageBonus: 0.4,
      postDashBurst: false,
      guardDefense: false,
      attackLabel: 'Dardo Veloz',
      specialName: 'Turbilhão Relâmpago',
      comboSignature: 'Rolamento → Jab Duplo → Chute Baixo',
    },
  },
  {
    id: 'guerreiro_da_selva',
    name: 'GUERREIRO DA SELVA',
    shortName: 'GUERREIRO SELVA',
    gender: 'M',
    category: 'new',
    title: 'Força Bruta da Amazônia',
    specialty: 'Força e ataques pesados',
    description:
      'Combatente de alta resistência com ganchos, uppercuts devastadores, joelhadas brutais e golpes de alto impacto.',
    accentColor: '#eab308',
    secondaryColor: '#16a34a',
    imageSrc: guerreiroDaSelvaImg,
    removeWhiteBg: true,
    nativeFacing: 1,
    renderHeight: 132,
    opponentHeight: 160,
    stats: { strength: 10, speed: 6, resistance: 9 },
    combat: {
      moveSpeed: 4.15,
      jumpVelocity: -11.3,
      baseHp: 6,
      damageBonus: 1.4,
      fireCooldown: 11,
      dashCooldown: 60,
      dashSpeed: 11.6,
      dashAlwaysEnabled: true,
      canRoll: false,
      projectileSpeed: 9.8,
      projectileStyle: 'jungle_heavy',
      projectileColor: '#facc15',
      projectileGlow: '#22c55e',
      aerialDamageBonus: 0.2,
      postDashBurst: false,
      guardDefense: false,
      attackLabel: 'Impacto da Selva',
      specialName: 'Rugido da Onça',
      comboSignature: 'Direto Pesado → Joelhada → Uppercut Demolidor',
    },
  },
  {
    id: 'mestre_do_boxe',
    name: 'MESTRE DO BOXE',
    shortName: 'MESTRE DO BOXE',
    gender: 'M',
    category: 'new',
    title: 'Campeão dos Ringues',
    specialty: 'Socos, defesa e combos',
    description:
      'Boxeador profissional com guarda fechada sólida, esquivas rápidas e sequências explosivas de jab, direto, cruzado e uppercut.',
    accentColor: '#ef4444',
    secondaryColor: '#3b82f6',
    imageSrc: mestreDoBoxeImg,
    removeWhiteBg: true,
    nativeFacing: 1,
    renderHeight: 132,
    opponentHeight: 160,
    stats: { strength: 9, speed: 7, resistance: 9 },
    combat: {
      moveSpeed: 4.4,
      jumpVelocity: -11.4,
      baseHp: 6,
      damageBonus: 1.0,
      fireCooldown: 8,
      dashCooldown: 52,
      dashSpeed: 12.2,
      dashAlwaysEnabled: true,
      canRoll: false,
      projectileSpeed: 10.6,
      projectileStyle: 'boxer_shock',
      projectileColor: '#ef4444',
      projectileGlow: '#facc15',
      aerialDamageBonus: 0,
      postDashBurst: false,
      guardDefense: true,
      attackLabel: 'Cruzado Sônico',
      specialName: 'Sequência Nocaute',
      comboSignature: 'Jab → Direto → Gancho → Uppercut',
    },
  },
  {
    id: 'combatente_veloz',
    name: 'COMBATENTE VELOZ',
    shortName: 'COMBATENTE VEL.',
    gender: 'M',
    category: 'new',
    title: 'Ataque Surpresa',
    specialty: 'Velocidade, esquivas e ataques surpresa',
    description:
      'Especialista em investidas relâmpago e rolamentos. Logo após usar Esquiva/Dash, dispara uma rajada dupla surpresa.',
    accentColor: '#3b82f6',
    secondaryColor: '#f59e0b',
    imageSrc: combatenteVelozImg,
    removeWhiteBg: true,
    nativeFacing: 1,
    renderHeight: 126,
    opponentHeight: 152,
    stats: { strength: 7, speed: 10, resistance: 6 },
    combat: {
      moveSpeed: 5.2,
      jumpVelocity: -12.3,
      baseHp: 5,
      damageBonus: 0.45,
      fireCooldown: 7,
      dashCooldown: 36,
      dashSpeed: 14.2,
      dashAlwaysEnabled: true,
      canRoll: true,
      projectileSpeed: 12.4,
      projectileStyle: 'twin_bolt',
      projectileColor: '#60a5fa',
      projectileGlow: '#fbbf24',
      aerialDamageBonus: 0.2,
      postDashBurst: true,
      guardDefense: false,
      attackLabel: 'Disparo Relâmpago',
      specialName: 'Emboscada Dupla',
      comboSignature: 'Esquiva → Jab → Chute Lateral → Rajada Dupla',
    },
  },

  // ==================== 4 CHEFÕES ORIGINAIS PRESERVADOS ====================
  {
    id: 'junior',
    name: 'JÚNIOR',
    shortName: 'JÚNIOR',
    gender: 'M',
    category: 'original',
    title: 'Guardião do Teatro Amazonas',
    specialty: 'Força colossal e impacto regional',
    description:
      'Chefão original da Fase 1. Resistência imensa, socos pesados e ataques inspirados nos sabores e ondas de Manaus.',
    accentColor: '#f4c553',
    secondaryColor: '#e8684a',
    imageSrc: BOSS1_SPRITE_SRC,
    removeWhiteBg: false,
    nativeFacing: -1,
    renderHeight: 134,
    opponentHeight: 196,
    stats: { strength: 9, speed: 5, resistance: 9 },
    combat: {
      moveSpeed: 3.9,
      jumpVelocity: -11.0,
      baseHp: 6,
      damageBonus: 1.1,
      fireCooldown: 11,
      dashCooldown: 62,
      dashSpeed: 11.2,
      dashAlwaysEnabled: true,
      canRoll: false,
      projectileSpeed: 9.6,
      projectileStyle: 'jungle_heavy',
      projectileColor: '#f4c553',
      projectileGlow: '#e8684a',
      aerialDamageBonus: 0,
      postDashBurst: false,
      guardDefense: false,
      attackLabel: 'Arremesso Regional',
      specialName: 'Olha Ele Hein!',
      comboSignature: 'Cruzado Pesado → Chute Baixo → Onda Amazônica',
    },
    legacyBossStage: 1,
  },
  {
    id: 'noah',
    name: 'NOAH',
    shortName: 'NOAH',
    gender: 'M',
    category: 'original',
    title: 'Senhor do Brilho Tropical',
    specialty: 'Tapas rápidos e clarão solar',
    description:
      'Chefão original da Fase 2. Pressiona de perto com combinações ágeis e libera clarões tropicais ofuscantes.',
    accentColor: '#36d69d',
    secondaryColor: '#f5b041',
    imageSrc: BOSS2_FRAMES_SRC[0],
    removeWhiteBg: false,
    nativeFacing: 1,
    renderHeight: 128,
    opponentHeight: 168,
    stats: { strength: 8, speed: 7, resistance: 8 },
    combat: {
      moveSpeed: 4.45,
      jumpVelocity: -11.6,
      baseHp: 6,
      damageBonus: 0.7,
      fireCooldown: 9,
      dashCooldown: 54,
      dashSpeed: 12.2,
      dashAlwaysEnabled: true,
      canRoll: false,
      projectileSpeed: 10.6,
      projectileStyle: 'emerald_slash',
      projectileColor: '#36d69d',
      projectileGlow: '#fff3a6',
      aerialDamageBonus: 0,
      postDashBurst: false,
      guardDefense: false,
      attackLabel: 'Brilho Tropical',
      specialName: 'Clarão Eu Ru!',
      comboSignature: 'Jab → Tapa Cruzado → Clarão Solar',
    },
    legacyBossStage: 2,
  },
  {
    id: 'rhallison',
    name: 'RHALLISON',
    shortName: 'RHALLISON',
    gender: 'M',
    category: 'original',
    title: 'Fúria do Rio Negro',
    specialty: 'Investidas velozes e coices',
    description:
      'Chefão original da Fase 3. Veloz e implacável nas investidas laterais e chutes giratórios sobre a arena.',
    accentColor: '#48b8ff',
    secondaryColor: '#ff7058',
    imageSrc: BOSS3_FRAMES_SRC[0],
    removeWhiteBg: false,
    nativeFacing: -1,
    renderHeight: 126,
    opponentHeight: 162,
    stats: { strength: 8, speed: 9, resistance: 7 },
    combat: {
      moveSpeed: 4.95,
      jumpVelocity: -12.0,
      baseHp: 5,
      damageBonus: 0.6,
      fireCooldown: 8,
      dashCooldown: 40,
      dashSpeed: 14.0,
      dashAlwaysEnabled: true,
      canRoll: true,
      projectileSpeed: 11.8,
      projectileStyle: 'speed_dart',
      projectileColor: '#48b8ff',
      projectileGlow: '#ff7058',
      aerialDamageBonus: 0.2,
      postDashBurst: false,
      guardDefense: false,
      attackLabel: 'Investida Azul',
      specialName: 'Coice do Rio Negro',
      comboSignature: 'Investida → Chute Lateral → Chute Giratório',
    },
    legacyBossStage: 3,
  },
  {
    id: 'caveira_man',
    name: 'CAVEIRA MAN',
    shortName: 'CAVEIRA MAN',
    gender: 'M',
    category: 'original',
    title: 'Desafio Secreto · Fase Final',
    specialty: 'Resistência extrema e poder sombrio',
    description:
      'Chefão final secreto. Possui a maior resistência do elenco, guarda reforçada e golpes de energia roxa.',
    accentColor: '#c084fc',
    secondaryColor: '#f4c553',
    imageSrc: BOSS4_SPRITE_SRC,
    removeWhiteBg: false,
    nativeFacing: 1,
    renderHeight: 130,
    opponentHeight: 174,
    stats: { strength: 10, speed: 6, resistance: 10 },
    combat: {
      moveSpeed: 4.1,
      jumpVelocity: -11.3,
      baseHp: 6,
      damageBonus: 1.2,
      fireCooldown: 10,
      dashCooldown: 56,
      dashSpeed: 11.8,
      dashAlwaysEnabled: true,
      canRoll: false,
      projectileSpeed: 10.4,
      projectileStyle: 'jungle_heavy',
      projectileColor: '#c084fc',
      projectileGlow: '#f4c553',
      aerialDamageBonus: 0,
      postDashBurst: false,
      guardDefense: true,
      attackLabel: 'Pulso Sombrio',
      specialName: 'Chuva Retrô',
      comboSignature: 'Gancho Sombrio → Joelhada → Pulso Sombrio',
    },
    legacyBossStage: 4,
  },
];

export const DEFAULT_FIGHTER_ID: FighterId = 'guerreiro_jaguar';
export const DEFAULT_TOURNAMENT_FIGHTER_ID: FighterId = 'guerreiro_jaguar';

export const NEW_FIGHTERS: FighterConfig[] = FIGHTER_LIST.filter((f) => f.category === 'new');
export const ORIGINAL_FIGHTERS: FighterConfig[] = FIGHTER_LIST.filter(
  (f) => f.category === 'original'
);

export const FIGHTER_MAP: Record<FighterId, FighterConfig> = FIGHTER_LIST.reduce(
  (acc, fighter) => {
    acc[fighter.id] = fighter;
    return acc;
  },
  {} as Record<FighterId, FighterConfig>
);

export function getFighterConfig(id: FighterId | string | undefined | null): FighterConfig {
  if (id && id in FIGHTER_MAP) {
    return FIGHTER_MAP[id as FighterId];
  }
  return FIGHTER_MAP[DEFAULT_FIGHTER_ID];
}
