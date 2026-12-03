import { sfx } from '../audio';
import { neonShape } from '../fx';
import type { Game } from '../game';
import { TAU, dist, rand } from '../math';
import { Enemy, type Scaling } from './base';

/** Tiny skittering drone. Pops on contact into a puddle of slowing goo. */
export class Crawler extends Enemy {
  readonly kind = 'crawler';
  private stun: number;
  private wobble = rand(0, TAU);

  /** `launchAngle`/`launchSpeed` fling it out of a walker; omit for a regular warp-in spawn. */
  constructor(x: number, y: number, scale: Scaling, launchAngle?: number, launchSpeed = 0) {
    const launched = launchAngle !== undefined;
    super(x, y, { hp: 6, r: 7, color: '#5dff5d', score: 10, contactDamage: 0, warp: launched ? 0 : 0.6 }, scale);
    if (launched) {
      this.vx = Math.cos(launchAngle) * launchSpeed;
      this.vy = Math.sin(launchAngle) * launchSpeed;
    }
    this.stun = launched ? 0.4 : 0;
  }

  protected think(game: Game, dt: number): void {
    const p = game.player;
    if (this.stun > 0) {
      this.stun -= dt;
      this.vx *= 0.92;
      this.vy *= 0.92;
      return;
    }
    this.wobble += dt * 9;
    const dx = p.x - this.x;
    const dy = p.y - this.y;
    this.angle = Math.atan2(dy, dx);
    const side = Math.sin(this.wobble) * 0.6;
    this.steer(dx - dy * side, dy + dx * side, 140, dt, 6);

    if (!p.dead && dist(this.x, this.y, p.x, p.y) < this.r + p.r + 3) {
      p.damage(game, 6 * this.dmgMul, this.x, this.y);
      game.spawnGoo(this.x, this.y, 60, 5);
      game.fx.burst(this.x, this.y, '#7dff3a', 16, 220, 3, 0.4);
      sfx.play('squish');
      this.kill(game, false);
    }
  }

  protected onDeath(game: Game, byPlayer: boolean): void {
    if (byPlayer) {
      game.spawnGoo(this.x, this.y, 42, 3.5);
      game.fx.burst(this.x, this.y, '#7dff3a', 10, 180, 3, 0.4);
      sfx.play('squish');
    }
  }

  protected drawBody(ctx: CanvasRenderingContext2D, _game: Game): void {
    const { x, y, r, angle } = this;
    // Six little scuttling legs.
    ctx.strokeStyle = this.color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      for (const side of [-1, 1]) {
        const a = angle + side * (0.9 + i * 0.6);
        const kick = Math.sin(this.wobble * 2 + i + side) * 2;
        ctx.moveTo(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6);
        ctx.lineTo(x + Math.cos(a) * (r + 5) + kick, y + Math.sin(a) * (r + 5) - kick);
      }
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.15, r * 0.85, angle, 0, TAU);
    neonShape(ctx, this.color, 2, 0.35);
  }
}
