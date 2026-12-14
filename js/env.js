// Sky (Preetham atmosphere), reflective ocean, procedural cloud layer, sun + image-based lighting
import * as THREE from 'three';
import { Water } from 'three/addons/Water.js';
import { Sky } from 'three/addons/Sky.js';

export const PRESETS = {
  title:   { elev: 6.5, azim: 205, turb: 6, rayleigh: 2.4, mie: 0.006, fog: 0x8f8a8c, fogD: 0.00016, water: 0x102e38, exposure: 0.60, sun: 0xffb27a, sunI: 2.4, hemi: 0.35, cloud: 0.5, cLit: [2.6, 1.7, 1.1], cDark: [0.55, 0.5, 0.58] },
  passage: { elev: 16, azim: 130, turb: 10, rayleigh: 1.0, mie: 0.005, fog: 0x9aa7ae, fogD: 0.00092, water: 0x123a42, exposure: 0.63, sun: 0xfff0dc, sunI: 2.6, hemi: 0.6, cloud: 0.62, cLit: [2.3, 2.3, 2.3], cDark: [0.85, 0.9, 0.98] },
  aa:      { elev: 30, azim: 150, turb: 3.5, rayleigh: 1.0, mie: 0.003, fog: 0x9fb4c6, fogD: 0.00016, water: 0x123c4e, exposure: 0.55, sun: 0xfff6ea, sunI: 3.0, hemi: 0.6, cloud: 0.5, cLit: [2.6, 2.6, 2.6], cDark: [0.9, 1.0, 1.12] },
  naval:   { elev: 11, azim: 215, turb: 5, rayleigh: 1.4, mie: 0.004, fog: 0x9ea8b0, fogD: 0.0002, water: 0x103748, exposure: 0.55, sun: 0xffe2c0, sunI: 2.8, hemi: 0.5, cloud: 0.45, cLit: [2.6, 2.3, 2.0], cDark: [0.8, 0.82, 0.9] },
  beach:   { elev: 26, azim: 200, turb: 5, rayleigh: 1.2, mie: 0.004, fog: 0xb4b6b2, fogD: 0.0006, water: 0x133b43, exposure: 0.63, sun: 0xfff0d8, sunI: 3.4, hemi: 0.8, cloud: 0.42, cLit: [2.6, 2.4, 2.1], cDark: [0.85, 0.85, 0.92] },
};

function makeClouds() {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    uniforms: {
      time: { value: 0 }, coverage: { value: 0.5 }, sunDir: { value: new THREE.Vector3(0, 1, 0) },
      lit: { value: new THREE.Color(2, 2, 2) }, dark: { value: new THREE.Color(0.8, 0.8, 0.9) }, camPos: { value: new THREE.Vector3() },
    },
    vertexShader: [
      'varying vec3 vW;',
      'void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    ].join('\n'),
    fragmentShader: [
      'precision highp float;',
      'uniform float time; uniform float coverage; uniform vec3 sunDir; uniform vec3 lit; uniform vec3 dark; uniform vec3 camPos;',
      'varying vec3 vW;',
      'float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }',
      'float noise(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); vec2 u=f*f*(3.0-2.0*f);',
      '  return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),u.x), mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),u.x), u.y); }',
      'float fbm(vec2 p){ float v=0.0; float a=0.5; for(int i=0;i<5;i++){ v+=a*noise(p); p=p*2.02+vec2(3.1,1.7); a*=0.5; } return v; }',
      'void main(){',
      '  vec2 p = vW.xz*0.00042 + vec2(time*0.006, time*0.002);',
      '  float n = fbm(p);',
      '  float d = smoothstep(1.0-coverage, 1.0-coverage+0.32, n);',
      '  float n2 = fbm(p + normalize(sunDir.xz+0.0001)*0.035);',
      '  float shade = clamp(0.6 + (n - n2)*3.0 - d*0.25, 0.0, 1.0);',
      '  vec3 col = mix(dark, lit, shade);',
      '  float dist = length(vW.xz - camPos.xz);',
      '  float fade = 1.0 - smoothstep(5000.0, 14000.0, dist);',
      '  gl_FragColor = vec4(col, d*fade);',
      '  #include <tonemapping_fragment>',
      '  #include <colorspace_fragment>',
      '}',
    ].join('\n'),
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(32000, 32000), mat);
  m.rotation.x = -Math.PI / 2; m.position.y = 1400; m.renderOrder = -1; m.frustumCulled = false;
  return m;
}

export class Env {
  constructor(G) {
    this.G = G;
    const scene = G.scene;
    this.sun = new THREE.Vector3();
    this.sky = new Sky(); this.sky.scale.setScalar(20000); scene.add(this.sky);
    this.skyScene = new THREE.Scene();
    this.envSky = new Sky(); this.envSky.scale.setScalar(900); this.skyScene.add(this.envSky);
    const wn = new THREE.TextureLoader().load('assets/tex/waternormals.jpg', (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; });
    wn.wrapS = wn.wrapT = THREE.RepeatWrapping;
    const res = G.quality.waterRes;
    this.water = new Water(new THREE.PlaneGeometry(40000, 40000), {
      textureWidth: res, textureHeight: res, waterNormals: wn, sunDirection: new THREE.Vector3(0, 1, 0),
      sunColor: 0xffffff, waterColor: 0x082a3a, distortionScale: 2.4, fog: false,
    });
    this.water.rotation.x = -Math.PI / 2;
    this.water.material.uniforms.size.value = 3.4;
    scene.add(this.water);
    this.hemi = new THREE.HemisphereLight(0xcfe0ff, 0x30404a, 0.5); scene.add(this.hemi);
    this.dir = new THREE.DirectionalLight(0xffffff, 3);
    this.dir.castShadow = G.quality.shadows;
    const sc = this.dir.shadow.camera;
    this.dir.shadow.mapSize.set(G.quality.shadowRes, G.quality.shadowRes);
    sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 700;
    this.dir.shadow.bias = -0.0006; this.dir.shadow.normalBias = 0.04;
    scene.add(this.dir, this.dir.target);
    this.clouds = makeClouds(); scene.add(this.clouds);
    this.pmrem = new THREE.PMREMGenerator(G.renderer);
    this.envRT = null;
    this.waterVisible = true;
  }
  apply(name) {
    const p = PRESETS[name], G = this.G;
    this.preset = p;
    const phi = THREE.MathUtils.degToRad(90 - p.elev), theta = THREE.MathUtils.degToRad(p.azim);
    this.sun.setFromSphericalCoords(1, phi, theta);
    for (const s of [this.sky, this.envSky]) {
      const u = s.material.uniforms;
      u.turbidity.value = p.turb; u.rayleigh.value = p.rayleigh; u.mieCoefficient.value = p.mie; u.mieDirectionalG.value = 0.82;
      u.sunPosition.value.copy(this.sun);
    }
    const wu = this.water.material.uniforms;
    wu.sunDirection.value.copy(this.sun).normalize();
    wu.waterColor.value.setHex(p.water);
    wu.sunColor.value.setHex(p.sun);
    this.dir.color.setHex(p.sun); this.dir.intensity = p.sunI;
    this.hemi.intensity = p.hemi;
    G.scene.fog = new THREE.FogExp2(p.fog, p.fogD);
    G.renderer.toneMappingExposure = p.exposure;
    if (this.envRT) this.envRT.dispose();
    this.envRT = this.pmrem.fromScene(this.skyScene, 0, 0.1, 2000);
    G.scene.environment = this.envRT.texture;
    G.scene.environmentIntensity = 0.9;
    const cu = this.clouds.material.uniforms;
    cu.coverage.value = p.cloud; cu.sunDir.value.copy(this.sun);
    cu.lit.value.setRGB(p.cLit[0], p.cLit[1], p.cLit[2]); cu.dark.value.setRGB(p.cDark[0], p.cDark[1], p.cDark[2]);
    this.water.visible = true;
  }
  setShadows(on) {
    this.dir.castShadow = on;
  }
  follow(target, radius = 70) {
    const sc = this.dir.shadow.camera;
    if (sc.right !== radius) { sc.left = -radius; sc.right = radius; sc.top = radius; sc.bottom = -radius; sc.updateProjectionMatrix(); }
    this.dir.target.position.copy(target);
    this.dir.position.copy(target).addScaledVector(this.sun, 350);
  }
  update(dt, camera) {
    this.water.material.uniforms.time.value += dt * 0.55;
    this.sky.position.copy(camera.position);
    this.clouds.position.x = camera.position.x; this.clouds.position.z = camera.position.z;
    const cu = this.clouds.material.uniforms; cu.time.value += dt; cu.camPos.value.copy(camera.position);
  }
}
