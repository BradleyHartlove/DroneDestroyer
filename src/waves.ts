import { sfx } from './audio';
import { createEnemy, type EnemyKind, type Scaling } from './enemies';
import type { Game } from './game';
import { TAU, chance, clamp, dist, pick, rand, randInt, shuffle } from './math';

interface SpawnDef {
  kind: EnemyKind;
  cost: number;
  unlock: number;
  /** Drones spawned together per group. */
  group: [number, number];
}

/** Each drone's cost against the wave budget, the wave it first appears, and its group size. */
const SPAWNS: SpawnDef[] = [
  { kind: 'shield', cost: 3, unlock: 1, group: [1, 3] },
  { kind: 'nailgun', cost: 3, unlock: 2, group: [1, 2] },
  { kind: 'walker', cost: 5, unlock: 3, group: [1, 2] },
  { kind: 'sword', cost: 4, unlock: 4, group: [1, 2] },
  { kind: 'bomber', cost: 4, unlock: 5, group: [1, 1] },
  { kind: 'crawler', cost: 1, unlock: 7, group: [5, 8] },
];

interface Group {
  kind: EnemyKind;
  count: number;
}

export type WavePhase = 'intro' | 'combat' | 'cleared';

export function waveBudget(n: number): number {
  return Math.round(8 + 5 * n + 0.35 * n * n);
}

export function waveScaling(n: number): Omit<Scaling, 'elite'> {
  return {
    hp: 1 + 0.13 * (n - 1),
    dmg: 1 + 0.06 * (n - 1),
    speed: Math.min(1.4, 1 + 0.025 * (n - 1)),
  };
}

function eliteChance(n: number): number {
  return n < 7 ? 0 : Math.min(0.25, (n - 6) * 0.03);
}

/** Builds each wave from a point budget and drips its drones into the arena. */
export class WaveDirector {
  wave = 0;
  phase: WavePhase = 'intro';
  /** Seconds left in the current phase's timer (intro countdown / post-clear pause). */
  timer = 0;
  private queue: Group[] = [];
  private spawnTimer = 0;
  /** Drones in the wave that haven't been spawned yet. */
  pending = 0;
  /** Kind first appearing this wave, announced in the intro banner. */
  newKind: EnemyKind | null = null;

  start(n: number): void {
    this.wave = n;
    this.phase = 'intro';
    this.timer = 2.2;
    this.queue = this.buildQueue(n);
    this.pending = this.queue.reduce((s, g) => s + g.count, 0);
    this.spawnTimer = 0;
    sfx.play('wave');
  }

  private buildQueue(n: number): Group[] {
    const available = SPAWNS.filter((s) => s.unlock <= n);
    const fresh = SPAWNS.find((s) => s.unlock === n);
    this.newKind = fresh?.kind ?? null;
    let budget = waveBudget(n);
    const groups: Group[] = [];
    const addGroup = (def: SpawnDef): void => {
      const count = Math.max(1, Math.min(randInt(def.group[0], def.group[1]), Math.floor(budget / def.cost)));
      groups.push({ kind: def.kind, count });
      budget -= def.cost * count;
    };
    // Showcase a newly unlocked drone so the player meets it properly.
    if (fresh) {
      addGroup(fresh);
      addGroup(fresh);
    }
    const cheapest = Math.min(...available.map((s) => s.cost));
    while (budget >= cheapest) {
      const def = pick(available.filter((s) => s.cost <= budget));
      addGroup(def);
    }
    return shuffle(groups);
  }

  update(game: Game, dt: number): void {
    switch (this.phase) {
      case 'intro':
        this.timer -= dt;
        if (this.timer <= 0) this.phase = 'combat';
        break;
      case 'combat': {
        this.spawnTimer -= dt;
        const cap = Math.min(60, 18 + 2 * this.wave);
        if (this.queue.length > 0 && this.spawnTimer <= 0 && game.enemies.length < cap) {
          this.spawnGroup(game, this.queue.shift()!);
          this.spawnTimer = Math.max(0.6, 2.4 - 0.1 * this.wave) * rand(0.7, 1.3);
        }
        // Don't make the player wait when the arena is empty.
        if (this.queue.length > 0 && game.enemies.length === 0) this.spawnTimer = Math.min(this.spawnTimer, 0.3);
        if (this.queue.length === 0 && game.enemies.length === 0) {
          this.phase = 'cleared';
          this.timer = 1.4;
        }
        break;
      }
      case 'cleared':
        this.timer -= dt;
        if (this.timer <= 0) {
          this.timer = Infinity;
          game.onWaveCleared();
        }
        break;
    }
  }

  private spawnGroup(game: Game, g: Group): void {
    const p = game.player;
    const margin = 60;
    let cx = 0;
    let cy = 0;
    // Spawn away from the player, preferably just off-screen.
    for (let i = 0; i < 30; i++) {
      cx = rand(margin, game.worldW - margin);
      cy = rand(margin, game.worldH - margin);
      if (dist(cx, cy, p.x, p.y) > 480) break;
    }
    const base = waveScaling(this.wave);
    for (let i = 0; i < g.count; i++) {
      const a = rand(0, TAU);
      const r = g.count > 1 ? rand(20, 30 + g.count * 10) : 0;
      const x = clamp(cx + Math.cos(a) * r, margin, game.worldW - margin);
      const y = clamp(cy + Math.sin(a) * r, margin, game.worldH - margin);
      const elite = g.kind !== 'crawler' && chance(eliteChance(this.wave));
      game.addEnemy(createEnemy(g.kind, x, y, { ...base, elite }));
      this.pending--;
    }
  }
}
