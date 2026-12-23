import * as THREE from 'three';
import { TreasureKind } from '../types/game';

export interface TreasureMaterialSet {
  goldBright: THREE.MeshPhysicalMaterial;
  goldBrushed: THREE.MeshStandardMaterial;
  goldDark: THREE.MeshStandardMaterial;
  obsidianWood: THREE.MeshStandardMaterial;
  sapphire: THREE.MeshPhysicalMaterial;
  sapphireCore: THREE.MeshStandardMaterial;
  violetGlow: THREE.MeshStandardMaterial;
  electricRing: THREE.MeshBasicMaterial;
  goldRing: THREE.MeshBasicMaterial;
  violetRing: THREE.MeshBasicMaterial;
  hitProxy: THREE.MeshBasicMaterial;
  coinFaceTexture: THREE.CanvasTexture;
}

function createCoinFaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;

    const grad = ctx.createRadialGradient(cx - 24, cy - 28, 12, cx, cy, size * 0.52);
    grad.addColorStop(0, '#FFE8A0');
    grad.addColorStop(0.55, '#EAB308');
    grad.addColorStop(1, '#9A650A');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle concentric milled grooves
    ctx.strokeStyle = 'rgba(255, 244, 196, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.42, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(110, 68, 6, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.36, 0, Math.PI * 2);
    ctx.stroke();

    // Rim notches
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * size * 0.45, cy + Math.sin(a) * size * 0.45);
      ctx.rotate(a);
      ctx.fillStyle = i % 2 === 0 ? '#FFF2BD' : '#855307';
      ctx.fillRect(-4, -2, 8, 4);
      ctx.restore();
    }

    // Center star/diamond crest
    ctx.fillStyle = '#FFF0B2';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 52);
    ctx.lineTo(cx + 34, cy);
    ctx.lineTo(cx, cy + 52);
    ctx.lineTo(cx - 34, cy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#B87A10';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 30);
    ctx.lineTo(cx + 19, cy);
    ctx.lineTo(cx, cy + 30);
    ctx.lineTo(cx - 19, cy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FFF8DC';
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(maxAnisotropy, 8);
  texture.needsUpdate = true;
  return texture;
}

export function createTreasureMaterials(
  isSoftwareGl: boolean,
  maxAnisotropy: number
): TreasureMaterialSet {
  const coinFaceTexture = createCoinFaceTexture(maxAnisotropy);

  return {
    goldBright: new THREE.MeshPhysicalMaterial({
      color: 0xffc947,
      metalness: 0.94,
      roughness: 0.16,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      emissive: 0x4b2e00,
      emissiveIntensity: 0.25,
    }),
    goldBrushed: new THREE.MeshStandardMaterial({
      color: 0xf5b942,
      map: coinFaceTexture,
      metalness: 0.9,
      roughness: 0.22,
      emissive: 0x3f2400,
      emissiveIntensity: 0.2,
    }),
    goldDark: new THREE.MeshStandardMaterial({
      color: 0x9c6b14,
      metalness: 0.82,
      roughness: 0.42,
    }),
    obsidianWood: new THREE.MeshStandardMaterial({
      color: 0x1e2038,
      metalness: 0.15,
      roughness: 0.72,
    }),
    sapphire: new THREE.MeshPhysicalMaterial({
      color: 0x3b82f6,
      metalness: 0.08,
      roughness: 0.08,
      ior: 2.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transmission: isSoftwareGl ? 0 : 0.78,
      thickness: 1.2,
      attenuationColor: new THREE.Color(0x60a5fa),
      attenuationDistance: 1.4,
      transparent: true,
      opacity: isSoftwareGl ? 0.86 : 0.96,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.45,
    }),
    sapphireCore: new THREE.MeshStandardMaterial({
      color: 0xbfdbfe,
      emissive: 0x60a5fa,
      emissiveIntensity: 1.2,
      metalness: 0.2,
      roughness: 0.15,
    }),
    violetGlow: new THREE.MeshStandardMaterial({
      color: 0xc4b5fd,
      emissive: 0x8b5cf6,
      emissiveIntensity: 0.95,
      metalness: 0.35,
      roughness: 0.2,
    }),
    electricRing: new THREE.MeshBasicMaterial({
      color: 0x60a5fa,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    goldRing: new THREE.MeshBasicMaterial({
      color: 0xffd066,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    violetRing: new THREE.MeshBasicMaterial({
      color: 0xa78bfa,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    hitProxy: new THREE.MeshBasicMaterial({
      visible: false,
    }),
    coinFaceTexture,
  };
}

export function disposeTreasureMaterials(mats: TreasureMaterialSet): void {
  mats.goldBright.dispose();
  mats.goldBrushed.dispose();
  mats.goldDark.dispose();
  mats.obsidianWood.dispose();
  mats.sapphire.dispose();
  mats.sapphireCore.dispose();
  mats.violetGlow.dispose();
  mats.electricRing.dispose();
  mats.goldRing.dispose();
  mats.violetRing.dispose();
  mats.hitProxy.dispose();
  mats.coinFaceTexture.dispose();
}

export function buildTreasureModel(
  kind: TreasureKind,
  mats: TreasureMaterialSet,
  id: string
): THREE.Group {
  const group = new THREE.Group();
  group.name = `treasure_${kind}_${id}`;

  switch (kind) {
    case TreasureKind.Coin: {
      // 1. Coin main embossed disk
      const disk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.46, 0.09, 32),
        [mats.goldDark, mats.goldBrushed, mats.goldBrushed]
      );
      disk.rotation.x = Math.PI / 2;
      group.add(disk);

      // 2. Outer beveled rim torus
      const outerRim = new THREE.Mesh(
        new THREE.TorusGeometry(0.46, 0.055, 14, 36),
        mats.goldBright
      );
      group.add(outerRim);

      // 3 & 4. Raised inner crest rings (front & back)
      const frontRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.022, 10, 28),
        mats.goldBright
      );
      frontRing.position.z = 0.048;
      group.add(frontRing);

      const backRing = frontRing.clone();
      backRing.position.z = -0.048;
      group.add(backRing);

      // 5. Center sapphire stud accent
      const stud = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.085, 0),
        mats.goldBright
      );
      stud.scale.set(1, 1.35, 0.55);
      stud.position.z = 0.055;
      group.add(stud);

      // 6. Floating aura ring
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.64, 0.015, 8, 40),
        mats.goldRing
      );
      halo.userData.isHalo = true;
      group.add(halo);
      break;
    }

    case TreasureKind.Diamond: {
      // Custom brilliant-cut profile via LatheGeometry
      const points = [
        new THREE.Vector2(0.0, -0.52),
        new THREE.Vector2(0.42, 0.08),
        new THREE.Vector2(0.44, 0.14),
        new THREE.Vector2(0.28, 0.34),
        new THREE.Vector2(0.0, 0.34),
      ];
      // 1. Main crystal body
      const gemBody = new THREE.Mesh(
        new THREE.LatheGeometry(points, 8),
        mats.sapphire
      );
      gemBody.renderOrder = 2;
      group.add(gemBody);

      // 2. Inner glowing core
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        mats.sapphireCore
      );
      core.position.y = 0.02;
      core.scale.set(1, 1.25, 1);
      core.renderOrder = 1;
      group.add(core);

      // 3. Gold equatorial crown collar
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(0.44, 0.022, 8, 8),
        mats.goldBright
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.11;
      group.add(collar);

      // 4. Orbiting electric energy ring
      const orbit = new THREE.Mesh(
        new THREE.TorusGeometry(0.62, 0.016, 8, 36),
        mats.electricRing
      );
      orbit.rotation.x = Math.PI * 0.38;
      orbit.userData.isHalo = true;
      group.add(orbit);

      // 5. Lower crown accent shard
      const bottomShard = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.08, 0),
        mats.violetGlow
      );
      bottomShard.position.y = -0.68;
      group.add(bottomShard);
      break;
    }

    case TreasureKind.Key: {
      // 1. Ornate bow ring
      const bow = new THREE.Mesh(
        new THREE.TorusGeometry(0.26, 0.052, 12, 24),
        mats.goldBright
      );
      bow.position.y = 0.42;
      group.add(bow);

      // 2. Inset violet crystal gem inside bow
      const bowGem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.12, 0),
        mats.violetGlow
      );
      bowGem.position.y = 0.42;
      group.add(bowGem);

      // 3. Central shaft
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.048, 0.92, 14),
        mats.goldDark
      );
      shaft.position.y = -0.18;
      group.add(shaft);

      // 4 & 5. Stepped collar rings
      const collarTop = new THREE.Mesh(
        new THREE.TorusGeometry(0.095, 0.025, 10, 18),
        mats.goldBright
      );
      collarTop.rotation.x = Math.PI / 2;
      collarTop.position.y = 0.14;
      group.add(collarTop);

      const collarMid = collarTop.clone();
      collarMid.position.y = 0.03;
      collarMid.scale.setScalar(0.82);
      group.add(collarMid);

      // 6. Precision key bit teeth
      const bitUpper = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.09, 0.055),
        mats.goldBright
      );
      bitUpper.position.set(0.13, -0.44, 0);
      group.add(bitUpper);

      const bitLower = new THREE.Mesh(
        new THREE.BoxGeometry(0.21, 0.1, 0.055),
        mats.goldBright
      );
      bitLower.position.set(0.105, -0.58, 0);
      group.add(bitLower);

      // 7. Violet halo ring
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.014, 8, 36),
        mats.violetRing
      );
      halo.rotation.y = Math.PI * 0.2;
      halo.userData.isHalo = true;
      group.add(halo);
      group.rotation.z = -0.42;
      break;
    }

    case TreasureKind.Chest: {
      // 1. Lower chest body (matte obsidian-lacquer contrast vs gold)
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.44, 0.62),
        mats.obsidianWood
      );
      body.position.y = -0.14;
      group.add(body);

      // 2. Arched barrel lid
      const lid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.31, 0.31, 0.92, 18, 1, false, 0, Math.PI),
        mats.obsidianWood
      );
      lid.rotation.z = Math.PI / 2;
      lid.position.y = 0.09;
      group.add(lid);

      // 3. Glowing gold interior seam strip
      const seam = new THREE.Mesh(
        new THREE.BoxGeometry(0.94, 0.05, 0.64),
        mats.goldBright
      );
      seam.position.y = 0.09;
      group.add(seam);

      // 4 & 5. Gold structural strap bands
      [-0.31, 0.31].forEach((xOffset) => {
        const bandBody = new THREE.Mesh(
          new THREE.BoxGeometry(0.09, 0.46, 0.65),
          mats.goldDark
        );
        bandBody.position.set(xOffset, -0.14, 0);
        group.add(bandBody);

        const bandLid = new THREE.Mesh(
          new THREE.TorusGeometry(0.32, 0.042, 10, 20, Math.PI),
          mats.goldBright
        );
        bandLid.rotation.y = Math.PI / 2;
        bandLid.position.set(xOffset, 0.1, 0);
        group.add(bandLid);
      });

      // 6. Sculpted front clasp plate
      const lockPlate = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.24, 0.08),
        mats.goldBright
      );
      lockPlate.position.set(0, 0.05, 0.33);
      group.add(lockPlate);

      // 7. Glowing sapphire jewel inside clasp
      const claspGem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.068, 0),
        mats.sapphireCore
      );
      claspGem.position.set(0, 0.05, 0.385);
      group.add(claspGem);

      // 8 & 9. Side ring handles
      [-0.49, 0.49].forEach((xSide) => {
        const handle = new THREE.Mesh(
          new THREE.TorusGeometry(0.09, 0.022, 8, 16),
          mats.goldBright
        );
        handle.rotation.y = Math.PI / 2;
        handle.position.set(xSide, -0.1, 0);
        group.add(handle);
      });

      // 10. Ground aura ring
      const aura = new THREE.Mesh(
        new THREE.TorusGeometry(0.76, 0.02, 8, 42),
        mats.goldRing
      );
      aura.rotation.x = Math.PI / 2;
      aura.position.y = -0.44;
      aura.userData.isHalo = true;
      group.add(aura);
      break;
    }
  }

  // Generous invisible touch hit-sphere for easy mobile tapping
  const hitRadius = kind === TreasureKind.Chest ? 0.98 : 0.82;
  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(hitRadius, 12, 10),
    mats.hitProxy
  );
  hitMesh.userData.treasureId = id;
  hitMesh.layers.set(1);
  group.add(hitMesh);

  return group;
}
