// Procedural 60fps Canvas VFX engine for realistic M67 explosions, layered burning ground fire (aago),
// fire-underlit soot smoke columns, and dense volumetric GREEN poison gas clouds (poison dhuwa).

export interface FxTextureAtlas {
  poisonLight: HTMLCanvasElement;
  poisonMid: HTMLCanvasElement;
  poisonDark: HTMLCanvasElement;
  soot: HTMLCanvasElement;
  sootLit: HTMLCanvasElement;
  smokeLight: HTMLCanvasElement;
  smokeDark: HTMLCanvasElement;
  fireCore: HTMLCanvasElement;
  flameTongueA: HTMLCanvasElement;
  flameTongueB: HTMLCanvasElement;
  emberGlow: HTMLCanvasElement;
  poisonGlow: HTMLCanvasElement;
  craterScorch: HTMLCanvasElement;
}

interface CloudParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  grow: number;
  rot: number;
  vRot: number;
  age: number;
  life: number;
  maxAlpha: number;
  drag: number;
  buoyancy: number;
  tex:
    | 'poisonLight'
    | 'poisonMid'
    | 'poisonDark'
    | 'soot'
    | 'sootLit'
    | 'smokeLight'
    | 'smokeDark'
    | 'fireCore'
    | 'flameTongueA'
    | 'flameTongueB';
  additive?: boolean;
  stretchY?: number;
  wobblePhase: number;
  wobbleFreq: number;
  wobbleAmp: number;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: string;
  gravity: number;
  drag: number;
  streak: boolean;
  wobblePhase: number;
}

interface PoisonBubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  age: number;
  life: number;
  wobblePhase: number;
}

interface DebrisParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  age: number;
  life: number;
  color: string;
  bounced: boolean;
}

interface ExplosionEmitter {
  id: number;
  startedAtMs: number;
  clouds: CloudParticle[];
  sparks: SparkParticle[];
  debris: DebrisParticle[];
  fireAcc: number;
  coreAcc: number;
  sootAcc: number;
  sparkAcc: number;
  flareTimer: number;
  seeded: boolean;
}

interface SmokeEmitter {
  id: number;
  startedAtMs: number;
  endsAtMs: number;
  clouds: CloudParticle[];
  motes: SparkParticle[];
  bubbles: PoisonBubble[];
  mainAcc: number;
  jetAcc: number;
  skirtAcc: number;
  moteAcc: number;
  bubbleAcc: number;
  seeded: boolean;
}

interface TrailState {
  lastX: number;
  lastY: number;
  acc: number;
}

export const FRAG_EXPLOSION_VISUAL_MS = 5600;

function hash2(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, seed: number, octaves = 4): number {
  let value = 0;
  let amp = 0.52;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * valueNoise(x * freq, y * freq, seed + i * 19.3);
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }
  return value / norm;
}

function makeCloudSprite(
  size: number,
  seed: number,
  topRgb: [number, number, number],
  midRgb: [number, number, number],
  botRgb: [number, number, number],
  edgeSoftness = 0.96,
  contrast = 1.32
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const half = size * 0.5;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const nx = (px - half) / half;
      const ny = (py - half) / half;
      const dist = Math.hypot(nx, ny);
      if (dist >= 1) continue;

      // Double-warped domain fBM for rich billowing gas/smoke folds
      const warpX = fbm(nx * 2.3 + 4.1, ny * 2.3 - 1.7, seed + 3, 3) - 0.5;
      const warpY = fbm(nx * 2.3 - 2.3, ny * 2.3 + 3.4, seed + 9, 3) - 0.5;
      const n = fbm((nx + warpX * 0.72) * 2.9 + 3.2, (ny + warpY * 0.72) * 2.9 + 1.8, seed, 4);

      const radial = Math.max(0, 1 - Math.pow(dist / edgeSoftness, 1.82));
      const sculpted = Math.max(0, (n - 0.17) * contrast);
      const alpha = Math.max(0, Math.min(1, radial * Math.min(1, sculpted * 1.48) * (0.44 + 0.76 * n)));
      if (alpha <= 0.004) continue;

      // Directional 3-point self-shadowing (top-left bright crest, bottom-right deep core shadow)
      const lightSample = Math.max(0, Math.min(1, 0.56 - ny * 0.42 - nx * 0.18 + (n - 0.5) * 0.58));
      let r: number;
      let g: number;
      let b: number;
      if (lightSample > 0.5) {
        const t = (lightSample - 0.5) / 0.5;
        r = midRgb[0] + (topRgb[0] - midRgb[0]) * t;
        g = midRgb[1] + (topRgb[1] - midRgb[1]) * t;
        b = midRgb[2] + (topRgb[2] - midRgb[2]) * t;
      } else {
        const t = lightSample / 0.5;
        r = botRgb[0] + (midRgb[0] - botRgb[0]) * t;
        g = botRgb[1] + (midRgb[1] - botRgb[1]) * t;
        b = botRgb[2] + (midRgb[2] - botRgb[2]) * t;
      }

      const idx = (py * size + px) * 4;
      d[idx] = Math.round(r);
      d[idx + 1] = Math.round(g);
      d[idx + 2] = Math.round(b);
      d[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function makeFireCoreSprite(size: number, seed: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const half = size * 0.5;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const nx = (px - half) / half;
      const ny = (py - half) / half;
      const dist = Math.hypot(nx, ny);
      if (dist >= 1) continue;

      const wx = fbm(nx * 2.9 + 1.4, ny * 2.9 - 2.1, seed + 11, 3) - 0.5;
      const wy = fbm(nx * 2.9 - 3.2, ny * 2.9 + 1.9, seed + 23, 3) - 0.5;
      const n = fbm((nx + wx * 0.78) * 3.2 + 5, (ny + wy * 0.78) * 3.2 + 5, seed, 4);

      const radial = Math.max(0, 1 - Math.pow(dist, 1.52));
      const heat = Math.max(0, Math.min(1, radial * (0.56 + n * 0.98)));
      if (heat <= 0.02) continue;

      // High-contrast photographic blackbody ramp: deep red -> fiery orange -> bright gold -> white hot
      let r = 255;
      let g = 0;
      let b = 0;
      if (heat > 0.78) {
        const t = (heat - 0.78) / 0.22;
        r = 255;
        g = 240 + 15 * t;
        b = 152 + 103 * t;
      } else if (heat > 0.46) {
        const t = (heat - 0.46) / 0.32;
        r = 255;
        g = 122 + 118 * t;
        b = 14 + 138 * t;
      } else {
        const t = heat / 0.46;
        r = 148 + 107 * t;
        g = 20 + 102 * t;
        b = 2 + 12 * t;
      }

      const idx = (py * size + px) * 4;
      d[idx] = Math.round(r);
      d[idx + 1] = Math.round(g);
      d[idx + 2] = Math.round(b);
      d[idx + 3] = Math.round(Math.min(1, heat * 1.18) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function makeFlameTongueSprite(w: number, h: number, seed: number, lean = 0.0): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const img = ctx.createImageData(w, h);
  const d = img.data;

  for (let py = 0; py < h; py++) {
    const v = 1 - py / h; // 0 = base, 1 = tip
    // Sharp organic flame tear shape tapering into flickering wisps at top
    const halfWidth = Math.max(0.05, Math.sin(Math.pow(v, 0.52) * Math.PI) * 0.47 + (1 - v) * 0.16);
    for (let px = 0; px < w; px++) {
      const u = (px / w) * 2 - 1;
      const sway =
        lean * v * v +
        (fbm(v * 4.2 + 1.2, u * 2.1 + 2.4, seed + 7, 3) - 0.5) * (0.3 + v * 0.62);
      const dx = Math.abs(u - sway) / halfWidth;
      if (dx >= 1.22) continue;

      const n = fbm(u * 3.1 + 2.1, v * 4.6 + 1.3, seed, 4);
      const body = Math.max(0, 1 - dx * dx);
      const tipFade = Math.max(0, 1 - Math.pow(v, 1.32));
      const baseFade = Math.min(1, v * 6.8);
      const heat = Math.max(
        0,
        Math.min(1, body * (0.56 + n * 0.92) * (0.36 + tipFade * 0.9) * baseFade)
      );
      if (heat <= 0.025) continue;

      let r = 255;
      let g = 0;
      let b = 0;
      if (heat > 0.72) {
        const t = (heat - 0.72) / 0.28;
        r = 255;
        g = 236 + 19 * t;
        b = 134 + 121 * t;
      } else if (heat > 0.4) {
        const t = (heat - 0.4) / 0.32;
        r = 255;
        g = 104 + 132 * t;
        b = 10 + 124 * t;
      } else {
        const t = heat / 0.4;
        r = 152 + 103 * t;
        g = 16 + 88 * t;
        b = 2 + 8 * t;
      }

      const idx = (py * w + px) * 4;
      d[idx] = Math.round(r);
      d[idx + 1] = Math.round(g);
      d[idx + 2] = Math.round(b);
      d[idx + 3] = Math.round(Math.min(1, heat * 1.2 * tipFade + heat * 0.22) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function makeRadialGlowSprite(
  size: number,
  c0: string,
  c1: string,
  c2: string,
  c3: string
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const half = size * 0.5;
  const g = ctx.createRadialGradient(half, half, 0, half, half, half);
  g.addColorStop(0, c0);
  g.addColorStop(0.28, c1);
  g.addColorStop(0.6, c2);
  g.addColorStop(1, c3);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

function makeCraterScorchSprite(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const hw = w * 0.5;
  const hh = h * 0.5;

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const nx = (px - hw) / hw;
      const ny = (py - hh) / hh;
      const dist = Math.hypot(nx, ny);
      if (dist >= 1) continue;
      const n = fbm(nx * 4.4 + 3.2, ny * 4.4 + 1.5, 91, 4);
      const jagged = dist + (n - 0.5) * 0.28;
      if (jagged >= 1) continue;
      const alpha = Math.max(0, Math.min(0.96, (1 - Math.pow(jagged, 1.45)) * (0.72 + n * 0.44)));
      const shade = Math.round(9 + (1 - Math.max(0, 1 - dist * 1.18)) * 44 + n * 16);
      const idx = (py * w + px) * 4;
      d[idx] = shade + 7;
      d[idx + 1] = shade;
      d[idx + 2] = Math.max(0, shade - 4);
      d[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

let cachedAtlas: FxTextureAtlas | null = null;
export function getFxTextureAtlas(): FxTextureAtlas {
  if (cachedAtlas) return cachedAtlas;
  cachedAtlas = {
    // Rich volumetric toxic biohazard GREEN poison gas sprites (3-point shaded!)
    poisonLight: makeCloudSprite(128, 17, [217, 255, 134], [134, 239, 102], [44, 152, 68], 0.96, 1.34),
    poisonMid: makeCloudSprite(128, 43, [163, 230, 88], [74, 188, 72], [22, 92, 42], 0.96, 1.36),
    poisonDark: makeCloudSprite(128, 71, [74, 148, 66], [28, 92, 42], [10, 42, 22], 0.95, 1.34),
    // Realistic fire smoke (dark charcoal + warm fire-underlit orange soot!)
    soot: makeCloudSprite(128, 103, [86, 78, 70], [38, 33, 30], [14, 12, 11], 0.94, 1.38),
    sootLit: makeCloudSprite(128, 119, [255, 158, 66], [122, 54, 24], [32, 20, 16], 0.94, 1.3),
    smokeLight: makeCloudSprite(128, 29, [238, 244, 250], [196, 206, 218], [128, 142, 160], 0.95, 1.24),
    smokeDark: makeCloudSprite(128, 61, [148, 156, 164], [92, 96, 102], [42, 42, 46], 0.95, 1.28),
    // Photographic fire & licking dual-sway flames
    fireCore: makeFireCoreSprite(128, 131),
    flameTongueA: makeFlameTongueSprite(96, 152, 157, 0.24),
    flameTongueB: makeFlameTongueSprite(96, 152, 211, -0.22),
    emberGlow: makeRadialGlowSprite(
      48,
      'rgba(255,255,245,1)',
      'rgba(254,224,102,0.92)',
      'rgba(249,115,22,0.52)',
      'rgba(234,88,12,0)'
    ),
    poisonGlow: makeRadialGlowSprite(
      48,
      'rgba(236,252,203,1)',
      'rgba(163,230,53,0.92)',
      'rgba(34,197,94,0.48)',
      'rgba(21,128,61,0)'
    ),
    craterScorch: makeCraterScorchSprite(216, 104),
  };
  return cachedAtlas;
}

export class RealFireSmokeEngine {
  private explosions = new Map<number, ExplosionEmitter>();
  private smokes = new Map<number, SmokeEmitter>();
  private trails = new Map<number, TrailState>();
  private trailClouds: Array<CloudParticle & { sx: number; sy: number }> = [];
  private trailSparks: Array<SparkParticle & { sx: number; sy: number }> = [];
  private lastTickMs = 0;

  public reset(): void {
    this.explosions.clear();
    this.smokes.clear();
    this.trails.clear();
    this.trailClouds = [];
    this.trailSparks = [];
  }

  public emitFlightTrail(
    id: number,
    kind: 'frag' | 'smoke',
    sx: number,
    sy: number,
    waitingFuse: boolean,
    scale: number,
    dt: number
  ): void {
    let tr = this.trails.get(id);
    if (!tr) {
      tr = { lastX: sx, lastY: sy, acc: 0 };
      this.trails.set(id, tr);
    }
    tr.acc += dt;
    const interval = waitingFuse ? 0.04 : kind === 'smoke' ? 0.02 : 0.03;
    if (tr.acc >= interval) {
      tr.acc = 0;
      if (waitingFuse && kind === 'frag') {
        for (let i = 0; i < 2; i++) {
          const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.9;
          const spd = 52 + Math.random() * 88;
          this.trailSparks.push({
            sx,
            sy: sy - 8 * scale,
            x: 0,
            y: 0,
            vx: Math.cos(ang) * spd * scale,
            vy: Math.sin(ang) * spd * scale,
            age: 0,
            life: 0.22 + Math.random() * 0.16,
            size: 2.3 * scale,
            color: i === 0 ? '#fef08a' : '#fb923c',
            gravity: 250,
            drag: 0.92,
            streak: true,
            wobblePhase: Math.random() * 6.28,
          });
        }
        this.trailClouds.push({
          sx,
          sy: sy - 10 * scale,
          x: 0,
          y: 0,
          vx: (Math.random() - 0.5) * 14,
          vy: -26 - Math.random() * 18,
          size: 16 * scale,
          grow: 24 * scale,
          rot: Math.random() * 6.28,
          vRot: (Math.random() - 0.5) * 1.6,
          age: 0,
          life: 0.56 + Math.random() * 0.26,
          maxAlpha: 0.44,
          drag: 0.94,
          buoyancy: -18,
          tex: 'smokeLight',
          wobblePhase: Math.random() * 6.28,
          wobbleFreq: 3,
          wobbleAmp: 6,
        });
      } else {
        // Toxic lime-green trail behind spinning poison gas canister!
        this.trailClouds.push({
          sx,
          sy,
          x: 0,
          y: 0,
          vx: (Math.random() - 0.5) * 18,
          vy: -14 - Math.random() * 18,
          size: (kind === 'smoke' ? 24 : 14) * scale,
          grow: (kind === 'smoke' ? 46 : 24) * scale,
          rot: Math.random() * 6.28,
          vRot: (Math.random() - 0.5) * 2.2,
          age: 0,
          life: kind === 'smoke' ? 0.72 : 0.42,
          maxAlpha: kind === 'smoke' ? 0.58 : 0.28,
          drag: 0.92,
          buoyancy: -16,
          tex: kind === 'smoke' ? 'poisonLight' : 'smokeDark',
          wobblePhase: Math.random() * 6.28,
          wobbleFreq: 2.5,
          wobbleAmp: 6,
        });
      }
    }
    tr.lastX = sx;
    tr.lastY = sy;
  }

  public pruneTrails(activeIds: Set<number>): void {
    for (const k of this.trails.keys()) {
      if (!activeIds.has(k)) this.trails.delete(k);
    }
  }

  private seedExplosion(em: ExplosionEmitter): void {
    em.seeded = true;
    // 1) Massive multi-stage turbulent fireball mushroom (additive blackbody glow!)
    for (let i = 0; i < 30; i++) {
      const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.18;
      const spd = 28 + Math.random() * 162;
      const isBase = i < 10;
      const tongue = i % 3 === 0 ? 'flameTongueA' : i % 3 === 1 ? 'flameTongueB' : 'fireCore';
      em.clouds.push({
        x: (Math.random() - 0.5) * (isBase ? 68 : 38),
        y: -8 - Math.random() * 18,
        vx: Math.cos(ang) * spd * (isBase ? 1.18 : 0.88),
        vy: Math.sin(ang) * spd * (isBase ? 0.42 : 1.18) - 40,
        size: isBase ? 62 + Math.random() * 48 : 66 + Math.random() * 60,
        grow: 84 + Math.random() * 94,
        rot: (Math.random() - 0.5) * 0.8,
        vRot: (Math.random() - 0.5) * 1.6,
        age: 0,
        life: 0.72 + Math.random() * 0.8,
        maxAlpha: 0.94,
        drag: 0.91,
        buoyancy: -76 - Math.random() * 64,
        tex: tongue,
        additive: true,
        stretchY: tongue === 'fireCore' ? 1 : 1.38,
        wobblePhase: Math.random() * 6.28,
        wobbleFreq: 4 + Math.random() * 3,
        wobbleAmp: 9,
      });
    }

    // 2) Rolling dark soot + fire-underlit orange mushroom plumes around fireball
    for (let i = 0; i < 22; i++) {
      const spread = (Math.random() - 0.5) * 2.15;
      const spd = 48 + Math.random() * 124;
      const lit = i % 3 === 0;
      em.clouds.push({
        x: (Math.random() - 0.5) * 52,
        y: -14 - Math.random() * 26,
        vx: Math.sin(spread) * spd * 0.92,
        vy: -Math.abs(Math.cos(spread)) * spd - 56,
        size: 68 + Math.random() * 58,
        grow: 92 + Math.random() * 102,
        rot: Math.random() * 6.28,
        vRot: (Math.random() - 0.5) * 0.95,
        age: -0.04 - Math.random() * 0.14,
        life: 2.1 + Math.random() * 1.65,
        maxAlpha: lit ? 0.76 : 0.86,
        drag: 0.94,
        buoyancy: -48 - Math.random() * 40,
        tex: lit ? 'sootLit' : 'soot',
        wobblePhase: Math.random() * 6.28,
        wobbleFreq: 1.8 + Math.random() * 1.5,
        wobbleAmp: 13,
      });
    }

    // 3) Ground ejecta dust cone blasting sideways off the landing spot
    for (let i = 0; i < 16; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      em.clouds.push({
        x: dir * (12 + Math.random() * 28),
        y: -4 - Math.random() * 8,
        vx: dir * (95 + Math.random() * 158),
        vy: -26 - Math.random() * 62,
        size: 48 + Math.random() * 40,
        grow: 76 + Math.random() * 58,
        rot: Math.random() * 6.28,
        vRot: (Math.random() - 0.5) * 1.6,
        age: 0,
        life: 1.15 + Math.random() * 0.7,
        maxAlpha: 0.72,
        drag: 0.88,
        buoyancy: -18,
        tex: i % 3 === 0 ? 'smokeDark' : 'soot',
        wobblePhase: Math.random() * 6.28,
        wobbleFreq: 2.2,
        wobbleAmp: 7,
      });
    }

    // 4) High-velocity ballistic shrapnel spark streaks
    for (let i = 0; i < 44; i++) {
      const ang = -Math.PI * (0.05 + Math.random() * 0.9);
      const spd = 225 + Math.random() * 410;
      const bright = i % 4 === 0;
      em.sparks.push({
        x: (Math.random() - 0.5) * 20,
        y: -6 - Math.random() * 10,
        vx: Math.cos(ang) * spd * (0.85 + Math.random() * 0.45),
        vy: Math.sin(ang) * spd - 45,
        age: 0,
        life: 0.36 + Math.random() * 0.52,
        size: bright ? 3.4 : 2.3 + Math.random() * 1.5,
        color: bright ? '#ffffff' : i % 3 === 0 ? '#fef08a' : i % 2 === 0 ? '#fb923c' : '#ef4444',
        gravity: 470 + Math.random() * 160,
        drag: 0.96,
        streak: true,
        wobblePhase: Math.random() * 6.28,
      });
    }

    // 5) Tumbling charred concrete/metal shrapnel debris that bounces on ground
    const debrisColors = ['#1c1917', '#292524', '#44403c', '#57534e', '#3f3f46'];
    for (let i = 0; i < 18; i++) {
      const ang = -Math.PI * (0.14 + Math.random() * 0.72);
      const spd = 120 + Math.random() * 230;
      em.debris.push({
        x: (Math.random() - 0.5) * 18,
        y: -6,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        size: 4 + Math.random() * 6.8,
        rot: Math.random() * 6.28,
        vRot: (Math.random() - 0.5) * 15,
        age: 0,
        life: 1.5 + Math.random() * 1.1,
        color: debrisColors[i % debrisColors.length],
        bounced: false,
      });
    }
  }

  private seedSmoke(em: SmokeEmitter): void {
    em.seeded = true;
    // Fast expanding toxic green initial burst from the M18 poison canister!
    for (let i = 0; i < 18; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      const center = i < 5;
      em.clouds.push({
        x: center ? (Math.random() - 0.5) * 20 : dir * (12 + Math.random() * 24),
        y: -8 - Math.random() * 16,
        vx: center ? (Math.random() - 0.5) * 46 : dir * (74 + Math.random() * 96),
        vy: -20 - Math.random() * 48,
        size: center ? 70 + Math.random() * 32 : 58 + Math.random() * 38,
        grow: 74 + Math.random() * 54,
        rot: Math.random() * 6.28,
        vRot: (Math.random() - 0.5) * 1.25,
        age: 0,
        life: 2.8 + Math.random() * 1.7,
        maxAlpha: 0.84,
        drag: 0.9,
        buoyancy: -22 - Math.random() * 16,
        tex: i % 4 === 0 ? 'poisonDark' : i % 2 === 0 ? 'poisonLight' : 'poisonMid',
        wobblePhase: Math.random() * 6.28,
        wobbleFreq: 1.1 + Math.random() * 0.8,
        wobbleAmp: 13,
      });
    }
  }

  private stepExplosion(em: ExplosionEmitter, elapsedSec: number, dt: number): void {
    if (!em.seeded) this.seedExplosion(em);

    // Rich continuous burning real ground fire (aago) with periodic mini fire flares!
    const fireIntensity =
      elapsedSec < 2.9 ? 1 : elapsedSec < 4.9 ? Math.max(0, 1 - (elapsedSec - 2.9) / 2.0) : 0;

    if (fireIntensity > 0.04) {
      // Subtle pulsing flame surge every ~0.85s like burning oil/fuel catching gusts of wind
      em.flareTimer += dt;
      if (em.flareTimer >= 0.82 && fireIntensity > 0.32 && em.clouds.length < 185) {
        em.flareTimer = 0;
        const ox = (Math.random() - 0.5) * 44;
        for (let f = 0; f < 3; f++) {
          em.clouds.push({
            x: ox + (Math.random() - 0.5) * 18,
            y: -10,
            vx: 10 + (Math.random() - 0.5) * 28,
            vy: -92 - Math.random() * 72,
            size: 56 + Math.random() * 34,
            grow: 42 + Math.random() * 28,
            rot: (Math.random() - 0.5) * 0.32,
            vRot: (Math.random() - 0.5) * 0.8,
            age: 0,
            life: 0.62 + Math.random() * 0.28,
            maxAlpha: 0.9 * fireIntensity,
            drag: 0.96,
            buoyancy: -110,
            tex: f === 0 ? 'flameTongueA' : f === 1 ? 'flameTongueB' : 'fireCore',
            additive: true,
            stretchY: f < 2 ? 1.48 : 1.05,
            wobblePhase: Math.random() * 6.28,
            wobbleFreq: 7,
            wobbleAmp: 12,
          });
        }
      }

      // Main multi-cluster licking flame tongues rooted across the scorched crater
      em.fireAcc += dt;
      const fireInterval = 0.036 + (1 - fireIntensity) * 0.07;
      if (em.fireAcc >= fireInterval && em.clouds.length < 185) {
        em.fireAcc = 0;
        const patches = [
          { ox: 0, spread: 38, hScale: 1.24 },
          { ox: -44, spread: 22, hScale: 0.84 },
          { ox: 46, spread: 24, hScale: 0.88 },
          { ox: -18, spread: 20, hScale: 1.04 },
          { ox: 20, spread: 22, hScale: 1.02 },
        ];
        const count = fireIntensity > 0.48 ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const patch = patches[Math.floor(Math.random() * patches.length)];
          const tex: CloudParticle['tex'] =
            Math.random() < 0.4 ? 'flameTongueA' : Math.random() < 0.78 ? 'flameTongueB' : 'fireCore';
          const isTongue = tex !== 'fireCore';
          em.clouds.push({
            x: patch.ox + (Math.random() - 0.5) * patch.spread,
            y: -5 - Math.random() * 12,
            vx: (Math.random() - 0.5) * 24 + 9,
            vy: (-62 - Math.random() * 72) * patch.hScale,
            size: (isTongue ? 48 + Math.random() * 38 : 42 + Math.random() * 32) * (0.55 + fireIntensity * 0.58),
            grow: 20 + Math.random() * 28,
            rot: (Math.random() - 0.5) * 0.28 + 0.08,
            vRot: (Math.random() - 0.5) * 0.7,
            age: 0,
            life: (0.46 + Math.random() * 0.36) * (0.72 + fireIntensity * 0.35),
            maxAlpha: (0.82 + Math.random() * 0.16) * (0.44 + fireIntensity * 0.56),
            drag: 0.96,
            buoyancy: -102 - Math.random() * 60,
            tex,
            additive: true,
            stretchY: isTongue ? 1.32 + Math.random() * 0.38 : 1.0,
            wobblePhase: Math.random() * 6.28,
            wobbleFreq: 6.5 + Math.random() * 4,
            wobbleAmp: 13,
          });
        }
      }

      // Inner white-hot low ground flame bed keeping the crater blazing hot
      em.coreAcc += dt;
      if (em.coreAcc >= 0.095 && em.clouds.length < 190) {
        em.coreAcc = 0;
        em.clouds.push({
          x: (Math.random() - 0.5) * 62,
          y: -4 - Math.random() * 6,
          vx: (Math.random() - 0.5) * 14,
          vy: -22 - Math.random() * 24,
          size: (44 + Math.random() * 26) * (0.6 + fireIntensity * 0.45),
          grow: 18,
          rot: Math.random() * 6.28,
          vRot: (Math.random() - 0.5) * 1.2,
          age: 0,
          life: 0.36 + Math.random() * 0.18,
          maxAlpha: 0.85 * fireIntensity,
          drag: 0.95,
          buoyancy: -42,
          tex: 'fireCore',
          additive: true,
          stretchY: 0.72,
          wobblePhase: Math.random() * 6.28,
          wobbleFreq: 8,
          wobbleAmp: 6,
        });
      }

      // Thick curling black smoke + orange fire-underlit smoke column (dhuwa) lifting off flame tips
      em.sootAcc += dt;
      const sootInterval = 0.072 + (1 - fireIntensity) * 0.09;
      if (em.sootAcc >= sootInterval && em.clouds.length < 200) {
        em.sootAcc = 0;
        const lit = Math.random() < 0.28 * fireIntensity;
        em.clouds.push({
          x: (Math.random() - 0.5) * 68,
          y: -52 - Math.random() * 28,
          vx: 16 + (Math.random() - 0.42) * 30,
          vy: -54 - Math.random() * 44,
          size: (48 + Math.random() * 34) * (0.7 + fireIntensity * 0.38),
          grow: 52 + Math.random() * 42,
          rot: Math.random() * 6.28,
          vRot: (Math.random() - 0.5) * 0.75,
          age: 0,
          life: 1.55 + Math.random() * 1.05,
          maxAlpha: (lit ? 0.52 : 0.62) * (0.45 + fireIntensity * 0.55),
          drag: 0.97,
          buoyancy: -30 - Math.random() * 22,
          tex: lit ? 'sootLit' : 'soot',
          wobblePhase: Math.random() * 6.28,
          wobbleFreq: 1.6 + Math.random() * 1.2,
          wobbleAmp: 17,
        });
      }

      // Rising glowing crackling embers/sparks swirling upward from the fire
      em.sparkAcc += dt;
      if (em.sparkAcc >= 0.048 && em.sparks.length < 90) {
        em.sparkAcc = 0;
        em.sparks.push({
          x: (Math.random() - 0.5) * 88,
          y: -10 - Math.random() * 22,
          vx: 14 + (Math.random() - 0.5) * 56,
          vy: -88 - Math.random() * 112,
          age: 0,
          life: 0.8 + Math.random() * 0.85,
          size: 1.8 + Math.random() * 2.5,
          color: Math.random() < 0.45 ? '#fef08a' : '#fb923c',
          gravity: -22,
          drag: 0.985,
          streak: false,
          wobblePhase: Math.random() * 6.28,
        });
      }
    }

    for (let i = em.clouds.length - 1; i >= 0; i--) {
      const p = em.clouds[i];
      p.age += dt;
      if (p.age >= p.life) {
        em.clouds.splice(i, 1);
        continue;
      }
      if (p.age < 0) continue;
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      p.vy += p.buoyancy * dt;
      p.x += (p.vx + Math.sin(p.age * p.wobbleFreq + p.wobblePhase) * p.wobbleAmp) * dt;
      p.y += p.vy * dt;
      p.rot += p.vRot * dt;
    }

    for (let i = em.sparks.length - 1; i >= 0; i--) {
      const s = em.sparks[i];
      s.age += dt;
      if (s.age >= s.life) {
        em.sparks.splice(i, 1);
        continue;
      }
      s.vx *= Math.pow(s.drag, dt * 60);
      s.vy *= Math.pow(s.drag, dt * 60);
      s.vy += s.gravity * dt;
      if (!s.streak) {
        s.x += Math.sin(s.age * 7.5 + s.wobblePhase) * 28 * dt;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }

    for (let i = em.debris.length - 1; i >= 0; i--) {
      const db = em.debris[i];
      db.age += dt;
      if (db.age >= db.life) {
        em.debris.splice(i, 1);
        continue;
      }
      db.vy += 560 * dt;
      db.x += db.vx * dt;
      db.y += db.vy * dt;
      db.rot += db.vRot * dt;
      if (db.y > 0 && db.vy > 0) {
        db.y = 0;
        db.vy *= -0.34;
        db.vx *= 0.62;
        db.vRot *= 0.55;
        if (!db.bounced) {
          db.bounced = true;
          em.clouds.push({
            x: db.x,
            y: -2,
            vx: db.vx * 0.2,
            vy: -14,
            size: 16,
            grow: 20,
            rot: Math.random() * 6.28,
            vRot: 0.8,
            age: 0,
            life: 0.55,
            maxAlpha: 0.44,
            drag: 0.9,
            buoyancy: -10,
            tex: 'smokeDark',
            wobblePhase: 0,
            wobbleFreq: 1,
            wobbleAmp: 2,
          });
        }
      }
    }
  }

  private stepSmoke(em: SmokeEmitter, nowMs: number, dt: number): void {
    if (!em.seeded) this.seedSmoke(em);

    const elapsedSec = Math.max(0, (nowMs - em.startedAtMs) / 1000);
    const totalSec = Math.max(1, (em.endsAtMs - em.startedAtMs) / 1000);
    const remainSec = totalSec - elapsedSec;

    const venting = remainSec > 2.2;
    const ramp =
      elapsedSec < 1.0
        ? 0.68 + 0.32 * (elapsedSec / 1.0)
        : Math.min(1, Math.max(0, (remainSec - 1.6) / 1.4));

    if (venting) {
      // 1) Twin angled pressurized emerald-lime poison gas nozzle jets blasting left & right
      em.jetAcc += dt;
      if (em.jetAcc >= 0.048 && em.clouds.length < 185) {
        em.jetAcc = 0;
        for (const dir of [-1, 1]) {
          em.clouds.push({
            x: dir * 13,
            y: -8,
            vx: dir * (84 + Math.random() * 68),
            vy: -18 - Math.random() * 28,
            size: 30 + Math.random() * 18,
            grow: 82 + Math.random() * 48,
            rot: Math.random() * 6.28,
            vRot: dir * (1.2 + Math.random() * 1.4),
            age: 0,
            life: 2.0 + Math.random() * 1.1,
            maxAlpha: 0.78 * ramp,
            drag: 0.92,
            buoyancy: -24 - Math.random() * 16,
            tex: Math.random() < 0.65 ? 'poisonLight' : 'poisonMid',
            wobblePhase: Math.random() * 6.28,
            wobbleFreq: 1.9 + Math.random(),
            wobbleAmp: 12,
          });
        }
      }

      // 2) Thick opaque billowing toxic green poison core wall + glowing chartreuse crests
      em.mainAcc += dt;
      if (em.mainAcc >= 0.095 && em.clouds.length < 195) {
        em.mainAcc = 0;
        const laneSpread = Math.min(1, elapsedSec / 2.2);
        const cx = (Math.random() - 0.5) * (84 + laneSpread * 124);
        const layer = Math.random();
        const tex: CloudParticle['tex'] =
          layer < 0.25 ? 'poisonDark' : layer < 0.64 ? 'poisonMid' : 'poisonLight';
        const isCrest = tex === 'poisonLight';
        const isBase = tex === 'poisonDark';
        em.clouds.push({
          x: cx,
          y: isBase ? -8 - Math.random() * 18 : isCrest ? -46 - Math.random() * 52 : -24 - Math.random() * 36,
          vx: (cx > 0 ? 1 : -1) * (10 + Math.random() * 18) + (Math.random() - 0.5) * 18,
          vy: isCrest ? -28 - Math.random() * 26 : isBase ? -6 - Math.random() * 10 : -18 - Math.random() * 16,
          size: isBase ? 86 + Math.random() * 40 : isCrest ? 78 + Math.random() * 42 : 92 + Math.random() * 46,
          grow: 46 + Math.random() * 44,
          rot: Math.random() * 6.28,
          vRot: (Math.random() - 0.5) * 0.62,
          age: 0,
          life: 3.2 + Math.random() * 2.0,
          maxAlpha: (isBase ? 0.78 : isCrest ? 0.8 : 0.88) * ramp,
          drag: 0.965,
          buoyancy: isBase ? -4 : isCrest ? -18 : -11,
          tex,
          wobblePhase: Math.random() * 6.28,
          wobbleFreq: 0.85 + Math.random() * 0.7,
          wobbleAmp: 16,
        });
      }

      // 3) Heavy green poison mist skirt hugging & rolling flat along the zombie corridor floor
      em.skirtAcc += dt;
      if (em.skirtAcc >= 0.17 && em.clouds.length < 205) {
        em.skirtAcc = 0;
        const dir = Math.random() < 0.5 ? -1 : 1;
        em.clouds.push({
          x: dir * (20 + Math.random() * 42),
          y: -2 - Math.random() * 10,
          vx: dir * (30 + Math.random() * 34),
          vy: -4 - Math.random() * 6,
          size: 78 + Math.random() * 36,
          grow: 54 + Math.random() * 34,
          rot: Math.random() * 6.28,
          vRot: (Math.random() - 0.5) * 0.5,
          age: 0,
          life: 2.9 + Math.random() * 1.5,
          maxAlpha: 0.66 * ramp,
          drag: 0.955,
          buoyancy: -3,
          tex: Math.random() < 0.55 ? 'poisonDark' : 'poisonMid',
          wobblePhase: Math.random() * 6.28,
          wobbleFreq: 0.9,
          wobbleAmp: 11,
        });
      }

      // 4) Eerie glowing radioactive lime spores / acid motes swirling out of the poison cloud
      em.moteAcc += dt;
      if (em.moteAcc >= 0.12 && em.motes.length < 34) {
        em.moteAcc = 0;
        em.motes.push({
          x: (Math.random() - 0.5) * 145,
          y: -8 - Math.random() * 30,
          vx: (Math.random() - 0.5) * 28,
          vy: -36 - Math.random() * 48,
          age: 0,
          life: 1.4 + Math.random() * 1.1,
          size: 1.9 + Math.random() * 2.1,
          color: Math.random() < 0.55 ? '#bef264' : '#4ade80',
          gravity: -5,
          drag: 0.985,
          streak: false,
          wobblePhase: Math.random() * 6.28,
        });
      }

      // 5) Rising translucent toxic acid bubbles forming & popping inside the green mist!
      em.bubbleAcc += dt;
      if (em.bubbleAcc >= 0.22 && em.bubbles.length < 18) {
        em.bubbleAcc = 0;
        em.bubbles.push({
          x: (Math.random() - 0.5) * 135,
          y: -4 - Math.random() * 18,
          vx: (Math.random() - 0.5) * 14,
          vy: -24 - Math.random() * 28,
          r: 2.8 + Math.random() * 4.4,
          age: 0,
          life: 1.1 + Math.random() * 0.9,
          wobblePhase: Math.random() * 6.28,
        });
      }
    }

    for (let i = em.clouds.length - 1; i >= 0; i--) {
      const p = em.clouds[i];
      p.age += dt;
      if (p.age >= p.life) {
        em.clouds.splice(i, 1);
        continue;
      }
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      p.vy += p.buoyancy * dt;
      p.x += (p.vx + Math.sin(p.age * p.wobbleFreq + p.wobblePhase) * p.wobbleAmp) * dt;
      p.y += p.vy * dt;
      p.rot += p.vRot * dt;
    }

    for (let i = em.motes.length - 1; i >= 0; i--) {
      const m = em.motes[i];
      m.age += dt;
      if (m.age >= m.life) {
        em.motes.splice(i, 1);
        continue;
      }
      m.x += (m.vx + Math.sin(m.age * 3.8 + m.wobblePhase) * 18) * dt;
      m.y += m.vy * dt;
    }

    for (let i = em.bubbles.length - 1; i >= 0; i--) {
      const b = em.bubbles[i];
      b.age += dt;
      if (b.age >= b.life) {
        em.bubbles.splice(i, 1);
        continue;
      }
      b.x += (b.vx + Math.sin(b.age * 4.5 + b.wobblePhase) * 12) * dt;
      b.y += b.vy * dt;
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    nowMs: number,
    explosions: Array<{ id: number; x: number; y: number; scale: number; startedAtMs: number }>,
    smokes: Array<{ id: number; x: number; y: number; scale: number; startedAtMs: number; endsAtMs: number }>
  ): void {
    const atlas = getFxTextureAtlas();
    const dt =
      this.lastTickMs > 0 ? Math.min(0.05, Math.max(0.008, (nowMs - this.lastTickMs) / 1000)) : 1 / 60;
    this.lastTickMs = nowMs;

    // 1) Update & draw airborne/fuse trails first
    for (let i = this.trailClouds.length - 1; i >= 0; i--) {
      const p = this.trailClouds[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.trailClouds.splice(i, 1);
        continue;
      }
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy += p.buoyancy * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vRot * dt;
      const t = p.age / p.life;
      const sz = p.size + p.grow * t;
      ctx.save();
      ctx.globalAlpha = Math.sin(Math.min(1, t * 4) * Math.PI * 0.5) * (1 - t) * p.maxAlpha;
      ctx.translate(p.sx + p.x, p.sy + p.y);
      ctx.rotate(p.rot);
      ctx.drawImage(atlas[p.tex], -sz * 0.5, -sz * 0.5, sz, sz);
      ctx.restore();
    }

    for (let i = this.trailSparks.length - 1; i >= 0; i--) {
      const s = this.trailSparks[i];
      s.age += dt;
      if (s.age >= s.life) {
        this.trailSparks.splice(i, 1);
        continue;
      }
      s.vy += s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const t = s.age / s.life;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (1 - t) * 0.95;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.size;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.sx + s.x, s.sy + s.y);
      ctx.lineTo(s.sx + s.x - s.vx * 0.025, s.sy + s.y - s.vy * 0.025);
      ctx.stroke();
      ctx.restore();
    }

    // 2) Render active GREEN POISON GAS Clouds (poison dhuwa)
    const activeSmokeIds = new Set<number>();
    for (const s of smokes) {
      activeSmokeIds.add(s.id);
      let em = this.smokes.get(s.id);
      if (!em) {
        em = {
          id: s.id,
          startedAtMs: s.startedAtMs,
          endsAtMs: s.endsAtMs,
          clouds: [],
          motes: [],
          bubbles: [],
          mainAcc: 0,
          jetAcc: 0,
          skirtAcc: 0,
          moteAcc: 0,
          bubbleAcc: 0,
          seeded: false,
        };
        this.smokes.set(s.id, em);
      }
      this.stepSmoke(em, nowMs, dt);

      const elapsedSec = Math.max(0, (nowMs - s.startedAtMs) / 1000);
      const remainSec = Math.max(0, (s.endsAtMs - nowMs) / 1000);
      const globalFade = Math.min(1, elapsedSec / 0.35) * Math.min(1, remainSec / 1.8);
      const pulse = 0.85 + Math.sin(nowMs * 0.008) * 0.15;

      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.scale(s.scale, s.scale);

      // Corrosive dark-green toxic ground stain & glowing hazard puddle under the poison gas zone
      ctx.globalAlpha = 0.48 * globalFade;
      const shd = ctx.createRadialGradient(0, 2, 12, 0, 2, 148);
      shd.addColorStop(0, 'rgba(20,83,45,0.82)');
      shd.addColorStop(0.5, 'rgba(22,101,52,0.44)');
      shd.addColorStop(0.8, 'rgba(74,222,128,0.16)');
      shd.addColorStop(1, 'rgba(20,83,45,0)');
      ctx.fillStyle = shd;
      ctx.beginPath();
      ctx.ellipse(0, 4, 152, 32, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle glowing toxic perimeter ring marking the active damage floor
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(134,239,172,0.42)';
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.46 * globalFade * pulse;
      ctx.beginPath();
      ctx.ellipse(0, 3, 134, 26, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Eerie lime-green chemical ignition flare directly at canister nozzle vents
      if (remainSec > 2.2) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const flicker = 0.72 + Math.sin(nowMs * 0.02) * 0.18 + Math.sin(nowMs * 0.049) * 0.1;
        ctx.globalAlpha = 0.62 * globalFade * flicker;
        const ig = ctx.createRadialGradient(0, -8, 0, 0, -8, 48);
        ig.addColorStop(0, 'rgba(236,252,203,0.98)');
        ig.addColorStop(0.42, 'rgba(74,222,128,0.62)');
        ig.addColorStop(1, 'rgba(21,128,61,0)');
        ctx.fillStyle = ig;
        ctx.beginPath();
        ctx.arc(0, -8, 48, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Draw volumetric toxic green strata back-to-front: dark base -> dense acid mid -> sunlit lime crests
      const drawOrder: Array<CloudParticle['tex']> = ['poisonDark', 'poisonMid', 'poisonLight'];
      for (const texKey of drawOrder) {
        const sprite = atlas[texKey];
        for (const p of em.clouds) {
          if (p.tex !== texKey) continue;
          const t = p.age / p.life;
          const fadeIn = Math.min(1, t / 0.13);
          const fadeOut = t > 0.58 ? 1 - (t - 0.58) / 0.42 : 1;
          const alpha = Math.max(0, fadeIn * fadeOut * fadeOut * p.maxAlpha * Math.min(1, remainSec / 1.35));
          if (alpha <= 0.008) continue;
          const sz = p.size + p.grow * (1 - Math.pow(1 - t, 1.6));
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.drawImage(sprite, -sz * 0.5, -sz * 0.5, sz, sz);
          ctx.restore();
        }
      }

      // Glowing radioactive lime acid motes drifting up inside poison gas
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const m of em.motes) {
        const t = m.age / m.life;
        const glowSz = m.size * 5.2;
        ctx.globalAlpha = Math.sin(Math.min(1, t * 4) * Math.PI * 0.5) * (1 - t) * 0.85 * globalFade;
        ctx.drawImage(atlas.poisonGlow, m.x - glowSz * 0.5, m.y - glowSz * 0.5, glowSz, glowSz);
      }
      ctx.restore();

      // Translucent green toxic bubbles rising & popping
      for (const b of em.bubbles) {
        const t = b.age / b.life;
        const popScale = t > 0.85 ? 1 + (t - 0.85) * 3.5 : 0.7 + t * 0.35;
        const alpha = (t > 0.85 ? 1 - (t - 0.85) / 0.15 : Math.min(1, t * 3)) * 0.65 * globalFade;
        if (alpha <= 0.02) continue;
        const rad = b.r * popScale;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = 'rgba(217,249,157,0.92)';
        ctx.fillStyle = 'rgba(74,222,128,0.22)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(b.x, b.y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Tiny specular gleam dot
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.arc(b.x - rad * 0.32, b.y - rad * 0.32, Math.max(0.7, rad * 0.24), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    }
    for (const k of this.smokes.keys()) {
      if (!activeSmokeIds.has(k)) this.smokes.delete(k);
    }

    // 3) Render active Frag Explosions & Layered Real Burning Ground Fire (aago)
    const activeExpIds = new Set<number>();
    for (const ex of explosions) {
      activeExpIds.add(ex.id);
      let em = this.explosions.get(ex.id);
      if (!em) {
        em = {
          id: ex.id,
          startedAtMs: ex.startedAtMs,
          clouds: [],
          sparks: [],
          debris: [],
          fireAcc: 0,
          coreAcc: 0,
          sootAcc: 0,
          sparkAcc: 0,
          flareTimer: 0,
          seeded: false,
        };
        this.explosions.set(ex.id, em);
      }
      const elapsedSec = Math.max(0, (nowMs - ex.startedAtMs) / 1000);
      this.stepExplosion(em, elapsedSec, dt);

      const fireLive =
        elapsedSec < 2.9 ? 1 : elapsedSec < 5.2 ? Math.max(0, 1 - (elapsedSec - 2.9) / 2.3) : 0;
      const flicker =
        0.84 + Math.sin(nowMs * 0.031) * 0.1 + Math.sin(nowMs * 0.071) * 0.06;

      ctx.save();
      ctx.translate(ex.x, ex.y);
      ctx.scale(ex.scale, ex.scale);

      // A) Rich warm dynamic ambient firelight washing over the ground around the crater
      if (fireLive > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const blastBoost = elapsedSec < 0.5 ? 1 + (1 - elapsedSec / 0.5) * 0.95 : 1;
        const glowR = 178 * (0.76 + fireLive * 0.36) * blastBoost;
        ctx.globalAlpha = Math.min(
          0.92,
          (0.42 * fireLive + (elapsedSec < 0.42 ? (1 - elapsedSec / 0.42) * 0.55 : 0)) * flicker
        );
        const wash = ctx.createRadialGradient(0, -14, 0, 0, -14, glowR);
        wash.addColorStop(0, 'rgba(255,244,196,0.9)');
        wash.addColorStop(0.32, 'rgba(249,115,22,0.58)');
        wash.addColorStop(0.68, 'rgba(185,28,28,0.26)');
        wash.addColorStop(1, 'rgba(127,29,29,0)');
        ctx.fillStyle = wash;
        ctx.beginPath();
        ctx.ellipse(0, -8, glowR * 1.18, glowR * 0.64, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // B) Scorched jagged crater decal + glowing molten ground ember bed
      const craterAlpha =
        elapsedSec < 0.1
          ? elapsedSec / 0.1
          : elapsedSec < 3.8
          ? 0.94
          : Math.max(0, 0.94 * (1 - (elapsedSec - 3.8) / 1.8));
      if (craterAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = craterAlpha;
        ctx.drawImage(atlas.craterScorch, -118, -28, 236, 68);
        if (fireLive > 0.05) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = fireLive * 0.78 * flicker;
          const molten = ctx.createRadialGradient(0, 0, 2, 0, 0, 74);
          molten.addColorStop(0, 'rgba(255,250,205,0.96)');
          molten.addColorStop(0.4, 'rgba(249,115,22,0.75)');
          molten.addColorStop(0.75, 'rgba(185,28,28,0.38)');
          molten.addColorStop(1, 'rgba(127,29,29,0)');
          ctx.fillStyle = molten;
          ctx.beginPath();
          ctx.ellipse(0, 0, 76, 20, 0, 0, Math.PI * 2);
          ctx.fill();

          // Hot crackling ember cracks radiating across crater floor
          ctx.strokeStyle = 'rgba(253,224,71,0.78)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-42, 2);
          ctx.lineTo(-18, -3);
          ctx.lineTo(0, 1);
          ctx.lineTo(24, -4);
          ctx.lineTo(46, 3);
          ctx.moveTo(-12, 8);
          ctx.lineTo(8, 3);
          ctx.lineTo(28, 9);
          ctx.stroke();
        }
        ctx.restore();
      }

      // C) Rolling dark charcoal soot + orange fire-underlit smoke column (BEHIND additive flames)
      for (const p of em.clouds) {
        if (p.age < 0 || p.additive) continue;
        const t = p.age / p.life;
        const fadeIn = Math.min(1, t / 0.12);
        const fadeOut = 1 - Math.pow(t, 1.55);
        const alpha = Math.max(0, fadeIn * fadeOut * p.maxAlpha);
        if (alpha <= 0.008) continue;
        const sz = p.size + p.grow * (1 - Math.pow(1 - t, 1.7));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.drawImage(atlas[p.tex], -sz * 0.5, -sz * 0.5, sz, sz);
        ctx.restore();
      }

      // D) Additive-blended incandescent fireballs & dual-sway real licking flame tongues
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of em.clouds) {
        if (p.age < 0 || !p.additive) continue;
        const t = p.age / p.life;
        const fadeIn = Math.min(1, t / 0.08);
        const fadeOut = Math.pow(1 - t, 1.42);
        const alpha = Math.max(0, fadeIn * fadeOut * p.maxAlpha);
        if (alpha <= 0.01) continue;
        const sz = p.size + p.grow * Math.sqrt(t);
        const stretch = p.stretchY ?? 1;
        const isTongue = p.tex === 'flameTongueA' || p.tex === 'flameTongueB';
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        const w = sz * (isTongue ? 0.84 : 1);
        const h = sz * stretch;
        ctx.drawImage(atlas[p.tex], -w * 0.5, -h * 0.64, w, h);
        ctx.restore();
      }
      ctx.restore();

      // E) Blinding white-hot detonation star flash at T = 0..0.42s
      if (elapsedSec < 0.42) {
        const ft = elapsedSec / 0.42;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.pow(1 - ft, 2.2);
        const fr = 122 + ft * 145;
        const flash = ctx.createRadialGradient(0, -14, 0, 0, -14, fr);
        flash.addColorStop(0, 'rgba(255,255,255,1)');
        flash.addColorStop(0.28, 'rgba(254,240,138,0.94)');
        flash.addColorStop(0.62, 'rgba(249,115,22,0.54)');
        flash.addColorStop(1, 'rgba(234,88,12,0)');
        ctx.fillStyle = flash;
        ctx.beginPath();
        ctx.arc(0, -14, fr, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // F) Dual supersonic overpressure shockwave rings
      if (elapsedSec < 0.7) {
        const st = elapsedSec / 0.7;
        const ease = 1 - Math.pow(1 - st, 3);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(255,244,214,0.92)';
        ctx.lineWidth = Math.max(1, (1 - st) * 8);
        ctx.globalAlpha = (1 - st) * 0.94;
        ctx.beginPath();
        ctx.arc(0, -8, 22 + ease * 208, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(251,191,36,0.78)';
        ctx.lineWidth = Math.max(1, (1 - st) * 4.8);
        ctx.globalAlpha = (1 - st) * 0.74;
        ctx.beginPath();
        ctx.ellipse(0, 2, 28 + ease * 226, (28 + ease * 226) * 0.28, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // G) High-velocity ballistic shrapnel spark streaks & floating crackling embers
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const s of em.sparks) {
        const t = s.age / s.life;
        const alpha = Math.pow(1 - t, 1.22);
        if (s.streak) {
          ctx.globalAlpha = alpha * 0.96;
          ctx.strokeStyle = s.color;
          ctx.lineWidth = s.size;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(s.x - s.vx * 0.034, s.y - s.vy * 0.034);
          ctx.stroke();
        } else {
          const glowSz = s.size * 5.4;
          ctx.globalAlpha = alpha * (0.65 + 0.35 * Math.sin(s.age * 24 + s.wobblePhase));
          ctx.drawImage(atlas.emberGlow, s.x - glowSz * 0.5, s.y - glowSz * 0.5, glowSz, glowSz);
        }
      }
      ctx.restore();

      // H) Tumbling charred concrete/metal shrapnel debris chunks
      for (const db of em.debris) {
        const t = db.age / db.life;
        ctx.save();
        ctx.globalAlpha = t > 0.72 ? 1 - (t - 0.72) / 0.28 : 1;
        ctx.translate(db.x, db.y);
        ctx.rotate(db.rot);
        ctx.fillStyle = db.color;
        ctx.fillRect(-db.size * 0.5, -db.size * 0.36, db.size, db.size * 0.72);
        if (t < 0.35) {
          ctx.fillStyle = `rgba(251,146,60,${(1 - t / 0.35) * 0.72})`;
          ctx.fillRect(-db.size * 0.5, -db.size * 0.36, db.size * 0.55, db.size * 0.3);
        }
        ctx.restore();
      }

      ctx.restore();
    }
    for (const k of this.explosions.keys()) {
      if (!activeExpIds.has(k)) this.explosions.delete(k);
    }
  }
}
