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

export const NAVY = '#00004B';
const glint = new THREE.MeshBasicMaterial({ color: '#ffffff' });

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
      this.eye(k, c);
      ball(this.head, 0.05, '#ff9d8c', k * 0.175, 0.17, -0.235, { s: [1, 0.7, 0.5] });
    }
    ball(this.head, 0.045, c.skin, 0, 0.2, -0.3);
    this.mouth = ball(this.head, 0.05, '#8c2f39', 0, 0.115, -0.265, { s: [1.1, 0.6, 0.5] });
    this.phase = 0; this.hip = 0.84;
    this.pose({ run: 0 });
  }

  eye(k, c) {
    const e = new THREE.Group(); e.position.set(k * 0.112, 0.275, -0.252); e.rotation.y = -k * 0.3; this.head.add(e);
    const o = { shadow: false };
    ball(e, 0.07, '#ffffff', 0, 0, 0, { s: [1, 1.08, 0.5], ...o });
    ball(e, 0.045, c.iris || '#5b3a22', -k * 0.006, -0.004, -0.02, { s: [1, 1.08, 0.5], ...o });
    ball(e, 0.026, '#14100e', -k * 0.006, -0.004, -0.034, { s: [1, 1.08, 0.5], ...o });
    ball(e, 0.0115, glint, 0.012, 0.017, -0.046, o);
    // Oberlid mit Wimpernrand und Braue
    const lid = cached('lid', () => new THREE.SphereGeometry(0.077, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.36));
    add(e, lid, c.lid || c.skin, 0, 0, 0, { s: [1, 1.08, 0.58], r: [-0.12, 0, 0], ...o });
    add(e, cached('lash', () => new THREE.TorusGeometry(0.066, 0.0065, 6, 18, Math.PI * 0.74)), '#2a1c16', 0, 0.006, -0.027, { r: [0, 0, Math.PI * 0.13], ...o });
    cap(e, 0.013, 0.085, c.brow || '#4a2c1c', 0, 0.115, -0.005, { r: [0, 0, Math.PI / 2 + k * 0.12], ...o });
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

/** Dunkelblauer Kasack mit weissem Rand, dazu weisse Hosen. */
function kasack(t) {
  cyl(t, 0.24, 0.28, 0.56, NAVY, 0, 0.28, 0, { s: [1, 1, 0.8] });
  ball(t, 0.245, NAVY, 0, 0.54, 0, { s: [1.1, 0.5, 0.82] });
  cyl(t, 0.28, 0.325, 0.24, NAVY, 0, -0.1, 0, { s: [1, 1, 0.84] });
  cyl(t, 0.328, 0.331, 0.035, '#ffffff', 0, -0.225, 0, { s: [1, 1, 0.84] });
  for (const k of [-1, 1]) box(t, 0.035, 0.2, 0.03, '#ffffff', k * 0.045, 0.53, -0.2, { r: [0.25, 0, -k * 0.45] });
  box(t, 0.12, 0.02, 0.03, '#ffffff', 0.12, 0.36, -0.215); box(t, 0.02, 0.09, 0.02, '#ff5a4e', 0.14, 0.4, -0.225);
}

export class Staff extends Human {
  constructor({ skin = '#f3bf9b', hair = '#7a3420', style = 'bun', iris } = {}) {
    super({ skin, leg: '#f4f7fa', shoe: '#ff6761', sleeve: NAVY, brow: hair, iris });
    const h = this.head; kasack(this.torso);
    ball(h, 0.325, hair, 0, 0.275, 0.055, { s: [1.02, 1, 0.95] });
    if (style === 'bun') { ball(h, 0.15, hair, 0, 0.34, 0.37); add(h, new THREE.TorusGeometry(0.1, 0.035, 8, 20), '#ff5a4e', 0, 0.33, 0.29); }
    if (style === 'tail') { ball(h, 0.12, hair, 0, 0.4, 0.36); cap(h, 0.085, 0.3, hair, 0, 0.16, 0.42, { r: [-0.25, 0, 0] }); }
  }
}

export class Nurse extends Staff {
  constructor() {
    super();
    const t = this.torso, h = this.head;
    cyl(h, 0.29, 0.22, 0.22, '#ffffff', 0, 0.62, 0.06, { s: [1, 1, 0.7], r: [0.16, 0, 0] });
    const hm = c => new THREE.MeshLambertMaterial({ transparent: true, map: canvasTexture(64, 64, g => { g.fillStyle = c; heart(g, 32, 32, 20); }) });
    const red = hm('#ff5a4e'), pic = (p, m, s, x, y, z, r) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(s, s), m); q.position.set(x, y, z); q.rotation.y = r; p.add(q); };
    pic(h, red, 0.19, 0, 0.63, -0.15, Math.PI); pic(h, red, 0.19, 0, 0.63, 0.275, 0);
    pic(t, hm('#ffffff'), 0.26, 0, 0.33, 0.235, 0);
    // Stethoskop
    add(t, new THREE.TorusGeometry(0.15, 0.022, 8, 24), '#8fd6c4', 0, 0.6, -0.02, { r: [1.3, 0, 0] });
    ball(t, 0.045, '#ffd23f', -0.08, 0.38, -0.25);
  }
}

export class Patient extends Human {
  constructor() {
    super({ skin: '#f7cfae', leg: '#f7cfae', shoe: '#ff7ab0', sleeve: '#ffd23f', iris: '#4f8fb8', brow: '#b4b8be', lid: '#eec09c' });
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
    // Haare, Verband
    for (const [x, y, z, r] of [[-0.22, 0.4, 0.1, 0.13], [0.22, 0.4, 0.1, 0.13], [0, 0.33, 0.24, 0.15], [-0.13, 0.3, 0.23, 0.12], [0.13, 0.3, 0.23, 0.12]]) ball(h, r, '#c9ccd1', x, y, z);
    for (let i = -1; i < 2; i++) cap(h, 0.025, 0.14, '#c9ccd1', i * 0.05, 0.6, 0, { r: [0.3, 0, -i * 0.5] });
    cyl(h, 0.312, 0.312, 0.09, '#ffffff', 0, 0.38, 0, { r: [0.08, 0, 0.12] });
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

const OP = '#0f5a50'; // dunkelgrüne OP-Kleidung
export class Doctor extends Human {
  constructor() {
    super({ skin: '#a96f4b', leg: OP, shoe: '#1c2433', sleeve: OP, brow: '#2b1d16' });
    const t = this.torso, h = this.head;
    cyl(t, 0.25, 0.3, 0.6, OP, 0, 0.28, 0, { s: [1, 1, 0.8] });
    ball(t, 0.25, OP, 0, 0.55, 0, { s: [1.1, 0.5, 0.82] });
    cyl(t, 0.3, 0.33, 0.24, OP, 0, -0.1, 0, { s: [1, 1, 0.82] });
    add(t, new THREE.TorusGeometry(0.15, 0.024, 8, 24), '#1c2433', 0, 0.6, -0.02, { r: [1.3, 0, 0] }); ball(t, 0.05, '#ffd23f', 0.07, 0.36, -0.25);
    cyl(h, 0.3, 0.325, 0.2, OP, 0, 0.47, 0.03);  ball(h, 0.3, OP, 0, 0.56, 0.03, { s: [1, 0.4, 1] });
    ball(h, 0.32, '#2b1d16', 0, 0.3, 0.06, { s: [1.02, 0.95, 0.95] });
    box(h, 0.24, 0.07, 0.05, '#2b1d16', 0, 0.155, -0.285, { round: 0.03 });
    for (const k of [-1, 1]) add(h, new THREE.TorusGeometry(0.085, 0.016, 8, 20), '#16323a', k * 0.11, 0.27, -0.3);
    add(h, new THREE.TorusGeometry(0.2, 0.02, 8, 24, Math.PI), '#aab7bd', 0, 0.45, -0.05); ball(h, 0.075, '#dfe7ea', 0, 0.56, -0.27);
    const el = this.arms[0].el;
    box(el, 0.3, 0.4, 0.03, '#c98d4b', 0, -0.36, -0.1, { r: [-0.6, 0, 0] }); box(el, 0.25, 0.32, 0.02, '#ffffff', 0, -0.36, -0.125, { r: [-0.6, 0, 0] });
  }
}

/** Neugierige Patientin mit Lockenwicklern. */
export class Peeker extends Human {
  constructor() {
    const gown = '#8a2f68';
    super({ skin: '#f3c5a5', leg: '#f3c5a5', shoe: '#5a2a7a', sleeve: gown, iris: '#3f7a5a', brow: '#8b3d1e' });
    const t = this.torso, h = this.head, hair = '#a8502a';
    cyl(t, 0.24, 0.31, 0.6, gown, 0, 0.27, 0, { s: [1, 1, 0.82] }); ball(t, 0.245, gown, 0, 0.55, 0, { s: [1.08, 0.45, 0.82] });
    cyl(t, 0.31, 0.42, 0.44, gown, 0, -0.22, 0, { s: [1, 1, 0.85] });
    for (const [x, y] of [[-0.12, 0.4], [0.1, 0.28], [-0.1, 0.12], [0.14, 0.02], [-0.16, -0.2], [0.06, -0.24]]) ball(t, 0.035, '#f7b6cf', x, y, -0.2 - (0.45 - y) * 0.17, { s: [1, 1, 0.5] });
    ball(h, 0.32, hair, 0, 0.3, 0.06, { s: [1.02, 0.98, 0.95] });
    for (const [x, y, z] of [[0, 0.58, -0.1], [0, 0.62, 0.08], [-0.17, 0.53, -0.06], [0.17, 0.53, -0.06], [-0.19, 0.54, 0.12], [0.19, 0.54, 0.12]]) cyl(h, 0.06, 0.06, 0.15, '#5a2a7a', x, y, z, { r: [0, 0, Math.PI / 2 - x * 2.4] });
  }
}

/** Hund mit Verband im Maul, läuft nach -Z. */
export class Dog {
  constructor() {
    const r = this.root = new THREE.Group(), b = this.body = new THREE.Group(), fur = '#935626', dark = '#4b2a14'; r.add(b);
    cap(b, 0.21, 0.52, fur, 0, 0.56, 0, { r: [Math.PI / 2, 0, 0] });
    ball(b, 0.2, '#ffffff', 0, 0.5, -0.3, { s: [0.92, 1, 0.9] }); ball(b, 0.2, dark, 0, 0.66, 0.08, { s: [1, 0.72, 1.4] });
    this.legs = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => {
      const g = new THREE.Group(); g.position.set(x * 0.13, 0.48, z * 0.28); b.add(g);
      cap(g, 0.062, 0.26, fur, 0, -0.18, 0); ball(g, 0.08, '#ffffff', 0, -0.4, -0.03, { s: [1, 0.7, 1.25] }); return g;
    });
    this.tail = new THREE.Group(); this.tail.position.set(0, 0.7, 0.44); b.add(this.tail);
    cap(this.tail, 0.045, 0.3, fur, 0, 0.17, 0.06, { r: [0.35, 0, 0] }); ball(this.tail, 0.06, '#ffffff', 0, 0.35, 0.13);
    const h = this.head = new THREE.Group(); h.position.set(0, 0.88, -0.48); b.add(h);
    ball(h, 0.23, fur, 0, 0, 0); ball(h, 0.13, '#ffffff', 0, -0.06, -0.2, { s: [1, 0.8, 1.2] }); ball(h, 0.1, '#ffffff', 0, 0.1, -0.15, { s: [0.55, 1.4, 0.8] });
    ball(h, 0.05, '#14100e', 0, -0.01, -0.35);
    this.ears = [-1, 1].map(k => {
      ball(h, 0.05, '#ffffff', k * 0.1, 0.06, -0.185, { s: [1, 1.1, 0.6] }); ball(h, 0.034, '#2a1c16', k * 0.1, 0.06, -0.21, { s: [1, 1.1, 0.6] }); ball(h, 0.01, glint, k * 0.1 + 0.01, 0.075, -0.232);
      const e = new THREE.Group(); e.position.set(k * 0.18, 0.13, 0.02); h.add(e); ball(e, 0.12, dark, k * 0.05, -0.13, 0, { s: [0.45, 1.35, 0.9] }); return { e, k };
    });
    cyl(b, 0.19, 0.19, 0.05, '#ff6761', 0, 0.74, -0.4, { r: [0.9, 0, 0] });
    cyl(h, 0.085, 0.085, 0.2, '#ffffff', 0, -0.15, -0.27, { r: [0, 0, Math.PI / 2] }); // Verbandrolle
    // Verband, der hinter ihm herflattert
    this.band = Array.from({ length: 22 }, () => { const m = box(r, 0.02, 0.17, 0.36, '#ffffff', 0, 0.4, 0, { round: 0.008 }); for (const y of [-0.075, 0.075]) box(m, 0.03, 0.03, 0.36, '#c2283c', 0, y, 0, { round: 0.008 }); return m; });
  }
  run(dt) {
    this.t = (this.t || 0) + dt * 13; const t = this.t, y = Math.max(0, Math.sin(t)) * 0.26;
    this.body.position.y = y; this.body.rotation.x = Math.cos(t) * 0.13;
    this.legs.forEach((l, i) => { l.rotation.x = Math.sin(t + (i < 2 ? 0 : 2.4)) * 0.95; });
    this.tail.rotation.z = Math.sin(t * 1.7) * 0.5; this.ears.forEach(({ e, k }) => { e.rotation.z = k * (0.25 + y * 2.6); });
    this.band.forEach((m, i) => {
      const f = Math.min(1, i / 7), z = -0.6 + i * 0.33;
      m.position.set(0.26 + Math.sin(t * 0.8 - i * 0.55) * 0.1 * f, 0.62 + y * (1 - f) - f * 0.34 + Math.sin(t - i * 0.7) * 0.09 * f, z);
      m.rotation.x = Math.cos(t - i * 0.7) * 0.2 * f + (1 - f) * 0.14; m.rotation.y = Math.cos(t * 0.8 - i * 0.55) * 0.18;
    });
  }
}
