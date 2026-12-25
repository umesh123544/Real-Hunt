import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PvpWeaponId } from './pvpWeapons';
import { GunMaterialLib } from './fpGun3dMaterials';

export interface WeaponRig3D {
  root: THREE.Group;
  slideOrBolt: THREE.Object3D | null;
  slideAxis: 'z' | 'x';
  slideKickDist: number;
  magazine: THREE.Object3D | null;
  pumpForend: THREE.Object3D | null;
  leftArmGroup: THREE.Group;
  rightArmGroup: THREE.Group;
  muzzleTip: THREE.Object3D;
  ejectionPort: THREE.Object3D;
  restPos: THREE.Vector3;
  restRot: THREE.Euler;
  dispose: () => void;
}

function rbox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  radius = 0.008,
  seg = 2
): THREE.Mesh {
  const maxR = Math.min(w, h, d) * 0.42;
  const m = new THREE.Mesh(
    new RoundedBoxGeometry(w, h, d, seg, Math.min(radius, maxR)),
    mat
  );
  m.position.set(x, y, z);
  return m;
}

function cyl(
  rt: number,
  rb: number,
  len: number,
  mat: THREE.Material,
  seg = 16,
  rotX = Math.PI / 2,
  x = 0,
  y = 0,
  z = 0
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, len, seg), mat);
  m.rotation.x = rotX;
  m.position.set(x, y, z);
  return m;
}

function sphere(
  radius: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  seg = 10
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, seg, seg), mat);
  m.position.set(x, y, z);
  return m;
}

function torus(
  radius: number,
  tube: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rotX = 0,
  rotY = 0
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 10, 22), mat);
  m.position.set(x, y, z);
  m.rotation.set(rotX, rotY, 0);
  return m;
}

/**
 * Builds an extruded contoured rifle stock profile along the Z axis (depth = thickness).
 */
function buildContouredStock(
  points: Array<[number, number]>,
  thickness: number,
  mat: THREE.Material,
  bevel = 0.008
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  // Center extrusion on X=0 and align shape X along weapon +Z axis
  geo.translate(0, 0, -thickness * 0.5);
  geo.rotateY(-Math.PI / 2);
  return new THREE.Mesh(geo, mat);
}

/**
 * Builds a tapered organic arm curve mesh (wider muscular forearm tapering naturally
 * into the wrist with subtle fabric folds) extending deep behind/below camera.
 */
function buildTaperedForearmMesh(
  curve: THREE.CatmullRomCurve3,
  radiusStart: number,
  radiusEnd: number,
  mat: THREE.Material,
  tubularSegs = 24,
  radialSegs = 16
): THREE.Mesh {
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, p);
    const baseR = radiusStart * (1 - t) + radiusEnd * t;
    const bulge = Math.sin(t * Math.PI) * 0.012;
    const rx = (baseR + bulge) * 1.1;
    const ry = (baseR + bulge) * 0.91;
    const N = frames.normals[i];
    const B = frames.binormals[i];

    for (let j = 0; j <= radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const wrinkle = 1 + Math.sin(t * 32 + cos * 2.4) * 0.028 * (1 - t * 0.35);
      v.copy(p)
        .addScaledVector(N, cos * rx * wrinkle)
        .addScaledVector(B, sin * ry * wrinkle);
      positions.push(v.x, v.y, v.z);
      uvs.push(j / radialSegs, t * 2.4);
    }
  }

  const row = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + (j + 1);
      const d = i * row + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

/**
 * Adds a high-detail tactical field wristwatch (TAC-OPS 300M, NATO olive strap,
 * brushed steel rotating bezel, crown knob & luminous tritium dial) on the bare wrist!
 */
function buildTacticalWatch(mats: GunMaterialLib): THREE.Group {
  const watch = new THREE.Group();
  // Woven olive NATO strap wrapping wrist
  watch.add(cyl(0.0525, 0.0545, 0.036, mats.watchStrap, 20, Math.PI / 2, 0, 0, 0));
  watch.add(torus(0.053, 0.004, mats.steelWorn, 0, 0, 0.014, 0, 0)); // keeper ring
  // Brushed stainless steel diver watch case resting on top-outer side of wrist
  const caseGrp = new THREE.Group();
  caseGrp.position.set(0.0, 0.052, 0.0);
  caseGrp.add(cyl(0.025, 0.026, 0.014, mats.steelWorn, 20, 0, 0, 0, 0));
  caseGrp.add(torus(0.024, 0.0038, mats.steelDark, 0, 0.006, 0, Math.PI / 2, 0));
  // Recessed crown knob
  caseGrp.add(cyl(0.0052, 0.0052, 0.012, mats.chrome, 10, 0, 0.028, 0.0, 0));
  caseGrp.children[caseGrp.children.length - 1].rotation.z = Math.PI / 2;
  // Luminous TAC-OPS 300M dial face
  const dial = new THREE.Mesh(new THREE.CircleGeometry(0.0215, 22), mats.watchFace);
  dial.rotation.x = -Math.PI / 2;
  dial.position.y = 0.0078;
  caseGrp.add(dial);
  // Subtle curved sapphire crystal ring highlight
  caseGrp.add(torus(0.0215, 0.0012, mats.chrome, 0, 0.0082, 0, Math.PI / 2, 0));
  watch.add(caseGrp);
  return watch;
}

/**
 * Adds a 3-phalanx articulated gloved finger with molded rubber protection ribs
 * and double-stitched knuckle flex seams wrapping tightly around the grip.
 */
function buildArticulatedFinger(
  gloveMat: THREE.Material,
  perfMat: THREE.Material,
  armorMat: THREE.Material,
  stitchMat: THREE.Material,
  x: number,
  y: number,
  z: number,
  lengthScale: number,
  curlScale = 1,
  skinTipMat?: THREE.Material
): THREE.Group {
  const f = new THREE.Group();
  f.position.set(x, y, z);

  // Proximal phalanx
  const p1 = new THREE.Group();
  p1.rotation.x = 0.34 * curlScale;
  const seg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.038 * lengthScale, 6, 10), gloveMat);
  seg1.rotation.x = Math.PI / 2;
  seg1.position.set(0, 0, -0.02 * lengthScale);
  p1.add(seg1);
  // Molded ventilated rubber knuckle rib guard
  p1.add(rbox(0.022, 0.01, 0.02, armorMat, 0, 0.012, -0.019 * lengthScale, 0.004, 2));
  p1.add(rbox(0.016, 0.004, 0.009, perfMat, 0, 0.016, -0.019 * lengthScale, 0.002, 1));
  p1.add(torus(0.0126, 0.0019, stitchMat, 0, 0, -0.036 * lengthScale, 0, 0));

  // Middle phalanx
  const p2 = new THREE.Group();
  p2.position.set(0, 0, -0.042 * lengthScale);
  p2.rotation.x = 0.72 * curlScale;
  const seg2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0118, 0.03 * lengthScale, 6, 10), gloveMat);
  seg2.rotation.x = Math.PI / 2;
  seg2.position.set(0, 0, -0.016 * lengthScale);
  p2.add(seg2);
  p2.add(rbox(0.019, 0.008, 0.015, armorMat, 0, 0.0105, -0.015 * lengthScale, 0.003, 2));

  // Distal fingertip segment
  const p3 = new THREE.Group();
  p3.position.set(0, 0, -0.033 * lengthScale);
  p3.rotation.x = 0.68 * curlScale;
  const seg3 = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.0106, 0.022 * lengthScale, 6, 10),
    skinTipMat ?? gloveMat
  );
  seg3.rotation.x = Math.PI / 2;
  seg3.position.set(0, 0, -0.011 * lengthScale);
  p3.add(seg3);

  p2.add(p3);
  p1.add(p2);
  f.add(p1);
  return f;
}

/**
 * Museum-grade AAA tactical arm: tapered ripstop jacket sleeve with rolled cuff hem,
 * vein-shaded bare wrist, TAC-OPS 300M luminous field wristwatch (left wrist!),
 * Velcro glove strap + steel buckle, perforated ventilated leather metacarpal panel,
 * 4 domed carbon-fiber knuckle pods, 3-phalanx articulated fingers & fingernail thumb!
 */
function buildTacticalArm(
  shoulderPos: THREE.Vector3,
  wristPos: THREE.Vector3,
  mats: GunMaterialLib,
  gloveMat: THREE.Material,
  side: 'left' | 'right',
  options?: {
    showSkinWrist?: boolean;
    fingerCurl?: number;
    bareThumbTip?: boolean;
    handRoll?: number;
    palmScale?: number;
    showWatch?: boolean;
  }
): THREE.Group {
  const showSkinWrist = options?.showSkinWrist ?? true;
  const fingerCurl = options?.fingerCurl ?? 1.05;
  const bareThumbTip = options?.bareThumbTip ?? true;
  const handRoll = options?.handRoll ?? 0;
  const palmScale = options?.palmScale ?? 1.0;
  const showWatch = options?.showWatch ?? side === 'left';

  const arm = new THREE.Group();
  const dir = new THREE.Vector3().subVectors(wristPos, shoulderPos);
  const wristAxis = dir.clone().normalize();

  const midCurve = shoulderPos
    .clone()
    .lerp(wristPos, 0.44)
    .add(new THREE.Vector3(side === 'left' ? -0.055 : 0.055, -0.032, 0.015));
  const sleeveEnd = wristPos.clone().addScaledVector(wristAxis, -0.095);
  const curve = new THREE.CatmullRomCurve3([shoulderPos.clone(), midCurve, sleeveEnd]);

  // Tapered ripstop tactical jacket sleeve with fabric wrinkles
  arm.add(buildTaperedForearmMesh(curve, 0.09, 0.066, mats.sleeve, 24, 16));

  // Rolled double-hem jacket cuff + AO crease ring
  const sleeveHem = cyl(0.071, 0.068, 0.034, mats.sleeve, 16, 0, 0, 0, 0);
  sleeveHem.position.copy(sleeveEnd);
  sleeveHem.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), wristAxis);
  arm.add(sleeveHem);

  const cuffAO = torus(0.058, 0.006, mats.darkBore, 0, 0, 0, Math.PI / 2, 0);
  cuffAO.position.copy(wristPos).addScaledVector(wristAxis, -0.082);
  cuffAO.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), wristAxis);
  arm.add(cuffAO);

  // Bare human wrist peeking cleanly between jacket sleeve and glove cuff
  if (showSkinWrist) {
    const skinBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.055, 0.11, 18), mats.skin);
    skinBridge.position.copy(wristPos).addScaledVector(wristAxis, -0.052);
    skinBridge.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), wristAxis);
    arm.add(skinBridge);
  }

  // Hand coordinate frame anchored at wristPos
  const handGroup = new THREE.Group();
  handGroup.position.copy(wristPos);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), wristAxis);
  handGroup.quaternion.copy(q);
  handGroup.rotateZ(handRoll);
  handGroup.scale.setScalar(palmScale);

  // Tactical TAC-OPS 300M field wristwatch strapped right on left wrist!
  if (showWatch && showSkinWrist) {
    const watch = buildTacticalWatch(mats);
    watch.position.set(0, 0, 0.052);
    handGroup.add(watch);
  }

  // Neoprene glove collar + Velcro strap + brushed metal cinch buckle + contrast stitch
  handGroup.add(cyl(0.06, 0.055, 0.072, gloveMat, 18, Math.PI / 2, 0, -0.004, 0.008));
  handGroup.add(cyl(0.063, 0.063, 0.025, mats.rubber, 18, Math.PI / 2, 0, -0.004, 0.004));
  handGroup.add(rbox(0.07, 0.022, 0.024, mats.leatherArmor, 0, 0.047, 0.004, 0.005, 2));
  handGroup.add(rbox(0.023, 0.013, 0.029, mats.steelWorn, side === 'left' ? -0.029 : 0.029, 0.05, 0.004, 0.003, 2));
  handGroup.add(torus(0.057, 0.0024, mats.stitching, 0, -0.004, -0.022, 0, 0));

  // Sculpted rounded metacarpal palm body + rubberized palm heel grip pad
  handGroup.add(rbox(0.124, 0.072, 0.132, gloveMat, 0, -0.008, -0.068, 0.024, 3));
  handGroup.add(rbox(0.114, 0.036, 0.074, mats.rubber, 0, -0.033, -0.048, 0.014, 2));

  // Perforated breathable leather panel inset across back-of-hand + armored shield
  handGroup.add(rbox(0.106, 0.018, 0.088, mats.leatherPerf, 0, 0.026, -0.068, 0.008, 2));
  handGroup.add(rbox(0.098, 0.016, 0.044, mats.leatherArmor, 0, 0.034, -0.092, 0.007, 2));
  handGroup.add(rbox(0.094, 0.006, 0.008, mats.stitching, 0, 0.037, -0.042, 0.002, 1));
  handGroup.add(rbox(0.094, 0.006, 0.008, mats.stitching, 0, 0.039, -0.068, 0.002, 1));

  // 4 domed carbon-fiber knuckle shell pods + 3-phalanx curved articulated fingers
  const knuckleLens = [0.96, 1.08, 1.02, 0.84];
  for (let i = 0; i < 4; i++) {
    const fx = (i - 1.5) * 0.0275;
    const archY = 0.031 - Math.abs(i - 1.3) * 0.0045;
    const archZ = -0.118 + Math.abs(i - 1.3) * 0.007;
    const kn = sphere(0.016, mats.leatherArmor, fx, archY, archZ, 12);
    kn.scale.set(1.06, 0.74, 1.18);
    handGroup.add(kn);

    const finger = buildArticulatedFinger(
      gloveMat,
      mats.leatherPerf,
      mats.leatherArmor,
      mats.stitching,
      fx,
      0.016 - Math.abs(i - 1.3) * 0.004,
      archZ - 0.008,
      knuckleLens[i],
      i === 0 && side === 'right' ? fingerCurl * 0.78 : fingerCurl,
      undefined
    );
    handGroup.add(finger);
  }

  // Anatomical opposing thumb: fleshy thenar pad + double-stitched seam + bare skin tip + glossy nail
  const sx = side === 'left' ? 1 : -1;
  const thumbGroup = new THREE.Group();
  thumbGroup.position.set(sx * 0.056, 0.004, -0.044);
  thumbGroup.rotation.set(0.24, sx * -0.46, sx * -0.62);

  const thenar = sphere(0.029, gloveMat, 0, -0.004, -0.016, 12);
  thenar.scale.set(0.95, 0.8, 1.28);
  thumbGroup.add(thenar);
  thumbGroup.add(torus(0.024, 0.002, mats.stitching, 0, 0.006, -0.026, 0.4, 0));

  const tSeg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0152, 0.038, 6, 10), gloveMat);
  tSeg1.rotation.x = Math.PI / 2;
  tSeg1.position.set(0, 0.006, -0.042);
  thumbGroup.add(tSeg1);
  thumbGroup.add(torus(0.015, 0.0022, mats.stitching, 0, 0.006, -0.06, 0, 0));

  const tTipMat = bareThumbTip ? mats.skin : gloveMat;
  const tSeg2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0134, 0.028, 6, 10), tTipMat);
  tSeg2.rotation.x = Math.PI / 2 + 0.18;
  tSeg2.position.set(0, 0.012, -0.078);
  thumbGroup.add(tSeg2);

  if (bareThumbTip) {
    const nail = rbox(0.0135, 0.0042, 0.0165, mats.nail, 0, 0.0245, -0.086, 0.002, 2);
    nail.rotation.x = 0.22;
    thumbGroup.add(nail);
  }

  handGroup.add(thumbGroup);
  arm.add(handGroup);
  return arm;
}

function addPicatinnyRail(
  parent: THREE.Group,
  startZ: number,
  endZ: number,
  y: number,
  width: number,
  teeth: number,
  mat: THREE.Material,
  boltMat?: THREE.Material
) {
  const baseLen = Math.abs(endZ - startZ);
  const midZ = (startZ + endZ) * 0.5;
  parent.add(rbox(width, 0.014, baseLen, mat, 0, y, midZ, 0.003, 1));
  for (let i = 0; i < teeth; i++) {
    const t = teeth === 1 ? 0.5 : i / (teeth - 1);
    const z = startZ + (endZ - startZ) * t;
    parent.add(rbox(width * 1.14, 0.011, 0.016, mat, 0, y + 0.01, z, 0.0025, 1));
  }
  if (boltMat) {
    parent.add(cyl(0.0052, 0.0052, width * 1.2, boltMat, 8, Math.PI / 2, 0, y, startZ + (endZ - startZ) * 0.2));
    parent.add(cyl(0.0052, 0.0052, width * 1.2, boltMat, 8, Math.PI / 2, 0, y, startZ + (endZ - startZ) * 0.8));
  }
}

function addRivets(
  parent: THREE.Group,
  xs: number[],
  coords: Array<[number, number]>,
  mat: THREE.Material,
  r = 0.005
) {
  for (const x of xs) {
    for (const [y, z] of coords) {
      const rv = sphere(r, mat, x, y, z, 8);
      rv.scale.set(0.55, 1, 1);
      parent.add(rv);
    }
  }
}

function addHollowMuzzle(
  parent: THREE.Group,
  outerR: number,
  innerR: number,
  len: number,
  metalMat: THREE.Material,
  boreMat: THREE.Material,
  x: number,
  y: number,
  z: number
) {
  parent.add(cyl(outerR, outerR, len, metalMat, 20, Math.PI / 2, x, y, z));
  // Dark recessed barrel bore + AO collar ring at receiver end
  parent.add(cyl(innerR, innerR, 0.016, boreMat, 16, Math.PI / 2, x, y, z - len * 0.5 + 0.004));
  parent.add(torus((outerR + innerR) * 0.5, (outerR - innerR) * 0.45, metalMat, x, y, z - len * 0.5, 0, 0));
  parent.add(torus(outerR * 1.03, 0.0032, boreMat, x, y, z + len * 0.48, 0, 0));
}

function addDecalPlate(
  parent: THREE.Group,
  w: number,
  h: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  side: 'left' | 'right' = 'left'
) {
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  plate.position.set(x, y, z);
  plate.rotation.y = side === 'left' ? -Math.PI / 2 : Math.PI / 2;
  parent.add(plate);
}

export function buildWeaponRig3D(weaponId: PvpWeaponId, mats: GunMaterialLib): WeaponRig3D {
  const root = new THREE.Group();
  const gunBody = new THREE.Group();
  root.add(gunBody);

  let slideOrBolt: THREE.Object3D | null = null;
  const slideAxis: 'z' | 'x' = 'z';
  let slideKickDist = 0.065;
  let magazine: THREE.Object3D | null = null;
  let pumpForend: THREE.Object3D | null = null;
  const muzzleTip = new THREE.Object3D();
  const ejectionPort = new THREE.Object3D();
  gunBody.add(muzzleTip);
  gunBody.add(ejectionPort);

  let leftArmGroup: THREE.Group;
  let rightArmGroup: THREE.Group;
  let restPos = new THREE.Vector3(0.27, -0.195, -0.72);
  let restRot = new THREE.Euler(0.025, 0.14, 0);

  if (weaponId === 'pistol') {
    // === M9 / P250 TACTICAL — TWO-HANDED CS2 STANCE (Image 3!) ===
    restPos = new THREE.Vector3(0.14, -0.17, -0.62);
    restRot = new THREE.Euler(0.035, 0.08, 0);

    // Beveled polymer lower frame & dust cover + serial engraving decal plate
    gunBody.add(rbox(0.064, 0.056, 0.34, mats.polymer, 0, 0.0, -0.14, 0.01, 2));
    addPicatinnyRail(gunBody, -0.2, -0.3, -0.031, 0.044, 4, mats.polymer);
    addDecalPlate(gunBody, 0.095, 0.024, mats.receiverDecal, -0.0325, 0.004, -0.21, 'left');
    gunBody.add(rbox(0.052, 0.028, 0.068, mats.polymer, 0, 0.016, 0.042, 0.009, 2));

    // Curved trigger guard loop + steel trigger + lanyard loop!
    gunBody.add(rbox(0.022, 0.01, 0.084, mats.polymer, 0, -0.054, -0.068, 0.003, 2));
    gunBody.add(rbox(0.022, 0.038, 0.011, mats.polymer, 0, -0.034, -0.108, 0.003, 2));
    const trigger = rbox(0.009, 0.032, 0.011, mats.steelWorn, 0, -0.028, -0.056, 0.003, 2);
    trigger.rotation.x = 0.25;
    gunBody.add(trigger);
    gunBody.add(torus(0.009, 0.0028, mats.steelDark, 0, -0.184, 0.072, 0, Math.PI / 2));

    // Checkered grip + hex screws + flared magwell + AO ring
    const grip = rbox(0.06, 0.19, 0.09, mats.polymer, 0, -0.095, 0.014, 0.012, 2);
    grip.rotation.x = 0.24;
    gunBody.add(grip);
    const gripPanelL = rbox(0.006, 0.138, 0.064, mats.gripCheckered, -0.03, -0.096, 0.014, 0.002, 1);
    gripPanelL.rotation.x = 0.24;
    gunBody.add(gripPanelL);
    const gripPanelR = rbox(0.006, 0.138, 0.064, mats.gripCheckered, 0.03, -0.096, 0.014, 0.002, 1);
    gripPanelR.rotation.x = 0.24;
    gunBody.add(gripPanelR);
    addRivets(gunBody, [-0.034, 0.034], [[-0.058, 0.006], [-0.128, 0.022]], mats.chrome, 0.0058);
    gunBody.add(rbox(0.068, 0.016, 0.096, mats.steelDark, 0, -0.18, 0.036, 0.004, 2));

    // Slide-stop lever, takedown latch, mag-release, external hammer & safety dots
    gunBody.add(rbox(0.009, 0.012, 0.044, mats.steelWorn, -0.035, 0.016, -0.05, 0.003, 1));
    gunBody.add(rbox(0.012, 0.016, 0.02, mats.steelWorn, -0.035, -0.018, -0.022, 0.003, 1));
    gunBody.add(cyl(0.007, 0.007, 0.072, mats.steelWorn, 10, Math.PI / 2, 0, 0.008, -0.14));
    const hammer = rbox(0.014, 0.036, 0.022, mats.steelWorn, 0, 0.05, 0.042, 0.004, 2);
    hammer.rotation.x = -0.35;
    gunBody.add(hammer);
    gunBody.add(sphere(0.0045, mats.safetyRed, -0.036, 0.036, 0.005, 8));
    gunBody.add(sphere(0.0045, mats.safetyRed, 0.036, 0.036, 0.005, 8));

    // Detachable steel mag + top brass 9mm round visible during reload!
    const mag = new THREE.Group();
    const magCore = rbox(0.044, 0.16, 0.068, mats.steelDark, 0, -0.112, 0.018, 0.006, 2);
    magCore.rotation.x = 0.24;
    mag.add(magCore);
    mag.add(cyl(0.0065, 0.0065, 0.038, mats.brass, 10, Math.PI / 2, 0, -0.026, 0.0));
    const magBase = rbox(0.052, 0.022, 0.08, mats.rubber, 0, -0.19, 0.036, 0.005, 2);
    magBase.rotation.x = 0.24;
    mag.add(magBase);
    gunBody.add(mag);
    magazine = mag;

    // Chamfered CNC slide + deep serrations + loaded brass peeking inside ejection port!
    const slide = new THREE.Group();
    slide.add(rbox(0.066, 0.062, 0.354, mats.steel, 0, 0.054, -0.14, 0.011, 3));
    slide.add(rbox(0.046, 0.014, 0.348, mats.steelDark, 0, 0.088, -0.14, 0.005, 2));
    addDecalPlate(slide, 0.105, 0.024, mats.receiverDecal, -0.0335, 0.056, -0.16, 'left');
    for (let i = 0; i < 7; i++) {
      slide.add(rbox(0.069, 0.042, 0.005, mats.darkBore, 0, 0.054, -0.008 - i * 0.013, 0.001, 1));
    }
    for (let i = 0; i < 4; i++) {
      slide.add(rbox(0.069, 0.038, 0.005, mats.darkBore, 0, 0.054, -0.248 - i * 0.013, 0.001, 1));
    }
    // Recessed open ejection port + chrome barrel hood + peeking brass round!
    slide.add(rbox(0.032, 0.022, 0.088, mats.darkBore, 0.022, 0.066, -0.125, 0.003, 1));
    slide.add(rbox(0.036, 0.022, 0.072, mats.chrome, 0.012, 0.067, -0.125, 0.005, 2));
    slide.add(cyl(0.0058, 0.0058, 0.03, mats.brass, 10, Math.PI / 2, 0.026, 0.064, -0.125));
    slide.add(rbox(0.008, 0.009, 0.036, mats.steelWorn, 0.034, 0.062, -0.072, 0.002, 1));
    // Novak rear notch sight + glowing green tritium night dots
    slide.add(rbox(0.018, 0.019, 0.024, mats.steelDark, -0.02, 0.1, 0.016, 0.003, 2));
    slide.add(rbox(0.018, 0.019, 0.024, mats.steelDark, 0.02, 0.1, 0.016, 0.003, 2));
    slide.add(sphere(0.0055, mats.whiteDot, -0.02, 0.1, 0.029, 8));
    slide.add(sphere(0.0055, mats.whiteDot, 0.02, 0.1, 0.029, 8));
    slide.add(rbox(0.013, 0.02, 0.02, mats.steelDark, 0, 0.1, -0.3, 0.003, 2));
    slide.add(sphere(0.0052, mats.tritium, 0, 0.102, -0.289, 8));
    addHollowMuzzle(slide, 0.0155, 0.0105, 0.056, mats.chrome, mats.darkBore, 0, 0.054, -0.33);
    slide.add(cyl(0.009, 0.009, 0.026, mats.steelWorn, 10, Math.PI / 2, 0, 0.024, -0.318));

    gunBody.add(slide);
    slideOrBolt = slide;
    slideKickDist = 0.088;

    muzzleTip.position.set(0, 0.056, -0.38);
    ejectionPort.position.set(0.048, 0.068, -0.125);

    rightArmGroup = buildTacticalArm(
      new THREE.Vector3(0.42, -0.84, 1.0),
      new THREE.Vector3(0.044, -0.082, 0.165),
      mats,
      mats.leather,
      'right',
      { showSkinWrist: true, fingerCurl: 1.12, bareThumbTip: true, handRoll: -0.24, showWatch: false }
    );
    leftArmGroup = buildTacticalArm(
      new THREE.Vector3(-0.34, -0.86, 1.0),
      new THREE.Vector3(-0.044, -0.088, 0.125),
      mats,
      mats.leather,
      'left',
      { showSkinWrist: true, fingerCurl: 1.18, bareThumbTip: true, handRoll: 0.28, showWatch: true }
    );
  } else if (weaponId === 'smg') {
    // === MP5 / UMP TACTICAL SMG — TRANSLUCENT AMMO WINDOW + FOREGRIP (Image 2!) ===
    restPos = new THREE.Vector3(0.26, -0.185, -0.68);
    restRot = new THREE.Euler(0.02, 0.15, 0);

    gunBody.add(rbox(0.09, 0.112, 0.56, mats.steelDark, 0, 0.024, -0.18, 0.016, 3));
    gunBody.add(rbox(0.072, 0.036, 0.52, mats.steel, 0, 0.082, -0.18, 0.012, 2));
    addDecalPlate(gunBody, 0.11, 0.026, mats.receiverDecal, -0.0455, 0.032, -0.12, 'left');
    gunBody.add(rbox(0.068, 0.062, 0.22, mats.polymer, 0, -0.036, -0.05, 0.008, 2));
    gunBody.add(rbox(0.014, 0.014, 0.038, mats.steelWorn, -0.038, -0.026, -0.02, 0.003, 1));
    gunBody.add(sphere(0.005, mats.safetyRed, -0.036, -0.012, -0.032, 8));
    gunBody.add(sphere(0.005, mats.whiteDot, -0.036, -0.012, -0.012, 8));
    gunBody.add(rbox(0.022, 0.01, 0.086, mats.polymer, 0, -0.076, -0.04, 0.003, 1));
    const trg = rbox(0.01, 0.03, 0.012, mats.steelWorn, 0, -0.055, -0.032, 0.003, 1);
    trg.rotation.x = 0.24;
    gunBody.add(trg);

    // Top Picatinny rail + side accessory rail + sling loop eyelet
    addPicatinnyRail(gunBody, 0.04, -0.44, 0.104, 0.06, 14, mats.polymer, mats.steelWorn);
    addPicatinnyRail(gunBody, -0.26, -0.43, 0.02, 0.018, 5, mats.polymer);
    gunBody.add(torus(0.016, 0.004, mats.steelWorn, -0.052, 0.012, 0.09, 0, Math.PI / 2));

    gunBody.add(rbox(0.094, 0.092, 0.22, mats.polymer, 0, 0.014, -0.35, 0.018, 2));
    for (let i = 0; i < 4; i++) {
      const vz = -0.28 - i * 0.042;
      gunBody.add(rbox(0.098, 0.016, 0.026, mats.darkBore, 0, 0.028, vz, 0.003, 1));
      gunBody.add(rbox(0.098, 0.016, 0.026, mats.darkBore, 0, -0.002, vz, 0.003, 1));
    }
    gunBody.add(cyl(0.025, 0.025, 0.14, mats.steel, 16, Math.PI / 2, 0, 0.032, -0.51));
    addHollowMuzzle(gunBody, 0.021, 0.013, 0.088, mats.steelDark, mats.darkBore, 0, 0.032, -0.615);
    gunBody.add(torus(0.026, 0.0055, mats.steel, 0, 0.118, -0.455, 0, 0));
    gunBody.add(rbox(0.007, 0.022, 0.008, mats.tritium, 0, 0.106, -0.455, 0.002, 1));
    gunBody.add(cyl(0.024, 0.024, 0.044, mats.steelDark, 14, 0, 0, 0.122, 0.032));
    gunBody.add(rbox(0.062, 0.026, 0.05, mats.steel, 0, 0.104, 0.032, 0.006, 2));

    gunBody.add(rbox(0.048, 0.028, 0.052, mats.steelDark, 0, -0.038, -0.34, 0.005, 2));
    gunBody.add(cyl(0.024, 0.021, 0.165, mats.gripCheckered, 14, 0, 0, -0.125, -0.34));
    for (let i = 0; i < 4; i++) {
      gunBody.add(torus(0.023, 0.003, mats.rubber, 0, -0.075 - i * 0.03, -0.34, Math.PI / 2, 0));
    }

    const pGrip = rbox(0.056, 0.18, 0.078, mats.gripCheckered, 0, -0.105, 0.032, 0.012, 2);
    pGrip.rotation.x = 0.28;
    gunBody.add(pGrip);
    gunBody.add(cyl(0.022, 0.022, 0.088, mats.steel, 12, 0, 0.03, 0.022, 0.11));
    gunBody.add(rbox(0.042, 0.022, 0.34, mats.polymer, 0, 0.048, 0.26, 0.006, 2));
    gunBody.add(rbox(0.042, 0.022, 0.34, mats.polymer, 0, -0.018, 0.26, 0.006, 2));
    gunBody.add(rbox(0.05, 0.12, 0.03, mats.rubber, 0, 0.012, 0.43, 0.008, 2));

    // Waffle-ribbed translucent polymer mag showing stacked REAL BRASS 9mm rounds inside!
    const mag = new THREE.Group();
    const magBox = rbox(0.046, 0.295, 0.07, mats.steelDark, 0, -0.145, -0.18, 0.008, 2);
    magBox.rotation.x = 0.08;
    mag.add(magBox);
    // Translucent witness window strip on left side + gleaming brass bullets stacked inside!
    const winPanel = rbox(0.006, 0.19, 0.032, mats.magWindow, -0.024, -0.145, -0.18, 0.002, 1);
    winPanel.rotation.x = 0.08;
    mag.add(winPanel);
    for (let i = 0; i < 6; i++) {
      mag.add(cyl(0.007, 0.007, 0.03, mats.brass, 10, Math.PI / 2, -0.016, -0.08 - i * 0.028, -0.175 - i * 0.002));
      const rib = rbox(0.05, 0.01, 0.068, mats.polymer, 0, -0.07 - i * 0.034, -0.175 - i * 0.003, 0.002, 1);
      rib.rotation.x = 0.08;
      mag.add(rib);
    }
    mag.add(rbox(0.054, 0.022, 0.078, mats.rubber, 0, -0.29, -0.192, 0.005, 2));
    gunBody.add(mag);
    magazine = mag;

    gunBody.add(rbox(0.024, 0.032, 0.115, mats.darkBore, 0.038, 0.04, -0.14, 0.003, 1));
    const bolt = new THREE.Group();
    bolt.add(rbox(0.022, 0.026, 0.11, mats.chrome, 0.04, 0.04, -0.14, 0.004, 2));
    const hkKnob = cyl(0.009, 0.009, 0.048, mats.polymer, 10, 0, -0.052, 0.068, -0.4);
    hkKnob.rotation.z = 1.25;
    bolt.add(hkKnob);
    gunBody.add(bolt);
    slideOrBolt = bolt;
    slideKickDist = 0.072;

    addRivets(gunBody, [-0.046, 0.046], [[0.04, 0.06], [-0.01, 0.06], [0.02, -0.22]], mats.chrome, 0.005);

    muzzleTip.position.set(0, 0.032, -0.68);
    ejectionPort.position.set(0.06, 0.042, -0.14);

    rightArmGroup = buildTacticalArm(
      new THREE.Vector3(0.56, -0.84, 1.0),
      new THREE.Vector3(0.054, -0.105, 0.125),
      mats,
      mats.leather,
      'right',
      { showSkinWrist: true, fingerCurl: 1.15, bareThumbTip: true, handRoll: -0.2, showWatch: false }
    );
    leftArmGroup = buildTacticalArm(
      new THREE.Vector3(-0.34, -0.82, 0.9),
      new THREE.Vector3(-0.07, -0.12, -0.32),
      mats,
      mats.leather,
      'left',
      { showSkinWrist: true, fingerCurl: 1.22, bareThumbTip: true, handRoll: 0.35, showWatch: true }
    );
  } else if (weaponId === 'rifle') {
    // === AK-47 ASSAULT RIFLE — CONTOURED WALNUT STOCK + STAMPED STEEL + RIVETS (Image 4!) ===
    restPos = new THREE.Vector3(0.27, -0.19, -0.72);
    restRot = new THREE.Euler(0.025, 0.14, 0);

    gunBody.add(rbox(0.078, 0.102, 0.44, mats.steelDark, 0, 0.0, -0.12, 0.01, 2));
    gunBody.add(rbox(0.074, 0.048, 0.435, mats.steel, 0, 0.068, -0.11, 0.02, 3));
    for (let i = 0; i < 4; i++) {
      gunBody.add(rbox(0.018, 0.01, 0.32, mats.steelWorn, -0.022 + i * 0.0145, 0.094, -0.1, 0.003, 1));
    }
    gunBody.add(rbox(0.022, 0.022, 0.026, mats.steelWorn, 0, 0.062, 0.115, 0.004, 1));
    addDecalPlate(gunBody, 0.105, 0.026, mats.receiverDecal, -0.0395, 0.008, -0.15, 'left');
    const selector = rbox(0.012, 0.024, 0.18, mats.steelWorn, 0.043, 0.02, -0.06, 0.004, 1);
    selector.rotation.x = 0.08;
    gunBody.add(selector);
    gunBody.add(rbox(0.01, 0.036, 0.16, mats.steel, -0.042, 0.0, -0.02, 0.002, 1));
    addRivets(
      gunBody,
      [-0.04, 0.04],
      [
        [0.028, -0.29],
        [-0.014, -0.29],
        [0.024, -0.25],
        [-0.022, -0.24],
        [0.028, 0.065],
        [-0.024, 0.065],
      ],
      mats.chrome,
      0.0054
    );

    gunBody.add(rbox(0.022, 0.009, 0.078, mats.steelDark, 0, -0.066, -0.036, 0.003, 1));
    const akTrig = rbox(0.01, 0.032, 0.012, mats.steelWorn, 0, -0.052, -0.028, 0.003, 1);
    akTrig.rotation.x = 0.28;
    gunBody.add(akTrig);

    // True contoured ExtrudeGeometry AK-47 LAMINATED WALNUT buttstock silhouette!
    const akStock = buildContouredStock(
      [
        [0.10, 0.04],
        [0.48, -0.02],
        [0.49, -0.15],
        [0.18, -0.05],
        [0.10, -0.048],
      ],
      0.048,
      mats.wood,
      0.009
    );
    gunBody.add(akStock);
    gunBody.add(rbox(0.058, 0.128, 0.016, mats.steelDark, 0, -0.085, 0.49, 0.005, 2));
    gunBody.add(torus(0.014, 0.0035, mats.steelWorn, -0.032, -0.095, 0.38, 0, Math.PI / 2));

    const pGrip = rbox(0.052, 0.175, 0.074, mats.wood, 0, -0.112, 0.042, 0.012, 2);
    pGrip.rotation.x = 0.26;
    gunBody.add(pGrip);

    gunBody.add(rbox(0.056, 0.044, 0.088, mats.steelDark, 0, 0.094, -0.32, 0.006, 2));
    gunBody.add(rbox(0.032, 0.01, 0.078, mats.steelWorn, 0, 0.116, -0.32, 0.003, 1));
    gunBody.add(rbox(0.028, 0.004, 0.006, mats.whiteDot, 0, 0.122, -0.295, 0.001, 1));

    // Palm-swell walnut handguards + cooling slots + steel ferrules
    gunBody.add(rbox(0.078, 0.062, 0.255, mats.wood, 0, -0.01, -0.46, 0.018, 3));
    for (let i = 0; i < 2; i++) {
      gunBody.add(rbox(0.082, 0.012, 0.056, mats.darkBore, 0, 0.016, -0.42 - i * 0.075, 0.003, 1));
    }
    gunBody.add(cyl(0.028, 0.028, 0.225, mats.wood, 16, Math.PI / 2, 0, 0.058, -0.45));
    gunBody.add(rbox(0.08, 0.068, 0.024, mats.steelDark, 0, 0.006, -0.585, 0.006, 2));
    gunBody.add(rbox(0.078, 0.078, 0.022, mats.steelDark, 0, 0.016, -0.34, 0.005, 2));

    gunBody.add(cyl(0.018, 0.018, 0.44, mats.steelDark, 14, Math.PI / 2, 0, 0.056, -0.54));
    const gasBlock = rbox(0.036, 0.072, 0.05, mats.steelDark, 0, 0.044, -0.68, 0.006, 2);
    gasBlock.rotation.x = -0.36;
    gunBody.add(gasBlock);
    gunBody.add(cyl(0.015, 0.0155, 0.62, mats.steel, 16, Math.PI / 2, 0, 0.016, -0.64));
    gunBody.add(cyl(0.0048, 0.0048, 0.36, mats.chrome, 8, Math.PI / 2, 0, -0.008, -0.68));
    addHollowMuzzle(gunBody, 0.022, 0.013, 0.078, mats.steelWorn, mats.darkBore, 0, 0.016, -0.96);

    gunBody.add(rbox(0.046, 0.032, 0.032, mats.steelDark, 0, 0.034, -0.84, 0.004, 2));
    gunBody.add(rbox(0.01, 0.088, 0.022, mats.steelDark, -0.022, 0.068, -0.84, 0.003, 1));
    gunBody.add(rbox(0.01, 0.088, 0.022, mats.steelDark, 0.022, 0.068, -0.84, 0.003, 1));
    gunBody.add(cyl(0.0038, 0.0038, 0.056, mats.polymer, 8, 0, 0, 0.062, -0.84));

    // Curved ribbed banana mag + gleaming brass 7.62mm round visible on top!
    const mag = new THREE.Group();
    const magCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.04, -0.22),
      new THREE.Vector3(0, -0.155, -0.252),
      new THREE.Vector3(0, -0.295, -0.325),
    ]);
    const magTube = new THREE.Mesh(new THREE.TubeGeometry(magCurve, 14, 0.037, 10, false), mats.steelDark);
    magTube.scale.set(0.75, 1, 1.32);
    mag.add(magTube);
    mag.add(cyl(0.0068, 0.0072, 0.046, mats.brass, 10, Math.PI / 2, 0, -0.025, -0.215));
    const fp = rbox(0.062, 0.018, 0.105, mats.steelWorn, 0, -0.298, -0.33, 0.004, 2);
    fp.rotation.x = 0.45;
    mag.add(fp);
    gunBody.add(mag);
    magazine = mag;

    gunBody.add(rbox(0.022, 0.038, 0.145, mats.darkBore, 0.032, 0.044, -0.16, 0.003, 1));
    const bolt = new THREE.Group();
    bolt.add(rbox(0.022, 0.032, 0.135, mats.chrome, 0.036, 0.044, -0.16, 0.006, 2));
    bolt.add(rbox(0.044, 0.016, 0.018, mats.steelWorn, 0.066, 0.044, -0.11, 0.005, 2));
    gunBody.add(bolt);
    slideOrBolt = bolt;
    slideKickDist = 0.095;

    muzzleTip.position.set(0, 0.018, -1.01);
    ejectionPort.position.set(0.056, 0.052, -0.16);

    rightArmGroup = buildTacticalArm(
      new THREE.Vector3(0.56, -0.84, 1.0),
      new THREE.Vector3(0.056, -0.108, 0.115),
      mats,
      mats.leather,
      'right',
      { showSkinWrist: true, fingerCurl: 1.15, bareThumbTip: true, handRoll: -0.22, showWatch: false }
    );
    leftArmGroup = buildTacticalArm(
      new THREE.Vector3(-0.34, -0.82, 0.88),
      new THREE.Vector3(-0.044, -0.058, -0.45),
      mats,
      mats.leather,
      'left',
      { showSkinWrist: true, fingerCurl: 0.96, bareThumbTip: true, handRoll: 0.36, showWatch: true }
    );
  } else if (weaponId === 'shotgun') {
    // === M870 PUMP SHOTGUN — CONTOURED WALNUT STOCK + 4 DETAILED 12GA SHELLS ===
    restPos = new THREE.Vector3(0.27, -0.19, -0.72);
    restRot = new THREE.Euler(0.025, 0.14, 0);

    gunBody.add(rbox(0.088, 0.118, 0.44, mats.steel, 0, 0.01, -0.12, 0.016, 3));
    gunBody.add(rbox(0.022, 0.04, 0.14, mats.darkBore, 0.038, 0.022, -0.15, 0.004, 1));
    gunBody.add(rbox(0.02, 0.036, 0.12, mats.chrome, 0.032, 0.022, -0.15, 0.005, 2));
    // Receiver cross-pins + engraved markings
    addRivets(gunBody, [-0.044, 0.044], [[0.01, -0.08], [-0.028, 0.01]], mats.chrome, 0.0055);
    gunBody.add(rbox(0.026, 0.01, 0.082, mats.steelDark, 0, -0.068, -0.02, 0.003, 1));
    const sgTrig = rbox(0.012, 0.032, 0.012, mats.steelWorn, 0, -0.052, -0.01, 0.003, 1);
    sgTrig.rotation.x = 0.28;
    gunBody.add(sgTrig);
    gunBody.add(sphere(0.0055, mats.safetyRed, 0.015, -0.05, 0.015, 8));

    // Contoured ExtrudeGeometry walnut shotgun buttstock!
    const sgStock = buildContouredStock(
      [
        [0.09, 0.038],
        [0.2, 0.01],
        [0.49, -0.05],
        [0.5, -0.19],
        [0.22, -0.08],
        [0.09, -0.045],
      ],
      0.052,
      mats.wood,
      0.011
    );
    gunBody.add(sgStock);
    const sgPad = rbox(0.066, 0.145, 0.028, mats.rubber, 0, -0.12, 0.5, 0.008, 2);
    sgPad.rotation.x = -0.12;
    gunBody.add(sgPad);

    addHollowMuzzle(gunBody, 0.0255, 0.019, 0.72, mats.steelDark, mats.darkBore, 0, 0.055, -0.62);
    gunBody.add(cyl(0.031, 0.031, 0.42, mats.steelWorn, 14, Math.PI / 2, 0, 0.06, -0.52));
    for (let i = 0; i < 6; i++) {
      gunBody.add(rbox(0.066, 0.012, 0.034, mats.darkBore, 0, 0.076, -0.35 - i * 0.062, 0.002, 1));
    }
    gunBody.add(cyl(0.022, 0.022, 0.56, mats.steel, 14, Math.PI / 2, 0, -0.015, -0.54));
    gunBody.add(rbox(0.056, 0.11, 0.028, mats.steelDark, 0, 0.02, -0.78, 0.006, 2));
    gunBody.add(cyl(0.025, 0.025, 0.04, mats.gripCheckered, 14, Math.PI / 2, 0, -0.015, -0.83));
    gunBody.add(rbox(0.018, 0.012, 0.03, mats.steelDark, 0, 0.078, -0.94, 0.003, 1));
    gunBody.add(sphere(0.0115, mats.brass, 0, 0.092, -0.94, 12));

    gunBody.add(rbox(0.016, 0.058, 0.22, mats.polymer, -0.052, 0.012, -0.148, 0.004, 2));
    for (let i = 0; i < 4; i++) {
      const sz = -0.22 + i * 0.048;
      gunBody.add(cyl(0.0165, 0.0165, 0.092, mats.shellRed, 14, 0, -0.062, 0.018, sz));
      gunBody.add(cyl(0.0176, 0.0176, 0.026, mats.brass, 14, 0, -0.062, -0.03, sz));
      gunBody.add(cyl(0.0192, 0.0192, 0.006, mats.brass, 14, 0, -0.062, -0.043, sz));
      gunBody.add(cyl(0.0042, 0.0042, 0.004, mats.chrome, 8, 0, -0.062, -0.045, sz));
    }

    const pump = new THREE.Group();
    pump.add(cyl(0.039, 0.041, 0.265, mats.wood, 16, Math.PI / 2, 0, -0.016, -0.54));
    for (let i = 0; i < 7; i++) {
      pump.add(torus(0.039, 0.0045, mats.rubber, 0, -0.016, -0.43 - i * 0.034, 0, 0));
    }
    pump.add(rbox(0.01, 0.012, 0.26, mats.chrome, -0.032, -0.016, -0.34, 0.002, 1));
    pump.add(rbox(0.01, 0.012, 0.26, mats.chrome, 0.032, -0.016, -0.34, 0.002, 1));
    gunBody.add(pump);
    pumpForend = pump;
    slideOrBolt = pump;
    slideKickDist = 0.115;

    muzzleTip.position.set(0, 0.055, -1.01);
    ejectionPort.position.set(0.06, 0.024, -0.14);

    rightArmGroup = buildTacticalArm(
      new THREE.Vector3(0.56, -0.84, 1.0),
      new THREE.Vector3(0.052, -0.092, 0.165),
      mats,
      mats.leather,
      'right',
      { showSkinWrist: true, fingerCurl: 1.16, bareThumbTip: true, handRoll: -0.22, showWatch: false }
    );
    leftArmGroup = buildTacticalArm(
      new THREE.Vector3(-0.34, -0.82, 0.88),
      new THREE.Vector3(-0.046, -0.068, -0.53),
      mats,
      mats.leather,
      'left',
      { showSkinWrist: true, fingerCurl: 0.94, bareThumbTip: true, handRoll: 0.34, showWatch: true }
    );
  } else if (weaponId === 'lmg') {
    // === M249 SAW LMG — 5.56mm NATO STENCIL BOX + LINKED COPPER-TIPPED AMMO BELT ===
    restPos = new THREE.Vector3(0.28, -0.2, -0.74);
    restRot = new THREE.Euler(0.02, 0.13, 0);

    gunBody.add(rbox(0.118, 0.145, 0.56, mats.steelDark, 0, 0.01, -0.14, 0.014, 2));
    addRivets(
      gunBody,
      [-0.06, 0.06],
      [
        [0.05, -0.34],
        [-0.03, -0.34],
        [0.05, -0.04],
        [-0.03, -0.04],
        [0.05, 0.08],
      ],
      mats.chrome,
      0.0056
    );
    gunBody.add(rbox(0.11, 0.036, 0.42, mats.steel, 0, 0.095, -0.12, 0.008, 2));
    addPicatinnyRail(gunBody, 0.04, -0.32, 0.118, 0.066, 10, mats.polymer, mats.steelWorn);
    gunBody.add(rbox(0.096, 0.092, 0.35, mats.steelDark, 0, 0.005, -0.54, 0.014, 2));
    for (let i = 0; i < 6; i++) {
      const vz = -0.4 - i * 0.052;
      gunBody.add(rbox(0.101, 0.022, 0.026, mats.darkBore, 0, 0.02, vz, 0.003, 1));
      gunBody.add(rbox(0.026, 0.097, 0.026, mats.darkBore, 0, 0.008, vz, 0.003, 1));
    }
    addHollowMuzzle(gunBody, 0.026, 0.015, 0.1, mats.steelWorn, mats.darkBore, 0, 0.03, -0.96);
    gunBody.add(cyl(0.021, 0.024, 0.5, mats.steel, 16, Math.PI / 2, 0, 0.03, -0.68));
    gunBody.add(rbox(0.014, 0.09, 0.02, mats.steel, 0.032, 0.12, -0.44, 0.004, 1));
    gunBody.add(cyl(0.019, 0.019, 0.145, mats.gripCheckered, 12, Math.PI / 2, 0.032, 0.168, -0.5));
    gunBody.add(cyl(0.011, 0.011, 0.34, mats.steelDark, 10, Math.PI / 2, -0.044, -0.056, -0.58));
    gunBody.add(cyl(0.011, 0.011, 0.34, mats.steelDark, 10, Math.PI / 2, 0.044, -0.056, -0.58));
    gunBody.add(rbox(0.024, 0.022, 0.034, mats.rubber, -0.044, -0.056, -0.75, 0.004, 1));
    gunBody.add(rbox(0.024, 0.022, 0.034, mats.rubber, 0.044, -0.056, -0.75, 0.004, 1));

    // Olive 100-round ammo box WITH 5.56 MM NATO stencil decal on side!
    const mag = new THREE.Group();
    mag.add(rbox(0.142, 0.225, 0.225, mats.olivePolymer, 0.02, -0.18, -0.2, 0.016, 2));
    addDecalPlate(mag, 0.2, 0.12, mats.ammoBoxStencil, -0.052, -0.19, -0.2, 'left');
    mag.add(rbox(0.148, 0.018, 0.23, mats.steelDark, 0.02, -0.08, -0.2, 0.004, 1));
    for (let i = 0; i < 8; i++) {
      const by = -0.072 + i * 0.021;
      const bx = -0.068 - Math.sin((i / 7) * Math.PI) * 0.014;
      mag.add(cyl(0.009, 0.01, 0.052, mats.brass, 10, Math.PI / 2, bx, by, -0.19));
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.024, 10), mats.copper);
      tip.rotation.x = -Math.PI / 2;
      tip.position.set(bx, by, -0.226);
      mag.add(tip);
      mag.add(rbox(0.02, 0.011, 0.018, mats.polymer, bx, by, -0.188, 0.002, 1));
    }
    gunBody.add(mag);
    magazine = mag;

    gunBody.add(rbox(0.075, 0.122, 0.38, mats.polymer, 0, -0.01, 0.28, 0.014, 2));
    gunBody.add(rbox(0.08, 0.128, 0.03, mats.rubber, 0, -0.01, 0.47, 0.008, 2));
    const bolt = new THREE.Group();
    bolt.add(rbox(0.028, 0.034, 0.092, mats.chrome, 0.068, 0.038, -0.14, 0.005, 2));
    gunBody.add(bolt);
    slideOrBolt = bolt;
    slideKickDist = 0.082;

    muzzleTip.position.set(0, 0.03, -1.01);
    ejectionPort.position.set(0.076, 0.035, -0.18);

    rightArmGroup = buildTacticalArm(
      new THREE.Vector3(0.56, -0.84, 1.0),
      new THREE.Vector3(0.06, -0.108, 0.11),
      mats,
      mats.leather,
      'right',
      { showSkinWrist: true, fingerCurl: 1.15, bareThumbTip: true, handRoll: -0.2, showWatch: false }
    );
    leftArmGroup = buildTacticalArm(
      new THREE.Vector3(-0.34, -0.82, 0.88),
      new THREE.Vector3(-0.07, -0.08, -0.47),
      mats,
      mats.leather,
      'left',
      { showSkinWrist: true, fingerCurl: 0.96, bareThumbTip: true, handRoll: 0.34, showWatch: true }
    );
  } else {
    // === M24 & AWP PRECISION SCOPED RIFLES — ACOG OPTIC + FLIP-UP DUST CAP + DIALS (Image 1!) ===
    const isAwp = weaponId === 'sniper';
    const chassisMat = isAwp ? mats.forestPolymer : mats.olivePolymer;
    restPos = new THREE.Vector3(0.27, -0.195, -0.7);
    restRot = new THREE.Euler(0.02, 0.13, 0);

    // Sculpted beveled precision chassis + cheek riser + thumbwheel adjusters + serial plate
    gunBody.add(rbox(0.092, 0.128, 0.88, chassisMat, 0, -0.015, -0.12, 0.02, 3));
    addDecalPlate(gunBody, 0.12, 0.026, mats.receiverDecal, -0.0468, 0.018, -0.12, 'left');
    gunBody.add(rbox(0.068, 0.044, 0.24, mats.rubber, 0, 0.062, 0.22, 0.012, 2));
    gunBody.add(cyl(0.014, 0.014, 0.022, mats.gripCheckered, 12, Math.PI / 2, 0.052, 0.02, 0.18));
    gunBody.add(cyl(0.014, 0.014, 0.022, mats.gripCheckered, 12, Math.PI / 2, 0.052, 0.02, 0.28));
    addPicatinnyRail(gunBody, 0.08, -0.46, 0.058, 0.062, 14, mats.steelDark, mats.steelWorn);
    gunBody.add(cyl(0.022, 0.027, 0.62, mats.steelDark, 16, Math.PI / 2, 0, 0.022, -0.78));
    addHollowMuzzle(gunBody, 0.031, 0.017, 0.11, mats.steel, mats.darkBore, 0, 0.022, -1.09);
    gunBody.add(rbox(0.066, 0.016, 0.022, mats.darkBore, 0, 0.022, -1.06, 0.002, 1));
    gunBody.add(rbox(0.066, 0.016, 0.022, mats.darkBore, 0, 0.022, -1.1, 0.002, 1));

    // Folded precision bipod
    gunBody.add(rbox(0.058, 0.024, 0.062, mats.steelDark, 0, -0.09, -0.48, 0.005, 2));
    gunBody.add(cyl(0.012, 0.012, 0.28, mats.steel, 12, Math.PI / 2, -0.042, -0.095, -0.62));
    gunBody.add(cyl(0.012, 0.012, 0.28, mats.steel, 12, Math.PI / 2, 0.042, -0.095, -0.62));
    gunBody.add(rbox(0.026, 0.022, 0.036, mats.rubber, -0.042, -0.095, -0.76, 0.005, 1));
    gunBody.add(rbox(0.026, 0.022, 0.036, mats.rubber, 0.042, -0.095, -0.76, 0.005, 1));

    // High-detail ACOG / Tactical Sniper Optic Scope
    const scopeGroup = new THREE.Group();
    [-0.24, -0.08].forEach((rz) => {
      scopeGroup.add(rbox(0.064, 0.046, 0.038, mats.steelDark, 0, 0.092, rz, 0.006, 2));
      scopeGroup.add(torus(0.049, 0.012, mats.steel, 0, 0.155, rz, 0, 0));
      scopeGroup.add(cyl(0.006, 0.006, 0.072, mats.chrome, 8, Math.PI / 2, 0, 0.088, rz));
    });
    scopeGroup.add(cyl(0.044, 0.052, 0.34, mats.steelDark, 22, Math.PI / 2, 0, 0.155, -0.16));
    scopeGroup.add(cyl(0.062, 0.048, 0.125, mats.steel, 22, Math.PI / 2, 0, 0.155, -0.34));
    scopeGroup.add(cyl(0.054, 0.044, 0.095, mats.steel, 22, Math.PI / 2, 0, 0.155, 0.02));
    scopeGroup.add(torus(0.052, 0.007, mats.rubber, 0, 0.155, 0.068, 0, 0));
    scopeGroup.add(cyl(0.05, 0.05, 0.028, mats.gripCheckered, 20, Math.PI / 2, 0, 0.155, -0.03));

    // Open hinged flip-up rubber scope dust cap standing at 112° atop the objective bell!
    const flipCap = new THREE.Group();
    flipCap.position.set(0, 0.215, -0.40);
    flipCap.rotation.x = -0.35;
    flipCap.add(cyl(0.058, 0.058, 0.014, mats.rubber, 20, 0, 0, 0.056, 0));
    flipCap.children[0].rotation.z = 0;
    flipCap.children[0].rotation.x = Math.PI / 2;
    flipCap.add(rbox(0.028, 0.022, 0.018, mats.steelDark, 0, 0.005, 0, 0.004, 1));
    scopeGroup.add(flipCap);

    // Sapphire-coated ocular glass lens with glowing crosshair & range stadia etching!
    const rearLens = new THREE.Mesh(new THREE.CircleGeometry(0.044, 28), mats.opticLens);
    rearLens.position.set(0, 0.155, 0.069);
    scopeGroup.add(rearLens);

    // Glowing amber ACOG fiber-optic tube + twin steel rings
    scopeGroup.add(cyl(0.0085, 0.0085, 0.21, mats.fiberAmber, 12, Math.PI / 2, 0, 0.207, -0.17));
    scopeGroup.add(torus(0.011, 0.003, mats.steelWorn, 0, 0.207, -0.1, 0, 0));
    scopeGroup.add(torus(0.011, 0.003, mats.steelWorn, 0, 0.207, -0.24, 0, 0));

    // Numbered white-ticked elevation turret drum + windage drum!
    scopeGroup.add(cyl(0.0215, 0.0215, 0.036, mats.turretDial, 20, 0, 0, 0.218, -0.12));
    scopeGroup.add(cyl(0.02, 0.02, 0.006, mats.gripCheckered, 16, 0, 0, 0.238, -0.12));
    scopeGroup.add(cyl(0.0195, 0.0195, 0.034, mats.turretDial, 20, Math.PI / 2, 0.056, 0.155, -0.12));
    gunBody.add(scopeGroup);

    const bolt = new THREE.Group();
    bolt.add(cyl(0.019, 0.019, 0.11, mats.chrome, 14, Math.PI / 2, 0.028, 0.024, -0.06));
    const boltShaft = cyl(0.0095, 0.0095, 0.082, mats.chrome, 12, 0, 0.072, 0.018, -0.02);
    boltShaft.rotation.z = -1.12;
    bolt.add(boltShaft);
    bolt.add(sphere(0.02, mats.gripCheckered, 0.102, 0.005, -0.02, 14));
    gunBody.add(bolt);
    slideOrBolt = bolt;
    slideKickDist = 0.092;

    const mag = new THREE.Group();
    mag.add(rbox(0.062, 0.165, 0.124, mats.steelDark, 0, -0.12, -0.22, 0.008, 2));
    mag.add(cyl(0.0075, 0.0085, 0.056, mats.brass, 10, Math.PI / 2, 0, -0.035, -0.215));
    mag.add(rbox(0.068, 0.02, 0.132, mats.rubber, 0, -0.2, -0.22, 0.004, 2));
    gunBody.add(mag);
    magazine = mag;

    muzzleTip.position.set(0, 0.022, -1.15);
    ejectionPort.position.set(0.064, 0.036, -0.12);

    rightArmGroup = buildTacticalArm(
      new THREE.Vector3(0.56, -0.84, 1.0),
      new THREE.Vector3(0.062, -0.108, 0.125),
      mats,
      mats.camoGlove,
      'right',
      { showSkinWrist: true, fingerCurl: 1.14, bareThumbTip: true, handRoll: -0.2, showWatch: false }
    );
    leftArmGroup = buildTacticalArm(
      new THREE.Vector3(-0.34, -0.82, 0.88),
      new THREE.Vector3(-0.046, -0.088, -0.45),
      mats,
      mats.camoGlove,
      'left',
      { showSkinWrist: true, fingerCurl: 0.96, bareThumbTip: true, handRoll: 0.36, showWatch: true }
    );
  }

  root.add(rightArmGroup);
  root.add(leftArmGroup);
  root.position.copy(restPos);
  root.rotation.copy(restRot);

  return {
    root,
    slideOrBolt,
    slideAxis,
    slideKickDist,
    magazine,
    pumpForend,
    leftArmGroup,
    rightArmGroup,
    muzzleTip,
    ejectionPort,
    restPos,
    restRot,
    dispose: () => {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
        }
      });
    },
  };
}
