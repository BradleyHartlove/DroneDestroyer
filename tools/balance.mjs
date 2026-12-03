// Balance probe: a bot that aims well but never dodges. Reports the wave it dies on and what hurt it.
import { chromium } from 'playwright';

const [url = 'http://localhost:4173/'] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(url);
await page.keyboard.press('Enter');
const runs = [];
for (let run = 0; run < 5; run++) {
  runs.push(
    await page.evaluate(() => {
      const g = window.game;
      g.newGame();
      let t = 0;
      while (!g.player.dead && t < 60 * 60 * 20) {
        t++;
        if (g.state === 'upgrade') { g.pickUpgrade(0); continue; }
        const p = g.player;
        let best = null, bd = Infinity;
        for (const e of g.enemies) {
          if (!e.active) continue;
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d < bd) { bd = d; best = e; }
        }
        if (best) { g.input.mouseX = best.x - g.camX; g.input.mouseY = best.y - g.camY; }
        g.input.mouseDown = true;
        g.update(1 / 60);
      }
      return { wave: g.director.wave, minutes: +(g.time / 60).toFixed(1), kills: g.kills };
    }),
  );
}
console.log(JSON.stringify(runs));
await browser.close();
