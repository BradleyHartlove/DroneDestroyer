// Headless playtest: screenshots + a fast-forward soak test through many waves.
import { chromium } from 'playwright';

const url = process.argv[2] ?? 'http://localhost:4173/';
const out = process.argv[3] ?? 'docs';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(url);
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/01-title.png` });
await page.keyboard.press('Enter');

// Aim bot: aim at nearest drone, hold fire, strafe in circles.
const bot = () =>
  page.evaluate(() => {
    const g = window.game;
    const p = g.player;
    let best = null;
    let bd = Infinity;
    for (const e of g.enemies) {
      if (!e.active) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < bd) { bd = d; best = e; }
    }
    if (best) {
      g.input.mouseX = best.x - g.camX;
      g.input.mouseY = best.y - g.camY;
    }
    g.input.mouseDown = true;
  });

for (let i = 0; i < 60; i++) {
  await bot();
  await page.waitForTimeout(100);
}
await page.screenshot({ path: `${out}/02-wave1.png` });

// Fast-forward: invulnerable bot plays many waves via direct updates.
const result = await page.evaluate(() => {
  const g = window.game;
  const log = [];
  const maxEnemies = {};
  let steps = 0;
  while (g.director.wave < 15 && steps < 60 * 60 * 30) {
    steps++;
    const p = g.player;
    p.hp = p.stats.maxHp;
    if (g.state === 'upgrade') {
      log.push(`wave ${g.director.wave} cleared at t=${g.time.toFixed(0)}s; enemies=${g.enemies.length}`);
      g.pickUpgrade(0);
      continue;
    }
    let best = null, bd = Infinity;
    for (const e of g.enemies) {
      if (!e.active) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < bd) { bd = d; best = e; }
    }
    if (best) { g.input.mouseX = best.x - g.camX; g.input.mouseY = best.y - g.camY; }
    g.input.mouseDown = true;
    // Bot drifts toward its target so it doesn't stall on far-away drones.
    if (best && bd > 300) { p.x += (best.x - p.x) / bd * 4; p.y += (best.y - p.y) / bd * 4; }
    g.update(1 / 60);
    for (const e of g.enemies) maxEnemies[e.kind] = Math.max(maxEnemies[e.kind] ?? 0, g.enemies.filter(x => x.kind === e.kind).length);
  }
  return { log, wave: g.director.wave, steps, maxEnemies, upgrades: [...g.upgradeLevels] };
});
console.log(JSON.stringify(result, null, 1));

// Let a few real frames render at the late wave.
for (let i = 0; i < 30; i++) {
  await page.evaluate(() => (window.game.player.hp = window.game.player.stats.maxHp));
  await bot();
  await page.waitForTimeout(100);
}
await page.screenshot({ path: `${out}/03-wave15.png` });

// Death -> game over screen.
await page.evaluate(() => { const g = window.game; g.player.iframes = 0; g.player.dashTime = 0; g.player.damage(g, 9999, 0, 0); });
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/04-gameover.png` });

// Upgrade screen.
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
await page.evaluate(() => { const g = window.game; g.director.wave = 3; g.onWaveCleared(); });
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/05-upgrade.png` });

console.log('errors:', errors.length ? errors : 'none');
await browser.close();
