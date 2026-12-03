import { sfx } from '../audio';
import { neonShape, neonStroke, polygonPath } from '../fx';
import type { Game } from '../game';
import { angleDiff, rotateTowards } from '../math';
import type { Bullet } from '../projectiles';
import { Enemy, type Scaling } from './base';

export const SHIELD_ARC = 1.15; // half-angle in radians (~66°)
const SHIELD_REGEN_DELAY = 2.5;
const SHIELD_REBOOT = 5;

/**
 * Slow, tough melee drone with a frontal energy shield that blocks bullets.
 * It turns slowly, so strafe around it — or pour fire in until the shield breaks.
 */
export class ShieldDrone extends Enemy {
  readonly kind = 'shield';
  shieldMax: number;
  shieldHp: number;
  shieldUp = true;
  private sinceHit = 99;
  private reboot = 0;
  private shieldFlash = 0;

  constructor(x: number, y: number, scale: Scaling) {
    super(x, y, { hp: 40, r: 17, color: '#4aa8ff', score: 30, contactDamage: 15 }, scale);
    this.shieldMax = this.shieldHp = 60 * scale.hp * (scale.elite ? 2 : 1);
  }

  protected think(game: Game, dt: number): void {
    const p = game.player;
    const target = Math.atan2(p.y - this.y, p.x - this.x);
    this.angle = rotateTowards(this.angle, target, 1.9 * dt);
    // Walk mostly the way it's facing, so flanking it actually works.
    const fwd = Math.abs(angleDiff(this.angle, target)) < 1.2 ? 1 : 0.35;
    this.steer(Math.cos(this.angle), Math.sin(this.angle), 90 * fwd, dt, 4);

    this.sinceHit += dt;
    this.shieldFlash -= dt;
    if (!this.shieldUp) {
      this.reboot -= dt;
      if (this.reboot <= 0) {
        this.shieldUp = true;
        this.shieldHp = this.shieldMax * 0.5;
        game.fx.ring(this.x, this.y, this.r + 14, '#9fd6ff', 0.3, 2);
      }
    } else if (this.sinceHit > SHIELD_REGEN_DELAY && this.shieldHp < this.shieldMax) {
      this.shieldHp = Math.min(this.shieldMax, this.shieldHp + this.shieldMax * 0.25 * dt);
    }
  }

  takeHit(game: Game, b: Bullet): 'hit' | 'blocked' {
    if (this.shieldUp) {
      const a = Math.atan2(b.y - this.y, b.x - this.x);
      if (Math.abs(angleDiff(this.angle, a)) < SHIELD_ARC) {
        this.shieldHp -= b.dmg * game.player.stats.shieldDamage;
        this.sinceHit = 0;
        this.shieldFlash = 0.08;
        game.fx.spray(b.x, b.y, a, 0.8, '#9fd6ff', 5, 220, 2, 0.25);
        if (this.shieldHp <= 0) {
          this.shieldUp = false;
          this.reboot = SHIELD_REBOOT;
          game.fx.burst(this.x, this.y, '#9fd6ff', 30, 320, 3, 0.5);
          game.fx.text(this.x, this.y - this.r - 14, 'SHIELD DOWN', '#9fd6ff');
          sfx.play('shieldBreak');
        } else {
          sfx.play('shieldHit');
        }
        return 'blocked';
      }
    }
    return super.takeHit(game, b);
  }

  protected drawBody(ctx: CanvasRenderingContext2D, game: Game): void {
    polygonPath(ctx, this.x, this.y, this.r, 6, this.angle);
    neonShape(ctx, this.color, 2.5);
    polygonPath(ctx, this.x, this.y, this.r * 0.45, 6, -game.time);
    neonStroke(ctx, this.color, 1.5, '');
    // Eye
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(this.x + Math.cos(this.angle) * this.r * 0.5, this.y + Math.sin(this.angle) * this.r * 0.5, 2.5, 0, Math.PI * 2);
    ctx.fill();

    if (this.shieldUp) {
      const frac = this.shieldHp / this.shieldMax;
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.65 * frac;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r + 9, this.angle - SHIELD_ARC, this.angle + SHIELD_ARC);
      neonStroke(ctx, this.shieldFlash > 0 ? '#ffffff' : '#9fd6ff', 2 + 2.5 * frac);
      ctx.restore();
    }
  }
}
