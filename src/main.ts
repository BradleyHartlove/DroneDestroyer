import { Game } from './game';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const glCanvas = document.getElementById('gl') as HTMLCanvasElement;
const game = new Game(canvas, glCanvas);

// Exposed for debugging from the browser console.
(window as unknown as { game: Game }).game = game;

let last = performance.now();
function loop(now: number): void {
  // Clamp dt so a background tab or hitch doesn't teleport everything.
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.frame(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
