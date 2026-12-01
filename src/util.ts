// Small maths, colour and canvas helpers shared by the whole tank.
export type Ctx = CanvasRenderingContext2D;

export const TAU = Math.PI * 2;
export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (t: number): number => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

/** Seeded random numbers (mulberry32), so one seed always grows the same reef. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgba(hex: string, a: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/** Blend of two hex colours, as a hex colour. */
export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  const c = (x: number, y: number): number => Math.round(lerp(x, y, clamp(t, 0, 1)));
  const n = (c(r1, r2) << 16) | (c(g1, g2) << 8) | c(b1, b2);
  return `#${n.toString(16).padStart(6, '0')}`;
}

export function makeCanvas(w: number, h: number, dpr: number): [HTMLCanvasElement, Ctx] {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.ceil(w * dpr));
  cv.height = Math.max(1, Math.ceil(h * dpr));
  const ctx = cv.getContext('2d');
  if (ctx === null) throw new Error('No 2D canvas here');
  ctx.scale(dpr, dpr);
  return [cv, ctx];
}

const glows = new Map<string, HTMLCanvasElement>();

/** A soft dot of light. Much cheaper than shadowBlur: one small picture per colour, drawn many times. */
export function drawGlow(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number): void {
  if (alpha <= 0.004 || r <= 0) return;
  let g = glows.get(color);
  if (g === undefined) {
    const [cv, c] = makeCanvas(64, 64, 1);
    const grad = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.14, rgba(color, 0.9));
    grad.addColorStop(0.42, rgba(color, 0.28));
    grad.addColorStop(1, rgba(color, 0));
    c.fillStyle = grad;
    c.fillRect(0, 0, 64, 64);
    glows.set(color, cv);
    g = cv;
  }
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(g, x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}
