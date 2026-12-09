import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Flame,
  Gamepad2,
  Globe,
  Heart,
  History,
  Home,
  Lock,
  LogOut,
  MapPin,
  Maximize2,
  Medal,
  Minimize2,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Shield,
  Sparkles,
  Sword,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { ChampionScreen } from './components/ChampionScreen';
import { FighterPortrait } from './components/FighterPortrait';
import { FighterSelectScreen } from './components/FighterSelectScreen';
import { HistoryModal } from './components/HistoryModal';
import { OnlineFighterSelectScreen } from './components/OnlineFighterSelectScreen';
import { PWAInstallButton } from './components/PWAInstallButton';
import {
  formatConnectionBadge,
  formatQualityLabel,
  formatTransportLabel,
  OnlineLobbyScreen,
} from './components/OnlineLobbyScreen';
import { RankingModal } from './components/RankingModal';
import { TournamentArenaModal } from './components/TournamentArenaModal';
import { TournamentBracketScreen } from './components/TournamentBracketScreen';
import { ARENA_LIST, ArenaId, DEFAULT_ARENA_ID, getArenaConfig } from './game/arenas';
import { gameAudio } from './game/audio';
import { AmazonasBossEngine } from './game/engine';
import {
  OnlineClientState,
  OnlineMultiplayerClient,
} from './game/onlineClient';
import {
  DEFAULT_FIGHTER_ID,
  FighterId,
  getFighterConfig,
} from './game/fighters';
import { getSpriteLibrary } from './game/regionalSprites';
import { formatRoundsCount } from './game/rounds';
import {
  FighterRankingEntry,
  getSortedRanking,
  loadTournamentHistory,
  recordMatchToRanking,
  saveTournamentToHistory,
  TournamentHistoryRecord,
} from './game/storage';
import {
  applyMatchResult,
  createTournament,
  getNextReadyMatch,
  getReadyAiMatchesInCurrentStage,
  simulateAiMatch,
  TournamentMatch,
  TournamentState,
} from './game/tournament';
import {
  BOSS_CONFIGS,
  ControlKey,
  HudSnapshot,
  TournamentMatchOutcome,
  UPGRADE_OPTIONS,
} from './game/types';
import { useMobileFullscreen } from './hooks/useMobileFullscreen';

type OverlayView =
  | 'none'
  | 'fighter_select_campaign'
  | 'fighter_select_tournament'
  | 'tournament_bracket'
  | 'tournament_arena'
  | 'tournament_champion'
  | 'online_lobby';

const KEY_MAP: Record<string, ControlKey> = {
  ArrowLeft: 'l',
  a: 'l',
  ArrowRight: 'r',
  d: 'r',
  ArrowUp: 'j',
  w: 'j',
  ' ': 'j',
  j: 's',
  z: 's',
  x: 'kick',
  u: 'kick',
  ArrowDown: 'guard',
  s: 'guard',
  c: 'guard',
  l: 'special',
  q: 'special',
  k: 'a',
  e: 'a',
  Shift: 'dash',
};

const INITIAL_HUD: HudSnapshot = {
  screen: 'title',
  gameMode: 'campaign',
  paused: false,
  stage: 1,
  selectedArenaId: DEFAULT_ARENA_ID,
  selectedArenaName: getArenaConfig(DEFAULT_ARENA_ID).name,
  playerFighterId: DEFAULT_FIGHTER_ID,
  playerFighterName: getFighterConfig(DEFAULT_FIGHTER_ID).name,
  opponentFighterId: null,
  tournamentStageLabel: '',
  bossName: BOSS_CONFIGS[1].name,
  bossSubtitle: BOSS_CONFIGS[1].subtitle,
  bossHp: BOSS_CONFIGS[1].maxHp,
  bossMaxHp: BOSS_CONFIGS[1].maxHp,
  bossTrailHp: BOSS_CONFIGS[1].maxHp,
  bossEnraged: false,
  bossAccentColor: BOSS_CONFIGS[1].accentColor,
  bossSecondaryColor: BOSS_CONFIGS[1].secondaryColor,
  bossIntroProgress: 0,
  currentRound: 1,
  playerRounds: 0,
  bossRounds: 0,
  roundPhase: 'round_intro',
  roundBannerProgress: 0,
  lastRoundWinner: null,
  matchWinner: null,
  isTieBreaker: false,
  playerHp: 5,
  playerMaxHp: 5,
  score: 0,
  highScore: 0,
  combo: 0,
  dashEnabled: false,
  dashReady: true,
  dashCooldownRatio: 0,
  dashCooldownSec: 0,
  specialReady: true,
  specialCooldownSec: 0,
  isGuarding: false,
  activeMoveLabel: '',
  holdingMachine: false,
  swordActiveSec: 0,
  swordAvailable: false,
  swordSpawnSec: 0,
  upgrades: { damage: 0, fire: 0, maxHp: 0 },
  lastFoodLabel: '',
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<AmazonasBossEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState(false);
  const [forceTouchPad, setForceTouchPad] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const {
    isFullscreen,
    isNativeFullscreen,
    isStandalone,
    fullscreenSupported,
    enterFullscreen,
    toggleFullscreen,
  } = useMobileFullscreen();

  // Fighters, Tournament, Ranking & History state
  const [selectedFighterId, setSelectedFighterId] = useState<FighterId>(DEFAULT_FIGHTER_ID);
  const [overlayView, setOverlayView] = useState<OverlayView>('none');
  const [showRankingModal, setShowRankingModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [tournament, setTournament] = useState<TournamentState | null>(null);
  const [pendingPlayerMatch, setPendingPlayerMatch] = useState<TournamentMatch | null>(null);
  const [ranking, setRanking] = useState<FighterRankingEntry[]>(() => getSortedRanking());
  const [history, setHistory] = useState<TournamentHistoryRecord[]>(() => loadTournamentHistory());

  // Online Multiplayer 1v1 state
  const [initialInviteCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('sala') || '';
  });
  const [onlineState, setOnlineState] = useState<OnlineClientState>({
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
  });
  const onlineClientRef = useRef<OnlineMultiplayerClient | null>(null);
  const activeOnlineMatchCodeRef = useRef<string | null>(null);
  const [onlineNowMs, setOnlineNowMs] = useState(() => Date.now());

  const tournamentRef = useRef<TournamentState | null>(null);
  const overlayOpenRef = useRef(false);

  useEffect(() => {
    tournamentRef.current = tournament;
  }, [tournament]);

  useEffect(() => {
    overlayOpenRef.current = overlayView !== 'none' || showRankingModal || showHistoryModal;
  }, [overlayView, showRankingModal, showHistoryModal]);

  // Pre-generate crisp thumbnail URLs of our 6 regional Amazonian sprites for the title showcase
  const regionalPreviews = useMemo(() => {
    if (typeof document === 'undefined') return [];
    const lib = getSpriteLibrary();
    return lib.foodList.map((kind) => ({
      kind,
      label: lib.foods[kind].label,
      src: lib.foods[kind].canvas.toDataURL(),
    }));
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(hover: none) and (pointer: coarse)');
    const updateTouch = () => setIsTouchDevice(mq.matches);
    updateTouch();
    mq.addEventListener?.('change', updateTouch);
    return () => mq.removeEventListener?.('change', updateTouch);
  }, []);

  const handleTournamentMatchComplete = useCallback((outcome: TournamentMatchOutcome) => {
    const current = tournamentRef.current;
    if (!current) {
      setOverlayView('tournament_bracket');
      return;
    }

    const match = current.matches[outcome.matchId];
    if (!match || !match.fighterAId || !match.fighterBId) {
      setOverlayView('tournament_bracket');
      return;
    }

    const playerIsA = match.fighterAId === outcome.playerFighterId;
    const roundsA = playerIsA ? outcome.playerRounds : outcome.opponentRounds;
    const roundsB = playerIsA ? outcome.opponentRounds : outcome.playerRounds;
    const winnerId =
      outcome.winner === 'player' ? outcome.playerFighterId : outcome.opponentFighterId;
    const loserId =
      winnerId === outcome.playerFighterId ? outcome.opponentFighterId : outcome.playerFighterId;

    const updated = applyMatchResult(
      current,
      outcome.matchId,
      winnerId,
      roundsA,
      roundsB,
      outcome.arenaId,
      outcome.scoreEarned
    );

    const winnerScore =
      winnerId === outcome.playerFighterId
        ? Math.max(950, outcome.scoreEarned)
        : 950 + Math.floor(Math.random() * 250);
    const loserScore =
      loserId === outcome.playerFighterId
        ? Math.max(300, Math.round(outcome.scoreEarned * 0.45))
        : 350;

    const nextRanking = recordMatchToRanking({
      winnerId,
      loserId,
      winnerScore,
      loserScore,
      stageKey: match.stageKey,
      isGrandFinal: match.id === current.grandFinalMatchId,
    });
    setRanking(nextRanking);
    setTournament(updated);
    setPendingPlayerMatch(null);

    if (updated.championId) {
      const nextHistory = saveTournamentToHistory(updated);
      setHistory(nextHistory);
      setOverlayView('tournament_champion');
    } else {
      setOverlayView('tournament_bracket');
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new AmazonasBossEngine(
      canvas,
      (snapshot) => {
        setHud(snapshot);
      },
      handleTournamentMatchComplete
    );
    engineRef.current = engine;
    engine.startLoop();

    const onResize = () => engine.resizeCanvas();
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      engine.destroy();
      engineRef.current = null;
    };
  }, [handleTournamentMatchComplete]);

  // Online Multiplayer Client Lifecycle
  useEffect(() => {
    const client = new OnlineMultiplayerClient({
      onStateChange: (next) => {
        setOnlineState(next);
      },
      onMatchSnapshot: (snapshot) => {
        const engine = engineRef.current;
        if (!engine) return;
        const slot = client.state.slot;
        if (!slot) return;
        const matchKey = `${snapshot.roomCode}:${client.state.room?.createdAt ?? 0}`;
        if (activeOnlineMatchCodeRef.current !== matchKey) {
          activeOnlineMatchCodeRef.current = matchKey;
          setOverlayView('none');
          engine.startOnlineMatch({
            localSlot: slot,
            initialSnapshot: snapshot,
            onLocalInput: (mask, round) => {
              client.sendPlayerInput(mask, round);
            },
          });
        } else {
          engine.applyOnlineSnapshot(snapshot);
        }
      },
      onOpponentInputHint: (packet) => {
        engineRef.current?.applyOpponentInputHint(packet);
      },
    });
    onlineClientRef.current = client;
    void client.checkServerStatus();

    if (initialInviteCode) {
      setOverlayView('online_lobby');
    }

    return () => {
      client.disconnect();
      onlineClientRef.current = null;
    };
  }, [initialInviteCode]);

  // Reset online match launcher key if room resets back to selection (rematch) or closes
  useEffect(() => {
    const phase = onlineState.room?.phase;
    if (!onlineState.room || phase === 'selecting' || phase === 'waiting') {
      if (activeOnlineMatchCodeRef.current !== null && phase === 'selecting') {
        activeOnlineMatchCodeRef.current = null;
        engineRef.current?.exitToTitle();
        setOverlayView('online_lobby');
      } else if (!onlineState.room && activeOnlineMatchCodeRef.current !== null) {
        activeOnlineMatchCodeRef.current = null;
        engineRef.current?.exitToTitle();
        setOverlayView('online_lobby');
      }
    }
  }, [onlineState.room]);

  useEffect(() => {
    if (!onlineState.room?.reconnectDeadlineAt) return;
    const id = window.setInterval(() => setOnlineNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [onlineState.room?.reconnectDeadlineAt]);

  // Global keyboard bindings (100% compatible with original controls + Escape/P pause)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (overlayOpenRef.current) {
        if (e.key === 'Escape') {
          if (showRankingModal) {
            setShowRankingModal(false);
          } else if (showHistoryModal) {
            setShowHistoryModal(false);
          }
        }
        return;
      }

      const engine = engineRef.current;
      if (!engine) return;

      const scr = engine.getScreen();
      if (scr === 'arena_select') {
        if (['1', '2', '3', '4'].includes(e.key)) {
          e.preventDefault();
          const chosen = ARENA_LIST[Number(e.key) - 1];
          if (chosen) engine.selectArena(chosen.id);
          return;
        }
        if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
          e.preventDefault();
          const idx = ARENA_LIST.findIndex((a) => a.id === engine.getSelectedArena());
          const prev = ARENA_LIST[(idx - 1 + ARENA_LIST.length) % ARENA_LIST.length];
          engine.selectArena(prev.id);
          return;
        }
        if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
          e.preventDefault();
          const idx = ARENA_LIST.findIndex((a) => a.id === engine.getSelectedArena());
          const next = ARENA_LIST[(idx + 1) % ARENA_LIST.length];
          engine.selectArena(next.id);
          return;
        }
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          engine.confirmArenaAndStart();
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          engine.cancelArenaSelect();
          return;
        }
        return;
      }

      if (scr === 'upgrade' && ['1', '2', '3'].includes(e.key)) {
        e.preventDefault();
        engine.chooseUpgrade(Number(e.key) - 1);
        return;
      }

      if (scr === 'play' && (e.key === 'Escape' || e.key.toLowerCase() === 'p')) {
        e.preventDefault();
        if (engine.getGameMode() === 'online') {
          onlineClientRef.current?.requestPause(!onlineClientRef.current.state.room?.pauseReason);
        } else {
          engine.togglePause();
        }
        return;
      }

      const normalized = e.key.length > 1 ? e.key : e.key.toLowerCase();
      const mapped = KEY_MAP[normalized];
      if (mapped) {
        e.preventDefault();
        engine.setControl(mapped, true);
      }

      if (
        scr !== 'play' &&
        scr !== 'upgrade' &&
        !['Meta', 'Control', 'Alt'].includes(e.key)
      ) {
        engine.startOrContinue();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      const normalized = e.key.length > 1 ? e.key : e.key.toLowerCase();
      const mapped = KEY_MAP[normalized];
      if (mapped) {
        engine.setControl(mapped, false);
      }
    };

    const onBlur = () => {
      const engine = engineRef.current;
      if (!engine) return;
      (['l', 'r', 'j', 's', 'kick', 'guard', 'special', 'a', 'dash'] as ControlKey[]).forEach((k) =>
        engine.setControl(k, false)
      );
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [showHistoryModal, showRankingModal]);

  const handleToggleMute = useCallback(() => {
    gameAudio.init();
    setMuted(gameAudio.toggleMute());
  }, []);

  const handleTogglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.getGameMode() === 'online') {
      const currentlyPaused = Boolean(onlineClientRef.current?.state.matchSnapshot?.paused);
      onlineClientRef.current?.requestPause(!currentlyPaused);
    } else {
      engine.togglePause();
    }
  }, []);

  const requestMobileFullscreenIfTouch = useCallback(() => {
    if (isTouchDevice && !isFullscreen) {
      void enterFullscreen();
    }
  }, [enterFullscreen, isFullscreen, isTouchDevice]);

  const handleRestartAll = useCallback(() => {
    requestMobileFullscreenIfTouch();
    engineRef.current?.restartCurrentRun();
  }, [requestMobileFullscreenIfTouch]);

  const handleStartOrContinue = useCallback(() => {
    requestMobileFullscreenIfTouch();
    engineRef.current?.startOrContinue();
  }, [requestMobileFullscreenIfTouch]);

  const handleChooseUpgrade = useCallback((id: number) => {
    engineRef.current?.chooseUpgrade(id);
  }, []);

  const handleSelectArena = useCallback((arenaId: ArenaId) => {
    engineRef.current?.selectArena(arenaId);
  }, []);

  const handleOpenArenaSelect = useCallback((returnTo?: 'title' | 'win' | 'lose' | 'play') => {
    engineRef.current?.openArenaSelect(returnTo);
  }, []);

  const handleCancelArenaSelect = useCallback(() => {
    engineRef.current?.cancelArenaSelect();
  }, []);

  const handleConfirmArena = useCallback(() => {
    requestMobileFullscreenIfTouch();
    engineRef.current?.confirmArenaAndStart();
  }, [requestMobileFullscreenIfTouch]);

  const handleSelectFighter = useCallback((id: FighterId) => {
    setSelectedFighterId(id);
    engineRef.current?.setPlayerFighter(id);
  }, []);

  const handleOpenTournamentMode = useCallback(() => {
    gameAudio.init();
    requestMobileFullscreenIfTouch();
    if (tournament && !tournament.championId) {
      setOverlayView('tournament_bracket');
    } else {
      setOverlayView('fighter_select_tournament');
    }
  }, [requestMobileFullscreenIfTouch, tournament]);

  const handleCreateTournament = useCallback(
    (participants: FighterId[]) => {
      gameAudio.init();
      gameAudio.tone(580, 0.12, 'triangle', 0.05, 140);
      const created = createTournament(selectedFighterId, participants);
      setTournament(created);
      setOverlayView('tournament_bracket');
    },
    [selectedFighterId]
  );

  const resolveSingleAiMatch = useCallback(
    (state: TournamentState, match: TournamentMatch): TournamentState => {
      if (!match.fighterAId || !match.fighterBId || match.status !== 'ready') return state;
      const sim = simulateAiMatch(match.fighterAId, match.fighterBId);
      const updated = applyMatchResult(
        state,
        match.id,
        sim.winnerId,
        sim.roundsA,
        sim.roundsB,
        sim.arenaId,
        0
      );
      const nextRanking = recordMatchToRanking({
        winnerId: sim.winnerId,
        loserId: sim.loserId,
        winnerScore: sim.winnerPoints,
        loserScore: sim.loserPoints,
        stageKey: match.stageKey,
        isGrandFinal: match.id === state.grandFinalMatchId,
      });
      setRanking(nextRanking);
      return updated;
    },
    []
  );

  const handleSimulateSingleAi = useCallback(
    (match: TournamentMatch) => {
      if (!tournament) return;
      gameAudio.init();
      gameAudio.tone(520, 0.07, 'triangle', 0.035, 90);
      const updated = resolveSingleAiMatch(tournament, match);
      setTournament(updated);
      if (updated.championId) {
        setHistory(saveTournamentToHistory(updated));
        setOverlayView('tournament_champion');
      }
    },
    [resolveSingleAiMatch, tournament]
  );

  const handleSimulateStageAi = useCallback(() => {
    if (!tournament) return;
    gameAudio.init();
    gameAudio.tone(560, 0.09, 'triangle', 0.04, 120);
    let current = tournament;
    const readyAi = getReadyAiMatchesInCurrentStage(current);
    for (const m of readyAi) {
      const freshMatch = current.matches[m.id];
      if (freshMatch && freshMatch.status === 'ready' && !freshMatch.isPlayerMatch) {
        current = resolveSingleAiMatch(current, freshMatch);
      }
    }
    setTournament(current);
    if (current.championId) {
      setHistory(saveTournamentToHistory(current));
      setOverlayView('tournament_champion');
    }
  }, [resolveSingleAiMatch, tournament]);

  const handleSimulateRemainingTournament = useCallback(() => {
    if (!tournament) return;
    gameAudio.init();
    let current = tournament;
    let safety = 0;
    while (!current.championId && safety < 24) {
      safety++;
      const next = getNextReadyMatch(current);
      if (!next) break;
      current = resolveSingleAiMatch(current, next);
    }
    setTournament(current);
    if (current.championId) {
      setHistory(saveTournamentToHistory(current));
      setOverlayView('tournament_champion');
    }
  }, [resolveSingleAiMatch, tournament]);

  const handleLaunchPlayerMatch = useCallback((match: TournamentMatch) => {
    if (!match.fighterAId || !match.fighterBId) return;
    gameAudio.init();
    setPendingPlayerMatch(match);
    setOverlayView('tournament_arena');
  }, []);

  const handleConfirmTournamentArena = useCallback(
    (arenaId: ArenaId) => {
      if (!pendingPlayerMatch || !tournament) return;
      const opponentId =
        pendingPlayerMatch.fighterAId === tournament.playerFighterId
          ? pendingPlayerMatch.fighterBId
          : pendingPlayerMatch.fighterAId;
      if (!opponentId) return;

      requestMobileFullscreenIfTouch();
      setOverlayView('none');
      engineRef.current?.startTournamentMatch({
        matchId: pendingPlayerMatch.id,
        playerFighterId: tournament.playerFighterId,
        opponentFighterId: opponentId,
        arenaId,
        stageLabel: pendingPlayerMatch.stageLabel,
      });
    },
    [pendingPlayerMatch, requestMobileFullscreenIfTouch, tournament]
  );

  const handleBackToMainMenu = useCallback(() => {
    setOverlayView('none');
    setPendingPlayerMatch(null);
    engineRef.current?.exitToTitle();
  }, []);

  const handleExitTournamentMatchToBracket = useCallback(() => {
    engineRef.current?.exitToTitle();
    setOverlayView('tournament_bracket');
  }, []);

  const bindTouchControl = (key: ControlKey) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      const engine = engineRef.current;
      if (!engine) return;
      const scr = engine.getScreen();
      if (scr !== 'play' && scr !== 'upgrade' && scr !== 'arena_select') {
        engine.startOrContinue();
      }
      engine.setControl(key, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      engineRef.current?.setControl(key, false);
    },
    onPointerCancel: () => {
      engineRef.current?.setControl(key, false);
    },
  });

  const handleExitOnlineMatch = useCallback(() => {
    activeOnlineMatchCodeRef.current = null;
    onlineClientRef.current?.leaveRoom();
    engineRef.current?.exitToTitle();
    setOverlayView('none');
  }, []);

  const handleOpenOnlineMode = useCallback(() => {
    gameAudio.init();
    requestMobileFullscreenIfTouch();
    void onlineClientRef.current?.checkServerStatus();
    setOverlayView('online_lobby');
  }, [requestMobileFullscreenIfTouch]);

  const stageCfg = BOSS_CONFIGS[hud.stage] || BOSS_CONFIGS[1];
  const isTournamentMatch = hud.gameMode === 'tournament';
  const isOnlineMatch = hud.gameMode === 'online';
  const activePlayerFighter = getFighterConfig(selectedFighterId);
  const hudPlayerFighter = getFighterConfig(hud.playerFighterId);
  const bossHpPct = Math.max(0, Math.min(100, (hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100));
  const bossTrailPct = Math.max(
    0,
    Math.min(100, (hud.bossTrailHp / Math.max(1, hud.bossMaxHp)) * 100)
  );
  const localOnlineHpPct = Math.max(
    0,
    Math.min(100, (hud.playerHp / Math.max(1, hud.playerMaxHp)) * 100)
  );
  const showTouchPads = isTouchDevice || forceTouchPad;
  const isMobileFullBleed = isTouchDevice || isFullscreen;
  const isStage4Campaign = !isTournamentMatch && !isOnlineMatch && hud.stage === 4;
  const dashActiveInHud = hud.dashEnabled || hud.stage >= 3;

  const playerHudLabel = isOnlineMatch
    ? hud.playerFighterName
    : isTournamentMatch
      ? hudPlayerFighter.shortName
      : 'JOGADOR';
  const opponentHudLabel =
    isTournamentMatch || isOnlineMatch ? hud.bossName : `CHEFÃO ${hud.bossName}`;
  const onlineConnBadge = formatConnectionBadge(onlineState.connectionStatus);
  const reconnectCountdownSec = onlineState.room?.reconnectDeadlineAt
    ? Math.max(0, Math.ceil((onlineState.room.reconnectDeadlineAt - onlineNowMs) / 1000))
    : 0;

  // Smooth fade/scale envelope for active round banners (round_intro, round_end, match_end)
  const bannerOpacity =
    hud.roundPhase !== 'fighting' && hud.roundBannerProgress > 0
      ? hud.roundBannerProgress > 0.88
        ? (1 - hud.roundBannerProgress) / 0.12
        : hud.roundBannerProgress < 0.15
          ? hud.roundBannerProgress / 0.15
          : 1
      : 0;

  return (
    <div
      className={`relative flex h-[100dvh] w-screen items-center justify-center overflow-hidden ${
        isMobileFullBleed ? 'bg-black p-0' : 'bg-[#080d16] p-0 lg:p-3'
      }`}
    >
      {/* Subtle Amazonian ambient glow behind arena (desktop framed mode only) */}
      {!isMobileFullBleed && (
        <div
          className="pointer-events-none absolute inset-0 opacity-45"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, rgba(217,108,90,0.22), rgba(16,44,58,0.18) 45%, rgba(8,13,22,1) 80%)',
          }}
        />
      )}

      {/* Main HD Arena Frame (100% full-bleed on mobile / fullscreen, 2:1 framed on desktop) */}
      <div
        className={`relative flex items-center justify-center overflow-hidden bg-black ${
          isMobileFullBleed
            ? 'h-full w-full rounded-none border-0'
            : 'aspect-[2/1] max-h-full w-full max-w-[1280px] border border-[#f4c553]/30 shadow-[0_24px_80px_rgba(0,0,0,0.9)] lg:rounded-xl'
        }`}
        onClick={() => {
          if (
            overlayView === 'none' &&
            !showRankingModal &&
            !showHistoryModal &&
            (hud.screen === 'win' || hud.screen === 'lose')
          ) {
            handleStartOrContinue();
          }
        }}
      >
        {/* High-DPI Game Canvas (preserves exact 2:1 proportion inside edge-to-edge full-bleed container) */}
        <canvas
          ref={canvasRef}
          className={
            isMobileFullBleed
              ? 'block h-[min(100%,50vw)] w-[min(100%,200dvh)]'
              : 'block h-full w-full'
          }
        />

        {/* ==================== TOP AMAZONIAN HUD ==================== */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 px-[max(0.625rem,env(safe-area-inset-left))] pr-[max(0.625rem,env(safe-area-inset-right))] pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-4 sm:pt-3"
          onClick={(e) => e.stopPropagation()}
        >
          {/* LEFT: Player Vitality & Active Status */}
          <div className="flex flex-col gap-1">
            {isOnlineMatch ? (
              <div className="min-w-[140px] max-w-[185px] rounded-lg border border-[#36d69d]/55 bg-[#0c1220]/88 px-2 py-1 backdrop-blur-sm lg:min-w-[210px] lg:max-w-[230px] lg:px-2.5 lg:py-1.5">
                <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-extrabold text-[#8ef5cf]">
                  <span className="truncate">{hud.playerFighterName}</span>
                  <span className="font-mono-num shrink-0 text-[#ffe6b3]">
                    {hud.playerHp}/{hud.playerMaxHp}
                  </span>
                </div>
                <div className="relative h-2.5 w-full overflow-hidden rounded-sm border border-white/15 bg-[#120d1d]">
                  <div
                    className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#10b981] to-[#36d69d] transition-all duration-75"
                    style={{ width: `${localOnlineHpPct}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-[#f4c553]/35 bg-[#0c1220]/82 px-2.5 py-1.5 backdrop-blur-sm">
                <div className="flex items-center gap-0.5 sm:gap-1">
                  {Array.from({ length: hud.playerMaxHp }).map((_, idx) => {
                    const active = idx < hud.playerHp;
                    return (
                      <Heart
                        key={idx}
                        className={`h-3.5 w-3.5 transition-transform duration-150 sm:h-4 sm:w-4 ${
                          active
                            ? 'scale-100 fill-[#ff5468] text-[#ff8a97] drop-shadow-[0_0_6px_rgba(255,84,104,0.75)]'
                            : 'scale-90 fill-transparent text-white/25'
                        }`}
                      />
                    );
                  })}
                </div>
                <span className="font-mono-num text-[11px] font-bold text-[#ffe6b3]">
                  {hud.playerHp}/{hud.playerMaxHp}
                </span>
              </div>
            )}

            {hud.screen === 'play' && (
              <div className="flex max-w-[260px] flex-wrap items-center gap-1 text-[10px] font-bold tracking-wide sm:max-w-[320px]">
                <div className="hidden rounded border border-white/15 bg-[#0c1220]/80 px-1.5 py-0.5 font-display text-[9px] font-extrabold tracking-wider text-[#ffe9ad] sm:block">
                  {hudPlayerFighter.shortName}
                </div>
                <div
                  className={`flex items-center gap-1 rounded border px-1.5 py-0.5 backdrop-blur-sm ${
                    hud.specialReady
                      ? 'border-[#f4c553]/70 bg-[#271b09]/85 text-[#ffe494]'
                      : 'border-white/20 bg-[#0c1220]/75 text-white/60'
                  }`}
                >
                  <Flame className="h-3 w-3" />
                  <span className="font-mono-num">
                    {hud.specialReady ? 'ESP (L/Q)' : `ESP ${hud.specialCooldownSec}s`}
                  </span>
                </div>
                {dashActiveInHud && (
                  <div
                    className={`flex items-center gap-1 rounded border px-1.5 py-0.5 backdrop-blur-sm ${
                      hud.dashReady
                        ? 'border-[#36d69d]/60 bg-[#0b2620]/85 text-[#7fffd4]'
                        : 'border-white/20 bg-[#0c1220]/75 text-white/60'
                    }`}
                  >
                    <Zap className="h-3 w-3" />
                    <span className="font-mono-num">
                      {hud.dashReady ? 'ESQUIVA' : `ESQ ${hud.dashCooldownSec}s`}
                    </span>
                  </div>
                )}
                {hud.isGuarding && (
                  <div className="flex items-center gap-1 rounded border border-[#56c8ff]/70 bg-[#0a2234]/88 px-1.5 py-0.5 text-[#9ee4ff]">
                    <Shield className="h-3 w-3" />
                    <span>GUARDA</span>
                  </div>
                )}
                {hud.holdingMachine && (
                  <div className="flex items-center gap-1 rounded border border-[#7cf7e4]/60 bg-[#0c272c]/85 px-1.5 py-0.5 text-[#8fffe6]">
                    <span>SUCO (K/E)</span>
                  </div>
                )}
                {hud.activeMoveLabel && (
                  <div className="hidden rounded border border-[#f4c553]/45 bg-[#1a1326]/88 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#ffdf85] sm:block">
                    {hud.activeMoveLabel}
                  </div>
                )}
                {!isTournamentMatch && (hud.upgrades.damage > 0 || hud.upgrades.fire > 0) && (
                  <div className="hidden items-center gap-1.5 rounded border border-[#f4c553]/30 bg-[#0c1220]/75 px-1.5 py-0.5 text-[#f4c553] sm:flex">
                    {hud.upgrades.damage > 0 && <span>DANO +{hud.upgrades.damage}</span>}
                    {hud.upgrades.fire > 0 && <span>CAD +{hud.upgrades.fire}</span>}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* CENTER: Best-of-3 Round Scoreboard + Prominent Ornate Opponent/Boss Health Bar */}
          {hud.screen === 'play' && (
            <div className="flex w-[40%] max-w-[440px] flex-col items-center gap-1 lg:w-[46%]">
              {/* Visible Round Scoreboard */}
              <div className="flex w-full items-center justify-between gap-1.5 rounded-md border border-[#f4c553]/45 bg-[#0a0f1d]/88 px-2 py-0.5 text-[9px] font-extrabold tracking-wider shadow-[0_4px_14px_rgba(0,0,0,0.45)] backdrop-blur-sm sm:px-2.5 sm:py-1 sm:text-[10px]">
                <div className="flex items-center gap-1.5 truncate text-[#7ff5c8]">
                  <span className="truncate">
                    {playerHudLabel}: {formatRoundsCount(hud.playerRounds)}
                  </span>
                  <span className="flex items-center gap-0.5">
                    {[0, 1].map((idx) => (
                      <span
                        key={idx}
                        className={`h-2 w-2 rotate-45 border transition-all duration-200 ${
                          idx < hud.playerRounds
                            ? 'border-[#7ff5c8] bg-[#36d69d] shadow-[0_0_6px_rgba(54,214,157,0.85)]'
                            : 'border-white/30 bg-white/10'
                        }`}
                      />
                    ))}
                  </span>
                </div>

                <div
                  className={`shrink-0 rounded px-1.5 py-0.5 font-mono-num text-[9px] font-black tracking-widest sm:text-[10px] ${
                    hud.currentRound === 3
                      ? 'bg-[#e04836]/30 text-[#ffd370] ring-1 ring-[#f4c553]/70'
                      : 'bg-[#f4c553]/18 text-[#ffe6a3]'
                  }`}
                >
                  {hud.currentRound === 3 ? 'ROUND 3 · FINAL' : `ROUND ${hud.currentRound}`}
                </div>

                <div className="flex items-center gap-1.5 truncate text-right text-[#ffb4a2]">
                  <span className="flex items-center gap-0.5">
                    {[0, 1].map((idx) => (
                      <span
                        key={idx}
                        className={`h-2 w-2 rotate-45 border transition-all duration-200 ${
                          idx < hud.bossRounds
                            ? 'border-[#ff9b8c] bg-[#ff5468] shadow-[0_0_6px_rgba(255,84,104,0.85)]'
                            : 'border-white/30 bg-white/10'
                        }`}
                      />
                    ))}
                  </span>
                  <span className="truncate">
                    {opponentHudLabel}: {formatRoundsCount(hud.bossRounds)}
                  </span>
                </div>
              </div>

              <div className="w-full rounded-lg border border-[#f4c553]/55 bg-[#0c101e]/86 px-3 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.55)] backdrop-blur-sm">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 truncate">
                    <span
                      className="h-2 w-2 shrink-0 rotate-45"
                      style={{ backgroundColor: hud.bossAccentColor || stageCfg.accentColor }}
                    />
                    <span className="font-display truncate text-xs font-extrabold tracking-[0.14em] text-[#ffe9b5] sm:text-sm">
                      {hud.bossName}
                    </span>
                    {isOnlineMatch && hud.bossSubtitle && (
                      <span className="hidden rounded border border-[#f4c553]/35 bg-[#191628] px-1.5 py-0.2 text-[9px] font-bold uppercase tracking-wider text-[#f3dfb1] sm:inline-block">
                        {hud.bossSubtitle}
                      </span>
                    )}
                    {hud.bossEnraged && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-[#e04836]/25 px-1 py-0.2 text-[9px] font-extrabold uppercase tracking-wider text-[#ff9366]">
                        <Flame className="h-2.5 w-2.5" />
                        Fúria
                      </span>
                    )}
                  </div>
                  <span className="font-mono-num shrink-0 text-[10px] font-bold text-[#f8e7c4]/90 sm:text-xs">
                    {hud.bossHp}/{hud.bossMaxHp}
                  </span>
                </div>

                {/* Dual-layer animated opponent/boss HP bar */}
                <div className="relative h-2.5 w-full overflow-hidden rounded-sm border border-white/15 bg-[#120d1d] sm:h-3">
                  {/* Damage lag trail */}
                  <div
                    className="absolute inset-y-0 left-0 bg-[#ffe28a]/75 transition-all duration-150"
                    style={{ width: `${bossTrailPct}%` }}
                  />
                  {/* Current HP fill */}
                  <div
                    className="absolute inset-y-0 left-0 transition-all duration-75"
                    style={{
                      width: `${bossHpPct}%`,
                      background: hud.bossEnraged
                        ? 'linear-gradient(90deg, #ff543d 0%, #ffb732 100%)'
                        : `linear-gradient(90deg, ${hud.bossSecondaryColor || stageCfg.secondaryColor} 0%, ${hud.bossAccentColor || stageCfg.accentColor} 100%)`,
                    }}
                  />
                  {/* Gloss highlight */}
                  <div className="absolute inset-x-0 top-0 h-[40%] bg-white/25" />
                </div>
              </div>

              {/* Online Connection Status + Quality Badge */}
              {isOnlineMatch && (
                <div
                  className={`flex items-center gap-1.5 rounded border px-2 py-0.5 text-[9px] font-extrabold tracking-wider backdrop-blur-sm ${onlineConnBadge.tone}`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  <span>{onlineConnBadge.label}</span>
                  <span className="hidden opacity-75 sm:inline">
                    · {formatQualityLabel(onlineState.quality)}
                  </span>
                  {onlineState.room?.reconnectDeadlineAt && reconnectCountdownSec > 0 && (
                    <span className="font-mono-num text-[#ffe6a3]">
                      ({reconnectCountdownSec}s)
                    </span>
                  )}
                </div>
              )}

              {/* Stage 4 Sword Status Sub-indicator (Campaign Stage 4 only) */}
              {isStage4Campaign && (
                <div className="flex items-center gap-1.5 rounded border border-[#f4c553]/45 bg-[#0c101e]/85 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#ffe9a2]">
                  <Sword className="h-3 w-3 text-[#8fe8ff]" />
                  <span className="font-mono-num">
                    {hud.swordActiveSec > 0
                      ? `ESPADA ATIVA: ${hud.swordActiveSec.toFixed(1)}s`
                      : hud.swordAvailable
                        ? 'PEGUE A ESPADA NO CHÃO!'
                        : `ESPADA EM ${hud.swordSpawnSec}s`}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* RIGHT: Stage / Tournament Round, Score, Combo & Utility Controls */}
          <div className="pointer-events-auto flex shrink-0 flex-col items-end gap-1">
            <div className="flex items-center gap-1 lg:gap-1.5">
              <div className="flex items-center gap-1.5 rounded-lg border border-[#f4c553]/35 bg-[#0c1220]/82 px-2 py-1 text-right backdrop-blur-sm lg:gap-2 lg:px-2.5">
                <div>
                  <div className="whitespace-nowrap text-[8px] font-bold uppercase tracking-wider text-[#36d69d] lg:text-[9px] lg:tracking-widest">
                    {isOnlineMatch
                      ? `SALA ${onlineState.room?.roomCode ?? ''}`
                      : isTournamentMatch
                        ? hud.tournamentStageLabel || 'CAMPEONATO'
                        : `FASE ${hud.stage}/4`}
                  </div>
                  <div className="font-mono-num text-[11px] font-extrabold leading-tight text-[#fff2cf] lg:text-sm">
                    {hud.score.toLocaleString('pt-BR')}
                  </div>
                </div>
                {isOnlineMatch && (
                  <div className="border-l border-white/15 pl-1.5 text-left lg:pl-2">
                    <div
                      className={`inline-flex items-center gap-1 whitespace-nowrap text-[9px] font-black uppercase ${
                        onlineState.pingMs !== null && onlineState.pingMs > 175
                          ? 'text-[#ff9b42]'
                          : 'text-[#7ff5c8]'
                      }`}
                    >
                      <Radio className="h-2.5 w-2.5 shrink-0" />
                      <span className="font-mono-num">
                        {onlineState.pingMs !== null ? `${onlineState.pingMs}ms` : '...'}
                      </span>
                    </div>
                    <div className="whitespace-nowrap text-[7px] font-bold text-[#d6c9b8] lg:text-[8px]">
                      <span className="lg:hidden">
                        {onlineState.transportMode === 'ws_relay'
                          ? 'WS'
                          : onlineState.transportMode === 'webrtc_turn'
                            ? 'TURN'
                            : onlineState.transportMode === 'webrtc_p2p'
                              ? 'P2P'
                              : '...'}
                      </span>
                      <span className="hidden lg:inline">
                        {formatTransportLabel(onlineState.transportMode)}
                      </span>
                    </div>
                  </div>
                )}
                {hud.combo >= 2 && (
                  <div className="border-l border-white/15 pl-1.5 text-center lg:pl-2">
                    <div className="text-[8px] font-bold uppercase tracking-wider text-[#f4c553]">
                      COMBO
                    </div>
                    <div className="font-mono-num text-xs font-black text-[#ffdf70]">
                      x{hud.combo}
                    </div>
                  </div>
                )}
              </div>

              {/* Compact Functional Action Buttons */}
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  title={muted ? 'Ativar som' : 'Silenciar som'}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#f4c553]/30 bg-[#0c1220]/82 text-[#f8e7c4] transition hover:border-[#f4c553] hover:bg-[#192338] lg:h-8 lg:w-8"
                >
                  {muted ? (
                    <VolumeX className="h-3.5 w-3.5 text-[#ff7684] lg:h-4 lg:w-4" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
                  )}
                </button>
                {hud.screen === 'play' && (
                  <button
                    type="button"
                    onClick={handleTogglePause}
                    title={hud.paused ? 'Continuar' : 'Pausar (P)'}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#f4c553]/30 bg-[#0c1220]/82 text-[#f8e7c4] transition hover:border-[#f4c553] hover:bg-[#192338] lg:h-8 lg:w-8"
                  >
                    {hud.paused ? (
                      <Play className="h-3.5 w-3.5 text-[#36d69d] lg:h-4 lg:w-4" />
                    ) : (
                      <Pause className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setForceTouchPad((v) => !v)}
                  title="Alternar controles na tela"
                  className={`flex h-7 w-7 items-center justify-center rounded-lg border transition lg:h-8 lg:w-8 ${
                    forceTouchPad
                      ? 'border-[#36d69d] bg-[#11352b]/90 text-[#7fffd4]'
                      : 'border-[#f4c553]/30 bg-[#0c1220]/82 text-[#f8e7c4] hover:border-[#f4c553] hover:bg-[#192338]'
                  }`}
                >
                  <Gamepad2 className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
                </button>
                {fullscreenSupported && !isStandalone && hud.screen !== 'title' && (
                  <button
                    type="button"
                    onClick={() => void toggleFullscreen()}
                    title={isNativeFullscreen ? 'Sair da tela cheia' : 'Tela cheia sem barra'}
                    aria-label={isNativeFullscreen ? 'Sair da tela cheia' : 'Tela cheia sem barra'}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg border transition lg:h-8 lg:w-8 ${
                      isNativeFullscreen
                        ? 'border-[#36d69d] bg-[#11352b]/90 text-[#7fffd4]'
                        : 'border-[#f4c553]/30 bg-[#0c1220]/82 text-[#f8e7c4] hover:border-[#f4c553] hover:bg-[#192338]'
                    }`}
                  >
                    {isNativeFullscreen ? (
                      <Minimize2 className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
                    ) : (
                      <Maximize2 className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
                    )}
                  </button>
                )}
                {isOnlineMatch && hud.screen === 'play' && (
                  <button
                    type="button"
                    onClick={handleExitOnlineMatch}
                    title="Sair da partida online"
                    className="flex h-7 items-center gap-1 rounded-lg border border-[#ff5468]/45 bg-[#2a0f16]/88 px-1.5 text-[9px] font-extrabold uppercase tracking-wider text-[#ff9aa6] transition hover:border-[#ff5468] hover:bg-[#3e1620] lg:h-8 lg:px-2 lg:text-[10px]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span className="hidden lg:inline">Sair</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ==================== ANIMATED ROUND / MATCH BANNERS ==================== */}
        {hud.screen === 'play' && !hud.paused && hud.roundPhase !== 'fighting' && bannerOpacity > 0 && (
          <div
            className="pointer-events-none absolute inset-x-0 top-[23%] z-20 flex justify-center px-4"
            style={{
              opacity: bannerOpacity,
              transform: `scale(${0.92 + bannerOpacity * 0.08})`,
              transition: 'transform 120ms ease-out',
            }}
          >
            {hud.roundPhase === 'round_intro' && (
              <div className="flex max-w-[540px] flex-col items-center rounded-xl border border-[#f4c553]/75 bg-[#0a0e1b]/90 px-6 py-3.5 text-center shadow-[0_14px_45px_rgba(0,0,0,0.8)] backdrop-blur-md sm:px-9">
                <div className="mb-1 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.24em] text-[#36d69d]">
                  <span className="h-[1px] w-5 bg-[#f4c553]/60" />
                  {isOnlineMatch
                    ? `ONLINE 1v1 · ${hud.playerFighterName} × ${hud.bossName}`
                    : isTournamentMatch
                      ? `${hud.tournamentStageLabel} · ${hudPlayerFighter.shortName} × ${hud.bossName}`
                      : `FASE ${hud.stage} · CHEFÃO ${hud.bossName}`}
                  <span className="h-[1px] w-5 bg-[#f4c553]/60" />
                </div>

                <div className="font-display text-xl font-black tracking-[0.16em] text-[#ffe599] drop-shadow-[0_2px_12px_rgba(244,197,83,0.5)] sm:text-3xl">
                  {hud.currentRound === 3
                    ? 'ROUND 3 — ROUND FINAL!'
                    : `ROUND ${hud.currentRound} — PREPARE-SE!`}
                </div>

                {hud.currentRound === 1 ? (
                  <div className="mt-0.5 text-xs font-semibold tracking-wide text-[#f4d9c6]">
                    {hud.bossName} · {hud.bossSubtitle}
                  </div>
                ) : hud.currentRound === 3 ? (
                  <div className="mt-1 rounded bg-[#e04836]/25 px-3 py-0.5 text-[11px] font-black uppercase tracking-wider text-[#ffd86b] ring-1 ring-[#f4c553]/50 sm:text-xs">
                    EMPATE! TUDO SERÁ DECIDIDO NO ROUND FINAL!
                  </div>
                ) : null}

                <div className="mt-2 flex items-center gap-3 text-[10px] font-extrabold tracking-wider sm:text-xs">
                  <span className="text-[#7ff5c8]">
                    {playerHudLabel}: {formatRoundsCount(hud.playerRounds)}
                  </span>
                  <span className="text-white/35">·</span>
                  <span className="text-[#ffb4a2]">
                    {opponentHudLabel}: {formatRoundsCount(hud.bossRounds)}
                  </span>
                </div>
              </div>
            )}

            {hud.roundPhase === 'round_end' && (
              <div
                className={`flex max-w-[560px] flex-col items-center rounded-xl border bg-[#0a0e1b]/92 px-6 py-3.5 text-center shadow-[0_14px_45px_rgba(0,0,0,0.82)] backdrop-blur-md sm:px-9 ${
                  hud.lastRoundWinner === 'player'
                    ? 'border-[#36d69d]/80'
                    : 'border-[#ff5468]/80'
                }`}
              >
                <div className="text-[10px] font-extrabold uppercase tracking-[0.26em] text-[#f4c553]">
                  FIM DO ROUND {hud.currentRound}
                </div>

                <div
                  className={`font-display mt-0.5 text-xl font-black tracking-[0.15em] sm:text-3xl ${
                    hud.lastRoundWinner === 'player'
                      ? 'text-[#7ff5c8] drop-shadow-[0_2px_12px_rgba(54,214,157,0.5)]'
                      : 'text-[#ff7a89] drop-shadow-[0_2px_12px_rgba(255,84,104,0.5)]'
                  }`}
                >
                  {hud.lastRoundWinner === 'player'
                    ? isTournamentMatch || isOnlineMatch
                      ? `VITÓRIA DE ${playerHudLabel}!`
                      : 'VITÓRIA DO JOGADOR!'
                    : isTournamentMatch || isOnlineMatch
                      ? `VITÓRIA DE ${hud.bossName}!`
                      : 'VITÓRIA DO CHEFÃO!'}
                </div>

                <div className="mt-1.5 flex items-center gap-3 text-[11px] font-extrabold tracking-wider sm:text-xs">
                  <span className="text-[#7ff5c8]">
                    {playerHudLabel}: {formatRoundsCount(hud.playerRounds)}
                  </span>
                  <span className="text-white/35">×</span>
                  <span className="text-[#ffb4a2]">
                    {opponentHudLabel}: {formatRoundsCount(hud.bossRounds)}
                  </span>
                </div>

                {hud.isTieBreaker ? (
                  <div className="mt-2 animate-pulse rounded-md border border-[#f4c553]/80 bg-gradient-to-r from-[#d95b4c]/30 via-[#f4c553]/30 to-[#d95b4c]/30 px-3.5 py-1 text-[11px] font-black uppercase tracking-wider text-[#ffe799] sm:text-xs">
                    EMPATE! TUDO SERÁ DECIDIDO NO ROUND FINAL!
                  </div>
                ) : (
                  <div className="mt-1.5 text-[11px] font-semibold text-[#e6d9c3]">
                    ROUND {hud.currentRound + 1} — PREPARE-SE!
                  </div>
                )}
              </div>
            )}

            {hud.roundPhase === 'match_end' && (
              <div
                className={`flex max-w-[580px] flex-col items-center rounded-2xl border-2 bg-[#0a0f1f]/94 px-7 py-4 text-center shadow-[0_20px_60px_rgba(0,0,0,0.9)] backdrop-blur-md sm:px-10 ${
                  hud.matchWinner === 'player'
                    ? 'border-[#f4c553] shadow-[0_0_45px_rgba(244,197,83,0.35)]'
                    : 'border-[#ff5468] shadow-[0_0_45px_rgba(255,84,104,0.35)]'
                }`}
              >
                <div className="mb-1 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 animate-pulse text-[#f4c553]" />
                  <Trophy
                    className={`h-6 w-6 animate-bounce ${
                      hud.matchWinner === 'player' ? 'text-[#ffe588]' : 'text-[#ff7a89]'
                    }`}
                  />
                  <Sparkles className="h-4 w-4 animate-pulse text-[#f4c553]" />
                </div>

                <div className="font-display text-2xl font-black tracking-[0.18em] text-[#ffe79e] drop-shadow-[0_2px_16px_rgba(244,197,83,0.65)] sm:text-4xl">
                  VITÓRIA FINAL!
                </div>

                <div
                  className={`mt-1 font-display text-sm font-extrabold tracking-[0.16em] sm:text-lg ${
                    hud.matchWinner === 'player' ? 'text-[#7ff5c8]' : 'text-[#ff8f9b]'
                  }`}
                >
                  {hud.matchWinner === 'player'
                    ? `VENCEDOR: ${playerHudLabel}`
                    : `VENCEDOR: ${opponentHudLabel}`}
                </div>

                <div className="mt-2 rounded-md border border-white/15 bg-white/5 px-3.5 py-1 font-mono-num text-[11px] font-bold tracking-wider text-[#f4e7ce] sm:text-xs">
                  PLACAR FINAL: {playerHudLabel} {hud.playerRounds} × {hud.bossRounds}{' '}
                  {opponentHudLabel}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== PAUSE OVERLAY ==================== */}
        {hud.screen === 'play' && hud.paused && (
          <div
            className="absolute inset-0 z-30 flex items-center justify-center bg-[#070b14]/75 backdrop-blur-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-[90%] max-w-sm rounded-xl border border-[#f4c553]/55 bg-[#101728]/95 p-6 text-center shadow-2xl">
              <div className="amazon-border-pattern mb-4 h-1 w-full rounded-full" />
              <h2 className="font-display text-2xl font-black tracking-[0.16em] text-[#ffe599]">
                {isOnlineMatch && onlineState.room?.reconnectDeadlineAt
                  ? 'AGUARDANDO RECONEXÃO'
                  : 'JOGO PAUSADO'}
              </h2>
              <p className="mt-1 text-xs text-[#d6c9b8]">
                {isOnlineMatch
                  ? onlineState.matchSnapshot?.pauseReason ||
                    `Sala ${onlineState.room?.roomCode ?? ''} — ${hud.playerFighterName} × ${hud.bossName}`
                  : isTournamentMatch
                    ? `${hud.tournamentStageLabel} — ${hudPlayerFighter.shortName} × ${hud.bossName} · Round ${hud.currentRound}`
                    : `Fase ${hud.stage} — Chefão ${hud.bossName} · Round ${hud.currentRound}`}
              </p>
              {isOnlineMatch && onlineState.room?.reconnectDeadlineAt && (
                <p className="mt-2 rounded-lg border border-[#f4c553]/45 bg-[#241b09] px-3 py-1.5 font-mono-num text-xs font-black text-[#ffe599]">
                  Tempo restante para reconectar: {reconnectCountdownSec}s
                </p>
              )}
              <p className="mt-1 font-mono-num text-[11px] font-bold text-[#9ffae0]">
                Placar: {playerHudLabel} {hud.playerRounds} × {hud.bossRounds} {hud.bossName}
              </p>
              <p className="mt-1 flex items-center justify-center gap-1 text-[11px] font-semibold text-[#f4c553]">
                {isTournamentMatch || isOnlineMatch ? (
                  <Lock className="h-3 w-3 shrink-0" />
                ) : (
                  <MapPin className="h-3 w-3 shrink-0" />
                )}
                <span>{hud.selectedArenaName}</span>
              </p>

              <div className="mt-4 flex flex-col gap-2">
                {!(isOnlineMatch && onlineState.room?.reconnectDeadlineAt) && (
                  <button
                    type="button"
                    onClick={handleTogglePause}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#d96c5a] via-[#e8983e] to-[#f4c553] px-5 py-2.5 text-sm font-extrabold uppercase tracking-wider text-[#140e1a] shadow-lg transition hover:brightness-110"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Continuar Batalha
                  </button>
                )}

                {isOnlineMatch ? (
                  <button
                    type="button"
                    onClick={handleExitOnlineMatch}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#ff7684]/45 bg-[#28121b] px-5 py-2 text-xs font-bold uppercase tracking-wider text-[#ffb4be] transition hover:border-[#ff7684]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    SAIR DA PARTIDA
                  </button>
                ) : !isTournamentMatch ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleOpenArenaSelect('play')}
                      className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#36d69d]/45 bg-[#0f2924]/70 px-5 py-2 text-xs font-bold uppercase tracking-wider text-[#9ffae0] transition hover:border-[#36d69d] hover:bg-[#143730]"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      Trocar Cenário
                    </button>
                    <button
                      type="button"
                      onClick={handleRestartAll}
                      className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/5 px-5 py-2 text-xs font-bold uppercase tracking-wider text-[#f3e6cf] transition hover:border-[#f4c553]/60 hover:bg-white/10"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reiniciar da Fase 1
                    </button>
                    <button
                      type="button"
                      onClick={handleBackToMainMenu}
                      className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.03] px-5 py-2 text-xs font-bold uppercase tracking-wider text-[#cfc3ae] transition hover:border-[#f4c553]/50 hover:text-white"
                    >
                      <Home className="h-3.5 w-3.5" />
                      Menu Principal
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={handleExitTournamentMatchToBracket}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/5 px-5 py-2 text-xs font-bold uppercase tracking-wider text-[#f3e6cf] transition hover:border-[#f4c553]/60 hover:bg-white/10"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Voltar à Chave do Campeonato
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== ONLINE MATCH OVER / REMATCH OVERLAY ==================== */}
        {isOnlineMatch &&
          hud.screen === 'play' &&
          onlineState.room?.phase === 'match_over' &&
          hud.roundBannerProgress <= 0.12 && (
            <div
              className="absolute inset-0 z-30 flex items-center justify-center bg-[#070b14]/80 p-3 backdrop-blur-sm"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-full max-w-[500px] rounded-2xl border border-[#f4c553]/65 bg-[#0e1528]/96 px-6 py-5 text-center shadow-2xl">
                <div className="amazon-border-pattern mb-3 h-1 w-full rounded-full" />
                <div
                  className={`text-[10px] font-extrabold uppercase tracking-[0.24em] ${
                    hud.matchWinner === 'player' ? 'text-[#36d69d]' : 'text-[#ff7684]'
                  }`}
                >
                  FIM DO DUELO ONLINE · SALA {onlineState.room.roomCode}
                </div>
                <h2 className="font-display mt-1 text-2xl font-black tracking-[0.14em] text-[#ffe7a3]">
                  {hud.matchWinner === 'player'
                    ? `VITÓRIA DE ${playerHudLabel}!`
                    : `VITÓRIA DE ${opponentHudLabel}!`}
                </h2>
                <p className="mt-1 font-mono-num text-xs font-bold text-[#d8ccb8]">
                  Placar Final: {playerHudLabel} {hud.playerRounds} × {hud.bossRounds}{' '}
                  {opponentHudLabel}
                </p>
                {onlineState.room.pauseReason && (
                  <p className="mt-1 text-xs font-semibold text-[#ffe399]">
                    {onlineState.room.pauseReason}
                  </p>
                )}
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onlineClientRef.current?.requestRematch()}
                    className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#d95b4c] via-[#eb9b38] to-[#f4c553] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-[#140e1a] shadow-lg transition hover:brightness-110"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Revanche na Sala
                  </button>
                  <button
                    type="button"
                    onClick={handleExitOnlineMatch}
                    className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/5 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#f0e3cc] transition hover:border-[#ff7684]/60 hover:text-white"
                  >
                    <LogOut className="h-4 w-4" />
                    SAIR DA PARTIDA
                  </button>
                </div>
              </div>
            </div>
          )}

        {/* ==================== TITLE SCREEN ==================== */}
        {hud.screen === 'title' && overlayView === 'none' && (
          <div
            className="absolute inset-0 z-30 flex items-center justify-center bg-gradient-to-b from-[#070b14]/65 via-[#090e1a]/55 to-[#070b14]/82 p-2.5 backdrop-blur-[2px] sm:p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative flex max-h-full w-full max-w-[760px] flex-col items-center overflow-y-auto rounded-2xl border border-[#f4c553]/60 bg-[#0d1324]/90 px-4 py-3.5 text-center shadow-[0_20px_60px_rgba(0,0,0,0.85)] backdrop-blur-md sm:px-7 sm:py-5">
              <div className="amazon-border-pattern mb-2 h-1 w-full shrink-0 rounded-full" />

              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#36d69d]">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" />
                  {hud.selectedArenaName}
                </span>
                <span className="text-white/30">·</span>
                <span className="text-[#ffe7a3]">11 LUTADORES JOGÁVEIS</span>
              </div>

              <h1 className="font-display mt-1 text-2xl font-black tracking-[0.14em] text-[#ffe7a3] drop-shadow-[0_2px_12px_rgba(244,197,83,0.35)] sm:text-4xl">
                CHEFÕES DO AMAZONAS
              </h1>

              <p className="mt-0.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#f09b7e] sm:text-xs">
                CAMPANHA DOS 4 CHEFÕES · MODO CAMPEONATO · MELHOR DE 3 ROUNDS
              </p>

              {/* Active Fighter Preview + Boss Roster Strip */}
              <div className="mt-2.5 flex w-full flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setOverlayView('fighter_select_campaign')}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#36d69d]/50 bg-[#0d2220]/90 px-2.5 py-1 text-left transition hover:border-[#36d69d] hover:bg-[#13322e]"
                >
                  <FighterPortrait fighterId={activePlayerFighter.id} className="h-7 w-6 shrink-0" />
                  <div>
                    <div className="text-[8px] font-extrabold uppercase tracking-widest text-[#7ff5c8]">
                      LUTADOR ATIVO
                    </div>
                    <div className="font-display text-[10px] font-extrabold tracking-wider text-[#ffe9ad]">
                      {activePlayerFighter.shortName}
                    </div>
                  </div>
                </button>

                <div className="hidden h-7 w-[1px] bg-white/15 sm:block" />

                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {[1, 2, 3, 4].map((st) => {
                    const cfg = BOSS_CONFIGS[st];
                    const active = hud.stage === st;
                    return (
                      <div
                        key={st}
                        className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-extrabold tracking-wider ${
                          active
                            ? 'border-[#f4c553] bg-[#f4c553]/18 text-[#ffe9ad]'
                            : 'border-white/15 bg-white/5 text-[#d7cbb8]'
                        }`}
                      >
                        <span className="font-mono-num text-[#36d69d]">{st}.</span>
                        <span className="font-display">{cfg.name}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Regional Amazonian Sprites Showcase */}
              <div className="mt-2.5 hidden flex-wrap items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#080d18]/75 px-3 py-1.5 sm:flex">
                {regionalPreviews.map((item) => (
                  <div key={item.kind} className="flex items-center gap-1">
                    <img
                      src={item.src}
                      alt={item.label}
                      className="h-5 w-5 object-contain"
                    />
                    <span className="text-[10px] font-semibold text-[#e6d9c3]">{item.label}</span>
                  </div>
                ))}
              </div>

              {/* Controls Summary */}
              <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[10px] font-medium text-[#d8ccb8] sm:text-xs">
                <span>
                  <span className="font-bold text-[#ffe399]">A / D</span> Mover
                </span>
                <span className="text-white/30">·</span>
                <span>
                  <span className="font-bold text-[#ffe399]">ESPAÇO</span> Pular
                </span>
                <span className="text-white/30">·</span>
                <span>
                  <span className="font-bold text-[#ffe399]">J / Z</span> Soco
                </span>
                <span className="text-white/30">·</span>
                <span>
                  <span className="font-bold text-[#ffe399]">X / U</span> Chute
                </span>
                <span className="text-white/30">·</span>
                <span>
                  <span className="font-bold text-[#ffe399]">S / ↓</span> Guarda
                </span>
                <span className="text-white/30">·</span>
                <span>
                  <span className="font-bold text-[#ffe399]">L / Q</span> Especial
                </span>
                <span className="text-white/30">·</span>
                <span>
                  <span className="font-bold text-[#ffe399]">K / E</span> Suco
                </span>
                <span className="text-white/30">·</span>
                <span>
                  <span className="font-bold text-[#ffe399]">SHIFT</span> Esquiva
                </span>
              </div>

              {/* Primary Mode CTAs: Campanha, Campeonato & Multiplayer Online */}
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleStartOrContinue}
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-gradient-to-r from-[#d95b4c] via-[#eb9b38] to-[#f4c553] px-5 py-2 text-xs font-black uppercase tracking-[0.14em] text-[#140e1a] shadow-[0_8px_28px_rgba(244,197,83,0.4)] transition hover:scale-[1.02] hover:brightness-110 active:scale-[0.98] sm:px-5 sm:py-2.5"
                >
                  <Play className="h-4 w-4 shrink-0 fill-current" />
                  Modo Campanha
                </button>

                <button
                  type="button"
                  onClick={handleOpenTournamentMode}
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border-2 border-[#36d69d] bg-gradient-to-r from-[#0e342b] to-[#134639] px-5 py-2 text-xs font-black uppercase tracking-[0.14em] text-[#a7ffdf] shadow-[0_8px_24px_rgba(54,214,157,0.28)] transition hover:scale-[1.02] hover:brightness-110 active:scale-[0.98] sm:px-5 sm:py-2.5"
                >
                  <Trophy className="h-4 w-4 shrink-0 text-[#f4c553]" />
                  MODO CAMPEONATO
                </button>

                <button
                  type="button"
                  onClick={handleOpenOnlineMode}
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border-2 border-[#48b8ff] bg-gradient-to-r from-[#0f2640] to-[#13365a] px-5 py-2 text-xs font-black uppercase tracking-[0.14em] text-[#b4e7ff] shadow-[0_8px_24px_rgba(72,184,255,0.28)] transition hover:scale-[1.02] hover:brightness-110 active:scale-[0.98] sm:px-5 sm:py-2.5"
                >
                  <Globe className="h-4 w-4 shrink-0 text-[#68d2ff]" />
                  MULTIPLAYER ONLINE
                </button>
              </div>

              {/* Secondary Utility Row: Fighter Select, Ranking, History, High Score */}
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setOverlayView('fighter_select_campaign')}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#f3e6cf] transition hover:border-[#f4c553]/60 hover:bg-white/10"
                >
                  <Users className="h-3.5 w-3.5 text-[#36d69d]" />
                  Escolha seu Lutador
                </button>

                <button
                  type="button"
                  onClick={() => setShowRankingModal(true)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#ffe7a3] transition hover:border-[#f4c553]/60 hover:bg-white/10"
                >
                  <Medal className="h-3.5 w-3.5 text-[#f4c553]" />
                  Ranking
                </button>

                <button
                  type="button"
                  onClick={() => setShowHistoryModal(true)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9ffae0] transition hover:border-[#36d69d]/60 hover:bg-white/10"
                >
                  <History className="h-3.5 w-3.5 text-[#36d69d]" />
                  Histórico
                </button>

                {fullscreenSupported && !isStandalone && (
                  <button
                    type="button"
                    onClick={() => void toggleFullscreen()}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider transition ${
                      isNativeFullscreen
                        ? 'border-[#36d69d] bg-[#0f2b23] text-[#8ef5cf]'
                        : 'border-[#f4c553]/45 bg-[#191f33] text-[#ffe7a3] hover:border-[#f4c553] hover:bg-[#232b45]'
                    }`}
                  >
                    {isNativeFullscreen ? (
                      <Minimize2 className="h-3.5 w-3.5 text-[#36d69d]" />
                    ) : (
                      <Maximize2 className="h-3.5 w-3.5 text-[#f4c553]" />
                    )}
                    {isNativeFullscreen ? 'Sair Tela Cheia' : 'Tela Cheia'}
                  </button>
                )}

                <PWAInstallButton />

                {hud.highScore > 0 && (
                  <div className="inline-flex items-center gap-1.5 px-2 text-[10px] font-bold uppercase tracking-widest text-[#f4c553]/90">
                    <Trophy className="h-3 w-3" />
                    <span className="font-mono-num">
                      RECORDE: {hud.highScore.toLocaleString('pt-BR')} PTS
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== CAMPAIGN ARENA SELECTION SCREEN ==================== */}
        {hud.screen === 'arena_select' && overlayView === 'none' && (
          <div
            className="absolute inset-0 z-30 flex items-center justify-center bg-[#060a14]/76 p-2 backdrop-blur-[3px] sm:p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex max-h-full w-full max-w-[1040px] flex-col overflow-y-auto rounded-2xl border border-[#f4c553]/65 bg-[#0b1121]/92 px-3 py-2.5 shadow-[0_24px_70px_rgba(0,0,0,0.9)] backdrop-blur-md sm:px-6 sm:py-4">
              <div className="amazon-border-pattern mb-2 h-1 w-full shrink-0 rounded-full" />

              {/* Header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-left">
                  <div className="flex items-center gap-1.5 text-[9px] font-extrabold uppercase tracking-[0.24em] text-[#36d69d] sm:text-[10px]">
                    <MapPin className="h-3 w-3" />
                    <span>ARENAS DA AMAZÔNIA · 4 CENÁRIOS INDEPENDENTES</span>
                  </div>
                  <h2 className="font-display text-base font-black tracking-[0.12em] text-[#ffe7a3] drop-shadow-[0_2px_10px_rgba(244,197,83,0.35)] sm:text-2xl">
                    ESCOLHA O CENÁRIO DA BATALHA
                  </h2>
                </div>
                <div className="hidden rounded-lg border border-[#f4c553]/35 bg-[#121a30]/90 px-3 py-1 text-right sm:block">
                  <div className="text-[9px] font-bold uppercase tracking-widest text-[#8ef5cf]">
                    MELHOR DE 3 ROUNDS · {activePlayerFighter.shortName}
                  </div>
                  <div className="font-display text-xs font-extrabold tracking-wider text-[#ffe7a3]">
                    SELECIONADO: {hud.selectedArenaName}
                  </div>
                </div>
              </div>

              {/* 4 Independent Arena Cards */}
              <div className="mt-2.5 grid grid-cols-2 gap-2 sm:mt-3 sm:grid-cols-4 sm:gap-3">
                {ARENA_LIST.map((arena, idx) => {
                  const isSelected = hud.selectedArenaId === arena.id;
                  return (
                    <div
                      key={arena.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleSelectArena(arena.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSelectArena(arena.id);
                        }
                      }}
                      className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border-2 text-left transition-all duration-200 ${
                        isSelected
                          ? 'scale-[1.01] border-[#f4c553] bg-gradient-to-b from-[#1e2944] to-[#11182c] shadow-[0_0_26px_rgba(244,197,83,0.42)] ring-2 ring-[#f4c553]/40'
                          : 'border-white/15 bg-[#101729]/90 hover:-translate-y-0.5 hover:border-[#f4c553]/60 hover:bg-[#17213a]'
                      }`}
                    >
                      {/* 16:9 Preview Image */}
                      <div className="relative aspect-video w-full overflow-hidden bg-[#070b14]">
                        <img
                          src={arena.imageSrc}
                          alt={arena.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b1121]/85 via-transparent to-black/25" />

                        <span className="absolute top-1.5 left-1.5 rounded bg-[#090e1a]/85 px-1.5 py-0.5 font-mono-num text-[9px] font-black text-[#ffe6a3] ring-1 ring-white/15">
                          {idx + 1}
                        </span>

                        {isSelected && (
                          <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 rounded bg-[#36d69d] px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#071a14] shadow">
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                            ATIVO
                          </span>
                        )}
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-2 sm:p-2.5">
                        <div>
                          <div className="font-display text-[10px] font-extrabold leading-tight tracking-wider text-[#ffe9ad] sm:text-xs">
                            {arena.name}
                          </div>
                          <div className="mt-0.5 hidden text-[10px] leading-snug text-[#c8bda9] sm:block">
                            {arena.location}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectArena(arena.id);
                          }}
                          className={`mt-2 flex w-full items-center justify-center gap-1 rounded-md px-2 py-1 text-[9px] font-black uppercase tracking-widest transition sm:py-1.5 sm:text-[10px] ${
                            isSelected
                              ? 'bg-[#f4c553] text-[#140e1a] shadow-[0_0_12px_rgba(244,197,83,0.45)]'
                              : 'border border-[#f4c553]/40 bg-white/5 text-[#f7e7c2] group-hover:border-[#f4c553] group-hover:bg-[#f4c553]/20'
                          }`}
                        >
                          {isSelected ? (
                            <>
                              <Check className="h-3 w-3 stroke-[3]" />
                              SELECIONADO
                            </>
                          ) : (
                            'SELECIONAR'
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer Actions */}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5 sm:mt-3.5 sm:pt-3">
                <button
                  type="button"
                  onClick={handleCancelArenaSelect}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/5 px-3.5 py-2 text-[10px] font-bold uppercase tracking-wider text-[#f0e3cc] transition hover:border-[#f4c553]/60 hover:bg-white/10 sm:px-4 sm:text-xs"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Voltar
                </button>

                <button
                  type="button"
                  onClick={handleConfirmArena}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#d95b4c] via-[#eb9b38] to-[#f4c553] px-4 py-2 text-[10px] font-black uppercase tracking-[0.12em] text-[#140e1a] shadow-[0_8px_28px_rgba(244,197,83,0.42)] transition hover:scale-[1.01] hover:brightness-110 active:scale-[0.99] sm:flex-initial sm:px-6 sm:py-2.5 sm:text-xs"
                >
                  <Play className="h-3.5 w-3.5 fill-current sm:h-4 sm:w-4" />
                  CONFIRMAR CENÁRIO E COMEÇAR A LUTA
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== UPGRADE SCREEN (CAMPAIGN) ==================== */}
        {hud.screen === 'upgrade' && overlayView === 'none' && (
          <div
            className="absolute inset-0 z-30 flex items-center justify-center bg-[#070b14]/80 p-3 backdrop-blur-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full max-w-[680px] rounded-2xl border border-[#f4c553]/65 bg-[#0e1528]/95 px-5 py-4 text-center shadow-2xl sm:px-7 sm:py-5">
              <div className="amazon-border-pattern mb-3 h-1 w-full rounded-full" />
              <div className="text-[10px] font-extrabold uppercase tracking-[0.26em] text-[#36d69d]">
                VITÓRIA FINAL · FASE {hud.stage} CONCLUÍDA ({hud.playerRounds} × {hud.bossRounds})
              </div>
              <h2 className="font-display mt-0.5 text-xl font-black tracking-[0.14em] text-[#ffe7a3] sm:text-3xl">
                {hud.bossName} DERROTADO!
              </h2>
              <p className="mt-1 text-xs font-semibold text-[#9ffae0]">
                Escolha uma melhoria permanente para a próxima batalha:
              </p>

              <div className="mt-4 grid grid-cols-3 gap-2.5 sm:gap-3.5">
                {UPGRADE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleChooseUpgrade(opt.id)}
                    className="group flex flex-col items-center justify-between rounded-xl border border-[#f4c553]/45 bg-gradient-to-b from-[#1a2540] to-[#11172a] p-3 text-center transition hover:-translate-y-0.5 hover:border-[#f4c553] hover:bg-[#1f2e4f] sm:p-4"
                  >
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#f4c553]/40 bg-[#f4c553]/15 text-[#ffe38f]">
                      {opt.id === 0 ? (
                        <Sparkles className="h-4 w-4" />
                      ) : opt.id === 1 ? (
                        <Zap className="h-4 w-4" />
                      ) : (
                        <Shield className="h-4 w-4" />
                      )}
                    </div>
                    <div className="mt-2 font-display text-xs font-extrabold tracking-wider text-[#ffe7a3] sm:text-sm">
                      {opt.title}
                    </div>
                    <div className="mt-1 text-[11px] font-bold text-[#f3e6cf]">{opt.desc}</div>
                    <div className="mt-2 rounded bg-[#36d69d]/20 px-2 py-0.5 font-mono-num text-[10px] font-bold text-[#8ef5cf]">
                      TECLA {opt.id + 1}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== WIN / LOSE SCREEN (CAMPAIGN) ==================== */}
        {(hud.screen === 'win' || hud.screen === 'lose') && overlayView === 'none' && (
          <div
            className="absolute inset-0 z-30 flex items-center justify-center bg-[#070b14]/78 p-3 backdrop-blur-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full max-w-[540px] rounded-2xl border border-[#f4c553]/60 bg-[#0e1528]/95 px-6 py-5 text-center shadow-2xl">
              <div className="amazon-border-pattern mb-3 h-1 w-full rounded-full" />
              <div
                className={`text-[10px] font-extrabold uppercase tracking-[0.26em] ${
                  hud.screen === 'win' ? 'text-[#36d69d]' : 'text-[#ff7684]'
                }`}
              >
                {hud.screen === 'win'
                  ? `VITÓRIA FINAL · JOGADOR ${hud.playerRounds} × ${hud.bossRounds} ${hud.bossName}`
                  : `VITÓRIA FINAL DE ${hud.bossName} · ${hud.bossRounds} × ${hud.playerRounds}`}
              </div>

              <h2 className="font-display mt-1 text-xl font-black tracking-[0.14em] text-[#ffe7a3] sm:text-3xl">
                {hud.screen === 'win'
                  ? `${hud.bossName} FOI DERROTADO!`
                  : `DERROTADO POR ${hud.bossName}`}
              </h2>

              <p className="mt-1.5 text-xs font-medium text-[#e5d8c2] sm:text-sm">
                {hud.screen === 'win'
                  ? stageCfg.nextBossName
                    ? `Próxima batalha: ${stageCfg.nextBossName} (Melhor de 3 Rounds)!`
                    : 'Parabéns! Você venceu Júnior, Noah, Rhallison e Caveira Man na Amazônia!'
                  : 'Não desista! Suas melhorias continuam ativas nesta fase para uma nova disputa de 3 rounds.'}
              </p>

              <div className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-[#f4c553]/30 bg-[#080d18]/75 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#f4c553]">
                <MapPin className="h-3 w-3" />
                <span>Cenário atual: {hud.selectedArenaName}</span>
              </div>

              {/* Score Summary Strip */}
              <div className="mt-3 flex items-center justify-center gap-6 rounded-lg border border-white/10 bg-[#080d18]/75 py-2.5">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-widest text-white/55">
                    PONTUAÇÃO
                  </div>
                  <div className="font-mono-num text-lg font-black text-[#ffe492]">
                    {hud.score.toLocaleString('pt-BR')}
                  </div>
                </div>
                <div className="h-8 w-[1px] bg-white/15" />
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-widest text-white/55">
                    RECORDE
                  </div>
                  <div className="font-mono-num text-lg font-black text-[#7ff5c8]">
                    {hud.highScore.toLocaleString('pt-BR')}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleStartOrContinue}
                  className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#d95b4c] via-[#eb9b38] to-[#f4c553] px-6 py-2.5 text-xs font-black uppercase tracking-[0.15em] text-[#140e1a] shadow-lg transition hover:brightness-110 sm:text-sm"
                >
                  <Play className="h-4 w-4 fill-current" />
                  {hud.screen === 'win'
                    ? stageCfg.nextBossName
                      ? `Enfrentar ${stageCfg.nextBossName}`
                      : 'Jogar Novamente'
                    : 'Tentar Novamente'}
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenArenaSelect(hud.screen === 'win' ? 'win' : 'lose')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#36d69d]/50 bg-[#0e2620]/80 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#9ffae0] transition hover:border-[#36d69d] hover:bg-[#14372f]"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Trocar Cenário
                </button>
                <button
                  type="button"
                  onClick={handleBackToMainMenu}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/5 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#f0e3cc] transition hover:border-[#f4c553]/60 hover:bg-white/10"
                >
                  <Home className="h-3.5 w-3.5" />
                  Menu
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== MOBILE / ON-SCREEN TOUCH CONTROLS ==================== */}
        {showTouchPads && hud.screen === 'play' && !hud.paused && overlayView === 'none' && (
          <>
            {/* Left Movement + Guard Pad */}
            <div
              className="absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-[max(0.75rem,env(safe-area-inset-left))] z-20 flex items-end gap-2"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                aria-label="Mover para esquerda"
                {...bindTouchControl('l')}
                className="flex h-13 w-13 items-center justify-center rounded-full border-2 border-[#f4c553]/60 bg-[#0c1324]/75 text-lg font-bold text-[#fff3d3] backdrop-blur-sm active:scale-95 active:bg-[#f4c553]/35"
              >
                ◀
              </button>
              <button
                type="button"
                aria-label="Mover para direita"
                {...bindTouchControl('r')}
                className="flex h-13 w-13 items-center justify-center rounded-full border-2 border-[#f4c553]/60 bg-[#0c1324]/75 text-lg font-bold text-[#fff3d3] backdrop-blur-sm active:scale-95 active:bg-[#f4c553]/35"
              >
                ▶
              </button>
              <button
                type="button"
                aria-label="Guarda e agachar"
                {...bindTouchControl('guard')}
                className={`flex h-12 w-12 items-center justify-center rounded-full border-2 text-base backdrop-blur-sm active:scale-95 ${
                  hud.isGuarding
                    ? 'border-[#56c8ff] bg-[#0e324a]/88 text-[#b0ecff]'
                    : 'border-[#56c8ff]/65 bg-[#0a1d2d]/75 text-[#8fe0ff]'
                }`}
              >
                🛡️
              </button>
            </div>

            {/* Right Action Pad (2 compact thumb-friendly rows: Soco, Chute, Especial, Pular, Suco, Esquiva) */}
            <div
              className="absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-[max(0.75rem,env(safe-area-inset-right))] z-20 flex flex-col items-end gap-1.5"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Top Utility / Special Row */}
              <div className="flex items-center gap-1.5">
                {!isStage4Campaign && (
                  <button
                    type="button"
                    aria-label="Pegar ou arremessar máquina de suco"
                    {...bindTouchControl('a')}
                    className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#36d69d]/70 bg-[#0b2320]/75 text-base backdrop-blur-sm active:scale-95 active:bg-[#36d69d]/40"
                  >
                    🥤
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Golpe especial"
                  {...bindTouchControl('special')}
                  className={`flex h-11 w-11 items-center justify-center rounded-full border-2 text-base backdrop-blur-sm active:scale-95 ${
                    hud.specialReady
                      ? 'border-[#f4c553] bg-[#2e1c0a]/85 text-[#ffe38a]'
                      : 'border-white/25 bg-[#0c1324]/55 text-white/40'
                  }`}
                >
                  🔥
                </button>
                {dashActiveInHud && (
                  <button
                    type="button"
                    aria-label="Esquiva ou rolamento"
                    {...bindTouchControl('dash')}
                    className={`flex h-11 w-11 items-center justify-center rounded-full border-2 text-base backdrop-blur-sm active:scale-95 ${
                      hud.dashReady
                        ? 'border-[#48b8ff] bg-[#0e2438]/80 text-[#8fe8ff]'
                        : 'border-white/25 bg-[#0c1324]/55 text-white/40'
                    }`}
                  >
                    ⚡
                  </button>
                )}
              </div>

              {/* Primary Combat Row: Soco, Chute, Pular */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Soco e combo de socos"
                  {...bindTouchControl('s')}
                  className="flex h-13 w-13 items-center justify-center rounded-full border-2 border-[#f06e5b]/80 bg-[#26111b]/80 text-lg backdrop-blur-sm active:scale-95 active:bg-[#f06e5b]/45"
                >
                  {isStage4Campaign ? '⚔️' : '👊'}
                </button>
                <button
                  type="button"
                  aria-label="Chute e combo de chutes"
                  {...bindTouchControl('kick')}
                  className="flex h-13 w-13 items-center justify-center rounded-full border-2 border-[#ff9b42]/80 bg-[#29190d]/80 text-lg backdrop-blur-sm active:scale-95 active:bg-[#ff9b42]/45"
                >
                  🦵
                </button>
                <button
                  type="button"
                  aria-label="Pular"
                  {...bindTouchControl('j')}
                  className="flex h-13 w-13 items-center justify-center rounded-full border-2 border-[#f4c553]/75 bg-[#1a1826]/80 text-lg font-bold text-[#ffe599] backdrop-blur-sm active:scale-95 active:bg-[#f4c553]/40"
                >
                  ⤒
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* ==================== FULL-VIEWPORT OVERLAY SCREENS ==================== */}
      {(overlayView === 'fighter_select_campaign' ||
        overlayView === 'fighter_select_tournament') && (
        <FighterSelectScreen
          selectedFighterId={selectedFighterId}
          mode={overlayView === 'fighter_select_tournament' ? 'tournament' : 'campaign'}
          onSelectFighter={handleSelectFighter}
          onConfirm={(id) => {
            handleSelectFighter(id);
            if (overlayView === 'fighter_select_tournament') {
              setOverlayView('tournament_bracket');
            } else {
              setOverlayView('none');
            }
          }}
          onBack={() => {
            if (overlayView === 'fighter_select_tournament' && tournament) {
              setOverlayView('tournament_bracket');
            } else {
              setOverlayView('none');
            }
          }}
        />
      )}

      {overlayView === 'tournament_bracket' && (
        <TournamentBracketScreen
          playerFighterId={selectedFighterId}
          tournament={tournament}
          onStartTournament={handleCreateTournament}
          onLaunchPlayerMatch={handleLaunchPlayerMatch}
          onSimulateAiMatch={handleSimulateSingleAi}
          onSimulateStageAiMatches={handleSimulateStageAi}
          onSimulateRemainingTournament={handleSimulateRemainingTournament}
          onOpenChampionScreen={() => setOverlayView('tournament_champion')}
          onChangePlayerFighter={() => setOverlayView('fighter_select_tournament')}
          onResetTournament={() => setTournament(null)}
          onOpenRanking={() => setShowRankingModal(true)}
          onOpenHistory={() => setShowHistoryModal(true)}
          onBackToMenu={handleBackToMainMenu}
        />
      )}

      {overlayView === 'tournament_arena' &&
        pendingPlayerMatch &&
        tournament &&
        pendingPlayerMatch.fighterAId &&
        pendingPlayerMatch.fighterBId && (
          <TournamentArenaModal
            stageLabel={pendingPlayerMatch.stageLabel}
            playerFighterId={tournament.playerFighterId}
            opponentFighterId={
              pendingPlayerMatch.fighterAId === tournament.playerFighterId
                ? pendingPlayerMatch.fighterBId
                : pendingPlayerMatch.fighterAId
            }
            onConfirmArena={handleConfirmTournamentArena}
            onCancel={() => {
              setPendingPlayerMatch(null);
              setOverlayView('tournament_bracket');
            }}
          />
        )}

      {overlayView === 'tournament_champion' && tournament && (
        <ChampionScreen
          tournament={tournament}
          onPlayAgainSameRoster={() => {
            const recreated = createTournament(
              tournament.playerFighterId,
              tournament.participantIds
            );
            setTournament(recreated);
            setOverlayView('tournament_bracket');
          }}
          onNewTournament={() => {
            setTournament(null);
            setOverlayView('fighter_select_tournament');
          }}
          onBackToMenu={handleBackToMainMenu}
        />
      )}

      {overlayView === 'online_lobby' && (!onlineState.room || onlineState.room.phase === 'waiting') && (
        <OnlineLobbyScreen
          onlineState={onlineState}
          initialInviteCode={initialInviteCode}
          onRefreshStatus={() => void onlineClientRef.current?.checkServerStatus()}
          onCreateRoom={(name) => onlineClientRef.current!.createRoom(name)}
          onJoinRoom={(code, name) => onlineClientRef.current!.joinRoom(code, name)}
          onLeaveRoom={() => onlineClientRef.current?.leaveRoom()}
          onBackToMenu={() => {
            onlineClientRef.current?.leaveRoom();
            setOverlayView('none');
          }}
        />
      )}

      {overlayView === 'online_lobby' && onlineState.room?.phase === 'selecting' && (
        <OnlineFighterSelectScreen
          onlineState={onlineState}
          onSelectFighter={(fid) => onlineClientRef.current?.selectFighter(fid)}
          onSetReady={(ready) => onlineClientRef.current?.setReady(ready)}
          onSelectArena={(aid) => onlineClientRef.current?.selectArena(aid)}
          onLeaveRoom={() => {
            onlineClientRef.current?.leaveRoom();
            setOverlayView('online_lobby');
          }}
        />
      )}

      {showRankingModal && (
        <RankingModal entries={ranking} onClose={() => setShowRankingModal(false)} />
      )}

      {showHistoryModal && (
        <HistoryModal records={history} onClose={() => setShowHistoryModal(false)} />
      )}

      {/* Portrait Mobile Orientation Notice (preserved from original) */}
      <div className="mobile-portrait-notice fixed inset-0 z-50 hidden flex-col items-center justify-center gap-3 bg-[#090e17]/96 p-6 text-center">
        <div className="text-4xl">📱</div>
        <h2 className="font-display text-lg font-bold tracking-wider text-[#ffe599]">
          Gire o celular para o modo horizontal
        </h2>
        <p className="max-w-xs text-xs text-[#d6c9b8]">
          A arena do Teatro Amazonas foi projetada em formato widescreen para a melhor experiência de combate.
        </p>
      </div>
    </div>
  );
}
