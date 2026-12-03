import { sfx } from '../audio';
import { neonShape, neonStroke } from '../fx';
import type { Game } from '../game';
import { TAU, dist, rand } from '../math';
import { Enemy, type Scaling } from './base';
import { Crawler } from './crawler';

const PRIME_TIME = 0.8;

/**
 * Lumbering brood walker. When it reaches you it primes, explodes, and releases a
 * swarm of crawlers. Killing it early only releases a few — and without the blast.
 */
export class Walker extends Enemy {
  readonly kind = 'walker';
  private prime = 0;
  private scale: Scaling;

  constructor(x: number, y: number, scale: Scaling) {
    super(x, y, { hp: 65, r: 22, color: '#8cff3a', score: 50, contactDamage: 0 }, scale);
    this.scale = { ...scale, elite: false };
  }

  get threat(): number {
    return this.prime > 0 ? 1 : 0;
  }

  protected think(game: Game, dt: number): void {
    const p = game.player;
    this.angle = Math.atan2(p.y - this.y, p.x - this.x);
    if (this.prime > 0) {
      this.prime -= dt;
      this.vx *= 0.9;
      this.vy *= 0.9;
      if (this.prime <= 0) this.detonate(game);
      return;
    }
    this.steer(p.x - this.x, p.y - this.y, 55, dt, 2);
    if (!p.dead && dist(this.x, this.y, p.x, p.y) < this.r + p.r + 50) {
      this.prime = PRIME_TIME;
      sfx.play('charge');
    }
  }

  private detonate(game: Game): void {
    game.explode(this.x, this.y, 95, 26 * this.dmgMul, this.color);
    this.release(game, this.elite ? 8 : 5);
    this.kill(game, false);
  }

  private release(game: Game, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rand(-0.3, 0.3);
      game.addEnemy(new Crawler(this.x, this.y, this.scale, a, rand(180, 300)));
    }
  }

  protected onDeath(game: Game, byPlayer: boolean): void {
    if (byPlayer) {
      // Killed before reaching you: a small pop and a few crawlers.
      super.onDeath(game, byPlayer);
      this.release(game, this.elite ? 5 : 3);
    }
  }

  protected drawBody(ctx: CanvasRenderingContext2D, game: Game): void {
    const { x, y, r } = this;
    const priming = this.prime > 0;
    const pulse = priming ? 1 + 0.15 * Math.sin(game.time * 40) : 1;

    // Legs, animated by distance walked.
    const step = this.age * 6;
    for (let i = 0; i < 6; i++) {
      const base = (i / 6) * TAU + 0.5;
      const swing = Math.sin(step + i * Math.PI) * 0.25;
      const a = base + swing;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(base) * r * 0.8, y + Math.sin(base) * r * 0.8);
      const kx = x + Math.cos(a) * (r + 10);
      const ky = y + Math.sin(a) * (r + 10);
      ctx.lineTo(kx, ky);
      ctx.lineTo(kx + Math.cos(a + 0.6) * 8, ky + Math.sin(a + 0.6) * 8);
      neonStroke(ctx, this.color, 2, '');
    }

    ctx.beginPath();
    ctx.arc(x, y, r * pulse, 0, TAU);
    neonShape(ctx, priming && Math.sin(game.time * 40) > 0 ? '#ffffff' : this.color, 3, 0.22);

    // Egg sacs (the crawlers inside)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + this.age * 0.5;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, 3.5 + Math.sin(this.age * 4 + i) * 1, 0, TAU);
      ctx.fillStyle = '#c8ff9a';
      ctx.fill();
    }

    if (priming) {
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.strokeStyle = '#ff4040';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 95, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }
}
