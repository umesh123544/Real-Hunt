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

interface Zombie3dLayerProps {
  zombiesRef: React.MutableRefObject<Zombie3dEntity[]>;
  digitalScaleRef: React.MutableRefObject<number>;
  panRef: React.MutableRefObject<{ x: number; y: number }>;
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

  // Scars, stitches & deep skin creases
  for (let sc = 0; sc < 14; sc++) {
    const x1 = hash2d(p.seed + 15, sc * 4) * size;
    const y1 = hash2d(p.seed + 15, sc * 4 + 1) * size;
    const ang = hash2d(p.seed + 15, sc * 4 + 2) * Math.PI * 2;
    const len = 26 + hash2d(p.seed + 15, sc * 4 + 3) * 48;
    const x2 = x1 + Math.cos(ang) * len;
    const y2 = y1 + Math.sin(ang) * len;
    ctx.strokeStyle = 'rgba(42,6,8,0.72)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(182,118,108,0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x1 + 1.5, y1 + 1.5);
    ctx.lineTo(x2 + 1.5, y2 + 1.5);
    ctx.stroke();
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

  // Micro skin pores & necrotic speckles
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let d = 0; d < 650; d++) {
    const x = hash2d(p.seed + 44, d * 2) * size;
    const y = hash2d(p.seed + 44, d * 2 + 1) * size;
    ctx.fillRect(x, y, 2, 2);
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
  const strength = 2.6;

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
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = hexBase;
  ctx.fillRect(0, 0, 256, 256);

  // Crisp woven fabric crosshatch
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let y = 0; y < 256; y += 4) ctx.fillRect(0, y, 256, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let x = 0; x < 256; x += 4) ctx.fillRect(x, 0, 1, 256);

  // Fold shadows
  for (let f = 0; f < 10; f++) {
    const x = hash2d(seed + 4, f) * 256;
    const g = ctx.createLinearGradient(x - 16, 0, x + 16, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 16, 0, 32, 256);
  }

  // Dirt, mud, grease & dried arterial blood splatters
  for (let i = 0; i < 48; i++) {
    const x = hash2d(seed, i * 3) * 256;
    const y = hash2d(seed, i * 3 + 1) * 256;
    const r = 8 + hash2d(seed, i * 3 + 2) * 34;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(90,10,14,0.52)' : 'rgba(10,10,14,0.56)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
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
      normalScale: new THREE.Vector2(kind === 'bloater' ? 1.15 : 0.88, kind === 'bloater' ? 1.15 : 0.88),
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
      normalScale: new THREE.Vector2(0.42, 0.42),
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
  bossHalo?: THREE.Mesh;
  bossAuraRing?: THREE.Mesh;
  bossOrbs?: THREE.Mesh[];
  flashSkinMat: THREE.MeshStandardMaterial;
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
  }

  // Bloater glowing toxic face boils
  if (isBloater) {
    for (const [bx, by, bz, br] of [
      [-0.125, 0.065, 0.145, 0.032],
      [0.132, -0.015, 0.152, 0.026],
      [0.088, 0.15, 0.118, 0.034],
      [-0.085, -0.06, 0.172, 0.022],
    ]) {
      const boilGeo = track(new THREE.SphereGeometry(br * headScale, 10, 8));
      const boil = new THREE.Mesh(boilGeo, assets.bileGlow);
      boil.position.set(bx * headScale, by * headScale, bz * headScale);
      headGroup.add(boil);
    }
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

  // Upper crooked jagged ivory fangs & teeth
  for (let t = -3; t <= 3; t++) {
    const isFang = Math.abs(t) === 2;
    const toothH = (isFang ? 0.046 : 0.032) * headScale;
    const toothGeo = track(new THREE.ConeGeometry(0.011 * headScale, toothH, 5));
    toothGeo.rotateX(Math.PI);
    const tooth = new THREE.Mesh(toothGeo, assets.bone);
    const ang = t * 0.24;
    tooth.position.set(
      Math.sin(ang) * 0.068 * headScale,
      -0.058 * headScale,
      (0.116 + Math.cos(ang) * 0.062) * headScale
    );
    tooth.rotation.z = t * 0.06;
    headGroup.add(tooth);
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

  // Torn sleeve cuff ring at elbow
  const cuffGeo = track(new THREE.TorusGeometry(0.054 * armScale, 0.013 * armScale, 6, 12));
  cuffGeo.rotateX(Math.PI / 2);
  const cuff = new THREE.Mesh(cuffGeo, coatMat);
  cuff.position.set(side * 0.048, -0.275, 0.088);
  cuff.rotation.x = -0.35;
  armPivot.add(cuff);

  const forearmPivot = new THREE.Group();
  forearmPivot.position.set(side * 0.055, -0.29, 0.1);
  armPivot.add(forearmPivot);

  // Bony elbow sphere
  const elbowGeo = track(new THREE.SphereGeometry(0.052 * armScale, 10, 8));
  const elbow = new THREE.Mesh(elbowGeo, skinMat);
  forearmPivot.add(elbow);

  // Organic tapered forearm
  const forearmGeo = track(
    createMuscleLimbGeo(0.056 * armScale, 0.049 * armScale, 0.036 * armScale, 0.32, 12)
  );
  const forearm = new THREE.Mesh(forearmGeo, skinMat);
  forearm.position.set(0, -0.05, 0.13);
  forearm.rotation.x = -1.25;
  forearmPivot.add(forearm);

  if (wristTape) {
    const tapeGeo = track(new THREE.CylinderGeometry(0.042 * armScale, 0.039 * armScale, 0.075, 10));
    tapeGeo.rotateX(-1.25);
    const tape = new THREE.Mesh(tapeGeo, assets.tapeMat);
    tape.position.set(0, -0.082, 0.235);
    forearmPivot.add(tape);
  }

  // Sculpted hand palm + curved thumb + 4 articulated 2-joint curled bloodied fingers!
  const handGroup = new THREE.Group();
  handGroup.position.set(0, -0.095, 0.295);
  forearmPivot.add(handGroup);

  const palmGeo = track(new THREE.SphereGeometry(0.048 * armScale, 10, 8));
  const palm = new THREE.Mesh(palmGeo, skinMat);
  palm.scale.set(1.05, 0.96, 0.62);
  handGroup.add(palm);

  // Thumb
  const thumbGeo = track(new THREE.CylinderGeometry(0.013 * armScale, 0.009 * armScale, 0.058 * armScale, 6));
  thumbGeo.rotateX(Math.PI * 0.38);
  const thumb = new THREE.Mesh(thumbGeo, clawMat);
  thumb.position.set(-side * 0.042 * armScale, -0.028 * armScale, 0.028 * armScale);
  thumb.rotation.z = side * 0.65;
  handGroup.add(thumb);

  // 4 curled bony fingers with clawed tips
  const fingerX = [-0.03, -0.01, 0.01, 0.03];
  fingerX.forEach((fx, idx) => {
    const fLen = idx === 1 || idx === 2 ? 0.068 : 0.056;
    const proxGeo = track(new THREE.CylinderGeometry(0.01 * armScale, 0.008 * armScale, fLen * armScale, 6));
    proxGeo.rotateX(Math.PI * 0.42);
    const prox = new THREE.Mesh(proxGeo, skinMat);
    prox.position.set(fx * armScale, 0.016 * armScale, 0.032 * armScale);
    prox.rotation.z = fx * -1.9;
    handGroup.add(prox);

    const clawGeo = track(new THREE.ConeGeometry(0.0085 * armScale, 0.042 * armScale, 5));
    clawGeo.rotateX(Math.PI * 0.68);
    const claw = new THREE.Mesh(clawGeo, clawMat);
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

    // Exposed bloody knee bone tear on walker left leg!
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
    }

    const shinGeo = track(createMuscleLimbGeo(thighR * 0.78, thighR * 0.8, thighR * 0.62, 0.34, 12));
    const shin = new THREE.Mesh(shinGeo, isBrute ? assets.armorSteel : assets.pants);
    shin.position.set(0, -0.52, 0.01);
    shin.rotation.x = 0.05;
    pivot.add(shin);

    // Detailed combat boot (sculpted toe cap + thick rubber sole!)
    const bootUpperGeo = track(new THREE.SphereGeometry(isBloater ? 0.105 : isBrute ? 0.095 : 0.075, 10, 8));
    const bootUpper = new THREE.Mesh(bootUpperGeo, assets.boots);
    bootUpper.scale.set(0.84, 0.62, 1.48);
    bootUpper.position.set(0, -0.675, 0.048);
    pivot.add(bootUpper);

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

    // Exposed deep gore chest cavity + curved 3D rib arches + dangling gut loop on walker!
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

  // --- UNIQUE DANGEROUS 3D BOSS ATTACHMENTS & AURA ---
  let bossCore: THREE.Mesh | undefined;
  let bossHalo: THREE.Mesh | undefined;
  let bossAuraRing: THREE.Mesh | undefined;
  const bossOrbs: THREE.Mesh[] = [];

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

    const bossGlowMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: bossThemeHex,
        transparent: true,
        opacity: 0.92,
      })
    );
    const bossEnergyMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: bossThemeHex,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const bossDarkArmorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color:
          bossVariant === 'iron_juggernaut'
            ? 0x2f3f4f
            : bossVariant === 'dread_reaper'
            ? 0x1b0f22
            : bossVariant === 'apex_overlord'
            ? 0x221614
            : 0x382018,
        metalness: 0.78,
        roughness: 0.28,
      })
    );

    // 1. Ground Boss Threat Ring under feet
    const ringGeo = track(new THREE.RingGeometry(0.56, 0.74, 32));
    ringGeo.rotateX(-Math.PI / 2);
    bossAuraRing = new THREE.Mesh(ringGeo, bossEnergyMat);
    bossAuraRing.position.set(0, -0.945, 0);
    bossAuraRing.scale.set(1.08, 1, 0.62);
    root.add(bossAuraRing);

    // 2. Glowing Pulsing Chest Core (clear weak-point & boss identity!)
    const coreGeo = track(new THREE.OctahedronGeometry(0.115, 1));
    bossCore = new THREE.Mesh(coreGeo, bossGlowMat);
    bossCore.position.set(0, 0.08, isBloater ? 0.5 : torsoD * 0.56);
    chestPivot.add(bossCore);

    const coreRimGeo = track(new THREE.TorusGeometry(0.14, 0.022, 8, 18));
    const coreRim = new THREE.Mesh(coreRimGeo, bossDarkArmorMat);
    coreRim.position.copy(bossCore.position);
    chestPivot.add(coreRim);

    // 3. Orbiting Boss Threat Orbs (acid/ember/plasma/soul/solar!)
    for (let o = 0; o < 4; o++) {
      const orb = new THREE.Mesh(track(new THREE.SphereGeometry(0.044, 10, 8)), bossGlowMat);
      orb.position.set(Math.cos(o * Math.PI * 0.5) * 0.66, 0.16, Math.sin(o * Math.PI * 0.5) * 0.4);
      chestPivot.add(orb);
      bossOrbs.push(orb);
    }

    // 4. Twin Giant Boss Horns (curved aggressive silhouette!)
    const hornLen = bossVariant === 'apex_overlord' ? 0.42 : bossVariant === 'dread_reaper' ? 0.36 : 0.28;
    for (const side of [-1, 1] as const) {
      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.14, 0.16, 0.02),
        new THREE.Vector3(side * 0.28, 0.28, -0.02),
        new THREE.Vector3(side * (0.24 + hornLen * 0.22), 0.28 + hornLen, 0.06),
      ]);
      const hornGeo = track(new THREE.TubeGeometry(hornCurve, 12, bossVariant === 'apex_overlord' ? 0.042 : 0.032, 7, false));
      const horn = new THREE.Mesh(hornGeo, bossVariant === 'iron_juggernaut' || bossVariant === 'apex_overlord' ? bossDarkArmorMat : assets.bone);
      headGroup.add(horn);
    }

    // 5. Boss-Specific Unique Weapon / Armor / Wings / Halo!
    if (bossVariant === 'butcher') {
      // Giant bloody butcher meat cleaver mounted on right forearm!
      const bladeGeo = track(new THREE.BoxGeometry(0.045, 0.56, 0.24));
      const blade = new THREE.Mesh(bladeGeo, assets.armorSteel);
      blade.position.set(0, -0.45, 0.18);
      blade.rotation.x = 0.5;
      rightArm.forearmPivot.add(blade);

      const bloodEdgeGeo = track(new THREE.BoxGeometry(0.052, 0.56, 0.055));
      const bloodEdge = new THREE.Mesh(bloodEdgeGeo, assets.bloodWet);
      bloodEdge.position.set(0, -0.45, 0.285);
      bloodEdge.rotation.x = 0.5;
      rightArm.forearmPivot.add(bloodEdge);

      // Slaughterhouse apron hooks on shoulders
      for (const side of [-1, 1] as const) {
        const hookGeo = track(new THREE.TorusGeometry(0.11, 0.02, 6, 12, Math.PI * 1.4));
        const hook = new THREE.Mesh(hookGeo, assets.rustPatch);
        hook.position.set(side * (shoulderW + 0.04), 0.42, 0.06);
        hook.rotation.z = side * 0.5;
        chestPivot.add(hook);
      }
    } else if (bossVariant === 'venom_titan') {
      // Dual glowing pressurized lime-green toxic tanks strapped on shoulders!
      for (const side of [-1, 1] as const) {
        const tankGeo = track(new THREE.CylinderGeometry(0.115, 0.115, 0.52, 12));
        const tank = new THREE.Mesh(tankGeo, bossGlowMat);
        tank.position.set(side * 0.44, 0.26, -0.18);
        tank.rotation.z = side * -0.16;
        chestPivot.add(tank);

        const capGeo = track(new THREE.CylinderGeometry(0.125, 0.125, 0.06, 12));
        const topCap = new THREE.Mesh(capGeo, bossDarkArmorMat);
        topCap.position.set(side * 0.48, 0.51, -0.18);
        topCap.rotation.z = side * -0.16;
        chestPivot.add(topCap);
      }
      // Crown of toxic boils across head
      for (let b = -2; b <= 2; b++) {
        const crownBoil = new THREE.Mesh(track(new THREE.SphereGeometry(0.06, 10, 8)), assets.bileGlow);
        crownBoil.position.set(b * 0.085, 0.24 - Math.abs(b) * 0.025, 0.02);
        headGroup.add(crownBoil);
        pustules.push(crownBoil);
      }
    } else if (bossVariant === 'iron_juggernaut') {
      // Massive fortress shoulder cannons / exhaust stacks + glowing cyan visor bar!
      for (const side of [-1, 1] as const) {
        const shieldGeo = track(new THREE.BoxGeometry(0.28, 0.42, 0.12));
        const shield = new THREE.Mesh(shieldGeo, bossDarkArmorMat);
        shield.position.set(side * (shoulderW + 0.08), 0.24, 0.18);
        shield.rotation.y = side * -0.35;
        chestPivot.add(shield);

        const stackGeo = track(new THREE.CylinderGeometry(0.055, 0.068, 0.48, 10));
        const stack = new THREE.Mesh(stackGeo, assets.armorSteel);
        stack.position.set(side * 0.28, 0.46, -0.22);
        chestPivot.add(stack);

        const ventGlow = new THREE.Mesh(track(new THREE.SphereGeometry(0.05, 8, 8)), bossGlowMat);
        ventGlow.position.set(side * 0.28, 0.72, -0.22);
        chestPivot.add(ventGlow);
      }
      const visorBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.048, 0.04)), bossGlowMat);
      visorBar.position.set(0, 0.065, 0.235);
      headGroup.add(visorBar);
    } else if (bossVariant === 'dread_reaper') {
      // Huge jagged skeletal bone wings fanning out from the Reaper's back!
      for (const side of [-1, 1] as const) {
        for (let w = 0; w < 3; w++) {
          const wingCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 0.12, 0.22 - w * 0.06, -0.18),
            new THREE.Vector3(side * (0.58 + w * 0.08), 0.56 - w * 0.16, -0.28),
            new THREE.Vector3(side * (0.92 - w * 0.1), 0.3 - w * 0.22, -0.12),
          ]);
          const wingBone = new THREE.Mesh(
            track(new THREE.TubeGeometry(wingCurve, 12, 0.036 - w * 0.006, 6, false)),
            w === 0 ? bossDarkArmorMat : assets.bone
          );
          chestPivot.add(wingBone);
        }
      }
      // Glowing magenta third crown horn
      const centerHorn = new THREE.Mesh(track(new THREE.ConeGeometry(0.052, 0.32, 6)), bossGlowMat);
      centerHorn.position.set(0, 0.34, 0.04);
      headGroup.add(centerHorn);
    } else if (bossVariant === 'apex_overlord') {
      // Rotating blazing solar-gold war halo ring behind the Overlord's head + dorsal spires!
      const haloGeo = track(new THREE.TorusGeometry(0.56, 0.036, 8, 28));
      bossHalo = new THREE.Mesh(haloGeo, bossGlowMat);
      bossHalo.position.set(0, 0.58, -0.22);
      chestPivot.add(bossHalo);

      for (let s = -2; s <= 2; s++) {
        const spireGeo = track(new THREE.ConeGeometry(0.055, 0.38 - Math.abs(s) * 0.05, 5));
        const spire = new THREE.Mesh(spireGeo, s === 0 ? bossGlowMat : bossDarkArmorMat);
        spire.position.set(s * 0.18, 0.44, -0.24);
        spire.rotation.z = s * -0.18;
        chestPivot.add(spire);
      }

      // Giant molten demon shoulder pauldrons
      for (const side of [-1, 1] as const) {
        const pauldron = new THREE.Mesh(track(new THREE.SphereGeometry(0.24, 14, 10)), bossDarkArmorMat);
        pauldron.position.set(side * (shoulderW + 0.08), 0.28, 0);
        chestPivot.add(pauldron);
        const rimGlow = new THREE.Mesh(track(new THREE.TorusGeometry(0.22, 0.025, 6, 16)), bossGlowMat);
        rimGlow.position.set(side * (shoulderW + 0.08), 0.28, 0.04);
        rimGlow.rotation.y = side * 0.6;
        chestPivot.add(rimGlow);
      }
    }
  }

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    extraMats.forEach((m) => m.dispose());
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
    bossHalo,
    bossAuraRing,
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
  getBox,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const getBoxRef = useRef(getBox);
  getBoxRef.current = getBox;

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
        const t = nowMs * 0.0046 * speedMult + z.swayPhase;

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

        // Organic heavy raspy breathing chest heave
        const breath = 1 + Math.sin(nowMs * 0.0032 + z.swayPhase) * (z.kind === 'bloater' ? 0.048 : 0.025);
        rig.breathGroup.scale.set(breath, 1 + (breath - 1) * 0.4, breath);

        if (z.kind === 'crawler') {
          const pullL = Math.sin(t);
          const pullR = Math.sin(t + Math.PI);
          rig.leftArmPivot.rotation.x = -1.25 + pullL * 0.55;
          rig.rightArmPivot.rotation.x = -1.25 + pullR * 0.55;
          rig.leftForearmPivot.rotation.x = -0.15 + Math.max(0, pullL) * 0.42;
          rig.rightForearmPivot.rotation.x = -0.15 + Math.max(0, pullR) * 0.42;

          rig.bodyPivot.rotation.y = lookYaw + pullL * 0.16;
          rig.bodyPivot.rotation.z = pullL * 0.08;
          rig.bodyPivot.position.y = Math.abs(Math.sin(t)) * 0.05;

          if (rig.rightLegPivot) {
            rig.rightLegPivot.rotation.z = -0.18 + Math.sin(t * 0.9) * 0.12;
          }

          rig.headGroup.rotation.z = Math.sin(t * 0.7) * 0.12;
          rig.headGroup.rotation.y = -pullL * 0.1;
          rig.jawGroup.rotation.x = 0.2 + Math.abs(Math.sin(t * 1.4)) * 0.32;
        } else {
          const stride = Math.sin(t);
          const strideOpp = Math.sin(t + Math.PI);
          const amp = z.kind === 'runner' ? 0.54 : z.kind === 'bloater' ? 0.2 : z.kind === 'brute' ? 0.24 : 0.34;
          if (rig.leftLegPivot) rig.leftLegPivot.rotation.x = stride * amp;
          if (rig.rightLegPivot) rig.rightLegPivot.rotation.x = strideOpp * amp;

          const armBase = z.kind === 'runner' ? -1.06 : z.kind === 'bloater' ? -0.68 : -0.82;
          rig.leftArmPivot.rotation.x = armBase + Math.sin(t * 1.05 + 0.5) * 0.22;
          rig.rightArmPivot.rotation.x = armBase + Math.sin(t * 1.05 + Math.PI) * 0.22;
          rig.leftForearmPivot.rotation.x = -0.18 + Math.sin(t * 1.4) * 0.14;
          rig.rightForearmPivot.rotation.x = -0.18 + Math.cos(t * 1.4) * 0.14;

          rig.bodyPivot.rotation.y = lookYaw + Math.sin(t * 0.5) * 0.08;
          rig.bodyPivot.rotation.z = Math.sin(t) * (z.kind === 'bloater' ? 0.095 : z.kind === 'runner' ? 0.085 : 0.048);
          rig.bodyPivot.position.y = Math.abs(Math.sin(t)) * (z.kind === 'runner' ? 0.055 : z.kind === 'bloater' ? 0.036 : 0.025);

          rig.headGroup.rotation.z = Math.sin(t * 0.65) * 0.14;
          rig.headGroup.rotation.y = Math.sin(t * 0.42) * 0.12;
          rig.jawGroup.rotation.x = 0.16 + Math.abs(Math.sin(t * 1.3)) * (z.z > 0.72 ? 0.36 : 0.18);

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
          // Animate Boss pulsing core, halo ring, ground aura & orbiting threat orbs!
          if (rig.bossCore) {
            const cPulse = 1 + Math.sin(nowMs * 0.0085) * 0.24;
            rig.bossCore.scale.setScalar(cPulse);
            rig.bossCore.rotation.y = nowMs * 0.003;
            rig.bossCore.rotation.x = nowMs * 0.0018;
          }
          if (rig.bossHalo) {
            rig.bossHalo.rotation.z = nowMs * 0.0022;
            const hPulse = 1 + Math.sin(nowMs * 0.005) * 0.08;
            rig.bossHalo.scale.setScalar(hPulse);
          }
          if (rig.bossAuraRing) {
            const rPulse = 1 + Math.sin(nowMs * 0.0065) * 0.12;
            rig.bossAuraRing.scale.set(1.08 * rPulse, 1, 0.62 * rPulse);
          }
          if (rig.bossOrbs) {
            for (let o = 0; o < rig.bossOrbs.length; o++) {
              const ang = nowMs * 0.0028 + (o * Math.PI * 2) / rig.bossOrbs.length;
              rig.bossOrbs[o].position.set(
                Math.cos(ang) * 0.66,
                0.16 + Math.sin(nowMs * 0.006 + o) * 0.18,
                Math.sin(ang) * 0.4
              );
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
          rig.bodyPivot.rotation.x = 0;
          rig.headGroup.rotation.x = 0;
        }
      }

      for (const [id, rig] of rigs.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(rig.root);
          rig.dispose();
          rigs.delete(id);
        }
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
