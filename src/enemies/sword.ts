import { sfx } from '../audio';
import { neonShape, neonStroke } from '../fx';
import type { Game } from '../game';
import { angleDiff, damp, dist, rand, rotateTowards } from '../math';
import { Enemy, type Scaling } from './base';

type State = 'approach' | 'windup' | 'dash' | 'recover';

const WINDUP = 0.48;
const DASH = 0.26;
const RECOVER = 0.7;
const BLADE = 34;

/**
 * Agile drone with a plasma sword. Closes in, telegraphs with a glowing wind-up,
 * then lunges and slashes. Dodge sideways (or dash) when the blade flares.
 */
export class SwordDrone extends Enemy {
  readonly kind = 'sword';
  private state: State = 'approach';
  private t = 0;
  private hitDone = false;
  private swing = 0;
  private triggerRange = rand(150, 200);

  constructor(x: number, y: number, scale: Scaling) {
    super(x, y, { hp: 30, r: 14, color: '#ff3cc8', score: 40, contactDamage: 8 }, scale);
  }

  get threat(): number {
    if (this.state === 'windup') return 1 - this.t / WINDUP;
    return this.state === 'dash' ? 1 : 0;
  }

  /** Blade angle/length/width/colour for the current state (shared by both renderers). */
  bladePose(time: number): { angle: number; len: number; width: number; color: string; swingFrom: number | null } {
    const angle = this.angle;
    if (this.state === 'windup') {
      const t = 1 - this.t / WINDUP;
      return {
        angle: angle + 1.1 + t * 0.6,
        len: BLADE * (0.8 + 0.4 * t),
        width: 3 + 3 * t,
        color: t > 0.7 && Math.sin(time * 50) > 0 ? '#ffffff' : '#ff7ae0',
        swingFrom: null,
      };
    }
    if (this.state === 'dash') {
      return { angle: angle + 1.7 - this.swing * 3.4, len: BLADE * 1.2, width: 6, color: '#ff7ae0', swingFrom: angle + 1.7 };
    }
    return { angle: angle + 1.1, len: BLADE * 0.8, width: 3, color: '#ff7ae0', swingFrom: null };
  }

  protected think(game: Game, dt: number): void {
    const p = game.player;
    const toP = Math.atan2(p.y - this.y, p.x - this.x);
    const d = dist(this.x, this.y, p.x, p.y);
    this.t -= dt;

    switch (this.state) {
      case 'approach':
        this.angle = rotateTowards(this.angle, toP, 6 * dt);
        this.steer(p.x - this.x, p.y - this.y, 165, dt, 4);
        if (d < this.triggerRange && !p.dead) {
          this.state = 'windup';
          this.t = WINDUP;
          sfx.play('charge');
        }
        break;
      case 'windup': {
        // Tracks the player for most of the wind-up, then locks direction.
        if (this.t > WINDUP * 0.3) this.angle = rotateTowards(this.angle, toP, 8 * dt);
        const k = damp(8, dt);
        this.vx -= this.vx * k;
        this.vy -= this.vy * k;
        if (this.t <= 0) {
          this.state = 'dash';
          this.t = DASH;
          this.hitDone = false;
          sfx.play('slash');
        }
        break;
      }
      case 'dash': {
        const sp = 760 * this.speedMul;
        this.vx = Math.cos(this.angle) * sp;
        this.vy = Math.sin(this.angle) * sp;
        this.swing = 1 - this.t / DASH;
        if (!this.hitDone && !p.dead) {
          const reach = this.r + BLADE + p.r;
          if (d < reach && Math.abs(angleDiff(this.angle, toP)) < 1.3) {
            if (p.damage(game, 22 * this.dmgMul, this.x, this.y)) this.hitDone = true;
          }
        }
        if (Math.random() < 0.8) {
          const bx = this.x + Math.cos(this.angle) * BLADE;
          const by = this.y + Math.sin(this.angle) * BLADE;
          game.fx.particle(bx, by, -this.vx * 0.1, -this.vy * 0.1, 0.25, 3, '#ff9de6');
        }
        if (this.t <= 0) {
          this.state = 'recover';
          this.t = RECOVER;
        }
        break;
      }
      case 'recover': {
        const k = damp(5, dt);
        this.vx -= this.vx * k;
        this.vy -= this.vy * k;
        if (this.t <= 0) {
          this.state = 'approach';
          this.triggerRange = rand(150, 200);
        }
        break;
      }
    }
  }

  protected drawBody(ctx: CanvasRenderingContext2D, game: Game): void {
    const { x, y, angle, r } = this;
    const c = Math.cos(angle);
    const s = Math.sin(angle);

    // Diamond body
    ctx.beginPath();
    ctx.moveTo(x + c * r * 1.2, y + s * r * 1.2);
    ctx.lineTo(x - s * r * 0.8, y + c * r * 0.8);
    ctx.lineTo(x - c * r, y - s * r);
    ctx.lineTo(x + s * r * 0.8, y - c * r * 0.8);
    ctx.closePath();
    neonShape(ctx, this.color, 2.5);

    // Plasma sword: idles at the side, flares during wind-up, sweeps during the dash.
    const { angle: bladeAngle, len, width, color, swingFrom } = this.bladePose(game.time);
    if (swingFrom !== null) {
      // Afterimage arc of the swing
      ctx.save();
      ctx.globalAlpha = 0.3;
      ctx.beginPath();
      ctx.arc(x, y, len, Math.min(bladeAngle, swingFrom), Math.max(bladeAngle, swingFrom));
      neonStroke(ctx, '#ff3cc8', 4);
      ctx.restore();
    }
    const hx = x + Math.cos(bladeAngle) * r * 0.6;
    const hy = y + Math.sin(bladeAngle) * r * 0.6;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + Math.cos(bladeAngle) * len, hy + Math.sin(bladeAngle) * len);
    neonStroke(ctx, color, width);
  }
}
