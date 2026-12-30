// Spitalgang, Kurven und Hindernisse.
import * as THREE from 'three';
import { mat, box, ball, cyl, add, canvasTexture, heart, Doctor, Staff, Dog, Peeker } from './characters.js';
import { outsideMaterial } from './outside.js';
import { CHUNK, WIDTH, LANE, at } from './levels.js';

const H = 4.3, W = WIDTH, unit = new THREE.BoxGeometry(1, 1, 1), plane = new THREE.PlaneGeometry(1, 1);
const RED = '#FF6761', INK = '#22215c';
const DARK = { metal: '#38445c', wheel: '#171c2b', carts: ['#1f4a6e', '#6a2c5c', '#17604f'], bed: '#4a2f7d', blanket: '#a52f62' }; // Hindernisse heben sich ab
const FONT = '"Fredoka", "Arial Rounded MT Bold", sans-serif';

function slab(p, w, h, d, m, x, y, z, shadow = false) {
  return add(p, unit, m, x, y, z, { s: [w, h, d], shadow });
}
function pic(p, w, h, m, x, y, z, ry = 0, rx = 0) {
  const q = new THREE.Mesh(plane, m); q.position.set(x, y, z); q.rotation.set(rx, ry, 0, 'YXZ'); q.scale.set(w, h, 1); p.add(q); return q;
}
const flat = (map, o = {}) => new THREE.MeshBasicMaterial({ map, transparent: true, ...o });

const signs = new Map();
function sign(text, bg = '#2b7f86', fg = INK) {
  const k = text + bg;
  if (!signs.has(k)) signs.set(k, flat(canvasTexture(512, 128, (g, w, h) => {
    g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 26); g.fill();
    g.fillStyle = fg; g.font = `600 62px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4, w - 50);
  })));
  return signs.get(k);
}
function arrowPath(g, w, h) { // zeigt nach rechts
  g.beginPath();
  for (const [x, y] of [[0.1, 0.36], [0.52, 0.36], [0.52, 0.12], [0.92, 0.5], [0.52, 0.88], [0.52, 0.64], [0.1, 0.64]]) g.lineTo(x * w, y * h);
  g.closePath();
}
let shared;
function common() {
  if (shared) return shared;
  const arrow = canvasTexture(256, 256, (g, w, h) => { g.fillStyle = RED; arrowPath(g, w, h); g.fill(); });
  const board = dir => canvasTexture(512, 384, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(0, 0, w, h, 50); g.fill();
    g.fillStyle = RED; g.save(); if (dir < 0) { g.translate(w, 0); g.scale(-1, 1); }
    g.translate(66, 12); arrowPath(g, 380, 360); g.fill();
    g.restore();
  });
  const posters = [['#f7b3c2', 'Hände\nwaschen!'], ['#a5dccb', 'Bitte nicht\nrennen'], ['#c9b6f0', 'Pssst!\nRuhezone'], ['#fbd09b', 'Heute:\nHafersuppe']].map(([c, t]) => flat(canvasTexture(256, 340, (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = c; g.fillRect(12, 12, w - 24, h - 24);
    g.fillStyle = '#fff'; heart(g, w / 2, 105, 48); g.fillStyle = INK; g.font = `600 40px ${FONT}`; g.textAlign = 'center';
    t.split('\n').forEach((l, i) => g.fillText(l, w / 2, 225 + i * 50));
  })));
  return shared = { arrow: flat(arrow), board: { '-1': flat(board(-1)), 1: flat(board(1)) }, posters };
}

let shapes;
function itemShapes() {
  if (shapes) return shapes;
  const h = new THREE.Shape(), b = new THREE.Shape();
  b.moveTo(0.1, 0.5); h.moveTo(0, -0.34); h.bezierCurveTo(-0.55, 0.02, -0.4, 0.42, -0.17, 0.36); h.bezierCurveTo(-0.07, 0.34, 0, 0.26, 0, 0.18);
  h.bezierCurveTo(0, 0.26, 0.07, 0.34, 0.17, 0.36); h.bezierCurveTo(0.4, 0.42, 0.55, 0.02, 0, -0.34);
  for (const [x, y] of [[-0.28, -0.06], [-0.04, -0.06], [-0.12, -0.5], [0.28, 0.1], [0.04, 0.1], [0.2, 0.5]]) b.lineTo(x, y);
  const ex = (s, d) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 4, curveSegments: 14 }).translate(0, 0, -d / 2);
  const glow = c => new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.35 });
  return shapes = { heart: ex(h, 0.12), bolt: ex(b, 0.1), ring: new THREE.TorusGeometry(0.72, 0.035, 8, 36), red: glow('#ff4f66'), yellow: glow('#ffc21a') };
}

export class World {
  constructor(level, cfg) {
    this.level = level; this.cfg = cfg; this.path = level.path;
    this.root = new THREE.Group(); this.items = []; this.time = 0;
    const t = this.t = cfg.theme; common();
    const fl = canvasTexture(256, 256, (g, w) => {
      g.fillStyle = t.floor[0]; g.fillRect(0, 0, w, w); g.fillStyle = t.floor[1]; g.fillRect(0, 0, w / 2, w / 2); g.fillRect(w / 2, w / 2, w / 2, w / 2);
    });
    fl.wrapS = fl.wrapT = THREE.RepeatWrapping; fl.repeat.set(3, 3);
    this.floorMat = new THREE.MeshLambertMaterial({ map: fl });
    this.own = [fl, this.floorMat];
    this.lamp = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.line = mat(t.rail, { transparent: true, opacity: 0.45 });
    this.shine = new THREE.MeshBasicMaterial({ color: t.night ? '#dcd6ff' : '#fff6cf', transparent: true, opacity: t.night ? 0.22 : 0.5, depthWrite: false });
    this.ceil = mat(t.trim);
    level.chunks.forEach((c, i) => {
      const g = new THREE.Group(), p = at(this.path, c.s + 1e-4);
      g.position.set(p.x, 0, p.z); g.rotation.y = -p.h;
      c.turn ? this.corner(g, c.turn) : this.chunk(g, c, i);
      this.put(g, c.s, c.s + CHUNK);
    });
    for (const ev of level.events) if (ev.type !== 'turn') this.obstacle(ev);
    for (const it of level.items) this.item(it);
    this.particles();
  }
  put(g, a, b) { this.root.add(g); g.visible = false; this.items.push({ g, a, b }); }

  floor(g, w, d, x, z) {
    const m = add(g, plane, this.floorMat, x, 0, z, { r: [-Math.PI / 2, 0, 0], s: [w, d, 1], shadow: false }); return m;
  }
  /** Wandstück entlang Z auf Höhe x; k = Seite. */
  wall(g, k, z0, z1, x = k * W / 2) {
    const d = z0 - z1, z = (z0 + z1) / 2, t = this.t;
    slab(g, 0.2, H - 1.25, d, mat(t.wall), x + k * 0.1, 1.25 + (H - 1.25) / 2, z);
    slab(g, 0.2, 1.25, d, mat(t.band), x + k * 0.1, 0.625, z);
    slab(g, 0.09, 0.13, d, mat(t.rail), x - k * 0.07, 1.12, z);
    slab(g, 0.05, 0.2, d, mat(t.trim), x - k * 0.02, 0.1, z);
  }
  /** Querwand mit Blick nach +Z. */
  endWall(g, w, x, z) {
    const t = this.t;
    slab(g, w, H - 1.25, 0.2, mat(t.wall), x, 1.25 + (H - 1.25) / 2, z - 0.1);
    slab(g, w, 1.25, 0.2, mat(t.band), x, 0.625, z - 0.1);
    slab(g, w, 0.13, 0.09, mat(t.rail), x, 1.12, z + 0.05);
  }
  roof(g, w, d, x, z) {
    slab(g, w, 0.1, d, this.ceil, x, H + 0.05, z);
    slab(g, Math.min(w, d) * 0.32, 0.06, 1.7, this.lamp, x, H - 0.02, z);
  }
  door(g, k, z, open) {
    const x = k * (W / 2 - 0.03), t = this.t, num = 100 + (Math.random() * 60 | 0), c = t.doors[num % t.doors.length];
    slab(g, 0.12, 2.75, 1.75, mat(t.trim), x, 1.37, z);
    slab(g, 0.16, 2.6, 1.5, mat(open ? '#7f78a8' : c), x, 1.3, z);
    if (open) { const d = slab(g, 1.35, 2.55, 0.09, mat(c), x - k * 0.72, 1.28, z - 0.8); d.castShadow = true; }
    else {
      slab(g, 0.2, 0.75, 0.5, mat('#bfe6f2'), x, 1.85, z + 0.25);
      ball(g, 0.06, '#ffffff', x - k * 0.13, 1.15, z - 0.5);
    }
    pic(g, 0.75, 0.19, sign('Zimmer ' + num, '#ffffff', INK), k * (W / 2 - 0.12), 2.95, z, -k * Math.PI / 2);
  }
  /** Fenster in der Wand; big = Fensterfront über fast das ganze Stück mit Sonnenlicht am Boden. */
  window(g, k, w, h, y, big = false) {
    const x = k * W / 2, t = mat(this.t.trim), m = -CHUNK / 2;
    slab(g, 0.1, h + 0.26, w + 0.26, t, x - k * 0.02, y, m);
    pic(g, w, h, outsideMaterial(!!this.t.night, this.t.fog), x - k * 0.08, y, m, -k * Math.PI / 2);
    for (let i = 1; i < (big ? 3 : 2); i++) slab(g, 0.08, h, 0.09, t, x - k * 0.1, y, m - w / 2 + w * i / (big ? 3 : 2));
    slab(g, big ? 0.42 : 0.24, 0.09, w + 0.4, t, x - k * (big ? 0.2 : 0.12), y - h / 2 - 0.12, m);
    if (!big) return;
    slab(g, 0.08, 0.07, w, t, x - k * 0.1, y + h * 0.24, m);
    for (let i = 0; i < 3; i++) { const f = pic(g, 2.6, w / 3 - 0.35, this.shine, x - k * 2.5, 0.012, m - w / 3 + w * i / 3, 0, -Math.PI / 2); f.renderOrder = 1; }
    for (const [z, c] of [[-1.9, '#f7b3c2'], [1.9, '#fbd09b']]) { cyl(g, 0.12, 0.09, 0.2, '#ffffff', x - k * 0.26, y - h / 2 + 0.03, m + z); for (let i = 0; i < 4; i++) ball(g, 0.09, i ? c : '#8fcf9f', x - k * 0.26 + Math.cos(i * 2.1) * 0.07, y - h / 2 + 0.2 + i * 0.05, m + z + Math.sin(i * 2.1) * 0.08); }
  }
  decorate(g, k) {
    const r = Math.random(), x = k * (W / 2);
    if (r < 0.42) this.door(g, k, -4);
    else if (r < 0.62) this.window(g, k, 3, 1.55, 2.45);
    else if (r < 0.8) { // Wartebank
      for (let i = 0; i < 3; i++) { box(g, 0.5, 0.09, 0.6, '#f6b9a6', x - k * 0.34, 0.5, -3.3 - i * 0.68); box(g, 0.08, 0.55, 0.6, '#f6b9a6', x - k * 0.13, 0.85, -3.3 - i * 0.68); }
      slab(g, 0.08, 0.5, 2, mat('#b9b3cf'), x - k * 0.34, 0.25, -4);
      pic(g, 1, 1.33, common().posters[Math.random() * 4 | 0], x - k * 0.02, 2.35, -4, -k * Math.PI / 2);
    } else { // Pflanze + Plakat
      cyl(g, 0.26, 0.2, 0.45, '#ffffff', x - k * 0.4, 0.23, -5.5);
      for (let i = 0; i < 6; i++) ball(g, 0.2, i % 2 ? '#8fcf9f' : '#74bd8b', x - k * 0.4 + Math.cos(i) * 0.15, 0.7 + i * 0.13, -5.5 + Math.sin(i * 2) * 0.15, { s: [1, 1.3, 1] });
      pic(g, 1, 1.33, common().posters[Math.random() * 4 | 0], x - k * 0.02, 2.35, -3.2, -k * Math.PI / 2);
    }
  }
  lanes(g) { for (const k of [-1, 1]) for (let i = 0; i < 2; i++) slab(g, 0.07, 0.012, 1.9, this.line, k * LANE / 2, 0.006, -2 - i * 4); }

  chunk(g, c, i) {
    const M = -CHUNK / 2, ev = c.ev;
    this.floor(g, W, CHUNK, 0, M); this.roof(g, W, CHUNK, 0, M); this.lanes(g);
    for (const k of [-1, 1]) {
      if (ev?.type === 'bed' || ev?.type === 'dog') { // Weggabelung
        this.wall(g, k, 0, -1.9); this.wall(g, k, -6.1, -CHUNK);
        slab(g, 0.2, H - 3.2, 4.2, mat(this.t.wall), k * (W / 2 + 0.1), 3.2 + (H - 3.2) / 2, M);
        const x = k * (W / 2 + 5);
        this.floor(g, 10, 4.2, x, M); slab(g, 10, 0.1, 4.2, this.ceil, x, 3.25, M);
        for (const z of [-1.8, -6.2]) { slab(g, 10, 3.2, 0.2, mat(this.t.wall), x, 1.6, z); slab(g, 10, 1.25, 0.24, mat(this.t.band), x, 0.62, z); }
        slab(g, 0.2, 3.2, 4.2, mat(this.t.band), k * (W / 2 + 10), 1.6, M);
      } else {
        this.wall(g, k, 0, -CHUNK);
        if (ev?.type === 'doctor' && ev.side === k) this.door(g, k, M, true);
        else if (ev?.type === 'peek' && ev.lanes.includes(k)) this.door(g, k, M, true);
        else if (!c.exit && i % 5 === 2 && k === (i % 2 ? 1 : -1)) this.window(g, k, 6.9, 2.7, 2.35, true);
        else if (!c.exit) this.decorate(g, k);
      }
    }
    if (c.arrow) pic(g, 2, 2, common().arrow, c.arrow * LANE, 0.03, -4, c.arrow > 0 ? 0 : Math.PI, -Math.PI / 2);
    if (i % 7 === 3 && !ev) {
      const names = ['Radiologie', 'Notaufnahme', 'Station B', 'Cafeteria', 'Labor', 'Geburtshilfe'];
      box(g, 3, 0.75, 0.12, this.t.rail, 0, 3.65, -1); pic(g, 2.9, 0.72, sign(names[(i / 7 | 0) % 6], this.t.rail, INK), 0, 3.65, -0.93);
      for (const k of [-1, 1]) cyl(g, 0.02, 0.02, 0.35, '#7d8d94', k * 1.2, 4.15, -1);
    }
    if (c.exit) this.exit(g);
  }
  corner(g, dir) {
    const m = -W / 2;
    this.floor(g, W, W, 0, m); this.roof(g, W, W, 0, m);
    this.endWall(g, W + 0.4, 0, -W); this.wall(g, -dir, 0, -W);
    box(g, 2.9, 2.2, 0.1, '#ffffff', 0, 2.6, -W + 0.06); pic(g, 2.8, 2.1, common().board[dir], 0, 2.6, -W + 0.13);
  }
  exit(g) {
    this.endWall(g, W, 0, -CHUNK);
    slab(g, 4.4, 3.3, 0.24, mat('#ffffff'), 0, 1.65, -CHUNK);
    slab(g, 4, 3.05, 0.3, new THREE.MeshBasicMaterial({ color: '#fffbe0' }), 0, 1.52, -CHUNK);
    this.exitDoors = [-1, 1].map(k => {
      const h = new THREE.Group(); h.position.set(k * 2, 0, -CHUNK + 0.2); g.add(h);
      const d = slab(h, 1.98, 3, 0.1, mat('#59c3a0'), -k * 0.99, 1.5, 0, true);
      slab(h, 0.9, 1.1, 0.13, mat('#eafff2'), -k * 0.99, 2, 0); box(h, 0.08, 0.7, 0.2, '#ffffff', -k * 1.75, 1.2, 0.05);
      return h;
    });
    box(g, 3, 0.75, 0.15, '#1fa35c', 0, 3.75, -CHUNK + 0.12); pic(g, 2.9, 0.72, sign('AUSGANG', '#1fa35c', '#ffffff'), 0, 3.75, -CHUNK + 0.21);
  }

  // ---------- Hindernisse ----------
  obstacle(ev) {
    const g = ev.g = new THREE.Group(), p = at(this.path, ev.s);
    g.position.set(p.x, 0, p.z); g.rotation.y = -p.h;
    this['make_' + ev.type](g, ev);
    this.put(g, ev.s, ev.s + 10);
  }
  make_cart(g, ev) {
    ev.carts = ev.lanes.map(l => {
      const c = new THREE.Group(); c.position.x = l * LANE; c.rotation.y = (Math.random() - 0.5) * 0.16; g.add(c);
      const col = DARK.carts[Math.random() * 3 | 0];
      for (const x of [-0.6, 0.6]) for (const z of [-0.26, 0.26]) ball(c, 0.09, DARK.wheel, x, 0.09, z);
      box(c, 1.56, 0.56, 0.76, col, 0, 0.46, 0, { round: 0.09 });
      box(c, 1.64, 0.07, 0.84, DARK.metal, 0, 0.78, 0, { round: 0.03 });
      for (const y of [0.36, 0.58]) box(c, 0.6, 0.05, 0.04, '#ffffff', 0, y, 0.39, { round: 0.02 });
      return c;
    });
  }
  make_iv(g, ev) {
    // Stange nur über den versperrten Spuren
    const all = ev.lanes.length === 3, x0 = all ? -W / 2 : Math.min(...ev.lanes) < 0 ? -W / 2 : -LANE / 2, x1 = all ? W / 2 : x0 < -3 ? LANE / 2 : W / 2, len = x1 - x0;
    cyl(g, 0.045, 0.045, len, DARK.metal, (x0 + x1) / 2, 3.6, 0, { r: [0, 0, Math.PI / 2] });
    for (const t of [0.12, 0.5, 0.88]) cyl(g, 0.03, 0.03, 0.7, DARK.metal, x0 + len * t, 3.95, 0);
    const cols = ['#12876a', '#0d7480', '#155f9e', '#123f86', '#0c2660'], n = all ? 8 : 5;
    ev.bags = Array.from({ length: n }, (_, i) => {
      const b = new THREE.Group(), drop = 1.42 + (i % 3) * 0.1; b.position.set(x0 + len * (i + 0.5) / n, 3.6, (i % 2) * 0.16 - 0.08); g.add(b);
      cyl(b, 0.012, 0.012, drop, DARK.metal, 0, -drop / 2, 0);
      box(b, 0.52, 0.72, 0.17, mat('#9fc3dc', { transparent: true, opacity: 0.45 }), 0, -drop - 0.34, 0, { round: 0.08 });
      box(b, 0.45, 0.48, 0.14, cols[(i * 2 + 1) % 5], 0, -drop - 0.43, 0, { round: 0.07 });
      cyl(b, 0.025, 0.04, 0.14, DARK.metal, 0, -drop - 0.76, 0);
      return b;
    });
  }
  make_talk(g, ev) {
    const m = (ev.lanes[0] + ev.lanes[1]) / 2 * LANE, looks = [{ skin: '#8d5a3c', hair: '#2b1d16', style: 'bun' }, { skin: '#f6cdb0', hair: '#e0a94a', style: 'tail', iris: '#4f8fb8' }, { skin: '#e0a57e', hair: '#5a3a28', style: 'short' }];
    const skip = Math.random() * 3 | 0;
    ev.staff = looks.filter((_, i) => i !== skip).map((l, i) => {
      const n = new Staff(l), k = i ? 1 : -1; n.root.position.x = m + k * 0.72; g.add(n.root); n.k = k;
      n.root.rotation.y = k > 0 ? Math.PI / 2 + 0.45 : -Math.PI / 2 - 0.45; return n;
    });
    box(ev.staff[0].arms[1].el, 0.26, 0.34, 0.03, '#8fd6c4', 0, -0.32, -0.08, { r: [-0.5, 0, 0] });
    const text = ['Bla bla bla …', 'Kafi?', 'Und dann sagt er …', 'Wer hat Spätdienst?'][Math.random() * 4 | 0];
    ev.talk = pic(g, 1.9, 0.48, sign(text, '#ffffff', INK), m, 2.35, 0);
  }
  make_dog(g, ev) { ev.dog = new Dog(); ev.dog.root.rotation.y = Math.PI / 2; ev.dog.root.position.x = 11; g.add(ev.dog.root); }

  item(it) {
    const g = it.g = new THREE.Group(), p = at(this.path, it.s, it.lane * LANE), bolt = it.type === 'bolt', S = itemShapes();
    g.position.set(p.x, 1.05, p.z); g.rotation.y = -p.h; it.h = -p.h;
    const m = new THREE.Mesh(bolt ? S.bolt : S.heart, bolt ? S.yellow : S.red); m.castShadow = true; g.add(m);
    if (bolt) add(g, S.ring, S.yellow, 0, 0, 0, { shadow: false });
    this.put(g, it.s, it.s + 12);
  }
  take(it) { it.taken = true; it.g.removeFromParent(); }

  make_peek(g, ev) {
    ev.guests = ev.lanes.map(k => {
      const w = new THREE.Group(), p = new Peeker(); p.root.rotation.y = Math.PI; w.add(p.root); w.position.x = k * 4.7; w.visible = false; g.add(w);
      const text = ['Psst, was läuft?', 'Wohin so schnell?', 'Gibt’s Dessert?'][Math.random() * 3 | 0], talk = pic(g, 1.8, 0.45, sign(text, '#ffffff', INK), k * 2.5, 2.4, 0.1); talk.visible = false;
      return { w, p, k, talk };
    });
  }

  make_bed(g, ev) {
    const b = ev.bed = new THREE.Group(); b.rotation.y = ev.dir > 0 ? 0 : Math.PI; g.add(b);
    for (const x of [-1.1, 1.1]) for (const z of [-0.45, 0.45]) { cyl(b, 0.035, 0.035, 0.35, DARK.metal, x, 0.3, z); ball(b, 0.1, DARK.wheel, x, 0.1, z); }
    box(b, 2.6, 0.12, 1.15, DARK.metal, 0, 0.44, 0); box(b, 2.5, 0.2, 1.05, '#ffffff', 0, 0.58, 0, { round: 0.09 });
    box(b, 0.09, 0.6, 1.15, DARK.bed, 1.32, 0.68, 0); box(b, 0.09, 0.5, 1.15, DARK.bed, -1.32, 0.62, 0);
    box(b, 0.5, 0.15, 0.8, '#c9b8ec', 0.95, 0.73, 0, { round: 0.07 });
    ball(b, 0.22, '#f3bf9b', 0.9, 0.86, 0); ball(b, 0.225, '#5a3a28', 0.96, 0.9, 0, { s: [0.9, 0.9, 1] });
    box(b, 1.75, 0.3, 1.08, DARK.blanket, -0.35, 0.74, 0, { round: 0.13 }); box(b, 0.25, 0.32, 1.1, '#ffffff', 0.45, 0.75, 0, { round: 0.12 });
    for (const z of [-0.14, 0.14]) box(b, 0.12, 0.2, 0.12, DARK.blanket, -1.1, 0.93, z, { round: 0.05 });
    const o = ev.pusher = new Staff({ skin: '#e8b08a', hair: '#d9a63a', style: 'short', iris: '#3f7a5a' }); o.root.rotation.y = -Math.PI / 2; o.root.position.x = -2.0; b.add(o.root);
    b.position.x = -ev.dir * 9;
  }
  make_doctor(g, ev) {
    ev.docs = Array.from({ length: ev.count }, () => {
      const d = new Doctor(); d.root.rotation.y = Math.PI; d.root.position.x = ev.side * 4.6; d.root.visible = false; g.add(d.root); return d;
    });
  }

  /** Bewegt Hindernisse abhängig von der Distanz d zur Nurse; so bleibt das Timing immer fair. */
  updateEvent(ev, d, dt, lane) {
    if (ev.type === 'bed') {
      ev.x = ev.dir * (0.9 - Math.min(26, Math.max(-14, d)) * 0.38); ev.bed.position.x = ev.x;
      const o = ev.pusher; o.phase += dt * 8; o.pose({ run: 0.7 }); for (const a of o.arms) { a.sh.rotation.set(1.25, 0, 0); a.el.rotation.x = 0.25; }
    } else if (ev.type === 'dog') { // von rechts nach links, der Verband spannt sich quer über den Gang
      ev.dog.root.position.x = -1.5 + Math.min(27, Math.max(-22, d)) * 0.42; ev.dog.run(dt);
    } else if (ev.type === 'peek') {
      const e = Math.min(1, Math.max(0, (27 - d) / 6)), t = e * e * (3 - 2 * e);
      for (const { w, p, k, talk } of ev.guests) {
        w.visible = e > 0; talk.visible = e >= 1 && d > -1 && !ev.hit;
        w.position.x = k * (4.7 - 1.65 * t); w.rotation.z = k * (0.36 * t + Math.sin(this.time * 2.2) * 0.03); // lehnt sich in den Gang
        p.pose({ run: 0, hit: ev.hit ? 0.8 : 0 }); if (ev.hit) continue;
        p.head.rotation.y = Math.sin(this.time * 1.6) * 0.45; p.head.rotation.z = k * -0.2;
        const out = p.arms[k > 0 ? 1 : 0], hold = p.arms[k > 0 ? 0 : 1]; // eine Hand winkt, eine hält den Türrahmen
        out.sh.rotation.set(2.3 + Math.sin(this.time * 9) * 0.25, 0, out.k * 0.5); hold.sh.rotation.set(0.4, 0, hold.k * 1.1);
      }
    } else if (ev.type === 'talk') {
      ev.staff.forEach((n, i) => {
        n.pose({ run: 0, hit: ev.hit ? 0.8 : 0 }); if (ev.hit) return;
        const say = Math.sin(this.time * 1.1 + i * Math.PI) > 0, w = Math.sin(this.time * 7 + i);
        n.head.rotation.x = say ? w * 0.09 : 0.05; n.mouth.scale.y = say ? 0.7 + w * 0.5 : 0.35;
        n.arms[0].sh.rotation.x = say ? 0.75 + w * 0.25 : 0.2; n.arms[0].el.rotation.x = 1.1;
        n.arms[1].sh.rotation.x = 0.35; n.arms[1].el.rotation.x = i ? 0.3 : 1.2;
      });
      ev.talk.visible = !ev.hit && d > -1; ev.talk.position.y = 2.4 + Math.sin(this.time * 3) * 0.05;
    } else if (ev.type === 'iv') {
      ev.bags.forEach((b, i) => { b.rotation.x = Math.sin(this.time * 2 + i) * 0.06 + (ev.swing || 0) * Math.sin(this.time * 9 + i); b.rotation.z = Math.sin(this.time * 1.6 + i * 2) * 0.05; });
      if (ev.swing) ev.swing *= Math.exp(-dt * 1.2);
    } else if (ev.type === 'doctor') {
      if (!ev.lanes && d < 25) { // kommt genau dort heraus, wo die Nurse gerade rennt
        const second = [-1, 0, 1].filter(l => l !== lane)[Math.random() * 2 | 0];
        ev.lanes = [lane, second].slice(0, ev.count);
        ev.docs.forEach(doc => { doc.root.visible = true; });
      }
      ev.lanes?.forEach((l, i) => {
        const doc = ev.docs[i], p = Math.min(1, Math.max(0, (25 - d) / 8)), e = p * p * (3 - 2 * p);
        doc.phase += dt * 11 * (p < 1 ? 1 : 0);
        doc.root.position.x = ev.side * 4.6 + (l * LANE - ev.side * 4.6) * e;
        doc.root.rotation.y = p < 1 ? (ev.side > 0 ? Math.PI / 2 : -Math.PI / 2) + (Math.PI * (ev.side > 0 ? 0.5 : -0.5)) * Math.max(0, p * 3 - 2) : Math.PI;
        doc.pose({ run: p < 1 ? 1 : 0, hit: ev.hit ? 0.8 : 0 });
        if (p >= 1 && !ev.hit) { doc.arms[1].sh.rotation.set(2.5 + Math.sin(this.time * 14) * 0.25, 0, 0.5); doc.arms[1].el.rotation.x = 0.2; doc.arms[0].sh.rotation.x = 0.6; doc.arms[0].el.rotation.x = 0.9; }
      });
    } else if (ev.type === 'cart' && ev.hit) {
      ev.push = (ev.push || 0) + dt;
      const c = ev.carts[ev.hitIndex], e = Math.min(1, ev.push * 2);
      c.position.z = -2.4 * e * (2 - e); c.rotation.y += dt * 5 * (1 - e);
    }
  }

  // ---------- Partikel ----------
  particles() {
    this.bits = []; const g = new THREE.BoxGeometry(0.13, 0.13, 0.03);
    const cols = ['#ff5a4e', '#ffd23f', '#12a5a8', '#ffffff', '#ff7ab0', '#6b5bb0'];
    for (let i = 0; i < 90; i++) {
      const m = new THREE.Mesh(g, mat(cols[i % cols.length])); m.visible = false; this.root.add(m);
      this.bits.push({ m, v: new THREE.Vector3(), life: 0 });
    }
    this.bit = 0;
  }
  burst(pos, n, power = 4) {
    for (let i = 0; i < n; i++) {
      const b = this.bits[this.bit++ % this.bits.length]; b.life = 1.2 + Math.random(); b.m.visible = true; b.m.position.copy(pos);
      b.v.set(Math.random() - 0.5, 0.5 + Math.random() * 0.7, Math.random() - 0.5).multiplyScalar(power * (0.6 + Math.random() * 0.8));
    }
  }
  update(dt, s) {
    this.time += dt; outsideMaterial(!!this.t.night, this.t.fog).uniforms.time.value = this.time;
    for (const it of this.level.items) if (!it.taken && it.g.visible) { it.g.rotation.y = it.h + Math.sin(this.time * 2.4 + it.s) * 0.7; it.g.position.y = 1.05 + Math.sin(this.time * 3 + it.s) * 0.1; }
    for (const it of this.items) it.g.visible = it.b > s - 14 && it.a < s + 78;
    for (const b of this.bits) if (b.life > 0) {
      b.life -= dt; b.v.y -= 9 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += dt * 9; b.m.rotation.y += dt * 7;
      if (b.m.position.y < 0.05) { b.m.position.y = 0.05; b.v.set(0, 0, 0); }
      if (b.life <= 0) b.m.visible = false;
    }
  }
  dispose() { this.root.removeFromParent(); this.own.forEach(o => o.dispose()); }
}
