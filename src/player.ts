import { sfx } from './audio';
import { neonShape, neonStroke } from './fx';
import type { Game } from './game';
import { TAU, clamp, damp, rand } from './math';

export interface PlayerStats {
  maxHp: number;
  speed: number;
  damage: number;
  fireRate: number;
  bulletSpeed: number;
  bulletSize: number;
  multishot: number;
  pierce: number;
  dashCooldown: number;
  regen: number;
  healOnKill: number;
  /** 0..1 — fraction of goo slow ignored. */
  gooResist: number;
  /** Damage multiplier against drone shields. */
  shieldDamage: number;
  /** Splash radius of explosive rounds; 0 = none. */
  explosiveRadius: number;
}

export function defaultStats(): PlayerStats {
  return {
    maxHp: 100,
    speed: 270,
    damage: 10,
    fireRate: 7,
    bulletSpeed: 950,
    bulletSize: 3,
    multishot: 1,
    pierce: 0,
    dashCooldown: 1.5,
    regen: 0,
    healOnKill: 0,
    gooResist: 0,
    shieldDamage: 1,
    explosiveRadius: 0,
  };
}

const DASH_TIME = 0.16;
const DASH_SPEED_MUL = 3.4;
const HIT_IFRAMES = 0.6;

export class Player {
  readonly r = 14;
  x: number;
  y: number;
  vx = 0;
  vy = 0;
  angle = 0;
  stats = defaultStats();
  hp = this.stats.maxHp;
  dead = false;
  fireCd = 0;
  dashCd = 0;
  dashTime = 0;
  dashDx = 0;
  dashDy = 0;
  iframes = 0;
  /** Current goo slow factor applied (0 = none), for HUD/visuals. */
  slowed = 0;
  private recoil = 0;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }

  get invulnerable(): boolean {
    return this.iframes > 0 || this.dashTime > 0;
  }

  update(game: Game, dt: number): void {
    const inp = game.input;
    let mx = (inp.down('KeyD', 'ArrowRight') ? 1 : 0) - (inp.down('KeyA', 'ArrowLeft') ? 1 : 0);
    let my = (inp.down('KeyS', 'ArrowDown') ? 1 : 0) - (inp.down('KeyW', 'ArrowUp') ? 1 : 0);
    const ml = Math.hypot(mx, my);
    if (ml > 0) {
      mx /= ml;
      my /= ml;
    }

    const mouse = game.mouseWorld();
    this.angle = Math.atan2(mouse.y - this.y, mouse.x - this.x);

    this.slowed = game.gooSlowAt(this.x, this.y) * (1 - this.stats.gooResist);
    const speed = this.stats.speed * (1 - this.slowed);

    // Dash
    this.dashCd -= dt;
    if (inp.wasPressed('Space', 'ShiftLeft', 'ShiftRight') && this.dashCd <= 0 && this.dashTime <= 0) {
      const dx = ml > 0 ? mx : Math.cos(this.angle);
      const dy = ml > 0 ? my : Math.sin(this.angle);
      this.dashDx = dx;
      this.dashDy = dy;
      this.dashTime = DASH_TIME;
      this.dashCd = this.stats.dashCooldown;
      sfx.play('dash');
      game.fx.ring(this.x, this.y, 30, '#3cf4ff', 0.25, 2);
    }

    if (this.dashTime > 0) {
      this.dashTime -= dt;
      // Dash ignores goo: it's the escape button.
      const ds = this.stats.speed * DASH_SPEED_MUL;
      this.vx = this.dashDx * ds;
      this.vy = this.dashDy * ds;
      game.fx.particle(this.x + rand(-6, 6), this.y + rand(-6, 6), -this.vx * 0.1, -this.vy * 0.1, 0.3, 4, '#3cf4ff');
      if (this.dashTime <= 0) {
        this.vx *= 0.35;
        this.vy *= 0.35;
      }
    } else {
      const k = damp(14, dt);
      this.vx += (mx * speed - this.vx) * k;
      this.vy += (my * speed - this.vy) * k;
    }

    this.x = clamp(this.x + this.vx * dt, this.r, game.worldW - this.r);
    this.y = clamp(this.y + this.vy * dt, this.r, game.worldH - this.r);

    // Shooting
    this.fireCd -= dt;
    if (inp.mouseDown || inp.down('KeyJ')) {
      while (this.fireCd <= 0) {
        this.fire(game);
        this.fireCd += 1 / this.stats.fireRate;
      }
    } else if (this.fireCd < 0) {
      this.fireCd = 0;
    }

    if (this.stats.regen > 0) this.heal(this.stats.regen * dt);
    this.iframes -= dt;
    this.recoil = Math.max(0, this.recoil - dt * 40);

    // Goo drips while slowed
    if (this.slowed > 0 && Math.random() < dt * 12) {
      game.fx.particle(this.x + rand(-10, 10), this.y + rand(-10, 10), 0, 0, 0.5, 3, '#7dff3a', 0);
    }
  }

  private fire(game: Game): void {
    const s = this.stats;
    const n = s.multishot;
    const spread = n > 1 ? Math.min(0.12, 0.5 / (n - 1)) : 0;
    const muzzleX = this.x + Math.cos(this.angle) * 20;
    const muzzleY = this.y + Math.sin(this.angle) * 20;
    for (let i = 0; i < n; i++) {
      const a = this.angle + (i - (n - 1) / 2) * spread + rand(-0.025, 0.025);
      game.bullets.push({
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(a) * s.bulletSpeed,
        vy: Math.sin(a) * s.bulletSpeed,
        dmg: s.damage,
        pierce: s.pierce,
        life: 0.95,
        r: s.bulletSize,
        hit: new Set(),
        dead: false,
      });
    }
    game.fx.spray(muzzleX, muzzleY, this.angle, 0.4, '#9ff8ff', 3, 260, 2, 0.12);
    this.recoil = 4;
    sfx.play('shoot');
  }

  heal(amount: number): void {
    this.hp = Math.min(this.stats.maxHp, this.hp + amount);
  }

  /** Returns true if the damage landed. */
  damage(game: Game, amount: number, fromX: number, fromY: number): boolean {
    if (this.dead || this.invulnerable) return false;
    this.hp -= amount;
    this.iframes = HIT_IFRAMES;
    const a = Math.atan2(this.y - fromY, this.x - fromX);
    this.vx += Math.cos(a) * 280;
    this.vy += Math.sin(a) * 280;
    game.addShake(8 + amount * 0.3);
    game.hurtFlash = 0.35;
    game.fx.burst(this.x, this.y, '#ff4d6d', 14, 260, 3, 0.5);
    game.fx.text(this.x, this.y - 24, `-${Math.round(amount)}`, '#ff5d7d');
    sfx.play('hurt');
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      game.onPlayerDeath();
    }
    return true;
  }

  draw(ctx: CanvasRenderingContext2D, game: Game): void {
    if (this.dead) return;
    // Blink while invulnerable after a hit.
    if (this.iframes > 0 && this.dashTime <= 0 && Math.floor(game.time * 20) % 2 === 0) return;

    const { x, y, angle } = this;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const back = -this.recoil;

    // Dash-ready ring
    if (this.dashCd <= 0) {
      ctx.save();
      ctx.globalAlpha = 0.18;
      ctx.strokeStyle = '#3cf4ff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, this.r + 7, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // Hull: arrowhead pointing at the mouse.
    const pt = (fx: number, fy: number): [number, number] => [x + (fx + back) * c - fy * s, y + (fx + back) * s + fy * c];
    ctx.beginPath();
    const pts: [number, number][] = [pt(20, 0), pt(-10, 13), pt(-4, 0), pt(-10, -13)];
    ctx.moveTo(...pts[0]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(...pts[i]);
    ctx.closePath();
    neonShape(ctx, this.slowed > 0 ? '#9dff5a' : '#3cf4ff', 2.5, 0.25);

    // Cockpit
    ctx.beginPath();
    ctx.arc(x + c * 3, y + s * 3, 3.5, 0, TAU);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // Engine flame
    const sp = Math.hypot(this.vx, this.vy);
    if (sp > 30) {
      const fl = 6 + Math.random() * 6 + sp * 0.02;
      ctx.beginPath();
      ctx.moveTo(...pt(-6, 0));
      ctx.lineTo(...pt(-6 - fl, 0));
      neonStroke(ctx, '#ff3cc8', 3);
    }
  }
}
