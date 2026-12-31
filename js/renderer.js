// Pseudo-3D renderer built on Canvas 2D. World geometry (terrain, rings, clouds,
// plane, particles) is projected through a real chase camera; the painter's
// algorithm keeps overlapping shapes in the right order.

import { TAU, clamp, damp, dampAngle, smoothstep, mix3 } from './utils.js';
import { SUN_DIR, FOG_COLOR } from './world.js';
import { makeBasis, setBasis, buildPlaneModel, updatePropeller } from './plane-model.js';

export const NEAR = 1.3;
const FOG_R = FOG_COLOR[0];
const FOG_G = FOG_COLOR[1];
const FOG_B = FOG_COLOR[2];

/** Clip a flat [x,y,z,...] polygon in view space against the near plane. */
function clipNear(pts) {
  const n = pts.length / 3;
  const out = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ax = pts[i * 3], ay = pts[i * 3 + 1], az = pts[i * 3 + 2];
    const bx = pts[j * 3], by = pts[j * 3 + 1], bz = pts[j * 3 + 2];
    const aIn = az >= NEAR;
    const bIn = bz >= NEAR;
    if (aIn) out.push(ax, ay, az);
    if (aIn !== bIn) {
      const t = (NEAR - az) / (bz - az);
      out.push(ax + (bx - ax) * t, ay + (by - ay) * t, NEAR);
    }
  }
  return out.length >= 9 ? out : null;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas, world) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.world = world;
    this.dpr = 1;
    this.W = 1;
    this.H = 1;
    this.focal = 300;
    this.cam = {
      x: 0, y: 130, z: 600, yaw: 0, pitch: -0.12, roll: 0,
      R: [1, 0, 0], U: [0, 1, 0], F: [0, 0, -1],
    };
    this.planeBasis = makeBasis();
    this.model = buildPlaneModel();
    this.horizonY = 0;
    this.sunScreen = null;
    this._v = { x: 0, y: 0, z: 0 };
    this._planeOrder = [];
    this._ringX = new Float32Array(40);
    this._ringY = new Float32Array(40);
    this._ringOk = new Uint8Array(40);
    this._foamX = new Float32Array(64);
    this._foamY = new Float32Array(64);
    this._foamOk = new Uint8Array(64);
    this._tmpPts = [];
    this._groups = [];
    this._cloudList = [];

    this.terrainBufs = world.islands.map((isl) => {
      const count = isl.vn * isl.vn;
      const xs = new Float32Array(count);
      const zs = new Float32Array(count);
      for (let j = 0; j < isl.vn; j++) {
        for (let i = 0; i < isl.vn; i++) {
          const idx = j * isl.vn + i;
          xs[idx] = isl.cx - isl.half + i * isl.step;
          zs[idx] = isl.cz - isl.half + j * isl.step;
        }
      }
      return {
        xs, zs,
        vx: new Float32Array(count),
        vy: new Float32Array(count),
        vz: new Float32Array(count),
        sx: new Float32Array(count),
        sy: new Float32Array(count),
        front: new Uint8Array(count),
        order: [],
      };
    });
  }

  resize(cssW, cssH, dpr) {
    this.dpr = dpr;
    this.W = cssW;
    this.H = cssH;
    const cw = Math.max(1, Math.round(cssW * dpr));
    const ch = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    // A gentle, adaptive field of view: wide in landscape, a touch tighter in portrait.
    this.focal = 0.86 * Math.min(cssH, cssW * 0.95);
  }

  /** Smooth chase camera with yaw/pitch/roll lag for a feeling of weight. */
  updateCamera(plane, dt, snap = false) {
    const c = this.cam;
    const portrait = this.W < this.H;
    const aspectDist = portrait ? 1.22 : this.W < 700 ? 1.06 : 1.0;
    const speedK = clamp((plane.speed - 150) * 0.035, -2.5, 3.5);
    const dist = 37 * aspectDist + speedK;
    const height = 6.6 + clamp((plane.speed - 150) * 0.005, -0.4, 0.6);
    const targetYaw = plane.yaw;
    const targetPitch = plane.pitch * 0.4 - 0.12 + (portrait ? 0.025 : 0);
    const targetRoll = plane.roll * 0.3;
    if (snap) {
      c.yaw = targetYaw;
      c.pitch = targetPitch;
      c.roll = targetRoll;
    } else {
      c.yaw = dampAngle(c.yaw, targetYaw, 5.2, dt);
      c.pitch = damp(c.pitch, targetPitch, 4.5, dt);
      c.roll = damp(c.roll, targetRoll, 4.0, dt);
    }
    const tx = plane.x - Math.sin(c.yaw) * dist;
    const tz = plane.z + Math.cos(c.yaw) * dist;
    const ty = plane.y + height;
    if (snap) {
      c.x = tx; c.y = ty; c.z = tz;
    } else {
      c.x = damp(c.x, tx, 9, dt);
      c.y = damp(c.y, ty, 7, dt);
      c.z = damp(c.z, tz, 9, dt);
    }
    // Never let the camera sink into the sea or clip through a hillside.
    const minY = Math.max(this.world.heightAt(c.x, c.z) + 4.2, 2.9);
    if (c.y < minY) c.y = snap ? minY : Math.max(minY, c.y + (minY - c.y) * Math.min(1, dt * 14));
    setBasis(c, c.yaw, c.pitch, c.roll);
  }

  toView(wx, wy, wz) {
    const c = this.cam;
    const dx = wx - c.x, dy = wy - c.y, dz = wz - c.z;
    const v = this._v;
    v.x = dx * c.R[0] + dy * c.R[1] + dz * c.R[2];
    v.y = dx * c.U[0] + dy * c.U[1] + dz * c.U[2];
    v.z = dx * c.F[0] + dy * c.F[1] + dz * c.F[2];
    return v;
  }

  // ------------------------------------------------------------------ sky
  drawSky(cam) {
    const ctx = this.ctx, W = this.W, H = this.H, focal = this.focal;
    const R = cam.R, U = cam.U, F = cam.F;
    const hx = Math.sin(cam.yaw), hz = -Math.cos(cam.yaw);
    const hvy = hx * U[0] + hz * U[2];
    const hvz = hx * F[0] + hz * F[2];
    let horizonY = H / 2 - (hvy / Math.max(hvz, 0.08)) * focal;
    horizonY = clamp(horizonY, -H * 2, H * 2.5);
    this.horizonY = horizonY;
    const hy = Math.max(horizonY, 60);

    ctx.fillStyle = '#ffd29f';
    ctx.fillRect(-40, -40, W + 80, H + 80);
    const g = ctx.createLinearGradient(0, 0, 0, hy);
    g.addColorStop(0, '#0c2a5c');
    g.addColorStop(0.3, '#1c4d8b');
    g.addColorStop(0.55, '#3d7cae');
    g.addColorStop(0.75, '#7aa8c0');
    g.addColorStop(0.89, '#e5ae8c');
    g.addColorStop(1, '#ffd29f');
    ctx.fillStyle = g;
    ctx.fillRect(-40, -40, W + 80, hy + 40);

    const band = ctx.createLinearGradient(0, hy - H * 0.28, 0, hy);
    band.addColorStop(0, 'rgba(255,170,105,0)');
    band.addColorStop(0.65, 'rgba(255,166,102,0.22)');
    band.addColorStop(1, 'rgba(255,196,130,0.5)');
    ctx.fillStyle = band;
    ctx.fillRect(-40, hy - H * 0.28, W + 80, H * 0.28);

    const sxv = SUN_DIR[0] * R[0] + SUN_DIR[1] * R[1] + SUN_DIR[2] * R[2];
    const syv = SUN_DIR[0] * U[0] + SUN_DIR[1] * U[1] + SUN_DIR[2] * U[2];
    const szv = SUN_DIR[0] * F[0] + SUN_DIR[1] * F[1] + SUN_DIR[2] * F[2];
    this.sunScreen = null;
    if (szv > 0.05) {
      const sx = W / 2 + (sxv / szv) * focal;
      const sy = H / 2 - (syv / szv) * focal;
      this.sunScreen = { x: sx, y: sy, visible: sy > -H * 0.4 && sx > -W * 0.6 && sx < W * 1.6 };
      const gr = focal * 1.4;
      const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, gr);
      glow.addColorStop(0, 'rgba(255,238,205,0.92)');
      glow.addColorStop(0.12, 'rgba(255,206,140,0.55)');
      glow.addColorStop(0.36, 'rgba(255,160,100,0.2)');
      glow.addColorStop(1, 'rgba(255,140,90,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sx - gr, sy - gr, gr * 2, gr * 2);
      const dr = focal * 0.105;
      const disc = ctx.createRadialGradient(sx - dr * 0.2, sy - dr * 0.2, dr * 0.05, sx, sy, dr);
      disc.addColorStop(0, '#fffef6');
      disc.addColorStop(0.55, '#fff0c4');
      disc.addColorStop(0.86, '#ffd58f');
      disc.addColorStop(1, 'rgba(255,205,130,0)');
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(sx, sy, dr, 0, TAU);
      ctx.fill();
    }
  }

  // ------------------------------------------------------------------ ocean
  drawOcean(cam) {
    const ctx = this.ctx, W = this.W, H = this.H, focal = this.focal;
    const R = cam.R, U = cam.U, F = cam.F;
    const E = 14000;
    const fx = Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
    const rx = Math.cos(cam.yaw), rz = Math.sin(cam.yaw);
    const signs = [[1, -1], [1, 1], [-1, 1], [-1, -1]];
    const flat = [];
    for (let i = 0; i < 4; i++) {
      const wx = cam.x + fx * E * signs[i][0] + rx * E * signs[i][1];
      const wz = cam.z + fz * E * signs[i][0] + rz * E * signs[i][1];
      const dx = wx - cam.x, dy = -cam.y, dz = wz - cam.z;
      flat.push(
        dx * R[0] + dy * R[1] + dz * R[2],
        dx * U[0] + dy * U[1] + dz * U[2],
        dx * F[0] + dy * F[1] + dz * F[2]
      );
    }
    const clipped = clipNear(flat);
    if (!clipped) return;
    const path = new Path2D();
    for (let i = 0; i < clipped.length / 3; i++) {
      const Z = clipped[i * 3 + 2];
      const X = W / 2 + (clipped[i * 3] / Z) * focal;
      const Y = H / 2 - (clipped[i * 3 + 1] / Z) * focal;
      if (i === 0) path.moveTo(X, Y);
      else path.lineTo(X, Y);
    }
    path.closePath();

    const hy = this.horizonY;
    const y0 = hy - H * 0.03;
    const y1 = Math.max(H * 1.12, y0 + H * 0.25);
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, '#f2b78d');
    g.addColorStop(0.055, '#d29f8b');
    g.addColorStop(0.15, '#73a0a8');
    g.addColorStop(0.32, '#2c839b');
    g.addColorStop(0.62, '#14627e');
    g.addColorStop(1, '#083b57');
    ctx.fillStyle = g;
    ctx.fill(path);

    // Warm sun glitter, clipped to the water surface.
    ctx.save();
    ctx.clip(path);
    if (this.sunScreen && this.sunScreen.visible) {
      const sx = this.sunScreen.x;
      ctx.save();
      ctx.translate(sx, hy + H * 0.05);
      ctx.scale(1, 0.26);
      const gr = focal * 1.4;
      const glitter = ctx.createRadialGradient(0, 0, 0, 0, 0, gr);
      glitter.addColorStop(0, 'rgba(255,235,200,0.65)');
      glitter.addColorStop(0.22, 'rgba(255,200,140,0.38)');
      glitter.addColorStop(0.55, 'rgba(255,170,110,0.14)');
      glitter.addColorStop(1, 'rgba(255,160,100,0)');
      ctx.fillStyle = glitter;
      ctx.beginPath();
      ctx.arc(0, 0, gr, 0, TAU);
      ctx.fill();
      ctx.restore();

      const col = ctx.createLinearGradient(0, hy, 0, hy + H * 0.5);
      col.addColorStop(0, 'rgba(255,224,178,0.32)');
      col.addColorStop(0.45, 'rgba(255,202,150,0.1)');
      col.addColorStop(1, 'rgba(255,190,140,0)');
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(sx, hy + H * 0.01, focal * 0.44, H * 0.5, 0, 0, TAU);
      ctx.fill();
    }
    const vg = ctx.createLinearGradient(0, hy, 0, H * 1.12);
    vg.addColorStop(0, 'rgba(6,26,46,0)');
    vg.addColorStop(1, 'rgba(4,18,34,0.36)');
    ctx.fillStyle = vg;
    ctx.fillRect(-40, -40, W + 80, H + 80);
    ctx.restore();
  }

  // ------------------------------------------------------------------ waves & foam
  drawWaves(cam) {
    const ctx = this.ctx, W = this.W, H = this.H, focal = this.focal;
    const R = cam.R, U = cam.U, F = cam.F;
    const waves = this.world.waves;
    ctx.lineCap = 'round';
    const RANGE = 920;
    for (let i = 0; i < waves.length; i++) {
      const w = waves[i];
      const dx = w.x - cam.x, dz = w.z - cam.z;
      const dsq = dx * dx + dz * dz;
      if (dsq > RANGE * RANGE) continue;
      const dy = -cam.y;
      const z1 = dx * F[0] + dy * F[1] + dz * F[2];
      if (z1 < NEAR) continue;
      const ex = w.x2 - cam.x, ez = w.z2 - cam.z;
      const z2 = ex * F[0] + dy * F[1] + ez * F[2];
      if (z2 < NEAR) continue;
      const x1 = (dx * R[0] + dy * R[1] + dz * R[2]) / z1;
      const y1 = (dx * U[0] + dy * U[1] + dz * U[2]) / z1;
      const x2 = (ex * R[0] + dy * R[1] + ez * R[2]) / z2;
      const y2 = (ex * U[0] + dy * U[1] + ez * U[2]) / z2;
      const sx1 = W / 2 + x1 * focal, sy1 = H / 2 - y1 * focal;
      const sx2 = W / 2 + x2 * focal, sy2 = H / 2 - y2 * focal;
      if ((sx1 < -30 && sx2 < -30) || (sx1 > W + 30 && sx2 > W + 30)) continue;
      const fade = 1 - Math.sqrt(dsq) / RANGE;
      const a = clamp(w.a * fade * 1.25, 0, 0.6);
      ctx.strokeStyle = `rgba(255,236,214,${a.toFixed(3)})`;
      ctx.lineWidth = w.w * (0.65 + fade * 0.7);
      ctx.beginPath();
      ctx.moveTo(sx1, sy1);
      ctx.lineTo(sx2, sy2);
      ctx.stroke();
    }
  }

  drawFoam(cam) {
    const ctx = this.ctx, W = this.W, H = this.H, focal = this.focal;
    const R = cam.R, U = cam.U, F = cam.F;
    const foam = this.world.foam;
    const islands = this.world.islands;
    const fx = this._foamX, fy = this._foamY, ok = this._foamOk;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let fi = 0; fi < foam.length; fi++) {
      const isl = islands[fi];
      const ddx = isl.cx - cam.x, ddz = isl.cz - cam.z;
      if (ddx * ddx + ddz * ddz > 1500 * 1500) continue;
      const pts = foam[fi];
      const n = pts.length;
      let any = false;
      for (let k = 0; k < n; k++) {
        const dx = pts[k][0] - cam.x, dy = pts[k][1] - cam.y, dz = pts[k][2] - cam.z;
        const Z = dx * F[0] + dy * F[1] + dz * F[2];
        if (Z > NEAR) {
          const X = dx * R[0] + dy * R[1] + dz * R[2];
          const Y = dx * U[0] + dy * U[1] + dz * U[2];
          fx[k] = W / 2 + (X / Z) * focal;
          fy[k] = H / 2 - (Y / Z) * focal;
          ok[k] = 1;
          any = true;
        } else ok[k] = 0;
      }
      if (!any) continue;
      for (let pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        for (let k = 0; k < n; k++) {
          const k2 = (k + 1) % n;
          if (ok[k] && ok[k2]) {
            ctx.moveTo(fx[k], fy[k]);
            ctx.lineTo(fx[k2], fy[k2]);
          }
        }
        ctx.strokeStyle = pass === 0 ? 'rgba(255,240,220,0.14)' : 'rgba(255,246,232,0.52)';
        ctx.lineWidth = pass === 0 ? 5 : 1.6;
        ctx.stroke();
      }
    }
  }

  // ------------------------------------------------------------------ depth-sorted world
  drawGroups(g, time) {
    const cam = this.cam;
    const groups = this._groups;
    groups.length = 0;
    const islands = this.world.islands;
    for (let i = 0; i < islands.length; i++) {
      const isl = islands[i];
      const dx = isl.cx - cam.x, dz = isl.cz - cam.z;
      if (dx * dx + dz * dz > 2250 * 2250) continue;
      const v = this.toView(isl.cx, isl.peak * 0.3, isl.cz);
      if (v.z < -isl.half * 1.5) continue;
      groups.push({ t: 0, r: isl, i, d: v.z > 0 ? v.z : 0 });
    }
    const clouds = this.world.clouds;
    for (let i = 0; i < clouds.length; i++) {
      const cl = clouds[i];
      const dx = cl.x - cam.x, dz = cl.z - cam.z;
      if (dx * dx + dz * dz > 2500 * 2500) continue;
      const v = this.toView(cl.x, cl.y, cl.z);
      if (v.z < NEAR + 2 || v.z > 2600) continue;
      groups.push({ t: 1, r: cl, d: v.z });
    }
    const gates = this.world.gates;
    for (let i = 0; i < gates.length; i++) {
      const gate = gates[i];
      const dx = gate.x - cam.x, dz = gate.z - cam.z;
      if (dx * dx + dz * dz > 2500 * 2500) continue;
      const v = this.toView(gate.x, gate.y, gate.z);
      if (v.z < NEAR + 3 || v.z > 2500) continue;
      groups.push({ t: 2, r: gate, d: v.z });
    }
    groups.sort((a, b) => b.d - a.d);
    for (let i = 0; i < groups.length; i++) {
      const gr = groups[i];
      if (gr.t === 0) this.drawIsland(gr.r, this.terrainBufs[gr.i]);
      else if (gr.t === 1) this.drawCloud(gr.r);
      else this.drawGate(g, gr.r, time);
    }
  }

  drawIsland(isl, buf) {
    const ctx = this.ctx, W = this.W, H = this.H, focal = this.focal;
    const cam = this.cam;
    const cx = W * 0.5, cy = H * 0.5;
    const r0 = cam.R[0], r1 = cam.R[1], r2 = cam.R[2];
    const u0 = cam.U[0], u1 = cam.U[1], u2 = cam.U[2];
    const f0 = cam.F[0], f1 = cam.F[1], f2 = cam.F[2];
    const camx = cam.x, camy = cam.y, camz = cam.z;
    const vx = buf.vx, vy = buf.vy, vz = buf.vz, sx = buf.sx, sy = buf.sy, front = buf.front;
    const xs = buf.xs, zs = buf.zs, gh = isl.grid;
    const count = gh.length;
    let anyFront = false;
    for (let i = 0; i < count; i++) {
      const dx = xs[i] - camx, dy = gh[i] - camy, dz = zs[i] - camz;
      const X = dx * r0 + dy * r1 + dz * r2;
      const Y = dx * u0 + dy * u1 + dz * u2;
      const Z = dx * f0 + dy * f1 + dz * f2;
      vx[i] = X; vy[i] = Y; vz[i] = Z;
      if (Z > NEAR) {
        front[i] = 1;
        anyFront = true;
        let px = cx + (X / Z) * focal;
        let py = cy - (Y / Z) * focal;
        if (px > 16000) px = 16000; else if (px < -16000) px = -16000;
        if (py > 16000) py = 16000; else if (py < -16000) py = -16000;
        sx[i] = px; sy[i] = py;
      } else {
        front[i] = 0;
      }
    }
    if (!anyFront) return;

    const order = buf.order;
    order.length = 0;
    const tris = isl.tris;
    for (let t = 0; t < tris.length; t++) {
      const tri = tris[t];
      // Back-face cull using the world-space normal (valid for any heightfield).
      if ((camx - tri.cx) * tri.nx + (camy - tri.cy) * tri.ny + (camz - tri.cz) * tri.nz <= 0.02) continue;
      const a = tri.a, b = tri.b, c = tri.c;
      const fa = front[a], fb = front[b], fc = front[c];
      if (!(fa | fb | fc)) continue;

      let clip = null;
      let depth;
      if (fa & fb & fc) {
        depth = (vz[a] + vz[b] + vz[c]) / 3;
        if (depth > 2500) continue;
        const x1 = sx[a], y1 = sy[a], x2 = sx[b], y2 = sy[b], x3 = sx[c], y3 = sy[c];
        let minx = x1, maxx = x1, miny = y1, maxy = y1;
        if (x2 < minx) minx = x2; if (x2 > maxx) maxx = x2;
        if (y2 < miny) miny = y2; if (y2 > maxy) maxy = y2;
        if (x3 < minx) minx = x3; if (x3 > maxx) maxx = x3;
        if (y3 < miny) miny = y3; if (y3 > maxy) maxy = y3;
        if (maxx < -24 || minx > W + 24 || maxy < -24 || miny > H + 24) continue;
      } else {
        // Triangle straddles the near plane: clip it in view space first.
        const poly = clipNear([
          vx[a], vy[a], vz[a],
          vx[b], vy[b], vz[b],
          vx[c], vy[c], vz[c],
        ]);
        if (!poly) continue;
        const m = poly.length / 3;
        const out = new Array(m * 2);
        let zsum = 0, minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
        for (let k = 0; k < m; k++) {
          const Z = poly[k * 3 + 2];
          const X = cx + (poly[k * 3] / Z) * focal;
          const Y = cy - (poly[k * 3 + 1] / Z) * focal;
          out[k * 2] = X; out[k * 2 + 1] = Y;
          zsum += Z;
          if (X < minx) minx = X; if (X > maxx) maxx = X;
          if (Y < miny) miny = Y; if (Y > maxy) maxy = Y;
        }
        depth = zsum / m;
        if (depth > 2500) continue;
        if (maxx < -24 || minx > W + 24 || maxy < -24 || miny > H + 24) continue;
        clip = out;
      }

      tri.clip = clip;
      tri.d = depth;
      // Warm atmospheric haze with distance.
      let fog = smoothstep(240, 1750, depth) * 0.9;
      const r = (tri.r + (FOG_R - tri.r) * fog) | 0;
      const gg = (tri.g + (FOG_G - tri.g) * fog) | 0;
      const bb = (tri.b + (FOG_B - tri.b) * fog) | 0;
      tri.s = `rgb(${r},${gg},${bb})`;
      order.push(tri);
    }
    order.sort((p, q) => q.d - p.d);

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.75;
    for (let i = 0; i < order.length; i++) {
      const tri = order[i];
      ctx.beginPath();
      if (tri.clip) {
        const p = tri.clip;
        ctx.moveTo(p[0], p[1]);
        for (let k = 2; k < p.length; k += 2) ctx.lineTo(p[k], p[k + 1]);
      } else {
        ctx.moveTo(sx[tri.a], sy[tri.a]);
        ctx.lineTo(sx[tri.b], sy[tri.b]);
        ctx.lineTo(sx[tri.c], sy[tri.c]);
      }
      ctx.closePath();
      ctx.fillStyle = tri.s;
      ctx.strokeStyle = tri.s;
      ctx.fill();
      ctx.stroke();
    }
  }

  drawCloud(cloud) {
    const ctx = this.ctx, W = this.W, H = this.H, focal = this.focal;
    const v = this.toView(cloud.x, cloud.y, cloud.z);
    const Z = v.z;
    if (Z < NEAR + 2) return;
    const px = W / 2 + (v.x / Z) * focal;
    const py = H / 2 - (v.y / Z) * focal;
    const sizePx = (cloud.size * focal) / Z;
    if (sizePx < 1.2) return;
    if (px + sizePx * 2.2 < -30 || px - sizePx * 2.2 > W + 30 || py + sizePx * 1.4 < -30 || py - sizePx * 2.2 > H + 30) return;
    const fog = smoothstep(240, 1800, Z) * 0.82;
    const lit = mix3([255, 243, 224], FOG_COLOR, fog);
    const shadeC = mix3([211, 152, 134], FOG_COLOR, fog * 0.86);
    const puffs = cloud.puffs;
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = `rgb(${shadeC[0] | 0},${shadeC[1] | 0},${shadeC[2] | 0})`;
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      ctx.beginPath();
      ctx.ellipse(px + (p.dx + 0.06) * sizePx, py + (p.dy + 0.07) * sizePx, p.s * sizePx * 0.66, p.s * sizePx * 0.46, 0, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = `rgb(${lit[0] | 0},${lit[1] | 0},${lit[2] | 0})`;
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      ctx.beginPath();
      ctx.ellipse(px + (p.dx - 0.07) * sizePx, py + (p.dy - 0.09) * sizePx, p.s * sizePx * 0.6, p.s * sizePx * 0.39, 0, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawGate(g, gate, time) {
    const ctx = this.ctx, W = this.W, H = this.H, focal = this.focal;
    const mode = g.mode;
    const isNext = mode === 'rally' && g.nextGate === gate.index;
    const isPassed = mode === 'rally' && gate.passed;
    const v = this.toView(gate.x, gate.y, gate.z);
    const Z = v.z;
    if (Z < NEAR + 4) return;
    const cx = W / 2 + (v.x / Z) * focal;
    const cy = H / 2 - (v.y / Z) * focal;
    const R = gate.radius;
    const pr = (R * focal) / Z;
    if (cx + pr * 1.9 < 0 || cx - pr * 1.9 > W || cy + pr * 1.9 < 0 || cy - pr * 1.9 > H) return;

    const N = 34;
    const rx = this._ringX, ry = this._ringY, ok = this._ringOk;
    for (let k = 0; k < N; k++) {
      const a = (k / N) * TAU;
      const ca = Math.cos(a) * R, sa = Math.sin(a) * R;
      const pv = this.toView(gate.x + gate.sx * ca, gate.y + sa, gate.z + gate.sz * ca);
      if (pv.z > NEAR) {
        ok[k] = 1;
        rx[k] = W / 2 + (pv.x / pv.z) * focal;
        ry[k] = H / 2 - (pv.y / pv.z) * focal;
      } else ok[k] = 0;
    }
    const ring = (scale) => {
      ctx.beginPath();
      for (let k = 0; k < N; k++) {
        const k2 = (k + 1) % N;
        if (!ok[k] || !ok[k2]) continue;
        let x1 = rx[k], y1 = ry[k], x2 = rx[k2], y2 = ry[k2];
        if (scale !== 1) {
          x1 = cx + (x1 - cx) * scale; y1 = cy + (y1 - cy) * scale;
          x2 = cx + (x2 - cx) * scale; y2 = cy + (y2 - cy) * scale;
        }
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
      }
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const coreW = Math.max(1.15, pr * 0.06);

    if (isNext) {
      // A soft light pillar rises from the sea so the next gate is easy to find.
      const base = this.toView(gate.x, 0.5, gate.z);
      if (base.z > NEAR) {
        const bx = W / 2 + (base.x / base.z) * focal;
        const by = H / 2 - (base.y / base.z) * focal;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const grad = ctx.createLinearGradient(bx, by, cx, cy);
        grad.addColorStop(0, 'rgba(255,140,80,0)');
        grad.addColorStop(0.4, 'rgba(255,150,85,0.09)');
        grad.addColorStop(0.86, 'rgba(255,170,95,0.2)');
        grad.addColorStop(1, 'rgba(255,210,150,0.32)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = clamp(pr * 0.34, 2.5, 26);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(cx, cy);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,235,200,0.15)';
        ctx.lineWidth = Math.max(1, pr * 0.08);
        ctx.stroke();
        ctx.restore();
      }
      const pulse = 0.5 + 0.5 * Math.sin(time * 4.2);
      ring(1.14 + 0.05 * pulse);
      ctx.strokeStyle = 'rgba(255,120,60,0.14)';
      ctx.lineWidth = coreW * 3.6;
      ctx.stroke();
      ring(1);
      ctx.strokeStyle = 'rgba(255,150,80,0.2)';
      ctx.lineWidth = coreW * 3.2;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,176,102,0.5)';
      ctx.lineWidth = coreW * 1.9;
      ctx.stroke();
      ctx.strokeStyle = '#ffe4b6';
      ctx.lineWidth = coreW;
      ctx.stroke();
      ring(0.985);
      ctx.strokeStyle = 'rgba(255,255,255,0.82)';
      ctx.lineWidth = Math.max(1, coreW * 0.32);
      ctx.stroke();
      // little floating gems on the ring
      for (let m = 0; m < 4; m++) {
        const a = (m / 4) * TAU;
        const pv = this.toView(gate.x + gate.sx * Math.cos(a) * R, gate.y + Math.sin(a) * R, gate.z + gate.sz * Math.cos(a) * R);
        if (pv.z <= NEAR) continue;
        const mx = W / 2 + (pv.x / pv.z) * focal;
        const my = H / 2 - (pv.y / pv.z) * focal;
        const sz = clamp(pr * 0.065, 2.2, 6.5);
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(Math.PI / 4 + time * 0.8);
        ctx.fillStyle = '#ffe1ae';
        ctx.fillRect(-sz, -sz, sz * 2, sz * 2);
        ctx.restore();
      }
      return;
    }

    const farFade = clamp(1.25 - Z / 1500, 0.2, 0.85);
    if (isPassed) {
      ring(1);
      ctx.strokeStyle = 'rgba(140,235,205,0.14)';
      ctx.lineWidth = coreW * 1.8;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(170,240,218,0.26)';
      ctx.lineWidth = Math.max(1, coreW * 0.55);
      ctx.stroke();
      return;
    }
    if (mode === 'rally') {
      ring(1);
      ctx.strokeStyle = `rgba(155,218,250,${(0.1 * farFade).toFixed(3)})`;
      ctx.lineWidth = coreW * 2.6;
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,238,214,${(0.62 * farFade).toFixed(3)})`;
      ctx.lineWidth = Math.max(1, coreW * 0.85);
      ctx.stroke();
      ring(0.93);
      ctx.strokeStyle = `rgba(255,255,255,${(0.2 * farFade).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.8, coreW * 0.28);
      ctx.stroke();
      return;
    }
    // free flight / attract mode: quiet cyan ring
    ring(1);
    ctx.strokeStyle = 'rgba(130,210,240,0.12)';
    ctx.lineWidth = coreW * 2.4;
    ctx.stroke();
    ctx.strokeStyle = `rgba(176,232,250,${(0.5 * farFade).toFixed(3)})`;
    ctx.lineWidth = Math.max(1, coreW * 0.72);
    ctx.stroke();
    ring(0.93);
    ctx.strokeStyle = `rgba(255,255,255,${(0.18 * farFade).toFixed(3)})`;
    ctx.lineWidth = Math.max(0.8, coreW * 0.26);
    ctx.stroke();
  }

  drawParticles(g) {
    const parts = g.particles;
    if (!parts.length) return;
    const ctx = this.ctx, W = this.W, H = this.H, focal = this.focal;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (p.life <= 0) continue;
      const v = this.toView(p.x, p.y, p.z);
      if (v.z < NEAR + 0.5) continue;
      const sx = W / 2 + (v.x / v.z) * focal;
      const sy = H / 2 - (v.y / v.z) * focal;
      const rad = Math.max(0.8, (p.size * focal) / v.z);
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = a * p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(sx, sy, rad, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawTrails(g) {
    const trails = g.trails;
    if (!trails) return;
    const ctx = this.ctx, W = this.W, H = this.H, focal = this.focal;
    ctx.lineCap = 'round';
    for (let s = 0; s < trails.length; s++) {
      const pts = trails[s];
      const n = pts.length;
      if (n < 2) continue;
      const proj = this._tmpPts;
      proj.length = 0;
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        const v = this.toView(p.x, p.y, p.z);
        if (v.z < NEAR + 1.2) { proj.push(null); continue; }
        proj.push({
          x: W / 2 + (v.x / v.z) * focal,
          y: H / 2 - (v.y / v.z) * focal,
          z: v.z,
          a: p.a,
        });
      }
      for (let i = 1; i < n; i++) {
        const p0 = proj[i - 1], p1 = proj[i];
        if (!p0 || !p1) continue;
        const f = i / (n - 1);
        const a = Math.min(p0.a, p1.a) * (0.25 + 0.75 * f);
        if (a <= 0.01) continue;
        ctx.strokeStyle = `rgba(255,246,236,${(0.42 * a).toFixed(3)})`;
        ctx.lineWidth = 0.8 + 2.8 * f * (1 / Math.max(0.7, p1.z / 40));
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
    }
  }

  drawPlaneShadow(plane) {
    const ctx = this.ctx, W = this.W, H = this.H, focal = this.focal;
    const ground = Math.max(this.world.heightAt(plane.x, plane.z), 0) + 0.5;
    const alt = plane.y - ground;
    if (alt < 0) return;
    const v = this.toView(plane.x, ground, plane.z);
    if (v.z < NEAR + 2) return;
    const sx = W / 2 + (v.x / v.z) * focal;
    const sy = H / 2 - (v.y / v.z) * focal;
    const scale = clamp(1 - alt / 480, 0.28, 1);
    const rad = ((8.2 * focal) / v.z) * scale;
    const alpha = 0.3 * clamp(1 - alt / 420, 0.15, 1);
    if (sx < -rad * 2 || sx > W + rad * 2 || sy < -rad || sy > H + rad) return;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-this.cam.roll * 0.8);
    ctx.fillStyle = `rgba(5,20,34,${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, rad, rad * (0.34 + Math.min(0.2, Math.max(0, -this.cam.pitch) * 0.4)), 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  drawPlane(plane) {
    const ctx = this.ctx, W = this.W, H = this.H, focal = this.focal;
    const c = this.cam;
    const P = this.planeBasis;
    setBasis(P, plane.yaw, plane.pitch, plane.roll);
    updatePropeller(this.model, plane.propAngle);
    const polys = this.model.polys;
    const order = this._planeOrder;
    order.length = 0;
    const R = P.R, U = P.U, F = P.F;
    const cr = c.R, cu = c.U, cf = c.F;
    for (let i = 0; i < polys.length; i++) {
      const poly = polys[i];
      const pts = poly.pts;
      const n = pts.length;
      let ok = true, zsum = 0;
      for (let k = 0; k < n; k++) {
        const lp = pts[k];
        const lx = lp[0], ly = lp[1], lz = lp[2];
        const wx = plane.x + R[0] * lx + U[0] * ly + F[0] * lz;
        const wy = plane.y + R[1] * lx + U[1] * ly + F[1] * lz;
        const wz = plane.z + R[2] * lx + U[2] * ly + F[2] * lz;
        const dx = wx - c.x, dy = wy - c.y, dz = wz - c.z;
        const X = dx * cr[0] + dy * cr[1] + dz * cr[2];
        const Y = dx * cu[0] + dy * cu[1] + dz * cu[2];
        const Z = dx * cf[0] + dy * cf[1] + dz * cf[2];
        if (Z < NEAR + 0.3) { ok = false; break; }
        poly.sx[k] = W / 2 + (X / Z) * focal;
        poly.sy[k] = H / 2 - (Y / Z) * focal;
        zsum += Z;
      }
      if (!ok) { poly.vis = false; continue; }
      poly.n = n;
      poly.vis = true;
      poly.depth = zsum / n;
      order.push(poly);
    }
    order.sort((a, b) => b.depth - a.depth);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (let q = 0; q < order.length; q++) {
      const poly = order[q];
      ctx.globalAlpha = poly.alpha;
      ctx.beginPath();
      ctx.moveTo(poly.sx[0], poly.sy[0]);
      for (let k = 1; k < poly.n; k++) ctx.lineTo(poly.sx[k], poly.sy[k]);
      ctx.closePath();
      ctx.fillStyle = poly.color;
      ctx.fill();
      if (poly.alpha > 0.5) {
        ctx.strokeStyle = poly.color;
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Off-screen chevron pointing at the next gate, with distance read-out. */
  drawGatePointer(g) {
    if (g.mode !== 'rally' || g.nextGate >= g.gates.length) return;
    const gate = g.gates[g.nextGate];
    const ctx = this.ctx, W = this.W, H = this.H, focal = this.focal;
    const v = this.toView(gate.x, gate.y, gate.z);
    if (v.z > NEAR) {
      const sx = W / 2 + (v.x / v.z) * focal;
      const sy = H / 2 - (v.y / v.z) * focal;
      if (sx > W * 0.07 && sx < W * 0.93 && sy > H * 0.13 && sy < H * 0.78) return;
    }
    let dx, dy;
    if (v.z > 0.5) {
      dx = v.x;
      dy = -v.y;
    } else {
      dx = v.x >= 0 ? 1 : -1;
      dy = 0.3;
    }
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    const portrait = W < H;
    const topM = portrait ? 136 : 92;
    const bottomM = portrait ? 252 : 150;
    const cxp = W * 0.5;
    const cyp = (topM + (H - bottomM)) * 0.5;
    const radius = Math.max(40, Math.min(W * 0.32, (H - topM - bottomM) * 0.42));
    let px = cxp + dx * radius;
    let py = cyp + dy * radius;
    px = clamp(px, 66, W - 66);
    py = clamp(py, topM + 24, H - bottomM - 24);
    const dist = Math.hypot(gate.x - g.plane.x, gate.y - g.plane.y, gate.z - g.plane.z);
    const ang = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(px, py);
    ctx.save();
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(-9, -11);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-9, 11);
    ctx.closePath();
    ctx.fillStyle = '#ffb056';
    ctx.shadowColor = 'rgba(255,130,60,0.85)';
    ctx.shadowBlur = 14;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(60,24,6,0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    const label = `GATE ${gate.index + 1} · ${Math.round(dist)} M`;
    ctx.font = '800 10px Manrope, system-ui, sans-serif';
    const tw = ctx.measureText(label).width;
    roundRectPath(ctx, -tw / 2 - 11, 15, tw + 22, 24, 12);
    ctx.fillStyle = 'rgba(6,20,36,0.76)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#ffd9a6';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 27.5);
    ctx.restore();
  }

  /** Main frame. `g` is the live game state (plane, mode, particles, trails, fx). */
  render(g, time) {
    const ctx = this.ctx, W = this.W, H = this.H, dpr = this.dpr;
    let shx = 0, shy = 0;
    if (g.shake > 0.001) {
      const s = g.shake;
      shx = Math.sin(time * 73.1) * 9 * s;
      shy = Math.cos(time * 57.7) * 8 * s;
    }
    ctx.setTransform(dpr, 0, 0, dpr, shx * dpr, shy * dpr);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 0;
    this.drawSky(this.cam);
    this.drawOcean(this.cam);
    this.drawWaves(this.cam);
    this.drawFoam(this.cam);
    this.drawGroups(g, time);
    this.drawParticles(g);
    this.drawTrails(g);
    if (g.showPlane) {
      this.drawPlaneShadow(g.plane);
      this.drawPlane(g.plane);
    }
    this.drawGatePointer(g);
    if (g.fade > 0.001) {
      ctx.fillStyle = `rgba(4,12,22,${clamp(g.fade, 0, 1).toFixed(3)})`;
      ctx.fillRect(-40, -40, W + 80, H + 80);
    }
  }
}
