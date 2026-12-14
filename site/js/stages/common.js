import * as THREE from 'three';
export function bob(m, t, phase = 0, amp = 1) {
  m.position.y = Math.sin(t * 0.7 + phase) * 0.35 * amp;
  m.rotation.z = Math.sin(t * 0.55 + phase) * 0.018 * amp;
  m.rotation.x = Math.sin(t * 0.43 + phase * 1.3) * 0.01 * amp;
}
export function disposeRoot(root) {
  root.parent && root.parent.remove(root);
}
// closest distance from point p to segment a-b
const _ab = new THREE.Vector3(), _ap = new THREE.Vector3(), _c = new THREE.Vector3();
export function segDist(a, b, p, out) {
  _ab.subVectors(b, a); _ap.subVectors(p, a);
  const l2 = _ab.lengthSq(); let t = l2 > 0 ? _ap.dot(_ab) / l2 : 0; t = Math.max(0, Math.min(1, t));
  _c.copy(a).addScaledVector(_ab, t); if (out) out.copy(_c);
  return _c.distanceTo(p);
}
export function shipHit(ship, x, z, margin = 2) {
  // is world point (x,z) inside ship footprint (ellipse-ish rectangle in local space)
  const ud = ship.userData, a = -ship.rotation.y;
  const dx = x - ship.position.x, dz = z - ship.position.z;
  const lx = dx * Math.cos(a) + dz * Math.sin(a), lz = -dx * Math.sin(a) + dz * Math.cos(a);
  const sc = ship.scale.x;
  return Math.abs(lx) < (ud.B * sc) / 2 + margin && Math.abs(lz) < (ud.L * sc) / 2 + margin;
}
