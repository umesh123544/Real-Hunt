import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TreasureKind } from '../types/game';
import {
  buildTreasureModel,
  createTreasureMaterials,
  disposeTreasureMaterials,
} from './treasureModels';

export interface ActiveTreasureSpawn {
  id: string;
  kind: TreasureKind;
  azimuth: number; // horizontal angle in radians around player (-PI to PI)
  elevation: number; // vertical angle offset
  distance: number; // meters from camera
}

export interface RadarBlip {
  id: string;
  kind: TreasureKind;
  relAngleDeg: number; // -180 to 180 relative to view forward
  distance?: number; // meters from current camera position
  inView: boolean;
}

export interface SceneControlCommands {
  collectCenter?: () => void;
  recenter?: () => void;
}

interface TreasureOverlaySceneProps {
  treasures: ActiveTreasureSpawn[];
  reducedEffects: boolean;
  onCollectTreasure: (
    treasure: ActiveTreasureSpawn,
    screenX: number,
    screenY: number
  ) => void | Promise<boolean>;
  onRadarUpdate: (blips: RadarBlip[]) => void;
  onContextError?: (message: string) => void;
  useGyro: boolean;
  movementInputRef?: React.MutableRefObject<{ x: number; y: number }>;
  controlCommandRef?: React.MutableRefObject<SceneControlCommands>;
  onCenterTargetChange?: (
    target: { id: string; kind: TreasureKind; distance: number } | null
  ) => void;
}

// Pre-allocated math helpers (zero GC inside animation loop)
const _vec3 = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _pointer = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();
_raycaster.layers.set(1);

interface RuntimeTreasure {
  spawn: ActiveTreasureSpawn;
  group: THREE.Group;
  hitMesh: THREE.Object3D;
  basePos: THREE.Vector3;
  phase: number;
  collecting: boolean;
  collectProgress: number;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  active: boolean;
}

export const TreasureOverlayScene: React.FC<TreasureOverlaySceneProps> = ({
  treasures,
  reducedEffects,
  onCollectTreasure,
  onRadarUpdate,
  onContextError,
  useGyro,
  movementInputRef,
  controlCommandRef,
  onCenterTargetChange,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onCollectRef = useRef(onCollectTreasure);
  const onRadarRef = useRef(onRadarUpdate);
  const onContextErrorRef = useRef(onContextError);
  const onCenterTargetRef = useRef(onCenterTargetChange);
  const movementRef = useRef(movementInputRef);
  const commandRef = useRef(controlCommandRef);
  const treasuresRef = useRef(treasures);
  const useGyroRef = useRef(useGyro);
  const reducedEffectsRef = useRef(reducedEffects);

  onCollectRef.current = onCollectTreasure;
  onRadarRef.current = onRadarUpdate;
  onContextErrorRef.current = onContextError;
  onCenterTargetRef.current = onCenterTargetChange;
  movementRef.current = movementInputRef;
  commandRef.current = controlCommandRef;
  treasuresRef.current = treasures;
  useGyroRef.current = useGyro;
  reducedEffectsRef.current = reducedEffects;

  // Imperative sync hook ref so prop changes never re-create WebGL renderer
  const syncTreasuresRef = useRef<((list: ActiveTreasureSpawn[]) => void) | null>(null);

  useEffect(() => {
    if (syncTreasuresRef.current) {
      syncTreasuresRef.current(treasures);
    }
  }, [treasures]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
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

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      onContextErrorRef.current?.(
        'WebGL 3D rendering is unavailable on this browser.'
      );
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Studio reflection environment for crisp brushed gold & sapphire reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(62, width / Math.max(height, 1), 0.1, 40);
    camera.position.set(0, 0, 0);
    camera.rotation.order = 'YXZ';

    // Balanced 3-point warm/cool/violet lighting rig
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e1b4b, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    keyLight.position.set(3.5, 5, 4);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x8b5cf6, 1.35);
    rimLight.position.set(-4, 2.5, -3);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(0x60a5fa, 1.2, 18);
    fillLight.position.set(0, -1.5, 2.5);
    scene.add(fillLight);

    const mats = createTreasureMaterials(
      isSoftwareGl,
      renderer.capabilities.getMaxAnisotropy()
    );

    const runtimeMap = new Map<string, RuntimeTreasure>();
    let hitMeshes: THREE.Object3D[] = [];

    // Pooled particle burst system
    const particleGeo = new THREE.OctahedronGeometry(0.06, 0);
    const particlePool: BurstParticle[] = [];
    const maxParticles = isSoftwareGl ? 24 : 48;
    for (let i = 0; i < maxParticles; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffd066 : i % 3 === 1 ? 0x60a5fa : 0xa78bfa,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(particleGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      particlePool.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.65,
        active: false,
      });
    }

    const triggerBurst = (origin: THREE.Vector3, kind: TreasureKind) => {
      if (reducedEffectsRef.current) return;
      const colorHex =
        kind === TreasureKind.Diamond
          ? 0x60a5fa
          : kind === TreasureKind.Key
          ? 0xa78bfa
          : 0xffd066;

      let spawned = 0;
      const burstCount = isSoftwareGl ? 10 : 18;
      for (const p of particlePool) {
        if (p.active) continue;
        p.active = true;
        p.life = 0;
        p.maxLife = 0.55 + Math.random() * 0.25;
        p.mesh.visible = true;
        p.mesh.position.copy(origin);
        p.mesh.scale.setScalar(0.8 + Math.random() * 0.9);
        (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(
          spawned % 3 === 0 ? 0xffffff : colorHex
        );
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = 1;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI;
        const speed = 1.6 + Math.random() * 2.8;
        p.vel.set(
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed + 0.8,
          Math.sin(phi) * Math.sin(theta) * speed
        );
        spawned += 1;
        if (spawned >= burstCount) break;
      }
    };

    const syncTreasures = (list: ActiveTreasureSpawn[]) => {
      const incomingIds = new Set(list.map((t) => t.id));

      // Remove treasures no longer in list (only if not mid-collect animation)
      for (const [id, entry] of runtimeMap.entries()) {
        if (!incomingIds.has(id) && !entry.collecting) {
          scene.remove(entry.group);
          runtimeMap.delete(id);
        }
      }

      // Add newly spawned treasures
      for (const item of list) {
        if (runtimeMap.has(item.id)) continue;
        const group = buildTreasureModel(item.kind, mats, item.id);
        const x = Math.sin(item.azimuth) * item.distance;
        const z = -Math.cos(item.azimuth) * item.distance;
        const y = item.elevation;
        group.position.set(x, y, z);

        let hitMesh: THREE.Object3D = group;
        group.traverse((obj) => {
          if (obj.userData.treasureId === item.id) {
            hitMesh = obj;
          }
        });

        let phaseHash = 0;
        for (let c = 0; c < item.id.length; c++) {
          phaseHash = (phaseHash * 31 + item.id.charCodeAt(c)) >>> 0;
        }
        const deterministicPhase = ((phaseHash % 628) / 100);

        scene.add(group);
        runtimeMap.set(item.id, {
          spawn: item,
          group,
          hitMesh,
          basePos: new THREE.Vector3(x, y, z),
          phase: deterministicPhase,
          collecting: false,
          collectProgress: 0,
        });
      }

      hitMeshes = Array.from(runtimeMap.values())
        .filter((r) => !r.collecting)
        .map((r) => r.hitMesh);
    };

    syncTreasuresRef.current = syncTreasures;
    syncTreasures(treasuresRef.current);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // View orientation + XZ movement state (multi-touch drag-to-look + joystick + WASD + optional gyro)
    let yaw = 0;
    let targetYaw = 0;
    let pitch = 0;
    let targetPitch = 0;
    let playerX = 0;
    let playerZ = 0;
    const ARENA_RADIUS = 4.6;
    const MOVE_SPEED = 2.8;
    const keysDown = new Set<string>();

    let isDragging = false;
    let activeLookPointerId: number | null = null;
    let dragMoved = false;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let shakeTime = 0;
    let lastCenterTargetId: string | null = null;

    const triggerCollectEntry = (
      entry: RuntimeTreasure,
      clientX: number,
      clientY: number
    ) => {
      if (entry.collecting) return;
      const treasureId = entry.spawn.id;
      entry.collecting = true;
      entry.collectProgress = 0;
      hitMeshes = Array.from(runtimeMap.values())
        .filter((r) => !r.collecting)
        .map((r) => r.hitMesh);

      triggerBurst(entry.group.position, entry.spawn.kind);
      shakeTime = entry.spawn.kind === TreasureKind.Chest ? 0.22 : 0.12;

      const maybePromise = onCollectRef.current(entry.spawn, clientX, clientY);
      if (maybePromise && typeof (maybePromise as Promise<boolean>).then === 'function') {
        void (maybePromise as Promise<boolean>).then((accepted) => {
          if (accepted || disposed) return;
          // Roll back local animation only if treasure is still active in shared state
          const stillUnclaimed = treasuresRef.current.some((t) => t.id === treasureId);
          if (!stillUnclaimed) return;
          const existing = runtimeMap.get(treasureId);
          if (existing) {
            existing.collecting = false;
            existing.collectProgress = 0;
            existing.group.scale.setScalar(1);
            existing.group.position.copy(existing.basePos);
          } else {
            syncTreasures(treasuresRef.current);
          }
          hitMeshes = Array.from(runtimeMap.values())
            .filter((r) => !r.collecting)
            .map((r) => r.hitMesh);
        });
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (activeLookPointerId !== null) return;
      activeLookPointerId = e.pointerId;
      isDragging = true;
      dragMoved = false;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!isDragging || e.pointerId !== activeLookPointerId) return;
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;

      if (Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) > 10) {
        dragMoved = true;
      }

      targetYaw += dx * 0.0045;
      targetPitch = THREE.MathUtils.clamp(targetPitch + dy * 0.0032, -0.55, 0.55);
    };

    const attemptCollect = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

      _raycaster.setFromCamera(_pointer, camera);
      const intersects = _raycaster.intersectObjects(hitMeshes, false);
      if (intersects.length === 0) return;

      const treasureId = intersects[0].object.userData.treasureId as string | undefined;
      if (!treasureId) return;

      const entry = runtimeMap.get(treasureId);
      if (!entry || entry.collecting) return;

      triggerCollectEntry(entry, clientX, clientY);
    };

    const collectCenterTarget = () => {
      const rect = renderer.domElement.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;

      _pointer.set(0, 0);
      _raycaster.setFromCamera(_pointer, camera);
      const intersects = _raycaster.intersectObjects(hitMeshes, false);
      if (intersects.length > 0) {
        const treasureId = intersects[0].object.userData.treasureId as string | undefined;
        const entry = treasureId ? runtimeMap.get(treasureId) : undefined;
        if (entry && !entry.collecting) {
          triggerCollectEntry(entry, cx, cy);
          return;
        }
      }

      // Soft aim-assist fallback: grab the nearest treasure within a tight center cone
      let best: RuntimeTreasure | null = null;
      let bestDist = Infinity;
      for (const entry of runtimeMap.values()) {
        if (entry.collecting) continue;
        _projVec.copy(entry.group.position).project(camera);
        if (_projVec.z >= 1) continue;
        const screenDist = Math.hypot(_projVec.x, _projVec.y);
        if (screenDist < 0.28 && screenDist < bestDist) {
          bestDist = screenDist;
          best = entry;
        }
      }
      if (best) {
        triggerCollectEntry(best, cx, cy);
      }
    };

    const recenterView = () => {
      targetYaw = 0;
      targetPitch = 0;
      playerX = 0;
      playerZ = 0;
    };

    if (commandRef.current) {
      commandRef.current.current = {
        collectCenter: collectCenterTarget,
        recenter: recenterView,
      };
    }

    const handlePointerUp = (e: PointerEvent) => {
      if (e.pointerId !== activeLookPointerId) return;
      if (isDragging && !dragMoved) {
        attemptCollect(e.clientX, e.clientY);
      }
      isDragging = false;
      activeLookPointerId = null;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement | null)?.tagName;
      if (targetTag === 'INPUT' || targetTag === 'TEXTAREA') return;
      const key = e.key.toLowerCase();
      keysDown.add(key);
      if (key === ' ' || key === 'e') {
        e.preventDefault();
        collectCenterTarget();
      } else if (key === 'r') {
        recenterView();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysDown.delete(e.key.toLowerCase());
    };

    const handleDeviceOrientation = (e: DeviceOrientationEvent) => {
      if (!useGyroRef.current || isDragging) return;
      if (typeof e.alpha === 'number') {
        const radYaw = THREE.MathUtils.degToRad(e.alpha);
        targetYaw = radYaw * 0.65;
      }
      if (typeof e.beta === 'number') {
        const tilted = THREE.MathUtils.clamp((e.beta - 65) * 0.012, -0.45, 0.45);
        targetPitch = tilted;
      }
    };

    const canvas = renderer.domElement;
    canvas.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('deviceorientation', handleDeviceOrientation);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      onContextErrorRef.current?.('3D display context paused. Tap to resume.');
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);

    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Frame pacing loop (uses afterDraw on software WebGL to avoid main-thread stalls)
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;
    let radarAccum = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      // Smooth exponential camera damping
      yaw = THREE.MathUtils.damp(yaw, targetYaw, 8, dt);
      pitch = THREE.MathUtils.damp(pitch, targetPitch, 8, dt);

      // Apply joystick + desktop WASD/Arrow movement along camera facing XZ plane
      let moveX = movementRef.current?.current.x ?? 0;
      let moveY = movementRef.current?.current.y ?? 0;
      if (keysDown.has('a') || keysDown.has('arrowleft')) moveX -= 1;
      if (keysDown.has('d') || keysDown.has('arrowright')) moveX += 1;
      if (keysDown.has('w') || keysDown.has('arrowup')) moveY += 1;
      if (keysDown.has('s') || keysDown.has('arrowdown')) moveY -= 1;
      const moveMag = Math.hypot(moveX, moveY);
      if (moveMag > 0.01) {
        if (moveMag > 1) {
          moveX /= moveMag;
          moveY /= moveMag;
        }
        const sinY = Math.sin(yaw);
        const cosY = Math.cos(yaw);
        // Forward vector in Three.js camera facing yaw is (-sinY, -cosY)
        const worldDx = (-sinY * moveY + cosY * moveX) * MOVE_SPEED * dt;
        const worldDz = (-cosY * moveY - sinY * moveX) * MOVE_SPEED * dt;
        playerX += worldDx;
        playerZ += worldDz;
        const distFromOrigin = Math.hypot(playerX, playerZ);
        if (distFromOrigin > ARENA_RADIUS) {
          playerX = (playerX / distFromOrigin) * ARENA_RADIUS;
          playerZ = (playerZ / distFromOrigin) * ARENA_RADIUS;
        }
      }

      let shakeX = 0;
      let shakeY = 0;
      if (shakeTime > 0 && !reducedEffectsRef.current) {
        shakeTime = Math.max(0, shakeTime - dt);
        const amp = shakeTime * 0.06;
        shakeX = (Math.random() - 0.5) * amp;
        shakeY = (Math.random() - 0.5) * amp;
      }

      camera.position.set(playerX, 0, playerZ);
      camera.rotation.set(pitch + shakeY, yaw + shakeX, 0);

      // Animate treasures
      for (const [id, entry] of runtimeMap.entries()) {
        if (entry.collecting) {
          entry.collectProgress += dt * 3.4;
          const t = Math.min(entry.collectProgress, 1);
          const scale = t < 0.35 ? 1 + t * 1.1 : Math.max(0.01, (1 - t) * 1.75);
          entry.group.scale.setScalar(scale);
          entry.group.position.y = entry.basePos.y + t * 1.15;
          entry.group.rotation.y += dt * 11;
          if (t >= 1) {
            scene.remove(entry.group);
            runtimeMap.delete(id);
          }
          continue;
        }

        const bob = Math.sin(elapsed * 2.1 + entry.phase) * 0.14;
        entry.group.position.y = entry.basePos.y + bob;
        entry.group.rotation.y +=
          dt * (entry.spawn.kind === TreasureKind.Chest ? 0.65 : 1.35);

        entry.group.traverse((child) => {
          if (child.userData.isHalo) {
            child.rotation.z += dt * 0.9;
          }
        });
      }

      // Update pooled particles
      for (const p of particlePool) {
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          p.mesh.visible = false;
          continue;
        }
        const progress = p.life / p.maxLife;
        p.vel.y -= 4.2 * dt;
        _vec3.copy(p.vel).multiplyScalar(dt);
        p.mesh.position.add(_vec3);
        p.mesh.rotation.x += dt * 6;
        p.mesh.rotation.y += dt * 5;
        p.mesh.scale.setScalar(Math.max(0.01, (1 - progress) * 1.15));
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - progress;
      }

      // Throttled radar blip projection & center crosshair target lock (~12 Hz)
      radarAccum += dt;
      if (radarAccum >= 0.085) {
        radarAccum = 0;
        const blips: RadarBlip[] = [];
        let centerCandidate: { id: string; kind: TreasureKind; distance: number; score: number } | null = null;

        for (const entry of runtimeMap.values()) {
          if (entry.collecting) continue;
          const dx = entry.group.position.x - playerX;
          const dz = entry.group.position.z - playerZ;
          const distXZ = Math.hypot(dx, dz);
          // Azimuth relative to -Z forward axis
          const worldAngle = Math.atan2(dx, -dz);
          let rel = worldAngle + yaw;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;

          _projVec.copy(entry.group.position).project(camera);
          const inView =
            _projVec.z < 1 &&
            _projVec.x >= -0.95 &&
            _projVec.x <= 0.95 &&
            _projVec.y >= -0.95 &&
            _projVec.y <= 0.95;

          if (_projVec.z < 1) {
            const screenDist = Math.hypot(_projVec.x, _projVec.y);
            if (screenDist < 0.25 && (!centerCandidate || screenDist < centerCandidate.score)) {
              centerCandidate = {
                id: entry.spawn.id,
                kind: entry.spawn.kind,
                distance: distXZ,
                score: screenDist,
              };
            }
          }

          blips.push({
            id: entry.spawn.id,
            kind: entry.spawn.kind,
            relAngleDeg: THREE.MathUtils.radToDeg(rel),
            distance: distXZ,
            inView,
          });
        }
        onRadarRef.current(blips);

        const nextCenterId = centerCandidate ? centerCandidate.id : null;
        if (nextCenterId !== lastCenterTargetId) {
          lastCenterTargetId = nextCenterId;
          onCenterTargetRef.current?.(
            centerCandidate
              ? {
                  id: centerCandidate.id,
                  kind: centerCandidate.kind,
                  distance: centerCandidate.distance,
                }
              : null
          );
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      canvas.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('deviceorientation', handleDeviceOrientation);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      window.removeEventListener('resize', handleResize);
      syncTreasuresRef.current = null;
      if (commandRef.current) {
        commandRef.current.current = {};
      }

      particlePool.forEach((p) => {
        (p.mesh.material as THREE.Material).dispose();
      });
      particleGeo.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
        }
      });
      disposeTreasureMaterials(mats);
      envTarget.dispose();
      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="absolute inset-0 z-10 cursor-pointer"
      aria-label="Interactive 3D treasure overlay canvas"
    />
  );
};
