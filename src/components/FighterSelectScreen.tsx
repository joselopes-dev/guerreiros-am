import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Play,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  FIGHTER_LIST,
  FighterCategory,
  FighterConfig,
  FighterId,
  getFighterConfig,
  NEW_FIGHTERS,
  ORIGINAL_FIGHTERS,
} from '../game/fighters';
import { gameAudio } from '../game/audio';
import { FighterPortrait } from './FighterPortrait';

interface FighterSelectScreenProps {
  selectedFighterId: FighterId;
  mode: 'tournament' | 'campaign';
  onSelectFighter: (id: FighterId) => void;
  onConfirm: (id: FighterId) => void;
  onBack: () => void;
}

type FilterTab = 'all' | FighterCategory;

const StatBar: React.FC<{
  label: string;
  value: number;
  color: string;
  compact?: boolean;
}> = ({ label, value, color, compact = false }) => {
  const pct = Math.max(10, Math.min(100, value * 10));
  return (
    <div className={compact ? 'space-y-0.5' : 'space-y-1'}>
      <div className="flex items-center justify-between text-[10px] font-bold tracking-wider">
        <span className="text-[#cfc3ae]">{label}</span>
        <span className="font-mono-num font-extrabold text-[#fff0cc]">{value}/10</span>
      </div>
      <div
        className={`w-full overflow-hidden rounded-sm bg-white/10 ${compact ? 'h-1.5' : 'h-2'}`}
      >
        <div
          className="h-full rounded-sm transition-all duration-300"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
};

export const FighterSelectScreen: React.FC<FighterSelectScreenProps> = ({
  selectedFighterId,
  mode,
  onSelectFighter,
  onConfirm,
  onBack,
}) => {
  const [filter, setFilter] = useState<FilterTab>('all');

  const visibleFighters = useMemo<FighterConfig[]>(() => {
    if (filter === 'new') return NEW_FIGHTERS;
    if (filter === 'original') return ORIGINAL_FIGHTERS;
    return FIGHTER_LIST;
  }, [filter]);

  const activeFighter = getFighterConfig(selectedFighterId);

  const handlePick = (id: FighterId) => {
    gameAudio.init();
    gameAudio.tone(540, 0.06, 'triangle', 0.03, 90);
    onSelectFighter(id);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#060a14]/92 p-2.5 backdrop-blur-md sm:p-5"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex h-full max-h-[820px] w-full max-w-[1260px] flex-col overflow-hidden rounded-2xl border border-[#f4c553]/55 bg-[#0b1121]/98 shadow-[0_24px_80px_rgba(0,0,0,0.92)]">
        <div className="amazon-border-pattern h-1 w-full shrink-0" />

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[#f0e3cc] transition hover:border-[#f4c553]/60 hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar
            </button>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#36d69d]">
                {mode === 'tournament'
                  ? 'MODO CAMPEONATO · SELEÇÃO DE LUTADOR'
                  : 'MODO CAMPANHA · ELENCO COMPLETO'}
              </div>
              <h2 className="font-display text-lg font-black tracking-[0.14em] text-[#ffe7a3] sm:text-2xl">
                ESCOLHA SEU LUTADOR
              </h2>
            </div>
          </div>

          {/* Category Filter Tabs */}
          <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#070b15] p-1">
            {(
              [
                { id: 'all', label: `Todos (${FIGHTER_LIST.length})` },
                { id: 'new', label: `Novos (${NEW_FIGHTERS.length})` },
                { id: 'original', label: `Originais (${ORIGINAL_FIGHTERS.length})` },
              ] as Array<{ id: FilterTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`whitespace-nowrap rounded-md px-3 py-1 text-[11px] font-bold tracking-wider transition ${
                  filter === tab.id
                    ? 'bg-[#f4c553] text-[#140e1a]'
                    : 'text-[#d8ccb8] hover:bg-white/8 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Main Content: Roster Grid + Fighter Spotlight */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[1fr_360px]">
          {/* Scrollable Roster Grid */}
          <div className="overflow-y-auto p-4 sm:p-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {visibleFighters.map((fighter) => {
                const isSelected = fighter.id === selectedFighterId;
                return (
                  <button
                    key={fighter.id}
                    type="button"
                    onClick={() => handlePick(fighter.id)}
                    className={`group relative flex flex-col overflow-hidden rounded-xl border-2 p-2.5 text-left transition-all duration-200 ${
                      isSelected
                        ? 'border-[#f4c553] bg-gradient-to-b from-[#1c2846] to-[#10182d] shadow-[0_0_24px_rgba(244,197,83,0.34)]'
                        : 'border-white/12 bg-[#101729]/90 hover:-translate-y-0.5 hover:border-[#f4c553]/55 hover:bg-[#16203a]'
                    }`}
                  >
                    {/* Top Row: Category text + Selected check */}
                    <div className="mb-1 flex items-center justify-between gap-1 text-[9px] font-bold uppercase tracking-widest">
                      <span
                        className={
                          fighter.category === 'new' ? 'text-[#36d69d]' : 'text-[#f4c553]/80'
                        }
                      >
                        {fighter.category === 'new' ? 'Novo' : 'Original'} ·{' '}
                        {fighter.gender === 'F' ? 'Lutadora' : 'Lutador'}
                      </span>
                      {isSelected && (
                        <span className="flex h-4 w-4 items-center justify-center rounded bg-[#f4c553] text-[#140e1a]">
                          <Check className="h-3 w-3 stroke-[3]" />
                        </span>
                      )}
                    </div>

                    {/* Portrait Showcase */}
                    <div
                      className="relative mb-2 flex h-36 w-full items-end justify-center rounded-lg border border-white/8 px-2 pt-2 sm:h-40"
                      style={{
                        background: `radial-gradient(circle at 50% 65%, ${fighter.accentColor}26, #080d19 78%)`,
                      }}
                    >
                      <FighterPortrait
                        fighterId={fighter.id}
                        className="h-full w-full"
                        imgClassName="transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>

                    {/* Fighter Name */}
                    <div className="font-display truncate text-xs font-extrabold tracking-wider text-[#ffe9ad]">
                      {fighter.name}
                    </div>
                    <div className="mb-2 truncate text-[10px] font-medium text-[#b8ae9c]">
                      {fighter.specialty}
                    </div>

                    {/* Compact Stat Bars */}
                    <div className="mt-auto space-y-1 border-t border-white/8 pt-2">
                      <StatBar
                        label="FORÇA"
                        value={fighter.stats.strength}
                        color="#f0546a"
                        compact
                      />
                      <StatBar
                        label="VELOC."
                        value={fighter.stats.speed}
                        color="#38bdf8"
                        compact
                      />
                      <StatBar
                        label="RESIST."
                        value={fighter.stats.resistance}
                        color="#36d69d"
                        compact
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Spotlight Detail Panel */}
          <div className="flex flex-col justify-between overflow-y-auto border-t border-white/10 bg-[#080d19]/95 p-4 lg:border-t-0 lg:border-l sm:p-5">
            <div>
              {/* Full-Body Spotlight Portrait */}
              <div
                className="relative flex h-52 w-full items-end justify-center overflow-hidden rounded-xl border border-[#f4c553]/30 p-3 sm:h-60"
                style={{
                  background: `radial-gradient(circle at 50% 58%, ${activeFighter.accentColor}38, #0b1121 75%)`,
                }}
              >
                <div
                  className="pointer-events-none absolute bottom-2 h-4 w-36 rounded-full blur-md"
                  style={{ backgroundColor: `${activeFighter.accentColor}55` }}
                />
                <FighterPortrait
                  fighterId={activeFighter.id}
                  className="relative z-10 h-full w-full"
                />
              </div>

              {/* Fighter Identity */}
              <div className="mt-3.5">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#36d69d]">
                  {activeFighter.title}
                </div>
                <h3 className="font-display mt-0.5 text-xl font-black tracking-[0.1em] text-[#ffe7a3]">
                  {activeFighter.name}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#d7ccb8]">
                  {activeFighter.description}
                </p>
              </div>

              {/* Full Attributes */}
              <div className="mt-4 space-y-2.5 rounded-xl border border-white/10 bg-[#0d1426] p-3.5">
                <StatBar label="FORÇA" value={activeFighter.stats.strength} color="#f0546a" />
                <StatBar label="VELOCIDADE" value={activeFighter.stats.speed} color="#38bdf8" />
                <StatBar
                  label="RESISTÊNCIA"
                  value={activeFighter.stats.resistance}
                  color="#36d69d"
                />
              </div>

              {/* Combat Traits */}
              <div className="mt-3 space-y-1.5 rounded-xl border border-white/10 bg-[#0d1426]/80 p-3 text-[11px] text-[#e6d9c3]">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[#a9b3c7]">
                    <Swords className="h-3.5 w-3.5 text-[#f4c553]" />
                    Ataque Principal
                  </span>
                  <span className="font-bold text-[#ffe9ad]">
                    {activeFighter.combat.attackLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[#a9b3c7]">
                    <Sparkles className="h-3.5 w-3.5 text-[#36d69d]" />
                    Golpe Especial
                  </span>
                  <span className="font-bold text-[#9ffae0]">
                    {activeFighter.combat.specialName}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <span className="flex shrink-0 items-center gap-1.5 text-[#a9b3c7]">
                    <Zap className="h-3.5 w-3.5 text-[#f4c553]" />
                    Combo
                  </span>
                  <span className="text-right text-[10px] font-bold leading-snug text-[#ffe9ad]">
                    {activeFighter.combat.comboSignature}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[#a9b3c7]">
                    <Shield className="h-3.5 w-3.5 text-[#ff7a89]" />
                    Vitalidade Base
                  </span>
                  <span className="font-mono-num font-bold text-[#fff0cc]">
                    {activeFighter.combat.baseHp} corações
                  </span>
                </div>
                {(activeFighter.combat.dashAlwaysEnabled || activeFighter.combat.canRoll) && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[#a9b3c7]">
                      <Zap className="h-3.5 w-3.5 text-[#38bdf8]" />
                      Mobilidade
                    </span>
                    <span className="font-bold text-[#8fe8ff]">
                      {activeFighter.combat.canRoll
                        ? 'Rolamento & Esquiva (Shift)'
                        : 'Esquiva Rápida (Shift)'}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Confirm CTA */}
            <div className="mt-4 pt-2">
              <button
                type="button"
                onClick={() => onConfirm(activeFighter.id)}
                className="flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#d95b4c] via-[#eb9b38] to-[#f4c553] px-5 py-3 text-xs font-black uppercase tracking-[0.14em] text-[#140e1a] shadow-[0_8px_28px_rgba(244,197,83,0.4)] transition hover:brightness-110 active:scale-[0.99]"
              >
                {mode === 'tournament' ? (
                  <>
                    <Trophy className="h-4 w-4 shrink-0" />
                    Avançar para o Campeonato
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 shrink-0 fill-current" />
                    Confirmar Lutador
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
