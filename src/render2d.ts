import type { Game } from './game';
import { drawBomb, drawBombWarning, drawBullet, drawGoo, drawNail } from './projectiles';

/** Classic top-down neon renderer. Draws the world in camera space onto the 2D canvas. */
export function render2d(ctx: CanvasRenderingContext2D, game: Game, shakeX: number, shakeY: number): void {
  ctx.fillStyle = '#05060d';
  ctx.fillRect(0, 0, game.w, game.h);

  ctx.save();
  ctx.translate(Math.round(-game.camX + shakeX), Math.round(-game.camY + shakeY));
  drawArena(ctx, game);
  for (const g of game.goos) drawGoo(ctx, g, game.time);
  for (const b of game.bombs) drawBombWarning(ctx, b, game.time);
  for (const e of game.enemies) e.draw(ctx, game);
  if (game.state !== 'title') game.player.draw(ctx, game);
  for (const b of game.bullets) drawBullet(ctx, b);
  for (const n of game.nails) drawNail(ctx, n);
  for (const b of game.bombs) drawBomb(ctx, b, game.time);
  game.fx.draw(ctx);
  ctx.restore();
}

function drawArena(ctx: CanvasRenderingContext2D, game: Game): void {
  const step = 64;
  const x0 = Math.max(0, Math.floor(game.camX / step) * step);
  const y0 = Math.max(0, Math.floor(game.camY / step) * step);
  const x1 = Math.min(game.worldW, game.camX + game.w + step);
  const y1 = Math.min(game.worldH, game.camY + game.h + step);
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
  ctx.strokeRect(0, 0, game.worldW, game.worldH);
  ctx.restore();
}
