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
  triggerFingerGroup: THREE.Object3D | null;
  watchSecondHand: THREE.Object3D | null;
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
  tubularSegs = 26,
  radialSegs = 18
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
    const bulge = Math.sin(t * Math.PI) * 0.013;
    const rx = (baseR + bulge) * 1.1;
    const ry = (baseR + bulge) * 0.91;
    const N = frames.normals[i];
    const B = frames.binormals[i];

    for (let j = 0; j <= radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const wrinkle =
        1 +
        Math.sin(t * 36 + cos * 2.4) * 0.03 * (1 - t * 0.3) +
        Math.cos(t * 18 - sin * 2.0) * 0.016;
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
 * Builds a precision socket-head hex fastener screw (beveled steel flange + dark recessed hex).
 */
function addHexScrew(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  mats: GunMaterialLib,
  axis: 'x' | 'y' | 'z' = 'x',
  r = 0.0056
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const head = cyl(r, r * 1.05, r * 0.72, mats.chrome, 12, 0, 0, 0, 0);
  const socket = cyl(r * 0.48, r * 0.48, r * 0.8, mats.darkBore, 6, 0, 0, r * 0.08, 0);
  g.add(head, socket);
  if (axis === 'x') {
    g.rotation.z = x >= 0 ? -Math.PI / 2 : Math.PI / 2;
  } else if (axis === 'z') {
    g.rotation.x = z >= 0 ? Math.PI / 2 : -Math.PI / 2;
  }
  parent.add(g);
}

/**
 * Builds a compact tactical flashlight + red laser combo mounted on Picatinny rails.
 */
function addTacticalLaserModule(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  mats: GunMaterialLib,
  scale = 1
) {
  const mod = new THREE.Group();
  mod.position.set(x, y, z);
  mod.scale.setScalar(scale);
  // Rail clamp housing + adjustment bolts
  mod.add(rbox(0.036, 0.03, 0.095, mats.polymer, 0, 0.004, 0, 0.005, 2));
  addHexScrew(mod, -0.02, 0.012, -0.024, mats, 'x', 0.0042);
  addHexScrew(mod, -0.02, 0.012, 0.024, mats, 'x', 0.0042);
  // Knurled tactical lamp bezel + sapphire lens
  mod.add(cyl(0.016, 0.014, 0.036, mats.steelDark, 16, Math.PI / 2, 0, -0.002, -0.056));
  mod.add(torus(0.015, 0.0022, mats.steelWorn, 0, -0.002, -0.073, 0, 0));
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.0128, 16), mats.watchGlass);
  lens.position.set(0, -0.002, -0.0745);
  lens.rotation.y = Math.PI;
  mod.add(lens);
  // Glowing ruby red laser aperture offset alongside lamp
  mod.add(cyl(0.0068, 0.0068, 0.026, mats.steelDark, 12, Math.PI / 2, 0.015, 0.005, -0.05));
  mod.add(sphere(0.0042, mats.laserRed, 0.015, 0.005, -0.064, 8));
  // Windage/elevation turret screws + ambidextrous paddle switch
  mod.add(cyl(0.0052, 0.0052, 0.01, mats.brass, 10, 0, -0.014, 0.02, -0.01));
  mod.add(rbox(0.01, 0.014, 0.026, mats.rubber, -0.019, -0.002, 0.04, 0.003, 1));
  mod.add(rbox(0.01, 0.014, 0.026, mats.rubber, 0.019, -0.002, 0.04, 0.003, 1));
  parent.add(mod);
}

/**
 * Builds a hooded EOTech/Aimpoint-style holographic reflex sight with tinted glass window
 * and floating glowing red reticle dot.
 */
function addHoloSight(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  mats: GunMaterialLib,
  scale = 1
) {
  const s = new THREE.Group();
  s.position.set(x, y, z);
  s.scale.setScalar(scale);
  // Rail riser base + knurled thumbscrew clamp
  s.add(rbox(0.066, 0.022, 0.098, mats.steelDark, 0, 0.0, 0, 0.004, 2));
  s.add(cyl(0.01, 0.01, 0.022, mats.gripCheckered, 12, Math.PI / 2, -0.036, 0.0, -0.018));
  // Hooded steel protective shroud (left wall, right wall, top arch)
  s.add(rbox(0.008, 0.056, 0.068, mats.steel, -0.029, 0.038, 0.004, 0.003, 2));
  s.add(rbox(0.008, 0.056, 0.068, mats.steel, 0.029, 0.038, 0.004, 0.003, 2));
  s.add(rbox(0.064, 0.008, 0.068, mats.steel, 0, 0.064, 0.004, 0.003, 2));
  // Inner battery housing & brightness control buttons
  s.add(rbox(0.054, 0.024, 0.036, mats.polymer, 0, 0.022, -0.028, 0.004, 1));
  s.add(rbox(0.012, 0.008, 0.008, mats.rubber, -0.012, 0.024, 0.049, 0.002, 1));
  s.add(rbox(0.012, 0.008, 0.008, mats.rubber, 0.012, 0.024, 0.049, 0.002, 1));
  // Sapphire tinted window lens + floating glowing red dot reticle
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.048, 0.044), mats.holoLens);
  glass.position.set(0, 0.039, 0.01);
  s.add(glass);
  const dot = sphere(0.0032, mats.holoDot, 0, 0.039, 0.012, 8);
  s.add(dot);
  s.add(torus(0.009, 0.0009, mats.holoDot, 0, 0.039, 0.012, 0, 0));
  // Elevation/windage brass micro screws
  addHexScrew(s, 0.034, 0.036, -0.01, mats, 'x', 0.0042);
  addHexScrew(s, 0.0, 0.068, -0.012, mats, 'y', 0.0042);
  parent.add(s);
}

/**
 * Builds a QD sling swivel loop with a short folded olive-drab nylon webbing strap stub.
 */
function addSlingSwivel(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  mats: GunMaterialLib
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.add(cyl(0.009, 0.009, 0.012, mats.steelDark, 12, Math.PI / 2, 0, 0, 0));
  const ring = torus(0.014, 0.0034, mats.steelWorn, x >= 0 ? 0.008 : -0.008, -0.008, 0, 0, Math.PI / 2);
  g.add(ring);
  const strap = rbox(0.008, 0.042, 0.022, mats.watchStrap, x >= 0 ? 0.012 : -0.012, -0.03, 0.006, 0.0025, 1);
  strap.rotation.z = x >= 0 ? 0.16 : -0.16;
  g.add(strap);
  parent.add(g);
}

/**
 * Builds a high-detail tactical field wristwatch (TAC-OPS 300M, fluted 12-tooth steel bezel,
 * twin strap keeper loops, sapphire crystal dome, crown guards, luminous dial & LIVE sweeping second hand).
 */
function buildTacticalWatch(mats: GunMaterialLib): { group: THREE.Group; secondHand: THREE.Object3D } {
  const watch = new THREE.Group();
  // NATO olive ballistic nylon strap + stitched metal keeper loops
  watch.add(cyl(0.051, 0.053, 0.036, mats.watchStrap, 22, Math.PI / 2, 0, 0, 0));
  watch.add(torus(0.0525, 0.004, mats.steelWorn, 0, 0, 0.013, 0, 0));
  watch.add(torus(0.0525, 0.0036, mats.steelDark, 0, 0, -0.013, 0, 0));
  // Strap buckle underside detail
  watch.add(rbox(0.026, 0.008, 0.042, mats.steelWorn, 0, -0.053, 0, 0.002, 1));

  const caseGrp = new THREE.Group();
  caseGrp.position.set(0.0, 0.051, 0.0);
  // Machined steel case + strap lug bars
  caseGrp.add(cyl(0.025, 0.026, 0.014, mats.steelWorn, 24, 0, 0, 0, 0));
  caseGrp.add(rbox(0.036, 0.012, 0.012, mats.steelWorn, 0, -0.002, -0.026, 0.003, 1));
  caseGrp.add(rbox(0.036, 0.012, 0.012, mats.steelWorn, 0, -0.002, 0.026, 0.003, 1));
  // Rotating bezel + 12 crisp fluted coin-edge teeth
  caseGrp.add(torus(0.0235, 0.0038, mats.steelDark, 0, 0.0058, 0, Math.PI / 2, 0));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const tooth = rbox(0.004, 0.006, 0.0032, mats.chrome, Math.cos(a) * 0.0265, 0.0055, Math.sin(a) * 0.0265, 0.001, 1);
    tooth.rotation.y = -a;
    caseGrp.add(tooth);
  }
  // Knurled screw-down crown + crown guard shoulders
  const crown = cyl(0.0055, 0.0055, 0.012, mats.chrome, 12, 0, 0.0285, 0.0, 0);
  crown.rotation.z = Math.PI / 2;
  caseGrp.add(crown);
  caseGrp.add(rbox(0.008, 0.009, 0.008, mats.steelWorn, 0.025, 0, 0.009, 0.002, 1));
  caseGrp.add(rbox(0.008, 0.009, 0.008, mats.steelWorn, 0.025, 0, -0.009, 0.002, 1));

  // Luminous 512px TAC-OPS dial
  const dial = new THREE.Mesh(new THREE.CircleGeometry(0.021, 28), mats.watchFace);
  dial.rotation.x = -Math.PI / 2;
  dial.position.y = 0.0074;
  caseGrp.add(dial);

  // Live ticking orange second hand pivot with luminous tip!
  const secondHand = new THREE.Group();
  secondHand.position.set(0, 0.0083, 0);
  const handBar = rbox(0.0016, 0.001, 0.021, mats.fiberAmber, 0, 0, -0.0065, 0.0004, 1);
  const counterweight = cyl(0.0024, 0.0024, 0.0012, mats.chrome, 8, 0, 0, 0, 0.004);
  secondHand.add(handBar, counterweight);
  caseGrp.add(secondHand);

  // Center pinion cap + curved sapphire glass dome crystal
  caseGrp.add(cyl(0.0022, 0.0022, 0.0022, mats.chrome, 10, 0, 0, 0.0086, 0));
  const crystal = new THREE.Mesh(
    new THREE.SphereGeometry(0.0218, 22, 10, 0, Math.PI * 2, 0, Math.PI * 0.24),
    mats.watchGlass
  );
  crystal.scale.set(1, 0.42, 1);
  crystal.position.y = -0.001;
  caseGrp.add(crystal);
  caseGrp.add(torus(0.0212, 0.0012, mats.chrome, 0, 0.008, 0, Math.PI / 2, 0));

  watch.add(caseGrp);
  return { group: watch, secondHand };
}

/**
 * Builds an interwoven braided olive-drab paracord survival bracelet with black
 * side-release buckle for the operator's right bare wrist.
 */
function buildParacordBracelet(mats: GunMaterialLib): THREE.Group {
  const b = new THREE.Group();
  b.add(torus(0.0505, 0.0072, mats.paracord, 0, 0, -0.008, 0, 0));
  b.add(torus(0.0505, 0.0072, mats.paracord, 0, 0, 0.004, 0, 0));
  b.add(torus(0.0505, 0.0072, mats.paracord, 0, 0, 0.016, 0, 0));
  // Contoured side-release buckle + steel clasp pin
  b.add(rbox(0.028, 0.012, 0.036, mats.polymer, 0, 0.052, 0.004, 0.003, 2));
  b.add(rbox(0.014, 0.006, 0.018, mats.steelDark, 0, 0.058, 0.004, 0.0015, 1));
  return b;
}

/**
 * Builds a smooth tubular gloved finger passing precisely through local waypoints
 * with carbon-fiber knuckle pods, accordion flex gussets, stitch rings, silicone
 * fingertip grip pads, and optional bare human fingertip + glossy fingernail with lunula.
 */
function buildFingerAlongPoints(
  points: THREE.Vector3[],
  radiusStart: number,
  radiusEnd: number,
  gloveMat: THREE.Material,
  mats: GunMaterialLib,
  options?: {
    bareTip?: boolean;
    nailDir?: THREE.Vector3;
    armorOnFirst?: boolean;
    accordionOnMid?: boolean;
    stitchRings?: number[];
  }
): THREE.Group {
  const g = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.45);
  const segs = 20;
  const rSegs = 12;
  const frames = curve.computeFrenetFrames(segs, false);
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  const p = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, p);
    const baseR = radiusStart * (1 - t) + radiusEnd * t;
    const jointSwell =
      Math.exp(-Math.pow((t - 0.34) / 0.08, 2)) * 0.002 +
      Math.exp(-Math.pow((t - 0.7) / 0.08, 2)) * 0.0013;
    const r = baseR + jointSwell;
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= rSegs; j++) {
      const a = (j / rSegs) * Math.PI * 2;
      v.copy(p)
        .addScaledVector(N, Math.cos(a) * r)
        .addScaledVector(B, Math.sin(a) * r * 0.94);
      pos.push(v.x, v.y, v.z);
      uvs.push(j / rSegs, t * 1.6);
    }
  }
  const row = rSegs + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < rSegs; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + (j + 1);
      const d = i * row + (j + 1);
      idx.push(a, b, d, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, gloveMat));

  // Rounded knuckle & fingertip caps
  g.add(sphere(radiusStart * 1.03, gloveMat, points[0].x, points[0].y, points[0].z, 12));
  const last = points[points.length - 1];
  const tipMat = options?.bareTip ? mats.skin : gloveMat;
  g.add(sphere(radiusEnd * 1.02, tipMat, last.x, last.y, last.z, 12));

  // Optional bare skin fingertip sleeve + glossy fingernail with pale lunula
  if (options?.bareTip && points.length >= 2) {
    const prev = points[points.length - 2];
    const tipDir = new THREE.Vector3().subVectors(last, prev).normalize();
    const tipCap = new THREE.Mesh(
      new THREE.CapsuleGeometry(radiusEnd * 1.04, Math.min(0.019, last.distanceTo(prev) * 0.56), 6, 12),
      mats.skin
    );
    tipCap.position.copy(last).addScaledVector(tipDir, -0.008);
    tipCap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipDir);
    g.add(tipCap);

    // Cuticle glove hem seam ring right where bare skin exits glove
    const cutRing = torus(radiusEnd * 1.06, 0.0017, mats.rubber, 0, 0, 0, 0, 0);
    cutRing.position.copy(last).addScaledVector(tipDir, -Math.min(0.019, last.distanceTo(prev) * 0.58));
    cutRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tipDir);
    g.add(cutRing);

    if (options.nailDir) {
      const nail = rbox(radiusEnd * 1.04, radiusEnd * 0.3, radiusEnd * 1.28, mats.nail, 0, 0, 0, 0.0018, 2);
      nail.position.copy(last).addScaledVector(tipDir, -0.004).addScaledVector(options.nailDir, radiusEnd * 0.86);
      const nq = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        options.nailDir.clone().normalize()
      );
      nail.quaternion.copy(nq);
      g.add(nail);
    }
  } else if (points.length >= 2) {
    // Silicone hex grip pad reinforce wrap on gloved fingertips
    const prev = points[points.length - 2];
    const tipDir = new THREE.Vector3().subVectors(last, prev).normalize();
    const pad = sphere(radiusEnd * 0.94, mats.palmGrip, last.x, last.y, last.z, 10);
    pad.position.addScaledVector(tipDir, -0.005);
    g.add(pad);
  }

  // Molded 2x2 twill carbon-fiber dorsal knuckle armor pod on proximal phalanx
  if (options?.armorOnFirst !== false && points.length >= 2) {
    const mid1 = new THREE.Vector3().lerpVectors(points[0], points[1], 0.52);
    const d1 = new THREE.Vector3().subVectors(points[1], points[0]).normalize();
    const rib = rbox(
      radiusStart * 1.78,
      radiusStart * 0.94,
      Math.min(0.024, points[0].distanceTo(points[1]) * 0.68),
      mats.carbonFiber,
      0,
      0,
      0,
      0.0038,
      2
    );
    rib.position.copy(mid1);
    rib.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), d1);
    g.add(rib);
  }

  // Accordion ribbed leather flex gussets over PIP middle knuckle bend
  if (options?.accordionOnMid !== false) {
    [0.3, 0.36, 0.42].forEach((at) => {
      const ap = curve.getPointAt(at);
      const tangent = curve.getTangentAt(at);
      const gusset = torus(radiusStart * (1 - at * 0.14) + 0.0014, 0.0019, mats.leatherArmor, 0, 0, 0, 0, 0);
      gusset.position.copy(ap);
      gusset.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
      g.add(gusset);
    });
  }

  // Double-stitched knuckle flex seam rings in coyote tan thread
  const rings = options?.stitchRings ?? [0.68];
  for (const t of rings) {
    const rp = curve.getPointAt(t);
    const rt = curve.getTangentAt(t);
    const ring = torus(radiusStart * (1 - t * 0.14) + 0.0012, 0.0014, mats.stitching, 0, 0, 0, 0, 0);
    ring.position.copy(rp);
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), rt);
    g.add(ring);
  }

  return g;
}

/**
 * Connects a hand group's exact wrist socket straight back into a deep off-screen shoulder
 * anchor with neoprene Velcro wrist tab, steel D-ring loop, anatomical bare skin wrist
 * bridge, watch (left) or paracord bracelet (right), AO ring, and rolled ripstop sleeve
 * with stitched Velcro morale patch!
 */
function attachForearmToWrist(
  armGroup: THREE.Group,
  wristPos: THREE.Vector3,
  wristOutDir: THREE.Vector3,
  shoulderPos: THREE.Vector3,
  mats: GunMaterialLib,
  gloveMat: THREE.Material,
  side: 'left' | 'right',
  showWatch: boolean
): THREE.Object3D | null {
  const outDir = wristOutDir.clone().normalize();
  const toShoulder = new THREE.Vector3().subVectors(shoulderPos, wristPos).normalize();
  const blended = outDir.clone().multiplyScalar(0.55).addScaledVector(toShoulder, 0.45).normalize();

  let watchSecondHand: THREE.Object3D | null = null;

  // Neoprene Velcro glove cuff + ribbed rubber pull tab + steel cinch buckle + D-ring loop!
  const cuffGroup = new THREE.Group();
  cuffGroup.position.copy(wristPos);
  cuffGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), outDir);
  cuffGroup.add(cyl(0.052, 0.048, 0.058, gloveMat, 20, Math.PI / 2, 0, 0, 0.012));
  cuffGroup.add(cyl(0.055, 0.055, 0.024, mats.rubber, 20, Math.PI / 2, 0, 0, 0.014));
  // Molded ribbed Velcro strap tab + metallic buckle
  cuffGroup.add(rbox(0.064, 0.018, 0.024, mats.carbonFiber, 0, 0.045, 0.014, 0.004, 2));
  cuffGroup.add(rbox(0.018, 0.004, 0.016, mats.rubber, 0, 0.055, 0.014, 0.001, 1));
  cuffGroup.add(rbox(0.022, 0.013, 0.028, mats.steelWorn, side === 'left' ? -0.027 : 0.027, 0.047, 0.014, 0.0025, 2));
  // Subtle hanging metal carabiner D-ring loop off cuff edge
  cuffGroup.add(torus(0.009, 0.0022, mats.steelDark, side === 'left' ? -0.052 : 0.052, -0.014, 0.024, 0.2, Math.PI / 2));
  cuffGroup.add(torus(0.0495, 0.0022, mats.stitching, 0, 0, -0.012, 0, 0));
  cuffGroup.add(torus(0.051, 0.0018, mats.stitching, 0, 0, 0.032, 0, 0));
  armGroup.add(cuffGroup);

  // Anatomical elliptical bare human wrist bridge with subtle extensor tendon ridges
  const skinStart = wristPos.clone().addScaledVector(outDir, 0.028);
  const sleeveStart = wristPos.clone().addScaledVector(blended, 0.126);
  const skinMid = skinStart.clone().lerp(sleeveStart, 0.5);
  const skinAxis = new THREE.Vector3().subVectors(sleeveStart, skinStart).normalize();
  const skinBridge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.046, 0.05, skinStart.distanceTo(sleeveStart) + 0.034, 22),
    mats.skin
  );
  skinBridge.scale.set(1.06, 1.0, 0.9);
  skinBridge.position.copy(skinMid);
  skinBridge.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), skinAxis);
  armGroup.add(skinBridge);

  // Left wrist = luminous TAC-OPS 300M tactical field watch; Right wrist = braided paracord bracelet!
  if (showWatch) {
    const { group: watch, secondHand } = buildTacticalWatch(mats);
    const wPos = skinStart.clone().lerp(sleeveStart, 0.52);
    watch.position.copy(wPos);
    const wQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), skinAxis);
    watch.quaternion.copy(wQuat);
    watch.rotateZ(-0.42);
    armGroup.add(watch);
    watchSecondHand = secondHand;
  } else {
    const paracord = buildParacordBracelet(mats);
    const bPos = skinStart.clone().lerp(sleeveStart, 0.54);
    paracord.position.copy(bPos);
    paracord.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), skinAxis);
    paracord.rotateZ(0.35);
    armGroup.add(paracord);
  }

  // Deep AO shadow ring inside the rolled sleeve cuff opening
  const cuffAO = torus(0.0525, 0.0058, mats.darkBore, 0, 0, 0, 0, 0);
  cuffAO.position.copy(sleeveStart);
  cuffAO.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), skinAxis);
  armGroup.add(cuffAO);

  // Tapered ripstop tactical jacket sleeve curving smoothly back to deep shoulder anchor
  const elbowMid = sleeveStart
    .clone()
    .lerp(shoulderPos, 0.42)
    .add(new THREE.Vector3(side === 'left' ? -0.055 : 0.055, -0.04, 0.02));
  const sleeveCurve = new THREE.CatmullRomCurve3([shoulderPos.clone(), elbowMid, sleeveStart]);
  armGroup.add(buildTaperedForearmMesh(sleeveCurve, 0.094, 0.06, mats.sleeve, 26, 18));

  // Rolled double-hem jacket cuff rim + stitched button flap + subdued tactical Velcro patch!
  const hemGrp = new THREE.Group();
  hemGrp.position.copy(sleeveStart);
  hemGrp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), skinAxis);
  hemGrp.add(cyl(0.066, 0.062, 0.032, mats.sleeve, 18, 0, 0, 0, 0));
  hemGrp.add(torus(0.064, 0.003, mats.stitching, 0, -0.012, 0, Math.PI / 2, 0));
  // Subtle subdued chevron morale patch tucked onto outer upper sleeve face
  const patch = new THREE.Mesh(new THREE.PlaneGeometry(0.054, 0.034), mats.patchFlag);
  patch.position.set(side === 'left' ? -0.067 : 0.067, 0.095, 0.0);
  patch.rotation.y = side === 'left' ? -Math.PI / 2 : Math.PI / 2;
  hemGrp.add(patch);
  armGroup.add(hemGrp);

  return watchSecondHand;
}

/**
 * Adds raised tendon guard strips + split carbon-fiber knuckle shell across dorsal back of hand.
 */
function addDorsalArmorDetail(
  parent: THREE.Group,
  sideSign: 1 | -1, // +1 right hand (+X), -1 left hand (-X)
  xSurface: number,
  yCenter: number,
  zKnuckle: number,
  zWrist: number,
  mats: GunMaterialLib
) {
  // 4 slender dorsal tendon guard strips running from knuckle pods toward wrist cuff
  const yOffsets = [0.03, 0.01, -0.012, -0.032];
  yOffsets.forEach((yo) => {
    const len = Math.abs(zWrist - zKnuckle);
    const zMid = (zKnuckle + zWrist) * 0.5;
    parent.add(
      rbox(0.006, 0.0085, len, mats.carbonFiber, xSurface + sideSign * 0.002, yCenter + yo, zMid, 0.0025, 1)
    );
  });
  // Main vented 2x2 twill carbon knuckle bar with brushed metallic accent trim
  parent.add(
    rbox(0.013, 0.094, 0.03, mats.carbonFiber, xSurface, yCenter, zKnuckle, 0.005, 2)
  );
  parent.add(
    rbox(0.005, 0.072, 0.008, mats.steelDark, xSurface + sideSign * 0.006, yCenter, zKnuckle - 0.002, 0.002, 1)
  );
}

/**
 * Right firing hand anchored FLUSH around ANY weapon's exact pistol grip & trigger!
 * Exposes `triggerFingerGroup` so the index finger squeezes realistically on every shot!
 */
function buildRightPistolGripArm(
  gripCenter: THREE.Vector3,
  gripRotX: number,
  gripHalfW: number,
  gripHalfD: number,
  triggerLocalOffset: THREE.Vector3,
  shoulderPos: THREE.Vector3,
  mats: GunMaterialLib,
  gloveMat: THREE.Material
): { group: THREE.Group; triggerFingerGroup: THREE.Object3D } {
  const arm = new THREE.Group();
  const handPivot = new THREE.Group();
  handPivot.position.copy(gripCenter);
  handPivot.rotation.x = gripRotX;
  arm.add(handPivot);

  const hw = gripHalfW;
  const hd = gripHalfD;

  // Sculpted right palm pressing flush against RIGHT grip panel (+X = +hw)
  handPivot.add(rbox(0.036, 0.114, hd * 2 + 0.038, gloveMat, hw + 0.014, 0.012, 0.014, 0.016, 3));
  // Inner silicone hex palm grip friction patch against gun
  handPivot.add(rbox(0.006, 0.088, hd * 1.4, mats.palmGrip, hw + 0.001, 0.008, 0.0, 0.002, 1));
  // Backstrap webbing wrap curving snugly across rear of grip (+Z = +hd)
  handPivot.add(rbox(hw * 2 + 0.022, 0.098, 0.034, gloveMat, 0.006, 0.018, hd + 0.014, 0.014, 3));
  // Upper webbing arch locking snugly up into the beavertail/frame tang
  const webArch = sphere(0.0245, gloveMat, 0.006, 0.068, hd + 0.008, 12);
  webArch.scale.set(1.26, 0.78, 1.12);
  handPivot.add(webArch);
  // Perforated leather dorsal inset, rubberized heel pad & split carbon tendon armor
  handPivot.add(rbox(0.014, 0.072, hd * 1.42, mats.leatherPerf, hw + 0.028, 0.012, 0.012, 0.006, 2));
  handPivot.add(rbox(0.022, 0.044, 0.056, mats.rubber, hw + 0.018, -0.026, hd + 0.018, 0.01, 2));
  addDorsalArmorDetail(handPivot, 1, hw + 0.029, 0.012, -hd + 0.018, hd + 0.038, mats);
  handPivot.add(rbox(0.006, 0.076, 0.006, mats.stitching, hw + 0.034, 0.012, 0.014, 0.002, 1));

  // 3 lower gloved fingers (middle, ring, pinky) wrapping HORIZONTALLY across FRONT strap!
  const lowerRows: Array<{ y: number; rStart: number; rEnd: number; lenX: number }> = [
    { y: 0.024, rStart: 0.0148, rEnd: 0.0124, lenX: 1.0 },
    { y: -0.006, rStart: 0.0142, rEnd: 0.0118, lenX: 0.96 },
    { y: -0.035, rStart: 0.0126, rEnd: 0.0104, lenX: 0.88 },
  ];
  lowerRows.forEach((row) => {
    const knuckle = sphere(row.rStart * 1.18, mats.carbonFiber, hw + 0.022, row.y, -hd + 0.014, 12);
    knuckle.scale.set(0.88, 1.05, 1.15);
    handPivot.add(knuckle);

    handPivot.add(
      buildFingerAlongPoints(
        [
          new THREE.Vector3(hw + 0.019, row.y, -hd + 0.012),
          new THREE.Vector3(hw * 0.82, row.y, -hd - 0.013),
          new THREE.Vector3(0.0, row.y, -hd - 0.015),
          new THREE.Vector3(-hw * 0.92 * row.lenX, row.y, -hd - 0.011),
          new THREE.Vector3(-hw - 0.006, row.y, -hd + 0.012),
        ],
        row.rStart,
        row.rEnd,
        gloveMat,
        mats,
        { armorOnFirst: false, accordionOnMid: true, stitchRings: [0.72] }
      )
    );
  });

  // Trigger (index) finger inside its own MCP knuckle pivot so it physically squeezes on shot!
  const trigInPivot = triggerLocalOffset.clone().sub(gripCenter);
  trigInPivot.applyEuler(new THREE.Euler(-gripRotX, 0, 0));
  const mcpPos = new THREE.Vector3(hw + 0.016, 0.056, -hd + 0.014);

  const knIdx = sphere(0.0152, mats.carbonFiber, hw + 0.02, 0.056, -hd + 0.016, 12);
  knIdx.scale.set(0.9, 1.0, 1.15);
  handPivot.add(knIdx);

  const triggerFingerGroup = new THREE.Group();
  triggerFingerGroup.position.copy(mcpPos);
  const rel = (v: THREE.Vector3) => v.sub(mcpPos);
  triggerFingerGroup.add(
    buildFingerAlongPoints(
      [
        rel(new THREE.Vector3(hw + 0.016, 0.056, -hd + 0.014)),
        rel(new THREE.Vector3(hw + 0.012, Math.max(0.054, trigInPivot.y + 0.006), trigInPivot.z + 0.024)),
        rel(new THREE.Vector3(hw + 0.008, trigInPivot.y + 0.002, trigInPivot.z - 0.004)),
        rel(new THREE.Vector3(trigInPivot.x + 0.005, trigInPivot.y, trigInPivot.z - 0.006)),
      ],
      0.0132,
      0.0108,
      gloveMat,
      mats,
      {
        bareTip: true,
        nailDir: new THREE.Vector3(1, 0.25, -0.3),
        armorOnFirst: true,
        accordionOnMid: true,
        stitchRings: [0.68],
      }
    )
  );
  handPivot.add(triggerFingerGroup);

  // Opposing right thumb locking tightly across LEFT-REAR upper web of the grip
  handPivot.add(
    buildFingerAlongPoints(
      [
        new THREE.Vector3(0.002, 0.058, hd + 0.016),
        new THREE.Vector3(-hw - 0.008, 0.06, hd * 0.45),
        new THREE.Vector3(-hw - 0.011, 0.058, -hd * 0.15),
        new THREE.Vector3(-hw - 0.009, 0.056, -hd * 0.55),
      ],
      0.0168,
      0.0128,
      gloveMat,
      mats,
      {
        bareTip: true,
        nailDir: new THREE.Vector3(-1, 0.4, 0),
        armorOnFirst: false,
        accordionOnMid: true,
        stitchRings: [0.68],
      }
    )
  );

  handPivot.updateMatrix();
  const wristLocal = new THREE.Vector3(hw + 0.028, -0.026, hd + 0.072).applyMatrix4(handPivot.matrix);
  const wristOutDir = new THREE.Vector3(0.32, -0.45, 0.84).applyQuaternion(handPivot.quaternion);
  attachForearmToWrist(arm, wristLocal, wristOutDir, shoulderPos, mats, gloveMat, 'right', false);

  return { group: arm, triggerFingerGroup };
}

/**
 * Left CS2 thumbs-forward support hand for Pistol!
 */
function buildLeftPistolSupportArm(
  gripCenter: THREE.Vector3,
  gripRotX: number,
  gripHalfW: number,
  gripHalfD: number,
  shoulderPos: THREE.Vector3,
  mats: GunMaterialLib,
  gloveMat: THREE.Material
): { group: THREE.Group; watchSecondHand: THREE.Object3D | null } {
  const arm = new THREE.Group();
  const handPivot = new THREE.Group();
  handPivot.position.copy(gripCenter);
  handPivot.rotation.x = gripRotX;
  arm.add(handPivot);

  const hw = gripHalfW;
  const hd = gripHalfD;

  // Left palm pressed flush against LEFT grip panel (-X = -hw)
  handPivot.add(rbox(0.036, 0.108, hd * 2 + 0.032, gloveMat, -hw - 0.016, -0.008, 0.008, 0.015, 3));
  handPivot.add(rbox(0.006, 0.084, hd * 1.4, mats.palmGrip, -hw - 0.001, -0.008, 0.0, 0.002, 1));
  handPivot.add(rbox(0.014, 0.078, hd * 1.4, mats.leatherPerf, -hw - 0.03, -0.006, 0.006, 0.006, 2));
  addDorsalArmorDetail(handPivot, -1, -hw - 0.031, -0.008, -hd - 0.004, hd + 0.03, mats);
  handPivot.add(rbox(0.006, 0.074, 0.006, mats.stitching, -hw - 0.035, -0.006, 0.012, 0.002, 1));

  const rows: Array<{ y: number; rStart: number; rEnd: number }> = [
    { y: 0.018, rStart: 0.0132, rEnd: 0.0112 },
    { y: -0.006, rStart: 0.0138, rEnd: 0.0116 },
    { y: -0.03, rStart: 0.0132, rEnd: 0.011 },
    { y: -0.053, rStart: 0.0118, rEnd: 0.0098 },
  ];
  rows.forEach((row) => {
    const kn = sphere(row.rStart * 1.15, mats.carbonFiber, -hw - 0.025, row.y, -hd - 0.008, 12);
    kn.scale.set(0.85, 1.0, 1.1);
    handPivot.add(kn);
    handPivot.add(
      buildFingerAlongPoints(
        [
          new THREE.Vector3(-hw - 0.022, row.y, -hd - 0.006),
          new THREE.Vector3(-hw * 0.65, row.y, -hd - 0.032),
          new THREE.Vector3(hw * 0.35, row.y, -hd - 0.034),
          new THREE.Vector3(hw + 0.022, row.y, -hd - 0.012),
        ],
        row.rStart,
        row.rEnd,
        gloveMat,
        mats,
        { armorOnFirst: false, accordionOnMid: true, stitchRings: [0.72] }
      )
    );
  });

  // Left thumb extending straight forward along the left frame dust cover!
  handPivot.add(
    buildFingerAlongPoints(
      [
        new THREE.Vector3(-hw - 0.02, 0.038, -0.012),
        new THREE.Vector3(-hw - 0.014, 0.068, -0.048),
        new THREE.Vector3(-hw - 0.012, 0.088, -0.095),
        new THREE.Vector3(-hw - 0.011, 0.1, -0.138),
      ],
      0.016,
      0.0126,
      gloveMat,
      mats,
      {
        bareTip: true,
        nailDir: new THREE.Vector3(-0.75, 0.65, 0),
        armorOnFirst: false,
        accordionOnMid: true,
        stitchRings: [0.68],
      }
    )
  );

  handPivot.updateMatrix();
  const wristLocal = new THREE.Vector3(-hw - 0.032, -0.042, hd + 0.066).applyMatrix4(handPivot.matrix);
  const wristOutDir = new THREE.Vector3(-0.34, -0.42, 0.84).applyQuaternion(handPivot.quaternion);
  const watchSecondHand = attachForearmToWrist(
    arm,
    wristLocal,
    wristOutDir,
    shoulderPos,
    mats,
    gloveMat,
    'left',
    true
  );

  return { group: arm, watchSecondHand };
}

/**
 * Left hand tightly wrapping around a VERTICAL foregrip (SMG MP5/UMP)!
 */
function buildLeftVerticalForegripArm(
  fgCenter: THREE.Vector3,
  fgRadius: number,
  shoulderPos: THREE.Vector3,
  mats: GunMaterialLib,
  gloveMat: THREE.Material
): { group: THREE.Group; watchSecondHand: THREE.Object3D | null } {
  const arm = new THREE.Group();
  const handPivot = new THREE.Group();
  handPivot.position.copy(fgCenter);
  arm.add(handPivot);

  const r = fgRadius;

  handPivot.add(rbox(0.036, 0.106, r * 2 + 0.034, gloveMat, -r - 0.014, 0.0, 0.012, 0.015, 3));
  handPivot.add(rbox(0.006, 0.08, r * 1.4, mats.palmGrip, -r - 0.001, 0.0, 0.0, 0.002, 1));
  handPivot.add(rbox(0.014, 0.078, r * 1.45, mats.leatherPerf, -r - 0.03, 0.0, 0.01, 0.006, 2));
  addDorsalArmorDetail(handPivot, -1, -r - 0.031, 0.0, -r + 0.004, r + 0.036, mats);

  const rows: Array<{ y: number; rs: number; re: number }> = [
    { y: 0.036, rs: 0.0138, re: 0.0114 },
    { y: 0.012, rs: 0.0144, re: 0.012 },
    { y: -0.012, rs: 0.0138, re: 0.0114 },
    { y: -0.036, rs: 0.0124, re: 0.0102 },
  ];
  rows.forEach((row) => {
    const kn = sphere(row.rs * 1.15, mats.carbonFiber, -r - 0.022, row.y, -r + 0.004, 12);
    kn.scale.set(0.85, 1.0, 1.12);
    handPivot.add(kn);
    handPivot.add(
      buildFingerAlongPoints(
        [
          new THREE.Vector3(-r - 0.018, row.y, -r + 0.006),
          new THREE.Vector3(-r * 0.65, row.y, -r - 0.014),
          new THREE.Vector3(r * 0.5, row.y, -r - 0.015),
          new THREE.Vector3(r + 0.011, row.y, -r * 0.15),
          new THREE.Vector3(r + 0.008, row.y, r * 0.65),
        ],
        row.rs,
        row.re,
        gloveMat,
        mats,
        { armorOnFirst: false, accordionOnMid: true, stitchRings: [0.7] }
      )
    );
  });

  handPivot.add(
    buildFingerAlongPoints(
      [
        new THREE.Vector3(-r - 0.012, 0.044, r + 0.008),
        new THREE.Vector3(0.0, 0.05, r + 0.016),
        new THREE.Vector3(r + 0.01, 0.048, r * 0.45),
        new THREE.Vector3(r + 0.011, 0.044, -r * 0.25),
      ],
      0.016,
      0.0126,
      gloveMat,
      mats,
      {
        bareTip: true,
        nailDir: new THREE.Vector3(1, 0.3, 0),
        armorOnFirst: false,
        accordionOnMid: true,
        stitchRings: [0.68],
      }
    )
  );

  handPivot.updateMatrix();
  const wristLocal = new THREE.Vector3(-r - 0.032, -0.02, r + 0.072).applyMatrix4(handPivot.matrix);
  const wristOutDir = new THREE.Vector3(-0.38, -0.44, 0.82);
  const watchSecondHand = attachForearmToWrist(
    arm,
    wristLocal,
    wristOutDir,
    shoulderPos,
    mats,
    gloveMat,
    'left',
    true
  );

  return { group: arm, watchSecondHand };
}

/**
 * Left support hand cupping directly UNDERNEATH a horizontal rifle / shotgun / LMG / sniper
 * handguard or ribbed pump forend!
 */
function buildLeftHandguardArm(
  bottomCenter: THREE.Vector3,
  halfW: number,
  sideH: number,
  shoulderPos: THREE.Vector3,
  mats: GunMaterialLib,
  gloveMat: THREE.Material
): { group: THREE.Group; watchSecondHand: THREE.Object3D | null } {
  const arm = new THREE.Group();
  const handPivot = new THREE.Group();
  handPivot.position.copy(bottomCenter);
  arm.add(handPivot);

  const hw = halfW;
  const wrapUp = Math.max(0.048, Math.min(0.078, sideH));

  handPivot.add(rbox(hw * 2 + 0.032, 0.034, 0.112, gloveMat, -0.004, -0.016, 0.004, 0.014, 3));
  handPivot.add(rbox(hw * 1.4, 0.006, 0.088, mats.palmGrip, 0.0, -0.001, 0.0, 0.002, 1));
  handPivot.add(rbox(hw * 1.4, 0.014, 0.074, mats.leatherPerf, -0.006, -0.031, 0.004, 0.005, 2));
  handPivot.add(rbox(0.03, 0.046, 0.098, gloveMat, -hw - 0.013, 0.008, 0.006, 0.012, 3));
  handPivot.add(rbox(0.012, 0.036, 0.082, mats.carbonFiber, -hw - 0.026, 0.01, 0.002, 0.005, 2));
  handPivot.add(rbox(0.006, 0.006, 0.08, mats.stitching, -hw - 0.02, -0.014, 0.008, 0.002, 1));

  const zRows: Array<{ z: number; rs: number; re: number; hScale: number }> = [
    { z: -0.036, rs: 0.0134, re: 0.0112, hScale: 0.94 },
    { z: -0.012, rs: 0.014, re: 0.0116, hScale: 1.0 },
    { z: 0.012, rs: 0.0136, re: 0.0112, hScale: 0.96 },
    { z: 0.036, rs: 0.012, re: 0.0098, hScale: 0.84 },
  ];
  zRows.forEach((row) => {
    const kn = sphere(row.rs * 1.15, mats.carbonFiber, hw + 0.01, -0.014, row.z, 12);
    kn.scale.set(1.05, 0.9, 1.05);
    handPivot.add(kn);

    handPivot.add(
      buildFingerAlongPoints(
        [
          new THREE.Vector3(hw + 0.006, -0.014, row.z),
          new THREE.Vector3(hw + 0.014, wrapUp * 0.34 * row.hScale, row.z),
          new THREE.Vector3(hw + 0.012, wrapUp * 0.82 * row.hScale, row.z),
          new THREE.Vector3(hw - 0.004, wrapUp * 0.96 * row.hScale, row.z),
        ],
        row.rs,
        row.re,
        gloveMat,
        mats,
        { armorOnFirst: false, accordionOnMid: true, stitchRings: [0.7] }
      )
    );
  });

  handPivot.add(
    buildFingerAlongPoints(
      [
        new THREE.Vector3(-hw - 0.016, 0.018, 0.022),
        new THREE.Vector3(-hw - 0.014, wrapUp * 0.56, -0.012),
        new THREE.Vector3(-hw - 0.012, wrapUp * 0.8, -0.056),
        new THREE.Vector3(-hw - 0.008, wrapUp * 0.86, -0.095),
      ],
      0.0162,
      0.0126,
      gloveMat,
      mats,
      {
        bareTip: true,
        nailDir: new THREE.Vector3(-0.7, 0.7, 0),
        armorOnFirst: false,
        accordionOnMid: true,
        stitchRings: [0.68],
      }
    )
  );

  handPivot.updateMatrix();
  const wristLocal = new THREE.Vector3(-hw - 0.03, -0.024, 0.088).applyMatrix4(handPivot.matrix);
  const wristOutDir = new THREE.Vector3(-0.32, -0.46, 0.82);
  const watchSecondHand = attachForearmToWrist(
    arm,
    wristLocal,
    wristOutDir,
    shoulderPos,
    mats,
    gloveMat,
    'left',
    true
  );

  return { group: arm, watchSecondHand };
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
  parent.add(cyl(outerR, outerR, len, metalMat, 22, Math.PI / 2, x, y, z));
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
  let triggerFingerGroup: THREE.Object3D | null = null;
  let watchSecondHand: THREE.Object3D | null = null;
  let restPos = new THREE.Vector3(0.27, -0.195, -0.72);
  let restRot = new THREE.Euler(0.025, 0.14, 0);

  if (weaponId === 'pistol') {
    // === M9A4 TACTICAL — TWO-HANDED CS2 STANCE + UNDER-RAIL LASER/LIGHT ===
    restPos = new THREE.Vector3(0.14, -0.17, -0.62);
    restRot = new THREE.Euler(0.035, 0.08, 0);

    gunBody.add(rbox(0.064, 0.056, 0.34, mats.polymer, 0, 0.0, -0.14, 0.01, 2));
    addPicatinnyRail(gunBody, -0.2, -0.3, -0.031, 0.044, 4, mats.polymer);
    addTacticalLaserModule(gunBody, 0, -0.056, -0.255, mats, 0.92);
    addDecalPlate(gunBody, 0.105, 0.026, mats.decalPistol, -0.0325, 0.004, -0.21, 'left');
    gunBody.add(rbox(0.052, 0.028, 0.068, mats.polymer, 0, 0.016, 0.042, 0.009, 2));

    // Curved trigger guard loop + steel trigger + lanyard loop
    gunBody.add(rbox(0.022, 0.01, 0.084, mats.polymer, 0, -0.054, -0.068, 0.003, 2));
    gunBody.add(rbox(0.022, 0.038, 0.011, mats.polymer, 0, -0.034, -0.108, 0.003, 2));
    const trigger = rbox(0.009, 0.032, 0.011, mats.steelWorn, 0, -0.028, -0.056, 0.003, 2);
    trigger.rotation.x = 0.25;
    gunBody.add(trigger);
    gunBody.add(torus(0.009, 0.0028, mats.steelDark, 0, -0.184, 0.072, 0, Math.PI / 2));

    // Diamond-checkered grip + hex socket screws + flared magwell
    const grip = rbox(0.06, 0.19, 0.09, mats.polymer, 0, -0.095, 0.014, 0.012, 2);
    grip.rotation.x = 0.24;
    gunBody.add(grip);
    const gripPanelL = rbox(0.006, 0.138, 0.064, mats.gripCheckered, -0.03, -0.096, 0.014, 0.002, 1);
    gripPanelL.rotation.x = 0.24;
    gunBody.add(gripPanelL);
    const gripPanelR = rbox(0.006, 0.138, 0.064, mats.gripCheckered, 0.03, -0.096, 0.014, 0.002, 1);
    gripPanelR.rotation.x = 0.24;
    gunBody.add(gripPanelR);
    addHexScrew(gunBody, -0.033, -0.058, 0.006, mats, 'x', 0.0052);
    addHexScrew(gunBody, -0.033, -0.128, 0.022, mats, 'x', 0.0052);
    addHexScrew(gunBody, 0.033, -0.058, 0.006, mats, 'x', 0.0052);
    addHexScrew(gunBody, 0.033, -0.128, 0.022, mats, 'x', 0.0052);
    gunBody.add(rbox(0.068, 0.016, 0.096, mats.steelDark, 0, -0.18, 0.036, 0.004, 2));

    // Slide-stop lever, takedown latch, mag-release, skeletal hammer & safety dots
    gunBody.add(rbox(0.009, 0.012, 0.044, mats.steelWorn, -0.035, 0.016, -0.05, 0.003, 1));
    gunBody.add(rbox(0.012, 0.016, 0.02, mats.steelWorn, -0.035, -0.018, -0.022, 0.003, 1));
    gunBody.add(cyl(0.007, 0.007, 0.072, mats.steelWorn, 10, Math.PI / 2, 0, 0.008, -0.14));
    const hammer = rbox(0.014, 0.036, 0.022, mats.steelWorn, 0, 0.05, 0.042, 0.004, 2);
    hammer.rotation.x = -0.35;
    gunBody.add(hammer);
    gunBody.add(sphere(0.0045, mats.safetyRed, -0.036, 0.036, 0.005, 8));
    gunBody.add(sphere(0.0045, mats.safetyRed, 0.036, 0.036, 0.005, 8));

    // Detachable steel mag + brass 9mm top round with copper jacket tip!
    const mag = new THREE.Group();
    const magCore = rbox(0.044, 0.16, 0.068, mats.steelDark, 0, -0.112, 0.018, 0.006, 2);
    magCore.rotation.x = 0.24;
    mag.add(magCore);
    mag.add(cyl(0.0068, 0.0068, 0.032, mats.brass, 10, Math.PI / 2, 0, -0.026, 0.008));
    const magTip = new THREE.Mesh(new THREE.ConeGeometry(0.0066, 0.015, 10), mats.copper);
    magTip.rotation.x = -Math.PI / 2;
    magTip.position.set(0, -0.026, -0.014);
    mag.add(magTip);
    const magBase = rbox(0.052, 0.022, 0.08, mats.rubber, 0, -0.19, 0.036, 0.005, 2);
    magBase.rotation.x = 0.24;
    mag.add(magBase);
    gunBody.add(mag);
    magazine = mag;

    // Chamfered CNC slide + lightening cuts + serrations + loaded-chamber red indicator tab!
    const slide = new THREE.Group();
    slide.add(rbox(0.066, 0.062, 0.354, mats.steel, 0, 0.054, -0.14, 0.011, 3));
    slide.add(rbox(0.046, 0.014, 0.348, mats.steelDark, 0, 0.088, -0.14, 0.005, 2));
    addDecalPlate(slide, 0.11, 0.026, mats.decalPistol, -0.0335, 0.056, -0.16, 'left');
    // Front slide lightening cuts showing fluted steel barrel beneath
    slide.add(rbox(0.068, 0.018, 0.052, mats.darkBore, 0, 0.064, -0.225, 0.003, 1));
    slide.add(cyl(0.011, 0.011, 0.056, mats.steelHeatBlued, 12, Math.PI / 2, 0, 0.062, -0.225));
    for (let i = 0; i < 8; i++) {
      slide.add(rbox(0.069, 0.044, 0.005, mats.darkBore, 0, 0.054, -0.006 - i * 0.0125, 0.001, 1));
    }
    for (let i = 0; i < 5; i++) {
      slide.add(rbox(0.069, 0.038, 0.005, mats.darkBore, 0, 0.054, -0.258 - i * 0.012, 0.001, 1));
    }
    // Recessed open ejection port + chrome barrel hood + peeking brass round + loaded chamber red tab
    slide.add(rbox(0.032, 0.022, 0.088, mats.darkBore, 0.022, 0.066, -0.125, 0.003, 1));
    slide.add(rbox(0.036, 0.022, 0.072, mats.chrome, 0.012, 0.067, -0.125, 0.005, 2));
    slide.add(cyl(0.0058, 0.0058, 0.03, mats.brass, 10, Math.PI / 2, 0.026, 0.064, -0.125));
    slide.add(rbox(0.008, 0.009, 0.036, mats.steelWorn, 0.034, 0.062, -0.072, 0.002, 1));
    slide.add(rbox(0.008, 0.007, 0.014, mats.safetyRed, 0.033, 0.074, -0.086, 0.001, 1));
    // Novak rear notch sight + glowing green tritium night dots
    slide.add(rbox(0.018, 0.019, 0.024, mats.steelDark, -0.02, 0.1, 0.016, 0.003, 2));
    slide.add(rbox(0.018, 0.019, 0.024, mats.steelDark, 0.02, 0.1, 0.016, 0.003, 2));
    slide.add(sphere(0.0055, mats.whiteDot, -0.02, 0.1, 0.029, 8));
    slide.add(sphere(0.0055, mats.whiteDot, 0.02, 0.1, 0.029, 8));
    slide.add(rbox(0.013, 0.02, 0.02, mats.steelDark, 0, 0.1, -0.3, 0.003, 2));
    slide.add(sphere(0.0052, mats.tritium, 0, 0.102, -0.289, 8));
    // Heat-blued threaded barrel crown protruding muzzle + recoil spring guide rod cap
    addHollowMuzzle(slide, 0.0155, 0.0105, 0.06, mats.steelHeatBlued, mats.darkBore, 0, 0.054, -0.332);
    slide.add(cyl(0.009, 0.009, 0.026, mats.steelWorn, 10, Math.PI / 2, 0, 0.024, -0.318));

    gunBody.add(slide);
    slideOrBolt = slide;
    slideKickDist = 0.088;

    muzzleTip.position.set(0, 0.056, -0.382);
    ejectionPort.position.set(0.048, 0.068, -0.125);

    const rh = buildRightPistolGripArm(
      new THREE.Vector3(0, -0.095, 0.014),
      0.24,
      0.033,
      0.045,
      new THREE.Vector3(0, -0.028, -0.056),
      new THREE.Vector3(0.46, -0.84, 1.02),
      mats,
      mats.leather
    );
    rightArmGroup = rh.group;
    triggerFingerGroup = rh.triggerFingerGroup;

    const lh = buildLeftPistolSupportArm(
      new THREE.Vector3(0, -0.095, 0.014),
      0.24,
      0.033,
      0.045,
      new THREE.Vector3(-0.34, -0.86, 1.02),
      mats,
      mats.leather
    );
    leftArmGroup = lh.group;
    watchSecondHand = lh.watchSecondHand;
  } else if (weaponId === 'smg') {
    // === MP5A5 TACTICAL SMG — HOODED HOLO SIGHT + LASER + TRANSLUCENT MAG ===
    restPos = new THREE.Vector3(0.26, -0.185, -0.68);
    restRot = new THREE.Euler(0.02, 0.15, 0);

    gunBody.add(rbox(0.09, 0.112, 0.56, mats.steelDark, 0, 0.024, -0.18, 0.016, 3));
    gunBody.add(rbox(0.072, 0.036, 0.52, mats.steel, 0, 0.082, -0.18, 0.012, 2));
    addDecalPlate(gunBody, 0.115, 0.028, mats.decalSmg, -0.0455, 0.032, -0.12, 'left');
    gunBody.add(rbox(0.068, 0.062, 0.22, mats.polymer, 0, -0.036, -0.05, 0.008, 2));
    gunBody.add(rbox(0.014, 0.014, 0.038, mats.steelWorn, -0.038, -0.026, -0.02, 0.003, 1));
    gunBody.add(sphere(0.005, mats.safetyRed, -0.036, -0.012, -0.032, 8));
    gunBody.add(sphere(0.005, mats.whiteDot, -0.036, -0.012, -0.012, 8));
    gunBody.add(rbox(0.022, 0.01, 0.086, mats.polymer, 0, -0.076, -0.04, 0.003, 1));
    const trg = rbox(0.01, 0.03, 0.012, mats.steelWorn, 0, -0.055, -0.032, 0.003, 1);
    trg.rotation.x = 0.24;
    gunBody.add(trg);

    // Top Picatinny rail + HOODED HOLOGRAPHIC REFLEX OPTIC + side laser + sling swivel
    addPicatinnyRail(gunBody, 0.04, -0.44, 0.104, 0.06, 14, mats.polymer, mats.steelWorn);
    addHoloSight(gunBody, 0, 0.122, -0.15, mats, 1.0);
    addPicatinnyRail(gunBody, -0.26, -0.43, 0.02, 0.018, 5, mats.polymer);
    addTacticalLaserModule(gunBody, 0.058, 0.02, -0.35, mats, 0.85);
    addSlingSwivel(gunBody, -0.05, 0.012, 0.09, mats);

    gunBody.add(rbox(0.094, 0.092, 0.22, mats.polymer, 0, 0.014, -0.35, 0.018, 2));
    for (let i = 0; i < 4; i++) {
      const vz = -0.28 - i * 0.042;
      gunBody.add(rbox(0.098, 0.016, 0.026, mats.darkBore, 0, 0.028, vz, 0.003, 1));
      gunBody.add(rbox(0.098, 0.016, 0.026, mats.darkBore, 0, -0.002, vz, 0.003, 1));
    }
    gunBody.add(cyl(0.025, 0.025, 0.14, mats.steel, 16, Math.PI / 2, 0, 0.032, -0.51));
    addHollowMuzzle(gunBody, 0.021, 0.013, 0.092, mats.steelHeatBlued, mats.darkBore, 0, 0.032, -0.618);
    gunBody.add(torus(0.026, 0.0055, mats.steel, 0, 0.118, -0.455, 0, 0));
    gunBody.add(rbox(0.007, 0.022, 0.008, mats.tritium, 0, 0.106, -0.455, 0.002, 1));
    gunBody.add(cyl(0.024, 0.024, 0.044, mats.steelDark, 14, 0, 0, 0.122, 0.032));
    gunBody.add(rbox(0.062, 0.026, 0.05, mats.steel, 0, 0.104, 0.032, 0.006, 2));

    gunBody.add(rbox(0.048, 0.028, 0.052, mats.steelDark, 0, -0.038, -0.34, 0.005, 2));
    gunBody.add(cyl(0.024, 0.021, 0.165, mats.gripCheckered, 14, 0, 0, -0.125, -0.34));
    for (let i = 0; i < 4; i++) {
      gunBody.add(torus(0.023, 0.003, mats.rubber, 0, -0.075 - i * 0.03, -0.34, Math.PI / 2, 0));
    }

    // Coiled pressure-pad cord linking laser module down to vertical foregrip!
    const cordCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.042, 0.004, -0.31),
      new THREE.Vector3(0.056, -0.042, -0.32),
      new THREE.Vector3(0.026, -0.064, -0.335),
    ]);
    gunBody.add(new THREE.Mesh(new THREE.TubeGeometry(cordCurve, 12, 0.0032, 6, false), mats.rubber));

    const pGrip = rbox(0.056, 0.18, 0.078, mats.gripCheckered, 0, -0.105, 0.032, 0.012, 2);
    pGrip.rotation.x = 0.28;
    gunBody.add(pGrip);
    gunBody.add(cyl(0.022, 0.022, 0.088, mats.steel, 12, 0, 0.03, 0.022, 0.11));
    gunBody.add(rbox(0.042, 0.022, 0.34, mats.polymer, 0, 0.048, 0.26, 0.006, 2));
    gunBody.add(rbox(0.042, 0.022, 0.34, mats.polymer, 0, -0.018, 0.26, 0.006, 2));
    gunBody.add(rbox(0.05, 0.12, 0.03, mats.rubber, 0, 0.012, 0.43, 0.008, 2));

    // Waffle-ribbed translucent polymer mag showing stacked REAL BRASS 9mm + copper tips!
    const mag = new THREE.Group();
    const magBox = rbox(0.046, 0.295, 0.07, mats.steelDark, 0, -0.145, -0.18, 0.008, 2);
    magBox.rotation.x = 0.08;
    mag.add(magBox);
    // Steel feed lips at top
    mag.add(rbox(0.044, 0.018, 0.066, mats.steelWorn, 0, -0.016, -0.17, 0.003, 1));
    const winPanel = rbox(0.006, 0.19, 0.032, mats.magWindow, -0.024, -0.145, -0.18, 0.002, 1);
    winPanel.rotation.x = 0.08;
    mag.add(winPanel);
    for (let i = 0; i < 6; i++) {
      mag.add(cyl(0.007, 0.007, 0.026, mats.brass, 10, Math.PI / 2, -0.016, -0.08 - i * 0.028, -0.172 - i * 0.002));
      const btip = new THREE.Mesh(new THREE.ConeGeometry(0.0068, 0.014, 10), mats.copper);
      btip.rotation.x = -Math.PI / 2;
      btip.position.set(-0.016, -0.08 - i * 0.028, -0.192 - i * 0.002);
      mag.add(btip);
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

    addHexScrew(gunBody, -0.046, 0.04, 0.06, mats, 'x', 0.0048);
    addHexScrew(gunBody, -0.046, -0.01, 0.06, mats, 'x', 0.0048);
    addHexScrew(gunBody, 0.046, 0.04, 0.06, mats, 'x', 0.0048);
    addRivets(gunBody, [-0.046, 0.046], [[0.02, -0.22]], mats.chrome, 0.005);

    muzzleTip.position.set(0, 0.032, -0.68);
    ejectionPort.position.set(0.06, 0.042, -0.14);

    const rh = buildRightPistolGripArm(
      new THREE.Vector3(0, -0.105, 0.032),
      0.28,
      0.028,
      0.039,
      new THREE.Vector3(0, -0.055, -0.032),
      new THREE.Vector3(0.56, -0.84, 1.02),
      mats,
      mats.leather
    );
    rightArmGroup = rh.group;
    triggerFingerGroup = rh.triggerFingerGroup;

    const lh = buildLeftVerticalForegripArm(
      new THREE.Vector3(0, -0.125, -0.34),
      0.024,
      new THREE.Vector3(-0.36, -0.84, 0.92),
      mats,
      mats.leather
    );
    leftArmGroup = lh.group;
    watchSecondHand = lh.watchSecondHand;
  } else if (weaponId === 'rifle') {
    // === AKM ASSAULT RIFLE — CONTOURED WALNUT + STAMPED STEEL DIMPLES + HEAT-BLUED BRAKE ===
    restPos = new THREE.Vector3(0.27, -0.19, -0.72);
    restRot = new THREE.Euler(0.025, 0.14, 0);

    gunBody.add(rbox(0.078, 0.102, 0.44, mats.steelDark, 0, 0.0, -0.12, 0.01, 2));
    gunBody.add(rbox(0.074, 0.048, 0.435, mats.steel, 0, 0.068, -0.11, 0.02, 3));
    for (let i = 0; i < 4; i++) {
      gunBody.add(rbox(0.018, 0.01, 0.32, mats.steelWorn, -0.022 + i * 0.0145, 0.094, -0.1, 0.003, 1));
    }
    gunBody.add(rbox(0.022, 0.022, 0.026, mats.steelWorn, 0, 0.062, 0.115, 0.004, 1));
    addDecalPlate(gunBody, 0.11, 0.028, mats.decalRifle, -0.0395, 0.008, -0.15, 'left');
    // Receiver stamped magwell dimples (signature AKM silhouette detail!)
    gunBody.add(rbox(0.006, 0.016, 0.048, mats.darkBore, -0.039, -0.022, -0.22, 0.002, 1));
    gunBody.add(rbox(0.006, 0.016, 0.048, mats.darkBore, 0.039, -0.022, -0.22, 0.002, 1));
    // Side dovetail optic rail + steel clamping lever
    gunBody.add(rbox(0.012, 0.036, 0.16, mats.steel, -0.044, 0.0, -0.02, 0.002, 1));
    addHexScrew(gunBody, -0.05, 0.0, 0.02, mats, 'x', 0.0048);
    addHexScrew(gunBody, -0.05, 0.0, -0.06, mats, 'x', 0.0048);

    const selector = rbox(0.012, 0.024, 0.18, mats.steelWorn, 0.043, 0.02, -0.06, 0.004, 1);
    selector.rotation.x = 0.08;
    gunBody.add(selector);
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
    addSlingSwivel(gunBody, -0.028, -0.09, 0.37, mats);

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
    // Heat-blued slanted AKM muzzle brake with side exhaust slots!
    addHollowMuzzle(gunBody, 0.023, 0.013, 0.086, mats.steelHeatBlued, mats.darkBore, 0, 0.016, -0.964);
    gunBody.add(rbox(0.048, 0.011, 0.016, mats.darkBore, 0, 0.016, -0.962, 0.002, 1));

    gunBody.add(rbox(0.046, 0.032, 0.032, mats.steelDark, 0, 0.034, -0.84, 0.004, 2));
    gunBody.add(rbox(0.01, 0.088, 0.022, mats.steelDark, -0.022, 0.068, -0.84, 0.003, 1));
    gunBody.add(rbox(0.01, 0.088, 0.022, mats.steelDark, 0.022, 0.068, -0.84, 0.003, 1));
    gunBody.add(cyl(0.0038, 0.0038, 0.056, mats.polymer, 8, 0, 0, 0.062, -0.84));
    gunBody.add(sphere(0.0042, mats.tritium, 0, 0.088, -0.838, 8));

    // Curved ribbed banana mag + gleaming brass/copper 7.62×39mm round on top!
    const mag = new THREE.Group();
    const magCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.04, -0.22),
      new THREE.Vector3(0, -0.155, -0.252),
      new THREE.Vector3(0, -0.295, -0.325),
    ]);
    const magTube = new THREE.Mesh(new THREE.TubeGeometry(magCurve, 16, 0.037, 12, false), mats.steelDark);
    magTube.scale.set(0.75, 1, 1.32);
    mag.add(magTube);
    mag.add(cyl(0.007, 0.0075, 0.038, mats.brass, 10, Math.PI / 2, 0, -0.025, -0.208));
    const akTip = new THREE.Mesh(new THREE.ConeGeometry(0.0068, 0.019, 10), mats.copper);
    akTip.rotation.x = -Math.PI / 2;
    akTip.position.set(0, -0.025, -0.236);
    mag.add(akTip);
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

    muzzleTip.position.set(0, 0.018, -1.015);
    ejectionPort.position.set(0.056, 0.052, -0.16);

    const rh = buildRightPistolGripArm(
      new THREE.Vector3(0, -0.112, 0.042),
      0.26,
      0.026,
      0.037,
      new THREE.Vector3(0, -0.052, -0.028),
      new THREE.Vector3(0.56, -0.84, 1.02),
      mats,
      mats.leather
    );
    rightArmGroup = rh.group;
    triggerFingerGroup = rh.triggerFingerGroup;

    const lh = buildLeftHandguardArm(
      new THREE.Vector3(0, -0.041, -0.46),
      0.039,
      0.062,
      new THREE.Vector3(-0.36, -0.84, 0.9),
      mats,
      mats.leather
    );
    leftArmGroup = lh.group;
    watchSecondHand = lh.watchSecondHand;
  } else if (weaponId === 'shotgun') {
    // === M870 PUMP SHOTGUN — HEAT SHIELD + 6-SHELL SIDE SADDLE + BREACHER CHOKE ===
    restPos = new THREE.Vector3(0.27, -0.19, -0.72);
    restRot = new THREE.Euler(0.025, 0.14, 0);

    gunBody.add(rbox(0.088, 0.118, 0.44, mats.steel, 0, 0.01, -0.12, 0.016, 3));
    addDecalPlate(gunBody, 0.112, 0.028, mats.decalShotgun, -0.0445, 0.048, -0.1, 'left');
    gunBody.add(rbox(0.022, 0.04, 0.14, mats.darkBore, 0.038, 0.022, -0.15, 0.004, 1));
    gunBody.add(rbox(0.02, 0.036, 0.12, mats.chrome, 0.032, 0.022, -0.15, 0.005, 2));
    addHexScrew(gunBody, -0.044, 0.01, -0.08, mats, 'x', 0.0052);
    addHexScrew(gunBody, -0.044, -0.028, 0.01, mats, 'x', 0.0052);
    addHexScrew(gunBody, 0.044, 0.01, -0.08, mats, 'x', 0.0052);
    gunBody.add(rbox(0.026, 0.01, 0.082, mats.steelDark, 0, -0.068, -0.02, 0.003, 1));
    const sgTrig = rbox(0.012, 0.032, 0.012, mats.steelWorn, 0, -0.052, -0.01, 0.003, 1);
    sgTrig.rotation.x = 0.28;
    gunBody.add(sgTrig);
    gunBody.add(sphere(0.0055, mats.safetyRed, 0.015, -0.05, 0.015, 8));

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
    addSlingSwivel(gunBody, -0.03, -0.11, 0.4, mats);

    // Barrel + toothed heat-blued breacher choke + perforated barrel heat shield!
    addHollowMuzzle(gunBody, 0.0255, 0.019, 0.72, mats.steelDark, mats.darkBore, 0, 0.055, -0.62);
    addHollowMuzzle(gunBody, 0.031, 0.02, 0.068, mats.steelHeatBlued, mats.darkBore, 0, 0.055, -0.97);
    gunBody.add(cyl(0.032, 0.032, 0.44, mats.steelWorn, 18, Math.PI / 2, 0, 0.06, -0.52));
    for (let i = 0; i < 7; i++) {
      gunBody.add(rbox(0.068, 0.014, 0.032, mats.darkBore, 0, 0.075, -0.335 - i * 0.058, 0.002, 1));
    }
    gunBody.add(cyl(0.022, 0.022, 0.56, mats.steel, 14, Math.PI / 2, 0, -0.015, -0.54));
    gunBody.add(rbox(0.056, 0.11, 0.028, mats.steelDark, 0, 0.02, -0.78, 0.006, 2));
    addTacticalLaserModule(gunBody, 0.044, -0.015, -0.78, mats, 0.78);
    gunBody.add(cyl(0.025, 0.025, 0.04, mats.gripCheckered, 14, Math.PI / 2, 0, -0.015, -0.83));
    // Fiber-optic glowing orange front sight blade + ghost-ring rear sight
    gunBody.add(rbox(0.018, 0.012, 0.03, mats.steelDark, 0, 0.082, -0.92, 0.003, 1));
    gunBody.add(cyl(0.0052, 0.0052, 0.024, mats.fiberAmber, 10, Math.PI / 2, 0, 0.092, -0.92));
    gunBody.add(torus(0.014, 0.0032, mats.steelDark, 0, 0.092, -0.02, 0, 0));

    // Upgraded 6-SHELL anodized aluminum side-saddle carrier with brass headstamps & primers!
    gunBody.add(rbox(0.016, 0.058, 0.285, mats.polymer, -0.052, 0.012, -0.148, 0.004, 2));
    for (let i = 0; i < 6; i++) {
      const sz = -0.265 + i * 0.046;
      gunBody.add(cyl(0.0165, 0.0165, 0.092, mats.shellRed, 14, 0, -0.062, 0.018, sz));
      gunBody.add(cyl(0.0158, 0.0158, 0.008, mats.darkBore, 12, 0, -0.062, 0.065, sz));
      gunBody.add(cyl(0.0176, 0.0176, 0.026, mats.brass, 14, 0, -0.062, -0.03, sz));
      gunBody.add(cyl(0.0192, 0.0192, 0.006, mats.brass, 14, 0, -0.062, -0.043, sz));
      gunBody.add(cyl(0.0045, 0.0045, 0.004, mats.chrome, 8, 0, -0.062, -0.045, sz));
    }

    const pump = new THREE.Group();
    pump.add(cyl(0.039, 0.041, 0.265, mats.wood, 18, Math.PI / 2, 0, -0.016, -0.54));
    for (let i = 0; i < 7; i++) {
      pump.add(torus(0.039, 0.0046, mats.rubber, 0, -0.016, -0.43 - i * 0.034, 0, 0));
    }
    pump.add(rbox(0.01, 0.012, 0.26, mats.chrome, -0.032, -0.016, -0.34, 0.002, 1));
    pump.add(rbox(0.01, 0.012, 0.26, mats.chrome, 0.032, -0.016, -0.34, 0.002, 1));
    gunBody.add(pump);
    pumpForend = pump;
    slideOrBolt = pump;
    slideKickDist = 0.115;

    muzzleTip.position.set(0, 0.055, -1.015);
    ejectionPort.position.set(0.06, 0.024, -0.14);

    const rh = buildRightPistolGripArm(
      new THREE.Vector3(0, -0.026, 0.145),
      0.88,
      0.026,
      0.036,
      new THREE.Vector3(0, -0.052, -0.01),
      new THREE.Vector3(0.56, -0.84, 1.02),
      mats,
      mats.leather
    );
    rightArmGroup = rh.group;
    triggerFingerGroup = rh.triggerFingerGroup;

    const lh = buildLeftHandguardArm(
      new THREE.Vector3(0, -0.056, -0.54),
      0.041,
      0.068,
      new THREE.Vector3(-0.36, -0.84, 0.9),
      mats,
      mats.leather
    );
    leftArmGroup = lh.group;
    watchSecondHand = lh.watchSecondHand;
  } else if (weaponId === 'lmg') {
    // === M249 SAW LMG — 11-ROUND LINKED AMMO BELT + HOLO OPTIC + STENCIL BOX ===
    restPos = new THREE.Vector3(0.28, -0.2, -0.74);
    restRot = new THREE.Euler(0.02, 0.13, 0);

    gunBody.add(rbox(0.118, 0.145, 0.56, mats.steelDark, 0, 0.01, -0.14, 0.014, 2));
    addDecalPlate(gunBody, 0.128, 0.032, mats.decalLmg, -0.0598, 0.045, -0.08, 'left');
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
    // Ribbed top feed tray cover + rail + compact reflex optic
    gunBody.add(rbox(0.11, 0.036, 0.42, mats.steel, 0, 0.095, -0.12, 0.008, 2));
    for (let i = 0; i < 3; i++) {
      gunBody.add(rbox(0.114, 0.008, 0.026, mats.steelWorn, 0, 0.112, -0.24 + i * 0.08, 0.002, 1));
    }
    addPicatinnyRail(gunBody, 0.04, -0.32, 0.118, 0.066, 10, mats.polymer, mats.steelWorn);
    addHoloSight(gunBody, 0, 0.138, -0.12, mats, 1.05);

    gunBody.add(rbox(0.096, 0.092, 0.35, mats.steelDark, 0, 0.005, -0.54, 0.014, 2));
    for (let i = 0; i < 6; i++) {
      const vz = -0.4 - i * 0.052;
      gunBody.add(rbox(0.101, 0.022, 0.026, mats.darkBore, 0, 0.02, vz, 0.003, 1));
      gunBody.add(rbox(0.026, 0.097, 0.026, mats.darkBore, 0, 0.008, vz, 0.003, 1));
    }
    addHollowMuzzle(gunBody, 0.026, 0.015, 0.108, mats.steelHeatBlued, mats.darkBore, 0, 0.03, -0.96);
    gunBody.add(cyl(0.021, 0.024, 0.5, mats.steel, 16, Math.PI / 2, 0, 0.03, -0.68));
    gunBody.add(rbox(0.014, 0.09, 0.02, mats.steel, 0.032, 0.12, -0.44, 0.004, 1));
    gunBody.add(cyl(0.019, 0.019, 0.145, mats.gripCheckered, 12, Math.PI / 2, 0.032, 0.168, -0.5));
    // Twin folded bipod legs + rubber feet
    gunBody.add(cyl(0.011, 0.011, 0.34, mats.steelDark, 10, Math.PI / 2, -0.044, -0.056, -0.58));
    gunBody.add(cyl(0.011, 0.011, 0.34, mats.steelDark, 10, Math.PI / 2, 0.044, -0.056, -0.58));
    gunBody.add(rbox(0.024, 0.022, 0.034, mats.rubber, -0.044, -0.056, -0.75, 0.004, 1));
    gunBody.add(rbox(0.024, 0.022, 0.034, mats.rubber, 0.044, -0.056, -0.75, 0.004, 1));

    // Olive 100-round ammo box WITH stencil decal + 11-round draped linked brass/copper belt!
    const mag = new THREE.Group();
    mag.add(rbox(0.142, 0.225, 0.225, mats.olivePolymer, 0.02, -0.18, -0.2, 0.016, 2));
    addDecalPlate(mag, 0.2, 0.12, mats.ammoBoxStencil, -0.052, -0.19, -0.2, 'left');
    mag.add(rbox(0.148, 0.018, 0.23, mats.steelDark, 0.02, -0.08, -0.2, 0.004, 1));
    for (let i = 0; i < 11; i++) {
      const t = i / 10;
      const by = -0.072 + t * 0.142;
      const bx = -0.068 - Math.sin(t * Math.PI) * 0.02;
      mag.add(cyl(0.0086, 0.0094, 0.052, mats.brass, 10, Math.PI / 2, bx, by, -0.19));
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0086, 0.024, 10), mats.copper);
      tip.rotation.x = -Math.PI / 2;
      tip.position.set(bx, by, -0.226);
      mag.add(tip);
      // Black steel disintegrating M27 belt link clip
      mag.add(rbox(0.02, 0.011, 0.018, mats.polymer, bx, by, -0.188, 0.002, 1));
    }
    gunBody.add(mag);
    magazine = mag;

    gunBody.add(rbox(0.075, 0.122, 0.38, mats.polymer, 0, -0.01, 0.28, 0.014, 2));
    gunBody.add(rbox(0.08, 0.128, 0.03, mats.rubber, 0, -0.01, 0.47, 0.008, 2));
    addSlingSwivel(gunBody, -0.04, -0.04, 0.36, mats);

    const bolt = new THREE.Group();
    bolt.add(rbox(0.028, 0.034, 0.092, mats.chrome, 0.068, 0.038, -0.14, 0.005, 2));
    gunBody.add(bolt);
    slideOrBolt = bolt;
    slideKickDist = 0.082;

    muzzleTip.position.set(0, 0.03, -1.015);
    ejectionPort.position.set(0.076, 0.035, -0.18);

    const lmgGrip = rbox(0.056, 0.18, 0.08, mats.gripCheckered, 0, -0.115, 0.048, 0.012, 2);
    lmgGrip.rotation.x = 0.26;
    gunBody.add(lmgGrip);
    gunBody.add(rbox(0.024, 0.01, 0.082, mats.steelDark, 0, -0.082, -0.024, 0.003, 1));
    const lmgTrig = rbox(0.011, 0.032, 0.012, mats.steelWorn, 0, -0.068, -0.022, 0.003, 1);
    lmgTrig.rotation.x = 0.24;
    gunBody.add(lmgTrig);

    const rh = buildRightPistolGripArm(
      new THREE.Vector3(0, -0.115, 0.048),
      0.26,
      0.028,
      0.04,
      new THREE.Vector3(0, -0.068, -0.022),
      new THREE.Vector3(0.56, -0.84, 1.02),
      mats,
      mats.leather
    );
    rightArmGroup = rh.group;
    triggerFingerGroup = rh.triggerFingerGroup;

    const lh = buildLeftHandguardArm(
      new THREE.Vector3(0, -0.041, -0.52),
      0.048,
      0.072,
      new THREE.Vector3(-0.36, -0.84, 0.9),
      mats,
      mats.leather
    );
    leftArmGroup = lh.group;
    watchSecondHand = lh.watchSecondHand;
  } else {
    // === M24 SWS / AWP PRECISION SCOPED RIFLE — DUAL FLIP CAPS + BUBBLE LEVEL + FLUTED BARREL ===
    const isAwp = weaponId === 'sniper';
    const chassisMat = isAwp ? mats.forestPolymer : mats.olivePolymer;
    restPos = new THREE.Vector3(0.27, -0.195, -0.7);
    restRot = new THREE.Euler(0.02, 0.13, 0);

    gunBody.add(rbox(0.092, 0.128, 0.88, chassisMat, 0, -0.015, -0.12, 0.02, 3));
    addDecalPlate(gunBody, 0.132, 0.03, mats.decalSniper, -0.0468, 0.018, -0.12, 'left');
    gunBody.add(rbox(0.068, 0.044, 0.24, mats.rubber, 0, 0.062, 0.22, 0.012, 2));
    gunBody.add(cyl(0.014, 0.014, 0.022, mats.gripCheckered, 12, Math.PI / 2, 0.052, 0.02, 0.18));
    gunBody.add(cyl(0.014, 0.014, 0.022, mats.gripCheckered, 12, Math.PI / 2, 0.052, 0.02, 0.28));
    addHexScrew(gunBody, -0.047, -0.025, 0.1, mats, 'x', 0.0052);
    addHexScrew(gunBody, -0.047, -0.025, -0.34, mats, 'x', 0.0052);
    addSlingSwivel(gunBody, -0.046, -0.035, 0.36, mats);

    addPicatinnyRail(gunBody, 0.08, -0.46, 0.058, 0.062, 14, mats.steelDark, mats.steelWorn);
    // Heavy fluted precision barrel + longitudinal dark fluting channels!
    gunBody.add(cyl(0.022, 0.027, 0.62, mats.steelDark, 18, Math.PI / 2, 0, 0.022, -0.78));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      gunBody.add(
        cyl(0.0038, 0.0038, 0.44, mats.darkBore, 6, Math.PI / 2, Math.cos(a) * 0.024, 0.022 + Math.sin(a) * 0.024, -0.74)
      );
    }
    // Multi-chamber heat-blued tactical muzzle brake compensator
    addHollowMuzzle(gunBody, 0.031, 0.017, 0.118, mats.steelHeatBlued, mats.darkBore, 0, 0.022, -1.094);
    gunBody.add(rbox(0.068, 0.018, 0.022, mats.darkBore, 0, 0.022, -1.06, 0.002, 1));
    gunBody.add(rbox(0.068, 0.018, 0.022, mats.darkBore, 0, 0.022, -1.106, 0.002, 1));

    // Folded precision bipod with coiled spring details + rubber feet
    gunBody.add(rbox(0.058, 0.024, 0.062, mats.steelDark, 0, -0.09, -0.48, 0.005, 2));
    gunBody.add(cyl(0.012, 0.012, 0.28, mats.steel, 12, Math.PI / 2, -0.042, -0.095, -0.62));
    gunBody.add(cyl(0.012, 0.012, 0.28, mats.steel, 12, Math.PI / 2, 0.042, -0.095, -0.62));
    for (let s = 0; s < 5; s++) {
      gunBody.add(torus(0.013, 0.0022, mats.steelWorn, -0.042, -0.095, -0.52 - s * 0.014, 0, 0));
      gunBody.add(torus(0.013, 0.0022, mats.steelWorn, 0.042, -0.095, -0.52 - s * 0.014, 0, 0));
    }
    gunBody.add(rbox(0.026, 0.022, 0.036, mats.rubber, -0.042, -0.095, -0.76, 0.005, 1));
    gunBody.add(rbox(0.026, 0.022, 0.036, mats.rubber, 0.042, -0.095, -0.76, 0.005, 1));

    // High-detail variable-power sniper optic scope
    const scopeGroup = new THREE.Group();
    [-0.24, -0.08].forEach((rz) => {
      scopeGroup.add(rbox(0.064, 0.046, 0.038, mats.steelDark, 0, 0.092, rz, 0.006, 2));
      scopeGroup.add(torus(0.049, 0.012, mats.steel, 0, 0.155, rz, 0, 0));
      addHexScrew(scopeGroup, -0.056, 0.155, rz, mats, 'x', 0.0048);
      addHexScrew(scopeGroup, 0.056, 0.155, rz, mats, 'x', 0.0048);
      scopeGroup.add(cyl(0.006, 0.006, 0.072, mats.chrome, 8, Math.PI / 2, 0, 0.088, rz));
    });
    scopeGroup.add(cyl(0.044, 0.052, 0.34, mats.steelDark, 24, Math.PI / 2, 0, 0.155, -0.16));
    scopeGroup.add(cyl(0.062, 0.048, 0.125, mats.steel, 24, Math.PI / 2, 0, 0.155, -0.34));
    scopeGroup.add(cyl(0.054, 0.044, 0.095, mats.steel, 24, Math.PI / 2, 0, 0.155, 0.02));
    scopeGroup.add(torus(0.052, 0.007, mats.rubber, 0, 0.155, 0.068, 0, 0));
    scopeGroup.add(cyl(0.05, 0.05, 0.028, mats.gripCheckered, 20, Math.PI / 2, 0, 0.155, -0.03));

    // Knurled magnification throw lever sticking out left side of power ring!
    const throwLever = cyl(0.006, 0.008, 0.044, mats.steelWorn, 10, 0, -0.062, 0.175, -0.03);
    throwLever.rotation.z = 1.0;
    scopeGroup.add(throwLever);

    // Scope-mounted anti-cant spirit bubble level with glowing green bubble!
    scopeGroup.add(rbox(0.038, 0.012, 0.018, mats.steelDark, -0.048, 0.104, -0.08, 0.003, 1));
    scopeGroup.add(cyl(0.0052, 0.0052, 0.026, mats.watchGlass, 10, 0, -0.052, 0.112, -0.08));
    scopeGroup.children[scopeGroup.children.length - 1].rotation.z = Math.PI / 2;
    scopeGroup.add(sphere(0.004, mats.bubbleGreen, -0.052, 0.112, -0.08, 8));

    // Open hinged flip-up scope dust caps on BOTH front objective AND rear ocular!
    const frontCap = new THREE.Group();
    frontCap.position.set(0, 0.215, -0.4);
    frontCap.rotation.x = -0.35;
    const fCapDisc = cyl(0.058, 0.058, 0.014, mats.rubber, 22, 0, 0, 0.056, 0);
    fCapDisc.rotation.x = Math.PI / 2;
    frontCap.add(fCapDisc);
    frontCap.add(rbox(0.028, 0.022, 0.018, mats.steelDark, 0, 0.005, 0, 0.004, 1));
    scopeGroup.add(frontCap);

    const rearCap = new THREE.Group();
    rearCap.position.set(0, 0.205, 0.065);
    rearCap.rotation.x = 0.42;
    const rCapDisc = cyl(0.052, 0.052, 0.012, mats.rubber, 20, 0, 0, 0.05, 0);
    rCapDisc.rotation.x = Math.PI / 2;
    rearCap.add(rCapDisc);
    rearCap.add(rbox(0.024, 0.02, 0.016, mats.steelDark, 0, 0.004, 0, 0.004, 1));
    scopeGroup.add(rearCap);

    // Sapphire-coated ocular glass lens with glowing crosshair & range stadia etching
    const rearLens = new THREE.Mesh(new THREE.CircleGeometry(0.044, 30), mats.opticLens);
    rearLens.position.set(0, 0.155, 0.069);
    scopeGroup.add(rearLens);

    // Glowing amber ACOG fiber-optic tube + twin steel rings
    scopeGroup.add(cyl(0.0085, 0.0085, 0.21, mats.fiberAmber, 12, Math.PI / 2, 0, 0.207, -0.17));
    scopeGroup.add(torus(0.011, 0.003, mats.steelWorn, 0, 0.207, -0.1, 0, 0));
    scopeGroup.add(torus(0.011, 0.003, mats.steelWorn, 0, 0.207, -0.24, 0, 0));

    // Elevation, windage AND left parallax focus turret drums!
    scopeGroup.add(cyl(0.0215, 0.0215, 0.036, mats.turretDial, 22, 0, 0, 0.218, -0.12));
    scopeGroup.add(cyl(0.02, 0.02, 0.006, mats.gripCheckered, 18, 0, 0, 0.238, -0.12));
    scopeGroup.add(cyl(0.0195, 0.0195, 0.034, mats.turretDial, 22, Math.PI / 2, 0.056, 0.155, -0.12));
    const parallax = cyl(0.02, 0.02, 0.032, mats.turretDial, 22, Math.PI / 2, -0.058, 0.155, -0.12);
    parallax.rotation.z = Math.PI / 2;
    scopeGroup.add(parallax);
    gunBody.add(scopeGroup);

    // Fluted chrome bolt body + oversized knurled tactical bolt knob!
    const bolt = new THREE.Group();
    bolt.add(cyl(0.019, 0.019, 0.11, mats.chrome, 16, Math.PI / 2, 0.028, 0.024, -0.06));
    const boltShaft = cyl(0.0095, 0.0095, 0.082, mats.chrome, 12, 0, 0.072, 0.018, -0.02);
    boltShaft.rotation.z = -1.12;
    bolt.add(boltShaft);
    bolt.add(sphere(0.021, mats.gripCheckered, 0.102, 0.005, -0.02, 16));
    gunBody.add(bolt);
    slideOrBolt = bolt;
    slideKickDist = 0.092;

    const mag = new THREE.Group();
    mag.add(rbox(0.062, 0.165, 0.124, mats.steelDark, 0, -0.12, -0.22, 0.008, 2));
    mag.add(cyl(0.0075, 0.0085, 0.044, mats.brass, 10, Math.PI / 2, 0, -0.035, -0.206));
    const snTip = new THREE.Mesh(new THREE.ConeGeometry(0.0075, 0.022, 10), mats.copper);
    snTip.rotation.x = -Math.PI / 2;
    snTip.position.set(0, -0.035, -0.238);
    mag.add(snTip);
    mag.add(rbox(0.068, 0.02, 0.132, mats.rubber, 0, -0.2, -0.22, 0.004, 2));
    gunBody.add(mag);
    magazine = mag;

    muzzleTip.position.set(0, 0.022, -1.16);
    ejectionPort.position.set(0.064, 0.036, -0.12);

    const snGrip = rbox(0.058, 0.165, 0.082, mats.gripCheckered, 0, -0.125, 0.065, 0.012, 2);
    snGrip.rotation.x = 0.22;
    gunBody.add(snGrip);
    gunBody.add(rbox(0.024, 0.01, 0.082, mats.steelDark, 0, -0.094, -0.014, 0.003, 1));
    const snTrig = rbox(0.01, 0.032, 0.012, mats.steelWorn, 0, -0.076, -0.012, 0.003, 1);
    snTrig.rotation.x = 0.24;
    gunBody.add(snTrig);

    const rh = buildRightPistolGripArm(
      new THREE.Vector3(0, -0.125, 0.065),
      0.22,
      0.029,
      0.041,
      new THREE.Vector3(0, -0.076, -0.012),
      new THREE.Vector3(0.56, -0.84, 1.02),
      mats,
      mats.camoGlove
    );
    rightArmGroup = rh.group;
    triggerFingerGroup = rh.triggerFingerGroup;

    const lh = buildLeftHandguardArm(
      new THREE.Vector3(0, -0.079, -0.42),
      0.046,
      0.088,
      new THREE.Vector3(-0.36, -0.84, 0.9),
      mats,
      mats.camoGlove
    );
    leftArmGroup = lh.group;
    watchSecondHand = lh.watchSecondHand;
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
    triggerFingerGroup,
    watchSecondHand,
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
