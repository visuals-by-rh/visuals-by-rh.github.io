// Aufbau der Levels: Strecke, Hindernisse, Kurven und Farben.
// Der Gang besteht aus 8 m langen Stücken, ein Hindernis steht immer in der Mitte eines Stücks.

export const CHUNK = 8, WIDTH = 7.6, TURN_R = WIDTH / 2, TURN_LEN = Math.PI / 2 * TURN_R, LANE = 2.2;
export const DURATIONS = [60, 90, 120]; // wählbare Länge in Sekunden
const RUNOUT = 6;             // freie Stücke vor dem Ausgang

const THEMES = [
  { wall: '#fff3dc', band: '#8fd6c4', rail: '#2b7f86', floor: ['#c3d8dd', '#b3ccd3'], door: '#f2a65a', trim: '#ffffff', fog: '#dff0ee', sky: 1.0 },
  { wall: '#fde4e1', band: '#f7a8a0', rail: '#b8485a', floor: ['#dccdbd', '#d0bfae'], door: '#4a9fb5', trim: '#ffffff', fog: '#fbe9e4', sky: 1.0 },
  { wall: '#5a76a8', band: '#2e4a80', rail: '#ffd23f', floor: ['#4c659a', '#43598c'], door: '#8a6fc0', trim: '#c4d2f0', fog: '#22335f', sky: 0.72 },
];

/*
 speed      Tempo in m/s
 rest       leere Stücke zwischen zwei Hindernissen (Anfang, Ende des Levels)
 gap        Anfangsabstand zum Patienten in m
 penalty    so viele Meter verliert man pro Fehler
 catchGap   höchstens so weit weg darf der Patient beim Ausgang sein
 every      nach so vielen Hindernissen kommt die nächste Kurve (die erste immer nach 6)
*/
const LEVELS = [
  { name: 'Frühdienst', speed: 8, rest: [4, 3], gap: 22, penalty: 2.4, catchGap: 14, every: 4, cues: true },
  { name: 'Spätdienst', speed: 9, rest: [3, 2], gap: 23, penalty: 2.6, catchGap: 13, every: 4 },
  { name: 'Nachtdienst', speed: 9.8, rest: [3, 2], gap: 24, penalty: 2.7, catchGap: 12, every: 3 },
];

export function levelConfig(n, duration = 90) {
  const base = LEVELS[Math.min(n, LEVELS.length) - 1], over = Math.max(0, n - LEVELS.length);
  return {
    ...base, n, duration, theme: THEMES[(n - 1) % THEMES.length],
    name: over ? `Doppelschicht ${over}` : base.name,
    speed: Math.min(13, base.speed + over * 0.5),
    penalty: base.penalty * { 60: 1.25, 90: 1, 120: 0.85 }[duration], // kurze Läufe haben weniger Hindernisse
    catchGap: Math.max(9, base.catchGap - over * 0.5),
  };
}

const pick = a => a[Math.random() * a.length | 0];
const side = () => pick([-1, 1]);

function obstacle(kind, level) {
  switch (kind) {
    case 'cart': return { type: 'cart', lanes: [pick([-1, 0, 0, 1])] };
    case 'cart2': { const free = pick([-1, 0, 1]); return { type: 'cart', lanes: [-1, 0, 1].filter(l => l !== free) }; }
    case 'carts': return { type: 'cart', lanes: [-1, 0, 1] };
    case 'iv': return { type: 'iv', lanes: [-1, 0, 1] };
    case 'iv2': return { type: 'iv', lanes: pick([[-1, 0], [-1, 0], [0, 1]]) }; // eine Seite bleibt frei
    case 'talk': return { type: 'talk', lanes: pick([[-1, 0], [0, 1]]) };
    case 'dog': return { type: 'dog' };
    case 'bed': return { type: 'bed', dir: level === 1 ? 1 : side() };
    case 'doctor': return { type: 'doctor', side: side(), count: 1 };
    case 'doctors': return { type: 'doctor', side: side(), count: 2 };
  }
}

const INTRO = ['cart', 'carts', 'doctor', 'iv', 'bed', 'talk']; // Level 1 zeigt alles einmal
const BAG = {
  1: ['cart', 'carts', 'iv', 'iv2', 'doctor', 'bed', 'talk'],
  2: ['cart2', 'carts', 'iv', 'iv2', 'iv2', 'doctor', 'doctor', 'bed', 'bed', 'talk'],
  3: ['cart2', 'carts', 'carts', 'iv', 'iv2', 'doctors', 'doctor', 'bed', 'bed', 'talk'],
};

/** Liefert { chunks, turns, events, length }. */
export function buildLevel(cfg) {
  const chunks = [], events = [], path = [];
  let s = 0, heading = 0, x = 0, z = 0, seg = null;
  const open = () => { seg = { s0: s, len: 0, x, z, h: heading, turn: 0 }; path.push(seg); };
  const chunk = ev => {
    const c = { s, ev };
    if (ev) { ev.s = s + CHUNK / 2; events.push(ev); }
    chunks.push(c); s += CHUNK; seg.len += CHUNK;
    return c;
  };
  const turn = dir => {
    chunks.at(-1).arrow = dir;
    const f = [Math.sin(heading), -Math.cos(heading)], r = [Math.cos(heading), Math.sin(heading)];
    x += f[0] * seg.len; z += f[1] * seg.len;
    path.push({ s0: s, len: TURN_LEN, x, z, h: heading, turn: dir });
    chunks.push({ s, turn: dir }); events.push({ type: 'turn', dir, s });
    x += (f[0] + r[0] * dir) * TURN_R; z += (f[1] + r[1] * dir) * TURN_R;
    heading += dir * Math.PI / 2; s += TURN_LEN; open();
  };

  open();
  const goal = cfg.speed * cfg.duration - RUNOUT * CHUNK;
  let bag = [], count = 0, untilTurn = 6, last = '', dog = false;
  const draw = () => {
    if (!dog && count > 6 && s > goal * 0.55) { dog = true; return 'dog'; } // genau einmal pro Level
    if (cfg.n === 1 && count < INTRO.length) return INTRO[count];
    if (!bag.length) bag = [...BAG[Math.min(cfg.n, 3)]].sort(() => Math.random() - 0.5);
    const i = Math.max(0, bag.findIndex(k => k !== last));
    return bag.splice(i, 1)[0];
  };
  for (let i = 0; i < 4; i++) chunk();
  while (s < goal) {
    const kind = draw(), ev = obstacle(kind, cfg.n);
    if (cfg.n === 1 && count === 0) ev.lanes = [0];
    chunk(ev); last = kind; count++;
    if (--untilTurn === 0 && s < goal - 5 * CHUNK) {
      for (let i = 0; i < 3; i++) chunk();
      // abwechselnd zurück zur Hauptrichtung, damit sich der Gang nie selbst kreuzt
      turn(Math.abs(heading) > 0.1 ? -Math.sign(heading) : side());
      chunk(); chunk(); untilTurn = cfg.every;
    } else {
      const p = s / goal, r = cfg.rest[0] + (cfg.rest[1] - cfg.rest[0]) * p;
      const n = Math.floor(r) + (Math.random() < r % 1 ? 1 : 0) - 1;
      for (let i = 0; i < Math.max(1, n); i++) chunk();
    }
  }
  for (let i = 0; i < RUNOUT; i++) chunk();
  chunks.at(-1).exit = true;
  return { chunks, events, items: placeItems(chunks, s), path, length: s };
}

/** Herzen (Bonuspunkte) und Blitze (5 s Turbo) auf freien Stücken. */
function placeItems(chunks, length) {
  const items = [], free = chunks.filter((c, i) => i > 2 && !c.ev && !c.turn && !c.arrow && !c.exit && c.s < length - RUNOUT * CHUNK);
  const bolts = [0.3, 0.68].map(p => free.reduce((a, b) => Math.abs(b.s - p * length) < Math.abs(a.s - p * length) ? b : a));
  for (const c of free) {
    const lane = pick([-1, 0, 1]);
    if (bolts.includes(c)) items.push({ type: 'bolt', lane, s: c.s + CHUNK / 2 });
    else if (Math.random() < 0.17) for (let i = 0; i < 3; i++) items.push({ type: 'heart', lane, s: c.s + 2.2 + i * 1.8 });
  }
  return items;
}

/** Punkt auf der Strecke: s = Laufmeter, lat = seitlicher Versatz (+ = rechts). */
export function at(path, s, lat = 0) {
  let i = path.length - 1;
  while (i > 0 && path[i].s0 > s) i--;
  const p = path[i], d = s - p.s0;
  if (!p.turn) {
    const f = [Math.sin(p.h), -Math.cos(p.h)], r = [Math.cos(p.h), Math.sin(p.h)];
    return { x: p.x + f[0] * d + r[0] * lat, z: p.z + f[1] * d + r[1] * lat, h: p.h };
  }
  const h = p.h + p.turn * d / p.len * Math.PI / 2, k = p.turn * TURN_R;
  const cx = p.x + Math.cos(p.h) * k, cz = p.z + Math.sin(p.h) * k;
  return { x: cx + Math.cos(h) * (lat - k), z: cz + Math.sin(h) * (lat - k), h };
}
