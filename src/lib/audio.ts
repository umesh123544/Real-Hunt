import { TreasureKind } from '../types/game';
import { PvpWeaponId } from './pvpWeapons';

/**
 * Generates an asymmetric soft-clip saturation curve that gives gunfire
 * authentic acoustic transient punch and microphone-overload grit.
 */
function makeGunSaturationCurve(drive = 22): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    // Slight asymmetry mimics real acoustic blast wave compression
    curve[i] =
      x >= 0
        ? Math.tanh(x * drive) * 0.94
        : Math.tanh(x * (drive * 0.85)) * 0.86;
  }
  return curve;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private gunBus: WaveShaperNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicGain: GainNode | null = null;
  private sfxEnabled = true;
  private musicEnabled = false;
  private musicStep = 0;
  private lastHeadshotVoiceAt = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.buildMasterChain(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private buildMasterChain(ctx: AudioContext): void {
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.95, ctx.currentTime);

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-14, ctx.currentTime);
    comp.knee.setValueAtTime(10, ctx.currentTime);
    comp.ratio.setValueAtTime(6, ctx.currentTime);
    comp.attack.setValueAtTime(0.0018, ctx.currentTime);
    comp.release.setValueAtTime(0.11, ctx.currentTime);

    const shaper = ctx.createWaveShaper();
    shaper.curve = makeGunSaturationCurve(4.2);
    shaper.oversample = '2x';

    // Procedural outdoor impulse-response tail for authentic street/field gunshot echo
    const irLength = Math.floor(ctx.sampleRate * 1.15);
    const irBuffer = ctx.createBuffer(2, irLength, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = irBuffer.getChannelData(ch);
      for (let i = 0; i < irLength; i++) {
        const t = i / irLength;
        const earlyTap =
          i === Math.floor(ctx.sampleRate * 0.045) ||
          i === Math.floor(ctx.sampleRate * 0.11) ||
          i === Math.floor(ctx.sampleRate * 0.19)
            ? 0.55 * (1 - t)
            : 0;
        const decay = Math.pow(1 - t, 2.9);
        data[i] = (Math.random() * 2 - 1) * decay * 0.5 + earlyTap;
      }
    }
    const convolver = ctx.createConvolver();
    convolver.buffer = irBuffer;

    const reverbFilter = ctx.createBiquadFilter();
    reverbFilter.type = 'lowpass';
    reverbFilter.frequency.setValueAtTime(1750, ctx.currentTime);

    const reverbSend = ctx.createGain();
    reverbSend.gain.setValueAtTime(0.32, ctx.currentTime);

    // Routing:
    // gunBus -> compressor -> master -> destination
    // reverbSend -> convolver -> reverbFilter -> compressor
    shaper.connect(comp);
    reverbSend.connect(convolver);
    convolver.connect(reverbFilter);
    reverbFilter.connect(comp);
    comp.connect(master);
    master.connect(ctx.destination);

    this.masterGain = master;
    this.compressor = comp;
    this.gunBus = shaper;
    this.reverbNode = convolver;
    this.reverbSend = reverbSend;
  }

  private getOutput(ctx: AudioContext): AudioNode {
    return this.compressor ?? ctx.destination;
  }

  private getGunOutput(ctx: AudioContext): AudioNode {
    return this.gunBus ?? this.compressor ?? ctx.destination;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * 1.6);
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
    q = 1.2,
    useGunBus = false,
    reverbAmount = 0
  ): void {
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const startOffset = Math.random() * 0.45;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, now);
    filter.frequency.setValueAtTime(Math.max(30, freqStart), now);
    if (freqEnd) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(30, freqEnd),
        now + duration
      );
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.0025, duration * 0.15));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(useGunBus ? this.getGunOutput(ctx) : this.getOutput(ctx));

    if (reverbAmount > 0 && this.reverbSend) {
      const send = ctx.createGain();
      send.gain.setValueAtTime(reverbAmount, now);
      gain.connect(send);
      send.connect(this.reverbSend);
    }

    src.start(now, startOffset, duration + 0.05);
    src.stop(now + duration + 0.06);
  }

  private playPunchOsc(
    ctx: AudioContext,
    delay: number,
    duration: number,
    volume: number,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    useGunBus = false
  ): void {
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(18, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(useGunBus ? this.getGunOutput(ctx) : this.getOutput(ctx));
    osc.start(now);
    osc.stop(now + duration + 0.025);
  }

  /**
   * Metallic brass or plastic shell casing bouncing on hard ground after ejection.
   */
  private playShellCasing(
    ctx: AudioContext,
    delay: number,
    isShotgun = false,
    pitchScale = 1
  ): void {
    if (isShotgun) {
      // Hollow red shotgun hull clack-clack
      [0, 0.11, 0.19].forEach((offset, i) => {
        const vol = 0.11 * Math.pow(0.58, i);
        this.playNoiseBurst(
          ctx,
          delay + offset,
          0.028,
          vol,
          'bandpass',
          1350 * pitchScale,
          900 * pitchScale,
          4.5
        );
        this.playPunchOsc(
          ctx,
          delay + offset,
          0.022,
          vol * 0.7,
          'triangle',
          560 * pitchScale,
          360 * pitchScale
        );
      });
      return;
    }

    // High-pitched brass "tink-tink-tik" ring
    const baseFreq = (4200 + Math.random() * 550) * pitchScale;
    [0, 0.095, 0.165].forEach((offset, i) => {
      const vol = 0.075 * Math.pow(0.55, i);
      const now = ctx.currentTime + delay + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * (1 + i * 0.03), now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.0015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      osc.connect(gain);
      gain.connect(this.getOutput(ctx));
      osc.start(now);
      osc.stop(now + 0.055);
    });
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
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.getOutput(ctx));

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playTap(): void {
    this.playTone(520, 0.055, 'triangle', 0.05, 0, 680);
  }

  /**
   * High-realism layered procedural gunfire acoustics using soft-clip saturation,
   * master dynamics compression, outdoor impulse reverb, mechanical action,
   * and bouncing shell casings.
   */
  public playGunshot(weaponId: PvpWeaponId): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const pitchVar = 0.96 + Math.random() * 0.08;

    switch (weaponId) {
      case 'pistol': {
        // Sharp 9mm supersonic crack + crisp blast + slide cycle + brass casing
        this.playNoiseBurst(ctx, 0, 0.022, 0.95, 'highpass', 1800 * pitchVar, 700, 0.7, true, 0.5);
        this.playNoiseBurst(ctx, 0, 0.09, 0.72, 'bandpass', 1450 * pitchVar, 360, 0.65, true, 0.62);
        this.playNoiseBurst(ctx, 0, 0.16, 0.48, 'lowpass', 1100 * pitchVar, 180, 0.6, true, 0.4);
        this.playPunchOsc(ctx, 0, 0.085, 0.68, 'triangle', 235 * pitchVar, 46, true);
        this.playPunchOsc(ctx, 0, 0.055, 0.42, 'sine', 125 * pitchVar, 38, true);
        // Crisp steel slide slap
        this.playNoiseBurst(ctx, 0.048, 0.03, 0.24, 'bandpass', 3600 * pitchVar, 1900, 3.2);
        this.playShellCasing(ctx, 0.36, false, 1.08);
        break;
      }
      case 'rifle': {
        // Ferocious 7.62mm AK-47 muzzle crack + booming chest punch + carrier clack + outdoor echo
        this.playNoiseBurst(ctx, 0, 0.028, 1.0, 'highpass', 1350 * pitchVar, 480, 0.55, true, 0.75);
        this.playNoiseBurst(ctx, 0, 0.13, 0.88, 'bandpass', 1050 * pitchVar, 270, 0.62, true, 0.82);
        this.playNoiseBurst(ctx, 0, 0.22, 0.6, 'lowpass', 1800 * pitchVar, 220, 0.55, true, 0.55);
        this.playPunchOsc(ctx, 0, 0.11, 0.82, 'sawtooth', 168 * pitchVar, 36, true);
        this.playPunchOsc(ctx, 0, 0.095, 0.62, 'sine', 102 * pitchVar, 32, true);
        // AK steel bolt carrier slap
        this.playNoiseBurst(ctx, 0.055, 0.036, 0.28, 'bandpass', 2850 * pitchVar, 1300, 3.0);
        this.playShellCasing(ctx, 0.42, false, 0.9);
        break;
      }
      case 'shotgun': {
        // Colossal 12-gauge blast + massive low boom + authentic pump rack + hollow shell drop
        this.playNoiseBurst(ctx, 0, 0.04, 1.0, 'highpass', 900 * pitchVar, 280, 0.45, true, 0.9);
        this.playNoiseBurst(ctx, 0, 0.28, 0.95, 'lowpass', 2200 * pitchVar, 150, 0.48, true, 0.95);
        this.playNoiseBurst(ctx, 0, 0.18, 0.85, 'bandpass', 760 * pitchVar, 190, 0.55, true, 0.75);
        this.playPunchOsc(ctx, 0, 0.23, 0.9, 'triangle', 128 * pitchVar, 24, true);
        this.playPunchOsc(ctx, 0, 0.19, 0.76, 'sine', 78 * pitchVar, 21, true);
        // Heavy pump action: "CHK" back + "CHAK" forward
        this.playNoiseBurst(ctx, 0.29, 0.05, 0.3, 'bandpass', 2350 * pitchVar, 1250, 3.4);
        this.playPunchOsc(ctx, 0.29, 0.042, 0.22, 'square', 390 * pitchVar, 230);
        this.playNoiseBurst(ctx, 0.43, 0.052, 0.34, 'bandpass', 3000 * pitchVar, 1650, 3.8);
        this.playPunchOsc(ctx, 0.43, 0.038, 0.25, 'square', 520 * pitchVar, 285);
        this.playShellCasing(ctx, 0.54, true, 0.95);
        break;
      }
      case 'smg': {
        // Tight high-velocity MP5 bark + snappy bolt rattle + rapid brass drop
        this.playNoiseBurst(ctx, 0, 0.018, 0.84, 'highpass', 2200 * pitchVar, 860, 0.85, true, 0.42);
        this.playNoiseBurst(ctx, 0, 0.068, 0.64, 'bandpass', 1800 * pitchVar, 480, 0.78, true, 0.48);
        this.playNoiseBurst(ctx, 0, 0.11, 0.36, 'lowpass', 1450 * pitchVar, 280, 0.7, true, 0.28);
        this.playPunchOsc(ctx, 0, 0.062, 0.54, 'triangle', 270 * pitchVar, 56, true);
        this.playNoiseBurst(ctx, 0.032, 0.024, 0.2, 'bandpass', 3900 * pitchVar, 2100, 3.0);
        this.playShellCasing(ctx, 0.32, false, 1.18);
        break;
      }
      case 'lmg': {
        // Heavy belt-fed M249 5.56mm NATO thunder + metallic belt-link clatter + receiver slam
        this.playNoiseBurst(ctx, 0, 0.028, 1.0, 'highpass', 1480 * pitchVar, 520, 0.52, true, 0.8);
        this.playNoiseBurst(ctx, 0, 0.145, 0.92, 'bandpass', 1120 * pitchVar, 250, 0.58, true, 0.88);
        this.playNoiseBurst(ctx, 0, 0.24, 0.68, 'lowpass', 1950 * pitchVar, 195, 0.52, true, 0.65);
        this.playPunchOsc(ctx, 0, 0.125, 0.88, 'sawtooth', 152 * pitchVar, 32, true);
        this.playPunchOsc(ctx, 0, 0.105, 0.68, 'sine', 92 * pitchVar, 28, true);
        // Heavy bolt + disintegrating belt-link clink
        this.playNoiseBurst(ctx, 0.045, 0.032, 0.3, 'bandpass', 3600 * pitchVar, 1750, 3.6);
        this.playShellCasing(ctx, 0.38, false, 0.96);
        break;
      }
      case 'm24': {
        // Crisp 7.62x51mm bolt-action sniper crack + rolling outdoor echo + smooth bolt rack
        this.playNoiseBurst(ctx, 0, 0.03, 0.98, 'highpass', 1180 * pitchVar, 320, 0.46, true, 0.92);
        this.playNoiseBurst(ctx, 0, 0.16, 0.92, 'bandpass', 980 * pitchVar, 200, 0.52, true, 0.95);
        this.playNoiseBurst(ctx, 0, 0.36, 0.68, 'lowpass', 1800 * pitchVar, 120, 0.48, true, 0.78);
        this.playPunchOsc(ctx, 0, 0.22, 0.88, 'sawtooth', 155 * pitchVar, 26, true);
        this.playPunchOsc(ctx, 0, 0.19, 0.74, 'sine', 92 * pitchVar, 23, true);
        // Smooth bolt lift/pull/lock
        this.playNoiseBurst(ctx, 0.44, 0.038, 0.24, 'bandpass', 3100 * pitchVar, 1850, 4.0);
        this.playNoiseBurst(ctx, 0.54, 0.048, 0.27, 'bandpass', 2300 * pitchVar, 1200, 3.6);
        this.playNoiseBurst(ctx, 0.68, 0.044, 0.3, 'bandpass', 2900 * pitchVar, 1600, 4.2);
        this.playShellCasing(ctx, 0.62, false, 0.82);
        break;
      }
      case 'sniper': {
        // Ear-splitting .338 Lapua whip-crack + seismic boom + valley echo + full bolt cycle
        this.playNoiseBurst(ctx, 0, 0.034, 1.0, 'highpass', 1050 * pitchVar, 260, 0.42, true, 1.0);
        this.playNoiseBurst(ctx, 0, 0.19, 0.96, 'bandpass', 920 * pitchVar, 180, 0.5, true, 1.0);
        this.playNoiseBurst(ctx, 0, 0.46, 0.78, 'lowpass', 1750 * pitchVar, 95, 0.45, true, 0.9);
        this.playPunchOsc(ctx, 0, 0.29, 0.94, 'sawtooth', 142 * pitchVar, 22, true);
        this.playPunchOsc(ctx, 0, 0.25, 0.84, 'sine', 84 * pitchVar, 20, true);
        // Distant rolling valley slapback echo
        this.playNoiseBurst(ctx, 0.2, 0.48, 0.24, 'bandpass', 480, 125, 0.55, false, 0.7);
        // 4-step heavy steel bolt action rack
        this.playNoiseBurst(ctx, 0.52, 0.042, 0.26, 'bandpass', 3200 * pitchVar, 1950, 4.2);
        this.playNoiseBurst(ctx, 0.62, 0.055, 0.3, 'bandpass', 2200 * pitchVar, 1150, 3.6);
        this.playNoiseBurst(ctx, 0.77, 0.048, 0.34, 'bandpass', 2950 * pitchVar, 1650, 4.5);
        this.playPunchOsc(ctx, 0.77, 0.035, 0.19, 'triangle', 640 * pitchVar, 340);
        this.playShellCasing(ctx, 0.72, false, 0.74);
        break;
      }
    }
  }

  public playReload(weaponId: PvpWeaponId): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Mag release latch click
    this.playNoiseBurst(ctx, 0, 0.04, 0.22, 'bandpass', 2800, 1600, 3.2);
    this.playPunchOsc(ctx, 0, 0.035, 0.14, 'triangle', 480, 220);

    if (weaponId === 'shotgun') {
      [0.32, 0.62, 0.92, 1.22].forEach((d) => {
        this.playNoiseBurst(ctx, d, 0.045, 0.24, 'bandpass', 1900, 1100, 2.5);
        this.playPunchOsc(ctx, d, 0.03, 0.16, 'sine', 340, 180);
      });
      this.playNoiseBurst(ctx, 1.56, 0.06, 0.3, 'bandpass', 2800, 1500, 3.5);
      this.playNoiseBurst(ctx, 1.72, 0.055, 0.34, 'bandpass', 3200, 1900, 3.6);
      return;
    }

    if (weaponId === 'lmg') {
      // Heavy top-cover lift + box drop + fresh box slam + belt click + bolt charge
      this.playNoiseBurst(ctx, 0.25, 0.06, 0.28, 'bandpass', 2100, 1200, 3.0);
      this.playPunchOsc(ctx, 0.65, 0.08, 0.26, 'triangle', 190, 90);
      this.playNoiseBurst(ctx, 1.15, 0.075, 0.32, 'bandpass', 1450, 720, 2.4);
      this.playNoiseBurst(ctx, 1.65, 0.045, 0.28, 'bandpass', 3600, 2100, 4.0);
      this.playNoiseBurst(ctx, 2.1, 0.06, 0.34, 'bandpass', 2600, 1500, 3.4);
      this.playNoiseBurst(ctx, 2.28, 0.055, 0.36, 'bandpass', 3200, 1750, 3.8);
      return;
    }

    const insertDelay = weaponId === 'pistol' ? 0.36 : weaponId === 'smg' ? 0.48 : 0.68;
    const rackDelay = weaponId === 'pistol' ? 0.78 : weaponId === 'smg' ? 0.98 : 1.32;

    // Mag lock slam
    this.playNoiseBurst(ctx, insertDelay, 0.055, 0.28, 'bandpass', 1600, 900, 2.6);
    this.playPunchOsc(ctx, insertDelay, 0.045, 0.24, 'triangle', 260, 115);

    // Slide / bolt rack
    this.playNoiseBurst(ctx, rackDelay, 0.045, 0.3, 'bandpass', 3400, 2100, 3.8);
    this.playNoiseBurst(ctx, rackDelay + 0.09, 0.045, 0.32, 'bandpass', 2600, 1400, 3.5);
  }

  public playEmptyClick(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playNoiseBurst(ctx, 0, 0.025, 0.24, 'highpass', 3800, 2000, 4.0);
    this.playPunchOsc(ctx, 0, 0.02, 0.16, 'square', 900, 420);
  }

  public playPurchase(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Crisp weapon unlock latch + clean gold confirmation chord
    this.playNoiseBurst(ctx, 0, 0.038, 0.22, 'bandpass', 3200, 1800, 3.5);
    this.playTone(784, 0.12, 'triangle', 0.16, 0.02, 1046.5);
    this.playTone(1318.5, 0.22, 'sine', 0.13, 0.09);
  }

  public playScopeToggle(opening: boolean): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Crisp metallic optic mount click
    this.playNoiseBurst(ctx, 0, 0.024, 0.18, 'bandpass', opening ? 2400 : 1850, 1050, 4.0);
    this.playPunchOsc(ctx, 0, 0.028, 0.12, 'triangle', opening ? 620 : 480, opening ? 920 : 320);
  }

  /**
   * Realistic kinetic bullet-impact sound (no synthetic voice or arcade beep):
   *  - Tight supersonic cloth/flesh slap transient
   *  - Heavy dead body-mass thump
   *  - Short crisp wet impact burst
   *  - On headshot (crit): dry sharp helmet/bone double-crack
   */
  public playBloodImpact(isCrit: boolean): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const p = 0.92 + Math.random() * 0.18;

    // 1. Tight crisp entry slap (bullet striking dense material / clothing)
    this.playNoiseBurst(
      ctx,
      0,
      isCrit ? 0.022 : 0.016,
      isCrit ? 0.92 : 0.78,
      'highpass',
      (isCrit ? 2600 : 1900) * p,
      850,
      1.2,
      true,
      0.16
    );

    // 2. Dense dead body-mass thud (no ringing tail — pure ballistic kinetic transfer)
    this.playPunchOsc(
      ctx,
      0,
      isCrit ? 0.095 : 0.072,
      isCrit ? 0.86 : 0.72,
      'sine',
      (isCrit ? 172 : 142) * p,
      34,
      true
    );
    this.playNoiseBurst(
      ctx,
      0,
      isCrit ? 0.088 : 0.064,
      isCrit ? 0.74 : 0.62,
      'lowpass',
      (isCrit ? 620 : 490) * p,
      92,
      0.9,
      true,
      0.14
    );

    // 3. Compact wet flesh tear burst (short, realistic, never cartoony)
    this.playNoiseBurst(
      ctx,
      0.008,
      isCrit ? 0.078 : 0.056,
      isCrit ? 0.42 : 0.34,
      'bandpass',
      1180 * p,
      360,
      1.9
    );

    // 4. Dry sharp bone / helmet crack on headshot (no arcade bell chime)
    if (isCrit) {
      this.playNoiseBurst(
        ctx,
        0,
        0.032,
        0.95,
        'bandpass',
        3350 * p,
        1180,
        2.5,
        true,
        0.26
      );
      this.playPunchOsc(ctx, 0.004, 0.036, 0.56, 'triangle', 1240 * p, 240, true);
      this.playNoiseBurst(ctx, 0.022, 0.048, 0.52, 'bandpass', 1650 * p, 420, 2.2);
    }
  }

  /**
   * Deep tactical "HEADSHOT" announcer voice callout + low impact sub-drop.
   * Throttled so rapid automatic headshots sound crisp instead of stuttering.
   */
  public playHeadshotVoice(): void {
    if (!this.sfxEnabled) return;
    const nowMs = Date.now();
    if (nowMs - this.lastHeadshotVoiceAt < 520) return;
    this.lastHeadshotVoiceAt = nowMs;

    const ctx = this.ensureContext();
    if (ctx) {
      // Dramatic low sub-drop accent under the announcer voice
      this.playPunchOsc(ctx, 0, 0.28, 0.72, 'sine', 110, 32, true);
      this.playNoiseBurst(ctx, 0, 0.06, 0.28, 'bandpass', 2200, 900, 2.4);
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance('Headshot!');
      const voices = synth.getVoices();
      const preferred =
        voices.find((v) => /google uk english male|daniel|alex|fred|david|mark/i.test(v.name)) ??
        voices.find((v) => v.lang.toLowerCase().startsWith('en-') && /male/i.test(v.name)) ??
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));
      if (preferred) utterance.voice = preferred;
      utterance.lang = preferred?.lang ?? 'en-US';
      utterance.rate = 1.05;
      utterance.pitch = 0.72;
      utterance.volume = 1.0;
      synth.speak(utterance);
    } catch {
      // Graceful fallback — Web Audio headshot crack & sub-drop already played
    }
  }

  public playShieldDeflect(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Sharp metallic bullet ricochet "pzeeew!"
    this.playTone(2600, 0.16, 'sine', 0.2, 0, 520);
    this.playTone(1950, 0.1, 'triangle', 0.12, 0, 3400);
    this.playNoiseBurst(ctx, 0, 0.065, 0.28, 'highpass', 3800, 2100, 3.2);
  }

  /**
   * Realistic incoming bullet hit when YOU get shot: supersonic snap + heavy chest thud.
   */
  public playPlayerHitPain(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const p = 0.94 + Math.random() * 0.12;
    this.playNoiseBurst(ctx, 0, 0.02, 0.88, 'highpass', 2400 * p, 900, 1.3, true, 0.15);
    this.playPunchOsc(ctx, 0, 0.14, 0.86, 'sine', 128 * p, 30, true);
    this.playNoiseBurst(ctx, 0, 0.1, 0.68, 'lowpass', 580 * p, 95, 0.9, true, 0.18);
    this.playNoiseBurst(ctx, 0.012, 0.065, 0.36, 'bandpass', 1080 * p, 320, 1.8);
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
    gain.connect(this.getOutput(ctx));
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
