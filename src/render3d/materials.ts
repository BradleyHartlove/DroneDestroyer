import * as THREE from 'three';

/**
 * Neon look: dark, faintly glowing faces plus bright edge lines. Edge colours are pushed above 1.0
 * (HDR) so only they trip the bloom threshold, which keeps the scene crisp instead of washed out.
 */

const edgeCache = new WeakMap<THREE.BufferGeometry, THREE.EdgesGeometry>();

export function hdr(color: THREE.ColorRepresentation, k: number): THREE.Color {
  return new THREE.Color(color).multiplyScalar(k);
}

export interface NeonPart {
  group: THREE.Group;
  fill: THREE.MeshStandardMaterial;
  edge: THREE.LineBasicMaterial;
}

export function neonPart(
  geom: THREE.BufferGeometry,
  color: THREE.ColorRepresentation,
  opts: { glow?: number; edge?: number; fillGlow?: number } = {},
): NeonPart {
  const group = new THREE.Group();
  const fill = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color).multiplyScalar(0.12),
    emissive: new THREE.Color(color),
    emissiveIntensity: opts.fillGlow ?? 0.3,
    roughness: 0.45,
    metalness: 0.3,
    flatShading: true,
  });
  fill.userData.baseEmissive = fill.emissive.clone();
  fill.userData.baseIntensity = fill.emissiveIntensity;
  group.add(new THREE.Mesh(geom, fill));
  let edges = edgeCache.get(geom);
  if (!edges) {
    edges = new THREE.EdgesGeometry(geom, 25);
    edgeCache.set(geom, edges);
  }
  const edge = new THREE.LineBasicMaterial({ color: hdr(color, opts.edge ?? 2.6) });
  group.add(new THREE.LineSegments(edges, edge));
  return { group, fill, edge };
}

/** Bright unlit material for blades, bullets, lasers — anything that should bloom hard. */
export function glowMaterial(color: THREE.ColorRepresentation, k = 3, opacity = 1): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: hdr(color, k),
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity >= 1,
  });
}

/** Flat translucent material for decals on the floor (goo, warning circles, shockwaves). */
export function decalMaterial(color: THREE.ColorRepresentation, opacity: number, additive = false): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(color),
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
}

/** Reuses Object3Ds frame to frame: call begin(), next() per item, then end() hides the rest. */
export class Pool<T extends THREE.Object3D> {
  private items: T[] = [];
  private used = 0;

  constructor(
    private parent: THREE.Object3D,
    private make: () => T,
  ) {}

  begin(): void {
    this.used = 0;
  }

  next(): T {
    let o = this.items[this.used];
    if (!o) {
      o = this.make();
      this.items.push(o);
      this.parent.add(o);
    }
    o.visible = true;
    this.used++;
    return o;
  }

  end(): void {
    for (let i = this.used; i < this.items.length; i++) this.items[i].visible = false;
  }
}

/** Soft round sprite for particles. */
export function dotTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.8)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
