import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PvpWeaponSpec } from '../lib/pvpWeapons';
import { createGunMaterials, GunMaterialLib } from '../lib/fpGun3dMaterials';
import { buildWeaponRig3D, WeaponRig3D } from '../lib/fpGun3dModels';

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
}

interface EjectedShell {
  mesh: THREE.Mesh;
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
}: FirstPersonGunHandProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  // Latest React props mirrored into refs so the WebGL render loop never restarts on every frame
  const aimRef = useRef({ x: aimXPct, y: aimYPct, locked: targetLocked });
  const weaponRef = useRef(weapon);
  const reloadRef = useRef({ reloading, reloadKey, startedAt: 0 });
  const gyroRef = useRef({ x: 0, y: 0 });

  // Live imperative handles shared between weapon rebuild effect and render loop
  const stateRef = useRef<{
    scene: THREE.Scene | null;
    mats: GunMaterialLib | null;
    rig: WeaponRig3D | null;
    flashGroup: THREE.Group | null;
    flashLight: THREE.PointLight | null;
    flashTexWarm: THREE.CanvasTexture | null;
    flashTexCool: THREE.CanvasTexture | null;
    coneTexWarm: THREE.CanvasTexture | null;
    coneTexCool: THREE.CanvasTexture | null;
    smokeTex: THREE.CanvasTexture | null;
    shellGeo: THREE.CylinderGeometry | null;
    keyLight: THREE.DirectionalLight | null;
    shells: EjectedShell[];
    smokeWisps: SmokeWisp[];
    recoilAmount: number;
    flashTimer: number;
    pumpTimer: number;
    lastFireCount: number;
    lastReloadKey: number;
  }>({
    scene: null,
    mats: null,
    rig: null,
    flashGroup: null,
    flashLight: null,
    flashTexWarm: null,
    flashTexCool: null,
    coneTexWarm: null,
    coneTexCool: null,
    smokeTex: null,
    shellGeo: null,
    keyLight: null,
    shells: [],
    smokeWisps: [],
    recoilAmount: 0,
    flashTimer: 0,
    pumpTimer: 0,
    lastFireCount: fireCount,
    lastReloadKey: reloadKey,
  });

  // Sync volatile props into refs cleanly
  aimRef.current.x = aimXPct;
  aimRef.current.y = aimYPct;
  aimRef.current.locked = targetLocked;
  weaponRef.current = weapon;

  if (reloading && reloadKey !== stateRef.current.lastReloadKey) {
    stateRef.current.lastReloadKey = reloadKey;
    reloadRef.current = { reloading: true, reloadKey, startedAt: performance.now() };
  } else if (reloading && !reloadRef.current.reloading) {
    reloadRef.current = { reloading: true, reloadKey, startedAt: performance.now() };
  } else if (!reloading && reloadRef.current.reloading) {
    reloadRef.current.reloading = false;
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
      s.scene.remove(s.rig.root);
      s.rig.dispose();
      s.rig = null;
    }

    const rig = buildWeaponRig3D(targetWeapon.id, s.mats);
    s.scene.add(rig.root);
    s.rig = rig;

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
    }

    if (s.flashGroup) {
      s.flashGroup.visible = true;
      s.flashGroup.rotation.z = Math.random() * Math.PI * 2;
      const sc = 0.9 + Math.random() * 0.32;
      s.flashGroup.scale.set(sc, sc, sc);
    }

    // Spawn real 3D ejected brass or red 12ga shell from the weapon's ejection port
    if (s.scene && s.rig && s.mats && s.shellGeo) {
      const worldPos = new THREE.Vector3();
      s.rig.ejectionPort.getWorldPosition(worldPos);
      const isShotgun = w.id === 'shotgun';
      const shellMat = isShotgun ? s.mats.shellRed : s.mats.brass;
      const shellMesh = new THREE.Mesh(s.shellGeo, shellMat);
      shellMesh.scale.set(isShotgun ? 1.55 : 0.9, isShotgun ? 1.65 : 1.0, isShotgun ? 1.55 : 0.9);
      shellMesh.position.copy(worldPos);
      s.scene.add(shellMesh);

      // Keep active shell pool bounded for smooth mobile FPS
      if (s.shells.length > 14) {
        const oldest = s.shells.shift();
        if (oldest) s.scene.remove(oldest.mesh);
      }

      s.shells.push({
        mesh: shellMesh,
        vel: new THREE.Vector3(
          1.45 + Math.random() * 0.65,
          1.15 + Math.random() * 0.55,
          0.35 + (Math.random() - 0.5) * 0.45
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 26,
          (Math.random() - 0.5) * 22,
          18 + Math.random() * 14
        ),
        age: 0,
        life: 0.68,
      });

      // Spawn drifting translucent gunsmoke wisps at muzzle tip & ejection port
      if (s.smokeTex) {
        const muzzleWorld = new THREE.Vector3();
        s.rig.muzzleTip.getWorldPosition(muzzleWorld);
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
        spawnWisp(muzzleWorld, w.id === 'shotgun' ? 0.16 : 0.11, 0.85);
        spawnWisp(worldPos, 0.065, 0.62);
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
    s.mats = mats;
    s.keyLight = keyLight;
    s.flashTexWarm = createMuzzleFlashTexture(false);
    s.flashTexCool = createMuzzleFlashTexture(true);
    s.coneTexWarm = createMuzzleConeTexture(false);
    s.coneTexCool = createMuzzleConeTexture(true);
    s.smokeTex = createSmokeTexture();
    s.shellGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.036, 10);

    rebuildRig(weaponRef.current);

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

    const stepFrame = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      elapsed += dt;

      const rig = s.rig;
      const curWeapon = weaponRef.current;

      if (rig) {
        const nx = (aimRef.current.x - 50) / 50; // -1..1
        const ny = (aimRef.current.y - 50) / 50; // -1..1
        const lockDamp = aimRef.current.locked ? 0.55 : 1.0;

        // Swipe velocity bank (subtle wrist roll following drag momentum)
        const dx = aimRef.current.x - prevAimX;
        prevAimX = aimRef.current.x;
        const targetRoll = Math.max(-0.08, Math.min(0.08, -dx * 0.008));

        // 3D barrel tracks aim point (negative-Z points at crosshair: +yaw swings left, +pitch tilts up)
        const targetYaw = -nx * 0.44 - gyroRef.current.x * 0.09;
        const targetPitch = -ny * 0.28 + gyroRef.current.y * 0.07;

        // Gentle clamped lateral/vertical parallax so forearms stay strictly past bottom edge
        const targetShiftX = nx * 0.095 + gyroRef.current.x * 0.025;
        const targetShiftY = -ny * 0.045 - gyroRef.current.y * 0.018;

        const lerpRate = Math.min(1, dt * 14);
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

        // Multi-stage 3D reload choreography
        let relTiltX = 0;
        let relTiltZ = 0;
        let relDropY = 0;
        let magOffsetY = 0;
        let leftHandOffsetY = 0;
        let leftHandOffsetZ = 0;
        let boltReloadPull = 0;

        if (reloadRef.current.reloading) {
          const p = Math.min(
            1,
            (performance.now() - reloadRef.current.startedAt) / Math.max(400, curWeapon.reloadMs)
          );
          const ease = (t: number) => t * t * (3 - 2 * t);

          if (p < 0.22) {
            // Tilt gun up & slightly inward to expose magwell
            const k = ease(p / 0.22);
            relTiltX = k * 0.22;
            relTiltZ = k * 0.34;
            relDropY = -k * 0.045;
          } else if (p < 0.52) {
            // Drop old magazine down with left gloved hand
            const k = ease((p - 0.22) / 0.3);
            relTiltX = 0.22;
            relTiltZ = 0.34;
            relDropY = -0.045;
            magOffsetY = -k * 0.36;
            leftHandOffsetY = -k * 0.22;
            leftHandOffsetZ = k * 0.12;
          } else if (p < 0.78) {
            // Bring fresh magazine firmly back up into receiver
            const k = ease((p - 0.52) / 0.26);
            relTiltX = 0.22;
            relTiltZ = 0.34 * (1 - k * 0.35);
            relDropY = -0.045;
            magOffsetY = -(1 - k) * 0.36;
            leftHandOffsetY = -(1 - k) * 0.22;
            leftHandOffsetZ = (1 - k) * 0.12;
          } else {
            // Rack slide/bolt/pump & settle smoothly back on target
            const k = (p - 0.78) / 0.22;
            const settle = ease(k);
            relTiltX = 0.22 * (1 - settle);
            relTiltZ = 0.22 * (1 - settle);
            relDropY = -0.045 * (1 - settle);
            boltReloadPull = Math.sin(k * Math.PI) * 0.95;
          }
        }

        // Clamp Y so the forearms can NEVER rise up to expose their rear anchor!
        const finalY = Math.max(
          rig.restPos.y - 0.09,
          Math.min(rig.restPos.y + 0.06, rig.restPos.y + shiftYSmooth + breathY + relDropY)
        );
        rig.root.position.set(
          rig.restPos.x + shiftXSmooth + breathX,
          finalY,
          rig.restPos.z + recoilKickZ
        );
        rig.root.rotation.set(
          rig.restRot.x + pitchSmooth + recoilPitch + relTiltX,
          rig.restRot.y + yawSmooth + recoilYaw,
          rig.restRot.z + rollSmooth + relTiltZ
        );

        // Animated reciprocating slide / charging bolt / shotgun pump
        if (s.pumpTimer > 0) {
          s.pumpTimer = Math.max(0, s.pumpTimer - dt);
        }
        const pumpCycle = s.pumpTimer > 0 ? Math.sin((1 - s.pumpTimer / 0.34) * Math.PI) : 0;

        if (rig.slideOrBolt) {
          const kick =
            curWeapon.id === 'shotgun'
              ? Math.max(pumpCycle, boltReloadPull) * rig.slideKickDist
              : Math.max(Math.min(1, r), boltReloadPull) * rig.slideKickDist;
          rig.slideOrBolt.position.z = kick;
          if (curWeapon.id === 'shotgun') {
            rig.leftArmGroup.position.set(0, leftHandOffsetY, leftHandOffsetZ + kick);
          } else {
            rig.leftArmGroup.position.set(0, leftHandOffsetY, leftHandOffsetZ);
          }
        } else {
          rig.leftArmGroup.position.set(0, leftHandOffsetY, leftHandOffsetZ);
        }

        if (rig.magazine) {
          rig.magazine.position.y = magOffsetY;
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

      // Update tumbling 3D ejected shell casings under gravity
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
      s.smokeWisps.forEach((w) => {
        scene.remove(w.sprite);
        w.sprite.material.dispose();
      });
      s.smokeWisps = [];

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
      s.flashTexWarm?.dispose();
      s.flashTexCool?.dispose();
      s.coneTexWarm?.dispose();
      s.coneTexCool?.dispose();
      s.smokeTex?.dispose();
      s.shellGeo?.dispose();
      s.keyLight = null;
      mats.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
      s.scene = null;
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
      className="pointer-events-none fixed inset-0 z-[22] h-dvh w-screen overflow-hidden select-none"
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
