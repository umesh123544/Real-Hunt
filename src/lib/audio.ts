import { TreasureKind } from '../types/game';
import { PvpWeaponId } from './pvpWeapons';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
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

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * 1.4);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private playNoiseBurst(
    ctx: AudioContext,
    delay: number,
    duration: number,
    volume: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd?: number,
    q = 1.2
  ): void {
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    // Slight offset variation so consecutive rapid shots sound organic
    const startOffset = Math.random() * 0.4;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, now);
    filter.frequency.setValueAtTime(freqStart, now);
    if (freqEnd) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.006, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    src.start(now, startOffset, duration + 0.04);
    src.stop(now + duration + 0.05);
  }

  private playPunchOsc(
    ctx: AudioContext,
    delay: number,
    duration: number,
    volume: number,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number
  ): void {
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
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

  /**
   * Realistic layered procedural gunfire acoustics unique to each weapon.
   */
  public playGunshot(weaponId: PvpWeaponId): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    switch (weaponId) {
      case 'pistol': {
        // Sharp 9mm supersonic crack + tight sub thump + crisp slide clack + tail
        this.playNoiseBurst(ctx, 0, 0.065, 0.42, 'bandpass', 2100, 750, 0.9);
        this.playNoiseBurst(ctx, 0, 0.14, 0.28, 'lowpass', 1400, 260, 0.7);
        this.playPunchOsc(ctx, 0, 0.085, 0.34, 'triangle', 210, 48);
        this.playNoiseBurst(ctx, 0.045, 0.032, 0.14, 'highpass', 3600, 1800, 2.2);
        this.playNoiseBurst(ctx, 0.09, 0.18, 0.07, 'lowpass', 780, 180, 0.6);
        break;
      }
      case 'rifle': {
        // Roaring 7.62mm AK-47 bark + punchy chest thump + bolt ring + outdoor tail
        this.playNoiseBurst(ctx, 0, 0.09, 0.5, 'bandpass', 1350, 480, 0.8);
        this.playNoiseBurst(ctx, 0, 0.22, 0.34, 'lowpass', 2200, 320, 0.6);
        this.playPunchOsc(ctx, 0, 0.11, 0.42, 'sawtooth', 165, 42);
        this.playPunchOsc(ctx, 0, 0.07, 0.28, 'sine', 95, 36);
        this.playNoiseBurst(ctx, 0.055, 0.04, 0.16, 'highpass', 3200, 1500, 2.5);
        this.playNoiseBurst(ctx, 0.12, 0.28, 0.11, 'bandpass', 620, 220, 0.7);
        break;
      }
      case 'shotgun': {
        // Colossal 12-gauge blast + wide boom + authentic pump-action "chk-chk"
        this.playNoiseBurst(ctx, 0, 0.26, 0.65, 'lowpass', 2400, 180, 0.5);
        this.playNoiseBurst(ctx, 0, 0.14, 0.55, 'bandpass', 980, 280, 0.65);
        this.playPunchOsc(ctx, 0, 0.22, 0.58, 'triangle', 130, 28);
        this.playPunchOsc(ctx, 0, 0.16, 0.45, 'sine', 78, 24);
        this.playNoiseBurst(ctx, 0.18, 0.35, 0.12, 'lowpass', 580, 140, 0.5);
        // Pump rack back
        this.playNoiseBurst(ctx, 0.28, 0.055, 0.19, 'bandpass', 2400, 1400, 3.2);
        this.playPunchOsc(ctx, 0.28, 0.045, 0.14, 'square', 420, 260);
        // Pump rack forward
        this.playNoiseBurst(ctx, 0.42, 0.05, 0.21, 'bandpass', 3100, 1800, 3.5);
        this.playPunchOsc(ctx, 0.42, 0.04, 0.16, 'square', 560, 310);
        break;
      }
      case 'smg': {
        // Tight rapid MP5 9mm+P pop + crisp bolt flutter
        this.playNoiseBurst(ctx, 0, 0.05, 0.34, 'bandpass', 2500, 900, 1.15);
        this.playNoiseBurst(ctx, 0, 0.095, 0.2, 'lowpass', 1700, 340, 0.8);
        this.playPunchOsc(ctx, 0, 0.06, 0.25, 'triangle', 260, 62);
        this.playNoiseBurst(ctx, 0.035, 0.025, 0.12, 'highpass', 4200, 2400, 2.4);
        break;
      }
      case 'sniper': {
        // Thunderous .338 Lapua whip-crack + cavernous tail + heavy bolt-action rack
        this.playNoiseBurst(ctx, 0, 0.11, 0.68, 'highpass', 1100, 320, 0.6);
        this.playNoiseBurst(ctx, 0, 0.42, 0.55, 'lowpass', 1800, 120, 0.45);
        this.playPunchOsc(ctx, 0, 0.26, 0.62, 'sawtooth', 140, 24);
        this.playPunchOsc(ctx, 0, 0.22, 0.5, 'sine', 85, 22);
        // Long rolling valley echo
        this.playNoiseBurst(ctx, 0.18, 0.55, 0.18, 'bandpass', 520, 140, 0.55);
        this.playNoiseBurst(ctx, 0.36, 0.5, 0.09, 'lowpass', 420, 110, 0.5);
        // Bolt cycle up-back-forward-lock
        this.playNoiseBurst(ctx, 0.5, 0.045, 0.16, 'bandpass', 3200, 2000, 4.0);
        this.playNoiseBurst(ctx, 0.61, 0.055, 0.18, 'bandpass', 2300, 1200, 3.4);
        this.playNoiseBurst(ctx, 0.76, 0.05, 0.22, 'bandpass', 2900, 1700, 4.2);
        this.playPunchOsc(ctx, 0.76, 0.035, 0.12, 'triangle', 640, 360);
        break;
      }
    }
  }

  public playReload(weaponId: PvpWeaponId): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Mag out click
    this.playNoiseBurst(ctx, 0, 0.04, 0.14, 'bandpass', 2800, 1600, 3.0);
    this.playPunchOsc(ctx, 0, 0.035, 0.09, 'triangle', 480, 220);

    if (weaponId === 'shotgun') {
      // Shells loading sequentially
      [0.32, 0.62, 0.92, 1.22].forEach((d) => {
        this.playNoiseBurst(ctx, d, 0.045, 0.16, 'bandpass', 1900, 1100, 2.5);
        this.playPunchOsc(ctx, d, 0.03, 0.1, 'sine', 340, 180);
      });
      this.playNoiseBurst(ctx, 1.56, 0.06, 0.22, 'bandpass', 2800, 1500, 3.5);
      this.playNoiseBurst(ctx, 1.72, 0.055, 0.24, 'bandpass', 3200, 1900, 3.6);
      return;
    }

    const insertDelay = weaponId === 'pistol' ? 0.36 : weaponId === 'smg' ? 0.48 : 0.68;
    const rackDelay = weaponId === 'pistol' ? 0.78 : weaponId === 'smg' ? 0.98 : 1.32;

    // Mag in slam
    this.playNoiseBurst(ctx, insertDelay, 0.055, 0.2, 'bandpass', 1600, 900, 2.4);
    this.playPunchOsc(ctx, insertDelay, 0.045, 0.16, 'triangle', 260, 120);

    // Slide / Bolt rack
    this.playNoiseBurst(ctx, rackDelay, 0.045, 0.2, 'bandpass', 3400, 2100, 3.8);
    this.playNoiseBurst(ctx, rackDelay + 0.09, 0.045, 0.22, 'bandpass', 2600, 1400, 3.5);
  }

  public playEmptyClick(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playNoiseBurst(ctx, 0, 0.025, 0.18, 'highpass', 3800, 2000, 4.0);
    this.playPunchOsc(ctx, 0, 0.02, 0.12, 'square', 900, 420);
  }

  /**
   * Visceral flesh hit + crisp tactical hitmarker tick.
   */
  public playBloodImpact(isCrit: boolean): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Wet fleshy thump
    this.playNoiseBurst(ctx, 0, isCrit ? 0.16 : 0.11, isCrit ? 0.36 : 0.26, 'lowpass', 640, 140, 1.3);
    this.playPunchOsc(ctx, 0, isCrit ? 0.14 : 0.09, isCrit ? 0.34 : 0.24, 'sine', isCrit ? 190 : 145, 42);

    // Sharp hitmarker confirmation tick
    this.playTone(isCrit ? 1860 : 1320, isCrit ? 0.09 : 0.055, 'triangle', isCrit ? 0.16 : 0.11, 0, isCrit ? 2280 : 980);
    if (isCrit) {
      // Double metallic headshot ding
      this.playTone(2480, 0.14, 'sine', 0.13, 0.045, 2100);
    }
  }

  public playShieldDeflect(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playTone(1950, 0.12, 'sine', 0.11, 0, 3200);
    this.playNoiseBurst(ctx, 0, 0.07, 0.15, 'highpass', 4200, 2600, 3.0);
  }

  public playPlayerHitPain(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playPunchOsc(ctx, 0, 0.2, 0.42, 'sine', 120, 32);
    this.playNoiseBurst(ctx, 0, 0.14, 0.28, 'lowpass', 720, 120, 1.0);
    this.playTone(82, 0.26, 'triangle', 0.18, 0.05, 44);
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
