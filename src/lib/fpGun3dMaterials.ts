import * as THREE from 'three';

export interface GunMaterialLib {
  steel: THREE.MeshStandardMaterial;
  steelDark: THREE.MeshStandardMaterial;
  steelWorn: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  darkBore: THREE.MeshStandardMaterial;
  polymer: THREE.MeshStandardMaterial;
  gripCheckered: THREE.MeshStandardMaterial;
  olivePolymer: THREE.MeshStandardMaterial;
  forestPolymer: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  leather: THREE.MeshStandardMaterial;
  leatherPerf: THREE.MeshStandardMaterial;
  leatherArmor: THREE.MeshStandardMaterial;
  camoGlove: THREE.MeshStandardMaterial;
  stitching: THREE.MeshStandardMaterial;
  sleeve: THREE.MeshStandardMaterial;
  watchStrap: THREE.MeshStandardMaterial;
  watchFace: THREE.MeshBasicMaterial;
  turretDial: THREE.MeshStandardMaterial;
  receiverDecal: THREE.MeshStandardMaterial;
  ammoBoxStencil: THREE.MeshStandardMaterial;
  magWindow: THREE.MeshPhysicalMaterial;
  skin: THREE.MeshStandardMaterial;
  nail: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  copper: THREE.MeshStandardMaterial;
  shellRed: THREE.MeshStandardMaterial;
  safetyRed: THREE.MeshBasicMaterial;
  tritium: THREE.MeshBasicMaterial;
  whiteDot: THREE.MeshBasicMaterial;
  opticLens: THREE.MeshPhysicalMaterial;
  fiberAmber: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function makeCanvasTexture(
  sizeW: number,
  sizeH: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
  isData = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = sizeW;
  canvas.height = sizeH;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, sizeW, sizeH);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isData ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createGunMaterials(): GunMaterialLib {
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const trackTex = (t: THREE.CanvasTexture) => {
    textures.push(t);
    return t;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // === 512px BRUSHED, OIL-MOTTTLED & MICRO-SCRATCHED GUNMETAL STEEL ===
  const steelMap = trackTex(
    makeCanvasTexture(512, 512, (ctx, s) => {
      ctx.fillStyle = '#3c434e';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 2000; i++) {
        const y = Math.random() * s;
        const x = Math.random() * s;
        const w = 24 + Math.random() * 120;
        const light = Math.random() > 0.4 ? 118 : 26;
        ctx.fillStyle = `rgba(${light},${light + 6},${light + 15},${0.08 + Math.random() * 0.14})`;
        ctx.fillRect(x, y, w, 1 + (i % 5 === 0 ? 0.8 : 0));
      }
      // Subtle gun-oil mottling & bluing sheen
      for (let i = 0; i < 45; i++) {
        const gx = Math.random() * s;
        const gy = Math.random() * s;
        const gr = 18 + Math.random() * 68;
        const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
        g.addColorStop(
          0,
          i % 3 === 0
            ? 'rgba(104,116,136,0.16)'
            : i % 3 === 1
            ? 'rgba(42,56,78,0.14)'
            : 'rgba(16,20,26,0.2)'
        );
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
      }
      // Fine bright bare-steel handling micro-scratches
      ctx.strokeStyle = 'rgba(218,228,242,0.18)';
      ctx.lineWidth = 0.75;
      for (let i = 0; i < 55; i++) {
        const sx = Math.random() * s;
        const sy = Math.random() * s;
        const a = (Math.random() - 0.5) * 0.55;
        const l = 10 + Math.random() * 38;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.cos(a) * l, sy + Math.sin(a) * l);
        ctx.stroke();
      }
    })
  );

  const steelBump = trackTex(
    makeCanvasTexture(
      512,
      512,
      (ctx, s) => {
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 2600; i++) {
          const v = Math.floor(80 + Math.random() * 100);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(Math.random() * s, Math.random() * s, 4 + Math.random() * 26, 1);
        }
        ctx.strokeStyle = 'rgba(225,225,225,0.3)';
        ctx.lineWidth = 0.85;
        for (let i = 0; i < 42; i++) {
          const sx = Math.random() * s;
          const sy = Math.random() * s;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + 16 + Math.random() * 34, sy + (Math.random() - 0.5) * 8);
          ctx.stroke();
        }
      },
      1,
      1,
      true
    )
  );

  const steelRough = trackTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, s) => {
        ctx.fillStyle = '#5e5e5e';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 650; i++) {
          const v = Math.floor(48 + Math.random() * 98);
          ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
          ctx.fillRect(Math.random() * s, Math.random() * s, 10 + Math.random() * 34, 3 + Math.random() * 6);
        }
      },
      1,
      1,
      true
    )
  );

  // === DIAMOND CHECKERED GRIP BUMP ===
  const checkBump = trackTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, s) => {
        ctx.fillStyle = '#262626';
        ctx.fillRect(0, 0, s, s);
        const step = 16;
        for (let y = 0; y < s; y += step) {
          for (let x = 0; x < s; x += step) {
            const g = ctx.createRadialGradient(x + step / 2, y + step / 2, 1, x + step / 2, y + step / 2, step * 0.55);
            g.addColorStop(0, '#f6f6f6');
            g.addColorStop(0.55, '#8c8c8c');
            g.addColorStop(1, '#141414');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(x + step / 2, y + 1);
            ctx.lineTo(x + step - 1, y + step / 2);
            ctx.lineTo(x + step / 2, y + step - 1);
            ctx.lineTo(x + 1, y + step / 2);
            ctx.closePath();
            ctx.fill();
          }
        }
      },
      2,
      2,
      true
    )
  );

  // === 512px VARNISHED LAMINATED WALNUT WOOD ===
  const woodMap = trackTex(
    makeCanvasTexture(512, 512, (ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, s, s * 0.38);
      grad.addColorStop(0, '#a64f20');
      grad.addColorStop(0.28, '#7a3110');
      grad.addColorStop(0.62, '#99451b');
      grad.addColorStop(1, '#491b08');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 180; i++) {
        const y = (i / 180) * s;
        ctx.strokeStyle =
          i % 4 === 0
            ? 'rgba(28,8,2,0.54)'
            : i % 3 === 0
            ? 'rgba(226,134,64,0.3)'
            : 'rgba(62,20,6,0.34)';
        ctx.lineWidth = 1.2 + Math.random() * 2.8;
        ctx.beginPath();
        ctx.moveTo(0, y);
        const phase = i * 0.52;
        const amp = 4 + (i % 7) * 1.5;
        for (let x = 0; x <= s; x += 16) {
          ctx.lineTo(x, y + Math.sin(x * 0.025 + phase) * amp + Math.cos(x * 0.062 - phase) * 2.4);
        }
        ctx.stroke();
      }
      for (let i = 0; i < 1600; i++) {
        ctx.fillStyle = 'rgba(20,6,2,0.28)';
        ctx.fillRect(Math.random() * s, Math.random() * s, 6 + Math.random() * 14, 1);
      }
    })
  );

  const woodBump = trackTex(
    makeCanvasTexture(
      256,
      256,
      (ctx, s) => {
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 95; i++) {
          const y = (i / 95) * s;
          ctx.strokeStyle = i % 2 === 0 ? 'rgba(38,38,38,0.48)' : 'rgba(215,215,215,0.28)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(0, y);
          for (let x = 0; x <= s; x += 16) {
            ctx.lineTo(x, y + Math.sin(x * 0.03 + i * 0.6) * 4);
          }
          ctx.stroke();
        }
      },
      1,
      1,
      true
    )
  );

  // === 512px STITCHED PEBBLED COMBAT LEATHER GLOVE ===
  const leatherMap = trackTex(
    makeCanvasTexture(512, 512, (ctx, s) => {
      ctx.fillStyle = '#252932';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 7200; i++) {
        const v = Math.floor(20 + Math.random() * 44);
        ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
        ctx.beginPath();
        ctx.arc(Math.random() * s, Math.random() * s, 0.9 + Math.random() * 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
      // Natural flex creases (worn specular ridge + dark fold valley)
      for (let i = 0; i < 54; i++) {
        const y = Math.random() * s;
        const cx = s * (0.25 + Math.random() * 0.5);
        const cy = y + (Math.random() - 0.5) * 46;
        const ey = y + (Math.random() - 0.5) * 28;
        ctx.strokeStyle = 'rgba(7,8,11,0.56)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.quadraticCurveTo(cx, cy, s, ey);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(154,162,178,0.2)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, y + 2);
        ctx.quadraticCurveTo(cx, cy + 2, s, ey + 2);
        ctx.stroke();
      }
      // Reinforced double-stitch tan thread seams
      ctx.strokeStyle = 'rgba(182,170,148,0.52)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 6]);
      [s * 0.16, s * 0.5, s * 0.84].forEach((pos) => {
        ctx.beginPath();
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, s);
        ctx.stroke();
      });
      ctx.setLineDash([]);
    })
  );

  // === PERFORATED TACTICAL VENTILATED LEATHER (Back-of-hand & finger panels!) ===
  const leatherPerfMap = trackTex(
    makeCanvasTexture(256, 256, (ctx, s) => {
      ctx.fillStyle = '#20242c';
      ctx.fillRect(0, 0, s, s);
      const step = 16;
      for (let y = 8; y < s; y += step) {
        for (let x = 8; x < s; x += step) {
          const ox = ((y / step) % 2) * (step / 2);
          ctx.fillStyle = '#07090d';
          ctx.beginPath();
          ctx.arc((x + ox) % s, y, 2.7, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(120,128,144,0.25)';
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      }
    }, 2, 2)
  );

  const leatherBump = trackTex(
    makeCanvasTexture(
      512,
      512,
      (ctx, s) => {
        ctx.fillStyle = '#787878';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 7600; i++) {
          const v = Math.floor(60 + Math.random() * 128);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.beginPath();
          ctx.arc(Math.random() * s, Math.random() * s, 1.0 + Math.random() * 2.0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = 'rgba(18,18,18,0.6)';
        ctx.lineWidth = 3;
        for (let i = 0; i < 42; i++) {
          const y = Math.random() * s;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.quadraticCurveTo(s * 0.5, y + (Math.random() - 0.5) * 40, s, y + (Math.random() - 0.5) * 20);
          ctx.stroke();
        }
        ctx.strokeStyle = '#f8f8f8';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([6, 7]);
        [s * 0.16, s * 0.5, s * 0.84].forEach((pos) => {
          ctx.beginPath();
          ctx.moveTo(pos, 0);
          ctx.lineTo(pos, s);
          ctx.stroke();
        });
        ctx.setLineDash([]);
      },
      1,
      1,
      true
    )
  );

  // === 512px CAMO CORDURA GLOVE ===
  const camoMap = trackTex(
    makeCanvasTexture(512, 512, (ctx, s) => {
      ctx.fillStyle = '#5c553b';
      ctx.fillRect(0, 0, s, s);
      const colors = ['#3e3a26', '#7b6e4c', '#2e2a1d', '#91825d', '#4d4833'];
      for (let i = 0; i < 280; i++) {
        ctx.fillStyle = colors[i % colors.length];
        ctx.beginPath();
        ctx.ellipse(
          Math.random() * s,
          Math.random() * s,
          12 + Math.random() * 34,
          7 + Math.random() * 18,
          Math.random() * Math.PI,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      for (let i = 0; i < s; i += 6) {
        ctx.fillStyle = i % 12 === 0 ? 'rgba(0,0,0,0.14)' : 'rgba(255,248,220,0.06)';
        ctx.fillRect(0, i, s, 2);
        ctx.fillRect(i, 0, 2, s);
      }
    })
  );

  // === 512px RIPSTOP TACTICAL SLEEVE ===
  const sleeveMap = trackTex(
    makeCanvasTexture(
      512,
      512,
      (ctx, s) => {
        ctx.fillStyle = '#2c3329';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 56; i++) {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(28,32,24,0.48)' : 'rgba(72,78,60,0.32)';
          ctx.beginPath();
          ctx.ellipse(
            Math.random() * s,
            Math.random() * s,
            24 + Math.random() * 52,
            14 + Math.random() * 30,
            Math.random() * Math.PI,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
        for (let i = 0; i < s; i += 8) {
          ctx.fillStyle = i % 32 === 0 ? 'rgba(0,0,0,0.28)' : 'rgba(0,0,0,0.09)';
          ctx.fillRect(0, i, s, 1.5);
          ctx.fillRect(i, 0, 1.5, s);
        }
        for (let i = 0; i < 16; i++) {
          const y = (i / 16) * s;
          const g = ctx.createLinearGradient(0, y, 0, y + 32);
          g.addColorStop(0, 'rgba(0,0,0,0)');
          g.addColorStop(0.5, i % 2 === 0 ? 'rgba(0,0,0,0.26)' : 'rgba(255,255,255,0.06)');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, y, s, 32);
        }
      },
      1,
      2
    )
  );

  // === REALISTIC HUMAN SKIN (tendon shading, pores, warm knuckle redness, arm hair) ===
  const skinMap = trackTex(
    makeCanvasTexture(256, 256, (ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0, '#c88c6c');
      grad.addColorStop(0.5, '#d79e7c');
      grad.addColorStop(1, '#b57859');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      // Faint cool-blue wrist vein hint
      ctx.strokeStyle = 'rgba(84,112,130,0.16)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(s * 0.35, 0);
      ctx.bezierCurveTo(s * 0.42, s * 0.3, s * 0.28, s * 0.7, s * 0.36, s);
      ctx.stroke();
      for (let i = 0; i < 28; i++) {
        const rx = Math.random() * s;
        const ry = Math.random() * s;
        const rr = 12 + Math.random() * 28;
        const g = ctx.createRadialGradient(rx, ry, 2, rx, ry, rr);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(182,88,72,0.18)' : 'rgba(248,210,184,0.14)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(rx - rr, ry - rr, rr * 2, rr * 2);
      }
      for (let i = 0; i < 1800; i++) {
        ctx.fillStyle = Math.random() > 0.45 ? 'rgba(125,68,46,0.15)' : 'rgba(250,218,195,0.12)';
        ctx.fillRect(Math.random() * s, Math.random() * s, 1.5, 1.5);
      }
      ctx.strokeStyle = 'rgba(56,32,20,0.18)';
      ctx.lineWidth = 0.85;
      for (let i = 0; i < 160; i++) {
        const hx = Math.random() * s;
        const hy = Math.random() * s;
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx + 3 + Math.random() * 5, hy + 5 + Math.random() * 7);
        ctx.stroke();
      }
    })
  );

  // === TACTICAL FIELD WRISTWATCH DIAL (glowing tritium indices + crisp bezel ticks!) ===
  const watchDialTex = trackTex(
    makeCanvasTexture(256, 256, (ctx, s) => {
      const c = s / 2;
      ctx.fillStyle = '#090c11';
      ctx.fillRect(0, 0, s, s);
      // Concentric brushed dial ring
      ctx.strokeStyle = '#1e2530';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(c, c, c * 0.88, 0, Math.PI * 2);
      ctx.stroke();
      // 60 minute ticks + 12 luminous tritium hour bars
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
        const isHour = i % 5 === 0;
        const r1 = c * (isHour ? 0.68 : 0.78);
        const r2 = c * 0.88;
        ctx.strokeStyle = isHour ? '#4ade80' : '#94a3b8';
        ctx.lineWidth = isHour ? 5 : 2;
        ctx.beginPath();
        ctx.moveTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1);
        ctx.lineTo(c + Math.cos(a) * r2, c + Math.sin(a) * r2);
        ctx.stroke();
      }
      // Subtle military stencil text
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('TAC-OPS', c, c - 34);
      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 12px monospace';
      ctx.fillText('300M', c, c + 48);
      // Watch hands (10:09 crisp luminous pose)
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.lineTo(c - 42, c - 26);
      ctx.stroke();
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.lineTo(c + 58, c - 38);
      ctx.stroke();
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(c - 12, c + 12);
      ctx.lineTo(c + 34, c + 48);
      ctx.stroke();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(c, c, 9, 0, Math.PI * 2);
      ctx.fill();
    })
  );

  // === SNIPER TURRET ELEVATION DIAL (numbered white clicks!) ===
  const turretTex = trackTex(
    makeCanvasTexture(256, 64, (ctx, w, h) => {
      ctx.fillStyle = '#181c22';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 32; i++) {
        const x = (i / 32) * w;
        const major = i % 4 === 0;
        ctx.fillStyle = major ? '#f8fafc' : '#94a3b8';
        ctx.fillRect(x, h - (major ? 22 : 12), major ? 3 : 1.5, major ? 22 : 12);
        if (major) {
          ctx.font = 'bold 18px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(String(i / 4), x + 4, 24);
        }
      }
    })
  );

  // === LASER-ETCHED RECEIVER SERIAL & PROOF MARKINGS DECAL ===
  const receiverDecalTex = trackTex(
    makeCanvasTexture(256, 64, (ctx, w, h) => {
      ctx.fillStyle = '#363c46';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#d1d5db';
      ctx.font = 'bold 16px monospace';
      ctx.fillText('CH-MK4 · 9x19', 12, 24);
      ctx.fillStyle = '#9ca3af';
      ctx.font = '13px monospace';
      ctx.fillText('SN 4082-991X', 12, 46);
      // Small safety/fire proof triangle
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(w - 28, 30, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 12px monospace';
      ctx.fillText('F', w - 32, 34);
    })
  );

  // === M249 AMMO BOX STENCIL DECAL ===
  const ammoStencilTex = trackTex(
    makeCanvasTexture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#535136';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(25,24,14,0.35)';
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.fillStyle = '#eab308';
      ctx.font = 'bold 30px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('5.56 MM', w / 2, 54);
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 20px monospace';
      ctx.fillText('NATO · 100 RDS', w / 2, 86);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(36, 98, w - 72, 6);
    })
  );

  // === SAPPHIRE-COATED OCULAR GLASS WITH SUBTLE RUBY/GREEN RETICLE REFLECTION ===
  const opticLensTex = trackTex(
    makeCanvasTexture(256, 256, (ctx, s) => {
      const c = s / 2;
      const g = ctx.createRadialGradient(c * 0.78, c * 0.72, 6, c, c, c);
      g.addColorStop(0, '#38bdf8');
      g.addColorStop(0.22, '#0c4a6e');
      g.addColorStop(0.55, '#071a33');
      g.addColorStop(0.85, '#1e1b4b');
      g.addColorStop(1, '#020617');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      // Faint green-emerald anti-reflective crosshair etch inside lens
      ctx.strokeStyle = 'rgba(74,222,128,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c - 78, c);
      ctx.lineTo(c + 78, c);
      ctx.moveTo(c, c - 78);
      ctx.lineTo(c, c + 78);
      ctx.stroke();
      // Range stadia ticks
      for (let i = -3; i <= 3; i++) {
        if (i === 0) continue;
        ctx.beginPath();
        ctx.moveTo(c + i * 18, c - 5);
        ctx.lineTo(c + i * 18, c + 5);
        ctx.stroke();
      }
      // Glowing red chevron dot center
      ctx.fillStyle = 'rgba(248,113,113,0.95)';
      ctx.beginPath();
      ctx.arc(c, c, 5, 0, Math.PI * 2);
      ctx.fill();
      // Crisp curved window glare arc
      ctx.strokeStyle = 'rgba(224,242,254,0.38)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(c, c, c * 0.72, -Math.PI * 0.85, -Math.PI * 0.45);
      ctx.stroke();
    })
  );

  // === NATO OLIVE NYLON WATCH STRAP ===
  const strapTex = trackTex(
    makeCanvasTexture(128, 128, (ctx, s) => {
      ctx.fillStyle = '#3b4031';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < s; i += 6) {
        ctx.fillStyle = i % 12 === 0 ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.06)';
        ctx.fillRect(0, i, s, 2.5);
      }
    }, 1, 2)
  );

  return {
    steel: trackMat(
      new THREE.MeshStandardMaterial({
        map: steelMap,
        bumpMap: steelBump,
        bumpScale: 0.005,
        roughnessMap: steelRough,
        color: 0xc5ccd8,
        metalness: 0.89,
        roughness: 0.32,
        envMapIntensity: 1.55,
      })
    ),
    steelDark: trackMat(
      new THREE.MeshStandardMaterial({
        map: steelMap,
        bumpMap: steelBump,
        bumpScale: 0.0055,
        roughnessMap: steelRough,
        color: 0x5c6370,
        metalness: 0.85,
        roughness: 0.4,
        envMapIntensity: 1.3,
      })
    ),
    steelWorn: trackMat(
      new THREE.MeshStandardMaterial({
        map: steelMap,
        bumpMap: steelBump,
        bumpScale: 0.004,
        color: 0xaab4c4,
        metalness: 0.94,
        roughness: 0.25,
        envMapIntensity: 1.68,
      })
    ),
    chrome: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe8edf5,
        metalness: 0.98,
        roughness: 0.12,
        envMapIntensity: 1.75,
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
      new THREE.MeshStandardMaterial({
        color: 0x1e222a,
        bumpMap: leatherBump,
        bumpScale: 0.0022,
        metalness: 0.08,
        roughness: 0.66,
        envMapIntensity: 0.9,
      })
    ),
    gripCheckered: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1a1d23,
        bumpMap: checkBump,
        bumpScale: 0.012,
        metalness: 0.06,
        roughness: 0.8,
      })
    ),
    olivePolymer: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x5b593c,
        bumpMap: steelBump,
        bumpScale: 0.0034,
        metalness: 0.08,
        roughness: 0.6,
        envMapIntensity: 0.92,
      })
    ),
    forestPolymer: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x284b36,
        bumpMap: steelBump,
        bumpScale: 0.0034,
        metalness: 0.08,
        roughness: 0.58,
        envMapIntensity: 0.94,
      })
    ),
    rubber: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x13161b,
        metalness: 0.02,
        roughness: 0.92,
      })
    ),
    wood: trackMat(
      new THREE.MeshStandardMaterial({
        map: woodMap,
        bumpMap: woodBump,
        bumpScale: 0.007,
        metalness: 0.05,
        roughness: 0.34,
        envMapIntensity: 1.05,
      })
    ),
    leather: trackMat(
      new THREE.MeshStandardMaterial({
        map: leatherMap,
        bumpMap: leatherBump,
        bumpScale: 0.012,
        color: 0xa4acb8,
        metalness: 0.16,
        roughness: 0.5,
        envMapIntensity: 1.15,
      })
    ),
    leatherPerf: trackMat(
      new THREE.MeshStandardMaterial({
        map: leatherPerfMap,
        bumpMap: leatherPerfMap,
        bumpScale: 0.01,
        metalness: 0.12,
        roughness: 0.62,
      })
    ),
    leatherArmor: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1b1f27,
        bumpMap: checkBump,
        bumpScale: 0.0045,
        metalness: 0.38,
        roughness: 0.3,
        envMapIntensity: 1.38,
      })
    ),
    camoGlove: trackMat(
      new THREE.MeshStandardMaterial({
        map: camoMap,
        bumpMap: leatherBump,
        bumpScale: 0.009,
        metalness: 0.08,
        roughness: 0.66,
      })
    ),
    stitching: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xa69980,
        metalness: 0.0,
        roughness: 0.9,
      })
    ),
    sleeve: trackMat(
      new THREE.MeshStandardMaterial({
        map: sleeveMap,
        bumpMap: leatherBump,
        bumpScale: 0.0048,
        metalness: 0.04,
        roughness: 0.88,
      })
    ),
    watchStrap: trackMat(
      new THREE.MeshStandardMaterial({
        map: strapTex,
        bumpMap: strapTex,
        bumpScale: 0.006,
        metalness: 0.04,
        roughness: 0.86,
      })
    ),
    watchFace: trackMat(new THREE.MeshBasicMaterial({ map: watchDialTex })),
    turretDial: trackMat(
      new THREE.MeshStandardMaterial({
        map: turretTex,
        metalness: 0.45,
        roughness: 0.38,
      })
    ),
    receiverDecal: trackMat(
      new THREE.MeshStandardMaterial({
        map: receiverDecalTex,
        metalness: 0.78,
        roughness: 0.36,
      })
    ),
    ammoBoxStencil: trackMat(
      new THREE.MeshStandardMaterial({
        map: ammoStencilTex,
        bumpMap: steelBump,
        bumpScale: 0.0025,
        metalness: 0.14,
        roughness: 0.58,
      })
    ),
    magWindow: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x1e242b,
        transparent: true,
        opacity: 0.34,
        roughness: 0.12,
        metalness: 0.05,
        clearcoat: 1,
      })
    ),
    skin: trackMat(
      new THREE.MeshStandardMaterial({
        map: skinMap,
        bumpMap: leatherBump,
        bumpScale: 0.002,
        metalness: 0.0,
        roughness: 0.52,
        envMapIntensity: 0.76,
      })
    ),
    nail: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe8c2aa,
        metalness: 0.04,
        roughness: 0.24,
      })
    ),
    brass: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf0c152,
        metalness: 0.96,
        roughness: 0.2,
        envMapIntensity: 1.65,
      })
    ),
    copper: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd17946,
        metalness: 0.93,
        roughness: 0.24,
        envMapIntensity: 1.5,
      })
    ),
    shellRed: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd11e1e,
        metalness: 0.14,
        roughness: 0.28,
        envMapIntensity: 1.15,
      })
    ),
    safetyRed: trackMat(new THREE.MeshBasicMaterial({ color: 0xef4444 })),
    tritium: trackMat(new THREE.MeshBasicMaterial({ color: 0x34f59a })),
    whiteDot: trackMat(new THREE.MeshBasicMaterial({ color: 0xf8fafc })),
    opticLens: trackMat(
      new THREE.MeshPhysicalMaterial({
        map: opticLensTex,
        metalness: 0.25,
        roughness: 0.05,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        reflectivity: 1.0,
        envMapIntensity: 2.2,
      })
    ),
    fiberAmber: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfb923c,
        emissive: 0xea580c,
        emissiveIntensity: 1.2,
        roughness: 0.18,
      })
    ),
    dispose: () => {
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
