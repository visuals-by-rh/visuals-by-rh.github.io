import * as THREE from 'three';
import { MotionInput } from './motion.js';
import { Run } from './run.js';
import { levelConfig, LANE } from './levels.js';
import * as snd from './sound.js';

const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = { get: k => { try { return +localStorage.getItem('wenurse-' + k) || 0; } catch { return 0; } }, set: (k, v) => { try { localStorage.setItem('wenurse-' + k, v); } catch {} } };

const PATHS = {
  left: 'M20 12H5M11 5l-7 7 7 7', right: 'M4 12h15M13 5l7 7-7 7', jump: 'M12 20V5M5 11l7-7 7 7', duck: 'M12 4v15M5 13l7 7 7-7',
  dodge: 'M8 6l-5 6 5 6M16 6l5 6-5 6M3 12h18',
};
const svg = p => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>`;
const MOVES = [['left', 'Links'], ['right', 'Rechts'], ['jump', 'Springen'], ['duck', 'Ducken']];
const CUES = {
  jump: ['jump', 'Gleich springen', 'Spring!'], duck: ['duck', 'Gleich ducken', 'Duck dich!'], dodge: ['dodge', 'Im Weg: ausweichen', 'Weich aus!'],
  jumpdodge: ['dodge', 'Ausweichen oder springen', 'Jetzt!'], left: ['left', 'Kurve: ganz nach links', 'Links!'], right: ['right', 'Kurve: ganz nach rechts', 'Rechts!'],
};
const TAUNTS = ['Ich will heim!', 'Nie wieder Hafersuppe!', 'Mir geht’s super!', 'Fang mich doch!', 'Keine Spritzen mehr!', 'Ich bin geheilt!', 'Wo geht’s hier raus?', 'Tschüss zäme!'];
const HAHA = ['Haha!', 'Zu langsam!', 'Upsi!', 'Vorsicht, frisch gewischt!'];
const OUCH = { cart: 'Autsch!', bed: 'Hoppla!', doctor: 'Exgüsi!', iv: 'Platsch!', turn: 'Kurve verpasst!' };

// ---------- Szene ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: true });
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, 0.1, 120);
const hemi = new THREE.HemisphereLight('#ffffff', '#dfe9e6', 2.9), sun = new THREE.DirectionalLight('#fff4e0', 1.7);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 26, bottom: -12, near: 1, far: 50 });
scene.add(hemi, sun, sun.target);

let screen = 'menu', run = null, level = 1, input = 'keys', mode = 'demo';
let unlocked = Math.max(1, store.get('level')), count = 0, countStep = 0, pausedBy = '', cueKey = '', bubbleT = 3, nextTaunt = 5, ready = 0;
const motion = new MotionInput($('video'));

function resize() {
  const w = innerWidth, h = innerHeight, split = w <= 760 ? 0 : screen === 'menu' ? Math.min(620, w) : screen === 'result' ? -Math.min(600, w * 0.55) : 0;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.setSize(w, h, false);
  cam.aspect = w / h; cam.fov = w / h < 1 ? 78 : 60;
  if (split) cam.setViewOffset(w, h, -split / 2, 0, w, h); else cam.clearViewOffset();
  cam.updateProjectionMatrix();
}
addEventListener('resize', resize);

function show(name) { screen = name; document.body.dataset.screen = name; resize(); }

function newRun(cfg, hooks) {
  run?.dispose(); run = new Run(scene, cfg, hooks);
  const t = cfg.theme; scene.background = new THREE.Color(t.fog); scene.fog = new THREE.Fog(t.fog, 30, 76);
  hemi.intensity = 2.9 * t.sky; sun.intensity = 1.7 * t.sky;
  cueKey = ''; $('cue').className = 'cue'; $('flash').className = 'flash'; $('bubble').style.display = 'none';
}

// ---------- Abläufe ----------
function menu() {
  mode = 'demo'; snd.stopMusic(); motion.stop(); document.body.classList.remove('has-cam');
  $('count').textContent = ''; count = 0;
  newRun({ ...levelConfig(level), gap: 6.5 }); renderLevels(); show('menu');
}
function renderLevels() {
  $('levels').innerHTML = Array.from({ length: Math.max(3, unlocked) }, (_, i) => {
    const n = i + 1; return `<button data-n="${n}" aria-pressed="${n === level}" ${n > unlocked ? 'disabled' : ''}>${n}. ${levelConfig(n).name}</button>`;
  }).join('');
}
$('levels').onclick = e => { const n = +e.target.dataset?.n; if (n) { level = n; menu(); document.querySelector(`#levels [data-n="${n}"]`).focus(); } };
$('moves').innerHTML = MOVES.map(([k, l]) => `<li>${svg(PATHS[k])}${l}</li>`).join('');
$('checks').innerHTML = MOVES.map(([k, l]) => `<li id="chk-${k}">${svg(PATHS[k])}${l}</li>`).join('');

let checks = {}, starting = false;
async function setup() {
  if (starting) return; starting = true;
  mode = 'setup'; input = 'cam'; checks = {}; ready = 0; show('setup');
  MOVES.forEach(([k]) => $('chk-' + k).classList.remove('done'));
  $('checks').hidden = $('setup-go').hidden = true; $('ring').style.width = '0';
  $('setup-title').textContent = 'Kamera einrichten'; $('cam-big').getContext('2d').clearRect(0, 0, 800, 600);
  try {
    if (!motion.on) await motion.start(t => { $('setup-text').textContent = t; });
    if (mode !== 'setup') { motion.stop(); return; }
    motion.reader.recalibrate(); document.body.classList.add('has-cam');
  } catch (e) {
    console.error(e); motion.stop();
    if (mode !== 'setup') return;
    $('setup-title').textContent = 'Kamera nicht verfügbar';
    $('setup-text').textContent = {
      NotAllowedError: 'Der Zugriff wurde blockiert. Erlaube die Kamera im Browser (Symbol neben der Adresse) und auf dem Mac unter Systemeinstellungen, Datenschutz & Sicherheit, Kamera. Lade dann die Seite neu.',
      NotFoundError: 'Es wurde keine Kamera gefunden. Schliess eine an oder spiel mit der Tastatur.',
      NotReadableError: 'Die Kamera wird gerade von einem anderen Programm benutzt. Schliess es und versuch es nochmals.',
      NoCameraApi: 'Die Kamera funktioniert nur über eine sichere Adresse (https oder localhost).',
    }[e.name] || 'Die Bewegungserkennung konnte nicht geladen werden. Prüf die Internetverbindung oder spiel mit der Tastatur.';
  } finally { starting = false; }
}
function setupFrame(m, dt) {
  if (!motion.on) return;
  const r = motion.reader; motion.draw($('cam-big'));
  if (!r.base) {
    $('setup-title').textContent = 'Stell dich in die Mitte';
    $('setup-text').textContent = !r.visible ? 'Geh etwa 2 Meter zurück, bis man Kopf, Schultern und Hüfte sieht.' : r.hint;
    $('ring').style.width = Math.min(100, r.hold / 1.5 * 100) + '%'; return;
  }
  if ($('checks').hidden) { $('checks').hidden = $('setup-go').hidden = false; $('ring').style.width = '0'; snd.sfx('ok'); $('setup-title').textContent = 'Probier alles einmal aus'; $('setup-text').textContent = 'Mach je einen grossen Schritt nach links und rechts, spring und geh in die Knie. Danach geht es von allein los.'; }
  const hit = k => { if (!checks[k]) { checks[k] = 1; $('chk-' + k).classList.add('done'); snd.sfx('ok'); } };
  if (r.lane === -1) hit('left'); if (r.lane === 1) hit('right'); if (m.jump) hit('jump'); if (r.duck) hit('duck');
  if (Object.keys(checks).length === 4) { ready += dt; $('setup-title').textContent = 'Super! Zurück in die Mitte'; if (ready > 1.6) play(); }
}

function play() {
  mode = 'play'; pausedBy = '';
  const cfg = levelConfig(level);
  newRun(cfg, {
    jump: () => snd.sfx('jump'), duck: () => snd.sfx('duck'),
    pass: ev => { snd.sfx('ok'); if (run.streak && run.streak % 5 === 0) flash(run.streak + ' ohne Fehler!', true); },
    hit: ev => { snd.sfx('hit'); flash(OUCH[ev.type]); say(HAHA); },
    end: state => { snd.stopMusic(); snd.sfx(state === 'caught' ? 'win' : 'lose'); flash(state === 'caught' ? 'Erwischt!' : 'Entwischt!', state === 'caught'); setTimeout(() => mode === 'play' && result(state), 2600); },
  });
  $('level-name').textContent = `Level ${level}: ${cfg.name}`;
  $('zone').style.width = cfg.catchGap / 32 * 100 + '%';
  nextTaunt = 4; show('play'); countdown(); hud();
}
function countdown() { count = 3; countStep = 4; }
function result(state) {
  const won = state === 'caught', m = run.mistakes, stars = won ? (m <= 1 ? 3 : m <= 3 ? 2 : 1) : 0;
  mode = 'result'; ready = 0; motion.reader.handsUp = 0;
  if (won && level + 1 > unlocked) { unlocked = level + 1; store.set('level', unlocked); }
  $('res-title').textContent = won ? 'Patient eingefangen!' : 'Der Patient ist weg';
  $('stars').hidden = !won; $('stars').setAttribute('aria-label', `${stars} von 3 Sternen`);
  $('stars').innerHTML = [1, 2, 3].map(i => `<svg viewBox="0 0 24 24" class="${i <= stars ? 'on' : ''}"><path d="M12 1.8l3.1 6.6 7.1.9-5.2 5 1.3 7.2L12 18l-6.3 3.5L7 14.3l-5.2-5 7.1-.9z"/></svg>`).join('');
  const err = m === 0 ? 'keinen Fehler' : m === 1 ? '1 Fehler' : `${m} Fehler`;
  $('res-text').textContent = won ? `Du hast ${err} gemacht. Jetzt gibt es Hafersuppe.` : `Du hast ${err} gemacht. Mit weniger Fehlern kommst du näher an ihn heran.`;
  $('res-next').textContent = won ? 'Nächstes Level' : 'Nochmals versuchen'; $('res-again').hidden = !won;
  $('res-hands').textContent = input === 'cam' ? `Oder heb beide Hände über den Kopf: ${won ? 'nächstes Level' : 'nochmals'}.` : 'Mit der Leertaste geht es weiter.';
  $('res-next').onclick = () => { if (won) level++; play(); };
  show('result');
}
function pause(why = 'user') {
  if (mode !== 'play' || run.state !== 'run' || pausedBy) return;
  pausedBy = why; count = 0; $('count').textContent = ''; snd.stopMusic(); ready = 0;
  $('pause-title').textContent = why === 'lost' ? 'Wo bist du?' : 'Pause';
  $('pause-text').textContent = why === 'lost' ? 'Die Kamera sieht dich nicht. Stell dich wieder in die Mitte, dann geht es weiter.' : 'Der Patient wartet auch kurz.';
  show('pause');
}
function resume() { if (!pausedBy) return; pausedBy = ''; show('play'); countdown(); }

$('play-cam').onclick = () => { snd.unlock(); setup(); };
$('play-keys').onclick = $('setup-keys').onclick = () => { snd.unlock(); motion.stop(); document.body.classList.remove('has-cam'); input = 'keys'; play(); };
$('setup-go').onclick = play; $('setup-back').onclick = $('quit').onclick = $('res-menu').onclick = menu;
$('pause').onclick = () => pause(); $('resume').onclick = resume; $('recal').onclick = () => setup();
$('res-again').onclick = play;
motion.onEnded = () => { if (mode === 'play') pause('lost'); };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
const drawMute = () => { $('mute').innerHTML = svg('M4 9v6h4l5 4V5L8 9z' + (snd.isMuted() ? 'M17 9l5 6M22 9l-5 6' : 'M17 9c1.6 1.8 1.6 4.200 0 6')); $('mute').setAttribute('aria-pressed', snd.isMuted()); };
$('mute').onclick = () => { snd.setMuted(!snd.isMuted()); drawMute(); }; drawMute();

// ---------- Tastatur & Wischen ----------
addEventListener('keydown', e => {
  if (e.target.closest?.('button') && (e.key === ' ' || e.key === 'Enter') && mode !== 'play') return;
  const k = e.key.toLowerCase();
  if (k === 'm') return $('mute').click();
  if (k === 'escape' || k === 'p') return pausedBy ? resume() : pause();
  if (mode === 'result' && k === ' ' && !e.repeat) return $('res-next').click();
  if (mode !== 'play' || pausedBy) return;
  const act = { arrowleft: () => run.setLane(run.lane - 1), a: () => run.setLane(run.lane - 1), arrowright: () => run.setLane(run.lane + 1), d: () => run.setLane(run.lane + 1), arrowup: () => run.jump(), w: () => run.jump(), ' ': () => run.jump(), arrowdown: () => run.setDuck(true), s: () => run.setDuck(true) }[k];
  if (act) { e.preventDefault(); if (!e.repeat && input === 'keys' && count <= 0) act(); }
});
addEventListener('keyup', e => { if (input === 'keys' && ['arrowdown', 's'].includes(e.key.toLowerCase())) run?.setDuck(false); });
let touch = null;
$('game').addEventListener('pointerdown', e => { touch = [e.clientX, e.clientY]; });
$('game').addEventListener('pointerup', e => {
  if (!touch || mode !== 'play' || pausedBy || count > 0 || input !== 'keys') return;
  const x = e.clientX - touch[0], y = e.clientY - touch[1]; touch = null;
  if (Math.hypot(x, y) < 24) return;
  if (Math.abs(x) > Math.abs(y)) run.setLane(run.lane + Math.sign(x)); else if (y < 0) run.jump(); else { run.setDuck(true); setTimeout(() => run.setDuck(false), 450); }
});

// ---------- Anzeige ----------
function flash(text, good) { const f = $('flash'); f.textContent = text; f.className = 'flash'; void f.offsetWidth; f.className = 'flash on' + (good ? ' good' : ''); }
function say(list) { $('bubble').textContent = list[Math.random() * list.length | 0]; bubbleT = 2.4; }
const vec = new THREE.Vector3();
function bubble(dt) {
  bubbleT -= dt; nextTaunt -= dt;
  if (nextTaunt < 0) { say(TAUNTS); nextTaunt = 6 + Math.random() * 5; }
  const b = $('bubble'), on = bubbleT > 0 && run.state === 'run' && run.patient.root.visible && (screen === 'play' || screen === 'menu');
  if (!on) { b.style.display = 'none'; return; }
  vec.copy(run.patient.root.position); vec.y = 2.35 + run.pl.y; vec.project(cam);
  if (vec.z > 1 || Math.abs(vec.x) > 0.9) { b.style.display = 'none'; return; }
  b.style.display = 'block';
  b.style.transform = `translate(${(vec.x + 1) / 2 * innerWidth}px, ${(1 - vec.y) / 2 * innerHeight - 12}px) translate(-50%, -100%)`;
}
function hud() {
  const g = Math.min(32, run.gap), pct = g / 32 * 100;
  $('who-patient').style.left = pct + '%'; $('fill').style.width = pct + '%';
  $('gap-text').textContent = run.gap <= run.cfg.catchGap ? `Nah dran: ${run.gap.toFixed(0)} m` : `Abstand ${run.gap.toFixed(0)} m`;
  $('time-text').textContent = `Ausgang in ${Math.ceil(run.secondsLeft)} s`;
  // Hinweise: im ersten Level immer, später nur für Kurven
  const ev = run.next, c = $('cue'); let key = '';
  if (ev && run.state === 'run' && (run.cfg.cues || ev.type === 'turn')) {
    const t = (ev.s - run.s) / run.cfg.speed, need = run.need(ev), turn = ev.type === 'turn';
    const done = turn ? run.lane === ev.dir : need === 'dodge' ? ev.lanes && !ev.lanes.includes(run.lane) : false;
    if (need && !done && t < (turn ? 3 : 2.4) && t > -0.05 && (need !== 'dodge' || ev.lanes)) key = `${need}|${t < (need === 'dodge' || need === 'jumpdodge' || turn ? 1.7 : 0.95) ? 2 : 1}`;
  }
  if (key !== cueKey) {
    cueKey = key;
    if (!key) c.className = 'cue';
    else {
      const [n, i] = key.split('|'), q = CUES[n]; c.innerHTML = svg(PATHS[q[0]]) + `<span>${q[i]}</span>`; c.className = 'cue on' + (i === '2' ? ' now' : '');
      if (i === '2') snd.sfx('cue');
    }
  }
}

// ---------- Hauptschleife ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  let m = { jump: false };
  try { m = motion.poll(); } catch (e) { console.error(e); }
  const r = motion.reader;

  if (mode === 'setup') setupFrame(m, dt);
  if (mode === 'demo') { run.autopilot(1); if (run.state !== 'run' && run.endT > 3) newRun({ ...levelConfig(level), gap: 6.5 }); }
  if (mode === 'play') {
    if (input === 'cam' && motion.on) {
      motion.draw($('cam-small'));
      const unseen = performance.now() / 1000 - r.seenAt;
      if (!pausedBy && unseen > 1.3) pause('lost');
      if (pausedBy === 'lost') { ready = r.visible ? ready + dt : 0; if (ready > 0.8) resume(); }
      if (!pausedBy) { run.setLane(r.lane); if (count <= 0) { if (m.jump) run.jump(); run.setDuck(r.duck); } }
    }
    if (count > 0 && !pausedBy) {
      const n = Math.ceil(count); if (n < countStep) { countStep = n; $('count').textContent = n; snd.sfx('tick'); }
      count -= dt * 1.25;
      if (count <= 0) { $('count').textContent = ''; snd.sfx('go'); snd.startMusic(level); }
    }
  }
  if (mode === 'result' && input === 'cam' && r.handsUp > 0.9) { r.handsUp = 0; $('res-next').click(); }

  if (mode !== 'setup' && !pausedBy && count <= 0) for (let t = dt; t > 1e-4; t -= 1 / 60) run.step(Math.min(t, 1 / 60));
  run.camera(cam, dt, { demo: mode === 'demo' || mode === 'setup', calm });
  const p = run.nurse.root.position, h = run.nurse.root.rotation.y;
  sun.target.position.set(p.x - Math.sin(h) * 9, 0, p.z - Math.cos(h) * 9);
  sun.position.copy(sun.target.position).add(vec.set(5, 20, 7));
  if (mode === 'play') hud();
  bubble(pausedBy ? 0 : dt);
  renderer.render(scene, cam);
}
menu();
document.fonts?.load('600 60px Fredoka').finally(() => { if (mode === 'demo') menu(); });
requestAnimationFrame(frame);
window.wenurse = { get run() { return run; }, get mode() { return mode; }, motion, THREE, scene };
