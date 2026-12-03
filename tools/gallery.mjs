// Spawn one of each drone near the player and capture a few moments of combat.
import { chromium } from 'playwright';

const [url = 'http://localhost:4173/', out = 'docs'] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(url);
await page.waitForTimeout(500);
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
await page.evaluate(() => {
  const g = window.game;
  g.director.start(7); // queue has every kind
  g.director.phase = 'combat';
  g.director.timer = 0;
  // Force-spawn the whole queue right now, near the player.
  for (let i = 0; i < 40; i++) g.director['spawnTimer'] = 0, g.director.update(g, 0.001);
  for (const e of g.enemies) {
    const a = Math.random() * Math.PI * 2;
    const r = 150 + Math.random() * 250;
    e.x = g.player.x + Math.cos(a) * r;
    e.y = g.player.y + Math.sin(a) * r * 0.7;
    e.warp = 0;
  }
  g.spawnGoo(g.player.x - 120, g.player.y + 80, 60, 30);
});
for (let shot = 1; shot <= 3; shot++) {
  for (let i = 0; i < 8; i++) {
    await page.evaluate(() => {
      const g = window.game;
      g.player.hp = g.player.stats.maxHp;
      const e = g.enemies.find((x) => x.active);
      if (e) { g.input.mouseX = e.x - g.camX; g.input.mouseY = e.y - g.camY; }
      g.input.mouseDown = true;
    });
    await page.waitForTimeout(100);
  }
  await page.screenshot({ path: `${out}/gallery-${shot}.png` });
}
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
