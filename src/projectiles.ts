import type { Enemy } from './enemies';
import { neonStroke } from './fx';
import { TAU, clamp } from './math';

/** Player bullet. */
export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  pierce: number;
  life: number;
  r: number;
  hit: Set<Enemy>;
  dead: boolean;
}

/** Nail fired by a nail-gun drone. */
export interface Nail {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  life: number;
  r: number;
}

/** Lobbed bomb: flies from start to target on an arc, then ticks down a fuse. */
export interface Bomb {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number;
  flight: number;
  fuse: number;
  fuseMax: number;
  radius: number;
  dmg: number;
}

/** Slowing goo puddle left by crawlers. */
export interface Goo {
  x: number;
  y: number;
  r: number;
  life: number;
  max: number;
  seed: number;
}

export function drawBullet(ctx: CanvasRenderingContext2D, b: Bullet): void {
  const sp = Math.hypot(b.vx, b.vy) || 1;
  const tail = 14 + b.r * 2;
  ctx.beginPath();
  ctx.moveTo(b.x - (b.vx / sp) * tail, b.y - (b.vy / sp) * tail);
  ctx.lineTo(b.x, b.y);
  neonStroke(ctx, '#3cf4ff', b.r);
}

export function drawNail(ctx: CanvasRenderingContext2D, n: Nail): void {
  const sp = Math.hypot(n.vx, n.vy) || 1;
  ctx.beginPath();
  ctx.moveTo(n.x - (n.vx / sp) * 12, n.y - (n.vy / sp) * 12);
  ctx.lineTo(n.x, n.y);
  neonStroke(ctx, '#ff9a2e', 2.5, '#fff3c0');
}

export function bombPos(b: Bomb): { x: number; y: number; h: number } {
  const t = clamp(b.t / b.flight, 0, 1);
  return {
    x: b.sx + (b.tx - b.sx) * t,
    y: b.sy + (b.ty - b.sy) * t,
    h: Math.sin(t * Math.PI) * 120,
  };
}

/** Ground layer: warning circle at the landing spot. */
export function drawBombWarning(ctx: CanvasRenderingContext2D, b: Bomb, time: number): void {
  const landed = b.t >= b.flight;
  const progress = landed ? 1 - b.fuse / b.fuseMax : b.t / b.flight;
  ctx.save();
  ctx.beginPath();
  ctx.arc(b.tx, b.ty, b.radius, 0, TAU);
  ctx.fillStyle = '#ff2a2a';
  ctx.globalAlpha = 0.06 + 0.1 * progress;
  ctx.fill();
  ctx.globalAlpha = landed ? 0.5 + 0.5 * Math.sin(time * 30) : 0.45;
  ctx.setLineDash([10, 8]);
  ctx.lineDashOffset = -time * 40;
  ctx.strokeStyle = '#ff4040';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.setLineDash([]);
  // Inner circle grows to show the fuse.
  ctx.beginPath();
  ctx.arc(b.tx, b.ty, b.radius * progress, 0, TAU);
  ctx.globalAlpha = 0.25;
  ctx.stroke();
  ctx.restore();
}

/** Air layer: the bomb itself with its shadow. */
export function drawBomb(ctx: CanvasRenderingContext2D, b: Bomb, time: number): void {
  const p = bombPos(b);
  ctx.save();
  ctx.fillStyle = '#000';
  ctx.globalAlpha = 0.4;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, 9, 5, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
  const blink = b.t >= b.flight && Math.sin(time * 40) > 0;
  ctx.beginPath();
  ctx.arc(p.x, p.y - p.h, 8, 0, TAU);
  neonStroke(ctx, blink ? '#ffffff' : '#ff4d3a', 3);
}

export function drawGoo(ctx: CanvasRenderingContext2D, g: Goo, time: number): void {
  const fade = Math.min(1, g.life / 0.8);
  ctx.save();
  ctx.globalAlpha = 0.16 * fade;
  ctx.fillStyle = '#4dd12a';
  // Wobbly blob made of a few overlapping circles.
  for (let i = 0; i < 5; i++) {
    const a = g.seed + i * 1.3;
    const off = g.r * 0.35;
    const rr = g.r * (0.55 + 0.1 * Math.sin(time * 2 + a * 3));
    ctx.beginPath();
    ctx.arc(g.x + Math.cos(a) * off, g.y + Math.sin(a) * off, rr, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 0.5 * fade;
  ctx.strokeStyle = '#9dff5a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(g.x, g.y, g.r * 0.92, 0, TAU);
  ctx.stroke();
  // Bubbles
  ctx.fillStyle = '#c8ff9a';
  for (let i = 0; i < 3; i++) {
    const a = g.seed * 7 + i * 2.1 + time * 0.6;
    const rr = g.r * 0.5 * ((Math.sin(a * 1.7) + 1) / 2);
    ctx.globalAlpha = 0.6 * fade * ((Math.sin(time * 3 + i) + 1) / 2);
    ctx.beginPath();
    ctx.arc(g.x + Math.cos(a) * rr, g.y + Math.sin(a) * rr, 3, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
