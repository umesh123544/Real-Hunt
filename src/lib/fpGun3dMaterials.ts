import * as THREE from 'three';

export interface GunMaterialLib {
  steel: THREE.MeshPhysicalMaterial;
  steelDark: THREE.MeshPhysicalMaterial;
  steelWorn: THREE.MeshPhysicalMaterial;
  steelHeatBlued: THREE.MeshPhysicalMaterial;
  chrome: THREE.MeshPhysicalMaterial;
  darkBore: THREE.MeshStandardMaterial;
  polymer: THREE.MeshPhysicalMaterial;
  gripCheckered: THREE.MeshStandardMaterial;
  olivePolymer: THREE.MeshStandardMaterial;
  forestPolymer: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  wood: THREE.MeshPhysicalMaterial;
  leather: THREE.MeshPhysicalMaterial;
  leatherPerf: THREE.MeshPhysicalMaterial;
  leatherArmor: THREE.MeshPhysicalMaterial;
  carbonFiber: THREE.MeshPhysicalMaterial;
  palmGrip: THREE.MeshStandardMaterial;
  camoGlove: THREE.MeshPhysicalMaterial;
  oliveGloveLeather: THREE.MeshPhysicalMaterial;
  oliveGloveMesh: THREE.MeshPhysicalMaterial;
  oliveKnuckle: THREE.MeshPhysicalMaterial;
  oliveJacket: THREE.MeshPhysicalMaterial;
  deagleSteel: THREE.MeshPhysicalMaterial;
  paracord: THREE.MeshStandardMaterial;
  stitching: THREE.MeshStandardMaterial;
  sleeve: THREE.MeshPhysicalMaterial;
  patchFlag: THREE.MeshStandardMaterial;
  watchStrap: THREE.MeshStandardMaterial;
  watchFace: THREE.MeshStandardMaterial;
  watchGlass: THREE.MeshPhysicalMaterial;
  turretDial: THREE.MeshStandardMaterial;
  receiverDecal: THREE.MeshStandardMaterial;
  decalPistol: THREE.MeshStandardMaterial;
  decalSmg: THREE.MeshStandardMaterial;
  decalRifle: THREE.MeshStandardMaterial;
  decalShotgun: THREE.MeshStandardMaterial;
  decalLmg: THREE.MeshStandardMaterial;
  decalSniper: THREE.MeshStandardMaterial;
  decalAwp: THREE.MeshStandardMaterial;
  ammoBoxStencil: THREE.MeshStandardMaterial;
  magWindow: THREE.MeshPhysicalMaterial;
  skin: THREE.MeshPhysicalMaterial;
  nail: THREE.MeshPhysicalMaterial;
  brass: THREE.MeshPhysicalMaterial;
  copper: THREE.MeshPhysicalMaterial;
  shellRed: THREE.MeshPhysicalMaterial;
  safetyRed: THREE.MeshBasicMaterial;
  laserRed: THREE.MeshBasicMaterial;
  holoDot: THREE.MeshBasicMaterial;
  bubbleGreen: THREE.MeshBasicMaterial;
  tritium: THREE.MeshBasicMaterial;
  whiteDot: THREE.MeshBasicMaterial;
  opticLens: THREE.MeshPhysicalMaterial;
  holoLens: THREE.MeshPhysicalMaterial;
  fiberAmber: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function makeCanvas(
  sizeW: number,
  sizeH: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = sizeW;
  canvas.height = sizeH;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, sizeW, sizeH);
  return canvas;
}

function makeCanvasTexture(
  sizeW: number,
  sizeH: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
  isData = false,
  anisotropy = 4
): THREE.CanvasTexture {
  const canvas = makeCanvas(sizeW, sizeH, draw);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isData ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp tangent-space RGB normal map directly from a grayscale height canvas
 * using a wrapped Sobel filter so edges, stitches, diamond knurling, and carbon weave
 * catch directional PBR highlights realistically at every grazing angle.
 */
function heightCanvasToNormalTexture(
  srcCanvas: HTMLCanvasElement,
  strength = 2.6,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4
): THREE.DataTexture {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const ctx = srcCanvas.getContext('2d')!;
  const src = ctx.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 4);

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      const nx = -dx * strength;
      const ny = -dy * strength;
      const nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);

      const idx = (y * w + x) * 4;
      out[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function makeWeaponDecal(
  title: string,
  serial: string,
  caliber: string,
  bgHex: string,
  aniso: number,
  trackTex: <T extends THREE.Texture>(t: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T
): THREE.MeshStandardMaterial {
  const tex = trackTex(
    makeCanvasTexture(
      512,
      128,
      (ctx, w, h) => {
        ctx.fillStyle = bgHex;
        ctx.fillRect(0, 0, w, h);
        // Subtle brushed horizontal lines matching receiver finish
        for (let i = 0; i < 190; i++) {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.065)';
          ctx.fillRect(0, Math.random() * h, w, 1);
        }
        // Subtle recessed etched border + top bevel glint
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 2;
        ctx.strokeRect(10, 10, w - 20, h - 20);
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(12, 12);
        ctx.lineTo(w - 12, 12);
        ctx.stroke();
        // Micro corner edge-wear chipping
        for (let i = 0; i < 18; i++) {
          const ex = i % 2 === 0 ? 8 + Math.random() * 24 : w - 32 + Math.random() * 24;
          const ey = i < 9 ? 8 + Math.random() * 12 : h - 20 + Math.random() * 12;
          ctx.fillStyle = 'rgba(226,232,240,0.22)';
          ctx.fillRect(ex, ey, 3 + Math.random() * 6, 1.5);
        }
        // 4 machined corner hex/Torx screw indents
        [[18, 18], [w - 18, 18], [18, h - 18], [w - 18, h - 18]].forEach(([sx, sy]) => {
          ctx.fillStyle = 'rgba(15,23,42,0.85)';
          ctx.beginPath();
          ctx.arc(sx, sy, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(203,213,225,0.5)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = 'rgba(226,232,240,0.45)';
          ctx.fillRect(sx - 2.4, sy - 0.8, 4.8, 1.6);
        });
        // Crisp laser-etched typography
        ctx.fillStyle = 'rgba(238,242,250,0.92)';
        ctx.font = 'bold 34px monospace';
        ctx.fillText(title, 30, 52);
        ctx.fillStyle = 'rgba(186,198,214,0.82)';
        ctx.font = 'bold 21px monospace';
        ctx.fillText(caliber, 30, 80);
        ctx.fillStyle = 'rgba(148,163,184,0.75)';
        ctx.font = '16px monospace';
        ctx.fillText(serial, 30, 102);
        // Micro mil-spec UID barcode strip along lower-middle edge
        let bx = 212;
        for (let i = 0; i < 24; i++) {
          const bw = i % 3 === 0 ? 3.5 : i % 2 === 0 ? 2 : 1;
          if (i % 4 !== 1) {
            ctx.fillStyle = 'rgba(226,232,240,0.55)';
            ctx.fillRect(bx, 88, bw, 18);
          }
          bx += bw + 1.8;
        }
        // Proof mark & crisp SAFE / SEMI / AUTO selector dots
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(w - 60, 44, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 20px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('F', w - 60, 51);
        // Selector pip dots
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(w - 86, 76, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(w - 60, 76, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(w - 34, 76, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.font = 'bold 12px monospace';
        ctx.fillText('A   1   S', w - 60, 96);
        ctx.textAlign = 'start';
      },
      1,
      1,
      false,
      aniso
    )
  );
  return trackMat(
    new THREE.MeshStandardMaterial({
      map: tex,
      metalness: 0.72,
      roughness: 0.34,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
}

export function createGunMaterials(maxAnisotropy = 4): GunMaterialLib {
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // === 512px BRUSHED, OIL-MOTTLED & MICRO-SCRATCHED GUNMETAL STEEL + NORMAL MAP ===
  const steelMap = trackTex(
    makeCanvasTexture(
      512,
      512,
      (ctx, s) => {
        ctx.fillStyle = '#535c6b';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 3200; i++) {
          const y = Math.random() * s;
          const x = Math.random() * s;
          const w = 24 + Math.random() * 155;
          const light = Math.random() > 0.38 ? 168 : 28;
          ctx.fillStyle = `rgba(${light},${light + 8},${light + 18},${0.1 + Math.random() * 0.16})`;
          ctx.fillRect(x, y, w, 1 + (i % 4 === 0 ? 0.85 : 0));
        }
        // Subtle gun-oil mottling & bluing sheen
        for (let i = 0; i < 65; i++) {
          const gx = Math.random() * s;
          const gy = Math.random() * s;
          const gr = 18 + Math.random() * 72;
          const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
          g.addColorStop(
            0,
            i % 3 === 0
              ? 'rgba(110,122,146,0.17)'
              : i % 3 === 1
              ? 'rgba(38,54,82,0.16)'
              : 'rgba(14,18,24,0.22)'
          );
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
        }
        // Fine CNC directional milling arcs & gun-oil crevice patina
        ctx.strokeStyle = 'rgba(205,218,236,0.075)';
        ctx.lineWidth = 0.8;
        for (let i = 0; i < 36; i++) {
          const cx = Math.random() * s;
          const cy = Math.random() * s;
          const cr = 26 + Math.random() * 68;
          ctx.beginPath();
          ctx.arc(cx, cy, cr, Math.random() * Math.PI, Math.random() * Math.PI + 0.9);
          ctx.stroke();
        }
        // Fine bright bare-steel handling micro-scratches & edge burnish
        ctx.strokeStyle = 'rgba(232,240,252,0.32)';
        ctx.lineWidth = 0.82;
        for (let i = 0; i < 120; i++) {
          const sx = Math.random() * s;
          const sy = Math.random() * s;
          const a = (Math.random() - 0.5) * 0.55;
          const l = 10 + Math.random() * 54;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + Math.cos(a) * l, sy + Math.sin(a) * l);
          ctx.stroke();
        }
        // Subtle parkerized phosphate micro-pitting for realistic matte machined steel contrast
        for (let i = 0; i < 4200; i++) {
          const px = Math.random() * s;
          const py = Math.random() * s;
          ctx.fillStyle = i % 3 === 0 ? 'rgba(218,228,242,0.08)' : 'rgba(12,16,22,0.14)';
          ctx.fillRect(px, py, 1.5, 1.5);
        }
      },
      1,
      1,
      false,
      aniso
    )
  );

  const steelHeightCanvas = makeCanvas(512, 512, (ctx, s) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 3600; i++) {
      const v = Math.floor(68 + Math.random() * 120);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(Math.random() * s, Math.random() * s, 6 + Math.random() * 38, 1);
    }
    // Fine parkerized micro-grain
    for (let i = 0; i < 3000; i++) {
      const v = Math.random() > 0.5 ? 168 : 92;
      ctx.fillStyle = `rgba(${v},${v},${v},0.28)`;
      ctx.fillRect(Math.random() * s, Math.random() * s, 1.5, 1.5);
    }
    ctx.strokeStyle = 'rgba(246,246,246,0.52)';
    ctx.lineWidth = 0.9;
    for (let i = 0; i < 86; i++) {
      const sx = Math.random() * s;
      const sy = Math.random() * s;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 16 + Math.random() * 42, sy + (Math.random() - 0.5) * 10);
      ctx.stroke();
    }
  });
  const steelNormal = trackTex(heightCanvasToNormalTexture(steelHeightCanvas, 2.25, 1, 1, aniso));

  const steelRough = trackTex(
    makeCanvasTexture(
      512,
      512,
      (ctx, s) => {
        ctx.fillStyle = '#5c5c5c';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 1100; i++) {
          const v = Math.floor(38 + Math.random() * 110);
          ctx.fillStyle = `rgba(${v},${v},${v},0.34)`;
          ctx.fillRect(Math.random() * s, Math.random() * s, 10 + Math.random() * 44, 2 + Math.random() * 8);
        }
        // Bright burnished scratch valleys = smoother (darker roughness)
        ctx.strokeStyle = 'rgba(30,30,30,0.55)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 65; i++) {
          const sx = Math.random() * s;
          const sy = Math.random() * s;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + 18 + Math.random() * 38, sy + (Math.random() - 0.5) * 10);
          ctx.stroke();
        }
      },
      1,
      1,
      true,
      aniso
    )
  );

  // Heat-blued/bronze muzzle temper gradient
  const heatMap = trackTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, s) => {
        const g = ctx.createLinearGradient(0, 0, 0, s);
        g.addColorStop(0, '#4c576e');
        g.addColorStop(0.28, '#2d3b5c');
        g.addColorStop(0.55, '#594238');
        g.addColorStop(0.78, '#7a5233');
        g.addColorStop(1, '#313640');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 600; i++) {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(255,220,180,0.06)' : 'rgba(10,16,32,0.1)';
          ctx.fillRect(Math.random() * s, Math.random() * s, 24, 1);
        }
      },
      1,
      1,
      false,
      aniso
    )
  );

  // === DIAMOND CHECKERED GRIP (512px + Crisp Sobel Normal Map!) ===
  const checkHeightCanvas = makeCanvas(256, 256, (ctx, s) => {
    ctx.fillStyle = '#181818';
    ctx.fillRect(0, 0, s, s);
    const step = 16;
    for (let y = 0; y < s; y += step) {
      for (let x = 0; x < s; x += step) {
        const g = ctx.createRadialGradient(x + step / 2, y + step / 2, 1, x + step / 2, y + step / 2, step * 0.56);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.5, '#969696');
        g.addColorStop(1, '#080808');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x + step / 2, y + 0.5);
        ctx.lineTo(x + step - 0.5, y + step / 2);
        ctx.lineTo(x + step / 2, y + step - 0.5);
        ctx.lineTo(x + 0.5, y + step / 2);
        ctx.closePath();
        ctx.fill();
      }
    }
  });
  const checkNormal = trackTex(heightCanvasToNormalTexture(checkHeightCanvas, 4.2, 2, 2, aniso));

  // === FINE STIPPLED POLYMER GRIP / CHASSIS NORMAL MAP ===
  const stippleHeightCanvas = makeCanvas(256, 256, (ctx, s) => {
    ctx.fillStyle = '#606060';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 5200; i++) {
      const px = Math.random() * s;
      const py = Math.random() * s;
      const pr = 1.2 + Math.random() * 2.2;
      const v = Math.floor(155 + Math.random() * 95);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = '#262626';
      ctx.beginPath();
      ctx.arc(Math.random() * s, Math.random() * s, 1.1 + Math.random() * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const stippleNormal = trackTex(heightCanvasToNormalTexture(stippleHeightCanvas, 2.35, 3, 3, aniso));

  // === 512px VARNISHED LAMINATED WALNUT WOOD + NORMAL ===
  const woodMap = trackTex(
    makeCanvasTexture(
      512,
      512,
      (ctx, s) => {
        const grad = ctx.createLinearGradient(0, 0, s, s * 0.4);
        grad.addColorStop(0, '#c8682c');
        grad.addColorStop(0.28, '#933e16');
        grad.addColorStop(0.58, '#b85a24');
        grad.addColorStop(0.84, '#702c0e');
        grad.addColorStop(1, '#491c09');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 220; i++) {
          const y = (i / 220) * s;
          ctx.strokeStyle =
            i % 4 === 0
              ? 'rgba(26,7,2,0.58)'
              : i % 3 === 0
              ? 'rgba(235,142,68,0.34)'
              : 'rgba(60,18,5,0.36)';
          ctx.lineWidth = 1.0 + Math.random() * 2.8;
          ctx.beginPath();
          ctx.moveTo(0, y);
          const phase = i * 0.54;
          const amp = 4 + (i % 7) * 1.6;
          for (let x = 0; x <= s; x += 12) {
            ctx.lineTo(x, y + Math.sin(x * 0.025 + phase) * amp + Math.cos(x * 0.064 - phase) * 2.6);
          }
          ctx.stroke();
        }
        // Deep laminated walnut ply banding & warm amber figure
        for (let i = 0; i < 16; i++) {
          const py = (i / 16) * s;
          ctx.fillStyle = i % 2 === 0 ? 'rgba(24,6,2,0.16)' : 'rgba(240,148,72,0.11)';
          ctx.fillRect(0, py, s, s / 32);
        }
        for (let i = 0; i < 2200; i++) {
          ctx.fillStyle = 'rgba(18,5,2,0.34)';
          ctx.fillRect(Math.random() * s, Math.random() * s, 6 + Math.random() * 16, 1);
        }
      },
      1,
      1,
      false,
      aniso
    )
  );
  const woodHeightCanvas = makeCanvas(256, 256, (ctx, s) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 120; i++) {
      const y = (i / 120) * s;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(30,30,30,0.55)' : 'rgba(225,225,225,0.34)';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= s; x += 12) {
        ctx.lineTo(x, y + Math.sin(x * 0.03 + i * 0.6) * 4);
      }
      ctx.stroke();
    }
  });
  const woodNormal = trackTex(heightCanvasToNormalTexture(woodHeightCanvas, 2.2, 1, 1, aniso));

  // === 512px FULL-GRAIN TACTICAL CHARCOAL GOATSKIN LEATHER (crisp creases + visible hand-sewn stitching) ===
  const leatherMap = trackTex(
    makeCanvasTexture(
      512,
      512,
      (ctx, s) => {
        const bg = ctx.createLinearGradient(0, 0, s, s);
        bg.addColorStop(0, '#2a303b');
        bg.addColorStop(0.5, '#20252e');
        bg.addColorStop(1, '#181c24');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, s, s);
        // Natural fine pebble goatskin grain with subtle sheen highlights
        for (let i = 0; i < 8200; i++) {
          const px = Math.random() * s;
          const py = Math.random() * s;
          const pr = 0.8 + Math.random() * 1.65;
          const v = Math.floor(20 + Math.random() * 42);
          ctx.fillStyle = `rgb(${v},${v + 3},${v + 9})`;
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.fill();
        }
        // Soft anatomical knuckle & palm flex creases with subtle AO valleys + ridge highlights
        for (let i = 0; i < 42; i++) {
          const y = Math.random() * s;
          const cx = s * (0.2 + Math.random() * 0.6);
          const cy = y + (Math.random() - 0.5) * 34;
          const ey = y + (Math.random() - 0.5) * 20;
          ctx.strokeStyle = 'rgba(4,6,10,0.82)';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.quadraticCurveTo(cx, cy, s, ey);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(104,116,134,0.34)';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(0, y + 2.4);
          ctx.quadraticCurveTo(cx, cy + 2.4, s, ey + 2.4);
          ctx.stroke();
        }
        // Subtle worn leather ridge patina & tactical dust toning along creases
        for (let i = 0; i < 40; i++) {
          const gx = Math.random() * s;
          const gy = Math.random() * s;
          const gr = 14 + Math.random() * 44;
          const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
          g.addColorStop(
            0,
            i % 4 === 0 ? 'rgba(132,126,112,0.12)' : 'rgba(124,134,150,0.16)'
          );
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
        }
        // Distinct subdued coyote-tan double-needle saddle stitching + needle puncture dots
        [s * 0.14, s * 0.5, s * 0.86].forEach((pos) => {
          ctx.strokeStyle = 'rgba(6,8,10,0.7)';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(pos, 0);
          ctx.lineTo(pos, s);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(176,158,124,0.68)';
          ctx.lineWidth = 2.0;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(pos, 0);
          ctx.lineTo(pos, s);
          ctx.stroke();
          ctx.setLineDash([]);
        });
      },
      1,
      1,
      false,
      aniso
    )
  );

  const leatherHeightCanvas = makeCanvas(512, 512, (ctx, s) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 5200; i++) {
      const px = Math.random() * s;
      const py = Math.random() * s;
      const v = Math.floor(88 + Math.random() * 82);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.beginPath();
      ctx.arc(px, py, 1.2 + Math.random() * 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(38,38,38,0.62)';
    ctx.lineWidth = 3.0;
    for (let i = 0; i < 34; i++) {
      const y = Math.random() * s;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.quadraticCurveTo(s * 0.5, y + (Math.random() - 0.5) * 32, s, y + (Math.random() - 0.5) * 16);
      ctx.stroke();
    }
    // Raised saddle-stitch beads in heightmap
    ctx.strokeStyle = 'rgba(235,235,235,0.75)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([8, 6]);
    [s * 0.14, s * 0.5, s * 0.86].forEach((pos) => {
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, s);
      ctx.stroke();
    });
    ctx.setLineDash([]);
  });
  const leatherNormal = trackTex(heightCanvasToNormalTexture(leatherHeightCanvas, 1.55, 1, 1, aniso));

  const leatherRough = trackTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, s) => {
        ctx.fillStyle = '#9c9c9c';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 500; i++) {
          const v = Math.floor(126 + Math.random() * 54);
          ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
          ctx.beginPath();
          ctx.arc(Math.random() * s, Math.random() * s, 6 + Math.random() * 14, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      1,
      1,
      true,
      aniso
    )
  );

  // === PERFORATED VENTILATED CHARCOAL LEATHER + NORMAL ===
  const leatherPerfCanvas = makeCanvas(256, 256, (ctx, s) => {
    ctx.fillStyle = '#262b35';
    ctx.fillRect(0, 0, s, s);
    const step = 16;
    for (let y = 8; y < s; y += step) {
      for (let x = 8; x < s; x += step) {
        const ox = ((y / step) % 2) * (step / 2);
        ctx.fillStyle = '#07080c';
        ctx.beginPath();
        ctx.arc((x + ox) % s, y, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(130,142,162,0.22)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }
  });
  const leatherPerfMap = trackTex(
    makeCanvasTexture(
      256,
      256,
      (ctx) => {
        ctx.drawImage(leatherPerfCanvas, 0, 0);
      },
      2,
      2,
      false,
      aniso
    )
  );
  const leatherPerfNormal = trackTex(heightCanvasToNormalTexture(leatherPerfCanvas, 1.85, 2, 2, aniso));

  // === HIGH-DEF 2x2 TWILL CARBON ARMOR WEAVE (crisp tactile sheen on knuckle shells!) ===
  const carbonMap = trackTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, s) => {
        ctx.fillStyle = '#181c24';
        ctx.fillRect(0, 0, s, s);
        const cell = 16;
        for (let y = 0; y < s; y += cell) {
          for (let x = 0; x < s; x += cell) {
            const odd = ((x / cell) + (y / cell)) % 2 === 0;
            const g = ctx.createLinearGradient(x, y, x + cell, y + cell);
            if (odd) {
              g.addColorStop(0, '#101319');
              g.addColorStop(0.5, '#3b4352');
              g.addColorStop(1, '#141820');
            } else {
              g.addColorStop(0, '#2e3542');
              g.addColorStop(0.5, '#11141a');
              g.addColorStop(1, '#343c4a');
            }
            ctx.fillStyle = g;
            ctx.fillRect(x, y, cell, cell);
          }
        }
      },
      3,
      3,
      false,
      aniso
    )
  );
  const carbonHeightCanvas = makeCanvas(256, 256, (ctx, s) => {
    ctx.fillStyle = '#606060';
    ctx.fillRect(0, 0, s, s);
    const cell = 16;
    for (let y = 0; y < s; y += cell) {
      for (let x = 0; x < s; x += cell) {
        const odd = ((x / cell) + (y / cell)) % 2 === 0;
        const g = ctx.createLinearGradient(
          x,
          y,
          odd ? x + cell : x,
          odd ? y : y + cell
        );
        g.addColorStop(0, '#626262');
        g.addColorStop(0.5, '#b4b4b4');
        g.addColorStop(1, '#585858');
        ctx.fillStyle = g;
        ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
      }
    }
  });
  const carbonNormal = trackTex(heightCanvasToNormalTexture(carbonHeightCanvas, 1.3, 3, 3, aniso));

  // === DISTINCT MATTE CHARCOAL-GRAPHITE DIAMOND RUBBER GRIP (clearly separates from smooth black leather!) ===
  const palmHeightCanvas = makeCanvas(256, 256, (ctx, s) => {
    ctx.fillStyle = '#202020';
    ctx.fillRect(0, 0, s, s);
    const step = 18;
    for (let y = 0; y < s + step; y += step) {
      for (let x = 0; x < s + step; x += step) {
        const ox = (Math.floor(y / step) % 2) * (step * 0.5);
        const px = (x + ox) % s;
        const py = y % s;
        const g = ctx.createRadialGradient(px, py, 1.0, px, py, 6.2);
        g.addColorStop(0, '#dcdcdc');
        g.addColorStop(0.65, '#8c8c8c');
        g.addColorStop(1, '#1c1c1c');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(px, py - 5.8);
        ctx.lineTo(px + 5.8, py);
        ctx.lineTo(px, py + 5.8);
        ctx.lineTo(px - 5.8, py);
        ctx.closePath();
        ctx.fill();
      }
    }
  });
  const palmMap = trackTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, s) => {
        ctx.fillStyle = '#262930';
        ctx.fillRect(0, 0, s, s);
        const step = 18;
        for (let y = 0; y < s + step; y += step) {
          for (let x = 0; x < s + step; x += step) {
            const ox = (Math.floor(y / step) % 2) * (step * 0.5);
            const px = (x + ox) % s;
            const py = y % s;
            ctx.fillStyle = '#0f1014';
            ctx.beginPath();
            ctx.moveTo(px, py - 5.4);
            ctx.lineTo(px + 5.4, py);
            ctx.lineTo(px, py + 5.4);
            ctx.lineTo(px - 5.4, py);
            ctx.closePath();
            ctx.fill();
          }
        }
      },
      2,
      2,
      false,
      aniso
    )
  );
  const palmNormal = trackTex(heightCanvasToNormalTexture(palmHeightCanvas, 2.2, 2, 2, aniso));

  // === 512px CAMO CORDURA GLOVE + RIPSTOP NORMAL ===
  const camoMap = trackTex(
    makeCanvasTexture(
      512,
      512,
      (ctx, s) => {
        ctx.fillStyle = '#5c553b';
        ctx.fillRect(0, 0, s, s);
        const colors = ['#3e3a26', '#7b6e4c', '#2e2a1d', '#91825d', '#4d4833'];
        for (let i = 0; i < 380; i++) {
          ctx.fillStyle = colors[i % colors.length];
          ctx.beginPath();
          ctx.ellipse(
            Math.random() * s,
            Math.random() * s,
            10 + Math.random() * 34,
            6 + Math.random() * 18,
            Math.random() * Math.PI,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
        for (let i = 0; i < s; i += 6) {
          const major = i % 24 === 0;
          ctx.fillStyle = major ? 'rgba(0,0,0,0.28)' : i % 12 === 0 ? 'rgba(0,0,0,0.16)' : 'rgba(255,248,220,0.09)';
          ctx.fillRect(0, i, s, major ? 2.4 : 1.6);
          ctx.fillRect(i, 0, major ? 2.4 : 1.6, s);
        }
      },
      1,
      1,
      false,
      aniso
    )
  );
  const camoHeightCanvas = makeCanvas(256, 256, (ctx, s) => {
    ctx.fillStyle = '#707070';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < s; i += 6) {
      const major = i % 24 === 0;
      ctx.fillStyle = major ? '#f0f0f0' : '#a8a8a8';
      ctx.fillRect(0, i, s, major ? 2.2 : 1.2);
      ctx.fillRect(i, 0, major ? 2.2 : 1.2, s);
    }
  });
  const camoNormal = trackTex(heightCanvasToNormalTexture(camoHeightCanvas, 2.1, 2, 2, aniso));

  // === CS:GO-STYLE OLIVE-TAN TACTICAL GLOVE LEATHER (soft matte grain + subtle creases) ===
  const oliveLeatherMap = trackTex(
    makeCanvasTexture(
      512,
      512,
      (ctx, s) => {
        const bg = ctx.createLinearGradient(0, 0, s, s);
        bg.addColorStop(0, '#6c6648');
        bg.addColorStop(0.5, '#59533a');
        bg.addColorStop(1, '#46422e');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, s, s);
        // Natural fine pebble suede leather grain
        for (let i = 0; i < 9200; i++) {
          const v = Math.random();
          ctx.fillStyle =
            v > 0.55
              ? `rgba(146,136,96,${0.08 + Math.random() * 0.14})`
              : `rgba(34,32,22,${0.1 + Math.random() * 0.16})`;
          ctx.beginPath();
          ctx.arc(Math.random() * s, Math.random() * s, 0.9 + Math.random() * 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
        // Subtle natural palm/knuckle fold shadows (soft, NEVER stripes)
        for (let i = 0; i < 26; i++) {
          const y = Math.random() * s;
          ctx.strokeStyle = 'rgba(28,26,18,0.22)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.quadraticCurveTo(s * 0.5, y + (Math.random() - 0.5) * 34, s, y + (Math.random() - 0.5) * 18);
          ctx.stroke();
        }
      },
      1,
      1,
      false,
      aniso
    )
  );
  const oliveLeatherHeight = makeCanvas(256, 256, (ctx, s) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 6500; i++) {
      const v = Math.floor(82 + Math.random() * 94);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(Math.random() * s, Math.random() * s, 1.8, 1.8);
    }
  });
  const oliveLeatherNormal = trackTex(heightCanvasToNormalTexture(oliveLeatherHeight, 2.0, 1, 1, aniso));

  // === CS:GO-STYLE WOVEN OLIVE CORDURA MESH (for the large back-of-hand glove dome!) ===
  const oliveMeshHeight = makeCanvas(256, 256, (ctx, s) => {
    ctx.fillStyle = '#383838';
    ctx.fillRect(0, 0, s, s);
    const step = 10;
    for (let y = 0; y < s; y += step) {
      for (let x = 0; x < s; x += step) {
        const ox = ((y / step) % 2) * (step / 2);
        const g = ctx.createRadialGradient((x + ox) % s, y + step * 0.5, 0.5, (x + ox) % s, y + step * 0.5, step * 0.45);
        g.addColorStop(0, '#f0f0f0');
        g.addColorStop(0.65, '#808080');
        g.addColorStop(1, '#181818');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc((x + ox) % s, y + step * 0.5, step * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
  const oliveMeshMap = trackTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, s) => {
        ctx.fillStyle = '#474330';
        ctx.fillRect(0, 0, s, s);
        const step = 10;
        for (let y = 0; y < s; y += step) {
          for (let x = 0; x < s; x += step) {
            const ox = ((y / step) % 2) * (step / 2);
            const g = ctx.createRadialGradient((x + ox) % s, y + step * 0.5, 0.5, (x + ox) % s, y + step * 0.5, step * 0.44);
            g.addColorStop(0, '#817957');
            g.addColorStop(0.7, '#5c563d');
            g.addColorStop(1, '#2f2c1f');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc((x + ox) % s, y + step * 0.5, step * 0.4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      },
      2,
      2,
      false,
      aniso
    )
  );
  const oliveMeshNormal = trackTex(heightCanvasToNormalTexture(oliveMeshHeight, 3.2, 2, 2, aniso));

  // === CS:GO-STYLE OLIVE FIELD JACKET SLEEVE ===
  const oliveJacketMap = trackTex(
    makeCanvasTexture(
      512,
      512,
      (ctx, s) => {
        ctx.fillStyle = '#5c6042';
        ctx.fillRect(0, 0, s, s);
        // Subtle woven canvas texture
        for (let i = 0; i < s; i += 4) {
          ctx.fillStyle = i % 8 === 0 ? 'rgba(0,0,0,0.09)' : 'rgba(210,208,165,0.07)';
          ctx.fillRect(0, i, s, 1.5);
          ctx.fillRect(i, 0, 1.5, s);
        }
        // Soft natural sleeve drapery fold shadows
        for (let i = 0; i < 14; i++) {
          const y = (i / 14) * s;
          const g = ctx.createLinearGradient(0, y, 0, y + 36);
          g.addColorStop(0, 'rgba(0,0,0,0)');
          g.addColorStop(0.5, i % 2 === 0 ? 'rgba(22,24,14,0.28)' : 'rgba(182,184,132,0.14)');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, y, s, 36);
        }
      },
      1,
      2,
      false,
      aniso
    )
  );

  // === BRAIDED OLIVE PARACORD ===
  const paracordCanvas = makeCanvas(128, 128, (ctx, s) => {
    ctx.fillStyle = '#333a28';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#556043';
    ctx.lineWidth = 6;
    for (let i = -s; i < s * 2; i += 14) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + s, s);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + 7, s);
      ctx.lineTo(i + s + 7, 0);
      ctx.stroke();
    }
  });
  const paracordMap = trackTex(
    makeCanvasTexture(
      128,
      128,
      (ctx) => ctx.drawImage(paracordCanvas, 0, 0),
      2,
      1,
      false,
      aniso
    )
  );
  const paracordNormal = trackTex(heightCanvasToNormalTexture(paracordCanvas, 3.4, 2, 1, aniso));

  // === 1024px HIGH-DETAIL RIPSTOP TWILL TACTICAL SLEEVE + NORMAL ===
  const sleeveMap = trackTex(
    makeCanvasTexture(
      1024,
      1024,
      (ctx, s) => {
        // Rich ranger-green / olive-drab cotton-nylon combat shirt base
        ctx.fillStyle = '#434d3d';
        ctx.fillRect(0, 0, s, s);

        // Subtle organic tonal fabric mottling & sun-faded field wear
        for (let i = 0; i < 120; i++) {
          ctx.fillStyle =
            i % 3 === 0
              ? 'rgba(28,34,24,0.34)'
              : i % 3 === 1
              ? 'rgba(104,114,88,0.28)'
              : 'rgba(66,62,48,0.22)';
          ctx.beginPath();
          ctx.ellipse(
            Math.random() * s,
            Math.random() * s,
            34 + Math.random() * 90,
            18 + Math.random() * 48,
            Math.random() * Math.PI,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }

        // Fine diagonal cotton-twill weave threads
        ctx.strokeStyle = 'rgba(255,250,235,0.065)';
        ctx.lineWidth = 1;
        for (let i = -s; i < s * 2; i += 4) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i + s, s);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(12,16,10,0.09)';
        for (let i = -s; i < s * 2; i += 4) {
          ctx.beginPath();
          ctx.moveTo(i + 2, 0);
          ctx.lineTo(i + 2 - s, s);
          ctx.stroke();
        }

        // Crisp ripstop grid reinforcement threads (classic combat-jacket square pattern)
        for (let i = 0; i < s; i += 8) {
          const isMajor = i % 32 === 0;
          ctx.fillStyle = isMajor ? 'rgba(12,16,10,0.36)' : 'rgba(16,20,14,0.12)';
          ctx.fillRect(0, i, s, isMajor ? 2 : 1);
          ctx.fillRect(i, 0, isMajor ? 2 : 1, s);
          if (isMajor) {
            ctx.fillStyle = 'rgba(218,224,198,0.12)';
            ctx.fillRect(0, i + 2, s, 1);
            ctx.fillRect(i + 2, 0, 1, s);
          }
        }

        // Deep realistic drapery creases & highlight ridges along sleeve length
        for (let i = 0; i < 18; i++) {
          const y = (i / 18) * s;
          const h = 36 + (i % 3) * 14;
          const g = ctx.createLinearGradient(0, y, 0, y + h);
          g.addColorStop(0, 'rgba(0,0,0,0)');
          g.addColorStop(0.38, i % 2 === 0 ? 'rgba(8,12,8,0.44)' : 'rgba(232,228,200,0.14)');
          g.addColorStop(0.62, i % 2 === 0 ? 'rgba(220,218,192,0.10)' : 'rgba(10,14,9,0.28)');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, y, s, h);
        }

        // Micro fiber speckling for natural matte cloth look
        for (let i = 0; i < 2400; i++) {
          const x = Math.random() * s;
          const y = Math.random() * s;
          ctx.fillStyle = i % 2 === 0 ? 'rgba(255,248,226,0.05)' : 'rgba(0,0,0,0.08)';
          ctx.fillRect(x, y, 2, 2);
        }
      },
      1,
      2,
      false,
      aniso
    )
  );
  const sleeveHeightCanvas = makeCanvas(512, 512, (ctx, s) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    // Diagonal twill normal grain
    ctx.strokeStyle = 'rgba(210,210,210,0.28)';
    ctx.lineWidth = 1.2;
    for (let i = -s; i < s * 2; i += 4) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + s, s);
      ctx.stroke();
    }
    // Raised ripstop reinforcement squares
    for (let i = 0; i < s; i += 8) {
      const isMajor = i % 32 === 0;
      ctx.fillStyle = isMajor ? '#ececec' : '#a8a8a8';
      ctx.fillRect(0, i, s, isMajor ? 2.2 : 1.1);
      ctx.fillRect(i, 0, isMajor ? 2.2 : 1.1, s);
    }
    // Broad sleeve wrinkle waves in heightmap
    for (let i = 0; i < 16; i++) {
      const y = (i / 16) * s;
      const g = ctx.createLinearGradient(0, y, 0, y + 34);
      g.addColorStop(0, 'rgba(128,128,128,0)');
      g.addColorStop(0.5, i % 2 === 0 ? 'rgba(24,24,24,0.46)' : 'rgba(240,240,240,0.34)');
      g.addColorStop(1, 'rgba(128,128,128,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, y, s, 34);
    }
  });
  const sleeveNormal = trackTex(heightCanvasToNormalTexture(sleeveHeightCanvas, 2.8, 1, 2, aniso));

  // Subtle subdued tactical Velcro sleeve morale patch (olive/charcoal chevrons)
  const patchMap = trackTex(
    makeCanvasTexture(
      128,
      80,
      (ctx, w, h) => {
        ctx.fillStyle = '#262922';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#6f7357';
        ctx.lineWidth = 4;
        ctx.strokeRect(4, 4, w - 8, h - 8);
        ctx.strokeStyle = '#a3a884';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        [24, 44].forEach((yy) => {
          ctx.beginPath();
          ctx.moveTo(w * 0.25, yy + 14);
          ctx.lineTo(w * 0.5, yy);
          ctx.lineTo(w * 0.75, yy + 14);
          ctx.stroke();
        });
      },
      1,
      1,
      false,
      aniso
    )
  );

  // === ULTRA-REALISTIC HUMAN SKIN (tendons, pores, warm knuckle flush, fine arm hair, veins) ===
  const skinMap = trackTex(
    makeCanvasTexture(
      512,
      512,
      (ctx, s) => {
        const grad = ctx.createLinearGradient(0, 0, 0, s);
        grad.addColorStop(0, '#c88b69');
        grad.addColorStop(0.5, '#da9f7d');
        grad.addColorStop(1, '#b37657');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, s, s);
        // Subtle cool-blue forearm & dorsal hand veins
        [0.24, 0.48, 0.72].forEach((vx, idx) => {
          ctx.strokeStyle =
            idx === 0
              ? 'rgba(68,98,124,0.26)'
              : idx === 1
              ? 'rgba(82,110,132,0.18)'
              : 'rgba(72,102,126,0.2)';
          ctx.lineWidth = idx === 0 ? 7.5 : idx === 1 ? 4.5 : 3.2;
          ctx.beginPath();
          ctx.moveTo(s * vx, 0);
          ctx.bezierCurveTo(
            s * (vx + (idx % 2 === 0 ? 0.08 : -0.06)),
            s * 0.34,
            s * (vx - (idx % 2 === 0 ? 0.05 : -0.07)),
            s * 0.68,
            s * (vx + 0.03),
            s
          );
          ctx.stroke();
        });
        // Warm blood-flow, fingertip capillary blush & subtle knuckle flush mottling
        for (let i = 0; i < 72; i++) {
          const rx = Math.random() * s;
          const ry = Math.random() * s;
          const rr = 14 + Math.random() * 46;
          const g = ctx.createRadialGradient(rx, ry, 2, rx, ry, rr);
          g.addColorStop(
            0,
            i % 3 === 0
              ? 'rgba(196,76,58,0.26)'
              : i % 3 === 1
              ? 'rgba(255,220,196,0.2)'
              : 'rgba(148,84,60,0.16)'
          );
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(rx - rr, ry - rr, rr * 2, rr * 2);
        }
        // Subtle natural freckles & capillary tonal depth
        for (let i = 0; i < 65; i++) {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(132,76,52,0.22)' : 'rgba(222,126,104,0.18)';
          ctx.beginPath();
          ctx.arc(Math.random() * s, Math.random() * s, 1.2 + Math.random() * 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        // Fine anatomical skin tension creases & micro-joint wrinkles
        for (let i = 0; i < 56; i++) {
          const cy = Math.random() * s;
          ctx.strokeStyle = i % 2 === 0 ? 'rgba(104,48,30,0.28)' : 'rgba(255,228,208,0.18)';
          ctx.lineWidth = 0.8 + Math.random() * 1.0;
          ctx.beginPath();
          ctx.moveTo(Math.random() * s * 0.25, cy);
          ctx.quadraticCurveTo(
            s * 0.5,
            cy + (Math.random() - 0.5) * 14,
            s * (0.72 + Math.random() * 0.28),
            cy + (Math.random() - 0.5) * 8
          );
          ctx.stroke();
        }
        // Fine skin pores & subtle ridge grain
        for (let i = 0; i < 6800; i++) {
          ctx.fillStyle = Math.random() > 0.44 ? 'rgba(108,52,32,0.22)' : 'rgba(254,226,204,0.17)';
          ctx.fillRect(Math.random() * s, Math.random() * s, 1.5, 1.5);
        }
        // Fine natural forearm & dorsal hairs with follicle base dots
        for (let i = 0; i < 420; i++) {
          const hx = Math.random() * s;
          const hy = Math.random() * s;
          ctx.fillStyle = 'rgba(72,38,24,0.22)';
          ctx.fillRect(hx, hy, 1.5, 1.5);
          ctx.strokeStyle = 'rgba(42,22,12,0.28)';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(hx, hy);
          ctx.lineTo(hx + 3 + Math.random() * 6, hy + 6 + Math.random() * 10);
          ctx.stroke();
        }
      },
      1,
      1,
      false,
      aniso
    )
  );
  const skinHeightCanvas = makeCanvas(256, 256, (ctx, s) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    // Subtle ridge creases (fingerprint/knuckle wrinkle depth)
    for (let i = 0; i < 44; i++) {
      const y = (i / 44) * s;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(38,38,38,0.52)' : 'rgba(222,222,222,0.32)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.quadraticCurveTo(s * 0.5, y + Math.sin(i * 1.1) * 5, s, y);
      ctx.stroke();
    }
    for (let i = 0; i < 3800; i++) {
      const v = Math.floor(92 + Math.random() * 72);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(Math.random() * s, Math.random() * s, 1.6, 1.6);
    }
  });
  const skinNormal = trackTex(heightCanvasToNormalTexture(skinHeightCanvas, 1.65, 1, 1, aniso));

  // Realistic fingernail texture with longitudinal ridges, pale pink bed, lunula half-moon & translucent white free edge
  const nailMap = trackTex(
    makeCanvasTexture(
      128,
      128,
      (ctx, s) => {
        const g = ctx.createLinearGradient(0, 0, 0, s);
        g.addColorStop(0, '#f7f1e8');
        g.addColorStop(0.18, '#efe3d6');
        g.addColorStop(0.26, '#e7b5a1');
        g.addColorStop(0.76, '#dba38e');
        g.addColorStop(1, '#f3d8cc');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, s, s);
        // Subtle natural longitudinal keratin nail ridges
        for (let x = 0; x < s; x += 6) {
          ctx.fillStyle = x % 12 === 0 ? 'rgba(255,250,245,0.18)' : 'rgba(180,118,98,0.12)';
          ctx.fillRect(x, 0, 2, s);
        }
        // Soft curved side shadow shading for realistic convex plate depth
        const sideG = ctx.createLinearGradient(0, 0, s, 0);
        sideG.addColorStop(0, 'rgba(130,68,48,0.3)');
        sideG.addColorStop(0.18, 'rgba(0,0,0,0)');
        sideG.addColorStop(0.82, 'rgba(0,0,0,0)');
        sideG.addColorStop(1, 'rgba(130,68,48,0.3)');
        ctx.fillStyle = sideG;
        ctx.fillRect(0, 0, s, s);
        // Pale lunula moon near cuticle
        ctx.fillStyle = 'rgba(255,246,240,0.72)';
        ctx.beginPath();
        ctx.arc(s * 0.5, s * 0.92, s * 0.3, Math.PI, 0);
        ctx.fill();
      },
      1,
      1,
      false,
      aniso
    )
  );

  // === ULTRA-DETAILED 1024px SWISS-MILITARY CHRONOGRAPH DIAL (real 3D stacked hands added in mesh!) ===
  const watchDialTex = trackTex(
    makeCanvasTexture(
      1024,
      1024,
      (ctx, s) => {
        const c = s / 2;
        const r = c * 0.94;
        ctx.fillStyle = '#05080d';
        ctx.fillRect(0, 0, s, s);

        // Deep radial brushed charcoal-obsidian sunburst dial
        const dg = ctx.createRadialGradient(c, c, 32, c, c, r);
        dg.addColorStop(0, '#182130');
        dg.addColorStop(0.5, '#0c111a');
        dg.addColorStop(0.84, '#070a10');
        dg.addColorStop(1, '#030508');
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.arc(c, c, r, 0, Math.PI * 2);
        ctx.fill();

        // Fine concentric guilloché micro-rings across main dial plate
        ctx.strokeStyle = 'rgba(203,213,225,0.035)';
        ctx.lineWidth = 2;
        for (let gr = 44; gr < r * 0.88; gr += 10) {
          ctx.beginPath();
          ctx.arc(c, c, gr, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Angled brushed metallic rehaut outer chapter ring
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 52;
        ctx.beginPath();
        ctx.arc(c, c, r - 24, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(226,232,240,0.28)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(c, c, r - 50, 0, Math.PI * 2);
        ctx.stroke();

        // 60 precision second ticks + 1/5th second sub-ticks on chapter ring
        for (let i = 0; i < 120; i++) {
          const a = (i / 120) * Math.PI * 2 - Math.PI / 2;
          const isFive = i % 10 === 0;
          const isSec = i % 2 === 0;
          const r1 = r - (isFive ? 46 : isSec ? 34 : 20);
          const r2 = r - 6;
          ctx.strokeStyle = isFive ? '#f8fafc' : isSec ? '#cbd5e1' : 'rgba(148,163,184,0.55)';
          ctx.lineWidth = isFive ? 6 : isSec ? 3.5 : 2;
          ctx.beginPath();
          ctx.moveTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1);
          ctx.lineTo(c + Math.cos(a) * r2, c + Math.sin(a) * r2);
          ctx.stroke();
        }

        // Small crisp 5-minute numerals inside chapter ring
        ctx.fillStyle = '#cbd5e1';
        ctx.font = 'bold 28px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = 0; i < 12; i++) {
          if (i === 0) continue;
          const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
          const nr = r - 78;
          ctx.fillText(String(i * 5).padStart(2, '0'), c + Math.cos(a) * nr, c + Math.sin(a) * nr);
        }

        // 3 Recessed Guilloché Chronograph Subdials (9h Small Sec, 6h 12-Hr, 3h 30-Min)
        const drawSubdial = (
          sx: number,
          sy: number,
          sr: number,
          labels: string[],
          handAngle: number,
          accentColor: string
        ) => {
          // Recessed dark basin + bright chamfer bezel rim
          const sg = ctx.createRadialGradient(sx, sy, 4, sx, sy, sr);
          sg.addColorStop(0, '#070a10');
          sg.addColorStop(0.85, '#0b1019');
          sg.addColorStop(1, '#040609');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = 'rgba(203,213,225,0.42)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, Math.PI * 2);
          ctx.stroke();

          // Concentric vinyl grooves inside subdial
          ctx.strokeStyle = 'rgba(148,163,184,0.12)';
          ctx.lineWidth = 1.5;
          for (let gr = 18; gr < sr - 8; gr += 9) {
            ctx.beginPath();
            ctx.arc(sx, sy, gr, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Subdial tick ring
          for (let k = 0; k < 24; k++) {
            const ta = (k / 24) * Math.PI * 2 - Math.PI / 2;
            const maj = k % 6 === 0;
            ctx.strokeStyle = maj ? '#e2e8f0' : 'rgba(148,163,184,0.6)';
            ctx.lineWidth = maj ? 4 : 2;
            ctx.beginPath();
            ctx.moveTo(sx + Math.cos(ta) * (sr - (maj ? 20 : 12)), sy + Math.sin(ta) * (sr - (maj ? 20 : 12)));
            ctx.lineTo(sx + Math.cos(ta) * (sr - 4), sy + Math.sin(ta) * (sr - 4));
            ctx.stroke();
          }

          // Subdial quadrant numerals
          ctx.fillStyle = '#cbd5e1';
          ctx.font = 'bold 21px "Chakra Petch", sans-serif';
          labels.forEach((lbl, idx) => {
            if (!lbl) return;
            const la = (idx / labels.length) * Math.PI * 2 - Math.PI / 2;
            ctx.fillText(lbl, sx + Math.cos(la) * (sr - 34), sy + Math.sin(la) * (sr - 34));
          });

          // Tiny metallic subdial hand with accent tip
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(handAngle);
          ctx.fillStyle = '#e2e8f0';
          ctx.beginPath();
          ctx.moveTo(-5, 16);
          ctx.lineTo(5, 16);
          ctx.lineTo(2, -sr + 16);
          ctx.lineTo(-2, -sr + 16);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = accentColor;
          ctx.fillRect(-2.5, -sr + 14, 5, 22);
          ctx.fillStyle = '#cbd5e1';
          ctx.beginPath();
          ctx.arc(0, 0, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        };

        drawSubdial(c - 178, c, 94, ['60', '15', '30', '45'], -0.65, '#f59e0b');
        drawSubdial(c, c + 176, 94, ['12', '3', '6', '9'], 0.85, '#ef4444');
        drawSubdial(c + 178, c, 94, ['30', '', '15', ''], -2.1, '#ef4444');

        // 12 Applied Polished-Steel & Super-LumiNova Baton Hour Indices
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
          if (i === 0) {
            // Iconic 12 o'clock inverted luminous red/steel dive triangle
            ctx.save();
            ctx.translate(c, c - r + 108);
            ctx.fillStyle = '#e2e8f0';
            ctx.beginPath();
            ctx.moveTo(0, 48);
            ctx.lineTo(-34, -22);
            ctx.lineTo(34, -22);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#4ade80';
            ctx.beginPath();
            ctx.moveTo(0, 34);
            ctx.lineTo(-22, -13);
            ctx.lineTo(22, -13);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#ef4444';
            ctx.beginPath();
            ctx.arc(0, -34, 9, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            continue;
          }
          ctx.save();
          ctx.translate(c + Math.cos(a) * (r - 122), c + Math.sin(a) * (r - 122));
          ctx.rotate(a + Math.PI / 2);
          const isCardinal = i === 3 || i === 6 || i === 9;
          const bw = isCardinal ? 24 : 20;
          const bh = isCardinal ? 42 : 58;
          // Polished metallic surround bevel
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(-bw / 2 - 4, -bh / 2 - 4, bw + 8, bh + 8);
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(-bw / 2 - 1, -bh / 2 - 1, bw + 2, bh + 2);
          // Crisp luminous green inlay bar
          ctx.fillStyle = '#4ade80';
          ctx.fillRect(-bw / 2 + 3, -bh / 2 + 3, bw - 6, bh - 6);
          ctx.restore();
        }

        // Beveled 4:30 Date Window with real current calendar day
        ctx.save();
        ctx.translate(c + 178, c + 178);
        ctx.rotate(-Math.PI / 4);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(-38, -28, 76, 56);
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(-32, -22, 64, 44);
        ctx.fillStyle = '#090c11';
        ctx.font = 'bold 34px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(new Date().getDate()).padStart(2, '0'), 0, 2);
        ctx.restore();

        // Crisp Military Dial Typography
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 38px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('TAC-OPS', c, c - 178);
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 21px "Chakra Petch", sans-serif';
        ctx.fillText('CHRONOGRAPH · AUTO', c, c - 140);
        ctx.fillStyle = '#f59e0b';
        ctx.font = 'bold 20px "Chakra Petch", sans-serif';
        ctx.fillText('300M / 1000FT', c, c - 110);

        // Diagonal subtle glass sheen across sunburst dial
        const sb = ctx.createLinearGradient(0, 0, s, s);
        sb.addColorStop(0, 'rgba(226,232,240,0.14)');
        sb.addColorStop(0.45, 'rgba(255,255,255,0)');
        sb.addColorStop(1, 'rgba(148,163,184,0.12)');
        ctx.fillStyle = sb;
        ctx.beginPath();
        ctx.arc(c, c, r, 0, Math.PI * 2);
        ctx.fill();
      },
      1,
      1,
      false,
      aniso
    )
  );

  // Subtle green Super-LumiNova emissive mask matching the applied indices (real 3D hands sit above!)
  const watchLumeTex = trackTex(
    makeCanvasTexture(
      512,
      512,
      (ctx, s) => {
        const c = s / 2;
        const r = c * 0.94;
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
          if (i === 0) {
            ctx.fillStyle = '#38d36f';
            ctx.beginPath();
            ctx.moveTo(c, c - r + 76);
            ctx.lineTo(c - 12, c - r + 46);
            ctx.lineTo(c + 12, c - r + 46);
            ctx.closePath();
            ctx.fill();
            continue;
          }
          ctx.save();
          ctx.translate(c + Math.cos(a) * (r - 61), c + Math.sin(a) * (r - 61));
          ctx.rotate(a + Math.PI / 2);
          ctx.fillStyle = '#38d36f';
          ctx.fillRect(-4, -13, 8, 26);
          ctx.restore();
        }
      },
      1,
      1,
      false,
      aniso
    )
  );

  // === SNIPER TURRET ELEVATION DIAL (512px crisp numbered clicks!) ===
  const turretTex = trackTex(
    makeCanvasTexture(
      512,
      128,
      (ctx, w, h) => {
        ctx.fillStyle = '#14181e';
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 32; i++) {
          const x = (i / 32) * w;
          const major = i % 4 === 0;
          ctx.fillStyle = major ? '#f8fafc' : '#94a3b8';
          ctx.fillRect(x, h - (major ? 46 : 24), major ? 5 : 2.5, major ? 46 : 24);
          if (major) {
            ctx.font = 'bold 34px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(String(i / 4), x + 8, 48);
          }
        }
      },
      1,
      1,
      false,
      aniso
    )
  );

  // === M249 AMMO BOX STENCIL DECAL ===
  const ammoStencilTex = trackTex(
    makeCanvasTexture(
      512,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = '#504e33';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(20,18,12,0.42)';
        ctx.lineWidth = 10;
        ctx.strokeRect(18, 18, w - 36, h - 36);
        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 58px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('5.56 MM', w / 2, 102);
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 36px monospace';
        ctx.fillText('M249 · NATO 100 RDS', w / 2, 158);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = 'bold 22px monospace';
        ctx.fillText('LOT 409-B · LINKED', w / 2, 198);
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.fillRect(68, 212, w - 136, 10);
      },
      1,
      1,
      false,
      aniso
    )
  );

  // === SAPPHIRE-COATED OCULAR GLASS WITH MULTI-LAYER RUBY/EMERALD REFLECTION ===
  const opticLensTex = trackTex(
    makeCanvasTexture(
      512,
      512,
      (ctx, s) => {
        const c = s / 2;
        const g = ctx.createRadialGradient(c * 0.76, c * 0.7, 10, c, c, c);
        g.addColorStop(0, '#38bdf8');
        g.addColorStop(0.2, '#0c4a6e');
        g.addColorStop(0.52, '#061932');
        g.addColorStop(0.84, '#1e1b4b');
        g.addColorStop(1, '#020617');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, s, s);
        // Subtle green-emerald etched mil-dot crosshair
        ctx.strokeStyle = 'rgba(74,222,128,0.68)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(c - 170, c);
        ctx.lineTo(c + 170, c);
        ctx.moveTo(c, c - 170);
        ctx.lineTo(c, c + 170);
        ctx.stroke();
        // Mil-dot stadia ticks
        for (let i = -4; i <= 4; i++) {
          if (i === 0) continue;
          ctx.beginPath();
          ctx.moveTo(c + i * 34, c - 11);
          ctx.lineTo(c + i * 34, c + 11);
          ctx.moveTo(c - 11, c + i * 34);
          ctx.lineTo(c + 11, c + i * 34);
          ctx.stroke();
        }
        // Red illuminated ballistic chevron dot center
        ctx.fillStyle = 'rgba(248,113,113,0.96)';
        ctx.beginPath();
        ctx.arc(c, c, 9, 0, Math.PI * 2);
        ctx.fill();
        // Crisp curved sapphire glare highlights
        ctx.strokeStyle = 'rgba(224,242,254,0.44)';
        ctx.lineWidth = 18;
        ctx.beginPath();
        ctx.arc(c, c, c * 0.72, -Math.PI * 0.86, -Math.PI * 0.44);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(244,114,182,0.22)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(c, c, c * 0.56, Math.PI * 0.14, Math.PI * 0.42);
        ctx.stroke();
      },
      1,
      1,
      false,
      aniso
    )
  );

  // === NATO OLIVE NYLON WATCH STRAP ===
  const strapCanvas = makeCanvas(128, 128, (ctx, s) => {
    ctx.fillStyle = '#3b4031';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < s; i += 6) {
      ctx.fillStyle = i % 12 === 0 ? 'rgba(0,0,0,0.28)' : 'rgba(255,255,255,0.08)';
      ctx.fillRect(0, i, s, 2.5);
    }
  });
  const strapTex = trackTex(
    makeCanvasTexture(128, 128, (ctx) => ctx.drawImage(strapCanvas, 0, 0), 1, 2, false, aniso)
  );
  const strapNormal = trackTex(heightCanvasToNormalTexture(strapCanvas, 2.4, 1, 2, aniso));

  const decalPistol = makeWeaponDecal('M9A4', 'SN 4082-991X', '9×19mm PARA', '#323843', aniso, trackTex, trackMat);
  const decalSmg = makeWeaponDecal('MP5A5', 'SN HK-77214', '9×19mm HK', '#2a303a', aniso, trackTex, trackMat);
  const decalRifle = makeWeaponDecal('AKM', 'SN 1974-T88', '7.62×39mm', '#2d323a', aniso, trackTex, trackMat);
  const decalShotgun = makeWeaponDecal('M870', 'SN R870-319', '12 GAUGE', '#383e48', aniso, trackTex, trackMat);
  const decalLmg = makeWeaponDecal('M249 SAW', 'SN FN-55692', '5.56 NATO', '#2c3139', aniso, trackTex, trackMat);
  const decalSniper = makeWeaponDecal('M24 SWS', 'SN US-2409X', '7.62 NATO', '#28362c', aniso, trackTex, trackMat);
  const decalAwp = makeWeaponDecal('AWP L115', 'SN AI-338X', '.338 LAPUA', '#183624', aniso, trackTex, trackMat);

  return {
    steel: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: steelMap,
        normalMap: steelNormal,
        normalScale: new THREE.Vector2(1.05, 1.05),
        roughnessMap: steelRough,
        color: 0xdce2ec,
        metalness: 0.92,
        roughness: 0.27,
        clearcoat: 0.36,
        clearcoatRoughness: 0.28,
        anisotropy: 0.78,
        envMapIntensity: 1.9,
      })
    ),
    steelDark: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: steelMap,
        normalMap: steelNormal,
        normalScale: new THREE.Vector2(1.0, 1.0),
        roughnessMap: steelRough,
        color: 0x768092,
        metalness: 0.88,
        roughness: 0.35,
        clearcoat: 0.24,
        clearcoatRoughness: 0.38,
        anisotropy: 0.52,
        envMapIntensity: 1.56,
      })
    ),
    steelWorn: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: steelMap,
        normalMap: steelNormal,
        normalScale: new THREE.Vector2(0.8, 0.8),
        color: 0xc8d2e2,
        metalness: 0.96,
        roughness: 0.19,
        clearcoat: 0.38,
        clearcoatRoughness: 0.25,
        anisotropy: 0.7,
        envMapIntensity: 1.92,
      })
    ),
    steelHeatBlued: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: heatMap,
        normalMap: steelNormal,
        normalScale: new THREE.Vector2(0.7, 0.7),
        metalness: 0.94,
        roughness: 0.22,
        iridescence: 0.52,
        iridescenceIOR: 1.4,
        envMapIntensity: 1.85,
      })
    ),
    chrome: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf1f5f9,
        metalness: 0.98,
        roughness: 0.09,
        anisotropy: 0.45,
        envMapIntensity: 2.0,
      })
    ),
    darkBore: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x040507,
        metalness: 0.08,
        roughness: 0.96,
      })
    ),
    polymer: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x262b36,
        normalMap: stippleNormal,
        normalScale: new THREE.Vector2(0.65, 0.65),
        metalness: 0.08,
        roughness: 0.6,
        clearcoat: 0.12,
        clearcoatRoughness: 0.64,
        envMapIntensity: 1.05,
      })
    ),
    gripCheckered: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b424d,
        normalMap: checkNormal,
        normalScale: new THREE.Vector2(1.55, 1.55),
        metalness: 0.09,
        roughness: 0.76,
        envMapIntensity: 0.94,
      })
    ),
    olivePolymer: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6c6844,
        normalMap: stippleNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        metalness: 0.08,
        roughness: 0.54,
        envMapIntensity: 1.04,
      })
    ),
    forestPolymer: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2b5d3f,
        normalMap: stippleNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        metalness: 0.08,
        roughness: 0.52,
        envMapIntensity: 1.08,
      })
    ),
    rubber: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1a1e26,
        normalMap: stippleNormal,
        normalScale: new THREE.Vector2(0.28, 0.28),
        metalness: 0.02,
        roughness: 0.9,
      })
    ),
    wood: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: woodMap,
        normalMap: woodNormal,
        normalScale: new THREE.Vector2(1.05, 1.05),
        metalness: 0.04,
        roughness: 0.28,
        clearcoat: 0.84,
        clearcoatRoughness: 0.16,
        envMapIntensity: 1.38,
      })
    ),
    leather: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: leatherMap,
        normalMap: leatherNormal,
        normalScale: new THREE.Vector2(1.18, 1.18),
        roughnessMap: leatherRough,
        color: 0xffffff,
        metalness: 0.06,
        roughness: 0.48,
        clearcoat: 0.26,
        clearcoatRoughness: 0.4,
        sheen: 0.28,
        sheenRoughness: 0.58,
        sheenColor: new THREE.Color(0x7c8aa0),
        envMapIntensity: 1.0,
      })
    ),
    leatherPerf: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: leatherPerfMap,
        normalMap: leatherPerfNormal,
        normalScale: new THREE.Vector2(1.08, 1.08),
        color: 0xffffff,
        metalness: 0.05,
        roughness: 0.6,
        clearcoat: 0.12,
        clearcoatRoughness: 0.56,
        sheen: 0.18,
        sheenRoughness: 0.7,
        envMapIntensity: 0.78,
      })
    ),
    leatherArmor: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: carbonMap,
        normalMap: carbonNormal,
        normalScale: new THREE.Vector2(1.05, 1.05),
        metalness: 0.28,
        roughness: 0.3,
        clearcoat: 0.66,
        clearcoatRoughness: 0.22,
        envMapIntensity: 1.25,
      })
    ),
    carbonFiber: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: carbonMap,
        normalMap: carbonNormal,
        normalScale: new THREE.Vector2(1.12, 1.12),
        metalness: 0.28,
        roughness: 0.28,
        clearcoat: 0.7,
        clearcoatRoughness: 0.2,
        envMapIntensity: 1.28,
      })
    ),
    palmGrip: trackMat(
      new THREE.MeshStandardMaterial({
        map: palmMap,
        normalMap: palmNormal,
        normalScale: new THREE.Vector2(1.5, 1.5),
        color: 0x454b56,
        metalness: 0.04,
        roughness: 0.82,
        envMapIntensity: 0.72,
      })
    ),
    camoGlove: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: camoMap,
        normalMap: camoNormal,
        normalScale: new THREE.Vector2(1.08, 1.08),
        metalness: 0.04,
        roughness: 0.68,
        sheen: 0.36,
        sheenRoughness: 0.82,
        sheenColor: new THREE.Color(0xc2b280),
        envMapIntensity: 0.72,
      })
    ),
    oliveGloveLeather: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: oliveLeatherMap,
        normalMap: oliveLeatherNormal,
        normalScale: new THREE.Vector2(0.65, 0.65),
        metalness: 0.04,
        roughness: 0.76,
        sheen: 0.3,
        sheenRoughness: 0.82,
        sheenColor: new THREE.Color(0x9a926a),
        envMapIntensity: 0.75,
      })
    ),
    oliveGloveMesh: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: oliveMeshMap,
        normalMap: oliveMeshNormal,
        normalScale: new THREE.Vector2(1.1, 1.1),
        metalness: 0.05,
        roughness: 0.84,
        sheen: 0.32,
        sheenRoughness: 0.86,
        sheenColor: new THREE.Color(0xa69e74),
        envMapIntensity: 0.72,
      })
    ),
    oliveKnuckle: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x1a1c20,
        normalMap: oliveLeatherNormal,
        normalScale: new THREE.Vector2(0.35, 0.35),
        metalness: 0.12,
        roughness: 0.5,
        clearcoat: 0.18,
        clearcoatRoughness: 0.48,
        envMapIntensity: 0.78,
      })
    ),
    oliveJacket: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: oliveJacketMap,
        normalMap: sleeveNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        metalness: 0.02,
        roughness: 0.9,
        sheen: 0.45,
        sheenRoughness: 0.88,
        sheenColor: new THREE.Color(0x9da074),
        envMapIntensity: 0.68,
      })
    ),
    deagleSteel: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: steelMap,
        normalMap: steelNormal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughnessMap: steelRough,
        color: 0x626770,
        metalness: 0.88,
        roughness: 0.34,
        clearcoat: 0.22,
        clearcoatRoughness: 0.38,
        anisotropy: 0.52,
        envMapIntensity: 1.52,
      })
    ),
    paracord: trackMat(
      new THREE.MeshStandardMaterial({
        map: paracordMap,
        normalMap: paracordNormal,
        normalScale: new THREE.Vector2(1.1, 1.1),
        metalness: 0.0,
        roughness: 0.92,
      })
    ),
    stitching: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x9b8c6e,
        metalness: 0.0,
        roughness: 0.86,
      })
    ),
    sleeve: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: sleeveMap,
        normalMap: sleeveNormal,
        normalScale: new THREE.Vector2(1.45, 1.45),
        metalness: 0.02,
        roughness: 0.9,
        sheen: 0.72,
        sheenRoughness: 0.82,
        sheenColor: new THREE.Color(0x889476),
        side: THREE.DoubleSide,
      })
    ),
    patchFlag: trackMat(
      new THREE.MeshStandardMaterial({
        map: patchMap,
        metalness: 0.02,
        roughness: 0.92,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    ),
    watchStrap: trackMat(
      new THREE.MeshStandardMaterial({
        map: strapTex,
        normalMap: strapNormal,
        normalScale: new THREE.Vector2(1.1, 1.1),
        metalness: 0.04,
        roughness: 0.84,
      })
    ),
    watchFace: trackMat(
      new THREE.MeshStandardMaterial({
        map: watchDialTex,
        emissiveMap: watchLumeTex,
        emissive: new THREE.Color(0x4ade80),
        emissiveIntensity: 0.48,
        roughness: 0.28,
        metalness: 0.22,
      })
    ),
    watchGlass: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xeff6ff,
        transparent: true,
        opacity: 0.16,
        roughness: 0.04,
        metalness: 0.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        reflectivity: 1.0,
        depthWrite: false,
      })
    ),
    turretDial: trackMat(
      new THREE.MeshStandardMaterial({
        map: turretTex,
        metalness: 0.45,
        roughness: 0.36,
      })
    ),
    receiverDecal: decalPistol,
    decalPistol,
    decalSmg,
    decalRifle,
    decalShotgun,
    decalLmg,
    decalSniper,
    decalAwp,
    ammoBoxStencil: trackMat(
      new THREE.MeshStandardMaterial({
        map: ammoStencilTex,
        normalMap: steelNormal,
        normalScale: new THREE.Vector2(0.35, 0.35),
        metalness: 0.14,
        roughness: 0.56,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    ),
    magWindow: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x1e242b,
        transparent: true,
        opacity: 0.32,
        roughness: 0.1,
        metalness: 0.04,
        clearcoat: 1.0,
        depthWrite: false,
      })
    ),
    skin: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: skinMap,
        normalMap: skinNormal,
        normalScale: new THREE.Vector2(0.95, 0.95),
        metalness: 0.0,
        roughness: 0.44,
        clearcoat: 0.22,
        clearcoatRoughness: 0.46,
        sheen: 0.3,
        sheenRoughness: 0.56,
        sheenColor: new THREE.Color(0xf4aa90),
        envMapIntensity: 0.96,
      })
    ),
    nail: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: nailMap,
        metalness: 0.04,
        roughness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      })
    ),
    brass: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf4c556,
        metalness: 0.96,
        roughness: 0.18,
        anisotropy: 0.45,
        envMapIntensity: 1.72,
      })
    ),
    copper: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xd97d46,
        metalness: 0.94,
        roughness: 0.22,
        anisotropy: 0.4,
        envMapIntensity: 1.56,
      })
    ),
    shellRed: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xd41c1c,
        metalness: 0.12,
        roughness: 0.28,
        clearcoat: 0.52,
        clearcoatRoughness: 0.22,
        envMapIntensity: 1.2,
      })
    ),
    safetyRed: trackMat(new THREE.MeshBasicMaterial({ color: 0xef4444 })),
    laserRed: trackMat(new THREE.MeshBasicMaterial({ color: 0xff2b38 })),
    holoDot: trackMat(new THREE.MeshBasicMaterial({ color: 0xff3b30 })),
    bubbleGreen: trackMat(new THREE.MeshBasicMaterial({ color: 0x4ade80 })),
    tritium: trackMat(new THREE.MeshBasicMaterial({ color: 0x34f59a })),
    whiteDot: trackMat(new THREE.MeshBasicMaterial({ color: 0xf8fafc })),
    opticLens: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: opticLensTex,
        metalness: 0.28,
        roughness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        reflectivity: 1.0,
        envMapIntensity: 2.3,
      })
    ),
    holoLens: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.24,
        roughness: 0.04,
        metalness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    ),
    fiberAmber: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfb923c,
        emissive: 0xea580c,
        emissiveIntensity: 1.35,
        roughness: 0.16,
      })
    ),
    dispose: () => {
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
