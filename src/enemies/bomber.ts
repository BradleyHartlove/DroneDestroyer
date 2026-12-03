import { sfx } from '../audio';
import { neonShape, neonStroke } from '../fx';
import type { Game } from '../game';
import { TAU, chance, clamp, dist, rand, rotateTowards } from '../math';
import { Enemy, type Scaling } from './base';

/** Hangs back and lobs bombs at where you're heading. Bombs land, flash, then blow. */
export class Bomber extends Enemy {
  readonly kind = 'bomber';
  private preferred = rand(340, 440);
  private strafe = chance(0.5) ? 1 : -1;
  private throwCd = rand(1.5, 3);
  private windup = 0;

  constructor(x: number, y: number, scale: Scaling) {
    super(x, y, { hp: 32, r: 16, color: '#ffe14a', score: 45, contactDamage: 8 }, scale);
  }

  get threat(): number {
    return this.windup > 0 ? 1 : 0;
  }

  protected think(game: Game, dt: number): void {
    const p = game.player;
    this.angle = rotateTowards(this.angle, Math.atan2(p.y - this.y, p.x - this.x), 3 * dt);
    this.kite(game, dt, this.preferred, this.windup > 0 ? 20 : 85, this.strafe);
    if (chance(dt * 0.2)) this.strafe *= -1;

    if (this.windup > 0) {
      this.windup -= dt;
      if (this.windup <= 0) this.throwBomb(game);
      return;
    }
    this.throwCd -= dt;
    if (this.throwCd <= 0 && !p.dead && dist(this.x, this.y, p.x, p.y) < 700) {
      this.windup = 0.35;
      this.throwCd = rand(2.3, 3.2);
    }
  }

  private throwBomb(game: Game): void {
    const p = game.player;
    const count = this.elite ? 3 : 1;
    for (let i = 0; i < count; i++) {
      // Lead the target a bit so standing still isn't the only way to get hit.
      const lead = rand(0.3, 0.7);
      const tx = clamp(p.x + p.vx * lead + (i ? rand(-90, 90) : 0), 0, game.worldW);
      const ty = clamp(p.y + p.vy * lead + (i ? rand(-90, 90) : 0), 0, game.worldH);
      const flight = clamp(dist(this.x, this.y, tx, ty) / 420, 0.7, 1.3);
      game.bombs.push({
        sx: this.x,
        sy: this.y,
        tx,
        ty,
        t: 0,
        flight,
        fuse: 0.5,
        fuseMax: 0.5,
        radius: 75,
        dmg: 24 * this.dmgMul,
      });
    }
    sfx.play('throw');
  }

  protected drawBody(ctx: CanvasRenderingContext2D, game: Game): void {
    const { x, y, r } = this;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    neonShape(ctx, this.color, 2.5);
    // Rotor arms
    for (let i = 0; i < 4; i++) {
      const a = game.time * 3 + (i * TAU) / 4;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      ctx.lineTo(x + Math.cos(a) * (r + 7), y + Math.sin(a) * (r + 7));
      neonStroke(ctx, this.color, 2, '');
    }
    // Bomb in the hatch; glows when about to throw.
    ctx.beginPath();
    ctx.arc(x, y, r * 0.45, 0, TAU);
    ctx.fillStyle = this.windup > 0 ? '#ffffff' : '#ff4d3a';
    ctx.fill();
  }
}
