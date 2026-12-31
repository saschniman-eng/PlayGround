/* ==========================================================================
   SKYLARK — a hand-flown 2D flight sim
   ========================================================================== */
(function () {
  'use strict';

  const DATA = window.SKYLARK_DATA;
  if (!DATA) { console.error('Skylark: route data missing'); return; }
  const { THEMES, ROUTES } = DATA;

  /* ------------------------------------------------------------------ util */
  const TAU = Math.PI * 2;
  const DEG = Math.PI / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const mod = (n, m) => ((n % m) + m) % m;
  const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const pad2 = (n) => String(n).padStart(2, '0');

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hexToRgb(hex) {
    let h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgba(hex, a) {
    const c = hexToRgb(hex);
    return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  }
  function mixHex(a, b, t) {
    const ca = hexToRgb(a), cb = hexToRgb(b);
    const c = [0, 1, 2].map(i => Math.round(lerp(ca[i], cb[i], t)));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }
  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${Math.floor(s / 60)}:${pad2(s % 60)}`;
  }
  function fmtDist(m) {
    if (m < 0) m = 0;
    if (m >= 1000) return `${(m / 1000).toFixed(2)} km`;
    return `${Math.round(m)} m`;
  }
  function roundRect(c, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  /* -------------------------------------------------------------- constants */
  const G = 9.81;
  const STALL_SPEED = 23;
  const PITCH_RATE = 0.9;
  const MAX_THRUST = 8.8;
  const DRAG_K = 0.0013;
  const FIXED_DRAG = 0.12;
  const MAX_SPEED = 96;
  const THROTTLE_RATE = 0.82;
  const ROTATE_SPEED = 29;
  const PLANE_CENTER_OFFSET = 7;
  const GEAR_CENTER = 29;
  const SPRITE_SCALE_AT = 0.4;
  const MAX_SINK = 8.5;
  const MAX_TOUCH_SPEED = 64;
  const MIN_TOUCH_PITCH = -0.3;
  const GLIDE_ANGLE = 5 * DEG;
  const STEP = 1 / 120;
  const SAVE_KEY = 'skylark.save.v2';
  const COACH_DURATION = 10;

  /* -------------------------------------------------------------------- dom */
  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const canvas = $('scene');
  const ctx = canvas.getContext('2d');

  const dom = {
    menu: $('menu'), routeCards: $('route-cards'), btnStart: $('btn-start'),
    startRouteLabel: $('start-route-label'), pilotLogText: $('pilot-log-text'), pilotLogStars: $('pilot-log-stars'),
    hud: $('hud'), chipNum: $('chip-num'), chipName: $('chip-name'), chipSub: $('chip-sub'),
    planNext: $('plan-next'), planDist: $('plan-dist'), planTrack: $('plan-track'),
    btnPause: $('btn-pause'), mobileHud: $('mobile-hud'), mSpd: $('m-spd'), mAlt: $('m-alt'), mVs: $('m-vs'), mThr: $('m-thr'),
    alert: $('hud-alert'), toastLayer: $('toast-layer'), landingCard: $('landing-card'),
    lcDist: $('lc-dist'), lcSpeed: $('lc-speed'), lcSink: $('lc-sink'), lcAtt: $('lc-att'), lcFoot: $('lc-foot'),
    coach: $('coach'), coachText: $('coach-text'),
    dialAsi: $('dial-asi'), dialAtt: $('dial-att'), dialAlt: $('dial-alt'), dialVs: $('dial-vs'),
    valSpd: $('val-spd'), valAtt: $('val-att'), valAlt: $('val-alt'), valVs: $('val-vs'),
    valThr: $('val-thr'), thrBar: $('thr-bar'), thrFill: $('thr-fill'), thrKnob: $('thr-knob'),
    statusDot: $('status-dot'), valStatus: $('val-status'),
    touchLayer: $('touch-layer'), touchUp: $('touch-up'), touchDown: $('touch-down'),
    ttTrack: $('tt-track'), ttFill: $('tt-fill'), ttKnob: $('tt-knob'), ttValue: $('tt-value'),
    overlayPause: $('overlay-pause'), pauseSub: $('pause-sub'), pauseResume: $('pause-resume'),
    pauseRestart: $('pause-restart'), pauseQuit: $('pause-quit'),
    overlayCrash: $('overlay-crash'), crashTitle: $('crash-title'), crashReason: $('crash-reason'), crashTip: $('crash-tip'),
    crashResume: $('crash-resume'), crashRestart: $('crash-restart'), crashQuit: $('crash-quit'),
    overlayResult: $('overlay-result'), resultSub: $('result-sub'), resultStars: $('result-stars'),
    statGates: $('stat-gates'), statLanding: $('stat-landing'), statTime: $('stat-time'), statScore: $('stat-score'),
    resultNote: $('result-note'), resultNext: $('result-next'), resultAgain: $('result-again'), resultQuit: $('result-quit')
  };

  /* ------------------------------------------------------------------ state */
  const view = { w: 1280, h: 800, dpr: 1, ppm: 2, camPx: 0 };
  const cam = { x: 0, y: 0, ready: false };
  let state = 'menu';
  let selectedRoute = 0;
  let route = ROUTES[0];
  let theme = THEMES[route.theme];
  let world = null;
  let gates = [];
  let landingRunway = null;
  let plane = null;
  let missionTime = 0;
  let time = 0;
  let lastNow = 0;
  let accumulator = 0;
  let pausedFrom = 'flying';
  let snapshot = null;
  let landing = { roll: false, sink: null, speed: null, grade: null, touchX: null };
  let crashInfo = null;
  let crashTimer = 0;
  let crashOverlayShown = false;
  let resultData = null;
  let shake = 0;
  let flash = 0;
  let lightningTimer = 6;
  let lightningBolt = null;
  let coachTimer = 0;
  let coachActive = false;
  let guidePulse = 0;
  let attract = { x: 0, wait: 0.4, init: false };
  let particles = [];
  let floaters = [];
  let muted = false;
  let save = loadSave();
  let touchMode = false;

  const input = {
    up: false, down: false, left: false, right: false,
    touchUp: false, touchDown: false,
    throttle: 0.58, touchThrottle: false
  };
  const keys = new Set();

  const worldCache = {};
  const spriteCache = {};

  /* --------------------------------------------------------------- save data */
  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return {};
      const data = JSON.parse(raw);
      return data && typeof data === 'object' ? data : {};
    } catch (err) { return {}; }
  }
  function writeSave() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (err) { /* ignore */ }
  }
  function starsOf(routeId) { return Math.max(0, Math.min(3, Number(save[routeId]?.stars) || 0)); }

  /* ------------------------------------------------------------------ audio */
  const Sound = {
    ctx: null, master: null, engine: null, wind: null, rain: null, horn: null, engineGain: null,
    hornGain: null, windGain: null, rainGain: null, noise: null, muted: false, active: false, stalling: false,
    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC(); } catch (err) { return; }
      const ac = this.ctx;
      this.master = ac.createGain();
      this.master.gain.value = this.muted ? 0 : 0.62;
      this.master.connect(ac.destination);

      const len = Math.floor(ac.sampleRate * 2);
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;

      // Engine: two slightly detuned oscillators through a low-pass.
      const eg = ac.createGain(); eg.gain.value = 0; eg.connect(this.master);
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 0.6; lp.connect(eg);
      const o1 = ac.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 58; o1.connect(lp);
      const o2 = ac.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 87; o2.detune.value = 6; o2.connect(lp);
      const o3 = ac.createOscillator(); o3.type = 'sine'; o3.frequency.value = 29; o3.connect(eg);
      o1.start(); o2.start(); o3.start();
      this.engine = { o1, o2, o3, lp };
      this.engineGain = eg;

      // Wind noise band.
      const wn = ac.createBufferSource(); wn.buffer = buf; wn.loop = true;
      const wf = ac.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 620; wf.Q.value = 0.55;
      const wg = ac.createGain(); wg.gain.value = 0; wn.connect(wf); wf.connect(wg); wg.connect(this.master); wn.start();
      this.windGain = wg; this.wind = { f: wf };

      // Rain (and crash rumble source) noise.
      const rn = ac.createBufferSource(); rn.buffer = buf; rn.loop = true;
      const rf = ac.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 2100;
      const rg = ac.createGain(); rg.gain.value = 0; rn.connect(rf); rf.connect(rg); rg.connect(this.master); rn.start();
      this.rainGain = rg; this.rain = { f: rf };

      // Stall horn.
      const hg = ac.createGain(); hg.gain.value = 0; hg.connect(this.master);
      const ho = ac.createOscillator(); ho.type = 'square'; ho.frequency.value = 430; ho.connect(hg); ho.start();
      this.hornGain = hg;
    },
    resume() {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    },
    setMuted(m) {
      this.muted = m;
      if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.62, this.ctx.currentTime, 0.04);
    },
    setActive(active) {
      this.active = active;
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      if (!active) {
        this.engineGain.gain.setTargetAtTime(0, t, 0.12);
        this.windGain.gain.setTargetAtTime(0, t, 0.12);
        this.rainGain.gain.setTargetAtTime(0, t, 0.12);
        this.hornGain.gain.setTargetAtTime(0, t, 0.03);
        this.stalling = false;
      }
    },
    update(p) {
      if (!this.ctx || !this.active) return;
      const t = this.ctx.currentTime;
      const th = clamp(p.throttle, 0, 1);
      const sp = clamp(p.v / 85, 0, 1.2);
      const load = p.onGround ? 0.55 + th * 0.45 : 0.25 + th * 0.75;
      const f = 46 + th * 44 + sp * 26;
      this.engine.o1.frequency.setTargetAtTime(f, t, 0.08);
      this.engine.o2.frequency.setTargetAtTime(f * 1.5, t, 0.08);
      this.engine.o3.frequency.setTargetAtTime(f * 0.5, t, 0.08);
      this.engine.lp.frequency.setTargetAtTime(210 + th * 460 + sp * 220, t, 0.08);
      this.engineGain.gain.setTargetAtTime(0.018 + 0.062 * load, t, 0.09);
      this.windGain.gain.setTargetAtTime(sp * sp * 0.12 + (p.onGround ? 0.008 : 0), t, 0.12);
      this.wind.f.frequency.setTargetAtTime(480 + sp * 520, t, 0.12);
      this.rainGain.gain.setTargetAtTime(theme.rain ? 0.034 : 0, t, 0.25);
      const stall = !!p.stalled;
      if (stall !== this.stalling) {
        this.stalling = stall;
        this.hornGain.gain.setTargetAtTime(stall ? 0.03 : 0, t, 0.02);
      }
    },
    tone(freq, start, dur, type, vol, endFreq) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime + start;
      const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
      if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.03);
    },
    chime(kind) {
      this.resume();
      if (!this.ctx) return;
      if (kind === 'gate') { this.tone(880, 0, 0.28, 'sine', 0.11); this.tone(1318.5, 0.075, 0.34, 'sine', 0.09); }
      else if (kind === 'landing') { this.tone(523.25, 0, 0.5, 'sine', 0.1); this.tone(659.25, 0.09, 0.5, 'sine', 0.09); this.tone(783.99, 0.18, 0.7, 'sine', 0.09); }
      else if (kind === 'complete') { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, i * 0.11, 0.62, 'sine', 0.1)); }
      else if (kind === 'liftoff') { this.tone(392, 0, 0.26, 'sine', 0.06, 523.25); }
      else if (kind === 'miss') { this.tone(220, 0, 0.3, 'triangle', 0.08, 164); }
    },
    crash() {
      this.resume();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource(); src.buffer = this.noise;
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(90, t + 0.8);
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
      src.connect(f); f.connect(g); g.connect(this.master); src.start(t); src.stop(t + 1);
      this.tone(92, 0, 0.6, 'sawtooth', 0.2, 36);
    },
    thunder() {
      if (!this.ctx || !this.active) return;
      const t = this.ctx.currentTime + 0.35;
      const src = this.ctx.createBufferSource(); src.buffer = this.noise;
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 140;
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.42, t + 0.18); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
      src.connect(f); f.connect(g); g.connect(this.master); src.start(t); src.stop(t + 2.4);
    }
  };

  /* ------------------------------------------------------------- world math */
  function sampleBase(profile, x) {
    if (x <= profile[0][0]) return profile[0][1];
    const last = profile[profile.length - 1];
    if (x >= last[0]) return last[1];
    let i = 0;
    // profiles are short; a simple scan is plenty fast
    for (let k = 0; k < profile.length - 1; k++) {
      if (x >= profile[k][0] && x <= profile[k + 1][0]) { i = k; break; }
    }
    const a = profile[i], b = profile[i + 1];
    const t = (x - a[0]) / (b[0] - a[0]);
    const s = (1 - Math.cos(t * Math.PI)) * 0.5;
    return a[1] + (b[1] - a[1]) * s;
  }

  function terrainAt(r, x) {
    const base = sampleBase(r.profile, x);
    const seed = r.seed;
    const amp = clamp(base / 26, 0, 1.25) * (0.62 + 0.38 * clamp(base / 110, 0, 1));
    const detail = 3.3 * Math.sin(x * 0.019 + seed) + 1.85 * Math.sin(x * 0.043 + seed * 2.1) + 0.85 * Math.sin(x * 0.097 + seed * 0.7);
    let h = base + detail * amp;
    for (const rw of r.runways) {
      const margin = 78;
      let d = 0;
      if (x < rw.x1) d = rw.x1 - x; else if (x > rw.x2) d = x - rw.x2;
      if (d < margin) {
        const w = 1 - smoothstep(0, 1, d / margin);
        h = lerp(h, rw.y, w);
      }
    }
    return h;
  }

  function runwayAt(r, x) {
    for (const rw of r.runways) if (x >= rw.x1 && x <= rw.x2) return rw;
    return null;
  }

  /* --------------------------------------------------------- world building */
  function makeCloudSprite(lit, shade, seed, kind) {
    const W = 420, H = 200;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    const rnd = mulberry32(seed);
    g.clearRect(0, 0, W, H);
    g.filter = 'blur(9px)';
    const l0 = rgba(lit, 0.92), l1 = rgba(lit, 0.62), mid = rgba(mixHex(lit, shade, 0.5), 0.7), sh = rgba(shade, 0.62);
    if (kind === 'streak') {
      for (let i = 0; i < 11; i++) {
        const cx = 70 + rnd() * 280;
        const cy = 102 + (rnd() - 0.5) * 26;
        const rx = 55 + rnd() * 80;
        const ry = 12 + rnd() * 14;
        const gr = g.createLinearGradient(0, cy - ry, 0, cy + ry);
        gr.addColorStop(0, l1); gr.addColorStop(0.55, mid); gr.addColorStop(1, sh);
        g.fillStyle = gr;
        g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, TAU); g.fill();
      }
    } else {
      // lower body in shadow, sunlit towers above
      for (let i = 0; i < 9; i++) {
        const cx = 84 + i * 31 + (rnd() - 0.5) * 22;
        const cy = 124 + (rnd() - 0.5) * 16;
        const r = 38 + rnd() * 24;
        const gr = g.createLinearGradient(0, cy - r, 0, cy + r);
        gr.addColorStop(0, mid); gr.addColorStop(0.6, sh); gr.addColorStop(1, rgba(shade, 0.42));
        g.fillStyle = gr;
        g.beginPath(); g.ellipse(cx, cy, r * 1.24, r * 0.66, 0, 0, TAU); g.fill();
      }
      for (let i = 0; i < 9; i++) {
        const cx = 108 + i * 25 + (rnd() - 0.5) * 30;
        const cy = 94 - Math.sin((i / 8) * Math.PI) * 24 + (rnd() - 0.5) * 14;
        const r = 27 + rnd() * 26;
        const gr = g.createRadialGradient(cx - r * 0.28, cy - r * 0.42, r * 0.08, cx, cy, r);
        gr.addColorStop(0, l0); gr.addColorStop(0.52, l1); gr.addColorStop(1, rgba(mixHex(lit, shade, 0.7), 0.6));
        g.fillStyle = gr;
        g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
      }
    }
    g.filter = 'none';
    return cv;
  }

  function buildCloudList(theme, seed) {
    const counts = theme.cloud.count;
    const list = { far: [], mid: [], front: [] };
    const mk = (layer, n, base) => {
      const rnd = mulberry32(seed + base);
      for (let i = 0; i < n; i++) {
        if (layer === 'far') {
          list.far.push({ x: rnd(), y: 0.3 + rnd() * 0.22, scale: 0.42 + rnd() * 0.26, alpha: 0.42 + rnd() * 0.26, speed: 2.5 + rnd() * 4, depth: 0.11, kind: rnd() < 0.7 ? 'streak' : 'cum', flip: rnd() < 0.5 });
        } else if (layer === 'mid') {
          list.mid.push({ x: rnd(), y: 0.1 + rnd() * 0.25, scale: 0.55 + rnd() * 0.34, alpha: 0.56 + rnd() * 0.27, speed: 5 + rnd() * 7, depth: 0.34, kind: rnd() < 0.68 ? 'cum' : 'streak', flip: rnd() < 0.5 });
        } else {
          list.front.push({ x: rnd(), y: 0.27 + rnd() * 0.3, scale: 1.2 + rnd() * 0.62, alpha: 0.2 + rnd() * 0.16, speed: 16 + rnd() * 14, depth: 1.12, kind: 'cum', flip: rnd() < 0.5 });
        }
      }
    };
    mk('far', counts[0], 13); mk('mid', counts[1], 57); mk('front', counts[2], 131);
    return list;
  }

  function getWorld(r) {
    if (worldCache[r.id]) return worldCache[r.id];
    const th = THEMES[r.theme];
    const w = { trees: [], sprites: {}, clouds: null, stars: [], rainDrops: [], fireflies: [] };

    // Trees & scrub
    const rnd = mulberry32(r.trees.seed);
    for (let x = r.trees.from; x < r.trees.to; x += 8 + rnd() * 23) {
      const h = terrainAt(r, x);
      if (h < 11 || rnd() > r.trees.density) continue;
      if (r.runways.some(rw => x > rw.x1 - 140 && x < rw.x2 + 140)) continue;
      let blocked = false;
      for (const f of r.features) {
        if (f.type === 'lighthouse' && Math.abs(x - f.x) < 21) blocked = true;
        if (f.type === 'tower' && Math.abs(x - f.x) < 13) blocked = true;
        if (f.type === 'hangar' && Math.abs(x - f.x) < 24) blocked = true;
        if (f.type === 'barn' && Math.abs(x - f.x - 6) < 28) blocked = true;
        if (f.type === 'village' && Math.abs(x - f.x) < f.spread * 0.62) blocked = true;
      }
      if (blocked) continue;
      const pine = h > 66 ? rnd() < 0.86 : rnd() < 0.46;
      w.trees.push({
        x, y: terrainAt(r, x),
        size: (pine ? 5.0 : 4.2) + rnd() * 3.9 + clamp(h / 130, 0, 1) * 1.8,
        pine, tone: rnd(), lean: (rnd() - 0.5) * 0.25
      });
    }

    // cloud sprites (one pair per theme)
    if (!spriteCache[th.name]) {
      spriteCache[th.name] = {
        cum: makeCloudSprite(th.cloud.lit, th.cloud.shade, 71, 'cum'),
        streak: makeCloudSprite(th.cloud.lit, th.cloud.shade, 19, 'streak')
      };
    }
    w.sprites = spriteCache[th.name];
    w.clouds = buildCloudList(th, r.seed * 17 + 3);

    // stars
    if (th.stars) {
      const sr = mulberry32(991 + r.seed);
      for (let i = 0; i < 130; i++) {
        const big = sr() > 0.93;
        w.stars.push({ x: sr(), y: sr() * 0.86, r: (big ? 1.5 : 0.45) + sr() * 0.95, phase: sr() * TAU, speed: 0.5 + sr() * 1.7, a: 0.35 + sr() * 0.6, big });
      }
    }

    // rain
    if (th.rain) {
      const rr = mulberry32(551);
      for (let i = 0; i < 150; i++) {
        w.rainDrops.push({ x: rr(), y: rr(), len: 12 + rr() * 20, speed: 620 + rr() * 480, alpha: 0.13 + rr() * 0.25, w: 0.7 + rr() * 0.8 });
      }
    }

    // fireflies
    if (r.fireflies) {
      const fr = mulberry32(808);
      for (let i = 0; i < 44; i++) {
        const x = 200 + fr() * (r.profile[r.profile.length - 1][0] - 400);
        const h = terrainAt(r, x);
        if (h < 12) continue;
        w.fireflies.push({ x, y: h + 2 + fr() * 17, phase: fr() * TAU, speed: 0.6 + fr() * 1.4, drift: (fr() - 0.5) * 5 });
      }
    }
    worldCache[r.id] = w;
    return w;
  }

  /* -------------------------------------------------------- canvas backdrop */
  function horizonScreenY() {
    return (cam.y * view.ppm) + view.h * 0.5;
  }

  function drawStars(th, t, horizonY) {
    const w = world;
    if (!w || !w.stars.length) return;
    ctx.save();
    for (const s of w.stars) {
      const y = s.y * Math.min(horizonY, view.h) * 0.94;
      if (y < 0) continue;
      const tw = 0.62 + 0.38 * Math.sin(t * s.speed + s.phase);
      const x = s.x * view.w + Math.sin(t * 0.03 + s.phase) * 2;
      ctx.globalAlpha = s.a * tw;
      ctx.fillStyle = s.big ? '#fff6dd' : '#e8f1ff';
      ctx.beginPath(); ctx.arc(x, y, s.r, 0, TAU); ctx.fill();
      if (s.big) {
        ctx.globalAlpha = s.a * tw * 0.5;
        ctx.strokeStyle = '#fff6dd'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(x - 5, y); ctx.lineTo(x + 5, y); ctx.moveTo(x, y - 5); ctx.lineTo(x, y + 5); ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawSky(th, t, horizonY) {
    const { w, h } = view;
    const g = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, h * 0.55));
    for (const [s, c] of th.sky) g.addColorStop(s, c);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    if (th.stars) drawStars(th, t, horizonY);

    const sun = th.sun;
    const sx0 = w * sun.x;
    const sy0 = Math.max(42, horizonY - sun.elev * h);
    const gr = sun.r * (sun.kind === 'glow' ? 11 : 8.5);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const glow = ctx.createRadialGradient(sx0, sy0, 0, sx0, sy0, gr);
    const ga = sun.kind === 'moon' ? 0.42 : sun.kind === 'glow' ? 0.4 : 0.62;
    glow.addColorStop(0, rgba(sun.glow, ga));
    glow.addColorStop(0.28, rgba(sun.glow, ga * 0.5));
    glow.addColorStop(0.65, rgba(sun.glow, ga * 0.16));
    glow.addColorStop(1, rgba(sun.glow, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(sx0 - gr, sy0 - gr, gr * 2, gr * 2);
    ctx.restore();

    if (sun.kind === 'glow') {
      const cg = ctx.createRadialGradient(sx0, sy0, 0, sx0, sy0, sun.r);
      cg.addColorStop(0, rgba(sun.color, 0.7));
      cg.addColorStop(0.55, rgba(sun.color, 0.24));
      cg.addColorStop(1, rgba(sun.color, 0));
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.arc(sx0, sy0, sun.r, 0, TAU); ctx.fill();
    } else {
      // main disc with a soft limb
      const dg = ctx.createRadialGradient(sx0 - sun.r * 0.3, sy0 - sun.r * 0.3, sun.r * 0.1, sx0, sy0, sun.r);
      if (sun.kind === 'moon') {
        dg.addColorStop(0, '#fffaf0'); dg.addColorStop(0.72, '#f3ead4'); dg.addColorStop(1, '#d6d8d2');
      } else {
        dg.addColorStop(0, '#fffdf2'); dg.addColorStop(0.64, sun.color); dg.addColorStop(1, mixHex(sun.color, sun.glow, 0.42));
      }
      ctx.fillStyle = dg;
      ctx.beginPath(); ctx.arc(sx0, sy0, sun.r, 0, TAU); ctx.fill();
      if (sun.kind === 'moon') {
        ctx.save();
        ctx.beginPath(); ctx.arc(sx0, sy0, sun.r, 0, TAU); ctx.clip();
        ctx.fillStyle = 'rgba(154,170,190,0.2)';
        [[-10, -8, 8], [8, 5, 6], [-4, 12, 4], [14, -12, 3.5], [-16, 5, 3]].forEach(([dx, dy, rr]) => {
          ctx.beginPath(); ctx.arc(sx0 + dx, sy0 + dy, rr, 0, TAU); ctx.fill();
        });
        ctx.fillStyle = 'rgba(6,16,32,0.14)';
        ctx.beginPath(); ctx.arc(sx0 - 14, sy0 + 2, sun.r, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }
  }

  function ridgeValue(u, phase) {
    return 0.46 * Math.sin(u + phase) + 0.27 * Math.sin(u * 2.17 + phase * 1.7) + 0.16 * Math.abs(Math.sin(u * 0.83 + phase * 0.6)) + 0.13 * Math.sin(u * 4.9 + phase * 2.2);
  }

  function drawDistantMountains(th, horizonY) {
    const { w, h } = view;
    const camPx = cam.x * view.ppm;
    const defs = [
      { p: 0.045, amp: h * 0.19, base: horizonY + 4, f: 0.0019, phase: 1.4, col: th.mountains[0] },
      { p: 0.11, amp: h * 0.14, base: horizonY + 9, f: 0.0027, phase: 4.1, col: th.mountains[1] },
      { p: 0.22, amp: h * 0.088, base: horizonY + 14, f: 0.0041, phase: 2.3, col: th.mountains[2] }
    ];
    defs.forEach((d, di) => {
      ctx.beginPath();
      ctx.moveTo(-12, d.base + 60);
      const pts = [];
      for (let x = -12; x <= w + 12; x += 11) {
        const u = (x + camPx * d.p) * d.f + 130 * di;
        const r = clamp(0.48 + 0.46 * ridgeValue(u, d.phase), 0.03, 0.98);
        const y = d.base - d.amp * r;
        pts.push([x, y]);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w + 12, d.base + 60);
      ctx.closePath();
      ctx.fillStyle = d.col;
      ctx.fill();
      if (di === 2) {
        ctx.beginPath();
        pts.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
        ctx.strokeStyle = th.ridgeLight; ctx.lineWidth = 1; ctx.stroke();
      }
    });
  }

  function drawCloudLayer(layer, t, horizonY) {
    if (!world || !world.clouds) return;
    const { w, h } = view;
    const camPx = cam.x * view.ppm;
    const span = w + 420;
    const sizeAdj = w < 600 ? 0.74 : 1;
    for (const c of world.clouds[layer]) {
      const x = mod(c.x * span + c.speed * t * (0.5 + w / 1700) - camPx * c.depth, span) - 210;
      const y = horizonY - c.y * h;
      if (y < -180 || y > h + 180) continue;
      const spr = world.sprites[c.kind === 'streak' ? 'streak' : 'cum'];
      const dw = 420 * c.scale * sizeAdj, dh = 200 * c.scale * sizeAdj;
      ctx.save();
      ctx.globalAlpha = c.alpha;
      ctx.translate(x, y);
      if (c.flip) ctx.scale(-1, 1);
      ctx.drawImage(spr, -dw / 2, -dh * 0.55, dw, dh);
      ctx.restore();
    }
  }

  function drawHaze(th, horizonY) {
    const g = ctx.createLinearGradient(0, horizonY - view.h * 0.3, 0, horizonY + 24);
    g.addColorStop(0, rgba(th.haze, 0));
    g.addColorStop(0.72, rgba(th.haze, th.stars ? 0.16 : 0.22));
    g.addColorStop(1, rgba(th.haze, th.stars ? 0.2 : 0.34));
    ctx.fillStyle = g;
    ctx.fillRect(0, horizonY - view.h * 0.3, view.w, view.h * 0.3 + 26);
  }

  /* ------------------------------------------------------- world rendering */
  function scrX(wx) { return (wx - cam.x) * view.ppm + (view.shakeX || 0); }
  function scrY(wy) { return (cam.y - wy) * view.ppm + view.h * 0.5 + (view.shakeY || 0); }

  function getColumns() {
    const { w, ppm } = view;
    const x0 = cam.x - 70 / ppm;
    const x1 = cam.x + (w + 70) / ppm;
    const step = 3.6 / ppm;
    const n = Math.ceil((x1 - x0) / step) + 1;
    const xs = new Float32Array(n), hs = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = x0 + i * step;
      xs[i] = x; hs[i] = terrainAt(route, x);
    }
    return { xs, hs, n, x0, x1 };
  }

  function drawTerrainAndWater(th, t) {
    const { w, h, ppm } = view;
    const { xs, hs, n } = getColumns();
    const seaY = scrY(0);

    // ---- land path
    const land = new Path2D();
    const topLine = new Path2D();
    let minY = h;
    land.moveTo(scrX(xs[0]), scrY(hs[0]));
    topLine.moveTo(scrX(xs[0]), scrY(hs[0]));
    for (let i = 0; i < n; i++) {
      const px = scrX(xs[i]), py = scrY(hs[i]);
      if (i > 0) { land.lineTo(px, py); topLine.lineTo(px, py); }
      if (py < minY) minY = py;
    }
    land.lineTo(scrX(xs[n - 1]), h + 90);
    land.lineTo(scrX(xs[0]), h + 90);
    land.closePath();

    const lg = ctx.createLinearGradient(0, Math.min(minY, h * 0.34), 0, h + 20);
    lg.addColorStop(0, th.ground[0]);
    lg.addColorStop(0.42, th.ground[1]);
    lg.addColorStop(1, th.ground[2]);
    ctx.fillStyle = lg;
    ctx.fill(land);

    // soft contour bands inside the land for depth
    ctx.save();
    ctx.clip(land);
    for (const k of [26, 74]) {
      ctx.beginPath();
      ctx.moveTo(scrX(xs[0]), scrY(hs[0]) + k);
      for (let i = 1; i < n; i++) ctx.lineTo(scrX(xs[i]), scrY(hs[i]) + k);
      ctx.lineTo(scrX(xs[n - 1]), h + 90);
      ctx.lineTo(scrX(xs[0]), h + 90);
      ctx.closePath();
      ctx.fillStyle = th.contour;
      ctx.globalAlpha = k === 26 ? 0.62 : 0.9;
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    // sunlit ridge line
    ctx.strokeStyle = th.rim;
    ctx.lineWidth = Math.max(1.2, ppm * 0.72);
    ctx.lineJoin = 'round';
    ctx.stroke(topLine);

    // ---- water segments (all sample spans below sea level)
    const water = new Path2D();
    const shore = new Path2D();
    let i = 0;
    while (i < n) {
      if (hs[i] < 0) {
        let j = i;
        while (j + 1 < n && hs[j + 1] < 0) j++;
        const xa = scrX(xs[i]), xb = scrX(xs[j]);
        water.moveTo(xa, seaY);
        water.lineTo(xb, seaY);
        water.lineTo(xb, h + 90);
        water.lineTo(xa, h + 90);
        water.closePath();
        shore.moveTo(xa, seaY); shore.lineTo(xb, seaY);
        i = j + 1;
      } else i++;
    }
    if (n > 0) {
      ctx.fillStyle = th.ground[2];
      // water
      const wg = ctx.createLinearGradient(0, seaY, 0, h + 20);
      wg.addColorStop(0, th.water[0]);
      wg.addColorStop(0.34, th.water[1]);
      wg.addColorStop(1, th.water[2]);
      ctx.fillStyle = wg;
      ctx.fill(water);
    }

    // only bother with water detail when the sea is near the viewport
    if (seaY < h + 40 && seaY > -160) {
      ctx.save();
      ctx.clip(water);
      // broad wave shimmer
      ctx.lineCap = 'round';
      for (let row = 0; row < 21; row++) {
        const yy = seaY + 7 + row * 9 + row * row * 0.72;
        if (yy > h + 8) break;
        ctx.strokeStyle = `rgba(${th.glints},${(0.16 + row * 0.004).toFixed(3)})`;
        ctx.lineWidth = 1 + row * 0.035;
        const drift = t * (5 + row * 1.9);
        ctx.beginPath();
        for (let k = -1; k < Math.ceil(w / 52) + 2; k++) {
          const xx = mod(k * 61 + row * 37 + drift + Math.sin(row * 2.4 + k) * 16, w + 90) - 45;
          const len = 6 + row * 1.65 + Math.sin(k * 1.9 + row) * 4;
          ctx.moveTo(xx, yy); ctx.lineTo(xx + len, yy);
        }
        ctx.stroke();
      }
      // sun / moon glitter path
      const sunX = w * th.sun.x;
      for (let r = 0; r < 24; r++) {
        const yy = seaY + 5 + r * 5 + r * r * 0.64;
        if (yy > h + 6) break;
        const half = 10 + r * 4.6;
        const cnt = 2 + r;
        ctx.fillStyle = `rgba(${th.glints},${Math.max(0.03, 0.44 - r * 0.014)})`;
        ctx.beginPath();
        for (let k = 0; k < cnt; k++) {
          const ph = Math.sin(r * 5.3 + k * 2.1 + t * 1.8);
          const dx = (k / Math.max(1, cnt - 1) - 0.5) * 2 * half + ph * 12;
          const len = 5 + r * 0.8 + Math.abs(ph) * 7;
          const thick = 1.1 + r * 0.06;
          roundRect(ctx, sunX + dx - len / 2, yy, len, thick, thick / 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    if (n > 0) {
      ctx.strokeStyle = th.foam;
      ctx.lineWidth = Math.max(1, ppm * 0.55);
      ctx.stroke(shore);
    }
  }

  function drawTree(x, y, s, tree, th) {
    const color = th.tree[tree.tone > 0.52 ? 1 : 0];
    ctx.fillStyle = color;
    if (tree.pine) {
      const hgt = s * 1.62, wid = s * 0.5;
      ctx.fillRect(x - s * 0.055, y - s * 0.3, s * 0.11, s * 0.34);
      for (let k = 0; k < 3; k++) {
        const yy = y - hgt + k * hgt * 0.235;
        const ww = wid * (0.5 + k * 0.3);
        ctx.beginPath();
        ctx.moveTo(x + tree.lean * s * 0.3, yy);
        ctx.lineTo(x - ww, yy + hgt * 0.48);
        ctx.lineTo(x + ww, yy + hgt * 0.48);
        ctx.closePath(); ctx.fill();
      }
      if (tree.tone > 0.48) {
        ctx.strokeStyle = th.treeLight; ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.moveTo(x + tree.lean * s * 0.3, y - hgt + 1); ctx.lineTo(x + wid * 0.56, y - hgt * 0.38); ctx.stroke();
      }
    } else {
      ctx.fillRect(x - s * 0.06, y - s * 0.62, s * 0.12, s * 0.66);
      ctx.beginPath();
      ctx.arc(x - s * 0.24 + tree.lean * s, y - s * 0.7, s * 0.34, 0, TAU);
      ctx.arc(x + s * 0.2 + tree.lean * s, y - s * 0.78, s * 0.4, 0, TAU);
      ctx.arc(x + tree.lean * s, y - s * 1.02, s * 0.42, 0, TAU);
      ctx.fill();
      if (tree.tone > 0.5) {
        ctx.fillStyle = th.treeLight;
        ctx.beginPath(); ctx.arc(x - s * 0.06 + tree.lean * s, y - s * 1.12, s * 0.2, 0, TAU); ctx.fill();
      }
    }
  }

  function drawTrees(th) {
    if (!world) return;
    const { w, h, ppm } = view;
    for (const tr of world.trees) {
      const x = scrX(tr.x);
      if (x < -20 || x > w + 20) continue;
      const y = scrY(tr.y) + 1;
      if (y < -30 || y > h + 30) continue;
      drawTree(x, y, tr.size * ppm * 0.92, tr, th);
    }
  }

  function drawRunways(th, t) {
    const { ppm, w, h } = view;
    for (const rw of route.runways) {
      const xa = scrX(rw.x1), xb = scrX(rw.x2), yt = scrY(rw.y);
      if (xb < -80 || xa > w + 80 || yt < -80 || yt > h + 80) continue;
      const thick = Math.max(6, 4.4 * ppm);
      // asphalt slab
      const sg = ctx.createLinearGradient(0, yt, 0, yt + thick);
      sg.addColorStop(0, th.lights ? '#343c46' : '#3b4046');
      sg.addColorStop(1, th.lights ? '#1a222c' : '#242a31');
      ctx.fillStyle = sg;
      ctx.fillRect(xa, yt, xb - xa, thick);
      // lit top lip
      ctx.fillStyle = 'rgba(255,243,223,0.72)';
      ctx.fillRect(xa, yt - 0.5, xb - xa, Math.max(1.1, ppm * 0.45));
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(xa, yt + thick - 1, xb - xa, 1);

      const pixelX = (m) => xa + m * ppm;
      const mark = 'rgba(255,240,214,0.8)';
      ctx.fillStyle = mark;
      // threshold piano keys
      for (let k = 0; k < 7; k++) {
        if (k % 2 === 0) ctx.fillRect(xa + (6 + k * 7) * ppm, yt + 1.2, 4.2 * ppm, thick - 2.2);
      }
      // end bars
      for (let k = 0; k < 4; k++) ctx.fillRect(xb - (24 + k * 7) * ppm, yt + 1.2, 3.6 * ppm, thick - 2.2);
      // centerline
      ctx.strokeStyle = 'rgba(255,240,214,0.62)';
      ctx.lineWidth = Math.max(1, ppm * 0.62);
      ctx.setLineDash([11 * ppm, 15 * ppm]);
      ctx.beginPath(); ctx.moveTo(xa + 68 * ppm, yt + thick * 0.54); ctx.lineTo(xb - 44 * ppm, yt + thick * 0.54); ctx.stroke();
      ctx.setLineDash([]);
      // touchdown blocks
      for (const frac of [0.28, 0.48]) {
        ctx.fillStyle = 'rgba(255,240,214,0.6)';
        for (let k = 0; k < 3; k++) ctx.fillRect(xa + (xb - xa) * frac + k * 11 * ppm, yt + 1.4, 4.4 * ppm, thick - 2.6);
      }
      // runway code stencil near the threshold
      ctx.save();
      ctx.fillStyle = 'rgba(255,246,226,0.9)';
      ctx.font = `700 ${Math.max(8, Math.round(ppm * 4.2))}px "DejaVu Sans Mono", monospace`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(rw.code || '27', xa + 62 * ppm, yt + thick * 0.52);
      ctx.restore();

      // edge lights
      const lightOn = th.lights;
      const stepM = 46;
      for (let m = 10; m < rw.x2 - rw.x1; m += stepM) {
        const lx = xa + m * ppm;
        if (lightOn) {
          ctx.save();
          ctx.shadowColor = '#ffe2a0'; ctx.shadowBlur = 7;
          ctx.fillStyle = '#fff2c8';
          ctx.beginPath(); ctx.arc(lx, yt - 1.4, Math.max(1.1, ppm * 0.55), 0, TAU); ctx.fill();
          ctx.restore();
        } else {
          ctx.fillStyle = 'rgba(255,243,223,0.55)';
          ctx.beginPath(); ctx.arc(lx, yt - 1.2, Math.max(0.8, ppm * 0.35), 0, TAU); ctx.fill();
        }
      }

      // approach lights into the deck
      if (rw.landing) {
        const beaconX = [200, 160, 120, 80, 40];
        beaconX.forEach((d, idx) => {
          const wx = rw.x1 - d;
          const gx = scrX(wx);
          if (gx < -30 || gx > w + 30) return;
          const gy = scrY(terrainAt(route, wx));
          if (lightOn) {
            ctx.strokeStyle = 'rgba(10,20,28,0.65)'; ctx.lineWidth = Math.max(1, ppm * 0.55);
            ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx, gy - 3.4 * ppm); ctx.stroke();
            ctx.save();
            ctx.shadowColor = '#ffe5a8'; ctx.shadowBlur = 8;
            ctx.fillStyle = idx === 0 ? '#fff3d0' : 'rgba(255,231,176,0.86)';
            ctx.beginPath(); ctx.arc(gx, gy - 3.4 * ppm, Math.max(1.1, ppm * 0.58), 0, TAU); ctx.fill();
            ctx.restore();
          } else {
            ctx.fillStyle = 'rgba(255,243,223,0.34)';
            ctx.fillRect(gx - 0.7, gy - 2.2 * ppm, 1.4, 2.2 * ppm);
            ctx.beginPath(); ctx.arc(gx, gy - 2.2 * ppm, 1.2, 0, TAU); ctx.fill();
          }
        });
        // PAPI guidance lights on the left side of the deck
        const papi = ['#ff6b5e', '#ff6b5e', '#fff5e0', '#fff5e0'];
        for (let k = 0; k < 4; k++) {
          const px = xa + (30 + k * 8) * ppm;
          ctx.save();
          if (lightOn) { ctx.shadowColor = papi[k]; ctx.shadowBlur = 8; }
          ctx.fillStyle = papi[k];
          ctx.beginPath(); ctx.arc(px, yt - 2.4, Math.max(1.25, ppm * 0.62), 0, TAU); ctx.fill();
          ctx.restore();
        }
      }
    }
  }

  /* ------------------------------------------------------------- landmarks */
  function drawHouse(hx, wM, hM, th, lit, chimney) {
    const { ppm } = view;
    const x = scrX(hx), g = scrY(terrainAt(route, hx)) + 1;
    const ww = wM * ppm, hh = hM * ppm;
    if (x < -ww - 20 || x > view.w + ww + 20) return;
    // wall
    const wg = ctx.createLinearGradient(x - ww / 2, 0, x + ww / 2, 0);
    wg.addColorStop(0, th.wallShade);
    wg.addColorStop(0.42, th.houseWall);
    wg.addColorStop(1, th.wallShade);
    ctx.fillStyle = wg;
    ctx.fillRect(x - ww / 2, g - hh, ww, hh + 1.5);
    // roof
    const over = ww * 0.09;
    ctx.fillStyle = th.roof;
    ctx.beginPath();
    ctx.moveTo(x - ww / 2 - over, g - hh + 0.5);
    ctx.lineTo(x + (chimney ? ww * 0.04 : 0), g - hh - hh * 0.62);
    ctx.lineTo(x + ww / 2 + over, g - hh + 0.5);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = th.roofShade;
    ctx.beginPath();
    ctx.moveTo(x + (chimney ? ww * 0.04 : 0), g - hh - hh * 0.62);
    ctx.lineTo(x + ww / 2 + over, g - hh + 0.5);
    ctx.lineTo(x + ww * 0.16, g - hh + 0.5);
    ctx.closePath(); ctx.fill();
    if (chimney) {
      ctx.fillStyle = th.wallShade;
      ctx.fillRect(x + ww * 0.19, g - hh - hh * 0.82, Math.max(2, ww * 0.09), hh * 0.42);
    }
    // windows
    const wcount = wM > 10.4 ? 3 : 2;
    for (let i = 0; i < wcount; i++) {
      const wx = x - ww * 0.3 + (i * ww * 0.6) / Math.max(1, wcount - 1);
      const wy = g - hh * 0.62;
      const pw = Math.max(2.1, ppm * 0.95), ph = Math.max(2.4, ppm * 1.05);
      if (lit) {
        ctx.save(); ctx.shadowColor = th.windowLit; ctx.shadowBlur = 7; ctx.fillStyle = th.windowLit;
        ctx.fillRect(wx - pw / 2, wy, pw, ph); ctx.restore();
      } else {
        ctx.fillStyle = th.windowDay; ctx.fillRect(wx - pw / 2, wy, pw, ph);
        ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(wx - pw / 2, wy, pw * 0.45, ph);
      }
    }
  }

  function drawVillage(f, th) {
    const n = f.count;
    const rnd = mulberry32((f.seed || 9) * 7919 + Math.round(f.x));
    for (let i = 0; i < n; i++) {
      const off = lerp(-f.spread, f.spread, (i + 0.5) / n) + (rnd() - 0.5) * f.spread * 0.16;
      const wM = 8.6 + rnd() * 4.1;
      const hM = 4.1 + rnd() * 2.1;
      // adaptive: push tiny houses upward so the roofline feels natural
      const hx = f.x + off;
      if (scrX(hx) < -60 || scrX(hx) > view.w + 60) { rnd(); rnd(); rnd(); continue; }
      drawHouse(hx, wM, hM, th, th.lights, rnd() > 0.48);
    }
  }

  function drawLighthouse(f, th, t) {
    const { ppm, w, h } = view;
    const x = scrX(f.x);
    if (x < -160 || x > w + 160) return;
    const g = scrY(terrainAt(route, f.x)) + 1;
    const H = f.h * ppm;
    const topY = g - H;
    const bw = 2.55 * ppm, tw = 1.35 * ppm;
    const lampY = topY - 2.1 * ppm;
    const lampX = x;

    // sweeping beams
    const strength = th.lights ? (th.rain ? 0.55 : 0.9) : 0.08;
    const L = Math.min(w * 0.6, 560 * (ppm / 2.1));
    const ang = Math.sin(t * 0.33 + f.x * 0.01) * 0.42;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const s of [-1, 1]) {
      const dir = s === 1 ? ang : Math.PI - ang;
      const sp = 0.075;
      const gx1 = lampX + Math.cos(dir - sp) * L, gy1 = lampY + Math.sin(dir - sp) * L;
      const gx2 = lampX + Math.cos(dir + sp) * L, gy2 = lampY + Math.sin(dir + sp) * L;
      const bg = ctx.createLinearGradient(lampX, lampY, lampX + Math.cos(dir) * L, lampY + Math.sin(dir) * L);
      bg.addColorStop(0, rgba(th.lamp, 0.42 * strength));
      bg.addColorStop(0.35, rgba(th.glow, 0.17 * strength));
      bg.addColorStop(1, rgba(th.glow, 0));
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.moveTo(lampX, lampY); ctx.lineTo(gx1, gy1); ctx.lineTo(gx2, gy2); ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // tower
    ctx.beginPath();
    ctx.moveTo(x - bw, g); ctx.lineTo(x - tw, topY); ctx.lineTo(x + tw, topY); ctx.lineTo(x + bw, g); ctx.closePath();
    const tg = ctx.createLinearGradient(x - bw, 0, x + bw, 0);
    tg.addColorStop(0, th.wallShade);
    tg.addColorStop(0.36, th.lighthouse);
    tg.addColorStop(0.72, th.lighthouse);
    tg.addColorStop(1, mixHex(th.lighthouse, th.wallShade, 0.7));
    ctx.fillStyle = tg; ctx.fill();
    // coral bands
    ctx.save();
    ctx.clip();
    ctx.fillStyle = th.stripe;
    const band = (f1, f2) => { const y1 = g - H * f2, y2 = g - H * f1; ctx.fillRect(x - bw * 1.2, y1, bw * 2.4, y2 - y1); };
    band(0.3, 0.4); band(0.6, 0.7);
    ctx.restore();
    // gallery + lantern + cap
    ctx.fillStyle = th.roofShade;
    ctx.fillRect(x - tw - 2, topY - 1.5, (tw + 2) * 2, Math.max(2.2, ppm * 1.25));
    ctx.fillStyle = th.windowDay;
    ctx.fillRect(x - tw * 0.74, lampY - 0.8 * ppm, tw * 1.48, 2.9 * ppm);
    ctx.fillStyle = th.lamp;
    ctx.fillRect(x - tw * 0.42, lampY - 0.5 * ppm, tw * 0.84, 2.2 * ppm);
    ctx.fillStyle = th.roof;
    ctx.beginPath();
    ctx.moveTo(x - tw * 1.16, topY - 1.4);
    ctx.lineTo(x, topY - 3.6 * ppm);
    ctx.lineTo(x + tw * 1.16, topY - 1.4);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = th.roofShade; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x, topY - 3.6 * ppm); ctx.lineTo(x, topY - 5 * ppm); ctx.stroke();
    // little door & window slits
    ctx.fillStyle = th.roofShade;
    ctx.fillRect(x - bw * 0.19, g - 2.8 * ppm, bw * 0.38, 2.8 * ppm);
    ctx.fillStyle = th.windowDay;
    ctx.fillRect(x - 1.1, g - H * 0.52, 2.2, H * 0.055);
    ctx.fillRect(x - 1.1, g - H * 0.82, 2.2, H * 0.05);

    // lamp halo
    if (th.lights) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const hg = ctx.createRadialGradient(lampX, lampY, 0, lampX, lampY, ppm * 16);
      hg.addColorStop(0, rgba(th.lamp, 0.85)); hg.addColorStop(0.22, rgba(th.glow, 0.36)); hg.addColorStop(1, rgba(th.glow, 0));
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.arc(lampX, lampY, ppm * 16, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  function drawMast(f, th, t) {
    const { ppm, w } = view;
    const x = scrX(f.x);
    if (x < -60 || x > w + 60) return;
    const g = scrY(terrainAt(route, f.x)) + 1;
    const H = f.h * ppm;
    const half = Math.max(4, ppm * 2.1);
    ctx.strokeStyle = th.lights ? 'rgba(8,18,28,0.92)' : mixHex(th.tree[0], '#0b1c25', 0.4);
    ctx.lineWidth = Math.max(1, ppm * 0.55);
    ctx.beginPath();
    ctx.moveTo(x - half, g); ctx.lineTo(x - half * 0.22, g - H);
    ctx.moveTo(x + half, g); ctx.lineTo(x + half * 0.22, g - H);
    const segs = 7;
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const y0 = g - H * t0, y1 = g - H * t1;
      const h0 = lerp(half, half * 0.22, t0), h1 = lerp(half, half * 0.22, t1);
      ctx.moveTo(x - h0, y0); ctx.lineTo(x + h1, y1);
      ctx.moveTo(x + h0, y0); ctx.lineTo(x - h1, y1);
      ctx.moveTo(x - h1, y1); ctx.lineTo(x + h1, y1);
    }
    ctx.moveTo(x, g - H); ctx.lineTo(x, g - H - 3.5 * ppm);
    ctx.stroke();
    // beacon
    const blink = 0.45 + 0.55 * Math.abs(Math.sin(t * 1.9 + f.x));
    ctx.save();
    if (th.lights) { ctx.shadowColor = '#ff5b4a'; ctx.shadowBlur = 8; }
    ctx.fillStyle = `rgba(255,102,86,${th.lights ? 0.55 + 0.45 * blink : 0.7})`;
    ctx.beginPath(); ctx.arc(x, g - H - 3.5 * ppm, Math.max(1.3, ppm * 0.6), 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawWindmill(f, th, t) {
    const { ppm, w } = view;
    const x = scrX(f.x);
    if (x < -70 || x > w + 70) return;
    const g = scrY(terrainAt(route, f.x)) + 1;
    const H = 14.5 * ppm;
    const hubY = g - H;
    ctx.strokeStyle = th.lights ? '#4c5860' : th.houseWall;
    ctx.lineWidth = Math.max(1.5, ppm * 0.8);
    ctx.beginPath(); ctx.moveTo(x - 1.9 * ppm, g); ctx.lineTo(x - 0.25 * ppm, hubY); ctx.lineTo(x + 0.25 * ppm, hubY); ctx.lineTo(x + 1.9 * ppm, g); ctx.stroke();
    ctx.lineWidth = Math.max(0.8, ppm * 0.35);
    for (let i = 0; i < 3; i++) {
      const f0 = i / 3, f1 = (i + 1) / 3;
      ctx.beginPath();
      ctx.moveTo(x - lerp(1.9, 0.25, f0) * ppm, g - H * f0);
      ctx.lineTo(x + lerp(1.9, 0.25, f1) * ppm, g - H * f1);
      ctx.stroke();
    }
    const R = 5.4 * ppm;
    const a0 = t * 1.05 + f.x * 0.01;
    ctx.save();
    ctx.translate(x, hubY);
    ctx.strokeStyle = th.lights ? '#c8c4b8' : th.houseWall;
    ctx.lineWidth = Math.max(1.8, ppm * 0.95);
    ctx.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      const a = a0 + k * Math.PI / 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R); ctx.stroke();
    }
    ctx.fillStyle = th.roofShade;
    ctx.beginPath(); ctx.arc(0, 0, Math.max(2.2, ppm * 1.05), 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawBarn(f, th) {
    const { ppm, w } = view;
    const x = scrX(f.x);
    if (x < -140 || x > w + 140) return;
    const g = scrY(terrainAt(route, f.x)) + 1;
    const ww = 15 * ppm, hh = 6.4 * ppm;
    // silo
    const sx0 = x + 11.5 * ppm, sw = 3.6 * ppm, sh = 11.5 * ppm;
    const sg = ctx.createLinearGradient(sx0 - sw / 2, 0, sx0 + sw / 2, 0);
    sg.addColorStop(0, th.wallShade); sg.addColorStop(0.4, th.hangar); sg.addColorStop(1, th.wallShade);
    ctx.fillStyle = sg;
    ctx.fillRect(sx0 - sw / 2, g - sh, sw, sh + 1);
    ctx.fillStyle = th.roofShade;
    ctx.beginPath(); ctx.arc(sx0, g - sh, sw / 2, Math.PI, 0); ctx.fill();
    // barn wall
    ctx.fillStyle = th.roof;
    ctx.fillRect(x - ww / 2, g - hh, ww, hh + 1.5);
    ctx.fillStyle = th.roofShade; ctx.globalAlpha = 0.55;
    ctx.fillRect(x + ww * 0.14, g - hh, ww * 0.36, hh + 1.5); ctx.globalAlpha = 1;
    // gambrel roof
    ctx.fillStyle = th.roofShade;
    ctx.beginPath();
    ctx.moveTo(x - ww / 2 - 3, g - hh + 1);
    ctx.lineTo(x - ww * 0.32, g - hh - hh * 0.42);
    ctx.lineTo(x, g - hh - hh * 0.72);
    ctx.lineTo(x + ww * 0.32, g - hh - hh * 0.42);
    ctx.lineTo(x + ww / 2 + 3, g - hh + 1);
    ctx.closePath(); ctx.fill();
    // cream trim
    ctx.strokeStyle = th.houseWall; ctx.lineWidth = Math.max(1, ppm * 0.5);
    ctx.beginPath();
    ctx.moveTo(x - ww / 2 - 2, g - hh + 1); ctx.lineTo(x - ww * 0.32, g - hh - hh * 0.42); ctx.lineTo(x, g - hh - hh * 0.72); ctx.lineTo(x + ww * 0.32, g - hh - hh * 0.42); ctx.lineTo(x + ww / 2 + 2, g - hh + 1); ctx.stroke();
    ctx.strokeRect(x - ww / 2, g - hh, ww, hh);
    // big door with X brace
    const dw = ww * 0.34, dh = hh * 0.74, dx = x - dw / 2 - ww * 0.1, dy = g - dh + 1;
    ctx.fillStyle = th.roofShade; ctx.fillRect(dx, dy, dw, dh);
    ctx.strokeStyle = th.houseWall; ctx.lineWidth = Math.max(0.8, ppm * 0.38);
    ctx.strokeRect(dx, dy, dw, dh);
    ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx + dw, dy + dh); ctx.moveTo(dx + dw, dy); ctx.lineTo(dx, dy + dh); ctx.stroke();
  }

  function drawTower(f, th, t) {
    const { ppm, w } = view;
    const x = scrX(f.x);
    if (x < -90 || x > w + 90) return;
    const g = scrY(terrainAt(route, f.x)) + 1;
    const H = 10.5 * ppm, bWidth = 3.4 * ppm, tWidth = 2.2 * ppm;
    const tg = ctx.createLinearGradient(x - bWidth / 2, 0, x + bWidth / 2, 0);
    tg.addColorStop(0, th.wallShade); tg.addColorStop(0.45, th.hangar); tg.addColorStop(1, th.wallShade);
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(x - bWidth / 2, g); ctx.lineTo(x - tWidth / 2, g - H); ctx.lineTo(x + tWidth / 2, g - H); ctx.lineTo(x + bWidth / 2, g);
    ctx.closePath(); ctx.fill();
    // windows on shaft
    ctx.fillStyle = th.lights ? th.windowLit : th.windowDay;
    ctx.fillRect(x - 1, g - H * 0.62, 2, 2.6); ctx.fillRect(x - 1, g - H * 0.36, 2, 2.6);
    // control cab
    const cw = 7 * ppm, ch = 3.4 * ppm, cy = g - H - ch;
    ctx.fillStyle = th.hangar;
    roundRect(ctx, x - cw / 2, cy, cw, ch, Math.max(1.5, ppm * 0.7)); ctx.fill();
    const gg = ctx.createLinearGradient(x - cw / 2, cy, x + cw / 2, cy + ch);
    if (th.lights) { gg.addColorStop(0, '#ffdf9e'); gg.addColorStop(1, '#d99a54'); }
    else { gg.addColorStop(0, '#8fb3c4'); gg.addColorStop(0.5, '#315163'); gg.addColorStop(1, '#1c3445'); }
    ctx.fillStyle = gg;
    ctx.fillRect(x - cw / 2 + 1.4, cy + 1, cw - 2.8, ch * 0.56);
    // mullions
    ctx.strokeStyle = 'rgba(12,27,38,0.65)'; ctx.lineWidth = Math.max(0.8, ppm * 0.32);
    ctx.beginPath();
    for (let k = 1; k < 4; k++) { const mx = x - cw / 2 + 1.4 + (cw - 2.8) * (k / 4); ctx.moveTo(mx, cy + 1); ctx.lineTo(mx, cy + 1 + ch * 0.56); }
    ctx.stroke();
    // roof slab
    ctx.fillStyle = th.roofShade;
    ctx.fillRect(x - cw / 2 - 2.5, cy - 2.2, cw + 5, Math.max(2.2, ppm * 1.1));
    // antenna + beacon
    ctx.strokeStyle = th.lights ? '#afc0c8' : '#334b56'; ctx.lineWidth = Math.max(1, ppm * 0.45);
    ctx.beginPath(); ctx.moveTo(x, cy - 2.2); ctx.lineTo(x, cy - 7.5 * ppm); ctx.stroke();
    ctx.save();
    if (th.lights) { ctx.shadowColor = '#ff6a56'; ctx.shadowBlur = 7; }
    const bl = 0.5 + 0.5 * Math.abs(Math.sin(t * 2.4 + f.x));
    ctx.fillStyle = `rgba(255,100,82,${0.45 + 0.55 * bl})`;
    ctx.beginPath(); ctx.arc(x, cy - 7.5 * ppm, Math.max(1.2, ppm * 0.55), 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawHangar(f, th) {
    const { ppm, w } = view;
    const x = scrX(f.x);
    if (x < -170 || x > w + 170) return;
    const g = scrY(terrainAt(route, f.x)) + 1;
    const ww = (f.w || 28) * ppm, hh = 9.2 * ppm, wallH = 4.9 * ppm;
    const x0 = x - ww / 2, x1 = x + ww / 2;
    // body + barrel roof
    ctx.beginPath();
    ctx.moveTo(x0, g);
    ctx.lineTo(x0, g - wallH);
    ctx.quadraticCurveTo(x0 + ww * 0.16, g - hh, x, g - hh);
    ctx.quadraticCurveTo(x1 - ww * 0.16, g - hh, x1, g - wallH);
    ctx.lineTo(x1, g);
    ctx.closePath();
    const bg = ctx.createLinearGradient(x0, 0, x1, 0);
    bg.addColorStop(0, th.wallShade);
    bg.addColorStop(0.3, th.hangar);
    bg.addColorStop(0.75, th.hangar);
    bg.addColorStop(1, th.wallShade);
    ctx.fillStyle = bg; ctx.fill();
    // roof rib
    ctx.strokeStyle = th.hangarRoof; ctx.lineWidth = Math.max(1.6, ppm * 0.85);
    ctx.beginPath();
    ctx.moveTo(x0 - 1, g - wallH + 1);
    ctx.quadraticCurveTo(x0 + ww * 0.16, g - hh + 1, x, g - hh + 1);
    ctx.quadraticCurveTo(x1 - ww * 0.16, g - hh + 1, x1 + 1, g - wallH + 1);
    ctx.stroke();
    // door
    const dw = ww * 0.46, dh = wallH * 0.84, dx = x - dw / 2, dy = g - dh;
    ctx.fillStyle = th.lights ? '#1a2834' : '#25333c';
    ctx.fillRect(dx, dy, dw, dh);
    ctx.strokeStyle = th.houseWall; ctx.lineWidth = Math.max(1, ppm * 0.45);
    ctx.strokeRect(dx, dy, dw, dh);
    ctx.beginPath();
    for (let k = 1; k < 5; k++) { const yy = dy + dh * (k / 5); ctx.moveTo(dx + 1, yy); ctx.lineTo(dx + dw - 1, yy); }
    ctx.stroke();
    // warm light spilling from under the hangar door
    if (th.lights) {
      const glow = ctx.createLinearGradient(0, g - 3, 0, g + 4 * ppm);
      glow.addColorStop(0, 'rgba(255,205,125,0.5)'); glow.addColorStop(1, 'rgba(255,205,125,0)');
      ctx.fillStyle = glow; ctx.fillRect(dx - 4, g - 2, dw + 8, 4 * ppm + 3);
    }
    // sign board
    if (f.label) {
      const fs = Math.max(7.5, ppm * 3.4);
      ctx.font = `700 ${fs}px "DejaVu Sans Mono", monospace`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = ctx.measureText(f.label).width + 10;
      const sy = g - hh + hh * 0.23;
      ctx.fillStyle = th.lights ? 'rgba(13,27,38,0.84)' : th.roofShade;
      roundRect(ctx, x - tw / 2, sy - fs * 0.72, tw, fs * 1.44, 3); ctx.fill();
      ctx.fillStyle = th.lights ? th.windowLit : th.houseWall;
      ctx.fillText(f.label, x, sy + 0.5);
    }
  }

  function drawWindsock(f, th, t) {
    const { ppm, w } = view;
    const x = scrX(f.x);
    if (x < -60 || x > w + 60) return;
    const g = scrY(terrainAt(route, f.x)) + 1;
    const H = 7.2 * ppm;
    ctx.strokeStyle = th.lights ? '#b9c3c6' : th.houseWall; ctx.lineWidth = Math.max(1.2, ppm * 0.55);
    ctx.beginPath(); ctx.moveTo(x, g); ctx.lineTo(x, g - H); ctx.stroke();
    const len = 5.4 * ppm;
    const wave = (u) => Math.sin(t * 5.4 - u * 4.2) * (1.2 + u * 2.4) * (ppm * 0.25);
    for (let k = 0; k < 4; k++) {
      const u0 = k / 4, u1 = (k + 1) / 4;
      const y0 = g - H + wave(u0) + u0 * 1.6 * ppm, y1 = g - H + wave(u1) + u1 * 1.6 * ppm;
      const taper = 1 - u0 * 0.35;
      ctx.strokeStyle = k % 2 === 0 ? th.accent : th.houseWall;
      ctx.lineWidth = Math.max(2.2, ppm * 1.4 * taper);
      ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(x + 1 + u0 * len, y0); ctx.lineTo(x + 1 + u1 * len, y1); ctx.stroke();
    }
  }

  function drawFeatures(th, t) {
    for (const f of route.features) {
      if (f.type === 'village') {
        if (scrX(f.x) > -220 && scrX(f.x) < view.w + 220) drawVillage(f, th);
      } else if (f.type === 'lighthouse') drawLighthouse(f, th, t);
      else if (f.type === 'mast') drawMast(f, th, t);
      else if (f.type === 'windmill') drawWindmill(f, th, t);
      else if (f.type === 'barn') drawBarn(f, th);
      else if (f.type === 'tower') drawTower(f, th, t);
      else if (f.type === 'hangar') drawHangar(f, th);
      else if (f.type === 'windsock') drawWindsock(f, th, t);
    }
  }

  function drawBoats(th, t) {
    if (!route.boats) return;
    const { ppm, w } = view;
    for (const b of route.boats) {
      const x = scrX(b.x);
      if (x < -80 || x > w + 80) continue;
      const bob = Math.sin(t * 1.15 + b.x * 0.02) * 0.26;
      const y = scrY(0.55 + bob);
      const sc = b.s * ppm * 0.54;
      const tilt = Math.sin(t * 1.05 + b.x) * 0.04;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tilt);
      ctx.scale(sc, sc);
      // hull
      ctx.fillStyle = th.boatHull;
      ctx.beginPath(); ctx.moveTo(-21, 0); ctx.lineTo(19, 0); ctx.lineTo(13, 8); ctx.lineTo(-14, 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = th.boatTrim;
      ctx.fillRect(-16, 1.6, 32, 1.6);
      if (b.sail) {
        ctx.strokeStyle = th.boatHull; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -49); ctx.stroke();
        ctx.fillStyle = th.boatSail;
        ctx.beginPath(); ctx.moveTo(2, -46); ctx.lineTo(2, -6); ctx.lineTo(26, -6); ctx.closePath(); ctx.fill();
        const jg = ctx.createLinearGradient(-18, -30, 0, -4);
        jg.addColorStop(0, th.boatSail); jg.addColorStop(1, mixHex(th.boatSail, th.boatHull, 0.28));
        ctx.fillStyle = jg;
        ctx.beginPath(); ctx.moveTo(-2, -40); ctx.lineTo(-2, -6); ctx.lineTo(-22, -6); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(12,27,38,0.35)'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(2, -6); ctx.lineTo(24, -6); ctx.moveTo(-2, -6); ctx.lineTo(-20, -6); ctx.stroke();
      } else {
        // motor launch with a little wheelhouse
        ctx.fillStyle = th.houseWall;
        ctx.fillRect(-10, -8, 15, 8);
        ctx.fillStyle = th.lights ? th.windowLit : th.windowDay;
        ctx.fillRect(-7, -6.2, 3.6, 3); ctx.fillRect(-1.5, -6.2, 3.6, 3);
        ctx.fillStyle = th.boatTrim;
        ctx.fillRect(-8, -13, 3, 5);
        ctx.strokeStyle = th.boatHull; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(9, -1); ctx.lineTo(9, -18); ctx.stroke();
        if (th.lights) {
          ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = rgba(th.windowLit, 0.6);
          ctx.beginPath(); ctx.arc(0, -4, 16, 0, TAU); ctx.fill(); ctx.restore();
        }
      }
      ctx.restore();
      // reflection
      ctx.strokeStyle = `rgba(${th.glints},0.24)`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x - 16 * sc, y + 11 * sc); ctx.lineTo(x + 13 * sc, y + 11 * sc); ctx.stroke();
    }
  }

  function drawBalloons(th, t) {
    if (!route.balloons) return;
    const { ppm, w } = view;
    for (const b of route.balloons) {
      const wx = b.x + Math.sin(t * 0.11 + b.x * 0.01) * 16;
      const x = scrX(wx);
      if (x < -80 || x > w + 80) continue;
      const y = scrY(b.y + Math.sin(t * 0.46 + 1.2) * 2.6);
      const r = 10.5 * ppm * b.s;
      const cols = b.colors;
      ctx.save();
      ctx.translate(x, y);
      // envelope silhouette
      ctx.beginPath();
      ctx.moveTo(0, r * 1.62);
      ctx.bezierCurveTo(-r * 0.3, r * 1.2, -r * 1.02, r * 0.96, -r, -r * 0.08);
      ctx.bezierCurveTo(-r * 0.98, -r * 1.08, r * 0.98, -r * 1.08, r, -r * 0.08);
      ctx.bezierCurveTo(r * 1.02, r * 0.96, r * 0.3, r * 1.2, 0, r * 1.62);
      ctx.closePath();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = cols[0]; ctx.fillRect(-r * 1.2, -r * 1.2, r * 2.4, r * 3);
      ctx.fillStyle = cols[1];
      ctx.beginPath(); ctx.ellipse(0, -r * 0.1, r * 0.3, r * 1.3, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = cols[2];
      ctx.beginPath(); ctx.ellipse(-r * 0.66, 0, r * 0.24, r * 1.32, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(r * 0.66, 0, r * 0.24, r * 1.32, 0, 0, TAU); ctx.fill();
      // volume shading
      const sg = ctx.createLinearGradient(-r, 0, r, 0);
      sg.addColorStop(0, 'rgba(12,27,38,0.34)'); sg.addColorStop(0.42, 'rgba(12,27,38,0)'); sg.addColorStop(0.8, 'rgba(255,235,200,0.16)'); sg.addColorStop(1, 'rgba(12,27,38,0.32)');
      ctx.fillStyle = sg; ctx.fillRect(-r * 1.2, -r * 1.2, r * 2.4, r * 3);
      ctx.restore();
      ctx.strokeStyle = 'rgba(12,27,38,0.4)'; ctx.lineWidth = Math.max(1, ppm * 0.45); ctx.stroke();
      // ropes + basket
      ctx.strokeStyle = 'rgba(12,27,38,0.6)'; ctx.lineWidth = Math.max(0.7, ppm * 0.3);
      ctx.beginPath(); ctx.moveTo(-r * 0.28, r * 1.55); ctx.lineTo(-r * 0.22, r * 1.92); ctx.moveTo(r * 0.28, r * 1.55); ctx.lineTo(r * 0.22, r * 1.92); ctx.stroke();
      ctx.fillStyle = '#50352b';
      roundRect(ctx, -r * 0.28, r * 1.88, r * 0.56, r * 0.38, 2); ctx.fill();
      ctx.restore();
    }
  }

  function drawBirds(th, t) {
    if (!route.birds || th.lights) return;
    const { w } = view;
    ctx.save();
    ctx.strokeStyle = rgba(th.tree[0], 0.82);
    ctx.lineWidth = 1.3; ctx.lineCap = 'round';
    for (const f of route.birds) {
      for (let i = 0; i < f.count; i++) {
        const wx = f.x + t * 4.2 + i * 19 + Math.sin(t * 0.4 + i + f.seed) * 6 - (f.x > route.start.x ? 20 : 0);
        const wy = f.y + ((i % 2) ? 7 : -3) + Math.sin(t * 0.7 + i * 1.7 + f.seed) * 3.2;
        const x = scrX(wx), y = scrY(wy);
        if (x < -20 || x > w + 20) continue;
        const span = 5.4 + (i % 3) * 0.9;
        const flap = Math.sin(t * 5.2 + i * 1.4) * 2.4;
        ctx.beginPath();
        ctx.moveTo(x - span, y - flap * 0.5);
        ctx.quadraticCurveTo(x - span * 0.45, y - 2.6 - flap, x, y);
        ctx.quadraticCurveTo(x + span * 0.45, y - 2.6 - flap, x + span, y - flap * 0.5);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------- sky marks */
  function gateLabel(g, idx) {
    return `GATE ${pad2(idx + 1)}  ·  ${Math.round(g.y)} M`;
  }

  function drawGates(th, t) {
    const nextIdx = gates.findIndex(g => g.state === 'pending');
    for (let i = 0; i < gates.length; i++) {
      const g = gates[i];
      const x = scrX(g.x), y = scrY(g.y), R = g.r * view.ppm;
      if (x < -R - 90 || x > view.w + R + 90) continue;
      const active = i === nextIdx;
      if (g.state === 'pending') {
        ctx.save();
        ctx.translate(x, y);
        // soft centre light
        if (active) {
          const cg = ctx.createRadialGradient(0, 0, R * 0.15, 0, 0, R * 1.6);
          cg.addColorStop(0, rgba(th.accent, 0.17)); cg.addColorStop(0.55, rgba(th.accent, 0.05)); cg.addColorStop(1, rgba(th.accent, 0));
          ctx.fillStyle = cg;
          ctx.beginPath(); ctx.arc(0, 0, R * 1.6, 0, TAU); ctx.fill();
        }
        // outer rotating tick ring
        ctx.save();
        ctx.rotate(t * (active ? 0.34 : 0.12) + i);
        ctx.strokeStyle = rgba(active ? th.accent : '#fff3df', active ? 0.62 : 0.24);
        ctx.lineWidth = active ? 2.2 : 1.4;
        ctx.setLineDash([R * 0.2, R * 0.28]);
        ctx.beginPath(); ctx.arc(0, 0, R * 1.13, 0, TAU); ctx.stroke();
        ctx.restore();
        // main ring
        ctx.save();
        if (active) { ctx.shadowColor = th.accent; ctx.shadowBlur = 16; }
        ctx.strokeStyle = active ? th.accent : 'rgba(255,243,223,0.62)';
        ctx.lineWidth = active ? Math.max(3.4, view.ppm * 1.7) : Math.max(1.7, view.ppm * 0.8);
        ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
        ctx.restore();
        // inner ring
        ctx.strokeStyle = active ? 'rgba(255,243,223,0.72)' : 'rgba(255,243,223,0.28)';
        ctx.lineWidth = Math.max(1, view.ppm * 0.45);
        ctx.beginPath(); ctx.arc(0, 0, R - Math.max(4, view.ppm * 2.2), 0, TAU); ctx.stroke();
        // cardinal ticks
        ctx.strokeStyle = active ? th.accent : 'rgba(255,243,223,0.5)';
        ctx.lineWidth = Math.max(1.5, view.ppm * 0.7);
        for (let k = 0; k < 4; k++) {
          const a = k * Math.PI / 2 + Math.PI / 4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * (R - 6), Math.sin(a) * (R - 6));
          ctx.lineTo(Math.cos(a) * (R + 6), Math.sin(a) * (R + 6));
          ctx.stroke();
        }
        // tiny centre reticle
        ctx.strokeStyle = rgba(active ? th.accent : '#fff3df', active ? 0.42 : 0.18);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-5, 0); ctx.lineTo(5, 0); ctx.moveTo(0, -5); ctx.lineTo(0, 5); ctx.stroke();
        ctx.restore();
      } else if (g.fade > 0.01) {
        const a = g.fade;
        const expand = g.result === 'missed' ? 1 - a * 0.24 : 1 + (1 - a) * 0.26;
        ctx.save();
        ctx.globalAlpha = a * (g.result === 'missed' ? 0.7 : 0.85);
        ctx.strokeStyle = g.result === 'missed' ? '#ff9b86' : (g.result === 'perfect' ? th.accent : '#fff3df');
        ctx.lineWidth = g.result === 'perfect' ? 3.4 : 2.2;
        ctx.beginPath(); ctx.arc(x, y, R * expand, 0, TAU); ctx.stroke();
        if (g.result === 'missed') {
          const d = R * 0.28;
          ctx.beginPath(); ctx.moveTo(x - d, y - d); ctx.lineTo(x + d, y + d); ctx.moveTo(x + d, y - d); ctx.lineTo(x - d, y + d); ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  function drawGateLabel(th, t) {
    const i = gates.findIndex(g => g.state === 'pending');
    if (i < 0) return;
    const g = gates[i];
    const x = scrX(g.x), y = scrY(g.y) - g.r * view.ppm - 25;
    if (x < 76 || x > view.w - 76) return;
    const label = gateLabel(g, i);
    ctx.save();
    ctx.font = `700 ${view.w < 600 ? 9 : 10}px "DejaVu Sans Mono", monospace`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(label).width + 22;
    const h = view.w < 600 ? 21 : 23;
    roundRect(ctx, x - tw / 2, y - h / 2, tw, h, h / 2);
    ctx.fillStyle = 'rgba(8,20,29,0.76)';
    ctx.fill();
    ctx.strokeStyle = rgba(th.accent, 0.55);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = th.accent;
    ctx.fillText(label, x, y + 0.5);
    ctx.restore();
  }

  function allGatesResolved() { return gates.length > 0 && gates.every(g => g.state !== 'pending'); }
  function landingAllowedNow(p) {
    if (!p) return false;
    const vy = p.v * Math.sin(p.theta);
    return p.v <= MAX_TOUCH_SPEED && vy >= -MAX_SINK && p.theta >= MIN_TOUCH_PITCH;
  }

  function drawGlidePath(th, t) {
    if (!allGatesResolved() || landing.roll || plane.onGround || !landingRunway) return;
    const rw = landingRunway;
    if (plane.x > rw.x2 + 160) return;
    const reach = 880;
    const ok = landingAllowedNow(plane) && Math.abs(plane.y - (rw.y + PLANE_CENTER_OFFSET + Math.tan(GLIDE_ANGLE) * Math.max(0, rw.x1 - plane.x))) < 55;
    const col = ok ? '#b8f0cd' : '#ffe1a6';
    const yAt = (x) => rw.y + PLANE_CENTER_OFFSET + Math.tan(GLIDE_ANGLE) * (rw.x1 - x);
    ctx.save();
    ctx.strokeStyle = rgba(col, 0.48);
    ctx.lineWidth = Math.max(1.4, view.ppm * 0.7);
    ctx.setLineDash([7, 11]);
    ctx.lineDashOffset = -t * 26;
    ctx.beginPath();
    ctx.moveTo(scrX(rw.x1 - reach), scrY(yAt(rw.x1 - reach)));
    ctx.lineTo(scrX(rw.x1), scrY(yAt(rw.x1)));
    ctx.stroke();
    ctx.setLineDash([]);
    // moving chevrons
    for (let d = 80; d <= reach; d += 86) {
      const px = scrX(rw.x1 - d), py = scrY(yAt(rw.x1 - d));
      if (px < -20 || px > view.w + 20) continue;
      const pulse = 0.45 + 0.4 * (0.5 + 0.5 * Math.sin(t * 3 - d * 0.05));
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(GLIDE_ANGLE);
      ctx.strokeStyle = rgba(col, pulse);
      ctx.lineWidth = Math.max(1.8, view.ppm * 0.8);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(-4, -6); ctx.lineTo(4, 0); ctx.lineTo(-4, 6); ctx.stroke();
      ctx.restore();
    }
    // threshold tick and label
    const tx = scrX(rw.x1), ty = scrY(yAt(rw.x1));
    ctx.strokeStyle = rgba(col, 0.85); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(tx, ty - 9); ctx.lineTo(tx, ty + 9); ctx.stroke();
    const lx = scrX(rw.x1 - 150), ly = scrY(yAt(rw.x1 - 150)) + 22;
    if (lx > 60 && lx < view.w - 60) {
      ctx.font = `700 ${view.w < 600 ? 8.5 : 9.5}px "DejaVu Sans Mono", monospace`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = rgba(col, 0.9);
      ctx.fillText('5° GLIDE PATH', lx, ly);
    }
    ctx.restore();
  }

  /* --------------------------------------------------------------- aircraft */
  function drawAircraftLocal(th, opts) {
    const accent = opts.accent || '#ea7b5c';
    const ink = '#142a35';
    const propA = opts.propAngle || 0;
    const thr = opts.throttle == null ? 0.5 : opts.throttle;

    // propeller disc (behind everything at the nose)
    ctx.save();
    ctx.globalAlpha = 0.5 + 0.5 * thr;
    ctx.fillStyle = 'rgba(255,246,228,0.13)';
    ctx.beginPath(); ctx.ellipse(47.5, 0, 3.4, 21, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,246,228,0.3)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.ellipse(47.5, 0, 3.4, 21, 0, 0, TAU); ctx.stroke();
    ctx.restore();

    ctx.lineJoin = 'round'; ctx.lineCap = 'round';

    // tail fin
    ctx.fillStyle = accent;
    ctx.strokeStyle = ink; ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-42, -2);
    ctx.bezierCurveTo(-44, -9, -46, -17, -44.5, -21);
    ctx.lineTo(-38.5, -20.5);
    ctx.bezierCurveTo(-36.5, -14, -33.5, -7, -29, -3);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // cream flash on fin
    ctx.strokeStyle = 'rgba(255,243,223,0.82)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(-43.6, -15.5); ctx.lineTo(-35.3, -13.2); ctx.stroke();

    // horizontal stabiliser
    ctx.fillStyle = '#e3c9a6'; ctx.strokeStyle = ink; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-48, 1.5); ctx.lineTo(-29, -2.5); ctx.lineTo(-26.5, 1); ctx.lineTo(-45, 4.5);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // wing struts
    ctx.strokeStyle = '#b7a187'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(11, -14); ctx.lineTo(7.5, -2); ctx.moveTo(-8, -14.5); ctx.lineTo(-9.5, -3); ctx.stroke();

    // high wing
    ctx.fillStyle = '#f7e6c9';
    ctx.beginPath();
    ctx.moveTo(-22, -16.5);
    ctx.bezierCurveTo(-12, -21.8, 9, -23.4, 22, -20.2);
    ctx.bezierCurveTo(26, -19.4, 27, -15.4, 23, -14.2);
    ctx.lineTo(-9, -13.3);
    ctx.bezierCurveTo(-15, -13.5, -19.5, -14.8, -22, -16.5);
    ctx.closePath();
    const wg = ctx.createLinearGradient(0, -23, 0, -12);
    wg.addColorStop(0, '#fff8ea'); wg.addColorStop(1, '#e3c9a7');
    ctx.fillStyle = wg; ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 1.7; ctx.stroke();
    // coral wingtip band
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-22, -16.5);
    ctx.bezierCurveTo(-12, -21.8, 9, -23.4, 22, -20.2);
    ctx.bezierCurveTo(26, -19.4, 27, -15.4, 23, -14.2);
    ctx.lineTo(-9, -13.3);
    ctx.bezierCurveTo(-15, -13.5, -19.5, -14.8, -22, -16.5);
    ctx.closePath(); ctx.clip();
    ctx.fillStyle = accent; ctx.fillRect(17, -26, 12, 16);
    ctx.fillStyle = 'rgba(255,243,223,0.55)'; ctx.fillRect(15.1, -26, 1.4, 16);
    ctx.restore();

    // fuselage
    const body = new Path2D();
    body.moveTo(-43, 0);
    body.bezierCurveTo(-41, -6, -32, -10.2, -22, -11.2);
    body.lineTo(6, -13);
    body.bezierCurveTo(22, -14.2, 36, -10.2, 43.5, -3.2);
    body.bezierCurveTo(45.5, -1.2, 45.5, 3.2, 42.5, 5.2);
    body.bezierCurveTo(34, 11, 16, 12, -2, 11);
    body.bezierCurveTo(-17, 10.2, -33, 8.2, -43, 4);
    body.closePath();
    const bg = ctx.createLinearGradient(0, -13, 0, 12);
    bg.addColorStop(0, '#fff8ea'); bg.addColorStop(0.45, '#f3e2c8'); bg.addColorStop(1, '#c9b294');
    ctx.fillStyle = bg; ctx.fill(body);
    // stripes clipped to fuselage
    ctx.save();
    ctx.clip(body);
    ctx.fillStyle = accent; ctx.fillRect(-50, 2.6, 100, 3.7);
    ctx.fillStyle = 'rgba(20,45,58,0.62)'; ctx.fillRect(-50, 1.3, 100, 1.1);
    ctx.fillStyle = 'rgba(20,45,58,0.9)'; ctx.fillRect(35.6, -16, 2.7, 34);
    ctx.fillStyle = 'rgba(255,243,223,0.42)'; ctx.fillRect(38.3, -16, 1.1, 34);
    // soft underbelly shading
    const sh = ctx.createLinearGradient(0, 5, 0, 12);
    sh.addColorStop(0, 'rgba(38,42,48,0)'); sh.addColorStop(1, 'rgba(38,42,48,0.28)');
    ctx.fillStyle = sh; ctx.fillRect(-50, 4, 100, 12);
    ctx.restore();
    ctx.strokeStyle = ink; ctx.lineWidth = 1.9; ctx.stroke(body);

    // cabin windows
    const winGrad = ctx.createLinearGradient(0, -10, 0, -2);
    winGrad.addColorStop(0, '#2f566a'); winGrad.addColorStop(0.5, '#183747'); winGrad.addColorStop(1, '#102734');
    ctx.fillStyle = winGrad;
    roundRect(ctx, -17, -9.3, 12.5, 6.4, 2.6); ctx.fill();
    roundRect(ctx, -2.2, -10.1, 15.2, 7, 2.8); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 1.1;
    roundRect(ctx, -17, -9.3, 12.5, 6.4, 2.6); ctx.stroke();
    roundRect(ctx, -2.2, -10.1, 15.2, 7, 2.8); ctx.stroke();
    // glass glints
    ctx.strokeStyle = 'rgba(186,224,240,0.55)'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(-15, -7.8); ctx.lineTo(-8.2, -7.8); ctx.moveTo(-0.2, -8.5); ctx.lineTo(7.4, -8.5); ctx.stroke();
    // tiny pilot silhouette
    ctx.fillStyle = 'rgba(7,19,28,0.85)';
    ctx.beginPath(); ctx.arc(8.2, -5.6, 1.8, 0, TAU); ctx.fill();
    ctx.fillRect(6, -4, 4.6, 2.6);

    // exhaust stub & cowl detail
    ctx.fillStyle = '#3a444b';
    roundRect(ctx, 29, 8.3, 7, 2.6, 1.2); ctx.fill();
    ctx.fillStyle = 'rgba(255,243,223,0.75)';
    ctx.beginPath(); ctx.arc(42.6, -1.5, 1.1, 0, TAU); ctx.fill();

    // landing gear
    ctx.strokeStyle = '#5c5b58'; ctx.lineWidth = 2.3;
    ctx.beginPath(); ctx.moveTo(3, 8.5); ctx.lineTo(1.5, 22.2); ctx.moveTo(14.5, 7.5); ctx.lineTo(11.5, 22.2); ctx.stroke();
    ctx.strokeStyle = '#3a3d40'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-43, 4.5); ctx.lineTo(-46, 20.6); ctx.stroke();
    const wheel = (x, y, r) => {
      ctx.fillStyle = '#18232b'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ead9bb'; ctx.beginPath(); ctx.arc(x, y, r * 0.42, 0, TAU); ctx.fill();
      ctx.fillStyle = '#44515a'; ctx.beginPath(); ctx.arc(x, y, r * 0.16, 0, TAU); ctx.fill();
    };
    wheel(11.5, 23.1, 5.1);
    wheel(1.6, 23.1, 5.2);
    wheel(-46, 22.1, 3.2);

    // spinner + propeller blades
    ctx.save();
    ctx.strokeStyle = 'rgba(24,38,46,0.82)'; ctx.lineWidth = 2.3;
    const bx = Math.sin(propA) * 2.6, by = -Math.cos(propA) * 20.5;
    ctx.beginPath(); ctx.moveTo(48 + bx, by); ctx.lineTo(48 - bx, -by); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = accent; ctx.strokeStyle = ink; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(43.5, -3.4); ctx.bezierCurveTo(48, -3, 52.5, -1.2, 53.5, 0); ctx.bezierCurveTo(52.5, 1.2, 48, 3, 43.5, 3.4); ctx.closePath(); ctx.fill(); ctx.stroke();

    // nav lights
    if (opts.navLights) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const glowDot = (x, y, col, r) => {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, col); g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      };
      glowDot(23.5, -20, '#ffd27d', 8);
      glowDot(-45.5, -21, '#ff806a', 6);
      glowDot(41, 3, '#fff6dc', 7);
      ctx.restore();
    }
  }

  function drawAircraft(th, opts) {
    const s = opts.scale;
    ctx.save();
    ctx.translate(opts.x, opts.y);
    ctx.rotate(-opts.theta);
    ctx.scale(s, s);
    drawAircraftLocal(th, opts);
    ctx.restore();
  }

  function renderPlane(th, t) {
    if (!plane || plane.dead) return;
    const { ppm, w, h } = view;
    const scale = clamp(ppm * SPRITE_SCALE_AT, 0.66, 0.94);
    const tx = scrX(plane.x), ty = scrY(plane.y);
    const cy = ty - GEAR_CENTER * scale * Math.cos(plane.theta) * 0.985;
    // ground shadow
    if (!plane.onGround) {
      const gy = plane.y - Math.max(terrainAt(route, plane.x), 0);
      if (gy > 0) {
        const ground = Math.max(terrainAt(route, plane.x), 0);
        const sy0 = scrY(ground) + 2;
        const a = clamp(0.24 - gy / 420, 0.035, 0.22);
        ctx.save();
        ctx.fillStyle = `rgba(4,12,18,${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(tx + Math.min(90, gy * 0.34 * ppm), sy0, 36 * scale * (1 + gy / 380), 4.8 * scale, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
    // landing light cone at night/storm
    if (th.lights) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const dir = plane.theta;
      const L = 190 * scale + 40;
      const ex = tx + 36 * scale + Math.cos(dir) * L, ey = cy - Math.sin(dir) * L;
      const spread = 0.11;
      const x1 = tx + 36 * scale + Math.cos(dir - spread) * L, y1 = cy - Math.sin(dir - spread) * L;
      const x2 = tx + 36 * scale + Math.cos(dir + spread) * L, y2 = cy - Math.sin(dir + spread) * L;
      const lg = ctx.createLinearGradient(tx + 36 * scale, cy, ex, ey);
      lg.addColorStop(0, 'rgba(255,238,190,0.22)'); lg.addColorStop(1, 'rgba(255,238,190,0)');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.moveTo(tx + 36 * scale, cy); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // vapour trail points
    if (plane.vapors && plane.vapors.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < plane.vapors.length; i++) {
        const a = plane.vapors[i - 1], b = plane.vapors[i];
        if (a.life <= 0 || b.life <= 0) continue;
        ctx.strokeStyle = rgba('#fff6e6', 0.3 * Math.min(a.life, b.life));
        ctx.lineWidth = (0.6 + 1.6 * a.life) * scale;
        ctx.beginPath(); ctx.moveTo(scrX(a.x), scrY(a.y)); ctx.lineTo(scrX(b.x), scrY(b.y)); ctx.stroke();
      }
      ctx.restore();
    }
    drawAircraft(th, {
      x: tx, y: cy, theta: plane.theta, scale,
      throttle: plane.throttle, propAngle: plane.prop, navLights: th.lights,
      accent: th.accent
    });
  }

  /* ------------------------------------------------------------- particles */
  function spawnBurst(x, y, color, n, power) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, sp = (0.25 + Math.random() * 0.9) * power;
      particles.push({
        x, y, vx: Math.cos(a) * sp * 140, vy: Math.sin(a) * sp * 140 - 30,
        life: 0.55 + Math.random() * 0.55, maxLife: 1, size: 1.4 + Math.random() * 2.6,
        color, kind: 'spark', gravity: 90, drag: 1.6
      });
    }
  }
  function spawnSmoke(x, y, n, strength) {
    for (let i = 0; i < n; i++) {
      particles.push({
        x: x + (Math.random() - 0.5) * 22, y: y + (Math.random() - 0.5) * 5,
        vx: -20 - Math.random() * 45 - strength * 15, vy: -8 - Math.random() * 28,
        life: 0.7 + Math.random() * 0.8, maxLife: 1.4, size: 5 + Math.random() * 8,
        color: '235,231,220', kind: 'smoke', gravity: -8, drag: 1.1
      });
    }
  }
  function spawnExplosion(x, y) {
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * TAU, sp = 40 + Math.random() * 300;
      particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
        life: 0.45 + Math.random() * 0.85, maxLife: 1.3, size: 2 + Math.random() * 4.5,
        color: i % 3 === 0 ? '#ffe2a6' : i % 3 === 1 ? '#ff9b5c' : '#3a4850',
        kind: i % 4 === 0 ? 'smoke' : 'spark', gravity: i % 4 === 0 ? -25 : 150, drag: 1.4
      });
    }
    for (let i = 0; i < 14; i++) {
      particles.push({
        x: x + (Math.random() - 0.5) * 36, y: y + (Math.random() - 0.5) * 22,
        vx: (Math.random() - 0.5) * 90, vy: -20 - Math.random() * 80,
        life: 1.2 + Math.random() * 1.2, maxLife: 2.2, size: 11 + Math.random() * 18,
        color: '28,34,38', kind: 'smoke', gravity: -22, drag: 1.0
      });
    }
  }
  function addFloater(x, y, text, color) {
    floaters.push({ x, y, text, color: color || '#fff3df', life: 1.25, maxLife: 1.25 });
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      const dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vy = p.vy * dr + p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === 'smoke') p.size += dt * 9;
    }
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.life -= dt; f.y -= dt * 34;
      if (f.life <= 0) floaters.splice(i, 1);
    }
  }

  function drawParticles() {
    ctx.save();
    for (const p of particles) {
      const a = clamp(p.life / p.maxLife, 0, 1);
      if (p.kind === 'smoke') {
        ctx.fillStyle = `rgba(${p.color},${(a * 0.3).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
      } else {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = p.color; ctx.globalAlpha = a;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.4 + a * 0.7), 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
    for (const f of floaters) {
      const a = clamp(f.life / f.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = Math.min(1, a * 2.2);
      ctx.font = `700 ${view.w < 600 ? 11 : 12}px "DejaVu Sans Mono", monospace`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(6,16,24,0.65)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }

  /* ------------------------------------------------------------- weather fx */
  function makeBolt() {
    const { w, h } = view;
    const x0 = w * (0.18 + Math.random() * 0.55);
    const yEnd = h * (0.38 + Math.random() * 0.16);
    const pts = [[x0, -20]];
    const segs = 8;
    let x = x0, y = -20;
    for (let i = 1; i <= segs; i++) {
      const ny = -20 + (yEnd + 20) * (i / segs);
      x += (Math.random() - 0.5) * 46 + (i === 1 ? 10 : 0);
      y = ny;
      pts.push([x, y]);
    }
    const branchAt = 3 + Math.floor(Math.random() * 3);
    const bx = pts[branchAt][0], by = pts[branchAt][1];
    const branch = [[bx, by], [bx + 34 + Math.random() * 30, by + 30 + Math.random() * 20], [bx + 60 + Math.random() * 30, by + 72 + Math.random() * 24]];
    return { main: pts, branch };
  }

  function tickWeatherFx(dt, th) {
    if (th.rain) {
      lightningTimer -= dt;
      if (lightningTimer <= 0) {
        lightningTimer = 4.5 + Math.random() * 6.5;
        flash = 1;
        lightningBolt = makeBolt();
        if (state !== 'menu') Sound.thunder();
      }
    }
    if (flash > 0) flash = Math.max(0, flash - dt * 3.3);
  }

  function drawRain(t) {
    if (!world || !world.rainDrops.length) return;
    const { w, h } = view;
    const drops = world.rainDrops;
    const n = w < 600 ? 100 : drops.length;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const p = drops[i];
      const x = mod(p.x * (w + 180) - t * p.speed * 0.3, w + 180) - 90;
      const y = mod(p.y * (h + 140) + t * p.speed, h + 140) - 70;
      ctx.strokeStyle = `rgba(216,233,240,${p.alpha.toFixed(3)})`;
      ctx.lineWidth = p.w;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - p.len * 0.31, y + p.len); ctx.stroke();
    }
    ctx.restore();
  }

  function drawFireflies(t) {
    if (!world || !world.fireflies.length) return;
    const { w, h } = view;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of world.fireflies) {
      const wx = f.x + Math.sin(t * f.speed * 0.5 + f.phase) * 14 + Math.sin(t * 0.2 + f.phase) * 9;
      const wy = f.y + Math.sin(t * f.speed + f.phase * 1.7) * 3.4;
      const px = scrX(wx), py = scrY(wy);
      if (px < -20 || px > w + 20 || py < -20 || py > h + 20) continue;
      const pulse = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * f.speed * 2.1 + f.phase), 2);
      const g = ctx.createRadialGradient(px, py, 0, px, py, 9);
      g.addColorStop(0, `rgba(225,255,186,${(0.85 * pulse).toFixed(3)})`);
      g.addColorStop(0.3, `rgba(150,240,186,${(0.3 * pulse).toFixed(3)})`);
      g.addColorStop(1, 'rgba(120,230,190,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px, py, 9, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawLightning() {
    if (flash <= 0.01 || !lightningBolt) return;
    const { w, h } = view;
    ctx.save();
    ctx.globalAlpha = Math.min(1, flash * 1.2);
    ctx.fillStyle = 'rgba(214,232,248,0.26)';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    for (const pass of [0, 1]) {
      ctx.strokeStyle = pass === 0 ? 'rgba(196,226,255,0.35)' : 'rgba(240,248,255,0.95)';
      ctx.lineWidth = pass === 0 ? 7 : 1.8;
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.beginPath();
      lightningBolt.main.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.stroke();
      ctx.beginPath();
      lightningBolt.branch.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawAtmosphere(th, t) {
    const { w, h } = view;
    if (th.fog) {
      ctx.fillStyle = th.fog;
      ctx.fillRect(0, 0, w, h);
    }
    if (th.rain) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(13,23,31,0.28)');
      g.addColorStop(0.32, 'rgba(22,36,45,0.06)');
      g.addColorStop(0.78, 'rgba(26,40,46,0.03)');
      g.addColorStop(1, 'rgba(20,32,38,0.26)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
  }

  function drawWeather(th, t) {
    if (th.rain) drawRain(t);
    if (th.rain) drawLightning();
    if (route.fireflies && th.stars) drawFireflies(t);
  }

  /* -------------------------------------------------------- next-mark pointer */
  function drawPointers(th, t) {
    if (state === 'menu') return;
    const { w, h } = view;
    const nextGate = gates.find(g => g.state === 'pending');
    let tx, ty, label, color;
    if (nextGate) {
      tx = scrX(nextGate.x); ty = scrY(nextGate.y);
      const idx = gates.indexOf(nextGate);
      label = `GATE ${pad2(idx + 1)} · ${fmtDist(nextGate.x - plane.x)}`;
      color = th.accent;
    } else if (landingRunway && !landing.roll && !plane.onGround) {
      tx = scrX(landingRunway.x1); ty = scrY(landingRunway.y + 24);
      label = `${landingRunway.name.toUpperCase()} · ${fmtDist(landingRunway.x1 - plane.x)}`;
      color = landingAllowedNow(plane) ? '#b8f0cd' : '#ffe1a6';
    } else return;
    if (tx <= w - 34) return; // visible, or behind us
    const ax = w - (w < 600 ? 26 : 38), ay = clamp(ty, 190, h - 210);
    const pulse = 0.72 + 0.28 * Math.sin(t * 5);
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.translate(ax, ay);
    ctx.fillStyle = rgba(color, 0.95);
    ctx.strokeStyle = 'rgba(8,20,29,0.85)'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-8, -10); ctx.lineTo(4, 0); ctx.lineTo(-8, 10); ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(-7, -8); ctx.lineTo(3, 0); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill();
    ctx.restore();
    // label pill to the left of the arrow
    ctx.save();
    ctx.font = `700 ${w < 600 ? 8.5 : 9.5}px "DejaVu Sans Mono", monospace`;
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(label).width + 18;
    const px = ax - 20 - tw, py = ay - 11;
    roundRect(ctx, px, py, tw, 22, 11);
    ctx.fillStyle = 'rgba(8,20,29,0.72)'; ctx.fill();
    ctx.strokeStyle = rgba(color, 0.4); ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillText(label, px + tw - 9, ay + 0.5);
    ctx.restore();
  }

  /* ------------------------------------------------------------ scene render */
  function renderScene(t, dt, isMenu) {
    const { w, h, dpr } = view;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const horizonY = horizonScreenY();
    drawSky(theme, t, horizonY);
    drawCloudLayer('far', t, horizonY);
    drawDistantMountains(theme, horizonY);
    drawHaze(theme, horizonY);
    drawCloudLayer('mid', t, horizonY);

    drawTerrainAndWater(theme, t);
    drawTrees(theme);
    drawRunways(theme, t);
    drawFeatures(theme, t);
    drawBoats(theme, t);
    if (!isMenu) drawGlidePath(theme, t);
    drawBalloons(theme, t);
    drawBirds(theme, t);
    if (!isMenu) {
      drawGates(theme, t);
      renderPlane(theme, t);
    } else {
      renderAttractCraft(theme, t);
    }
    drawParticles();
    drawCloudLayer('front', t, horizonY);
    drawAtmosphere(theme, t);
    drawWeather(theme, t);
    if (!isMenu) {
      drawGateLabel(theme, t);
      drawPointers(theme, t);
    }
  }

  function renderAttractCraft(th, t) {
    const { ppm, w, h } = view;
    const scale = clamp(ppm * 0.47, 0.7, 0.98);
    const px = scrX(attract.x), py = scrY(attract.y);
    // faint shadow on sea/land
    const gY = Math.max(terrainAt(route, attract.x), 0);
    const gy = scrY(gY) + 2;
    if (gy > 0 && gy < h + 20) {
      ctx.save();
      ctx.fillStyle = 'rgba(4,12,18,0.12)';
      ctx.beginPath(); ctx.ellipse(px + 28, gy, 36 * scale, 4.5 * scale, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    // soft vapour ribbon
    ctx.save();
    ctx.strokeStyle = 'rgba(255,246,230,0.22)';
    ctx.lineWidth = 2 * scale; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let k = 0; k < 16; k++) {
      const wx = attract.x - 16 - k * 7;
      const wy = attract.y + 5.5 + Math.sin(t * 0.9 - k * 0.3) * 0.35 - k * 0.1;
      const qx = scrX(wx), qy = scrY(wy);
      if (k === 0) ctx.moveTo(qx, qy); else ctx.lineTo(qx, qy);
    }
    ctx.stroke();
    ctx.restore();
    drawAircraft(th, {
      x: px, y: py, theta: attract.theta, scale,
      throttle: 0.6, propAngle: attract.prop, navLights: th.lights, accent: th.accent
    });
  }

  /* ----------------------------------------------------------- mission logic */
  function createPlane(r) {
    const s = r.start;
    const p = {
      x: s.x, y: s.y, theta: s.theta || 0, v: s.v || 0, throttle: s.throttle || 0,
      omega: 0, onGround: s.mode === 'ground', dead: false, prop: Math.random() * 6,
      vapors: [], vaporT: 0, stayedGround: s.mode === 'ground'
    };
    if (p.onGround) {
      const rw = runwayAt(r, s.x);
      if (rw) p.y = rw.y;
    }
    return p;
  }

  function clearInputs() {
    keys.clear();
    input.up = input.down = input.left = input.right = false;
    input.touchUp = input.touchDown = false;
    input.throttleDragging = false;
    dom.touchUp.classList.remove('is-down');
    dom.touchDown.classList.remove('is-down');
  }

  function applyThemeVars(th) {
    const root = document.documentElement.style;
    root.setProperty('--accent', th.accent);
    root.setProperty('--accent-deep', th.accentDeep);
    root.setProperty('--gold', th.hub);
  }

  function hideOverlays() {
    dom.overlayPause.hidden = true;
    dom.overlayCrash.hidden = true;
    dom.overlayResult.hidden = true;
    dom.hudAlert && dom.hudAlert.classList.remove('is-on');
  }

  function anchorFraction() {
    return isTouchUI() ? 0.35 : 0.37;
  }

  function cameraTargetsForPlane(p) {
    const frac = lerp(0.64, 0.42, smoothstep(28, 175, p.y));
    const cap = (0.4 * view.h) / view.ppm;
    const ty = Math.min(p.y + (frac - 0.5) * view.h / view.ppm, cap);
    return { x: p.x - (view.w * anchorFraction()) / view.ppm, y: ty };
  }

  function snapCamera() {
    const t = cameraTargetsForPlane(plane);
    cam.x = t.x; cam.y = t.y; cam.ready = true;
  }

  function beginRoute(idx, opts) {
    opts = opts || {};
    hideOverlays();
    selectedRoute = idx;
    route = ROUTES[idx];
    theme = THEMES[route.theme];
    world = getWorld(route);
    applyThemeVars(theme);
    gates = route.gates.map((g, i) => ({ ...g, index: i, state: 'pending', result: null, fade: 0 }));
    runways = route.runways;
    landingRunway = runways.find(r => r.landing);
    particles = []; floaters = [];
    shake = 0; flash = 0; lightningTimer = theme.rain ? 2.2 + Math.random() * 2.5 : 7;
    lightningBolt = null;
    landing = { roll: false, sink: null, speed: null, grade: null, touchX: null, dustT: 0 };
    snapshot = null;
    missionTime = 0;
    resultData = null; resultDelay = 0; resultShown = false;
    crashInfo = null; crashTimer = 0; crashOverlayShown = false;
    plane = createPlane(route);
    input.throttle = plane.throttle;
    input.throttleDragging = false;
    clearInputs();
    if (opts.snapshot) {
      const s = opts.snapshot;
      plane.x = s.x; plane.y = s.y; plane.theta = s.theta; plane.v = s.v; plane.throttle = s.throttle;
      plane.onGround = false; plane.stayedGround = false;
      input.throttle = s.throttle;
      missionTime = s.time;
      snapshot = { ...s, results: s.results.map(r => ({ ...r })) };
      s.results.forEach((r, i) => { if (gates[i]) { gates[i].state = r.state; gates[i].result = r.result; gates[i].fade = 0; } });
    }
    updatePpm();
    state = 'flying';
    app.dataset.state = 'flying';
    dom.hud.setAttribute('aria-hidden', 'false');
    snapCamera();
    setupMissionUi();
    dom.landingCard.hidden = true;
    showCoach();
    updateHud(true);
    refreshPlan();
    Sound.init(); Sound.resume(); Sound.setActive(true);
    lastNow = performance.now();
    accumulator = 0;
  }

  function makeSnapshotAfterGate(g) {
    const nx = g.x + 96;
    return {
      x: nx,
      y: Math.max(g.y - PLANE_CENTER_OFFSET, terrainAt(route, nx) + 44),
      theta: 0, v: 50, throttle: 0.56, time: missionTime,
      resolved: gates.findIndex(q => q === g) + 1,
      results: gates.map(q => ({ state: q.state, result: q.result }))
    };
  }

  function coachRemaining() {
    return coachActive && coachTimer > 0;
  }

  function stepFlight(dt) {
    missionTime += dt;
    if (coachActive) {
      coachTimer -= dt;
      if (coachTimer <= 0) hideCoach();
    }
    guidePulse += dt;

    const pitchIn = clamp((input.up ? 1 : 0) - (input.down ? 1 : 0) + (input.touchUp ? 1 : 0) - (input.touchDown ? 1 : 0), -1, 1);

    if (!landing.roll && !input.throttleDragging) {
      if (input.right) input.throttle += THROTTLE_RATE * dt;
      if (input.left) input.throttle -= THROTTLE_RATE * dt;
      input.throttle = clamp(input.throttle, 0, 1);
    }
    if (!landing.roll) plane.throttle = clamp(input.throttle, 0, 1);
    plane.prop += dt * (7 + plane.throttle * 42 + plane.v * 0.22);

    if (plane.onGround) updateGround(dt, pitchIn);
    else updateAir(dt, pitchIn);

    // fade passed-ring ghosts
    for (const g of gates) if (g.state !== 'pending' && g.fade > 0) g.fade = Math.max(0, g.fade - dt * 1.45);

    // vapour trail
    if (!plane.onGround && !plane.dead) {
      plane.vaporT -= dt;
      if (plane.vaporT <= 0) {
        plane.vaporT = 0.045;
        plane.vapors.push({ x: plane.x - 10, y: plane.y + 5.2, life: 1 });
        if (plane.vapors.length > 34) plane.vapors.shift();
      }
    }
    for (let i = plane.vapors.length - 1; i >= 0; i--) {
      plane.vapors[i].life -= dt / 1.7;
      if (plane.vapors[i].life <= 0) plane.vapors.splice(i, 1);
    }

    if (state !== 'flying') return;

    // gate resolution
    if (!plane.onGround) {
      const centerY = plane.y + PLANE_CENTER_OFFSET;
      for (let i = 0; i < gates.length; i++) {
        const g = gates[i];
        if (g.state !== 'pending') continue;
        if (plane.x >= g.x) resolveGate(g, i, centerY);
      }
    }

    if (state !== 'flying') return;

    // overshoot and world-end guards
    if (landingRunway && allGatesResolved() && !plane.onGround && plane.x > landingRunway.x2 + 95 && !landing.roll) {
      fail('Overshot the strip', 'You sailed right past the runway, so the approach has to be flown again. Pick up the next check from your last sky mark.', 'Keep the 5° glide path in mind — the chevrons lead straight to the numbers.', false);
      return;
    }
    const lastX = route.profile[route.profile.length - 1][0];
    if (plane.x > lastX + 160) {
      fail('Lost over the cape', 'The coast slipped away behind you before the strip came into view.', 'Follow the flight plan at the top of the screen.', false);
    }
  }

  function updateGround(dt, pitchIn) {
    const rw = runwayAt(route, plane.x);
    if (landing.roll) {
      plane.throttle += (0 - plane.throttle) * Math.min(1, dt * 4);
      input.throttle = plane.throttle;
      const decel = 5.4 + 0.00055 * plane.v * plane.v;
      plane.v = Math.max(0, plane.v - decel * dt);
      plane.theta += (0.012 - plane.theta) * Math.min(1, dt * 3.2);
      plane.x += plane.v * Math.cos(plane.theta) * dt;
      plane.y = rw ? rw.y : terrainAt(route, plane.x);
      // tyre smoke while the brakes bite
      if (plane.v > 13) {
        landing.dustT -= dt;
        if (landing.dustT <= 0) {
          landing.dustT = 0.055;
          spawnSmoke(scrX(plane.x) + 2, scrY(rw ? rw.y : plane.y) - 2, 1, clamp(plane.v / 40, 0.2, 1));
        }
      }
      if (!rw || plane.x > rw.x2 - 10) {
        fail('Ran off the end of the strip', 'The brakes did their best, but she carried too much speed onto the grass.', 'Touch down gently near the numbers and let the autobrake do the rest.', true);
        return;
      }
      if (plane.v < 1.4) finishLanding();
      return;
    }

    // take-off roll / taxi
    const engine = MAX_THRUST * plane.throttle;
    const drag = DRAG_K * plane.v * plane.v + FIXED_DRAG;
    let accel = engine - drag;
    if (plane.v > 0.05) accel -= 0.22;
    if (engine < 0.35 && plane.v < 0.5) { plane.v = 0; accel = 0; }
    plane.v = Math.max(0, plane.v + accel * dt);

    let targetTheta = 0;
    if (pitchIn > 0.12 && plane.v > 23) targetTheta = (plane.v >= ROTATE_SPEED ? 0.2 : 0.065) * pitchIn;
    if (pitchIn < -0.12) targetTheta = 0;
    plane.theta += (targetTheta - plane.theta) * Math.min(1, dt * 2.8);
    if (plane.theta < 0) plane.theta = 0;

    plane.x += plane.v * Math.cos(plane.theta) * dt;
    plane.y = rw ? rw.y : terrainAt(route, plane.x);

    if (pitchIn > 0.12 && plane.v >= ROTATE_SPEED && plane.theta > 0.108) {
      plane.onGround = false;
      plane.theta = Math.max(0.118, plane.theta);
      plane.omega = 0.16;
      plane.y += 0.4;
      plane.stayedGround = false;
      Sound.chime('liftoff');
      toast('Airborne', 'Positive rate · climb for the first sky mark', 'good');
      hideCoach();
      return;
    }
    if (!rw || plane.x > rw.x2 - 6) {
      if (plane.v > 3) fail('Ran out of runway', 'She never got light enough to fly. Keep the throttle wide open and ease back at 110 km/h.', 'Hold → / D for full throttle, then hold ↑ / W (or the Climb button) once you pass 110 km/h.', true);
      else plane.x = Math.min(plane.x, rw ? rw.x2 - 6 : plane.x);
    }
  }

  function updateAir(dt, pitchIn) {
    const v = plane.v;
    const authority = clamp((v - 8) / (STALL_SPEED - 8), 0.14, 1);
    let omegaTarget;
    if (Math.abs(pitchIn) < 0.05) omegaTarget = -plane.theta * 0.62 * authority;
    else omegaTarget = pitchIn * PITCH_RATE * authority;
    if (v < STALL_SPEED) omegaTarget -= ((STALL_SPEED - v) / STALL_SPEED) * 1.1;

    if (route.turbulence > 0) {
      const n = Math.sin(missionTime * 2.1 + 0.3) * 0.6 + Math.sin(missionTime * 3.7 + 1.2) * 0.4;
      plane.y += n * route.turbulence * 0.42 * dt;
    }

    plane.omega += (omegaTarget - plane.omega) * Math.min(1, dt * 8);
    plane.theta += plane.omega * dt;
    if (plane.theta > 1.18) { plane.theta = 1.18; plane.omega = Math.min(0, plane.omega) * 0.2; }
    if (plane.theta < -1.18) { plane.theta = -1.18; plane.omega = Math.max(0, plane.omega) * 0.2; }

    const thrust = MAX_THRUST * plane.throttle * (v > 92 ? 0.35 : 1);
    const drag = DRAG_K * v * v + FIXED_DRAG;
    plane.v = clamp(v + (thrust - drag - G * Math.sin(plane.theta)) * dt, 0, MAX_SPEED + 4);

    const wind = route.wind + route.gust * Math.sin(missionTime * 0.61 + 0.9);
    plane.x += (plane.v * Math.cos(plane.theta) + wind) * dt;
    plane.y += plane.v * Math.sin(plane.theta) * dt;

    // soft ceiling
    if (plane.y > 560) {
      plane.y = 560;
      if (plane.theta > 0) { plane.theta *= 0.9; plane.omega = Math.min(plane.omega, 0); }
    }

    const ground = terrainAt(route, plane.x);
    const surface = Math.max(ground, 0);
    if (plane.y <= surface + 0.16) {
      const rw = runwayAt(route, plane.x);
      if (rw && rw.landing) {
        handleRunwayContact(rw);
      } else if (rw && !rw.landing) {
        fail('Wrong strip', `That is ${rw.name} — departures only. The mail is waiting at ${landingRunway.name}.`, `Follow the sky marks to ${landingRunway.name} and land there.`, true);
      } else if (landingRunway && plane.x < landingRunway.x1 && plane.x > landingRunway.x1 - 135) {
        fail('Came up short of the strip', 'She clipped the grass just before the numbers.', 'Hold the 5° glide path a little longer and carry a touch more power over the threshold.', true);
      } else if (ground <= 0) {
        fail('Ditched in the sea', 'The cold water got her before the strip did.', 'Watch the descent rate and keep the nose up — the glide path leads to dry tarmac.', true);
      } else {
        fail('Clipped the ridge', 'The cape rose up faster than you could climb.', 'Keep an eye on the horizon and pull up early. The sky marks sit well clear of the hills.', true);
      }
    }
  }

  function handleRunwayContact(rw) {
    const sink = -plane.v * Math.sin(plane.theta);
    const speed = plane.v;
    if (plane.x < rw.x1 + 4) {
      fail('Touched down shy of the threshold', 'The wheels kissed the grass before the numbers.', 'Carry a little more power over the threshold and aim for the piano keys.', true);
    } else if (plane.x > rw.x2 - 26) {
      fail('Touched down too long', 'There was not enough strip left to stop.', 'Aim for the touchdown blocks just past the numbers.', true);
    } else if (sink > MAX_SINK) {
      fail('Hard landing', `You arrived at ${sink.toFixed(1)} m/s — the old kite can take ${MAX_SINK} m/s, no more.`, 'Start the flare earlier: ease the nose up just before the numbers and let her settle.', true);
    } else if (speed > MAX_TOUCH_SPEED) {
      fail('Too fast for the strip', `You crossed the numbers at ${Math.round(speed * 3.6)} km/h. She needs to be under ${Math.round(MAX_TOUCH_SPEED * 3.6)} km/h.`, 'Ease the throttle back on the glide path and let drag do the work.', true);
    } else if (plane.theta < MIN_TOUCH_PITCH) {
      fail('Nosewheel first', 'She landed nose-low and the gear could not take it.', 'Hold the nose up through the flare — let the main wheels touch first.', true);
    } else {
      touchdown(rw, sink, speed);
    }
  }

  function gradeFor(sink) {
    if (sink < 1.8) return 'Butter';
    if (sink < 3.6) return 'Smooth';
    if (sink < 5.8) return 'Firm';
    return 'Heavy';
  }

  function touchdown(rw, sink, speed) {
    plane.onGround = true;
    plane.y = rw.y;
    plane.theta = Math.max(0.02, Math.min(plane.theta, 0.2));
    plane.omega = 0;
    landing.roll = true;
    landing.sink = Math.max(0, sink);
    landing.speed = speed;
    landing.grade = gradeFor(Math.max(0, sink));
    landing.touchX = plane.x;
    landing.dustT = 0;
    input.throttle = 0;
    hideCoach();
    dom.landingCard.hidden = true;
    spawnSmoke(scrX(plane.x) + 2, scrY(rw.y) - 2, 12, clamp(speed / 42, 0.35, 1));
    addFloater(scrX(plane.x), scrY(rw.y) - 72, `${landing.grade.toUpperCase()} · ${Math.max(0, sink).toFixed(1)} M/S`, '#c8f4d8');
    Sound.chime('landing');
    toast('Touchdown', `${landing.grade} landing · autobrake on`, 'good', true);
  }

  function finishLanding() {
    const perfect = gates.filter(g => g.result === 'perfect').length;
    const good = gates.filter(g => g.result === 'good').length;
    const missed = gates.filter(g => g.result === 'missed').length;
    const hit = perfect + good;
    const gateScore = perfect * 150 + good * 100;
    const gradeBonus = { Butter: 250, Smooth: 180, Firm: 100, Heavy: 40 }[landing.grade] || 40;
    const speedBonus = landing.speed <= 51 ? 60 : 20;
    const landingScore = 300 + gradeBonus + speedBonus;
    const timeBonus = Math.max(0, Math.round((route.parTime - missionTime) * 5));
    const total = gateScore + landingScore + timeBonus;
    let stars = 1;
    if (missed === 0 && perfect >= 3 && landing.grade !== 'Heavy') stars = 3;
    else if (missed <= 1) stars = 2;
    const prev = save[route.id] || { stars: 0, score: 0, time: Infinity };
    const isBest = total > prev.score;
    const bestTime = missionTime < prev.time;
    save[route.id] = {
      stars: Math.max(prev.stars || 0, stars),
      score: Math.max(prev.score || 0, total),
      time: Math.min(prev.time == null ? Infinity : prev.time, missionTime),
      grade: landing.grade
    };
    if (Number.isFinite(save[route.id].time) === false) save[route.id].time = missionTime;
    writeSave();
    updateMenuProgress();

    resultData = { perfect, good, missed, hit, landed: total, gateScore, landingScore, timeBonus, total, stars, isBest, bestTime, grade: landing.grade, sink: landing.sink, speed: landing.speed, time: missionTime };
    state = 'complete';
    app.dataset.state = 'complete';
    resultDelay = 0.42; resultShown = false;
    Sound.setActive(false); Sound.chime('complete');
    input.throttle = 0;
    // populate sheet now, reveal shortly
    dom.resultSub.textContent = `${route.name} · ${landingRunway.name}`;
    dom.statGates.textContent = `${hit} / ${gates.length}`;
    dom.statLanding.textContent = landing.grade;
    dom.statTime.textContent = fmtTime(missionTime);
    dom.statScore.textContent = total.toLocaleString('en-US');
    const notes = [];
    if (timeBonus > 0) notes.push(`+${timeBonus} time bonus`); else notes.push('Par time passed');
    notes.push(isBest ? 'New route best' : `Route best ${prev.score.toLocaleString('en-US')}`);
    dom.resultNote.textContent = notes.join(' · ');
    dom.resultStars.innerHTML = [0, 1, 2].map(i => `<span class="star ${i < stars ? 'is-on' : ''}"><svg viewBox="0 0 24 24"><path fill="currentColor" d="m12 2.6 2.86 5.9 6.5.9-4.73 4.56 1.15 6.44L12 17.3l-5.78 3.1 1.15-6.44L2.64 9.4l6.5-.9L12 2.6Z"/></svg></span>`).join('');
    const nextIdx = selectedRoute + 1;
    if (nextIdx < ROUTES.length) {
      dom.resultNext.textContent = `Next: ${ROUTES[nextIdx].name}`;
      dom.resultNext.hidden = false;
      dom.resultQuit.hidden = false;
    } else {
      dom.resultNext.textContent = 'Back to hangar';
      dom.resultNext.hidden = false;
      dom.resultQuit.hidden = true;
    }
    dom.resultAgain.hidden = false;
    dom.hudAlert.classList.remove('is-on');
  }

  function fail(title, reason, tip, explode) {
    if (state !== 'flying') return;
    state = 'crashed';
    app.dataset.state = 'crashed';
    crashInfo = { title, reason, tip, explode: !!explode };
    crashTimer = explode ? 0.8 : 0.28;
    crashOverlayShown = false;
    clearInputs();
    plane.dead = true;
    landing.roll = false;
    hideCoach();
    dom.landingCard.hidden = true;
    dom.hudAlert.classList.remove('is-on');
    Sound.setActive(false);
    if (explode) {
      const px = scrX(plane.x), py = scrY(plane.y) - GEAR_CENTER * clamp(view.ppm * SPRITE_SCALE_AT, 0.66, 0.94);
      spawnExplosion(px, py);
      shake = 20;
      Sound.crash();
    } else {
      shake = 3;
    }
  }

  function resolveGate(g, i, centerY) {
    const dy = Math.abs(centerY - g.y);
    if (dy <= g.r + 1.5) {
      g.result = dy <= g.r * 0.42 ? 'perfect' : 'good';
      g.state = 'hit';
      g.fade = 1;
      const perfect = g.result === 'perfect';
      spawnBurst(scrX(g.x), scrY(g.y), perfect ? '#ffe0b0' : '#fff3df', perfect ? 34 : 22, perfect ? 1.15 : 0.85);
      if (perfect) spawnBurst(scrX(g.x), scrY(g.y), theme.accent, 16, 0.7);
      addFloater(scrX(g.x), scrY(g.y - g.r - 12), perfect ? 'PERFECT +150' : 'SKY MARK +100', perfect ? '#ffe3b8' : '#fff3df');
      Sound.chime('gate');
      toast(perfect ? 'Perfect sky mark' : 'Sky mark cleared', `${perfect ? '+150' : '+100'} · Gate ${pad2(i + 1)} of ${pad2(gates.length)}`, perfect ? 'good' : '');
    } else {
      g.result = 'missed';
      g.state = 'missed';
      g.fade = 1;
      Sound.chime('miss');
      toast('Sky mark missed', `Gate ${pad2(i + 1)} — the route continues`, 'bad');
      addFloater(scrX(g.x), scrY(g.y - g.r - 12), 'MISSED', '#ff9b86');
    }
    snapshot = makeSnapshotAfterGate(g);
    refreshPlan();
  }
