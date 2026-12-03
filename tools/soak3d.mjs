// 3D soak test: a bot plays several waves in 3D mode (rendering every few sim steps) to catch
// errors in model creation/disposal. Needs `npm run build && npx vite preview` running.
import { chromium } from 'playwright';

const [url = 'http://localhost:4173/', waves = '4'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(url);
await page.click('#start3d');
const target = Number(waves);
const t0 = Date.now();
while (Date.now() - t0 < 150000) {
  const s = await page.evaluate((target) => {
    const g = window.game;
    for (let f = 0; f < 30; f++) {
      if (g.state === 'upgrade') g.pickUpgrade(0);
      if (g.director.wave > target) break;
      const p = g.player;
      p.hp = p.stats.maxHp;
      let best = null, bd = Infinity;
      for (const e of g.enemies) {
        if (!e.active) continue;
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d < bd) { bd = d; best = e; }
      }
      if (best) g.yaw = Math.atan2(best.y - p.y, best.x - p.x);
      g.input.mouseDown = true;
      if (f % 2 === 0) g.view = g.director.wave % 2 ? 'third' : 'first';
      for (let k = 0; k < 3; k++) g.update(1 / 60);
      g.frame(1 / 60);
    }
    return { wave: g.director.wave, enemies: g.enemies.length, views: g['r3d']['views'].size, kills: g.kills };
  }, target);
  if (s.wave > target) { console.log('reached', s); break; }
  if (s.views !== s.enemies) errors.push(`view/enemy mismatch ${JSON.stringify(s)}`);
}
console.log('errors:', errors.length ? errors.slice(0, 5) : 'none');
await browser.close();
