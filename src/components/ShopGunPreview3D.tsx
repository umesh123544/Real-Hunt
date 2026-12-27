import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PvpWeaponId } from '../lib/pvpWeapons';
import { createGunMaterials, GunMaterialLib } from '../lib/fpGun3dMaterials';
import { buildWeaponRig3D, WeaponRig3D } from '../lib/fpGun3dModels';

interface ShopGunPreview3DProps {
  weaponId: PvpWeaponId;
  className?: string;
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

function makePedestalTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  const bg = ctx.createRadialGradient(cx, cy, 24, cx, cy, size * 0.5);
  bg.addColorStop(0, '#1f293b');
  bg.addColorStop(0.55, '#111827');
  bg.addColorStop(0.88, '#0b0f1a');
  bg.addColorStop(1, '#1e293b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Fine concentric lathe rings
  for (let r = 36; r < 248; r += 10) {
    ctx.strokeStyle = r % 40 === 0 ? 'rgba(148,163,184,0.22)' : 'rgba(255,255,255,0.04)';
    ctx.lineWidth = r % 40 === 0 ? 1.5 : 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Degree tick marks around outer rim
  for (let i = 0; i < 72; i++) {
    const ang = (i / 72) * Math.PI * 2;
    const major = i % 6 === 0;
    const r1 = major ? 210 : 222;
    const r2 = 240;
    ctx.strokeStyle = major ? 'rgba(251,191,36,0.68)' : 'rgba(148,163,184,0.36)';
    ctx.lineWidth = major ? 2.4 : 1.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
    ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds standing caliber-matched 3D brass cartridges / red shotgun hulls
 * beside the weapon on the Gunsmith showcase pedestal.
 */
function buildAmmoDisplay(
  weaponId: PvpWeaponId,
  mats: GunMaterialLib,
  posX: number,
  posY: number,
  posZ: number
): THREE.Group {
  const g = new THREE.Group();
  const isShotgun = weaponId === 'shotgun';
  const isSniper = weaponId === 'sniper' || weaponId === 'm24';
  const isPistol = weaponId === 'pistol' || weaponId === 'smg';

  const count = isShotgun ? 2 : isPistol ? 3 : 2;
  const scale = isSniper ? 1.25 : isShotgun ? 1.1 : isPistol ? 0.85 : 1.02;

  for (let i = 0; i < count; i++) {
    const round = new THREE.Group();
    const ox = (i - (count - 1) / 2) * (isShotgun ? 0.044 : 0.031) * scale;
    const oz = (i % 2) * 0.02;

    if (isShotgun) {
      // High-brass 12-gauge red hull + star-crimp top recess + gleaming brass head + rim + silver primer
      const hull = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.072, 18),
        mats.shellRed
      );
      hull.position.y = 0.05;
      round.add(hull);
      const crimp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0115, 0.0135, 0.008, 6),
        mats.darkBore
      );
      crimp.position.y = 0.086;
      round.add(crimp);
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0146, 0.0154, 0.028, 18),
        mats.brass
      );
      base.position.y = 0.016;
      round.add(base);
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0166, 0.0166, 0.0045, 18),
        mats.brass
      );
      rim.position.y = 0.0022;
      round.add(rim);
      const primer = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0046, 0.0046, 0.002, 12),
        mats.chrome
      );
      primer.position.y = 0.0008;
      round.add(primer);
    } else {
      // Rim + extractor groove + tapered brass body + shoulder + neck + pointed copper FMJ ogive
      const rBody = isSniper ? 0.0096 : isPistol ? 0.0068 : 0.0082;
      const hBody = isSniper ? 0.058 : isPistol ? 0.032 : 0.044;
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(rBody * 1.12, rBody * 1.12, 0.0045, 16),
        mats.brass
      );
      rim.position.y = 0.0022;
      round.add(rim);

      const groove = new THREE.Mesh(
        new THREE.CylinderGeometry(rBody * 0.82, rBody * 0.82, 0.0036, 14),
        mats.darkBore
      );
      groove.position.y = 0.0062;
      round.add(groove);

      const casing = new THREE.Mesh(
        new THREE.CylinderGeometry(rBody * 0.9, rBody, hBody, 16),
        mats.brass
      );
      casing.position.y = 0.008 + hBody / 2;
      round.add(casing);

      let tipBaseY = 0.008 + hBody;
      if (!isPistol) {
        const hShoulder = isSniper ? 0.012 : 0.009;
        const shoulder = new THREE.Mesh(
          new THREE.CylinderGeometry(rBody * 0.68, rBody * 0.9, hShoulder, 16),
          mats.brass
        );
        shoulder.position.y = tipBaseY + hShoulder / 2;
        round.add(shoulder);
        tipBaseY += hShoulder;

        const hNeck = isSniper ? 0.01 : 0.007;
        const neck = new THREE.Mesh(
          new THREE.CylinderGeometry(rBody * 0.66, rBody * 0.68, hNeck, 16),
          mats.brass
        );
        neck.position.y = tipBaseY + hNeck / 2;
        round.add(neck);
        tipBaseY += hNeck;
      }

      const tipH = isSniper ? 0.034 : isPistol ? 0.016 : 0.025;
      const tip = new THREE.Mesh(
        new THREE.ConeGeometry(rBody * (isPistol ? 0.84 : 0.64), tipH, 16),
        mats.copper
      );
      tip.position.y = tipBaseY + tipH / 2;
      round.add(tip);
    }

    round.scale.setScalar(scale);
    round.position.set(ox, 0, oz);
    g.add(round);
  }

  // Hero loose cartridge lying flat beside standing rounds to show primer headstamp & ogive profile
  if (!isShotgun) {
    const flatRound = new THREE.Group();
    const rBody = isSniper ? 0.0096 : isPistol ? 0.0068 : 0.0082;
    const hBody = isSniper ? 0.056 : isPistol ? 0.03 : 0.042;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(rBody * 1.12, rBody * 1.12, 0.0042, 16), mats.brass);
    rim.rotation.x = Math.PI / 2;
    flatRound.add(rim);
    const primer = new THREE.Mesh(new THREE.CylinderGeometry(rBody * 0.38, rBody * 0.38, 0.0022, 12), mats.chrome);
    primer.rotation.x = Math.PI / 2;
    primer.position.z = -0.0018;
    flatRound.add(primer);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(rBody * 0.9, rBody, hBody, 16), mats.brass);
    body.rotation.x = Math.PI / 2;
    body.position.z = hBody / 2 + 0.002;
    flatRound.add(body);
    const tipH = isSniper ? 0.032 : isPistol ? 0.015 : 0.024;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(rBody * (isPistol ? 0.84 : 0.64), tipH, 16), mats.copper);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = hBody + 0.002 + tipH / 2;
    flatRound.add(tip);
    flatRound.scale.setScalar(scale);
    flatRound.position.set(0.05 * scale, rBody * scale * 1.05, 0.038 * scale);
    flatRound.rotation.y = 0.65;
    g.add(flatRound);
  }

  g.position.set(posX, posY, posZ);
  return g;
}

/**
 * Real-time interactive 3D PBR gunsmith showcase for the Gun Shop.
 * Displays the full detailed Three.js weapon rig on a rotating machined
 * pedestal with caliber-matched 3D cartridges, 360° drag & scroll-zoom inspection.
 */
export const ShopGunPreview3D: React.FC<ShopGunPreview3DProps> = ({
  weaponId,
  className = '',
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const weaponRef = useRef<PvpWeaponId>(weaponId);
  const dragRef = useRef({
    active: false,
    lastX: 0,
    lastY: 0,
    userYaw: 0,
    userPitch: 0,
    zoomMul: 1,
    baseCamDist: 1,
    baseCamY: 0.08,
    lastInteractAt: 0,
  });

  const sceneStateRef = useRef<{
    scene: THREE.Scene | null;
    pivot: THREE.Group | null;
    mats: GunMaterialLib | null;
    rig: WeaponRig3D | null;
    ammoGroup: THREE.Group | null;
    pedestal: THREE.Group | null;
    camera: THREE.PerspectiveCamera | null;
  }>({
    scene: null,
    pivot: null,
    mats: null,
    rig: null,
    ammoGroup: null,
    pedestal: null,
    camera: null,
  });

  const disposeGroup = (group: THREE.Object3D) => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
      }
    });
  };

  const mountWeapon = (id: PvpWeaponId) => {
    const s = sceneStateRef.current;
    if (!s.pivot || !s.mats || !s.camera) return;

    if (s.rig) {
      s.pivot.remove(s.rig.root);
      s.rig.dispose();
      s.rig = null;
    }
    if (s.ammoGroup) {
      s.pivot.remove(s.ammoGroup);
      disposeGroup(s.ammoGroup);
      s.ammoGroup = null;
    }

    const rig = buildWeaponRig3D(id, s.mats);
    // Show ONLY the real detailed weapon — hide the first-person arms & gloves
    rig.leftArmGroup.visible = false;
    rig.rightArmGroup.visible = false;
    rig.root.position.set(0, 0, 0);
    rig.root.rotation.set(0, 0, 0);
    rig.gunBody.position.set(0, 0, 0);
    rig.gunBody.rotation.set(0, 0, 0);

    // Auto-frame weapon tightly by bounding box so every rail, screw & engraving reads razor-sharp
    rig.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rig.gunBody);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);

    rig.gunBody.position.sub(center);
    rig.gunBody.position.y += 0.015;
    s.pivot.add(rig.root);
    s.rig = rig;

    const maxDim = Math.max(size.x, size.y, size.z, 0.2);
    const vFov = THREE.MathUtils.degToRad(s.camera.fov);
    const aspect = Math.max(0.75, s.camera.aspect || 1.5);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);

    // Project gun's rotated silhouette height & width cleanly inside the showcase viewport
    const fitH = (size.y * 1.48) / (2 * Math.tan(vFov / 2));
    const fitW = (size.z * 1.24 + size.x * 0.65) / (2 * Math.tan(hFov / 2));
    const distScale =
      id === 'pistol'
        ? 1.18
        : id === 'smg'
        ? 1.12
        : id === 'sniper' || id === 'm24'
        ? 1.06
        : 1.08;
    const computedDist = Math.max(fitH, fitW, maxDim * 1.12) * distScale;

    // Slight vertical offset so gun clears both top title and bottom pedestal bezel cleanly
    rig.gunBody.position.y += size.y * 0.06;

    // Stand matching 3D brass cartridges right on the showcase pedestal beside the gun
    const floorY = -size.y * 0.56 - 0.025;
    const ammoGroup = buildAmmoDisplay(id, s.mats, size.x * 0.4 + 0.085, floorY, size.z * 0.24 + 0.075);
    s.pivot.add(ammoGroup);
    s.ammoGroup = ammoGroup;

    if (s.pedestal) {
      s.pedestal.position.y = floorY;
      const pScale = Math.max(0.68, Math.min(1.42, maxDim * 1.12));
      s.pedestal.scale.set(pScale, 1, pScale);
    }

    dragRef.current.baseCamDist = computedDist;
    dragRef.current.baseCamY = computedDist * 0.14;
    dragRef.current.zoomMul = 1;
    s.camera.position.set(0, dragRef.current.baseCamY, dragRef.current.baseCamDist);
    s.camera.lookAt(0, -size.y * 0.04, 0);

    // Classic hero 3/4 side-profile angle whenever switching weapons
    dragRef.current.userYaw = Math.PI * 0.4;
    dragRef.current.userPitch = 0.07;
    dragRef.current.lastInteractAt = 0;
  };

  useEffect(() => {
    weaponRef.current = weaponId;
    if (sceneStateRef.current.pivot) {
      mountWeapon(weaponId);
    }
  }, [weaponId]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const w = Math.max(120, host.clientWidth || 320);
    const h = Math.max(100, host.clientHeight || 200);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.4;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = 'block h-full w-full touch-none';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.032);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(31, w / h, 0.04, 14);

    // High-contrast AAA armory lighting so brushed steel, wood grain, chrome & knurling gleam
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 1.25);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff5e0, 3.35);
    key.position.set(2.4, 3.3, 3.4);
    scene.add(key);

    const fill = new THREE.DirectionalLight(0x93c5fd, 1.65);
    fill.position.set(-2.9, 1.2, 2.0);
    scene.add(fill);

    const rim = new THREE.DirectionalLight(0xfbbf24, 2.15);
    rim.position.set(-1.4, 2.4, -3.2);
    scene.add(rim);

    const underBounce = new THREE.DirectionalLight(0x38bdf8, 0.72);
    underBounce.position.set(0, -2.4, 1.2);
    scene.add(underBounce);

    const pivot = new THREE.Group();
    scene.add(pivot);

    // Machined gunsmith turntable pedestal with degree markings & glowing bevel rim
    const pedestal = new THREE.Group();
    const pedTex = makePedestalTexture();
    const topDiscGeo = new THREE.CylinderGeometry(0.46, 0.49, 0.022, 56);
    const topDiscMat = new THREE.MeshStandardMaterial({
      map: pedTex,
      metalness: 0.84,
      roughness: 0.24,
    });
    const topDisc = new THREE.Mesh(topDiscGeo, topDiscMat);
    topDisc.position.y = -0.012;
    pedestal.add(topDisc);

    // Soft dark radial contact shadow disc directly beneath the showcased firearm
    const shadowGeo = new THREE.CircleGeometry(0.36, 36);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.position.y = 0.001;
    shadowDisc.scale.set(0.62, 1, 1.15);
    pedestal.add(shadowDisc);

    const rimRingGeo = new THREE.TorusGeometry(0.475, 0.0085, 10, 64);
    rimRingGeo.rotateX(Math.PI / 2);
    const rimRingMat = new THREE.MeshBasicMaterial({
      color: 0xf5b942,
      transparent: true,
      opacity: 0.82,
    });
    const rimRing = new THREE.Mesh(rimRingGeo, rimRingMat);
    rimRing.position.y = -0.002;
    pedestal.add(rimRing);

    // Recessed brushed cyan-steel caliper ring + 8 machined socket-head perimeter bolts
    const innerRingGeo = new THREE.TorusGeometry(0.385, 0.0026, 8, 64);
    innerRingGeo.rotateX(Math.PI / 2);
    const innerRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.34,
    });
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.position.y = 0.0008;
    pedestal.add(innerRing);

    const boltGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.008, 6);
    const boltMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.92,
      roughness: 0.25,
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const bolt = new THREE.Mesh(boltGeo, boltMat);
      bolt.position.set(Math.cos(a) * 0.495, -0.016, Math.sin(a) * 0.495);
      pedestal.add(bolt);
    }

    const baseCollarGeo = new THREE.CylinderGeometry(0.51, 0.54, 0.018, 56);
    const baseCollarMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.88,
      roughness: 0.28,
    });
    const baseCollar = new THREE.Mesh(baseCollarGeo, baseCollarMat);
    baseCollar.position.y = -0.028;
    pedestal.add(baseCollar);
    pivot.add(pedestal);

    const maxAniso = renderer.capabilities.getMaxAnisotropy?.() ?? 4;
    const mats = createGunMaterials(maxAniso);

    sceneStateRef.current = { scene, pivot, mats, rig: null, ammoGroup: null, pedestal, camera };
    mountWeapon(weaponRef.current);

    const onResize = () => {
      if (!host) return;
      const nw = Math.max(80, host.clientWidth || 320);
      const nh = Math.max(80, host.clientHeight || 200);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh, false);
      // Keep gun smoothly framed if viewport aspect changes (e.g., rotate/resize)
      if (sceneStateRef.current.rig) {
        const box = new THREE.Box3().setFromObject(sceneStateRef.current.rig.gunBody);
        const size = new THREE.Vector3();
        box.getSize(size);
        const vFov = THREE.MathUtils.degToRad(camera.fov);
        const hFov = 2 * Math.atan(Math.tan(vFov / 2) * Math.max(0.75, camera.aspect));
        const fitH = (size.y * 1.48) / (2 * Math.tan(vFov / 2));
        const fitW = (size.z * 1.24 + size.x * 0.65) / (2 * Math.tan(hFov / 2));
        const maxDim = Math.max(size.x, size.y, size.z, 0.2);
        const wid = weaponRef.current;
        const distScale = wid === 'pistol' ? 1.18 : wid === 'smg' ? 1.12 : wid === 'sniper' || wid === 'm24' ? 1.06 : 1.08;
        dragRef.current.baseCamDist = Math.max(fitH, fitW, maxDim * 1.12) * distScale;
        dragRef.current.baseCamY = dragRef.current.baseCamDist * 0.14;
      }
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(host);

    let disposed = false;
    let rafId = 0;
    let swTimer: number | null = null;
    const clock = new THREE.Clock();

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
      const dt = Math.min(0.05, clock.getDelta());
      const d = dragRef.current;

      // Gentle auto-turntable when user isn't dragging
      const idleMs = performance.now() - d.lastInteractAt;
      if (!d.active && (d.lastInteractAt === 0 || idleMs > 1800)) {
        d.userYaw += dt * 0.4;
      }

      pivot.rotation.y = THREE.MathUtils.damp(pivot.rotation.y, d.userYaw, 10, dt);
      pivot.rotation.x = THREE.MathUtils.damp(pivot.rotation.x, d.userPitch, 10, dt);

      const targetDist = d.baseCamDist * d.zoomMul;
      camera.position.z = THREE.MathUtils.damp(camera.position.z, targetDist, 9, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, d.baseCamY * d.zoomMul, 9, dt);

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
      if (sceneStateRef.current.rig) {
        sceneStateRef.current.rig.dispose();
        sceneStateRef.current.rig = null;
      }
      if (sceneStateRef.current.ammoGroup) {
        disposeGroup(sceneStateRef.current.ammoGroup);
        sceneStateRef.current.ammoGroup = null;
      }
      pedTex.dispose();
      topDiscGeo.dispose();
      topDiscMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      rimRingGeo.dispose();
      rimRingMat.dispose();
      innerRingGeo.dispose();
      innerRingMat.dispose();
      boltGeo.dispose();
      boltMat.dispose();
      baseCollarGeo.dispose();
      baseCollarMat.dispose();
      envRT.dispose();
      mats.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
      sceneStateRef.current = {
        scene: null,
        pivot: null,
        mats: null,
        rig: null,
        ammoGroup: null,
        pedestal: null,
        camera: null,
      };
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className={`relative cursor-grab active:cursor-grabbing ${className}`}
      onWheel={(e) => {
        e.stopPropagation();
        const next = dragRef.current.zoomMul + (e.deltaY > 0 ? 0.08 : -0.08);
        dragRef.current.zoomMul = Math.max(0.68, Math.min(1.45, next));
        dragRef.current.lastInteractAt = performance.now();
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        // Double-tap / double-click toggles tight macro inspection zoom
        dragRef.current.zoomMul = dragRef.current.zoomMul < 0.85 ? 1 : 0.72;
        dragRef.current.lastInteractAt = performance.now();
      }}
      onPointerDown={(e) => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        dragRef.current.active = true;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        dragRef.current.lastInteractAt = performance.now();
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.active) return;
        e.stopPropagation();
        const dx = e.clientX - dragRef.current.lastX;
        const dy = e.clientY - dragRef.current.lastY;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        dragRef.current.userYaw += dx * 0.012;
        dragRef.current.userPitch = Math.max(-0.55, Math.min(0.65, dragRef.current.userPitch + dy * 0.009));
        dragRef.current.lastInteractAt = performance.now();
      }}
      onPointerUp={() => {
        dragRef.current.active = false;
        dragRef.current.lastInteractAt = performance.now();
      }}
      onPointerCancel={() => {
        dragRef.current.active = false;
        dragRef.current.lastInteractAt = performance.now();
      }}
    />
  );
};
