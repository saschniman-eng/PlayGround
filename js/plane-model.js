// Low-poly floatplane model. Local space: +x right, +y up, +z forward.
// Colours are pre-shaded with a fixed studio light from above/right so the
// silhouette stays readable against every part of the sky.

import { TAU, clamp } from './utils.js';

function colStr(c, k = 1) {
  return `rgb(${Math.round(clamp(c[0] * k, 0, 255))},${Math.round(clamp(c[1] * k, 0, 255))},${Math.round(clamp(c[2] * k, 0, 255))})`;
}

export function buildPlaneModel() {
  const polys = [];
  const add = (pts, col, k = 1, alpha = 1, extra = null) => {
    const p = { pts, color: colStr(col, k), alpha };
    if (extra) Object.assign(p, extra);
    polys.push(p);
  };

  const IVORY = [250, 241, 222];
  const IVORY_SH = [226, 211, 188];
  const CORAL = [255, 116, 66];
  const CORAL_D = [204, 82, 48];
  const GOLD = [255, 190, 86];
  const NAVY = [30, 58, 86];
  const NAVY_D = [18, 36, 56];
  const STEEL = [74, 96, 114];
  const GLASS = [22, 48, 72];
  const GLASS_M = [62, 116, 150];
  const GLASS_L = [126, 180, 206];
  const DARK = [30, 36, 46];

  // ---------------------------------------------------------------- fuselage
  const ring = (z, r, y) => {
    const out = [];
    for (let k = 0; k < 8; k++) {
      const a = (k * TAU) / 8;
      out.push([Math.cos(a) * r, Math.sin(a) * r + y, z]);
    }
    return out;
  };
  const sections = [
    { z: 6.25, r: 0.62, y: 0.02 },
    { z: 5.3, r: 1.04, y: 0.02 },
    { z: 2.0, r: 1.16, y: 0.04 },
    { z: -2.7, r: 0.8, y: 0.22 },
    { z: -5.5, r: 0.32, y: 0.5 },
  ];
  const rings = sections.map((s) => ring(s.z, s.r, s.y));
  for (let j = 0; j < sections.length - 1; j++) {
    for (let k = 0; k < 8; k++) {
      const k2 = (k + 1) % 8;
      const a = rings[j][k], b = rings[j][k2];
      const c = rings[j + 1][k2], d = rings[j + 1][k];
      const top = k === 1 || k === 2;
      const upperSide = k === 0 || k === 3;
      const lowerSide = k === 4 || k === 7;
      let col;
      if (top) col = IVORY;
      else if (upperSide) col = j === 1 || j === 2 ? CORAL : IVORY;
      else if (lowerSide) col = NAVY;
      else col = NAVY_D;
      const midAngle = (k + 0.5) * (TAU / 8);
      const shade = 0.84 + 0.17 * Math.sin(midAngle) + (top ? 0.05 : 0) - (k >= 5 ? 0.05 : 0);
      add([a, b, c, d], col, shade);
    }
  }

  // Nose cowl cone -> spinner tip
  for (let k = 0; k < 8; k++) {
    const k2 = (k + 1) % 8;
    const midAngle = (k + 0.5) * (TAU / 8);
    const shade = 0.86 + 0.17 * Math.sin(midAngle);
    add([rings[0][k], rings[0][k2], [0, 0.02, 7.72]], CORAL, shade);
  }
  // Gold cowl band
  const band = [];
  for (let k = 0; k < 8; k++) band.push([Math.cos((k * TAU) / 8) * 0.72, Math.sin((k * TAU) / 8) * 0.72 + 0.02, 6.22]);
  for (let k = 0; k < 8; k++) {
    const k2 = (k + 1) % 8;
    add([band[k], band[k2], rings[0][k2], rings[0][k]], GOLD, 0.84 + 0.16 * Math.sin((k + 0.5) * (TAU / 8)));
  }

  // Gold spinner
  const spinRing = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU;
    spinRing.push([Math.cos(a) * 0.34, 0.02 + Math.sin(a) * 0.34, 7.5]);
  }
  for (let k = 0; k < 6; k++) {
    add([spinRing[k], spinRing[(k + 1) % 6], [0, 0.02, 8.18]], GOLD, 0.82 + 0.2 * Math.sin((k + 0.5) * (TAU / 6) + 0.5));
  }

  // ---------------------------------------------------------------- canopy
  const cW1L = [-0.58, 1.05, 3.6], cW1R = [0.58, 1.05, 3.6];
  const cTop1L = [-0.42, 2.02, 2.45], cTop1R = [0.42, 2.02, 2.45];
  const cTop2L = [-0.3, 1.78, 0.55], cTop2R = [0.3, 1.78, 0.55];
  const cW2L = [-0.52, 1.05, 0.1], cW2R = [0.52, 1.05, 0.1];
  add([cW1L, cW1R, cTop1R, cTop1L], GLASS_M, 1.08); // windshield
  add([cTop1L, cTop1R, cTop2R, cTop2L], GLASS_L, 0.92); // roof
  add([cW1L, cTop1L, cTop2L, cW2L], GLASS, 1.15); // left side
  add([cW1R, cW2R, cTop2R, cTop1R], GLASS, 0.8); // right side
  add([cTop2L, cTop2R, cW2R, cW2L], GLASS_M, 0.88); // rear
  // canopy frame highlight along the roof leading edge
  add(
    [[-0.46, 2.05, 2.45], [0.46, 2.05, 2.45], [0.43, 2.1, 2.38], [-0.43, 2.1, 2.38]],
    IVORY, 1.02
  );

  // ---------------------------------------------------------------- wings (high wing)
  const addWing = (sx) => {
    // top inner + outer, bottom inner + outer
    add(
      [[sx * 0.7, 1.2, 2.98], [sx * 4.9, 1.46, 2.12], [sx * 4.9, 1.46, -1.5], [sx * 0.7, 1.2, -1.8]],
      IVORY, 1.03
    );
    add(
      [[sx * 4.9, 1.46, 2.12], [sx * 9.95, 1.7, 0.95], [sx * 9.95, 1.7, -1.32], [sx * 4.9, 1.46, -1.5]],
      CORAL, 1.02
    );
    add(
      [[sx * 0.7, 1.06, 2.98], [sx * 0.7, 1.06, -1.8], [sx * 4.9, 1.3, -1.5], [sx * 4.9, 1.3, 2.12]],
      IVORY_SH, 0.86
    );
    add(
      [[sx * 4.9, 1.3, 2.12], [sx * 4.9, 1.3, -1.5], [sx * 9.95, 1.54, -1.32], [sx * 9.95, 1.54, 0.95]],
      CORAL_D, 0.95
    );
    // leading-edge gold cap
    add(
      [[sx * 0.9, 1.23, 2.98], [sx * 4.85, 1.48, 2.13], [sx * 4.8, 1.47, 1.94], [sx * 0.9, 1.22, 2.76]],
      GOLD, 0.96
    );
    // wing strut
    add(
      [[sx * 0.8, -0.5, 1.78], [sx * 0.8, -0.5, 1.3], [sx * 4.4, 1.4, 0.95], [sx * 4.4, 1.4, 0.58]],
      STEEL, 0.95
    );
  };
  addWing(1);
  addWing(-1);

  // ---------------------------------------------------------------- tail
  // horizontal stabiliser (top + bottom + coral tips)
  add(
    [[0, 0.66, -4.85], [3.3, 0.82, -5.7], [2.75, 0.8, -6.55], [-2.75, 0.8, -6.55], [-3.3, 0.82, -5.7]],
    IVORY, 0.98
  );
  add(
    [[-3.3, 0.6, -5.7], [-2.75, 0.58, -6.55], [2.75, 0.58, -6.55], [3.3, 0.6, -5.7]],
    IVORY_SH, 0.8
  );
  add([[2.25, 0.81, -6.02], [3.32, 0.83, -5.7], [2.75, 0.81, -6.58], [2.18, 0.81, -6.46]], CORAL, 0.98);
  add([[-2.25, 0.81, -6.02], [-2.18, 0.81, -6.46], [-2.75, 0.81, -6.58], [-3.32, 0.83, -5.7]], CORAL, 0.98);

  // vertical fin (two sides + gold cap)
  const fin = [[-4.5, 0.62], [-5.62, 3.25], [-6.5, 3.25], [-6.44, 0.62]];
  add(fin.map(([z, y]) => [0.085, y, z]), CORAL, 1.0);
  add(fin.map(([z, y]) => [-0.085, y, z]), CORAL, 0.82);
  add(
    [[0.092, 3.05, -5.76], [0.092, 3.27, -5.68], [0.092, 3.27, -6.52], [0.092, 3.05, -6.5]],
    GOLD, 1.0
  );
  add(
    [[-0.092, 3.05, -5.76], [-0.092, 3.05, -6.5], [-0.092, 3.27, -6.52], [-0.092, 3.27, -5.68]],
    GOLD, 0.85
  );
  // tail root fairing
  add([[-0.1, 0.6, -5.55], [0.1, 0.6, -5.55], [0.1, 1.2, -6.3], [-0.1, 1.2, -6.3]], CORAL, 0.9);

  // ---------------------------------------------------------------- floats
  const floatSecs = [
    { z: 4.55, top: -1.8, bot: -2.02, hw: 0.08 },
    { z: 3.35, top: -1.56, bot: -2.12, hw: 0.36 },
    { z: 0.2, top: -1.56, bot: -2.2, hw: 0.42 },
    { z: -2.3, top: -1.6, bot: -2.12, hw: 0.36 },
    { z: -3.55, top: -1.72, bot: -1.98, hw: 0.16 },
  ];
  for (const side of [-1, 1]) {
    const fx = side * 1.78;
    for (let j = 0; j < floatSecs.length - 1; j++) {
      const a = floatSecs[j], b = floatSecs[j + 1];
      const topA = [[fx - a.hw, a.top, a.z], [fx + a.hw, a.top, a.z]];
      const topB = [[fx - b.hw, b.top, b.z], [fx + b.hw, b.top, b.z]];
      const botA = [[fx - a.hw * 0.9, a.bot, a.z], [fx + a.hw * 0.9, a.bot, a.z]];
      const botB = [[fx - b.hw * 0.9, b.bot, b.z], [fx + b.hw * 0.9, b.bot, b.z]];
      add([topA[0], topB[0], topB[1], topA[1]], IVORY, 0.97 - j * 0.015);
      add([topA[1], topB[1], botB[1], botA[1]], CORAL, (side > 0 ? 0.98 : 0.78) - j * 0.02);
      add([topA[0], botA[0], botB[0], topB[0]], CORAL, (side > 0 ? 0.8 : 1.0) - j * 0.02);
      add([botA[0], botB[0], botB[1], botA[1]], NAVY, 0.92);
    }
    const capA = floatSecs[0];
    add(
      [[fx - capA.hw, capA.top, capA.z], [fx + capA.hw, capA.top, capA.z], [fx + capA.hw * 0.9, capA.bot, capA.z], [fx - capA.hw * 0.9, capA.bot, capA.z]],
      GOLD, 1.0
    );
    // float struts
    for (const sz of [1.55, -0.85]) {
      add(
        [[fx, -1.56, sz + 0.17], [fx, -1.56, sz - 0.17], [side * 0.58, -0.55, sz - 0.17 + 0.25], [side * 0.58, -0.55, sz + 0.17 + 0.25]],
        STEEL, 0.95
      );
    }
  }

  // ---------------------------------------------------------------- propeller (dynamic)
  const bladeColor = colStr(DARK, 1.0);
  const tipColor = colStr(GOLD, 1.0);
  for (let b = 0; b < 3; b++) {
    for (let seg = 0; seg < 2; seg++) {
      polys.push({
        pts: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]],
        color: seg === 0 ? bladeColor : tipColor,
        alpha: 0.95,
        dyn: true,
        kind: 'blade',
        blade: b,
        seg,
      });
    }
  }
  const discPts = [];
  for (let k = 0; k < 18; k++) discPts.push([0, 0, 0]);
  polys.push({ pts: discPts, color: 'rgb(228,240,250)', alpha: 0.08, dyn: true, kind: 'disc' });

  for (const p of polys) {
    p.sx = new Float32Array(p.pts.length);
    p.sy = new Float32Array(p.pts.length);
    p.n = 0;
    p.depth = 0;
    p.vis = false;
  }
  return { polys };
}

/** Spin the propeller polygons to the current blade angle. */
export function updatePropeller(model, angle) {
  const polys = model.polys;
  for (let i = 0; i < polys.length; i++) {
    const p = polys[i];
    if (!p.dyn) continue;
    if (p.kind === 'disc') {
      for (let k = 0; k < p.pts.length; k++) {
        const a = (k / p.pts.length) * TAU;
        p.pts[k][0] = Math.cos(a) * 3.08;
        p.pts[k][1] = 0.02 + Math.sin(a) * 3.08;
        p.pts[k][2] = 7.16;
      }
    } else {
      const a = angle + (p.blade * TAU) / 3;
      const ux = Math.cos(a), uy = Math.sin(a);
      const vx = -uy, vy = ux;
      const r1 = p.seg === 0 ? 0.36 : 2.76;
      const r2 = p.seg === 0 ? 2.9 : 3.14;
      const w1 = p.seg === 0 ? 0.15 : 0.085;
      const w2 = p.seg === 0 ? 0.085 : 0.032;
      const z = 7.23;
      p.pts[0][0] = ux * r1 - vx * w1; p.pts[0][1] = 0.02 + uy * r1 - vy * w1; p.pts[0][2] = z;
      p.pts[1][0] = ux * r1 + vx * w1; p.pts[1][1] = 0.02 + uy * r1 + vy * w1; p.pts[1][2] = z;
      p.pts[2][0] = ux * r2 + vx * w2; p.pts[2][1] = 0.02 + uy * r2 + vy * w2; p.pts[2][2] = z;
      p.pts[3][0] = ux * r2 - vx * w2; p.pts[3][1] = 0.02 + uy * r2 - vy * w2; p.pts[3][2] = z;
    }
  }
}
