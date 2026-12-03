import { sfx } from './audio';
import type { Enemy } from './enemies';
import { Effects } from './fx';
import { drawHud } from './hud';
import { Input } from './input';
import { TAU, clamp, damp, dist, rand } from './math';
import { Player } from './player';
import {
  type Bomb,
  type Bullet,
  type Goo,
  type Nail,
  drawBomb,
  drawBombWarning,
  drawBullet,
  drawGoo,
  drawNail,
} from './projectiles';
import { UI } from './ui';
import { type Upgrade, rollUpgrades } from './upgrades';
import { WaveDirector } from './waves';

export type GameState = 'title' | 'playing' | 'upgrade' | 'paused' | 'gameover';

const GOO_SLOW = 0.55;

export class Game {
  readonly worldW = 2400;
  readonly worldH = 1600;
  readonly ctx: CanvasRenderingContext2D;
  readonly input: Input;
  readonly ui = new UI();
  readonly fx = new Effects();
  readonly director = new WaveDirector();
  /** Viewport size in CSS pixels. */
  w = 0;
  h = 0;
  private dpr = 1;

  state: GameState = 'title';
  player: Player;
  enemies: Enemy[] = [];
  bullets: Bullet[] = [];
  nails: Nail[] = [];
  bombs: Bomb[] = [];
  goos: Goo[] = [];

  camX = 0;
  camY = 0;
  time = 0;
  hurtFlash = 0;
  score = 0;
  kills = 0;
  upgradeLevels = new Map<string, number>();
  private shake = 0;
  private choices: Upgrade[] = [];
  private deathTimer = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.input = new Input(canvas);
    this.input.onGesture = () => sfx.unlock();
    this.player = new Player(this.worldW / 2, this.worldH / 2);
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('blur', () => {
      if (this.state === 'playing') this.pause();
    });
    this.showTitle();
  }

  private resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
  }

  // ---- State transitions -------------------------------------------------

  private showTitle(): void {
    this.state = 'title';
    this.ui.showTitle(() => this.newGame());
  }

  newGame(): void {
    sfx.unlock();
    this.player = new Player(this.worldW / 2, this.worldH / 2);
    this.enemies = [];
    this.bullets = [];
    this.nails = [];
    this.bombs = [];
    this.goos = [];
    this.fx.clear();
    this.score = 0;
    this.kills = 0;
    this.upgradeLevels.clear();
    this.hurtFlash = 0;
    this.shake = 0;
    this.snapCamera();
    this.ui.hide();
    this.input.releaseAll();
    this.state = 'playing';
    this.director.start(1);
  }

  private pause(): void {
    this.state = 'paused';
    this.ui.showPause(
      () => this.resume(),
      () => {
        this.ui.hide();
        this.showTitle();
      },
    );
  }

  private resume(): void {
    this.ui.hide();
    this.input.releaseAll();
    this.state = 'playing';
  }

  onWaveCleared(): void {
    if (this.player.dead) return;
    this.choices = rollUpgrades(this.player, this.upgradeLevels);
    this.state = 'upgrade';
    this.ui.showUpgrades(this.director.wave, this.choices, this.upgradeLevels, (i) => this.pickUpgrade(i));
  }

  private pickUpgrade(i: number): void {
    const u = this.choices[i];
    if (!u || this.state !== 'upgrade') return;
    u.apply(this.player);
    this.upgradeLevels.set(u.id, (this.upgradeLevels.get(u.id) ?? 0) + 1);
    sfx.play('upgrade');
    this.fx.ring(this.player.x, this.player.y, 80, '#3cf4ff', 0.5, 3);
    this.fx.text(this.player.x, this.player.y - 30, u.name, '#3cf4ff', 1.5);
    this.ui.hide();
    this.input.releaseAll();
    this.nails = [];
    this.bombs = [];
    this.state = 'playing';
    this.director.start(this.director.wave + 1);
  }

  onPlayerDeath(): void {
    const p = this.player;
    this.fx.burst(p.x, p.y, '#3cf4ff', 60, 500, 4, 1.2);
    this.fx.burst(p.x, p.y, '#ffffff', 25, 300, 3, 0.8);
    this.fx.ring(p.x, p.y, 160, '#3cf4ff', 0.6, 4);
    this.addShake(25);
    sfx.play('bigExplode');
    this.deathTimer = 1.8;
  }

  // ---- Services used by entities ----------------------------------------

  mouseWorld(): { x: number; y: number } {
    return { x: this.input.mouseX + this.camX, y: this.input.mouseY + this.camY };
  }

  addShake(amount: number): void {
    this.shake = Math.min(24, this.shake + amount);
  }

  addEnemy(e: Enemy): void {
    this.enemies.push(e);
  }

  /** 0 when clear, GOO_SLOW when standing in goo. */
  gooSlowAt(x: number, y: number): number {
    for (const g of this.goos) {
      if (dist(x, y, g.x, g.y) < g.r) return GOO_SLOW;
    }
    return 0;
  }

  spawnGoo(x: number, y: number, r: number, life: number): void {
    // Merge into an overlapping puddle instead of stacking: it grows and refreshes.
    for (const g of this.goos) {
      if (dist(x, y, g.x, g.y) < g.r * 0.6) {
        g.r = Math.min(110, Math.max(g.r, r) + 6);
        g.life = Math.max(g.life, life);
        return;
      }
    }
    this.goos.push({ x, y, r, life, max: life, seed: rand(0, TAU) });
  }

  /** Explosion that hurts the player (enemy explosions). */
  explode(x: number, y: number, radius: number, dmg: number, color: string): void {
    this.fx.ring(x, y, radius, color, 0.4, 5);
    this.fx.ring(x, y, radius * 0.6, '#ffffff', 0.25, 3);
    this.fx.burst(x, y, color, 40, radius * 4, 4, 0.7);
    this.fx.burst(x, y, '#ffd0a0', 20, radius * 2.5, 3, 0.5);
    this.addShake(10);
    sfx.play('explode');
    const p = this.player;
    if (!p.dead && dist(x, y, p.x, p.y) < radius + p.r) p.damage(this, dmg, x, y);
  }

  onEnemyKilled(e: Enemy, byPlayer: boolean): void {
    if (!byPlayer) return;
    this.score += e.score;
    this.kills++;
    if (this.player.stats.healOnKill > 0 && !this.player.dead) this.player.heal(this.player.stats.healOnKill);
  }

  // ---- Main loop ---------------------------------------------------------

  frame(dt: number): void {
    const inp = this.input;
    if (inp.wasPressed('KeyM')) sfx.toggleMute();
    switch (this.state) {
      case 'title':
        if (inp.wasPressed('Enter', 'NumpadEnter')) this.newGame();
        this.time += dt;
        this.fx.update(dt);
        break;
      case 'playing':
        if (inp.wasPressed('Escape', 'KeyP')) this.pause();
        else this.update(dt);
        break;
      case 'paused':
        if (inp.wasPressed('Escape', 'KeyP')) this.resume();
        break;
      case 'upgrade':
        for (let i = 0; i < this.choices.length; i++) {
          if (inp.wasPressed(`Digit${i + 1}`, `Numpad${i + 1}`)) {
            this.pickUpgrade(i);
            break;
          }
        }
        break;
      case 'gameover':
        if (inp.wasPressed('Enter', 'NumpadEnter')) this.newGame();
        this.time += dt;
        this.fx.update(dt);
        break;
    }
    this.render();
    inp.endFrame();
  }

  update(dt: number): void {
    this.time += dt;
    const p = this.player;

    if (!p.dead) {
      this.director.update(this, dt);
      p.update(this, dt);
    } else {
      this.deathTimer -= dt;
      if (this.deathTimer <= 0 && this.state === 'playing') {
        this.state = 'gameover';
        sfx.play('gameOver');
        this.ui.showGameOver(this.director.wave, this.score, this.kills, () => this.newGame());
      }
    }

    for (let i = 0; i < this.enemies.length; i++) this.enemies[i].update(this, dt);
    this.separateEnemies();
    this.updateBullets(dt);
    this.updateNails(dt);
    this.updateBombs(dt);

    for (let i = this.goos.length - 1; i >= 0; i--) {
      this.goos[i].life -= dt;
      if (this.goos[i].life <= 0) this.goos.splice(i, 1);
    }
    this.enemies = this.enemies.filter((e) => !e.dead);

    this.fx.update(dt);
    this.shake = Math.max(0, this.shake - dt * 40);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.updateCamera(dt);
  }

  private separateEnemies(): void {
    const es = this.enemies;
    for (let i = 0; i < es.length; i++) {
      const a = es[i];
      if (!a.active) continue;
      for (let j = i + 1; j < es.length; j++) {
        const b = es[j];
        if (!b.active) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }

  private updateBullets(dt: number): void {
    const stats = this.player.stats;
    for (const b of this.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.x < 0 || b.y < 0 || b.x > this.worldW || b.y > this.worldH) {
        b.dead = true;
        continue;
      }
      for (const e of this.enemies) {
        if (!e.active || b.hit.has(e)) continue;
        if (dist(b.x, b.y, e.x, e.y) > e.r + b.r) continue;
        b.hit.add(e);
        const result = e.takeHit(this, b);
        if (result === 'hit') {
          this.fx.spray(b.x, b.y, Math.atan2(-b.vy, -b.vx), 0.7, e.color, 4, 200, 2, 0.25);
        }
        if (stats.explosiveRadius > 0) this.splash(b.x, b.y, stats.explosiveRadius, b.dmg * 0.5, e);
        if (result === 'blocked' || b.pierce <= 0) {
          b.dead = true;
          break;
        }
        b.pierce--;
      }
    }
    this.bullets = this.bullets.filter((b) => !b.dead);
  }

  private splash(x: number, y: number, radius: number, dmg: number, except: Enemy): void {
    this.fx.ring(x, y, radius, '#3cf4ff', 0.2, 2);
    for (const e of this.enemies) {
      if (e === except || !e.active) continue;
      if (dist(x, y, e.x, e.y) < radius + e.r) e.applyDamage(this, dmg);
    }
  }

  private updateNails(dt: number): void {
    const p = this.player;
    for (let i = this.nails.length - 1; i >= 0; i--) {
      const n = this.nails[i];
      n.x += n.vx * dt;
      n.y += n.vy * dt;
      n.life -= dt;
      let gone = n.life <= 0 || n.x < 0 || n.y < 0 || n.x > this.worldW || n.y > this.worldH;
      if (!gone && !p.dead && dist(n.x, n.y, p.x, p.y) < p.r + n.r) {
        // Nails pass through you while dashing.
        gone = p.damage(this, n.dmg, n.x - n.vx, n.y - n.vy);
      }
      if (gone) this.nails.splice(i, 1);
    }
  }

  private updateBombs(dt: number): void {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      if (b.t < b.flight) {
        b.t += dt;
        continue;
      }
      b.fuse -= dt;
      if (b.fuse <= 0) {
        this.explode(b.tx, b.ty, b.radius, b.dmg, '#ff6a3a');
        this.bombs.splice(i, 1);
      }
    }
  }

  private cameraTarget(): { x: number; y: number } {
    const fit = (pos: number, view: number, world: number): number =>
      world <= view ? (world - view) / 2 : clamp(pos - view / 2, 0, world - view);
    // Look slightly toward the mouse for better aim visibility.
    const lookX = (this.input.mouseX - this.w / 2) * 0.15;
    const lookY = (this.input.mouseY - this.h / 2) * 0.15;
    return {
      x: fit(this.player.x + lookX, this.w, this.worldW),
      y: fit(this.player.y + lookY, this.h, this.worldH),
    };
  }

  private snapCamera(): void {
    const t = this.cameraTarget();
    this.camX = t.x;
    this.camY = t.y;
  }

  private updateCamera(dt: number): void {
    const t = this.cameraTarget();
    const k = damp(8, dt);
    this.camX += (t.x - this.camX) * k;
    this.camY += (t.y - this.camY) * k;
  }

  // ---- Rendering ----------------------------------------------------------

  private render(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#05060d';
    ctx.fillRect(0, 0, this.w, this.h);

    const sx = this.shake > 0 ? rand(-this.shake, this.shake) * 0.5 : 0;
    const sy = this.shake > 0 ? rand(-this.shake, this.shake) * 0.5 : 0;
    if (this.state === 'title') {
      // Slow drift across the arena behind the title screen.
      this.camX = (this.worldW - this.w) / 2 + Math.sin(this.time * 0.1) * 300;
      this.camY = (this.worldH - this.h) / 2 + Math.cos(this.time * 0.13) * 200;
    }

    ctx.save();
    ctx.translate(Math.round(-this.camX + sx), Math.round(-this.camY + sy));
    this.drawArena(ctx);
    for (const g of this.goos) drawGoo(ctx, g, this.time);
    for (const b of this.bombs) drawBombWarning(ctx, b, this.time);
    for (const e of this.enemies) e.draw(ctx, this);
    if (this.state !== 'title') this.player.draw(ctx, this);
    for (const b of this.bullets) drawBullet(ctx, b);
    for (const n of this.nails) drawNail(ctx, n);
    for (const b of this.bombs) drawBomb(ctx, b, this.time);
    this.fx.draw(ctx);
    ctx.restore();

    if (this.state !== 'title') drawHud(ctx, this);
  }

  private drawArena(ctx: CanvasRenderingContext2D): void {
    const step = 64;
    const x0 = Math.max(0, Math.floor(this.camX / step) * step);
    const y0 = Math.max(0, Math.floor(this.camY / step) * step);
    const x1 = Math.min(this.worldW, this.camX + this.w + step);
    const y1 = Math.min(this.worldH, this.camY + this.h + step);
    ctx.lineWidth = 1;
    for (let x = x0; x <= x1; x += step) {
      ctx.strokeStyle = x % (step * 4) === 0 ? 'rgba(60,244,255,0.13)' : 'rgba(60,244,255,0.05)';
      ctx.beginPath();
      ctx.moveTo(x, Math.max(0, y0));
      ctx.lineTo(x, y1);
      ctx.stroke();
    }
    for (let y = y0; y <= y1; y += step) {
      ctx.strokeStyle = y % (step * 4) === 0 ? 'rgba(60,244,255,0.13)' : 'rgba(60,244,255,0.05)';
      ctx.beginPath();
      ctx.moveTo(Math.max(0, x0), y);
      ctx.lineTo(x1, y);
      ctx.stroke();
    }
    // Arena wall
    ctx.save();
    ctx.strokeStyle = '#ff3cc8';
    ctx.shadowColor = '#ff3cc8';
    ctx.shadowBlur = 20;
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, this.worldW, this.worldH);
    ctx.restore();
  }
}
