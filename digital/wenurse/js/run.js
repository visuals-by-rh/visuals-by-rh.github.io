// Ein Lauf durch ein Level: Spiellogik ohne Anzeige-Elemente.
import * as THREE from 'three';
import { Nurse, Patient } from './characters.js';
import { World } from './world.js';
import { buildLevel, at, LANE, WIDTH, TURN_LEN } from './levels.js';

const JUMP_T = 0.92, JUMP_H = 1.75, CLEAR = 0.72, MIN_GAP = 4.4, LOST_GAP = 42;
const BOOST_T = 5, BOOST_V = 1.25, BOOST_GAIN = 0.9; // Blitz: Sekunden, Tempo, m/s Aufholen
const POINTS = { heart: 100, clear: 50, caught: 500 };
const near = (a, b, r) => Math.abs(a - b) < r;

export class Run {
  constructor(scene, cfg, on = {}) {
    this.cfg = cfg; this.on = on;
    this.level = buildLevel(cfg);
    this.world = new World(this.level, cfg); scene.add(this.world.root);
    this.nurse = new Nurse(); this.patient = new Patient();
    scene.add(this.nurse.root, this.patient.root);
    this.s = 2; this.v = cfg.speed; this.lane = 0; this.lat = 0;
    this.jumpT = -1; this.duckHeld = false; this.duckT = 0; this.duck = 0; this.y = 0;
    this.gap = cfg.gap; this.stun = 0; this.mistakes = 0; this.cleared = 0; this.streak = 0; this.time = 0;
    this.points = 0; this.hearts = 0; this.boost = 0; this.k = 0;
    this.pl = { lat: 0, lane: 0, jump: -1, duck: 0, y: 0, wander: 3 };
    this.i = 0; this.state = 'run'; this.shake = 0; this.cam = null;
    // Bei fehlerfreiem Lauf ist die Nurse nach ca. 80 % der Strecke ganz nah dran.
    this.rate = (cfg.gap - MIN_GAP) / (this.level.length / cfg.speed * 0.8);
    this.step(0);
  }
  dispose() { this.world.dispose(); this.nurse.root.removeFromParent(); this.patient.root.removeFromParent(); }

  setLane(l) { this.lane = Math.max(-1, Math.min(1, l)); }
  jump() {
    if (this.state !== 'run' || this.jumpT >= 0) return;
    this.jumpT = 0; this.duckT = 0; this.on.jump?.();
  }
  setDuck(on) {
    if (on && !this.duckHeld && this.state === 'run') { this.duckT = 0.55; if (this.jumpT < 0) this.on.duck?.(); }
    this.duckHeld = on;
  }
  get progress() { return Math.min(1, this.s / this.level.length); }
  get secondsLeft() { return Math.max(0, (this.level.length - 4 - this.s) / this.cfg.speed); }
  get next() { return this.level.events[this.i]; }

  /** Welche Bewegung rettet vor diesem Hindernis? */
  need(ev) {
    if (ev.type === 'turn') return ev.dir < 0 ? 'left' : 'right';
    if (ev.type === 'iv') return ev.lanes.length === 3 ? 'duck' : !ev.lanes.includes(this.lane) ? null : ev.lanes.includes(-1) ? 'duckright' : 'duckleft';
    if (ev.type === 'peek') return !ev.lanes.includes(this.lane) ? null : this.lane < 0 ? 'dodgeright' : 'dodgeleft';
    if (ev.type === 'talk') return !ev.lanes.includes(this.lane) ? null : ev.lanes.includes(-1) ? 'dodgeright' : 'dodgeleft';
    if (ev.type === 'doctor') return 'dodge';
    if (ev.type === 'dog') return 'dog';
    if (ev.type === 'bed') return 'jump';
    return ev.lanes.length === 3 ? 'jump' : ev.lanes.includes(this.lane) ? 'jumpdodge' : null;
  }
  safe(ev) {
    switch (ev.type) {
      case 'turn': return ev.dir * this.lat > LANE * 0.5;
      case 'iv': return this.duck > 0.45 || !ev.lanes.some(l => near(l * LANE, this.lat, 1.2));
      case 'dog': return this.y > CLEAR;
      case 'peek':
      case 'talk':
      case 'cart': return this.y > CLEAR || !ev.lanes.some(l => near(l * LANE, this.lat, 1.2));
      case 'bed': return this.y > CLEAR || this.lat * ev.dir < -1.25;
      case 'doctor': return !ev.lanes?.some(l => near(l * LANE, this.lat, 1.15));
    }
  }

  step(dt) {
    this.time += dt;
    const { path, events } = this.level, w = this.world;
    // Tempo: nach einem Fehler kurz langsamer
    this.stun = Math.max(0, this.stun - dt);
    const goal = this.state === 'run' ? this.cfg.speed * (this.stun > 0.7 ? 0.4 : this.boost > 0 ? BOOST_V : 1) : 0;
    this.boost = Math.max(0, this.boost - dt);
    this.v += (goal - this.v) * (1 - Math.exp(-dt * (this.state === 'run' ? 5 : 3.4)));
    this.s += this.v * dt;
    this.lat += (this.lane * LANE - this.lat) * (1 - Math.exp(-dt * 9));
    if (this.jumpT >= 0) {
      this.jumpT += dt / JUMP_T;
      if (this.jumpT >= 1) { this.jumpT = -1; this.y = 0; } else this.y = 4 * JUMP_H * this.jumpT * (1 - this.jumpT);
    }
    this.duckT = Math.max(0, this.duckT - dt);
    const down = (this.duckHeld || this.duckT > 0) && this.jumpT < 0 && this.state === 'run';
    this.duck += ((down ? 1 : 0) - this.duck) * (1 - Math.exp(-dt * 16));

    // Hindernisse
    for (let k = Math.max(0, this.i - 1); k < events.length && events[k].s < this.s + 60; k++) {
      if (events[k].type !== 'turn') w.updateEvent(events[k], events[k].s - this.s, dt, this.lane);
    }
    const ev = this.next;
    if (ev && this.state === 'run') {
      const d = ev.s - this.s;
      if (d < 0.9 && this.safe(ev)) ev.ok = true;
      // Ausweich-Hindernisse gelten erst beim Vorbeilaufen
      if (d < -0.35) { ev.ok ? this.pass(ev) : this.hit(ev); this.i++; }
    }

    // Herzen und Blitze
    const items = this.level.items;
    while (this.k < items.length && items[this.k].s < this.s - 0.8) this.k++;
    for (let k = this.k; this.state === 'run' && k < items.length && items[k].s < this.s + 0.6; k++) {
      const it = items[k]; if (it.taken || !near(it.lane * LANE, this.lat, 1.1)) continue;
      w.take(it); w.burst(it.g.position, 7, 3);
      if (it.type === 'bolt') this.boost = BOOST_T; else { this.hearts++; this.points += POINTS.heart; }
      this.on.item?.(it);
    }

    // Abstand zum Patienten
    if (this.state === 'run') {
      if (this.boost > 0 && this.gap > MIN_GAP) this.gap = Math.max(MIN_GAP, this.gap - BOOST_GAIN * dt);
      if (this.stun <= 0 && this.gap > MIN_GAP) this.gap = Math.max(MIN_GAP, this.gap - this.rate * dt);
      if (this.owed > 0) { const g = Math.min(this.owed, dt * 4); this.gap += g; this.owed -= g; }
      const left = this.level.length - this.s;
      if (this.gap > LOST_GAP) this.end('escaped');
      else if (left < 34 && this.gap + (this.owed || 0) <= this.cfg.catchGap) { // Schlussspurt
        this.gap = Math.max(1.15, this.gap - dt * 5.5);
        if (this.gap <= 1.2) this.end('caught');
      } else if (left - this.gap < 1.5) this.end('escaped');
    } else if (this.state === 'escaped') this.gap += dt * 9;
    this.movePatient(dt);
    this.animate(dt);
    w.update(dt, this.s);
  }

  end(state) {
    this.state = state; this.endT = 0; this.setDuck(false);
    if (state === 'caught') { this.points += POINTS.caught; this.pl.stop = true; const p = at(this.level.path, this.s + 0.6, this.lat); this.world.burst(new THREE.Vector3(p.x, 2.2, p.z), 70, 6); }
    this.on.end?.(state);
  }
  pass(ev) { this.cleared++; this.points += POINTS.clear; this.streak++; this.on.pass?.(ev); }
  hit(ev) {
    ev.hit = true; this.mistakes++; this.streak = 0; this.boost = 0; this.stun = 1.3; this.shake = 1;
    this.owed = (this.owed || 0) + this.cfg.penalty;
    if (ev.type === 'iv') ev.swing = 0.7;
    if (ev.type === 'cart') ev.hitIndex = ev.lanes.reduce((b, l, i) => Math.abs(l * LANE - this.lat) < Math.abs(ev.lanes[b] * LANE - this.lat) ? i : b, 0);
    const p = at(this.level.path, this.s + 0.5, this.lat); this.world.burst(new THREE.Vector3(p.x, 1.2, p.z), 24);
    this.on.hit?.(ev);
  }

  movePatient(dt) {
    const p = this.pl, ps = this.s + this.gap;
    const ev = this.level.events.find(e => e.s > ps - 0.6);
    p.wander -= dt;
    if (ev && ev.s - ps < 12) {
      const d = ev.s - ps;
      if (ev.type === 'turn') p.lane = ev.dir;
      else if (ev.type === 'bed') p.lane = ev.dir;
      else if (ev.type === 'dog') { p.lane = -1; if (d < 3 && p.jump < 0) p.jump = 0; }
      else if (ev.type === 'cart' || ev.type === 'talk' || ev.type === 'peek') {
        if (ev.lanes.length < 3) { if (ev.lanes.includes(p.lane)) p.lane = [0, -1, 1].find(l => !ev.lanes.includes(l)); }
        else if (d < 3.4 && p.jump < 0) p.jump = 0;
      } else if (ev.type === 'iv' && d < 3 && ev.lanes.includes(p.lane)) p.duck = 0.6;
    } else if (p.wander < 0) { p.lane = [-1, 0, 1][Math.random() * 3 | 0]; p.wander = 2 + Math.random() * 3; }
    if (this.state === 'caught' || (this.state === 'run' && this.gap < 3)) p.lane = this.lat / LANE + (this.state === 'caught' ? (this.lat > 1 ? -0.5 : 0.5) : 0);
    if (this.state === 'escaped') p.lane = 0;
    p.lat += (p.lane * LANE - p.lat) * (1 - Math.exp(-dt * 5));
    if (p.jump >= 0) { p.jump += dt / 0.9; p.y = 4 * 1.6 * p.jump * (1 - p.jump); if (p.jump >= 1) { p.jump = -1; p.y = 0; } }
    p.duck = Math.max(0, p.duck - dt); p.d = (p.d || 0) + ((p.duck > 0 ? 1 : 0) - (p.d || 0)) * (1 - Math.exp(-dt * 14));
  }

  animate(dt) {
    const { path, length } = this.level, n = this.nurse, q = this.patient, p = this.pl;
    this.endT = (this.endT || 0) + dt;
    const moving = Math.min(1, this.v / this.cfg.speed), won = this.state === 'caught';
    const a = at(path, this.s, this.lat);
    n.root.position.set(a.x, 0, a.z); n.root.rotation.y = -a.h - (this.lane * LANE - this.lat) * 0.16;
    n.phase += dt * (5 + this.v * 0.85) * (moving > 0.08 ? 1 : 0);
    const hop = won ? Math.abs(Math.sin(this.endT * 7)) * 0.35 : 0;
    n.pose({ run: moving, duck: this.duck, air: this.jumpT >= 0 ? Math.min(1, this.y * 1.6) : 0, y: this.y + hop, lean: (this.lane * LANE - this.lat) * 0.4, hit: Math.min(1, this.stun * 1.2), cheer: won ? 1 : 0 });
    if (this.state === 'escaped') n.head.rotation.x = -0.35 * Math.min(1, this.endT);

    const ps = Math.min(length + 6, this.s + this.gap), b = at(path, ps, p.lat);
    q.root.position.set(b.x, 0, b.z); q.root.rotation.y = -b.h - (p.lane * LANE - p.lat) * 0.14;
    q.root.visible = ps < length + 1.5;
    q.phase += dt * 14 * (won ? 0 : 1);
    q.pose({ run: won ? 0 : 1, duck: p.d, air: p.jump >= 0 ? 1 : 0, y: p.y, lean: (p.lane * LANE - p.lat) * 0.4, hit: won ? 0.25 : 0 });
    // schaut ab und zu frech zurück
    q.head.rotation.y = won ? 2.6 : Math.sin(this.time * 0.9) > 0.75 ? 1.9 : 0;
    const doors = this.world.exitDoors, dl = length - ps;
    if (doors) doors.forEach((d, i) => { const t = dl < 5 && !won ? 1.5 : 0; const k = i ? 1 : -1; d.rotation.y += (k * t - d.rotation.y) * Math.min(1, dt * 9); });
    this.shake = Math.max(0, this.shake - dt * 2.4);
  }

  /** Kamera hinter der Nurse; demo = Startbild von schräg vorne. */
  camera(cam, dt, { demo = false, calm = false } = {}) {
    const { path } = this.level; let pos, look;
    if (demo) {
      const a = at(path, this.s - 6.2, this.lat * 0.75 + Math.sin(this.time * 0.25) * 0.8), b = at(path, this.s + 5, this.lat * 0.6);
      pos = new THREE.Vector3(a.x, 2.5, a.z); look = new THREE.Vector3(b.x, 1.25, b.z);
    } else if (this.state === 'caught') {
      const o = Math.min(1, this.endT / 1.6), a = at(path, this.s - 4.6 + o * 0.6, this.lat * 0.5 + Math.sin(this.endT * 0.5) * 2 * o), b = at(path, this.s + 0.6, this.lat);
      pos = new THREE.Vector3(a.x, 3 - o * 0.9, a.z); look = new THREE.Vector3(b.x, 1.15, b.z);
    } else {
      const a = at(path, this.s - 5.4, this.lat * 0.6), b = at(path, this.s + 5.5, this.lat * 0.45);
      pos = new THREE.Vector3(a.x, 3.15 - this.duck * 0.35 + this.y * 0.12, a.z); look = new THREE.Vector3(b.x, 1.15, b.z);
    }
    if (!this.cam) this.cam = { pos: pos.clone(), look: look.clone() };
    const k = dt ? 1 - Math.exp(-dt * 14) : 1;
    this.cam.pos.lerp(pos, k); this.cam.look.lerp(look, k);
    cam.position.copy(this.cam.pos);
    if (this.shake > 0 && !calm) { cam.position.x += Math.sin(this.time * 61) * 0.13 * this.shake; cam.position.y += Math.sin(this.time * 73) * 0.1 * this.shake; }
    cam.lookAt(this.cam.look);
  }

  /** Spielt selbst (Startbildschirm und Tests). skill 0..1 = Anteil sauberer Reaktionen. */
  autopilot(skill = 1) {
    const ev = this.next; this.setDuck(false);
    const it = this.level.items.find(i => !i.taken && i.s > this.s);
    if (it && it.s - this.s < 9 && (!ev || ev.s > it.s)) this.setLane(it.lane);
    if (!ev) return;
    if (ev.miss === undefined) ev.miss = Math.random() > skill;
    const d = (ev.s - this.s) / this.cfg.speed;
    if (ev.miss || d > 1.6 || (it && it.s < ev.s && it.s - this.s < 5 && d > 0.9)) return;
    if (ev.type === 'turn') this.setLane(ev.dir);
    else if (ev.type === 'iv') this.setDuck(d < 0.3 && ev.lanes.includes(this.lane));
    else if (ev.type === 'doctor') { if (ev.lanes?.includes(this.lane)) this.setLane([0, -1, 1].find(l => !ev.lanes.includes(l))); }
    else if (ev.type === 'talk' || ev.type === 'peek' || (ev.type === 'cart' && ev.lanes.length < 3)) this.setLane(ev.lanes.includes(this.lane) ? [0, -1, 1].find(l => !ev.lanes.includes(l)) : this.lane);
    else if (d < 0.45) this.jump();
  }
}
