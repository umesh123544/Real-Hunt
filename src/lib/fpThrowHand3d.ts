import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GunMaterialLib } from './fpGun3dMaterials';

export interface ThrowHandRig3D {
  root: THREE.Group;
  handPivot: THREE.Group;
  fragProp: THREE.Group;
  smokeProp: THREE.Group;
  fragPin: THREE.Group;
  smokePin: THREE.Group;
  fragSpoon: THREE.Mesh;
  smokeSpoon: THREE.Mesh;
  fragLedMat: THREE.MeshBasicMaterial;
  fingerPivots: THREE.Group[];
  thumbPivot: THREE.Group;
  dispose: () => void;
}

function addLocalDisposable(
  list: Array<THREE.BufferGeometry | THREE.Material>,
  ...items: Array<THREE.BufferGeometry | THREE.Material>
) {
  list.push(...items);
}

/**
 * Builds a single crisp, realistic first-person tactical right throwing hand
 * matching the exact PBR style of the weapon viewmodel hands (camo ripstop sleeve
 * with sealed cuff, muscular wrist, paracord bracelet, Velcro gauntlet cuff,
 * carbon knuckle guard, and articulated gloved fingers gripping either a real 3D
 * M67 Frag Grenade or M18 Smoke Gas Canister).
 *
 * Intentionally single foreground hand (no awkward secondary back hand).
 */
export function buildThrowHandRig3D(mats: GunMaterialLib): ThrowHandRig3D {
  const disposables: Array<THREE.BufferGeometry | THREE.Material> = [];
  const root = new THREE.Group();
  root.visible = false;

  const handPivot = new THREE.Group();
  root.add(handPivot);

  const gloveMat = mats.oliveGloveLeather;
  const gloveMesh = mats.oliveGloveMesh;

  // --- Tactical materials unique to the M67 & M18 throwables ---
  const m67IronMat = new THREE.MeshPhysicalMaterial({
    color: 0x4b5c34,
    roughness: 0.62,
    metalness: 0.28,
    clearcoat: 0.14,
    clearcoatRoughness: 0.55,
  });
  const m67BandMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.45,
    metalness: 0.12,
  });
  const m18BodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x4e5e70,
    roughness: 0.36,
    metalness: 0.72,
    clearcoat: 0.2,
    clearcoatRoughness: 0.4,
  });
  const m18WhiteMat = new THREE.MeshStandardMaterial({
    color: 0xeef2f7,
    roughness: 0.5,
    metalness: 0.08,
  });
  const m18CyanMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    roughness: 0.34,
    metalness: 0.22,
    emissive: 0x15803d,
    emissiveIntensity: 0.22,
  });
  const fragLedMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  addLocalDisposable(disposables, m67IronMat, m67BandMat, m18BodyMat, m18WhiteMat, m18CyanMat, fragLedMat);

  // =========================================================
  // 1) THICK MUSCULAR RIGHT HAND PALM + CARBON KNUCKLE ARMOR
  // =========================================================
  const palmGeo = new RoundedBoxGeometry(0.118, 0.098, 0.068, 4, 0.022);
  const palm = new THREE.Mesh(palmGeo, gloveMat);
  palm.position.set(0.015, -0.008, 0.01);
  handPivot.add(palm);
  addLocalDisposable(disposables, palmGeo);

  // Inner suede palm grip pad facing grenade
  const padGeo = new RoundedBoxGeometry(0.092, 0.072, 0.016, 2, 0.006);
  const pad = new THREE.Mesh(padGeo, mats.palmGrip);
  pad.position.set(0.006, -0.006, -0.024);
  handPivot.add(pad);
  addLocalDisposable(disposables, padGeo);

  // Back-of-hand breathable mesh panel + molded carbon knuckle armor shell
  const backGeo = new RoundedBoxGeometry(0.096, 0.076, 0.016, 2, 0.007);
  const back = new THREE.Mesh(backGeo, gloveMesh);
  back.position.set(0.02, -0.002, 0.04);
  handPivot.add(back);
  addLocalDisposable(disposables, backGeo);

  const knuckGeo = new RoundedBoxGeometry(0.112, 0.028, 0.028, 3, 0.01);
  const knuck = new THREE.Mesh(knuckGeo, mats.carbonFiber);
  knuck.position.set(0.014, 0.036, 0.036);
  knuck.rotation.z = 0.05;
  handPivot.add(knuck);
  addLocalDisposable(disposables, knuckGeo);

  // Knuckle ridge bumps
  const bumpGeo = new THREE.SphereGeometry(0.013, 10, 8);
  addLocalDisposable(disposables, bumpGeo);
  [-0.036, -0.011, 0.015, 0.039].forEach((bx, i) => {
    const b = new THREE.Mesh(bumpGeo, mats.oliveKnuckle);
    b.scale.set(0.95, 0.78, 0.88);
    b.position.set(0.014 + bx, 0.039 - (i === 3 ? 0.006 : 0), 0.048);
    handPivot.add(b);
  });

  // =========================================================
  // 2) FOUR ARTICULATED WRAPPED GLOVED FINGERS (holding prop)
  // =========================================================
  const fingerPivots: THREE.Group[] = [];
  const fingerSpecs = [
    { x: -0.032, y: 0.042, r: 0.0142, l1: 0.048, l2: 0.036, curl1: 0.88, curl2: 1.05 }, // Index
    { x: -0.005, y: 0.046, r: 0.0148, l1: 0.054, l2: 0.039, curl1: 0.94, curl2: 1.08 }, // Middle
    { x: 0.023, y: 0.043, r: 0.014, l1: 0.05, l2: 0.035, curl1: 0.96, curl2: 1.12 },   // Ring
    { x: 0.049, y: 0.035, r: 0.0124, l1: 0.042, l2: 0.029, curl1: 1.0, curl2: 1.1 },    // Pinky
  ];
  fingerSpecs.forEach((f) => {
    const pivot = new THREE.Group();
    pivot.position.set(f.x, f.y, 0.012);
    pivot.rotation.x = -f.curl1;
    handPivot.add(pivot);

    const g1 = new THREE.CapsuleGeometry(f.r, f.l1 * 0.65, 6, 12);
    const seg1 = new THREE.Mesh(g1, gloveMat);
    seg1.position.set(0, f.l1 * 0.45, -0.006);
    pivot.add(seg1);

    const ring1G = new THREE.TorusGeometry(f.r * 0.98, 0.0022, 6, 12);
    const ring1 = new THREE.Mesh(ring1G, mats.stitching);
    ring1.rotation.x = Math.PI / 2;
    ring1.position.set(0, f.l1 * 0.82, -0.006);
    pivot.add(ring1);

    const mid = new THREE.Group();
    mid.position.set(0, f.l1 * 0.9, -0.006);
    mid.rotation.x = -f.curl2;
    pivot.add(mid);

    const g2 = new THREE.CapsuleGeometry(f.r * 0.9, f.l2 * 0.62, 6, 12);
    const seg2 = new THREE.Mesh(g2, mats.palmGrip);
    seg2.position.set(0, f.l2 * 0.42, 0);
    mid.add(seg2);

    addLocalDisposable(disposables, g1, g2, ring1G);
    fingerPivots.push(pivot);
  });

  // Opposable thumb firmly pressing the grenade spoon on the left/front side
  const thumbPivot = new THREE.Group();
  thumbPivot.position.set(-0.048, -0.016, -0.004);
  thumbPivot.rotation.set(-0.35, -0.58, 0.72);
  handPivot.add(thumbPivot);
  const th1G = new THREE.CapsuleGeometry(0.0162, 0.036, 6, 12);
  const th1 = new THREE.Mesh(th1G, gloveMat);
  th1.position.set(0, 0.028, 0);
  thumbPivot.add(th1);
  const th2G = new THREE.CapsuleGeometry(0.0145, 0.028, 6, 12);
  const th2 = new THREE.Mesh(th2G, mats.palmGrip);
  th2.position.set(0, 0.056, -0.01);
  th2.rotation.x = -0.62;
  thumbPivot.add(th2);
  addLocalDisposable(disposables, th1G, th2G);

  // =========================================================
  // 3) GAUNTLET CUFF, BARE WRIST, PARACORD & SEALED SLEEVE
  // =========================================================
  const cuffGrp = new THREE.Group();
  cuffGrp.position.set(0.02, -0.072, 0.026);
  cuffGrp.rotation.set(0.24, 0, -0.06);
  handPivot.add(cuffGrp);

  const cuffBodyG = new THREE.CylinderGeometry(0.064, 0.071, 0.08, 22);
  const cuffBody = new THREE.Mesh(cuffBodyG, gloveMat);
  cuffGrp.add(cuffBody);

  const strapG = new THREE.CylinderGeometry(0.071, 0.072, 0.028, 22);
  const strap = new THREE.Mesh(strapG, mats.rubber);
  strap.position.set(0, -0.01, 0);
  cuffGrp.add(strap);

  const velcroG = new RoundedBoxGeometry(0.078, 0.024, 0.024, 2, 0.004);
  const velcro = new THREE.Mesh(velcroG, mats.carbonFiber);
  velcro.position.set(0, -0.008, 0.062);
  cuffGrp.add(velcro);

  const buckleG = new RoundedBoxGeometry(0.026, 0.019, 0.028, 2, 0.003);
  const buckle = new THREE.Mesh(buckleG, mats.steelWorn);
  buckle.position.set(0.032, -0.008, 0.063);
  cuffGrp.add(buckle);

  const stCollarG = new THREE.TorusGeometry(0.065, 0.0024, 6, 22);
  const stCollar = new THREE.Mesh(stCollarG, mats.stitching);
  stCollar.rotation.x = Math.PI / 2;
  stCollar.position.set(0, 0.032, 0);
  cuffGrp.add(stCollar);

  // Muscular bare wrist connecting cleanly into sealed ripstop sleeve
  const wristG = new THREE.CylinderGeometry(0.059, 0.065, 0.14, 22);
  const wrist = new THREE.Mesh(wristG, mats.skin);
  wrist.scale.set(1.06, 1, 0.94);
  wrist.position.set(0, -0.095, 0.012);
  cuffGrp.add(wrist);

  // Braided paracord survival bracelet around right wrist
  const paraG = new THREE.TorusGeometry(0.064, 0.0095, 8, 24);
  const para = new THREE.Mesh(paraG, mats.paracord);
  para.rotation.x = Math.PI / 2;
  para.position.set(0, -0.072, 0.008);
  cuffGrp.add(para);

  // Closed inner cloth seal disc so hollow sleeve interior is NEVER visible!
  const sealG = new THREE.CylinderGeometry(0.08, 0.082, 0.036, 22, 1, false);
  const seal = new THREE.Mesh(sealG, mats.sleeve);
  seal.position.set(0, -0.145, 0.02);
  cuffGrp.add(seal);

  const linerG = new THREE.CylinderGeometry(0.066, 0.071, 0.028, 22);
  const liner = new THREE.Mesh(linerG, mats.rubber);
  liner.position.set(0, -0.128, 0.016);
  cuffGrp.add(liner);

  // Double-rolled combat shirt cuff hem + twin coyote stitching
  const hem1G = new THREE.CylinderGeometry(0.082, 0.088, 0.052, 24);
  const hem1 = new THREE.Mesh(hem1G, mats.sleeve);
  hem1.position.set(0, -0.156, 0.022);
  cuffGrp.add(hem1);

  const hem2G = new THREE.CylinderGeometry(0.088, 0.092, 0.026, 24);
  const hem2 = new THREE.Mesh(hem2G, mats.sleeve);
  hem2.position.set(0, -0.175, 0.026);
  cuffGrp.add(hem2);

  const hStG = new THREE.TorusGeometry(0.086, 0.0022, 6, 24);
  const hSt = new THREE.Mesh(hStG, mats.stitching);
  hSt.rotation.x = Math.PI / 2;
  hSt.position.set(0, -0.144, 0.022);
  cuffGrp.add(hSt);

  // Long thick ripstop forearm curving smoothly down-right off-screen
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.165, 0.022),
    new THREE.Vector3(0.065, -0.34, 0.14),
    new THREE.Vector3(0.18, -0.58, 0.34),
  ]);
  const armTubeG = new THREE.TubeGeometry(armCurve, 18, 0.1, 18, false);
  const armTube = new THREE.Mesh(armTubeG, mats.sleeve);
  cuffGrp.add(armTube);

  addLocalDisposable(
    disposables,
    cuffBodyG,
    strapG,
    velcroG,
    buckleG,
    stCollarG,
    wristG,
    paraG,
    sealG,
    linerG,
    hem1G,
    hem2G,
    hStG,
    armTubeG
  );

  // =========================================================
  // 4) REAL 3D M67 FRAG GRENADE NESTLED IN THE GRIP
  // =========================================================
  const fragProp = new THREE.Group();
  fragProp.position.set(-0.004, 0.028, -0.058);
  fragProp.rotation.set(0.16, 0.18, -0.14);
  handPivot.add(fragProp);

  const fBodyG = new THREE.SphereGeometry(0.056, 22, 18);
  const fBody = new THREE.Mesh(fBodyG, m67IronMat);
  fBody.scale.set(0.96, 1.06, 0.96);
  fragProp.add(fBody);

  // Yellow HE identification band around equator
  const fBandG = new THREE.CylinderGeometry(0.0558, 0.0558, 0.011, 24, 1, true);
  const fBand = new THREE.Mesh(fBandG, m67BandMat);
  fBand.position.set(0, 0.014, 0);
  fragProp.add(fBand);

  const fSeamG = new THREE.TorusGeometry(0.0545, 0.0022, 6, 24);
  const fSeam = new THREE.Mesh(fSeamG, mats.steelDark);
  fSeam.rotation.x = Math.PI / 2;
  fSeam.position.set(0, 0, 0);
  fragProp.add(fSeam);

  // M213 steel fuse head & collar
  const fNeckG = new THREE.CylinderGeometry(0.017, 0.022, 0.024, 16);
  const fNeck = new THREE.Mesh(fNeckG, mats.steelDark);
  fNeck.position.set(0, 0.062, 0);
  fragProp.add(fNeck);

  const fHeadG = new RoundedBoxGeometry(0.044, 0.022, 0.028, 2, 0.005);
  const fHead = new THREE.Mesh(fHeadG, mats.steelWorn);
  fHead.position.set(0, 0.08, 0);
  fragProp.add(fHead);

  // Armed fuse LED indicator glint
  const fLedG = new THREE.SphereGeometry(0.006, 8, 8);
  const fLed = new THREE.Mesh(fLedG, fragLedMat);
  fLed.position.set(0, 0.072, 0.018);
  fragProp.add(fLed);

  // Safety lever spoon hugging grenade curve
  const fSpoonG = new RoundedBoxGeometry(0.016, 0.095, 0.006, 2, 0.002);
  const fragSpoon = new THREE.Mesh(fSpoonG, mats.steelWorn);
  fragSpoon.position.set(0.048, 0.036, 0.006);
  fragSpoon.rotation.z = -0.34;
  fragProp.add(fragSpoon);

  // Removable pull-ring cotter pin
  const fragPin = new THREE.Group();
  fragPin.position.set(-0.026, 0.081, 0.004);
  fragProp.add(fragPin);
  const fRingG = new THREE.TorusGeometry(0.018, 0.0028, 8, 18);
  const fRing = new THREE.Mesh(fRingG, mats.chrome);
  fRing.position.set(-0.016, -0.002, 0);
  fragPin.add(fRing);
  const fCotterG = new THREE.CylinderGeometry(0.0022, 0.0022, 0.022, 8);
  const fCotter = new THREE.Mesh(fCotterG, mats.chrome);
  fCotter.rotation.z = Math.PI / 2;
  fragPin.add(fCotter);

  addLocalDisposable(disposables, fBodyG, fBandG, fSeamG, fNeckG, fHeadG, fLedG, fSpoonG, fRingG, fCotterG);

  // =========================================================
  // 5) REAL 3D M18 SMOKE GAS CANISTER NESTLED IN THE GRIP
  // =========================================================
  const smokeProp = new THREE.Group();
  smokeProp.position.set(-0.004, 0.032, -0.056);
  smokeProp.rotation.set(0.1, 0.14, -0.1);
  smokeProp.visible = false;
  handPivot.add(smokeProp);

  const sBodyG = new THREE.CylinderGeometry(0.044, 0.044, 0.145, 24);
  const sBody = new THREE.Mesh(sBodyG, m18BodyMat);
  smokeProp.add(sBody);

  // Stamped top & bottom crimp rims
  const sRimG = new THREE.TorusGeometry(0.0445, 0.0042, 8, 24);
  const sRimTop = new THREE.Mesh(sRimG, mats.steelWorn);
  sRimTop.rotation.x = Math.PI / 2;
  sRimTop.position.set(0, 0.068, 0);
  smokeProp.add(sRimTop);
  const sRimBot = new THREE.Mesh(sRimG, mats.steelDark);
  sRimBot.rotation.x = Math.PI / 2;
  sRimBot.position.set(0, -0.068, 0);
  smokeProp.add(sRimBot);

  // Wide white tactical smoke band & lower cyan stripe
  const sWhiteG = new THREE.CylinderGeometry(0.0448, 0.0448, 0.046, 24, 1, true);
  const sWhite = new THREE.Mesh(sWhiteG, m18WhiteMat);
  sWhite.position.set(0, 0.012, 0);
  smokeProp.add(sWhite);

  const sCyanG = new THREE.CylinderGeometry(0.0448, 0.0448, 0.016, 24, 1, true);
  const sCyan = new THREE.Mesh(sCyanG, m18CyanMat);
  sCyan.position.set(0, -0.038, 0);
  smokeProp.add(sCyan);

  // Metallic emitter cap + twin dark emission nozzle holes
  const sCapG = new THREE.CylinderGeometry(0.03, 0.036, 0.022, 18);
  const sCap = new THREE.Mesh(sCapG, mats.steelWorn);
  sCap.position.set(0, 0.082, 0);
  smokeProp.add(sCap);

  const sHoleG = new THREE.CylinderGeometry(0.006, 0.006, 0.008, 10);
  const sHoleL = new THREE.Mesh(sHoleG, mats.darkBore);
  sHoleL.position.set(-0.015, 0.092, 0);
  smokeProp.add(sHoleL);
  const sHoleR = new THREE.Mesh(sHoleG, mats.darkBore);
  sHoleR.position.set(0.015, 0.092, 0);
  smokeProp.add(sHoleR);

  // Side safety lever spoon
  const sSpoonG = new RoundedBoxGeometry(0.014, 0.092, 0.006, 2, 0.002);
  const smokeSpoon = new THREE.Mesh(sSpoonG, mats.steelWorn);
  smokeSpoon.position.set(0.048, 0.04, 0.006);
  smokeSpoon.rotation.z = -0.14;
  smokeProp.add(smokeSpoon);

  // Pull ring cotter pin
  const smokePin = new THREE.Group();
  smokePin.position.set(-0.032, 0.085, 0.004);
  smokeProp.add(smokePin);
  const sRingG = new THREE.TorusGeometry(0.016, 0.0026, 8, 18);
  const sRing = new THREE.Mesh(sRingG, mats.chrome);
  sRing.position.set(-0.015, -0.002, 0);
  smokePin.add(sRing);
  const sCotterG = new THREE.CylinderGeometry(0.0022, 0.0022, 0.022, 8);
  const sCotter = new THREE.Mesh(sCotterG, mats.chrome);
  sCotter.rotation.z = Math.PI / 2;
  smokePin.add(sCotter);

  addLocalDisposable(
    disposables,
    sBodyG,
    sRimG,
    sWhiteG,
    sCyanG,
    sCapG,
    sHoleG,
    sSpoonG,
    sRingG,
    sCotterG
  );

  return {
    root,
    handPivot,
    fragProp,
    smokeProp,
    fragPin,
    smokePin,
    fragSpoon,
    smokeSpoon,
    fragLedMat,
    fingerPivots,
    thumbPivot,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
