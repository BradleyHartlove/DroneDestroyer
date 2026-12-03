import { sfx } from './audio';
import type { EnemyKind } from './enemies';
import type { Game } from './game';
import { TAU, clamp } from './math';

const KIND_INFO: Record<EnemyKind, { name: string; color: string; tip: string }> = {
  shield: { name: 'SHIELD DRONE', color: '#4aa8ff', tip: 'Its shield only covers the front — flank it' },
  nailgun: { name: 'NAIL GUNNER', color: '#ff9a2e', tip: 'Move off the red laser line' },
  walker: { name: 'BROOD WALKER', color: '#8cff3a', tip: 'Kill it at range or it bursts into crawlers' },
  sword: { name: 'PLASMA BLADE', color: '#ff3cc8', tip: 'Dash sideways when the blade flares' },
  bomber: { name: 'BOMBER', color: '#ffe14a', tip: 'Keep moving — bombs land where you are heading' },
  crawler: { name: 'CRAWLER SWARM', color: '#5dff5d', tip: 'Their goo slows you — dash out of it' },
};

function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', glow = 10): void {
  ctx.font = `bold ${size}px "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = glow;
  ctx.fillText(s, x, y);
  ctx.shadowBlur = 0;
}

export function drawHud(ctx: CanvasRenderingContext2D, game: Game): void {
  const p = game.player;
  const { w, h } = game;
  ctx.save();
  ctx.textBaseline = 'middle';

  // Damage / low-HP vignette
  const low = p.hp / p.stats.maxHp < 0.3 && !p.dead ? 0.25 + 0.15 * Math.sin(game.time * 6) : 0;
  const red = Math.max(low, game.hurtFlash * 1.2);
  if (red > 0) {
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.7);
    g.addColorStop(0, 'rgba(255,0,40,0)');
    g.addColorStop(1, `rgba(255,0,40,${clamp(red, 0, 0.6)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  // HP bar
  const bx = 20;
  const by = 20;
  const bw = 260;
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(bx, by, bw, 16);
  const frac = clamp(p.hp / p.stats.maxHp, 0, 1);
  ctx.fillStyle = frac > 0.5 ? '#3cf4ff' : frac > 0.25 ? '#ffd84a' : '#ff4d6d';
  ctx.shadowColor = ctx.fillStyle;
  ctx.shadowBlur = 12;
  ctx.fillRect(bx, by, bw * frac, 16);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.strokeRect(bx + 0.5, by + 0.5, bw, 16);
  text(ctx, `${Math.ceil(p.hp)} / ${p.stats.maxHp}`, bx + 8, by + 9, 12, '#ffffff', 'left', 0);

  // Dash meter
  const dashFrac = clamp(1 - p.dashCd / p.stats.dashCooldown, 0, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(bx, by + 24, 120, 6);
  ctx.fillStyle = dashFrac >= 1 ? '#3cf4ff' : '#3a6f8a';
  ctx.fillRect(bx, by + 24, 120 * dashFrac, 6);
  text(ctx, 'DASH', bx + 128, by + 27, 11, dashFrac >= 1 ? '#3cf4ff' : '#5a7a99', 'left', 0);
  if (p.slowed > 0) text(ctx, 'SLOWED', bx + 175, by + 27, 11, '#9dff5a', 'left', 6);

  // Wave + remaining
  const d = game.director;
  const remaining = game.enemies.length + d.pending;
  text(ctx, `WAVE ${d.wave}`, w / 2, 26, 22, '#ffffff', 'center', 12);
  if (d.phase === 'combat') text(ctx, `${remaining} drones remaining`, w / 2, 50, 12, '#7a93b8', 'center', 0);

  // Score
  text(ctx, game.score.toLocaleString(), w - 20, 28, 24, '#ffffff', 'right', 12);
  text(ctx, `${game.kills} destroyed`, w - 20, 52, 12, '#7a93b8', 'right', 0);
  if (sfx.muted) text(ctx, 'MUTED (M)', w - 20, 72, 11, '#7a93b8', 'right', 0);

  // Wave banners
  if (d.phase === 'intro' && game.state === 'playing') {
    const a = clamp(d.timer / 0.4, 0, 1);
    ctx.globalAlpha = a;
    text(ctx, `WAVE ${d.wave}`, w / 2, h * 0.32, 64, '#3cf4ff', 'center', 30);
    if (d.newKind) {
      const info = KIND_INFO[d.newKind];
      text(ctx, `NEW THREAT: ${info.name}`, w / 2, h * 0.32 + 56, 22, info.color, 'center', 16);
      text(ctx, info.tip, w / 2, h * 0.32 + 86, 15, '#d8f6ff', 'center', 0);
    }
    ctx.globalAlpha = 1;
  } else if (d.phase === 'cleared' && !p.dead) {
    text(ctx, 'WAVE CLEARED', w / 2, h * 0.32, 48, '#ff3cc8', 'center', 24);
  }

  // Off-screen indicators once few drones remain, so stragglers are easy to find.
  if (game.mode === '2d' && d.phase === 'combat' && remaining <= 6) {
    for (const e of game.enemies) {
      const sx = e.x - game.camX;
      const sy = e.y - game.camY;
      if (sx > 0 && sx < w && sy > 0 && sy < h) continue;
      const cx = w / 2;
      const cy = h / 2;
      const ang = Math.atan2(sy - cy, sx - cx);
      const ex = clamp(sx, 24, w - 24);
      const ey = clamp(sy, 24, h - 24);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(ang);
      ctx.fillStyle = e.color;
      ctx.globalAlpha = 0.7 + 0.3 * Math.sin(game.time * 8);
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-6, -7);
      ctx.lineTo(-6, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  if (game.mode === '3d') {
    text(ctx, `[V] ${game.view === 'third' ? 'THIRD' : 'FIRST'} PERSON`, 20, h - 20, 11, '#7a93b8', 'left', 0);
  }

  // Crosshair (2D: at the mouse; 3D: where shots will go, projected by the renderer)
  if (game.state === 'playing' && !p.dead) {
    const mx = game.crosshair.x;
    const my = game.crosshair.y;
    ctx.strokeStyle = '#3cf4ff';
    ctx.shadowColor = '#3cf4ff';
    ctx.shadowBlur = 8;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mx, my, 9, 0, TAU);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.moveTo(mx + dx * 5, my + dy * 5);
      ctx.lineTo(mx + dx * 14, my + dy * 14);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}
