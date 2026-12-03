import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { Enemy } from '../enemies';
import type { Game } from '../game';
import { TAU, clamp, damp, dist } from '../math';
import { bombPos } from '../projectiles';
import { buildArena } from './arena';
import { Pool, decalMaterial, dotTexture, glowMaterial } from './materials';
import { EnemyView, PlayerView, SHOT_Y, heading, hoverHeight } from './models';

const MAX_BULLETS = 800;
const MAX_NAILS = 400;
const MAX_PARTICLES = 1800;

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_RING = new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2);
const UNIT_DISC = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
const UNIT_BALL = new THREE.IcosahedronGeometry(1, 1);

/** Three.js view of the same simulation the 2D renderer draws. */
export class Renderer3D {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(70, 1, 1, 9000);
  private world = new THREE.Group();
  private views = new Map<Enemy, EnemyView>();
  private player = new PlayerView();
  private playerLight = new THREE.PointLight('#3cf4ff', 6000, 260, 2);
  private bullets: THREE.InstancedMesh;
  private nails: THREE.InstancedMesh;
  private bombs: Pool<THREE.Mesh>;
  private bombWarnings: Pool<THREE.Group>;
  private goos: Pool<THREE.Mesh>;
  private rings: Pool<THREE.Mesh>;
  private particles: THREE.Points;
  private dummy = new THREE.Object3D();
  private colorCache = new Map<string, THREE.Color>();
  private frameId = 0;
  private camReady = false;
  private w = 1;
  private h = 1;
  // Scratch vectors
  private v = new THREE.Vector3();
  private vc = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor('#05060d');
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.scene.fog = new THREE.FogExp2('#05060d', 0.00042);
    this.scene.add(this.world);

    this.scene.add(new THREE.HemisphereLight('#6a7cff', '#05060d', 0.7));
    const sun = new THREE.DirectionalLight('#b0c4ff', 0.5);
    sun.position.set(1, 2, 0.5);
    this.scene.add(sun);
    this.scene.add(this.playerLight);

    this.world.add(this.player.root);

    this.bullets = new THREE.InstancedMesh(UNIT_BOX, glowMaterial('#3cf4ff', 3.5), MAX_BULLETS);
    this.nails = new THREE.InstancedMesh(UNIT_BOX, glowMaterial('#ff9a2e', 3.5), MAX_NAILS);
    for (const m of [this.bullets, this.nails]) {
      m.frustumCulled = false;
      m.count = 0;
      this.world.add(m);
    }

    this.bombs = new Pool(this.world, () => new THREE.Mesh(UNIT_BALL, glowMaterial('#ff4d3a', 2.5)));
    this.bombWarnings = new Pool(this.world, () => {
      const grp = new THREE.Group();
      grp.add(new THREE.Mesh(UNIT_RING, decalMaterial('#ff4040', 0.7, true)));
      grp.add(new THREE.Mesh(UNIT_DISC, decalMaterial('#ff2a2a', 0.15, true)));
      grp.position.y = 0.7;
      return grp;
    });
    this.goos = new Pool(this.world, () => {
      const m = new THREE.Mesh(UNIT_DISC, decalMaterial('#4dd12a', 0.35));
      m.position.y = 0.4;
      return m;
    });
    this.rings = new Pool(this.world, () => new THREE.Mesh(UNIT_RING, decalMaterial('#ffffff', 1, true)));

    const pGeom = new THREE.BufferGeometry();
    pGeom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES * 3), 3));
    pGeom.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES * 3), 3));
    this.particles = new THREE.Points(
      pGeom,
      new THREE.PointsMaterial({
        size: 9,
        map: dotTexture(),
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.particles.frustumCulled = false;
    this.world.add(this.particles);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.4, 0.9);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  private arenaBuilt = false;

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.composer.setSize(w, h);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  private color(hex: string): THREE.Color {
    let c = this.colorCache.get(hex);
    if (!c) {
      c = new THREE.Color(hex);
      this.colorCache.set(hex, c);
    }
    return c;
  }

  render(game: Game, dt: number, shakeX: number, shakeY: number): void {
    if (!this.arenaBuilt) {
      this.world.add(buildArena(game.worldW, game.worldH));
      this.arenaBuilt = true;
    }
    this.frameId++;
    const first = game.view === 'first';
    const p = game.player;

    // Enemies: create views for new drones, drop views for dead ones.
    for (const e of game.enemies) {
      let view = this.views.get(e);
      if (!view) {
        view = new EnemyView(e);
        this.views.set(e, view);
        this.world.add(view.root);
      }
      view.mark = this.frameId;
      view.update(game, dt);
    }
    for (const [e, view] of this.views) {
      if (view.mark !== this.frameId) {
        view.dispose();
        this.views.delete(e);
      }
    }

    this.player.update(p, game, dt, first);
    this.playerLight.position.set(p.x, 40, p.y);
    this.playerLight.visible = !p.dead;

    this.syncShots(game);
    this.syncDecals(game);
    this.syncParticles(game);
    this.updateCamera(game, dt, shakeX, shakeY);

    // Crosshair: where shots go, projected to the screen.
    const c = Math.cos(game.yaw);
    const s = Math.sin(game.yaw);
    this.v.set(p.x + c * 500, SHOT_Y, p.y + s * 500).project(this.camera);
    game.crosshair.x = (this.v.x * 0.5 + 0.5) * this.w;
    game.crosshair.y = (-this.v.y * 0.5 + 0.5) * this.h;

    this.composer.render(dt);
  }

  private updateCamera(game: Game, dt: number, shakeX: number, shakeY: number): void {
    const p = game.player;
    const cam = this.camera;
    const c = Math.cos(game.yaw);
    const s = Math.sin(game.yaw);
    const fov = game.view === 'first' ? 85 : 70;
    if (cam.fov !== fov) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    if (game.view === 'first') {
      cam.position.set(p.x, 18, p.y);
      const cp = Math.cos(game.pitch);
      this.v.set(p.x + c * cp * 100, 18 + Math.sin(game.pitch) * 100, p.y + s * cp * 100);
      cam.lookAt(this.v);
      this.camReady = false;
    } else {
      // Chase cam: pitch moves the camera between high-and-behind and low-over-the-shoulder.
      const back = 125 - game.pitch * 35;
      const height = clamp(95 - game.pitch * 130, 14, 150);
      this.vc.set(p.x - c * back, height, p.y - s * back);
      if (!this.camReady) {
        cam.position.copy(this.vc);
        this.camReady = true;
      } else {
        cam.position.lerp(this.vc, damp(18, dt));
      }
      this.v.set(p.x + c * 95, 10 + game.pitch * 60, p.y + s * 95);
      cam.lookAt(this.v);
    }
    // Screen shake: nudge the camera along its own right/up axes.
    if (shakeX || shakeY) {
      cam.translateX(shakeX * 0.4);
      cam.translateY(shakeY * 0.4);
    }
    cam.updateMatrixWorld();
  }

  private syncShots(game: Game): void {
    const d = this.dummy;
    let n = 0;
    for (const b of game.bullets) {
      if (n >= MAX_BULLETS) break;
      d.position.set(b.x, SHOT_Y, b.y);
      d.rotation.set(0, heading(Math.atan2(b.vy, b.vx)), 0);
      d.scale.set(22 + b.r * 2, b.r * 0.9, b.r * 0.9);
      d.updateMatrix();
      this.bullets.setMatrixAt(n++, d.matrix);
    }
    this.bullets.count = n;
    this.bullets.instanceMatrix.needsUpdate = true;

    n = 0;
    for (const nl of game.nails) {
      if (n >= MAX_NAILS) break;
      d.position.set(nl.x, SHOT_Y, nl.y);
      d.rotation.set(0, heading(Math.atan2(nl.vy, nl.vx)), 0);
      d.scale.set(14, 2.4, 2.4);
      d.updateMatrix();
      this.nails.setMatrixAt(n++, d.matrix);
    }
    this.nails.count = n;
    this.nails.instanceMatrix.needsUpdate = true;
  }

  private syncDecals(game: Game): void {
    const t = game.time;
    this.bombs.begin();
    this.bombWarnings.begin();
    for (const b of game.bombs) {
      const pos = bombPos(b);
      const landed = b.t >= b.flight;
      const bomb = this.bombs.next();
      bomb.position.set(pos.x, 8 + pos.h, pos.y);
      bomb.scale.setScalar(7);
      (bomb.material as THREE.MeshBasicMaterial).color.set(landed && Math.sin(t * 40) > 0 ? '#ffffff' : '#ff4d3a').multiplyScalar(2.5);
      const warn = this.bombWarnings.next();
      warn.position.set(b.tx, 0.7, b.ty);
      warn.scale.setScalar(b.radius);
      const progress = landed ? 1 - b.fuse / b.fuseMax : b.t / b.flight;
      const [ring, disc] = warn.children as THREE.Mesh[];
      (ring.material as THREE.MeshBasicMaterial).opacity = landed ? 0.5 + 0.5 * Math.sin(t * 30) : 0.6;
      disc.scale.setScalar(Math.max(0.01, progress));
      (disc.material as THREE.MeshBasicMaterial).opacity = 0.05 + 0.15 * progress;
    }
    this.bombs.end();
    this.bombWarnings.end();

    this.goos.begin();
    for (const g of game.goos) {
      const m = this.goos.next();
      const wob = 1 + 0.05 * Math.sin(t * 2 + g.seed * 5);
      m.position.set(g.x, 0.4, g.y);
      m.scale.set(g.r * wob, 1, g.r / wob);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.16 * Math.min(1, g.life / 0.8);
    }
    this.goos.end();

    this.rings.begin();
    for (const r of game.fx.rings) {
      const m = this.rings.next();
      m.position.set(r.x, 1, r.y);
      m.scale.setScalar(Math.max(0.5, r.r));
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.copy(this.color(r.color)).multiplyScalar(1.5);
      mat.opacity = r.life / r.max;
    }
    this.rings.end();
  }

  private syncParticles(game: Game): void {
    const geom = this.particles.geometry;
    const pos = geom.getAttribute('position') as THREE.BufferAttribute;
    const col = geom.getAttribute('color') as THREE.BufferAttribute;
    const ps = game.fx.particles;
    const n = Math.min(ps.length, MAX_PARTICLES);
    const cam = this.camera.position;
    for (let i = 0; i < n; i++) {
      const p = ps[i];
      // Fade sprites right in front of the lens so nearby explosions don't white out the screen.
      const dx = p.x - cam.x;
      const dy = p.h - cam.y;
      const dz = p.y - cam.z;
      const near = clamp((Math.sqrt(dx * dx + dy * dy + dz * dz) - 25) / 60, 0, 1);
      const a = (p.life / p.max) * near;
      pos.setXYZ(i, p.x, p.h, p.y);
      const c = this.color(p.color);
      col.setXYZ(i, c.r * a * 1.6, c.g * a * 1.6, c.b * a * 1.6);
    }
    geom.setDrawRange(0, n);
    pos.needsUpdate = true;
    col.needsUpdate = true;
  }

  /**
   * Radar blobs: every drone you can't see gets a soft glowing blob on an ellipse around the screen
   * edge, in the direction it lies relative to the camera (top = ahead, bottom = behind). Closer drones
   * make bigger, brighter blobs; a drone about to attack pulses red-white.
   */
  drawRadar(ctx: CanvasRenderingContext2D, game: Game): void {
    if (game.state === 'title') return;
    const cam = this.camera;
    const p = game.player;
    const w = this.w;
    const h = this.h;
    const cx = w / 2;
    const cy = h / 2;
    const rx = w / 2 - 22;
    const ry = h / 2 - 22;
    const pulse = 0.5 + 0.5 * Math.sin(game.time * 22);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const e of game.enemies) {
      this.v.set(e.x, hoverHeight(e), e.y);
      this.vc.copy(this.v).applyMatrix4(cam.matrixWorldInverse);
      const inFront = this.vc.z < 0;
      this.v.project(cam);
      const onScreen = inFront && Math.abs(this.v.x) < 0.95 && Math.abs(this.v.y) < 0.95;
      const threat = e.warp > 0 ? 0 : e.threat;

      if (onScreen) {
        // Visible already; just flag imminent attacks with a reticle.
        if (threat > 0) {
          const sx = (this.v.x * 0.5 + 0.5) * w;
          const sy = (-this.v.y * 0.5 + 0.5) * h;
          ctx.strokeStyle = `rgba(255,80,80,${0.4 + 0.6 * threat * pulse})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sx, sy, 20 + 10 * (1 - threat), 0, TAU);
          ctx.stroke();
        }
        continue;
      }

      const bearing = Math.atan2(this.vc.x, -this.vc.z);
      const bx = cx + Math.sin(bearing) * rx;
      const by = cy - Math.cos(bearing) * ry;
      const near = clamp(1 - dist(p.x, p.y, e.x, e.y) / 1500, 0, 1);
      const size = 16 + 48 * near * near + (e.elite ? 8 : 0);
      const alpha = (0.18 + 0.6 * near) * (e.warp > 0 ? 0.35 : 1);
      this.blob(ctx, bx, by, size, e.color, alpha);
      if (threat > 0) this.blob(ctx, bx, by, size * 0.7, pulse > 0.5 ? '#ffffff' : '#ff3030', 0.5 + 0.5 * threat);
    }

    // Incoming bombs that will land on you: pulsing warning at the screen edge.
    let danger = 0;
    for (const b of game.bombs) {
      if (dist(b.tx, b.ty, p.x, p.y) < b.radius + p.r) danger = Math.max(danger, b.t >= b.flight ? 1 : 0.6);
    }
    ctx.restore();
    if (danger > 0 && !p.dead) {
      ctx.save();
      const g = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.3, cx, cy, Math.max(w, h) * 0.65);
      g.addColorStop(0, 'rgba(255,60,0,0)');
      g.addColorStop(1, `rgba(255,60,0,${0.25 + 0.3 * danger * pulse})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.font = 'bold 20px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(255,140,90,${0.6 + 0.4 * pulse})`;
      ctx.fillText('INCOMING BOMB — MOVE!', cx, h * 0.72);
      ctx.restore();
    }
  }

  private blob(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number): void {
    const c = this.color(color);
    const rgb = `${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)}`;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${alpha})`);
    g.addColorStop(0.45, `rgba(${rgb},${alpha * 0.5})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
}
