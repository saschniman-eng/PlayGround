// Procedural archipelago, rally course, clouds, waves and shoreline foam.
// Everything here is deterministic so every flight over Windward is the same island.

import { TAU, clamp, lerp, smoothstep, fbm, vnoise, mulberry32, mix3, normalize3 } from './utils.js';

export const SUN_AZIMUTH = 1.12; // radians clockwise from north toward east (~64 deg)
export const SUN_ELEVATION = 0.225;
export const SUN_DIR = normalize3([
  Math.sin(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
  Math.sin(SUN_ELEVATION),
  -Math.cos(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
]);
export const LIGHT_DIR = normalize3([SUN_DIR[0] * 0.82, 0.74, SUN_DIR[2] * 0.82]);
export const FOG_COLOR = [239, 184, 146];

const PALETTE = {
  sand: [244, 212, 154],
  sandWarm: [234, 192, 136],
  grassA: [104, 148, 84],
  grassB: [142, 164, 88],
  rockA: [171, 106, 82],
  rockB: [199, 138, 98],
  high: [219, 176, 136],
  peak: [246, 230, 206],
};

export const ISLAND_DEFS = [
  // Inner highlands — a volcanic cluster in the middle of the rally loop.
  { cx: 25, cz: 15, radius: 132, peak: 168, seed: 11, lobes: 3, phase: 0.6, n: 9, knoll: { dx: 48, dz: -32, r: 62, h: 54 } },
  { cx: -172, cz: 112, radius: 88, peak: 98, seed: 23, lobes: 4, phase: 1.8, n: 8 },
  { cx: 178, cz: -86, radius: 98, peak: 112, seed: 37, lobes: 3, phase: 2.7, n: 8, knoll: { dx: -22, dz: 18, r: 44, h: 32 } },
  { cx: -86, cz: -178, radius: 84, peak: 86, seed: 41, lobes: 5, phase: 0.3, n: 8 },
  { cx: 112, cz: 176, radius: 78, peak: 78, seed: 53, lobes: 4, phase: 1.1, n: 8 },
  // Outer ring — tall scenery islands beyond the course.
  { cx: 1006, cz: 128, radius: 146, peak: 118, seed: 61, lobes: 4, phase: 0.4, n: 7 },
  { cx: 505, cz: 900, radius: 134, peak: 152, seed: 67, lobes: 3, phase: 2.1, n: 7, knoll: { dx: 30, dz: 26, r: 50, h: 44 } },
  { cx: -372, cz: 936, radius: 152, peak: 108, seed: 71, lobes: 5, phase: 1.3, n: 7 },
  { cx: -986, cz: 286, radius: 144, peak: 140, seed: 79, lobes: 3, phase: 2.9, n: 7 },
  { cx: -846, cz: -606, radius: 136, peak: 100, seed: 83, lobes: 4, phase: 0.9, n: 7 },
  { cx: -84, cz: -1020, radius: 156, peak: 166, seed: 89, lobes: 3, phase: 1.7, n: 7, knoll: { dx: -36, dz: 30, r: 58, h: 42 } },
  { cx: 756, cz: -742, radius: 132, peak: 110, seed: 97, lobes: 4, phase: 2.3, n: 7 },
  // Low rock stacks dotted around the water.
  { cx: 806, cz: 30, radius: 40, peak: 36, seed: 101, lobes: 5, phase: 0.2, n: 5 },
  { cx: 90, cz: 812, radius: 46, peak: 44, seed: 103, lobes: 4, phase: 1.2, n: 5 },
  { cx: -742, cz: -320, radius: 42, peak: 32, seed: 107, lobes: 5, phase: 2.2, n: 5 },
  { cx: -180, cz: -808, radius: 48, peak: 46, seed: 109, lobes: 4, phase: 0.7, n: 5 },
  { cx: 320, cz: -790, radius: 44, peak: 40, seed: 113, lobes: 5, phase: 3.1, n: 5 },
];

class Island {
  constructor(def) {
    this.cx = def.cx;
    this.cz = def.cz;
    this.radius = def.radius;
    this.peak = def.peak;
    this.seed = def.seed;
    this.lobes = def.lobes || 4;
    this.phase = def.phase || 0;
    this.knoll = def.knoll || null;
    this.freq = def.freq || 0.0115;
    this.half = this.radius * 1.25;
    this.n = def.n || (this.radius > 110 ? 8 : 6);
    this.step = (this.half * 2) / this.n;
    this.vn = this.n + 1;
    this.grid = new Float32Array(this.vn * this.vn);
    this.buildMesh();
    this.buildTriangles();
  }

  /** Continuous elevation of the island (used only while sampling). */
  heightAt(x, z) {
    const dx = x - this.cx;
    const dz = z - this.cz;
    const rMax = this.radius * 1.32;
    if (dx * dx + dz * dz > rMax * rMax) return 0;
    const d = Math.sqrt(dx * dx + dz * dz) / this.radius;
    const ang = Math.atan2(dz, dx);
    const coast = 1 + 0.15 * Math.sin(ang * this.lobes + this.phase) + 0.07 * Math.sin(ang * (this.lobes + 2) + this.phase * 1.7);
    const t = 1 - d / coast;
    if (t <= 0) return 0;
    const n1 = fbm(dx * this.freq + this.seed * 3.1, dz * this.freq - this.seed * 1.7, this.seed, 3);
    let h = this.peak * Math.pow(t, 1.34) * (0.8 + 0.4 * n1);
    if (this.knoll) {
      const kx = dx - this.knoll.dx;
      const kz = dz - this.knoll.dz;
      const kd = Math.sqrt(kx * kx + kz * kz) / this.knoll.r;
      if (kd < 1) {
        const kt = 1 - kd;
        h += this.knoll.h * kt * kt * (0.82 + 0.36 * n1);
      }
    }
    return h < 0.7 ? 0 : h;
  }

  buildMesh() {
    for (let j = 0; j < this.vn; j++) {
      for (let i = 0; i < this.vn; i++) {
        const x = this.cx - this.half + i * this.step;
        const z = this.cz - this.half + j * this.step;
        this.grid[j * this.vn + i] = this.heightAt(x, z);
      }
    }
  }

  /** Bilinear height of the rendered low-poly mesh — used for collisions. */
  meshHeightAt(x, z) {
    const fx = (x - (this.cx - this.half)) / this.step;
    const fz = (z - (this.cz - this.half)) / this.step;
    if (fx < 0 || fz < 0 || fx > this.n || fz > this.n) return 0;
    const i = Math.min(this.n - 1, Math.floor(fx));
    const j = Math.min(this.n - 1, Math.floor(fz));
    const tx = fx - i;
    const tz = fz - j;
    const g = this.grid;
    const vn = this.vn;
    const h00 = g[j * vn + i];
    const h10 = g[j * vn + i + 1];
    const h01 = g[(j + 1) * vn + i];
    const h11 = g[(j + 1) * vn + i + 1];
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  }

  buildTriangles() {
    const defs = [];
    const pushTri = (a, b, c) => {
      const ga = this.grid[a], gb = this.grid[b], gc = this.grid[c];
      if (ga <= 0 && gb <= 0 && gc <= 0) return;
      const ax = this.cx - this.half + (a % this.vn) * this.step;
      const az = this.cz - this.half + Math.floor(a / this.vn) * this.step;
      const bx = this.cx - this.half + (b % this.vn) * this.step;
      const bz = this.cz - this.half + Math.floor(b / this.vn) * this.step;
      const cxw = this.cx - this.half + (c % this.vn) * this.step;
      const czw = this.cz - this.half + Math.floor(c / this.vn) * this.step;
      const ux = bx - ax, uy = gb - ga, uz = bz - az;
      const vx = cxw - ax, vy = gc - ga, vz = czw - az;
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }

      const avgY = (ga + gb + gc) / 3;
      const rel = avgY / this.peak;
      const centroidX = (ax + bx + cxw) / 3;
      const centroidZ = (az + bz + czw) / 3;
      const detail = vnoise(centroidX * 0.06 + this.seed, centroidZ * 0.06 - this.seed, this.seed + 9);

      let col;
      if (avgY < 3.2) {
        col = mix3(PALETTE.sandWarm, PALETTE.sand, detail);
      } else {
        // Steep faces reveal terracotta rock even at lower elevations.
        const band = rel + (1 - ny) * 0.62;
        if (band < 0.18) {
          col = mix3(PALETTE.sand, PALETTE.grassB, smoothstep(0.04, 0.18, band));
        } else if (band < 0.5) {
          col = mix3(PALETTE.grassA, PALETTE.grassB, detail);
        } else if (band < 0.69) {
          col = mix3(PALETTE.rockA, PALETTE.rockB, detail);
        } else if (band < 0.84) {
          col = mix3(PALETTE.rockB, PALETTE.high, detail);
        } else {
          col = mix3(PALETTE.high, PALETTE.peak, detail);
        }
      }

      const sun = Math.max(0, nx * LIGHT_DIR[0] + ny * LIGHT_DIR[1] + nz * LIGHT_DIR[2]);
      const light = 0.66 + 0.5 * sun;
      const variation = 0.94 + 0.12 * detail;
      const r = clamp(col[0] * light * variation * 1.02 + 3, 0, 255);
      const g = clamp(col[1] * light * variation, 0, 255);
      const bl = clamp(col[2] * light * variation * 0.99, 0, 255);

      defs.push({
        a, b, c,
        nx, ny, nz,
        cx: centroidX, cy: avgY, cz: centroidZ,
        r, g, b: bl,
        d: 0,
      });
    };

    for (let j = 0; j < this.n; j++) {
      for (let i = 0; i < this.n; i++) {
        const a = j * this.vn + i;
        const b = a + 1;
        const c = a + this.vn;
        const d = c + 1;
        if ((i + j) % 2 === 0) {
          pushTri(a, c, d);
          pushTri(a, d, b);
        } else {
          pushTri(a, c, b);
          pushTri(c, d, b);
        }
      }
    }
    this.tris = defs;
  }
}

function buildCourse() {
  const N = 12;
  const gates = [];
  for (let i = 0; i < N; i++) {
    const th = -Math.PI / 2 + 0.28 + i * (TAU / N);
    const r = 588 + 92 * Math.sin(i * 1.45 + 0.6) + 24 * Math.sin(i * 0.83 + 2.0);
    const y = 86 + 25 * Math.sin(i * 1.09 + 0.3) + 9 * Math.sin(i * 2.17 + 0.7);
    gates.push({
      index: i,
      x: Math.cos(th) * r,
      y,
      z: Math.sin(th) * r,
      radius: 23,
      nx: 0, nz: -1,
      sx: 1, sz: 0,
      passed: false,
      state: 'upcoming',
    });
  }
  for (let i = 0; i < N; i++) {
    const prev = gates[(i - 1 + N) % N];
    const next = gates[(i + 1) % N];
    let dx = next.x - prev.x;
    let dz = next.z - prev.z;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    const g = gates[i];
    g.nx = dx;
    g.nz = dz;
    g.sx = -dz;
    g.sz = dx;
  }
  const g0 = gates[0];
  const start = {
    x: g0.x - g0.nx * 150,
    y: g0.y,
    z: g0.z - g0.nz * 150,
    yaw: Math.atan2(g0.nx, -g0.nz),
  };
  let courseLength = 150;
  for (let i = 0; i < N; i++) {
    const a = i === 0 ? start : gates[i - 1];
    const b = gates[i];
    courseLength += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }
  return { gates, start, courseLength };
}

function buildClouds(rng) {
  const clouds = [];
  for (let i = 0; i < 34; i++) {
    const ang = rng() * TAU;
    const dist = 240 + Math.sqrt(rng()) * 1320;
    const size = 24 + rng() * 44;
    const y = 190 + rng() * 145;
    const count = 4 + Math.floor(rng() * 2);
    const puffs = [];
    for (let k = 0; k < count; k++) {
      const t = count === 1 ? 0 : (k / (count - 1)) * 2 - 1;
      const dx = t * 0.95 + (rng() - 0.5) * 0.2;
      const dy = 0.16 - Math.abs(t) * 0.24 + (rng() - 0.5) * 0.16;
      const s = 0.6 + 0.4 * (1 - Math.abs(t) * 0.78) + (rng() - 0.5) * 0.14;
      puffs.push({ dx, dy, s });
    }
    clouds.push({ x: Math.cos(ang) * dist, y, z: Math.sin(ang) * dist, size, puffs });
  }
  return clouds;
}

function buildWaves(rng, islands) {
  const waves = [];
  const land = (x, z) => {
    let h = 0;
    for (let i = 0; i < islands.length; i++) {
      const v = islands[i].meshHeightAt(x, z);
      if (v > h) h = v;
    }
    return h;
  };
  for (let i = 0; i < 420; i++) {
    const x = (rng() * 2 - 1) * 1600;
    const z = (rng() * 2 - 1) * 1600;
    if (land(x, z) > 0.8) continue;
    const len = 5 + rng() * 12;
    waves.push({
      x, z,
      x2: x + len,
      z2: z + len * 0.36,
      a: 0.16 + rng() * 0.3,
      w: 1 + rng() * 0.9,
    });
  }
  return waves;
}

function buildFoam(island) {
  const pts = [];
  const count = 46;
  for (let k = 0; k < count; k++) {
    const ang = (k / count) * TAU;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    let lo = 0, hi = island.radius * 1.32;
    for (let it = 0; it < 13; it++) {
      const mid = (lo + hi) / 2;
      if (island.heightAt(island.cx + ca * mid, island.cz + sa * mid) > 0.35) lo = mid;
      else hi = mid;
    }
    const rr = lo + 1.4;
    pts.push([island.cx + ca * rr, 0.8, island.cz + sa * rr]);
  }
  return pts;
}

export function buildWorld() {
  const rng = mulberry32(19870412);
  const islands = ISLAND_DEFS.map((def) => new Island(def));
  const { gates, start, courseLength } = buildCourse();
  const clouds = buildClouds(rng);
  const waves = buildWaves(rng, islands);
  const foam = islands.map((isl) => buildFoam(isl));

  const par = courseLength / 150 + 2.6;
  const goldTime = par;
  const silverTime = par * 1.18 + 2;
  const bronzeTime = par * 1.42 + 4;

  const world = {
    islands,
    gates,
    start,
    clouds,
    waves,
    foam,
    courseLength,
    goldTime,
    silverTime,
    bronzeTime,
    /** Highest terrain above sea level at a world position. */
    heightAt(x, z) {
      let h = 0;
      for (let i = 0; i < islands.length; i++) {
        const v = islands[i].meshHeightAt(x, z);
        if (v > h) h = v;
      }
      return h;
    },
    islandAt(x, z) {
      let best = null, bh = 0;
      for (let i = 0; i < islands.length; i++) {
        const v = islands[i].meshHeightAt(x, z);
        if (v > bh) { bh = v; best = islands[i]; }
      }
      return best;
    },
  };
  return world;
}
