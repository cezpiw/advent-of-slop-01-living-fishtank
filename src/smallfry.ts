// The small glowing life between the giants: a school of neon fish, drifting jellies and plankton.
import { TAU, clamp, lerp, rgba, drawGlow } from './util';
import type { Ctx } from './util';
import { world } from './world';
import type { Creature } from './creatures';

const NEON = ['#29f5ff', '#ff3df2', '#a6ff4d', '#ffb347', '#b98cff'];

interface Boid {
  x: number;
  y: number;
  vx: number;
  vy: number;
  c: string;
  ph: number;
}

interface Mote {
  x: number;
  y: number;
  ph: number;
  r: number;
  c: string;
}

interface Jelly {
  fx: number;
  ph: number;
  size: number;
  c: string;
  layer: number;
}

export class SmallFry {
  boids: Boid[] = [];
  motes: Mote[] = [];
  jellies: Jelly[] = [];

  constructor() {
    const { W, H } = world;
    for (let i = 0; i < 54; i++) {
      this.boids.push({ x: W * 0.5 + (Math.random() - 0.5) * 200, y: H * 0.5 + (Math.random() - 0.5) * 120, vx: 40, vy: 0, c: NEON[i % 3 === 0 ? 1 : 0]!, ph: Math.random() * 9 });
    }
    for (let i = 0; i < 130; i++) {
      this.motes.push({ x: Math.random() * W, y: Math.random() * H, ph: Math.random() * 30, r: 1.5 + Math.random() * 3.5, c: NEON[Math.floor(Math.random() * NEON.length)]! });
    }
    for (let i = 0; i < 8; i++) {
      this.jellies.push({ fx: (i + Math.random()) / 8, ph: Math.random() * 40, size: 14 + Math.random() * 16, c: NEON[(i + 1) % NEON.length]!, layer: i % 2 });
    }
  }

  update(dt: number, creatures: Creature[]): void {
    const { W, S, surfY, floorY, t, px, py } = world;
    const bs = this.boids;
    let cx = 0;
    let cy = 0;
    let avx = 0;
    let avy = 0;
    for (const b of bs) {
      cx += b.x;
      cy += b.y;
      avx += b.vx;
      avy += b.vy;
    }
    cx /= bs.length;
    cy /= bs.length;
    avx /= bs.length;
    avy /= bs.length;
    // The school follows a slow wandering point, or the food when there is some.
    let gx = W * (0.5 + 0.4 * Math.sin(t * 0.13));
    let gy = lerp(surfY, floorY, 0.5 + 0.34 * Math.sin(t * 0.19 + 1));
    const f = world.food[0];
    if (f !== undefined) {
      gx = f.x;
      gy = f.y;
    }
    const sep = 16 * S;
    for (const b of bs) {
      let ax = (cx - b.x) * 0.25 + (avx - b.vx) * 0.6 + clamp(gx - b.x, -300, 300) * 0.5;
      let ay = (cy - b.y) * 0.25 + (avy - b.vy) * 0.6 + clamp(gy - b.y, -300, 300) * 0.5;
      for (const o of bs) {
        const dx = b.x - o.x;
        const dy = b.y - o.y;
        const d2 = dx * dx + dy * dy;
        if (o !== b && d2 < sep * sep) {
          const k = 60 / (Math.sqrt(d2) + 1);
          ax += dx * k;
          ay += dy * k;
        }
      }
      const flee = (ox: number, oy: number, rad: number, force: number): void => {
        const dx = b.x - ox;
        const dy = b.y - oy;
        const d = Math.hypot(dx, dy);
        if (d < rad) {
          ax += (dx / (d + 1)) * force * (1 - d / rad);
          ay += (dy / (d + 1)) * force * (1 - d / rad);
        }
      };
      for (const c of creatures) if (c.layer === 1) flee(c.x, c.y, c.L * 0.55, 1400);
      flee(px, py, 90 * S, 1600);
      ax += Math.sin(t * 3 + b.ph) * 30;
      ay += Math.cos(t * 2.3 + b.ph) * 30;
      b.vx += ax * dt;
      b.vy += ay * dt;
      const sp = Math.hypot(b.vx, b.vy) || 1;
      const lim = clamp(sp, 45 * S, 150 * S);
      b.vx = (b.vx / sp) * lim;
      b.vy = (b.vy / sp) * lim;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < surfY + 14 * S) b.vy += 300 * dt;
      if (b.y > floorY) b.vy -= 300 * dt;
    }
    for (const m of this.motes) {
      let vx = 7 + Math.sin(t * 0.3 + m.ph) * 6;
      let vy = Math.cos(t * 0.23 + m.ph * 1.3) * 5 - 1.5;
      const dx = m.x - px;
      const dy = m.y - py;
      const d = Math.hypot(dx, dy);
      if (d < 170 * S) {
        // The pointer stirs the water.
        const k = (1 - d / (170 * S)) * 90;
        vx += (-dy / (d + 1)) * k;
        vy += (dx / (d + 1)) * k;
      }
      m.x += vx * dt * S;
      m.y += vy * dt * S;
      if (m.x > W + 10) m.x = -10;
      if (m.y < surfY + 6) m.y = world.H - 10;
      if (m.y > world.H) m.y = surfY + 10;
    }
  }

  drawSchool(ctx: Ctx): void {
    const S = world.S;
    const len = 6 * S;
    for (const b of this.boids) {
      const a = Math.atan2(b.vy, b.vx);
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(a);
      ctx.fillStyle = b.c;
      ctx.beginPath();
      ctx.ellipse(0, 0, len, len * 0.38, 0, 0, TAU);
      ctx.moveTo(-len * 0.8, 0);
      ctx.lineTo(-len * 1.7, -len * 0.5 + Math.sin(world.t * 14 + b.ph) * len * 0.25);
      ctx.lineTo(-len * 1.7, len * 0.5 + Math.sin(world.t * 14 + b.ph) * len * 0.25);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const b of this.boids) drawGlow(ctx, b.x, b.y, len * 2.6, b.c, 0.25 + 0.5 * world.night);
    ctx.globalCompositeOperation = 'source-over';
  }

  drawMotes(ctx: Ctx): void {
    const { S, t, night } = world;
    ctx.globalCompositeOperation = 'lighter';
    for (const m of this.motes) {
      drawGlow(ctx, m.x, m.y, m.r * S * 1.6, m.c, (0.1 + 0.55 * night) * (0.55 + 0.45 * Math.sin(t * 1.8 + m.ph)));
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  drawJellies(ctx: Ctx, layer: number): void {
    const { W, S, surfY, floorY, t, night } = world;
    for (const j of this.jellies) {
      if (j.layer !== layer) continue;
      const beat = Math.sin(t * 1.5 + j.ph);
      const s = j.size * S * (layer === 0 ? 0.7 : 1);
      const x = W * j.fx + Math.sin(t * 0.07 + j.ph) * W * 0.07;
      const y = lerp(surfY + s * 3, floorY - s * 2, 0.5 + 0.48 * Math.sin(t * 0.045 + j.ph * 1.7)) - beat * s * 0.25;
      const w = s * (1 - beat * 0.14);
      const h = s * 0.8 * (1 + beat * 0.14);
      ctx.strokeStyle = rgba(j.c, 0.55);
      ctx.lineWidth = Math.max(0.8, s * 0.05);
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const bx = (k / 5 - 0.5) * w * 1.5;
        ctx.moveTo(x + bx, y);
        for (let q = 1; q <= 6; q++) ctx.lineTo(x + bx + Math.sin(t * 2 + j.ph + k + q * 0.8) * s * 0.14 * q * 0.5, y + q * s * (0.32 + (k % 2) * 0.1));
      }
      ctx.stroke();
      ctx.fillStyle = rgba(j.c, 0.3);
      ctx.beginPath();
      ctx.ellipse(x, y, w, h, 0, Math.PI, TAU);
      ctx.quadraticCurveTo(x, y + h * 0.3, x - w, y);
      ctx.fill();
      ctx.strokeStyle = rgba(j.c, 0.9);
      ctx.beginPath();
      ctx.ellipse(x, y, w, h, 0, Math.PI, TAU);
      ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(ctx, x, y - h * 0.3, s * 1.9, j.c, 0.2 + 0.5 * night + beat * 0.1);
      ctx.globalCompositeOperation = 'source-over';
    }
  }
}
