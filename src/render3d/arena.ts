import * as THREE from 'three';
import { TAU, rand } from '../math';
import { hdr, neonPart } from './materials';

/** Floor, grid, glowing arena walls, plus pillars and stars outside for orientation in first person. */
export function buildArena(worldW: number, worldH: number): THREE.Group {
  const g = new THREE.Group();

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(worldW + 8000, worldH + 8000).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#070915', roughness: 0.85, metalness: 0.2 }),
  );
  floor.position.set(worldW / 2, 0, worldH / 2);
  g.add(floor);

  // Grid inside the arena: faint minor lines, brighter every 4th.
  const minor: number[] = [];
  const major: number[] = [];
  const step = 64;
  for (let x = 0; x <= worldW; x += step) (x % (step * 4) === 0 ? major : minor).push(x, 0.2, 0, x, 0.2, worldH);
  for (let y = 0; y <= worldH; y += step) (y % (step * 4) === 0 ? major : minor).push(0, 0.2, y, worldW, 0.2, y);
  const lines = (pts: number[], color: THREE.Color, opacity: number): THREE.LineSegments => {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return new THREE.LineSegments(geom, new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
  };
  g.add(lines(minor, new THREE.Color('#3cf4ff'), 0.1));
  g.add(lines(major, new THREE.Color('#3cf4ff'), 0.3));

  // Arena walls: translucent magenta panels with bright top rails.
  const wallH = 34;
  const wallMat = new THREE.MeshBasicMaterial({
    color: '#ff3cc8',
    transparent: true,
    opacity: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const railMat = new THREE.MeshBasicMaterial({ color: hdr('#ff3cc8', 3) });
  const sides: [number, number, number, number][] = [
    [worldW / 2, 0, worldW, 0],
    [worldW / 2, worldH, worldW, 0],
    [0, worldH / 2, worldH, Math.PI / 2],
    [worldW, worldH / 2, worldH, Math.PI / 2],
  ];
  for (const [x, z, len, rot] of sides) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(len, wallH), wallMat);
    panel.position.set(x, wallH / 2, z);
    panel.rotation.y = rot;
    g.add(panel);
    for (const y of [wallH, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 1.6, 1.6), railMat);
      rail.position.set(x, y, z);
      rail.rotation.y = rot;
      g.add(rail);
    }
  }

  // Pillars ringing the arena (outside it) as landmarks.
  const colors = ['#3cf4ff', '#ff3cc8', '#7a5cff'];
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * TAU + rand(-0.05, 0.05);
    const rx = worldW / 2 + rand(300, 1100);
    const rz = worldH / 2 + rand(300, 900);
    const x = worldW / 2 + Math.cos(a) * rx;
    const z = worldH / 2 + Math.sin(a) * rz;
    const h = rand(80, 420);
    const w = rand(30, 90);
    const p = neonPart(new THREE.BoxGeometry(w, h, w), colors[i % colors.length], { fillGlow: 0.08, edge: 1.6 });
    p.group.position.set(x, h / 2, z);
    p.group.rotation.y = rand(0, TAU);
    g.add(p.group);
  }

  // Stars on a dome.
  const stars: number[] = [];
  for (let i = 0; i < 900; i++) {
    const a = rand(0, TAU);
    const el = rand(0.05, 1.2);
    const r = 5000;
    stars.push(worldW / 2 + Math.cos(a) * Math.cos(el) * r, Math.sin(el) * r, worldH / 2 + Math.sin(a) * Math.cos(el) * r);
  }
  const starGeom = new THREE.BufferGeometry();
  starGeom.setAttribute('position', new THREE.Float32BufferAttribute(stars, 3));
  g.add(new THREE.Points(starGeom, new THREE.PointsMaterial({ color: '#9fb8ff', size: 2, sizeAttenuation: false, fog: false })));

  return g;
}
