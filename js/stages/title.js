// Attract-mode scene behind the title screen: the invasion fleet at dusk
import * as THREE from 'three';
import { makeShip, makePlane } from '../models.js?v=3';
import { bob } from './common.js?v=3';

export class TitleScene {
  constructor(G) { this.G = G; }
  enter() {
    const G = this.G;
    G.env.apply('title');
    this.root = new THREE.Group(); G.scene.add(this.root);
    const layout = [['cruiser', 0, 0], ['destroyer', -120, -160], ['destroyer', 140, -120], ['transport', -60, -330], ['transport', 90, -300], ['destroyer', -230, 80], ['transport', 220, 40]];
    this.ships = layout.map(([t, x, z], i) => { const s = makeShip(t); s.position.set(x, 0, z); s.userData.phase = i * 1.7; this.root.add(s); return s; });
    this.planes = [];
    for (let i = 0; i < 3; i++) { const p = makePlane(); p.getObjectByName('bomb').visible = false; p.scale.setScalar(1); this.root.add(p); this.planes.push(p); }
    this.t = 0;
    G.env.follow(new THREE.Vector3(0, 0, 0), 160);
  }
  update(dt) {
    const G = this.G; this.t += dt; const t = this.t;
    const speed = 6;
    for (const s of this.ships) {
      s.position.z += speed * dt;
      bob(s, t, s.userData.phase);
      if (Math.random() < 0.5) {
        const L = s.userData.L;
        G.fx.wake(new THREE.Vector3(s.position.x + (Math.random() - 0.5) * 6, 0, s.position.z - L * 0.5), 2.2, 1.4);
        G.fx.wake(new THREE.Vector3(s.position.x + (Math.random() - 0.5) * s.userData.B, 0, s.position.z + L * 0.45), 1.6, 2.5);
      }
    }
    const cz = this.ships[0].position.z;
    this.planes.forEach((p, i) => {
      const a = t * 0.12 + i * 0.25;
      p.position.set(Math.sin(a) * 700 + i * 30, 160 + i * 12, cz + Math.cos(a) * 700);
      p.lookAt(p.position.x + Math.cos(a), p.position.y, p.position.z - Math.sin(a));
      p.rotateZ(-0.35);
      p.getObjectByName('prop').rotation.z += dt * 60;
    });
    const a = t * 0.035 + 0.88;
    G.camera.position.set(Math.sin(a) * 210, 14 + Math.sin(t * 0.13) * 4, cz + Math.cos(a) * 210 - 60);
    const offset = G.camera.aspect > 1.45 ? 54 : 0;
    G.camera.lookAt(-offset, 12, cz - 70);
    G.env.follow(new THREE.Vector3(0, 0, cz - 80), 200);
  }
  exit() { this.G.scene.remove(this.root); }
}
