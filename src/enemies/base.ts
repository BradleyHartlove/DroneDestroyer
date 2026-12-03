import { sfx } from '../audio';
import type { Game } from '../game';
import { TAU, clamp, damp, dist } from '../math';
import type { Bullet } from '../projectiles';

export type EnemyKind = 'shield' | 'sword' | 'nailgun' | 'bomber' | 'walker' | 'crawler';

/** Per-wave difficulty multipliers applied when an enemy spawns. */
export interface Scaling {
  hp: number;
  dmg: number;
  speed: number;
  elite: boolean;
}

export interface EnemyBase {
  hp: number;
  r: number;
  color: string;
  score: number;
  contactDamage: number;
  /** Warp-in time before the drone becomes active. */
  warp?: number;
}

const ELITE_HP = 2.5;
const ELITE_SIZE = 1.2;

export abstract class Enemy {
  abstract readonly kind: EnemyKind;
  x: number;
  y: number;
  vx = 0;
  vy = 0;
  r: number;
  hp: number;
  maxHp: number;
  angle = 0;
  color: string;
  score: number;
  contactDamage: number;
  dmgMul: number;
  speedMul: number;
  elite: boolean;
  dead = false;
  flash = 0;
  /** Remaining warp-in time; the drone can't act or be hit while > 0. */
  warp: number;
  readonly warpMax: number;
  /** Time alive (after warp-in), handy for animation. */
  age = 0;

  constructor(x: number, y: number, base: EnemyBase, scale: Scaling) {
    this.x = x;
    this.y = y;
    this.elite = scale.elite;
    this.r = base.r * (scale.elite ? ELITE_SIZE : 1);
    this.maxHp = this.hp = base.hp * scale.hp * (scale.elite ? ELITE_HP : 1);
    this.color = base.color;
    this.score = base.score * (scale.elite ? 3 : 1);
    this.dmgMul = scale.dmg;
    this.speedMul = scale.speed;
    this.contactDamage = base.contactDamage * scale.dmg;
    this.warp = this.warpMax = base.warp ?? 0.8;
  }

  /** 0..1 — how close this drone is to landing an attack (drives warnings in the 3D radar). */
  get threat(): number {
    return 0;
  }

  get active(): boolean {
    return !this.dead && this.warp <= 0;
  }

  update(game: Game, dt: number): void {
    if (this.warp > 0) {
      this.warp -= dt;
      return;
    }
    this.age += dt;
    this.flash -= dt;
    this.think(game, dt);
    if (this.dead) return;
    this.x = clamp(this.x + this.vx * dt, this.r, game.worldW - this.r);
    this.y = clamp(this.y + this.vy * dt, this.r, game.worldH - this.r);

    const p = game.player;
    if (this.contactDamage > 0 && !p.dead && dist(this.x, this.y, p.x, p.y) < this.r + p.r) {
      if (p.damage(game, this.contactDamage, this.x, this.y)) this.onContact(game);
    }
  }

  /** Per-kind AI. */
  protected abstract think(game: Game, dt: number): void;

  /** Called after contact damage lands on the player. */
  protected onContact(_game: Game): void {
    // Bounce back a little so drones don't sit inside the player.
    const a = Math.atan2(this.y - _game.player.y, this.x - _game.player.x);
    this.vx = Math.cos(a) * 250;
    this.vy = Math.sin(a) * 250;
  }

  /** Steer velocity toward a direction at a given speed. */
  protected steer(dx: number, dy: number, speed: number, dt: number, rate = 5): void {
    const l = Math.hypot(dx, dy);
    const tx = l > 0 ? (dx / l) * speed * this.speedMul : 0;
    const ty = l > 0 ? (dy / l) * speed * this.speedMul : 0;
    const k = damp(rate, dt);
    this.vx += (tx - this.vx) * k;
    this.vy += (ty - this.vy) * k;
  }

  /** Keep a preferred distance from the player while circling it. */
  protected kite(game: Game, dt: number, preferred: number, speed: number, strafeDir: number): void {
    const p = game.player;
    const dx = p.x - this.x;
    const dy = p.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = dx / d;
    const ny = dy / d;
    const radial = clamp((d - preferred) / 80, -1, 1);
    const tx = nx * radial + -ny * strafeDir * 0.7;
    const ty = ny * radial + nx * strafeDir * 0.7;
    this.steer(tx, ty, speed, dt, 3);
  }

  /** Bullet hit. Return 'blocked' to stop the bullet without hurting the drone. */
  takeHit(game: Game, b: Bullet): 'hit' | 'blocked' {
    this.applyDamage(game, b.dmg, b.vx, b.vy);
    return 'hit';
  }

  applyDamage(game: Game, amount: number, dirX = 0, dirY = 0): void {
    if (this.dead) return;
    this.hp -= amount;
    this.flash = 0.08;
    const l = Math.hypot(dirX, dirY);
    if (l > 0) {
      const push = 60 / (this.r / 14);
      this.vx += (dirX / l) * push;
      this.vy += (dirY / l) * push;
    }
    if (this.hp <= 0) this.kill(game, true);
    else sfx.play('hit');
  }

  kill(game: Game, byPlayer: boolean): void {
    if (this.dead) return;
    this.dead = true;
    this.onDeath(game, byPlayer);
    game.onEnemyKilled(this, byPlayer);
  }

  protected onDeath(game: Game, _byPlayer: boolean): void {
    game.fx.burst(this.x, this.y, this.color, 18 + this.r, 300, 3.5, 0.6);
    game.fx.burst(this.x, this.y, '#ffffff', 6, 200, 2, 0.3);
    game.fx.ring(this.x, this.y, this.r * 2.5, this.color, 0.3, 3);
    game.addShake(3);
    sfx.play('kill');
  }

  draw(ctx: CanvasRenderingContext2D, game: Game): void {
    if (this.warp > 0) {
      this.drawWarp(ctx, game);
      return;
    }
    if (this.elite) {
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.15 * Math.sin(game.time * 6);
      ctx.strokeStyle = '#ffd84a';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = game.time * 30;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r + 10, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    this.drawBody(ctx, game);
    if (this.flash > 0) {
      ctx.save();
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r * 0.9, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    if (this.hp < this.maxHp && this.r >= 10) {
      const w = this.r * 2;
      const y = this.y + this.r + 8;
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(this.x - w / 2, y, w, 3);
      ctx.fillStyle = this.color;
      ctx.fillRect(this.x - w / 2, y, w * Math.max(0, this.hp / this.maxHp), 3);
    }
  }

  protected abstract drawBody(ctx: CanvasRenderingContext2D, game: Game): void;

  /** Spawn-in effect: a collapsing ring telegraphing where the drone appears. */
  private drawWarp(ctx: CanvasRenderingContext2D, game: Game): void {
    const t = 1 - this.warp / this.warpMax;
    ctx.save();
    ctx.globalAlpha = 0.3 + 0.6 * t;
    ctx.strokeStyle = this.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.r * (3 - 2 * t), 0, TAU);
    ctx.stroke();
    ctx.setLineDash([4, 6]);
    ctx.lineDashOffset = game.time * 50;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.r * 1.2, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
}
