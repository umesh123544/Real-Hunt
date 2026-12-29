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
 * Generates paired 256x256 procedural PBR armor textures per boss variant:
 * albedo (scratched battle-worn plate, rivets, gore/corrosion/hazard trim),
 * bump/roughness (linear), and emissive glowing fissures (magma/acid/plasma/soul/ember).
 */
function makeBossArmorPbrMaps(variant: BossVariant): {
  albedo: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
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

  const cEmi = document.createElement('canvas');
  cEmi.width = size;
  cEmi.height = size;
  const emi = cEmi.getContext('2d')!;

  const cBmp = document.createElement('canvas');
  cBmp.width = size;
  cBmp.height = size;
  const bmp = cBmp.getContext('2d')!;

  const cfg: Record<
    BossVariant,
    {
      base: string;
      plate: string;
      crack: string;
      splatter: string;
      rivet: string;
      seed: number;
      hazard?: boolean;
    }
  > = {
    butcher: {
      base: '#2b1915',
      plate: '#3c241d',
      crack: '#ff5a1f',
      splatter: 'rgba(138,10,16,0.78)',
      rivet: '#7a5235',
      seed: 11,
    },
    venom_titan: {
      base: '#192615',
      plate: '#283d1f',
      crack: '#a3e635',
      splatter: 'rgba(132,204,22,0.58)',
      rivet: '#5b6c40',
      seed: 23,
    },
    iron_juggernaut: {
      base: '#1d2b38',
      plate: '#2c4154',
      crack: '#38bdf8',
      splatter: 'rgba(245,158,11,0.5)',
      rivet: '#7aa4bd',
      seed: 37,
      hazard: true,
    },
    dread_reaper: {
      base: '#140b1c',
      plate: '#231331',
      crack: '#e879f9',
      splatter: 'rgba(162,28,175,0.48)',
      rivet: '#7c3aed',
      seed: 53,
    },
    apex_overlord: {
      base: '#170f0d',
      plate: '#291a16',
      crack: '#ff9900',
      splatter: 'rgba(212,160,44,0.48)',
      rivet: '#d4a02c',
      seed: 71,
    },
  };
  const k = cfg[variant];

  col.fillStyle = k.base;
  col.fillRect(0, 0, size, size);
  rgh.fillStyle = '#525252';
  rgh.fillRect(0, 0, size, size);
  emi.fillStyle = '#000000';
  emi.fillRect(0, 0, size, size);
  bmp.fillStyle = '#808080';
  bmp.fillRect(0, 0, size, size);

  // Forged plate seams & rivets
  const cells = 4;
  const step = size / cells;
  for (let gx = 0; gx < cells; gx++) {
    for (let gy = 0; gy < cells; gy++) {
      const px = gx * step;
      const py = gy * step;
      col.fillStyle = k.plate;
      col.fillRect(px + 3, py + 3, step - 6, step - 6);
      bmp.fillStyle = '#9c9c9c';
      bmp.fillRect(px + 3, py + 3, step - 6, step - 6);
      // Edge bevel highlight
      col.strokeStyle = 'rgba(255,255,255,0.14)';
      col.lineWidth = 1.5;
      col.strokeRect(px + 4, py + 4, step - 8, step - 8);
      // Corner rivets
      const offs = [
        [9, 9],
        [step - 9, 9],
        [9, step - 9],
        [step - 9, step - 9],
      ];
      for (const [ox, oy] of offs) {
        col.fillStyle = k.rivet;
        col.beginPath();
        col.arc(px + ox, py + oy, 2.6, 0, Math.PI * 2);
        col.fill();
        bmp.fillStyle = '#e5e5e5';
        bmp.beginPath();
        bmp.arc(px + ox, py + oy, 2.6, 0, Math.PI * 2);
        bmp.fill();
      }
    }
  }

  // Optional yellow/black siege hazard stripe band on Iron Juggernaut
  if (k.hazard) {
    col.save();
    col.beginPath();
    col.rect(0, size - 34, size, 24);
    col.clip();
    col.fillStyle = '#111827';
    col.fillRect(0, size - 34, size, 24);
    col.fillStyle = '#f59e0b';
    for (let s = -40; s < size + 40; s += 26) {
      col.beginPath();
      col.moveTo(s, size - 34);
      col.lineTo(s + 13, size - 34);
      col.lineTo(s - 3, size - 10);
      col.lineTo(s - 16, size - 10);
      col.closePath();
      col.fill();
    }
    col.restore();
  }

  // Battle slash scratches & metallic wear
  for (let i = 0; i < 48; i++) {
    const x = hash2d(k.seed, i * 5) * size;
    const y = hash2d(k.seed, i * 5 + 1) * size;
    const ang = hash2d(k.seed, i * 5 + 2) * Math.PI * 2;
    const len = 10 + hash2d(k.seed, i * 5 + 3) * 34;
    col.strokeStyle = 'rgba(255,255,255,0.22)';
    col.lineWidth = 0.9 + hash2d(k.seed, i * 5 + 4) * 1.4;
    col.beginPath();
    col.moveTo(x, y);
    col.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    col.stroke();

    rgh.strokeStyle = '#222222';
    rgh.lineWidth = 1.6;
    rgh.beginPath();
    rgh.moveTo(x, y);
    rgh.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    rgh.stroke();
  }

  // Boss-themed gore / corrosion / gold filigree splatters
  for (let i = 0; i < 24; i++) {
    const x = hash2d(k.seed + 7, i * 3) * size;
    const y = hash2d(k.seed + 7, i * 3 + 1) * size;
    const rad = 5 + hash2d(k.seed + 7, i * 3 + 2) * 18;
    const g = col.createRadialGradient(x, y, 1, x, y, rad);
    g.addColorStop(0, k.splatter);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    col.fillStyle = g;
    col.beginPath();
    col.arc(x, y, rad, 0, Math.PI * 2);
    col.fill();

    // Wet sheen for gore/acid patches
    rgh.fillStyle = '#181818';
    rgh.beginPath();
    rgh.arc(x, y, rad * 0.65, 0, Math.PI * 2);
    rgh.fill();
  }

  // Glowing fractured energy veins / magma cracks / plasma seams
  for (let c = 0; c < 11; c++) {
    let x = hash2d(k.seed + 19, c * 4) * size;
    let y = hash2d(k.seed + 19, c * 4 + 1) * size;
    emi.strokeStyle = k.crack;
    emi.shadowColor = k.crack;
    emi.shadowBlur = 6;
    emi.lineWidth = variant === 'apex_overlord' ? 2.4 : 1.7;
    bmp.strokeStyle = '#1c1c1c';
    bmp.lineWidth = 3;
    emi.beginPath();
    bmp.beginPath();
    emi.moveTo(x, y);
    bmp.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (hash2d(k.seed + 31, c * 11 + s * 2) - 0.5) * 44;
      y += (hash2d(k.seed + 31, c * 11 + s * 2 + 1) - 0.5) * 44;
      emi.lineTo(x, y);
      bmp.lineTo(x, y);
    }
    emi.stroke();
    bmp.stroke();
  }

  const albedo = new THREE.CanvasTexture(cCol);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;

  const roughness = new THREE.CanvasTexture(cRgh);
  roughness.wrapS = roughness.wrapT = THREE.RepeatWrapping;

  const emissive = new THREE.CanvasTexture(cEmi);
  emissive.colorSpace = THREE.SRGBColorSpace;
  emissive.wrapS = emissive.wrapT = THREE.RepeatWrapping;

  const bump = new THREE.CanvasTexture(cBmp);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;

  return { albedo, roughness, emissive, bump };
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
  bossCore?: THREE.Mesh;
  bossCoreGimbal?: THREE.Mesh;
  bossHalo?: THREE.Mesh;
  bossHaloInner?: THREE.Mesh;
  bossHaloOuter?: THREE.Group;
  bossAuraRing?: THREE.Mesh;
  bossAuraOuter?: THREE.Group;
  bossLeftWing?: THREE.Group;
  bossRightWing?: THREE.Group;
  bossCrownSigil?: THREE.Mesh;
  bossSealPillar?: THREE.Mesh;
  bossParticles?: THREE.Mesh[];
  bossCapeStrips?: THREE.Mesh[];
  bossRelicBlades?: THREE.Group[];
  bossGauntRing?: THREE.Mesh;
  bossSealDecal?: THREE.Mesh;
  bossArmorMat?: THREE.MeshStandardMaterial;
  bossOrbs?: THREE.Object3D[];
  flashSkinMat: THREE.MeshStandardMaterial;
  animPhase?: number;
  lastAnimMs?: number;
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
  headScale: number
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
  const noseDrip = new THREE.Mesh(noseDripGeo, isBloater ? assets.bileGlow : assets.bloodWet);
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

  // Ragged rotting hair tufts on non-helmeted zombies
  if (!isBrute) {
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

  // Brute armored ballistic riot helmet + translucent cracked visor shield + chin strap + radio mic
  if (isBrute) {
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

  // Bloater glowing toxic face boils & dripping acid fissure cracks
  if (isBloater) {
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

  // Deep orbital sockets + glowing eyes + hot cores + additive atmospheric glow halos
  for (const side of [-1, 1] as const) {
    const sockGeo = track(new THREE.SphereGeometry(0.05 * headScale, 10, 8));
    const sock = new THREE.Mesh(sockGeo, assets.socketDark);
    sock.scale.set(1.06, 0.86, 0.62);
    sock.position.set(side * 0.066 * headScale, 0.044 * headScale, 0.156 * headScale);
    headGroup.add(sock);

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

    // Blood tear streak & dark bruised vein beneath each eye socket
    const tearGeo = track(new THREE.CylinderGeometry(0.007 * headScale, 0.0025 * headScale, 0.082 * headScale, 5));
    const tear = new THREE.Mesh(tearGeo, isBloater ? assets.bileGlow : assets.bloodWet);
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
  const chinBlood = new THREE.Mesh(chinBloodGeo, isBloater ? assets.bileGlow : assets.bloodWet);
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
    const strand = new THREE.Mesh(strandGeo, isBloater ? assets.bileGlow : assets.bloodWet);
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
  wristTape = false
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

  return { armPivot, forearmPivot };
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

  // Ground contact shadow oval
  const shadowGeo = track(new THREE.CircleGeometry(isBloater ? 0.56 : isBrute ? 0.45 : 0.34, 24));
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

  // Belt & metallic buckle + Brute tactical ammo pouches!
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

  // Organic tapered legs with sculpted calves, knees & detailed combat boots!
  const legSpread = isBloater ? 0.215 : isBrute ? 0.178 : 0.12;
  const buildLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * legSpread, -0.22, 0);

    const thighR = isBloater ? 0.138 : isBrute ? 0.108 : 0.08;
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

    // Brute bolted shin armor rivets
    if (isBrute) {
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

    const bootUpperGeo = track(new THREE.SphereGeometry(isBloater ? 0.105 : isBrute ? 0.095 : 0.075, 10, 8));
    const bootUpper = new THREE.Mesh(bootUpperGeo, assets.boots);
    bootUpper.scale.set(0.84, 0.62, 1.48);
    bootUpper.position.set(0, -0.675, 0.048);
    pivot.add(bootUpper);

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
    chestPivot.add(new THREE.Mesh(track(new THREE.TubeGeometry(gutLoopB, 10, 0.018, 6, false)), assets.bileGlow));

    // Glowing toxic pulsing pustules across gut & shoulders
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

    // Coat collar lapels + tattered hanging waist strips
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

    // Exposed deep dark gore sternum cavity + curved 3D rib arches + dangling gut loop on walker!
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

    // Exposed sinewy collarbones on all upright non-bloater zombies
    if (!isBloater && !isRunner) {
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

    // Brute bolted flak vest + rivets + spiked steel pauldrons + chest grenade!
    if (isBrute) {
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

    // Runner exposed sinewy collarbones + protruding spine spikes
    if (isRunner) {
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
    const drip = new THREE.Mesh(dripGeo, isBloater ? assets.bileGlow : assets.bloodWet);
    drip.position.set((d - 1) * 0.068, 0.22 - d * 0.02, isBloater ? 0.36 : torsoD * 0.465);
    chestPivot.add(drip);
  }

  // Sculpted anatomical zombie head
  const headScale = isBrute ? 1.12 : isBloater ? 1.08 : isRunner ? 0.94 : 1.0;
  const { headGroup, jawGroup } = buildZombieHead(kind, assets, flashSkinMat, track, headScale);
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
    isBloater ? assets.bileGlow : assets.bloodWet,
    assets,
    track,
    baseReachX,
    isBrute || isRunner
  );
  const rightArm = buildZombieArm(
    1,
    shoulderW,
    0.21,
    armScale,
    isBloater ? flashSkinMat : coatMat,
    flashSkinMat,
    isBloater ? assets.bileGlow : assets.bloodWet,
    assets,
    track,
    baseReachX,
    isBrute
  );
  chestPivot.add(leftArm.armPivot);
  chestPivot.add(rightArm.armPivot);

  // --- UNIQUE ULTRA-DETAILED 3D BOSS ATTACHMENTS, ARMOR, WEAPONS & AURA ---
  let bossCore: THREE.Mesh | undefined;
  let bossCoreGimbal: THREE.Mesh | undefined;
  let bossHalo: THREE.Mesh | undefined;
  let bossHaloInner: THREE.Mesh | undefined;
  let bossHaloOuter: THREE.Group | undefined;
  let bossAuraRing: THREE.Mesh | undefined;
  let bossAuraOuter: THREE.Group | undefined;
  let bossLeftWing: THREE.Group | undefined;
  let bossRightWing: THREE.Group | undefined;
  let bossCrownSigil: THREE.Mesh | undefined;
  let bossSealPillar: THREE.Mesh | undefined;
  const bossParticles: THREE.Mesh[] = [];
  const bossCapeStrips: THREE.Mesh[] = [];
  const bossRelicBlades: THREE.Group[] = [];
  let bossGauntRing: THREE.Mesh | undefined;
  let bossSealDecal: THREE.Mesh | undefined;
  let bossArmorMat: THREE.MeshStandardMaterial | undefined;
  const bossTextures: THREE.Texture[] = [];
  const bossOrbs: THREE.Object3D[] = [];

  if (isBoss && bossVariant) {
    const bossThemeHex =
      bossVariant === 'butcher'
        ? 0xff5a1f
        : bossVariant === 'venom_titan'
        ? 0xa3e635
        : bossVariant === 'iron_juggernaut'
        ? 0x38bdf8
        : bossVariant === 'dread_reaper'
        ? 0xe879f9
        : 0xffd066;
    const bossSecondaryHex =
      bossVariant === 'butcher'
        ? 0xb91c1c
        : bossVariant === 'venom_titan'
        ? 0x22c55e
        : bossVariant === 'iron_juggernaut'
        ? 0xbae6fd
        : bossVariant === 'dread_reaper'
        ? 0x7e22ce
        : 0xf97316;

    const bossGlowMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: bossThemeHex,
        transparent: true,
        opacity: 0.94,
      })
    );
    const bossSecondaryGlowMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: bossSecondaryHex,
        transparent: true,
        opacity: 0.86,
      })
    );
    const bossEnergyMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: bossThemeHex,
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const bossMembraneMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: bossVariant === 'apex_overlord' ? 0x6b1408 : 0x380d3d,
        emissive: new THREE.Color(bossSecondaryHex),
        emissiveIntensity: 0.42,
        roughness: 0.45,
        metalness: 0.12,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      })
    );
    const bossGlassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xd9f99d,
        roughness: 0.08,
        metalness: 0.1,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    const armorMaps = makeBossArmorPbrMaps(bossVariant);
    bossTextures.push(armorMaps.albedo, armorMaps.roughness, armorMaps.emissive, armorMaps.bump);
    const bossDarkArmorMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: armorMaps.albedo,
        roughnessMap: armorMaps.roughness,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: armorMaps.emissive,
        emissiveIntensity: 0.72,
        bumpMap: armorMaps.bump,
        bumpScale: 0.04,
        metalness: bossVariant === 'iron_juggernaut' ? 0.92 : 0.82,
        roughness: 0.72,
      })
    );
    bossArmorMat = bossDarkArmorMat;
    const bossTrimMat = trackMat(
      new THREE.MeshStandardMaterial({
        color:
          bossVariant === 'apex_overlord'
            ? 0xd4a02c
            : bossVariant === 'iron_juggernaut'
            ? 0x7aa4bd
            : bossVariant === 'dread_reaper'
            ? 0x8b5cf6
            : bossVariant === 'venom_titan'
            ? 0x65a30d
            : 0x9b6b43,
        metalness: 0.9,
        roughness: 0.2,
        emissive: new THREE.Color(bossVariant === 'apex_overlord' ? 0x553000 : 0x000000),
        emissiveIntensity: bossVariant === 'apex_overlord' ? 0.3 : 0,
      })
    );
    const bossLeatherMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: bossVariant === 'butcher' ? 0x3c1412 : 0x241914,
        roughness: 0.78,
        metalness: 0.08,
      })
    );

    // Helper: create articulated winged bat/demon bone wing with glowing tattered membrane
    const makeDemonWing = (side: -1 | 1, scaleX: number, scaleY: number) => {
      const wingGroup = new THREE.Group();
      wingGroup.position.set(side * 0.14, 0.24, -0.2);

      // Thick muscular wing arm spar
      const mainSparCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.38 * scaleX, 0.42 * scaleY, -0.14),
        new THREE.Vector3(side * 0.82 * scaleX, 0.52 * scaleY, -0.06),
        new THREE.Vector3(side * 1.12 * scaleX, 0.22 * scaleY, 0.1),
      ]);
      const mainSpar = new THREE.Mesh(
        track(new THREE.TubeGeometry(mainSparCurve, 16, 0.044, 7, false)),
        bossDarkArmorMat
      );
      wingGroup.add(mainSpar);

      // Thumb claw spike at elbow peak
      const claw = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.036, 0.22, 6)),
        bossVariant === 'apex_overlord' ? bossTrimMat : assets.bone
      );
      claw.position.set(side * 0.38 * scaleX, 0.52 * scaleY, -0.1);
      claw.rotation.z = side * -0.45;
      claw.rotation.x = 0.28;
      wingGroup.add(claw);

      // 4 skeletal finger ribs fanning downward + glowing translucent membranes between ribs
      const wrist = new THREE.Vector3(side * 0.72 * scaleX, 0.46 * scaleY, -0.08);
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
        const rib = new THREE.Mesh(
          track(new THREE.TubeGeometry(ribCurve, 10, 0.026 - idx * 0.003, 6, false)),
          idx === 0 ? bossDarkArmorMat : assets.bone
        );
        wingGroup.add(rib);
      });

      // Tattered translucent wing membrane spanning from shoulder through each rib tip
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
      const memGeo = track(new THREE.ShapeGeometry(memShape));
      const memMesh = new THREE.Mesh(memGeo, bossMembraneMat);
      memMesh.position.z = -0.06;
      wingGroup.add(memMesh);

      // Glowing vein highlight tracing along top wing edge
      const veinGeo = track(new THREE.TubeGeometry(mainSparCurve, 14, 0.015, 5, false));
      const vein = new THREE.Mesh(veinGeo, bossGlowMat);
      vein.position.z = 0.032;
      wingGroup.add(vein);

      return wingGroup;
    };

    // 1. Triple-Layer Ground Summon Seal & Threat Ring under feet
    const ringGeo = track(new THREE.RingGeometry(0.56, 0.74, 36));
    ringGeo.rotateX(-Math.PI / 2);
    bossAuraRing = new THREE.Mesh(ringGeo, bossEnergyMat);
    bossAuraRing.position.set(0, -0.945, 0);
    bossAuraRing.scale.set(1.12, 1, 0.64);
    root.add(bossAuraRing);

    bossAuraOuter = new THREE.Group();
    bossAuraOuter.position.set(0, -0.935, 0);
    bossAuraOuter.scale.set(1.12, 1, 0.64);
    const tickGeo = track(new THREE.BoxGeometry(0.055, 0.012, 0.16));
    const outerBandGeo = track(new THREE.RingGeometry(0.84, 0.9, 40));
    outerBandGeo.rotateX(-Math.PI / 2);
    bossAuraOuter.add(new THREE.Mesh(outerBandGeo, bossEnergyMat));
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const tick = new THREE.Mesh(tickGeo, k % 3 === 0 ? bossGlowMat : bossSecondaryGlowMat);
      tick.position.set(Math.cos(a) * 0.87, 0.004, Math.sin(a) * 0.87);
      tick.rotation.y = -a + Math.PI / 2;
      bossAuraOuter.add(tick);
    }
    root.add(bossAuraOuter);

    // 2. Armored Rib-Cage Reactor Chest Core (weak-point with counter-rotating gimbal!)
    const coreZ = isBloater ? 0.5 : torsoD * 0.56;
    const coreGeo = track(new THREE.OctahedronGeometry(0.118, 1));
    bossCore = new THREE.Mesh(coreGeo, bossGlowMat);
    bossCore.position.set(0, 0.08, coreZ);
    chestPivot.add(bossCore);

    const gimbalGeo = track(new THREE.TorusGeometry(0.145, 0.016, 8, 24));
    bossCoreGimbal = new THREE.Mesh(gimbalGeo, bossSecondaryGlowMat);
    bossCoreGimbal.position.set(0, 0.08, coreZ);
    chestPivot.add(bossCoreGimbal);

    const coreRimGeo = track(new THREE.TorusGeometry(0.168, 0.028, 8, 22));
    const coreRim = new THREE.Mesh(coreRimGeo, bossDarkArmorMat);
    coreRim.position.set(0, 0.08, coreZ - 0.012);
    chestPivot.add(coreRim);

    // 4 diagonal steel rib-clamps framing the reactor
    const clampGeo = track(new THREE.BoxGeometry(0.036, 0.09, 0.048));
    for (let c = 0; c < 4; c++) {
      const ang = (c / 4) * Math.PI * 2 + Math.PI / 4;
      const clamp = new THREE.Mesh(clampGeo, bossTrimMat);
      clamp.position.set(
        Math.cos(ang) * 0.168,
        0.08 + Math.sin(ang) * 0.168,
        coreZ + 0.008
      );
      clamp.rotation.z = ang;
      chestPivot.add(clamp);
    }

    // Glowing dorsal energy conduits connecting back reactor/shoulders into chest
    for (const side of [-1, 1] as const) {
      const pipeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.24, 0.34, -0.18),
        new THREE.Vector3(side * (torsoW * 0.56), 0.26, 0.04),
        new THREE.Vector3(side * 0.19, 0.1, coreZ - 0.02),
      ]);
      const pipe = new THREE.Mesh(
        track(new THREE.TubeGeometry(pipeCurve, 12, 0.022, 6, false)),
        bossVariant === 'venom_titan' ? bossGlowMat : bossDarkArmorMat
      );
      chestPivot.add(pipe);
    }

    // 3. Armored War Belt & 5 Dangling Battle Skirt Tassets / Faulds
    const tassetY = isBloater ? -0.32 : -0.24;
    const tassetZ = isBloater ? 0.36 : torsoD * 0.44;
    const tassetSpecs = [
      { x: 0, z: tassetZ + 0.03, ry: 0, w: 0.19, h: 0.28 },
      { x: -0.2, z: tassetZ - 0.02, ry: -0.36, w: 0.15, h: 0.25 },
      { x: 0.2, z: tassetZ - 0.02, ry: 0.36, w: 0.15, h: 0.25 },
      { x: -0.34, z: 0.02, ry: -1.15, w: 0.16, h: 0.26 },
      { x: 0.34, z: 0.02, ry: 1.15, w: 0.16, h: 0.26 },
    ];
    for (const t of tassetSpecs) {
      const plateMat = bossVariant === 'butcher' ? bossLeatherMat : bossDarkArmorMat;
      const plate = new THREE.Mesh(track(new THREE.BoxGeometry(t.w, t.h, 0.038)), plateMat);
      plate.position.set(t.x, tassetY, t.z);
      plate.rotation.y = t.ry;
      plate.rotation.x = -0.14;
      bodyPivot.add(plate);

      const trim = new THREE.Mesh(
        track(new THREE.BoxGeometry(t.w + 0.012, 0.026, 0.044)),
        bossVariant === 'butcher' ? assets.bloodWet : bossTrimMat
      );
      trim.position.set(t.x, tassetY - t.h * 0.45, t.z + 0.01);
      trim.rotation.y = t.ry;
      trim.rotation.x = -0.14;
      bodyPivot.add(trim);
    }

    // 4. Heavy Spiked Shin Greaves & Knee Guards on BOTH Legs
    for (const legPivot of [leftLegPivot, rightLegPivot]) {
      const greave = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.112, 0.095, 0.34, 10, 1, false, -Math.PI * 0.65, Math.PI * 1.3)),
        bossDarkArmorMat
      );
      greave.position.set(0, -0.5, 0.024);
      legPivot.add(greave);

      const kneePlate = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.088, 0)), bossTrimMat);
      kneePlate.scale.set(1.05, 0.9, 0.68);
      kneePlate.position.set(0, -0.34, 0.095);
      legPivot.add(kneePlate);

      const kneeSpike = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.028, 0.14, 5)),
        bossVariant === 'venom_titan' ? bossGlowMat : bossTrimMat
      );
      kneeSpike.rotation.x = Math.PI * 0.44;
      kneeSpike.position.set(0, -0.33, 0.165);
      legPivot.add(kneeSpike);
    }

    // 5. Dorsal Spine Ridge Spikes rising behind shoulders
    for (let s = 0; s < 4; s++) {
      const spine = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.04 - s * 0.004, 0.22 - s * 0.022, 5)),
        s % 2 === 0 ? bossDarkArmorMat : bossVariant === 'apex_overlord' ? bossGlowMat : bossTrimMat
      );
      spine.position.set(0, 0.34 - s * 0.14, -torsoD * 0.56 - 0.05);
      spine.rotation.x = -0.82 - s * 0.06;
      chestPivot.add(spine);
    }

    // 6. Faceted Orbiting Boss Threat Shards with Mini Halo Rings
    const orbCount = bossVariant === 'apex_overlord' ? 6 : 4;
    for (let o = 0; o < orbCount; o++) {
      const shardGroup = new THREE.Group();
      const shard = new THREE.Mesh(
        track(new THREE.OctahedronGeometry(0.052, 0)),
        o % 2 === 0 ? bossGlowMat : bossSecondaryGlowMat
      );
      shard.scale.set(0.75, 1.35, 0.75);
      shardGroup.add(shard);
      const miniRing = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.072, 0.01, 5, 12)),
        bossTrimMat
      );
      miniRing.rotation.x = Math.PI / 2.2;
      shardGroup.add(miniRing);
      const ang = (o * Math.PI * 2) / orbCount;
      shardGroup.position.set(Math.cos(ang) * 0.72, 0.16, Math.sin(ang) * 0.44);
      chestPivot.add(shardGroup);
      bossOrbs.push(shardGroup);
    }

    // 7. Twin Giant Curved Boss Horns with Steel/Gold Root Collars
    const hornLen =
      bossVariant === 'apex_overlord'
        ? 0.46
        : bossVariant === 'dread_reaper'
        ? 0.4
        : 0.31;
    for (const side of [-1, 1] as const) {
      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.13, 0.16, 0.02),
        new THREE.Vector3(side * 0.28, 0.28, -0.04),
        new THREE.Vector3(side * (0.25 + hornLen * 0.24), 0.29 + hornLen, 0.08),
      ]);
      const hornGeo = track(
        new THREE.TubeGeometry(
          hornCurve,
          14,
          bossVariant === 'apex_overlord' ? 0.044 : 0.034,
          8,
          false
        )
      );
      const horn = new THREE.Mesh(
        hornGeo,
        bossVariant === 'iron_juggernaut' || bossVariant === 'apex_overlord'
          ? bossDarkArmorMat
          : assets.bone
      );
      headGroup.add(horn);

      const collar = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.046, 0.012, 6, 12)),
        bossTrimMat
      );
      collar.position.set(side * 0.18, 0.2, 0);
      collar.rotation.y = Math.PI / 2;
      collar.rotation.x = side * 0.55;
      headGroup.add(collar);
    }

    // 7b. SHARED AAA BOSS DETAIL PACK: Summon Beam Pillar, Rising Energy Particles,
    //     Armored Sabaton Boots, Draped Chest Chain & Piercing Eye-Flame Flares!
    const pillarGeo = track(new THREE.CylinderGeometry(0.68, 0.86, 2.35, 24, 1, true));
    const pillarMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: bossThemeHex,
        transparent: true,
        opacity: 0.12,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    bossSealPillar = new THREE.Mesh(pillarGeo, pillarMat);
    bossSealPillar.position.set(0, 0.2, 0);
    bossSealPillar.scale.set(1.06, 1, 0.62);
    root.add(bossSealPillar);

    for (let p = 0; p < 10; p++) {
      const part = new THREE.Mesh(
        track(new THREE.OctahedronGeometry(0.03 + (p % 3) * 0.012, 0)),
        p % 2 === 0 ? bossGlowMat : bossSecondaryGlowMat
      );
      const ang = (p / 10) * Math.PI * 2;
      part.position.set(Math.cos(ang) * 0.68, -0.8 + (p / 10) * 1.9, Math.sin(ang) * 0.42);
      root.add(part);
      bossParticles.push(part);
    }

    // Heavy armored boss sabaton toe-caps, glowing ankle vents & heel spurs
    for (const legPivot of [leftLegPivot, rightLegPivot]) {
      const toeCap = new THREE.Mesh(track(new THREE.BoxGeometry(0.2, 0.078, 0.16)), bossDarkArmorMat);
      toeCap.position.set(0, -0.685, 0.13);
      legPivot.add(toeCap);
      const ankleGlow = new THREE.Mesh(track(new THREE.TorusGeometry(0.088, 0.014, 6, 14)), bossGlowMat);
      ankleGlow.rotation.x = Math.PI / 2;
      ankleGlow.position.set(0, -0.625, 0.02);
      legPivot.add(ankleGlow);
      const heelSpur = new THREE.Mesh(track(new THREE.ConeGeometry(0.026, 0.12, 5)), bossTrimMat);
      heelSpur.rotation.x = -Math.PI * 0.55;
      heelSpur.position.set(0, -0.67, -0.1);
      legPivot.add(heelSpur);
    }

    // Draped iron chain slung diagonally across the boss's upper chest
    for (let cl = 0; cl < 7; cl++) {
      const frac = cl / 6;
      const link = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.042, 0.012, 5, 10)),
        bossVariant === 'apex_overlord' ? bossTrimMat : assets.armorSteel
      );
      link.position.set(
        -shoulderW * 0.85 + frac * shoulderW * 1.7,
        0.34 - Math.sin(frac * Math.PI) * 0.24,
        torsoD * 0.55 + 0.03
      );
      link.rotation.y = cl % 2 === 0 ? 0.35 : Math.PI * 0.5 + 0.35;
      chestPivot.add(link);
    }

    // Piercing demonic glowing eye-flame flares radiating beside skull eye sockets
    for (const side of [-1, 1] as const) {
      const flare = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.026, 0.22, 5)),
        bossGlowMat
      );
      flare.position.set(side * 0.115, 0.068, 0.235);
      flare.rotation.z = side * -1.32;
      flare.rotation.x = -0.25;
      headGroup.add(flare);
    }

    // 7c. Etched Glowing Occult Summon Seal Ground Decal rotating beneath feet
    const sealTex = makeBossSealTexture(bossThemeHex);
    bossTextures.push(sealTex);
    const sealDecalGeo = track(new THREE.PlaneGeometry(1.92, 1.92));
    sealDecalGeo.rotateX(-Math.PI / 2);
    const sealDecalMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: sealTex,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    bossSealDecal = new THREE.Mesh(sealDecalGeo, sealDecalMat);
    bossSealDecal.position.set(0, -0.94, 0);
    bossSealDecal.scale.set(1.12, 1, 0.64);
    root.add(bossSealDecal);

    // 7d. Protruding Curved Lower-Jaw Boss Tusks / Fangs
    for (const side of [-1, 1] as const) {
      const tusk = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.024, 0.145, 6)),
        bossVariant === 'iron_juggernaut' ? bossTrimMat : assets.bone
      );
      tusk.position.set(side * 0.095, -0.045, 0.225);
      tusk.rotation.z = side * -0.22;
      tusk.rotation.x = 0.24;
      jawGroup.add(tusk);
    }

    // 7e. Exposed Curved Rib-Cage Bone Arches framing the Chest Reactor Core!
    const coreZRef = isBloater ? 0.5 : torsoD * 0.56;
    for (const side of [-1, 1] as const) {
      for (let r = 0; r < 3; r++) {
        const ry = 0.16 - r * 0.095;
        const ribCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.29, ry + 0.02, coreZRef - 0.12),
          new THREE.Vector3(side * 0.24, ry, coreZRef + 0.01),
          new THREE.Vector3(side * 0.13, ry - 0.015, coreZRef + 0.015),
        ]);
        chestPivot.add(
          new THREE.Mesh(
            track(new THREE.TubeGeometry(ribCurve, 8, 0.02, 6, false)),
            bossVariant === 'iron_juggernaut' ? bossTrimMat : assets.bone
          )
        );
      }
    }

    // 7f. Heavy Spiked Armored Forearm Bracers & Knuckle Spikes on BOTH Arms
    for (const armObj of [leftArm, rightArm]) {
      const bracer = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.118, 0.105, 0.28, 10)),
        bossDarkArmorMat
      );
      bracer.position.set(0, -0.22, 0.02);
      armObj.forearmPivot.add(bracer);
      const bBand = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.116, 0.016, 6, 14)),
        bossTrimMat
      );
      bBand.rotation.x = Math.PI / 2;
      bBand.position.set(0, -0.34, 0.02);
      armObj.forearmPivot.add(bBand);
      for (const kx of [-0.055, 0, 0.055]) {
        const knSpike = new THREE.Mesh(
          track(new THREE.ConeGeometry(0.018, 0.088, 5)),
          bossVariant === 'venom_titan' ? bossGlowMat : bossTrimMat
        );
        knSpike.rotation.x = Math.PI / 2;
        knSpike.position.set(kx, -0.38, 0.115);
        armObj.forearmPivot.add(knSpike);
      }
    }

    // 8. BOSS-SPECIFIC AAA WEAPONS, ARMOR, WINGS, HELMS & HALOS
    if (bossVariant === 'butcher') {
      // Sculpted beveled ExtrudeGeometry Giant Bloody Butcher Cleaver on right forearm!
      const cleaverShape = new THREE.Shape();
      cleaverShape.moveTo(-0.04, 0);
      cleaverShape.lineTo(0.06, 0);
      cleaverShape.lineTo(0.06, -0.58);
      cleaverShape.quadraticCurveTo(0.29, -0.52, 0.28, -0.08);
      cleaverShape.lineTo(0.22, -0.03);
      cleaverShape.lineTo(-0.02, -0.03);
      cleaverShape.closePath();
      const hole = new THREE.Path();
      hole.absarc(0.2, -0.49, 0.032, 0, Math.PI * 2, true);
      cleaverShape.holes.push(hole);

      const cleaverGroup = new THREE.Group();
      cleaverGroup.position.set(0.02, -0.26, 0.14);
      cleaverGroup.rotation.set(0.55, Math.PI / 2, 0);

      const bladeGeo = track(
        new THREE.ExtrudeGeometry(cleaverShape, {
          depth: 0.026,
          bevelEnabled: true,
          bevelThickness: 0.008,
          bevelSize: 0.006,
          bevelSegments: 2,
        })
      );
      cleaverGroup.add(new THREE.Mesh(bladeGeo, assets.armorSteel));

      // Wet crimson gore blade edge + dangling blood drips
      const edgeGeo = track(new THREE.BoxGeometry(0.055, 0.44, 0.046));
      const edge = new THREE.Mesh(edgeGeo, assets.bloodWet);
      edge.position.set(0.265, -0.29, 0.013);
      cleaverGroup.add(edge);
      for (let d = 0; d < 4; d++) {
        const drip = new THREE.Mesh(
          track(new THREE.ConeGeometry(0.014, 0.07 + d * 0.02, 5)),
          assets.bloodWet
        );
        drip.position.set(0.275, -0.14 - d * 0.11, 0.013);
        drip.rotation.z = Math.PI;
        cleaverGroup.add(drip);
      }

      // Leather-wrapped grip, brass rivets & iron crossguard
      const hilt = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.034, 0.038, 0.24, 10)),
        bossLeatherMat
      );
      hilt.position.set(0.01, 0.1, 0.013);
      cleaverGroup.add(hilt);
      const guard = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.16, 0.036, 0.068)),
        bossTrimMat
      );
      guard.position.set(0.02, -0.01, 0.013);
      cleaverGroup.add(guard);
      rightArm.forearmPivot.add(cleaverGroup);

      // Barbed Slaughter Hook-Claw on left forearm!
      const hookCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.22, 0.08),
        new THREE.Vector3(0, -0.44, 0.2),
        new THREE.Vector3(0, -0.58, 0.08),
        new THREE.Vector3(0, -0.48, -0.02),
      ]);
      const leftHook = new THREE.Mesh(
        track(new THREE.TubeGeometry(hookCurve, 14, 0.028, 7, false)),
        assets.rustPatch
      );
      leftArm.forearmPivot.add(leftHook);

      // Stitched heavy bloody butcher apron + diagonal chain links
      const apron = new THREE.Mesh(
        track(new THREE.BoxGeometry(torsoW * 0.72, 0.62, 0.04)),
        bossLeatherMat
      );
      apron.position.set(0, -0.12, torsoD * 0.5);
      chestPivot.add(apron);
      const apronStain = new THREE.Mesh(
        track(new THREE.BoxGeometry(torsoW * 0.54, 0.36, 0.046)),
        assets.bloodWet
      );
      apronStain.position.set(0.03, -0.18, torsoD * 0.502);
      chestPivot.add(apronStain);

      for (const side of [-1, 1] as const) {
        const hookGeo = track(new THREE.TorusGeometry(0.12, 0.022, 6, 12, Math.PI * 1.4));
        const hook = new THREE.Mesh(hookGeo, assets.rustPatch);
        hook.position.set(side * (shoulderW + 0.05), 0.42, 0.06);
        hook.rotation.z = side * 0.5;
        chestPivot.add(hook);
      }

      // Bolted iron jaw-muzzle staples across mouth
      const muzzle = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.042, 0.05)), bossDarkArmorMat);
      muzzle.position.set(0, -0.085, 0.245);
      jawGroup.add(muzzle);
      for (const bx of [-0.08, 0, 0.08]) {
        const bolt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.015, 0.015, 0.03, 6)), assets.rustPatch);
        bolt.rotation.x = Math.PI / 2;
        bolt.position.set(bx, -0.085, 0.27);
        jawGroup.add(bolt);
      }

      // Glowing ember furnace-slit chest scars + dangling waist meat-hook
      for (const side of [-1, 1] as const) {
        const scar = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.028, 0.032)), bossGlowMat);
        scar.position.set(side * 0.18, 0.22, torsoD * 0.52 + 0.02);
        scar.rotation.z = side * -0.4;
        chestPivot.add(scar);
      }
      const beltHook = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.082, 0.018, 6, 12, Math.PI * 1.45)),
        assets.rustPatch
      );
      beltHook.position.set(0.28, -0.28, torsoD * 0.48);
      beltHook.rotation.z = 2.4;
      bodyPivot.add(beltHook);
    } else if (bossVariant === 'venom_titan') {
      // Twin clear glass-encased pressurized biohazard tanks with bubbling cores & cages!
      for (const side of [-1, 1] as const) {
        const tankGroup = new THREE.Group();
        tankGroup.position.set(side * 0.46, 0.26, -0.18);
        tankGroup.rotation.z = side * -0.18;

        // Inner glowing acid column
        const coreCol = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 14)),
          bossGlowMat
        );
        tankGroup.add(coreCol);
        // Clear outer glass cylinder
        const glassShell = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.125, 0.125, 0.54, 16)),
          bossGlassMat
        );
        tankGroup.add(glassShell);
        // Steel caps & 3 protective cage bands
        for (const cy of [-0.27, 0.27]) {
          const cap = new THREE.Mesh(
            track(new THREE.CylinderGeometry(0.142, 0.142, 0.068, 12)),
            bossDarkArmorMat
          );
          cap.position.y = cy;
          tankGroup.add(cap);
        }
        for (const by of [-0.14, 0, 0.14]) {
          const band = new THREE.Mesh(
            track(new THREE.TorusGeometry(0.132, 0.016, 6, 16)),
            bossTrimMat
          );
          band.rotation.x = Math.PI / 2;
          band.position.y = by;
          tankGroup.add(band);
        }
        // Pressure dial gauge on top-front
        const gauge = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.048, 0.048, 0.032, 12)),
          assets.hazardMat
        );
        gauge.rotation.x = Math.PI / 2;
        gauge.position.set(0, 0.16, 0.14);
        tankGroup.add(gauge);

        // Glowing toxic tube curving from tank directly into shoulders/forearms
        const hoseCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.44, 0.06, -0.14),
          new THREE.Vector3(side * 0.6, 0.14, 0.12),
          new THREE.Vector3(side * (shoulderW + 0.08), -0.02, 0.18),
        ]);
        chestPivot.add(
          new THREE.Mesh(track(new THREE.TubeGeometry(hoseCurve, 12, 0.024, 7, false)), assets.bileGlow)
        );
        chestPivot.add(tankGroup);
      }

      // Mutated gas-mask respirator with twin filter canisters & glowing lime eye-goggles
      const mask = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.095, 0.08, 0.12, 10)),
        bossDarkArmorMat
      );
      mask.rotation.x = Math.PI / 2;
      mask.position.set(0, -0.055, 0.25);
      headGroup.add(mask);
      for (const side of [-1, 1] as const) {
        const filter = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.052, 0.052, 0.09, 10)),
          bossTrimMat
        );
        filter.rotation.z = side * 0.55;
        filter.rotation.x = Math.PI / 2;
        filter.position.set(side * 0.11, -0.075, 0.24);
        headGroup.add(filter);

        const goggleRim = new THREE.Mesh(
          track(new THREE.TorusGeometry(0.062, 0.015, 6, 14)),
          bossDarkArmorMat
        );
        goggleRim.position.set(side * 0.09, 0.065, 0.242);
        headGroup.add(goggleRim);
        const goggleLens = new THREE.Mesh(
          track(new THREE.CircleGeometry(0.056, 12)),
          bossGlowMat
        );
        goggleLens.position.set(side * 0.09, 0.065, 0.248);
        headGroup.add(goggleLens);
      }

      // Crown of erupting pulsing toxic boils across head & shoulders
      for (let b = -2; b <= 2; b++) {
        const crownBoil = new THREE.Mesh(
          track(new THREE.SphereGeometry(0.064, 10, 8)),
          assets.bileGlow
        );
        crownBoil.position.set(b * 0.088, 0.24 - Math.abs(b) * 0.025, 0.02);
        headGroup.add(crownBoil);
        pustules.push(crownBoil);
      }
      for (const side of [-1, 1] as const) {
        const drop = new THREE.Mesh(
          track(new THREE.ConeGeometry(0.032, 0.16, 6)),
          assets.bileGlow
        );
        drop.position.set(side * 0.06, -0.18, 0.22);
        drop.rotation.z = Math.PI;
        jawGroup.add(drop);
      }

      // Central dorsal pressurized bio-reactor drum + twin shoulder acid nozzles
      const centralDrum = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.16, 0.16, 0.42, 16)),
        bossDarkArmorMat
      );
      centralDrum.position.set(0, 0.22, -0.32);
      chestPivot.add(centralDrum);
      const drumCore = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.166, 0.166, 0.16, 16)),
        bossGlowMat
      );
      drumCore.position.set(0, 0.22, -0.32);
      chestPivot.add(drumCore);
      for (const side of [-1, 1] as const) {
        const nozzle = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.056, 0.18, 10)), bossTrimMat);
        nozzle.rotation.x = Math.PI * 0.35;
        nozzle.position.set(side * 0.32, 0.46, 0.08);
        chestPivot.add(nozzle);
        const dropAcid = new THREE.Mesh(track(new THREE.ConeGeometry(0.038, 0.2, 6)), assets.bileGlow);
        dropAcid.rotation.z = Math.PI;
        dropAcid.position.set(side * 0.24, -0.34, 0.34);
        chestPivot.add(dropAcid);
      }
    } else if (bossVariant === 'iron_juggernaut') {
      // Heavy bolted fortress siege cuirass plate + reactive armor blocks
      const cuirass = new THREE.Mesh(
        track(new THREE.BoxGeometry(torsoW * 0.94, 0.44, 0.09)),
        bossDarkArmorMat
      );
      cuirass.position.set(0, 0.14, torsoD * 0.5);
      chestPivot.add(cuirass);
      for (const side of [-1, 1] as const) {
        // Massive curved shoulder pauldrons with twin brass-bolted spikes
        const pauldron = new THREE.Mesh(
          track(new THREE.SphereGeometry(0.24, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.65)),
          bossDarkArmorMat
        );
        pauldron.position.set(side * (shoulderW + 0.07), 0.28, 0.02);
        pauldron.rotation.z = side * -0.45;
        chestPivot.add(pauldron);

        const pauldronRim = new THREE.Mesh(
          track(new THREE.TorusGeometry(0.22, 0.024, 6, 16)),
          bossTrimMat
        );
        pauldronRim.position.set(side * (shoulderW + 0.07), 0.26, 0.05);
        pauldronRim.rotation.y = side * 0.7;
        chestPivot.add(pauldronRim);

        for (let sp = 0; sp < 2; sp++) {
          const spike = new THREE.Mesh(track(new THREE.ConeGeometry(0.036, 0.22, 6)), bossTrimMat);
          spike.position.set(side * (shoulderW + 0.15), 0.44 - sp * 0.08, 0.04 + sp * 0.1);
          spike.rotation.z = side * -0.58;
          chestPivot.add(spike);
        }

        // Twin back turbine exhaust smokestacks with glowing cyan plasma vents
        const stack = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.068, 0.08, 0.54, 12)),
          bossDarkArmorMat
        );
        stack.position.set(side * 0.28, 0.48, -0.24);
        chestPivot.add(stack);
        const ventRing = new THREE.Mesh(
          track(new THREE.TorusGeometry(0.072, 0.016, 6, 14)),
          bossGlowMat
        );
        ventRing.rotation.x = Math.PI / 2;
        ventRing.position.set(side * 0.28, 0.72, -0.24);
        chestPivot.add(ventRing);
        const ventGlow = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.056, 0.04, 0.08, 10)),
          bossSecondaryGlowMat
        );
        ventGlow.position.set(side * 0.28, 0.76, -0.24);
        chestPivot.add(ventGlow);
      }

      // Colossal Spiked Hydraulic Riot-Shield / Battering Ram on LEFT forearm!
      const shieldGroup = new THREE.Group();
      shieldGroup.position.set(-0.08, -0.26, 0.18);
      const shieldPlate = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.46, 0.72, 0.08)),
        bossDarkArmorMat
      );
      shieldGroup.add(shieldPlate);
      const shieldTrim = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.5, 0.76, 0.045)),
        bossTrimMat
      );
      shieldTrim.position.z = -0.025;
      shieldGroup.add(shieldTrim);
      const shieldSlit = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.28, 0.065, 0.095)),
        bossGlowMat
      );
      shieldSlit.position.y = 0.16;
      shieldGroup.add(shieldSlit);
      for (const sx of [-0.14, 0, 0.14]) {
        const ramSpike = new THREE.Mesh(track(new THREE.ConeGeometry(0.036, 0.16, 5)), bossTrimMat);
        ramSpike.rotation.x = Math.PI / 2;
        ramSpike.position.set(sx, -0.14, 0.1);
        shieldGroup.add(ramSpike);
      }
      leftArm.forearmPivot.add(shieldGroup);

      // Heavy Plasma-Piston Power Gauntlet on RIGHT forearm!
      const gaunt = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.24, 0.34, 0.24)),
        bossDarkArmorMat
      );
      gaunt.position.set(0, -0.32, 0.02);
      rightArm.forearmPivot.add(gaunt);
      for (const px of [-0.09, 0.09]) {
        const piston = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.022, 0.022, 0.3, 8)),
          assets.armorSteel
        );
        piston.position.set(px, -0.22, 0.13);
        rightArm.forearmPivot.add(piston);
      }
      const emitterBar = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.22, 0.075, 0.06)),
        bossGlowMat
      );
      emitterBar.position.set(0, -0.45, 0.12);
      rightArm.forearmPivot.add(emitterBar);

      // Armored steel war-helm with twin glowing cyan visor slits & heavy jaw-plate
      const helm = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.245, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62)),
        bossDarkArmorMat
      );
      helm.position.set(0, 0.04, 0.01);
      headGroup.add(helm);
      const visorBar = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.32, 0.05, 0.05)),
        bossGlowMat
      );
      visorBar.position.set(0, 0.068, 0.238);
      headGroup.add(visorBar);
      const jawGuard = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.28, 0.11, 0.16)),
        bossTrimMat
      );
      jawGuard.position.set(0, -0.09, 0.17);
      jawGroup.add(jawGuard);

      // Back-left 3-barrel Rotary Cannon / Missile Pod with glowing cyan muzzles!
      const podGroup = new THREE.Group();
      podGroup.position.set(-0.46, 0.56, -0.1);
      const podBox = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.22, 0.32)), bossDarkArmorMat);
      podGroup.add(podBox);
      for (const [bx, by] of [[-0.06, 0.04], [0.06, 0.04], [0, -0.05]]) {
        const barrel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.034, 0.034, 0.2, 10)), bossTrimMat);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(bx, by, 0.22);
        podGroup.add(barrel);
        const muzzle = new THREE.Mesh(track(new THREE.CircleGeometry(0.026, 8)), bossGlowMat);
        muzzle.position.set(bx, by, 0.325);
        podGroup.add(muzzle);
      }
      chestPivot.add(podGroup);

      // Spinning plasma arc ring orbiting the right power gauntlet!
      bossGauntRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.18, 0.018, 6, 20)), bossGlowMat);
      bossGauntRing.rotation.x = Math.PI / 2;
      bossGauntRing.position.set(0, -0.45, 0.06);
      rightArm.forearmPivot.add(bossGauntRing);
    } else if (bossVariant === 'dread_reaper') {
      // HUGE articulated flapping bat/demon bone wings with glowing violet membranes!
      bossLeftWing = makeDemonWing(-1, 1.05, 1.06);
      bossRightWing = makeDemonWing(1, 1.05, 1.06);
      chestPivot.add(bossLeftWing);
      chestPivot.add(bossRightWing);

      // Colossal Curved Glowing Spectral War-Scythe on RIGHT forearm!
      const scytheGroup = new THREE.Group();
      scytheGroup.position.set(0.06, -0.22, 0.1);
      scytheGroup.rotation.set(0.38, 0, -0.18);

      const shaftCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.56, 0),
        new THREE.Vector3(0.04, 0, 0.04),
        new THREE.Vector3(-0.04, -0.82, 0.08),
      ]);
      scytheGroup.add(
        new THREE.Mesh(track(new THREE.TubeGeometry(shaftCurve, 14, 0.028, 7, false)), bossDarkArmorMat)
      );

      // Crescent ExtrudeGeometry spectral scythe blade
      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(0, 0);
      bladeShape.quadraticCurveTo(0.28, 0.16, 0.62, -0.06);
      bladeShape.quadraticCurveTo(0.76, -0.18, 0.72, -0.34);
      bladeShape.quadraticCurveTo(0.54, -0.12, 0.24, -0.04);
      bladeShape.quadraticCurveTo(0.08, -0.06, 0, -0.12);
      bladeShape.closePath();
      const sBladeGeo = track(
        new THREE.ExtrudeGeometry(bladeShape, {
          depth: 0.022,
          bevelEnabled: true,
          bevelThickness: 0.008,
          bevelSize: 0.006,
          bevelSegments: 2,
        })
      );
      const sBlade = new THREE.Mesh(sBladeGeo, bossGlowMat);
      sBlade.position.set(0, -0.78, 0.07);
      sBlade.rotation.y = Math.PI * 0.42;
      scytheGroup.add(sBlade);

      const soulGem = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.068, 0)), bossSecondaryGlowMat);
      soulGem.position.set(-0.04, -0.8, 0.08);
      scytheGroup.add(soulGem);
      rightArm.forearmPivot.add(scytheGroup);

      // Crown of 5 tall spectral bone/magenta thorns
      for (let c = -2; c <= 2; c++) {
        const thorn = new THREE.Mesh(
          track(new THREE.ConeGeometry(0.038, 0.34 - Math.abs(c) * 0.04, 5)),
          c === 0 ? bossGlowMat : assets.bone
        );
        thorn.position.set(c * 0.08, 0.32 - Math.abs(c) * 0.03, 0.04);
        thorn.rotation.z = c * -0.16;
        headGroup.add(thorn);
      }
      // Hanging glowing soul-lantern at waist
      const lantern = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.078, 0)), bossGlowMat);
      lantern.position.set(-0.28, -0.26, 0.16);
      bodyPivot.add(lantern);

      // 4 billowing tattered spectral shadow-cape strips trailing behind waist!
      for (let cs = 0; cs < 4; cs++) {
        const strip = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.14, 0.62 + (cs % 2) * 0.16, 0.022)),
          bossMembraneMat
        );
        strip.position.set(-0.22 + cs * 0.145, -0.44, -torsoD * 0.56 - 0.06);
        strip.rotation.x = 0.22;
        bodyPivot.add(strip);
        bossCapeStrips.push(strip);
      }
      // Floating mini glowing skull-familiar hovering beside left shoulder!
      const skullOrb = new THREE.Mesh(track(new THREE.SphereGeometry(0.088, 12, 10)), assets.bone);
      skullOrb.position.set(-0.56, 0.54, 0.18);
      chestPivot.add(skullOrb);
      const skullEye = new THREE.Mesh(track(new THREE.SphereGeometry(0.026, 8, 6)), bossGlowMat);
      skullEye.position.set(-0.56, 0.55, 0.265);
      chestPivot.add(skullEye);
    } else if (bossVariant === 'apex_overlord') {
      // TRIPLE counter-rotating blazing solar-gold war halos behind the Doomsday King!
      const haloGeo = track(new THREE.TorusGeometry(0.62, 0.04, 8, 36));
      bossHalo = new THREE.Mesh(haloGeo, bossGlowMat);
      bossHalo.position.set(0, 0.56, -0.24);
      chestPivot.add(bossHalo);

      const innerHaloGeo = track(new THREE.TorusGeometry(0.42, 0.026, 8, 28));
      bossHaloInner = new THREE.Mesh(innerHaloGeo, bossSecondaryGlowMat);
      bossHaloInner.position.set(0, 0.56, -0.2);
      chestPivot.add(bossHaloInner);

      bossHaloOuter = new THREE.Group();
      bossHaloOuter.position.set(0, 0.56, -0.28);
      const sunRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.78, 0.018, 6, 36)), bossTrimMat);
      bossHaloOuter.add(sunRing);
      for (let r = 0; r < 12; r++) {
        const a = (r / 12) * Math.PI * 2;
        const ray = new THREE.Mesh(
          track(new THREE.ConeGeometry(0.038, r % 2 === 0 ? 0.24 : 0.14, 4)),
          r % 2 === 0 ? bossGlowMat : bossTrimMat
        );
        ray.position.set(Math.cos(a) * 0.88, Math.sin(a) * 0.88, 0);
        ray.rotation.z = a - Math.PI / 2;
        bossHaloOuter.add(ray);
      }
      chestPivot.add(bossHaloOuter);

      // Twin colossal flaming demon wings!
      bossLeftWing = makeDemonWing(-1, 1.12, 1.14);
      bossRightWing = makeDemonWing(1, 1.12, 1.14);
      chestPivot.add(bossLeftWing);
      chestPivot.add(bossRightWing);

      // Obsidian & molten-gold 5-spike Royal War Crown + floating diamond sigil
      const crownBand = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.215, 0.034, 8, 20)),
        bossTrimMat
      );
      crownBand.rotation.x = Math.PI / 2;
      crownBand.position.set(0, 0.2, 0.02);
      headGroup.add(crownBand);
      for (let c = -2; c <= 2; c++) {
        const spike = new THREE.Mesh(
          track(new THREE.ConeGeometry(0.044, 0.3 - Math.abs(c) * 0.045, 5)),
          c === 0 ? bossGlowMat : bossDarkArmorMat
        );
        spike.position.set(c * 0.1, 0.34 - Math.abs(c) * 0.035, 0.12 - Math.abs(c) * 0.03);
        spike.rotation.z = c * -0.22;
        headGroup.add(spike);
      }
      bossCrownSigil = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.072, 0)), bossGlowMat);
      bossCrownSigil.position.set(0, 0.54, 0.12);
      headGroup.add(bossCrownSigil);

      // Dorsal molten obsidian spires
      for (let s = -2; s <= 2; s++) {
        const spireGeo = track(new THREE.ConeGeometry(0.06, 0.44 - Math.abs(s) * 0.055, 5));
        const spire = new THREE.Mesh(spireGeo, s === 0 ? bossGlowMat : bossDarkArmorMat);
        spire.position.set(s * 0.19, 0.48, -0.25);
        spire.rotation.z = s * -0.2;
        chestPivot.add(spire);
      }

      // Giant layered molten-cracked obsidian shoulder pauldrons with gold rim glow
      for (const side of [-1, 1] as const) {
        const pauldron = new THREE.Mesh(
          track(new THREE.SphereGeometry(0.27, 16, 12)),
          bossDarkArmorMat
        );
        pauldron.position.set(side * (shoulderW + 0.1), 0.3, 0);
        chestPivot.add(pauldron);
        const rimGlow = new THREE.Mesh(
          track(new THREE.TorusGeometry(0.245, 0.028, 8, 20)),
          bossGlowMat
        );
        rimGlow.position.set(side * (shoulderW + 0.1), 0.3, 0.048);
        rimGlow.rotation.y = side * 0.62;
        chestPivot.add(rimGlow);
        const goldCap = new THREE.Mesh(
          track(new THREE.ConeGeometry(0.065, 0.28, 5)),
          bossTrimMat
        );
        goldCap.position.set(side * (shoulderW + 0.18), 0.52, 0.02);
        goldCap.rotation.z = side * -0.5;
        chestPivot.add(goldCap);
      }

      // Colossal Golden-Edged Greatsword of Doom on RIGHT forearm!
      const swordGroup = new THREE.Group();
      swordGroup.position.set(0.02, -0.22, 0.12);
      swordGroup.rotation.set(0.46, Math.PI * 0.5, 0);

      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(-0.07, 0);
      bladeShape.lineTo(0.07, 0);
      bladeShape.lineTo(0.095, -0.78);
      bladeShape.lineTo(0, -1.04);
      bladeShape.lineTo(-0.095, -0.78);
      bladeShape.closePath();
      const gsGeo = track(
        new THREE.ExtrudeGeometry(bladeShape, {
          depth: 0.032,
          bevelEnabled: true,
          bevelThickness: 0.014,
          bevelSize: 0.012,
          bevelSegments: 2,
        })
      );
      swordGroup.add(new THREE.Mesh(gsGeo, bossDarkArmorMat));

      const magmaCore = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.036, 0.8, 0.068)),
        bossGlowMat
      );
      magmaCore.position.set(0, -0.44, 0.016);
      swordGroup.add(magmaCore);

      const crossGuard = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.42, 0.072, 0.09)),
        bossTrimMat
      );
      crossGuard.position.set(0, 0.02, 0.016);
      swordGroup.add(crossGuard);
      const pommel = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.068, 0)), bossGlowMat);
      pommel.position.set(0, 0.24, 0.016);
      swordGroup.add(pommel);
      const hilt = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.036, 0.036, 0.22, 8)),
        bossDarkArmorMat
      );
      hilt.position.set(0, 0.13, 0.016);
      swordGroup.add(hilt);
      rightArm.forearmPivot.add(swordGroup);

      // Molten fissure rib-gauntlet on LEFT forearm
      const lGaunt = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.22, 0.34, 0.22)),
        bossDarkArmorMat
      );
      lGaunt.position.set(0, -0.32, 0.02);
      leftArm.forearmPivot.add(lGaunt);
      const lSeam = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.24, 0.06, 0.24)),
        bossGlowMat
      );
      lSeam.position.set(0, -0.38, 0.02);
      leftArm.forearmPivot.add(lSeam);

      // 4 Orbiting Golden War-Relic Floating Blades hovering behind the Doomsday King!
      for (let rb = 0; rb < 4; rb++) {
        const relic = new THREE.Group();
        const rBlade = new THREE.Mesh(track(new THREE.ConeGeometry(0.042, 0.42, 4)), bossTrimMat);
        rBlade.rotation.x = Math.PI;
        relic.add(rBlade);
        const rCore = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.046, 0)), bossGlowMat);
        rCore.position.y = 0.22;
        relic.add(rCore);
        const rGuard = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.028, 0.032)), bossDarkArmorMat);
        rGuard.position.y = 0.18;
        relic.add(rGuard);
        chestPivot.add(relic);
        bossRelicBlades.push(relic);
      }
      // Blazing magma fissure cracks glowing across upper chest & arms
      for (const side of [-1, 1] as const) {
        const crack = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.032, 0.036)), bossGlowMat);
        crack.position.set(side * 0.24, 0.22, torsoD * 0.56);
        crack.rotation.z = side * -0.45;
        chestPivot.add(crack);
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
    bossCore,
    bossCoreGimbal,
    bossHalo,
    bossHaloInner,
    bossHaloOuter,
    bossAuraRing,
    bossAuraOuter,
    bossLeftWing,
    bossRightWing,
    bossCrownSigil,
    bossSealPillar,
    bossParticles: bossParticles.length ? bossParticles : undefined,
    bossCapeStrips: bossCapeStrips.length ? bossCapeStrips : undefined,
    bossRelicBlades: bossRelicBlades.length ? bossRelicBlades : undefined,
    bossGauntRing,
    bossSealDecal,
    bossArmorMat,
    bossOrbs: bossOrbs.length ? bossOrbs : undefined,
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

        // Smooth slow-walk-to-sprint phase integration so stride accelerates seamlessly as zombies close in!
        const runRaw = Math.max(0, Math.min(1, (z.z - 0.28) / 0.34));
        const runBlend = runRaw * runRaw * (3 - 2 * runRaw);
        const dtAnim = rig.lastAnimMs === undefined ? 0.016 : Math.min(0.08, Math.max(0, (nowMs - rig.lastAnimMs) / 1000));
        rig.lastAnimMs = nowMs;
        const speedMult =
          z.kind === 'runner'
            ? 2.15
            : z.kind === 'crawler'
            ? 1.55
            : z.kind === 'bloater'
            ? 0.65
            : z.kind === 'brute'
            ? 0.72
            : 1.1;
        const paceAnimMult = (0.52 + runBlend * (z.kind === 'runner' ? 1.85 : z.kind === 'crawler' ? 1.48 : z.kind === 'bloater' || z.kind === 'brute' ? 0.96 : 1.72));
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
          const baseAmp = z.kind === 'runner' ? 0.46 : z.kind === 'bloater' ? 0.18 : z.kind === 'brute' ? 0.22 : 0.3;
          const amp = baseAmp * (0.72 + runBlend * 0.85);
          if (rig.leftLegPivot) rig.leftLegPivot.rotation.x = stride * amp;
          if (rig.rightLegPivot) rig.rightLegPivot.rotation.x = strideOpp * amp;

          // Transition from slow outstretched zombie reach to aggressive pumping/clawing sprint!
          const armBase = z.kind === 'runner' ? -1.06 : z.kind === 'bloater' ? -0.68 : -0.82;
          const armSwing = (0.18 + runBlend * (z.kind === 'bloater' || z.kind === 'brute' ? 0.36 : 0.62));
          rig.leftArmPivot.rotation.x = armBase + runBlend * 0.22 + strideOpp * armSwing;
          rig.rightArmPivot.rotation.x = armBase + runBlend * 0.22 + stride * armSwing;
          rig.leftForearmPivot.rotation.x = -0.18 - runBlend * 0.45 + Math.sin(t * 1.4) * (0.14 + runBlend * 0.18);
          rig.rightForearmPivot.rotation.x = -0.18 - runBlend * 0.45 + Math.cos(t * 1.4) * (0.14 + runBlend * 0.18);

          // Forward aggressive sprint lean + locked-forward menacing head gaze
          basePitchX = runBlend * (z.kind === 'runner' ? 0.34 : z.kind === 'bloater' ? 0.15 : z.kind === 'brute' ? 0.2 : 0.26);
          baseHeadPitchX = -runBlend * (z.kind === 'runner' ? 0.2 : 0.14);

          rig.bodyPivot.rotation.y = lookYaw + Math.sin(t * 0.5) * (0.08 + runBlend * 0.06);
          rig.bodyPivot.rotation.z = Math.sin(t) * ((z.kind === 'bloater' ? 0.09 : z.kind === 'runner' ? 0.08 : 0.045) + runBlend * 0.035);
          rig.bodyPivot.position.y = Math.abs(Math.sin(t)) * ((z.kind === 'runner' ? 0.048 : z.kind === 'bloater' ? 0.03 : 0.022) + runBlend * 0.042);

          rig.headGroup.rotation.z = Math.sin(t * 0.65) * 0.14;
          rig.headGroup.rotation.y = Math.sin(t * 0.42) * 0.12;
          rig.jawGroup.rotation.x = 0.16 + runBlend * 0.22 + Math.abs(Math.sin(t * 1.3)) * (z.z > 0.72 ? 0.36 : 0.18);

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
          // Animate Boss pulsing reactor core, gimbal, triple halos, flapping wings, summon seal & enrage overdrive!
          const enraged = z.isBoss && z.hp / Math.max(1, z.maxHp) <= 0.5;
          const eMult = enraged ? 1.85 : 1;
          if (rig.bossCore) {
            const cPulse = 1 + Math.sin(nowMs * 0.0085 * eMult) * (enraged ? 0.34 : 0.24);
            rig.bossCore.scale.setScalar(cPulse);
            rig.bossCore.rotation.y = nowMs * 0.003 * eMult;
            rig.bossCore.rotation.x = nowMs * 0.0018 * eMult;
          }
          if (rig.bossCoreGimbal) {
            rig.bossCoreGimbal.rotation.y = -nowMs * 0.0042 * eMult;
            rig.bossCoreGimbal.rotation.x = nowMs * 0.0028 * eMult;
          }
          if (rig.bossHalo) {
            rig.bossHalo.rotation.z = nowMs * 0.0024 * eMult;
            const hPulse = 1 + Math.sin(nowMs * 0.005 * eMult) * 0.09;
            rig.bossHalo.scale.setScalar(hPulse);
          }
          if (rig.bossHaloInner) {
            rig.bossHaloInner.rotation.z = -nowMs * 0.004 * eMult;
            rig.bossHaloInner.rotation.x = Math.sin(nowMs * 0.0018) * 0.28;
          }
          if (rig.bossHaloOuter) {
            rig.bossHaloOuter.rotation.z = nowMs * 0.0012 * eMult;
          }
          if (rig.bossAuraRing) {
            const rPulse = 1 + Math.sin(nowMs * 0.0065 * eMult) * (enraged ? 0.18 : 0.12);
            rig.bossAuraRing.scale.set(1.12 * rPulse, 1, 0.64 * rPulse);
          }
          if (rig.bossAuraOuter) {
            rig.bossAuraOuter.rotation.y = nowMs * 0.0011 * eMult;
          }
          if (rig.bossLeftWing && rig.bossRightWing) {
            const flap = Math.sin(nowMs * 0.0042 * eMult) * (enraged ? 0.26 : 0.16);
            rig.bossLeftWing.rotation.y = 0.22 + flap;
            rig.bossRightWing.rotation.y = -0.22 - flap;
            rig.bossLeftWing.rotation.z = -flap * 0.22;
            rig.bossRightWing.rotation.z = flap * 0.22;
          }
          if (rig.bossCrownSigil) {
            rig.bossCrownSigil.position.y = 0.54 + Math.sin(nowMs * 0.0055 * eMult) * 0.045;
            rig.bossCrownSigil.rotation.y = nowMs * 0.0036 * eMult;
          }
          if (rig.bossSealPillar) {
            const pMat = rig.bossSealPillar.material as THREE.MeshBasicMaterial;
            pMat.opacity = (enraged ? 0.2 : 0.11) + Math.sin(nowMs * 0.005 * eMult) * 0.045;
            rig.bossSealPillar.rotation.y = -nowMs * 0.0008 * eMult;
          }
          if (rig.bossParticles) {
            for (let p = 0; p < rig.bossParticles.length; p++) {
              const phase = ((nowMs * 0.00055 * eMult + p / rig.bossParticles.length) % 1);
              const ang = p * 1.15 + nowMs * 0.0012 * eMult;
              const rad = 0.62 + Math.sin(phase * Math.PI) * 0.18;
              rig.bossParticles[p].position.set(
                Math.cos(ang) * rad,
                -0.88 + phase * 2.15,
                Math.sin(ang) * rad * 0.58
              );
              rig.bossParticles[p].rotation.y = nowMs * 0.004 + p;
              rig.bossParticles[p].scale.setScalar(Math.sin(phase * Math.PI) * 1.15 + 0.15);
            }
          }
          if (rig.bossCapeStrips) {
            for (let cs = 0; cs < rig.bossCapeStrips.length; cs++) {
              rig.bossCapeStrips[cs].rotation.x = 0.2 + Math.sin(nowMs * 0.005 * eMult + cs * 0.8) * 0.18;
              rig.bossCapeStrips[cs].rotation.z = Math.cos(nowMs * 0.0036 + cs) * 0.08;
            }
          }
          if (rig.bossRelicBlades) {
            for (let rb = 0; rb < rig.bossRelicBlades.length; rb++) {
              const ang = nowMs * 0.0018 * eMult + (rb * Math.PI * 2) / rig.bossRelicBlades.length;
              rig.bossRelicBlades[rb].position.set(
                Math.cos(ang) * 0.92,
                0.56 + Math.sin(ang) * 0.42,
                -0.34 + Math.sin(nowMs * 0.004 + rb) * 0.1
              );
              rig.bossRelicBlades[rb].rotation.z = ang + Math.PI / 2;
              rig.bossRelicBlades[rb].rotation.y = nowMs * 0.004;
            }
          }
          if (rig.bossGauntRing) {
            rig.bossGauntRing.rotation.z = nowMs * 0.009 * eMult;
          }
          if (rig.bossSealDecal) {
            rig.bossSealDecal.rotation.y = -nowMs * 0.00075 * eMult;
            const sMat = rig.bossSealDecal.material as THREE.MeshBasicMaterial;
            sMat.opacity = (enraged ? 0.96 : 0.72) + Math.sin(nowMs * 0.006 * eMult) * 0.14;
          }
          if (rig.bossArmorMat) {
            rig.bossArmorMat.emissiveIntensity =
              (enraged ? 1.55 : 0.72) + Math.sin(nowMs * 0.007 * eMult) * (enraged ? 0.45 : 0.18);
          }
          if (rig.bossOrbs) {
            for (let o = 0; o < rig.bossOrbs.length; o++) {
              const ang = nowMs * 0.0028 * eMult + (o * Math.PI * 2) / rig.bossOrbs.length;
              rig.bossOrbs[o].position.set(
                Math.cos(ang) * 0.72,
                0.16 + Math.sin(nowMs * 0.006 * eMult + o) * 0.2,
                Math.sin(ang) * 0.44
              );
              rig.bossOrbs[o].rotation.y = nowMs * 0.005 + o;
            }
          }
        }

        // Bullet impact bright red/lime hit-flash & stagger recoil
        if (z.hitFlashUntil > nowMs) {
          rig.flashSkinMat.emissive.setHex(z.kind === 'bloater' ? 0xdcff1e : 0xff3b30);
          rig.flashSkinMat.emissiveIntensity = 1.65;
          rig.bodyPivot.rotation.x = -0.22;
          rig.headGroup.rotation.x = -0.32;
        } else {
          rig.flashSkinMat.emissive.setHex(0x000000);
          rig.flashSkinMat.emissiveIntensity = 0;
          rig.bodyPivot.rotation.x = basePitchX;
          rig.headGroup.rotation.x = baseHeadPitchX;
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
