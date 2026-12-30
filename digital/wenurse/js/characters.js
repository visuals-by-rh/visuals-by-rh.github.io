// Figuren aus einfachen, runden Formen. Alle schauen nach -Z.
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';

const mats = new Map();
export function mat(color, opt = {}) {
  const k = color + JSON.stringify(opt);
  if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color, ...opt }));
  return mats.get(k);
}
const geos = new Map();
const cached = (k, f) => geos.get(k) || geos.set(k, f()).get(k);
const geo = {
  box: (w, h, d, r) => cached(`b${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01))),
  ball: r => cached(`s${r}`, () => new THREE.SphereGeometry(r, 24, 18)),
  cap: (r, l) => cached(`c${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 6, 14)),
  cyl: (a, b, h) => cached(`y${a},${b},${h}`, () => new THREE.CylinderGeometry(a, b, h, 22)),
};
export function add(parent, g, color, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(g, color.isMaterial ? color : mat(color));
  m.position.set(x, y, z);
  if (o.r) m.rotation.set(...o.r);
  if (o.s) m.scale.set(...o.s);
  m.castShadow = o.shadow !== false; m.receiveShadow = true;
  parent.add(m); return m;
}
export const box = (p, w, h, d, c, x, y, z, o = {}) => add(p, geo.box(w, h, d, o.round ?? 0.04), c, x, y, z, o);
export const ball = (p, r, c, x, y, z, o) => add(p, geo.ball(r), c, x, y, z, o);
export const cyl = (p, a, b, h, c, x, y, z, o) => add(p, geo.cyl(a, b, h), c, x, y, z, o);
const cap = (p, r, l, c, x, y, z, o) => add(p, geo.cap(r, l), c, x, y, z, o);

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export function heart(g, x, y, s) {
  g.beginPath(); g.moveTo(x, y + s * 0.9);
  g.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.8, y - s * 1.1, x, y - s * 0.35);
  g.bezierCurveTo(x + s * 0.8, y - s * 1.1, x + s * 1.5, y - s * 0.1, x, y + s * 0.9); g.fill();
}
const pattern = (bg, fg, fn, rx, ry) => {
  const map = canvasTexture(128, 128, (g, w) => { g.fillStyle = bg; g.fillRect(0, 0, w, w); g.fillStyle = fg; fn(g); });
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(rx, ry);
  return new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide });
};

class Human {
  constructor(c) {
    this.c = c;
    this.root = new THREE.Group();
    this.hips = new THREE.Group(); this.root.add(this.hips);
    this.torso = new THREE.Group(); this.hips.add(this.torso);
    this.head = new THREE.Group(); this.head.position.y = 0.66; this.torso.add(this.head);
    this.legs = [-1, 1].map(k => {
      const hip = new THREE.Group(); hip.position.set(k * 0.13, 0, 0); this.hips.add(hip);
      cap(hip, 0.095, 0.24, c.leg, 0, -0.2, 0);
      const knee = new THREE.Group(); knee.position.y = -0.38; hip.add(knee);
      cap(knee, 0.08, 0.24, c.shin || c.leg, 0, -0.17, 0);
      box(knee, 0.19, 0.13, 0.33, c.shoe, 0, -0.37, -0.06, { round: 0.06 });
      return { hip, knee };
    });
    this.arms = [-1, 1].map(k => {
      const sh = new THREE.Group(); sh.position.set(k * 0.28, 0.5, 0); this.torso.add(sh);
      cap(sh, 0.085, 0.16, c.sleeve, 0, -0.12, 0);
      const el = new THREE.Group(); el.position.y = -0.27; sh.add(el);
      cap(el, 0.065, 0.16, c.fore || c.skin, 0, -0.1, 0); ball(el, 0.085, c.skin, 0, -0.25, 0);
      return { sh, el, k };
    });
    // Kopf
    ball(this.head, 0.3, c.skin, 0, 0.24, 0, { s: [1, 1.02, 0.96] });
    for (const k of [-1, 1]) {
      ball(this.head, 0.06, c.skin, k * 0.29, 0.22, 0);
      ball(this.head, 0.042, '#16323a', k * 0.105, 0.27, -0.27, { s: [1, 1.35, 0.6] });
      ball(this.head, 0.05, '#ff9d8c', k * 0.175, 0.17, -0.235, { s: [1, 0.7, 0.5] });
    }
    ball(this.head, 0.045, c.skin, 0, 0.2, -0.3);
    this.mouth = ball(this.head, 0.05, '#8c2f39', 0, 0.115, -0.265, { s: [1.1, 0.6, 0.5] });
    this.phase = 0; this.hip = 0.84;
    this.pose({ run: 0 });
  }

  /** run: 0..1, duck: 0..1, air: 0..1, lean: seitlich, hit: 0..1 */
  pose({ run = 1, duck = 0, air = 0, lean = 0, hit = 0, cheer = 0, y = 0 }) {
    const p = this.phase, g = run * (1 - air) * (1 - duck * 0.45), mix = (a, b, t) => a + (b - a) * t;
    this.hips.position.y = this.hip + y + Math.abs(Math.sin(p)) * 0.07 * g - duck * 0.4 - hit * 0.06;
    this.hips.rotation.set(0, Math.sin(p) * 0.12 * g, -lean * 0.3 + Math.sin(p * 2.3) * hit * 0.25);
    this.torso.rotation.x = -0.16 * run - duck * 0.75 + air * 0.1 + hit * 0.5;
    this.head.rotation.x = 0.1 * run + duck * 0.55 - hit * 0.3;
    this.legs.forEach(({ hip, knee }, i) => {
      const q = p + i * Math.PI, a = Math.sin(q), up = Math.max(0, Math.cos(q));
      hip.rotation.x = mix(mix(a * 0.95 * g, [1.35, 0.5][i], air), 1.25 + a * 0.35 * run, duck);
      knee.rotation.x = -mix(mix((up * 1.35 + 0.12) * g, [1.5, 1.7][i], air), 1.95 - a * 0.3 * run, duck);
    });
    this.arms.forEach(({ sh, el, k }, i) => {
      const a = Math.sin(p + (1 - i) * Math.PI);
      sh.rotation.x = mix(mix(a * 0.95 * g, 1.0, air), 0.5, duck) + cheer * 2.9 + hit * 1.4;
      sh.rotation.z = k * (0.12 + air * 0.75 + hit * 1.1 + cheer * 0.25);
      el.rotation.x = mix(1.35 * run + 0.15, 0.4, Math.max(air, cheer, hit));
    });
  }
}

export class Nurse extends Human {
  constructor() {
    super({ skin: '#f3bf9b', leg: '#0d8f94', shoe: '#ffffff', sleeve: '#12a5a8' });
    const t = this.torso, h = this.head, hair = '#7a3420';
    cyl(t, 0.24, 0.29, 0.56, '#12a5a8', 0, 0.28, 0, { s: [1, 1, 0.78] });
    ball(t, 0.245, '#12a5a8', 0, 0.54, 0, { s: [1.08, 0.5, 0.8] });
    cyl(t, 0.29, 0.36, 0.2, '#12a5a8', 0, -0.05, 0, { s: [1, 1, 0.82] });
    // weisse Schürze mit Schleife hinten
    box(t, 0.4, 0.5, 0.05, '#ffffff', 0, 0.12, -0.25);
    cyl(t, 0.292, 0.296, 0.09, '#ffffff', 0, 0.1, 0, { s: [1.02, 1, 0.84] });
    for (const k of [-1, 1]) {
      ball(t, 0.11, '#ffffff', k * 0.12, 0.12, 0.27, { s: [1.15, 0.75, 0.4], r: [0, 0, k * 0.35] });
      box(t, 0.07, 0.26, 0.03, '#ffffff', k * 0.06, -0.04, 0.29, { r: [0.12, 0, k * 0.2] });
    }
    ball(t, 0.06, '#ffffff', 0, 0.11, 0.3);
    // Haare, Dutt, Haube mit Herz
    ball(h, 0.325, hair, 0, 0.275, 0.055, { s: [1.02, 1, 0.95] });
    ball(h, 0.15, hair, 0, 0.34, 0.37);
    const ring = new THREE.TorusGeometry(0.1, 0.035, 8, 20);
    add(h, ring, '#ff5a4e', 0, 0.33, 0.29);
    cyl(h, 0.29, 0.22, 0.22, '#ffffff', 0, 0.62, 0.06, { s: [1, 1, 0.7], r: [0.16, 0, 0] });
    const hm = new THREE.MeshLambertMaterial({ transparent: true, map: canvasTexture(64, 64, g => { g.fillStyle = '#ff5a4e'; heart(g, 32, 32, 20); }) });
    for (const [z, r] of [[-0.15, Math.PI], [0.275, 0]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.19), hm); m.position.set(0, 0.63, z); m.rotation.y = r; h.add(m);
    }
    // Stethoskop
    add(t, new THREE.TorusGeometry(0.15, 0.022, 8, 24), '#16323a', 0, 0.6, -0.02, { r: [1.3, 0, 0] });
    ball(t, 0.045, '#ffd23f', 0.08, 0.38, -0.27);
  }
}

export class Patient extends Human {
  constructor() {
    super({ skin: '#f7cfae', leg: '#f7cfae', shoe: '#ff7ab0', sleeve: '#ffd23f' });
    const t = this.torso, h = this.head;
    const gown = pattern('#ffd23f', '#ffffff', g => { for (const [x, y] of [[32, 32], [96, 96]]) { g.beginPath(); g.arc(x, y, 13, 0, 7); g.fill(); } }, 5, 3);
    // Spitalhemd, hinten offen
    const shape = (a, b, hh, y, gap) => add(t, new THREE.CylinderGeometry(a, b, hh, 26, 1, true, gap, Math.PI * 2 - gap * 2), gown, 0, y, 0, { s: [1, 1, 0.85] });
    shape(0.25, 0.31, 0.6, 0.27, 0.3); this.skirt = shape(0.31, 0.44, 0.42, -0.22, 0.75);
    ball(t, 0.25, gown, 0, 0.55, 0, { s: [1.08, 0.42, 0.82] });
    cap(t, 0.21, 0.26, '#f7cfae', 0, 0.27, 0.0);
    // Unterhose mit Herzen
    const pants = pattern('#ffffff', '#ff5a4e', g => { heart(g, 34, 34, 17); heart(g, 98, 98, 17); }, 4, 2);
    ball(this.hips, 0.26, pants, 0, -0.03, 0.02, { s: [1.02, 0.78, 0.92] });
    for (const y of [0.2, 0.45]) box(t, 0.2, 0.035, 0.03, '#ffffff', 0, y, 0.24);
    // Haare, Verband, Pflaster
    for (const [x, y, z, r] of [[-0.22, 0.4, 0.1, 0.13], [0.22, 0.4, 0.1, 0.13], [0, 0.33, 0.24, 0.15], [-0.13, 0.3, 0.23, 0.12], [0.13, 0.3, 0.23, 0.12]]) ball(h, r, '#c9ccd1', x, y, z);
    for (let i = -1; i < 2; i++) cap(h, 0.025, 0.14, '#c9ccd1', i * 0.05, 0.6, 0, { r: [0.3, 0, -i * 0.5] });
    cyl(h, 0.312, 0.312, 0.09, '#ffffff', 0, 0.38, 0, { r: [0.08, 0, 0.12] });
    box(h, 0.14, 0.05, 0.02, '#e79a70', 0.14, 0.12, -0.27, { r: [0, -0.4, 0.5] });
    // Infusionsständer, den er mitzieht
    const iv = this.stand = new THREE.Group(); iv.position.set(0.62, 0, 0.15); this.root.add(iv);
    cyl(iv, 0.02, 0.02, 1.75, '#aab7bd', 0, 0.95, 0);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; box(iv, 0.3, 0.03, 0.04, '#aab7bd', Math.cos(a) * 0.14, 0.1, Math.sin(a) * 0.14, { r: [0, -a, 0] }); ball(iv, 0.045, '#16323a', Math.cos(a) * 0.28, 0.045, Math.sin(a) * 0.28); }
    box(iv, 0.3, 0.025, 0.025, '#aab7bd', 0, 1.8, 0);
    box(iv, 0.18, 0.28, 0.08, mat('#ff8fa0', { transparent: true, opacity: 0.85 }), 0.12, 1.62, 0, { round: 0.04 });
  }
  pose(o) {
    super.pose(o);
    if (!this.stand) return;
    this.skirt.rotation.x = 0.12 * (o.run ?? 1);
    const hold = this.arms[1]; hold.sh.rotation.set(0.5, 0, 0.55); hold.el.rotation.x = 0.5;
    this.stand.rotation.z = Math.sin(this.phase * 0.7) * 0.07 - (o.lean || 0) * 0.25;
    this.stand.rotation.x = -0.14; this.stand.position.y = (o.y || 0) + Math.abs(Math.sin(this.phase * 1.4)) * 0.04;
  }
}

export class Doctor extends Human {
  constructor() {
    super({ skin: '#a96f4b', leg: '#33507a', shoe: '#22303a', sleeve: '#ffffff', fore: '#ffffff' });
    const t = this.torso, h = this.head;
    cyl(t, 0.25, 0.3, 0.6, '#ffffff', 0, 0.28, 0, { s: [1, 1, 0.8] });
    ball(t, 0.25, '#ffffff', 0, 0.55, 0, { s: [1.1, 0.5, 0.82] });
    cyl(t, 0.3, 0.39, 0.5, '#ffffff', 0, -0.22, 0, { s: [1, 1, 0.82] });
    box(t, 0.14, 0.4, 0.04, '#7fc4e8', 0, 0.4, -0.215); box(t, 0.06, 0.32, 0.03, '#ff5a4e', 0, 0.38, -0.24);
    ball(h, 0.32, '#2b1d16', 0, 0.3, 0.06, { s: [1.02, 0.95, 0.95] });
    box(h, 0.24, 0.07, 0.05, '#2b1d16', 0, 0.155, -0.285, { round: 0.03 });
    for (const k of [-1, 1]) add(h, new THREE.TorusGeometry(0.085, 0.016, 8, 20), '#16323a', k * 0.11, 0.27, -0.3);
    add(h, new THREE.TorusGeometry(0.2, 0.02, 8, 24, Math.PI), '#aab7bd', 0, 0.45, -0.05); ball(h, 0.075, '#dfe7ea', 0, 0.56, -0.27);
    const el = this.arms[0].el;
    box(el, 0.3, 0.4, 0.03, '#c98d4b', 0, -0.36, -0.1, { r: [-0.6, 0, 0] }); box(el, 0.25, 0.32, 0.02, '#ffffff', 0, -0.36, -0.125, { r: [-0.6, 0, 0] });
  }
}

export class Orderly extends Human {
  constructor() {
    super({ skin: '#e8b08a', leg: '#6b5bb0', shoe: '#ffffff', sleeve: '#7f6fce' });
    cyl(this.torso, 0.25, 0.29, 0.62, '#7f6fce', 0, 0.27, 0, { s: [1, 1, 0.8] });
    ball(this.torso, 0.25, '#7f6fce', 0, 0.55, 0, { s: [1.1, 0.5, 0.82] });
    ball(this.head, 0.32, '#f0c04a', 0, 0.32, 0.05, { s: [1.02, 0.9, 0.95] });
  }
}
