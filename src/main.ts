// Tiny Giants: a living fishtank. Sets up the canvas, runs the clock, and draws the tank from back to front.
import { clamp, mix, rgba, smooth } from './util';
import type { Ctx } from './util';
import { world, updateLoose, drawLoose, feed, pulse } from './world';
import { buildReef, drawReefLayer } from './reef';
import type { Reef } from './reef';
import { Creature, makeCreatures } from './creatures';
import { SmallFry } from './smallfry';

const need = <T extends Element>(sel: string): T => {
  const el = document.querySelector<T>(sel);
  if (el === null) throw new Error(`Missing ${sel} in index.html`);
  return el;
};

const canvas = need<HTMLCanvasElement>('#tank');
const lightBtn = need<HTMLButtonElement>('#light');
const showBtn = need<HTMLButtonElement>('#show');
const hint = need<HTMLElement>('#hint');
const ctx: Ctx = (() => {
  const c = canvas.getContext('2d', { alpha: false });
  if (c === null) throw new Error('No 2D canvas here');
  return c;
})();

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || Math.floor(Math.random() * 1e9);
type Light = 'auto' | 'night' | 'day';
let light: Light = (['auto', 'night', 'day'] as const).find((l) => l === params.get('light')) ?? 'auto';

let reef: Reef;
let creatures: Creature[] = [];
let fry: SmallFry;
let hovered: Creature | undefined;

function measure(): void {
  const W = window.innerWidth;
  const H = window.innerHeight;
  world.W = W;
  world.H = H;
  world.dpr = Math.min(window.devicePixelRatio || 1, 2);
  world.S = clamp(Math.min(W / 1400, H / 780), 0.42, 1.6);
  world.surfY = H * 0.13;
  world.floorY = H * 0.8;
  canvas.width = Math.round(W * world.dpr);
  canvas.height = Math.round(H * world.dpr);
  reef = buildReef(seed);
  for (const c of creatures) {
    c.resize();
    c.x = clamp(c.x, 0, W);
    if (!c.air) c.y = clamp(c.y, world.surfY + c.L * 0.2, world.floorY);
  }
}

measure();
creatures = makeCreatures();
fry = new SmallFry();

let resizeTimer = 0;
window.addEventListener('resize', () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(measure, 160);
});

// ---- hands on the glass --------------------------------------------------------------------------------------

canvas.addEventListener('pointermove', (e) => {
  world.px = e.clientX;
  world.py = e.clientY;
});
canvas.addEventListener('pointerleave', () => {
  world.px = world.py = -9999;
});
canvas.addEventListener('pointerdown', (e) => {
  world.px = e.clientX;
  world.py = e.clientY;
  pulse(e.clientX, e.clientY, 240 * world.S, '#9ff7ff');
  if (e.clientY > world.surfY) feed(e.clientX, e.clientY);
  hint.classList.add('gone');
});

function setLight(l: Light): void {
  light = l;
  lightBtn.textContent = `Light: ${l}`;
}
setLight(light);
lightBtn.addEventListener('click', () => setLight(light === 'auto' ? 'night' : light === 'night' ? 'day' : 'auto'));

function showtime(): void {
  for (const c of creatures) c.excite(Math.random() * 2.5);
  pulse(world.W / 2, world.floorY, world.W * 0.9, '#ff3df2');
  pulse(world.W / 2, world.floorY, world.W * 0.6, '#29f5ff');
}
showBtn.addEventListener('click', showtime);
window.addEventListener('keydown', (e) => {
  if (e.key === 'n' || e.key === 'N') lightBtn.click();
  if (e.key === ' ') {
    e.preventDefault();
    showtime();
  }
});
window.setTimeout(() => hint.classList.add('gone'), 14000);

// ---- drawing -------------------------------------------------------------------------------------------------

function nightNow(t: number): number {
  if (light !== 'auto') return light === 'night' ? 1 : 0;
  // 40 s of night, 8 s of dawn, 20 s of day, 8 s of dusk.
  const p = (t + 8) % 76;
  if (p < 40) return 1;
  if (p < 48) return 1 - smooth((p - 40) / 8);
  if (p < 68) return 0;
  return smooth((p - 68) / 8);
}

function backdrop(): void {
  const { W, H, surfY, night: n, t, S } = world;
  // The air above the water, and the back wall of the tank.
  const air = ctx.createLinearGradient(0, 0, 0, surfY);
  air.addColorStop(0, '#02040b');
  air.addColorStop(1, mix('#123a4c', '#081a33', n));
  ctx.fillStyle = air;
  ctx.fillRect(0, 0, W, surfY + 6);
  const water = ctx.createLinearGradient(0, surfY, 0, H);
  water.addColorStop(0, mix('#3fcbe6', '#0c3a7a', n));
  water.addColorStop(0.45, mix('#1273b8', '#081650', n));
  water.addColorStop(1, mix('#0a3b7c', '#030624', n));
  ctx.fillStyle = water;
  ctx.fillRect(0, surfY - 4, W, H);
  // Shafts of light from above: sun by day, a cold moon by night.
  ctx.globalCompositeOperation = 'lighter';
  const ray = ctx.createLinearGradient(0, surfY, 0, H * 0.92);
  ray.addColorStop(0, rgba(mix('#d8fbff', '#7fa8ff', n), 0.13 - 0.085 * n));
  ray.addColorStop(1, 'rgba(120,200,255,0)');
  ctx.fillStyle = ray;
  for (let i = 0; i < 8; i++) {
    const x = (W * (i + 0.5)) / 8 + Math.sin(t * 0.21 + i * 1.9) * 60 * S;
    const w = (18 + 22 * (0.5 + 0.5 * Math.sin(t * 0.33 + i * 2.7))) * S;
    const slant = (x - W / 2) * 0.25 + Math.sin(t * 0.15 + i) * 30 * S;
    ctx.beginPath();
    ctx.moveTo(x - w, surfY);
    ctx.lineTo(x + w, surfY);
    ctx.lineTo(x + w * 3.4 + slant, H * 0.92);
    ctx.lineTo(x - w * 3.4 + slant, H * 0.92);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}

function surface(): void {
  const { W, surfY, t, S, night: n } = world;
  const y = (x: number): number => surfY + Math.sin(x * 0.018 / S + t * 1.4) * 3 * S + Math.sin(x * 0.047 / S - t * 2.2) * 1.5 * S;
  ctx.beginPath();
  for (let x = 0; x <= W + 10; x += 10) ctx.lineTo(x, y(x));
  ctx.strokeStyle = rgba('#8fe9ff', 0.16);
  ctx.lineWidth = 9 * S;
  ctx.stroke();
  ctx.strokeStyle = rgba(mix('#eaffff', '#9fd0ff', n), 0.85);
  ctx.lineWidth = 1.6 * S;
  ctx.stroke();
}

function glass(): void {
  const { W, H } = world;
  const v = ctx.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.35, W / 2, H * 0.5, Math.hypot(W, H) * 0.62);
  v.addColorStop(0, 'rgba(0,0,12,0)');
  v.addColorStop(1, 'rgba(0,0,12,0.72)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
  // A reflection on the glass.
  const g = ctx.createLinearGradient(0, 0, W * 0.5, H * 0.9);
  g.addColorStop(0.18, 'rgba(255,255,255,0)');
  g.addColorStop(0.22, 'rgba(255,255,255,0.045)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.01)');
  g.addColorStop(0.31, 'rgba(255,255,255,0.035)');
  g.addColorStop(0.35, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function label(c: Creature): void {
  const S = Math.max(0.85, world.S);
  const text = `${c.sp.name}  ·  ${c.scale()} scale`;
  ctx.font = `600 ${13 * S}px system-ui, sans-serif`;
  const w = ctx.measureText(text).width + 22 * S;
  const h = 26 * S;
  const x = clamp(c.x - w / 2, 6, world.W - w - 6);
  const y = Math.max(6, c.y - c.L * 0.2 - h - 14 * S);
  ctx.fillStyle = 'rgba(3,8,30,0.78)';
  ctx.strokeStyle = rgba(c.sp.glow, 0.8);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#eafcff';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 11 * S, y + h / 2 + 0.5);
}

let last = performance.now();
// ?t=12 starts the clock later, to take pictures of a tank that is already busy.
world.t = Number(params.get('t')) || 0;

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  world.t += dt;
  world.night += (nightNow(world.t) - world.night) * Math.min(1, dt * 2.5);

  for (const c of creatures) c.update(dt);
  fry.update(dt, creatures);
  updateLoose(dt);
  hovered = undefined;
  for (const c of creatures) if (c.hit(world.px, world.py) && (hovered === undefined || c.layer >= hovered.layer)) hovered = c;

  const { W, H, dpr, surfY, night } = world;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  backdrop();
  drawReefLayer(ctx, reef, 0, dt);
  fry.drawJellies(ctx, 0);
  for (const c of creatures) if (c.layer === 0) c.draw(ctx);
  // Haze: what is far away fades into the water.
  ctx.fillStyle = rgba(mix('#1478bb', '#07144a', night), 0.3);
  ctx.fillRect(0, surfY, W, H);
  drawReefLayer(ctx, reef, 1, dt);
  fry.drawJellies(ctx, 1);
  fry.drawSchool(ctx);
  for (const c of creatures) if (c.layer === 1) c.draw(ctx);
  drawReefLayer(ctx, reef, 2, dt);
  fry.drawMotes(ctx);
  drawLoose(ctx);
  surface();
  glass();
  if (hovered !== undefined) label(hovered);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
