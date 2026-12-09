import { HORSE_AUDIO_SRC, SHOUT_AUDIO } from './legacyAssets';

class GameAudioManager {
  private ac: AudioContext | null = null;
  private shoutPlayer: HTMLAudioElement | null = null;
  private horseSound: HTMLAudioElement | null = null;
  private horseLast = 0;
  public muted = false;

  public init(): void {
    try {
      if (!this.ac) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ac = new AudioCtx();
      }
      if (this.ac.state === 'suspended') {
        this.ac.resume().catch(() => {});
      }
    } catch {
      // AudioContext unavailable
    }
  }

  public unlockSpeech(): void {
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(''));
      }
    } catch {
      // ignore
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.muted) {
      try {
        this.shoutPlayer?.pause();
        this.horseSound?.pause();
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    return this.muted;
  }

  public tone(
    freq: number,
    dur: number,
    type: OscillatorType = 'square',
    vol = 0.045,
    slide = 0,
    delay = 0
  ): void {
    if (this.muted || !this.ac) return;
    try {
      const t = this.ac.currentTime + delay;
      const o = this.ac.createOscillator();
      const g = this.ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (slide) {
        o.frequency.exponentialRampToValueAtTime(Math.max(25, freq + slide), t + dur);
      }
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(this.ac.destination);
      o.start(t);
      o.stop(t + dur + 0.015);
    } catch {
      // ignore audio node errors
    }
  }

  public sfxShot(): void {
    this.tone(670, 0.055, 'square', 0.026, -390);
    this.tone(140, 0.075, 'triangle', 0.018, -95);
  }

  public sfxKick(): void {
    this.tone(95, 0.16, 'sawtooth', 0.065, -65);
    this.tone(180, 0.09, 'triangle', 0.05, -110, 0.07);
  }

  public sfxSword(hit: boolean): void {
    this.init();
    this.tone(hit ? 960 : 500, 0.12, 'sawtooth', 0.035, hit ? -750 : 350);
    this.tone(hit ? 190 : 310, 0.15, 'triangle', 0.025, -160, 0.04);
  }

  public sfxDash(): void {
    this.tone(360, 0.13, 'sawtooth', 0.035, -280);
    this.tone(720, 0.08, 'sine', 0.02, -320, 0.02);
  }

  public sfxHeal(): void {
    this.tone(660, 0.15, 'sine', 0.06, 220);
    this.tone(880, 0.18, 'triangle', 0.045, 220, 0.08);
  }

  public sfxHitBoss(crit: boolean): void {
    if (crit) {
      this.tone(180, 0.24, 'sawtooth', 0.08, -130);
      this.tone(520, 0.16, 'square', 0.05, 340, 0.02);
      this.tone(880, 0.22, 'triangle', 0.055, -200, 0.08);
    } else {
      this.tone(240, 0.045, 'triangle', 0.028, -90);
    }
  }

  public sfxSplash(): void {
    this.tone(310, 0.08, 'sine', 0.025, -180);
    this.tone(140, 0.09, 'triangle', 0.022, -80, 0.02);
  }

  public sfxBossIntro(): void {
    this.tone(196, 0.22, 'triangle', 0.045, 0, 0);
    this.tone(247, 0.22, 'triangle', 0.045, 0, 0.12);
    this.tone(294, 0.36, 'sawtooth', 0.032, 40, 0.24);
  }

  public sfxBossDefeat(): void {
    this.tone(330, 0.16, 'triangle', 0.05, 0, 0);
    this.tone(440, 0.16, 'triangle', 0.05, 0, 0.14);
    this.tone(554, 0.2, 'triangle', 0.055, 0, 0.28);
    this.tone(659, 0.42, 'sine', 0.06, 20, 0.44);
  }

  public sfxRoundStart(): void {
    this.tone(262, 0.14, 'triangle', 0.045, 0, 0);
    this.tone(330, 0.14, 'triangle', 0.045, 0, 0.1);
    this.tone(392, 0.24, 'sine', 0.05, 15, 0.2);
  }

  public sfxFightStart(): void {
    this.tone(523, 0.12, 'square', 0.036, 120, 0);
    this.tone(784, 0.22, 'triangle', 0.045, 0, 0.07);
  }

  public sfxRoundWin(): void {
    this.tone(392, 0.12, 'triangle', 0.05, 0, 0);
    this.tone(523, 0.14, 'triangle', 0.055, 0, 0.11);
    this.tone(659, 0.28, 'sine', 0.055, 15, 0.22);
  }

  public sfxRoundLose(): void {
    this.tone(240, 0.18, 'sawtooth', 0.045, -55, 0);
    this.tone(175, 0.28, 'triangle', 0.05, -45, 0.16);
  }

  public sfxMatchLose(): void {
    this.tone(247, 0.18, 'sawtooth', 0.05, -20, 0);
    this.tone(220, 0.18, 'sawtooth', 0.05, -20, 0.16);
    this.tone(185, 0.22, 'triangle', 0.055, -25, 0.32);
    this.tone(147, 0.45, 'sawtooth', 0.05, -40, 0.5);
  }

  public sfxChampionFanfare(): void {
    this.init();
    this.tone(392, 0.14, 'triangle', 0.055, 0, 0);
    this.tone(523.25, 0.14, 'triangle', 0.055, 0, 0.12);
    this.tone(659.25, 0.16, 'triangle', 0.06, 0, 0.24);
    this.tone(783.99, 0.22, 'sine', 0.065, 10, 0.38);
    this.tone(1046.5, 0.55, 'triangle', 0.06, 15, 0.56);
  }

  public shout(): void {
    if (this.muted) return;
    try {
      if (SHOUT_AUDIO) {
        if (!this.shoutPlayer) {
          this.shoutPlayer = new Audio(SHOUT_AUDIO);
        }
        this.shoutPlayer.currentTime = 0;
        this.shoutPlayer.play().catch(() => {});
        return;
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance('Olha ele, hein!');
        u.lang = 'pt-BR';
        u.pitch = 2;
        u.rate = 1.05;
        window.speechSynthesis.speak(u);
      }
    } catch {
      // ignore
    }
  }

  public sfxHorse(): void {
    if (this.muted) return;
    try {
      const now = performance.now();
      if (now - this.horseLast < 850) return;
      this.horseLast = now;
      if (!this.horseSound) {
        this.horseSound = new Audio(HORSE_AUDIO_SRC);
        this.horseSound.preload = 'auto';
        this.horseSound.volume = 0.88;
      }
      this.horseSound.pause();
      this.horseSound.currentTime = 0;
      this.horseSound.play().catch(() => {});
    } catch {
      // ignore
    }
  }

  public speakEuRu(): void {
    if (this.muted) return;
    try {
      if (!('speechSynthesis' in window)) return;
      const u = new SpeechSynthesisUtterance('Eu ru');
      u.lang = 'pt-BR';
      u.rate = 0.9;
      u.pitch = 0.85;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch {
      // ignore
    }
  }
}

export const gameAudio = new GameAudioManager();
