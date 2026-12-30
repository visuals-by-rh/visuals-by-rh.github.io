// Alle Töne werden mit WebAudio erzeugt, es braucht keine Audiodateien.
let ctx, master, music, timer, step = 0, next = 0, muted = false, tempo = 0.15;
try { muted = localStorage.getItem('wenurse-mute') === '1'; } catch {}

export const isMuted = () => muted;
export function setMuted(m) {
  muted = m; if (master) master.gain.value = m ? 0 : 0.5;
  try { localStorage.setItem('wenurse-mute', m ? '1' : '0'); } catch {}
}
export function unlock() {
  if (!ctx) {
    ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ctx.destination);
    music = ctx.createGain(); music.gain.value = 0.32; music.connect(master);
  }
  ctx.resume();
}
function tone(f, t, len, { type = 'square', vol = 0.2, to = f, out = master } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len);
}
function noise(t, len, vol, freq, out = master) {
  const b = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol;
  s.connect(f).connect(g).connect(out); s.start(t);
}
const FX = {
  jump: t => tone(280, t, 0.22, { to: 720, vol: 0.16, type: 'triangle' }),
  duck: t => tone(420, t, 0.18, { to: 170, vol: 0.16, type: 'triangle' }),
  ok: t => { tone(880, t, 0.09, { vol: 0.09, type: 'sine' }); tone(1318, t + 0.07, 0.14, { vol: 0.09, type: 'sine' }); },
  heart: t => { tone(988, t, 0.08, { vol: 0.11, type: 'triangle' }); tone(1480, t + 0.06, 0.16, { vol: 0.11, type: 'triangle' }); },
  bolt: t => { tone(220, t, 0.45, { to: 1760, vol: 0.12, type: 'sawtooth' }); noise(t, 0.4, 0.25, 3000); },
  cue: t => tone(1046, t, 0.1, { vol: 0.1 }),
  tick: t => tone(660, t, 0.12, { vol: 0.12 }),
  go: t => tone(1320, t, 0.4, { vol: 0.14 }),
  hit: t => { noise(t, 0.35, 0.8, 700); tone(190, t, 0.35, { to: 60, vol: 0.3, type: 'sawtooth' }); tone(1500, t + 0.05, 0.3, { to: 900, vol: 0.05 }); },
  win: t => [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, t + i * 0.11, 0.3, { vol: 0.14 })),
  lose: t => [392, 370, 349, 262].forEach((f, i) => tone(f, t + i * 0.24, 0.34, { vol: 0.16, type: 'sawtooth' })),
};
export function sfx(name) { if (ctx && !muted) FX[name](ctx.currentTime); }

// kleine Verfolgungsjagd in a-Moll, 32 Achtel
const BASS = [45, 45, 57, 45, 45, 57, 45, 55, 41, 41, 53, 41, 41, 53, 41, 52, 43, 43, 55, 43, 43, 55, 43, 53, 40, 40, 52, 40, 44, 56, 47, 50];
const LEAD = [69, 0, 72, 71, 69, 0, 64, 0, 65, 0, 69, 67, 65, 0, 60, 0, 67, 0, 71, 69, 67, 0, 62, 0, 64, 68, 71, 68, 76, 0, 75, 0];
const hz = n => 440 * 2 ** ((n - 69) / 12);
export function startMusic(level = 1) {
  stopMusic(); if (!ctx) return;
  tempo = Math.max(0.125, 0.18 - level * 0.01); step = 0; next = ctx.currentTime + 0.05;
  timer = setInterval(() => {
    if (next < ctx.currentTime) next = ctx.currentTime + 0.02;
    while (next < ctx.currentTime + 0.25) {
      const i = step % 32;
      tone(hz(BASS[i]), next, tempo * 0.9, { type: 'triangle', vol: 0.5, out: music });
      if (LEAD[i] && (step >> 5) % 4 !== 0) tone(hz(LEAD[i]), next, tempo * 1.4, { vol: 0.13, out: music });
      noise(next, 0.05, i % 4 === 2 ? 0.45 : 0.14, i % 4 === 2 ? 1800 : 7000, music);
      step++; next += tempo;
    }
  }, 60);
}
export function stopMusic() { clearInterval(timer); timer = null; }
