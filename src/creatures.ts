// The miniature giants. Every species is a side profile (how tall the body is from nose to tail), a few fins,
// a tail and a paint job; one routine bends that profile with a swimming wave and draws it.
import { TAU, clamp, lerp, mix, rgba, drawGlow } from './util';
import type { Ctx } from './util';
import { world, bubble, splash, mist, spark, pulse } from './world';

type PF = (u: number, v: number) => [number, number];
type Paint = (ctx: Ctx, c: Creature, P: PF) => void;

interface Fin {
  /** Where along the body, 0 nose to 1 tail. */
  u: number;
  at: 'top' | 'bot' | 'side';
  v?: number;
  /** Base length, height and backward sweep, as parts of the body length. */
  b: number;
  h: number;
  sw: number;
  col?: string;
  flap?: number;
  rot?: number;
}

interface Species {
  name: string;
  /** Real length in metres, for the scale on the label. */
  real: number;
  /** Length in the tank, in px on a 1400 px wide window. */
  size: number;
  /** [u, height above the midline, depth below it], as parts of the length. */
  prof: [number, number, number][];
  grad: [number, string][];
  fin: string;
  glow: string;
  tail: 'fluke' | 'fork' | 'crescent' | 'shark' | 'none';
  ts: number;
  tailCol?: string;
  fins: Fin[];
  /** Whales and dolphins: the tail beats up and down. */
  cet?: boolean;
  amp?: number;
  K?: number;
  envP?: number;
  eye: [number, number];
  eyeR?: number;
  /** How deep it likes to be, 0 surface to 1 sea floor. */
  depth: [number, number];
  speed: number;
  count?: number;
  /** Height of a jump out of the water, in body lengths. */
  leap?: number;
  sings?: boolean;
  pre?: Paint;
  pattern?: Paint;
  post?: Paint;
  custom?: (ctx: Ctx, c: Creature) => void;
}

const N = 44;

interface Shape {
  top: number[];
  bot: number[];
  maxTop: number;
  maxBot: number;
}

const shapes = new Map<Species, Shape>();

/** The profile, smoothed (a Hermite curve through the given points) and sampled N times. */
function shapeOf(sp: Species): Shape {
  let s = shapes.get(sp);
  if (s !== undefined) return s;
  const pr = sp.prof;
  const n = pr.length;
  const sample = (col: 1 | 2): number[] => {
    const m: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = pr[Math.max(0, i - 1)]!;
      const b = pr[Math.min(n - 1, i + 1)]!;
      m.push((b[col] - a[col]) / (b[0] - a[0]));
    }
    const out: number[] = [];
    let k = 0;
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1);
      while (k < n - 2 && u > pr[k + 1]![0]) k++;
      const p0 = pr[k]!;
      const p1 = pr[k + 1]!;
      const h = p1[0] - p0[0];
      const t = (u - p0[0]) / h;
      const t2 = t * t;
      const t3 = t2 * t;
      const y =
        (2 * t3 - 3 * t2 + 1) * p0[col] + (t3 - 2 * t2 + t) * h * m[k]! + (-2 * t3 + 3 * t2) * p1[col] + (t3 - t2) * h * m[k + 1]!;
      out.push(Math.max(0, y));
    }
    return out;
  };
  const top = sample(1);
  const bot = sample(2);
  s = { top, bot, maxTop: Math.max(...top), maxBot: Math.max(...bot) };
  shapes.set(sp, s);
  return s;
}

// ---- paint helpers -------------------------------------------------------------------------------------------

function line(ctx: Ctx, P: PF, u0: number, v0: number, u1: number, v1: number, steps = 6): void {
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const [x, y] = P(lerp(u0, u1, f), lerp(v0, v1, f));
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function mottle(ctx: Ctx, c: Creature, P: PF, color: string, size: number, vMin = -1, vMax = 1): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [u, v, r] of c.spots) {
    if (v < vMin || v > vMax) continue;
    const [x, y] = P(u, v);
    ctx.moveTo(x + c.L * size * (0.4 + r), y);
    ctx.ellipse(x, y, c.L * size * (0.4 + r), c.L * size * (0.25 + r * 0.6), 0, 0, TAU);
  }
  ctx.fill();
}

function pleats(ctx: Ctx, c: Creature, P: PF, u1: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = c.L * 0.0035;
  for (let k = 0; k < 8; k++) line(ctx, P, 0.03 + k * 0.004, 0.38 + k * 0.08, u1 - k * 0.012, 0.42 + k * 0.075, 8);
}

/** A long low fin running along the back (or belly): sails, crests, ribbons. */
function crest(ctx: Ctx, c: Creature, P: PF, u0: number, u1: number, side: -1 | 1, h: (f: number) => number, color: string, rays = 0): void {
  const steps = 18;
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const [x, y] = P(lerp(u0, u1, f), side * 0.88);
    pts.push([x + Math.sin(c.phase * 1.3 + f * 7) * c.L * 0.007, y + side * h(f) * c.L]);
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(...P(u0, side * 0.88));
  for (const p of pts) ctx.lineTo(p[0], p[1]);
  for (let i = steps; i >= 0; i--) ctx.lineTo(...P(lerp(u0, u1, i / steps), side * 0.88));
  ctx.fill();
  if (rays > 0) {
    ctx.strokeStyle = 'rgba(0,0,20,0.28)';
    ctx.lineWidth = c.L * 0.003;
    ctx.beginPath();
    for (let i = 1; i < steps; i += rays) {
      ctx.moveTo(...P(lerp(u0, u1, i / steps), side * 0.88));
      ctx.lineTo(pts[i]![0], pts[i]![1]);
    }
    ctx.stroke();
  }
}

function gills(ctx: Ctx, c: Creature, P: PF, u: number): void {
  ctx.strokeStyle = 'rgba(0,0,10,0.38)';
  ctx.lineWidth = c.L * 0.004;
  for (let k = 0; k < 5; k++) line(ctx, P, u + k * 0.017, -0.25, u + k * 0.017 + 0.008, 0.45, 2);
}

function mouth(ctx: Ctx, c: Creature, P: PF, u1: number, v0: number, v1: number): void {
  ctx.strokeStyle = 'rgba(0,0,10,0.45)';
  ctx.lineWidth = c.L * 0.004;
  line(ctx, P, 0.005, v0, u1, v1, 4);
}

// ---- the species ---------------------------------------------------------------------------------------------

const manta = (ctx: Ctx, c: Creature): void => {
  const L = c.L;
  const f = Math.sin(c.phase * 0.5);
  const dark = mix('#1c2a3f', '#080d22', world.night * 0.45);
  ctx.strokeStyle = dark;
  ctx.lineWidth = L * 0.012;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-0.3 * L, 0);
  ctx.quadraticCurveTo(-0.6 * L, 0.04 * L * f, -0.95 * L, -0.05 * L * f);
  ctx.stroke();
  // Far wing, behind the body.
  ctx.fillStyle = mix(dark, '#000008', 0.4);
  ctx.beginPath();
  ctx.moveTo(0.22 * L, -0.01 * L);
  ctx.quadraticCurveTo(0.06 * L, (-0.1 - 0.24 * f) * L, -0.14 * L, (-0.1 - 0.32 * f) * L);
  ctx.quadraticCurveTo(-0.2 * L, -0.06 * L, -0.3 * L, 0);
  ctx.fill();
  const g = ctx.createLinearGradient(0, -0.08 * L, 0, 0.09 * L);
  g.addColorStop(0, dark);
  g.addColorStop(0.55, mix(dark, '#4a6385', 0.5));
  g.addColorStop(0.7, '#e6edf2');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.36 * L, 0.075 * L, 0, 0, TAU);
  ctx.fill();
  // Horns that funnel plankton.
  ctx.fillStyle = dark;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0.3 * L, -0.03 * L);
    ctx.quadraticCurveTo(0.42 * L, -0.03 * L + s * 0.01 * L, 0.45 * L, 0.05 * L + s * 0.012 * L);
    ctx.quadraticCurveTo(0.38 * L, 0.02 * L, 0.3 * L, 0.03 * L);
    ctx.fill();
  }
  // Near wing.
  const tip = (0.05 + 0.36 * f) * L;
  const wg = ctx.createLinearGradient(0, 0, -0.1 * L, tip);
  wg.addColorStop(0, mix(dark, '#3d5576', 0.35));
  wg.addColorStop(1, f > 0 ? mix(dark, '#000008', 0.25) : mix(dark, '#5d7da3', 0.5));
  ctx.fillStyle = wg;
  ctx.beginPath();
  ctx.moveTo(0.27 * L, 0);
  ctx.quadraticCurveTo(0.12 * L, tip * 0.75, -0.1 * L, tip);
  ctx.quadraticCurveTo(-0.16 * L, tip * 0.3, -0.32 * L, 0.01 * L);
  ctx.quadraticCurveTo(0, -0.05 * L, 0.27 * L, 0);
  ctx.fill();
  ctx.fillStyle = 'rgba(235,242,247,0.8)';
  ctx.beginPath();
  ctx.ellipse(0.13 * L, -0.035 * L, 0.06 * L, 0.012 * L, -0.15, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#04060c';
  ctx.beginPath();
  ctx.arc(0.29 * L, 0, Math.max(1.3, L * 0.011), 0, TAU);
  ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) {
    const k = i / 8;
    const a = (0.12 + 0.88 * world.night) * (0.5 + 0.5 * Math.sin(world.t * 2.4 - k * 5 + c.seed));
    drawGlow(ctx, lerp(0.2, -0.1, k) * L, tip * k * (0.8 + 0.2 * k), Math.max(3, L * 0.03), '#6ff3ff', a);
  }
  ctx.globalCompositeOperation = 'source-over';
};

const SPECIES: Species[] = [
  {
    name: 'Blue whale',
    real: 25,
    size: 340,
    prof: [[0, 0.005, 0.012], [0.05, 0.036, 0.05], [0.2, 0.06, 0.09], [0.4, 0.07, 0.095], [0.6, 0.06, 0.07], [0.8, 0.035, 0.04], [1, 0.012, 0.012]],
    grad: [[0, '#2c5a8a'], [0.5, '#4a82b0'], [1, '#9fc6dc']],
    fin: '#2f5f8f',
    glow: '#63e6ff',
    tail: 'fluke',
    ts: 0.2,
    cet: true,
    fins: [
      { u: 0.77, at: 'top', b: 0.04, h: 0.022, sw: 0.035 },
      { u: 0.27, at: 'side', v: 0.55, b: 0.045, h: 0.1, sw: 0.09, flap: 0.14 },
    ],
    eye: [0.17, 0.22],
    eyeR: 0.006,
    depth: [0.12, 0.6],
    speed: 26,
    sings: true,
    pattern: (ctx, c, P) => {
      mottle(ctx, c, P, 'rgba(190,226,246,0.2)', 0.008);
      pleats(ctx, c, P, 0.5, 'rgba(15,45,80,0.35)');
      mouth(ctx, c, P, 0.17, 0.25, 0.32);
    },
  },
  {
    name: 'Humpback whale',
    real: 14,
    size: 250,
    prof: [[0, 0.012, 0.02], [0.06, 0.05, 0.08], [0.22, 0.085, 0.13], [0.42, 0.1, 0.135], [0.62, 0.085, 0.09], [0.82, 0.045, 0.045], [1, 0.016, 0.016]],
    grad: [[0, '#1f2634'], [0.58, '#3a475c'], [0.74, '#dfe6ea'], [1, '#f6f7f7']],
    fin: '#27303f',
    glow: '#7dffd6',
    tail: 'fluke',
    ts: 0.27,
    cet: true,
    fins: [
      { u: 0.66, at: 'top', b: 0.06, h: 0.028, sw: 0.035 },
      { u: 0.27, at: 'side', v: 0.5, b: 0.06, h: 0.3, sw: 0.13, col: '#eef2f4', flap: 0.32 },
    ],
    eye: [0.19, 0.2],
    eyeR: 0.007,
    depth: [0.1, 0.55],
    speed: 28,
    leap: 0.42,
    sings: true,
    pattern: (ctx, c, P) => {
      pleats(ctx, c, P, 0.48, 'rgba(60,70,90,0.4)');
      mouth(ctx, c, P, 0.19, 0.2, 0.3);
      // The knobs on a humpback's head.
      ctx.fillStyle = 'rgba(120,135,155,0.75)';
      ctx.beginPath();
      for (let k = 0; k < 9; k++) {
        const [x, y] = P(0.02 + k * 0.015, -0.75 + (k % 3) * 0.45);
        ctx.moveTo(x, y);
        ctx.arc(x, y, c.L * 0.0055, 0, TAU);
      }
      ctx.fill();
    },
  },
  {
    name: 'Sperm whale',
    real: 16,
    size: 255,
    prof: [[0, 0.05, 0.03], [0.015, 0.09, 0.065], [0.06, 0.11, 0.085], [0.22, 0.118, 0.1], [0.38, 0.115, 0.11], [0.56, 0.1, 0.1], [0.75, 0.06, 0.06], [0.9, 0.03, 0.03], [1, 0.016, 0.016]],
    grad: [[0, '#474b55'], [0.55, '#5f626b'], [1, '#85868a']],
    fin: '#454952',
    glow: '#b98cff',
    tail: 'fluke',
    ts: 0.23,
    cet: true,
    fins: [
      { u: 0.68, at: 'top', b: 0.08, h: 0.022, sw: 0.02 },
      { u: 0.86, at: 'top', b: 0.03, h: 0.008, sw: 0.01 },
      { u: 0.31, at: 'side', v: 0.6, b: 0.05, h: 0.06, sw: 0.05, flap: 0.12 },
    ],
    eye: [0.25, 0.4],
    eyeR: 0.006,
    depth: [0.35, 0.85],
    speed: 24,
    pattern: (ctx, c, P) => {
      ctx.strokeStyle = 'rgba(10,10,20,0.2)';
      ctx.lineWidth = c.L * 0.004;
      for (const [u, v] of c.spots) if (u > 0.33) line(ctx, P, u, v * 0.8, u + 0.07, v * 0.8 + 0.07, 2);
      // The narrow lower jaw.
      ctx.strokeStyle = 'rgba(235,235,235,0.6)';
      ctx.lineWidth = c.L * 0.007;
      line(ctx, P, 0.04, 0.82, 0.22, 0.8, 4);
    },
  },
  {
    name: 'Orca',
    real: 7,
    size: 172,
    count: 2,
    prof: [[0, 0.006, 0.01], [0.05, 0.05, 0.05], [0.2, 0.1, 0.1], [0.4, 0.115, 0.115], [0.6, 0.09, 0.09], [0.8, 0.045, 0.045], [1, 0.016, 0.016]],
    grad: [[0, '#151920'], [1, '#090a0d']],
    fin: '#0c0e13',
    glow: '#ffffff',
    tail: 'fluke',
    ts: 0.25,
    cet: true,
    fins: [
      { u: 0.42, at: 'top', b: 0.1, h: 0.2, sw: 0.05 },
      { u: 0.26, at: 'side', v: 0.7, b: 0.075, h: 0.12, sw: 0.07, flap: 0.2 },
    ],
    eye: [0.115, 0.02],
    eyeR: 0.005,
    depth: [0.1, 0.65],
    speed: 50,
    leap: 0.55,
    pattern: (ctx, c, P) => {
      ctx.fillStyle = '#f3f5f6';
      ctx.beginPath();
      const pts: [number, number][] = [[0.01, 0.25], [0.1, 0.42], [0.3, 0.55], [0.5, 0.55], [0.58, 0.15], [0.68, -0.05], [0.76, 0.2], [0.7, 0.6], [0.86, 0.75], [0.86, 1.3], [0.01, 1.3]];
      pts.forEach(([u, v], i) => (i === 0 ? ctx.moveTo(...P(u, v)) : ctx.lineTo(...P(u, v))));
      ctx.fill();
      const [ex, ey] = P(0.14, -0.3);
      ctx.beginPath();
      ctx.ellipse(ex, ey, c.L * 0.036, c.L * 0.014, 0.12, 0, TAU);
      ctx.fill();
      const [sx, sy] = P(0.53, -0.72);
      ctx.fillStyle = 'rgba(150,162,175,0.55)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, c.L * 0.07, c.L * 0.018, 0.2, 0, TAU);
      ctx.fill();
    },
  },
  {
    name: 'Bottlenose dolphin',
    real: 3,
    size: 104,
    count: 4,
    prof: [[0, 0.008, 0.008], [0.07, 0.016, 0.018], [0.1, 0.05, 0.035], [0.22, 0.085, 0.075], [0.42, 0.095, 0.09], [0.62, 0.075, 0.07], [0.82, 0.035, 0.035], [1, 0.014, 0.014]],
    grad: [[0, '#465a73'], [0.48, '#7890a8'], [0.74, '#c9d6df'], [1, '#f0f3f5']],
    fin: '#50657f',
    glow: '#4dfcff',
    tail: 'fluke',
    ts: 0.23,
    cet: true,
    fins: [
      { u: 0.45, at: 'top', b: 0.1, h: 0.1, sw: 0.09 },
      { u: 0.27, at: 'side', v: 0.7, b: 0.05, h: 0.1, sw: 0.08, flap: 0.25 },
    ],
    eye: [0.13, 0.05],
    depth: [0.03, 0.5],
    speed: 78,
    leap: 1,
    pattern: (ctx, c, P) => {
      const [x, y] = P(0.42, 0.1);
      ctx.fillStyle = 'rgba(205,220,230,0.3)';
      ctx.beginPath();
      ctx.ellipse(x, y, c.L * 0.2, c.L * 0.028, 0.05, 0, TAU);
      ctx.fill();
      mouth(ctx, c, P, 0.115, 0.3, 0.3);
    },
  },
  {
    name: 'Beluga',
    real: 4.5,
    size: 122,
    prof: [[0, 0.02, 0.02], [0.03, 0.035, 0.04], [0.065, 0.088, 0.055], [0.2, 0.1, 0.1], [0.42, 0.115, 0.12], [0.65, 0.09, 0.09], [0.85, 0.04, 0.04], [1, 0.016, 0.016]],
    grad: [[0, '#f7fafb'], [0.6, '#e3edf2'], [1, '#b9cedb']],
    fin: '#dbe7ee',
    glow: '#a6f6ff',
    tail: 'fluke',
    ts: 0.22,
    cet: true,
    fins: [{ u: 0.27, at: 'side', v: 0.7, b: 0.06, h: 0.08, sw: 0.04, flap: 0.25 }],
    eye: [0.1, 0.12],
    depth: [0.1, 0.6],
    speed: 34,
    pattern: (ctx, c, P) => {
      ctx.strokeStyle = 'rgba(60,90,110,0.5)';
      ctx.lineWidth = c.L * 0.005;
      line(ctx, P, 0.005, 0.5, 0.075, 0.42, 4);
    },
  },
  {
    name: 'Narwhal',
    real: 4.5,
    size: 126,
    prof: [[0, 0.03, 0.03], [0.05, 0.07, 0.06], [0.2, 0.09, 0.09], [0.45, 0.1, 0.105], [0.68, 0.08, 0.08], [0.86, 0.04, 0.04], [1, 0.015, 0.015]],
    grad: [[0, '#7c8a9a'], [0.5, '#c2ccd5'], [1, '#f3f4f5']],
    fin: '#8492a2',
    glow: '#c9a6ff',
    tail: 'fluke',
    ts: 0.22,
    cet: true,
    fins: [{ u: 0.27, at: 'side', v: 0.7, b: 0.05, h: 0.07, sw: 0.05, flap: 0.25 }],
    eye: [0.09, 0.1],
    depth: [0.15, 0.7],
    speed: 40,
    pre: (ctx, c, P) => {
      const L = c.L;
      const [x, y] = P(0.01, -0.2);
      ctx.fillStyle = '#f1e8cf';
      ctx.beginPath();
      ctx.moveTo(x, y - L * 0.008);
      ctx.lineTo(x + L * 0.46, y - L * 0.045);
      ctx.lineTo(x, y + L * 0.008);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,100,60,0.5)';
      ctx.lineWidth = L * 0.003;
      ctx.beginPath();
      for (let k = 1; k < 14; k++) {
        const f = k / 14;
        const w = L * 0.008 * (1 - f);
        ctx.moveTo(x + L * 0.46 * f, y - L * 0.045 * f - w);
        ctx.lineTo(x + L * 0.46 * f + L * 0.012, y - L * 0.045 * f + w);
      }
      ctx.stroke();
    },
    pattern: (ctx, c, P) => mottle(ctx, c, P, 'rgba(40,52,68,0.42)', 0.009, -1, 0.35),
  },
  {
    name: 'Whale shark',
    real: 12,
    size: 225,
    prof: [[0, 0.03, 0.035], [0.04, 0.055, 0.05], [0.2, 0.085, 0.075], [0.4, 0.09, 0.08], [0.6, 0.07, 0.06], [0.8, 0.035, 0.03], [1, 0.014, 0.014]],
    grad: [[0, '#2b4662'], [0.6, '#3f6283'], [0.76, '#dde7ed'], [1, '#f4f6f7']],
    fin: '#2f4c6a',
    glow: '#8fd0ff',
    tail: 'shark',
    ts: 0.25,
    fins: [
      { u: 0.5, at: 'top', b: 0.1, h: 0.11, sw: 0.08 },
      { u: 0.73, at: 'top', b: 0.04, h: 0.04, sw: 0.04 },
      { u: 0.62, at: 'bot', b: 0.04, h: 0.04, sw: 0.04 },
      { u: 0.25, at: 'side', v: 0.75, b: 0.08, h: 0.17, sw: 0.12, flap: 0.1 },
    ],
    eye: [0.045, 0.05],
    eyeR: 0.007,
    depth: [0.15, 0.6],
    speed: 24,
    pattern: (ctx, c, P) => {
      ctx.strokeStyle = 'rgba(210,232,245,0.22)';
      ctx.lineWidth = c.L * 0.004;
      for (let u = 0.1; u < 0.92; u += 0.058) line(ctx, P, u, -0.95, u + 0.01, 0.35, 3);
      ctx.fillStyle = 'rgba(238,247,252,0.9)';
      ctx.beginPath();
      let row = 0;
      for (let v = -0.82; v < 0.42; v += 0.3, row++) {
        for (let u = 0.03 + (row % 2) * 0.014; u < 0.95; u += 0.029) {
          const [x, y] = P(u, v);
          ctx.moveTo(x, y);
          ctx.arc(x, y, c.L * 0.0052, 0, TAU);
        }
      }
      ctx.fill();
      gills(ctx, c, P, 0.17);
    },
  },
  {
    name: 'Great white shark',
    real: 5,
    size: 152,
    prof: [[0, 0.004, 0.004], [0.08, 0.05, 0.045], [0.25, 0.095, 0.085], [0.42, 0.105, 0.095], [0.62, 0.075, 0.07], [0.82, 0.035, 0.035], [1, 0.014, 0.014]],
    grad: [[0, '#56606b'], [0.47, '#76828e'], [0.55, '#f1f3f3'], [1, '#fcfcfc']],
    fin: '#57616c',
    glow: '#ff5d7a',
    tail: 'crescent',
    ts: 0.2,
    fins: [
      { u: 0.4, at: 'top', b: 0.1, h: 0.14, sw: 0.07 },
      { u: 0.79, at: 'top', b: 0.025, h: 0.025, sw: 0.03 },
      { u: 0.62, at: 'bot', b: 0.045, h: 0.045, sw: 0.04, col: '#e8ecee' },
      { u: 0.8, at: 'bot', b: 0.025, h: 0.025, sw: 0.03, col: '#e8ecee' },
      { u: 0.28, at: 'side', v: 0.75, b: 0.075, h: 0.17, sw: 0.12, flap: 0.1 },
    ],
    eye: [0.075, -0.05],
    eyeR: 0.011,
    depth: [0.15, 0.8],
    speed: 48,
    pattern: (ctx, c, P) => {
      gills(ctx, c, P, 0.2);
      mouth(ctx, c, P, 0.11, 0.62, 0.55);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = P(0.03 + k * 0.013, 0.6);
        ctx.moveTo(a[0] - c.L * 0.005, a[1]);
        ctx.lineTo(a[0], a[1] + c.L * 0.011);
        ctx.lineTo(a[0] + c.L * 0.005, a[1]);
      }
      ctx.fill();
    },
  },
  {
    name: 'Hammerhead shark',
    real: 4,
    size: 138,
    prof: [[0, 0.02, 0.02], [0.08, 0.045, 0.04], [0.25, 0.075, 0.07], [0.45, 0.08, 0.075], [0.65, 0.06, 0.055], [0.84, 0.03, 0.03], [1, 0.012, 0.012]],
    grad: [[0, '#66665a'], [0.5, '#8a8872'], [0.6, '#eeeee6'], [1, '#f9f9f4']],
    fin: '#67675a',
    glow: '#ffd76a',
    tail: 'shark',
    ts: 0.27,
    fins: [
      { u: 0.36, at: 'top', b: 0.09, h: 0.18, sw: 0.06 },
      { u: 0.78, at: 'top', b: 0.025, h: 0.03, sw: 0.04 },
      { u: 0.63, at: 'bot', b: 0.04, h: 0.05, sw: 0.05 },
      { u: 0.27, at: 'side', v: 0.75, b: 0.06, h: 0.13, sw: 0.1, flap: 0.1 },
    ],
    eye: [-0.01, 2.6],
    eyeR: 0.009,
    depth: [0.3, 0.85],
    speed: 44,
    pattern: (ctx, c, P) => gills(ctx, c, P, 0.19),
    post: (ctx, c, P) => {
      const [x, y] = P(0.012, 0);
      const g = ctx.createLinearGradient(0, y - c.L * 0.1, 0, y + c.L * 0.1);
      g.addColorStop(0, '#5d5d52');
      g.addColorStop(1, '#9c9a84');
      ctx.fillStyle = g;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(0.22);
      ctx.beginPath();
      ctx.ellipse(0, 0, c.L * 0.03, c.L * 0.105, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    },
  },
  {
    name: 'Ocean sunfish',
    real: 2.5,
    size: 92,
    prof: [[0, 0.02, 0.02], [0.05, 0.12, 0.1], [0.2, 0.25, 0.24], [0.45, 0.33, 0.33], [0.7, 0.32, 0.32], [0.9, 0.27, 0.27], [1, 0.17, 0.17]],
    grad: [[0, '#66788a'], [0.5, '#a9b7c2'], [1, '#e2e8ec']],
    fin: '#6a7b8c',
    glow: '#ffe98a',
    tail: 'none',
    ts: 0,
    amp: 0.004,
    fins: [
      { u: 0.8, at: 'top', b: 0.18, h: 0.44, sw: 0.1, flap: 0.3 },
      { u: 0.8, at: 'bot', b: 0.18, h: 0.44, sw: 0.1, flap: 0.3 },
      { u: 0.36, at: 'side', v: 0.05, b: 0.04, h: 0.07, sw: 0.07, flap: 0.5 },
    ],
    eye: [0.14, -0.22],
    eyeR: 0.03,
    depth: [0.1, 0.6],
    speed: 14,
    pattern: (ctx, c, P) => {
      mottle(ctx, c, P, 'rgba(240,246,250,0.35)', 0.022);
      ctx.strokeStyle = 'rgba(40,55,70,0.4)';
      ctx.lineWidth = c.L * 0.01;
      for (let k = -3; k <= 3; k++) line(ctx, P, 0.9, k * 0.27, 1, k * 0.3, 1);
      const [x, y] = P(0.015, 0.1);
      ctx.fillStyle = 'rgba(30,40,55,0.7)';
      ctx.beginPath();
      ctx.ellipse(x, y, c.L * 0.014, c.L * 0.022, 0, 0, TAU);
      ctx.fill();
    },
  },
  {
    name: 'Sailfish',
    real: 3,
    size: 128,
    prof: [[0, 0.003, 0.003], [0.18, 0.008, 0.008], [0.22, 0.035, 0.03], [0.35, 0.065, 0.06], [0.5, 0.07, 0.065], [0.7, 0.05, 0.045], [0.88, 0.022, 0.022], [1, 0.01, 0.01]],
    grad: [[0, '#10285f'], [0.45, '#2757b0'], [0.6, '#c9d6e2'], [1, '#f4f6f8']],
    fin: '#173680',
    glow: '#5ac8ff',
    tail: 'crescent',
    ts: 0.2,
    fins: [
      { u: 0.33, at: 'bot', b: 0.012, h: 0.14, sw: 0.14 },
      { u: 0.74, at: 'bot', b: 0.05, h: 0.05, sw: 0.05 },
      { u: 0.3, at: 'side', v: 0.5, b: 0.03, h: 0.09, sw: 0.11, flap: 0.1 },
    ],
    eye: [0.235, -0.1],
    eyeR: 0.011,
    depth: [0.08, 0.5],
    speed: 88,
    pre: (ctx, c, P) => {
      crest(ctx, c, P, 0.25, 0.72, -1, (f) => 0.2 * Math.pow(Math.sin(Math.PI * (0.12 + 0.88 * f)), 0.55), '#2b50c8', 1);
      ctx.fillStyle = 'rgba(8,16,60,0.55)';
      ctx.beginPath();
      for (const [u, v, r] of c.spots.slice(0, 26)) {
        const [x, y] = P(0.3 + u * 0.36, -0.9);
        ctx.moveTo(x, y);
        ctx.arc(x, y - (0.03 + Math.abs(v) * 0.11) * c.L, c.L * 0.006 * (0.6 + r), 0, TAU);
      }
      ctx.fill();
    },
    pattern: (ctx, c, P) => {
      ctx.strokeStyle = 'rgba(150,210,255,0.4)';
      ctx.lineWidth = c.L * 0.007;
      for (let u = 0.3; u < 0.88; u += 0.065) line(ctx, P, u, -0.7, u + 0.01, 0.4, 2);
    },
  },
  {
    name: 'Bluefin tuna',
    real: 2.5,
    size: 88,
    count: 3,
    prof: [[0, 0.005, 0.005], [0.08, 0.06, 0.06], [0.25, 0.115, 0.11], [0.42, 0.13, 0.125], [0.62, 0.1, 0.095], [0.82, 0.04, 0.04], [0.94, 0.014, 0.014], [1, 0.012, 0.012]],
    grad: [[0, '#0d1e42'], [0.4, '#1f4480'], [0.56, '#b9c6d1'], [1, '#f0f2f4']],
    fin: '#122a5c',
    glow: '#ffe14d',
    tail: 'crescent',
    ts: 0.21,
    fins: [
      { u: 0.36, at: 'top', b: 0.1, h: 0.08, sw: 0.07 },
      { u: 0.58, at: 'top', b: 0.05, h: 0.1, sw: 0.08, col: '#ffd23d' },
      { u: 0.62, at: 'bot', b: 0.05, h: 0.1, sw: 0.08, col: '#ffd23d' },
      { u: 0.28, at: 'side', v: 0.3, b: 0.03, h: 0.06, sw: 0.13, flap: 0.12 },
    ],
    eye: [0.085, -0.05],
    eyeR: 0.016,
    depth: [0.1, 0.7],
    speed: 72,
    post: (ctx, c, P) => {
      ctx.fillStyle = '#ffd23d';
      ctx.beginPath();
      for (let k = 0; k < 7; k++) {
        for (const s of [-1, 1]) {
          const [x, y] = P(0.68 + k * 0.038, s * 0.95);
          ctx.moveTo(x + c.L * 0.012, y);
          ctx.lineTo(x - c.L * 0.012, y + s * c.L * 0.02);
          ctx.lineTo(x - c.L * 0.012, y);
        }
      }
      ctx.fill();
    },
  },
  {
    name: 'Giant oarfish',
    real: 8,
    size: 260,
    prof: [[0, 0.008, 0.012], [0.02, 0.018, 0.02], [0.1, 0.02, 0.02], [0.5, 0.017, 0.017], [0.85, 0.01, 0.01], [1, 0.003, 0.003]],
    grad: [[0, '#eef4f8'], [0.5, '#bccbd8'], [1, '#8fa3b5']],
    fin: '#ff3b55',
    glow: '#ff6b81',
    tail: 'none',
    ts: 0,
    amp: 0.03,
    K: 13,
    envP: 0.5,
    fins: [],
    eye: [0.018, -0.1],
    eyeR: 0.006,
    depth: [0.45, 0.9],
    speed: 22,
    pre: (ctx, c, P) => {
      const L = c.L;
      crest(ctx, c, P, 0.03, 0.99, -1, (f) => 0.022 * (1 - f * 0.6), '#ff3b55', 1);
      ctx.strokeStyle = '#ff3b55';
      ctx.lineWidth = L * 0.005;
      ctx.lineCap = 'round';
      const [hx, hy] = P(0.025, -1);
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const sway = Math.sin(c.phase + k) * 0.02 * L;
        ctx.moveTo(hx - k * L * 0.006, hy);
        ctx.quadraticCurveTo(hx - L * 0.01, hy - L * 0.07, hx - L * (0.05 + k * 0.022) + sway, hy - L * (0.12 - k * 0.012));
      }
      // The two "oars".
      const [ox, oy] = P(0.07, 1);
      const s2 = Math.sin(c.phase * 0.7) * 0.02 * L;
      ctx.moveTo(ox, oy);
      ctx.quadraticCurveTo(ox - L * 0.1, oy + L * 0.07, ox - L * 0.24, oy + L * 0.09 + s2);
      ctx.moveTo(ox, oy);
      ctx.quadraticCurveTo(ox - L * 0.08, oy + L * 0.1, ox - L * 0.19, oy + L * 0.14 - s2);
      ctx.stroke();
    },
    pattern: (ctx, c, P) => {
      ctx.fillStyle = 'rgba(70,110,170,0.45)';
      ctx.beginPath();
      for (const [u, v, r] of c.spots) {
        const [x, y] = P(u, v * 0.7);
        ctx.moveTo(x, y);
        ctx.ellipse(x, y, c.L * 0.007 * (0.5 + r), c.L * 0.003, 0, 0, TAU);
      }
      ctx.fill();
    },
  },
  {
    name: 'Mahi-mahi',
    real: 1.4,
    size: 76,
    count: 2,
    prof: [[0, 0.03, 0.03], [0.03, 0.09, 0.06], [0.12, 0.125, 0.09], [0.3, 0.12, 0.1], [0.55, 0.085, 0.075], [0.8, 0.04, 0.04], [1, 0.014, 0.014]],
    grad: [[0, '#178f9c'], [0.35, '#3fd17a'], [0.7, '#f2e24a'], [1, '#fff6b0']],
    fin: '#f2e24a',
    glow: '#a6ff4d',
    tail: 'fork',
    ts: 0.24,
    fins: [
      { u: 0.6, at: 'bot', b: 0.3, h: 0.035, sw: 0.1 },
      { u: 0.24, at: 'side', v: 0.3, b: 0.03, h: 0.09, sw: 0.1, flap: 0.3 },
    ],
    eye: [0.07, 0.05],
    eyeR: 0.016,
    depth: [0.08, 0.55],
    speed: 62,
    pre: (ctx, c, P) => crest(ctx, c, P, 0.07, 0.9, -1, (f) => 0.07 * (1 - f * 0.75), '#1b6fd1', 1),
    pattern: (ctx, c, P) => mottle(ctx, c, P, 'rgba(20,90,200,0.55)', 0.007),
  },
  {
    name: 'Giant manta ray',
    real: 6,
    size: 165,
    prof: [[0, 0.1, 0.1], [1, 0.1, 0.1]],
    grad: [],
    fin: '#1c2a3f',
    glow: '#6ff3ff',
    tail: 'none',
    ts: 0,
    fins: [],
    eye: [0, 0],
    depth: [0.2, 0.75],
    speed: 34,
    custom: manta,
  },
];

const TAILS: Record<string, [[number, number], [number, number], number]> = {
  fluke: [[1, -0.6], [1, 0.6], 0.72],
  fork: [[1, -0.72], [1, 0.72], 0.45],
  crescent: [[0.85, -1], [0.85, 1], 0.28],
  shark: [[1.1, -1.05], [0.6, 0.6], 0.38],
};

export class Creature {
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  face = 1;
  pitch = 0;
  phase = Math.random() * 10;
  seed = Math.random() * 100;
  L = 100;
  /** 0: far away, drawn smaller and behind the middle of the reef. 1: near. */
  layer: 0 | 1;
  air = false;
  leaping = false;
  spots: [number, number, number][] = [];
  private tx = 0;
  private ty = 0;
  private timer = 0;
  private leapT: number;
  private breathT: number;
  private songT: number;
  private bubT = Math.random() * 5;
  private cy = new Float32Array(N);

  constructor(
    readonly sp: Species,
    layer: 0 | 1,
  ) {
    this.layer = layer;
    this.leapT = 4 + Math.random() * 22;
    this.breathT = 6 + Math.random() * 30;
    this.songT = 5 + Math.random() * 20;
    for (let i = 0; i < 70; i++) this.spots.push([0.04 + Math.random() * 0.92, Math.random() * 1.8 - 0.9, Math.random()]);
    this.resize();
    this.x = Math.random() * world.W;
    this.newTarget();
    this.y = this.ty;
    this.face = this.tx > this.x ? 1 : -1;
    this.vx = this.face * sp.speed * world.S;
  }

  resize(): void {
    this.L = this.sp.size * world.S * (this.layer === 0 ? 0.9 : 1.15);
  }

  /** Makes it jump (or come up to breathe) very soon. */
  excite(delay: number): void {
    this.leapT = delay;
    this.breathT = delay;
    this.songT = delay;
  }

  hit(px: number, py: number): boolean {
    const sh = shapeOf(this.sp);
    return Math.abs(px - this.x) < this.L * 0.52 && Math.abs(py - this.y) < this.L * Math.max(sh.maxTop, sh.maxBot, 0.07) + 6;
  }

  /** "1:340" — how much smaller than life it is on this screen. */
  scale(): string {
    const metres = (this.L / 96) * 0.0254;
    return `1:${Math.round(this.sp.real / metres)}`;
  }

  private newTarget(): void {
    const { W, surfY, floorY, S } = world;
    const m = Math.min(this.L * 0.45, W * 0.25);
    const r = Math.random();
    this.tx = Math.random() < 0.7 ? (this.x < W / 2 ? lerp(W * 0.55, W - m, r) : lerp(m, W * 0.45, r)) : lerp(m, W - m, r);
    const top = surfY + this.L * 0.2 + 14 * S;
    const bot = floorY - this.L * 0.12;
    this.ty = lerp(top, bot, lerp(this.sp.depth[0], this.sp.depth[1], Math.random()));
    this.timer = 7 + Math.random() * 11;
  }

  update(dt: number): void {
    const sp = this.sp;
    const { S, surfY, floorY } = world;
    const L = this.L;
    const cruise = sp.speed * S * (this.layer === 0 ? 0.8 : 1);
    const dir = this.face >= 0 ? 1 : -1;
    this.timer -= dt;
    this.leapT -= dt;
    this.breathT -= dt;
    this.songT -= dt;
    this.bubT -= dt;

    if (this.air) {
      this.vy += 900 * S * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.pitch = lerp(this.pitch, Math.atan2(this.vy, Math.abs(this.vx)), Math.min(1, dt * 9));
      this.phase += dt * 5;
      if (this.y > surfY + L * 0.04 && this.vy > 0) {
        this.air = false;
        splash(this.x, clamp(L / (110 * S), 0.7, 2.6));
        this.vy *= 0.4;
        this.newTarget();
        this.ty = Math.max(this.ty, surfY + L * 0.8);
        this.tx = clamp(this.x + dir * L * 2, L * 0.5, world.W - L * 0.5);
      }
      return;
    }

    let gx = this.tx;
    let gy = this.ty;
    let boost = 1;
    let free = 0.6;

    // Food first.
    let best: number = -1;
    // Only whoever is close comes; the biggest whales cannot be bothered.
    let bd = L > 215 * S ? 0 : 330 * S;
    for (let i = 0; i < world.food.length; i++) {
      const f = world.food[i]!;
      const d = Math.hypot(f.x - this.x, f.y - this.y);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    if (best >= 0 && !this.leaping) {
      const f = world.food[best]!;
      gx = f.x;
      gy = f.y;
      boost = 1.9;
      free = 1;
      if (Math.hypot(f.x - (this.x + dir * L * 0.4), f.y - this.y) < L * 0.2 + 12 * S) {
        world.food.splice(best, 1);
        spark(f.x, f.y, sp.glow, 5);
        bubble(f.x, f.y, 2 * S);
      }
    } else if (this.leaping) {
      gx = this.x + dir * L * 1.1;
      gy = surfY - L;
      boost = 3;
      free = 1;
    } else if (sp.leap !== undefined && this.leapT <= 0) {
      this.leaping = true;
    } else if (sp.cet === true && sp.leap === undefined && this.breathT <= 0) {
      // Up for air.
      gx = this.x + dir * 220 * S;
      gy = surfY + L * 0.12;
      boost = 1.3;
      if (this.y - surfY < L * 0.2) {
        mist(this.x + dir * L * 0.25, surfY - 2, clamp(L / (170 * S), 0.6, 1.8) * S);
        this.breathT = 24 + Math.random() * 30;
        this.newTarget();
      }
    } else if (this.timer <= 0 || Math.hypot(this.tx - this.x, this.ty - this.y) < L * 0.5) {
      this.newTarget();
    }

    if (sp.sings === true && this.songT <= 0) {
      this.songT = 20 + Math.random() * 26;
      pulse(this.x + dir * L * 0.3, this.y, 460 * S, sp.glow);
    }

    const dx = gx - this.x;
    const dy = gy - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const turn = clamp((95 * S) / L, 0.45, 1.6) * (boost > 1 ? 1.8 : 1);
    this.vx += ((dx / d) * cruise * boost - this.vx) * Math.min(1, turn * dt);
    this.vy += ((dy / d) * cruise * boost * free - this.vy) * Math.min(1, turn * dt);
    // Keep off the surface and the floor.
    const top = surfY + L * 0.11 + 6 * S;
    if (!this.leaping && this.y < top) this.vy += (top - this.y) * 5 * dt;
    if (this.y > floorY - L * 0.06) this.vy -= (this.y - (floorY - L * 0.06)) * 5 * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    if (this.leaping && this.y < surfY) {
      this.leaping = false;
      this.air = true;
      this.leapT = 16 + Math.random() * 30;
      const jump = Math.sqrt(2 * 900 * S * (sp.leap ?? 0.5) * L);
      this.vy = Math.min(this.vy, -jump);
      if (Math.abs(this.vx) < cruise * 1.6) this.vx = dir * cruise * 1.6;
      splash(this.x, clamp(L / (150 * S), 0.5, 2));
    }

    if (Math.abs(this.vx) > 4 * S) this.face += ((this.vx > 0 ? 1 : -1) - this.face) * Math.min(1, dt * 3.4);
    const want = clamp(Math.atan2(this.vy, Math.abs(this.vx) + 12 * S), -1.2, 1.2);
    this.pitch = lerp(this.pitch, want, Math.min(1, dt * 3));
    this.phase += dt * (1.6 + (Math.hypot(this.vx, this.vy) / L) * 7);
    if (this.bubT <= 0) {
      this.bubT = 2 + Math.random() * 7;
      bubble(this.x + dir * L * 0.42, this.y, (1 + Math.random() * 2) * S);
    }
  }

  draw(ctx: Ctx): void {
    const sp = this.sp;
    const L = this.L;
    const night = world.night;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale((this.face < 0 ? -1 : 1) * Math.max(0.12, Math.abs(this.face)), 1);
    ctx.rotate(this.pitch);
    ctx.lineJoin = 'round';
    if (sp.custom !== undefined) {
      sp.custom(ctx, this);
      ctx.restore();
      return;
    }
    const sh = shapeOf(sp);
    const cy = this.cy;
    const amp = (sp.amp ?? (sp.cet === true ? 0.042 : 0.016)) * L;
    const K = sp.K ?? 4.2;
    const envP = sp.envP ?? 1.7;
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1);
      cy[i] = amp * Math.pow(Math.max(0.02, (u - 0.1) / 0.9), envP) * Math.sin(this.phase - u * K);
    }
    const P: PF = (u, v) => {
      const f = clamp(u, 0, 1) * (N - 1);
      const i = Math.floor(f);
      const j = Math.min(N - 1, i + 1);
      const k = f - i;
      const e = v < 0 ? lerp(sh.top[i]!, sh.top[j]!, k) : lerp(sh.bot[i]!, sh.bot[j]!, k);
      return [(0.5 - u) * L, lerp(cy[i]!, cy[j]!, k) + v * e * L];
    };
    const shade = (col: string): string => mix(col, '#040a2c', night * 0.25);
    const edge = 'rgba(2,6,22,0.4)';
    ctx.lineWidth = Math.max(0.6, L * 0.004);
    ctx.strokeStyle = edge;

    const drawFin = (f: Fin): void => {
      const dirY = f.at === 'top' ? -1 : 1;
      const [ax, ay] = P(f.u, f.at === 'side' ? (f.v ?? 0.5) : dirY * 0.9);
      const i = clamp(Math.round(f.u * (N - 1)), 1, N - 2);
      const slope = Math.atan2(cy[i - 1]! - cy[i + 1]!, (2 * L) / (N - 1));
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(slope + (f.rot ?? 0) + (f.flap ?? 0) * Math.sin(this.phase * 0.6 + f.u * 3) * (f.at === 'top' ? -1 : 1));
      ctx.fillStyle = shade(f.col ?? sp.fin);
      ctx.beginPath();
      ctx.moveTo((f.b / 2) * L, 0);
      ctx.quadraticCurveTo((f.b * 0.45 - f.sw * 0.3) * L, dirY * f.h * 0.75 * L, -f.sw * L, dirY * f.h * L);
      ctx.quadraticCurveTo((-f.sw * 0.55 - f.b * 0.2) * L, dirY * f.h * 0.3 * L, (-f.b / 2) * L, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = edge;
      ctx.stroke();
      ctx.restore();
    };

    // Tail.
    const tail = TAILS[sp.tail];
    if (tail !== undefined) {
      const beat = Math.sin(this.phase - K);
      const s = sp.ts * L;
      const k = sp.cet === true ? 0.3 + 0.5 * Math.abs(beat) : 1;
      ctx.save();
      ctx.translate(-0.5 * L, cy[N - 1]!);
      ctx.scale(sp.cet === true ? -1 : -(0.55 + 0.45 * Math.abs(Math.cos(this.phase - K))), 1);
      ctx.rotate(Math.atan2(cy[N - 1]! - cy[N - 4]!, (3 * L) / (N - 1)) * 1.6);
      const w = sh.bot[N - 1]! * L;
      const [up, low, notch] = tail;
      ctx.fillStyle = shade(sp.tailCol ?? sp.fin);
      ctx.beginPath();
      ctx.moveTo(-s * 0.06, -w);
      ctx.quadraticCurveTo(up[0] * s * 0.35, up[1] * k * s * 0.2 - w, up[0] * s, up[1] * k * s);
      ctx.quadraticCurveTo(lerp(notch, up[0], 0.25) * s, up[1] * k * s * 0.3, notch * s, 0);
      ctx.quadraticCurveTo(lerp(notch, low[0], 0.25) * s, low[1] * k * s * 0.3, low[0] * s, low[1] * k * s);
      ctx.quadraticCurveTo(low[0] * s * 0.35, low[1] * k * s * 0.2 + w, -s * 0.06, w);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    for (const f of sp.fins) if (f.at !== 'side') drawFin(f);
    sp.pre?.(ctx, this, P);

    // Body.
    ctx.beginPath();
    for (let i = 0; i < N; i++) ctx.lineTo((0.5 - i / (N - 1)) * L, cy[i]! - sh.top[i]! * L);
    for (let i = N - 1; i >= 0; i--) ctx.lineTo((0.5 - i / (N - 1)) * L, cy[i]! + sh.bot[i]! * L);
    ctx.closePath();
    const y0 = -sh.maxTop * L;
    const y1 = sh.maxBot * L;
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    for (const [o, col] of sp.grad) g.addColorStop(o, col);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.clip();
    sp.pattern?.(ctx, this, P);
    const sg = ctx.createLinearGradient(0, y0 - amp, 0, y1 + amp);
    sg.addColorStop(0, `rgba(255,255,255,${0.3 - night * 0.14})`);
    sg.addColorStop(0.3, 'rgba(255,255,255,0)');
    sg.addColorStop(0.62, 'rgba(0,4,30,0)');
    sg.addColorStop(1, 'rgba(0,4,30,0.4)');
    ctx.fillStyle = sg;
    ctx.fillRect(-L, -L, 2 * L, 2 * L);
    ctx.fillStyle = `rgba(4,10,44,${night * 0.2})`;
    ctx.fillRect(-L, -L, 2 * L, 2 * L);
    ctx.restore();
    ctx.strokeStyle = edge;
    ctx.lineWidth = Math.max(0.6, L * 0.004);
    ctx.stroke();

    for (const f of sp.fins) if (f.at === 'side') drawFin(f);
    sp.post?.(ctx, this, P);

    const [ex, ey] = P(sp.eye[0], sp.eye[1]);
    const er = Math.max(1.2, L * (sp.eyeR ?? 0.012));
    ctx.fillStyle = '#04060c';
    ctx.beginPath();
    ctx.arc(ex, ey, er, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(ex + er * 0.3, ey - er * 0.3, er * 0.32, 0, TAU);
    ctx.fill();

    // Freckles of light along the flank: faint by day, bright at night.
    ctx.globalCompositeOperation = 'lighter';
    const base = 0.1 + 0.9 * night;
    const r = Math.max(2.5, L * 0.024);
    for (let i = 0; i < 13; i++) {
      const u = 0.14 + i * 0.062;
      const a = base * (0.42 + 0.58 * Math.sin(world.t * 2.6 - u * 8 + this.seed));
      const [x, y] = P(u, 0.08 + 0.2 * Math.sin(u * 9 + this.seed));
      drawGlow(ctx, x, y, r, sp.glow, a);
    }
    for (let i = 0; i < 16; i++) {
      const [u, v, k] = this.spots[i]!;
      const [x, y] = P(u, v * 0.75);
      drawGlow(ctx, x, y, r * (0.35 + k * 0.4), sp.glow, base * 0.75 * (0.5 + 0.5 * Math.sin(world.t * 1.7 + k * 30)));
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  }
}

export function makeCreatures(): Creature[] {
  const out: Creature[] = [];
  let n = 0;
  for (const sp of SPECIES) {
    for (let i = 0; i < (sp.count ?? 1); i++) out.push(new Creature(sp, n++ % 3 === 1 ? 0 : 1));
  }
  return out;
}

/** A flash of rgba for labels and the like. */
export const glowOf = (c: Creature, a: number): string => rgba(c.sp.glow, a);
