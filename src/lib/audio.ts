import { TreasureKind } from '../types/game';
import { PvpWeaponId } from './pvpWeapons';
import type { BossVariant } from './zombieLevels';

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

export type ZombieVoiceKind = 'walker' | 'runner' | 'brute' | 'bloater' | 'crawler';
export type ZombieVoiceEvent = 'spawn' | 'groan' | 'hit' | 'attack' | 'death';
export type BossVoiceEvent = 'spawn' | 'roar' | 'hit' | 'attack' | 'death';

type SampleKey =
  | 'pistol'
  | 'shotgun'
  | 'burst'
  | 'm16Burst'
  | 'sniper'
  | 'hit'
  | 'headshotVoice'
  | 'zombieVoice'
  | 'youWin'
  | 'youLose';

const SAMPLE_URLS: Record<SampleKey, string> = {
  pistol: '/assets/aistudio/pistol-sound-effect_zejYI9w_55395334.mp3',
  shotgun: '/assets/aistudio/glock-19-shot-sound_e36ca17f.mp3',
  burst: '/assets/aistudio/clean-machine-gun-burst_acc22e1d.mp3',
  m16Burst: '/assets/aistudio/m16-burst-shot-long-interior_b5b99156.mp3',
  sniper: '/assets/aistudio/sniper-lourd-headshot-fortnite_1cb018ef.mp3',
  hit: '/assets/aistudio/cs-go-headshot-sound_5b04cd8d.mp3',
  headshotVoice: '/assets/aistudio/f_headshot-audiotrimmer_5d6851b4.mp3',
  zombieVoice: '/assets/aistudio/minecraft-zombie-sounds_5db9fed5.mp3',
  youWin: '/assets/aistudio/you-win-meme_63de5472.mp3',
  youLose: '/assets/aistudio/tekken-3-you-lose_a4f4613e.mp3',
};

/** Exact measured vocal segments inside minecraft-zombie-sounds_5db9fed5.mp3 (4.56s total) */
const ZOMBIE_VOICE_SEGMENTS: { offset: number; duration: number }[] = [
  { offset: 0.06, duration: 1.24 }, // A: punchy growling moan
  { offset: 1.49, duration: 1.04 }, // B: snarling jagged rasp
  { offset: 2.64, duration: 1.72 }, // C: long deep echoing groan
];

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
  private lastOutcomeAt = 0;
  private lastZombieGroanAt = 0;
  private lastZombieHitAt = 0;
  private lastBossHitAt = 0;
  private bossRoarTimer: number | null = null;
  private activeBurstNodes: Partial<
    Record<PvpWeaponId, { src: AudioBufferSourceNode; gain: GainNode } | null>
  > = {};
  private sampleBuffers = new Map<SampleKey, AudioBuffer>();
  private sampleLoading = new Set<SampleKey>();
  private preloadStarted = false;

  public preload(): void {
    const ctx = this.ensureContext();
    if (ctx) this.preloadAllSamples(ctx);
  }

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
    if (!this.preloadStarted) {
      this.preloadStarted = true;
      this.preloadAllSamples(this.ctx);
    }
    return this.ctx;
  }

  private preloadAllSamples(ctx: AudioContext): void {
    (Object.keys(SAMPLE_URLS) as SampleKey[]).forEach((key) => {
      if (this.sampleBuffers.has(key) || this.sampleLoading.has(key)) return;
      this.sampleLoading.add(key);
      void fetch(SAMPLE_URLS[key])
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((buf) => (buf ? ctx.decodeAudioData(buf) : null))
        .then((decoded) => {
          if (decoded) {
            this.sampleBuffers.set(key, decoded);
          }
        })
        .catch(() => {
          // Graceful fallback to procedural audio if network/decode fails
        })
        .finally(() => {
          this.sampleLoading.delete(key);
        });
    });
  }

  private playSample(
    ctx: AudioContext,
    key: SampleKey,
    opts: {
      delay?: number;
      offset?: number;
      duration?: number;
      volume?: number;
      playbackRate?: number;
      filterType?: BiquadFilterType;
      filterFreq?: number;
      reverbAmount?: number;
      fadeOut?: number;
      bypassCompressor?: boolean;
    } = {}
  ): boolean {
    const buffer = this.sampleBuffers.get(key);
    if (!buffer) {
      if (!this.sampleLoading.has(key)) {
        this.preloadAllSamples(ctx);
      }
      return false;
    }

    const now = ctx.currentTime + (opts.delay ?? 0);
    const rate = opts.playbackRate ?? 1;
    const offset = Math.max(0, Math.min(buffer.duration - 0.02, opts.offset ?? 0));
    const maxPlayable = Math.max(0.02, (buffer.duration - offset) / rate);
    const srcDur = opts.duration !== undefined
      ? Math.max(0.02, Math.min(buffer.duration - offset, opts.duration))
      : buffer.duration - offset;
    const wallDur = Math.min(maxPlayable, srcDur / rate);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(rate, now);

    const gain = ctx.createGain();
    const vol = opts.volume ?? 1;
    gain.gain.setValueAtTime(vol, now);
    if (opts.fadeOut && wallDur > opts.fadeOut) {
      gain.gain.setValueAtTime(vol, now + wallDur - opts.fadeOut);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + wallDur);
    }

    let tail: AudioNode = src;
    if (opts.filterType && opts.filterFreq) {
      const filter = ctx.createBiquadFilter();
      filter.type = opts.filterType;
      filter.frequency.setValueAtTime(opts.filterFreq, now);
      tail.connect(filter);
      tail = filter;
    }

    tail.connect(gain);
    gain.connect(opts.bypassCompressor ? ctx.destination : this.getOutput(ctx));

    if (opts.reverbAmount && opts.reverbAmount > 0 && this.reverbSend) {
      const send = ctx.createGain();
      send.gain.setValueAtTime(opts.reverbAmount, now);
      gain.connect(send);
      send.connect(this.reverbSend);
    }

    if (opts.duration !== undefined) {
      src.start(now, offset, srcDur + 0.01);
    } else {
      src.start(now, offset);
    }
    return true;
  }

  /**
   * Immediately fades out and stops any active automatic gunfire shot tail.
   */
  public stopGunshot(weaponId?: PvpWeaponId): void {
    const ids: PvpWeaponId[] = weaponId
      ? [weaponId]
      : (Object.keys(this.activeBurstNodes) as PvpWeaponId[]);
    for (const id of ids) {
      this.stopActiveShotNode(id, 0.018);
    }
  }

  private stopActiveShotNode(weaponId: PvpWeaponId, fadeSec = 0.012): void {
    const active = this.activeBurstNodes[weaponId];
    if (!active) return;
    this.activeBurstNodes[weaponId] = null;
    try {
      const ctx = this.ctx;
      if (ctx) {
        const now = ctx.currentTime;
        active.gain.gain.cancelScheduledValues(now);
        const cur = Math.max(0.0001, active.gain.gain.value);
        active.gain.gain.setValueAtTime(cur, now);
        active.gain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
        active.src.stop(now + fadeSec + 0.005);
      } else {
        active.src.stop();
      }
    } catch {
      // already stopped
    }
  }

  /**
   * Plays exactly ONE crisp single-bullet slice from an uploaded automatic burst MP3,
   * strictly trimmed before the second shot in the recording so 1 bullet = 1 sound.
   * Returns false while decoding so caller uses tight procedural single-shot fallback.
   */
  private playAutoSingleShot(
    ctx: AudioContext,
    weaponId: PvpWeaponId,
    sampleKey: SampleKey,
    opts: {
      offset: number;
      duration: number;
      fadeOut: number;
      playbackRate: number;
      volume: number;
      reverbAmount: number;
    }
  ): boolean {
    const buffer = this.sampleBuffers.get(sampleKey);
    if (!buffer) {
      if (!this.sampleLoading.has(sampleKey)) {
        this.preloadAllSamples(ctx);
      }
      return false;
    }

    // Smoothly fade out any previous shot from the same gun to avoid muddy overlap
    this.stopActiveShotNode(weaponId, 0.008);

    const now = ctx.currentTime;
    const offset = Math.max(0, Math.min(buffer.duration - 0.02, opts.offset));
    const srcDur = Math.max(0.02, Math.min(buffer.duration - offset, opts.duration));
    const wallDur = srcDur / opts.playbackRate;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(opts.playbackRate, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(opts.volume, now);
    if (opts.fadeOut > 0 && wallDur > opts.fadeOut) {
      gain.gain.setValueAtTime(opts.volume, now + wallDur - opts.fadeOut);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + wallDur);
    }

    src.connect(gain);
    gain.connect(this.getOutput(ctx));
    if (opts.reverbAmount > 0 && this.reverbSend) {
      const send = ctx.createGain();
      send.gain.setValueAtTime(opts.reverbAmount, now);
      gain.connect(send);
      send.connect(this.reverbSend);
    }

    src.onended = () => {
      if (this.activeBurstNodes[weaponId]?.src === src) {
        this.activeBurstNodes[weaponId] = null;
      }
    };
    this.activeBurstNodes[weaponId] = { src, gain };
    // Start with exact srcDur so the next shot in the burst MP3 never leaks through
    src.start(now, offset, srcDur);
    return true;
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
  public playGunshot(weaponId: PvpWeaponId, isAutoHold = false): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const pitchVar = 0.96 + Math.random() * 0.08;

    switch (weaponId) {
      case 'pistol': {
        const played = this.playSample(ctx, 'pistol', {
          volume: 1.0,
          playbackRate: pitchVar,
          reverbAmount: 0.14,
        });
        if (played) {
          this.playShellCasing(ctx, 0.34, false, 1.08);
          return;
        }
        // Fallback while decoding
        this.playNoiseBurst(ctx, 0, 0.022, 0.95, 'highpass', 1800 * pitchVar, 700, 0.7, true, 0.5);
        this.playPunchOsc(ctx, 0, 0.085, 0.68, 'triangle', 235 * pitchVar, 46, true);
        this.playShellCasing(ctx, 0.36, false, 1.08);
        break;
      }
      case 'smg': {
        // MP5 Submachine Gun: tight single-bullet slice strictly synced 1-to-1 per round
        const played = this.playAutoSingleShot(ctx, 'smg', 'm16Burst', {
          offset: 0.06,
          duration: isAutoHold ? 0.072 : 0.078,
          fadeOut: 0.024,
          playbackRate: 1.14 * pitchVar,
          volume: 0.96,
          reverbAmount: isAutoHold ? 0.04 : 0.07,
        });
        if (played) {
          this.playPunchOsc(ctx, 0, 0.052, 0.34, 'triangle', 265 * pitchVar, 58, true);
          if (!isAutoHold) this.playShellCasing(ctx, 0.24, false, 1.18);
          return;
        }
        this.playNoiseBurst(ctx, 0, 0.062, 0.68, 'bandpass', 1800 * pitchVar, 480, 0.78, true, 0.48);
        this.playPunchOsc(ctx, 0, 0.056, 0.54, 'triangle', 270 * pitchVar, 56, true);
        break;
      }
      case 'rifle': {
        // AK-47 Assault Rifle: deep single-bullet slice strictly synced 1-to-1 per round
        const played = this.playAutoSingleShot(ctx, 'rifle', 'm16Burst', {
          offset: 0.06,
          duration: isAutoHold ? 0.08 : 0.084,
          fadeOut: 0.028,
          playbackRate: 0.88 * pitchVar,
          volume: 1.0,
          reverbAmount: isAutoHold ? 0.05 : 0.09,
        });
        if (played) {
          this.playPunchOsc(ctx, 0, 0.076, 0.46, 'sawtooth', 168 * pitchVar, 38, true);
          if (!isAutoHold) this.playShellCasing(ctx, 0.3, false, 0.92);
          return;
        }
        this.playNoiseBurst(ctx, 0, 0.095, 0.86, 'bandpass', 1050 * pitchVar, 270, 0.62, true, 0.78);
        this.playPunchOsc(ctx, 0, 0.088, 0.78, 'sawtooth', 168 * pitchVar, 36, true);
        break;
      }
      case 'lmg': {
        // M249 Machine Gun: heavy belt-fed single-bullet slice synced 1-to-1 per round
        const played = this.playAutoSingleShot(ctx, 'lmg', 'burst', {
          offset: 0.016,
          duration: isAutoHold ? 0.082 : 0.088,
          fadeOut: 0.026,
          playbackRate: 0.92 * pitchVar,
          volume: 1.0,
          reverbAmount: isAutoHold ? 0.05 : 0.09,
        });
        if (played) {
          this.playPunchOsc(ctx, 0, 0.082, 0.52, 'sawtooth', 148 * pitchVar, 34, true);
          if (!isAutoHold) this.playShellCasing(ctx, 0.3, false, 0.98);
          return;
        }
        this.playNoiseBurst(ctx, 0, 0.092, 0.9, 'bandpass', 1120 * pitchVar, 250, 0.58, true, 0.85);
        this.playPunchOsc(ctx, 0, 0.086, 0.84, 'sawtooth', 152 * pitchVar, 32, true);
        break;
      }
      case 'shotgun': {
        // M870 Shotgun: uploaded shot sound (skips 112ms leading silence) + crisp shell hull
        const played = this.playSample(ctx, 'shotgun', {
          offset: 0.105,
          duration: 1.56,
          fadeOut: 0.18,
          volume: 1.0,
          playbackRate: 0.96 * pitchVar,
          reverbAmount: 0.14,
        });
        if (!played) {
          if (typeof Audio !== 'undefined') {
            try {
              const audio = new Audio(SAMPLE_URLS.shotgun);
              audio.volume = 0.95;
              audio.currentTime = 0.105;
              void audio.play().catch(() => {});
            } catch {
              // fallback below
            }
          } else {
            this.playNoiseBurst(ctx, 0, 0.28, 0.95, 'lowpass', 2200 * pitchVar, 150, 0.48, true, 0.95);
            this.playPunchOsc(ctx, 0, 0.23, 0.9, 'triangle', 128 * pitchVar, 24, true);
          }
        }
        this.playShellCasing(ctx, 0.44, true, 0.95);
        break;
      }
      case 'm24': {
        // M24 Scope Sniper: crisp uploaded sniper boom shifted slightly sharper + bolt cycle
        const played = this.playSample(ctx, 'sniper', {
          volume: 0.96,
          playbackRate: 1.14 * pitchVar,
          reverbAmount: 0.22,
        });
        if (!played) {
          this.playNoiseBurst(ctx, 0, 0.16, 0.92, 'bandpass', 980 * pitchVar, 200, 0.52, true, 0.95);
          this.playPunchOsc(ctx, 0, 0.22, 0.88, 'sawtooth', 155 * pitchVar, 26, true);
        }
        this.playNoiseBurst(ctx, 0.44, 0.038, 0.22, 'bandpass', 3100 * pitchVar, 1850, 4.0);
        this.playNoiseBurst(ctx, 0.54, 0.048, 0.25, 'bandpass', 2300 * pitchVar, 1200, 3.6);
        this.playNoiseBurst(ctx, 0.68, 0.044, 0.28, 'bandpass', 2900 * pitchVar, 1600, 4.2);
        this.playShellCasing(ctx, 0.62, false, 0.82);
        break;
      }
      case 'sniper': {
        // AWP Sniper: full heavy uploaded sniper shot + deep bolt cycle
        const played = this.playSample(ctx, 'sniper', {
          volume: 1.05,
          playbackRate: 0.96 * pitchVar,
          reverbAmount: 0.28,
        });
        if (!played) {
          this.playNoiseBurst(ctx, 0, 0.19, 0.96, 'bandpass', 920 * pitchVar, 180, 0.5, true, 1.0);
          this.playPunchOsc(ctx, 0, 0.29, 0.94, 'sawtooth', 142 * pitchVar, 22, true);
        }
        // Heavy steel bolt action rack
        this.playNoiseBurst(ctx, 0.52, 0.042, 0.24, 'bandpass', 3200 * pitchVar, 1950, 4.2);
        this.playNoiseBurst(ctx, 0.62, 0.055, 0.28, 'bandpass', 2200 * pitchVar, 1150, 3.6);
        this.playNoiseBurst(ctx, 0.77, 0.048, 0.34, 'bandpass', 2950 * pitchVar, 1650, 4.5);
        this.playPunchOsc(ctx, 0.77, 0.035, 0.19, 'triangle', 640 * pitchVar, 340);
        this.playShellCasing(ctx, 0.72, false, 0.74);
        break;
      }
    }
  }

  /**
   * Multi-stage realistic mechanical reload foley timed to match the exact
   * first-person reload animation duration (`reloadMs`):
   *   1. Mag release click + metallic slide-out scrape
   *   2. Empty magazine drop clatter (hollow bounce)
   *   3. Fresh magazine insertion slide + firm lock-in slam
   *   4. Weapon-specific charging handle / slide / pump / bolt rack
   */
  public playReload(weaponId: PvpWeaponId, reloadMs = 1600): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const totalSec = Math.max(0.95, reloadMs / 1000);
    const t = (pct: number) => totalSec * pct;

    if (weaponId === 'shotgun') {
      // Crisp eject latch + individual 12-gauge shell click-thunks + booming cha-chunk pump rack
      this.playNoiseBurst(ctx, 0.01, 0.04, 0.34, 'bandpass', 2600, 1400, 3.2);
      this.playPunchOsc(ctx, 0.01, 0.04, 0.24, 'triangle', 420, 180);
      [0.2, 0.37, 0.54, 0.7].forEach((p, idx) => {
        const d = t(p);
        this.playNoiseBurst(ctx, d, 0.042, 0.36, 'bandpass', 2100 + idx * 90, 1050, 2.8);
        this.playPunchOsc(ctx, d, 0.036, 0.28, 'sine', 330 + idx * 14, 155);
        this.playNoiseBurst(ctx, d + 0.055, 0.028, 0.22, 'highpass', 3200, 1800, 3.4);
      });
      // Classic loud pump-action CHA-CHUNK
      this.playNoiseBurst(ctx, t(0.82), 0.068, 0.52, 'bandpass', 2100, 980, 2.4);
      this.playPunchOsc(ctx, t(0.82), 0.065, 0.42, 'triangle', 290, 110, true);
      this.playNoiseBurst(ctx, t(0.91), 0.072, 0.6, 'bandpass', 2800, 1300, 2.8);
      this.playPunchOsc(ctx, t(0.91), 0.072, 0.48, 'triangle', 420, 140, true);
      return;
    }

    if (weaponId === 'lmg') {
      // Heavy top-cover latch lift + box clatter + belt box slam + brass belt snap + loud bolt charge
      this.playNoiseBurst(ctx, 0, 0.055, 0.42, 'bandpass', 2400, 1200, 3.0);
      this.playPunchOsc(ctx, 0.02, 0.06, 0.34, 'triangle', 380, 140);
      // Heavy cover flip open
      this.playNoiseBurst(ctx, t(0.14), 0.085, 0.4, 'bandpass', 1650, 760, 2.2);
      // Box drop thud
      this.playPunchOsc(ctx, t(0.28), 0.11, 0.44, 'sine', 165, 58, true);
      this.playNoiseBurst(ctx, t(0.29), 0.09, 0.28, 'lowpass', 920, 220, 1.4);
      // Fresh 100-rnd drum slam
      this.playNoiseBurst(ctx, t(0.54), 0.09, 0.54, 'bandpass', 1350, 620, 2.2);
      this.playPunchOsc(ctx, t(0.54), 0.1, 0.56, 'triangle', 220, 64, true);
      // Brass ammo belt link clink-clink
      this.playNoiseBurst(ctx, t(0.66), 0.032, 0.32, 'highpass', 4200, 2400, 4.0);
      this.playNoiseBurst(ctx, t(0.71), 0.035, 0.36, 'highpass', 3900, 2200, 3.8);
      // Top cover slam shut
      this.playNoiseBurst(ctx, t(0.79), 0.065, 0.52, 'bandpass', 2100, 960, 2.6);
      this.playPunchOsc(ctx, t(0.79), 0.07, 0.48, 'triangle', 310, 98, true);
      // Charging handle rack back + forward snap
      this.playNoiseBurst(ctx, t(0.87), 0.055, 0.48, 'bandpass', 2900, 1500, 3.2);
      this.playNoiseBurst(ctx, t(0.94), 0.062, 0.58, 'bandpass', 3400, 1750, 3.5);
      this.playPunchOsc(ctx, t(0.94), 0.05, 0.38, 'triangle', 520, 180);
      return;
    }

    if (weaponId === 'm24' || weaponId === 'sniper') {
      // Sniper steel mag click-release + slide-out + heavy lock-in + crisp bolt cycle
      this.playNoiseBurst(ctx, 0, 0.04, 0.36, 'bandpass', 3100, 1650, 3.5);
      this.playPunchOsc(ctx, 0, 0.042, 0.28, 'triangle', 490, 210);
      // Mag slide out
      this.playNoiseBurst(ctx, t(0.16), 0.095, 0.32, 'bandpass', 1950, 880, 2.4);
      // Mag drop bounce
      this.playPunchOsc(ctx, t(0.32), 0.06, 0.26, 'sine', 240, 110);
      // Fresh steel mag insert & lock clack
      this.playNoiseBurst(ctx, t(0.54), 0.075, 0.48, 'bandpass', 1750, 840, 2.5);
      this.playPunchOsc(ctx, t(0.54), 0.068, 0.48, 'triangle', 270, 95, true);
      // Heavy bolt unlock -> pull back -> push forward -> lock down
      this.playNoiseBurst(ctx, t(0.71), 0.042, 0.38, 'bandpass', 3200, 1850, 4.0);
      this.playNoiseBurst(ctx, t(0.79), 0.06, 0.44, 'bandpass', 2250, 1180, 3.2);
      this.playNoiseBurst(ctx, t(0.89), 0.058, 0.52, 'bandpass', 3050, 1600, 3.8);
      this.playPunchOsc(ctx, t(0.92), 0.048, 0.38, 'triangle', 580, 240);
      return;
    }

    // Standard Rifle (AK-47), SMG (MP5), & Pistol (M9):
    // 1. Mag release snap + mag scrape out
    const isPistol = weaponId === 'pistol';
    this.playNoiseBurst(ctx, 0, 0.036, 0.36, 'bandpass', isPistol ? 3400 : 2800, 1500, 3.4);
    this.playPunchOsc(ctx, 0, 0.035, 0.26, 'triangle', isPistol ? 620 : 460, 220);
    this.playNoiseBurst(ctx, t(0.14), 0.085, 0.32, 'bandpass', isPistol ? 2500 : 1850, 820, 2.4);

    // 2. Empty mag bounce clatter
    this.playPunchOsc(ctx, t(0.32), 0.045, 0.2, 'sine', isPistol ? 340 : 210, 95);
    this.playNoiseBurst(ctx, t(0.33), 0.038, 0.2, 'bandpass', 1800, 900, 3.0);

    // 3. Fresh mag slide up + loud locking slam click
    this.playNoiseBurst(ctx, t(0.49), 0.055, 0.34, 'bandpass', 2100, 1100, 2.5);
    this.playNoiseBurst(ctx, t(0.58), 0.068, 0.52, 'bandpass', isPistol ? 2200 : 1550, 780, 2.4);
    this.playPunchOsc(ctx, t(0.58), 0.068, 0.5, 'triangle', isPistol ? 340 : 260, 92, true);

    // 4. Charging handle / slide rack CLACK-CLACK
    this.playNoiseBurst(ctx, t(0.77), 0.05, 0.48, 'bandpass', isPistol ? 3800 : 3200, 1850, 3.6);
    this.playPunchOsc(ctx, t(0.77), 0.034, 0.26, 'triangle', 740, 380);
    this.playNoiseBurst(ctx, t(0.87), 0.058, 0.58, 'bandpass', isPistol ? 3200 : 2600, 1300, 3.4);
    this.playPunchOsc(ctx, t(0.87), 0.045, 0.36, 'triangle', 540, 200, true);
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
   * Realistic crisp metallic mechanical click / bolt-latch snap when selecting
   * a gun in the Gun Shop, subtly pitch-weighted by weapon class.
   */
  public playWeaponSelectClick(weaponId: PvpWeaponId = 'rifle'): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const pitch =
      weaponId === 'pistol'
        ? 1.28
        : weaponId === 'smg'
        ? 1.15
        : weaponId === 'shotgun'
        ? 0.78
        : weaponId === 'lmg'
        ? 0.72
        : weaponId === 'sniper' || weaponId === 'm24'
        ? 0.84
        : 0.96;

    // Initial crisp steel detent snap
    this.playNoiseBurst(ctx, 0, 0.022, 0.42, 'bandpass', 3200 * pitch, 1450 * pitch, 3.6);
    this.playPunchOsc(ctx, 0, 0.026, 0.28, 'triangle', 760 * pitch, 280 * pitch);
    // Secondary tiny lock-in click (~42ms later) like racking a safety/latch
    this.playNoiseBurst(ctx, 0.042, 0.032, 0.52, 'bandpass', 2450 * pitch, 1120 * pitch, 3.2);
    this.playPunchOsc(ctx, 0.042, 0.034, 0.36, 'triangle', 520 * pitch, 175 * pitch);
  }

  /**
   * Clean non-blood hitmarker tick used in 1v1 / 2v2 / 4v4 PvP matches.
   */
  public playPvpHitTick(isCrit: boolean): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playNoiseBurst(ctx, 0, 0.018, isCrit ? 0.26 : 0.16, 'highpass', isCrit ? 3400 : 2600, 1400, 3.2);
    this.playTone(isCrit ? 1240 : 880, isCrit ? 0.065 : 0.04, 'triangle', isCrit ? 0.18 : 0.12, 0, isCrit ? 1620 : 720);
  }

  /**
   * Caliber-matched bullet-impact sound using the uploaded real hit sample
   * plus weapon-specific sub-thump, filter, pitch, and secondary layers:
   *  - pistol: crisp compact slap
   *  - smg: fast bright micro-whip
   *  - rifle: balanced kinetic crack + body thump
   *  - lmg: chunky tearing double-thud
   *  - shotgun: wide booming buckshot slam + staggered pellet hits
   *  - m24: sharp high-velocity precision exit crack
   *  - sniper (AWP): colossal devastating boom + double sub-drop + echo slap
   */
  public playBloodImpact(isCrit: boolean, weaponId: PvpWeaponId = 'rifle'): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const jitter = (Math.random() - 0.5) * 0.05;
    const profiles: Record<
      PvpWeaponId,
      {
        rate: number;
        critRate: number;
        vol: number;
        filterFreq?: number;
        subHz: number;
        subEndHz: number;
        subDur: number;
        subVol: number;
        noiseFreq: number;
        noiseDur: number;
        noiseVol: number;
      }
    > = {
      pistol: {
        rate: 1.04,
        critRate: 1.18,
        vol: 0.78,
        filterFreq: 2150,
        subHz: 162,
        subEndHz: 48,
        subDur: 0.06,
        subVol: 0.36,
        noiseFreq: 980,
        noiseDur: 0.048,
        noiseVol: 0.42,
      },
      smg: {
        rate: 1.16,
        critRate: 1.28,
        vol: 0.7,
        filterFreq: 2550,
        subHz: 185,
        subEndHz: 58,
        subDur: 0.046,
        subVol: 0.3,
        noiseFreq: 1250,
        noiseDur: 0.04,
        noiseVol: 0.38,
      },
      rifle: {
        rate: 0.88,
        critRate: 1.0,
        vol: 0.9,
        filterFreq: 1650,
        subHz: 138,
        subEndHz: 36,
        subDur: 0.082,
        subVol: 0.52,
        noiseFreq: 680,
        noiseDur: 0.068,
        noiseVol: 0.58,
      },
      lmg: {
        rate: 0.79,
        critRate: 0.92,
        vol: 0.94,
        filterFreq: 1380,
        subHz: 124,
        subEndHz: 30,
        subDur: 0.095,
        subVol: 0.62,
        noiseFreq: 560,
        noiseDur: 0.082,
        noiseVol: 0.64,
      },
      shotgun: {
        rate: 0.66,
        critRate: 0.78,
        vol: 1.02,
        filterFreq: 1180,
        subHz: 108,
        subEndHz: 24,
        subDur: 0.14,
        subVol: 0.82,
        noiseFreq: 460,
        noiseDur: 0.12,
        noiseVol: 0.78,
      },
      m24: {
        rate: 0.84,
        critRate: 0.95,
        vol: 1.0,
        filterFreq: 2850,
        subHz: 118,
        subEndHz: 26,
        subDur: 0.12,
        subVol: 0.74,
        noiseFreq: 760,
        noiseDur: 0.095,
        noiseVol: 0.72,
      },
      sniper: {
        rate: 0.62,
        critRate: 0.74,
        vol: 1.1,
        filterFreq: 3200,
        subHz: 98,
        subEndHz: 20,
        subDur: 0.19,
        subVol: 0.94,
        noiseFreq: 520,
        noiseDur: 0.14,
        noiseVol: 0.86,
      },
    };

    const spec = profiles[weaponId] ?? profiles.rifle;

    // Uploaded real bullet-hit sample (offset 0.10s skips leading silence)
    const played = this.playSample(ctx, 'hit', {
      offset: 0.1,
      volume: isCrit ? Math.min(1.18, spec.vol * 1.12) : spec.vol,
      playbackRate: (isCrit ? spec.critRate : spec.rate) + jitter,
      filterType: isCrit ? undefined : 'lowpass',
      filterFreq: isCrit ? undefined : spec.filterFreq,
    });

    // Caliber-matched kinetic sub-punch under the hit sample
    this.playPunchOsc(
      ctx,
      0,
      isCrit ? spec.subDur * 1.15 : spec.subDur,
      isCrit ? Math.min(0.98, spec.subVol * 1.12) : spec.subVol,
      'sine',
      (isCrit ? spec.subHz * 1.08 : spec.subHz) * (1 + jitter),
      spec.subEndHz,
      true
    );

    if (weaponId === 'shotgun') {
      // Staggered buckshot pellet slap hits for unmistakable shotgun crunch
      this.playSample(ctx, 'hit', {
        offset: 0.115,
        delay: 0.026,
        volume: 0.56,
        playbackRate: 0.92 + jitter,
        filterType: 'bandpass',
        filterFreq: 1450,
      });
      this.playSample(ctx, 'hit', {
        offset: 0.11,
        delay: 0.056,
        volume: 0.42,
        playbackRate: 0.76 - jitter,
        filterType: 'lowpass',
        filterFreq: 980,
      });
      this.playNoiseBurst(ctx, 0.018, 0.09, 0.45, 'lowpass', 720, 120, 0.9);
    } else if (weaponId === 'lmg') {
      // Heavy meaty secondary chest thump
      this.playPunchOsc(ctx, 0.032, 0.068, 0.36, 'triangle', 142, 34);
    } else if (weaponId === 'm24') {
      // High-velocity wet exit whip
      this.playNoiseBurst(ctx, 0.012, 0.078, 0.42, 'bandpass', 2350, 820, 1.4);
    } else if (weaponId === 'sniper') {
      // Massive devastating double sub-slam + high-velocity exit crack
      this.playPunchOsc(ctx, 0.045, 0.18, 0.72, 'triangle', 84, 22, true);
      this.playNoiseBurst(ctx, 0.01, 0.12, 0.56, 'bandpass', 2600, 620, 1.2);
      this.playSample(ctx, 'hit', {
        offset: 0.12,
        delay: 0.058,
        volume: 0.5,
        playbackRate: 0.54,
        filterType: 'lowpass',
        filterFreq: 860,
        reverbAmount: 0.24,
      });
    }

    if (!played) {
      this.playNoiseBurst(
        ctx,
        0,
        isCrit ? spec.noiseDur * 1.15 : spec.noiseDur,
        isCrit ? Math.min(0.95, spec.noiseVol * 1.12) : spec.noiseVol,
        'lowpass',
        spec.noiseFreq * (1 + jitter),
        92,
        0.9,
        true,
        weaponId === 'sniper' || weaponId === 'shotgun' ? 0.22 : 0.14
      );
    }
  }

  /**
   * Plays the uploaded real "HEADSHOT!" voice clip.
   * Throttled so rapid automatic headshots sound crisp instead of overlapping.
   */
  public playHeadshotVoice(): void {
    if (!this.sfxEnabled) return;
    const nowMs = Date.now();
    if (nowMs - this.lastHeadshotVoiceAt < 620) return;
    this.lastHeadshotVoiceAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const played = this.playSample(ctx, 'headshotVoice', {
      offset: 0,
      volume: 1.0,
      playbackRate: 1.0,
      bypassCompressor: true,
    });
    if (!played) {
      // Brief sub-drop fallback only while MP3 is still downloading
      this.playPunchOsc(ctx, 0, 0.24, 0.65, 'sine', 110, 32, true);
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
    const played = this.playSample(ctx, 'hit', {
      offset: 0.1,
      volume: 0.85,
      playbackRate: 0.72,
      filterType: 'lowpass',
      filterFreq: 1050,
    });
    const p = 0.94 + Math.random() * 0.12;
    this.playPunchOsc(ctx, 0, 0.14, 0.8, 'sine', 128 * p, 30, true);
    if (!played) {
      this.playNoiseBurst(ctx, 0, 0.1, 0.68, 'lowpass', 580 * p, 95, 0.9, true, 0.18);
    }
  }

  /**
   * Realistic multi-formant vocal-tract zombie sound synthesizer.
   * Each of the 5 zombie types has an unmistakable vocal pitch, rasp LFO,
   * formant cavity resonance, wet breath layer, and event behavior
   * (spawn, groan, hit, attack, death).
   */
  public playZombieSound(kind: ZombieVoiceKind, event: ZombieVoiceEvent): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const nowMs = Date.now();
    // Balanced gating so zombie voices are unmistakably audible without clipping
    if (event === 'groan' || event === 'spawn') {
      const gap = event === 'spawn' ? 220 : 900;
      if (nowMs - this.lastZombieGroanAt < gap) return;
      this.lastZombieGroanAt = nowMs;
    } else if (event === 'hit') {
      if (nowMs - this.lastZombieHitAt < 130) return;
      this.lastZombieHitAt = nowMs;
    }

    const now = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    // Special wet explosive acid-pop burst layered with real zombie death groan when Fat Bloater dies!
    if (kind === 'bloater' && event === 'death') {
      this.playSample(ctx, 'zombieVoice', {
        offset: ZOMBIE_VOICE_SEGMENTS[2].offset,
        duration: 1.15,
        playbackRate: 0.72 * jitter,
        volume: 1.0,
        reverbAmount: 0.25,
        fadeOut: 0.24,
      });
      this.playPunchOsc(ctx, 0, 0.28, 1.0, 'sine', 148 * jitter, 28, true);
      this.playNoiseBurst(ctx, 0, 0.24, 0.95, 'lowpass', 1400, 140, 1.3, true, 0.28);
      this.playNoiseBurst(ctx, 0.04, 0.48, 0.72, 'bandpass', 1750, 420, 1.8, false, 0.26);
      // Bubbling toxic acid fizzle chunks
      for (let i = 0; i < 7; i++) {
        const d = 0.05 + i * 0.062 + Math.random() * 0.025;
        const f0 = 290 + Math.random() * 380;
        this.playPunchOsc(ctx, d, 0.095, 0.4, 'sine', f0, f0 * 1.95);
      }
      this.playNoiseBurst(ctx, 0.1, 0.7, 0.46, 'highpass', 2200, 980, 1.4);
      return;
    }

    // Play the real uploaded zombie sound MP3 tailored specifically per zombie type & event!
    const rateByKind: Record<ZombieVoiceKind, number> = {
      walker: 1.0,
      runner: 1.28,
      brute: 0.76,
      bloater: 0.82,
      crawler: 1.12,
    };
    const volByKind: Record<ZombieVoiceKind, number> = {
      walker: 0.95,
      runner: 0.88,
      brute: 1.08,
      bloater: 0.98,
      crawler: 0.9,
    };
    const segIdx =
      event === 'death'
        ? 2
        : event === 'hit'
        ? 1
        : Math.floor(Math.random() * ZOMBIE_VOICE_SEGMENTS.length);
    const seg = ZOMBIE_VOICE_SEGMENTS[segIdx];
    const eventRateMul =
      event === 'hit'
        ? 1.18
        : event === 'death'
        ? 0.84
        : event === 'attack'
        ? 1.08
        : 1.0;
    const eventVolMul =
      event === 'attack'
        ? 1.12
        : event === 'death'
        ? 1.1
        : event === 'hit'
        ? 0.92
        : event === 'groan'
        ? 0.82
        : 1.0;

    const playedReal = this.playSample(ctx, 'zombieVoice', {
      offset: seg.offset,
      duration: event === 'hit' ? Math.min(0.46, seg.duration) : seg.duration,
      playbackRate: rateByKind[kind] * eventRateMul * jitter,
      volume: Math.min(1.18, volByKind[kind] * eventVolMul),
      filterType: kind === 'brute' ? 'lowpass' : kind === 'crawler' ? 'bandpass' : undefined,
      filterFreq: kind === 'brute' ? 1900 : kind === 'crawler' ? 1450 : undefined,
      reverbAmount: kind === 'brute' ? 0.3 : 0.18,
      fadeOut: event === 'hit' ? 0.1 : 0.18,
    });

    if (playedReal) {
      // Layer subtle signature material accents so each archetype still feels distinct
      if (kind === 'brute' && (event === 'spawn' || event === 'attack')) {
        this.playPunchOsc(ctx, 0.02, 0.22, 0.56, 'triangle', 96, 28, true);
        this.playNoiseBurst(ctx, 0.05, 0.09, 0.32, 'bandpass', 1850, 920, 3.2);
      } else if (kind === 'bloater' && (event === 'spawn' || event === 'groan' || event === 'hit')) {
        for (let b = 0; b < 3; b++) {
          const bf = 260 + Math.random() * 260;
          this.playPunchOsc(ctx, 0.04 + b * 0.11, 0.085, 0.3, 'sine', bf, bf * 1.8);
        }
      } else if (kind === 'crawler' && (event === 'spawn' || event === 'groan')) {
        this.playNoiseBurst(ctx, 0.08, 0.28, 0.34, 'bandpass', 1280, 640, 2.2);
      } else if (kind === 'runner' && event === 'attack') {
        this.playNoiseBurst(ctx, 0.01, 0.14, 0.44, 'highpass', 2200, 880, 1.8);
      }
      return;
    }

    // Fallback procedural vocal-tract synthesis while MP3 finishes downloading
    const profile: Record<
      ZombieVoiceKind,
      {
        f0Start: number;
        f0End: number;
        f1Start: number;
        f1End: number;
        f2Start: number;
        f2End: number;
        raspHz: number;
        raspDepth: number;
        breathFreq: number;
        breathVol: number;
        dur: number;
        vol: number;
        wave: OscillatorType;
      }
    > = {
      walker: {
        f0Start: 128,
        f0End: 74,
        f1Start: 420,
        f1End: 260,
        f2Start: 1050,
        f2End: 680,
        raspHz: 28,
        raspDepth: 18,
        breathFreq: 920,
        breathVol: 0.42,
        dur: 0.72,
        vol: 0.92,
        wave: 'sawtooth',
      },
      runner: {
        f0Start: 360,
        f0End: 215,
        f1Start: 690,
        f1End: 460,
        f2Start: 1820,
        f2End: 1250,
        raspHz: 46,
        raspDepth: 34,
        breathFreq: 2100,
        breathVol: 0.48,
        dur: 0.48,
        vol: 0.86,
        wave: 'sawtooth',
      },
      brute: {
        f0Start: 86,
        f0End: 46,
        f1Start: 310,
        f1End: 185,
        f2Start: 780,
        f2End: 480,
        raspHz: 20,
        raspDepth: 14,
        breathFreq: 560,
        breathVol: 0.46,
        dur: 0.9,
        vol: 1.05,
        wave: 'sawtooth',
      },
      bloater: {
        f0Start: 98,
        f0End: 56,
        f1Start: 340,
        f1End: 215,
        f2Start: 860,
        f2End: 520,
        raspHz: 14,
        raspDepth: 22,
        breathFreq: 720,
        breathVol: 0.44,
        dur: 0.82,
        vol: 0.96,
        wave: 'sawtooth',
      },
      crawler: {
        f0Start: 185,
        f0End: 108,
        f1Start: 510,
        f1End: 340,
        f2Start: 1380,
        f2End: 880,
        raspHz: 36,
        raspDepth: 24,
        breathFreq: 1650,
        breathVol: 0.48,
        dur: 0.6,
        vol: 0.88,
        wave: 'sawtooth',
      },
    };

    const p = profile[kind];
    let dur = p.dur;
    let pitchMul = jitter;
    let vol = p.vol;

    if (event === 'hit') {
      dur *= 0.5;
      pitchMul *= 1.24;
      vol *= 1.05;
    } else if (event === 'attack') {
      dur *= 0.82;
      pitchMul *= 1.12;
      vol *= 1.25;
    } else if (event === 'death') {
      dur *= 1.28;
      pitchMul *= 0.78;
      vol *= 1.22;
    } else if (event === 'groan') {
      dur *= 0.95;
      vol *= 0.88;
    } else if (event === 'spawn') {
      vol *= 0.95;
    }

    // Glottal oscillators (primary + octave-up presence + detuned throat harmony)
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const oscC = ctx.createOscillator();
    oscA.type = p.wave;
    oscB.type = 'sawtooth';
    oscC.type = 'triangle';
    oscA.frequency.setValueAtTime(Math.max(28, p.f0Start * pitchMul), now);
    oscA.frequency.exponentialRampToValueAtTime(Math.max(22, p.f0End * pitchMul), now + dur);
    oscB.frequency.setValueAtTime(Math.max(28, p.f0Start * pitchMul * 1.04), now);
    oscB.frequency.exponentialRampToValueAtTime(Math.max(22, p.f0End * pitchMul * 0.96), now + dur);
    // Upper throat harmonic for clear audibility on small mobile speakers
    oscC.frequency.setValueAtTime(Math.max(90, p.f0Start * pitchMul * 2.0), now);
    oscC.frequency.exponentialRampToValueAtTime(Math.max(70, p.f0End * pitchMul * 1.92), now + dur);

    // Guttural rasp vibrato LFO modulating vocal cord pitch
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(p.raspHz * (0.9 + Math.random() * 0.2), now);
    lfoGain.gain.setValueAtTime(p.raspDepth, now);
    lfo.connect(lfoGain);
    lfoGain.connect(oscA.frequency);
    lfoGain.connect(oscB.frequency);

    const chordMix = ctx.createGain();
    chordMix.gain.setValueAtTime(0.85, now);
    const oscBGain = ctx.createGain();
    oscBGain.gain.setValueAtTime(0.65, now);
    const oscCGain = ctx.createGain();
    oscCGain.gain.setValueAtTime(0.45, now);
    oscA.connect(chordMix);
    oscB.connect(oscBGain);
    oscC.connect(oscCGain);
    oscBGain.connect(chordMix);
    oscCGain.connect(chordMix);

    // Wider Q parallel vocal-tract formants preserve loudness & speech realism
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.Q.setValueAtTime(1.5, now);
    f1.frequency.setValueAtTime(p.f1Start * pitchMul, now);
    f1.frequency.exponentialRampToValueAtTime(Math.max(110, p.f1End * pitchMul), now + dur);

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.Q.setValueAtTime(1.6, now);
    f2.frequency.setValueAtTime(p.f2Start * pitchMul, now);
    f2.frequency.exponentialRampToValueAtTime(Math.max(220, p.f2End * pitchMul), now + dur);

    const env = ctx.createGain();
    const attack = event === 'hit' || event === 'attack' ? 0.02 : 0.06;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(Math.min(1.2, vol), now + attack);
    env.gain.setValueAtTime(Math.min(1.05, vol * 0.88), now + dur * 0.48);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const grit = ctx.createWaveShaper();
    grit.curve = makeGunSaturationCurve(4.2);

    chordMix.connect(f1);
    chordMix.connect(f2);
    f1.connect(grit);
    f2.connect(grit);
    grit.connect(env);
    env.connect(this.getOutput(ctx));

    if (this.reverbSend) {
      const send = ctx.createGain();
      send.gain.setValueAtTime(kind === 'brute' ? 0.34 : 0.22, now);
      env.connect(send);
      send.connect(this.reverbSend);
    }

    oscA.start(now);
    oscB.start(now);
    oscC.start(now);
    lfo.start(now);
    oscA.stop(now + dur + 0.04);
    oscB.stop(now + dur + 0.04);
    oscC.stop(now + dur + 0.04);
    lfo.stop(now + dur + 0.04);

    // Wet phlegm / breathy hiss noise layer
    this.playNoiseBurst(
      ctx,
      0.01,
      dur * 0.92,
      p.breathVol * (event === 'attack' || event === 'hit' ? 1.2 : 0.95),
      'bandpass',
      p.breathFreq * pitchMul,
      Math.max(180, p.breathFreq * 0.55),
      1.3,
      false,
      0.2
    );

    // Signature archetype acoustic accents
    if (kind === 'brute' && (event === 'spawn' || event === 'attack')) {
      this.playPunchOsc(ctx, 0.02, 0.22, 0.65, 'triangle', 98, 28, true);
      this.playNoiseBurst(ctx, 0.05, 0.1, 0.38, 'bandpass', 1850, 920, 3.2);
    } else if (kind === 'bloater' && (event === 'spawn' || event === 'groan' || event === 'hit')) {
      for (let b = 0; b < 3; b++) {
        const bf = 260 + Math.random() * 260;
        this.playPunchOsc(ctx, 0.04 + b * 0.11, 0.085, 0.36, 'sine', bf, bf * 1.8);
      }
    } else if (kind === 'crawler' && (event === 'spawn' || event === 'groan')) {
      this.playNoiseBurst(ctx, 0.08, 0.28, 0.38, 'bandpass', 1280, 640, 2.2);
    } else if (kind === 'runner' && event === 'attack') {
      this.playNoiseBurst(ctx, 0.01, 0.14, 0.52, 'highpass', 2200, 880, 1.8);
    }
  }

  /**
   * Massive terrifying multi-layered boss audio: horror horn entrance,
   * earthquake sub-bass roars, unique boss material accents, and colossal death boom.
   */
  public stopBossVoice(): void {
    if (this.bossRoarTimer !== null) {
      window.clearTimeout(this.bossRoarTimer);
      this.bossRoarTimer = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  public playBossSound(variant: BossVariant, event: BossVoiceEvent): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const nowMs = Date.now();
    if (event === 'hit') {
      if (nowMs - this.lastBossHitAt < 180) return;
      this.lastBossHitAt = nowMs;
    }

    const now = ctx.currentTime;
    const pitchBase: Record<BossVariant, number> = {
      butcher: 76,
      venom_titan: 64,
      iron_juggernaut: 58,
      dread_reaper: 112,
      apex_overlord: 52,
    };
    const f0 = pitchBase[variant];

    if (event === 'spawn') {
      // Cancel any prior boss entrance voice/timer cleanly
      this.stopBossVoice();

      // 1. DEEP MENACING SPOKEN VOICE: "WARNING! BOSS COMING!"
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          const synth = window.speechSynthesis;
          synth.cancel();
          const utter = new SpeechSynthesisUtterance('Warning! Boss coming!');
          utter.lang = 'en-US';
          utter.rate = 0.8;
          utter.pitch = variant === 'dread_reaper' ? 0.62 : 0.45;
          utter.volume = 1.0;
          const voices = synth.getVoices();
          const preferred =
            voices.find(
              (v) =>
                /en/i.test(v.lang) &&
                /male|daniel|david|george|mark|google uk english male|james|alex/i.test(v.name)
            ) || voices.find((v) => /en/i.test(v.lang));
          if (preferred) utter.voice = preferred;
          synth.speak(utter);
        } catch {
          // Graceful fallback: Web Audio layers below still hit hard!
        }
      }

      // 2. TRIPLE-STACKED INCEPTION BRASS "BWAAAM" WAR-HORN CHORD
      const hf =
        variant === 'iron_juggernaut'
          ? 73.4
          : variant === 'dread_reaper'
          ? 87.3
          : variant === 'apex_overlord'
          ? 65.4
          : variant === 'venom_titan'
          ? 69.3
          : 77.8;
      const chordRatios = [0.5, 1.0, 1.008, 1.498, 2.0];
      const hornFilter = ctx.createBiquadFilter();
      hornFilter.type = 'lowpass';
      hornFilter.Q.setValueAtTime(3.2, now);
      hornFilter.frequency.setValueAtTime(1650, now);
      hornFilter.frequency.exponentialRampToValueAtTime(260, now + 1.95);

      const hornGain = ctx.createGain();
      hornGain.gain.setValueAtTime(0.0001, now);
      hornGain.gain.linearRampToValueAtTime(0.32, now + 0.06);
      hornGain.gain.setValueAtTime(0.3, now + 1.05);
      hornGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.05);

      hornFilter.connect(hornGain);
      hornGain.connect(this.getOutput(ctx));
      if (this.reverbSend) hornGain.connect(this.reverbSend);

      chordRatios.forEach((ratio, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx === 0 ? 'square' : 'sawtooth';
        osc.frequency.setValueAtTime(hf * ratio, now);
        osc.frequency.exponentialRampToValueAtTime(hf * ratio * 0.84, now + 1.95);
        osc.connect(hornFilter);
        osc.start(now);
        osc.stop(now + 2.1);
      });

      // 3. TWIN DISTANT EMERGENCY RAID SIREN WAILS
      const sirenOsc = ctx.createOscillator();
      const sirenGain = ctx.createGain();
      const sirenFilt = ctx.createBiquadFilter();
      sirenOsc.type = 'sawtooth';
      sirenOsc.frequency.setValueAtTime(360, now);
      sirenOsc.frequency.exponentialRampToValueAtTime(790, now + 0.55);
      sirenOsc.frequency.exponentialRampToValueAtTime(390, now + 1.08);
      sirenOsc.frequency.exponentialRampToValueAtTime(840, now + 1.62);
      sirenOsc.frequency.exponentialRampToValueAtTime(320, now + 2.1);
      sirenFilt.type = 'bandpass';
      sirenFilt.frequency.setValueAtTime(920, now);
      sirenFilt.Q.setValueAtTime(2.4, now);
      sirenGain.gain.setValueAtTime(0.0001, now);
      sirenGain.gain.linearRampToValueAtTime(0.22, now + 0.12);
      sirenGain.gain.setValueAtTime(0.2, now + 1.5);
      sirenGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.12);
      sirenOsc.connect(sirenFilt);
      sirenFilt.connect(sirenGain);
      sirenGain.connect(this.getOutput(ctx));
      if (this.reverbSend) sirenGain.connect(this.reverbSend);
      sirenOsc.start(now);
      sirenOsc.stop(now + 2.15);

      // 4. COLOSSAL EARTHQUAKE SUB-BASS DROP + TWIN TITAN FOOTSTEP STOMPS
      this.playPunchOsc(ctx, 0, 0.72, 1.0, 'sine', 112, 20, true);
      this.playNoiseBurst(ctx, 0, 0.58, 0.85, 'lowpass', 950, 95, 1.0, true, 0.42);
      // Heavy stomping footsteps as the boss approaches!
      this.playPunchOsc(ctx, 0.68, 0.42, 0.96, 'sine', 92, 24, true);
      this.playNoiseBurst(ctx, 0.68, 0.34, 0.65, 'lowpass', 620, 80, 0.9, true, 0.3);
      this.playPunchOsc(ctx, 1.32, 0.46, 1.0, 'sine', 84, 22, true);
      this.playNoiseBurst(ctx, 1.32, 0.38, 0.72, 'lowpass', 580, 75, 0.9, true, 0.32);

      // 5. METALLIC DOOM WAR-GONG / ANVIL CRASH
      [520, 778, 1218, 1790].forEach((freq, i) => {
        const gOsc = ctx.createOscillator();
        const gGain = ctx.createGain();
        gOsc.type = i % 2 === 0 ? 'triangle' : 'sine';
        gOsc.frequency.setValueAtTime(freq, now);
        gGain.gain.setValueAtTime(0.0001, now);
        gGain.gain.linearRampToValueAtTime(0.18 / (i + 1), now + 0.012);
        gGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.65 - i * 0.22);
        gOsc.connect(gGain);
        gGain.connect(this.getOutput(ctx));
        if (this.reverbSend) gGain.connect(this.reverbSend);
        gOsc.start(now);
        gOsc.stop(now + 1.7);
      });

      // 6. TITAN MONSTER ROAR entering right after "BOSS COMING!" finishes
      this.bossRoarTimer = window.setTimeout(() => {
        this.bossRoarTimer = null;
        this.playBossSound(variant, 'roar');
      }, 1250);
      return;
    }

    if (event === 'death') {
      // Colossal boss annihilation boom + deep real zombie death howl + cascading debris
      this.playSample(ctx, 'zombieVoice', {
        offset: ZOMBIE_VOICE_SEGMENTS[2].offset,
        duration: ZOMBIE_VOICE_SEGMENTS[2].duration,
        playbackRate: variant === 'dread_reaper' ? 0.74 : variant === 'apex_overlord' ? 0.54 : 0.6,
        volume: 1.18,
        reverbAmount: 0.42,
        fadeOut: 0.32,
      });
      this.playPunchOsc(ctx, 0, 0.68, 1.0, 'sine', 120, 22, true);
      this.playNoiseBurst(ctx, 0, 0.85, 0.98, 'lowpass', 1800, 120, 1.0, true, 0.48);
      this.playNoiseBurst(ctx, 0.14, 0.9, 0.64, 'bandpass', 1200, 260, 1.4, false, 0.4);
      return;
    }

    // Play deep titan-pitched real uploaded zombie MP3 for Boss roar / attack / hit!
    const bossRate: Record<BossVariant, number> = {
      butcher: 0.68,
      venom_titan: 0.62,
      iron_juggernaut: 0.58,
      dread_reaper: 0.86,
      apex_overlord: 0.54,
    };
    const bSegIdx = event === 'hit' ? 1 : event === 'roar' ? 2 : 0;
    const bSeg = ZOMBIE_VOICE_SEGMENTS[bSegIdx];
    const bossSamplePlayed = this.playSample(ctx, 'zombieVoice', {
      offset: bSeg.offset,
      duration: event === 'hit' ? 0.52 : bSeg.duration,
      playbackRate: bossRate[variant] * (event === 'hit' ? 1.14 : 1.0),
      volume: event === 'hit' ? 1.0 : 1.2,
      reverbAmount: 0.38,
      fadeOut: event === 'hit' ? 0.12 : 0.22,
    });

    if (bossSamplePlayed) {
      // Sub-bass monster punch + boss material accent under the real zombie MP3
      if (event !== 'hit') {
        this.playPunchOsc(ctx, 0, 0.42, 0.72, 'sine', 88, 26, true);
      }
      if (variant === 'butcher' && event !== 'hit') {
        this.playNoiseBurst(ctx, 0.02, 0.22, 0.45, 'highpass', 2600, 1200, 3.5);
      } else if (variant === 'venom_titan') {
        for (let i = 0; i < 4; i++) {
          const bf = 240 + Math.random() * 280;
          this.playPunchOsc(ctx, 0.04 + i * 0.09, 0.09, 0.36, 'sine', bf, bf * 1.9);
        }
      } else if (variant === 'iron_juggernaut') {
        this.playPunchOsc(ctx, 0, 0.22, 0.68, 'triangle', 108, 34, true);
        this.playNoiseBurst(ctx, 0.03, 0.14, 0.44, 'bandpass', 2100, 880, 4.5);
      } else if (variant === 'dread_reaper') {
        this.playNoiseBurst(ctx, 0.01, 0.55, 0.42, 'bandpass', 2300, 740, 2.2);
      } else if (variant === 'apex_overlord') {
        this.playPunchOsc(ctx, 0, 0.35, 0.85, 'sine', 88, 22, true);
        this.playNoiseBurst(ctx, 0.02, 0.35, 0.48, 'bandpass', 1650, 420, 1.5);
      }
      return;
    }

    // Fallback roar / attack / hit heavy multi-oscillator titan growl while MP3 decodes
    const dur = event === 'hit' ? 0.34 : event === 'attack' ? 0.68 : 1.02;
    const vol = event === 'hit' ? 0.78 : event === 'attack' ? 1.05 : 1.0;

    const a = ctx.createOscillator();
    const b = ctx.createOscillator();
    const c = ctx.createOscillator();
    a.type = 'sawtooth';
    b.type = 'sawtooth';
    c.type = 'square';
    a.frequency.setValueAtTime(f0 * (event === 'hit' ? 1.3 : 1.1), now);
    a.frequency.exponentialRampToValueAtTime(Math.max(24, f0 * 0.58), now + dur);
    b.frequency.setValueAtTime(f0 * 1.045 * (event === 'hit' ? 1.3 : 1.1), now);
    b.frequency.exponentialRampToValueAtTime(Math.max(24, f0 * 0.55), now + dur);
    c.frequency.setValueAtTime(f0 * 2.02, now);
    c.frequency.exponentialRampToValueAtTime(Math.max(55, f0 * 1.12), now + dur);

    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.Q.setValueAtTime(2.6, now);
    filt.frequency.setValueAtTime(variant === 'dread_reaper' ? 2100 : 1450, now);
    filt.frequency.exponentialRampToValueAtTime(340, now + dur);

    const grit = ctx.createWaveShaper();
    grit.curve = makeGunSaturationCurve(5.5);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(vol, now + 0.045);
    env.gain.setValueAtTime(vol * 0.85, now + dur * 0.5);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    a.connect(filt);
    b.connect(filt);
    c.connect(filt);
    filt.connect(grit);
    grit.connect(env);
    env.connect(this.getOutput(ctx));
    if (this.reverbSend) {
      const s = ctx.createGain();
      s.gain.setValueAtTime(0.36, now);
      env.connect(s);
      s.connect(this.reverbSend);
    }
    a.start(now);
    b.start(now);
    c.start(now);
    a.stop(now + dur + 0.04);
    b.stop(now + dur + 0.04);
    c.stop(now + dur + 0.04);

    // Boss material signature layer
    if (variant === 'butcher' && event !== 'hit') {
      this.playNoiseBurst(ctx, 0.02, 0.22, 0.45, 'highpass', 2600, 1200, 3.5);
    } else if (variant === 'venom_titan') {
      for (let i = 0; i < 4; i++) {
        const bf = 240 + Math.random() * 280;
        this.playPunchOsc(ctx, 0.04 + i * 0.09, 0.09, 0.36, 'sine', bf, bf * 1.9);
      }
    } else if (variant === 'iron_juggernaut') {
      this.playPunchOsc(ctx, 0, 0.22, 0.68, 'triangle', 108, 34, true);
      this.playNoiseBurst(ctx, 0.03, 0.14, 0.44, 'bandpass', 2100, 880, 4.5);
    } else if (variant === 'dread_reaper') {
      this.playNoiseBurst(ctx, 0.01, dur * 0.85, 0.42, 'bandpass', 2300, 740, 2.2);
    } else if (variant === 'apex_overlord') {
      this.playPunchOsc(ctx, 0, 0.35, 0.85, 'sine', 88, 22, true);
      this.playNoiseBurst(ctx, 0.02, 0.35, 0.48, 'bandpass', 1650, 420, 1.5);
    }
  }

  /** Triumphant level-clear brass fanfare played when a Boss falls & next Level opens. */
  public playLevelClear(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [392, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const delay = i * 0.09;
      this.playTone(freq, i === notes.length - 1 ? 0.68 : 0.22, 'triangle', 0.28, delay);
      this.playTone(freq * 0.5, i === notes.length - 1 ? 0.68 : 0.22, 'sawtooth', 0.1, delay);
    });
  }

  /** Metallic grenade safety pin pull + spoon click. */
  public playPinPull(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playNoiseBurst(ctx, 0, 0.045, 0.24, 'bandpass', 4200, 2600, 4.2);
    this.playPunchOsc(ctx, 0.015, 0.032, 0.18, 'triangle', 3100, 1400);
    this.playNoiseBurst(ctx, 0.06, 0.055, 0.2, 'highpass', 3600, 2200, 1.8);
  }

  /** Air whoosh when throwing a frag bomb or smoke canister. */
  public playThrowWhoosh(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playNoiseBurst(ctx, 0.01, 0.19, 0.34, 'bandpass', 1900, 420, 1.4, false, 0.08);
    this.playPunchOsc(ctx, 0.01, 0.12, 0.14, 'sine', 240, 95);
  }

  /** Hollow metallic canister bounce clink on floor/concrete. */
  public playGrenadeBounce(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    [0, 0.14].forEach((offset, i) => {
      const vol = i === 0 ? 0.24 : 0.13;
      this.playNoiseBurst(ctx, offset, 0.032, vol, 'bandpass', 2400 - i * 350, 1200, 5.5);
      this.playPunchOsc(ctx, offset, 0.04, vol * 0.85, 'triangle', 1120 - i * 160, 420);
    });
  }

  /** Short crisp warning beep during grenade fuse countdown. */
  public playFragFuseBeep(urgent = false): void {
    if (!this.sfxEnabled) return;
    this.playTone(urgent ? 1850 : 1280, 0.055, 'square', urgent ? 0.14 : 0.09, 0);
  }

  /** Massive realistic M67 Frag Grenade boom: saturated sub-shockwave, pressure crack, rolling echo, shrapnel rain & crackling fire tail. */
  public playFragExplosion(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getGunOutput(ctx);

    // 1) Saturated WaveShaper shockwave sub-bass punch (chest-thumping real bomb weight!)
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 255 - 1;
      curve[i] = Math.tanh(x * 2.8);
    }
    shaper.curve = curve;

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.95, now + 0.008);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);

    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(148, now);
    subOsc.frequency.exponentialRampToValueAtTime(19, now + 0.72);

    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(215, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(34, now + 0.42);

    subOsc.connect(shaper);
    bodyOsc.connect(shaper);
    shaper.connect(subGain);
    subGain.connect(out);
    subOsc.start(now);
    bodyOsc.start(now);
    subOsc.stop(now + 0.82);
    bodyOsc.stop(now + 0.46);

    // 2) Blinding supersonic blast crack transient
    this.playNoiseBurst(ctx, 0, 0.16, 0.98, 'bandpass', 3100, 420, 0.75, true, 0.65);
    this.playNoiseBurst(ctx, 0, 0.09, 0.72, 'highpass', 1800, 620, 0.9, true, 0.35);

    // 3) Heavy roaring explosion body + rolling street/canyon echo
    this.playNoiseBurst(ctx, 0.015, 1.25, 0.96, 'lowpass', 1240, 92, 0.85, true, 0.75);
    this.playNoiseBurst(ctx, 0.12, 1.85, 0.68, 'lowpass', 460, 52, 1.0, true, 0.82);
    // Distant delayed blast reflection echo
    this.playNoiseBurst(ctx, 0.24, 1.55, 0.38, 'bandpass', 680, 115, 1.25, false, 0.85);

    // 4) Sustained roaring fire & sizzling ground flame bed (~2.1s)
    this.playNoiseBurst(ctx, 0.16, 2.05, 0.28, 'bandpass', 880, 260, 0.65, false, 0.32);
    this.playNoiseBurst(ctx, 0.28, 1.8, 0.18, 'highpass', 1650, 920, 0.7, false, 0.22);

    // 5) Sharp flying shrapnel whizz + falling concrete debris rain
    for (let i = 0; i < 10; i++) {
      const t = 0.14 + i * 0.085 + Math.random() * 0.06;
      this.playNoiseBurst(
        ctx,
        t,
        0.032 + Math.random() * 0.035,
        0.26 * (1 - i * 0.075),
        'bandpass',
        2600 + Math.random() * 2400,
        950 + Math.random() * 600,
        3.4,
        false,
        0.28
      );
      if (i < 5) {
        // Metallic/concrete crackle fire pop
        this.playPunchOsc(ctx, t + 0.02, 0.028, 0.09 * (1 - i * 0.14), 'triangle', 1600 + Math.random() * 900, 380);
      }
    }

    // 6) Faint subtle ear-ring concussion tail (realistic close-range blast touch)
    const ring = ctx.createOscillator();
    const ringGain = ctx.createGain();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(3420, now + 0.05);
    ringGain.gain.setValueAtTime(0.0001, now + 0.05);
    ringGain.gain.linearRampToValueAtTime(0.022, now + 0.16);
    ringGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
    ring.connect(ringGain);
    ringGain.connect(this.getOutput(ctx));
    ring.start(now + 0.05);
    ring.stop(now + 1.4);
  }

  /** Realistic M18 smoke gas canister: striker pop, thermal ignition flare & long LFO-swept pressurized gas hiss (~7.8s). */
  public playSmokePopAndHiss(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutput(ctx);

    // 1) Metallic cap pop + ignition flare thud
    this.playPunchOsc(ctx, 0, 0.095, 0.58, 'triangle', 480, 88, true);
    this.playNoiseBurst(ctx, 0, 0.11, 0.62, 'bandpass', 3200, 880, 1.9, false, 0.3);
    // Tiny metal canister roll clink settling on ground
    this.playPunchOsc(ctx, 0.09, 0.04, 0.16, 'triangle', 1520, 640);
    this.playNoiseBurst(ctx, 0.09, 0.035, 0.14, 'bandpass', 3800, 2100, 5.2);

    // 2) Long continuous pressurized venting gas hiss (looped noise buffer + LFO nozzle flutter!)
    const totalDur = 7.8;
    const noiseBuf = this.getNoiseBuffer(ctx);

    const hissA = ctx.createBufferSource();
    hissA.buffer = noiseBuf;
    hissA.loop = true;

    const bpA = ctx.createBiquadFilter();
    bpA.type = 'bandpass';
    bpA.frequency.setValueAtTime(2650, now + 0.03);
    bpA.frequency.linearRampToValueAtTime(1950, now + totalDur);
    bpA.Q.setValueAtTime(0.85, now + 0.03);

    const gainA = ctx.createGain();
    gainA.gain.setValueAtTime(0.0001, now + 0.03);
    gainA.gain.linearRampToValueAtTime(0.36, now + 0.24);
    gainA.gain.setValueAtTime(0.32, now + 2.8);
    gainA.gain.linearRampToValueAtTime(0.24, now + 5.2);
    gainA.gain.exponentialRampToValueAtTime(0.0001, now + totalDur);

    // Subtle LFO modulating filter frequency so gas sounds alive & turbulent instead of flat static
    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(3.2, now);
    lfoDepth.gain.setValueAtTime(520, now);
    lfo.connect(lfoDepth);
    lfoDepth.connect(bpA.frequency);

    // Secondary high-pressure bright air steam whistle hiss
    const hissB = ctx.createBufferSource();
    hissB.buffer = noiseBuf;
    hissB.loop = true;

    const hpB = ctx.createBiquadFilter();
    hpB.type = 'highpass';
    hpB.frequency.setValueAtTime(3400, now + 0.05);
    hpB.frequency.linearRampToValueAtTime(2150, now + totalDur);

    const gainB = ctx.createGain();
    gainB.gain.setValueAtTime(0.0001, now + 0.05);
    gainB.gain.linearRampToValueAtTime(0.21, now + 0.2);
    gainB.gain.exponentialRampToValueAtTime(0.09, now + 4.8);
    gainB.gain.exponentialRampToValueAtTime(0.0001, now + totalDur);

    // Low turbulent rush body underneath the hiss
    this.playNoiseBurst(ctx, 0.04, 4.4, 0.18, 'bandpass', 780, 420, 0.9, false, 0.26);

    hissA.connect(bpA);
    bpA.connect(gainA);
    gainA.connect(out);
    if (this.reverbSend) {
      const send = ctx.createGain();
      send.gain.setValueAtTime(0.22, now);
      gainA.connect(send);
      send.connect(this.reverbSend);
    }

    hissB.connect(hpB);
    hpB.connect(gainB);
    gainB.connect(out);

    lfo.start(now);
    hissA.start(now + 0.03, Math.random() * 0.3);
    hissB.start(now + 0.05, Math.random() * 0.3);

    lfo.stop(now + totalDur + 0.05);
    hissA.stop(now + totalDur + 0.06);
    hissB.stop(now + totalDur + 0.06);

    // Final dying sputter puffs as chemical charge finishes burning
    for (let p = 0; p < 3; p++) {
      this.playNoiseBurst(ctx, 5.4 + p * 0.55, 0.26, 0.09 - p * 0.02, 'bandpass', 2200 - p * 300, 950, 1.4);
    }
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

  private playOutcomeStinger(key: 'youWin' | 'youLose', volume = 0.26): void {
    if (key === 'youWin') {
      [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
        this.playTone(n, i === 3 ? 0.65 : 0.2, 'triangle', volume, i * 0.095);
        this.playTone(n * 0.5, i === 3 ? 0.65 : 0.2, 'sine', volume * 0.5, i * 0.095);
      });
    } else {
      this.playTone(293.66, 0.28, 'sawtooth', volume * 0.72, 0, 196);
      this.playTone(196, 0.34, 'triangle', volume * 0.85, 0.18, 130.81);
      this.playTone(130.81, 0.62, 'sawtooth', volume * 0.75, 0.36, 73.42);
    }
  }

  private playOutcomeClip(key: 'youWin' | 'youLose', offset: number, duration: number): void {
    if (!this.sfxEnabled) return;
    const nowMs = Date.now();
    if (nowMs - this.lastOutcomeAt < 700) return;
    this.lastOutcomeAt = nowMs;

    const ctx = this.ensureContext();
    if (ctx) {
      const played = this.playSample(ctx, key, {
        offset,
        duration,
        fadeOut: 0.14,
        volume: 1.0,
        playbackRate: 1.0,
        bypassCompressor: true,
      });
      if (played) {
        // Subtle harmonic bed makes win/lose unmistakably loud & punchy
        this.playOutcomeStinger(key, 0.11);
        return;
      }
    }

    // Immediate procedural win/lose stinger guarantees sound even before MP3 decode finishes
    this.playOutcomeStinger(key, 0.32);

    // Also attempt real uploaded MP3 via HTMLAudio
    if (typeof Audio !== 'undefined') {
      try {
        const audio = new Audio(SAMPLE_URLS[key]);
        audio.volume = 0.95;
        audio.currentTime = offset;
        void audio.play().catch(() => {});
        window.setTimeout(() => {
          try {
            audio.pause();
          } catch {
            // ignore
          }
        }, duration * 1000 + 250);
      } catch {
        // ignore audio construction error
      }
    }
  }

  public playVictory(): void {
    // Skips 736ms leading silence in you-win-meme_63de5472.mp3
    this.playOutcomeClip('youWin', 0.71, 1.55);
  }

  public playDefeat(): void {
    // tekken-3-you-lose_a4f4613e.mp3 starts immediately at 0.0s and finishes by 1.23s
    this.playOutcomeClip('youLose', 0, 1.4);
  }

  public playRoundEnd(): void {
    this.playDefeat();
  }

  public playFireballLaunch(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Ignition puff + roaring flame throw
    this.playNoiseBurst(ctx, 0, 0.28, 0.48, 'bandpass', 540, 1450, 1.3, false, 0.14);
    this.playNoiseBurst(ctx, 0.04, 0.22, 0.34, 'lowpass', 320, 120, 0.9);
    this.playPunchOsc(ctx, 0, 0.18, 0.42, 'sawtooth', 145, 72, true);
  }

  public playFireballDodge(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Crisp Doppler air swoosh as fireball flies harmlessly past
    this.playNoiseBurst(ctx, 0, 0.22, 0.36, 'bandpass', 1800, 380, 1.8);
    this.playTone(520, 0.14, 'sine', 0.12, 0, 220);
  }

  public playFireballHit(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Heavy blazing impact boom + crisp flame sizzle
    this.playPunchOsc(ctx, 0, 0.24, 0.9, 'sine', 120, 28, true);
    this.playNoiseBurst(ctx, 0, 0.34, 0.85, 'lowpass', 1100, 160, 0.9, true, 0.24);
    this.playNoiseBurst(ctx, 0.05, 0.46, 0.48, 'highpass', 2400, 980, 1.4);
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
