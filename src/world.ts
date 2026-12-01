// What every part of the tank shares: its size, the clock, the light, the pointer, and the small loose things
// (bubbles, splashes, food, rings of whale song).
import { TAU, clamp, drawGlow } from './util';
import type { Ctx } from './util';

interface Particle {
  kind: 'bubble' | 'drop' | 'mist' | 'spark';
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  max: number;
  color: string;
}

export interface Food {
  x: number;
  y: number;
  ph: number;
  life: number;
}

interface Pulse {
  x: number;
  y: number;
  r: number;
  max: number;
  color: string;
}

export const world = {
  W: 0,
  H: 0,
  /** Size of everything, 1 on a 1400 px wide window. */
  S: 1,
  dpr: 1,
  surfY: 0,
  floorY: 0,
  t: 0,
  /** 0 in daylight, 1 at night, when the reef glows. */
  night: 1,
  px: -9999,
  py: -9999,
  particles: [] as Particle[],
  food: [] as Food[],
  pulses: [] as Pulse[],
};

const P = world.particles;

export function bubble(x: number, y: number, r: number): void {
  if (P.length > 500 || y < world.surfY + 4) return;
  P.push({ kind: 'bubble', x, y, vx: (Math.random() - 0.5) * 10, vy: -(26 + r * 9), r, life: 0, max: 30, color: '' });
}

export function splash(x: number, power: number): void {
  const S = world.S;
  for (let i = 0; i < 26 * power; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.7;
    const v = (120 + Math.random() * 300) * Math.sqrt(power) * S;
    P.push({
      kind: 'drop',
      x: x + (Math.random() - 0.5) * 40 * power * S,
      y: world.surfY - 1,
      vx: Math.cos(a) * v * 0.6,
      vy: Math.sin(a) * v,
      r: (1 + Math.random() * 2.4) * S,
      life: 0,
      max: 3,
      color: '',
    });
  }
  for (let i = 0; i < 14 * power; i++) {
    bubble(x + (Math.random() - 0.5) * 70 * power * S, world.surfY + 8 + Math.random() * 60 * S, (1 + Math.random() * 3) * S);
  }
  world.pulses.push({ x, y: world.surfY, r: 10, max: 320 * power * S, color: '#7fe9ff' });
}

export function mist(x: number, y: number, power: number): void {
  for (let i = 0; i < 18; i++) {
    P.push({
      kind: 'mist',
      x: x + (Math.random() - 0.5) * 6,
      y,
      vx: (Math.random() - 0.5) * 34 * power,
      vy: -(50 + Math.random() * 130) * power,
      r: (3 + Math.random() * 5) * power,
      life: 0,
      max: 0.9 + Math.random() * 0.7,
      color: '',
    });
  }
}

export function spark(x: number, y: number, color: string, n: number): void {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU;
    const v = 20 + Math.random() * 70;
    P.push({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 5 + Math.random() * 9, life: 0, max: 0.5 + Math.random() * 0.6, color });
  }
}

export function pulse(x: number, y: number, max: number, color: string): void {
  world.pulses.push({ x, y, r: 6, max, color });
}

export function feed(x: number, y: number): void {
  const S = world.S;
  for (let i = 0; i < 9; i++) {
    world.food.push({
      x: x + (Math.random() - 0.5) * 70 * S,
      y: Math.max(world.surfY + 10, y + (Math.random() - 0.5) * 50 * S),
      ph: Math.random() * TAU,
      life: 0,
    });
  }
}

/** Extra glow for a reef thing at (x, y): the pointer and passing rings of whale song wake the reef up. */
export function boostAt(x: number, y: number): number {
  const S = world.S;
  let b = 0;
  const dp = Math.hypot(x - world.px, y - world.py);
  if (dp < 230 * S) b += (1 - dp / (230 * S)) * 0.9;
  for (const p of world.pulses) {
    const d = Math.abs(Math.hypot(x - p.x, y - p.y) - p.r);
    if (d < 70 * S) b += (1 - d / (70 * S)) * (1 - p.r / p.max) * 1.1;
  }
  return b;
}

export function updateLoose(dt: number): void {
  const { S, surfY } = world;
  for (let i = P.length - 1; i >= 0; i--) {
    const p = P[i]!;
    p.life += dt;
    let dead = p.life > p.max;
    if (p.kind === 'bubble') {
      p.x += (p.vx + Math.sin(p.life * 5 + p.r * 9) * 9) * dt * S;
      p.y += p.vy * dt * S;
      dead ||= p.y < surfY + 2;
    } else if (p.kind === 'drop') {
      p.vy += 900 * S * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      dead ||= p.y > surfY + 2 && p.vy > 0;
    } else {
      const drag = Math.exp(-dt * 2.2);
      p.vx *= drag;
      p.vy *= drag;
      p.x += p.vx * dt * S;
      p.y += p.vy * dt * S;
    }
    if (dead) {
      P[i] = P[P.length - 1]!;
      P.pop();
    }
  }
  for (let i = world.food.length - 1; i >= 0; i--) {
    const f = world.food[i]!;
    f.life += dt;
    f.y += 16 * S * dt;
    f.x += Math.sin(world.t * 2 + f.ph) * 8 * S * dt;
    if (f.life > 22 || f.y > world.floorY + 30 * S) world.food.splice(i, 1);
  }
  for (let i = world.pulses.length - 1; i >= 0; i--) {
    const p = world.pulses[i]!;
    p.r += (110 + p.max * 0.35) * dt;
    if (p.r > p.max) world.pulses.splice(i, 1);
  }
}

export function drawLoose(ctx: Ctx): void {
  const { S, t } = world;
  // Rings of song and taps on the glass.
  ctx.globalCompositeOperation = 'lighter';
  for (const p of world.pulses) {
    const a = (1 - p.r / p.max) * 0.5;
    ctx.strokeStyle = p.color;
    for (let k = 0; k < 3; k++) {
      const r = p.r - k * 16 * S;
      if (r <= 0) continue;
      ctx.globalAlpha = a * (1 - k * 0.3);
      ctx.lineWidth = (2.2 - k * 0.6) * S;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  // Food: a little cloud of glowing krill.
  for (const f of world.food) {
    const a = clamp(f.life * 4, 0, 1) * clamp((22 - f.life) / 2, 0, 1);
    drawGlow(ctx, f.x, f.y, (7 + Math.sin(t * 6 + f.ph) * 2) * S, '#ffb86b', a);
  }
  for (const p of P) {
    if (p.kind === 'spark') drawGlow(ctx, p.x, p.y, p.r * S * (1 - p.life / p.max), p.color, 1 - p.life / p.max);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.lineWidth = Math.max(0.75, S);
  for (const p of P) {
    if (p.kind === 'bubble') {
      ctx.strokeStyle = 'rgba(200,245,255,0.55)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillRect(p.x - p.r * 0.45, p.y - p.r * 0.5, p.r * 0.35, p.r * 0.35);
    } else if (p.kind === 'drop') {
      ctx.fillStyle = 'rgba(205,240,255,0.85)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, TAU);
      ctx.fill();
    } else if (p.kind === 'mist') {
      const k = p.life / p.max;
      ctx.fillStyle = `rgba(215,240,255,${0.3 * (1 - k)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * S * (1 + k * 2.5), 0, TAU);
      ctx.fill();
    }
  }
}
