import { TAU, rand } from './math';

export interface Particle {
  x: number;
  y: number;
  /** Height above the floor, used by the 3D renderer. */
  h: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  drag: number;
}

export interface Ring {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  max: number;
  color: string;
  width: number;
}

interface FloatText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  max: number;
}

const MAX_PARTICLES = 1800;

/** Particles, shockwave rings and floating text. All drawn additively for the neon look. */
export class Effects {
  readonly particles: Particle[] = [];
  readonly rings: Ring[] = [];
  private texts: FloatText[] = [];

  clear(): void {
    this.particles.length = 0;
    this.rings.length = 0;
    this.texts.length = 0;
  }

  particle(x: number, y: number, vx: number, vy: number, life: number, size: number, color: string, drag = 3): void {
    if (this.particles.length >= MAX_PARTICLES) return;
    this.particles.push({ x, y, h: rand(4, 26), vx, vy, life, max: life, size, color, drag });
  }

  burst(x: number, y: number, color: string, count: number, speed: number, size = 3, life = 0.5): void {
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU);
      const s = rand(0.2, 1) * speed;
      this.particle(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.5, 1) * life, rand(0.6, 1.2) * size, color);
    }
  }

  /** Sparks sprayed in a cone around `angle`. */
  spray(x: number, y: number, angle: number, spread: number, color: string, count: number, speed: number, size = 2.5, life = 0.3): void {
    for (let i = 0; i < count; i++) {
      const a = angle + rand(-spread, spread);
      const s = rand(0.3, 1) * speed;
      this.particle(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.5, 1) * life, size, color, 5);
    }
  }

  ring(x: number, y: number, maxR: number, color: string, life = 0.35, width = 3): void {
    this.rings.push({ x, y, r: 0, maxR, life, max: life, color, width });
  }

  text(x: number, y: number, text: string, color: string, life = 0.9): void {
    this.texts.push({ x, y, text, color, life, max: life });
  }

  update(dt: number): void {
    const ps = this.particles;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life -= dt;
      if (p.life <= 0) {
        ps[i] = ps[ps.length - 1];
        ps.pop();
        continue;
      }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vy *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const t = 1 - r.life / r.max;
      r.r = r.maxR * (1 - (1 - t) * (1 - t));
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      t.y -= 30 * dt;
      if (t.life <= 0) this.texts.splice(i, 1);
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.particles) {
      const a = p.life / p.max;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      const s = p.size * (0.5 + 0.5 * a);
      ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
    for (const r of this.rings) {
      const a = r.life / r.max;
      ctx.globalAlpha = a;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * (0.5 + a);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, TAU);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.textAlign = 'center';
    ctx.font = 'bold 14px "Segoe UI", sans-serif';
    for (const t of this.texts) {
      ctx.globalAlpha = Math.min(1, (t.life / t.max) * 2);
      ctx.fillStyle = t.color;
      ctx.shadowColor = t.color;
      ctx.shadowBlur = 8;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.restore();
  }
}

/**
 * Stroke the current path with a cheap fake glow (wide faint passes + a crisp core).
 * Much faster than shadowBlur when many objects are on screen.
 */
export function neonStroke(ctx: CanvasRenderingContext2D, color: string, width: number, core = '#ffffff'): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.12;
  ctx.lineWidth = width * 5;
  ctx.stroke();
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = width * 2.5;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.lineWidth = width;
  ctx.stroke();
  if (core) {
    ctx.strokeStyle = core;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = Math.max(1, width * 0.4);
    ctx.stroke();
  }
  ctx.restore();
}

/** Fill the current path with a translucent color, then neon-stroke its outline. */
export function neonShape(ctx: CanvasRenderingContext2D, color: string, width = 2, fillAlpha = 0.18): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = fillAlpha;
  ctx.fill();
  ctx.restore();
  neonStroke(ctx, color, width);
}

export function polygonPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, sides: number, rot: number): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rot + (i / sides) * TAU;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}
