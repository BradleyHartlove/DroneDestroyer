import { shuffle } from './math';
import type { Player } from './player';

export interface Upgrade {
  id: string;
  name: string;
  icon: string;
  desc: string;
  /** Max times it can be taken; undefined = unlimited. */
  max?: number;
  available?: (p: Player) => boolean;
  apply: (p: Player) => void;
}

export const UPGRADES: Upgrade[] = [
  {
    id: 'damage',
    name: 'Overcharged Rounds',
    icon: '⚡',
    desc: '+25% bullet damage.',
    apply: (p) => (p.stats.damage *= 1.25),
  },
  {
    id: 'firerate',
    name: 'Rapid Cycler',
    icon: '🔥',
    desc: '+20% fire rate.',
    max: 8,
    apply: (p) => (p.stats.fireRate *= 1.2),
  },
  {
    id: 'speed',
    name: 'Thrusters',
    icon: '🚀',
    desc: '+10% movement speed.',
    max: 5,
    apply: (p) => (p.stats.speed *= 1.1),
  },
  {
    id: 'hull',
    name: 'Reinforced Hull',
    icon: '🛡️',
    desc: '+25 max HP and repair 25 HP.',
    apply: (p) => {
      p.stats.maxHp += 25;
      p.heal(25);
    },
  },
  {
    id: 'multishot',
    name: 'Split Barrel',
    icon: '🔱',
    desc: '+1 bullet per shot, fired in a spread.',
    max: 4,
    apply: (p) => (p.stats.multishot += 1),
  },
  {
    id: 'pierce',
    name: 'Tungsten Core',
    icon: '🎯',
    desc: 'Bullets pierce +1 more drone.',
    max: 4,
    apply: (p) => (p.stats.pierce += 1),
  },
  {
    id: 'velocity',
    name: 'Rail Accelerator',
    icon: '➶',
    desc: '+30% bullet speed and +20% bullet size.',
    max: 3,
    apply: (p) => {
      p.stats.bulletSpeed *= 1.3;
      p.stats.bulletSize *= 1.2;
    },
  },
  {
    id: 'dash',
    name: 'Blink Drive',
    icon: '💨',
    desc: 'Dash cooldown −25%.',
    max: 4,
    apply: (p) => (p.stats.dashCooldown *= 0.75),
  },
  {
    id: 'regen',
    name: 'Nanorepair',
    icon: '✚',
    desc: 'Regenerate +1 HP per second.',
    max: 5,
    apply: (p) => (p.stats.regen += 1),
  },
  {
    id: 'salvage',
    name: 'Salvage Protocol',
    icon: '♻️',
    desc: 'Repair 2 HP for every drone destroyed.',
    max: 3,
    apply: (p) => (p.stats.healOnKill += 2),
  },
  {
    id: 'goo',
    name: 'Hydrophobic Coating',
    icon: '💧',
    desc: 'Crawler goo slows you 50% less.',
    max: 2,
    apply: (p) => (p.stats.gooResist = Math.min(1, p.stats.gooResist + 0.5)),
  },
  {
    id: 'shieldbreaker',
    name: 'Shield Breaker',
    icon: '💥',
    desc: '+100% damage to drone shields.',
    max: 3,
    apply: (p) => (p.stats.shieldDamage += 1),
  },
  {
    id: 'explosive',
    name: 'Explosive Rounds',
    icon: '✷',
    desc: 'Hits splash 50% damage around the target. Stacks: bigger splash.',
    max: 3,
    apply: (p) => (p.stats.explosiveRadius = p.stats.explosiveRadius ? p.stats.explosiveRadius + 25 : 50),
  },
  {
    id: 'repair',
    name: 'Field Repair',
    icon: '🔧',
    desc: 'Fully repair your hull.',
    available: (p) => p.hp < p.stats.maxHp * 0.7,
    apply: (p) => (p.hp = p.stats.maxHp),
  },
];

/** Pick `n` distinct upgrades the player can still take. */
export function rollUpgrades(p: Player, taken: Map<string, number>, n = 3): Upgrade[] {
  const pool = UPGRADES.filter(
    (u) => (u.max === undefined || (taken.get(u.id) ?? 0) < u.max) && (u.available?.(p) ?? true),
  );
  return shuffle(pool).slice(0, n);
}
