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

/**
 * Real-time interactive 3D PBR gun showcase for the Gun Shop.
 * Reuses the high-detail Three.js weapon rigs (with hands hidden) inside
 * a studio-lit turntable viewer with pointer-drag 360° inspection.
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
    lastInteractAt: 0,
  });

  const sceneStateRef = useRef<{
    scene: THREE.Scene | null;
    pivot: THREE.Group | null;
    mats: GunMaterialLib | null;
    rig: WeaponRig3D | null;
    camera: THREE.PerspectiveCamera | null;
  }>({
    scene: null,
    pivot: null,
    mats: null,
    rig: null,
    camera: null,
  });

  const mountWeapon = (id: PvpWeaponId) => {
    const s = sceneStateRef.current;
    if (!s.pivot || !s.mats || !s.camera) return;

    if (s.rig) {
      s.pivot.remove(s.rig.root);
      s.rig.dispose();
      s.rig = null;
    }

    const rig = buildWeaponRig3D(id, s.mats);
    // Show ONLY the real detailed weapon — hide the first-person arms & gloves
    rig.leftArmGroup.visible = false;
    rig.rightArmGroup.visible = false;
    rig.root.position.set(0, 0, 0);
    rig.root.rotation.set(0, 0, 0);
    rig.gunBody.position.set(0, 0, 0);
    rig.gunBody.rotation.set(0, 0, 0);

    // Auto-frame weapon nicely by bounding box so every gun fills the showcase cleanly
    rig.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rig.gunBody);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);

    rig.gunBody.position.sub(center);
    s.pivot.add(rig.root);
    s.rig = rig;

    const maxDim = Math.max(size.x, size.y, size.z, 0.2);
    const distScale = id === 'pistol' ? 1.55 : id === 'smg' ? 1.48 : id === 'sniper' || id === 'm24' ? 1.18 : 1.28;
    s.camera.position.set(0, maxDim * 0.08, maxDim * distScale);
    s.camera.lookAt(0, 0, 0);

    // Reset slight hero side-profile angle whenever switching weapons
    dragRef.current.userYaw = Math.PI * 0.42;
    dragRef.current.userPitch = 0.08;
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
    renderer.toneMappingExposure = 1.24;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = 'block h-full w-full touch-none';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(32, w / h, 0.05, 12);

    // Studio 3-point armory showcase lighting for sharp steel, brass & wood highlights
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.05);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff3dc, 2.8);
    key.position.set(2.2, 2.8, 3.0);
    scene.add(key);

    const fill = new THREE.DirectionalLight(0x93c5fd, 1.15);
    fill.position.set(-2.6, 0.8, 1.6);
    scene.add(fill);

    const rim = new THREE.DirectionalLight(0xfbbf24, 1.45);
    rim.position.set(-1.2, 2.2, -2.8);
    scene.add(rim);

    // Subtle grounded contact disc under the weapon
    const discGeo = new THREE.CircleGeometry(0.45, 36);
    discGeo.rotateX(-Math.PI / 2);
    const discMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(discGeo, discMat);
    shadowDisc.position.y = -0.22;
    scene.add(shadowDisc);

    const pivot = new THREE.Group();
    scene.add(pivot);

    const maxAniso = renderer.capabilities.getMaxAnisotropy?.() ?? 4;
    const mats = createGunMaterials(maxAniso);

    sceneStateRef.current = { scene, pivot, mats, rig: null, camera };
    mountWeapon(weaponRef.current);

    const onResize = () => {
      if (!host) return;
      const nw = Math.max(80, host.clientWidth || 320);
      const nh = Math.max(80, host.clientHeight || 200);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh, false);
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
        d.userYaw += dt * 0.42;
      }

      pivot.rotation.y = THREE.MathUtils.damp(pivot.rotation.y, d.userYaw, 10, dt);
      pivot.rotation.x = THREE.MathUtils.damp(pivot.rotation.x, d.userPitch, 10, dt);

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
      discGeo.dispose();
      discMat.dispose();
      envRT.dispose();
      mats.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
      sceneStateRef.current = { scene: null, pivot: null, mats: null, rig: null, camera: null };
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className={`relative cursor-grab active:cursor-grabbing ${className}`}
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
