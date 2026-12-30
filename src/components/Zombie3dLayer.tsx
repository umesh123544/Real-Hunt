import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { BossVariant } from '../lib/zombieLevels';

export type Zombie3dKind = 'walker' | 'runner' | 'brute' | 'bloater' | 'crawler';

export interface Zombie3dEntity {
  id: number;
  kind: Zombie3dKind;
  isBoss?: boolean;
  bossVariant?: BossVariant;
  xPct: number;
  yBasePct: number;
  z: number;
  speed: number;
  hp: number;
  maxHp: number;
  attackDmg: number;
  attackCooldownMs: number;
  lastAttackMs: number;
  swayPhase: number;
  swayAmp: number;
  hitFlashUntil: number;
  dying: boolean;
  dyingAt: number;
  coinReward: number;
}

export interface ZombieScreenBox {
  left: number;
  top: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  headCenterY: number;
  headRadiusX: number;
  headRadiusY: number;
}

export interface ZombieBloodImpact {
  zombieId: number;
  /** Normalized X offset from zombie box center (-0.5..0.5 of box.width) */
  localX: number;
  /** Normalized Y offset from zombie box center (-0.5..0.5 of box.height, +up) */
  localY: number;
  isHead: boolean;
  isKill: boolean;
  isBoss: boolean;
  tone: 'crimson' | 'toxic';
  /** Relative caliber/force multiplier (1..2) */
  power: number;
}

interface Zombie3dLayerProps {
  zombiesRef: React.MutableRefObject<Zombie3dEntity[]>;
  digitalScaleRef: React.MutableRefObject<number>;
  panRef: React.MutableRefObject<{ x: number; y: number }>;
  bloodImpactsRef?: React.MutableRefObject<ZombieBloodImpact[]>;
  getBox: (
    zombie: Zombie3dEntity,
    nowMs: number,
    vw: number,
    vh: number,
    digitalScale: number,
    panX: number,
    panY: number
  ) => ZombieScreenBox;
}

const isSoftwareGl = (() => {
  if (typeof document === 'undefined') return true;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

function hash2d(seed: number, i: number): number {
  const x = Math.sin(seed * 127.1 + i * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Generates crisp 512x512 realistic forged armor PBR maps (NO fake neon cracks!):
 * hammered steel grain, bevel plate seams, AO rivets, scratches, rust/verdigris & wet gore.
 */
function makeBossArmorPbrMaps(variant: BossVariant): {
  albedo: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const cCol = document.createElement('canvas');
  cCol.width = size;
  cCol.height = size;
  const col = cCol.getContext('2d')!;

  const cRgh = document.createElement('canvas');
  cRgh.width = size;
  cRgh.height = size;
  const rgh = cRgh.getContext('2d')!;

  const cBmp = document.createElement('canvas');
  cBmp.width = size;
  cBmp.height = size;
  const bmp = cBmp.getContext('2d')!;

  const cfg: Record<
    BossVariant,
    {
      base: string;
      plate: string;
      plateAlt: string;
      splatter: string;
      patina: string;
      rivet: string;
      seed: number;
      hazard?: boolean;
    }
  > = {
    butcher: {
      base: '#231714',
      plate: '#3a2721',
      plateAlt: '#2e1e19',
      splatter: 'rgba(118,8,14,0.84)',
      patina: 'rgba(110,48,22,0.45)',
      rivet: '#8b6446',
      seed: 11,
    },
    venom_titan: {
      base: '#192216',
      plate: '#293822',
      plateAlt: '#212f1b',
      splatter: 'rgba(66,94,24,0.68)',
      patina: 'rgba(72,88,36,0.42)',
      rivet: '#6f7d52',
      seed: 23,
    },
    iron_juggernaut: {
      base: '#1c252e',
      plate: '#30404e',
      plateAlt: '#263440',
      splatter: 'rgba(62,46,32,0.56)',
      patina: 'rgba(122,74,34,0.38)',
      rivet: '#8fa4b5',
      seed: 37,
      hazard: true,
    },
    dread_reaper: {
      base: '#16141b',
      plate: '#272430',
      plateAlt: '#1e1b26',
      splatter: 'rgba(42,38,48,0.62)',
      patina: 'rgba(78,72,86,0.34)',
      rivet: '#7c7686',
      seed: 53,
    },
    apex_overlord: {
      base: '#181414',
      plate: '#2b2421',
      plateAlt: '#211b19',
      splatter: 'rgba(92,12,16,0.58)',
      patina: 'rgba(156,118,46,0.36)',
      rivet: '#b88f3d',
      seed: 71,
    },
  };
  const k = cfg[variant];

  col.fillStyle = k.base;
  col.fillRect(0, 0, size, size);
  rgh.fillStyle = '#787878';
  rgh.fillRect(0, 0, size, size);
  bmp.fillStyle = '#7a7a7a';
  bmp.fillRect(0, 0, size, size);

  // Subtle brushed metal directional micro-grain across entire sheet
  for (let i = 0; i < 650; i++) {
    const y = hash2d(k.seed + 2, i * 3) * size;
    const x = hash2d(k.seed + 2, i * 3 + 1) * size;
    const w = 24 + hash2d(k.seed + 2, i * 3 + 2) * 110;
    const light = i % 2 === 0;
    col.fillStyle = light ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.05)';
    col.fillRect(x, y, w, 1.3);
    rgh.fillStyle = light ? 'rgba(60,60,60,0.16)' : 'rgba(170,170,170,0.16)';
    rgh.fillRect(x, y, w, 1.3);
  }

  // Hammered forged steel dimples for authentic close-up depth
  for (let i = 0; i < 240; i++) {
    const x = hash2d(k.seed + 9, i * 4) * size;
    const y = hash2d(k.seed + 9, i * 4 + 1) * size;
    const rad = 4 + hash2d(k.seed + 9, i * 4 + 2) * 11;
    const g = bmp.createRadialGradient(x, y, 0.5, x, y, rad);
    g.addColorStop(0, '#5a5a5a');
    g.addColorStop(0.75, '#868686');
    g.addColorStop(1, 'rgba(128,128,128,0)');
    bmp.fillStyle = g;
    bmp.beginPath();
    bmp.arc(x, y, rad, 0, Math.PI * 2);
    bmp.fill();
  }

  // Forged overlapping steel plates, beveled edge shadows, weld seams & AO-shaded rivets
  const cells = 4;
  const step = size / cells;
  for (let gx = 0; gx < cells; gx++) {
    for (let gy = 0; gy < cells; gy++) {
      const px = gx * step;
      const py = gy * step;
      col.fillStyle = (gx + gy) % 2 === 0 ? k.plate : k.plateAlt;
      col.fillRect(px + 5, py + 5, step - 10, step - 10);
      bmp.fillStyle = '#9e9e9e';
      bmp.fillRect(px + 5, py + 5, step - 10, step - 10);

      // Dark AO groove around plate seam
      col.strokeStyle = 'rgba(0,0,0,0.58)';
      col.lineWidth = 4;
      col.strokeRect(px + 3, py + 3, step - 6, step - 6);
      bmp.strokeStyle = '#282828';
      bmp.lineWidth = 5;
      bmp.strokeRect(px + 3, py + 3, step - 6, step - 6);

      // Crisp metallic top-left highlight bevel + bottom-right shade
      col.strokeStyle = 'rgba(255,255,255,0.16)';
      col.lineWidth = 2;
      col.beginPath();
      col.moveTo(px + 7, py + step - 7);
      col.lineTo(px + 7, py + 7);
      col.lineTo(px + step - 7, py + 7);
      col.stroke();

      // Corner & mid-edge forged rivets with dark ring AO and specular dome
      const offs = [
        [15, 15],
        [step - 15, 15],
        [15, step - 15],
        [step - 15, step - 15],
        [step / 2, 15],
        [step / 2, step - 15],
      ];
      for (const [ox, oy] of offs) {
        col.fillStyle = 'rgba(0,0,0,0.58)';
        col.beginPath();
        col.arc(px + ox + 1.2, py + oy + 1.5, 5.8, 0, Math.PI * 2);
        col.fill();

        const rg = col.createRadialGradient(px + ox - 1.5, py + oy - 1.5, 0.5, px + ox, py + oy, 4.8);
        rg.addColorStop(0, '#dedad2');
        rg.addColorStop(0.45, k.rivet);
        rg.addColorStop(1, '#1b1a19');
        col.fillStyle = rg;
        col.beginPath();
        col.arc(px + ox, py + oy, 4.8, 0, Math.PI * 2);
        col.fill();

        bmp.fillStyle = '#f2f2f2';
        bmp.beginPath();
        bmp.arc(px + ox, py + oy, 4.6, 0, Math.PI * 2);
        bmp.fill();
        rgh.fillStyle = '#2d2d2d';
        rgh.beginPath();
        rgh.arc(px + ox, py + oy, 4.6, 0, Math.PI * 2);
        rgh.fill();
      }
    }
  }

  // Optional weathered industrial yellow/black hazard stripe band on Iron Juggernaut
  if (k.hazard) {
    col.save();
    col.beginPath();
    col.rect(0, size - 58, size, 42);
    col.clip();
    col.fillStyle = '#171b20';
    col.fillRect(0, size - 58, size, 42);
    col.fillStyle = '#c48a18';
    for (let s = -64; s < size + 64; s += 42) {
      col.beginPath();
      col.moveTo(s, size - 58);
      col.lineTo(s + 21, size - 58);
      col.lineTo(s - 5, size - 16);
      col.lineTo(s - 26, size - 16);
      col.closePath();
      col.fill();
    }
    // Paint chips worn off the stripes
    for (let c = 0; c < 36; c++) {
      const cx = hash2d(k.seed + 55, c * 3) * size;
      const cy = size - 58 + hash2d(k.seed + 55, c * 3 + 1) * 42;
      col.fillStyle = '#263440';
      col.fillRect(cx, cy, 3 + hash2d(k.seed + 55, c * 3 + 2) * 14, 2 + hash2d(k.seed + 55, c * 3) * 6);
    }
    col.restore();
  }

  // Deep battle slash gouges with bright bare-steel edge & dark recess
  for (let i = 0; i < 68; i++) {
    const x = hash2d(k.seed, i * 5) * size;
    const y = hash2d(k.seed, i * 5 + 1) * size;
    const ang = hash2d(k.seed, i * 5 + 2) * Math.PI * 2;
    const len = 18 + hash2d(k.seed, i * 5 + 3) * 68;
    const lw = 1.1 + hash2d(k.seed, i * 5 + 4) * 2.2;

    col.strokeStyle = 'rgba(0,0,0,0.48)';
    col.lineWidth = lw + 1.2;
    col.beginPath();
    col.moveTo(x, y + 1.2);
    col.lineTo(x + Math.cos(ang) * len, y + 1.2 + Math.sin(ang) * len);
    col.stroke();

    col.strokeStyle = 'rgba(220,224,230,0.28)';
    col.lineWidth = lw * 0.7;
    col.beginPath();
    col.moveTo(x, y);
    col.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    col.stroke();

    bmp.strokeStyle = '#1e1e1e';
    bmp.lineWidth = lw + 1;
    bmp.beginPath();
    bmp.moveTo(x, y);
    bmp.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    bmp.stroke();

    rgh.strokeStyle = '#242424';
    rgh.lineWidth = lw + 1;
    rgh.beginPath();
    rgh.moveTo(x, y);
    rgh.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    rgh.stroke();
  }

  // Rust / tarnished patina grime streaks dripping vertically from plate seams
  for (let i = 0; i < 42; i++) {
    const x = hash2d(k.seed + 13, i * 4) * size;
    const y = hash2d(k.seed + 13, i * 4 + 1) * size;
    const w = 6 + hash2d(k.seed + 13, i * 4 + 2) * 18;
    const h = 24 + hash2d(k.seed + 13, i * 4 + 3) * 85;
    const g = col.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, k.patina);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    col.fillStyle = g;
    col.fillRect(x - w * 0.5, y, w, h);
    rgh.fillStyle = 'rgba(215,215,215,0.28)';
    rgh.fillRect(x - w * 0.4, y, w * 0.8, h * 0.8);
  }

  // Realistic dried/wet gore, oil & battle grime splatters
  for (let i = 0; i < 34; i++) {
    const x = hash2d(k.seed + 7, i * 3) * size;
    const y = hash2d(k.seed + 7, i * 3 + 1) * size;
    const rad = 8 + hash2d(k.seed + 7, i * 3 + 2) * 32;
    const g = col.createRadialGradient(x, y, 1, x, y, rad);
    g.addColorStop(0, k.splatter);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    col.fillStyle = g;
    col.beginPath();
    col.arc(x, y, rad, 0, Math.PI * 2);
    col.fill();

    // Wet specular sheen inside blood/oil patch
    rgh.fillStyle = 'rgba(28,28,28,0.65)';
    rgh.beginPath();
    rgh.arc(x, y, rad * 0.62, 0, Math.PI * 2);
    rgh.fill();
  }

  const albedo = new THREE.CanvasTexture(cCol);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;

  const roughness = new THREE.CanvasTexture(cRgh);
  roughness.wrapS = roughness.wrapT = THREE.RepeatWrapping;

  const bump = new THREE.CanvasTexture(cBmp);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;

  return { albedo, roughness, bump };
}

/**
 * Generates crisp 256x256 stitched & blood-stained heavy leather PBR maps for aprons, belts, straps & pouches.
 */
function makeBossLeatherPbrMaps(variant: BossVariant): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const size = 256;
  const cCol = document.createElement('canvas');
  cCol.width = size;
  cCol.height = size;
  const col = cCol.getContext('2d')!;
  const cBmp = document.createElement('canvas');
  cBmp.width = size;
  cBmp.height = size;
  const bmp = cBmp.getContext('2d')!;
  const cRgh = document.createElement('canvas');
  cRgh.width = size;
  cRgh.height = size;
  const rgh = cRgh.getContext('2d')!;

  col.fillStyle = variant === 'butcher' ? '#361613' : '#241913';
  col.fillRect(0, 0, size, size);
  bmp.fillStyle = '#808080';
  bmp.fillRect(0, 0, size, size);
  rgh.fillStyle = '#b4b4b4';
  rgh.fillRect(0, 0, size, size);

  // Leather pebble grain + subtle creases
  for (let i = 0; i < 950; i++) {
    const x = hash2d(91, i * 3) * size;
    const y = hash2d(91, i * 3 + 1) * size;
    const r = 1.4 + hash2d(91, i * 3 + 2) * 2.8;
    const dark = i % 2 === 0;
    col.fillStyle = dark ? 'rgba(0,0,0,0.16)' : 'rgba(135,92,66,0.09)';
    col.beginPath();
    col.arc(x, y, r, 0, Math.PI * 2);
    col.fill();
    bmp.fillStyle = dark ? '#646464' : '#9c9c9c';
    bmp.beginPath();
    bmp.arc(x, y, r, 0, Math.PI * 2);
    bmp.fill();
  }

  // Heavy stitched panel cross-seams along borders & centerline
  col.strokeStyle = variant === 'butcher' ? '#8c7258' : '#6c5844';
  col.lineWidth = 1.8;
  col.setLineDash([6, 4]);
  bmp.strokeStyle = '#d8d8d8';
  bmp.lineWidth = 2.2;
  bmp.setLineDash([6, 4]);
  for (const offset of [12, size - 12]) {
    col.beginPath(); col.moveTo(offset, 4); col.lineTo(offset, size - 4); col.stroke();
    col.beginPath(); col.moveTo(4, offset); col.lineTo(size - 4, offset); col.stroke();
    bmp.beginPath(); bmp.moveTo(offset, 4); bmp.lineTo(offset, size - 4); bmp.stroke();
    bmp.beginPath(); bmp.moveTo(4, offset); bmp.lineTo(size - 4, offset); bmp.stroke();
  }
  col.setLineDash([]);
  bmp.setLineDash([]);

  // Dried crimson gore drips & glossy butcher stains
  if (variant === 'butcher' || variant === 'apex_overlord') {
    for (let i = 0; i < 18; i++) {
      const x = hash2d(43, i * 3) * size;
      const y = hash2d(43, i * 3 + 1) * size;
      const rad = 12 + hash2d(43, i * 3 + 2) * 34;
      const g = col.createRadialGradient(x, y, 2, x, y, rad);
      g.addColorStop(0, 'rgba(98,8,12,0.82)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      col.fillStyle = g;
      col.beginPath();
      col.arc(x, y, rad, 0, Math.PI * 2);
      col.fill();
      rgh.fillStyle = 'rgba(42,42,42,0.68)';
      rgh.beginPath();
      rgh.arc(x, y, rad * 0.65, 0, Math.PI * 2);
      rgh.fill();
    }
  }

  const albedo = new THREE.CanvasTexture(cCol);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  const bump = new THREE.CanvasTexture(cBmp);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  const roughness = new THREE.CanvasTexture(cRgh);
  roughness.wrapS = roughness.wrapT = THREE.RepeatWrapping;
  return { albedo, bump, roughness };
}

/**
 * Generates woven tattered heavy wool/linen cloth PBR maps for boss capes, cloaks & war banners.
 */
function makeBossCloakPbrMaps(variant: BossVariant): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 256;
  const cCol = document.createElement('canvas');
  cCol.width = size;
  cCol.height = size;
  const col = cCol.getContext('2d')!;
  const cBmp = document.createElement('canvas');
  cBmp.width = size;
  cBmp.height = size;
  const bmp = cBmp.getContext('2d')!;

  col.fillStyle = variant === 'apex_overlord' ? '#3d1012' : '#1b1820';
  col.fillRect(0, 0, size, size);
  bmp.fillStyle = '#808080';
  bmp.fillRect(0, 0, size, size);

  // Fine woven cross-hatch thread lines
  for (let i = 0; i < size; i += 4) {
    col.fillStyle = i % 8 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
    col.fillRect(i, 0, 2, size);
    col.fillRect(0, i, size, 2);
    bmp.fillStyle = i % 8 === 0 ? '#969696' : '#6c6c6c';
    bmp.fillRect(i, 0, 2, size);
  }

  // Ornamental gold woven border stripe on Apex Overlord cape/banner
  if (variant === 'apex_overlord') {
    col.fillStyle = '#8c6927';
    col.fillRect(0, size - 44, size, 8);
    col.fillRect(0, size - 26, size, 4);
  }

  // Bottom dirt/soot/blood grime gradient
  const g = col.createLinearGradient(0, size * 0.45, 0, size);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(10,6,6,0.72)');
  col.fillStyle = g;
  col.fillRect(0, size * 0.45, size, size * 0.55);

  const albedo = new THREE.CanvasTexture(cCol);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  const bump = new THREE.CanvasTexture(cBmp);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  return { albedo, bump };
}

/**
 * Generates brushed forged-steel blade texture with oil streaks, combat nicks & dark fuller patina.
 */
function makeBossBladePbrMaps(): {
  albedo: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const size = 256;
  const cCol = document.createElement('canvas');
  cCol.width = size;
  cCol.height = size;
  const col = cCol.getContext('2d')!;
  const cRgh = document.createElement('canvas');
  cRgh.width = size;
  cRgh.height = size;
  const rgh = cRgh.getContext('2d')!;

  col.fillStyle = '#5c636c';
  col.fillRect(0, 0, size, size);
  rgh.fillStyle = '#4c4c4c';
  rgh.fillRect(0, 0, size, size);

  for (let i = 0; i < 240; i++) {
    const x = hash2d(67, i * 3) * size;
    const y = hash2d(67, i * 3 + 1) * size;
    const h = 18 + hash2d(67, i * 3 + 2) * 90;
    col.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.12)';
    col.fillRect(x, y, 1.5, h);
    rgh.fillStyle = i % 2 === 0 ? '#2e2e2e' : '#707070';
    rgh.fillRect(x, y, 1.5, h);
  }
  // Tempered edge highlight
  const edge = col.createLinearGradient(size * 0.72, 0, size, 0);
  edge.addColorStop(0, 'rgba(255,255,255,0)');
  edge.addColorStop(1, 'rgba(235,240,248,0.45)');
  col.fillStyle = edge;
  col.fillRect(size * 0.72, 0, size * 0.28, size);

  const albedo = new THREE.CanvasTexture(cCol);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  const roughness = new THREE.CanvasTexture(cRgh);
  roughness.wrapS = roughness.wrapT = THREE.RepeatWrapping;
  return { albedo, roughness };
}

/**
 * Generates an etched glowing occult/tactical summon seal decal beneath each boss's feet.
 */
function makeBossSealTexture(themeHex: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const hex = `#${themeHex.toString(16).padStart(6, '0')}`;

  ctx.clearRect(0, 0, size, size);
  const bg = ctx.createRadialGradient(cx, cy, 12, cx, cy, cx - 8);
  bg.addColorStop(0, `${hex}55`);
  bg.addColorStop(0.55, `${hex}18`);
  bg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = hex;
  ctx.shadowColor = hex;
  ctx.shadowBlur = 8;

  // Outer & inner concentric rings
  [114, 96, 68].forEach((r, idx) => {
    ctx.lineWidth = idx === 0 ? 3.5 : 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // 8-point war-star geometric seal
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 2; i++) {
    ctx.beginPath();
    for (let v = 0; v < 4; v++) {
      const a = (v / 4) * Math.PI * 2 + i * (Math.PI / 4);
      const px = cx + Math.cos(a) * 94;
      const py = cy + Math.sin(a) * 94;
      if (v === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }

  // Perimeter hazard/rune tick marks
  ctx.lineWidth = 3;
  for (let t = 0; t < 24; t++) {
    const a = (t / 24) * Math.PI * 2;
    const r0 = t % 3 === 0 ? 96 : 103;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * 112, cy + Math.sin(a) * 112);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates paired 512x512 albedo + 256x256 roughness maps so necrotic skin
 * stays matte-rough while wet blood smears, wounds & pus boils glisten sharply.
 */
function makeSkinPbrMaps(
  kind: Zombie3dKind,
  maxAniso: number
): { albedo: THREE.CanvasTexture; roughness: THREE.CanvasTexture } {
  const size = 512;
  const cColor = document.createElement('canvas');
  cColor.width = size;
  cColor.height = size;
  const ctx = cColor.getContext('2d')!;

  const cRough = document.createElement('canvas');
  cRough.width = 256;
  cRough.height = 256;
  const rCtx = cRough.getContext('2d')!;

  // Base dry necrotic skin roughness ~ 0.84 (214/255)
  rCtx.fillStyle = kind === 'bloater' ? '#b8b8b8' : '#d6d6d6';
  rCtx.fillRect(0, 0, 256, 256);

  const palette: Record<
    Zombie3dKind,
    { base: string; dark: string; bruise: string; light: string; vein: string; blood: string; seed: number }
  > = {
    walker: {
      base: '#5d7350',
      dark: 'rgba(26,38,24,0.58)',
      bruise: 'rgba(58,34,52,0.38)',
      light: 'rgba(156,178,132,0.38)',
      vein: 'rgba(24,34,28,0.62)',
      blood: 'rgba(116,10,14,0.62)',
      seed: 1.7,
    },
    runner: {
      base: '#7a3331',
      dark: 'rgba(44,8,10,0.62)',
      bruise: 'rgba(72,14,24,0.44)',
      light: 'rgba(202,110,100,0.36)',
      vein: 'rgba(48,4,8,0.66)',
      blood: 'rgba(138,8,12,0.78)',
      seed: 7.4,
    },
    brute: {
      base: '#485749',
      dark: 'rgba(20,28,22,0.62)',
      bruise: 'rgba(42,30,44,0.42)',
      light: 'rgba(132,146,122,0.34)',
      vein: 'rgba(18,26,20,0.6)',
      blood: 'rgba(104,12,16,0.55)',
      seed: 3.1,
    },
    bloater: {
      base: '#7d8a4c',
      dark: 'rgba(50,58,20,0.58)',
      bruise: 'rgba(78,52,32,0.42)',
      light: 'rgba(206,220,124,0.46)',
      vein: 'rgba(56,66,14,0.62)',
      blood: 'rgba(122,12,18,0.5)',
      seed: 12.6,
    },
    crawler: {
      base: '#645e53',
      dark: 'rgba(30,24,20,0.66)',
      bruise: 'rgba(62,24,28,0.48)',
      light: 'rgba(164,142,122,0.34)',
      vein: 'rgba(32,18,16,0.62)',
      blood: 'rgba(132,8,14,0.82)',
      seed: 19.3,
    },
  };

  const p = palette[kind];
  ctx.fillStyle = p.base;
  ctx.fillRect(0, 0, size, size);

  // Large mottled necrotic & lividity patches
  for (let i = 0; i < 120; i++) {
    const x = hash2d(p.seed, i * 3) * size;
    const y = hash2d(p.seed, i * 3 + 1) * size;
    const r = 14 + hash2d(p.seed, i * 3 + 2) * 58;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const col = i % 4 === 0 ? p.light : i % 4 === 1 ? p.bruise : p.dark;
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine branching infected veins
  ctx.lineCap = 'round';
  for (let v = 0; v < 42; v++) {
    let x = hash2d(p.seed + 5, v * 4) * size;
    let y = hash2d(p.seed + 5, v * 4 + 1) * size;
    ctx.strokeStyle = p.vein;
    ctx.lineWidth = 1.4 + hash2d(p.seed + 7, v) * (kind === 'bloater' ? 2.8 : 1.8);
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 7; s++) {
      x += (hash2d(p.seed + 9, v * 14 + s * 2) - 0.5) * 44;
      y += (hash2d(p.seed + 9, v * 14 + s * 2 + 1) - 0.35) * 44;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Scars, surgical cross-stitches & deep skin creases
  for (let sc = 0; sc < 16; sc++) {
    const x1 = hash2d(p.seed + 15, sc * 4) * size;
    const y1 = hash2d(p.seed + 15, sc * 4 + 1) * size;
    const ang = hash2d(p.seed + 15, sc * 4 + 2) * Math.PI * 2;
    const len = 28 + hash2d(p.seed + 15, sc * 4 + 3) * 52;
    const x2 = x1 + Math.cos(ang) * len;
    const y2 = y1 + Math.sin(ang) * len;
    ctx.strokeStyle = 'rgba(38,5,7,0.78)';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(182,118,108,0.48)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x1 + 1.5, y1 + 1.5);
    ctx.lineTo(x2 + 1.5, y2 + 1.5);
    ctx.stroke();

    // Suture / staple stitches across major scars
    if (sc % 2 === 0) {
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);
      const steps = Math.max(3, Math.floor(len / 10));
      ctx.strokeStyle = 'rgba(22,18,18,0.88)';
      ctx.lineWidth = 1.3;
      for (let st = 1; st < steps; st++) {
        const f = st / steps;
        const sx = x1 + (x2 - x1) * f;
        const sy = y1 + (y2 - y1) * f;
        ctx.beginPath();
        ctx.moveTo(sx - nx * 5.5, sy - ny * 5.5);
        ctx.lineTo(sx + nx * 5.5, sy + ny * 5.5);
        ctx.stroke();
      }
    }
  }

  // Bloater glowing toxic acid boils & stretched yellow fissures
  if (kind === 'bloater') {
    for (let b = 0; b < 34; b++) {
      const x = hash2d(p.seed + 31, b * 3) * size;
      const y = hash2d(p.seed + 31, b * 3 + 1) * size;
      const r = 8 + hash2d(p.seed + 31, b * 3 + 2) * 20;
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, 'rgba(232,255,96,0.92)');
      g.addColorStop(0.45, 'rgba(136,184,26,0.62)');
      g.addColorStop(0.8, 'rgba(92,16,14,0.35)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      // Glossy low-roughness spot on pus boil
      const rg = rCtx.createRadialGradient(x / 2, y / 2, 0.5, x / 2, y / 2, r / 2);
      rg.addColorStop(0, 'rgba(28,28,28,0.95)');
      rg.addColorStop(1, 'rgba(180,180,180,0)');
      rCtx.fillStyle = rg;
      rCtx.beginPath();
      rCtx.arc(x / 2, y / 2, r / 2, 0, Math.PI * 2);
      rCtx.fill();
    }
  }

  // Wet arterial blood splatters (low roughness = glossy wet sheen!)
  const bloodCount = kind === 'crawler' || kind === 'runner' ? 54 : 30;
  for (let b = 0; b < bloodCount; b++) {
    const x = hash2d(p.seed + 21, b * 3) * size;
    const y = hash2d(p.seed + 21, b * 3 + 1) * size;
    const r = 8 + hash2d(p.seed + 21, b * 3 + 2) * 34;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, p.blood);
    g.addColorStop(0.6, 'rgba(92,8,12,0.36)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    // Wet specular glint in roughness map
    const rg = rCtx.createRadialGradient(x / 2, y / 2, 1, x / 2, y / 2, r / 2);
    rg.addColorStop(0, 'rgba(26,26,26,0.92)');
    rg.addColorStop(1, 'rgba(210,210,210,0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(x / 2, y / 2, r / 2, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Gravity-driven vertical wet arterial blood drip streaks
  const dripCount = kind === 'runner' || kind === 'crawler' ? 30 : 18;
  for (let dr = 0; dr < dripCount; dr++) {
    const x = hash2d(p.seed + 61, dr * 3) * size;
    const y = hash2d(p.seed + 61, dr * 3 + 1) * size * 0.8;
    const h = 24 + hash2d(p.seed + 61, dr * 3 + 2) * 78;
    const w = 2.0 + hash2d(p.seed + 67, dr) * 3.8;
    const dg = ctx.createLinearGradient(x, y, x, y + h);
    dg.addColorStop(0, 'rgba(102,4,8,0.82)');
    dg.addColorStop(0.75, 'rgba(138,8,14,0.68)');
    dg.addColorStop(1, 'rgba(92,4,6,0)');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y, w, h, w / 2);
    ctx.fill();

    // Glossy trail on roughness map so blood drips catch moonlight/flashlight
    rCtx.fillStyle = 'rgba(28,28,28,0.75)';
    rCtx.fillRect((x - w / 2) / 2, y / 2, Math.max(1, w / 2), h / 2);
  }

  // Micro skin pores, freckles & necrotic speckles
  ctx.fillStyle = 'rgba(0,0,0,0.26)';
  for (let d = 0; d < 920; d++) {
    const x = hash2d(p.seed + 44, d * 2) * size;
    const y = hash2d(p.seed + 44, d * 2 + 1) * size;
    const s = d % 5 === 0 ? 2.5 : 1.6;
    ctx.fillRect(x, y, s, s);
  }

  const albedo = new THREE.CanvasTexture(cColor);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = Math.min(4, maxAniso);

  const roughness = new THREE.CanvasTexture(cRough);
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  return { albedo, roughness };
}

/**
 * Generates a real tangent-space skin bump/normal texture with organic blisters,
 * wrinkles, and tissue ridges.
 */
function makeSkinNormalTexture(): THREE.CanvasTexture {
  const size = 256;
  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 380; i++) {
    const x = hash2d(11.3, i * 3) * size;
    const y = hash2d(11.3, i * 3 + 1) * size;
    const r = 3 + hash2d(11.3, i * 3 + 2) * 14;
    const lum = i % 2 === 0 ? 225 : 42;
    const g = hCtx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${lum},${lum},${lum},0.48)`);
    g.addColorStop(1, 'rgba(128,128,128,0)');
    hCtx.fillStyle = g;
    hCtx.beginPath();
    hCtx.arc(x, y, r, 0, Math.PI * 2);
    hCtx.fill();
  }

  // Wrinkle ridges
  hCtx.strokeStyle = 'rgba(28,28,28,0.48)';
  hCtx.lineWidth = 2;
  for (let w = 0; w < 30; w++) {
    const x = hash2d(27.5, w * 3) * size;
    const y = hash2d(27.5, w * 3 + 1) * size;
    hCtx.beginPath();
    hCtx.moveTo(x, y);
    hCtx.quadraticCurveTo(x + 14, y + (w % 2 ? 12 : -12), x + 28, y + 4);
    hCtx.stroke();
  }

  const hData = hCtx.getImageData(0, 0, size, size).data;
  const nCanvas = document.createElement('canvas');
  nCanvas.width = size;
  nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);
  const strength = 3.5;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const l = hData[(y * size + ((x - 1 + size) % size)) * 4] / 255;
      const r = hData[(y * size + ((x + 1) % size)) * 4] / 255;
      const u = hData[(((y - 1 + size) % size) * size + x) * 4] / 255;
      const d = hData[(((y + 1) % size) * size + x) * 4] / 255;
      const dx = (l - r) * strength;
      const dy = (u - d) * strength;
      const dz = 1.0;
      const inv = 1 / Math.hypot(dx, dy, dz);
      const idx = (y * size + x) * 4;
      nImg.data[idx] = Math.round((dx * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const tex = new THREE.CanvasTexture(nCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeClothTexture(hexBase: string, seed: number, maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = hexBase;
  ctx.fillRect(0, 0, size, size);

  // Crisp woven ripstop twill crosshatch
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let y = 0; y < size; y += 4) ctx.fillRect(0, y, size, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  for (let x = 0; x < size; x += 4) ctx.fillRect(x, 0, 1, size);
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let g = 0; g < size; g += 24) {
    ctx.fillRect(0, g, size, 2);
    ctx.fillRect(g, 0, 2, size);
  }

  // Deep vertical fold shadows
  for (let f = 0; f < 14; f++) {
    const x = hash2d(seed + 4, f) * size;
    const w = 18 + hash2d(seed + 6, f) * 24;
    const g = ctx.createLinearGradient(x - w, 0, x + w, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.28)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - w, 0, w * 2, size);
  }

  // Bottom hem mud & soot grime gradient
  const hemGrime = ctx.createLinearGradient(0, size * 0.62, 0, size);
  hemGrime.addColorStop(0, 'rgba(18,14,10,0)');
  hemGrime.addColorStop(1, 'rgba(12,9,7,0.68)');
  ctx.fillStyle = hemGrime;
  ctx.fillRect(0, size * 0.62, size, size * 0.38);

  // Dashed jacket seam stitching lines
  ctx.strokeStyle = 'rgba(210,200,185,0.18)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([6, 5]);
  for (const sx of [64, 256, 448]) {
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, size);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Tattered jagged rip holes showing dark rotting interior
  for (let r = 0; r < 10; r++) {
    const rx = hash2d(seed + 29, r * 3) * size;
    const ry = hash2d(seed + 29, r * 3 + 1) * size;
    const rw = 10 + hash2d(seed + 29, r * 3 + 2) * 26;
    const rh = 4 + hash2d(seed + 31, r) * 10;
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate((hash2d(seed + 33, r) - 0.5) * 0.9);
    ctx.fillStyle = 'rgba(10,6,6,0.72)';
    ctx.beginPath();
    ctx.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(195,180,165,0.28)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  // Dirt, mud, grease & dried arterial blood splatters
  for (let i = 0; i < 68; i++) {
    const x = hash2d(seed, i * 3) * size;
    const y = hash2d(seed, i * 3 + 1) * size;
    const r = 10 + hash2d(seed, i * 3 + 2) * 48;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(98,8,12,0.58)' : 'rgba(12,10,12,0.58)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine arterial spray droplets
  ctx.fillStyle = 'rgba(122,8,12,0.68)';
  for (let d = 0; d < 95; d++) {
    const x = hash2d(seed + 51, d * 2) * size;
    const y = hash2d(seed + 51, d * 2 + 1) * size;
    const dr = 1 + hash2d(seed + 53, d) * 3.2;
    ctx.beginPath();
    ctx.arc(x, y, dr, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(4, maxAniso);
  return tex;
}

function makeBloodTrailTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 118);
  g.addColorStop(0, 'rgba(116,6,10,0.94)');
  g.addColorStop(0.55, 'rgba(78,4,8,0.62)');
  g.addColorStop(1, 'rgba(32,2,4,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(128, 128, 92, 114, 0, 0, Math.PI * 2);
  ctx.fill();

  // Smeared hand & stump drag streaks
  for (let i = 0; i < 6; i++) {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(148,10,16,0.72)' : 'rgba(66,4,8,0.65)';
    ctx.lineWidth = 6 + (i % 3) * 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(68 + i * 22, 24);
    ctx.quadraticCurveTo(78 + i * 18, 128, 62 + i * 24, 232);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Mathematically sculpts a subdivided sphere into an organic rotting zombie skull
 * with sunken eye sockets, heavy brow, cheekbones, gaunt hollows, and asymmetry.
 */
function createSculptedHeadGeo(
  scale: number,
  isBloater: boolean,
  isBrute: boolean,
  isRunner: boolean,
  seed: number
): THREE.BufferGeometry {
  const r = 0.186 * scale;
  const geo = new THREE.SphereGeometry(r, 26, 20);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const nx = x / r;
    const ny = y / r;
    const nz = z / r;

    // Skull proportions (wide bloated jowls for bloater, narrow gaunt face for runner/walker)
    y *= isBloater ? 0.96 : 1.09;
    x *= isBloater ? 1.15 : isBrute ? 1.01 : 0.91;

    // Occipital rear skull curve
    if (nz < 0 && ny > -0.1) z -= 0.02 * scale * -nz * Math.max(0, ny + 0.1);

    // Deep sunken orbital sockets
    if (nz > 0.35 && ny > 0.0 && ny < 0.48) {
      const dL = Math.hypot((nx + 0.38) * 1.45, (ny - 0.22) * 1.75);
      const dR = Math.hypot((nx - 0.38) * 1.45, (ny - 0.22) * 1.75);
      const pit = Math.max(0, 1 - Math.min(dL, dR) / 0.36);
      z -= pit * pit * 0.05 * scale;
    }

    // Heavy furrowed brow ridge overhanging sockets
    if (nz > 0.42 && ny > 0.36 && ny < 0.62) {
      const ridge = Math.sin(((ny - 0.36) / 0.26) * Math.PI);
      const arch = Math.max(0, 1 - Math.abs(nx) * 1.05);
      z += ridge * arch * 0.03 * scale;
    }

    // Zygomatic cheekbones
    if (nz > 0.18 && ny > -0.22 && ny < 0.08) {
      const cheek = Math.max(0, 1 - Math.abs(Math.abs(nx) - 0.56) * 2.9);
      x += Math.sign(nx) * cheek * 0.022 * scale;
      z += cheek * 0.018 * scale;
    }

    // Gaunt hollow cheeks (opposite for bloated fat cheeks!)
    if (nz > 0.12 && ny < -0.12 && ny > -0.56) {
      const amt = Math.max(0, 1 - Math.abs(Math.abs(nx) - 0.54) * 2.6);
      if (isBloater) {
        x += Math.sign(nx) * amt * 0.028 * scale;
        z += amt * 0.014 * scale;
      } else {
        x -= Math.sign(nx) * amt * 0.028 * scale;
        z -= amt * 0.022 * scale;
      }
    }

    // Sunken temples
    if (Math.abs(nx) > 0.72 && ny > 0.16 && ny < 0.55 && nz > -0.25 && nz < 0.45) {
      x -= Math.sign(nx) * 0.018 * scale;
    }

    // Subtle organic asymmetry & rotting lumps
    const lump =
      Math.sin(nx * 5.2 + seed) * Math.cos(ny * 4.8 - seed * 0.7) * Math.sin(nz * 4.1 + 1.2);
    const amp = isBloater ? 0.02 : isRunner ? 0.008 : 0.01;
    x += lump * amp * scale;
    y += lump * amp * 0.6 * scale;
    z += lump * amp * scale;

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an organic tapered muscle limb (LatheGeometry) instead of straight cylinders.
 */
function createMuscleLimbGeo(
  topR: number,
  midR: number,
  botR: number,
  height: number,
  radialSegs = 12
): THREE.LatheGeometry {
  const half = height / 2;
  const pts = [
    new THREE.Vector2(Math.max(0.006, botR * 0.72), -half),
    new THREE.Vector2(botR, -half * 0.8),
    new THREE.Vector2(midR * 0.96, -half * 0.25),
    new THREE.Vector2(midR, half * 0.18),
    new THREE.Vector2(topR * 1.04, half * 0.68),
    new THREE.Vector2(topR * 0.84, half),
  ];
  return new THREE.LatheGeometry(pts, radialSegs);
}

interface ZombieSharedAssets {
  skins: Record<Zombie3dKind, THREE.MeshStandardMaterial>;
  coats: Record<Zombie3dKind, THREE.MeshStandardMaterial>;
  shirts: Record<Zombie3dKind, THREE.MeshStandardMaterial>;
  pants: THREE.MeshStandardMaterial;
  pantsBloody: THREE.MeshStandardMaterial;
  boots: THREE.MeshStandardMaterial;
  bone: THREE.MeshStandardMaterial;
  teethPlaque: THREE.MeshStandardMaterial;
  clawDark: THREE.MeshStandardMaterial;
  metalTrim: THREE.MeshStandardMaterial;
  bloodWet: THREE.MeshStandardMaterial;
  gutMeat: THREE.MeshStandardMaterial;
  brainMeat: THREE.MeshStandardMaterial;
  bileGlow: THREE.MeshStandardMaterial;
  hairMat: THREE.MeshStandardMaterial;
  tapeMat: THREE.MeshStandardMaterial;
  socketDark: THREE.MeshStandardMaterial;
  armorSteel: THREE.MeshStandardMaterial;
  visorGlass: THREE.MeshStandardMaterial;
  rustPatch: THREE.MeshStandardMaterial;
  strapMat: THREE.MeshStandardMaterial;
  hazardMat: THREE.MeshBasicMaterial;
  shadowMat: THREE.MeshBasicMaterial;
  bloodTrailMat: THREE.MeshBasicMaterial;
  sporeMat: THREE.MeshBasicMaterial;
  eyeMats: Record<Zombie3dKind, THREE.MeshBasicMaterial>;
  eyeGlowMats: Record<Zombie3dKind, THREE.MeshBasicMaterial>;
  eyeCore: THREE.MeshBasicMaterial;
  textures: THREE.Texture[];
  dispose: () => void;
}

function createZombieSharedAssets(maxAniso: number): ZombieSharedAssets {
  const normalTex = makeSkinNormalTexture();
  const bloodTrailTex = makeBloodTrailTexture();
  const textures: THREE.Texture[] = [normalTex, bloodTrailTex];

  const makeSkinMat = (kind: Zombie3dKind) => {
    const maps = makeSkinPbrMaps(kind, maxAniso);
    textures.push(maps.albedo, maps.roughness);
    return new THREE.MeshStandardMaterial({
      map: maps.albedo,
      normalMap: normalTex,
      normalScale: new THREE.Vector2(kind === 'bloater' ? 1.32 : 1.08, kind === 'bloater' ? 1.32 : 1.08),
      roughnessMap: maps.roughness,
      roughness: 1.0, // modulated by roughnessMap (dry matte 0.84 vs wet blood 0.12!)
      metalness: 0.05,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
    });
  };

  const makeClothMat = (hex: string, seed: number) => {
    const map = makeClothTexture(hex, seed, maxAniso);
    textures.push(map);
    return new THREE.MeshStandardMaterial({
      map,
      normalMap: normalTex,
      normalScale: new THREE.Vector2(0.62, 0.62),
      roughness: 0.94,
      metalness: 0.02,
    });
  };

  const pantsTex = makeClothTexture('#1b2029', 9.2, maxAniso);
  const pantsBloodTex = makeClothTexture('#3b1418', 15.7, maxAniso);
  textures.push(pantsTex, pantsBloodTex);

  const skins: Record<Zombie3dKind, THREE.MeshStandardMaterial> = {
    walker: makeSkinMat('walker'),
    runner: makeSkinMat('runner'),
    brute: makeSkinMat('brute'),
    bloater: makeSkinMat('bloater'),
    crawler: makeSkinMat('crawler'),
  };
  const coats: Record<Zombie3dKind, THREE.MeshStandardMaterial> = {
    walker: makeClothMat('#29303d', 2.4),
    runner: makeClothMat('#420d17', 5.8),
    brute: makeClothMat('#1f2630', 8.1),
    bloater: makeClothMat('#3a4028', 11.4),
    crawler: makeClothMat('#2e2623', 14.2),
  };
  const shirts: Record<Zombie3dKind, THREE.MeshStandardMaterial> = {
    walker: makeClothMat('#4a525e', 4.1),
    runner: makeClothMat('#701e18', 6.3),
    brute: makeClothMat('#323a44', 7.9),
    bloater: makeClothMat('#5c5845', 10.9),
    crawler: makeClothMat('#502020', 13.7),
  };

  const pants = new THREE.MeshStandardMaterial({
    map: pantsTex,
    roughness: 0.94,
    metalness: 0.02,
  });
  const pantsBloody = new THREE.MeshStandardMaterial({
    map: pantsBloodTex,
    roughness: 0.78,
    metalness: 0.05,
  });
  const boots = new THREE.MeshStandardMaterial({
    color: 0x151517,
    roughness: 0.56,
    metalness: 0.18,
  });
  const bone = new THREE.MeshStandardMaterial({
    color: 0xe2d4ba,
    roughness: 0.36,
    metalness: 0.04,
  });
  const teethPlaque = new THREE.MeshStandardMaterial({
    color: 0xc2ab6e,
    roughness: 0.44,
    metalness: 0.03,
  });
  const clawDark = new THREE.MeshStandardMaterial({
    color: 0x3b0b0c,
    roughness: 0.24,
    metalness: 0.14,
  });
  const metalTrim = new THREE.MeshStandardMaterial({
    color: 0x7b8594,
    roughness: 0.34,
    metalness: 0.86,
  });
  const bloodWet = new THREE.MeshStandardMaterial({
    color: 0x80060a,
    roughness: 0.12,
    metalness: 0.16,
    emissive: new THREE.Color(0x2e0202),
    emissiveIntensity: 0.28,
  });
  const gutMeat = new THREE.MeshStandardMaterial({
    color: 0x99343d,
    roughness: 0.18,
    metalness: 0.1,
    emissive: new THREE.Color(0x280608),
    emissiveIntensity: 0.18,
  });
  const brainMeat = new THREE.MeshStandardMaterial({
    color: 0xb04854,
    roughness: 0.22,
    metalness: 0.06,
  });
  const bileGlow = new THREE.MeshStandardMaterial({
    color: 0xcdf538,
    roughness: 0.16,
    metalness: 0.08,
    emissive: new THREE.Color(0x9ed414),
    emissiveIntensity: 0.92,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x181512,
    roughness: 0.95,
    metalness: 0.0,
  });
  const tapeMat = new THREE.MeshStandardMaterial({
    color: 0x9e9582,
    roughness: 0.88,
    metalness: 0.02,
  });
  const socketDark = new THREE.MeshStandardMaterial({
    color: 0x050303,
    roughness: 0.98,
    metalness: 0.0,
  });
  const armorSteel = new THREE.MeshStandardMaterial({
    color: 0x464f5c,
    roughness: 0.32,
    metalness: 0.82,
  });
  const visorGlass = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.14,
    metalness: 0.35,
    transparent: true,
    opacity: 0.36,
  });
  const rustPatch = new THREE.MeshStandardMaterial({
    color: 0x69341f,
    roughness: 0.74,
    metalness: 0.38,
  });
  const strapMat = new THREE.MeshStandardMaterial({
    color: 0x1c1a17,
    roughness: 0.84,
    metalness: 0.12,
  });
  const hazardMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const bloodTrailMat = new THREE.MeshBasicMaterial({
    map: bloodTrailTex,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const sporeMat = new THREE.MeshBasicMaterial({
    color: 0xbaff2a,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const eyeHex: Record<Zombie3dKind, number> = {
    walker: 0xbaff2a,
    runner: 0xff2222,
    brute: 0xff921c,
    bloater: 0xdcff1e,
    crawler: 0xff5518,
  };
  const eyeMats = {} as Record<Zombie3dKind, THREE.MeshBasicMaterial>;
  const eyeGlowMats = {} as Record<Zombie3dKind, THREE.MeshBasicMaterial>;
  (Object.keys(eyeHex) as Zombie3dKind[]).forEach((k) => {
    eyeMats[k] = new THREE.MeshBasicMaterial({ color: eyeHex[k] });
    eyeGlowMats[k] = new THREE.MeshBasicMaterial({
      color: eyeHex[k],
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  });
  const eyeCore = new THREE.MeshBasicMaterial({ color: 0xfffff2 });

  const dispose = () => {
    textures.forEach((t) => t.dispose());
    Object.values(skins).forEach((m) => m.dispose());
    Object.values(coats).forEach((m) => m.dispose());
    Object.values(shirts).forEach((m) => m.dispose());
    Object.values(eyeMats).forEach((m) => m.dispose());
    Object.values(eyeGlowMats).forEach((m) => m.dispose());
    pants.dispose();
    pantsBloody.dispose();
    boots.dispose();
    bone.dispose();
    teethPlaque.dispose();
    clawDark.dispose();
    metalTrim.dispose();
    bloodWet.dispose();
    gutMeat.dispose();
    brainMeat.dispose();
    bileGlow.dispose();
    hairMat.dispose();
    tapeMat.dispose();
    socketDark.dispose();
    armorSteel.dispose();
    visorGlass.dispose();
    rustPatch.dispose();
    strapMat.dispose();
    hazardMat.dispose();
    shadowMat.dispose();
    bloodTrailMat.dispose();
    sporeMat.dispose();
    eyeCore.dispose();
  };

  return {
    skins,
    coats,
    shirts,
    pants,
    pantsBloody,
    boots,
    bone,
    teethPlaque,
    clawDark,
    metalTrim,
    bloodWet,
    gutMeat,
    brainMeat,
    bileGlow,
    hairMat,
    tapeMat,
    socketDark,
    armorSteel,
    visorGlass,
    rustPatch,
    strapMat,
    hazardMat,
    shadowMat,
    bloodTrailMat,
    sporeMat,
    eyeMats,
    eyeGlowMats,
    eyeCore,
    textures,
    dispose,
  };
}

interface ZombieRig {
  kind: Zombie3dKind;
  bossVariant?: BossVariant;
  normHeight: number;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  breathGroup: THREE.Group;
  headGroup: THREE.Group;
  jawGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftForearmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  leftLegPivot: THREE.Group | null;
  rightLegPivot: THREE.Group | null;
  pustules?: THREE.Mesh[];
  spores?: THREE.Mesh[];
  bossLeftWing?: THREE.Group;
  bossRightWing?: THREE.Group;
  bossCapeStrips?: THREE.Mesh[];
  flashSkinMat: THREE.MeshStandardMaterial;
  animPhase?: number;
  lastAnimMs?: number;
  recoilX?: number;
  headRecoilX?: number;
  dispose: () => void;
}

/**
 * Shared hyper-detailed vertex-sculpted anatomical zombie head builder:
 * recessed sockets, glowing halo eyes, broken skull + glistening brain folds,
 * shredded hair tufts, snarling lip rims, curved teeth, wet tongue, dripping blood/bile.
 */
function buildZombieHead(
  kind: Zombie3dKind,
  assets: ZombieSharedAssets,
  flashSkinMat: THREE.MeshStandardMaterial,
  track: <T extends THREE.BufferGeometry>(g: T) => T,
  headScale: number,
  isBoss = false
): { headGroup: THREE.Group; jawGroup: THREE.Group } {
  const isBrute = kind === 'brute';
  const isBloater = kind === 'bloater';
  const isRunner = kind === 'runner';
  const isCrawler = kind === 'crawler';
  const eyeMat = assets.eyeMats[kind];
  const eyeGlowMat = assets.eyeGlowMats[kind];
  const seed = isBloater ? 4.2 : isBrute ? 2.1 : isRunner ? 6.5 : isCrawler ? 8.3 : 1.1;

  const headGroup = new THREE.Group();

  // Vertex-sculpted organic skull
  const skullGeo = track(createSculptedHeadGeo(headScale, isBloater, isBrute, isRunner, seed));
  const skull = new THREE.Mesh(skullGeo, flashSkinMat);
  skull.position.set(0, 0.035, 0);
  headGroup.add(skull);

  // Bloater swollen double-chin & saggy cheeks
  if (isBloater) {
    for (const side of [-1, 1] as const) {
      const jowlGeo = track(new THREE.SphereGeometry(0.098 * headScale, 12, 10));
      const jowl = new THREE.Mesh(jowlGeo, flashSkinMat);
      jowl.scale.set(1.05, 0.88, 0.96);
      jowl.position.set(side * 0.118 * headScale, -0.07 * headScale, 0.08 * headScale);
      headGroup.add(jowl);
    }
    const doubleChinGeo = track(new THREE.SphereGeometry(0.12 * headScale, 12, 8));
    const doubleChin = new THREE.Mesh(doubleChinGeo, flashSkinMat);
    doubleChin.scale.set(1.22, 0.62, 0.95);
    doubleChin.position.set(0, -0.148 * headScale, 0.068 * headScale);
    headGroup.add(doubleChin);
  }

  // Torn ears with chipped helix rim
  for (const side of [-1, 1] as const) {
    const earGeo = track(new THREE.SphereGeometry(0.042 * headScale, 10, 8));
    const ear = new THREE.Mesh(earGeo, flashSkinMat);
    ear.scale.set(0.38, 1.35, 0.78);
    ear.position.set(side * (isBloater ? 0.2 : 0.168) * headScale, 0.015 * headScale, -0.012);
    ear.rotation.z = side * -0.14;
    headGroup.add(ear);
  }

  // Rotted hollow triangular nasal bridge & septum cavity
  const noseBridgeGeo = track(new THREE.ConeGeometry(0.03 * headScale, 0.078 * headScale, 5));
  const noseBridge = new THREE.Mesh(noseBridgeGeo, flashSkinMat);
  noseBridge.position.set(0, 0.022 * headScale, 0.172 * headScale);
  noseBridge.rotation.x = 0.28;
  headGroup.add(noseBridge);

  const nosePitGeo = track(new THREE.ConeGeometry(0.024 * headScale, 0.056 * headScale, 4));
  const nosePit = new THREE.Mesh(nosePitGeo, assets.socketDark);
  nosePit.position.set(0, -0.008 * headScale, 0.188 * headScale);
  nosePit.rotation.x = -0.22;
  headGroup.add(nosePit);

  // Bloody nasal drip streaking down upper lip
  const noseDripGeo = track(new THREE.CylinderGeometry(0.005 * headScale, 0.0025 * headScale, 0.052 * headScale, 5));
  const noseDrip = new THREE.Mesh(noseDripGeo, isBloater && !isBoss ? assets.bileGlow : assets.bloodWet);
  noseDrip.position.set(0.008 * headScale, -0.036 * headScale, 0.186 * headScale);
  headGroup.add(noseDrip);

  // Furrowed forehead brow wrinkle ridges
  for (let br = 0; br < 2; br++) {
    const furrowGeo = track(new THREE.BoxGeometry((0.12 - br * 0.025) * headScale, 0.007 * headScale, 0.012 * headScale));
    const furrow = new THREE.Mesh(furrowGeo, assets.socketDark);
    furrow.position.set(0, (0.095 + br * 0.022) * headScale, 0.172 * headScale);
    furrow.rotation.z = br === 0 ? 0.03 : -0.04;
    headGroup.add(furrow);
  }

  // Torn dangling cheek flesh flap revealing molars on non-armored/non-bloater heads
  if (!isBrute && !isBloater) {
    const cheekSide = isRunner ? -1 : 1;
    const cheekTearGeo = track(new THREE.SphereGeometry(0.056 * headScale, 10, 8));
    const cheekTear = new THREE.Mesh(cheekTearGeo, assets.bloodWet);
    cheekTear.scale.set(0.55, 0.85, 0.72);
    cheekTear.position.set(cheekSide * 0.118 * headScale, -0.048 * headScale, 0.115 * headScale);
    headGroup.add(cheekTear);

    // Exposed bone molars inside torn cheek
    for (let m = 0; m < 3; m++) {
      const molarGeo = track(new THREE.BoxGeometry(0.016 * headScale, 0.022 * headScale, 0.018 * headScale));
      const molar = new THREE.Mesh(molarGeo, m === 1 ? assets.teethPlaque : assets.bone);
      molar.position.set(cheekSide * 0.106 * headScale, -0.052 * headScale, (0.088 + m * 0.022) * headScale);
      headGroup.add(molar);
    }

    // Hanging flap of torn cheek skin
    const flapGeo = track(new THREE.ConeGeometry(0.028 * headScale, 0.072 * headScale, 4));
    const flap = new THREE.Mesh(flapGeo, flashSkinMat);
    flap.rotation.x = Math.PI + 0.18;
    flap.rotation.z = cheekSide * 0.32;
    flap.position.set(cheekSide * 0.132 * headScale, -0.095 * headScale, 0.112 * headScale);
    headGroup.add(flap);
  }

  // Ragged rotting hair tufts on non-helmeted non-boss zombies
  if (!isBrute && !isBoss) {
    const tuftCount = isBloater ? 6 : 11;
    for (let h = 0; h < tuftCount; h++) {
      const ang = -1.2 + (h / (tuftCount - 1)) * 2.4;
      const tuftGeo = track(new THREE.ConeGeometry(0.028 * headScale, (0.095 + (h % 3) * 0.025) * headScale, 5));
      const tuft = new THREE.Mesh(tuftGeo, assets.hairMat);
      tuft.position.set(
        Math.sin(ang) * 0.145 * headScale,
        (0.175 + Math.cos(ang * 1.4) * 0.025) * headScale,
        (Math.cos(ang) * 0.08 - 0.085) * headScale
      );
      tuft.rotation.x = -0.55 - Math.abs(ang) * 0.18;
      tuft.rotation.z = -ang * 0.52;
      headGroup.add(tuft);
    }

    // Cracked open skull revealing white bone rim & glistening brain convolutions!
    const woundX = isRunner ? 0.058 : -0.062;
    const scalpWoundGeo = track(new THREE.SphereGeometry(0.096 * headScale, 12, 8));
    const scalpWound = new THREE.Mesh(scalpWoundGeo, assets.bloodWet);
    scalpWound.scale.set(1.05, 0.42, 0.88);
    scalpWound.position.set(woundX * headScale, 0.185 * headScale, 0.052 * headScale);
    scalpWound.rotation.z = isRunner ? -0.34 : 0.34;
    headGroup.add(scalpWound);

    for (let b = -1; b <= 1; b++) {
      const foldGeo = track(new THREE.TorusGeometry(0.024 * headScale, 0.011 * headScale, 6, 10));
      const fold = new THREE.Mesh(foldGeo, assets.brainMeat);
      fold.position.set(
        (woundX + b * 0.022) * headScale,
        0.203 * headScale,
        (0.05 + Math.abs(b) * 0.008) * headScale
      );
      fold.rotation.set(Math.PI / 2, 0.2 * b, isRunner ? -0.34 : 0.34);
      headGroup.add(fold);
    }

    const boneRimGeo = track(new THREE.TorusGeometry(0.056 * headScale, 0.013 * headScale, 6, 14));
    boneRimGeo.rotateX(Math.PI / 2);
    const boneRim = new THREE.Mesh(boneRimGeo, assets.bone);
    boneRim.position.set(woundX * headScale, 0.194 * headScale, 0.054 * headScale);
    boneRim.rotation.z = isRunner ? -0.34 : 0.34;
    headGroup.add(boneRim);
  }

  // Brute armored ballistic riot helmet + translucent cracked visor shield + chin strap + radio mic (non-boss only; bosses wear custom helms/crowns/masks!)
  if (isBrute && !isBoss) {
    const helmGeo = track(new THREE.SphereGeometry(0.232 * headScale, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56));
    const helm = new THREE.Mesh(helmGeo, assets.armorSteel);
    helm.position.set(0, 0.068 * headScale, -0.006);
    headGroup.add(helm);

    const rimGeo = track(new THREE.TorusGeometry(0.226 * headScale, 0.016 * headScale, 6, 20));
    rimGeo.rotateX(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, assets.strapMat);
    rim.position.set(0, 0.065 * headScale, -0.006);
    headGroup.add(rim);

    // Translucent raised riot visor shield
    const visorGeo = track(
      new THREE.CylinderGeometry(0.232 * headScale, 0.224 * headScale, 0.115 * headScale, 16, 1, true, -Math.PI * 0.44, Math.PI * 0.88)
    );
    const visor = new THREE.Mesh(visorGeo, assets.visorGlass);
    visor.position.set(0, 0.105 * headScale, 0.025 * headScale);
    visor.rotation.x = -0.18;
    headGroup.add(visor);

    const nvgGeo = track(new THREE.BoxGeometry(0.095 * headScale, 0.06 * headScale, 0.052 * headScale));
    const nvg = new THREE.Mesh(nvgGeo, assets.rustPatch);
    nvg.position.set(0, 0.182 * headScale, 0.194 * headScale);
    headGroup.add(nvg);

    const lampGeo = track(new THREE.CylinderGeometry(0.02 * headScale, 0.02 * headScale, 0.018 * headScale, 10));
    lampGeo.rotateX(Math.PI / 2);
    const lamp = new THREE.Mesh(lampGeo, assets.hazardMat);
    lamp.position.set(0, 0.182 * headScale, 0.224 * headScale);
    headGroup.add(lamp);

    for (const side of [-1, 1] as const) {
      const strapGeo = track(new THREE.BoxGeometry(0.022 * headScale, 0.18 * headScale, 0.032 * headScale));
      const strap = new THREE.Mesh(strapGeo, assets.strapMat);
      strap.position.set(side * 0.165 * headScale, -0.02 * headScale, 0.03 * headScale);
      strap.rotation.z = side * 0.28;
      headGroup.add(strap);
    }

    // Cracked diagonal slash across riot visor
    const crackGeo = track(new THREE.BoxGeometry(0.008 * headScale, 0.11 * headScale, 0.01 * headScale));
    const crack = new THREE.Mesh(crackGeo, assets.metalTrim);
    crack.position.set(0.055 * headScale, 0.11 * headScale, 0.238 * headScale);
    crack.rotation.z = 0.48;
    headGroup.add(crack);

    // Tactical helmet chin-buckle, comms ear-cup & radio antenna
    const buckleGeo = track(new THREE.BoxGeometry(0.036 * headScale, 0.026 * headScale, 0.022 * headScale));
    const chinBuckle = new THREE.Mesh(buckleGeo, assets.metalTrim);
    chinBuckle.position.set(-0.075 * headScale, -0.102 * headScale, 0.105 * headScale);
    headGroup.add(chinBuckle);

    const earCupGeo = track(new THREE.CylinderGeometry(0.052 * headScale, 0.052 * headScale, 0.042 * headScale, 12));
    earCupGeo.rotateZ(Math.PI / 2);
    const earCup = new THREE.Mesh(earCupGeo, assets.strapMat);
    earCup.position.set(-0.205 * headScale, 0.022 * headScale, -0.01 * headScale);
    headGroup.add(earCup);

    const antGeo = track(new THREE.CylinderGeometry(0.005 * headScale, 0.008 * headScale, 0.26 * headScale, 6));
    const ant = new THREE.Mesh(antGeo, assets.metalTrim);
    ant.position.set(-0.22 * headScale, 0.21 * headScale, -0.05 * headScale);
    ant.rotation.z = 0.12;
    headGroup.add(ant);
  }

  // Bloater glowing toxic face boils & dripping acid fissure cracks (non-boss only; bosses use realistic dark boils)
  if (isBloater && !isBoss) {
    for (const [bx, by, bz, br] of [
      [-0.125, 0.065, 0.145, 0.032],
      [0.132, -0.015, 0.152, 0.026],
      [0.088, 0.15, 0.118, 0.034],
      [-0.085, -0.06, 0.172, 0.022],
      [0.04, 0.11, 0.165, 0.018],
      [-0.15, -0.03, 0.11, 0.024],
    ]) {
      const boilGeo = track(new THREE.SphereGeometry(br * headScale, 10, 8));
      const boil = new THREE.Mesh(boilGeo, assets.bileGlow);
      boil.position.set(bx * headScale, by * headScale, bz * headScale);
      headGroup.add(boil);
    }
    const fissureGeo = track(new THREE.CylinderGeometry(0.007 * headScale, 0.003 * headScale, 0.11 * headScale, 5));
    const fissure = new THREE.Mesh(fissureGeo, assets.bileGlow);
    fissure.position.set(-0.095 * headScale, 0.02 * headScale, 0.168 * headScale);
    fissure.rotation.z = 0.24;
    headGroup.add(fissure);
  }

  // Deep orbital sockets + eyes (bosses have realistic wet glossy horror eyes with dark sclera & iris — zero blinding light halos!)
  for (const side of [-1, 1] as const) {
    const sockGeo = track(new THREE.SphereGeometry(0.05 * headScale, 10, 8));
    const sock = new THREE.Mesh(sockGeo, assets.socketDark);
    sock.scale.set(1.06, 0.86, 0.62);
    sock.position.set(side * 0.066 * headScale, 0.044 * headScale, 0.156 * headScale);
    headGroup.add(sock);

    if (isBoss) {
      // Realistic recessed wet horror eyes: yellowed/bloodshot sclera + dark iris + black pupil + upper/lower eyelids + heavy brow ridge (zero glow halos!)
      const scleraGeo = track(new THREE.SphereGeometry(0.028 * headScale, 12, 10));
      const sclera = new THREE.Mesh(scleraGeo, assets.bone);
      sclera.position.set(side * 0.066 * headScale, 0.044 * headScale, 0.172 * headScale);
      headGroup.add(sclera);

      const irisGeo = track(new THREE.SphereGeometry(0.017 * headScale, 10, 8));
      const iris = new THREE.Mesh(irisGeo, assets.gutMeat);
      iris.position.set(side * 0.066 * headScale, 0.044 * headScale, 0.187 * headScale);
      headGroup.add(iris);

      const pupilGeo = track(new THREE.SphereGeometry(0.0105 * headScale, 8, 6));
      const pupil = new THREE.Mesh(pupilGeo, assets.clawDark);
      pupil.position.set(side * 0.066 * headScale, 0.044 * headScale, 0.198 * headScale);
      headGroup.add(pupil);

      // Sculpted upper & lower heavy scarred eyelids wrapping the eyeball
      const lidGeo = track(new THREE.TorusGeometry(0.032 * headScale, 0.008 * headScale, 6, 12, Math.PI));
      const upperLid = new THREE.Mesh(lidGeo, flashSkinMat);
      upperLid.position.set(side * 0.066 * headScale, 0.052 * headScale, 0.178 * headScale);
      upperLid.rotation.z = side * 0.22;
      headGroup.add(upperLid);
      const lowerLid = new THREE.Mesh(lidGeo, assets.bloodWet);
      lowerLid.position.set(side * 0.066 * headScale, 0.035 * headScale, 0.178 * headScale);
      lowerLid.rotation.x = Math.PI;
      lowerLid.rotation.z = side * -0.06;
      headGroup.add(lowerLid);

      // Heavy scowling brow ridge + temple frown creases above each eye
      const browGeo = track(new THREE.BoxGeometry(0.094 * headScale, 0.024 * headScale, 0.048 * headScale));
      const brow = new THREE.Mesh(browGeo, flashSkinMat);
      brow.position.set(side * 0.066 * headScale, 0.084 * headScale, 0.176 * headScale);
      brow.rotation.z = side * 0.25;
      headGroup.add(brow);

      // Cheekbone ridge + surgical iron staples across scarred cheek on left/right side
      const scarX = side * 0.095 * headScale;
      const scarLine = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.008 * headScale, 0.072 * headScale, 0.012 * headScale)),
        assets.bloodWet
      );
      scarLine.position.set(scarX, -0.012 * headScale, 0.156 * headScale);
      scarLine.rotation.z = side * -0.28;
      headGroup.add(scarLine);
      for (let st = -1; st <= 1; st++) {
        const staple = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.022 * headScale, 0.0045 * headScale, 0.009 * headScale)),
          assets.metalTrim
        );
        staple.position.set(
          scarX + st * 0.006 * side * headScale,
          (-0.012 + st * 0.02) * headScale,
          0.163 * headScale
        );
        staple.rotation.z = side * -0.28;
        headGroup.add(staple);
      }
    } else {
      const eyeGeo = track(new THREE.SphereGeometry(0.028 * headScale, 10, 8));
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(side * 0.066 * headScale, 0.044 * headScale, 0.186 * headScale);
      headGroup.add(eye);

      const coreEyeGeo = track(new THREE.SphereGeometry(0.012 * headScale, 8, 6));
      const coreEye = new THREE.Mesh(coreEyeGeo, assets.eyeCore);
      coreEye.position.set(side * 0.066 * headScale, 0.044 * headScale, 0.21 * headScale);
      headGroup.add(coreEye);

      const haloGeo = track(new THREE.SphereGeometry(0.064 * headScale, 8, 8));
      const halo = new THREE.Mesh(haloGeo, eyeGlowMat);
      halo.position.set(side * 0.066 * headScale, 0.044 * headScale, 0.19 * headScale);
      headGroup.add(halo);
    }

    // Blood tear streak & dark bruised vein beneath each eye socket
    const tearGeo = track(new THREE.CylinderGeometry(0.007 * headScale, 0.0025 * headScale, 0.082 * headScale, 5));
    const tear = new THREE.Mesh(tearGeo, isBloater && !isBoss ? assets.bileGlow : assets.bloodWet);
    tear.position.set(side * 0.07 * headScale, -0.014 * headScale, 0.176 * headScale);
    tear.rotation.z = side * -0.08;
    headGroup.add(tear);
  }

  // Dark gaping mouth cavity framed by torn bloody upper lip arc
  const mouthCavityGeo = track(new THREE.CylinderGeometry(0.072 * headScale, 0.068 * headScale, 0.095 * headScale, 12));
  const mouthCavity = new THREE.Mesh(mouthCavityGeo, assets.socketDark);
  mouthCavity.scale.set(1.12, 1.0, 0.72);
  mouthCavity.position.set(0, -0.094 * headScale, 0.128 * headScale);
  headGroup.add(mouthCavity);

  const upperLipGeo = track(new THREE.TorusGeometry(0.072 * headScale, 0.014 * headScale, 6, 14, Math.PI));
  const upperLip = new THREE.Mesh(upperLipGeo, assets.bloodWet);
  upperLip.position.set(0, -0.056 * headScale, 0.165 * headScale);
  headGroup.add(upperLip);

  // Upper crooked jagged ivory & plaque-stained fangs/teeth
  for (let t = -3; t <= 3; t++) {
    const isFang = Math.abs(t) === 2;
    const isBroken = t === 0;
    const toothH = (isFang ? 0.048 : isBroken ? 0.019 : 0.034) * headScale;
    const toothGeo = track(new THREE.ConeGeometry(0.011 * headScale, toothH, 5));
    toothGeo.rotateX(Math.PI);
    const tooth = new THREE.Mesh(toothGeo, Math.abs(t) % 2 === 1 ? assets.teethPlaque : assets.bone);
    const ang = t * 0.24;
    tooth.position.set(
      Math.sin(ang) * 0.068 * headScale,
      -0.058 * headScale,
      (0.116 + Math.cos(ang) * 0.062) * headScale
    );
    tooth.rotation.z = t * 0.06;
    headGroup.add(tooth);
  }

  // Exposed jaw hinge tendons connecting cheeks to gaping mandible
  for (const side of [-1, 1] as const) {
    const hingeGeo = track(new THREE.CylinderGeometry(0.009 * headScale, 0.006 * headScale, 0.088 * headScale, 5));
    const hinge = new THREE.Mesh(hingeGeo, assets.gutMeat);
    hinge.position.set(side * 0.088 * headScale, -0.082 * headScale, 0.118 * headScale);
    hinge.rotation.z = side * 0.22;
    headGroup.add(hinge);
  }

  // Articulated rounded lower jaw + lower teeth + curved wet tongue + hanging blood/bile ropes
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, -0.076 * headScale, 0.04 * headScale);
  headGroup.add(jawGroup);

  const jawGeo = track(new THREE.SphereGeometry((isBloater ? 0.12 : 0.098) * headScale, 14, 10));
  const jaw = new THREE.Mesh(jawGeo, flashSkinMat);
  jaw.scale.set(isBloater ? 1.15 : 0.96, 0.62, 1.05);
  jaw.position.set(0, -0.068 * headScale, 0.068 * headScale);
  jawGroup.add(jaw);

  const chinBloodGeo = track(new THREE.SphereGeometry(0.065 * headScale, 10, 8));
  const chinBlood = new THREE.Mesh(chinBloodGeo, isBloater && !isBoss ? assets.bileGlow : assets.bloodWet);
  chinBlood.scale.set(1.22, 0.56, 0.45);
  chinBlood.position.set(0, -0.058 * headScale, 0.145 * headScale);
  jawGroup.add(chinBlood);

  // Curved hanging red tongue (`TubeGeometry`)
  const tongueCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.015 * headScale, 0.055 * headScale),
    new THREE.Vector3(0.008 * headScale, -0.012 * headScale, 0.12 * headScale),
    new THREE.Vector3(0.012 * headScale, -0.055 * headScale, 0.16 * headScale),
  ]);
  const tongueGeo = track(new THREE.TubeGeometry(tongueCurve, 8, 0.018 * headScale, 6, false));
  const tongue = new THREE.Mesh(tongueGeo, assets.brainMeat);
  jawGroup.add(tongue);

  // Hanging wet blood / toxic saliva strands
  for (let d = -2; d <= 2; d++) {
    if (d === 0) continue;
    const strandH = (0.09 + (Math.abs(d) === 1 ? 0.045 : 0.015)) * headScale;
    const strandGeo = track(new THREE.CylinderGeometry(0.007 * headScale, 0.003 * headScale, strandH, 5));
    const strand = new THREE.Mesh(strandGeo, isBloater && !isBoss ? assets.bileGlow : assets.bloodWet);
    strand.position.set(d * 0.028 * headScale, -0.105 * headScale, 0.15 * headScale);
    jawGroup.add(strand);
  }

  for (let t = -2; t <= 2; t++) {
    const lToothGeo = track(new THREE.ConeGeometry(0.01 * headScale, 0.03 * headScale, 5));
    const lTooth = new THREE.Mesh(lToothGeo, assets.bone);
    const ang = t * 0.25;
    lTooth.position.set(
      Math.sin(ang) * 0.062 * headScale,
      -0.018 * headScale,
      (0.08 + Math.cos(ang) * 0.056) * headScale
    );
    jawGroup.add(lTooth);
  }

  return { headGroup, jawGroup };
}

/**
 * Shared organic muscle arm with shoulder deltoid, elbow joint, wrist tape option,
 * sculpted palm, thumb, and multi-jointed curled clawed fingers!
 */
function buildZombieArm(
  side: -1 | 1,
  shoulderX: number,
  shoulderY: number,
  armScale: number,
  coatMat: THREE.MeshStandardMaterial,
  skinMat: THREE.MeshStandardMaterial,
  clawMat: THREE.MeshStandardMaterial,
  assets: ZombieSharedAssets,
  track: <T extends THREE.BufferGeometry>(g: T) => T,
  baseReachX: number,
  wristTape = false,
  skipWristGear = false
) {
  const armPivot = new THREE.Group();
  armPivot.position.set(side * shoulderX, shoulderY, 0.01);

  // Deltoid shoulder muscle cap
  const shoulderGeo = track(new THREE.SphereGeometry(0.078 * armScale, 12, 10));
  const shoulder = new THREE.Mesh(shoulderGeo, coatMat);
  shoulder.scale.set(1.05, 1.0, 0.96);
  armPivot.add(shoulder);

  // Organic tapered bicep / upper sleeve
  const upperArmGeo = track(
    createMuscleLimbGeo(0.072 * armScale, 0.064 * armScale, 0.054 * armScale, 0.34, 12)
  );
  const upperArm = new THREE.Mesh(upperArmGeo, coatMat);
  upperArm.position.set(side * 0.025, -0.15, 0.04);
  upperArm.rotation.x = -0.35;
  upperArm.rotation.z = side * 0.16;
  armPivot.add(upperArm);

  // Torn sleeve cuff ring + jagged hanging fabric fringes at elbow
  const cuffGeo = track(new THREE.TorusGeometry(0.054 * armScale, 0.013 * armScale, 6, 12));
  cuffGeo.rotateX(Math.PI / 2);
  const cuff = new THREE.Mesh(cuffGeo, coatMat);
  cuff.position.set(side * 0.048, -0.275, 0.088);
  cuff.rotation.x = -0.35;
  armPivot.add(cuff);
  for (let f = 0; f < 4; f++) {
    const ang = (f / 4) * Math.PI * 2 + 0.4;
    const shredGeo = track(new THREE.ConeGeometry(0.018 * armScale, 0.068 * armScale, 4));
    shredGeo.rotateX(Math.PI);
    const shred = new THREE.Mesh(shredGeo, coatMat);
    shred.position.set(
      side * 0.048 + Math.cos(ang) * 0.05 * armScale,
      -0.312,
      0.088 + Math.sin(ang) * 0.05 * armScale
    );
    shred.rotation.x = -0.28;
    armPivot.add(shred);
  }

  const forearmPivot = new THREE.Group();
  forearmPivot.position.set(side * 0.055, -0.29, 0.1);
  armPivot.add(forearmPivot);

  // Bony elbow sphere
  const elbowGeo = track(new THREE.SphereGeometry(0.052 * armScale, 10, 8));
  const elbow = new THREE.Mesh(elbowGeo, skinMat);
  forearmPivot.add(elbow);

  // Organic tapered forearm + exposed dorsal tendon/bone ridge
  const forearmGeo = track(
    createMuscleLimbGeo(0.056 * armScale, 0.049 * armScale, 0.036 * armScale, 0.32, 12)
  );
  const forearm = new THREE.Mesh(forearmGeo, skinMat);
  forearm.position.set(0, -0.05, 0.13);
  forearm.rotation.x = -1.25;
  forearmPivot.add(forearm);

  const tendonGeo = track(new THREE.CylinderGeometry(0.008 * armScale, 0.006 * armScale, 0.19 * armScale, 5));
  tendonGeo.rotateX(-1.25);
  const tendon = new THREE.Mesh(tendonGeo, assets.bone);
  tendon.position.set(side * 0.016 * armScale, -0.035, 0.165);
  forearmPivot.add(tendon);

  if (!skipWristGear) {
    if (wristTape) {
      const tapeGeo = track(new THREE.CylinderGeometry(0.042 * armScale, 0.039 * armScale, 0.075, 10));
      tapeGeo.rotateX(-1.25);
      const tape = new THREE.Mesh(tapeGeo, assets.tapeMat);
      tape.position.set(0, -0.082, 0.235);
      forearmPivot.add(tape);
    } else {
      // Tattered leather watch/restraint cuff strap on bare wrists
      const strapGeo = track(new THREE.TorusGeometry(0.04 * armScale, 0.007 * armScale, 6, 12));
      strapGeo.rotateX(0.32);
      const strap = new THREE.Mesh(strapGeo, assets.strapMat);
      strap.position.set(0, -0.086, 0.245);
      forearmPivot.add(strap);
      const watchGeo = track(new THREE.BoxGeometry(0.022 * armScale, 0.012 * armScale, 0.026 * armScale));
      const watch = new THREE.Mesh(watchGeo, assets.metalTrim);
      watch.position.set(0, -0.052, 0.245);
      forearmPivot.add(watch);
    }
  }

  // Sculpted hand palm + dorsal knuckle swells + curved thumb + 4 articulated 2-joint curled bloodied fingers!
  const handGroup = new THREE.Group();
  handGroup.position.set(0, -0.095, 0.295);
  forearmPivot.add(handGroup);

  const palmGeo = track(new THREE.SphereGeometry(0.048 * armScale, 10, 8));
  const palm = new THREE.Mesh(palmGeo, skinMat);
  palm.scale.set(1.05, 0.96, 0.62);
  handGroup.add(palm);

  for (let k = 0; k < 4; k++) {
    const kx = (-0.028 + k * 0.019) * armScale;
    const knGeo = track(new THREE.SphereGeometry(0.011 * armScale, 6, 6));
    const kn = new THREE.Mesh(knGeo, assets.bone);
    kn.position.set(kx, 0.028 * armScale, 0.018 * armScale);
    handGroup.add(kn);
  }

  // Thumb
  const thumbGeo = track(new THREE.CylinderGeometry(0.013 * armScale, 0.009 * armScale, 0.058 * armScale, 6));
  thumbGeo.rotateX(Math.PI * 0.38);
  const thumb = new THREE.Mesh(thumbGeo, assets.clawDark);
  thumb.position.set(-side * 0.042 * armScale, -0.028 * armScale, 0.028 * armScale);
  thumb.rotation.z = side * 0.65;
  handGroup.add(thumb);

  // 4 curled bony fingers with sharper dark blood-caked clawed tips
  const fingerX = [-0.03, -0.01, 0.01, 0.03];
  fingerX.forEach((fx, idx) => {
    const fLen = idx === 1 || idx === 2 ? 0.068 : 0.056;
    const proxGeo = track(new THREE.CylinderGeometry(0.01 * armScale, 0.008 * armScale, fLen * armScale, 6));
    proxGeo.rotateX(Math.PI * 0.42);
    const prox = new THREE.Mesh(proxGeo, skinMat);
    prox.position.set(fx * armScale, 0.016 * armScale, 0.032 * armScale);
    prox.rotation.z = fx * -1.9;
    handGroup.add(prox);

    const clawGeo = track(new THREE.ConeGeometry(0.0085 * armScale, 0.046 * armScale, 5));
    clawGeo.rotateX(Math.PI * 0.68);
    const claw = new THREE.Mesh(clawGeo, idx % 2 === 0 ? clawMat : assets.clawDark);
    claw.position.set(fx * 1.15 * armScale, -0.002 * armScale, (0.068 + (idx === 1 || idx === 2 ? 0.008 : 0)) * armScale);
    claw.rotation.z = fx * -2.0;
    handGroup.add(claw);
  });

  armPivot.rotation.x = baseReachX;
  armPivot.rotation.z = side * 0.22;
  forearmPivot.rotation.x = -0.18;

  return { armPivot, forearmPivot, handGroup };
}

/**
 * Specialized 3D LEG-MISSING / ONE-LEGGED CRAWLER ZOMBIE ("euta khuta navaera girsera aaune").
 * Pulls itself fiercely along the ground with bloody reaching hands while dragging a twisted right leg
 * and trailing an amputated concentric-meat stump with shattered exposed bone across a glistening blood trail!
 */
function buildCrawlerRig(assets: ZombieSharedAssets): ZombieRig {
  const geometries: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const flashSkinMat = assets.skins.crawler.clone();
  const coatMat = assets.coats.crawler;
  const shirtMat = assets.shirts.crawler;

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  const breathGroup = new THREE.Group();
  root.add(bodyPivot);
  bodyPivot.add(breathGroup);

  // Grounded shadow + glistening wide smeared blood trail behind the crawler
  const shadowGeo = track(new THREE.CircleGeometry(0.62, 24));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(shadowGeo, assets.shadowMat);
  shadow.position.set(0, -0.555, -0.06);
  shadow.scale.set(1.28, 1, 0.68);
  root.add(shadow);

  const trailGeo = track(new THREE.PlaneGeometry(0.76, 0.96));
  trailGeo.rotateX(-Math.PI / 2);
  const bloodTrail = new THREE.Mesh(trailGeo, assets.bloodTrailMat);
  bloodTrail.position.set(-0.08, -0.548, -0.48);
  root.add(bloodTrail);

  // Horizontal crawling torso pitched toward player
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, -0.18, 0.08);
  torsoGroup.rotation.x = 0.68;
  breathGroup.add(torsoGroup);

  // Organic tapered torso core
  const torsoGeo = track(createMuscleLimbGeo(0.27, 0.24, 0.21, 0.6, 14));
  const torso = new THREE.Mesh(torsoGeo, shirtMat);
  torso.scale.set(1.06, 1.0, 0.62);
  torsoGroup.add(torso);

  // Shredded coat shoulders
  const vestGeo = track(createMuscleLimbGeo(0.285, 0.26, 0.23, 0.42, 14));
  const vest = new THREE.Mesh(vestGeo, coatMat);
  vest.scale.set(1.08, 1.0, 0.64);
  vest.position.set(0, 0.09, -0.01);
  torsoGroup.add(vest);

  // Exposed curved bloody ribs + dark gore cavity + trailing intestines!
  const woundGeo = track(new THREE.SphereGeometry(0.14, 12, 10));
  const wound = new THREE.Mesh(woundGeo, assets.bloodWet);
  wound.scale.set(1.0, 1.15, 0.35);
  wound.position.set(0, 0.02, 0.13);
  torsoGroup.add(wound);
  for (let r = 0; r < 3; r++) {
    const ribGeo = track(new THREE.TorusGeometry(0.095, 0.014, 6, 12, Math.PI));
    const rib = new THREE.Mesh(ribGeo, assets.bone);
    rib.position.set(0, 0.11 - r * 0.072, 0.125);
    rib.rotation.x = 0.2;
    torsoGroup.add(rib);
  }
  const gutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, -0.22, 0.09),
    new THREE.Vector3(-0.14, -0.34, 0.18),
    new THREE.Vector3(-0.04, -0.44, 0.1),
    new THREE.Vector3(0.06, -0.38, 0.15),
  ]);
  const gutGeo = track(new THREE.TubeGeometry(gutCurve, 12, 0.022, 7, false));
  const gut = new THREE.Mesh(gutGeo, assets.gutMeat);
  torsoGroup.add(gut);

  // Sculpted pelvis low on ground
  const pelvisGeo = track(new THREE.SphereGeometry(0.22, 14, 10));
  const pelvis = new THREE.Mesh(pelvisGeo, assets.pantsBloody);
  pelvis.scale.set(1.12, 0.56, 0.72);
  pelvis.position.set(0, -0.32, -0.02);
  torsoGroup.add(pelvis);

  // LEFT LEG — SEVERED / AMPUTATED STUMP WITH CONCENTRIC GORE & SHATTERED EXPOSED BONE!
  const leftStumpGroup = new THREE.Group();
  leftStumpGroup.position.set(-0.145, -0.44, -0.04);
  leftStumpGroup.rotation.x = -0.58;
  torsoGroup.add(leftStumpGroup);

  const stumpCuffGeo = track(createMuscleLimbGeo(0.09, 0.084, 0.076, 0.24, 12));
  const stumpCuff = new THREE.Mesh(stumpCuffGeo, assets.pantsBloody);
  stumpCuff.position.set(0, -0.1, 0);
  leftStumpGroup.add(stumpCuff);

  // Ragged shredded trouser ribbons hanging around the amputated cuff
  for (let rs = 0; rs < 5; rs++) {
    const a = (rs / 5) * Math.PI * 2;
    const rFlapGeo = track(new THREE.ConeGeometry(0.024, 0.095, 4));
    rFlapGeo.rotateX(Math.PI);
    const rFlap = new THREE.Mesh(rFlapGeo, assets.pantsBloody);
    rFlap.position.set(Math.cos(a) * 0.072, -0.23, Math.sin(a) * 0.072);
    leftStumpGroup.add(rFlap);
  }

  // Dragged bloody tendon strands trailing behind stump
  for (let ts = -1; ts <= 1; ts++) {
    const strandCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ts * 0.032, -0.21, -0.02),
      new THREE.Vector3(ts * 0.048, -0.34, -0.12),
      new THREE.Vector3(ts * 0.024, -0.46, -0.22),
    ]);
    leftStumpGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(strandCurve, 8, 0.009, 5, false)), assets.gutMeat));
  }

  // Concentric raw muscle ring + dark wet arterial gore cap
  const muscleRingGeo = track(new THREE.TorusGeometry(0.062, 0.018, 8, 12));
  muscleRingGeo.rotateX(Math.PI / 2);
  const muscleRing = new THREE.Mesh(muscleRingGeo, assets.gutMeat);
  muscleRing.position.set(0, -0.215, 0);
  leftStumpGroup.add(muscleRing);

  const goreCapGeo = track(new THREE.SphereGeometry(0.078, 10, 8));
  const goreCap = new THREE.Mesh(goreCapGeo, assets.bloodWet);
  goreCap.scale.set(1.04, 0.56, 1.04);
  goreCap.position.set(0, -0.21, 0);
  leftStumpGroup.add(goreCap);

  // Shattered jagged tibia bone shaft + secondary splinter!
  const boneShaftGeo = track(createMuscleLimbGeo(0.028, 0.021, 0.024, 0.22, 8));
  const boneShaft = new THREE.Mesh(boneShaftGeo, assets.bone);
  boneShaft.position.set(0.012, -0.295, 0.014);
  boneShaft.rotation.z = 0.14;
  leftStumpGroup.add(boneShaft);

  const boneTipGeo = track(new THREE.ConeGeometry(0.022, 0.068, 6));
  const boneTip = new THREE.Mesh(boneTipGeo, assets.bone);
  boneTip.position.set(-0.004, -0.415, 0.018);
  boneTip.rotation.x = Math.PI;
  boneTip.rotation.z = -0.16;
  leftStumpGroup.add(boneTip);

  const splinterGeo = track(new THREE.ConeGeometry(0.012, 0.11, 5));
  const splinter = new THREE.Mesh(splinterGeo, assets.bone);
  splinter.position.set(-0.032, -0.32, -0.01);
  splinter.rotation.x = Math.PI;
  splinter.rotation.z = 0.28;
  leftStumpGroup.add(splinter);

  // RIGHT LEG — STILL ATTACHED, TWISTED & DRAGGING LIFELESSLY BEHIND!
  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.15, -0.42, -0.02);
  rightLegPivot.rotation.set(-1.35, 0, -0.18);
  torsoGroup.add(rightLegPivot);

  const rThighGeo = track(createMuscleLimbGeo(0.088, 0.078, 0.064, 0.34, 12));
  const rThigh = new THREE.Mesh(rThighGeo, assets.pantsBloody);
  rThigh.position.set(0, -0.17, 0);
  rightLegPivot.add(rThigh);

  const rShinGeo = track(createMuscleLimbGeo(0.064, 0.058, 0.048, 0.3, 12));
  const rShin = new THREE.Mesh(rShinGeo, assets.pants);
  rShin.position.set(0.03, -0.44, -0.04);
  rShin.rotation.z = 0.2;
  rightLegPivot.add(rShin);

  const rBootGeo = track(new THREE.SphereGeometry(0.09, 10, 8));
  const rBoot = new THREE.Mesh(rBootGeo, assets.boots);
  rBoot.scale.set(0.75, 0.56, 1.38);
  rBoot.position.set(0.06, -0.58, 0.035);
  rightLegPivot.add(rBoot);

  // Sinewy craned neck tendons
  const neckGeo = track(createMuscleLimbGeo(0.074, 0.082, 0.098, 0.2, 10));
  const neck = new THREE.Mesh(neckGeo, flashSkinMat);
  neck.position.set(0, 0.34, 0.06);
  neck.rotation.x = -0.55;
  torsoGroup.add(neck);

  // Sculpted crawling head raised at front-top-center (matches headCenterY = 0.27!)
  const { headGroup, jawGroup } = buildZombieHead('crawler', assets, flashSkinMat, track, 1.1);
  headGroup.position.set(0, 0.26, 0.28);
  breathGroup.add(headGroup);

  const leftArm = buildZombieArm(-1, 0.32, 0.1, 1.06, coatMat, flashSkinMat, assets.bloodWet, assets, track, -1.15, true);
  const rightArm = buildZombieArm(1, 0.32, 0.1, 1.06, coatMat, flashSkinMat, assets.bloodWet, assets, track, -1.15, false);
  breathGroup.add(leftArm.armPivot);
  breathGroup.add(rightArm.armPivot);

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    flashSkinMat.dispose();
  };

  return {
    kind: 'crawler',
    normHeight: 1.12,
    root,
    bodyPivot,
    breathGroup,
    headGroup,
    jawGroup,
    leftArmPivot: leftArm.armPivot,
    rightArmPivot: rightArm.armPivot,
    leftForearmPivot: leftArm.forearmPivot,
    rightForearmPivot: rightArm.forearmPivot,
    leftLegPivot: null,
    rightLegPivot,
    flashSkinMat,
    dispose,
  };
}

/**
 * Upright sculpted PBR 3D zombie rig builder for walker, runner, brute, and massive FAT bloater!
 */
function buildUprightZombieRig(
  kind: Exclude<Zombie3dKind, 'crawler'>,
  assets: ZombieSharedAssets,
  bossVariant?: BossVariant
): ZombieRig {
  const isBrute = kind === 'brute';
  const isRunner = kind === 'runner';
  const isBloater = kind === 'bloater';
  const isBoss = Boolean(bossVariant);
  const geometries: THREE.BufferGeometry[] = [];
  const extraMats: THREE.Material[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    extraMats.push(m);
    return m;
  };

  const flashSkinMat = assets.skins[kind].clone();
  const coatMat = assets.coats[kind];
  const shirtMat = assets.shirts[kind];

  // Darken & tint skin subtly for each boss so every boss reads instantly as a terrifying alpha monster
  if (bossVariant === 'butcher') {
    flashSkinMat.color.setHex(0xb87464);
  } else if (bossVariant === 'venom_titan') {
    flashSkinMat.color.setHex(0xa8cf56);
  } else if (bossVariant === 'iron_juggernaut') {
    flashSkinMat.color.setHex(0x6e8794);
  } else if (bossVariant === 'dread_reaper') {
    flashSkinMat.color.setHex(0x6a436e);
  } else if (bossVariant === 'apex_overlord') {
    flashSkinMat.color.setHex(0x52342d);
  }

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  const breathGroup = new THREE.Group();
  root.add(bodyPivot);
  bodyPivot.add(breathGroup);

  const shoulderW = isBrute ? 0.38 : isBloater ? 0.43 : isRunner ? 0.24 : 0.28;
  const torsoW = isBrute ? 0.56 : isBloater ? 0.72 : isRunner ? 0.38 : 0.44;
  const torsoD = isBrute ? 0.34 : isBloater ? 0.56 : isRunner ? 0.22 : 0.25;

  // Ground contact shadow oval (wider soft shadow under towering bosses — zero neon glow rings!)
  const shadowGeo = track(new THREE.CircleGeometry(isBoss ? 0.68 : isBloater ? 0.56 : isBrute ? 0.45 : 0.34, 24));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(shadowGeo, assets.shadowMat);
  shadow.position.set(0, -0.955, 0);
  shadow.scale.set(1, 1, 0.58);
  root.add(shadow);

  // Sculpted pelvis / hips
  const hipGeo = track(new THREE.SphereGeometry(torsoW * (isBloater ? 0.44 : 0.46), 14, 10));
  const hips = new THREE.Mesh(hipGeo, assets.pants);
  hips.scale.set(1.06, 0.56, torsoD / (torsoW * 0.88));
  hips.position.set(0, -0.2, 0);
  bodyPivot.add(hips);

  // Belt & metallic buckle + Brute tactical ammo pouches! (skipped for bosses, who wear custom fitted war-belts)
  if (!isBoss) {
    const beltGeo = track(new THREE.TorusGeometry(torsoW * (isBloater ? 0.38 : 0.42), 0.026, 6, 18));
    beltGeo.rotateX(Math.PI / 2);
    const belt = new THREE.Mesh(beltGeo, assets.strapMat);
    belt.scale.set(1.04, 1, torsoD / (torsoW * 0.96));
    belt.position.set(0, isBloater ? -0.22 : -0.145, isBloater ? 0.04 : 0);
    bodyPivot.add(belt);
    const buckleGeo = track(new THREE.BoxGeometry(0.09, 0.06, 0.032));
    const buckle = new THREE.Mesh(buckleGeo, assets.armorSteel);
    buckle.position.set(0, isBloater ? -0.22 : -0.145, torsoD * (isBloater ? 0.41 : 0.47));
    bodyPivot.add(buckle);

    if (isBrute) {
      for (const side of [-1, 1] as const) {
        const pouchGeo = track(new THREE.BoxGeometry(0.11, 0.12, 0.065));
        const pouch = new THREE.Mesh(pouchGeo, assets.strapMat);
        pouch.position.set(side * 0.2, -0.15, 0.145);
        pouch.rotation.y = side * 0.35;
        bodyPivot.add(pouch);
      }
    }
  }

  // Organic tapered legs with sculpted calves, knees & detailed combat boots!
  const legSpread = isBloater ? 0.215 : isBrute ? 0.178 : 0.12;
  const thighR = isBloater ? 0.138 : isBrute ? 0.108 : 0.08;
  const bootR = isBloater ? 0.105 : isBrute ? 0.095 : 0.075;
  const buildLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * legSpread, -0.22, 0);

    const thighGeo = track(createMuscleLimbGeo(thighR, thighR * 0.92, thighR * 0.78, 0.36, 12));
    const thigh = new THREE.Mesh(thighGeo, assets.pants);
    thigh.position.set(0, -0.18, 0.02);
    thigh.rotation.x = -0.06;
    pivot.add(thigh);

    // Exposed bloody knee bone tear + ripped knee fabric flaps
    const kneeGeo = track(new THREE.SphereGeometry(thighR * 0.78, 10, 8));
    const knee = new THREE.Mesh(
      kneeGeo,
      isBrute ? assets.armorSteel : kind === 'walker' && side === -1 ? assets.bloodWet : assets.pants
    );
    knee.position.set(0, -0.35, 0.036);
    pivot.add(knee);
    if (kind === 'walker' && side === -1) {
      const patellaGeo = track(new THREE.SphereGeometry(0.032, 8, 6));
      const patella = new THREE.Mesh(patellaGeo, assets.bone);
      patella.position.set(0, -0.35, 0.088);
      pivot.add(patella);
      const ripGeo = track(new THREE.BoxGeometry(thighR * 1.15, 0.055, 0.018));
      const ripTop = new THREE.Mesh(ripGeo, assets.pantsBloody);
      ripTop.position.set(0, -0.295, thighR * 0.92);
      ripTop.rotation.x = -0.38;
      pivot.add(ripTop);
    }

    const shinGeo = track(createMuscleLimbGeo(thighR * 0.78, thighR * 0.8, thighR * 0.62, 0.34, 12));
    const shin = new THREE.Mesh(shinGeo, isBrute ? assets.armorSteel : assets.pantsBloody);
    shin.position.set(0, -0.52, 0.01);
    shin.rotation.x = 0.05;
    pivot.add(shin);

    // Brute bolted shin armor rivets (non-boss only; bosses wear sculpted greaves)
    if (isBrute && !isBoss) {
      for (const ry of [-0.45, -0.56]) {
        const rivet = new THREE.Mesh(track(new THREE.SphereGeometry(0.012, 6, 6)), assets.rustPatch);
        rivet.position.set(0, ry, thighR * 0.86);
        pivot.add(rivet);
      }
    }

    // Detailed combat boot (ankle cuff collar + sculpted toe cap + lace crossbars + thick rubber sole!)
    const collarGeo = track(new THREE.CylinderGeometry(thighR * 0.68, thighR * 0.7, 0.068, 12));
    const collar = new THREE.Mesh(collarGeo, assets.boots);
    collar.position.set(0, -0.618, 0.012);
    pivot.add(collar);

    const bootUpperGeo = track(new THREE.SphereGeometry(bootR, 10, 8));
    const bootUpper = new THREE.Mesh(bootUpperGeo, assets.boots);
    bootUpper.scale.set(0.84, 0.62, 1.48);
    bootUpper.position.set(0, -0.675, 0.048);
    pivot.add(bootUpper);

    if (!isBoss) {
      for (let l = 0; l < 3; l++) {
        const laceGeo = track(new THREE.BoxGeometry(0.056, 0.008, 0.012));
        const lace = new THREE.Mesh(laceGeo, assets.strapMat);
        lace.position.set(0, -0.632 - l * 0.018, 0.072 + l * 0.016);
        pivot.add(lace);
      }

      const soleGeo = track(new THREE.BoxGeometry(isBloater ? 0.18 : isBrute ? 0.165 : 0.125, 0.03, isBrute || isBloater ? 0.24 : 0.2));
      const sole = new THREE.Mesh(soleGeo, assets.strapMat);
      sole.position.set(0, -0.725, 0.045);
      pivot.add(sole);
    }

    bodyPivot.add(pivot);
    return pivot;
  };
  const leftLegPivot = buildLeg(-1);
  const rightLegPivot = buildLeg(1);

  // --- TORSO ---
  const chestPivot = new THREE.Group();
  chestPivot.position.set(0, 0.08, 0);
  if (isRunner) chestPivot.rotation.x = 0.17;
  if (isBrute) chestPivot.rotation.x = 0.09;
  breathGroup.add(chestPivot);

  const pustules: THREE.Mesh[] = [];
  const spores: THREE.Mesh[] = [];

  if (isBloater) {
    // MASSIVE GROTESQUE SWOLLEN POT-BELLY (LatheGeometry with fat folds!)
    const bellyProfile = [
      new THREE.Vector2(0.01, -0.35),
      new THREE.Vector2(0.28, -0.31),
      new THREE.Vector2(0.42, -0.15),
      new THREE.Vector2(0.46, 0.02),
      new THREE.Vector2(0.4, 0.17),
      new THREE.Vector2(0.3, 0.27),
      new THREE.Vector2(0.16, 0.32),
      new THREE.Vector2(0.01, 0.33),
    ];
    const bellyGeo = track(new THREE.LatheGeometry(bellyProfile, 24));
    const belly = new THREE.Mesh(bellyGeo, flashSkinMat);
    belly.scale.set(1.08, 1.0, 0.96);
    belly.position.set(0, -0.02, 0.09);
    chestPivot.add(belly);

    // Burst-open tattered shirt & snapped overall straps draping over shoulders
    for (const side of [-1, 1] as const) {
      const flapGeo = track(new THREE.BoxGeometry(0.2, 0.44, 0.38));
      const flap = new THREE.Mesh(flapGeo, shirtMat);
      flap.position.set(side * 0.36, 0.06, -0.05);
      flap.rotation.z = side * -0.18;
      flap.rotation.y = side * 0.28;
      chestPivot.add(flap);

      const strapGeo = track(new THREE.BoxGeometry(0.055, 0.32, 0.04));
      const strap = new THREE.Mesh(strapGeo, assets.strapMat);
      strap.position.set(side * 0.22, 0.16, side === -1 ? 0.31 : 0.28);
      strap.rotation.z = side === -1 ? 0.32 : -0.14;
      strap.rotation.x = -0.32;
      chestPivot.add(strap);
    }

    // Hunched swollen back fat roll
    const backHumpGeo = track(new THREE.SphereGeometry(0.33, 16, 12));
    const backHump = new THREE.Mesh(backHumpGeo, flashSkinMat);
    backHump.scale.set(1.2, 0.82, 0.82);
    backHump.position.set(0, 0.18, -0.06);
    chestPivot.add(backHump);

    // Split belly wound WITH HANGING CURVED INTESTINES (`TubeGeometry`) & toxic bile!
    const gashGeo = track(new THREE.SphereGeometry(0.14, 12, 8));
    const gash = new THREE.Mesh(gashGeo, assets.bloodWet);
    gash.scale.set(1.15, 0.42, 0.35);
    gash.position.set(0.02, -0.04, 0.47);
    gash.rotation.z = -0.16;
    chestPivot.add(gash);

    const gutLoopA = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.08, -0.05, 0.47),
      new THREE.Vector3(-0.12, -0.2, 0.52),
      new THREE.Vector3(0.01, -0.28, 0.46),
      new THREE.Vector3(0.09, -0.16, 0.49),
    ]);
    chestPivot.add(new THREE.Mesh(track(new THREE.TubeGeometry(gutLoopA, 14, 0.024, 7, false)), assets.gutMeat));

    const gutLoopB = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.04, -0.06, 0.47),
      new THREE.Vector3(0.12, -0.21, 0.51),
      new THREE.Vector3(0.04, -0.32, 0.42),
    ]);
    chestPivot.add(new THREE.Mesh(track(new THREE.TubeGeometry(gutLoopB, 10, 0.018, 6, false)), isBoss ? assets.gutMeat : assets.bileGlow));

    // Glowing toxic pulsing pustules across gut & shoulders (non-boss bloaters only)
    if (!isBoss) {
      const boilCoords: [number, number, number, number][] = [
        [-0.17, -0.02, 0.45, 0.06],
        [0.15, 0.08, 0.43, 0.05],
        [0.02, -0.16, 0.43, 0.052],
        [-0.27, 0.19, 0.29, 0.048],
        [0.3, 0.2, 0.27, 0.052],
        [0.05, 0.23, 0.32, 0.04],
        [-0.12, -0.24, 0.35, 0.042],
      ];
      for (const [bx, by, bz, br] of boilCoords) {
        const pMesh = new THREE.Mesh(track(new THREE.SphereGeometry(br, 10, 8)), assets.bileGlow);
        pMesh.position.set(bx, by, bz);
        chestPivot.add(pMesh);
        pustules.push(pMesh);
      }

      // Floating toxic acid spore motes orbiting the Bloater!
      for (let s = 0; s < 6; s++) {
        const spGeo = track(new THREE.SphereGeometry(0.022, 6, 6));
        const sp = new THREE.Mesh(spGeo, assets.sporeMat);
        sp.position.set(Math.cos(s * 1.05) * 0.56, -0.1 + (s % 3) * 0.22, Math.sin(s * 1.05) * 0.35);
        chestPivot.add(sp);
        spores.push(sp);
      }
    }
  } else {
    // Organic tapered upper torso & ripped shirt/coat
    const torsoGeo = track(createMuscleLimbGeo(torsoW * 0.52, torsoW * 0.45, torsoW * 0.38, 0.48, 14));
    const torso = new THREE.Mesh(torsoGeo, shirtMat);
    torso.scale.set(1.06, 1, torsoD / (torsoW * 0.88));
    torso.position.set(0, 0.03, 0);
    chestPivot.add(torso);

    const coatShellGeo = track(createMuscleLimbGeo(torsoW * 0.56, torsoW * 0.5, torsoW * 0.44, 0.47, 14));
    const coatShell = new THREE.Mesh(coatShellGeo, coatMat);
    coatShell.scale.set(1.08, 1, torsoD / (torsoW * 0.86));
    coatShell.position.set(0, 0.045, -0.02);
    chestPivot.add(coatShell);

    // Coat collar lapels + tattered hanging waist strips (non-boss only; bosses wear custom fitted armor/aprons/cloaks)
    if (!isBoss) {
      for (const side of [-1, 1] as const) {
        const lapelGeo = track(new THREE.BoxGeometry(torsoW * 0.24, 0.48, torsoD * 0.94));
        const lapel = new THREE.Mesh(lapelGeo, coatMat);
        lapel.position.set(side * (torsoW * 0.34), 0.03, 0.025);
        lapel.rotation.z = side * -0.08;
        chestPivot.add(lapel);

        const hemGeo = track(new THREE.ConeGeometry(torsoW * 0.14, 0.24, 4));
        hemGeo.rotateX(Math.PI);
        const hem = new THREE.Mesh(hemGeo, coatMat);
        hem.position.set(side * (torsoW * 0.26), -0.28, torsoD * 0.32);
        hem.rotation.z = side * -0.14;
        chestPivot.add(hem);
      }
    }

    // Exposed deep dark gore sternum cavity + curved 3D rib arches + dangling gut loop on non-armored zombies
    if (!isBoss) {
      const sternumGeo = track(new THREE.SphereGeometry(torsoW * 0.2, 10, 8));
      const sternum = new THREE.Mesh(sternumGeo, assets.socketDark);
      sternum.scale.set(0.95, 1.12, 0.32);
      sternum.position.set(0, 0.03, torsoD * 0.42);
      chestPivot.add(sternum);

      const woundGeo = track(new THREE.SphereGeometry(torsoW * 0.22, 12, 10));
      const wound = new THREE.Mesh(woundGeo, assets.bloodWet);
      wound.scale.set(1.0, 1.18, 0.38);
      wound.position.set(0, 0.03, torsoD * 0.44);
      chestPivot.add(wound);

      for (let r = 0; r < 3; r++) {
        const ribGeo = track(new THREE.TorusGeometry(torsoW * 0.18, 0.015, 6, 12, Math.PI));
        const rib = new THREE.Mesh(ribGeo, assets.bone);
        rib.position.set(0, 0.085 - r * 0.065, torsoD * 0.455);
        rib.rotation.x = 0.25;
        chestPivot.add(rib);
      }

      // Shredded waist coat hem strips fluttering around hips
      for (let hs = -2; hs <= 2; hs++) {
        if (hs === 0) continue;
        const stripGeo = track(new THREE.ConeGeometry(torsoW * 0.09, 0.22, 4));
        stripGeo.rotateX(Math.PI);
        const strip = new THREE.Mesh(stripGeo, coatMat);
        strip.position.set(hs * torsoW * 0.16, -0.27, torsoD * 0.36);
        strip.rotation.z = hs * -0.09;
        chestPivot.add(strip);
      }
    }

    // Exposed sinewy collarbones on all upright non-bloater non-boss zombies
    if (!isBloater && !isRunner && !isBoss) {
      for (const side of [-1, 1] as const) {
        const cbGeo = track(new THREE.CylinderGeometry(0.012, 0.01, torsoW * 0.32, 6));
        cbGeo.rotateZ(Math.PI / 2);
        const cb = new THREE.Mesh(cbGeo, assets.bone);
        cb.position.set(side * torsoW * 0.22, 0.245, torsoD * 0.42);
        cb.rotation.z = side * -0.14;
        chestPivot.add(cb);
      }
    }

    if (kind === 'walker') {
      const wGutCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.04, -0.08, torsoD * 0.46),
        new THREE.Vector3(-0.08, -0.2, torsoD * 0.56),
        new THREE.Vector3(0.03, -0.25, torsoD * 0.46),
      ]);
      chestPivot.add(new THREE.Mesh(track(new THREE.TubeGeometry(wGutCurve, 10, 0.018, 6, false)), assets.gutMeat));
    }

    // Brute bolted flak vest + rivets + spiked steel pauldrons + chest grenade! (non-boss only; bosses get custom forged armor)
    if (isBrute && !isBoss) {
      const chestPlateGeo = track(new THREE.BoxGeometry(0.45, 0.27, 0.062));
      const chestPlate = new THREE.Mesh(chestPlateGeo, assets.armorSteel);
      chestPlate.position.set(0, 0.14, torsoD * 0.5);
      chestPivot.add(chestPlate);

      // Chest tactical grenade / flare canister on strap
      const grenGeo = track(new THREE.CylinderGeometry(0.032, 0.032, 0.095, 10));
      const gren = new THREE.Mesh(grenGeo, assets.rustPatch);
      gren.position.set(-0.155, 0.15, torsoD * 0.58);
      chestPivot.add(gren);
      const grenPinGeo = track(new THREE.TorusGeometry(0.015, 0.004, 5, 10));
      const grenPin = new THREE.Mesh(grenPinGeo, assets.metalTrim);
      grenPin.position.set(-0.155, 0.205, torsoD * 0.58);
      chestPivot.add(grenPin);

      for (const [rx, ry] of [[-0.18, 0.23], [0.18, 0.23], [-0.18, 0.05], [0.18, 0.05]]) {
        const rivet = new THREE.Mesh(track(new THREE.SphereGeometry(0.016, 6, 6)), assets.rustPatch);
        rivet.position.set(rx, ry, torsoD * 0.54);
        chestPivot.add(rivet);
      }

      const strapGeo = track(new THREE.BoxGeometry(0.062, 0.35, torsoD * 1.06));
      for (const side of [-1, 1] as const) {
        const strap = new THREE.Mesh(strapGeo, assets.strapMat);
        strap.position.set(side * 0.16, 0.12, 0.01);
        chestPivot.add(strap);

        const pauldronGeo = track(new THREE.SphereGeometry(0.18, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.65));
        const pauldron = new THREE.Mesh(pauldronGeo, assets.armorSteel);
        pauldron.position.set(side * shoulderW, 0.25, 0);
        pauldron.rotation.z = side * -0.44;
        chestPivot.add(pauldron);

        const spikeGeo = track(new THREE.ConeGeometry(0.036, 0.16, 6));
        const spike = new THREE.Mesh(spikeGeo, assets.rustPatch);
        spike.position.set(side * (shoulderW + 0.095), 0.375, 0);
        spike.rotation.z = side * -0.52;
        chestPivot.add(spike);
      }

      const hazardStrip = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.034, 0.02)), assets.hazardMat);
      hazardStrip.position.set(0.11, 0.21, torsoD * 0.54);
      chestPivot.add(hazardStrip);
    }

    // Runner exposed sinewy collarbones + protruding spine spikes (non-boss only; dread_reaper gets custom bone spines)
    if (isRunner && !isBoss) {
      for (let s = 0; s < 3; s++) {
        const spine = new THREE.Mesh(track(new THREE.ConeGeometry(0.025, 0.095, 5)), assets.bone);
        spine.position.set(0, 0.26 - s * 0.09, -torsoD * 0.48);
        spine.rotation.x = -0.85;
        chestPivot.add(spine);
      }
      for (const side of [-1, 1] as const) {
        const collarBone = new THREE.Mesh(track(new THREE.CylinderGeometry(0.014, 0.012, 0.17, 6)), assets.bone);
        collarBone.rotation.z = side * 1.32;
        collarBone.position.set(side * 0.095, 0.24, torsoD * 0.46);
        chestPivot.add(collarBone);
      }
    }
  }

  // Organic tapered neck with exposed tendon ridges
  const neckGeo = track(
    createMuscleLimbGeo(
      isBloater ? 0.15 : isBrute ? 0.115 : 0.072,
      isBloater ? 0.17 : isBrute ? 0.125 : 0.078,
      isBloater ? 0.19 : isBrute ? 0.135 : 0.09,
      0.17,
      10
    )
  );
  const neck = new THREE.Mesh(neckGeo, flashSkinMat);
  neck.position.set(0, 0.31, isBloater ? 0.07 : 0.02);
  chestPivot.add(neck);

  // Visible sternocleidomastoid neck tendon cables
  for (const side of [-1, 1] as const) {
    const nTendonGeo = track(new THREE.CylinderGeometry(0.01, 0.008, 0.18, 6));
    const nTendon = new THREE.Mesh(nTendonGeo, isBloater ? flashSkinMat : assets.gutMeat);
    nTendon.position.set(side * (isBloater ? 0.09 : 0.045), 0.315, isBloater ? 0.165 : 0.068);
    nTendon.rotation.z = side * -0.18;
    nTendon.rotation.x = 0.15;
    chestPivot.add(nTendon);
  }

  // Blood/bile drips running down neck & upper chest
  for (let d = 0; d < 3; d++) {
    const dripGeo = track(new THREE.CylinderGeometry(0.012, 0.005, 0.15 + d * 0.03, 6));
    const drip = new THREE.Mesh(dripGeo, isBloater && !isBoss ? assets.bileGlow : assets.bloodWet);
    drip.position.set((d - 1) * 0.068, 0.22 - d * 0.02, isBloater ? 0.36 : torsoD * 0.465);
    chestPivot.add(drip);
  }

  // Sculpted anatomical zombie head (no glowing light halos on bosses!)
  const headScale = isBrute ? 1.12 : isBloater ? 1.08 : isRunner ? 0.94 : 1.0;
  const { headGroup, jawGroup } = buildZombieHead(kind, assets, flashSkinMat, track, headScale, isBoss);
  headGroup.position.set(0, 0.56, isBloater ? 0.12 : 0.055);
  chestPivot.add(headGroup);

  // Articulated muscle arms with curved 2-joint clawed hands
  const armScale = isBloater ? 1.24 : isBrute ? 1.3 : isRunner ? 0.92 : 1.0;
  const baseReachX = isRunner ? -1.06 : isBloater ? -0.7 : -0.84;
  const leftArm = buildZombieArm(
    -1,
    shoulderW,
    0.21,
    armScale,
    isBloater ? flashSkinMat : coatMat,
    flashSkinMat,
    isBloater && !isBoss ? assets.bileGlow : assets.bloodWet,
    assets,
    track,
    baseReachX,
    isBrute || isRunner,
    isBoss
  );
  const rightArm = buildZombieArm(
    1,
    shoulderW,
    0.21,
    armScale,
    isBloater ? flashSkinMat : coatMat,
    flashSkinMat,
    isBloater && !isBoss ? assets.bileGlow : assets.bloodWet,
    assets,
    track,
    baseReachX,
    isBrute,
    isBoss
  );
  chestPivot.add(leftArm.armPivot);
  chestPivot.add(rightArm.armPivot);

  // --- UNIQUE HYPER-DETAILED PHYSICAL 3D BOSS ARMOR, WEAPONS, TROPHIES & CLOTH (ZERO FAKE LIGHTS/GLOWS) ---
  let bossLeftWing: THREE.Group | undefined;
  let bossRightWing: THREE.Group | undefined;
  const bossCapeStrips: THREE.Mesh[] = [];
  const bossTextures: THREE.Texture[] = [];

  if (isBoss && bossVariant) {
    const armorMaps = makeBossArmorPbrMaps(bossVariant);
    const leatherMaps = makeBossLeatherPbrMaps(bossVariant);
    const cloakMaps = makeBossCloakPbrMaps(bossVariant);
    const bladeMaps = makeBossBladePbrMaps();
    bossTextures.push(
      armorMaps.albedo,
      armorMaps.roughness,
      armorMaps.bump,
      leatherMaps.albedo,
      leatherMaps.bump,
      leatherMaps.roughness,
      cloakMaps.albedo,
      cloakMaps.bump,
      bladeMaps.albedo,
      bladeMaps.roughness
    );

    // Pure realistic PBR forged armor (ZERO emissive/neon cracks!)
    const bossDarkArmorMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: armorMaps.albedo,
        roughnessMap: armorMaps.roughness,
        bumpMap: armorMaps.bump,
        bumpScale: 0.068,
        metalness: bossVariant === 'iron_juggernaut' ? 0.92 : bossVariant === 'apex_overlord' ? 0.88 : 0.78,
        roughness: bossVariant === 'iron_juggernaut' ? 0.44 : 0.56,
      })
    );
    const bossTrimMat = trackMat(
      new THREE.MeshStandardMaterial({
        color:
          bossVariant === 'apex_overlord'
            ? 0x9c7631
            : bossVariant === 'iron_juggernaut'
            ? 0x5c6f7e
            : bossVariant === 'dread_reaper'
            ? 0x4b4855
            : bossVariant === 'venom_titan'
            ? 0x5a6337
            : 0x73523a,
        metalness: 0.88,
        roughness: 0.34,
      })
    );
    const bossIronMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x26292e,
        metalness: 0.82,
        roughness: 0.58,
      })
    );
    const bossRivetMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7c7465,
        metalness: 0.88,
        roughness: 0.38,
      })
    );
    const bossLeatherMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: leatherMaps.albedo,
        bumpMap: leatherMaps.bump,
        bumpScale: 0.032,
        roughnessMap: leatherMaps.roughness,
        roughness: 0.86,
        metalness: 0.06,
      })
    );
    const bossCloakMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: cloakMaps.albedo,
        bumpMap: cloakMaps.bump,
        bumpScale: 0.028,
        roughness: 0.96,
        metalness: 0.02,
        side: THREE.DoubleSide,
      })
    );
    const bossRubberMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x171819,
        roughness: 0.82,
        metalness: 0.06,
      })
    );
    const bossMembraneMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: bossVariant === 'apex_overlord' ? 0x2c1411 : 0x1d151d,
        roughness: 0.86,
        metalness: 0.04,
        side: THREE.DoubleSide,
      })
    );
    const bossDirtyGlassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x7e8c78,
        roughness: 0.16,
        metalness: 0.08,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    const bossToxicFluidMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2f5414,
        roughness: 0.24,
        metalness: 0.08,
      })
    );
    const bossBoilMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x4b5f1c,
        roughness: 0.28,
        metalness: 0.05,
      })
    );
    const bossBladeSteelMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: bladeMaps.albedo,
        roughnessMap: bladeMaps.roughness,
        color: bossVariant === 'apex_overlord' ? 0x8a919e : 0xb2b9c4,
        metalness: 0.95,
        roughness: 0.26,
      })
    );
    const bossGarnetMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x5e0e14,
        metalness: 0.25,
        roughness: 0.22,
      })
    );

    // Helper: tiny sculpted trophy skull hung physically on chains/belts
    const makeTrophySkull = (scale = 1) => {
      const sg = new THREE.Group();
      const cranium = new THREE.Mesh(track(new THREE.SphereGeometry(0.062 * scale, 10, 8)), assets.bone);
      cranium.scale.set(0.92, 1.02, 1.05);
      sg.add(cranium);
      const jaw = new THREE.Mesh(track(new THREE.BoxGeometry(0.068 * scale, 0.044 * scale, 0.06 * scale)), assets.teethPlaque);
      jaw.position.set(0, -0.052 * scale, 0.02 * scale);
      sg.add(jaw);
      for (const side of [-1, 1] as const) {
        const eye = new THREE.Mesh(track(new THREE.SphereGeometry(0.017 * scale, 6, 5)), assets.socketDark);
        eye.position.set(side * 0.024 * scale, 0.005 * scale, 0.054 * scale);
        sg.add(eye);
      }
      const nose = new THREE.Mesh(track(new THREE.ConeGeometry(0.011 * scale, 0.024 * scale, 4)), assets.socketDark);
      nose.position.set(0, -0.02 * scale, 0.058 * scale);
      sg.add(nose);
      return sg;
    };

    // Helper: realistic articulated bat/demon bone wing with matte leathery membrane (ZERO glow veins!)
    const makeDemonWing = (side: -1 | 1, scaleX: number, scaleY: number) => {
      const wingGroup = new THREE.Group();
      wingGroup.position.set(side * 0.14, 0.24, -0.2);

      const mainSparCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.38 * scaleX, 0.42 * scaleY, -0.14),
        new THREE.Vector3(side * 0.82 * scaleX, 0.52 * scaleY, -0.06),
        new THREE.Vector3(side * 1.12 * scaleX, 0.22 * scaleY, 0.1),
      ]);
      wingGroup.add(
        new THREE.Mesh(track(new THREE.TubeGeometry(mainSparCurve, 16, 0.046, 8, false)), bossIronMat)
      );

      // Elbow joint wrap + heavy iron/bone thumb claw
      const elbowCap = new THREE.Mesh(track(new THREE.SphereGeometry(0.06, 8, 8)), bossTrimMat);
      elbowCap.position.set(side * 0.38 * scaleX, 0.42 * scaleY, -0.14);
      wingGroup.add(elbowCap);

      const claw = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.036, 0.24, 6)),
        bossVariant === 'apex_overlord' ? bossTrimMat : assets.bone
      );
      claw.position.set(side * 0.38 * scaleX, 0.54 * scaleY, -0.1);
      claw.rotation.z = side * -0.45;
      claw.rotation.x = 0.28;
      wingGroup.add(claw);

      // 4 skeletal finger ribs fanning down with knuckle joints
      const wrist = new THREE.Vector3(side * 0.72 * scaleX, 0.46 * scaleY, -0.08);
      const wristCap = new THREE.Mesh(track(new THREE.SphereGeometry(0.048, 8, 8)), bossDarkArmorMat);
      wristCap.position.copy(wrist);
      wingGroup.add(wristCap);

      const tips = [
        new THREE.Vector3(side * 1.18 * scaleX, 0.16 * scaleY, 0.08),
        new THREE.Vector3(side * 1.04 * scaleX, -0.22 * scaleY, 0.02),
        new THREE.Vector3(side * 0.76 * scaleX, -0.42 * scaleY, -0.05),
        new THREE.Vector3(side * 0.4 * scaleX, -0.46 * scaleY, -0.1),
      ];
      tips.forEach((tip, idx) => {
        const mid = new THREE.Vector3(
          (wrist.x + tip.x) * 0.52,
          (wrist.y + tip.y) * 0.54 + 0.05,
          (wrist.z + tip.z) * 0.5 - 0.03
        );
        const ribCurve = new THREE.CatmullRomCurve3([wrist, mid, tip]);
        wingGroup.add(
          new THREE.Mesh(
            track(new THREE.TubeGeometry(ribCurve, 10, 0.026 - idx * 0.003, 6, false)),
            idx === 0 ? bossIronMat : assets.bone
          )
        );
        const tipClaw = new THREE.Mesh(track(new THREE.ConeGeometry(0.02, 0.08, 5)), bossIronMat);
        tipClaw.position.copy(tip);
        tipClaw.rotation.z = side * -0.5;
        wingGroup.add(tipClaw);
      });

      const memShape = new THREE.Shape();
      memShape.moveTo(0, 0);
      memShape.lineTo(side * 0.38 * scaleX, 0.4 * scaleY);
      memShape.lineTo(side * 0.72 * scaleX, 0.45 * scaleY);
      memShape.lineTo(side * 1.12 * scaleX, 0.16 * scaleY);
      memShape.quadraticCurveTo(side * 1.02 * scaleX, -0.02 * scaleY, side * 1.0 * scaleX, -0.2 * scaleY);
      memShape.quadraticCurveTo(side * 0.84 * scaleX, -0.22 * scaleY, side * 0.74 * scaleX, -0.4 * scaleY);
      memShape.quadraticCurveTo(side * 0.56 * scaleX, -0.28 * scaleY, side * 0.38 * scaleX, -0.44 * scaleY);
      memShape.quadraticCurveTo(side * 0.18 * scaleX, -0.2 * scaleY, 0, -0.18 * scaleY);
      memShape.closePath();
      const memMesh = new THREE.Mesh(track(new THREE.ShapeGeometry(memShape)), bossMembraneMat);
      memMesh.position.z = -0.06;
      wingGroup.add(memMesh);

      return wingGroup;
    };

    // Exact anatomical reference dimensions so every piece of boss armor, clothing, mask & weapon fits FLUSH up close!
    const headTopY = 0.035 + 0.186 * (isBloater ? 0.96 : 1.09) * headScale;
    const headW = 0.186 * (isBloater ? 1.15 : isBrute ? 1.01 : 0.91) * headScale;
    const neckR = isBloater ? 0.165 : isBrute ? 0.12 : 0.078;
    const hipRX = torsoW * (isBloater ? 0.44 : 0.46) * 1.06;
    const hipRZ = torsoW * (isBloater ? 0.44 : 0.46) * (torsoD / (torsoW * 0.88));
    const chestZ = isBloater ? 0.45 : torsoD * 0.50;
    const upAxis = new THREE.Vector3(0, 1, 0);

    // Helper: align a Torus/Cylinder ring so its local +Y (or +Z for torus) sits perpendicular to a curve tangent
    const alignRingToTangent = (mesh: THREE.Mesh, tangent: THREE.Vector3, isTorus = true) => {
      const target = tangent.clone().normalize();
      if (isTorus) {
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), target);
      } else {
        mesh.quaternion.setFromUnitVectors(upAxis, target);
      }
    };

    // Helper: attach an aligned forearm group matching `buildZombieArm`'s forearm cylinder (`pos: (0,-0.05,0.13), rot.x: -1.25`)
    // In forearmAlign local space: +Y = up toward elbow (+0.16), -Y = down toward wrist (-0.16), +Z = outer dorsal face, -Z = inner elbow tip
    const makeForearmAlign = (armObj: { forearmPivot: THREE.Group }) => {
      const g = new THREE.Group();
      g.position.set(0, -0.05, 0.13);
      g.rotation.x = -1.25;
      armObj.forearmPivot.add(g);
      return g;
    };

    // 1. Fitted Neck Gorget Collar framing actual neck circumference cleanly
    const gorgetR = neckR + 0.028;
    const gorget = new THREE.Mesh(
      track(new THREE.CylinderGeometry(gorgetR, gorgetR + 0.036, 0.095, 16, 1, true, -Math.PI * 0.62, Math.PI * 1.24)),
      bossDarkArmorMat
    );
    gorget.position.set(0, 0.275, isBloater ? 0.075 : 0.025);
    chestPivot.add(gorget);
    const gorgetRim = new THREE.Mesh(
      track(new THREE.TorusGeometry(gorgetR + 0.002, 0.013, 6, 16, Math.PI * 1.24)),
      bossTrimMat
    );
    gorgetRim.rotation.x = Math.PI / 2;
    gorgetRim.rotation.z = -Math.PI * 0.62;
    gorgetRim.position.set(0, 0.32, isBloater ? 0.075 : 0.025);
    chestPivot.add(gorgetRim);

    // 2. Single Articulated Pauldrons attached DIRECTLY to `armPivot` (scaled by `armScale` — NEVER tear away or double up!)
    const pRadius =
      bossVariant === 'apex_overlord'
        ? 0.145 * armScale
        : bossVariant === 'iron_juggernaut'
        ? 0.14 * armScale
        : bossVariant === 'venom_titan'
        ? 0.118 * armScale
        : bossVariant === 'dread_reaper'
        ? 0.105 * armScale
        : 0.122 * armScale;
    for (const [side, armObj] of [[-1, leftArm], [1, rightArm]] as const) {
      const pauldronGroup = new THREE.Group();
      pauldronGroup.position.set(side * 0.018 * armScale, 0.028 * armScale, 0.006);
      pauldronGroup.rotation.z = side * -0.32;
      armObj.armPivot.add(pauldronGroup);

      const dome = new THREE.Mesh(
        track(new THREE.SphereGeometry(pRadius, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58)),
        bossDarkArmorMat
      );
      pauldronGroup.add(dome);

      const pTrim = new THREE.Mesh(
        track(new THREE.TorusGeometry(pRadius * 0.96, 0.012 * armScale, 6, 16)),
        bossTrimMat
      );
      pTrim.rotation.x = Math.PI / 2;
      pTrim.position.y = pRadius * 0.02;
      pauldronGroup.add(pTrim);

      // Single clean overlapping upper-arm lame cuff beneath dome
      const lame = new THREE.Mesh(
        track(new THREE.CylinderGeometry(pRadius * 0.78, pRadius * 0.84, 0.058 * armScale, 12, 1, true, -Math.PI * 0.5, Math.PI)),
        bossIronMat
      );
      lame.position.set(side * pRadius * 0.08, -pRadius * 0.42, 0);
      lame.rotation.y = side * Math.PI * 0.5;
      pauldronGroup.add(lame);

      // Variant-specific shoulder rivets / spikes / skull trophy
      if (bossVariant === 'apex_overlord') {
        const cap = new THREE.Mesh(track(new THREE.ConeGeometry(0.036 * armScale, 0.17 * armScale, 5)), bossTrimMat);
        cap.position.set(side * pRadius * 0.35, pRadius * 1.15, 0);
        cap.rotation.z = side * -0.3;
        pauldronGroup.add(cap);
        const pSkull = makeTrophySkull(0.75 * armScale);
        pSkull.position.set(side * pRadius * 0.5, pRadius * 0.2, pRadius * 0.72);
        pauldronGroup.add(pSkull);
      } else if (bossVariant === 'iron_juggernaut') {
        for (const sz of [-0.04, 0.04]) {
          const sp = new THREE.Mesh(track(new THREE.ConeGeometry(0.022 * armScale, 0.13 * armScale, 5)), bossTrimMat);
          sp.position.set(side * pRadius * 0.28, pRadius * 1.1, sz * armScale);
          sp.rotation.z = side * -0.3;
          pauldronGroup.add(sp);
        }
      } else if (bossVariant === 'butcher') {
        const hook = new THREE.Mesh(track(new THREE.TorusGeometry(0.068 * armScale, 0.014 * armScale, 6, 12, Math.PI * 1.35)), assets.rustPatch);
        hook.position.set(side * pRadius * 0.25, pRadius * 0.92, 0.03);
        hook.rotation.z = side * 0.4;
        pauldronGroup.add(hook);
      } else {
        for (const rz of [-0.45, 0, 0.45]) {
          const rv = new THREE.Mesh(track(new THREE.SphereGeometry(0.011 * armScale, 6, 6)), bossRivetMat);
          rv.position.set(side * pRadius * 0.85, pRadius * 0.22, rz * pRadius);
          pauldronGroup.add(rv);
        }
      }
    }

    // 3. Fitted Single War-Belt, Square Cast-Iron Buckle, Side Pouches & Elliptically Aligned Riveted Tassets
    const beltY = isBloater ? -0.21 : -0.145;
    const beltZ = isBloater ? 0.04 : 0;
    const beltRX = hipRX * 1.01;
    const beltRZ = hipRZ * (isBloater ? 1.06 : 1.08);
    const beltH = 0.08;
    const beltStrap = new THREE.Mesh(
      track(new THREE.CylinderGeometry(beltRX, beltRX, beltH, 22)),
      bossLeatherMat
    );
    beltStrap.scale.set(1, 1, beltRZ / beltRX);
    beltStrap.position.set(0, beltY, beltZ);
    bodyPivot.add(beltStrap);

    const buckleFrame = new THREE.Mesh(track(new THREE.BoxGeometry(0.115, 0.088, 0.036)), bossTrimMat);
    buckleFrame.position.set(0, beltY, beltZ + beltRZ + 0.008);
    bodyPivot.add(buckleFrame);
    const bucklePin = new THREE.Mesh(track(new THREE.BoxGeometry(0.068, 0.048, 0.042)), bossIronMat);
    bucklePin.position.set(0, beltY, beltZ + beltRZ + 0.01);
    bodyPivot.add(bucklePin);

    // Side leather pouches & hanging skulls seated flush along the exact belt ellipse
    for (const side of [-1, 1] as const) {
      const pAng = side * 0.88;
      const px = Math.sin(pAng) * (beltRX + 0.022);
      const pz = beltZ + Math.cos(pAng) * (beltRZ + 0.022);
      const pouch = new THREE.Mesh(track(new THREE.BoxGeometry(0.095, 0.105, 0.056)), bossLeatherMat);
      pouch.position.set(px, beltY - 0.015, pz);
      pouch.rotation.y = pAng;
      bodyPivot.add(pouch);
      const flap = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.034, 0.064)), bossTrimMat);
      flap.position.set(px, beltY + 0.025, pz);
      flap.rotation.y = pAng;
      bodyPivot.add(flap);

      const sAng = side * 0.45;
      const beltSkull = makeTrophySkull(isRunner ? 0.68 : 0.78);
      beltSkull.position.set(Math.sin(sAng) * (beltRX + 0.025), beltY - 0.105, beltZ + Math.cos(sAng) * (beltRZ + 0.03));
      beltSkull.rotation.y = sAng * 0.7;
      bodyPivot.add(beltSkull);
    }

    // 5 Tasset plates wrapping seamlessly around the hip perimeter (surface-normal-aligned rivets!)
    const tassetH = isBloater ? 0.24 : 0.255;
    const tassetW = isRunner ? 0.105 : isBloater ? 0.175 : 0.14;
    const tassetAngles = [0, -0.58, 0.58, -1.28, 1.28];
    for (const ang of tassetAngles) {
      const tx = Math.sin(ang) * (beltRX + 0.018);
      const tz = beltZ + Math.cos(ang) * (beltRZ + 0.018);
      const tGroup = new THREE.Group();
      tGroup.position.set(tx, beltY - tassetH * 0.54, tz);
      tGroup.rotation.y = ang;
      tGroup.rotation.x = -0.1;
      bodyPivot.add(tGroup);

      const plateMat = bossVariant === 'butcher' ? bossLeatherMat : bossDarkArmorMat;
      tGroup.add(new THREE.Mesh(track(new THREE.BoxGeometry(tassetW, tassetH, 0.028)), plateMat));
      const trim = new THREE.Mesh(
        track(new THREE.BoxGeometry(tassetW + 0.01, 0.022, 0.034)),
        bossVariant === 'butcher' ? assets.bloodWet : bossTrimMat
      );
      trim.position.set(0, -tassetH * 0.44, 0.002);
      tGroup.add(trim);
      for (const rx of [-tassetW * 0.3, tassetW * 0.3]) {
        const rv = new THREE.Mesh(track(new THREE.SphereGeometry(0.01, 6, 6)), bossRivetMat);
        rv.position.set(rx, tassetH * 0.34, 0.018);
        tGroup.add(rv);
      }
    }

    // 4. Proportion-Locked Thigh Cuisses, Knee Poleyns, Shin Greaves, Sabaton Lames & Treaded Armored Soles!
    for (const [legIdx, legPivot] of [[0, leftLegPivot], [1, rightLegPivot]] as const) {
      const sideSign = legIdx === 0 ? -1 : 1;

      // Upper thigh cuisse plate + leather strap buckle wrapping snugly above knee
      if (bossVariant !== 'venom_titan') {
        const cuisse = new THREE.Mesh(
          track(new THREE.CylinderGeometry(thighR * 1.01, thighR * 0.90, 0.20, 14, 1, false, -Math.PI * 0.56, Math.PI * 1.12)),
          bossVariant === 'butcher' ? bossLeatherMat : bossDarkArmorMat
        );
        cuisse.position.set(0, -0.20, 0.022);
        cuisse.rotation.x = -0.06;
        legPivot.add(cuisse);
        const cuisseStrap = new THREE.Mesh(track(new THREE.TorusGeometry(thighR * 0.96, 0.011, 5, 14)), bossLeatherMat);
        cuisseStrap.rotation.x = Math.PI / 2 - 0.06;
        cuisseStrap.position.set(0, -0.21, 0.02);
        legPivot.add(cuisseStrap);
        const cBuckle = new THREE.Mesh(track(new THREE.BoxGeometry(0.028, 0.028, 0.016)), bossTrimMat);
        cBuckle.position.set(sideSign * thighR * 0.92, -0.21, 0.036);
        legPivot.add(cBuckle);
      }

      const greave = new THREE.Mesh(
        track(new THREE.CylinderGeometry(thighR * 0.85, thighR * 0.72, 0.295, 14, 1, false, -Math.PI * 0.68, Math.PI * 1.36)),
        bossDarkArmorMat
      );
      greave.position.set(0, -0.505, 0.014);
      greave.rotation.x = 0.05;
      legPivot.add(greave);

      // Center shin ridge crease + top bolted rim
      const shinRidge = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.016, 0.26, 0.02)),
        bossTrimMat
      );
      shinRidge.position.set(0, -0.505, 0.014 + thighR * 0.79);
      shinRidge.rotation.x = 0.05;
      legPivot.add(shinRidge);

      // Leather shin buckle straps hugging exact shin taper + iron buckles
      for (const [sy, sr] of [[-0.42, thighR * 0.87], [-0.56, thighR * 0.76]]) {
        const strap = new THREE.Mesh(track(new THREE.TorusGeometry(sr, 0.011, 5, 14)), bossLeatherMat);
        strap.rotation.x = Math.PI / 2 + 0.05;
        strap.position.set(0, sy, 0.012);
        legPivot.add(strap);
        const sBuckle = new THREE.Mesh(track(new THREE.BoxGeometry(0.026, 0.024, 0.015)), bossRivetMat);
        sBuckle.position.set(sideSign * sr * 0.98, sy, 0.018);
        legPivot.add(sBuckle);
      }

      // Dual-piece articulated knee poleyn + side wings + central spike
      const kneePlate = new THREE.Mesh(track(new THREE.OctahedronGeometry(thighR * 0.7, 0)), bossTrimMat);
      kneePlate.scale.set(1.06, 0.88, 0.66);
      kneePlate.position.set(0, -0.35, 0.036 + thighR * 0.7);
      legPivot.add(kneePlate);

      const kneeWing = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.018, thighR * 0.68, thighR * 0.56)),
        bossDarkArmorMat
      );
      kneeWing.position.set(sideSign * thighR * 0.84, -0.35, 0.038);
      kneeWing.rotation.z = sideSign * -0.18;
      legPivot.add(kneeWing);

      const kneeSpike = new THREE.Mesh(
        track(new THREE.ConeGeometry(thighR * 0.2, thighR * 0.95, 5)),
        bossIronMat
      );
      kneeSpike.rotation.x = Math.PI * 0.46;
      kneeSpike.position.set(0, -0.345, 0.036 + thighR * 1.18);
      legPivot.add(kneeSpike);

      // 3-segment overlapping sabaton lames across instep + riveted toe cap + treaded sole!
      const toeCap = new THREE.Mesh(
        track(new THREE.BoxGeometry(bootR * 1.66, bootR * 0.78, bootR * 1.48)),
        bossDarkArmorMat
      );
      toeCap.position.set(0, -0.682, 0.048 + bootR * 0.76);
      legPivot.add(toeCap);
      for (const rx of [-bootR * 0.54, bootR * 0.54]) {
        const toeRiv = new THREE.Mesh(track(new THREE.SphereGeometry(0.0085, 6, 6)), bossRivetMat);
        toeRiv.position.set(rx, -0.665, 0.048 + bootR * 1.48);
        legPivot.add(toeRiv);
      }
      for (let lm = 0; lm < 2; lm++) {
        const lame = new THREE.Mesh(
          track(new THREE.BoxGeometry(bootR * (1.52 - lm * 0.06), 0.022, bootR * 0.52)),
          lm === 0 ? bossTrimMat : bossIronMat
        );
        lame.position.set(0, -0.642 - lm * 0.022, 0.065 + lm * 0.042);
        lame.rotation.x = 0.28;
        legPivot.add(lame);
      }
      const sole = new THREE.Mesh(
        track(new THREE.BoxGeometry(bootR * 1.9, 0.034, bootR * 3.12)),
        bossIronMat
      );
      sole.position.set(0, -0.725, 0.048);
      legPivot.add(sole);
      for (const lz of [-0.055, 0.035, 0.125]) {
        const lug = new THREE.Mesh(track(new THREE.BoxGeometry(bootR * 1.94, 0.012, 0.028)), bossRubberMat);
        lug.position.set(0, -0.744, lz);
        legPivot.add(lug);
      }
      const ankleBand = new THREE.Mesh(
        track(new THREE.TorusGeometry(thighR * 0.74, 0.013, 6, 14)),
        bossTrimMat
      );
      ankleBand.rotation.x = Math.PI / 2;
      ankleBand.position.set(0, -0.622, 0.014);
      legPivot.add(ankleBand);
      const heelSpur = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.018, 0.095, 5)),
        bossTrimMat
      );
      heelSpur.rotation.x = -Math.PI * 0.55;
      heelSpur.position.set(0, -0.675, 0.048 - bootR * 1.65);
      legPivot.add(heelSpur);
    }

    // 5. Aligned Forearm Bracers, Couter Elbow Fins, Buckled Straps, Seam Rivets & Articulated Finger Plates!
    const leftForearmAlign = makeForearmAlign(leftArm);
    const rightForearmAlign = makeForearmAlign(rightArm);
    for (const [armSide, fAlign, armObj] of [
      [-1, leftForearmAlign, leftArm],
      [1, rightForearmAlign, rightArm],
    ] as const) {
      const bracer = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.062 * armScale, 0.046 * armScale, 0.24, 12)),
        bossDarkArmorMat
      );
      bracer.position.set(0, 0, 0);
      fAlign.add(bracer);

      // Outer dorsal seam flange + 3 forged rivets running down the bracer
      const seamBar = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.014 * armScale, 0.22, 0.016 * armScale)),
        bossTrimMat
      );
      seamBar.position.set(0, 0, 0.056 * armScale);
      fAlign.add(seamBar);
      for (const ry of [-0.075, 0, 0.075]) {
        const riv = new THREE.Mesh(track(new THREE.SphereGeometry(0.008 * armScale, 6, 6)), bossRivetMat);
        riv.position.set(0, ry, 0.064 * armScale);
        fAlign.add(riv);
      }

      // Layered couter elbow guard + side fin wing + spike
      const elbowCap = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.036 * armScale, 0.09 * armScale, 6)),
        bossTrimMat
      );
      elbowCap.rotation.x = -Math.PI * 0.5;
      elbowCap.position.set(0, 0.14, -0.056 * armScale);
      fAlign.add(elbowCap);
      const elbowWing = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.016 * armScale, 0.065 * armScale, 0.078 * armScale)),
        bossDarkArmorMat
      );
      elbowWing.position.set(armSide * 0.062 * armScale, 0.125, -0.015);
      fAlign.add(elbowWing);

      for (const [by, br, mat] of [
        [0.085, 0.059 * armScale, bossLeatherMat],
        [-0.085, 0.050 * armScale, bossTrimMat],
      ] as const) {
        const bBand = new THREE.Mesh(
          track(new THREE.TorusGeometry(br, 0.009 * armScale, 6, 14)),
          mat
        );
        bBand.rotation.x = Math.PI / 2;
        bBand.position.set(0, by, 0);
        fAlign.add(bBand);
        const buckle = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.018 * armScale, 0.024 * armScale, 0.016 * armScale)),
          bossRivetMat
        );
        buckle.position.set(armSide * (br + 0.005 * armScale), by, 0);
        fAlign.add(buckle);
      }

      // Back-of-hand dorsal plate + knuckle spikes mounted directly on the boss's actual closed hand!
      const handPlate = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.078 * armScale, 0.048 * armScale, 0.018 * armScale)),
        bossDarkArmorMat
      );
      handPlate.position.set(0, 0.022 * armScale, 0.028 * armScale);
      armObj.handGroup.add(handPlate);
      for (const kx of [-0.026, 0, 0.026]) {
        const knSpike = new THREE.Mesh(
          track(new THREE.ConeGeometry(0.011 * armScale, 0.062 * armScale, 5)),
          bossIronMat
        );
        knSpike.rotation.x = Math.PI * 0.45;
        knSpike.position.set(kx * armScale, 0.025 * armScale, 0.052 * armScale);
        armObj.handGroup.add(knSpike);
      }
    }

    // 6. Twin Giant Curved Ribbed Horns scaled by `headScale` with TANGENT-ALIGNED forged collar rings!
    const hornLen =
      (bossVariant === 'apex_overlord'
        ? 0.42
        : bossVariant === 'dread_reaper'
        ? 0.36
        : 0.28) * headScale;
    const hornBaseR = (bossVariant === 'apex_overlord' ? 0.036 : 0.028) * headScale;
    const headRy = 0.186 * (isBloater ? 0.96 : 1.09) * headScale;
    const crownY = 0.035 + headRy * 0.48;
    const crownR = headW * Math.sqrt(1 - 0.48 * 0.48) * 1.03;
    for (const side of [-1, 1] as const) {
      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * headW * 0.58, 0.035 + headRy * 0.52, 0.01 * headScale),
        new THREE.Vector3(side * (headW + 0.08 * headScale), headTopY + 0.06 * headScale, -0.02 * headScale),
        new THREE.Vector3(side * (headW + 0.05 * headScale + hornLen * 0.25), headTopY + 0.05 * headScale + hornLen, 0.09 * headScale),
      ]);
      headGroup.add(
        new THREE.Mesh(
          track(new THREE.TubeGeometry(hornCurve, 16, hornBaseR, 8, false)),
          bossVariant === 'iron_juggernaut' || bossVariant === 'apex_overlord'
            ? bossIronMat
            : assets.bone
        )
      );
      for (const f of [0.12, 0.38, 0.65]) {
        const pt = hornCurve.getPoint(f);
        const tangent = hornCurve.getTangent(f);
        const ridge = new THREE.Mesh(
          track(new THREE.TorusGeometry(hornBaseR * (1.22 - f * 0.22), hornBaseR * 0.26, 6, 12)),
          f === 0.12 ? bossTrimMat : bossRivetMat
        );
        ridge.position.copy(pt);
        alignRingToTangent(ridge, tangent, true);
        headGroup.add(ridge);
      }
    }

    // 7. Protruding Lower-Jaw Tusks seated FLUSH in lower mandible corners (`jaw` surface is z ~ 0.145 * headScale!)
    for (const side of [-1, 1] as const) {
      const tusk = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.017 * headScale, 0.095 * headScale, 6)),
        bossVariant === 'iron_juggernaut' ? bossTrimMat : assets.bone
      );
      tusk.position.set(
        side * (isBloater ? 0.075 : 0.062) * headScale,
        -0.022 * headScale,
        (isBloater ? 0.155 : 0.135) * headScale
      );
      tusk.rotation.z = side * -0.18;
      tusk.rotation.x = 0.22;
      jawGroup.add(tusk);
    }

    // Helper: clean physical skull emblem plaque mounted flush onto armored chests
    const addChestSkullEmblem = (y: number, z: number, scale = 0.9) => {
      const rim = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.11 * scale, 0.016 * scale, 8, 18)),
        bossTrimMat
      );
      rim.position.set(0, y, z);
      chestPivot.add(rim);
      const disc = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.098 * scale, 0.106 * scale, 0.03, 16)),
        bossIronMat
      );
      disc.rotation.x = Math.PI / 2;
      disc.position.set(0, y, z - 0.004);
      chestPivot.add(disc);
      const skull = makeTrophySkull(0.9 * scale);
      skull.position.set(0, y + 0.005, z + 0.024);
      chestPivot.add(skull);
      for (let rv = 0; rv < 6; rv++) {
        const a = (rv / 6) * Math.PI * 2;
        const rivet = new THREE.Mesh(track(new THREE.SphereGeometry(0.011, 6, 6)), bossRivetMat);
        rivet.position.set(Math.cos(a) * 0.11 * scale, y + Math.sin(a) * 0.11 * scale, z + 0.014);
        chestPivot.add(rivet);
      }
    };

    // 8. BOSS-SPECIFIC CLEAN, NON-OVERLAPPING, FITTED SILHOUETTES & HAND-LOCKED WEAPONS (ZERO GLOWS!)
    if (bossVariant === 'butcher') {
      // Thick blood-soaked leather butcher apron cleanly covering lower chest & belly (no sternum box slicing it!)
      const apron = new THREE.Mesh(track(new THREE.BoxGeometry(torsoW * 0.72, 0.62, 0.034)), bossLeatherMat);
      apron.position.set(0, -0.10, chestZ + 0.005);
      chestPivot.add(apron);
      const apronStain = new THREE.Mesh(track(new THREE.BoxGeometry(torsoW * 0.54, 0.36, 0.038)), assets.bloodWet);
      apronStain.position.set(0.02, -0.16, chestZ + 0.008);
      chestPivot.add(apronStain);

      // Shoulder leather harness straps going cleanly into apron bib + heavy meat chain across upper chest
      for (const side of [-1, 1] as const) {
        const strapCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.18, 0.28, -0.14),
          new THREE.Vector3(side * 0.17, 0.30, 0.04),
          new THREE.Vector3(side * 0.16, 0.19, chestZ + 0.012),
        ]);
        chestPivot.add(new THREE.Mesh(track(new THREE.TubeGeometry(strapCurve, 10, 0.02, 6, false)), bossLeatherMat));

        const slash = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.026, 0.024)), assets.bloodWet);
        slash.position.set(side * 0.14, 0.20, chestZ + 0.005);
        slash.rotation.z = side * -0.4;
        chestPivot.add(slash);
      }

      // Dorsal spine bolts
      for (let s = 0; s < 4; s++) {
        const spine = new THREE.Mesh(track(new THREE.ConeGeometry(0.032, 0.18, 5)), bossIronMat);
        spine.position.set(0, 0.28 - s * 0.13, -torsoD * 0.52);
        spine.rotation.x = -0.82;
        chestPivot.add(spine);
      }

      // Snug forged iron jaw-muzzle hugging chin tightly (`jaw` front is z ~ 0.145 * headScale)
      const muzzleZ = 0.158 * headScale;
      const muzzleBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.185 * headScale, 0.042 * headScale, 0.038 * headScale)), bossIronMat);
      muzzleBar.position.set(0, -0.056 * headScale, muzzleZ);
      jawGroup.add(muzzleBar);
      for (const side of [-1, 1] as const) {
        const cheekStr = new THREE.Mesh(track(new THREE.BoxGeometry(0.026 * headScale, 0.03 * headScale, 0.14 * headScale)), bossLeatherMat);
        cheekStr.position.set(side * 0.095 * headScale, -0.056 * headScale, muzzleZ - 0.072 * headScale);
        jawGroup.add(cheekStr);
      }
      for (const bx of [-0.064, -0.022, 0.022, 0.064]) {
        const bolt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.01 * headScale, 0.01 * headScale, 0.046 * headScale, 6)), assets.rustPatch);
        bolt.position.set(bx * headScale, -0.056 * headScale, muzzleZ + 0.012 * headScale);
        jawGroup.add(bolt);
      }

      // Iron grommet rings & reinforced apron pocket seam
      for (const side of [-1, 1] as const) {
        const grommet = new THREE.Mesh(track(new THREE.TorusGeometry(0.018, 0.006, 6, 12)), bossTrimMat);
        grommet.position.set(side * 0.155, 0.19, chestZ + 0.024);
        chestPivot.add(grommet);
      }
      const pocket = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.12, 0.022)), bossLeatherMat);
      pocket.position.set(-0.08, -0.05, chestZ + 0.026);
      chestPivot.add(pocket);
      // Spare bloody boning knife tucked into waist sheath
      const knifeHilt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.014, 0.016, 0.10, 8)), bossLeatherMat);
      knifeHilt.position.set(-beltRX * 0.85, beltY + 0.075, beltZ + beltRZ * 0.45);
      knifeHilt.rotation.z = 0.25;
      bodyPivot.add(knifeHilt);
      const knifeGuard = new THREE.Mesh(track(new THREE.BoxGeometry(0.052, 0.012, 0.022)), bossIronMat);
      knifeGuard.position.set(-beltRX * 0.85, beltY + 0.032, beltZ + beltRZ * 0.45);
      knifeGuard.rotation.z = 0.25;
      bodyPivot.add(knifeGuard);

      // Rusted slaughter chain wrapped around RIGHT forearm bracer
      for (let r = -1; r <= 1; r++) {
        const ch = new THREE.Mesh(
          track(new THREE.TorusGeometry(0.062 * armScale, 0.009 * armScale, 5, 12)),
          assets.rustPatch
        );
        ch.rotation.x = Math.PI / 2 + 0.25;
        ch.position.set(0, r * 0.045, 0);
        rightForearmAlign.add(ch);
      }

      // Hanging waist meat-hook
      const beltHook = new THREE.Mesh(track(new THREE.TorusGeometry(0.072, 0.016, 6, 12, Math.PI * 1.45)), assets.rustPatch);
      beltHook.position.set(beltRX * 0.92, beltY - 0.11, beltZ + beltRZ * 0.45);
      beltHook.rotation.z = 2.4;
      bodyPivot.add(beltHook);

      // Massive Meat Cleaver locked straight inside RIGHT `handGroup`!
      const cleaverShape = new THREE.Shape();
      cleaverShape.moveTo(-0.04, 0);
      cleaverShape.lineTo(0.07, 0);
      cleaverShape.lineTo(0.07, -0.60);
      cleaverShape.quadraticCurveTo(0.31, -0.53, 0.29, -0.10);
      cleaverShape.lineTo(0.24, -0.04);
      cleaverShape.lineTo(-0.02, -0.04);
      cleaverShape.closePath();
      const hole = new THREE.Path();
      hole.absarc(0.21, -0.50, 0.036, 0, Math.PI * 2, true);
      cleaverShape.holes.push(hole);

      const cleaverGroup = new THREE.Group();
      cleaverGroup.position.set(0.01, -0.04, 0.04);
      cleaverGroup.rotation.set(Math.PI * 0.62, Math.PI * 0.5, 0);

      const bladeGeo = track(
        new THREE.ExtrudeGeometry(cleaverShape, {
          depth: 0.026,
          bevelEnabled: true,
          bevelThickness: 0.008,
          bevelSize: 0.006,
          bevelSegments: 2,
        })
      );
      cleaverGroup.add(new THREE.Mesh(bladeGeo, bossBladeSteelMat));
      const spineBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.038, 0.60, 0.038)), bossIronMat);
      spineBar.position.set(0.015, -0.30, 0.013);
      cleaverGroup.add(spineBar);
      const holeRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.046, 0.009, 5, 10)), assets.rustPatch);
      holeRing.position.set(0.21, -0.50, 0.013);
      cleaverGroup.add(holeRing);
      const edge = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.44, 0.04)), assets.bloodWet);
      edge.position.set(0.278, -0.30, 0.013);
      cleaverGroup.add(edge);
      for (let d = 0; d < 4; d++) {
        const drip = new THREE.Mesh(track(new THREE.ConeGeometry(0.012, 0.07 + (d % 2) * 0.02, 5)), assets.bloodWet);
        drip.position.set(0.286, -0.15 - d * 0.11, 0.013);
        drip.rotation.z = Math.PI;
        cleaverGroup.add(drip);
      }
      // Serrated bone-saw teeth notched along top spine of the butcher cleaver
      for (let st = 0; st < 5; st++) {
        const tooth = new THREE.Mesh(track(new THREE.ConeGeometry(0.018, 0.048, 4)), bossIronMat);
        tooth.position.set(-0.018, -0.09 - st * 0.095, 0.013);
        tooth.rotation.z = Math.PI * 0.5;
        cleaverGroup.add(tooth);
      }
      const hilt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.036, 0.22, 10)), bossLeatherMat);
      hilt.position.set(0.015, 0.09, 0.013);
      cleaverGroup.add(hilt);
      for (const wy of [0.04, 0.09, 0.14]) {
        const wrap = new THREE.Mesh(track(new THREE.TorusGeometry(0.036, 0.007, 5, 10)), bossRivetMat);
        wrap.rotation.x = Math.PI / 2;
        wrap.position.set(0.015, wy, 0.013);
        cleaverGroup.add(wrap);
      }
      const guard = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.036, 0.068)), bossTrimMat);
      guard.position.set(0.02, -0.01, 0.013);
      cleaverGroup.add(guard);
      rightArm.handGroup.add(cleaverGroup);

      // Barbed Slaughter Hook locked straight inside LEFT `handGroup`!
      const hookCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0.01),
        new THREE.Vector3(0, 0.01, 0.20),
        new THREE.Vector3(0, -0.09, 0.34),
        new THREE.Vector3(0, -0.18, 0.24),
      ]);
      leftArm.handGroup.add(
        new THREE.Mesh(track(new THREE.TubeGeometry(hookCurve, 14, 0.024, 7, false)), assets.rustPatch)
      );
      const hookTip = new THREE.Mesh(track(new THREE.ConeGeometry(0.022, 0.10, 5)), assets.bloodWet);
      hookTip.position.set(0, -0.19, 0.22);
      hookTip.rotation.x = -Math.PI * 0.68;
      leftArm.handGroup.add(hookTip);
    } else if (bossVariant === 'venom_titan') {
      // Twin heavy steel-caged glass bio-tanks on back shoulder frame (no flat sternum box clipping the round belly!)
      for (const side of [-1, 1] as const) {
        const tankGroup = new THREE.Group();
        tankGroup.position.set(side * 0.44, 0.26, -0.22);
        tankGroup.rotation.z = side * -0.16;

        const liquidCol = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.088, 0.088, 0.44, 14)),
          bossToxicFluidMat
        );
        liquidCol.position.y = -0.02;
        tankGroup.add(liquidCol);
        tankGroup.add(
          new THREE.Mesh(track(new THREE.CylinderGeometry(0.122, 0.122, 0.54, 16)), bossDirtyGlassMat)
        );
        for (const cy of [-0.27, 0.27]) {
          const cap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.14, 0.068, 12)), bossDarkArmorMat);
          cap.position.y = cy;
          tankGroup.add(cap);
        }
        const valve = new THREE.Mesh(track(new THREE.TorusGeometry(0.052, 0.011, 6, 12)), bossTrimMat);
        valve.rotation.x = Math.PI / 2;
        valve.position.y = 0.33;
        tankGroup.add(valve);
        for (const by of [-0.14, 0, 0.14]) {
          const band = new THREE.Mesh(track(new THREE.TorusGeometry(0.13, 0.014, 6, 16)), bossIronMat);
          band.rotation.x = Math.PI / 2;
          band.position.y = by;
          tankGroup.add(band);
        }
        for (let r = 0; r < 4; r++) {
          const a = (r / 4) * Math.PI * 2 + Math.PI / 4;
          const bar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.011, 0.011, 0.54, 6)), bossIronMat);
          bar.position.set(Math.cos(a) * 0.128, 0, Math.sin(a) * 0.128);
          tankGroup.add(bar);
        }
        const gauge = new THREE.Mesh(track(new THREE.CylinderGeometry(0.046, 0.046, 0.032, 12)), assets.hazardMat);
        gauge.rotation.x = Math.PI / 2;
        gauge.position.set(0, 0.15, 0.136);
        tankGroup.add(gauge);
        chestPivot.add(tankGroup);

        // Corrugated ribbed rubber hose curving neatly from tank into upper torso harness
        const hoseCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.42, 0.08, -0.18),
          new THREE.Vector3(side * 0.49, 0.14, 0.06),
          new THREE.Vector3(side * 0.36, 0.18, 0.24),
        ]);
        chestPivot.add(new THREE.Mesh(track(new THREE.TubeGeometry(hoseCurve, 12, 0.024, 7, false)), bossRubberMat));
        for (const hf of [0.18, 0.36, 0.54, 0.72, 0.88]) {
          const rib = new THREE.Mesh(track(new THREE.TorusGeometry(0.029, 0.006, 5, 10)), bossIronMat);
          rib.position.copy(hoseCurve.getPoint(hf));
          alignRingToTangent(rib, hoseCurve.getTangent(hf), true);
          chestPivot.add(rib);
        }
      }
      // Steel shoulder mounting crossbar joining both rear bio-tanks onto the boiler drum
      const tankBrace = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.056, 0.064)), bossIronMat);
      tankBrace.position.set(0, 0.32, -0.26);
      chestPivot.add(tankBrace);

      // Central boiler drum behind spine
      const centralDrum = new THREE.Mesh(track(new THREE.CylinderGeometry(0.165, 0.165, 0.44, 16)), bossDarkArmorMat);
      centralDrum.position.set(0, 0.22, -0.34);
      chestPivot.add(centralDrum);
      const drumBand = new THREE.Mesh(track(new THREE.CylinderGeometry(0.178, 0.178, 0.11, 16)), bossIronMat);
      drumBand.position.set(0, 0.22, -0.34);
      chestPivot.add(drumBand);

      // Flush-fitted industrial dual-canister gas mask & exhaust voice-grille + goggles scaled by `headScale`!
      const mask = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.078 * headScale, 0.066 * headScale, 0.095 * headScale, 12)),
        bossRubberMat
      );
      mask.rotation.x = Math.PI / 2;
      mask.position.set(0, -0.052 * headScale, 0.178 * headScale);
      headGroup.add(mask);
      const grille = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.056 * headScale, 0.056 * headScale, 0.016 * headScale, 12)),
        bossTrimMat
      );
      grille.rotation.x = Math.PI / 2;
      grille.position.set(0, -0.052 * headScale, 0.228 * headScale);
      headGroup.add(grille);
      for (const side of [-1, 1] as const) {
        const filter = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.044 * headScale, 0.044 * headScale, 0.075 * headScale, 12)),
          bossDarkArmorMat
        );
        filter.rotation.z = side * 0.55;
        filter.rotation.x = Math.PI / 2;
        filter.position.set(side * 0.09 * headScale, -0.064 * headScale, 0.174 * headScale);
        headGroup.add(filter);
        const fCap = new THREE.Mesh(
          track(new THREE.TorusGeometry(0.043 * headScale, 0.008 * headScale, 5, 12)),
          bossTrimMat
        );
        fCap.position.set(side * 0.106 * headScale, -0.064 * headScale, 0.205 * headScale);
        fCap.rotation.y = side * 0.4;
        headGroup.add(fCap);

        const goggleRim = new THREE.Mesh(
          track(new THREE.TorusGeometry(0.048 * headScale, 0.013 * headScale, 6, 14)),
          bossIronMat
        );
        goggleRim.position.set(side * 0.068 * headScale, 0.044 * headScale, 0.184 * headScale);
        headGroup.add(goggleRim);
        const goggleLens = new THREE.Mesh(
          track(new THREE.CircleGeometry(0.044 * headScale, 12)),
          bossDirtyGlassMat
        );
        goggleLens.position.set(side * 0.068 * headScale, 0.044 * headScale, 0.19 * headScale);
        headGroup.add(goggleLens);
      }
      // Head strap wrapping cleanly around skull behind goggles
      const headStrap = new THREE.Mesh(
        track(new THREE.TorusGeometry(headW * 1.01, 0.014 * headScale, 6, 20)),
        bossRubberMat
      );
      headStrap.rotation.x = Math.PI / 2;
      headStrap.scale.set(1, 0.88, 1);
      headStrap.position.set(0, 0.044 * headScale, 0);
      headGroup.add(headStrap);

      // Dark olive boils across crown & toxic sludge drips
      for (let b = -2; b <= 2; b++) {
        const crownBoil = new THREE.Mesh(track(new THREE.SphereGeometry(0.044 * headScale, 10, 8)), bossBoilMat);
        crownBoil.position.set(b * 0.072 * headScale, headTopY - Math.abs(b) * 0.024 * headScale, 0.01 * headScale);
        headGroup.add(crownBoil);
        pustules.push(crownBoil);
      }
      for (const side of [-1, 1] as const) {
        const dropAcid = new THREE.Mesh(track(new THREE.ConeGeometry(0.028, 0.15, 6)), bossToxicFluidMat);
        dropAcid.rotation.z = Math.PI;
        dropAcid.position.set(side * 0.22, -0.34, 0.34);
        chestPivot.add(dropAcid);
      }
    } else if (bossVariant === 'iron_juggernaut') {
      // Fitted reactive armor fortress cuirass + 4 sloped steel bricks + flush skull emblem
      const cuirassZ = torsoD * 0.50;
      const cuirass = new THREE.Mesh(track(new THREE.BoxGeometry(torsoW * 0.92, 0.44, 0.08)), bossDarkArmorMat);
      cuirass.position.set(0, 0.11, cuirassZ);
      chestPivot.add(cuirass);
      for (const side of [-1, 1] as const) {
        for (const by of [0.22, 0.02]) {
          const brick = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.11, 0.04)), bossIronMat);
          brick.position.set(side * 0.165, by, cuirassZ + 0.042);
          brick.rotation.x = -0.1;
          chestPivot.add(brick);
        }
        // Twin armored diesel exhaust smokestacks with heat-shield sleeves
        const stack = new THREE.Mesh(track(new THREE.CylinderGeometry(0.064, 0.078, 0.54, 12)), bossIronMat);
        stack.position.set(side * 0.25, 0.46, -0.22);
        chestPivot.add(stack);
        const shieldSleeve = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.088, 0.092, 0.28, 10, 1, true, -Math.PI * 0.6, Math.PI * 1.2)),
          bossDarkArmorMat
        );
        shieldSleeve.position.set(side * 0.25, 0.48, -0.22);
        chestPivot.add(shieldSleeve);
        const capRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.07, 0.015, 6, 14)), bossTrimMat);
        capRing.rotation.x = Math.PI / 2;
        capRing.position.set(side * 0.25, 0.72, -0.22);
        chestPivot.add(capRing);
        const flap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.062, 0.062, 0.014, 10)), bossDarkArmorMat);
        flap.position.set(side * 0.25, 0.75, -0.19);
        flap.rotation.x = 0.45;
        chestPivot.add(flap);
      }
      addChestSkullEmblem(0.11, cuirassZ + 0.06, 0.88);

      // Sloped steel fortress war-helm sized precisely to `headScale`!
      const helmR = 0.212 * headScale;
      const helm = new THREE.Mesh(
        track(new THREE.SphereGeometry(helmR, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.6)),
        bossDarkArmorMat
      );
      helm.scale.set(1.02, 1.06, 1.02);
      helm.position.set(0, 0.048 * headScale, 0.004);
      headGroup.add(helm);
      const visorBar = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.24 * headScale, 0.036 * headScale, 0.046 * headScale)),
        assets.socketDark
      );
      visorBar.position.set(0, 0.056 * headScale, helmR * 0.94);
      headGroup.add(visorBar);
      const browCrest = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.048 * headScale, 0.11 * headScale, 0.21 * headScale)),
        bossTrimMat
      );
      browCrest.position.set(0, headTopY - 0.015 * headScale, 0.02 * headScale);
      headGroup.add(browCrest);
      const jawGuard = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.22 * headScale, 0.092 * headScale, 0.125 * headScale)),
        bossTrimMat
      );
      jawGuard.position.set(0, -0.068 * headScale, 0.12 * headScale);
      jawGroup.add(jawGuard);

      // Back-left 3-barrel Rotary Cannon Pod seated on shoulder mount + brass linked ammo belt!
      const podGroup = new THREE.Group();
      podGroup.position.set(-0.34, 0.50, -0.10);
      podGroup.add(new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.20, 0.30)), bossDarkArmorMat));
      const ammoDrum = new THREE.Mesh(track(new THREE.CylinderGeometry(0.068, 0.068, 0.12, 12)), bossTrimMat);
      ammoDrum.rotation.z = Math.PI / 2;
      ammoDrum.position.set(-0.15, -0.02, -0.02);
      podGroup.add(ammoDrum);
      for (let ab = 0; ab < 5; ab++) {
        const shell = new THREE.Mesh(track(new THREE.CylinderGeometry(0.01, 0.01, 0.046, 6)), bossRivetMat);
        shell.rotation.z = Math.PI / 2;
        shell.position.set(-0.11 + ab * 0.024, 0.055 - Math.abs(ab - 2) * 0.01, -0.02);
        podGroup.add(shell);
      }
      for (const [bx, by] of [[-0.055, 0.04], [0.055, 0.04], [0, -0.045]]) {
        const barrel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 10)), bossIronMat);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(bx, by, 0.21);
        podGroup.add(barrel);
        const bore = new THREE.Mesh(track(new THREE.CircleGeometry(0.02, 8)), assets.socketDark);
        bore.position.set(bx, by, 0.322);
        podGroup.add(bore);
      }
      chestPivot.add(podGroup);

      // Ballistic Siege Shield mounted cleanly on OUTER face (`+Z` in `leftForearmAlign`!)
      const shieldGroup = new THREE.Group();
      shieldGroup.position.set(-0.04, -0.04, 0.088 * armScale);
      shieldGroup.rotation.set(Math.PI * 0.5, 0, 0);
      shieldGroup.add(new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.68, 0.068)), bossDarkArmorMat));
      const shieldTrim = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.72, 0.04)), bossTrimMat);
      shieldTrim.position.z = -0.02;
      shieldGroup.add(shieldTrim);
      const shieldSlit = new THREE.Mesh(track(new THREE.BoxGeometry(0.26, 0.052, 0.08)), assets.socketDark);
      shieldSlit.position.y = 0.16;
      shieldGroup.add(shieldSlit);
      for (const ang of [0.52, -0.52]) {
        const brace = new THREE.Mesh(track(new THREE.BoxGeometry(0.038, 0.5, 0.026)), bossIronMat);
        brace.position.set(0, -0.08, 0.038);
        brace.rotation.z = ang;
        shieldGroup.add(brace);
      }
      for (const sx of [-0.13, 0, 0.13]) {
        const ramSpike = new THREE.Mesh(track(new THREE.ConeGeometry(0.032, 0.15, 5)), bossTrimMat);
        ramSpike.rotation.x = Math.PI / 2;
        ramSpike.position.set(sx, -0.12, 0.095);
        shieldGroup.add(ramSpike);
      }
      for (const [gx, gy] of [[-0.19, 0.32], [0.19, 0.32], [-0.19, -0.32], [0.19, -0.32]]) {
        const gusset = new THREE.Mesh(track(new THREE.SphereGeometry(0.02, 6, 6)), bossRivetMat);
        gusset.position.set(gx, gy, 0.04);
        shieldGroup.add(gusset);
      }
      leftForearmAlign.add(shieldGroup);

      // Heavy Hydraulic Battering Power Gauntlet aligned straight along `rightForearmAlign`!
      const gaunt = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.16 * armScale, 0.24 * armScale, 0.16 * armScale)),
        bossDarkArmorMat
      );
      gaunt.position.set(0, -0.09 * armScale, 0);
      rightForearmAlign.add(gaunt);
      for (const px of [-0.062, 0.062]) {
        const piston = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.016 * armScale, 0.016 * armScale, 0.22 * armScale, 8)),
          assets.armorSteel
        );
        piston.position.set(px * armScale, -0.01, 0.086 * armScale);
        rightForearmAlign.add(piston);
        const hose = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.008 * armScale, 0.008 * armScale, 0.20 * armScale, 6)),
          bossRubberMat
        );
        hose.position.set(px * armScale * 1.32, 0.03, 0.04 * armScale);
        rightForearmAlign.add(hose);
      }
      const impactPlate = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.17 * armScale, 0.065 * armScale, 0.15 * armScale)),
        bossTrimMat
      );
      impactPlate.position.set(0, -0.21 * armScale, 0.01);
      rightForearmAlign.add(impactPlate);
    } else if (bossVariant === 'dread_reaper') {
      bossLeftWing = makeDemonWing(-1, 1.0, 1.0);
      bossRightWing = makeDemonWing(1, 1.0, 1.0);
      chestPivot.add(bossLeftWing);
      chestPivot.add(bossRightWing);

      // Sleek obsidian breastplate fitted tightly to gaunt `runner` torso + central skull emblem
      const chestPlate = new THREE.Mesh(track(new THREE.BoxGeometry(torsoW * 0.8, 0.36, 0.044)), bossDarkArmorMat);
      chestPlate.position.set(0, 0.08, chestZ);
      chestPivot.add(chestPlate);
      addChestSkullEmblem(0.09, chestZ + 0.032, 0.72);

      // Dorsal bone spines matching narrow runner back
      for (let s = 0; s < 5; s++) {
        const spine = new THREE.Mesh(
          track(new THREE.ConeGeometry(0.028 - s * 0.002, 0.19 - s * 0.018, 5)),
          s % 2 === 0 ? bossIronMat : assets.bone
        );
        spine.position.set(0, 0.30 - s * 0.115, -torsoD * 0.56 - 0.025);
        spine.rotation.x = -0.82 - s * 0.04;
        chestPivot.add(spine);
      }

      // Snug Crown of 5 tall jagged iron & bone thorns fitted tightly around forehead!
      const crownBand = new THREE.Mesh(
        track(new THREE.TorusGeometry(crownR, 0.018 * headScale, 6, 18)),
        bossIronMat
      );
      crownBand.rotation.x = Math.PI / 2;
      crownBand.position.set(0, crownY, 0);
      headGroup.add(crownBand);
      for (let c = -2; c <= 2; c++) {
        const ang = c * 0.38;
        const thornH = (0.24 - Math.abs(c) * 0.03) * headScale;
        const thorn = new THREE.Mesh(
          track(new THREE.ConeGeometry(0.024 * headScale, thornH, 5)),
          c === 0 ? bossIronMat : assets.bone
        );
        thorn.position.set(
          Math.sin(ang) * crownR,
          crownY + thornH * 0.45,
          Math.cos(ang) * crownR * 0.92
        );
        thorn.rotation.z = -ang * 0.34;
        headGroup.add(thorn);
      }

      // Layered bone corsetry ribs hugging the gaunt waist + tattered shoulder cowl scarf!
      for (let rb = 0; rb < 3; rb++) {
        const rib = new THREE.Mesh(
          track(new THREE.TorusGeometry(torsoW * (0.44 - rb * 0.02), 0.012, 6, 16, Math.PI)),
          assets.bone
        );
        rib.position.set(0, 0.14 - rb * 0.075, chestZ - 0.02);
        rib.rotation.x = 0.25;
        chestPivot.add(rib);
      }
      const cowl = new THREE.Mesh(
        track(new THREE.TorusGeometry(neckR + 0.08, 0.042, 8, 18)),
        bossCloakMat
      );
      cowl.rotation.x = Math.PI / 2 - 0.22;
      cowl.position.set(0, 0.29, -0.01);
      chestPivot.add(cowl);

      // Wrought-iron caged lantern hung physically by chain at waist with charred candle wick inside!
      const lChain = new THREE.Mesh(track(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 6)), bossIronMat);
      lChain.position.set(-beltRX * 0.95, beltY - 0.04, beltZ + beltRZ * 0.52);
      bodyPivot.add(lChain);
      const lanternGroup = new THREE.Group();
      lanternGroup.position.set(-beltRX * 0.95, beltY - 0.12, beltZ + beltRZ * 0.52);
      lanternGroup.add(new THREE.Mesh(track(new THREE.CylinderGeometry(0.058, 0.058, 0.02, 8)), bossIronMat));
      const lBot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.058, 0.058, 0.02, 8)), bossIronMat);
      lBot.position.y = -0.14;
      lanternGroup.add(lBot);
      const wick = new THREE.Mesh(track(new THREE.CylinderGeometry(0.014, 0.016, 0.06, 6)), assets.bone);
      wick.position.y = -0.105;
      lanternGroup.add(wick);
      for (let b = 0; b < 4; b++) {
        const a = (b / 4) * Math.PI * 2;
        const bar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.007, 0.007, 0.14, 5)), bossIronMat);
        bar.position.set(Math.cos(a) * 0.046, -0.07, Math.sin(a) * 0.046);
        lanternGroup.add(bar);
      }
      bodyPivot.add(lanternGroup);

      // 6 billowing tattered matte dark shadow-cloak strips trailing cleanly behind waist!
      for (let cs = 0; cs < 6; cs++) {
        const strip = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.115, 0.64 + (cs % 2) * 0.16, 0.02)),
          bossCloakMat
        );
        strip.position.set(-0.275 + cs * 0.11, -0.44, -beltRZ - 0.05);
        strip.rotation.x = 0.22;
        bodyPivot.add(strip);
        bossCapeStrips.push(strip);
      }

      // Chained trophy skull mounted cleanly to left pauldron/chest side
      const shoulderSkull = makeTrophySkull(0.92);
      shoulderSkull.position.set(-shoulderW * 1.1, 0.1, 0.14);
      chestPivot.add(shoulderSkull);

      // Colossal forged dark-steel War-Scythe locked straight inside RIGHT `handGroup`!
      const scytheGroup = new THREE.Group();
      scytheGroup.position.set(0.01, -0.02, 0.02);
      scytheGroup.rotation.set(Math.PI * 0.56, 0, -0.12);

      const shaftCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.55, 0),
        new THREE.Vector3(0.03, 0, 0.03),
        new THREE.Vector3(-0.03, -0.82, 0.06),
      ]);
      scytheGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(shaftCurve, 14, 0.026, 8, false)), bossIronMat));
      for (const sf of [0.18, 0.42, 0.66, 0.88]) {
        const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.03, 0.007, 5, 10)), sf === 0.88 ? bossTrimMat : assets.bone);
        ring.position.copy(shaftCurve.getPoint(sf));
        alignRingToTangent(ring, shaftCurve.getTangent(sf), true);
        scytheGroup.add(ring);
      }

      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(0, 0);
      bladeShape.quadraticCurveTo(0.28, 0.16, 0.62, -0.06);
      bladeShape.quadraticCurveTo(0.76, -0.18, 0.72, -0.34);
      bladeShape.quadraticCurveTo(0.52, -0.12, 0.24, -0.04);
      bladeShape.quadraticCurveTo(0.08, -0.06, 0, -0.12);
      bladeShape.closePath();
      const sBladeGeo = track(
        new THREE.ExtrudeGeometry(bladeShape, {
          depth: 0.022,
          bevelEnabled: true,
          bevelThickness: 0.007,
          bevelSize: 0.005,
          bevelSegments: 2,
        })
      );
      const sBlade = new THREE.Mesh(sBladeGeo, bossBladeSteelMat);
      sBlade.position.set(0, -0.78, 0.06);
      sBlade.rotation.y = Math.PI * 0.42;
      scytheGroup.add(sBlade);

      const skullFerrule = makeTrophySkull(0.82);
      skullFerrule.position.set(-0.03, -0.80, 0.06);
      scytheGroup.add(skullFerrule);
      rightArm.handGroup.add(scytheGroup);
    } else if (bossVariant === 'apex_overlord') {
      bossLeftWing = makeDemonWing(-1, 1.12, 1.12);
      bossRightWing = makeDemonWing(1, 1.12, 1.12);
      chestPivot.add(bossLeftWing);
      chestPivot.add(bossRightWing);

      // Regal sculpted blackened-steel warlord cuirass + chevron gold rib trim + skull medallion
      const cuirassZ = torsoD * 0.50;
      const cuirass = new THREE.Mesh(track(new THREE.BoxGeometry(torsoW * 0.90, 0.42, 0.072)), bossDarkArmorMat);
      cuirass.position.set(0, 0.11, cuirassZ);
      chestPivot.add(cuirass);
      for (const side of [-1, 1] as const) {
        const chev = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.02, 0.08)), bossTrimMat);
        chev.position.set(side * 0.11, -0.02, cuirassZ + 0.004);
        chev.rotation.z = side * 0.36;
        chestPivot.add(chev);
      }
      addChestSkullEmblem(0.11, cuirassZ + 0.046, 0.95);

      // One clean gold chain draped gracefully across lower chest below collarbone
      for (let cl = 0; cl < 7; cl++) {
        const frac = cl / 6;
        const link = new THREE.Mesh(
          track(new THREE.TorusGeometry(0.032, 0.01, 5, 10)),
          bossTrimMat
        );
        link.position.set(
          -shoulderW * 0.68 + frac * shoulderW * 1.36,
          0.26 - Math.sin(frac * Math.PI) * 0.10,
          cuirassZ + 0.056
        );
        link.rotation.y = cl % 2 === 0 ? 0.3 : Math.PI * 0.5 + 0.3;
        chestPivot.add(link);
      }

      // Forged Iron Warlord Back-Standard Frame with Engraved Woven War Banner & Tattered Crimson Cape!
      const bannerPole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.028, 0.034, 1.32, 8)), bossIronMat);
      bannerPole.position.set(0, 0.52, -0.26);
      chestPivot.add(bannerPole);
      const crossBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.86, 0.044, 0.044)), bossTrimMat);
      crossBar.position.set(0, 0.90, -0.26);
      chestPivot.add(crossBar);
      const bannerCloth = new THREE.Mesh(track(new THREE.PlaneGeometry(0.62, 0.54)), bossCloakMat);
      bannerCloth.position.set(0, 0.62, -0.278);
      chestPivot.add(bannerCloth);
      const bannerTrim = new THREE.Mesh(track(new THREE.BoxGeometry(0.64, 0.03, 0.016)), bossTrimMat);
      bannerTrim.position.set(0, 0.35, -0.278);
      chestPivot.add(bannerTrim);
      const bannerSkull = makeTrophySkull(1.0);
      bannerSkull.position.set(0, 1.06, -0.24);
      chestPivot.add(bannerSkull);
      for (const side of [-1, 1] as const) {
        const finial = new THREE.Mesh(track(new THREE.ConeGeometry(0.038, 0.16, 5)), bossTrimMat);
        finial.rotation.z = side * -Math.PI * 0.5;
        finial.position.set(side * 0.48, 0.90, -0.26);
        chestPivot.add(finial);
      }
      for (let cs = 0; cs < 5; cs++) {
        const strip = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.138, 0.84 + (cs % 2) * 0.16, 0.022)),
          bossCloakMat
        );
        strip.position.set(-0.28 + cs * 0.14, -0.40, -beltRZ - 0.06);
        strip.rotation.x = 0.2;
        bodyPivot.add(strip);
        bossCapeStrips.push(strip);
      }

      // Snug Blackened-Iron & Tarnished-Gold 5-Spike Royal War Crown with dark matte garnet stones (ZERO glow!)
      const crownBand = new THREE.Mesh(
        track(new THREE.TorusGeometry(crownR, 0.022 * headScale, 8, 20)),
        bossTrimMat
      );
      crownBand.rotation.x = Math.PI / 2;
      crownBand.position.set(0, crownY, 0);
      headGroup.add(crownBand);
      for (let c = -2; c <= 2; c++) {
        const ang = c * 0.36;
        const spikeH = (0.26 - Math.abs(c) * 0.035) * headScale;
        const spike = new THREE.Mesh(
          track(new THREE.ConeGeometry(0.03 * headScale, spikeH, 5)),
          c === 0 ? bossTrimMat : bossDarkArmorMat
        );
        spike.position.set(
          Math.sin(ang) * crownR,
          crownY + spikeH * 0.45,
          Math.cos(ang) * crownR * 0.92
        );
        spike.rotation.z = -ang * 0.36;
        headGroup.add(spike);

        const gem = new THREE.Mesh(
          track(new THREE.OctahedronGeometry(0.015 * headScale, 0)),
          bossGarnetMat
        );
        gem.position.set(
          Math.sin(ang) * (crownR + 0.022 * headScale),
          crownY,
          Math.cos(ang) * (crownR + 0.022 * headScale)
        );
        headGroup.add(gem);
      }

      // Dorsal forged iron & brass warlord spires
      for (let s = -2; s <= 2; s++) {
        const spire = new THREE.Mesh(
          track(new THREE.ConeGeometry(0.05, 0.40 - Math.abs(s) * 0.048, 5)),
          s === 0 ? bossTrimMat : bossIronMat
        );
        spire.position.set(s * 0.16, 0.44, -0.23);
        spire.rotation.z = s * -0.18;
        chestPivot.add(spire);
      }

      // Colossal Notched Dark-Steel Greatsword locked straight inside RIGHT `handGroup`!
      const swordGroup = new THREE.Group();
      swordGroup.position.set(0.01, -0.02, 0.03);
      swordGroup.rotation.set(Math.PI * 0.58, Math.PI * 0.5, 0);

      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(-0.072, 0);
      bladeShape.lineTo(0.072, 0);
      bladeShape.lineTo(0.098, -0.78);
      bladeShape.lineTo(0, -1.04);
      bladeShape.lineTo(-0.098, -0.78);
      bladeShape.closePath();
      const gsGeo = track(
        new THREE.ExtrudeGeometry(bladeShape, {
          depth: 0.032,
          bevelEnabled: true,
          bevelThickness: 0.012,
          bevelSize: 0.01,
          bevelSegments: 2,
        })
      );
      swordGroup.add(new THREE.Mesh(gsGeo, bossBladeSteelMat));

      const fuller = new THREE.Mesh(track(new THREE.BoxGeometry(0.034, 0.78, 0.048)), bossIronMat);
      fuller.position.set(0, -0.42, 0.016);
      swordGroup.add(fuller);
      const bloodTip = new THREE.Mesh(track(new THREE.ConeGeometry(0.082, 0.25, 4)), assets.bloodWet);
      bloodTip.rotation.x = Math.PI;
      bloodTip.rotation.z = Math.PI * 0.25;
      bloodTip.position.set(0, -0.92, 0.016);
      swordGroup.add(bloodTip);

      const crossGuard = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.068, 0.084)), bossTrimMat);
      crossGuard.position.set(0, 0.02, 0.016);
      swordGroup.add(crossGuard);
      for (const side of [-1, 1] as const) {
        const quillon = new THREE.Mesh(track(new THREE.ConeGeometry(0.032, 0.14, 5)), bossIronMat);
        quillon.rotation.z = side * -Math.PI * 0.5;
        quillon.position.set(side * 0.27, 0.02, 0.016);
        swordGroup.add(quillon);
      }
      const hilt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.034, 0.034, 0.22, 8)), bossLeatherMat);
      hilt.position.set(0, 0.13, 0.016);
      swordGroup.add(hilt);
      for (const gy of [0.08, 0.13, 0.18]) {
        const gRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.037, 0.007, 5, 10)), bossTrimMat);
        gRing.rotation.x = Math.PI / 2;
        gRing.position.set(0, gy, 0.016);
        swordGroup.add(gRing);
      }
      const pommel = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.062, 0)), bossTrimMat);
      pommel.position.set(0, 0.25, 0.016);
      swordGroup.add(pommel);
      rightArm.handGroup.add(swordGroup);

      // Heavy forged left war-gauntlet with tarnished-gold rib bands aligned straight along `leftForearmAlign`!
      const lGaunt = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.15 * armScale, 0.23 * armScale, 0.15 * armScale)),
        bossDarkArmorMat
      );
      lGaunt.position.set(0, -0.09 * armScale, 0);
      leftForearmAlign.add(lGaunt);
      for (const ly of [-0.04, -0.14]) {
        const lSeam = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.16 * armScale, 0.032 * armScale, 0.16 * armScale)),
          bossTrimMat
        );
        lSeam.position.set(0, ly * armScale, 0);
        leftForearmAlign.add(lSeam);
      }
    }
  }

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    extraMats.forEach((m) => m.dispose());
    bossTextures.forEach((t) => t.dispose());
    flashSkinMat.dispose();
  };

  return {
    kind,
    bossVariant,
    normHeight: 1.92,
    root,
    bodyPivot,
    breathGroup,
    headGroup,
    jawGroup,
    leftArmPivot: leftArm.armPivot,
    rightArmPivot: rightArm.armPivot,
    leftForearmPivot: leftArm.forearmPivot,
    rightForearmPivot: rightArm.forearmPivot,
    leftLegPivot,
    rightLegPivot,
    pustules: pustules.length ? pustules : undefined,
    spores: spores.length ? spores : undefined,
    bossLeftWing,
    bossRightWing,
    bossCapeStrips: bossCapeStrips.length ? bossCapeStrips : undefined,
    flashSkinMat,
    dispose,
  };
}

function buildZombieRig(kind: Zombie3dKind, assets: ZombieSharedAssets, bossVariant?: BossVariant): ZombieRig {
  return kind === 'crawler' ? buildCrawlerRig(assets) : buildUprightZombieRig(kind, assets, bossVariant);
}

/**
 * Hardware-accelerated Three.js 3D zombie renderer synced pixel-for-pixel
 * to getZombieScreenBox via an OrthographicCamera matching viewport pixels.
 */
export const Zombie3dLayer: React.FC<Zombie3dLayerProps> = ({
  zombiesRef,
  digitalScaleRef,
  panRef,
  bloodImpactsRef,
  getBox,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const getBoxRef = useRef(getBox);
  getBoxRef.current = getBox;
  const bloodRef = useRef(bloodImpactsRef);
  bloodRef.current = bloodImpactsRef;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let vw = Math.max(320, host.clientWidth || window.innerWidth);
    let vh = Math.max(200, host.clientHeight || window.innerHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(vw, vh, false);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = 'block h-full w-full';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const camera = new THREE.OrthographicCamera(-vw / 2, vw / 2, vh / 2, -vh / 2, -1200, 2000);
    camera.position.set(0, 0, 900);
    camera.lookAt(0, 0, 0);

    // High-contrast 3-point horror lighting for razor-sharp normal-map & wet-blood speculars
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x2a1014, 1.08);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1dc, 2.75);
    key.position.set(2.0, 2.8, 3.2);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x74b9ff, 1.65);
    rim.position.set(-2.4, 1.9, -1.5);
    scene.add(rim);

    const eerieFill = new THREE.DirectionalLight(0xff4242, 0.78);
    eerieFill.position.set(0.8, -1.5, 1.5);
    scene.add(eerieFill);

    const maxAniso = renderer.capabilities.getMaxAnisotropy?.() ?? 4;
    const assets = createZombieSharedAssets(maxAniso);
    const rigs = new Map<number, ZombieRig>();

    // Real 3D blood & gore burst system spraying straight from each hit zombie's body
    const bloodDropGeo = new THREE.SphereGeometry(1, 6, 5);
    const bloodMistGeo = new THREE.SphereGeometry(1, 7, 6);
    const bloodChunkGeo = new THREE.DodecahedronGeometry(1, 0);
    const bloodWoundGeo = new THREE.CircleGeometry(1, 10);

    interface ActiveBloodParticle {
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      vx: number;
      vy: number;
      vz: number;
      gravity: number;
      drag: number;
      age: number;
      life: number;
      baseScale: number;
      kind: 'drop' | 'mist' | 'chunk';
      rotVx: number;
      rotVy: number;
      baseOpacity: number;
    }
    interface ActiveBodyWound {
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      zombieId: number;
      localX: number;
      localY: number;
      age: number;
      life: number;
      baseScale: number;
    }
    const bloodParticles: ActiveBloodParticle[] = [];
    const bodyWounds: ActiveBodyWound[] = [];
    const MAX_BLOOD_PARTICLES = 220;
    const MAX_BODY_WOUNDS = 28;
    let lastBloodTickMs = Date.now();

    const removeBloodParticleAt = (idx: number) => {
      const p = bloodParticles[idx];
      scene.remove(p.mesh);
      p.mat.dispose();
      bloodParticles.splice(idx, 1);
    };
    const removeBodyWoundAt = (idx: number) => {
      const w = bodyWounds[idx];
      scene.remove(w.mesh);
      w.mat.dispose();
      bodyWounds.splice(idx, 1);
    };

    const spawn3dBloodImpact = (
      impact: ZombieBloodImpact,
      rig: ZombieRig,
      box: ZombieScreenBox,
      unitScale: number
    ) => {
      const isToxic = impact.tone === 'toxic';
      const power = Math.max(0.85, Math.min(2.2, impact.power));
      const clampedX = Math.max(-0.36, Math.min(0.36, impact.localX));
      const clampedY = Math.max(-0.4, Math.min(0.42, impact.localY));
      const originX = rig.root.position.x + clampedX * box.width;
      const originY = rig.root.position.y + clampedY * box.height;
      const originZ = rig.root.position.z + unitScale * 0.28;

      const sizeBase = Math.max(2.2, unitScale * 0.048) * (0.9 + power * 0.16);

      // 1) Wet crimson/toxic entry wound mark anchored straight onto the zombie's body
      while (bodyWounds.length >= MAX_BODY_WOUNDS) removeBodyWoundAt(0);
      const wMat = new THREE.MeshBasicMaterial({
        color: isToxic ? 0x365314 : 0x5c0509,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      });
      const wMesh = new THREE.Mesh(bloodWoundGeo, wMat);
      wMesh.position.set(originX, originY, originZ + 1);
      const wScale = sizeBase * (impact.isHead ? 1.55 : 1.35) * (0.85 + Math.random() * 0.45);
      wMesh.scale.set(wScale, wScale * (0.85 + Math.random() * 0.4), 1);
      wMesh.rotation.z = Math.random() * Math.PI * 2;
      scene.add(wMesh);
      bodyWounds.push({
        mesh: wMesh,
        mat: wMat,
        zombieId: impact.zombieId,
        localX: clampedX,
        localY: clampedY,
        age: 0,
        life: impact.isKill ? 0.8 : 2.6,
        baseScale: wScale,
      });

      // 2) Short expanding arterial mist puffs right at the zombie's wound
      const mistCount = Math.min(6, Math.round((impact.isHead || impact.isKill ? 4 : 2.5) * (0.7 + power * 0.28)));
      for (let m = 0; m < mistCount; m++) {
        while (bloodParticles.length >= MAX_BLOOD_PARTICLES) removeBloodParticleAt(0);
        const mMat = new THREE.MeshBasicMaterial({
          color: isToxic ? (m % 2 === 0 ? 0xa3e635 : 0x4d7c0f) : m % 2 === 0 ? 0xb91c1c : 0x7f1d1d,
          transparent: true,
          opacity: 0.68,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(bloodMistGeo, mMat);
        const spread = sizeBase * 1.1;
        mesh.position.set(
          originX + (Math.random() - 0.5) * spread,
          originY + (Math.random() - 0.5) * spread,
          originZ + 2 + Math.random() * 4
        );
        const ang = Math.random() * Math.PI * 2;
        const spd = sizeBase * (2.6 + Math.random() * 4.5);
        scene.add(mesh);
        bloodParticles.push({
          mesh,
          mat: mMat,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd + sizeBase * 1.4,
          vz: 12 + Math.random() * 24,
          gravity: sizeBase * 12,
          drag: 3.4,
          age: 0,
          life: 0.26 + Math.random() * 0.2,
          baseScale: sizeBase * (1.8 + Math.random() * 1.5),
          kind: 'mist',
          rotVx: 0,
          rotVy: 0,
          baseOpacity: 0.66,
        });
      }

      // 3) High-velocity arterial blood droplets shooting out from the zombie's body
      const dropCount = Math.min(
        26,
        Math.round((impact.isBoss ? 18 : impact.isKill ? 16 : impact.isHead ? 14 : 9) * (0.75 + power * 0.28))
      );
      for (let d = 0; d < dropCount; d++) {
        while (bloodParticles.length >= MAX_BLOOD_PARTICLES) removeBloodParticleAt(0);
        const palette = isToxic
          ? [0xbef264, 0x84cc16, 0x4d7c0f]
          : [0xdc2626, 0x991b1b, 0x5c0609, 0x7f1d1d];
        const col = palette[d % palette.length];
        const dMat = new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.96,
        });
        const mesh = new THREE.Mesh(bloodDropGeo, dMat);
        mesh.position.set(
          originX + (Math.random() - 0.5) * sizeBase * 0.8,
          originY + (Math.random() - 0.5) * sizeBase * 0.8,
          originZ + 3 + Math.random() * 8
        );
        const ang = Math.random() * Math.PI * 2;
        const speed = sizeBase * (10 + Math.random() * 24) * (0.75 + power * 0.25);
        scene.add(mesh);
        bloodParticles.push({
          mesh,
          mat: dMat,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed * 0.85 + sizeBase * (6 + Math.random() * 11),
          vz: (Math.random() - 0.28) * 65,
          gravity: sizeBase * 68,
          drag: 1.5,
          age: 0,
          life: 0.36 + Math.random() * 0.34,
          baseScale: sizeBase * (0.34 + Math.random() * 0.5),
          kind: 'drop',
          rotVx: 0,
          rotVy: 0,
          baseOpacity: 0.96,
        });
      }

      // 4) Tumbling gore chunks & ivory skull bone shards for headshots, kills, shotgun, sniper, bosses
      if (impact.isHead || impact.isKill || impact.isBoss || power >= 1.5) {
        const chunkCount = impact.isBoss ? 10 : impact.isKill ? 7 : impact.isHead ? 6 : 4;
        for (let c = 0; c < chunkCount; c++) {
          while (bloodParticles.length >= MAX_BLOOD_PARTICLES) removeBloodParticleAt(0);
          const isBone = impact.isHead && c < 2;
          const cMat = new THREE.MeshBasicMaterial({
            color: isBone ? 0xe5d8be : isToxic ? 0x3f6212 : c % 2 === 0 ? 0x6b070c : 0x3b0305,
            transparent: true,
            opacity: 0.98,
          });
          const mesh = new THREE.Mesh(bloodChunkGeo, cMat);
          mesh.position.set(originX, originY, originZ + 4 + Math.random() * 6);
          const ang = Math.random() * Math.PI * 2;
          const spd = sizeBase * (9 + Math.random() * 19) * (0.8 + power * 0.22);
          scene.add(mesh);
          bloodParticles.push({
            mesh,
            mat: cMat,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd * 0.7 + sizeBase * (10 + Math.random() * 14),
            vz: (Math.random() - 0.3) * 58,
            gravity: sizeBase * 82,
            drag: 0.9,
            age: 0,
            life: 0.52 + Math.random() * 0.36,
            baseScale: sizeBase * (isBone ? 0.52 : 0.62 + Math.random() * 0.45),
            kind: 'chunk',
            rotVx: (Math.random() - 0.5) * 18,
            rotVy: (Math.random() - 0.5) * 18,
            baseOpacity: 0.98,
          });
        }
      }
    };

    const onResize = () => {
      if (!host) return;
      vw = Math.max(320, host.clientWidth || window.innerWidth);
      vh = Math.max(200, host.clientHeight || window.innerHeight);
      camera.left = -vw / 2;
      camera.right = vw / 2;
      camera.top = vh / 2;
      camera.bottom = -vh / 2;
      camera.updateProjectionMatrix();
      renderer.setSize(vw, vh, false);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(host);

    let disposed = false;
    let rafId = 0;
    let swTimer: number | null = null;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (st === gl.UNSIGNALED) {
          swTimer = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          swTimer = window.setTimeout(cb, 80);
        }
      };
      swTimer = window.setTimeout(poll, 8);
    };

    const tick = () => {
      if (disposed) return;

      const nowMs = Date.now();
      const activeIds = new Set<number>();
      const dScale = digitalScaleRef.current;
      const pX = panRef.current.x;
      const pY = panRef.current.y;
      const list = zombiesRef.current;

      for (let i = 0; i < list.length; i++) {
        const z = list[i];
        activeIds.add(z.id);

        let rig = rigs.get(z.id);
        if (!rig || rig.kind !== z.kind || rig.bossVariant !== z.bossVariant) {
          if (rig) {
            scene.remove(rig.root);
            rig.dispose();
          }
          rig = buildZombieRig(z.kind, assets, z.bossVariant);
          rigs.set(z.id, rig);
          scene.add(rig.root);
        }

        const box = getBoxRef.current(z, nowMs, vw, vh, dScale, pX, pY);
        const unitScale = Math.max(8, box.height / rig.normHeight);

        const worldX = box.centerX - vw / 2;
        const worldY = vh / 2 - box.centerY;
        const worldZ = z.z * 320;

        rig.root.position.set(worldX, worldY, worldZ);
        rig.root.scale.setScalar(unitScale);

        // Smooth slow-walk-to-sprint phase integration; bosses settle into a heavy, rock-steady stance up close!
        const runRaw = Math.max(0, Math.min(1, (z.z - 0.28) / 0.34));
        const runBlend = runRaw * runRaw * (3 - 2 * runRaw);
        const bossCloseRaw = z.isBoss ? Math.max(0, Math.min(1, (z.z - 0.5) / 0.42)) : 0;
        const bossCloseBlend = bossCloseRaw * bossCloseRaw * (3 - 2 * bossCloseRaw);
        const bossCalm = 1 - bossCloseBlend * 0.78;
        const dtAnim = rig.lastAnimMs === undefined ? 0.016 : Math.min(0.08, Math.max(0, (nowMs - rig.lastAnimMs) / 1000));
        rig.lastAnimMs = nowMs;
        const speedMult = z.isBoss
          ? 0.62
          : z.kind === 'runner'
          ? 2.15
          : z.kind === 'crawler'
          ? 1.55
          : z.kind === 'bloater'
          ? 0.65
          : z.kind === 'brute'
          ? 0.72
          : 1.1;
        const paceAnimMult = z.isBoss
          ? (0.72 + runBlend * 0.28) * (1 - bossCloseBlend * 0.55)
          : 0.52 + runBlend * (z.kind === 'runner' ? 1.85 : z.kind === 'crawler' ? 1.48 : z.kind === 'bloater' || z.kind === 'brute' ? 0.96 : 1.72);
        rig.animPhase = (rig.animPhase ?? z.swayPhase) + dtAnim * 4.6 * speedMult * paceAnimMult;
        const t = rig.animPhase;

        if (z.dying) {
          const dtSec = Math.max(0, (nowMs - z.dyingAt) / 1000);
          const fall = Math.min(1, dtSec / 0.42);
          const eased = fall * fall;
          rig.root.visible = dtSec < 0.7;
          if (z.kind === 'bloater') {
            const pop = 1 + Math.sin(Math.min(1, dtSec / 0.14) * Math.PI) * 0.24;
            rig.root.scale.setScalar(unitScale * pop * Math.max(0.25, 1 - eased * 0.68));
            rig.flashSkinMat.emissive.setHex(0xb8ff1c);
            rig.flashSkinMat.emissiveIntensity = Math.max(0, 1.85 - dtSec * 3.8);
          } else if (z.kind === 'crawler') {
            rig.bodyPivot.rotation.z = eased * 0.65;
            rig.root.position.y -= eased * unitScale * 0.35;
            rig.flashSkinMat.emissive.setHex(0x881111);
            rig.flashSkinMat.emissiveIntensity = Math.max(0, 0.9 - dtSec * 2.2);
          } else {
            rig.bodyPivot.rotation.x = -eased * 1.48;
            rig.bodyPivot.rotation.z = Math.sin(z.id * 1.9) * eased * 0.35;
            rig.root.position.y -= eased * unitScale * 0.48;
            rig.flashSkinMat.emissive.setHex(0x881111);
            rig.flashSkinMat.emissiveIntensity = Math.max(0, 0.9 - dtSec * 2.2);
          }
          rig.jawGroup.rotation.x = 0.5;
          continue;
        }

        rig.root.visible = true;
        const lookYaw = THREE.MathUtils.clamp(((50 - z.xPct) / 50) * 0.34, -0.34, 0.34);

        // Organic heavy raspy breathing chest heave (faster while sprinting)
        const breath = 1 + Math.sin(nowMs * (0.0032 + runBlend * 0.004) + z.swayPhase) * (z.kind === 'bloater' ? 0.048 : 0.025 + runBlend * 0.015);
        rig.breathGroup.scale.set(breath, 1 + (breath - 1) * 0.4, breath);

        let basePitchX = 0;
        let baseHeadPitchX = 0;

        if (z.kind === 'crawler') {
          const pullL = Math.sin(t);
          const pullR = Math.sin(t + Math.PI);
          const pullAmp = 0.42 + runBlend * 0.38;
          rig.leftArmPivot.rotation.x = -1.22 + pullL * pullAmp;
          rig.rightArmPivot.rotation.x = -1.22 + pullR * pullAmp;
          rig.leftForearmPivot.rotation.x = -0.15 + Math.max(0, pullL) * (0.35 + runBlend * 0.25);
          rig.rightForearmPivot.rotation.x = -0.15 + Math.max(0, pullR) * (0.35 + runBlend * 0.25);

          basePitchX = runBlend * 0.14;
          baseHeadPitchX = -runBlend * 0.14;
          rig.bodyPivot.rotation.y = lookYaw + pullL * (0.14 + runBlend * 0.08);
          rig.bodyPivot.rotation.z = pullL * (0.07 + runBlend * 0.05);
          rig.bodyPivot.position.y = Math.abs(Math.sin(t)) * (0.04 + runBlend * 0.04);

          if (rig.rightLegPivot) {
            rig.rightLegPivot.rotation.z = -0.18 + Math.sin(t * 0.9) * (0.1 + runBlend * 0.08);
          }

          rig.headGroup.rotation.z = Math.sin(t * 0.7) * 0.12;
          rig.headGroup.rotation.y = -pullL * 0.1;
          rig.jawGroup.rotation.x = 0.2 + runBlend * 0.18 + Math.abs(Math.sin(t * 1.4)) * 0.32;
        } else {
          const stride = Math.sin(t);
          const strideOpp = Math.sin(t + Math.PI);
          const baseAmp = z.isBoss
            ? 0.2 * bossCalm
            : z.kind === 'runner'
            ? 0.46
            : z.kind === 'bloater'
            ? 0.18
            : z.kind === 'brute'
            ? 0.22
            : 0.3;
          const amp = z.isBoss ? baseAmp : baseAmp * (0.72 + runBlend * 0.85);
          if (rig.leftLegPivot) rig.leftLegPivot.rotation.x = stride * amp;
          if (rig.rightLegPivot) rig.rightLegPivot.rotation.x = strideOpp * amp;

          // Transition from slow outstretched zombie reach to aggressive pumping/clawing sprint!
          const armBase = z.kind === 'runner' ? -1.06 : z.kind === 'bloater' ? -0.68 : -0.82;
          const armSwing = z.isBoss
            ? 0.16 * bossCalm
            : 0.18 + runBlend * (z.kind === 'bloater' || z.kind === 'brute' ? 0.36 : 0.62);
          rig.leftArmPivot.rotation.x = armBase + (z.isBoss ? 0.08 : runBlend * 0.22) + strideOpp * armSwing;
          rig.rightArmPivot.rotation.x = armBase + (z.isBoss ? 0.08 : runBlend * 0.22) + stride * armSwing;
          rig.leftForearmPivot.rotation.x = z.isBoss
            ? -0.26 + Math.sin(t * 1.0) * (0.06 * bossCalm)
            : -0.18 - runBlend * 0.45 + Math.sin(t * 1.4) * (0.14 + runBlend * 0.18);
          rig.rightForearmPivot.rotation.x = z.isBoss
            ? -0.26 + Math.cos(t * 1.0) * (0.06 * bossCalm)
            : -0.18 - runBlend * 0.45 + Math.cos(t * 1.4) * (0.14 + runBlend * 0.18);

          // Forward aggressive sprint lean + locked-forward menacing head gaze (calm & planted for close bosses!)
          basePitchX = z.isBoss
            ? 0.06 * (1 - bossCloseBlend * 0.5)
            : runBlend * (z.kind === 'runner' ? 0.34 : z.kind === 'bloater' ? 0.15 : z.kind === 'brute' ? 0.2 : 0.26);
          baseHeadPitchX = z.isBoss
            ? -0.04 * (1 - bossCloseBlend * 0.5)
            : -runBlend * (z.kind === 'runner' ? 0.2 : 0.14);

          rig.bodyPivot.rotation.y = lookYaw + Math.sin(t * 0.5) * (z.isBoss ? 0.03 * bossCalm : 0.08 + runBlend * 0.06);
          rig.bodyPivot.rotation.z = z.isBoss
            ? Math.sin(t) * 0.018 * bossCalm
            : Math.sin(t) * ((z.kind === 'bloater' ? 0.09 : z.kind === 'runner' ? 0.08 : 0.045) + runBlend * 0.035);
          rig.bodyPivot.position.y = z.isBoss
            ? Math.abs(Math.sin(t)) * 0.012 * bossCalm
            : Math.abs(Math.sin(t)) * ((z.kind === 'runner' ? 0.048 : z.kind === 'bloater' ? 0.03 : 0.022) + runBlend * 0.042);

          rig.headGroup.rotation.z = z.isBoss ? Math.sin(t * 0.55) * 0.03 * bossCalm : Math.sin(t * 0.65) * 0.14;
          rig.headGroup.rotation.y = z.isBoss ? Math.sin(t * 0.38) * 0.03 * bossCalm : Math.sin(t * 0.42) * 0.12;
          rig.jawGroup.rotation.x = z.isBoss
            ? 0.16 + Math.abs(Math.sin(t * 0.9)) * 0.14
            : 0.16 + runBlend * 0.22 + Math.abs(Math.sin(t * 1.3)) * (z.z > 0.72 ? 0.36 : 0.18);

          if (rig.pustules) {
            for (let p = 0; p < rig.pustules.length; p++) {
              const pulse = 1 + Math.sin(t * 2.1 + p * 1.3) * 0.18;
              rig.pustules[p].scale.setScalar(pulse);
            }
          }
          if (rig.spores) {
            for (let s = 0; s < rig.spores.length; s++) {
              const ang = nowMs * 0.0014 + s * 1.05 + z.swayPhase;
              rig.spores[s].position.set(
                Math.cos(ang) * 0.56,
                -0.12 + ((nowMs * 0.0005 + s * 0.19) % 0.78),
                Math.sin(ang) * 0.34
              );
            }
          }
          // Animate physical Boss wings & billowing cloth cape strips (gentle smooth motion when close, zero jitter!)
          const enraged = z.isBoss && z.hp / Math.max(1, z.maxHp) <= 0.5;
          const eMult = enraged ? 1.2 : 1;
          const wingScale = 1 - bossCloseBlend * 0.4;
          if (rig.bossLeftWing && rig.bossRightWing) {
            const flap = Math.sin(nowMs * 0.0028 * eMult) * (enraged ? 0.16 : 0.11) * wingScale;
            rig.bossLeftWing.rotation.y = 0.22 + flap;
            rig.bossRightWing.rotation.y = -0.22 - flap;
            rig.bossLeftWing.rotation.z = -flap * 0.16;
            rig.bossRightWing.rotation.z = flap * 0.16;
          }
          if (rig.bossCapeStrips) {
            for (let cs = 0; cs < rig.bossCapeStrips.length; cs++) {
              rig.bossCapeStrips[cs].rotation.x = 0.18 + Math.sin(nowMs * 0.003 * eMult + cs * 0.8) * (0.1 * wingScale);
              rig.bossCapeStrips[cs].rotation.z = Math.cos(nowMs * 0.0022 + cs) * (0.045 * wingScale);
            }
          }
        }

        // Smoothly damped hit-flash & stagger recoil (eliminates snapping jitter when spraying bosses up close!)
        const isFlashing = z.hitFlashUntil > nowMs;
        const targetRecoil = isFlashing ? (z.isBoss ? -0.045 : -0.2) : 0;
        const targetHeadRecoil = isFlashing ? (z.isBoss ? -0.065 : -0.28) : 0;
        const dampLambda = z.isBoss ? 10 : 18;
        rig.recoilX = THREE.MathUtils.damp(rig.recoilX ?? 0, targetRecoil, dampLambda, dtAnim);
        rig.headRecoilX = THREE.MathUtils.damp(rig.headRecoilX ?? 0, targetHeadRecoil, dampLambda, dtAnim);
        rig.bodyPivot.rotation.x = basePitchX + rig.recoilX;
        rig.headGroup.rotation.x = baseHeadPitchX + rig.headRecoilX;

        if (isFlashing) {
          rig.flashSkinMat.emissive.setHex(z.kind === 'bloater' ? 0xdcff1e : 0xff3b30);
          rig.flashSkinMat.emissiveIntensity = z.isBoss ? 0.85 : 1.65;
        } else {
          rig.flashSkinMat.emissive.setHex(0x000000);
          rig.flashSkinMat.emissiveIntensity = 0;
        }
      }

      for (const [id, rig] of rigs.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(rig.root);
          rig.dispose();
          rigs.delete(id);
        }
      }

      // Consume queued bullet impacts and spray 3D blood straight from the hit zombie's body!
      const impactQueue = bloodRef.current?.current;
      if (impactQueue && impactQueue.length > 0) {
        for (let q = 0; q < impactQueue.length; q++) {
          const imp = impactQueue[q];
          const rig = rigs.get(imp.zombieId);
          const zEnt = list.find((e) => e.id === imp.zombieId);
          if (!rig || !zEnt) continue;
          const box = getBoxRef.current(zEnt, nowMs, vw, vh, dScale, pX, pY);
          const unitScale = Math.max(8, box.height / rig.normHeight);
          spawn3dBloodImpact(imp, rig, box, unitScale);
        }
        impactQueue.length = 0;
      }

      // Step 3D blood droplets, mist puffs, tumbling gore chunks & body-attached wound decals
      const dtBlood = Math.min(0.06, Math.max(0.001, (nowMs - lastBloodTickMs) / 1000));
      lastBloodTickMs = nowMs;

      for (let i = bloodParticles.length - 1; i >= 0; i--) {
        const p = bloodParticles[i];
        p.age += dtBlood;
        if (p.age >= p.life) {
          removeBloodParticleAt(i);
          continue;
        }
        const tNorm = p.age / p.life;
        const damp = Math.exp(-p.drag * dtBlood);
        p.vx *= damp;
        p.vy = p.vy * damp - p.gravity * dtBlood;
        p.vz *= damp;

        p.mesh.position.x += p.vx * dtBlood;
        p.mesh.position.y += p.vy * dtBlood;
        p.mesh.position.z += p.vz * dtBlood;

        if (p.kind === 'mist') {
          const grow = 0.65 + tNorm * 2.1;
          p.mesh.scale.setScalar(p.baseScale * grow);
          p.mat.opacity = p.baseOpacity * (1 - tNorm) * (1 - tNorm);
        } else if (p.kind === 'drop') {
          const shrink = Math.max(0.2, 1 - tNorm * 0.65);
          const spd = Math.hypot(p.vx, p.vy);
          const stretch = Math.min(3.4, 1 + spd * 0.012);
          p.mesh.scale.set(p.baseScale * shrink * stretch, p.baseScale * shrink * 0.68, p.baseScale * shrink * 0.68);
          p.mesh.rotation.z = Math.atan2(p.vy, p.vx);
          p.mat.opacity = p.baseOpacity * (tNorm > 0.65 ? (1 - tNorm) / 0.35 : 1);
        } else {
          p.mesh.rotation.x += p.rotVx * dtBlood;
          p.mesh.rotation.y += p.rotVy * dtBlood;
          p.mesh.scale.setScalar(p.baseScale * Math.max(0.35, 1 - tNorm * 0.35));
          p.mat.opacity = p.baseOpacity * (tNorm > 0.72 ? (1 - tNorm) / 0.28 : 1);
        }
      }

      for (let i = bodyWounds.length - 1; i >= 0; i--) {
        const w = bodyWounds[i];
        w.age += dtBlood;
        const rig = rigs.get(w.zombieId);
        const zEnt = list.find((e) => e.id === w.zombieId);
        if (w.age >= w.life || !rig || !zEnt || zEnt.dying) {
          removeBodyWoundAt(i);
          continue;
        }
        const box = getBoxRef.current(zEnt, nowMs, vw, vh, dScale, pX, pY);
        const unitScale = Math.max(8, box.height / rig.normHeight);
        w.mesh.position.set(
          rig.root.position.x + w.localX * box.width,
          rig.root.position.y + w.localY * box.height,
          rig.root.position.z + unitScale * 0.29
        );
        const curScale = Math.max(2.2, unitScale * 0.068);
        w.mesh.scale.set(curScale, curScale * 1.08, 1);
        const fade = w.age / w.life;
        w.mat.opacity = fade > 0.65 ? 0.88 * ((1 - fade) / 0.35) : 0.88;
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      ro.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
      if (swTimer !== null) window.clearTimeout(swTimer);
      while (bloodParticles.length > 0) removeBloodParticleAt(bloodParticles.length - 1);
      while (bodyWounds.length > 0) removeBodyWoundAt(bodyWounds.length - 1);
      bloodDropGeo.dispose();
      bloodMistGeo.dispose();
      bloodChunkGeo.dispose();
      bloodWoundGeo.dispose();
      for (const rig of rigs.values()) {
        scene.remove(rig.root);
        rig.dispose();
      }
      rigs.clear();
      envRT.dispose();
      assets.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [zombiesRef, digitalScaleRef, panRef]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[15] overflow-hidden"
    />
  );
};
