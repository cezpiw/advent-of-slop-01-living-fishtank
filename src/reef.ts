// The reef: three bands of sea floor (far, middle, front), grown from a seed. Hard corals are painted once into
// small pictures and then only lean and glow; soft things (anemones, kelp, spirals) are drawn again every frame.
import { TAU, clamp, lerp, mix, rgba, rng, makeCanvas, drawGlow } from './util';
import type { Ctx } from './util';
import { world, boostAt } from './world';

type Tip = [number, number, number, string];

interface Sprite {
  cv: HTMLCanvasElement;
  w: number;
  h: number;
  tips: Tip[];
}

interface Item {
  x: number;
  y: number;
  sc: number;
  sway: number;
  ph: number;
  /** Rough height, to know where its middle is. */
  h: number;
  bob: number;
  open: number;
  spr?: Sprite;
  dyn?: (ctx: Ctx, it: Item, glow: number, boost: number) => void;
}

export interface Reef {
  ground: HTMLCanvasElement[];
  items: Item[][];
}

// [body colour, light colour]
const PAL: [string, string][] = [
  ['#2b1a7a', '#29f5ff'],
  ['#5a1a8a', '#ff3df2'],
  ['#0a4a5a', '#0fe3b0'],
  ['#1a2a8a', '#6aa8ff'],
  ['#6a1a5a', '#ff4f9a'],
  ['#24551c', '#a6ff4d'],
  ['#4a1a9a', '#b98cff'],
  ['#0d3f6a', '#4dfcff'],
  ['#6a2a1a', '#ffb347'],
];

let frameDt = 0.016;

function sprite(w: number, h: number, fn: (ctx: Ctx, tips: Tip[]) => void): Sprite {
  const [cv, ctx] = makeCanvas(w, h, world.dpr);
  const tips: Tip[] = [];
  ctx.translate(w / 2, h - 8);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  fn(ctx, tips);
  return { cv, w, h, tips };
}

function grow(ctx: Ctx, r: () => number, tips: Tip[], c1: string, c2: string, x: number, y: number, a: number, len: number, w: number, d: number, max: number, spread: number): void {
  const x2 = x + Math.cos(a) * len;
  const y2 = y + Math.sin(a) * len;
  ctx.strokeStyle = mix(c1, c2, Math.pow(1 - d / max, 1.6));
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  if (d === 0) {
    if (max < 6 || r() < 0.45) tips.push([x2, y2, 6 + r() * 4, c2]);
    return;
  }
  const n = r() < 0.22 ? 3 : 2;
  for (let k = 0; k < n; k++) {
    const off = (k - (n - 1) / 2) * spread * (0.7 + r() * 0.6) + (r() - 0.5) * 0.25;
    grow(ctx, r, tips, c1, c2, x2, y2, a + off, len * (0.66 + r() * 0.2), Math.max(1, w * 0.72), d - 1, max, spread);
  }
}

const branchCoral = (r: () => number, c1: string, c2: string, fan: boolean): Sprite =>
  sprite(300, 250, (ctx, tips) => {
    ctx.shadowColor = c2;
    ctx.shadowBlur = 5;
    const max = fan ? 6 : 5;
    const trunks = fan ? 1 : 1 + Math.floor(r() * 2);
    for (let k = 0; k < trunks; k++) {
      grow(ctx, r, tips, c1, c2, (k - (trunks - 1) / 2) * 16, 0, -Math.PI / 2 + (r() - 0.5) * 0.5, fan ? 46 : 40 + r() * 16, fan ? 5 : 8, max, max, fan ? 0.5 : 0.75);
    }
  });

const brainCoral = (r: () => number, c1: string, c2: string): Sprite =>
  sprite(200, 120, (ctx, tips) => {
    const rx = 55 + r() * 30;
    const ry = 40 + r() * 25;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, Math.PI, TAU);
    const g = ctx.createRadialGradient(-rx * 0.2, -ry * 0.7, 4, 0, -ry * 0.3, rx);
    g.addColorStop(0, mix(c1, c2, 0.45));
    g.addColorStop(1, mix(c1, '#02030f', 0.5));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = rgba(c2, 0.85);
    ctx.lineWidth = 1.6;
    ctx.shadowColor = c2;
    ctx.shadowBlur = 4;
    for (let k = 0; k < 9; k++) {
      const y0 = -ry + k * (ry / 8);
      const ph = r() * 9;
      ctx.beginPath();
      for (let x = -rx; x <= rx; x += 4) ctx.lineTo(x, y0 + Math.sin(x * 0.16 + ph) * 4 + Math.sin(x * 0.07 + ph * 2) * 3);
      ctx.stroke();
    }
    ctx.restore();
    tips.push([0, -ry * 0.6, rx * 0.7, c2]);
  });

const tableCoral = (r: () => number, c1: string, c2: string): Sprite =>
  sprite(260, 170, (ctx, tips) => {
    ctx.fillStyle = mix(c1, '#02030f', 0.45);
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.quadraticCurveTo(-5, -50, -9, -100);
    ctx.lineTo(9, -100);
    ctx.quadraticCurveTo(5, -50, 12, 0);
    ctx.fill();
    const n = 2 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const y = -55 - k * (22 + r() * 10);
      const rx = 55 + r() * 55 - k * 6;
      const cx = (r() - 0.5) * 34;
      const g = ctx.createLinearGradient(0, y - 9, 0, y + 9);
      g.addColorStop(0, mix(c1, c2, 0.55));
      g.addColorStop(1, mix(c1, '#02030f', 0.35));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, y, rx, 8, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = c2;
      ctx.lineWidth = 1.5;
      ctx.shadowColor = c2;
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.ellipse(cx, y, rx, 8, 0, 0.1, Math.PI - 0.1);
      ctx.stroke();
      ctx.shadowBlur = 0;
      tips.push([cx - rx * 0.6, y + 5, 8, c2], [cx + rx * 0.6, y + 5, 8, c2]);
    }
  });

const tubes = (r: () => number, c1: string, c2: string): Sprite =>
  sprite(180, 170, (ctx, tips) => {
    const n = 3 + Math.floor(r() * 4);
    for (let k = 0; k < n; k++) {
      const x = (k - (n - 1) / 2) * 17 + (r() - 0.5) * 8;
      const h = 45 + r() * 95;
      const w = 7 + r() * 5;
      const lean = (r() - 0.5) * 22;
      const g = ctx.createLinearGradient(0, 0, 0, -h);
      g.addColorStop(0, mix(c1, '#02030f', 0.4));
      g.addColorStop(1, mix(c1, c2, 0.75));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - w * 0.7, 0);
      ctx.quadraticCurveTo(x - w + lean * 0.4, -h * 0.5, x - w + lean, -h);
      ctx.lineTo(x + w + lean, -h);
      ctx.quadraticCurveTo(x + w + lean * 0.4, -h * 0.5, x + w * 0.7, 0);
      ctx.fill();
      ctx.fillStyle = '#04061a';
      ctx.strokeStyle = c2;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(x + lean, -h, w, w * 0.4, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      tips.push([x + lean, -h, 10, c2]);
    }
  });

const mushrooms = (r: () => number, c1: string, c2: string): Sprite =>
  sprite(220, 190, (ctx, tips) => {
    const n = 2 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const x = (k - (n - 1) / 2) * 38 + (r() - 0.5) * 14;
      const h = 45 + r() * 100;
      const cap = 20 + r() * 26;
      const lean = (r() - 0.5) * 26;
      ctx.strokeStyle = mix(c1, '#cfe8ff', 0.3);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.quadraticCurveTo(x, -h * 0.6, x + lean, -h);
      ctx.stroke();
      const g = ctx.createLinearGradient(0, -h - cap * 0.7, 0, -h);
      g.addColorStop(0, mix(c1, c2, 0.35));
      g.addColorStop(1, c2);
      ctx.fillStyle = g;
      ctx.shadowColor = c2;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.ellipse(x + lean, -h, cap, cap * 0.7, 0, Math.PI, TAU);
      ctx.quadraticCurveTo(x + lean, -h + cap * 0.22, x + lean - cap, -h);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let d = 0; d < 7; d++) {
        const a = Math.PI + (d + 0.5) * (Math.PI / 7);
        ctx.beginPath();
        ctx.arc(x + lean + Math.cos(a) * cap * 0.62, -h + Math.sin(a) * cap * 0.42, 1.6, 0, TAU);
        ctx.fill();
      }
      tips.push([x + lean, -h - cap * 0.2, cap * 1.3, c2]);
    }
  });

const bulbs = (r: () => number, c1: string, c2: string): Sprite =>
  sprite(200, 200, (ctx, tips) => {
    const n = 5 + Math.floor(r() * 5);
    for (let k = 0; k < n; k++) {
      const a = -Math.PI / 2 + (k / (n - 1) - 0.5) * 1.5;
      const len = 60 + r() * 110;
      const x = Math.cos(a) * len;
      const y = Math.sin(a) * len;
      ctx.strokeStyle = mix(c1, c2, 0.3);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(x * 0.2, y * 0.75, x, y);
      ctx.stroke();
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.arc(x, y, 3 + r() * 3, 0, TAU);
      ctx.fill();
      tips.push([x, y, 13 + r() * 6, c2]);
    }
  });

/** A rock that floats, with a small garden on top and roots below. */
const islet = (r: () => number): Sprite =>
  sprite(280, 330, (ctx, tips) => {
    ctx.translate(0, -120);
    const g = ctx.createLinearGradient(0, -10, 0, 110);
    g.addColorStop(0, '#1c2f5e');
    g.addColorStop(1, '#060a22');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-95, 0);
    for (let x = -95; x <= 95; x += 19) ctx.lineTo(x, -6 - r() * 9);
    ctx.quadraticCurveTo(80, 40, 30 + r() * 20, 70);
    ctx.quadraticCurveTo(10, 95, -6, 112);
    ctx.quadraticCurveTo(-30, 70, -70, 45);
    ctx.quadraticCurveTo(-98, 25, -95, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(80,240,220,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = -92; x <= 92; x += 8) ctx.lineTo(x, -9 - Math.sin(x * 0.3) * 3);
    ctx.stroke();
    ctx.shadowBlur = 5;
    for (let k = 0; k < 3; k++) {
      const [c1, c2] = PAL[Math.floor(r() * PAL.length)]!;
      ctx.shadowColor = c2;
      grow(ctx, r, tips, c1, c2, -60 + k * 58, -8, -Math.PI / 2 + (r() - 0.5) * 0.4, 22 + r() * 10, 4.5, 4, 4, 0.7);
    }
    for (const t of tips) t[1] -= 120;
  });

// ---- soft things, drawn every frame --------------------------------------------------------------------------

const kelp = (c1: string, c2: string, n: number, seg: number, dir: -1 | 1, amp: number) => (ctx: Ctx, it: Item, glow: number) => {
  const t = world.t;
  const X = (i: number): number => Math.sin(t * 0.9 + it.ph + i * 0.45) * i * amp + Math.sin(it.ph * 7) * i * 1.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = c1;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  for (let i = 1; i <= n; i++) ctx.lineTo(X(i), dir * i * seg);
  ctx.stroke();
  ctx.strokeStyle = rgba(c2, 0.35 + glow * 0.5);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 2; i <= n; i += 2) drawGlow(ctx, X(i), dir * i * seg, 9 + (i === n ? 6 : 0), c2, glow * (0.6 + 0.4 * Math.sin(t * 2 - i * 0.6 + it.ph)));
  ctx.globalCompositeOperation = 'source-over';
};

const anemone = (c1: string, c2: string, n: number, len: number) => (ctx: Ctx, it: Item, glow: number, boost: number) => {
  const t = world.t;
  const push = Math.sign(it.x - world.px || 1) * Math.min(1, boost) * 22;
  ctx.fillStyle = mix(c1, '#02030f', 0.3);
  ctx.beginPath();
  ctx.ellipse(0, 0, len * 0.42, len * 0.2, 0, Math.PI, TAU);
  ctx.fill();
  ctx.lineCap = 'round';
  ctx.strokeStyle = mix(c1, c2, 0.4);
  ctx.lineWidth = 4.5;
  const tx: number[] = [];
  const ty: number[] = [];
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / (n - 1) - 0.5) * 2.3;
    const l = len * (0.75 + 0.25 * Math.sin(i * 2.7 + it.ph));
    const x = Math.cos(a) * l + Math.sin(t * 1.4 + i * 0.9 + it.ph) * 9 + push;
    const y = Math.sin(a) * l + Math.cos(t * 1.1 + i * 1.3 + it.ph) * 4;
    ctx.moveTo(Math.cos(a) * len * 0.3, -3);
    ctx.quadraticCurveTo(Math.cos(a) * l * 0.55, Math.sin(a) * l * 0.7, x, y);
    tx.push(x);
    ty.push(y);
  }
  ctx.stroke();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) drawGlow(ctx, tx[i]!, ty[i]!, 8, c2, 0.25 + glow * 0.75);
  ctx.globalCompositeOperation = 'source-over';
};

/** A spiral leaf that snaps shut when touched (by the pointer, or by a ring of whale song). */
const spiral = (c1: string, c2: string, R: number, Hh: number) => (ctx: Ctx, it: Item, glow: number, boost: number) => {
  const shut = boost > 0.3;
  it.open += ((shut ? 0.1 : 1) - it.open) * Math.min(1, frameDt * (shut ? 14 : 0.9));
  const o = it.open;
  const NP = 60;
  const turns = 3.2;
  const tw = world.t * 0.5 + it.ph;
  ctx.strokeStyle = mix(c1, '#02030f', 0.3);
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -Hh * 0.25);
  ctx.stroke();
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i <= NP; i++) {
      const f = i / NP;
      const th = f * turns * TAU + tw;
      if (Math.sin(th) < 0 !== (pass === 0)) continue;
      const pt = (ff: number): [number, number] => {
        const a = ff * turns * TAU + tw;
        const rad = (0.12 + 0.88 * ff) * R * (0.25 + 0.75 * o);
        return [Math.cos(a) * rad, -Hh * 0.25 - ff * Hh * 0.75 * (0.2 + 0.8 * o) + Math.sin(a) * rad * 0.3];
      };
      const [x0, y0] = pt((i - 1) / NP);
      const [x1, y1] = pt(f);
      ctx.strokeStyle = mix(mix(c1, c2, f), '#04061a', pass === 0 ? 0.55 : 0);
      ctx.lineWidth = 3 + f * 9;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      if (pass === 1 && i % 6 === 0) {
        ctx.globalCompositeOperation = 'lighter';
        drawGlow(ctx, x1, y1, 7 + f * 9, c2, glow * 0.8);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
  }
};

// ---- growing a reef ------------------------------------------------------------------------------------------

export function buildReef(seed: number): Reef {
  const r = rng(seed);
  const { W, H, S, dpr } = world;
  const pick = (): [string, string] => PAL[Math.floor(r() * PAL.length)]!;
  const base = [H * 0.805, H * 0.875, H * 0.96];
  const amp = [H * 0.022, H * 0.018, H * 0.014];
  const bumps: [number, number, number][][] = [
    [[0.5, 0.07, 0.16], [0.93, 0.05, 0.1]],
    [[0.16, 0.1, 0.13], [0.82, 0.12, 0.15]],
    [[0.03, 0.09, 0.1], [0.98, 0.1, 0.09]],
  ];
  const phs = [r() * 9, r() * 9, r() * 9, r() * 9, r() * 9, r() * 9];
  const gy = (l: number, x: number): number => {
    let y = base[l]! - amp[l]! * (Math.sin(x * 0.004 / S + phs[l]!) + 0.5 * Math.sin(x * 0.011 / S + phs[l + 3]!));
    for (const [cx, hh, ww] of bumps[l]!) y -= H * hh * Math.exp(-(((x / W - cx) / ww) ** 2));
    return y;
  };
  const fills: [string, string][] = [
    ['#12356b', '#07173d'],
    ['#0d2456', '#040b26'],
    ['#060f30', '#01030c'],
  ];
  const ground: HTMLCanvasElement[] = [];
  const items: Item[][] = [[], [], []];

  for (let l = 0; l < 3; l++) {
    const [cv, ctx] = makeCanvas(W, H, dpr);
    const sc = [0.6, 0.9, 1.3][l]! * S;
    // Rocks first, so the sand runs up against them.
    const nRocks = Math.round((W / (S * 1400)) * [7, 8, 5][l]!) + 2;
    for (let k = 0; k < nRocks; k++) {
      const x = l === 2 ? (r() < 0.5 ? r() * 0.28 : 1 - r() * 0.28) * W : r() * W;
      const rx = (50 + r() * 110) * sc;
      const ry = (30 + r() * 80) * sc;
      const y = gy(l, x) + ry * 0.25;
      const g = ctx.createLinearGradient(0, y - ry, 0, y);
      g.addColorStop(0, mix(fills[l]![0], '#3a5fb0', 0.25));
      g.addColorStop(1, fills[l]![1]);
      ctx.fillStyle = g;
      ctx.beginPath();
      const pts: [number, number][] = [];
      for (let a = Math.PI; a <= TAU + 0.001; a += Math.PI / 9) {
        const j = 0.8 + r() * 0.35;
        pts.push([x + Math.cos(a) * rx * j, y + Math.sin(a) * ry * j]);
      }
      ctx.moveTo(x - rx, y + ry);
      for (const p of pts) ctx.lineTo(p[0], p[1]);
      ctx.lineTo(x + rx, y + ry);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,220,255,0.22)';
      ctx.lineWidth = 1.5 * sc;
      ctx.beginPath();
      for (const p of pts) ctx.lineTo(p[0], p[1]);
      ctx.stroke();
      const c2 = pick()[1];
      ctx.fillStyle = rgba(c2, 0.7);
      for (let d = 0; d < 14; d++) {
        const a = Math.PI + r() * Math.PI;
        const q = r() * 0.75;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * rx * q, y + Math.sin(a) * ry * q, (0.6 + r() * 1.4) * sc, 0, TAU);
        ctx.fill();
      }
    }
    const g = ctx.createLinearGradient(0, base[l]! - H * 0.1, 0, H);
    g.addColorStop(0, fills[l]![0]);
    g.addColorStop(1, fills[l]![1]);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8) ctx.lineTo(x, gy(l, x));
    ctx.lineTo(W, H);
    ctx.fill();
    ctx.strokeStyle = 'rgba(110,225,255,0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= W + 8; x += 8) ctx.lineTo(x, gy(l, x));
    ctx.stroke();
    // Glowing grains in the sand.
    for (let k = 0; k < (W / 5) * (l + 1) * 0.5; k++) {
      const x = r() * W;
      const y = gy(l, x) + 3 + r() * r() * (H - base[l]!) * 1.2;
      ctx.fillStyle = rgba(pick()[1], 0.25 + r() * 0.5);
      ctx.fillRect(x, y, (0.8 + r() * 1.4) * sc, (0.8 + r()) * sc);
    }
    ground.push(cv);

    const n = Math.round((W / (S * 1400)) * [24, 28, 11][l]!) + 3;
    for (let k = 0; k < n; k++) {
      let x = ((k + 0.15 + r() * 0.7) / n) * W;
      if (l === 2) x = (k % 2 === 0 ? r() * 0.3 : 1 - r() * 0.3) * W;
      const [c1, c2] = pick();
      const it: Item = { x, y: gy(l, x) + 5 * sc, sc: sc * (0.7 + r() * 0.6), sway: 0.02 + r() * 0.03, ph: r() * 20, h: 110, bob: 0, open: 1 };
      const kind = r();
      if (kind < 0.2) it.spr = branchCoral(r, c1, c2, false);
      else if (kind < 0.32) {
        it.spr = branchCoral(r, c1, c2, true);
        it.sway = 0.07;
      } else if (kind < 0.41) {
        it.spr = brainCoral(r, c1, c2);
        it.sway = 0;
        it.h = 50;
      } else if (kind < 0.5) {
        it.spr = tableCoral(r, c1, c2);
        it.sway = 0.008;
      } else if (kind < 0.59) it.spr = tubes(r, c1, c2);
      else if (kind < 0.69) it.spr = mushrooms(r, c1, c2);
      else if (kind < 0.76) {
        it.spr = bulbs(r, c1, c2);
        it.sway = 0.09;
      } else if (kind < 0.85) {
        const segs = 9 + Math.floor(r() * 9);
        it.dyn = kelp(mix(c1, '#02030f', 0.2), c2, segs, 20, -1, 1.1 + r() * 1.2);
        it.h = segs * 20;
      } else if (kind < 0.93) {
        it.dyn = anemone(c1, c2, 11 + Math.floor(r() * 6), 44 + r() * 30);
        it.h = 50;
      } else {
        it.dyn = spiral(r() < 0.5 ? '#ff7a3d' : '#b14dff', r() < 0.5 ? '#ff3da6' : '#ffd23d', 34 + r() * 22, 110 + r() * 60);
      }
      items[l]!.push(it);
    }
  }
  // Two spirals where a pointer will find them, and the floating rock with its hanging roots.
  for (const fx of [0.36, 0.63]) {
    const x = W * (fx + (r() - 0.5) * 0.06);
    items[1]!.push({ x, y: gy(1, x) + 4, sc: S * 1.1, sway: 0, ph: r() * 9, h: 130, bob: 0, open: 1, dyn: spiral('#ff7a3d', '#ff3da6', 46, 150) });
  }
  const ix = W * (0.62 + r() * 0.16);
  const iy = H * 0.5;
  const isc = S * 0.85;
  const ph = r() * 9;
  for (let k = 0; k < 5; k++) {
    const [c1, c2] = pick();
    items[0]!.push({ x: ix + (k - 2) * 26 * isc, y: iy - (88 - Math.abs(k - 2) * 26) * isc, sc: isc, sway: 0, ph, h: -100, bob: 7 * S, open: 1, dyn: kelp(mix(c1, '#02030f', 0.3), c2, 5 + Math.floor(r() * 7), 17, 1, 1.4) });
    items[0]![items[0]!.length - 1]!.ph = ph + k * 0.0001;
  }
  items[0]!.push({ x: ix, y: iy, sc: isc, sway: 0, ph, h: 240, bob: 7 * S, open: 1, spr: islet(r) });
  return { ground, items };
}

export function drawReefLayer(ctx: Ctx, reef: Reef, l: number, dt: number): void {
  frameDt = dt;
  const { W, H, t, night } = world;
  ctx.drawImage(reef.ground[l]!, 0, 0, W, H);
  for (const it of reef.items[l]!) {
    const boost = boostAt(it.x, it.y - it.h * it.sc * 0.5);
    const glow = clamp(0.1 + 0.62 * night + boost * 0.6, 0, 1);
    ctx.save();
    ctx.translate(it.x, it.y + (it.bob !== 0 ? Math.sin(t * 0.5 + Math.floor(it.ph)) * it.bob : 0));
    if (it.spr !== undefined) {
      const s = it.spr;
      ctx.transform(1, 0, Math.sin(t * 0.7 + it.ph) * it.sway, 1, 0, 0);
      ctx.scale(it.sc, it.sc);
      ctx.drawImage(s.cv, -s.w / 2, -s.h + 8, s.w, s.h);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = glow * 0.75;
      ctx.drawImage(s.cv, -s.w / 2, -s.h + 8, s.w, s.h);
      ctx.globalAlpha = 1;
      for (let i = 0; i < s.tips.length; i++) {
        const tp = s.tips[i]!;
        drawGlow(ctx, tp[0], tp[1], tp[2] * lerp(1, 1.5, boost > 1 ? 1 : boost), tp[3], glow * (0.62 + 0.38 * Math.sin(t * 2.2 + it.ph + i * 1.7)));
      }
      ctx.globalCompositeOperation = 'source-over';
    } else if (it.dyn !== undefined) {
      ctx.scale(it.sc, it.sc);
      it.dyn(ctx, it, glow, boost);
    }
    ctx.restore();
  }
}
