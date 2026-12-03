import { sfx } from '../audio';
import { neonShape, neonStroke } from '../fx';
import type { Game } from '../game';
import { chance, dist, rand, rotateTowards } from '../math';
import { Enemy, type Scaling } from './base';

const AIM_TIME = 0.45;
const BURST = 3;
const BURST_GAP = 0.09;
const NAIL_SPEED = 440;

/** Ranged drone that circles at a distance and fires bursts of nails after a laser-sight telegraph. */
export class NailGunner extends Enemy {
  readonly kind = 'nailgun';
  private preferred = rand(260, 360);
  private strafe = chance(0.5) ? 1 : -1;
  private fireCd = rand(1.2, 2.4);
  private aim = 0;
  private burstLeft = 0;
  private burstT = 0;

  constructor(x: number, y: number, scale: Scaling) {
    super(x, y, { hp: 24, r: 14, color: '#ff9a2e', score: 35, contactDamage: 8 }, scale);
  }

  get threat(): number {
    if (this.burstLeft > 0) return 1;
    return this.aim > 0 ? 1 - this.aim / AIM_TIME : 0;
  }

  get aiming(): boolean {
    return this.aim > 0;
  }

  protected think(game: Game, dt: number): void {
    const p = game.player;
    const toP = Math.atan2(p.y - this.y, p.x - this.x);
    this.angle = rotateTowards(this.angle, toP, (this.aim > 0 ? 2.5 : 5) * dt);
    const shooting = this.aim > 0 || this.burstLeft > 0;
    this.kite(game, dt, this.preferred, shooting ? 30 : 120, this.strafe);
    if (chance(dt * 0.3)) this.strafe *= -1;

    if (this.burstLeft > 0) {
      this.burstT -= dt;
      if (this.burstT <= 0) {
        this.fireNail(game);
        this.burstLeft--;
        this.burstT = BURST_GAP;
      }
    } else if (this.aim > 0) {
      this.aim -= dt;
      if (this.aim <= 0) {
        this.burstLeft = BURST + (this.elite ? 2 : 0);
        this.burstT = 0;
      }
    } else {
      this.fireCd -= dt;
      if (this.fireCd <= 0 && !p.dead && dist(this.x, this.y, p.x, p.y) < 650) {
        this.aim = AIM_TIME;
        this.fireCd = rand(1.5, 2.3);
      }
    }
  }

  private fireNail(game: Game): void {
    const a = this.angle + rand(-0.06, 0.06);
    const mx = this.x + Math.cos(a) * (this.r + 6);
    const my = this.y + Math.sin(a) * (this.r + 6);
    game.nails.push({
      x: mx,
      y: my,
      vx: Math.cos(a) * NAIL_SPEED,
      vy: Math.sin(a) * NAIL_SPEED,
      dmg: 8 * this.dmgMul,
      life: 2,
      r: 4,
    });
    game.fx.spray(mx, my, a, 0.5, '#ffcf7a', 3, 180, 2, 0.15);
    sfx.play('nail');
  }

  protected drawBody(ctx: CanvasRenderingContext2D, game: Game): void {
    const { x, y, angle, r } = this;
    const c = Math.cos(angle);
    const s = Math.sin(angle);

    if (this.aim > 0) {
      ctx.save();
      ctx.globalAlpha = 0.25 + 0.5 * (1 - this.aim / AIM_TIME);
      ctx.strokeStyle = '#ff5a3a';
      ctx.lineWidth = 1;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -game.time * 60;
      ctx.beginPath();
      ctx.moveTo(x + c * r, y + s * r);
      ctx.lineTo(x + c * 650, y + s * 650);
      ctx.stroke();
      ctx.restore();
    }

    // Barrel
    ctx.beginPath();
    ctx.moveTo(x + c * r * 0.5, y + s * r * 0.5);
    ctx.lineTo(x + c * (r + 10), y + s * (r + 10));
    neonStroke(ctx, this.color, 4, '');

    // Boxy body
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.rect(-r, -r * 0.8, r * 1.6, r * 1.6);
    ctx.restore();
    neonShape(ctx, this.color, 2.5);

    // Magazine of nails
    for (let i = 0; i < 3; i++) {
      const off = (i - 1) * 6;
      ctx.beginPath();
      ctx.moveTo(x - c * r * 0.5 - s * off, y - s * r * 0.5 + c * off);
      ctx.lineTo(x - c * r * 0.1 - s * off, y - s * r * 0.1 + c * off);
      ctx.strokeStyle = '#ffd9a0';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}
