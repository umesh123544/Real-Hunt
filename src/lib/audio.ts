import { TreasureKind } from '../types/game';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private musicTimer: number | null = null;
  private musicGain: GainNode | null = null;
  private sfxEnabled = true;
  private musicEnabled = false;
  private musicStep = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && this.musicEnabled) {
      this.startMusicLoop();
    }
  }

  public setPreferences(sfxEnabled: boolean, musicEnabled: boolean): void {
    this.sfxEnabled = sfxEnabled;
    this.musicEnabled = musicEnabled;
    if (musicEnabled) {
      this.startMusicLoop();
    } else {
      this.stopMusicLoop();
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
    slideTo?: number
  ): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playTap(): void {
    this.playTone(520, 0.055, 'triangle', 0.05, 0, 680);
  }

  public playCollect(kind: TreasureKind, combo = 1): void {
    const pitchBoost = Math.min(1 + (combo - 1) * 0.06, 1.45);
    switch (kind) {
      case TreasureKind.Coin:
        this.playTone(880 * pitchBoost, 0.14, 'triangle', 0.12, 0, 990 * pitchBoost);
        this.playTone(1318.5 * pitchBoost, 0.24, 'sine', 0.1, 0.06);
        break;
      case TreasureKind.Key:
        this.playTone(659.25 * pitchBoost, 0.16, 'sine', 0.11, 0);
        this.playTone(987.77 * pitchBoost, 0.22, 'triangle', 0.1, 0.06);
        this.playTone(1318.5 * pitchBoost, 0.3, 'sine', 0.08, 0.13);
        break;
      case TreasureKind.Diamond:
        this.playTone(1046.5 * pitchBoost, 0.25, 'sine', 0.11, 0);
        this.playTone(1318.5 * pitchBoost, 0.28, 'sine', 0.09, 0.05);
        this.playTone(1567.98 * pitchBoost, 0.34, 'triangle', 0.09, 0.1);
        this.playTone(2093 * pitchBoost, 0.42, 'sine', 0.07, 0.16);
        break;
      case TreasureKind.Chest:
        this.playTone(392, 0.28, 'sawtooth', 0.06, 0);
        this.playTone(523.25, 0.32, 'triangle', 0.1, 0.07);
        this.playTone(659.25, 0.38, 'triangle', 0.11, 0.14);
        this.playTone(783.99, 0.48, 'sine', 0.12, 0.21);
        this.playTone(1046.5, 0.6, 'sine', 0.1, 0.3);
        break;
    }
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, i === notes.length - 1 ? 0.55 : 0.18, 'triangle', 0.1, i * 0.1);
    });
  }

  public playRoundEnd(): void {
    this.playTone(440, 0.22, 'triangle', 0.09, 0);
    this.playTone(392, 0.25, 'triangle', 0.09, 0.14);
    this.playTone(329.63, 0.38, 'sine', 0.08, 0.28);
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.032, ctx.currentTime);
    gain.connect(ctx.destination);
    this.musicGain = gain;

    const progression = [
      [220, 261.63, 329.63],
      [174.61, 220, 261.63],
      [196, 246.94, 293.66],
      [164.81, 196, 246.94],
    ];

    const triggerChord = () => {
      if (!this.musicEnabled || !this.ctx || !this.musicGain) return;
      if (this.ctx.state !== 'running') return;
      const chord = progression[this.musicStep % progression.length];
      this.musicStep += 1;
      const now = this.ctx.currentTime;

      chord.forEach((freq, idx) => {
        const osc = this.ctx!.createOscillator();
        const noteGain = this.ctx!.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now);

        noteGain.gain.setValueAtTime(0.0001, now);
        noteGain.gain.linearRampToValueAtTime(0.5 / chord.length, now + 0.6);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.5);

        osc.connect(noteGain);
        noteGain.connect(this.musicGain!);
        osc.start(now);
        osc.stop(now + 2.6);
      });
    };

    triggerChord();
    this.musicTimer = window.setInterval(triggerChord, 2600);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.musicGain) {
      try {
        this.musicGain.disconnect();
      } catch {
        // already disconnected
      }
      this.musicGain = null;
    }
  }
}

export const soundEngine = new SoundEngine();
