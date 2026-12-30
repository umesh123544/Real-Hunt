import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PvpWeaponId } from './pvpWeapons';
import { GunMaterialLib } from './fpGun3dMaterials';

export interface WeaponRig3D {
  root: THREE.Group;
  gunBody: THREE.Group;
  slideOrBolt: THREE.Object3D | null;
  slideAxis: 'z' | 'x';
  slideKickDist: number;
  boltHandlePivot?: THREE.Object3D | null;
  topCoverPivot?: THREE.Object3D | null;
  beltGroup?: THREE.Object3D | null;
  hammerPivot?: THREE.Object3D | null;
  hkSlapHandle?: THREE.Object3D | null;
  magazine: THREE.Object3D | null;
  magRounds: THREE.Object3D[];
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
 * Builds a high-detail Swiss-military chronograph field wristwatch (TAC-OPS 300M):
 * stepped brushed steel case, 4 sculpted curved lugs with hex spring-bar screws,
 * 24-tooth coin-edge fluted diving bezel with ceramic ring ticks & 12 o'clock pip,
 * knurled screw-down crown + crown guards + twin chronograph pushers,
 * real 3D stacked hour/minute skeleton hands + LIVE sweeping second hand,
 * curved sapphire crystal dome, and stitched NATO ballistic strap with steel buckle.
 */
function buildTacticalWatch(mats: GunMaterialLib): { group: THREE.Group; secondHand: THREE.Object3D } {
  const watch = new THREE.Group();
  // Heavy NATO olive ballistic nylon strap + double stitched edge rails
  watch.add(cyl(0.064, 0.066, 0.044, mats.watchStrap, 28, Math.PI / 2, 0, 0, 0));
  watch.add(torus(0.0654, 0.0022, mats.stitching, 0, 0, 0.0175, 0, 0));
  watch.add(torus(0.0654, 0.0022, mats.stitching, 0, 0, -0.0175, 0, 0));
  // 3 brushed steel NATO keeper loops wrapping tightly around strap
  watch.add(torus(0.0662, 0.0038, mats.steelWorn, 0, 0, 0.014, 0, 0));
  watch.add(torus(0.0662, 0.0036, mats.steelDark, 0, 0, -0.014, 0, 0));
  watch.add(torus(0.0666, 0.0032, mats.chrome, 0, -0.002, 0.002, 0, 0));
  // Underside sculpted stainless tang buckle frame + center prong pin + punched strap eyelets
  watch.add(rbox(0.036, 0.009, 0.048, mats.steelWorn, 0, -0.066, 0, 0.0028, 2));
  watch.add(rbox(0.022, 0.005, 0.034, mats.darkBore, 0, -0.0672, 0, 0.001, 1));
  watch.add(rbox(0.0045, 0.0055, 0.036, mats.chrome, 0, -0.068, 0.002, 0.001, 1));
  [-0.014, 0.014].forEach((sz) => {
    watch.add(cyl(0.0024, 0.0024, 0.038, mats.chrome, 8, 0, 0, -0.066, sz));
  });

  const caseGrp = new THREE.Group();
  caseGrp.position.set(0.0, 0.064, 0.0);
  caseGrp.scale.setScalar(1.18);

  // Stepped solid stainless chronograph case: lower screw-back + brushed mid-case + polished chamfer collar
  caseGrp.add(cyl(0.0242, 0.0228, 0.0055, mats.steelDark, 28, 0, 0, -0.0058, 0));
  caseGrp.add(cyl(0.0258, 0.0252, 0.0105, mats.steelWorn, 32, 0, 0, 0.0002, 0));
  caseGrp.add(torus(0.0256, 0.0016, mats.chrome, 0, 0.0048, 0, Math.PI / 2, 0));

  // 4 individually sculpted curved lugs cradling the strap spring-bars + hex screw pins
  [
    [-0.0145, -1],
    [0.0145, -1],
    [-0.0145, 1],
    [0.0145, 1],
  ].forEach(([lx, zSign]) => {
    const lug = rbox(0.0095, 0.0105, 0.018, mats.steelWorn, lx, -0.0018, zSign * 0.0265, 0.003, 2);
    lug.rotation.x = zSign * 0.24;
    caseGrp.add(lug);
    caseGrp.add(cyl(0.0022, 0.0022, 0.0048, mats.chrome, 6, Math.PI / 2, lx * 1.15, -0.002, zSign * 0.0295));
  });
  // Solid brushed steel curved end-links connecting lugs to NATO strap
  caseGrp.add(rbox(0.026, 0.0082, 0.009, mats.steelDark, 0, -0.0035, -0.027, 0.0024, 1));
  caseGrp.add(rbox(0.026, 0.0082, 0.009, mats.steelDark, 0, -0.0035, 0.027, 0.0024, 1));

  // Rotating dark ceramic diver/tachymeter bezel insert + 24 crisp fluted coin-edge teeth!
  caseGrp.add(torus(0.0232, 0.0042, mats.polymer, 0, 0.0062, 0, Math.PI / 2, 0));
  caseGrp.add(torus(0.0216, 0.0011, mats.chrome, 0, 0.0092, 0, Math.PI / 2, 0));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const isMajor = i % 2 === 0;
    const tooth = rbox(
      0.0028,
      isMajor ? 0.0064 : 0.0056,
      0.0022,
      isMajor ? mats.chrome : mats.steelWorn,
      Math.cos(a) * 0.0266,
      0.0056,
      Math.sin(a) * 0.0266,
      0.0007,
      1
    );
    tooth.rotation.y = -a;
    caseGrp.add(tooth);
  }
  // Etched luminous bezel hash ticks + recessed 12 o'clock ceramic pearl pip
  for (let i = 1; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const tick = rbox(0.0012, 0.0012, 0.0036, mats.chrome, Math.cos(a) * 0.0233, 0.0098, Math.sin(a) * 0.0233, 0.0003, 1);
    tick.rotation.y = -a + Math.PI / 2;
    caseGrp.add(tick);
  }
  caseGrp.add(cyl(0.0026, 0.0026, 0.0016, mats.chrome, 10, 0, 0, 0.0096, -0.0232));
  caseGrp.add(sphere(0.0019, mats.safetyRed, 0, 0.0102, -0.0232, 8));

  // Knurled screw-down main crown + contoured crown guard shoulders
  const crown = cyl(0.0054, 0.0054, 0.011, mats.chrome, 16, 0, 0.0286, 0.0, 0);
  crown.rotation.z = Math.PI / 2;
  caseGrp.add(crown);
  caseGrp.add(torus(0.0055, 0.0009, mats.steelDark, 0.0298, 0.0, 0, 0, Math.PI / 2));
  caseGrp.add(torus(0.0055, 0.0009, mats.steelDark, 0.0322, 0.0, 0, 0, Math.PI / 2));
  caseGrp.add(cyl(0.0036, 0.0036, 0.002, mats.polymer, 12, Math.PI / 2, 0.0342, 0.0, 0));
  caseGrp.add(rbox(0.009, 0.0095, 0.0075, mats.steelWorn, 0.0252, 0, 0.0088, 0.0022, 1));
  caseGrp.add(rbox(0.009, 0.0095, 0.0075, mats.steelWorn, 0.0252, 0, -0.0088, 0.0022, 1));

  // Twin machined chronograph pushers at 2 o'clock (red start/stop ring) & 4 o'clock (reset)
  [
    { z: -0.0145, accent: mats.safetyRed },
    { z: 0.0145, accent: mats.steelDark },
  ].forEach((p) => {
    const pAngle = p.z < 0 ? -0.54 : 0.54;
    const pGrp = new THREE.Group();
    pGrp.position.set(Math.cos(pAngle) * 0.0255, 0.0002, Math.sin(pAngle) * 0.0255);
    pGrp.rotation.y = -pAngle;
    pGrp.add(cyl(0.0032, 0.0036, 0.007, mats.steelWorn, 12, Math.PI / 2, 0.002, 0, 0));
    pGrp.add(cyl(0.0038, 0.0038, 0.0022, p.accent, 12, Math.PI / 2, 0.0042, 0, 0));
    pGrp.add(cyl(0.0044, 0.0044, 0.0032, mats.chrome, 14, Math.PI / 2, 0.0068, 0, 0));
    caseGrp.add(pGrp);
  });

  // High-res 1024px Swiss chronograph dial plate (with subtle recessed depth inside bezel)
  const dial = new THREE.Mesh(new THREE.CircleGeometry(0.0212, 32), mats.watchFace);
  dial.rotation.x = -Math.PI / 2;
  dial.position.y = 0.0072;
  caseGrp.add(dial);

  // Inner polished metallic chapter-ring wall rising around the dial edge
  caseGrp.add(cyl(0.0214, 0.021, 0.0022, mats.steelWorn, 32, 0, 0, 0.0081, 0));

  // Real local time angles for 3D stacked metallic skeleton Hour & Minute hands
  const now = new Date();
  const minFrac = now.getMinutes() + now.getSeconds() / 60;
  const hrFrac = (now.getHours() % 12) + minFrac / 60;

  // 1) Lower 3D Hour Hand (sword steel frame + luminous amber/green inlay strip)
  const hourHand = new THREE.Group();
  hourHand.position.set(0, 0.0082, 0);
  hourHand.rotation.y = -(hrFrac / 12) * Math.PI * 2;
  hourHand.add(rbox(0.0028, 0.0008, 0.0112, mats.chrome, 0, 0, -0.0046, 0.0003, 1));
  hourHand.add(rbox(0.0014, 0.001, 0.0062, mats.tritium, 0, 0.0002, -0.0052, 0.0002, 1));
  caseGrp.add(hourHand);

  // 2) Mid 3D Minute Hand (longer beveled steel skeleton + luminous inlay tip)
  const minuteHand = new THREE.Group();
  minuteHand.position.set(0, 0.0089, 0);
  minuteHand.rotation.y = -(minFrac / 60) * Math.PI * 2;
  minuteHand.add(rbox(0.0022, 0.0008, 0.0168, mats.chrome, 0, 0, -0.0072, 0.0003, 1));
  minuteHand.add(rbox(0.0011, 0.001, 0.01, mats.tritium, 0, 0.0002, -0.0078, 0.0002, 1));
  caseGrp.add(minuteHand);

  // 3) Top Live Sweeping 3D Amber Second Hand with lollipop dot & steel counterweight!
  const secondHand = new THREE.Group();
  secondHand.position.set(0, 0.0096, 0);
  secondHand.add(rbox(0.0011, 0.0007, 0.0218, mats.fiberAmber, 0, 0, -0.0062, 0.0002, 1));
  secondHand.add(cyl(0.0017, 0.0017, 0.0009, mats.tritium, 10, 0, 0, 0.0002, -0.0128));
  secondHand.add(cyl(0.0022, 0.0022, 0.0009, mats.chrome, 10, 0, 0, 0, 0.0044));
  caseGrp.add(secondHand);

  // Stacked machined center pinion cap + subtle inner AR ring + curved sapphire dome crystal
  caseGrp.add(cyl(0.0021, 0.0024, 0.0028, mats.chrome, 12, 0, 0, 0.0094, 0));
  caseGrp.add(cyl(0.0011, 0.0011, 0.0033, mats.steelDark, 10, 0, 0, 0.0095, 0));
  const crystal = new THREE.Mesh(
    new THREE.SphereGeometry(0.022, 26, 12, 0, Math.PI * 2, 0, Math.PI * 0.24),
    mats.watchGlass
  );
  crystal.scale.set(1, 0.4, 1);
  crystal.position.y = 0.0002;
  caseGrp.add(crystal);

  watch.add(caseGrp);
  return { group: watch, secondHand };
}

/**
 * Builds an interwoven braided olive-drab paracord survival bracelet with black
 * side-release buckle for the operator's right bare wrist.
 */
function buildParacordBracelet(mats: GunMaterialLib): THREE.Group {
  const b = new THREE.Group();
  b.add(torus(0.064, 0.0092, mats.paracord, 0, 0, -0.01, 0, 0));
  b.add(torus(0.064, 0.0092, mats.paracord, 0, 0, 0.005, 0, 0));
  b.add(torus(0.064, 0.0092, mats.paracord, 0, 0, 0.02, 0, 0));
  // Subtle braided inner relief cord & brushed steel survival shackle bead
  b.add(torus(0.0676, 0.0032, mats.stitching, 0, 0, -0.002, 0, 0));
  b.add(torus(0.0676, 0.0032, mats.stitching, 0, 0, 0.012, 0, 0));
  b.add(cyl(0.0076, 0.0076, 0.02, mats.steelWorn, 10, Math.PI / 2, 0.065, 0.015, 0.005));
  // Contoured side-release buckle + steel clasp pin + twin retaining screws
  b.add(rbox(0.034, 0.015, 0.044, mats.polymer, 0, 0.066, 0.005, 0.0035, 2));
  b.add(rbox(0.017, 0.0075, 0.022, mats.steelDark, 0, 0.073, 0.005, 0.0018, 1));
  b.add(sphere(0.003, mats.chrome, -0.011, 0.072, 0.018, 6));
  b.add(sphere(0.003, mats.chrome, 0.011, 0.072, 0.018, 6));
  return b;
}

/**
 * Builds a high-detail anatomical FULL-FINGER grip-leather gloved finger passing through
 * local waypoints (ZERO bare skin, ZERO nails, ZERO spring/coil torus rings!):
 * - 3 sculpted phalanges with subtle PIP/DIP swells & oval human cross-section
 * - Full-finger textured leather enclosure from knuckle root to rounded fingertip cap
 * - Tactile diamond-hex silicone grip pad (`mats.palmGrip`) on the contact tip & thumb pad
 * - Perforated leather dorsal flex patch over proximal phalanx & smooth PIP joint cap
 */
function buildFingerAlongPoints(
  points: THREE.Vector3[],
  radiusStart: number,
  radiusEnd: number,
  gloveMat: THREE.Material,
  mats: GunMaterialLib,
  options?: {
    bareTip?: boolean;
    gripTipPad?: boolean;
    nailDir?: THREE.Vector3;
    armorOnFirst?: boolean;
    accordionOnMid?: boolean;
    stitchRings?: number[];
    ventGrommets?: boolean;
    isThumb?: boolean;
  }
): THREE.Group {
  const g = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.45);
  const segs = 26;
  const rSegs = 14;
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
    const proxSwell = Math.exp(-Math.pow((t - 0.18) / 0.12, 2)) * (radiusStart * 0.08);
    const pipJoint = Math.exp(-Math.pow((t - 0.37) / 0.07, 2)) * (radiusStart * 0.16);
    const midDipCrease = -Math.exp(-Math.pow((t - 0.55) / 0.075, 2)) * (radiusStart * 0.04);
    const dipJoint = Math.exp(-Math.pow((t - 0.74) / 0.068, 2)) * (radiusStart * 0.11);
    const tipTaper = t > 0.86 ? -Math.pow((t - 0.86) / 0.14, 2) * (radiusEnd * 0.2) : 0;
    const r = Math.max(radiusEnd * 0.64, baseR + proxSwell + pipJoint + midDipCrease + dipJoint + tipTaper);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= rSegs; j++) {
      const a = (j / rSegs) * Math.PI * 2;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      // Slight anatomical oval cross-section (wider laterally like real leather-gloved fingers)
      v.copy(p)
        .addScaledVector(N, cosA * r * 1.05)
        .addScaledVector(B, sinA * r * 0.92);
      pos.push(v.x, v.y, v.z);
      uvs.push(j / rSegs, t * 2.0);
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

  // Rounded knuckle root cap (full enclosed leather)
  g.add(sphere(radiusStart * 1.05, gloveMat, points[0].x, points[0].y, points[0].z, 12));

  // Enclosed full-finger tactical combat glove by default (zero exposed bare fingertips/nails!)
  const last = points[points.length - 1];
  const useBareTip = options?.bareTip === true;
  if (points.length >= 2) {
    const prev = points[points.length - 2];
    const tipDir = new THREE.Vector3().subVectors(last, prev).normalize();
    const tipLen = Math.min(options?.isThumb ? 0.022 : 0.019, last.distanceTo(prev) * 0.56);
    const cuffPos = curve.getPointAt(options?.isThumb ? 0.56 : 0.62);
    const cuffTan = curve.getTangentAt(options?.isThumb ? 0.56 : 0.62).normalize();
    const skinDir = new THREE.Vector3().subVectors(last, cuffPos).normalize();
    const skinLen = Math.max(0.014, cuffPos.distanceTo(last));

    if (useBareTip) {
      // Stitched dark leather half-finger cuff rim hugging the middle phalanx + double-needle seam
      const cuffRim = torus(radiusEnd * 1.06, 0.0022, mats.stitching, cuffPos.x, cuffPos.y, cuffPos.z, 0, 0);
      cuffRim.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), cuffTan);
      g.add(cuffRim);
      const cuffBand = cyl(radiusEnd * 1.08, radiusEnd * 1.04, 0.007, mats.rubber, 14, 0, cuffPos.x, cuffPos.y, cuffPos.z);
      cuffBand.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), cuffTan);
      g.add(cuffBand);
      const bevelLip = cuffPos.clone().addScaledVector(cuffTan, -0.0042);
      const doubleStitch = torus(radiusEnd * 1.09, 0.0012, mats.steelDark, bevelLip.x, bevelLip.y, bevelLip.z, 0, 0);
      doubleStitch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), cuffTan);
      g.add(doubleStitch);

      // Realistic exposed bare human distal phalanx (pores, warm tone, subtle knuckle wrinkle!)
      const skinSeg = new THREE.Mesh(
        new THREE.CapsuleGeometry(radiusEnd * 0.94, Math.max(0.006, skinLen * 0.58), 8, 14),
        mats.skin
      );
      skinSeg.position.copy(cuffPos).addScaledVector(skinDir, skinLen * 0.44);
      skinSeg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), skinDir);
      g.add(skinSeg);

      // Anatomical DIP joint skin crease bands (subtle knuckle wrinkles above bare distal phalanx)
      const dipPos = cuffPos.clone().lerp(last, 0.34);
      const dipCrease = torus(radiusEnd * 0.94, 0.001, mats.skin, dipPos.x, dipPos.y, dipPos.z, 0, 0);
      dipCrease.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), skinDir);
      g.add(dipCrease);
      const dipPos2 = cuffPos.clone().lerp(last, 0.42);
      const dipCrease2 = torus(radiusEnd * 0.92, 0.0008, mats.skin, dipPos2.x, dipPos2.y, dipPos2.z, 0, 0);
      dipCrease2.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), skinDir);
      g.add(dipCrease2);

      // Glossy sculpted CURVED human fingernail (convex keratin plate + pale lunula + curved cuticle fold + side nail walls!)
      const nailNormal = options?.nailDir
        ? options.nailDir.clone().normalize()
        : new THREE.Vector3(0, 1, 0).cross(skinDir).lengthSq() > 0.01
        ? new THREE.Vector3(0, 1, 0)
        : new THREE.Vector3(1, 0, 0);
      // Orthogonalize nail normal against finger direction
      const orthoNail = nailNormal
        .clone()
        .addScaledVector(skinDir, -nailNormal.dot(skinDir))
        .normalize();
      if (orthoNail.lengthSq() > 0.1) {
        const nailBasisX = new THREE.Vector3().crossVectors(orthoNail, skinDir).normalize();
        const nailMat4 = new THREE.Matrix4().makeBasis(nailBasisX, orthoNail, skinDir);

        // Convex arched fingernail plate (curved cylinder shell instead of flat box!)
        const nailGeo = new THREE.CylinderGeometry(
          radiusEnd * 0.62,
          radiusEnd * 0.64,
          radiusEnd * 1.24,
          12,
          1,
          false,
          -Math.PI * 0.34,
          Math.PI * 0.68
        );
        nailGeo.rotateX(Math.PI / 2);
        const nail = new THREE.Mesh(nailGeo, mats.nail);
        nail.scale.set(0.9, 0.56, 1.0);
        nail.quaternion.setFromRotationMatrix(nailMat4);
        nail.position
          .copy(last)
          .addScaledVector(skinDir, -radiusEnd * 0.54)
          .addScaledVector(orthoNail, radiusEnd * 0.54);
        g.add(nail);

        // Thin curved translucent ivory free-edge tip lip
        const tipEdge = new THREE.Mesh(
          new THREE.BoxGeometry(radiusEnd * 0.72, radiusEnd * 0.08, radiusEnd * 0.18),
          mats.nail
        );
        tipEdge.quaternion.setFromRotationMatrix(nailMat4);
        tipEdge.position
          .copy(last)
          .addScaledVector(skinDir, radiusEnd * 0.04)
          .addScaledVector(orthoNail, radiusEnd * 0.8);
        g.add(tipEdge);

        // Arched anatomical cuticle crescent + left/right soft skin nail-fold ridges hugging nail plate
        const cuticle = new THREE.Mesh(
          new THREE.TorusGeometry(radiusEnd * 0.42, radiusEnd * 0.1, 8, 12, Math.PI),
          mats.skin
        );
        cuticle.quaternion.setFromRotationMatrix(nailMat4);
        cuticle.rotateZ(0);
        cuticle.position
          .copy(last)
          .addScaledVector(skinDir, -radiusEnd * 1.1)
          .addScaledVector(orthoNail, radiusEnd * 0.62);
        g.add(cuticle);
        [-1, 1].forEach((ns) => {
          const wall = rbox(radiusEnd * 0.16, radiusEnd * 0.24, radiusEnd * 0.92, mats.skin, 0, 0, 0, radiusEnd * 0.06, 1);
          wall.quaternion.setFromRotationMatrix(nailMat4);
          wall.position
            .copy(last)
            .addScaledVector(skinDir, -radiusEnd * 0.58)
            .addScaledVector(orthoNail, radiusEnd * 0.68)
            .addScaledVector(nailBasisX, ns * radiusEnd * 0.46);
          g.add(wall);
        });
      }

      // Soft palmar fingerprint pad swell at tip contact side + tiny distal tip roundness
      const padDir = options?.nailDir ? options.nailDir.clone().negate().normalize() : new THREE.Vector3(0, -1, 0);
      const pad = sphere(radiusEnd * 0.78, mats.skin, 0, 0, 0, 10);
      pad.scale.set(0.94, 0.76, 1.1);
      pad.position.copy(last).addScaledVector(tipDir, -0.004).addScaledVector(padDir, radiusEnd * 0.26);
      g.add(pad);
    } else {
      // Enclosed full-finger leather tip for inner/hidden finger wraps
      const tipCap = new THREE.Mesh(
        new THREE.CapsuleGeometry(radiusEnd * 0.94, tipLen * 0.45, 8, 14),
        gloveMat
      );
      tipCap.position.copy(last).addScaledVector(tipDir, -tipLen * 0.2);
      tipCap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipDir);
      g.add(tipCap);

      if (options?.gripTipPad !== false && options?.nailDir) {
        const nDir = options.nailDir.clone().normalize();
        const gripPad = sphere(radiusEnd * 0.72, mats.palmGrip, 0, 0, 0, 10);
        gripPad.scale.set(0.88, 0.52, 1.05);
        gripPad.position.copy(last).addScaledVector(tipDir, -0.004).addScaledVector(nDir, -radiusEnd * 0.44);
        gripPad.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), nDir);
        g.add(gripPad);
      }
    }
  } else {
    g.add(sphere(radiusEnd * 0.94, useBareTip ? mats.skin : gloveMat, last.x, last.y, last.z, 12));
  }

  // Smooth molded leather-trimmed carbon knuckle guard + twin micro vent slits on proximal phalanx
  if (options?.armorOnFirst !== false && points.length >= 2) {
    const mid1 = new THREE.Vector3().lerpVectors(points[0], points[1], 0.46);
    const d1 = new THREE.Vector3().subVectors(points[1], points[0]).normalize();
    const pod = sphere(radiusStart * 0.96, mats.carbonFiber, 0, 0, 0, 12);
    pod.scale.set(0.98, 0.66, 1.34);
    pod.position.copy(mid1);
    pod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), d1);
    g.add(pod);
    const trimBand = rbox(radiusStart * 1.12, radiusStart * 0.14, radiusStart * 0.26, mats.steelWorn, 0, 0, 0, radiusStart * 0.04, 1);
    trimBand.position.copy(mid1).add(new THREE.Vector3(0, radiusStart * 0.54, 0));
    trimBand.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), d1);
    g.add(trimBand);
  }

  // Oriented perforated leather flex pad + molded impact ribs + gunmetal micro vent ring over middle (PIP) bend
  if (options?.accordionOnMid !== false) {
    const pipPos = curve.getPointAt(0.37);
    const pipTan = curve.getTangentAt(0.37).normalize();
    const pipCap = sphere(radiusStart * 0.92, mats.leatherPerf, pipPos.x, pipPos.y, pipPos.z, 12);
    pipCap.scale.set(1.04, 0.92, 1.24);
    pipCap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), pipTan);
    g.add(pipCap);
    // Low-profile twin tactical TPR impact ribs aligned along the phalanx bend
    [-0.0042, 0.0042].forEach((off) => {
      const ribPos = pipPos.clone().addScaledVector(pipTan, off);
      const rib = torus(radiusStart * 0.91, 0.0014, mats.rubber, ribPos.x, ribPos.y, ribPos.z, 0, 0);
      rib.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), pipTan);
      g.add(rib);
    });
    const ventRing = torus(radiusStart * 0.22, 0.001, mats.steelWorn, pipPos.x, pipPos.y + radiusStart * 0.62, pipPos.z, Math.PI / 2, 0);
    g.add(ventRing);
  }

  // Subtle sculpted glove side seam welt running down proximal leather panel
  if (points.length >= 2) {
    const sPt = curve.getPointAt(0.24);
    const sTan = curve.getTangentAt(0.24).normalize();
    const sideDot = rbox(radiusStart * 0.14, radiusStart * 0.14, radiusStart * 1.15, mats.stitching, 0, 0, 0, radiusStart * 0.04, 1);
    const sideNormal = new THREE.Vector3(1, 0, 0).cross(sTan).lengthSq() > 0.01
      ? new THREE.Vector3(1, 0, 0)
      : new THREE.Vector3(0, 0, 1);
    sideDot.position.copy(sPt).addScaledVector(sideNormal, radiusStart * 0.94);
    sideDot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), sTan);
    g.add(sideDot);
  }

  void options?.stitchRings;
  void options?.ventGrommets;

  return g;
}

/**
 * Connects a hand group's exact wrist socket straight back into a deep off-screen shoulder
 * anchor with an ENCLOSED full-leather tactical gauntlet cuff, ribbed neoprene flex wrist,
 * Velcro cinch strap + steel buckle + D-ring loop, watch (left) or braided paracord bracelet
 * (right), AO shadow ring, and rolled ripstop tactical sleeve with Velcro morale patch!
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

  // Heavy muscular tactical leather & neoprene Velcro gauntlet cuff + steel cinch buckle + D-ring loop
  const cuffGroup = new THREE.Group();
  cuffGroup.position.copy(wristPos);
  cuffGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), outDir);
  cuffGroup.add(cyl(0.068, 0.063, 0.076, gloveMat, 24, Math.PI / 2, 0, 0, 0.018));
  cuffGroup.add(cyl(0.072, 0.07, 0.03, mats.rubber, 24, Math.PI / 2, 0, 0, 0.016));
  // Textured grip leather cuff collar trim + molded carbon Velcro strap tab + metallic buckle + bar-tack X-stitch
  cuffGroup.add(rbox(0.082, 0.023, 0.03, mats.carbonFiber, 0, 0.059, 0.018, 0.005, 2));
  cuffGroup.add(rbox(0.025, 0.0055, 0.022, mats.palmGrip, 0, 0.071, 0.018, 0.0012, 1));
  const xSt1 = rbox(0.022, 0.0024, 0.003, mats.stitching, 0, 0.0742, 0.018, 0.0007, 1);
  xSt1.rotation.y = 0.65;
  const xSt2 = rbox(0.022, 0.0024, 0.003, mats.stitching, 0, 0.0742, 0.018, 0.0007, 1);
  xSt2.rotation.y = -0.65;
  cuffGroup.add(xSt1, xSt2);
  cuffGroup.add(rbox(0.03, 0.017, 0.036, mats.steelWorn, side === 'left' ? -0.035 : 0.035, 0.061, 0.018, 0.003, 2));
  // Hanging metal carabiner D-ring loop + molded TPR pull-tab off outer cuff edge
  cuffGroup.add(torus(0.0115, 0.0028, mats.steelDark, side === 'left' ? -0.068 : 0.068, -0.017, 0.028, 0.2, Math.PI / 2));
  cuffGroup.add(rbox(0.018, 0.026, 0.008, mats.rubber, side === 'left' ? -0.072 : 0.072, -0.036, 0.032, 0.002, 1));
  // Double-row saddle stitching & machined metal eyelet grommets on gauntlet collar
  cuffGroup.add(torus(0.0645, 0.0028, mats.stitching, 0, 0, -0.016, 0, 0));
  cuffGroup.add(torus(0.0652, 0.0018, mats.stitching, 0, 0, -0.022, 0, 0));
  cuffGroup.add(torus(0.0675, 0.0025, mats.stitching, 0, 0, 0.045, 0, 0));
  cuffGroup.add(torus(0.0046, 0.0012, mats.chrome, side === 'left' ? -0.056 : 0.056, 0.032, 0.032, 0, Math.PI / 2));
  cuffGroup.add(torus(0.0046, 0.0012, mats.chrome, side === 'left' ? -0.056 : 0.056, 0.01, 0.032, 0, Math.PI / 2));
  armGroup.add(cuffGroup);

  // Realistic thicker muscular bare human wrist section (veins, pores, fine hairs!) extending safely inside BOTH glove & sleeve cuffs
  const cuffStart = wristPos.clone().addScaledVector(outDir, 0.014);
  const sleeveStart = wristPos.clone().addScaledVector(blended, 0.128);
  const cuffMid = cuffStart.clone().lerp(sleeveStart, 0.5);
  const cuffAxis = new THREE.Vector3().subVectors(sleeveStart, cuffStart).normalize();
  const cuffLen = cuffStart.distanceTo(sleeveStart) + 0.088;
  const bareWrist = new THREE.Mesh(
    new THREE.CylinderGeometry(0.059, 0.064, cuffLen, 26),
    mats.skin
  );
  bareWrist.scale.set(1.08, 1.0, 0.94);
  bareWrist.position.copy(cuffMid);
  bareWrist.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), cuffAxis);
  armGroup.add(bareWrist);

  // Subtle sculpted flexor tendon cords along bare wrist (no protruding sphere ball or floating wrist ring!)
  const wristBasis = new THREE.Group();
  wristBasis.position.copy(cuffMid);
  wristBasis.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), cuffAxis);
  [-0.015, 0.015].forEach((tx) => {
    const tendon = cyl(0.0055, 0.0046, cuffLen * 0.68, mats.skin, 10, 0, tx, 0, 0.049);
    wristBasis.add(tendon);
  });
  armGroup.add(wristBasis);

  // Left wrist = luminous TAC-OPS 300M tactical field watch; Right wrist = braided paracord bracelet!
  if (showWatch) {
    const { group: watch, secondHand } = buildTacticalWatch(mats);
    const wPos = cuffStart.clone().lerp(sleeveStart, 0.5);
    watch.position.copy(wPos);
    const wQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), cuffAxis);
    watch.quaternion.copy(wQuat);
    watch.rotateZ(-0.42);
    armGroup.add(watch);
    watchSecondHand = secondHand;
  } else {
    const paracord = buildParacordBracelet(mats);
    const bPos = cuffStart.clone().lerp(sleeveStart, 0.5);
    paracord.position.copy(bPos);
    paracord.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), cuffAxis);
    paracord.rotateZ(0.35);
    armGroup.add(paracord);
  }

  const skinAxis = cuffAxis;

  // Full muscular tapered ripstop tactical jacket sleeve curving smoothly back to deep shoulder anchor
  const elbowMid = sleeveStart
    .clone()
    .lerp(shoulderPos, 0.42)
    .add(new THREE.Vector3(side === 'left' ? -0.065 : 0.065, -0.045, 0.02));
  const sleeveCurve = new THREE.CatmullRomCurve3([shoulderPos.clone(), elbowMid, sleeveStart]);
  armGroup.add(buildTaperedForearmMesh(sleeveCurve, 0.132, 0.08, mats.sleeve, 28, 22));

  // SEALED double-rolled combat-shirt cuff hem — 100% covers wrist entry so inside of sleeve NEVER shows!
  const hemGrp = new THREE.Group();
  hemGrp.position.copy(sleeveStart);
  hemGrp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), skinAxis);
  const pocketSign = side === 'left' ? -1 : 1;

  // Closed inner cloth seal disc/liner hugging tightly around the bare wrist so no hollow tube gap exists
  const innerSeal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.082, 0.028, 24, 1, false),
    mats.sleeve
  );
  innerSeal.position.set(0, 0.008, 0);
  hemGrp.add(innerSeal);

  // Soft dark ribbed fabric inner cuff liner sealing right onto the skin
  hemGrp.add(cyl(0.068, 0.072, 0.026, mats.rubber, 24, 0, 0, -0.012, 0));

  // Thick folded double-roll ripstop outer fabric cuff + crisp twin coyote-tan top-stitching seams
  hemGrp.add(cyl(0.088, 0.082, 0.048, mats.sleeve, 24, 0, 0, 0.008, 0));
  hemGrp.add(cyl(0.092, 0.088, 0.022, mats.sleeve, 24, 0, 0, 0.026, 0));
  hemGrp.add(torus(0.0835, 0.0022, mats.stitching, 0, -0.012, 0, Math.PI / 2, 0));
  hemGrp.add(torus(0.0875, 0.0022, mats.stitching, 0, 0.016, 0, Math.PI / 2, 0));
  hemGrp.add(torus(0.091, 0.002, mats.stitching, 0, 0.036, 0, Math.PI / 2, 0));

  // Fabric adjustable Velcro cuff closure tab with bar-tack stitching & gunmetal snap button
  const cuffTab = rbox(0.016, 0.036, 0.056, mats.sleeve, pocketSign * 0.084, 0.006, 0.018, 0.004, 2);
  hemGrp.add(cuffTab);
  hemGrp.add(rbox(0.018, 0.004, 0.052, mats.stitching, pocketSign * 0.085, 0.022, 0.018, 0.001, 1));
  hemGrp.add(rbox(0.018, 0.004, 0.052, mats.stitching, pocketSign * 0.085, -0.01, 0.018, 0.001, 1));
  hemGrp.add(cyl(0.0078, 0.0078, 0.008, mats.steelDark, 12, 0, pocketSign * 0.092, 0.006, 0.006));
  hemGrp.children[hemGrp.children.length - 1].rotation.z = Math.PI / 2;

  // Tailored reinforced Cordura seam strip running up outer sleeve
  hemGrp.add(rbox(0.008, 0.24, 0.058, mats.olivePolymer, pocketSign * 0.084, 0.145, 0.022, 0.003, 1));
  hemGrp.add(rbox(0.009, 0.236, 0.004, mats.stitching, pocketSign * 0.087, 0.145, 0.05, 0.001, 1));
  hemGrp.add(rbox(0.009, 0.236, 0.004, mats.stitching, pocketSign * 0.087, 0.145, -0.006, 0.001, 1));

  // Utility pen / chemlight sleeve pocket with stitched flap, zipper seam & matte black tactical pen clip
  hemGrp.add(rbox(0.013, 0.092, 0.048, mats.sleeve, pocketSign * 0.088, 0.094, -0.032, 0.004, 2));
  hemGrp.add(rbox(0.014, 0.018, 0.052, mats.sleeve, pocketSign * 0.09, 0.132, -0.032, 0.0035, 1));
  hemGrp.add(rbox(0.015, 0.004, 0.052, mats.stitching, pocketSign * 0.091, 0.141, -0.032, 0.001, 1));
  hemGrp.add(rbox(0.015, 0.004, 0.048, mats.stitching, pocketSign * 0.09, 0.051, -0.032, 0.001, 1));
  hemGrp.add(cyl(0.0045, 0.0045, 0.05, mats.steelDark, 8, 0, pocketSign * 0.095, 0.126, -0.02));
  // Tiny anodized pocket zipper track + hanging cord pull-tab
  hemGrp.add(rbox(0.005, 0.072, 0.006, mats.steelDark, pocketSign * 0.094, 0.094, -0.054, 0.0015, 1));
  hemGrp.add(rbox(0.006, 0.016, 0.008, mats.chrome, pocketSign * 0.097, 0.118, -0.055, 0.0015, 1));
  // Subtle articulated sleeve drapery pleat folds tapering up upper forearm
  [0.18, 0.255, 0.325].forEach((py, idx) => {
    const pleat = torus(0.089 + idx * 0.007, 0.0045, mats.sleeve, 0, py, 0, Math.PI / 2, idx % 2 === 0 ? 0.08 : -0.06);
    hemGrp.add(pleat);
  });

  // Crisp subdued tactical Velcro morale patch with stitched border tucked onto outer upper sleeve
  const patchBack = rbox(0.008, 0.052, 0.078, mats.rubber, pocketSign * 0.09, 0.215, 0.0, 0.002, 1);
  hemGrp.add(patchBack);
  hemGrp.add(rbox(0.009, 0.055, 0.003, mats.stitching, pocketSign * 0.092, 0.215, 0.039, 0.0008, 1));
  hemGrp.add(rbox(0.009, 0.055, 0.003, mats.stitching, pocketSign * 0.092, 0.215, -0.039, 0.0008, 1));
  const patch = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.044), mats.patchFlag);
  patch.position.set(pocketSign * 0.095, 0.215, 0.0);
  patch.rotation.y = side === 'left' ? -Math.PI / 2 : Math.PI / 2;
  hemGrp.add(patch);

  armGroup.add(hemGrp);

  return watchSecondHand;
}

/**
 * Adds anatomical metacarpal tendon ridges, individually staggered carbon-fiber knuckle domes,
 * steel armor trim accents, micro vent slots, and stitched leather border seams across the dorsal panja.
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
  const len = Math.abs(zWrist - zKnuckle);
  const zMid = (zKnuckle + zWrist) * 0.5;
  const rows: Array<{ yo: number; zo: number; r: number }> = [
    { yo: 0.038, zo: -0.002, r: 0.0188 }, // Index knuckle
    { yo: 0.011, zo: -0.006, r: 0.0204 }, // Middle knuckle (highest & proudest)
    { yo: -0.016, zo: -0.003, r: 0.0188 }, // Ring knuckle
    { yo: -0.042, zo: 0.003, r: 0.0168 }, // Pinky knuckle
  ];

  // Curved perforated matte-black leather backing plate beneath knuckle shell
  parent.add(rbox(0.011, 0.118, 0.042, mats.leatherPerf, xSurface - sideSign * 0.003, yCenter, zKnuckle + 0.004, 0.0055, 2));

  // 4 sculpted metacarpal dorsal ridges + beveled carbon knuckle domes + subtle metallic vents
  rows.forEach((row) => {
    const ridge = rbox(0.008, 0.011, len * 0.9, mats.leather, xSurface + sideSign * 0.0018, yCenter + row.yo, zMid + 0.004, 0.0035, 1);
    parent.add(ridge);

    const dome = sphere(row.r * 0.94, mats.carbonFiber, xSurface + sideSign * 0.004, yCenter + row.yo, zKnuckle + row.zo, 14);
    dome.scale.set(0.62, 0.96, 1.06);
    parent.add(dome);
    // Subtle gunmetal knuckle armor bevel ring
    const trim = torus(row.r * 0.64, 0.0016, mats.steelWorn, xSurface + sideSign * 0.009, yCenter + row.yo, zKnuckle + row.zo, 0, Math.PI / 2);
    parent.add(trim);
  });

  // Main contoured carbon knuckle bridge + cooling vent slots + brushed steel armor strip + 4 micro hex rivets + stitched seams
  parent.add(rbox(0.013, 0.116, 0.034, mats.carbonFiber, xSurface - sideSign * 0.001, yCenter, zKnuckle, 0.0058, 2));
  parent.add(rbox(0.005, 0.094, 0.008, mats.steelWorn, xSurface + sideSign * 0.0065, yCenter, zKnuckle + 0.003, 0.002, 1));
  [-0.038, -0.012, 0.014, 0.04].forEach((vy) => {
    parent.add(rbox(0.005, 0.008, 0.012, mats.darkBore, xSurface + sideSign * 0.0072, yCenter + vy, zKnuckle + 0.004, 0.0015, 1));
  });
  addHexScrew(parent, xSurface + sideSign * 0.008, yCenter + 0.048, zKnuckle + 0.003, mats, 'x', 0.0026);
  addHexScrew(parent, xSurface + sideSign * 0.008, yCenter - 0.048, zKnuckle + 0.003, mats, 'x', 0.0026);
  // Leather expansion gusset ribs just behind knuckle shell tapering toward wrist cuff
  [0.018, 0.032, 0.046].forEach((dz) => {
    parent.add(rbox(0.007, 0.102, 0.006, mats.rubber, xSurface + sideSign * 0.0025, yCenter, zKnuckle + dz, 0.002, 1));
  });
  parent.add(rbox(0.0045, 0.106, 0.004, mats.stitching, xSurface + sideSign * 0.0055, yCenter, zWrist - 0.016, 0.0012, 1));
  parent.add(rbox(0.0045, 0.106, 0.004, mats.stitching, xSurface + sideSign * 0.0055, yCenter, zWrist - 0.024, 0.0012, 1));
}

/**
 * Adds fleshy anatomical palm pads (thenar thumb-base mound, hypothenar heel pad),
 * interdigital web bridges between finger roots, and coyote-tan stitched leather reinforcement panels.
 */
function addSculptedPalmPads(
  parent: THREE.Group,
  sideSign: 1 | -1, // +1 right hand, -1 left hand
  xInner: number,
  yCenter: number,
  hd: number,
  gloveMat: THREE.Material,
  mats: GunMaterialLib
) {
  // Thenar eminence (meaty muscular thumb-base mound toward top/rear of palm)
  const thenar = sphere(0.032, gloveMat, xInner + sideSign * 0.016, yCenter + 0.038, hd * 0.36, 12);
  thenar.scale.set(0.92, 1.08, 1.28);
  parent.add(thenar);
  const thenarPad = sphere(0.02, mats.palmGrip, xInner + sideSign * 0.006, yCenter + 0.038, hd * 0.2, 10);
  thenarPad.scale.set(0.58, 0.98, 1.2);
  parent.add(thenarPad);

  // Hypothenar heel pad (thick padded pinky-side shock absorber cushion)
  const hypo = sphere(0.028, mats.rubber, xInner + sideSign * 0.018, yCenter - 0.04, hd * 0.58, 12);
  hypo.scale.set(0.88, 0.96, 1.3);
  parent.add(hypo);
  const hypoStitch = torus(0.023, 0.0018, mats.stitching, xInner + sideSign * 0.029, yCenter - 0.04, hd * 0.55, 0, Math.PI / 2);
  parent.add(hypoStitch);

  // 3 soft interdigital web folds bridging between adjacent finger knuckles
  [0.044, 0.011, -0.022].forEach((wy) => {
    const web = sphere(0.016, gloveMat, xInner + sideSign * 0.016, yCenter + wy, -hd + 0.012, 10);
    web.scale.set(0.8, 0.7, 1.15);
    parent.add(web);
  });

  // Reinforced stitched thumb-webbing recoil saddle patch & twin breathable micro grommet eyelets
  const saddle = sphere(0.023, mats.palmGrip, xInner + sideSign * 0.011, yCenter + 0.052, -hd * 0.16, 10);
  saddle.scale.set(0.74, 0.76, 1.4);
  parent.add(saddle);
  [-0.016, 0.014].forEach((gz) => {
    parent.add(torus(0.0046, 0.0013, mats.steelDark, xInner + sideSign * 0.033, yCenter - 0.006, gz, 0, Math.PI / 2));
  });

  // Coyote-tan double stitched palm seam following V/chevron crease line
  const seam = rbox(0.0055, 0.086, 0.0048, mats.stitching, xInner + sideSign * 0.037, yCenter, 0.0, 0.0018, 1);
  seam.rotation.x = 0.22;
  parent.add(seam);
}

/**
 * Right firing hand anchored HIGH & FLUSH around ANY weapon's exact pistol grip & trigger!
 * 100% enclosed dark pebbled grip-leather glove — ZERO bare fingers/nails showing.
 * Exposes `triggerFingerGroup` so the gloved index finger squeezes realistically on every shot!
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

  // Full meaty right leather palm pressing FLUSH against RIGHT grip panel (+X = +hw)
  handPivot.add(rbox(0.042, 0.132, hd * 2 + 0.044, gloveMat, hw + 0.017, 0.014, 0.012, 0.018, 3));
  // Inner diamond-knurled silicone grip leather patch pressed tight against checkered gun panel
  handPivot.add(rbox(0.007, 0.112, hd * 1.62, mats.palmGrip, hw + 0.001, 0.012, 0.0, 0.0025, 1));
  // High contoured backstrap leather webbing wrap hugging rear of grip (+Z = +hd) with NO gap
  handPivot.add(rbox(hw * 2 + 0.028, 0.118, 0.036, gloveMat, 0.004, 0.022, hd + 0.013, 0.016, 3));
  handPivot.add(rbox(hw * 1.75, 0.084, 0.01, mats.palmGrip, 0.003, 0.022, hd + 0.002, 0.0025, 1));
  // Upper web arch locked HIGH & snug right under the beavertail steel tang
  const webArch = sphere(0.03, gloveMat, 0.004, 0.074, hd + 0.005, 14);
  webArch.scale.set(1.24, 0.8, 1.08);
  handPivot.add(webArch);
  // Perforated leather dorsal inset, textured heel cushion, sculpted palm pads & carbon armor
  handPivot.add(rbox(0.017, 0.09, hd * 1.5, mats.leatherPerf, hw + 0.032, 0.014, 0.011, 0.007, 2));
  handPivot.add(rbox(0.026, 0.054, 0.062, mats.palmGrip, hw + 0.02, -0.028, hd + 0.018, 0.012, 2));
  addSculptedPalmPads(handPivot, 1, hw, 0.014, hd, gloveMat, mats);
  addDorsalArmorDetail(handPivot, 1, hw + 0.034, 0.014, -hd + 0.016, hd + 0.038, mats);
  handPivot.add(rbox(0.006, 0.094, 0.006, mats.stitching, hw + 0.039, 0.014, 0.012, 0.0022, 1));

  // 3 lower thick full-finger leather fingers (middle, ring, pinky) locked tight across FRONT strap
  const lowerRows: Array<{ y: number; rStart: number; rEnd: number; lenX: number }> = [
    { y: 0.028, rStart: 0.0182, rEnd: 0.0154, lenX: 1.0 },
    { y: -0.006, rStart: 0.0176, rEnd: 0.0148, lenX: 0.96 },
    { y: -0.04, rStart: 0.0158, rEnd: 0.0132, lenX: 0.88 },
  ];
  lowerRows.forEach((row) => {
    const knuckle = sphere(row.rStart * 1.15, mats.carbonFiber, hw + 0.023, row.y, -hd + 0.012, 12);
    knuckle.scale.set(0.88, 1.05, 1.14);
    handPivot.add(knuckle);

    handPivot.add(
      buildFingerAlongPoints(
        [
          new THREE.Vector3(hw + 0.02, row.y, -hd + 0.01),
          new THREE.Vector3(hw * 0.82, row.y, -hd - 0.014),
          new THREE.Vector3(0.0, row.y, -hd - 0.017),
          new THREE.Vector3(-hw * 0.92 * row.lenX, row.y, -hd - 0.013),
          new THREE.Vector3(-hw - 0.007, row.y, -hd + 0.01),
        ],
        row.rStart,
        row.rEnd,
        gloveMat,
        mats,
        { bareTip: false, nailDir: new THREE.Vector3(0, 0, -1), armorOnFirst: false, accordionOnMid: true, gripTipPad: true }
      )
    );
  });

  // Trigger (index) finger in thick grip-leather glove — runs cleanly along side frame & bends ONTO trigger!
  const trigInPivot = triggerLocalOffset.clone().sub(gripCenter);
  trigInPivot.applyEuler(new THREE.Euler(-gripRotX, 0, 0));
  const trigY = THREE.MathUtils.clamp(trigInPivot.y, 0.022, 0.082);
  const trigZ = THREE.MathUtils.clamp(trigInPivot.z, -hd - 0.068, -hd - 0.022);
  const mcpPos = new THREE.Vector3(hw + 0.018, 0.062, -hd + 0.014);

  const knIdx = sphere(0.0184, mats.carbonFiber, hw + 0.022, 0.062, -hd + 0.016, 12);
  knIdx.scale.set(0.9, 1.02, 1.14);
  handPivot.add(knIdx);

  const triggerFingerGroup = new THREE.Group();
  triggerFingerGroup.position.copy(mcpPos);
  const rel = (v: THREE.Vector3) => v.sub(mcpPos);
  triggerFingerGroup.add(
    buildFingerAlongPoints(
      [
        rel(new THREE.Vector3(hw + 0.018, 0.062, -hd + 0.014)),
        rel(new THREE.Vector3(hw + 0.015, Math.max(0.048, trigY + 0.004), Math.min(-hd - 0.004, trigZ + 0.022))),
        rel(new THREE.Vector3(hw + 0.004, trigY + 0.001, trigZ - 0.004)),
        rel(new THREE.Vector3(trigInPivot.x + 0.003, trigY, trigZ - 0.005)),
      ],
      0.016,
      0.013,
      gloveMat,
      mats,
      {
        bareTip: false,
        gripTipPad: true,
        nailDir: new THREE.Vector3(1, 0.25, -0.35),
        armorOnFirst: true,
        accordionOnMid: true,
      }
    )
  );
  handPivot.add(triggerFingerGroup);

  // Opposing thick gloved right thumb tucked tightly behind the backstrap web
  handPivot.add(
    buildFingerAlongPoints(
      [
        new THREE.Vector3(0.004, 0.062, hd + 0.008),
        new THREE.Vector3(-hw * 0.74, 0.062, hd * 0.36),
        new THREE.Vector3(-hw - 0.004, 0.056, -hd * 0.08),
      ],
      0.0188,
      0.0148,
      gloveMat,
      mats,
      {
        bareTip: false,
        nailDir: new THREE.Vector3(-0.7, 0.5, 0.4),
        armorOnFirst: false,
        accordionOnMid: false,
        isThumb: true,
      }
    )
  );

  handPivot.updateMatrix();
  const wristLocal = new THREE.Vector3(hw + 0.026, -0.032, hd + 0.068).applyMatrix4(handPivot.matrix);
  const wristOutDir = new THREE.Vector3(0.24, -0.44, 0.86).applyQuaternion(handPivot.quaternion);
  attachForearmToWrist(arm, wristLocal, wristOutDir, shoulderPos, mats, gloveMat, 'right', false);

  return { group: arm, triggerFingerGroup };
}

/**
 * Left CS2 / high thumbs-forward interlocked support hand for Pistol!
 * Tightly wraps the right hand's lower fingers under the trigger guard with full grip-leather glove.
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

  // Broad meaty left leather palm locked FLUSH against exposed LEFT grip panel (-X = -hw)
  handPivot.add(rbox(0.044, 0.126, hd * 2 + 0.038, gloveMat, -hw - 0.019, -0.008, 0.008, 0.018, 3));
  handPivot.add(rbox(0.007, 0.106, hd * 1.62, mats.palmGrip, -hw - 0.001, -0.008, 0.0, 0.0025, 1));
  handPivot.add(rbox(0.017, 0.094, hd * 1.5, mats.leatherPerf, -hw - 0.035, -0.006, 0.006, 0.007, 2));
  addSculptedPalmPads(handPivot, -1, -hw, -0.008, hd, gloveMat, mats);
  addDorsalArmorDetail(handPivot, -1, -hw - 0.036, -0.008, -hd - 0.004, hd + 0.032, mats);
  handPivot.add(rbox(0.006, 0.092, 0.006, mats.stitching, -hw - 0.041, -0.006, 0.012, 0.0022, 1));

  // Rear left-hand heel cushion closing seamlessly behind the right hand backstrap
  const heelLock = sphere(0.027, mats.palmGrip, -hw * 0.65, -0.028, hd + 0.016, 12);
  heelLock.scale.set(1.18, 1.34, 0.88);
  handPivot.add(heelLock);

  // 4 thick full-finger grip-leather support fingers locked tight OVER the front of the right fingers
  const rows: Array<{ y: number; rStart: number; rEnd: number }> = [
    { y: 0.024, rStart: 0.0166, rEnd: 0.014 },
    { y: -0.006, rStart: 0.0174, rEnd: 0.0146 },
    { y: -0.035, rStart: 0.0166, rEnd: 0.0138 },
    { y: -0.062, rStart: 0.0148, rEnd: 0.0122 },
  ];
  rows.forEach((row) => {
    const kn = sphere(row.rStart * 1.15, mats.carbonFiber, -hw - 0.026, row.y, -hd - 0.006, 12);
    kn.scale.set(0.88, 1.02, 1.12);
    handPivot.add(kn);
    handPivot.add(
      buildFingerAlongPoints(
        [
          new THREE.Vector3(-hw - 0.024, row.y, -hd - 0.004),
          new THREE.Vector3(-hw * 0.64, row.y, -hd - 0.034),
          new THREE.Vector3(hw * 0.36, row.y, -hd - 0.036),
          new THREE.Vector3(hw + 0.026, row.y, -hd - 0.011),
        ],
        row.rStart,
        row.rEnd,
        gloveMat,
        mats,
        { bareTip: false, nailDir: new THREE.Vector3(0, 0, -1), armorOnFirst: false, accordionOnMid: true, gripTipPad: true }
      )
    );
  });

  // Thick left support thumb tucked LOW & FLUSH against the left frame dust cover
  handPivot.add(
    buildFingerAlongPoints(
      [
        new THREE.Vector3(-hw - 0.016, 0.032, -0.008),
        new THREE.Vector3(-hw - 0.01, 0.048, -0.046),
        new THREE.Vector3(-hw - 0.006, 0.058, -0.088),
        new THREE.Vector3(-hw - 0.005, 0.062, -0.12),
      ],
      0.0176,
      0.0142,
      gloveMat,
      mats,
      {
        bareTip: false,
        nailDir: new THREE.Vector3(-0.9, 0.35, -0.1),
        armorOnFirst: false,
        accordionOnMid: false,
        isThumb: true,
      }
    )
  );

  handPivot.updateMatrix();
  const wristLocal = new THREE.Vector3(-hw - 0.032, -0.048, hd + 0.066).applyMatrix4(handPivot.matrix);
  const wristOutDir = new THREE.Vector3(-0.26, -0.4, 0.88).applyQuaternion(handPivot.quaternion);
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
 * Left hand tightly wrapping around a VERTICAL foregrip (SMG MP5/UMP) in full grip-leather glove!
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

  handPivot.add(rbox(0.044, 0.128, r * 2 + 0.044, gloveMat, -r - 0.018, 0.0, 0.012, 0.018, 3));
  handPivot.add(rbox(0.007, 0.104, r * 1.56, mats.palmGrip, -r - 0.001, 0.0, 0.0, 0.0025, 1));
  handPivot.add(rbox(0.017, 0.094, r * 1.5, mats.leatherPerf, -r - 0.036, 0.0, 0.01, 0.007, 2));
  addSculptedPalmPads(handPivot, -1, -r, 0.0, r, gloveMat, mats);
  addDorsalArmorDetail(handPivot, -1, -r - 0.038, 0.0, -r + 0.004, r + 0.038, mats);

  const rows: Array<{ y: number; rs: number; re: number }> = [
    { y: 0.042, rs: 0.0174, re: 0.0144 },
    { y: 0.014, rs: 0.0182, re: 0.015 },
    { y: -0.014, rs: 0.0174, re: 0.0144 },
    { y: -0.042, rs: 0.0156, re: 0.0128 },
  ];
  rows.forEach((row) => {
    const kn = sphere(row.rs * 1.15, mats.carbonFiber, -r - 0.026, row.y, -r + 0.004, 12);
    kn.scale.set(0.88, 1.02, 1.14);
    handPivot.add(kn);
    handPivot.add(
      buildFingerAlongPoints(
        [
          new THREE.Vector3(-r - 0.022, row.y, -r + 0.006),
          new THREE.Vector3(-r * 0.68, row.y, -r - 0.017),
          new THREE.Vector3(r * 0.52, row.y, -r - 0.018),
          new THREE.Vector3(r + 0.014, row.y, -r * 0.15),
          new THREE.Vector3(r + 0.01, row.y, r * 0.65),
        ],
        row.rs,
        row.re,
        gloveMat,
        mats,
        { bareTip: false, nailDir: new THREE.Vector3(1, 0, 0.25), armorOnFirst: false, accordionOnMid: true, gripTipPad: true }
      )
    );
  });

  handPivot.add(
    buildFingerAlongPoints(
      [
        new THREE.Vector3(-r - 0.016, 0.052, r + 0.01),
        new THREE.Vector3(0.0, 0.058, r + 0.019),
        new THREE.Vector3(r + 0.012, 0.056, r * 0.45),
        new THREE.Vector3(r + 0.013, 0.052, -r * 0.25),
      ],
      0.0198,
      0.0154,
      gloveMat,
      mats,
      {
        bareTip: false,
        gripTipPad: true,
        nailDir: new THREE.Vector3(1, 0.3, 0),
        armorOnFirst: false,
        accordionOnMid: true,
        isThumb: true,
      }
    )
  );

  handPivot.updateMatrix();
  const wristLocal = new THREE.Vector3(-r - 0.036, -0.024, r + 0.074).applyMatrix4(handPivot.matrix);
  const wristOutDir = new THREE.Vector3(-0.34, -0.44, 0.83);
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
 * handguard or ribbed pump forend in full grip-leather glove!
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
  const wrapUp = Math.max(0.044, Math.min(0.068, sideH));

  handPivot.add(rbox(hw * 2 + 0.044, 0.044, 0.132, gloveMat, -0.005, -0.021, 0.005, 0.018, 3));
  handPivot.add(rbox(hw * 1.56, 0.007, 0.108, mats.palmGrip, 0.0, -0.001, 0.0, 0.0025, 1));
  handPivot.add(rbox(hw * 1.48, 0.017, 0.088, mats.leatherPerf, -0.008, -0.04, 0.005, 0.006, 2));
  handPivot.add(rbox(0.038, 0.058, 0.118, gloveMat, -hw - 0.018, 0.01, 0.008, 0.015, 3));
  handPivot.add(rbox(0.016, 0.046, 0.098, mats.carbonFiber, -hw - 0.034, 0.012, 0.002, 0.006, 2));
  handPivot.add(rbox(0.006, 0.006, 0.096, mats.stitching, -hw - 0.027, -0.018, 0.01, 0.0024, 1));
  const hgThenar = sphere(0.028, gloveMat, -hw - 0.018, 0.014, 0.038, 12);
  hgThenar.scale.set(0.92, 0.9, 1.28);
  handPivot.add(hgThenar);
  const hgHypo = sphere(0.025, mats.palmGrip, 0.012, -0.024, 0.052, 10);
  hgHypo.scale.set(1.22, 0.84, 1.15);
  handPivot.add(hgHypo);
  [-0.028, 0.0, 0.028].forEach((wz) => {
    const web = sphere(0.0145, gloveMat, hw + 0.012, -0.014, wz, 8);
    web.scale.set(0.9, 0.8, 0.95);
    handPivot.add(web);
  });
  [-0.033, -0.01, 0.014, 0.038].forEach((tz) => {
    handPivot.add(rbox(hw * 1.22, 0.007, 0.009, mats.carbonFiber, -0.008, -0.044, tz, 0.0024, 1));
  });

  const zRows: Array<{ z: number; rs: number; re: number; hScale: number }> = [
    { z: -0.042, rs: 0.0168, re: 0.014, hScale: 0.92 },
    { z: -0.014, rs: 0.0176, re: 0.0146, hScale: 0.96 },
    { z: 0.014, rs: 0.017, re: 0.0142, hScale: 0.92 },
    { z: 0.042, rs: 0.0152, re: 0.0124, hScale: 0.82 },
  ];
  zRows.forEach((row) => {
    const kn = sphere(row.rs * 1.15, mats.carbonFiber, hw + 0.013, -0.018, row.z, 12);
    kn.scale.set(1.06, 0.92, 1.06);
    handPivot.add(kn);

    handPivot.add(
      buildFingerAlongPoints(
        [
          new THREE.Vector3(hw + 0.008, -0.018, row.z),
          new THREE.Vector3(hw + 0.014, wrapUp * 0.34 * row.hScale, row.z),
          new THREE.Vector3(hw + 0.011, wrapUp * 0.78 * row.hScale, row.z),
          new THREE.Vector3(hw - 0.006, wrapUp * 0.94 * row.hScale, row.z),
        ],
        row.rs,
        row.re,
        gloveMat,
        mats,
        { bareTip: false, nailDir: new THREE.Vector3(1, 0.25, 0), armorOnFirst: false, accordionOnMid: true, gripTipPad: true }
      )
    );
  });

  handPivot.add(
    buildFingerAlongPoints(
      [
        new THREE.Vector3(-hw - 0.018, 0.018, 0.024),
        new THREE.Vector3(-hw - 0.015, wrapUp * 0.5, -0.012),
        new THREE.Vector3(-hw - 0.012, wrapUp * 0.68, -0.056),
        new THREE.Vector3(-hw - 0.006, wrapUp * 0.72, -0.094),
      ],
      0.0198,
      0.0156,
      gloveMat,
      mats,
      {
        bareTip: false,
        gripTipPad: true,
        nailDir: new THREE.Vector3(-0.7, 0.7, 0),
        armorOnFirst: false,
        accordionOnMid: true,
        isThumb: true,
      }
    )
  );

  handPivot.updateMatrix();
  const wristLocal = new THREE.Vector3(-hw - 0.036, -0.032, 0.092).applyMatrix4(handPivot.matrix);
  const wristOutDir = new THREE.Vector3(-0.3, -0.44, 0.84);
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
  parent.add(cyl(outerR, outerR, len, metalMat, 24, Math.PI / 2, x, y, z));
  parent.add(cyl(innerR, innerR, 0.022, boreMat, 18, Math.PI / 2, x, y, z - len * 0.5 + 0.006));
  // Recessed crown lip + stepped precision muzzle bevel + thread collar band
  parent.add(torus((outerR + innerR) * 0.5, (outerR - innerR) * 0.45, metalMat, x, y, z - len * 0.5, 0, 0));
  parent.add(torus(innerR * 1.12, (outerR - innerR) * 0.14, boreMat, x, y, z - len * 0.5 + 0.002, 0, 0));
  parent.add(torus(outerR * 1.04, 0.0022, metalMat, x, y, z - len * 0.28, 0, 0));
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
  let boltHandlePivot: THREE.Object3D | null = null;
  let topCoverPivot: THREE.Object3D | null = null;
  let beltGroup: THREE.Object3D | null = null;
  let hammerPivot: THREE.Object3D | null = null;
  let hkSlapHandle: THREE.Object3D | null = null;
  let magazine: THREE.Object3D | null = null;
  const magRounds: THREE.Object3D[] = [];
  const markRound = <T extends THREE.Object3D>(obj: T): T => {
    obj.userData.isMagRound = true;
    magRounds.push(obj);
    return obj;
  };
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
    // === M9A4 TACTICAL — UPGRADED HIGH-DETAIL CNC SLIDE + UNDER-RAIL LASER/LIGHT + PURE BLACK LEATHER GLOVES ===
    restPos = new THREE.Vector3(0.115, -0.172, -0.61);
    restRot = new THREE.Euler(0.025, 0.02, 0);

    // Lower receiver dust cover + Picatinny accessory rail + tactical light/laser module
    gunBody.add(rbox(0.064, 0.056, 0.34, mats.polymer, 0, 0.0, -0.14, 0.01, 2));
    addPicatinnyRail(gunBody, -0.195, -0.305, -0.031, 0.044, 5, mats.polymer, mats.steelWorn);
    addTacticalLaserModule(gunBody, 0, -0.056, -0.255, mats, 0.94);
    addDecalPlate(gunBody, 0.105, 0.026, mats.decalPistol, -0.0325, 0.004, -0.21, 'left');
    // Extended sculpted beavertail tang seamlessly cradling top web of right gloved hand
    gunBody.add(rbox(0.054, 0.028, 0.072, mats.polymer, 0, 0.016, 0.044, 0.01, 3));
    const tangCap = rbox(0.048, 0.014, 0.064, mats.steelDark, 0, 0.028, 0.046, 0.005, 2);
    tangCap.rotation.x = 0.18;
    gunBody.add(tangCap);

    // Contoured undercut trigger guard loop + grooved stainless steel trigger + lanyard loop
    gunBody.add(rbox(0.022, 0.01, 0.086, mats.polymer, 0, -0.054, -0.068, 0.003, 2));
    gunBody.add(rbox(0.022, 0.038, 0.011, mats.polymer, 0, -0.034, -0.108, 0.003, 2));
    const trigger = rbox(0.0095, 0.032, 0.011, mats.chrome, 0, -0.028, -0.056, 0.003, 2);
    trigger.rotation.x = 0.25;
    gunBody.add(trigger);
    gunBody.add(torus(0.009, 0.0028, mats.steelDark, 0, -0.184, 0.072, 0, Math.PI / 2));

    // Diamond-checkered grip panels + 4 chrome hex socket screws + flared steel magwell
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

    // Slide-stop lever, takedown latch, chrome steel cross-pins, mag-release, skeletal hammer & safety dots
    gunBody.add(rbox(0.009, 0.012, 0.044, mats.steelWorn, -0.035, 0.016, -0.05, 0.003, 1));
    gunBody.add(rbox(0.012, 0.016, 0.02, mats.steelWorn, -0.035, -0.018, -0.022, 0.003, 1));
    gunBody.add(cyl(0.007, 0.007, 0.072, mats.steelWorn, 10, Math.PI / 2, 0, 0.008, -0.14));
    gunBody.add(cyl(0.0032, 0.0032, 0.068, mats.chrome, 8, Math.PI / 2, 0, -0.012, -0.088));
    gunBody.add(cyl(0.0032, 0.0032, 0.068, mats.chrome, 8, Math.PI / 2, 0, 0.01, -0.004));
    // Pivoting skeletal hammer + cocking spur serrations + ambidextrous safety dots
    const hPivot = new THREE.Group();
    hPivot.position.set(0, 0.036, 0.036);
    const hammer = rbox(0.014, 0.038, 0.022, mats.steelWorn, 0, 0.016, 0.006, 0.004, 2);
    hammer.rotation.x = -0.35;
    hPivot.add(hammer);
    for (let i = 0; i < 4; i++) {
      hPivot.add(rbox(0.016, 0.003, 0.006, mats.darkBore, 0, 0.008 + i * 0.007, 0.016, 0.001, 1));
    }
    hPivot.add(cyl(0.0042, 0.0042, 0.026, mats.chrome, 8, Math.PI / 2, 0, 0, 0));
    gunBody.add(hPivot);
    hammerPivot = hPivot;
    gunBody.add(sphere(0.0045, mats.safetyRed, -0.036, 0.036, 0.005, 8));
    gunBody.add(sphere(0.0045, mats.safetyRed, 0.036, 0.036, 0.005, 8));

    // Detachable steel mag + gleaming brass 9mm top round with copper jacket tip!
    const mag = new THREE.Group();
    const magCore = rbox(0.044, 0.16, 0.068, mats.steelDark, 0, -0.112, 0.018, 0.006, 2);
    magCore.rotation.x = 0.24;
    mag.add(magCore);
    mag.add(markRound(cyl(0.0068, 0.0068, 0.032, mats.brass, 10, Math.PI / 2, 0, -0.026, 0.008)));
    const magTip = new THREE.Mesh(new THREE.ConeGeometry(0.0066, 0.015, 10), mats.copper);
    magTip.rotation.x = -Math.PI / 2;
    magTip.position.set(0, -0.026, -0.014);
    mag.add(markRound(magTip));
    const magBase = rbox(0.052, 0.022, 0.08, mats.rubber, 0, -0.19, 0.036, 0.005, 2);
    magBase.rotation.x = 0.24;
    mag.add(magBase);
    // Extended rubberized bumper pad ribbing + brass magazine witness holes
    for (let i = 0; i < 3; i++) {
      mag.add(rbox(0.054, 0.0035, 0.012, mats.darkBore, 0, -0.196, 0.012 + i * 0.022, 0.001, 1));
    }
    for (let i = 0; i < 4; i++) {
      mag.add(cyl(0.0032, 0.0032, 0.048, mats.brass, 8, Math.PI / 2, 0, -0.068 - i * 0.024, 0.01 + i * 0.006));
    }
    gunBody.add(mag);
    magazine = mag;

    // Chamfered CNC brushed steel slide + lightening cuts + front/rear serrations + loaded-chamber red indicator!
    const slide = new THREE.Group();
    slide.add(rbox(0.066, 0.062, 0.354, mats.steel, 0, 0.054, -0.14, 0.011, 3));
    slide.add(rbox(0.046, 0.014, 0.348, mats.steelDark, 0, 0.088, -0.14, 0.005, 2));
    // Machined brushed steel side flat highlights + RMR optics cover plate on rear slide deck
    slide.add(rbox(0.068, 0.008, 0.14, mats.steelWorn, 0, 0.036, -0.14, 0.002, 1));
    slide.add(rbox(0.04, 0.006, 0.046, mats.steelDark, 0, 0.095, -0.025, 0.002, 1));
    addHexScrew(slide, -0.012, 0.098, -0.025, mats, 'y', 0.003);
    addHexScrew(slide, 0.012, 0.098, -0.025, mats, 'y', 0.003);
    addDecalPlate(slide, 0.11, 0.026, mats.decalPistol, -0.0335, 0.056, -0.16, 'left');
    addDecalPlate(slide, 0.11, 0.026, mats.decalPistol, 0.0335, 0.056, -0.175, 'right');

    // Front slide lightening cuts showing heat-blued fluted steel barrel beneath
    slide.add(rbox(0.068, 0.018, 0.054, mats.darkBore, 0, 0.064, -0.225, 0.003, 1));
    slide.add(cyl(0.0115, 0.0115, 0.058, mats.steelHeatBlued, 14, Math.PI / 2, 0, 0.062, -0.225));
    for (let i = 0; i < 8; i++) {
      slide.add(rbox(0.069, 0.044, 0.005, mats.darkBore, 0, 0.054, -0.006 - i * 0.0125, 0.001, 1));
    }
    for (let i = 0; i < 5; i++) {
      slide.add(rbox(0.069, 0.038, 0.005, mats.darkBore, 0, 0.054, -0.258 - i * 0.012, 0.001, 1));
    }
    // Recessed open ejection port + chrome barrel hood + peeking brass 9mm round + extractor + red indicator tab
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
    // Heat-blued threaded barrel crown protruding muzzle + stainless recoil spring guide rod cap + knurled mag release
    addHollowMuzzle(slide, 0.0155, 0.0105, 0.06, mats.steelHeatBlued, mats.darkBore, 0, 0.054, -0.332);
    slide.add(cyl(0.0168, 0.0168, 0.012, mats.gripCheckered, 16, Math.PI / 2, 0, 0.054, -0.354));
    slide.add(cyl(0.009, 0.009, 0.026, mats.steelWorn, 10, Math.PI / 2, 0, 0.024, -0.318));
    // Machined slide top anti-glare flat rib & chamfer bevel highlights
    slide.add(rbox(0.028, 0.004, 0.28, mats.steelDark, 0, 0.095, -0.155, 0.001, 1));
    // Ambidextrous wing decocker/safety levers + visible stainless barrel locking block ears
    slide.add(rbox(0.012, 0.011, 0.032, mats.steelDark, -0.036, 0.052, -0.008, 0.0025, 1));
    slide.add(rbox(0.012, 0.011, 0.032, mats.steelDark, 0.036, 0.052, -0.008, 0.0025, 1));
    gunBody.add(rbox(0.072, 0.011, 0.016, mats.chrome, 0, 0.016, -0.115, 0.002, 1));
    // Checkered front-strap & back-strap grip ribbing
    for (let i = 0; i < 6; i++) {
      const yy = -0.048 - i * 0.021;
      const zzF = -0.022 + i * 0.005;
      const zzB = 0.05 + i * 0.005;
      gunBody.add(rbox(0.034, 0.005, 0.006, mats.darkBore, 0, yy, zzF, 0.001, 1));
      gunBody.add(rbox(0.036, 0.005, 0.006, mats.darkBore, 0, yy, zzB, 0.001, 1));
    }
    gunBody.add(cyl(0.0068, 0.0068, 0.014, mats.gripCheckered, 12, Math.PI / 2, -0.033, -0.048, -0.032));
    gunBody.add(rbox(0.006, 0.008, 0.024, mats.chrome, -0.034, -0.012, -0.062, 0.0015, 1));
    // Machined pistol trigger safety blade, fiber-optic front sight glow rod, rear anti-glare serrations,
    // magwell bevel screws, recoil guide-rod bushing & ambidextrous slide wing ribs
    slide.add(rbox(0.005, 0.005, 0.018, mats.fiberAmber, 0, 0.111, -0.3, 0.001, 1));
    [-0.018, 0.018].forEach((rx) => {
      slide.add(rbox(0.012, 0.004, 0.004, mats.chrome, rx, 0.106, 0.028, 0.001, 1));
    });
    slide.add(torus(0.0115, 0.0022, mats.chrome, 0, 0.024, -0.33, 0, 0));
    gunBody.add(cyl(0.004, 0.004, 0.072, mats.steelWorn, 8, Math.PI / 2, 0, -0.032, -0.068));
    addHexScrew(gunBody, -0.034, -0.178, 0.046, mats, 'x', 0.0032);
    addHexScrew(gunBody, 0.034, -0.178, 0.046, mats, 'x', 0.0032);

    gunBody.add(slide);
    slideOrBolt = slide;
    slideKickDist = 0.088;

    muzzleTip.position.set(0, 0.056, -0.382);
    ejectionPort.position.set(0.048, 0.068, -0.125);

    // Full-finger dark pebbled grip-leather tactical hands (watch + paracord + carbon knuckles, ZERO bare skin/fingers!)
    const rh = buildRightPistolGripArm(
      new THREE.Vector3(0, -0.095, 0.014),
      0.24,
      0.031,
      0.044,
      new THREE.Vector3(0, -0.028, -0.056),
      new THREE.Vector3(0.4, -0.82, 0.98),
      mats,
      mats.leather
    );
    rightArmGroup = rh.group;
    triggerFingerGroup = rh.triggerFingerGroup;

    const lh = buildLeftPistolSupportArm(
      new THREE.Vector3(0, -0.095, 0.014),
      0.24,
      0.031,
      0.044,
      new THREE.Vector3(-0.28, -0.84, 0.98),
      mats,
      mats.leather
    );
    leftArmGroup = lh.group;
    watchSecondHand = lh.watchSecondHand;
  } else if (weaponId === 'smg') {
    // === MP5A5 TACTICAL SMG — HOODED HOLO SIGHT + LASER + TRANSLUCENT MAG ===
    // Shouldered tight into right shoulder pocket so rear stock tucks cleanly out of view
    restPos = new THREE.Vector3(0.215, -0.148, -0.41);
    restRot = new THREE.Euler(0.015, 0.068, 0);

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
      mag.add(markRound(cyl(0.007, 0.007, 0.026, mats.brass, 10, Math.PI / 2, -0.016, -0.08 - i * 0.028, -0.172 - i * 0.002)));
      const btip = new THREE.Mesh(new THREE.ConeGeometry(0.0068, 0.014, 10), mats.copper);
      btip.rotation.x = -Math.PI / 2;
      btip.position.set(-0.016, -0.08 - i * 0.028, -0.192 - i * 0.002);
      mag.add(markRound(btip));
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
    // Exposed HK roller-delayed bolt face glint
    bolt.add(cyl(0.0048, 0.0048, 0.016, mats.brass, 10, 0, 0.042, 0.038, -0.16));
    gunBody.add(bolt);
    slideOrBolt = bolt;
    slideKickDist = 0.072;

    // Separate left-side HK cocking handle knob for iconic "HK Slap" reload choreography!
    const hkPivot = new THREE.Group();
    hkPivot.position.set(-0.028, 0.072, -0.39);
    const hkStem = cyl(0.0082, 0.0082, 0.046, mats.steelDark, 10, 0, -0.018, 0.0, 0);
    hkStem.rotation.z = 1.32;
    hkPivot.add(hkStem);
    const hkGripKnob = cyl(0.0115, 0.0115, 0.02, mats.rubber, 12, 0, -0.042, 0.005, 0);
    hkGripKnob.rotation.z = 1.32;
    hkPivot.add(hkGripKnob);
    gunBody.add(hkPivot);
    hkSlapHandle = hkPivot;

    addHexScrew(gunBody, -0.046, 0.04, 0.06, mats, 'x', 0.0048);
    addHexScrew(gunBody, -0.046, -0.01, 0.06, mats, 'x', 0.0048);
    addHexScrew(gunBody, 0.046, 0.04, 0.06, mats, 'x', 0.0048);
    addRivets(gunBody, [-0.046, 0.046], [[0.02, -0.22], [0.06, -0.28], [0.06, -0.36]], mats.chrome, 0.005);
    // Iconic MP5 left-side cocking handle slot groove, receiver weld bands & 3-lug muzzle collar
    gunBody.add(rbox(0.012, 0.01, 0.24, mats.darkBore, -0.026, 0.078, -0.35, 0.002, 1));
    gunBody.add(rbox(0.094, 0.116, 0.01, mats.steelWorn, 0, 0.024, -0.26, 0.002, 1));
    gunBody.add(rbox(0.094, 0.116, 0.01, mats.steelWorn, 0, 0.024, 0.02, 0.002, 1));
    gunBody.add(torus(0.0225, 0.0038, mats.steelWorn, 0, 0.032, -0.576, 0, 0));
    gunBody.add(rbox(0.056, 0.014, 0.032, mats.steelDark, 0, -0.15, -0.18, 0.003, 1));
    // Stamped fluted magwell ridges, dual paddle/button mag release, brass deflector & folding stock hinge pin
    for (let i = 0; i < 3; i++) {
      gunBody.add(rbox(0.094, 0.006, 0.088, mats.steelWorn, 0, -0.014 + i * 0.018, -0.18, 0.0015, 1));
    }
    gunBody.add(rbox(0.014, 0.028, 0.012, mats.steelWorn, 0, -0.068, -0.132, 0.002, 1));
    gunBody.add(cyl(0.0055, 0.0055, 0.014, mats.chrome, 10, Math.PI / 2, 0.036, -0.038, -0.125));
    const mp5Defl = rbox(0.016, 0.024, 0.028, mats.steel, 0.048, 0.032, -0.072, 0.003, 1);
    mp5Defl.rotation.y = -0.3;
    gunBody.add(mp5Defl);
    gunBody.add(cyl(0.0065, 0.0065, 0.096, mats.chrome, 10, Math.PI / 2, 0, 0.016, 0.09));
    // Extended MP5A5 collapsible steel wire buttstock struts & rubber pad tucked into shoulder
    gunBody.add(rbox(0.094, 0.088, 0.028, mats.steelDark, 0, 0.022, 0.105, 0.01, 2));
    gunBody.add(rbox(0.012, 0.018, 0.34, mats.steel, -0.044, 0.014, 0.27, 0.003, 1));
    gunBody.add(rbox(0.012, 0.018, 0.34, mats.steel, 0.044, 0.014, 0.27, 0.003, 1));
    gunBody.add(rbox(0.092, 0.118, 0.024, mats.rubber, 0, -0.004, 0.44, 0.008, 2));
    // Rear rotary diopter drum apertures, ribbed suppressor baffle rings & side sling clamp
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      gunBody.add(cyl(0.004, 0.004, 0.008, mats.darkBore, 8, Math.PI / 2, Math.cos(a) * 0.018, 0.124, 0.032 + Math.sin(a) * 0.018));
    }
    for (let i = 0; i < 4; i++) {
      gunBody.add(torus(0.0256, 0.0018, mats.steelDark, 0, 0.032, -0.46 - i * 0.032, 0, 0));
    }
    gunBody.add(rbox(0.014, 0.026, 0.024, mats.steelWorn, -0.052, 0.024, -0.3, 0.003, 1));
    // MP5 handguard finger-stop nub, symmetric right-side pictographic selector dots, steel takedown push-pins & endcap rivets
    gunBody.add(rbox(0.026, 0.022, 0.024, mats.polymer, 0, -0.038, -0.428, 0.004, 1));
    gunBody.add(sphere(0.0048, mats.safetyRed, 0.036, -0.012, -0.032, 8));
    gunBody.add(sphere(0.0048, mats.whiteDot, 0.036, -0.012, -0.012, 8));
    gunBody.add(cyl(0.0068, 0.0068, 0.1, mats.chrome, 10, Math.PI / 2, 0, -0.034, -0.118));
    gunBody.add(cyl(0.0068, 0.0068, 0.1, mats.chrome, 10, Math.PI / 2, 0, -0.022, 0.072));
    // Triple-lug quick-detach suppressor lugs around muzzle collar
    for (let i = 0; i < 3; i++) {
      const la = (i / 3) * Math.PI * 2;
      gunBody.add(
        rbox(0.008, 0.008, 0.014, mats.steelWorn, Math.cos(la) * 0.024, 0.032 + Math.sin(la) * 0.024, -0.605, 0.002, 1)
      );
    }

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
    // Shouldered tight so AKM walnut buttstock tucks cleanly into armpit/shoulder pocket
    restPos = new THREE.Vector3(0.225, -0.15, -0.42);
    restRot = new THREE.Euler(0.015, 0.068, 0);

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
    mag.add(markRound(cyl(0.007, 0.0075, 0.038, mats.brass, 10, Math.PI / 2, 0, -0.025, -0.208)));
    const akTip = new THREE.Mesh(new THREE.ConeGeometry(0.0068, 0.019, 10), mats.copper);
    akTip.rotation.x = -Math.PI / 2;
    akTip.position.set(0, -0.025, -0.236);
    mag.add(markRound(akTip));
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
    // Steel mag-catch paddle, pistol grip collar ferrule & barrel cleaning-rod lug
    gunBody.add(rbox(0.018, 0.038, 0.014, mats.steelWorn, 0, -0.068, -0.162, 0.003, 1));
    gunBody.add(rbox(0.056, 0.012, 0.078, mats.steelDark, 0, -0.032, 0.022, 0.003, 1));
    gunBody.add(rbox(0.02, 0.024, 0.028, mats.steelDark, 0, -0.002, -0.84, 0.003, 1));
    // Center-support rivet, bayonet lug, gas-tube locking lever, trigger pin plate & buttplate trapdoor
    gunBody.add(cyl(0.0044, 0.0044, 0.084, mats.chrome, 8, Math.PI / 2, 0, -0.01, -0.145));
    gunBody.add(rbox(0.022, 0.024, 0.034, mats.steelDark, 0, 0.004, -0.71, 0.003, 1));
    gunBody.add(rbox(0.01, 0.026, 0.018, mats.steelWorn, 0.038, 0.056, -0.34, 0.002, 1));
    gunBody.add(rbox(0.006, 0.028, 0.058, mats.steelWorn, -0.04, -0.018, -0.045, 0.001, 1));
    gunBody.add(rbox(0.024, 0.036, 0.008, mats.steelWorn, 0, -0.076, 0.499, 0.002, 1));
    // Curved banana magazine spine ribs & brass witness glints
    for (let i = 0; i < 4; i++) {
      const mRib = rbox(0.058, 0.007, 0.095, mats.steelWorn, 0, -0.088 - i * 0.05, -0.236 - i * 0.022, 0.0015, 1);
      mRib.rotation.x = 0.24 + i * 0.05;
      mag.add(mRib);
      mag.add(cyl(0.0028, 0.0028, 0.058, mats.brass, 6, Math.PI / 2, 0, -0.096 - i * 0.05, -0.248 - i * 0.022));
    }
    for (let i = 0; i < 4; i++) {
      gunBody.add(rbox(0.03, 0.002, 0.003, mats.chrome, 0, 0.121, -0.305 - i * 0.015, 0.0005, 1));
    }
    // Signature AKM angled slant muzzle brake lip + front sight detent pin + dust-cover recoil guide button + side-rail lightening cuts
    const slantLip = rbox(0.044, 0.008, 0.024, mats.steelHeatBlued, 0, 0.006, -1.002, 0.002, 1);
    slantLip.rotation.x = 0.52;
    gunBody.add(slantLip);
    gunBody.add(cyl(0.0042, 0.0042, 0.022, mats.chrome, 8, Math.PI / 2, 0, 0.038, -0.892));
    gunBody.add(rbox(0.018, 0.014, 0.022, mats.steelWorn, 0, 0.056, 0.122, 0.003, 1));
    [-0.046, 0.01].forEach((dz) => {
      gunBody.add(rbox(0.006, 0.018, 0.032, mats.darkBore, -0.049, 0.0, dz, 0.001, 1));
    });
    // Laminated lower handguard brass/steel retainer ferrule band & grip checkering strip
    gunBody.add(rbox(0.082, 0.016, 0.012, mats.steelWorn, 0, -0.01, -0.34, 0.002, 1));
    gunBody.add(rbox(0.055, 0.088, 0.042, mats.gripCheckered, 0, -0.118, 0.044, 0.004, 1));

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
    // Shouldered tight with right wrist grip kept visible while buttstock tucks into shoulder
    restPos = new THREE.Vector3(0.225, -0.15, -0.49);
    restRot = new THREE.Euler(0.015, 0.068, 0);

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
    // Chrome bottom loading-gate lifter + receiver cross-pins + ventilated barrel rib + knurled mag tube cap
    gunBody.add(rbox(0.042, 0.008, 0.145, mats.chrome, 0, -0.052, -0.16, 0.002, 1));
    gunBody.add(cyl(0.0046, 0.0046, 0.092, mats.chrome, 8, Math.PI / 2, 0, -0.024, -0.07));
    gunBody.add(cyl(0.0046, 0.0046, 0.092, mats.chrome, 8, Math.PI / 2, 0, -0.01, -0.22));
    gunBody.add(rbox(0.016, 0.008, 0.48, mats.steelWorn, 0, 0.085, -0.58, 0.002, 1));
    gunBody.add(cyl(0.0265, 0.0265, 0.032, mats.gripCheckered, 14, Math.PI / 2, 0, -0.015, -0.845));
    // Receiver top drill-and-tap scope mounting screws (4x), brass shell rim inside ejection port, clamp bolt & toothed breacher crown
    [-0.02, -0.08, -0.16, -0.22].forEach((sz) => {
      addHexScrew(gunBody, 0, 0.07, sz, mats, 'y', 0.0036);
    });
    gunBody.add(cyl(0.012, 0.012, 0.02, mats.brass, 12, Math.PI / 2, 0.038, 0.018, -0.13));
    gunBody.add(cyl(0.006, 0.006, 0.064, mats.chrome, 8, Math.PI / 2, 0, 0.02, -0.78));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      gunBody.add(rbox(0.008, 0.008, 0.016, mats.steelWorn, Math.cos(a) * 0.027, 0.055 + Math.sin(a) * 0.027, -1.008, 0.001, 1));
    }
    // Ribbed recoil buttpad grooves
    for (let i = 0; i < 4; i++) {
      gunBody.add(rbox(0.068, 0.006, 0.008, mats.darkBore, 0, -0.08 - i * 0.026, 0.514, 0.001, 1));
    }
    // Wrap-around heat-shield clamp bands + twin chrome clamp screws + anodized shell-carrier retention rail + brass bead backup sight
    [-0.36, -0.66].forEach((cz) => {
      gunBody.add(torus(0.0345, 0.0034, mats.steelDark, 0, 0.06, cz, 0, 0));
      addHexScrew(gunBody, -0.038, 0.06, cz, mats, 'x', 0.0032);
      addHexScrew(gunBody, 0.038, 0.06, cz, mats, 'x', 0.0032);
    });
    gunBody.add(rbox(0.012, 0.01, 0.282, mats.steelWorn, -0.059, 0.004, -0.148, 0.002, 1));
    gunBody.add(rbox(0.012, 0.01, 0.282, mats.steelWorn, -0.059, 0.028, -0.148, 0.002, 1));
    gunBody.add(sphere(0.0048, mats.brass, 0, 0.098, -0.945, 8));
    // Mag tube sling swivel stud & action bar cross-release button
    gunBody.add(cyl(0.0055, 0.0055, 0.018, mats.steelWorn, 8, 0, 0, -0.044, -0.845));
    gunBody.add(cyl(0.0065, 0.0065, 0.012, mats.chrome, 10, Math.PI / 2, -0.046, -0.042, 0.045));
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
    // Shouldered heavy LMG tucked cleanly into armpit pocket
    restPos = new THREE.Vector3(0.235, -0.155, -0.44);
    restRot = new THREE.Euler(0.015, 0.065, 0);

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
    // Internal steel feed tray & brass cartridge indexing pawls (revealed when hinged top cover flips OPEN!)
    gunBody.add(rbox(0.104, 0.012, 0.34, mats.steelWorn, 0, 0.082, -0.14, 0.002, 1));
    gunBody.add(rbox(0.088, 0.014, 0.06, mats.darkBore, 0, 0.084, -0.19, 0.002, 1));
    for (let i = 0; i < 4; i++) {
      gunBody.add(rbox(0.016, 0.01, 0.022, mats.brass, -0.028 + i * 0.019, 0.09, -0.19, 0.002, 1));
    }
    // TRUE HINGED top feed-tray cover (pivots up around front hinge z = -0.32!) + Picatinny rail + reflex optic
    const coverPivot = new THREE.Group();
    coverPivot.position.set(0, 0.095, -0.32);
    coverPivot.add(rbox(0.11, 0.036, 0.42, mats.steel, 0, 0, 0.2, 0.008, 2));
    for (let i = 0; i < 3; i++) {
      coverPivot.add(rbox(0.114, 0.008, 0.026, mats.steelWorn, 0, 0.017, 0.08 + i * 0.08, 0.002, 1));
    }
    // Rear cover twin release latches & front hinge barrel pin
    coverPivot.add(cyl(0.008, 0.008, 0.118, mats.chrome, 10, Math.PI / 2, 0, -0.004, 0.005));
    coverPivot.add(rbox(0.022, 0.022, 0.024, mats.chrome, -0.048, 0.002, 0.405, 0.003, 1));
    coverPivot.add(rbox(0.022, 0.022, 0.024, mats.chrome, 0.048, 0.002, 0.405, 0.003, 1));
    addPicatinnyRail(coverPivot, 0.36, 0.0, 0.023, 0.066, 10, mats.polymer, mats.steelWorn);
    addHoloSight(coverPivot, 0, 0.043, 0.2, mats, 1.05);
    gunBody.add(coverPivot);
    topCoverPivot = coverPivot;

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

    // Olive 100-round ammo box WITH stencil decal + SEPARATE animated 11-round draped linked brass/copper belt!
    const mag = new THREE.Group();
    mag.add(rbox(0.142, 0.225, 0.225, mats.olivePolymer, 0.02, -0.18, -0.2, 0.016, 2));
    addDecalPlate(mag, 0.2, 0.12, mats.ammoBoxStencil, -0.052, -0.19, -0.2, 'left');
    mag.add(rbox(0.148, 0.018, 0.23, mats.steelDark, 0.02, -0.08, -0.2, 0.004, 1));
    // Stamped feed lip rim & corner reinforcement ribs on ammo drum
    mag.add(rbox(0.148, 0.012, 0.022, mats.steelWorn, 0.02, -0.27, -0.28, 0.002, 1));
    mag.add(rbox(0.148, 0.012, 0.022, mats.steelWorn, 0.02, -0.27, -0.12, 0.002, 1));
    gunBody.add(mag);
    magazine = mag;

    const belt = new THREE.Group();
    for (let i = 0; i < 11; i++) {
      const t = i / 10;
      const by = -0.072 + t * 0.158;
      const bx = -0.068 - Math.sin(t * Math.PI) * 0.024 + (t > 0.78 ? (t - 0.78) * 0.22 : 0);
      const rRotZ = t > 0.72 ? -(t - 0.72) * 3.8 : 0;
      const linkGrp = new THREE.Group();
      linkGrp.position.set(bx, by, -0.19);
      linkGrp.rotation.z = rRotZ;
      linkGrp.add(markRound(cyl(0.0086, 0.0094, 0.052, mats.brass, 10, Math.PI / 2, 0, 0, 0)));
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0086, 0.024, 10), mats.copper);
      tip.rotation.x = -Math.PI / 2;
      tip.position.set(0, 0, -0.036);
      linkGrp.add(markRound(tip));
      // Black steel disintegrating M27 belt link clip
      linkGrp.add(markRound(rbox(0.02, 0.011, 0.018, mats.polymer, 0, 0, 0.002, 0.002, 1)));
      belt.add(linkGrp);
    }
    gunBody.add(belt);
    beltGroup = belt;

    gunBody.add(rbox(0.075, 0.122, 0.38, mats.polymer, 0, -0.01, 0.28, 0.014, 2));
    gunBody.add(rbox(0.08, 0.128, 0.03, mats.rubber, 0, -0.01, 0.47, 0.008, 2));
    addSlingSwivel(gunBody, -0.04, -0.04, 0.36, mats);

    const bolt = new THREE.Group();
    bolt.add(rbox(0.028, 0.034, 0.092, mats.chrome, 0.068, 0.038, -0.14, 0.005, 2));
    gunBody.add(bolt);
    slideOrBolt = bolt;
    slideKickDist = 0.082;
    // Feed-tray pawl latches, brass shell deflector shield & quick-change barrel handle collar
    gunBody.add(rbox(0.028, 0.018, 0.038, mats.steelWorn, -0.06, 0.098, -0.2, 0.004, 1));
    gunBody.add(rbox(0.028, 0.018, 0.038, mats.steelWorn, 0.06, 0.098, -0.2, 0.004, 1));
    const deflector = rbox(0.022, 0.036, 0.044, mats.steel, 0.066, 0.032, -0.04, 0.004, 1);
    deflector.rotation.y = -0.35;
    gunBody.add(deflector);
    gunBody.add(torus(0.028, 0.005, mats.steelWorn, 0, 0.03, -0.44, 0, 0));
    // Heavy barrel cooling fins, carry-handle hinge yoke, bipod pivot mount, STANAG fallback magwell cover & buttstock shoulder flap
    for (let i = 0; i < 6; i++) {
      gunBody.add(torus(0.026, 0.0028, mats.steelDark, 0, 0.03, -0.52 - i * 0.042, 0, 0));
    }
    gunBody.add(rbox(0.042, 0.022, 0.032, mats.steelDark, 0.032, 0.092, -0.44, 0.003, 1));
    gunBody.add(rbox(0.072, 0.026, 0.036, mats.steelWorn, 0, -0.056, -0.46, 0.004, 1));
    gunBody.add(rbox(0.012, 0.068, 0.088, mats.steelDark, -0.062, -0.022, -0.24, 0.003, 1));
    addHexScrew(gunBody, -0.068, -0.022, -0.24, mats, 'x', 0.0048);
    // Flip-up shoulder strap plate + rear hinge latch frame
    gunBody.add(rbox(0.076, 0.016, 0.145, mats.steelWorn, 0, 0.058, 0.36, 0.003, 1));
    // Visible chrome gas piston cylinder, multi-position gas regulator knob, slotted birdcage flash hider, rear windage sight wings & buttstock buffer collar
    gunBody.add(cyl(0.014, 0.014, 0.28, mats.chrome, 12, Math.PI / 2, 0, -0.028, -0.58));
    gunBody.add(cyl(0.02, 0.02, 0.036, mats.gripCheckered, 14, Math.PI / 2, 0, -0.028, -0.74));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      gunBody.add(
        rbox(0.006, 0.006, 0.044, mats.darkBore, Math.cos(a) * 0.026, 0.03 + Math.sin(a) * 0.026, -0.975, 0.001, 1)
      );
    }
    gunBody.add(rbox(0.01, 0.042, 0.032, mats.steelDark, -0.032, 0.128, 0.068, 0.002, 1));
    gunBody.add(rbox(0.01, 0.042, 0.032, mats.steelDark, 0.032, 0.128, 0.068, 0.002, 1));
    gunBody.add(cyl(0.014, 0.014, 0.022, mats.turretDial, 14, Math.PI / 2, 0.042, 0.122, 0.068));
    gunBody.add(cyl(0.028, 0.032, 0.046, mats.steelWorn, 14, Math.PI / 2, 0, 0.012, 0.118));
    // Bipod leg notch detent rings
    [-0.58, -0.64, -0.7].forEach((bz) => {
      gunBody.add(torus(0.0125, 0.0018, mats.darkBore, -0.044, -0.056, bz, 0, 0));
      gunBody.add(torus(0.0125, 0.0018, mats.darkBore, 0.044, -0.056, bz, 0, 0));
    });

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
      new THREE.Vector3(0, -0.062, -0.52),
      0.053,
      0.076,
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
    // Shouldered tight into cheek-weld/shoulder pocket so rear chassis tucks cleanly off-screen
    restPos = new THREE.Vector3(0.23, -0.154, -0.41);
    restRot = new THREE.Euler(0.014, 0.058, 0);

    gunBody.add(rbox(0.092, 0.128, 0.88, chassisMat, 0, -0.015, -0.12, 0.02, 3));
    addDecalPlate(gunBody, 0.132, 0.03, isAwp ? mats.decalAwp : mats.decalSniper, -0.0468, 0.018, -0.12, 'left');
    gunBody.add(rbox(0.068, 0.044, 0.24, mats.rubber, 0, 0.062, 0.22, 0.012, 2));
    gunBody.add(cyl(0.014, 0.014, 0.022, mats.gripCheckered, 12, Math.PI / 2, 0.052, 0.02, 0.18));
    gunBody.add(cyl(0.014, 0.014, 0.022, mats.gripCheckered, 12, Math.PI / 2, 0.052, 0.02, 0.28));
    addHexScrew(gunBody, -0.047, -0.025, 0.1, mats, 'x', 0.0052);
    addHexScrew(gunBody, -0.047, -0.025, -0.34, mats, 'x', 0.0052);
    addHexScrew(gunBody, -0.047, 0.028, -0.22, mats, 'x', 0.0046);
    addSlingSwivel(gunBody, -0.046, -0.035, 0.36, mats);
    // Distinct AWP rear folding monopod leg, heavy stainless recoil collar, thumbhole side-panel screws, spacer stack & QD sling sockets
    if (isAwp) {
      gunBody.add(rbox(0.034, 0.105, 0.042, mats.steelDark, 0, -0.105, 0.27, 0.006, 2));
      gunBody.add(cyl(0.011, 0.011, 0.068, mats.gripCheckered, 12, 0, 0, -0.155, 0.27));
      gunBody.add(rbox(0.072, 0.145, 0.026, mats.rubber, 0, -0.01, 0.33, 0.008, 2));
      gunBody.add(rbox(0.074, 0.142, 0.01, mats.steelDark, 0, -0.01, 0.312, 0.002, 1));
      gunBody.add(torus(0.029, 0.0055, mats.chrome, 0, 0.022, -0.56, 0, 0));
      // 6 thumbhole chassis side-panel screw bosses + olive cheekpiece spacer stack
      [0.06, -0.02, -0.14].forEach((sz) => {
        addHexScrew(gunBody, -0.047, -0.052, sz, mats, 'x', 0.0046);
        addHexScrew(gunBody, 0.047, -0.052, sz, mats, 'x', 0.0046);
      });
      gunBody.add(rbox(0.064, 0.014, 0.23, mats.olivePolymer, 0, 0.038, 0.22, 0.003, 1));
      // Dual-baffle brake vent cutouts
      gunBody.add(rbox(0.074, 0.014, 0.018, mats.darkBore, 0, 0.022, -1.084, 0.002, 1));
    }
    // Flush-cup QD sling sockets on chassis side
    gunBody.add(cyl(0.0078, 0.0078, 0.01, mats.chrome, 12, Math.PI / 2, -0.047, -0.035, -0.26));
    gunBody.add(cyl(0.0078, 0.0078, 0.01, mats.chrome, 12, Math.PI / 2, 0.047, -0.035, -0.26));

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
    // Knurled objective sunshade extension ring, honeycomb flash-kill rim, twin 4-screw scope ring clamps & zero-stop steel collar
    scopeGroup.add(torus(0.0615, 0.0045, mats.gripCheckered, 0, 0.155, -0.398, 0, 0));
    scopeGroup.add(torus(0.056, 0.0022, mats.steelDark, 0, 0.155, -0.402, 0, 0));
    scopeGroup.add(torus(0.0228, 0.0032, mats.chrome, 0, 0.204, -0.12, Math.PI / 2, 0));
    [-0.24, -0.08].forEach((rz) => {
      [-0.032, 0.032].forEach((sx) => {
        addHexScrew(scopeGroup, sx, 0.198, rz - 0.009, mats, 'y', 0.0032);
        addHexScrew(scopeGroup, sx, 0.198, rz + 0.009, mats, 'y', 0.0032);
      });
    });
    // Machined front-objective glare honeycomb grid ribs
    for (let g = -2; g <= 2; g++) {
      scopeGroup.add(rbox(0.098, 0.002, 0.004, mats.darkBore, 0, 0.155 + g * 0.018, -0.399, 0.0005, 1));
      scopeGroup.add(rbox(0.002, 0.098, 0.004, mats.darkBore, g * 0.018, 0.155, -0.399, 0.0005, 1));
    }
    gunBody.add(scopeGroup);

    // Fluted chrome bolt body + PIVOTING bolt handle (lifts up 62° → pulls back → pushes forward → locks down!)
    const bolt = new THREE.Group();
    const bPivot = new THREE.Group();
    bPivot.position.set(0.028, 0.024, -0.06);
    bPivot.add(cyl(0.019, 0.019, 0.11, mats.chrome, 16, Math.PI / 2, 0, 0, 0));
    // Machined spiral bolt body flutes
    for (let i = 0; i < 4; i++) {
      const fa = (i / 4) * Math.PI * 2;
      bPivot.add(cyl(0.0028, 0.0028, 0.09, mats.darkBore, 6, Math.PI / 2, Math.cos(fa) * 0.0185, Math.sin(fa) * 0.0185, 0));
    }
    // Bolt shroud collar + glowing red cocked-indicator firing pin protruding aft
    bPivot.add(cyl(0.021, 0.021, 0.022, mats.steelDark, 14, Math.PI / 2, 0, 0, 0.056));
    bPivot.add(sphere(0.0056, mats.safetyRed, 0, 0.004, 0.068, 8));
    const boltShaft = cyl(0.0095, 0.0095, 0.082, mats.chrome, 12, 0, 0.044, -0.006, 0.04);
    boltShaft.rotation.z = -1.12;
    bPivot.add(boltShaft);
    bPivot.add(sphere(0.0215, mats.gripCheckered, 0.074, -0.019, 0.04, 16));
    bPivot.add(torus(0.018, 0.0024, mats.steelWorn, 0.074, -0.019, 0.04, 0, Math.PI / 2));
    bolt.add(bPivot);
    boltHandlePivot = bPivot;
    gunBody.add(bolt);
    // Visible chambered brass/copper cartridge gleaming inside open bolt receiver port
    gunBody.add(cyl(0.0072, 0.0078, 0.044, mats.brass, 10, Math.PI / 2, 0.032, 0.024, -0.135));
    const chamberTip = new THREE.Mesh(new THREE.ConeGeometry(0.0068, 0.022, 10), mats.copper);
    chamberTip.rotation.x = -Math.PI / 2;
    chamberTip.position.set(0.032, 0.024, -0.168);
    gunBody.add(chamberTip);
    slideOrBolt = bolt;
    slideKickDist = 0.096;

    const mag = new THREE.Group();
    mag.add(rbox(0.062, 0.165, 0.124, mats.steelDark, 0, -0.12, -0.22, 0.008, 2));
    mag.add(markRound(cyl(0.0075, 0.0085, 0.044, mats.brass, 10, Math.PI / 2, 0, -0.035, -0.206)));
    const snTip = new THREE.Mesh(new THREE.ConeGeometry(0.0075, 0.022, 10), mats.copper);
    snTip.rotation.x = -Math.PI / 2;
    snTip.position.set(0, -0.035, -0.238);
    mag.add(markRound(snTip));
    mag.add(rbox(0.068, 0.02, 0.132, mats.rubber, 0, -0.2, -0.22, 0.004, 2));
    // Machined floorplate release latch & stamped side stiffening ribs on precision box mag
    mag.add(rbox(0.066, 0.012, 0.02, mats.steelWorn, 0, -0.105, -0.22, 0.002, 1));
    mag.add(rbox(0.066, 0.012, 0.02, mats.steelWorn, 0, -0.155, -0.22, 0.002, 1));
    gunBody.add(mag);
    magazine = mag;

    // Symmetric left cheekpiece thumbwheels & heavy barrel nut recoil lug flange
    gunBody.add(cyl(0.014, 0.014, 0.022, mats.gripCheckered, 12, Math.PI / 2, -0.052, 0.02, 0.18));
    gunBody.add(cyl(0.014, 0.014, 0.022, mats.gripCheckered, 12, Math.PI / 2, -0.052, 0.02, 0.28));
    gunBody.add(cyl(0.032, 0.032, 0.024, mats.steelWorn, 18, Math.PI / 2, 0, 0.022, -0.49));
    gunBody.add(rbox(0.026, 0.018, 0.016, mats.chrome, 0, -0.088, -0.154, 0.002, 1));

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
    gunBody,
    slideOrBolt,
    slideAxis,
    slideKickDist,
    boltHandlePivot,
    topCoverPivot,
    beltGroup,
    hammerPivot,
    hkSlapHandle,
    magazine,
    magRounds,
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
