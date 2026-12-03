import { Enemy, type EnemyKind, type Scaling } from './base';
import { Bomber } from './bomber';
import { Crawler } from './crawler';
import { NailGunner } from './nailgun';
import { ShieldDrone } from './shield';
import { SwordDrone } from './sword';
import { Walker } from './walker';

export { Enemy, type EnemyKind, type Scaling };

export function createEnemy(kind: EnemyKind, x: number, y: number, scale: Scaling): Enemy {
  switch (kind) {
    case 'shield':
      return new ShieldDrone(x, y, scale);
    case 'sword':
      return new SwordDrone(x, y, scale);
    case 'nailgun':
      return new NailGunner(x, y, scale);
    case 'bomber':
      return new Bomber(x, y, scale);
    case 'walker':
      return new Walker(x, y, scale);
    case 'crawler':
      return new Crawler(x, y, scale);
  }
}
