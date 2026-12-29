import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PvpWeaponSpec } from '../lib/pvpWeapons';
import { createGunMaterials, GunMaterialLib } from '../lib/fpGun3dMaterials';
import { buildWeaponRig3D, WeaponRig3D } from '../lib/fpGun3dModels';
import { buildThrowHandRig3D, ThrowHandRig3D } from '../lib/fpThrowHand3d';

export interface ActiveThrowHandAnim {
  id: number;
  kind: 'frag' | 'smoke';
  startedAtMs: number;
  releaseMs: number;
  totalMs: number;
  mode?: 'auto' | 'aim' | 'release';
}

interface FirstPersonGunHandProps {
  weapon: PvpWeaponSpec;
  ammo: number;
  reloading: boolean;
  reloadKey: number;
  firing: boolean;
  fireCount: number;
  aimXPct: number;
  aimYPct: number;
  targetLocked?: boolean;
  activeThrow?: ActiveThrowHandAnim | null;
}

interface EjectedShell {
  mesh: THREE.Group;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  age: number;
  life: number;
}

interface BulletProjectile {
  group: THREE.Group;
  vel: THREE.Vector3;
  age: number;
  life: number;
  mats: THREE.MeshBasicMaterial[];
}

interface MuzzleSpark {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  life: number;
  mat: THREE.MeshBasicMaterial;
}

interface MachRing {
  mesh: THREE.Mesh;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
  mat: THREE.MeshBasicMaterial;
}

interface DroppedMagazine {
  group: THREE.Object3D;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  age: number;
  life: number;
}

interface SmokeWisp {
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
}

interface SharedFxGeos {
  // Composite brass casing parts
  brassRim: THREE.CylinderGeometry;
  brassGroove: THREE.CylinderGeometry;
  brassBody: THREE.CylinderGeometry;
  brassShoulder: THREE.CylinderGeometry;
  brassNeck: THREE.CylinderGeometry;
  brassMouth: THREE.CylinderGeometry;
  primer: THREE.CylinderGeometry;
  // Composite 12ga shotgun shell parts
  sgRim: THREE.CylinderGeometry;
  sgHead: THREE.CylinderGeometry;
  sgHull: THREE.CylinderGeometry;
  sgCrimp: THREE.CylinderGeometry;
  // Detailed flying projectile parts (oriented along +Z nose forward, -Z tail back)
  bulletOgive: THREE.ConeGeometry;
  bulletJacket: THREE.CylinderGeometry;
  bulletHeel: THREE.CylinderGeometry;
  tracerCore: THREE.CylinderGeometry;
  tracerOuter: THREE.CylinderGeometry;
  vaporTrail: THREE.ConeGeometry;
  // Pellet, spark & supersonic shock ring
  pelletGeo: THREE.SphereGeometry;
  sparkGeo: THREE.BoxGeometry;
  machRingGeo: THREE.TorusGeometry;
}

function createSharedFxGeos(): SharedFxGeos {
  const rotX90 = <T extends THREE.BufferGeometry>(g: T): T => {
    g.rotateX(Math.PI / 2);
    return g;
  };
  return {
    brassRim: new THREE.CylinderGeometry(0.0112, 0.0112, 0.0028, 12),
    brassGroove: new THREE.CylinderGeometry(0.0086, 0.0086, 0.0024, 12),
    brassBody: new THREE.CylinderGeometry(0.0094, 0.0102, 0.025, 12),
    brassShoulder: new THREE.CylinderGeometry(0.0068, 0.0094, 0.0065, 12),
    brassNeck: new THREE.CylinderGeometry(0.0066, 0.0068, 0.0072, 12),
    brassMouth: new THREE.CylinderGeometry(0.0056, 0.0056, 0.0025, 10),
    primer: new THREE.CylinderGeometry(0.0036, 0.0036, 0.0018, 8),

    sgRim: new THREE.CylinderGeometry(0.0168, 0.0168, 0.0035, 14),
    sgHead: new THREE.CylinderGeometry(0.0154, 0.0154, 0.019, 14),
    sgHull: new THREE.CylinderGeometry(0.0148, 0.015, 0.044, 14),
    sgCrimp: new THREE.CylinderGeometry(0.0136, 0.0136, 0.0035, 12),

    bulletOgive: rotX90(new THREE.ConeGeometry(0.0085, 0.036, 10)),
    bulletJacket: rotX90(new THREE.CylinderGeometry(0.0085, 0.0085, 0.032, 10)),
    bulletHeel: rotX90(new THREE.CylinderGeometry(0.0068, 0.0085, 0.01, 10)),
    tracerCore: rotX90(new THREE.CylinderGeometry(0.006, 0.002, 0.68, 8)),
    tracerOuter: rotX90(new THREE.CylinderGeometry(0.014, 0.0025, 0.92, 8)),
    vaporTrail: rotX90(new THREE.ConeGeometry(0.022, 1.35, 8)),

    pelletGeo: new THREE.SphereGeometry(0.0075, 8, 8),
    sparkGeo: new THREE.BoxGeometry(0.0042, 0.0042, 0.048),
    machRingGeo: new THREE.TorusGeometry(0.058, 0.0055, 8, 28),
  };
}

function disposeSharedFxGeos(geos: SharedFxGeos) {
  Object.values(geos).forEach((g: THREE.BufferGeometry) => g.dispose());
}

/**
 * Builds a high-detail composite 3D shell casing using shared geometries & PBR materials.
 * Supports 12ga high-brass red shotgun hulls and rimmed/bottleneck brass cartridges.
 */
function createDetailedShellMesh(
  weaponId: PvpWeaponSpec['id'],
  geos: SharedFxGeos,
  mats: GunMaterialLib
): THREE.Group {
  const g = new THREE.Group();
  if (weaponId === 'shotgun') {
    const rim = new THREE.Mesh(geos.sgRim, mats.brass);
    rim.position.y = -0.031;
    g.add(rim);
    const primer = new THREE.Mesh(geos.primer, mats.chrome);
    primer.scale.set(1.3, 1, 1.3);
    primer.position.y = -0.033;
    g.add(primer);
    const head = new THREE.Mesh(geos.sgHead, mats.brass);
    head.position.y = -0.02;
    g.add(head);
    const hull = new THREE.Mesh(geos.sgHull, mats.shellRed);
    hull.position.y = 0.011;
    g.add(hull);
    const crimp = new THREE.Mesh(geos.sgCrimp, mats.darkBore);
    crimp.position.y = 0.033;
    g.add(crimp);
    return g;
  }

  const isPistol = weaponId === 'pistol' || weaponId === 'smg';
  const isSniper = weaponId === 'sniper' || weaponId === 'm24';
  const sx = isSniper ? 1.18 : isPistol ? 0.96 : 1.05;
  const sy = isSniper ? 1.48 : isPistol ? 0.78 : 1.15;

  const rim = new THREE.Mesh(geos.brassRim, mats.brass);
  rim.position.y = -0.021;
  g.add(rim);
  const primer = new THREE.Mesh(geos.primer, mats.chrome);
  primer.position.y = -0.0228;
  g.add(primer);
  const groove = new THREE.Mesh(geos.brassGroove, mats.brass);
  groove.position.y = -0.0185;
  g.add(groove);
  const body = new THREE.Mesh(geos.brassBody, mats.brass);
  body.position.y = -0.005;
  g.add(body);

  if (!isPistol) {
    const shoulder = new THREE.Mesh(geos.brassShoulder, mats.brass);
    shoulder.position.y = 0.0105;
    g.add(shoulder);
    const neck = new THREE.Mesh(geos.brassNeck, mats.brass);
    neck.position.y = 0.017;
    g.add(neck);
    const mouth = new THREE.Mesh(geos.brassMouth, mats.darkBore);
    mouth.position.y = 0.0205;
    g.add(mouth);
  } else {
    const mouth = new THREE.Mesh(geos.brassMouth, mats.darkBore);
    mouth.scale.set(1.42, 1, 1.42);
    mouth.position.y = 0.008;
    g.add(mouth);
  }

  g.scale.set(sx, sy, sx);
  return g;
}

/**
 * Builds a composite 3D flying projectile oriented nose-forward (+Z):
 * copper FMJ ogive warhead + jacket + boat-tail + white-hot core + glowing tracer ribbon + vapor wake.
 */
function createDetailedBulletGroup(
  weaponId: PvpWeaponSpec['id'],
  geos: SharedFxGeos,
  mats: GunMaterialLib,
  isPellet = false
): { group: THREE.Group; trailMats: THREE.MeshBasicMaterial[] } {
  const group = new THREE.Group();
  const isSniper = weaponId === 'sniper' || weaponId === 'm24';
  const trailMats: THREE.MeshBasicMaterial[] = [];

  if (isPellet) {
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const wakeMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    trailMats.push(coreMat, wakeMat);

    const pellet = new THREE.Mesh(geos.pelletGeo, mats.steelDark);
    group.add(pellet);
    const core = new THREE.Mesh(geos.tracerCore, coreMat);
    core.scale.set(0.75, 0.75, 0.36);
    core.position.z = -0.13;
    group.add(core);
    const wake = new THREE.Mesh(geos.tracerOuter, wakeMat);
    wake.scale.set(0.65, 0.65, 0.32);
    wake.position.z = -0.16;
    group.add(wake);
    return { group, trailMats };
  }

  const headScale = isSniper ? 1.55 : weaponId === 'lmg' || weaponId === 'rifle' ? 1.18 : 0.96;
  const streakScale = isSniper ? 1.5 : weaponId === 'lmg' || weaponId === 'rifle' ? 1.15 : 0.85;

  const ogive = new THREE.Mesh(geos.bulletOgive, mats.copper);
  ogive.position.z = 0.032 * headScale;
  ogive.scale.setScalar(headScale);
  group.add(ogive);

  const jacket = new THREE.Mesh(geos.bulletJacket, mats.copper);
  jacket.scale.setScalar(headScale);
  group.add(jacket);

  const heel = new THREE.Mesh(geos.bulletHeel, mats.brass);
  heel.position.z = -0.02 * headScale;
  heel.scale.setScalar(headScale);
  group.add(heel);

  const coreMat = new THREE.MeshBasicMaterial({
    color: isSniper ? 0xf0f9ff : 0xfffbeb,
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const outerMat = new THREE.MeshBasicMaterial({
    color: isSniper ? 0x38bdf8 : 0xfb923c,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const vaporMat = new THREE.MeshBasicMaterial({
    color: isSniper ? 0xbae6fd : 0xe2e8f0,
    transparent: true,
    opacity: isSniper ? 0.3 : 0.18,
    depthWrite: false,
  });
  trailMats.push(coreMat, outerMat, vaporMat);

  const core = new THREE.Mesh(geos.tracerCore, coreMat);
  core.scale.set(headScale, headScale, streakScale);
  core.position.z = -0.34 * streakScale;
  group.add(core);

  const outer = new THREE.Mesh(geos.tracerOuter, outerMat);
  outer.scale.set(headScale * 1.15, headScale * 1.15, streakScale);
  outer.position.z = -0.47 * streakScale;
  group.add(outer);

  const vapor = new THREE.Mesh(geos.vaporTrail, vaporMat);
  vapor.rotation.y = Math.PI;
  vapor.scale.set(headScale, headScale, streakScale);
  vapor.position.z = -0.72 * streakScale;
  group.add(vapor);

  return { group, trailMats };
}

/**
 * Soft drifting translucent propellant smoke texture for barrel/ejection wisps.
 */
function createSmokeTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  const g = ctx.createRadialGradient(c, c, 4, c, c, c);
  g.addColorStop(0, 'rgba(226,232,240,0.42)');
  g.addColorStop(0.42, 'rgba(148,163,184,0.22)');
  g.addColorStop(0.76, 'rgba(71,85,105,0.08)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp radial burst canvas texture for the additive 3D muzzle flash planes.
 */
function createMuzzleFlashTexture(isSniper: boolean): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  const grad = ctx.createRadialGradient(c, c, 2, c, c, c);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.18, isSniper ? 'rgba(186,230,253,0.95)' : 'rgba(254,240,138,0.95)');
  grad.addColorStop(0.45, isSniper ? 'rgba(56,189,248,0.68)' : 'rgba(249,115,22,0.72)');
  grad.addColorStop(0.75, isSniper ? 'rgba(14,165,233,0.18)' : 'rgba(194,65,12,0.2)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Sharp spiky flame rays for CS-style muzzle blast silhouette
  ctx.save();
  ctx.translate(c, c);
  for (let i = 0; i < 10; i++) {
    ctx.rotate((Math.PI * 2) / 10 + (Math.random() - 0.5) * 0.14);
    const len = c * (0.58 + Math.random() * 0.38);
    const w = 10 + Math.random() * 14;
    const g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, 'rgba(255,255,240,0.95)');
    g.addColorStop(0.5, isSniper ? 'rgba(125,211,252,0.6)' : 'rgba(251,146,60,0.62)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -w * 0.45);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, w * 0.45);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an elongated axial cone flash texture viewed from the side/3-quarter angle.
 */
function createMuzzleConeTexture(isSniper: boolean): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, h / 2, w, h / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.98)');
  g.addColorStop(0.28, isSniper ? 'rgba(186,230,253,0.85)' : 'rgba(251,191,36,0.88)');
  g.addColorStop(0.65, isSniper ? 'rgba(56,189,248,0.42)' : 'rgba(234,88,12,0.45)');
  g.addColorStop(1, 'rgba(0,0,0,0)');

  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(4, h * 0.46);
  ctx.quadraticCurveTo(w * 0.45, h * 0.08, w - 6, h * 0.5);
  ctx.quadraticCurveTo(w * 0.45, h * 0.92, 4, h * 0.54);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Live Three.js WebGL first-person weapon & gloved hands viewmodel rendered on a
 * transparent full-screen canvas over the camera feed.
 *
 * Key guarantees:
 *  - Real PBR 3D steel, walnut wood, polymer, leather/camo gloves, skin wrists & glass optic scope
 *  - Long continuous TubeGeometry forearms anchored behind & below the camera (NEVER detaches or shows stumps)
 *  - Smooth damped aim tracking (aimXPct/aimYPct + mobile gyroscope tilt + target lock)
 *  - Dynamic orange/blue muzzle flash planes + live PointLight illuminating the 3D gun metal & gloves
 *  - Real tumbling 3D brass & red 12-gauge shell casings ejected with gravity
 *  - Multi-stage animated 3D reload (weapon tilt, mag drop/insert, left hand swap, slide/bolt/pump rack)
 */
export function FirstPersonGunHand({
  weapon,
  ammo,
  reloading,
  reloadKey,
  fireCount,
  aimXPct,
  aimYPct,
  targetLocked = false,
  activeThrow = null,
}: FirstPersonGunHandProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  // Latest React props mirrored into refs so the WebGL render loop never restarts on every frame
  const aimRef = useRef({ x: aimXPct, y: aimYPct, locked: targetLocked });
  const weaponRef = useRef(weapon);
  const reloadRef = useRef({ reloading, reloadKey, startedAt: 0 });
  const activeThrowRef = useRef<ActiveThrowHandAnim | null>(activeThrow);
  const gyroRef = useRef({ x: 0, y: 0 });

  // Live imperative handles shared between weapon rebuild effect and render loop
  const stateRef = useRef<{
    scene: THREE.Scene | null;
    camera: THREE.PerspectiveCamera | null;
    mats: GunMaterialLib | null;
    rig: WeaponRig3D | null;
    throwRig: ThrowHandRig3D | null;
    flashGroup: THREE.Group | null;
    flashLight: THREE.PointLight | null;
    flashTexWarm: THREE.CanvasTexture | null;
    flashTexCool: THREE.CanvasTexture | null;
    coneTexWarm: THREE.CanvasTexture | null;
    coneTexCool: THREE.CanvasTexture | null;
    smokeTex: THREE.CanvasTexture | null;
    fxGeos: SharedFxGeos | null;
    freshShotgunShell: THREE.Group | null;
    keyLight: THREE.DirectionalLight | null;
    shells: EjectedShell[];
    bullets: BulletProjectile[];
    sparks: MuzzleSpark[];
    machRings: MachRing[];
    droppedMags: DroppedMagazine[];
    smokeWisps: SmokeWisp[];
    recoilAmount: number;
    magSlapAmount: number;
    flashTimer: number;
    pumpTimer: number;
    boltTimer: number;
    lastFireCount: number;
    lastReloadKey: number;
    reloadDroppedOld: boolean;
    reloadMagSlapped: boolean;
    reloadRackSmokeDone: boolean;
    reloadSgEjectCount: number;
  }>({
    scene: null,
    camera: null,
    mats: null,
    rig: null,
    throwRig: null,
    flashGroup: null,
    flashLight: null,
    flashTexWarm: null,
    flashTexCool: null,
    coneTexWarm: null,
    coneTexCool: null,
    smokeTex: null,
    fxGeos: null,
    freshShotgunShell: null,
    keyLight: null,
    shells: [],
    bullets: [],
    sparks: [],
    machRings: [],
    droppedMags: [],
    smokeWisps: [],
    recoilAmount: 0,
    magSlapAmount: 0,
    flashTimer: 0,
    pumpTimer: 0,
    boltTimer: 0,
    lastFireCount: fireCount,
    lastReloadKey: reloadKey,
    reloadDroppedOld: false,
    reloadMagSlapped: false,
    reloadRackSmokeDone: false,
    reloadSgEjectCount: 0,
  });

  // Sync volatile props into refs cleanly
  aimRef.current.x = aimXPct;
  aimRef.current.y = aimYPct;
  aimRef.current.locked = targetLocked;
  weaponRef.current = weapon;
  activeThrowRef.current = activeThrow;

  if (reloading && reloadKey !== stateRef.current.lastReloadKey) {
    stateRef.current.lastReloadKey = reloadKey;
    stateRef.current.reloadDroppedOld = false;
    stateRef.current.reloadMagSlapped = false;
    stateRef.current.reloadRackSmokeDone = false;
    stateRef.current.reloadSgEjectCount = 0;
    reloadRef.current = { reloading: true, reloadKey, startedAt: performance.now() };
  } else if (reloading && !reloadRef.current.reloading) {
    stateRef.current.reloadDroppedOld = false;
    stateRef.current.reloadMagSlapped = false;
    stateRef.current.reloadRackSmokeDone = false;
    stateRef.current.reloadSgEjectCount = 0;
    reloadRef.current = { reloading: true, reloadKey, startedAt: performance.now() };
  } else if (!reloading && reloadRef.current.reloading) {
    reloadRef.current.reloading = false;
    const r = stateRef.current.rig;
    if (r?.magazine) {
      r.magazine.visible = true;
      r.magazine.position.set(0, 0, 0);
      r.magazine.rotation.set(0, 0, 0);
    }
    if (r?.beltGroup) {
      r.beltGroup.visible = true;
      r.beltGroup.position.set(0, 0, 0);
      r.beltGroup.rotation.set(0, 0, 0);
    }
    if (r?.topCoverPivot) r.topCoverPivot.rotation.set(0, 0, 0);
    if (r?.boltHandlePivot) r.boltHandlePivot.rotation.set(0, 0, 0);
    if (r?.hkSlapHandle) r.hkSlapHandle.rotation.set(0, 0, 0);
    if (r?.leftArmGroup) r.leftArmGroup.rotation.set(0, 0, 0);
    if (stateRef.current.freshShotgunShell) {
      stateRef.current.freshShotgunShell.visible = false;
    }
  }

  // Subtle mobile gyroscope camera tilt (Android Chrome — zero popups, safe no-op on desktop)
  useEffect(() => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return;
    const hasAutoAccess =
      typeof (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> })
        .requestPermission !== 'function';
    if (!hasAutoAccess) return;

    let baseBeta: number | null = null;
    let baseGamma: number | null = null;

    const onOrientation = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      if (baseBeta === null || baseGamma === null) {
        baseBeta = e.beta;
        baseGamma = e.gamma;
        return;
      }
      baseBeta += (e.beta - baseBeta) * 0.015;
      baseGamma += (e.gamma - baseGamma) * 0.015;
      const dGamma = Math.max(-18, Math.min(18, e.gamma - baseGamma));
      const dBeta = Math.max(-15, Math.min(15, e.beta - baseBeta));
      gyroRef.current.x = dGamma / 18;
      gyroRef.current.y = dBeta / 15;
    };

    window.addEventListener('deviceorientation', onOrientation, true);
    return () => window.removeEventListener('deviceorientation', onOrientation, true);
  }, []);

  // Helper to attach/rebuild active weapon rig inside the live scene
  const rebuildRig = (targetWeapon: PvpWeaponSpec) => {
    const s = stateRef.current;
    if (!s.scene || !s.mats) return;

    if (s.rig) {
      if (s.flashGroup && s.flashGroup.parent) {
        s.flashGroup.parent.remove(s.flashGroup);
      }
      if (s.freshShotgunShell && s.freshShotgunShell.parent) {
        s.freshShotgunShell.parent.remove(s.freshShotgunShell);
      }
      s.scene.remove(s.rig.root);
      s.rig.dispose();
      s.rig = null;
    }

    const rig = buildWeaponRig3D(targetWeapon.id, s.mats);
    s.scene.add(rig.root);
    s.rig = rig;

    // Attach a reusable fresh 12ga shell mesh (hidden until shotgun reload)
    if (targetWeapon.id === 'shotgun' && s.fxGeos) {
      const sh = createDetailedShellMesh('shotgun', s.fxGeos, s.mats);
      sh.scale.setScalar(1.38);
      sh.rotation.z = Math.PI / 2;
      sh.visible = false;
      rig.gunBody.add(sh);
      s.freshShotgunShell = sh;
    } else {
      s.freshShotgunShell = null;
    }

    // Attach dynamic 3D muzzle flash group + PointLight directly to the barrel muzzle tip
    const isSniper = targetWeapon.id === 'sniper' || targetWeapon.id === 'm24';
    const flashGroup = new THREE.Group();
    const starTex = isSniper ? s.flashTexCool : s.flashTexWarm;
    const coneTex = isSniper ? s.coneTexCool : s.coneTexWarm;

    if (starTex && coneTex) {
      const flashScale =
        targetWeapon.id === 'shotgun'
          ? 0.42
          : targetWeapon.id === 'sniper' || targetWeapon.id === 'm24'
          ? 0.4
          : targetWeapon.id === 'lmg'
          ? 0.36
          : targetWeapon.id === 'rifle'
          ? 0.34
          : 0.25;

      const starMat = new THREE.MeshBasicMaterial({
        map: starTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const starFront = new THREE.Mesh(new THREE.PlaneGeometry(flashScale, flashScale), starMat);
      starFront.position.set(0, 0, -0.02);
      flashGroup.add(starFront);

      const coneMat = new THREE.MeshBasicMaterial({
        map: coneTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const coneH = new THREE.Mesh(
        new THREE.PlaneGeometry(flashScale * 1.45, flashScale * 0.7),
        coneMat
      );
      coneH.rotation.y = Math.PI / 2;
      coneH.position.set(0, 0, -flashScale * 0.62);
      flashGroup.add(coneH);

      const coneV = new THREE.Mesh(
        new THREE.PlaneGeometry(flashScale * 1.45, flashScale * 0.7),
        coneMat
      );
      coneV.rotation.y = Math.PI / 2;
      coneV.rotation.x = Math.PI / 2;
      coneV.position.set(0, 0, -flashScale * 0.62);
      flashGroup.add(coneV);
    }

    const flashLight = new THREE.PointLight(isSniper ? 0x93c5fd : 0xffa43b, 0, 5.5, 1.8);
    flashLight.position.set(0, 0.04, -0.06);
    flashGroup.add(flashLight);

    flashGroup.visible = false;
    rig.muzzleTip.add(flashGroup);

    // Dispose old flash meshes if swapping guns
    if (s.flashGroup) {
      s.flashGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (obj.material instanceof THREE.Material) obj.material.dispose();
        }
      });
    }

    s.flashGroup = flashGroup;
    s.flashLight = flashLight;
    s.reloadDroppedOld = false;
    s.reloadMagSlapped = false;
    s.reloadSgEjectCount = 0;
    s.reloadRackSmokeDone = false;
    s.boltTimer = 0;
  };

  // Trigger recoil kick, muzzle flash burst & real 3D tumbling shell casing on every shot
  useEffect(() => {
    const s = stateRef.current;
    if (fireCount <= s.lastFireCount) {
      s.lastFireCount = fireCount;
      return;
    }
    s.lastFireCount = fireCount;

    const w = weaponRef.current;
    s.recoilAmount = Math.min(1.35, s.recoilAmount + (w.id === 'shotgun' ? 1.15 : w.id === 'sniper' || w.id === 'm24' ? 1.25 : 0.85));
    s.flashTimer = w.id === 'shotgun' ? 0.11 : 0.085;
    if (w.id === 'shotgun') {
      s.pumpTimer = 0.34;
    } else if (w.id === 'm24' || w.id === 'sniper') {
      s.boltTimer = 0.44;
    }

    if (s.flashGroup) {
      s.flashGroup.visible = true;
      s.flashGroup.rotation.z = Math.random() * Math.PI * 2;
      const sc = 0.9 + Math.random() * 0.32;
      s.flashGroup.scale.set(sc, sc, sc);
    }

    // Spawn detailed 3D flying bullet/tracer, muzzle sparks, Mach rings, smoke & composite shell casing
    if (s.scene && s.rig && s.mats && s.fxGeos) {
      const worldPos = new THREE.Vector3();
      s.rig.ejectionPort.getWorldPosition(worldPos);
      const muzzleWorld = new THREE.Vector3();
      s.rig.muzzleTip.getWorldPosition(muzzleWorld);

      const isShotgun = w.id === 'shotgun';
      const isSniper = w.id === 'sniper' || w.id === 'm24';

      // 1) Composite detailed 3D ejected shell casing (rimmed brass w/ primer or red 12ga hull)
      const shellMesh = createDetailedShellMesh(w.id, s.fxGeos, s.mats);
      shellMesh.position.copy(worldPos);
      s.scene.add(shellMesh);

      if (s.shells.length > 14) {
        const oldest = s.shells.shift();
        if (oldest) s.scene.remove(oldest.mesh);
      }

      s.shells.push({
        mesh: shellMesh,
        vel: new THREE.Vector3(
          1.45 + Math.random() * 0.65,
          1.18 + Math.random() * 0.55,
          0.35 + (Math.random() - 0.5) * 0.45
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 28,
          (Math.random() - 0.5) * 22,
          18 + Math.random() * 14
        ),
        age: 0,
        life: 0.72,
      });

      // 2) Aim direction from muzzle toward crosshair ray in world space
      const forward = new THREE.Vector3(0, 0, -1);
      if (s.camera) {
        const ndcX = (aimRef.current.x / 100) * 2 - 1;
        const ndcY = -((aimRef.current.y / 100) * 2 - 1);
        const rayTarget = new THREE.Vector3(ndcX, ndcY, 0.5).unproject(s.camera);
        const rayDir = rayTarget.sub(s.camera.position).normalize();
        const convergePoint = s.camera.position.clone().addScaledVector(rayDir, 10);
        forward.copy(convergePoint).sub(muzzleWorld).normalize();
      } else {
        const barrelQuat = new THREE.Quaternion();
        s.rig.muzzleTip.getWorldQuaternion(barrelQuat);
        forward.applyQuaternion(barrelQuat).normalize();
      }

      const zAxis = new THREE.Vector3(0, 0, 1);
      const spawnProjectile = (dir: THREE.Vector3, speed: number, life: number, isPellet: boolean) => {
        const { group, trailMats } = createDetailedBulletGroup(w.id, s.fxGeos!, s.mats!, isPellet);
        group.position.copy(muzzleWorld).addScaledVector(dir, 0.08);
        group.quaternion.setFromUnitVectors(zAxis, dir);
        s.scene!.add(group);
        if (s.bullets.length >= 16) {
          const old = s.bullets.shift();
          if (old) {
            s.scene!.remove(old.group);
            old.mats.forEach((m) => m.dispose());
          }
        }
        s.bullets.push({
          group,
          vel: dir.clone().multiplyScalar(speed),
          age: 0,
          life,
          mats: trailMats,
        });
      };

      if (isShotgun) {
        // 7-pellet buckshot cone spread with hot glowing cores
        for (let i = 0; i < 7; i++) {
          const spreadDir = forward
            .clone()
            .add(
              new THREE.Vector3(
                (Math.random() - 0.5) * 0.16,
                (Math.random() - 0.5) * 0.13,
                (Math.random() - 0.5) * 0.05
              )
            )
            .normalize();
          spawnProjectile(spreadDir, 19 + Math.random() * 5, 0.36, true);
        }
      } else {
        const speed = isSniper ? 30 : w.id === 'rifle' || w.id === 'lmg' ? 25 : 21;
        spawnProjectile(forward, speed, isSniper ? 0.34 : 0.3, false);
      }

      // 3) Supersonic Mach shock rings for high-power snipers (M24 / AWP)
      if (isSniper) {
        for (let rIdx = 0; rIdx < 2; rIdx++) {
          const rMat = new THREE.MeshBasicMaterial({
            color: rIdx === 0 ? 0xe0f2fe : 0x38bdf8,
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
          const ring = new THREE.Mesh(s.fxGeos.machRingGeo, rMat);
          ring.position.copy(muzzleWorld).addScaledVector(forward, 0.45 + rIdx * 0.65);
          ring.quaternion.setFromUnitVectors(zAxis, forward);
          s.scene.add(ring);
          s.machRings.push({
            mesh: ring,
            age: -rIdx * 0.035,
            life: 0.28,
            startScale: 0.55,
            endScale: 3.6 + rIdx * 0.9,
            mat: rMat,
          });
        }
      }

      // 4) Hot muzzle brake sparks spraying outward with gravity
      const sparkCount = isShotgun ? 10 : isSniper ? 8 : 5;
      for (let i = 0; i < sparkCount; i++) {
        const spMat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xfef08a : isSniper ? 0x7dd3fc : 0xf97316,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const spMesh = new THREE.Mesh(s.fxGeos.sparkGeo, spMat);
        const dir = forward
          .clone()
          .add(
            new THREE.Vector3(
              (Math.random() - 0.5) * 1.1,
              (Math.random() - 0.35) * 0.95,
              (Math.random() - 0.5) * 0.4
            )
          )
          .normalize();
        spMesh.position.copy(muzzleWorld);
        spMesh.quaternion.setFromUnitVectors(zAxis, dir);
        s.scene.add(spMesh);
        if (s.sparks.length >= 28) {
          const oldSp = s.sparks.shift();
          if (oldSp) {
            s.scene.remove(oldSp.mesh);
            oldSp.mat.dispose();
          }
        }
        s.sparks.push({
          mesh: spMesh,
          vel: dir.multiplyScalar(3.8 + Math.random() * 4.2),
          age: 0,
          life: 0.16 + Math.random() * 0.14,
          mat: spMat,
        });
      }

      // 5) Drifting translucent gunsmoke wisps at muzzle tip & ejection port
      if (s.smokeTex) {
        const spawnWisp = (origin: THREE.Vector3, baseScale: number, life: number) => {
          const mat = new THREE.SpriteMaterial({
            map: s.smokeTex!,
            transparent: true,
            depthWrite: false,
            opacity: 0.52,
          });
          const sp = new THREE.Sprite(mat);
          sp.position.copy(origin);
          sp.scale.setScalar(baseScale);
          s.scene!.add(sp);
          if (s.smokeWisps.length > 22) {
            const old = s.smokeWisps.shift();
            if (old) {
              s.scene!.remove(old.sprite);
              old.sprite.material.dispose();
            }
          }
          s.smokeWisps.push({
            sprite: sp,
            vel: new THREE.Vector3(
              (Math.random() - 0.5) * 0.22,
              0.28 + Math.random() * 0.24,
              (Math.random() - 0.5) * 0.16
            ),
            age: 0,
            life,
            startScale: baseScale,
            endScale: baseScale * 3.1,
          });
        };
        spawnWisp(muzzleWorld, isShotgun ? 0.18 : 0.12, 0.85);
        spawnWisp(worldPos, 0.068, 0.62);
      }
    }
  }, [fireCount]);

  // Rebuild 3D rig instantly whenever player switches weapons
  useEffect(() => {
    rebuildRig(weapon);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weapon.id]);

  // Initialize Three.js WebGL scene once on mount
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    // Detect software WebGL renderer (SwiftShader/llvmpipe) to pace frames gracefully
    const probeCanvas = document.createElement('canvas');
    const probeGl =
      probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    let isSoftwareGl = false;
    if (probeGl) {
      const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
      const rendererStr = dbg
        ? String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
        : String(probeGl.getParameter(probeGl.RENDERER));
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
    }

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.className = 'block h-full w-full pointer-events-none';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const width = host.clientWidth || window.innerWidth;
    const height = host.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);

    // Wide 64° FOV gives authentic FPS perspective with forearms anchored cleanly past bottom edge
    const camera = new THREE.PerspectiveCamera(64, width / Math.max(1, height), 0.05, 25);
    camera.position.set(0, 0, 0);
    camera.lookAt(0, 0, -2);

    // Studio PBR environment reflections so brushed steel, chrome, brass & sapphire optics pop
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Crisp studio four-point lighting so beveled edges, rivets, wood & leather knuckles pop
    const hemiLight = new THREE.HemisphereLight(0xe4eeff, 0x3b2f26, 1.15);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.75);
    keyLight.position.set(-1.8, 2.6, 2.4);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.6);
    rimLight.position.set(2.4, 2.0, -1.8);
    scene.add(rimLight);

    const bounceLight = new THREE.DirectionalLight(0xffd6a6, 0.65);
    bounceLight.position.set(0.6, -1.8, 1.4);
    scene.add(bounceLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const mats = createGunMaterials(maxAniso);
    const s = stateRef.current;
    s.scene = scene;
    s.camera = camera;
    s.mats = mats;
    s.keyLight = keyLight;
    s.flashTexWarm = createMuzzleFlashTexture(false);
    s.flashTexCool = createMuzzleFlashTexture(true);
    s.coneTexWarm = createMuzzleConeTexture(false);
    s.coneTexCool = createMuzzleConeTexture(true);
    s.smokeTex = createSmokeTexture();
    s.fxGeos = createSharedFxGeos();

    rebuildRig(weaponRef.current);

    // Single realistic foreground throwing hand rig (hidden until BOM / GAS throw)
    const throwRig = buildThrowHandRig3D(mats);
    scene.add(throwRig.root);
    s.throwRig = throwRig;

    const onResize = () => {
      if (!host) return;
      const w = host.clientWidth || window.innerWidth;
      const h = host.clientHeight || window.innerHeight;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', onResize);

    // Smooth damped animation state
    let yawSmooth = 0;
    let pitchSmooth = 0;
    let shiftXSmooth = 0;
    let shiftYSmooth = 0;
    let rollSmooth = 0;
    let prevAimX = aimRef.current.x;
    let elapsed = 0;
    let disposed = false;
    let rafId = 0;
    let swTimerId: number | null = null;
    const clock = new THREE.Clock();

    // Pre-allocated math helpers for zero-GC crosshair aiming
    const aimNdc = new THREE.Vector3();
    const aimTarget = new THREE.Vector3();
    const gunOrigin = new THREE.Vector3();
    const aimVec = new THREE.Vector3();

    const stepFrame = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      elapsed += dt;

      const rig = s.rig;
      const curWeapon = weaponRef.current;

      if (rig) {
        const nx = (aimRef.current.x - 50) / 50; // -1 (left) .. +1 (right)
        const ny = (aimRef.current.y - 50) / 50; // -1 (top) .. +1 (bottom)
        const lockDamp = aimRef.current.locked ? 0.55 : 1.0;

        // Swipe velocity bank (subtle wrist roll following drag momentum)
        const dx = aimRef.current.x - prevAimX;
        prevAimX = aimRef.current.x;
        const targetRoll = Math.max(-0.1, Math.min(0.1, -dx * 0.009));

        // Shouldered long guns stay anchored tightly to the right shoulder/armpit pocket while
        // pivoting smoothly toward the crosshair; pistol remains free for two-hand extension.
        const isShouldered = curWeapon.id !== 'pistol';
        const lateralSpan = isShouldered ? 0.1 : 0.22;
        const verticalSpan = isShouldered ? 0.04 : 0.055;
        const targetShiftX = nx * lateralSpan + gyroRef.current.x * (isShouldered ? 0.018 : 0.03);
        const targetShiftY = -ny * verticalSpan - gyroRef.current.y * (isShouldered ? 0.012 : 0.018);

        // True 3D crosshair look-vector so barrel points directly at left/center/right target!
        aimNdc.set(nx, -ny, 0.5);
        aimNdc.unproject(camera);
        aimTarget.subVectors(aimNdc, camera.position).normalize().multiplyScalar(3.4).add(camera.position);
        gunOrigin.set(
          rig.restPos.x + targetShiftX,
          rig.restPos.y + targetShiftY,
          rig.restPos.z
        );
        aimVec.subVectors(aimTarget, gunOrigin);
        const rawYaw = Math.atan2(-aimVec.x, -aimVec.z) - rig.restRot.y;
        const rawPitch = Math.atan2(aimVec.y, Math.hypot(aimVec.x, aimVec.z)) - rig.restRot.x;
        const targetYaw = Math.max(-0.88, Math.min(0.88, rawYaw - gyroRef.current.x * 0.08));
        const targetPitch = Math.max(-0.45, Math.min(0.45, rawPitch + gyroRef.current.y * 0.06));

        const lerpRate = Math.min(1, dt * 16);
        yawSmooth += (targetYaw - yawSmooth) * lerpRate;
        pitchSmooth += (targetPitch - pitchSmooth) * lerpRate;
        shiftXSmooth += (targetShiftX - shiftXSmooth) * lerpRate;
        shiftYSmooth += (targetShiftY - shiftYSmooth) * lerpRate;
        rollSmooth += (targetRoll - rollSmooth) * Math.min(1, dt * 10);

        // Breathing idle sway (steadier while locked onto a target)
        const breathX = Math.sin(elapsed * 1.45) * 0.0045 * lockDamp;
        const breathY = Math.sin(elapsed * 2.9) * 0.0038 * lockDamp;

        // Decay recoil smoothly
        s.recoilAmount = Math.max(0, s.recoilAmount - dt * 8.2);
        const r = s.recoilAmount;
        const recoilKickZ = r * (curWeapon.id === 'shotgun' ? 0.13 : curWeapon.id === 'sniper' || curWeapon.id === 'm24' ? 0.14 : 0.075);
        const recoilPitch = r * (curWeapon.id === 'shotgun' ? 0.17 : curWeapon.id === 'sniper' || curWeapon.id === 'm24' ? 0.18 : 0.085);
        const recoilYaw = (Math.random() - 0.5) * r * 0.012;

        // Multi-stage weapon-specific 3D reload choreography
        let relTiltX = 0;
        let relTiltY = 0;
        let relTiltZ = 0;
        let relDropY = 0;
        let magOffsetX = 0;
        let magOffsetY = 0;
        let magOffsetZ = 0;
        let magRotX = 0;
        let magRotZ = 0;
        let leftHandOffsetX = 0;
        let leftHandOffsetY = 0;
        let leftHandOffsetZ = 0;
        let leftHandRotX = 0;
        let leftHandRotZ = 0;
        let boltReloadPull = 0;
        let boltLiftAngle = 0;
        let topCoverAngle = 0;
        let beltOffsetX = 0;
        let beltOffsetY = 0;
        let beltVisible = true;
        let hkSlapRot = 0;
        let hkSlapPullZ = 0;
        let hammerAngle = 0;

        if (s.freshShotgunShell) {
          s.freshShotgunShell.visible = false;
        }

        const spawnReloadChamberSmoke = () => {
          if (s.reloadRackSmokeDone || !s.smokeTex) return;
          s.reloadRackSmokeDone = true;
          const ePos = new THREE.Vector3();
          rig.ejectionPort.getWorldPosition(ePos);
          const smMat = new THREE.SpriteMaterial({
            map: s.smokeTex,
            transparent: true,
            depthWrite: false,
            opacity: 0.42,
          });
          const sp = new THREE.Sprite(smMat);
          sp.position.copy(ePos);
          sp.scale.setScalar(0.055);
          scene.add(sp);
          s.smokeWisps.push({
            sprite: sp,
            vel: new THREE.Vector3(0.08 + (Math.random() - 0.5) * 0.08, 0.24, 0.04),
            age: 0,
            life: 0.55,
            startScale: 0.055,
            endScale: 0.19,
          });
        };

        const dropEmptyMag = (velXBias = -0.45) => {
          if (!rig.magazine || s.reloadDroppedOld) return;
          s.reloadDroppedOld = true;
          const magWorldPos = new THREE.Vector3();
          const magWorldQuat = new THREE.Quaternion();
          const magWorldScale = new THREE.Vector3();
          rig.magazine.updateWorldMatrix(true, false);
          rig.magazine.getWorldPosition(magWorldPos);
          rig.magazine.getWorldQuaternion(magWorldQuat);
          rig.magazine.getWorldScale(magWorldScale);

          const oldMagClone = rig.magazine.clone(true);
          oldMagClone.traverse((child) => {
            if (child.userData && child.userData.isMagRound) {
              child.visible = false;
            }
          });
          oldMagClone.position.copy(magWorldPos);
          oldMagClone.quaternion.copy(magWorldQuat);
          oldMagClone.scale.copy(magWorldScale);
          scene.add(oldMagClone);

          if (s.droppedMags.length >= 4) {
            const oldest = s.droppedMags.shift();
            if (oldest) scene.remove(oldest.group);
          }

          s.droppedMags.push({
            group: oldMagClone,
            vel: new THREE.Vector3(
              velXBias - Math.random() * 0.24,
              -0.65,
              0.22 + (Math.random() - 0.5) * 0.18
            ),
            rotVel: new THREE.Vector3(
              6.8 + Math.random() * 2.5,
              (Math.random() - 0.5) * 3.5,
              4.2 + Math.random() * 2.0
            ),
            age: 0,
            life: 1.05,
          });

          rig.magazine.visible = false;
        };

        if (reloadRef.current.reloading) {
          const p = Math.min(
            1,
            (performance.now() - reloadRef.current.startedAt) / Math.max(400, curWeapon.reloadMs)
          );
          const ease = (t: number) => t * t * (3 - 2 * t);

          if (curWeapon.id === 'shotgun') {
            // M870 tube-fed shotgun: cant open → eject spent red 12ga shells → load 2 fresh shells with distinct thumb pushes → crisp pump rack!
            if (p < 0.18) {
              const k = ease(p / 0.18);
              relTiltX = k * 0.26;
              relTiltZ = k * 0.42;
              relDropY = -k * 0.04;
              leftHandRotZ = -k * 0.22;
            } else if (p < 0.4) {
              relTiltX = 0.26;
              relTiltZ = 0.42;
              relDropY = -0.04;
              const shouldEject = (p >= 0.2 && s.reloadSgEjectCount < 1) || (p >= 0.32 && s.reloadSgEjectCount < 2);
              if (shouldEject && s.fxGeos && s.mats) {
                s.reloadSgEjectCount++;
                const ePos = new THREE.Vector3();
                rig.ejectionPort.getWorldPosition(ePos);
                const spentShell = createDetailedShellMesh('shotgun', s.fxGeos, s.mats);
                spentShell.position.copy(ePos);
                scene.add(spentShell);
                if (s.shells.length > 14) {
                  const oldest = s.shells.shift();
                  if (oldest) scene.remove(oldest.mesh);
                }
                s.shells.push({
                  mesh: spentShell,
                  vel: new THREE.Vector3(0.95 + Math.random() * 0.35, 0.25 + Math.random() * 0.25, 0.25),
                  rotVel: new THREE.Vector3(14, -18, 22),
                  age: 0,
                  life: 0.78,
                });
              }
              const k = ease((p - 0.18) / 0.22);
              leftHandOffsetX = k * 0.04;
              leftHandOffsetY = -k * 0.24;
              leftHandOffsetZ = k * 0.22;
              leftHandRotZ = -0.22;
            } else if (p < 0.76) {
              // Two sequential fresh red/brass 12ga shell pushes into bottom loading port
              const sub = (p - 0.4) / 0.36;
              const shellPhase = (sub * 2) % 1;
              const k = ease(shellPhase);
              const shellIdx = Math.floor(sub * 2);
              relTiltX = 0.26;
              relTiltZ = 0.42 * (1 - sub * 0.25);
              relDropY = -0.04 + Math.sin(k * Math.PI) * 0.012;
              leftHandOffsetX = 0.04 * (1 - k * 0.35);
              leftHandOffsetY = -0.24 * (1 - k) + Math.sin(k * Math.PI) * 0.055;
              leftHandOffsetZ = 0.22 * (1 - k * 0.25) + 0.06 * k;
              leftHandRotX = 0.18 * (1 - k);
              leftHandRotZ = -0.22 * (1 - sub * 0.3);
              if (s.freshShotgunShell && k < 0.9) {
                s.freshShotgunShell.visible = true;
                s.freshShotgunShell.position.set(
                  -0.02 * (1 - k),
                  -0.19 * (1 - k) - 0.052,
                  -0.14 - 0.095 * (1 - k)
                );
                s.freshShotgunShell.rotation.set(0.32 * (1 - k), 0, Math.PI / 2);
              }
              if (shellIdx === 1 && shellPhase > 0.78 && !s.reloadMagSlapped) {
                s.reloadMagSlapped = true;
                s.magSlapAmount = 0.78;
              }
            } else {
              const k = (p - 0.76) / 0.24;
              const settle = ease(k);
              relTiltX = 0.26 * (1 - settle);
              relTiltZ = 0.315 * (1 - settle);
              relDropY = -0.04 * (1 - settle);
              boltReloadPull = Math.sin(k * Math.PI) * 1.05;
              leftHandRotZ = -0.15 * (1 - settle);
              if (k > 0.55) spawnReloadChamberSmoke();
            }
          } else if (curWeapon.id === 'lmg') {
            // M249 SAW LMG: heavy cant → hinged top cover FLIPS OPEN 68° → drop empty OD drum → seat fresh drum → drape linked brass belt → SLAM cover shut → rack charging handle!
            if (p < 0.16) {
              const k = ease(p / 0.16);
              relTiltX = k * 0.18;
              relTiltZ = k * 0.28;
              relDropY = -k * 0.05;
              // Left hand reaches up to pop rear cover latch
              leftHandOffsetX = -k * 0.04;
              leftHandOffsetY = k * 0.14;
              leftHandOffsetZ = k * 0.34;
              leftHandRotX = -k * 0.22;
            } else if (p < 0.28) {
              const k = ease((p - 0.16) / 0.12);
              relTiltX = 0.18;
              relTiltZ = 0.28;
              relDropY = -0.05;
              topCoverAngle = k * 1.18; // flips cover up revealing brass pawls & steel tray!
              leftHandOffsetX = -0.04;
              leftHandOffsetY = 0.14 + k * 0.1;
              leftHandOffsetZ = 0.34 + k * 0.04;
              leftHandRotX = -0.22 - k * 0.18;
            } else if (p < 0.46) {
              const k = ease((p - 0.28) / 0.18);
              relTiltX = 0.18;
              relTiltZ = 0.28;
              relDropY = -0.05;
              topCoverAngle = 1.18;
              beltVisible = false;
              dropEmptyMag(-0.36);
              leftHandOffsetX = -0.04 - k * 0.05;
              leftHandOffsetY = 0.24 - k * 0.5;
              leftHandOffsetZ = 0.38 - k * 0.08;
              leftHandRotX = -0.4 * (1 - k);
            } else if (p < 0.68) {
              const k = ease((p - 0.46) / 0.22);
              relTiltX = 0.18;
              relTiltZ = 0.28 * (1 - k * 0.2);
              relDropY = -0.05;
              topCoverAngle = 1.18;
              if (rig.magazine) {
                rig.magazine.visible = true;
                rig.magRounds.forEach((rd) => { rd.visible = true; });
              }
              const arc = 1 - k;
              magOffsetX = -arc * 0.08;
              magOffsetY = -arc * 0.36;
              magOffsetZ = arc * 0.04;
              // Linked brass belt sweeps gracefully upward onto the open feed tray during second half
              const beltK = Math.max(0, Math.min(1, (k - 0.35) / 0.65));
              beltVisible = k > 0.35;
              beltOffsetX = -(1 - beltK) * 0.06;
              beltOffsetY = (1 - beltK) * 0.09;
              leftHandOffsetX = -0.09 * arc;
              leftHandOffsetY = -0.26 * arc + beltK * 0.12;
              leftHandOffsetZ = 0.3 + beltK * 0.05;
              if (p >= 0.65 && !s.reloadMagSlapped) {
                s.reloadMagSlapped = true;
                s.magSlapAmount = 0.85;
              }
            } else if (p < 0.82) {
              const k = ease((p - 0.68) / 0.14);
              relTiltX = 0.18;
              relTiltZ = 0.22;
              relDropY = -0.05 + k * 0.015;
              // Slam hinged top feed-tray cover SHUT with heavy recoil bump!
              topCoverAngle = 1.18 * (1 - k * k);
              leftHandOffsetX = -0.03 * (1 - k);
              leftHandOffsetY = 0.22 * (1 - k) + 0.06;
              leftHandOffsetZ = 0.34 * (1 - k) + 0.08;
              leftHandRotX = -0.2 * (1 - k);
              if (k > 0.92 && s.magSlapAmount < 0.45) {
                s.magSlapAmount = 1.05;
              }
            } else {
              const k = (p - 0.82) / 0.18;
              const settle = ease(k);
              relTiltX = 0.18 * (1 - settle);
              relTiltZ = 0.22 * (1 - settle);
              relDropY = -0.035 * (1 - settle);
              boltReloadPull = Math.sin(k * Math.PI) * 1.0;
              leftHandOffsetY = Math.sin(k * Math.PI) * 0.06;
              leftHandOffsetZ = Math.sin(k * Math.PI) * 0.12;
              if (k > 0.5) spawnReloadChamberSmoke();
            }
          } else if (curWeapon.id === 'm24' || curWeapon.id === 'sniper') {
            // M24 / AWP Precision Bolt-Action: lift bolt UP 64° → pull bolt BACK → drop empty box mag → insert fresh brass-topped mag → slap → slam bolt FORWARD & lock DOWN!
            if (p < 0.18) {
              const k = ease(p / 0.18);
              relTiltX = k * 0.2;
              relTiltZ = k * 0.3;
              relDropY = -k * 0.04;
              boltLiftAngle = k * 1.12;
            } else if (p < 0.3) {
              const k = ease((p - 0.18) / 0.12);
              relTiltX = 0.2;
              relTiltZ = 0.3;
              relDropY = -0.04;
              boltLiftAngle = 1.12;
              boltReloadPull = k * 0.92;
              leftHandOffsetY = -k * 0.1;
              leftHandOffsetZ = k * 0.1;
            } else if (p < 0.48) {
              const k = ease((p - 0.3) / 0.18);
              relTiltX = 0.22;
              relTiltZ = 0.32;
              relDropY = -0.045;
              boltLiftAngle = 1.12;
              boltReloadPull = 0.92;
              dropEmptyMag(-0.42);
              leftHandOffsetX = -k * 0.06;
              leftHandOffsetY = -0.1 - k * 0.24;
              leftHandOffsetZ = 0.1 + k * 0.1;
              leftHandRotZ = -k * 0.18;
            } else if (p < 0.74) {
              const k = ease((p - 0.48) / 0.26);
              relTiltX = 0.22;
              relTiltZ = 0.32 * (1 - k * 0.28);
              relDropY = -0.045;
              boltLiftAngle = 1.12;
              boltReloadPull = 0.92;
              if (rig.magazine) {
                rig.magazine.visible = true;
                rig.magRounds.forEach((rd) => { rd.visible = true; });
              }
              const arc = 1 - k;
              magOffsetX = -arc * 0.07;
              magOffsetY = -arc * 0.36;
              magOffsetZ = arc * 0.05;
              leftHandOffsetX = -arc * 0.06;
              leftHandOffsetY = -arc * 0.32;
              leftHandOffsetZ = arc * 0.2;
              leftHandRotZ = -arc * 0.18;
              if (p >= 0.71 && !s.reloadMagSlapped) {
                s.reloadMagSlapped = true;
                s.magSlapAmount = 0.92;
              }
            } else if (p < 0.88) {
              const k = ease((p - 0.74) / 0.14);
              relTiltX = 0.22 * (1 - k * 0.5);
              relTiltZ = 0.23 * (1 - k * 0.5);
              relDropY = -0.045 * (1 - k * 0.5);
              boltLiftAngle = 1.12;
              boltReloadPull = 0.92 * (1 - k);
              if (k > 0.65) spawnReloadChamberSmoke();
            } else {
              const k = ease((p - 0.88) / 0.12);
              relTiltX = 0.11 * (1 - k);
              relTiltZ = 0.115 * (1 - k);
              relDropY = -0.0225 * (1 - k);
              boltLiftAngle = 1.12 * (1 - k); // crisp bolt handle LOCK DOWN!
              boltReloadPull = 0;
            }
          } else if (curWeapon.id === 'rifle') {
            // AKM Assault Rifle: authentic rock-out curved banana mag → rock-in fresh mag → slap → over/under bolt carrier rack!
            if (p < 0.18) {
              const k = ease(p / 0.18);
              relTiltX = k * 0.25;
              relTiltZ = k * 0.38;
              relDropY = -k * 0.045;
              leftHandOffsetY = -k * 0.08;
              leftHandOffsetZ = k * 0.12;
            } else if (p < 0.44) {
              const k = ease((p - 0.18) / 0.26);
              relTiltX = 0.25;
              relTiltZ = 0.38;
              relDropY = -0.045;
              // Rock forward before detaching
              magRotX = k < 0.28 ? (k / 0.28) * 0.42 : 0.42;
              if (p >= 0.24) dropEmptyMag(-0.48);
              leftHandOffsetX = -k * 0.08;
              leftHandOffsetY = -0.08 - k * 0.24;
              leftHandOffsetZ = 0.12 + k * 0.1;
              leftHandRotZ = -k * 0.2;
            } else if (p < 0.74) {
              const k = ease((p - 0.44) / 0.3);
              relTiltX = 0.25;
              relTiltZ = 0.38 * (1 - k * 0.3);
              relDropY = -0.045;
              if (rig.magazine) {
                rig.magazine.visible = true;
                rig.magRounds.forEach((rd) => { rd.visible = true; });
              }
              const arc = 1 - k;
              magOffsetX = -arc * 0.08;
              magOffsetY = -arc * 0.35;
              magOffsetZ = -arc * 0.06;
              magRotX = arc * 0.46; // iconic AKM front-lip rock-and-lock!
              magRotZ = arc * 0.24;
              leftHandOffsetX = -arc * 0.08;
              leftHandOffsetY = -arc * 0.32;
              leftHandOffsetZ = arc * 0.22;
              leftHandRotZ = -arc * 0.2;
              if (p >= 0.71 && !s.reloadMagSlapped) {
                s.reloadMagSlapped = true;
                s.magSlapAmount = 1.0;
              }
            } else {
              const k = (p - 0.74) / 0.26;
              const settle = ease(k);
              relTiltX = 0.25 * (1 - settle);
              relTiltZ = 0.266 * (1 - settle);
              relDropY = -0.045 * (1 - settle);
              relTiltY = Math.sin(k * Math.PI) * 0.14;
              boltReloadPull = Math.sin(k * Math.PI) * 1.05;
              leftHandOffsetX = Math.sin(k * Math.PI) * 0.08;
              leftHandOffsetY = Math.sin(k * Math.PI) * 0.09;
              leftHandOffsetZ = Math.sin(k * Math.PI) * 0.14;
              if (k > 0.55) spawnReloadChamberSmoke();
            }
          } else if (curWeapon.id === 'smg') {
            // MP5A5 SMG: cant → drop empty translucent mag → insert fresh brass-filled mag → iconic left-hand "HK SLAP"!
            if (p < 0.18) {
              const k = ease(p / 0.18);
              relTiltX = k * 0.22;
              relTiltZ = k * 0.36;
              relDropY = -k * 0.042;
              leftHandOffsetY = -k * 0.06;
              leftHandOffsetZ = k * 0.1;
            } else if (p < 0.42) {
              const k = ease((p - 0.18) / 0.24);
              relTiltX = 0.22;
              relTiltZ = 0.36;
              relDropY = -0.042;
              hkSlapPullZ = 0.06;
              hkSlapRot = 0.45; // locked up in HK notch
              dropEmptyMag(-0.46);
              leftHandOffsetX = -k * 0.07;
              leftHandOffsetY = -0.06 - k * 0.24;
              leftHandOffsetZ = 0.1 + k * 0.08;
            } else if (p < 0.72) {
              const k = ease((p - 0.42) / 0.3);
              relTiltX = 0.22;
              relTiltZ = 0.36 * (1 - k * 0.28);
              relDropY = -0.042;
              hkSlapPullZ = 0.06;
              hkSlapRot = 0.45;
              if (rig.magazine) {
                rig.magazine.visible = true;
                rig.magRounds.forEach((rd) => { rd.visible = true; });
              }
              const arc = 1 - k;
              magOffsetX = -arc * 0.08;
              magOffsetY = -arc * 0.36;
              magOffsetZ = arc * 0.05;
              magRotZ = arc * 0.24;
              leftHandOffsetX = -arc * 0.07;
              leftHandOffsetY = -arc * 0.3;
              leftHandOffsetZ = arc * 0.18;
              if (p >= 0.69 && !s.reloadMagSlapped) {
                s.reloadMagSlapped = true;
                s.magSlapAmount = 0.92;
              }
            } else {
              // Iconic downward "HK SLAP" on the forward cocking tube handle!
              const k = (p - 0.72) / 0.28;
              const settle = ease(k);
              relTiltX = 0.22 * (1 - settle);
              relTiltZ = 0.26 * (1 - settle);
              relDropY = -0.042 * (1 - settle);
              const slapHit = k < 0.42 ? ease(k / 0.42) : 1;
              hkSlapPullZ = 0.06 * (1 - slapHit);
              hkSlapRot = 0.45 * (1 - slapHit) - Math.sin(Math.min(1, k * 1.4) * Math.PI) * 0.18;
              boltReloadPull = Math.sin(k * Math.PI) * 0.85;
              // Left hand sweeps up & slaps down onto charging handle
              leftHandOffsetX = -Math.sin(k * Math.PI) * 0.06;
              leftHandOffsetY = Math.sin(k * Math.PI) * 0.16;
              leftHandOffsetZ = -Math.sin(k * Math.PI) * 0.08;
              leftHandRotZ = -Math.sin(k * Math.PI) * 0.32;
              if (k > 0.42) spawnReloadChamberSmoke();
            }
          } else {
            // M9A4 Tactical Pistol: slide locks open → drop empty mag → angled grip insert → upward mag-slap → slide release slap & hammer cock!
            if (p < 0.19) {
              const k = ease(p / 0.19);
              relTiltX = k * 0.24;
              relTiltZ = k * 0.34;
              relDropY = -k * 0.045;
              boltReloadPull = k * 0.86; // slide locks back
              hammerAngle = -k * 0.45;
              leftHandOffsetY = -k * 0.06;
              leftHandOffsetZ = k * 0.08;
            } else if (p < 0.44) {
              const k = ease((p - 0.19) / 0.25);
              relTiltX = 0.24;
              relTiltZ = 0.34;
              relDropY = -0.045;
              boltReloadPull = 0.86;
              hammerAngle = -0.45;
              dropEmptyMag(-0.44);
              leftHandOffsetX = -k * 0.08;
              leftHandOffsetY = -0.06 - k * 0.24;
              leftHandOffsetZ = 0.08 + k * 0.1;
            } else if (p < 0.74) {
              const k = ease((p - 0.44) / 0.3);
              relTiltX = 0.24;
              relTiltZ = 0.34 * (1 - k * 0.3);
              relDropY = -0.045;
              boltReloadPull = 0.86;
              hammerAngle = -0.45;
              if (rig.magazine) {
                rig.magazine.visible = true;
                rig.magRounds.forEach((rd) => { rd.visible = true; });
              }
              const arc = 1 - k;
              magOffsetX = -arc * 0.08;
              magOffsetY = -arc * 0.38;
              magOffsetZ = arc * 0.1; // aligns nicely with 0.24 grip angle!
              magRotZ = arc * 0.24;
              leftHandOffsetX = -arc * 0.08;
              leftHandOffsetY = -arc * 0.3;
              leftHandOffsetZ = arc * 0.18;
              if (p >= 0.71 && !s.reloadMagSlapped) {
                s.reloadMagSlapped = true;
                s.magSlapAmount = 1.0;
              }
            } else {
              // Crisp overhand slide-release rack forward!
              const k = (p - 0.74) / 0.26;
              const settle = ease(k);
              relTiltX = 0.24 * (1 - settle);
              relTiltZ = 0.238 * (1 - settle);
              relDropY = -0.045 * (1 - settle);
              boltReloadPull = 0.86 * (1 - ease(Math.min(1, k * 1.4)));
              hammerAngle = -0.45 * (1 - settle * 0.6);
              leftHandOffsetY = Math.sin(k * Math.PI) * 0.1;
              leftHandOffsetZ = Math.sin(k * Math.PI) * 0.06;
              if (k > 0.5) spawnReloadChamberSmoke();
            }
          }
        } else {
          if (rig.magazine) {
            rig.magazine.visible = true;
            rig.magRounds.forEach((rd) => {
              rd.visible = true;
            });
          }
          if (rig.beltGroup) rig.beltGroup.visible = true;
        }

        // Decay tactile upward mag-slap bump on gunBody
        s.magSlapAmount = Math.max(0, s.magSlapAmount - dt * 9.5);
        const slap = s.magSlapAmount;
        rig.gunBody.position.set(0, slap * 0.032, -slap * 0.012);
        rig.gunBody.rotation.set(slap * 0.065, 0, -slap * 0.025);

        // Smooth stow/re-equip offset whenever aiming or throwing Boom (frag) or Gas (smoke)
        const tr = activeThrowRef.current;
        let gunStowAmt = 0;
        if (tr) {
          const tMs = Date.now() - tr.startedAtMs;
          const easeS = (v: number) => {
            const c = Math.max(0, Math.min(1, v));
            return c * c * (3 - 2 * c);
          };
          if (tr.mode === 'aim') {
            gunStowAmt = easeS(tMs / 200);
          } else if (tr.mode === 'release') {
            const reEquipStart = Math.max(tr.releaseMs + 220, tr.totalMs - 320);
            if (tMs < reEquipStart) {
              gunStowAmt = 1;
            } else if (tMs < tr.totalMs) {
              gunStowAmt = 1 - easeS((tMs - reEquipStart) / Math.max(1, tr.totalMs - reEquipStart));
            }
          } else {
            const stowInEnd = 220;
            const reEquipStart = Math.max(tr.releaseMs + 280, tr.totalMs - 340);
            if (tMs >= 0 && tMs < stowInEnd) {
              gunStowAmt = easeS(tMs / stowInEnd);
            } else if (tMs >= stowInEnd && tMs < reEquipStart) {
              gunStowAmt = 1;
            } else if (tMs >= reEquipStart && tMs < tr.totalMs) {
              gunStowAmt = 1 - easeS((tMs - reEquipStart) / Math.max(1, tr.totalMs - reEquipStart));
            }
          }
        }

        // Clamp Y so forearms and shouldered buttstocks never lift out of their shoulder pocket!
        const maxLiftY = isShouldered ? 0.036 : 0.06;
        const finalY = Math.max(
          rig.restPos.y - 0.09,
          Math.min(rig.restPos.y + maxLiftY, rig.restPos.y + shiftYSmooth + breathY + relDropY)
        );
        // Subtle extra shoulder tuck when aiming hard left so the rear stock never peeks into view
        const shoulderTuckZ = isShouldered ? Math.max(0, -nx) * 0.045 : 0;
        rig.root.visible = gunStowAmt < 0.96;
        rig.root.position.set(
          rig.restPos.x + shiftXSmooth + breathX + gunStowAmt * 0.14,
          finalY - gunStowAmt * 0.78,
          rig.restPos.z + recoilKickZ + shoulderTuckZ + gunStowAmt * 0.22
        );
        rig.root.rotation.set(
          rig.restRot.x + pitchSmooth + recoilPitch + relTiltX - gunStowAmt * 0.56,
          rig.restRot.y + yawSmooth + recoilYaw + relTiltY,
          rig.restRot.z + rollSmooth + relTiltZ + gunStowAmt * 0.24
        );

        // Animated reciprocating slide / charging bolt / shotgun pump / sniper bolt cycle
        if (s.pumpTimer > 0) {
          s.pumpTimer = Math.max(0, s.pumpTimer - dt);
        }
        const pumpCycle = s.pumpTimer > 0 ? Math.sin((1 - s.pumpTimer / 0.34) * Math.PI) : 0;

        if (s.boltTimer > 0) {
          s.boltTimer = Math.max(0, s.boltTimer - dt);
        }
        let shotBoltLift = 0;
        let shotBoltPull = 0;
        if (s.boltTimer > 0 && (curWeapon.id === 'm24' || curWeapon.id === 'sniper')) {
          const bt = 1 - s.boltTimer / 0.44;
          if (bt < 0.22) {
            shotBoltLift = bt / 0.22;
          } else if (bt < 0.55) {
            shotBoltLift = 1;
            shotBoltPull = (bt - 0.22) / 0.33;
          } else if (bt < 0.82) {
            shotBoltLift = 1;
            shotBoltPull = 1 - (bt - 0.55) / 0.27;
          } else {
            shotBoltLift = 1 - (bt - 0.82) / 0.18;
          }
        }

        if (rig.slideOrBolt) {
          const kick =
            curWeapon.id === 'shotgun'
              ? Math.max(pumpCycle, boltReloadPull) * rig.slideKickDist
              : curWeapon.id === 'm24' || curWeapon.id === 'sniper'
              ? Math.max(shotBoltPull, boltReloadPull) * rig.slideKickDist
              : Math.max(Math.min(1, r), boltReloadPull) * rig.slideKickDist;
          rig.slideOrBolt.position.z = kick;
          if (curWeapon.id === 'shotgun') {
            rig.leftArmGroup.position.set(leftHandOffsetX, leftHandOffsetY, leftHandOffsetZ + kick);
          } else {
            rig.leftArmGroup.position.set(leftHandOffsetX, leftHandOffsetY, leftHandOffsetZ);
          }
        } else {
          rig.leftArmGroup.position.set(leftHandOffsetX, leftHandOffsetY, leftHandOffsetZ);
        }
        rig.leftArmGroup.rotation.set(leftHandRotX, 0, leftHandRotZ);

        if (rig.boltHandlePivot) {
          rig.boltHandlePivot.rotation.z = Math.max(boltLiftAngle, shotBoltLift * 1.12);
        }
        if (rig.topCoverPivot) {
          rig.topCoverPivot.rotation.x = topCoverAngle;
        }
        if (rig.beltGroup) {
          rig.beltGroup.visible = beltVisible;
          rig.beltGroup.position.set(beltOffsetX, beltOffsetY, 0);
          rig.beltGroup.rotation.z = -r * 0.08;
        }
        if (rig.hkSlapHandle) {
          rig.hkSlapHandle.position.z = -0.39 + hkSlapPullZ;
          rig.hkSlapHandle.rotation.z = hkSlapRot;
        }
        if (rig.hammerPivot) {
          rig.hammerPivot.rotation.x = Math.min(hammerAngle, -r * 0.65);
        }

        if (rig.magazine) {
          rig.magazine.position.set(magOffsetX, magOffsetY, magOffsetZ);
          rig.magazine.rotation.set(magRotX, 0, magRotZ);
        }

        // Physical trigger-finger squeeze inward onto the steel trigger blade on every shot
        if (rig.triggerFingerGroup) {
          rig.triggerFingerGroup.rotation.y = Math.min(0.16, r * 0.14);
        }

        // Live sweeping orange second hand on the left tactical field wristwatch
        if (rig.watchSecondHand) {
          const secs = Date.now() / 1000;
          rig.watchSecondHand.rotation.y = -(secs % 60) * ((Math.PI * 2) / 60);
        }
      }

      // Dynamic 3D muzzle flash fade + real PointLight bounce onto steel/wood/gloves
      if (s.flashTimer > 0) {
        s.flashTimer = Math.max(0, s.flashTimer - dt);
        const intensity = Math.min(1, s.flashTimer / 0.085);
        if (s.flashGroup) s.flashGroup.visible = true;
        if (s.flashLight) s.flashLight.intensity = intensity * 9.5;
      } else {
        if (s.flashGroup) s.flashGroup.visible = false;
        if (s.flashLight) s.flashLight.intensity = 0;
      }

      // Update tumbling 3D composite ejected shell casings under gravity
      for (let i = s.shells.length - 1; i >= 0; i--) {
        const sh = s.shells[i];
        sh.age += dt;
        if (sh.age >= sh.life) {
          scene.remove(sh.mesh);
          s.shells.splice(i, 1);
          continue;
        }
        sh.vel.y -= 9.8 * dt;
        sh.mesh.position.addScaledVector(sh.vel, dt);
        sh.mesh.rotation.x += sh.rotVel.x * dt;
        sh.mesh.rotation.y += sh.rotVel.y * dt;
        sh.mesh.rotation.z += sh.rotVel.z * dt;
      }

      // Update tumbling EMPTY dropped magazines falling off-screen under gravity
      for (let i = s.droppedMags.length - 1; i >= 0; i--) {
        const dm = s.droppedMags[i];
        dm.age += dt;
        if (dm.age >= dm.life) {
          scene.remove(dm.group);
          s.droppedMags.splice(i, 1);
          continue;
        }
        dm.vel.y -= 8.4 * dt;
        dm.group.position.addScaledVector(dm.vel, dt);
        dm.group.rotation.x += dm.rotVel.x * dt;
        dm.group.rotation.y += dm.rotVel.y * dt;
        dm.group.rotation.z += dm.rotVel.z * dt;
      }

      // Update detailed 3D flying bullet/tracer projectiles
      for (let i = s.bullets.length - 1; i >= 0; i--) {
        const b = s.bullets[i];
        b.age += dt;
        if (b.age >= b.life) {
          scene.remove(b.group);
          b.mats.forEach((m) => m.dispose());
          s.bullets.splice(i, 1);
          continue;
        }
        b.group.position.addScaledVector(b.vel, dt);
        const fade = Math.max(0, 1 - b.age / b.life);
        b.mats.forEach((m, idx) => {
          m.opacity = fade * (idx === 0 ? 0.98 : idx === 1 ? 0.78 : 0.25);
        });
      }

      // Update muzzle brake sparks under gravity
      for (let i = s.sparks.length - 1; i >= 0; i--) {
        const sp = s.sparks[i];
        sp.age += dt;
        if (sp.age >= sp.life) {
          scene.remove(sp.mesh);
          sp.mat.dispose();
          s.sparks.splice(i, 1);
          continue;
        }
        sp.vel.y -= 9.5 * dt;
        sp.mesh.position.addScaledVector(sp.vel, dt);
        sp.mat.opacity = (1 - sp.age / sp.life) * 0.95;
      }

      // Update supersonic Mach shock rings (M24 / AWP)
      for (let i = s.machRings.length - 1; i >= 0; i--) {
        const mr = s.machRings[i];
        mr.age += dt;
        if (mr.age < 0) {
          mr.mesh.visible = false;
          continue;
        }
        mr.mesh.visible = true;
        if (mr.age >= mr.life) {
          scene.remove(mr.mesh);
          mr.mat.dispose();
          s.machRings.splice(i, 1);
          continue;
        }
        const t = mr.age / mr.life;
        const sc = mr.startScale + (mr.endScale - mr.startScale) * t;
        mr.mesh.scale.set(sc, sc, 1);
        mr.mat.opacity = (1 - t) * (1 - t) * 0.72;
      }

      // Subtle aim-reactive specular light glide across beveled steel, watch & brass!
      if (s.keyLight) {
        const lnx = (aimRef.current.x - 50) / 50;
        const lny = (aimRef.current.y - 50) / 50;
        s.keyLight.position.set(-1.8 + lnx * 0.9, 2.6 - lny * 0.6, 2.4);
      }

      // Update drifting translucent gunsmoke wisps
      for (let i = s.smokeWisps.length - 1; i >= 0; i--) {
        const w = s.smokeWisps[i];
        w.age += dt;
        if (w.age >= w.life) {
          scene.remove(w.sprite);
          w.sprite.material.dispose();
          s.smokeWisps.splice(i, 1);
          continue;
        }
        const t = w.age / w.life;
        w.sprite.position.addScaledVector(w.vel, dt);
        w.vel.multiplyScalar(1 - dt * 1.6);
        const sc = w.startScale + (w.endScale - w.startScale) * t;
        w.sprite.scale.setScalar(sc);
        w.sprite.material.opacity = (1 - t) * (1 - t) * 0.48;
      }

      // Single realistic 3D throwing hand animation (interactive aim-hold -> pin-pull -> wind-up -> release -> follow-through)
      const thRig = s.throwRig;
      if (thRig) {
        const tr = activeThrowRef.current;
        if (!tr) {
          thRig.root.visible = false;
        } else {
          const tMs = Date.now() - tr.startedAtMs;
          const ease = (v: number) => {
            const c = Math.max(0, Math.min(1, v));
            return c * c * (3 - 2 * c);
          };
          const isFrag = tr.kind === 'frag';
          const isAimMode = tr.mode === 'aim';
          const isReleaseMode = tr.mode === 'release';

          // Aim tracking so the hand visually points toward wherever the player drags their finger
          const anx = (aimRef.current.x - 50) / 50;
          const any = (aimRef.current.y - 50) / 50;

          let hx = 0.24 + anx * 0.14;
          let hy = -0.14 - any * 0.06;
          let hz = -0.58;
          let rx = 0.14 - any * 0.16;
          let ry = -0.16 - anx * 0.26;
          let rz = 0.08 - anx * 0.12;
          let fingerOpen = 0;

          const handEndMs = isAimMode ? Infinity : Math.min(tr.totalMs, tr.releaseMs + 370);
          const minShowMs = isReleaseMode ? 0 : 60;

          if (tMs < minShowMs || tMs > handEndMs) {
            thRig.root.visible = false;
          } else {
            thRig.root.visible = true;
            const released = !isAimMode && tMs >= tr.releaseMs;
            thRig.fragProp.visible = isFrag && !released;
            thRig.smokeProp.visible = !isFrag && !released;

            if (isAimMode) {
              // Raise single hand up smoothly and HOLD aiming pose following user drag!
              const raiseEnd = 240;
              if (tMs < raiseEnd) {
                const k = ease((tMs - 60) / Math.max(1, raiseEnd - 60));
                hy = -0.68 + (hy + 0.68) * k;
                hz = -0.44 + (hz + 0.44) * k;
                rx = -0.45 + (rx + 0.45) * k;
                rz = 0.34 + (rz - 0.34) * k;
              } else {
                // Subtle living breathing sway while player drags finger to pick landing target
                hy += Math.sin(tMs * 0.008) * 0.007;
                rx += Math.sin(tMs * 0.006) * 0.015;
              }
            } else {
              const raiseEnd = isReleaseMode ? 0 : 330;
              const windStart = isReleaseMode ? 40 : Math.max(raiseEnd, tr.releaseMs - 170);
              const throwStart = Math.max(windStart + 20, tr.releaseMs - 70);
              const followEnd = Math.min(handEndMs, tr.releaseMs + 150);

              if (!isReleaseMode && tMs < raiseEnd) {
                const k = ease((tMs - 60) / Math.max(1, raiseEnd - 60));
                hy = -0.68 + (hy + 0.68) * k;
                hz = -0.44 + (hz + 0.44) * k;
                rx = -0.45 + (rx + 0.45) * k;
                rz = 0.34 + (rz - 0.34) * k;
              } else if (tMs < windStart) {
                hy += Math.sin(tMs * 0.012) * 0.008;
              } else if (tMs < throwStart) {
                const k = ease((tMs - windStart) / Math.max(1, throwStart - windStart));
                hx += k * 0.09;
                hy += k * 0.13;
                hz += k * 0.14;
                rx += k * 0.38;
                ry -= k * 0.22;
                rz -= k * 0.22;
              } else if (tMs < followEnd) {
                const k = ease((tMs - throwStart) / Math.max(1, followEnd - throwStart));
                const wx = hx + 0.09;
                const wy = hy + 0.13;
                const wz = hz + 0.14;
                hx = wx - k * 0.22;
                hy = wy - k * 0.32;
                hz = wz - k * 0.34;
                rx = rx + 0.38 - k * 1.12;
                ry = ry - 0.22 + k * 0.32;
                rz = rz - 0.22 + k * 0.44;
                fingerOpen = released ? Math.min(1, (tMs - tr.releaseMs) / 90) : 0;
              } else {
                const k = ease((tMs - followEnd) / Math.max(1, handEndMs - followEnd));
                hx = hx + 0.09 - 0.22;
                hy = hy + 0.13 - 0.32 - k * 0.56;
                hz = hz + 0.14 - 0.34 + k * 0.16;
                rx = rx + 0.38 - 1.12 - k * 0.28;
                ry = ry - 0.22 + 0.32;
                rz = rz - 0.22 + 0.44 + k * 0.18;
                fingerOpen = 1 - k * 0.35;
              }
            }

            thRig.root.position.set(hx, hy, hz);
            thRig.root.rotation.set(rx, ry, rz);

            // Animated pull-pin tug (stays seated while aiming, pulls cleanly upon release!)
            const pinPull = isAimMode
              ? 0
              : Math.max(0, Math.min(1, (tMs - (isReleaseMode ? 20 : 280)) / 130));
            const pinObj = isFrag ? thRig.fragPin : thRig.smokePin;
            pinObj.position.set(
              (isFrag ? -0.026 : -0.032) - pinPull * 0.065,
              (isFrag ? 0.081 : 0.085) + pinPull * 0.025,
              0.004 + pinPull * 0.02
            );
            pinObj.rotation.set(pinPull * 0.5, 0, pinPull * 0.8);
            if (isFrag) {
              const hotBlink = isAimMode
                ? Math.floor(tMs / 320) % 2 === 0
                : tMs > 40 && Math.floor(tMs / 90) % 2 === 0;
              thRig.fragLedMat.color.setHex(hotBlink ? 0xef4444 : 0xf59e0b);
            }

            // Open gloved fingers smoothly as grenade/canister leaves hand
            const baseCurls = [0.88, 0.94, 0.96, 1.0];
            thRig.fingerPivots.forEach((fp, i) => {
              fp.rotation.x = -(baseCurls[i] * (1 - fingerOpen * 0.72));
            });
            thRig.thumbPivot.rotation.x = -0.35 + fingerOpen * 0.28;
          }
        }
      }

      renderer.render(scene, camera);

      if (disposed) return;
      if (isSoftwareGl) {
        swTimerId = window.setTimeout(() => {
          rafId = requestAnimationFrame(stepFrame);
        }, 70);
      } else {
        rafId = requestAnimationFrame(stepFrame);
      }
    };

    rafId = requestAnimationFrame(stepFrame);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (swTimerId !== null) clearTimeout(swTimerId);
      window.removeEventListener('resize', onResize);

      s.shells.forEach((sh) => scene.remove(sh.mesh));
      s.shells = [];
      s.droppedMags.forEach((dm) => scene.remove(dm.group));
      s.droppedMags = [];
      s.bullets.forEach((b) => {
        scene.remove(b.group);
        b.mats.forEach((m) => m.dispose());
      });
      s.bullets = [];
      s.sparks.forEach((sp) => {
        scene.remove(sp.mesh);
        sp.mat.dispose();
      });
      s.sparks = [];
      s.machRings.forEach((mr) => {
        scene.remove(mr.mesh);
        mr.mat.dispose();
      });
      s.machRings = [];
      s.smokeWisps.forEach((w) => {
        scene.remove(w.sprite);
        w.sprite.material.dispose();
      });
      s.smokeWisps = [];

      if (s.freshShotgunShell && s.freshShotgunShell.parent) {
        s.freshShotgunShell.parent.remove(s.freshShotgunShell);
      }
      s.freshShotgunShell = null;

      if (s.flashGroup) {
        s.flashGroup.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            if (obj.material instanceof THREE.Material) obj.material.dispose();
          }
        });
        s.flashGroup = null;
      }
      if (s.rig) {
        scene.remove(s.rig.root);
        s.rig.dispose();
        s.rig = null;
      }
      if (s.throwRig) {
        scene.remove(s.throwRig.root);
        s.throwRig.dispose();
        s.throwRig = null;
      }
      s.flashTexWarm?.dispose();
      s.flashTexCool?.dispose();
      s.coneTexWarm?.dispose();
      s.coneTexCool?.dispose();
      s.smokeTex?.dispose();
      if (s.fxGeos) {
        disposeSharedFxGeos(s.fxGeos);
        s.fxGeos = null;
      }
      s.keyLight = null;
      mats.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
      s.scene = null;
      s.camera = null;
      s.mats = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lowAmmoThreshold = Math.max(2, Math.ceil(weapon.magSize * 0.25));
  const isLowAmmo = !reloading && ammo > 0 && ammo <= lowAmmoThreshold;
  const isEmpty = !reloading && ammo <= 0;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[22] overflow-hidden select-none"
    >
      <div ref={hostRef} className="pointer-events-none h-full w-full" />

      {(isLowAmmo || isEmpty || reloading) && (
        <div
          className={`pointer-events-none absolute bottom-[68px] right-4 z-30 rounded border bg-[#090C12]/88 px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase tracking-wider shadow-lg ${
            reloading
              ? 'border-[#38BDF8] text-[#7DD3FC]'
              : isEmpty
              ? 'border-[#EF4444] text-[#FCA5A5]'
              : 'border-[#FACC15] text-[#FDE047]'
          }`}
        >
          {reloading ? 'RELOAD' : isEmpty ? 'EMPTY' : 'LOW AMMO'}
        </div>
      )}
    </div>
  );
}
