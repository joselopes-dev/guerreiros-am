import comunidadeIndigenaArenaImg from '../assets/images/comunidade_indigena_arena_1795029395263.jpg';
import pontaNegraArenaImg from '../assets/images/ponta_negra_arena_1795029393573.jpg';
import ponteRioNegroArenaImg from '../assets/images/ponte_rio_negro_arena_1795029394901.jpg';

export type ArenaId =
  | 'teatro_amazonas'
  | 'ponta_negra'
  | 'ponte_rio_negro'
  | 'comunidade_indigena';

export interface ArenaConfig {
  id: ArenaId;
  name: string;
  location: string;
  description: string;
  imageSrc: string;
  accentColor: string;
  groundGlowColor: string;
  cropOffsetY: number; // vertical crop tuning (px within 450px->400px slack) to align floor cleanly at GROUND_Y=340
}

export const DEFAULT_ARENA_ID: ArenaId = 'teatro_amazonas';

export const ARENA_LIST: ArenaConfig[] = [
  {
    id: 'teatro_amazonas',
    name: 'TEATRO AMAZONAS',
    location: 'Largo de São Sebastião · Manaus',
    description: 'Cenário clássico diante da cúpula histórica ao entardecer.',
    imageSrc: '/assets/aistudio/Teatro_Amazonas_ao_Entardecer_040192ac.png',
    accentColor: '#f4c553',
    groundGlowColor: 'rgba(255, 226, 138, 0.72)',
    cropOffsetY: 6,
  },
  {
    id: 'ponta_negra',
    name: 'ANFITEATRO DA PONTA NEGRA',
    location: 'Orla da Ponta Negra · Rio Negro',
    description: 'Arquitetura do anfiteatro, palmeiras e pôr do sol na orla.',
    imageSrc: pontaNegraArenaImg,
    accentColor: '#ff9d5c',
    groundGlowColor: 'rgba(255, 198, 132, 0.72)',
    cropOffsetY: 38,
  },
  {
    id: 'ponte_rio_negro',
    name: 'PONTE JORNALISTA PHELIPPE DAOU',
    location: 'Ponte Rio Negro · Manaus — Iranduba',
    description: 'Estrutura estaiada refletida nas águas escuras do Rio Negro.',
    imageSrc: ponteRioNegroArenaImg,
    accentColor: '#6ad1ff',
    groundGlowColor: 'rgba(255, 214, 138, 0.74)',
    cropOffsetY: 28,
  },
  {
    id: 'comunidade_indigena',
    name: 'COMUNIDADE INDÍGENA AMAZÔNICA',
    location: 'Floresta Amazônica · Margens do Rio',
    description: 'Malocas, ocas, grafismos tradicionais e natureza exuberante.',
    imageSrc: comunidadeIndigenaArenaImg,
    accentColor: '#36d69d',
    groundGlowColor: 'rgba(154, 240, 186, 0.68)',
    cropOffsetY: 6,
  },
];

export const ARENA_MAP: Record<ArenaId, ArenaConfig> = ARENA_LIST.reduce(
  (acc, arena) => {
    acc[arena.id] = arena;
    return acc;
  },
  {} as Record<ArenaId, ArenaConfig>
);

export function getArenaConfig(id: ArenaId | undefined | null): ArenaConfig {
  if (id && id in ARENA_MAP) {
    return ARENA_MAP[id];
  }
  return ARENA_MAP[DEFAULT_ARENA_ID];
}
