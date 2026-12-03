# Drone Destroyer
Sci Fi Shooter Game Built with Patapsco AI

A neon shooter for the browser: survive endless, escalating waves of hostile drones and pick an upgrade after every wave. Play it as a **3D** game (Three.js, third or first person) or as the classic **2D** top-down shooter — same drones, waves and upgrades either way.

![3D third person](docs/3d-01-third-person.png)
![2D top-down](docs/gallery-2.png)

## Play

```bash
npm install
npm run dev        # open the printed localhost URL
```

`npm run build` produces a static site in `dist/` (relative paths, so it can be hosted anywhere, e.g. GitHub Pages).

### Controls

| Input | Action |
| --- | --- |
| WASD / arrows | Move (3D: relative to where you face) |
| Mouse | 2D: aim · 3D: turn and look |
| Q / E | 3D: turn |
| V | 3D: switch third / first person |
| Left click (hold) | Fire |
| Space / Shift | Dash (invulnerable while dashing) |
| Esc / P | Pause |
| M | Mute |
| 1 / 2 / 3 | Pick upgrade |

## 3D mode

- **Third person**: chase camera behind and above the ship; the thin line ahead of the ship and the crosshair mark where shots go.
- **First person**: cockpit view at ship height.
- **Edge radar**: every drone you can't see gets a soft glowing blob on the screen edge in its colour, placed by direction (top = ahead, bottom = behind, sides = left/right). Closer drones make bigger, brighter blobs; a drone about to attack (sword wind-up, nail gun aiming, walker priming, bomber throwing) pulses red-white. On-screen drones about to attack get a red reticle, and a bomb about to land on you flashes an orange warning.
- Clicking the game captures the mouse (pointer lock) for mouse-look; Esc releases it and pauses. Where pointer lock isn't allowed (e.g. some embedded frames), move the cursor toward the left/right screen edge to turn, or use Q/E.
- The simulation is shared: shots and movement stay on the ground plane, so 2D and 3D play by identical rules.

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
  game.ts          game state, controls (2D/3D), collisions, pointer lock, picks the renderer
  render2d.ts      top-down canvas renderer
  render3d/        Three.js renderer: index.ts (cameras, bloom, sync, edge radar), models.ts (drone/ship
                   models built in code), arena.ts (floor, walls, landmarks), materials.ts (neon helpers, pools)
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
  shots3d.mjs      3D screenshots: third person, first person, edge radar (software WebGL)
  soak3d.mjs       a bot plays several waves in 3D, checking model creation/cleanup
  single-file.mjs  inlines the build into one self-contained dist/drone-destroyer.html (`npm run single-file`)
```

Run the tools with `npx playwright install chromium` once, then `npm run playtest`, `npm run gallery`, `npm run balance`, `npm run shots3d` or `npm run soak3d`. The game is exposed as `window.game` in the browser console for debugging.
