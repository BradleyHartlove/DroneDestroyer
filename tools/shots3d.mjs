// 3D mode screenshots: third person, first person, and the edge radar with drones behind you.
// Needs `npm run build && npx vite preview` running. Uses SwiftShader (software WebGL) in headless Chromium.
import { chromium } from 'playwright';

const [url = 'http://localhost:4173/', out = 'docs'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(url);
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/3d-00-title.png` });
await page.click('#start3d');
await page.waitForTimeout(300);

// Fill the arena with every drone type around the player, like gallery.mjs.
await page.evaluate(() => {
  const g = window.game;
  g.director.start(7);
  g.director.phase = 'combat';
  for (let i = 0; i < 40; i++) (g.director['spawnTimer'] = 0), g.director.update(g, 0.001);
  g.enemies.forEach((e, i) => {
    const a = (i / g.enemies.length) * Math.PI * 2;
    const r = 160 + (i % 5) * 70;
    e.x = g.player.x + Math.cos(a) * r;
    e.y = g.player.y + Math.sin(a) * r;
    e.warp = 0;
  });
  g.spawnGoo(g.player.x + 90, g.player.y - 160, 60, 30);
});

const play = async (frames, yawSpin = 0) => {
  for (let i = 0; i < frames; i++) {
    await page.evaluate((spin) => {
      const g = window.game;
      g.player.hp = g.player.stats.maxHp;
      g.yaw += spin;
      g.input.mouseDown = true;
    }, yawSpin);
    await page.waitForTimeout(60);
  }
};
await play(15);
await page.screenshot({ path: `${out}/3d-01-third-person.png` });
await page.keyboard.press('KeyV');
await play(10);
await page.screenshot({ path: `${out}/3d-02-first-person.png` });
// Turn so most drones are behind/beside you: the radar blobs should light up the edges.
await page.evaluate(() => { const g = window.game; g.yaw += Math.PI; });
await play(5);
await page.screenshot({ path: `${out}/3d-03-radar.png` });
await page.keyboard.press('KeyV');
await play(20, 0.05);
await page.screenshot({ path: `${out}/3d-04-third-person-turning.png` });

const fps = await page.evaluate(async () => {
  let n = 0;
  const t0 = performance.now();
  await new Promise((res) => { const f = () => (++n < 60 ? requestAnimationFrame(f) : res()); requestAnimationFrame(f); });
  return Math.round((n * 1000) / (performance.now() - t0));
});
console.log('fps (software WebGL):', fps, 'enemies:', await page.evaluate(() => window.game.enemies.length));
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
