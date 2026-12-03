# Drone Destroyer
Sci Fi Shooter Game Built with Patapsco AI

A neon top-down shooter for the browser: survive endless, escalating waves of hostile drones and pick an upgrade after every wave.

![Combat](docs/gallery-2.png)

## Play

```bash
npm install
npm run dev        # open the printed localhost URL
```

`npm run build` produces a static site in `dist/` (relative paths, so it can be hosted anywhere, e.g. GitHub Pages).

### Controls

| Input | Action |
| --- | --- |
| WASD / arrows | Move |
| Mouse | Aim |
| Left click (hold) | Fire |
| Space / Shift | Dash (invulnerable while dashing) |
| Esc / P | Pause |
| M | Mute |
| 1 / 2 / 3 | Pick upgrade |

## The drones

| Drone | Appears | Behaviour |
| --- | --- | --- |
| **Shield** (blue) | wave 1 | Slow tank with a frontal energy shield that blocks bullets. Turns slowly — flank it, or break the shield with sustained fire (it reboots after 5 s). |
| **Nail Gunner** (orange) | wave 2 | Circles at range, shows a red laser sight, then fires a burst of nails. |
| **Brood Walker** (lime) | wave 3 | Walks at you, primes, explodes and releases 5 crawlers. Kill it at range and it releases only 3 with no blast. |
| **Crawler** (green) | from walkers; swarms from wave 6 | Tiny and fast. Pops on contact into goo that slows you by 55 %. Killing one also leaves a small puddle. Dash ignores goo. |
| **Plasma Blade** (magenta) | wave 4 | Closes in, flares its sword during a wind-up, then lunges with a slash. |
| **Bomber** (yellow) | wave 5 | Hangs back and lobs bombs at where you are heading; the landing zone is marked before it blows. |

From wave 5, drones can spawn as **elites** (gold ring): bigger, 2.5× HP, extra bombs/nails, 3× score.

## Waves and upgrades

Each wave has a point budget (`10 + 6n + 0.45n²`) spent on the drones unlocked so far; a newly unlocked type is guaranteed to show up in its debut wave, with a "NEW THREAT" banner and tip. Drone HP, damage and speed scale up every wave. Tuning lives in `src/waves.ts`.

After each wave pick 1 of 3 upgrades (`src/upgrades.ts`): damage, fire rate, speed, max HP, multishot, piercing, bullet velocity, dash cooldown, regen, heal-on-kill, goo resistance, shield breaker, explosive rounds, field repair.

## Code map

```
src/
  main.ts          bootstrap + requestAnimationFrame loop
  game.ts          game state, collisions, camera, rendering
  player.ts        player ship, stats, shooting, dash
  enemies/         one file per drone type (base.ts has shared AI helpers)
  projectiles.ts   bullets, nails, bombs, goo (data + drawing)
  waves.ts         wave director: budgets, unlocks, spawning, scaling
  upgrades.ts      upgrade pool
  hud.ts           canvas HUD (HP, dash, wave banners, off-screen arrows)
  ui.ts, style.css HTML menus (title, upgrade cards, pause, game over)
  fx.ts            particles, shockwaves, floating text, neon drawing helpers
  audio.ts         synthesized WebAudio sound effects (no asset files)
tools/             headless Playwright scripts (need `npm run build && npx vite preview` running)
  playtest.mjs     soak test through 15 waves with a bot + screenshots into docs/
  gallery.mjs      spawns every drone type near the player for screenshots
  balance.mjs      a bot that never dodges; reports the wave it dies on
  single-file.mjs  inlines the build into one self-contained dist/drone-destroyer.html (`npm run single-file`)
```

Run the tools with `npx playwright install chromium` once, then `npm run playtest`, `npm run gallery` or `npm run balance`. The game is exposed as `window.game` in the browser console for debugging.
