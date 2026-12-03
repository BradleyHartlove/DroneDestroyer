import * as THREE from 'three';
import type { Enemy } from '../enemies';
import { Bomber } from '../enemies/bomber';
import { Crawler } from '../enemies/crawler';
import { NailGunner } from '../enemies/nailgun';
import { SHIELD_ARC, ShieldDrone } from '../enemies/shield';
import { SwordDrone } from '../enemies/sword';
import { Walker } from '../enemies/walker';
import type { Game } from '../game';
import { TAU, clamp } from '../math';
import type { Player } from '../player';
import { type NeonPart, decalMaterial, glowMaterial, hdr, neonPart } from './materials';

/**
 * World mapping: 2D (x, y) → 3D (x, height, y). A 2D heading `a` points along (cos a, sin a),
 * which is rotation.y = -a for a model built facing +X.
 */
export const heading = (a: number): number => -a;

/** Bullet/nail flight height — roughly gun height on the player ship. */
export const SHOT_Y = 14;

const WHITE = new THREE.Color('#ffffff');

/** Typical hover height per drone kind (body centre), so effects can line up with it. */
export function hoverHeight(e: Enemy): number {
  switch (e.kind) {
    case 'bomber':
      return 42;
    case 'nailgun':
      return 20;
    case 'sword':
      return 18;
    case 'shield':
      return 16;
    case 'walker':
      return e.r + 12;
    case 'crawler':
      return 5;
  }
}

// Shared geometry (unit-ish sizes, scaled per instance).
const GEO = {
  hex: new THREE.CylinderGeometry(1, 1, 0.8, 6),
  octa: new THREE.OctahedronGeometry(1, 0),
  box: new THREE.BoxGeometry(1, 1, 1),
  ball: new THREE.IcosahedronGeometry(1, 1),
  rock: new THREE.IcosahedronGeometry(1, 0),
  barrel: new THREE.CylinderGeometry(0.35, 0.45, 1, 8).rotateZ(Math.PI / 2),
  ring: new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2),
  torus: new THREE.TorusGeometry(1, 0.06, 6, 40).rotateX(Math.PI / 2),
  bead: new THREE.SphereGeometry(1, 8, 6),
  shield: new THREE.CylinderGeometry(1, 1, 1, 24, 1, true, Math.PI / 2 - SHIELD_ARC, SHIELD_ARC * 2),
};

/** Mutable line set whose vertices are rewritten each frame (legs). */
function dynamicLines(segments: number, color: THREE.ColorRepresentation, k = 2.4): THREE.LineSegments {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(segments * 6), 3));
  const lines = new THREE.LineSegments(geom, new THREE.LineBasicMaterial({ color: hdr(color, k) }));
  lines.frustumCulled = false;
  return lines;
}

export class EnemyView {
  readonly root = new THREE.Group();
  /** Rotates with the drone's facing. */
  private body = new THREE.Group();
  private parts: NeonPart[] = [];
  private disposables: { dispose(): void }[] = [];
  private warpRing: THREE.Mesh;
  private eliteRing: THREE.Mesh | null = null;
  private update_: (game: Game, dt: number) => void = () => {};
  mark = 0;

  constructor(readonly e: Enemy) {
    this.root.add(this.body);
    const warpMat = decalMaterial(e.color, 0.8, true);
    this.disposables.push(warpMat);
    this.warpRing = new THREE.Mesh(GEO.ring, warpMat);
    this.warpRing.position.y = 0.5;
    this.root.add(this.warpRing);
    if (e.elite) {
      const m = glowMaterial('#ffd84a', 2.5);
      this.disposables.push(m);
      this.eliteRing = new THREE.Mesh(GEO.torus, m);
      this.eliteRing.scale.setScalar(e.r + 12);
      this.root.add(this.eliteRing);
    }
    if (e instanceof ShieldDrone) this.buildShield(e);
    else if (e instanceof SwordDrone) this.buildSword(e);
    else if (e instanceof NailGunner) this.buildNailgun(e);
    else if (e instanceof Bomber) this.buildBomber(e);
    else if (e instanceof Walker) this.buildWalker(e);
    else if (e instanceof Crawler) this.buildCrawler(e);
  }

  private part(geom: THREE.BufferGeometry, color: THREE.ColorRepresentation, opts?: Parameters<typeof neonPart>[2]): THREE.Group {
    const p = neonPart(geom, color, opts);
    this.parts.push(p);
    this.disposables.push(p.fill, p.edge);
    return p.group;
  }

  private glow(color: THREE.ColorRepresentation, k = 3, opacity = 1): THREE.MeshBasicMaterial {
    const m = glowMaterial(color, k, opacity);
    this.disposables.push(m);
    return m;
  }

  // ---- Per-kind builders -------------------------------------------------

  private buildShield(e: ShieldDrone): void {
    const r = e.r;
    const hull = this.part(GEO.hex, e.color);
    hull.scale.set(r, r * 0.9, r);
    this.body.add(hull);
    const core = this.part(GEO.octa, '#9fd6ff', { fillGlow: 0.8 });
    core.scale.setScalar(r * 0.35);
    core.position.y = r * 0.55;
    this.body.add(core);
    const shieldMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#9fd6ff'),
      transparent: true,
      opacity: 0.25,
      side: THREE.FrontSide,
      depthWrite: false,
    });
    this.disposables.push(shieldMat);
    const shield = new THREE.Mesh(GEO.shield, shieldMat);
    shield.scale.set(r + 9, 20, r + 9);
    this.body.add(shield);
    const rimPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = -SHIELD_ARC + (i / 24) * SHIELD_ARC * 2;
      rimPts.push(new THREE.Vector3(Math.cos(a) * (r + 9), 10, -Math.sin(a) * (r + 9)));
    }
    const rimMat = new THREE.LineBasicMaterial({ color: hdr('#9fd6ff', 2.5), transparent: true });
    const rimGeom = new THREE.BufferGeometry().setFromPoints(rimPts);
    const rim = new THREE.Line(rimGeom, rimMat);
    const rimLow = new THREE.Line(rimGeom, rimMat);
    rimLow.position.y = -20;
    this.body.add(rim, rimLow);
    this.disposables.push(rimMat, rimGeom);
    this.update_ = (game) => {
      core.rotation.y = game.time * 2;
      shield.visible = rim.visible = rimLow.visible = e.shieldUp;
      rimMat.opacity = 0.3 + 0.7 * (e.shieldHp / e.shieldMax);
      const frac = e.shieldHp / e.shieldMax;
      shieldMat.opacity = 0.06 + 0.22 * frac + (e.flash > 0 ? 0.2 : 0);
    };
  }

  private buildSword(e: SwordDrone): void {
    const r = e.r;
    const hull = this.part(GEO.octa, e.color);
    hull.scale.set(r * 1.25, r * 0.7, r * 0.85);
    this.body.add(hull);
    const pivot = new THREE.Group();
    this.body.add(pivot);
    const bladeMat = this.glow('#ff7ae0', 3.2);
    const blade = new THREE.Mesh(GEO.box, bladeMat);
    pivot.add(blade);
    this.update_ = (game) => {
      const pose = e.bladePose(game.time);
      pivot.rotation.y = heading(pose.angle - e.angle);
      blade.scale.set(pose.len, pose.width * 0.6, pose.width * 0.6);
      blade.position.x = r * 0.6 + pose.len / 2;
      bladeMat.color.copy(hdr(pose.color, 2.5 + pose.width * 0.4));
      hull.rotation.x = game.time * 1.5;
    };
  }

  private buildNailgun(e: NailGunner): void {
    const r = e.r;
    const hull = this.part(GEO.box, e.color);
    hull.scale.set(r * 1.6, r * 1.1, r * 1.6);
    hull.position.x = -r * 0.2;
    this.body.add(hull);
    const barrel = this.part(GEO.barrel, e.color, { fillGlow: 0.6 });
    barrel.scale.set(r * 1.1, 6, 6);
    barrel.position.x = r + 2;
    this.body.add(barrel);
    const laserMat = this.glow('#ff3a2a', 2.5, 0.5);
    const laser = new THREE.Mesh(GEO.box, laserMat);
    laser.scale.set(650, 0.8, 0.8);
    laser.position.set(r + 325, SHOT_Y - hoverHeight(e), 0);
    this.body.add(laser);
    this.update_ = (game) => {
      laser.visible = e.aiming;
      laserMat.opacity = 0.15 + 0.7 * e.threat * (0.6 + 0.4 * Math.sin(game.time * 40));
    };
  }

  private buildBomber(e: Bomber): void {
    const r = e.r;
    const hull = this.part(GEO.ball, e.color);
    hull.scale.set(r, r * 0.7, r);
    this.body.add(hull);
    const rotors = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const arm = this.part(GEO.box, e.color);
      arm.scale.set(r * 0.9, 2, 3);
      const a = (i / 4) * TAU;
      arm.position.set(Math.cos(a) * r * 1.2, r * 0.3, Math.sin(a) * r * 1.2);
      arm.rotation.y = -a;
      rotors.add(arm);
    }
    this.body.add(rotors);
    const bombMat = this.glow('#ff4d3a', 2.5);
    const bomb = new THREE.Mesh(GEO.bead, bombMat);
    bomb.scale.setScalar(r * 0.4);
    bomb.position.y = -r * 0.6;
    this.body.add(bomb);
    this.update_ = (game) => {
      rotors.rotation.y = game.time * 4;
      bombMat.color.copy(e.threat > 0 ? hdr('#ffffff', 3) : hdr('#ff4d3a', 2.5));
    };
  }

  private buildWalker(e: Walker): void {
    const r = e.r;
    const hull = this.part(GEO.rock, e.color, { fillGlow: 0.35 });
    hull.scale.set(r, r * 0.8, r);
    this.body.add(hull);
    const eggMat = this.glow('#c8ff9a', 1.2);
    const eggs: THREE.Mesh[] = [];
    for (let i = 0; i < 5; i++) {
      const egg = new THREE.Mesh(GEO.bead, eggMat);
      egg.scale.setScalar(3.5);
      eggs.push(egg);
      this.body.add(egg);
    }
    const legs = dynamicLines(12, e.color);
    this.root.add(legs);
    const blastMat = decalMaterial('#ff4040', 0.5, true);
    this.disposables.push(blastMat, legs.geometry, legs.material as THREE.Material);
    const blast = new THREE.Mesh(GEO.ring, blastMat);
    blast.scale.setScalar(95);
    blast.position.y = 0.6;
    this.root.add(blast);
    const pos = legs.geometry.getAttribute('position') as THREE.BufferAttribute;
    this.update_ = (game) => {
      const priming = e.threat > 0;
      const pulse = priming ? 1 + 0.15 * Math.sin(game.time * 40) : 1;
      hull.scale.set(r * pulse, r * 0.8 * pulse, r * pulse);
      blast.visible = priming;
      blastMat.opacity = 0.3 + 0.3 * Math.sin(game.time * 30);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + e.age * 0.5;
        eggs[i].position.set(Math.cos(a) * r * 0.75, Math.sin(e.age * 3 + i) * 3 + r * 0.3, Math.sin(a) * r * 0.75);
      }
      // Legs: hip on the body, knee out and up, foot on the floor; feet swing as it walks.
      const step = e.age * 6;
      const y = hoverHeight(e);
      for (let i = 0; i < 6; i++) {
        const base = (i / 6) * TAU + 0.5;
        const a = base + Math.sin(step + i * Math.PI) * 0.25;
        const lift = Math.max(0, Math.sin(step + i * Math.PI)) * 6;
        const hipX = Math.cos(base) * r * 0.7;
        const hipZ = Math.sin(base) * r * 0.7;
        const kneeX = Math.cos(a) * (r + 10);
        const kneeZ = Math.sin(a) * (r + 10);
        const footX = Math.cos(a) * (r + 18);
        const footZ = Math.sin(a) * (r + 18);
        pos.setXYZ(i * 4, hipX, y, hipZ);
        pos.setXYZ(i * 4 + 1, kneeX, y + 10, kneeZ);
        pos.setXYZ(i * 4 + 2, kneeX, y + 10, kneeZ);
        pos.setXYZ(i * 4 + 3, footX, lift, footZ);
      }
      pos.needsUpdate = true;
    };
  }

  private buildCrawler(e: Crawler): void {
    const r = e.r;
    const hull = this.part(GEO.ball, e.color, { fillGlow: 0.6, edge: 2 });
    hull.scale.set(r * 1.2, r * 0.6, r * 0.85);
    this.body.add(hull);
    const legs = dynamicLines(6, e.color, 2);
    this.body.add(legs);
    this.disposables.push(legs.geometry, legs.material as THREE.Material);
    const pos = legs.geometry.getAttribute('position') as THREE.BufferAttribute;
    this.update_ = () => {
      let k = 0;
      for (let i = 0; i < 3; i++) {
        for (const side of [-1, 1]) {
          const a = side * (0.9 + i * 0.6);
          const kick = Math.sin(e.wobble * 2 + i + side) * 2;
          pos.setXYZ(k++, Math.cos(a) * r * 0.6, 0, Math.sin(a) * r * 0.6);
          pos.setXYZ(k++, Math.cos(a) * (r + 5) + kick, -4, Math.sin(a) * (r + 5) - kick);
        }
      }
      pos.needsUpdate = true;
    };
  }

  // ---- Per frame ---------------------------------------------------------

  update(game: Game, dt: number): void {
    const e = this.e;
    const bob = e.kind === 'walker' || e.kind === 'crawler' ? 0 : Math.sin(game.time * 3 + e.x * 0.01) * 2;
    this.root.position.set(e.x, 0, e.y);
    this.body.position.y = hoverHeight(e) + bob;
    this.body.rotation.y = heading(e.angle);

    // Warp-in: a collapsing ground ring while the body scales in.
    const warping = e.warp > 0;
    const t = warping ? 1 - e.warp / e.warpMax : 1;
    this.warpRing.visible = warping;
    if (warping) {
      this.warpRing.scale.setScalar(e.r * (3 - 2 * t));
      this.warpRing.rotation.y = game.time * 3;
    }
    this.body.scale.setScalar(warping ? 0.15 + 0.85 * t * t : 1);

    if (this.eliteRing) {
      this.eliteRing.position.y = hoverHeight(e);
      this.eliteRing.rotation.y = game.time * 1.5;
      this.eliteRing.rotation.x = Math.sin(game.time * 2) * 0.2;
    }

    const flash = e.flash > 0;
    for (const p of this.parts) {
      p.fill.emissive.copy(flash ? WHITE : p.fill.userData.baseEmissive);
      p.fill.emissiveIntensity = flash ? 2.5 : p.fill.userData.baseIntensity;
    }
    if (!warping) this.update_(game, dt);
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const d of this.disposables) d.dispose();
  }
}

export class PlayerView {
  readonly root = new THREE.Group();
  private ship = new THREE.Group();
  private flame: THREE.Mesh;
  private aimLine: THREE.Mesh;
  private hull: NeonPart;
  private roll = 0;

  constructor() {
    this.root.add(this.ship);
    const shape = new THREE.Shape();
    shape.moveTo(24, 0);
    shape.lineTo(-12, 16);
    shape.lineTo(-5, 0);
    shape.lineTo(-12, -16);
    shape.closePath();
    const arrow = new THREE.ExtrudeGeometry(shape, { depth: 5, bevelEnabled: true, bevelSize: 1, bevelThickness: 1.5, bevelSegments: 1 })
      .rotateX(-Math.PI / 2)
      .translate(0, -2.5, 0);
    this.hull = neonPart(arrow, '#3cf4ff', { fillGlow: 0.2 });
    this.ship.add(this.hull.group);
    const cockpit = new THREE.Mesh(GEO.bead, glowMaterial('#ffffff', 2));
    cockpit.scale.set(5, 2.5, 3.5);
    cockpit.position.set(4, 3.5, 0);
    this.ship.add(cockpit);
    this.flame = new THREE.Mesh(GEO.octa, glowMaterial('#ff3cc8', 3));
    this.flame.position.x = -10;
    this.ship.add(this.flame);
    this.aimLine = new THREE.Mesh(GEO.box, glowMaterial('#3cf4ff', 1.5, 0.18));
    this.aimLine.scale.set(320, 0.6, 0.6);
    this.aimLine.position.set(180, SHOT_Y - 12, 0);
    this.ship.add(this.aimLine);
  }

  update(p: Player, game: Game, dt: number, firstPerson: boolean): void {
    this.root.visible = !p.dead && !firstPerson;
    if (!this.root.visible) return;
    this.root.position.set(p.x, 12, p.y);
    this.ship.rotation.y = heading(p.angle);
    // Bank into strafes.
    const c = Math.cos(p.angle);
    const s = Math.sin(p.angle);
    const lateral = (-s * p.vx + c * p.vy) / Math.max(1, p.stats.speed);
    this.roll += (clamp(lateral, -1, 1) * 0.5 - this.roll) * Math.min(1, dt * 10);
    this.ship.rotation.x = this.roll;
    const sp = Math.hypot(p.vx, p.vy);
    this.flame.scale.set(4 + sp * 0.03 + Math.random() * 3, 2.5, 2.5);
    // Blink during post-hit invulnerability.
    this.ship.visible = !(p.iframes > 0 && p.dashTime <= 0 && Math.floor(game.time * 20) % 2 === 0);
    const slowed = p.slowed > 0;
    this.hull.edge.color.copy(hdr(slowed ? '#9dff5a' : '#3cf4ff', 2.6));
  }
}
