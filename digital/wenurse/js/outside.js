// Blick aus dem Fenster: gemalte Landschaft mit Tiefenwirkung (Himmel, Bäume und Vögel liegen verschieden weit weg).
import * as THREE from 'three';
import { canvasTexture } from './characters.js';

const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const DAY = { sky: ['#8fd0f5', '#d3eefb', '#fff3d6'], sun: '#fff6c4', glow: '255,240,170', cloud: '#ffffff', hills: ['#b9d8c8', '#9fcfae', '#7fbd8d'], forest: ['#4f9a6c', '#3f8860'], grass: ['#a9dc8a', '#7cc46b'], trunk: '#8a5f43', leaf: ['#4fa35f', '#69b86c', '#86cb78', '#f4b6cf'], path: '#f1dfbd', bird: '#3b3f6b' };
const NIGHT = { sky: ['#27265e', '#514b96', '#b889b8'], sun: '#fdf3d0', glow: '240,225,255', cloud: '#7d74b8', hills: ['#5b559c', '#4a478a', '#3d3f7a'], forest: ['#2f3a6b', '#28325f'], grass: ['#47598f', '#374a7d'], trunk: '#2a2a55', leaf: ['#34487c', '#3d5587', '#2f3f70', '#6c5f9f'], path: '#6a6ca3', bird: '#1c1c48' };

function background(p, night) { // 180° Panorama, Horizont bei 38 % von unten
  return canvasTexture(2048, 512, (g, w, h) => {
    const r = rnd(7), y0 = h * 0.62;
    let f = g.createLinearGradient(0, 0, 0, y0); p.sky.forEach((c, i) => f.addColorStop(i / 2, c)); g.fillStyle = f; g.fillRect(0, 0, w, h);
    if (night) { g.fillStyle = '#ffffff'; for (let i = 0; i < 160; i++) { g.globalAlpha = 0.4 + r() * 0.6; g.beginPath(); g.arc(r() * w, r() * y0 * 0.7, 1 + r() * 1.6, 0, 7); g.fill(); } g.globalAlpha = 1; }
    for (const x of [w * 0.28, w * 0.78]) {
      f = g.createRadialGradient(x, h * 0.2, 10, x, h * 0.2, 190); f.addColorStop(0, `rgba(${p.glow},.9)`); f.addColorStop(1, `rgba(${p.glow},0)`);
      g.fillStyle = f; g.fillRect(x - 200, 0, 400, h * 0.62); g.fillStyle = p.sun; g.beginPath(); g.arc(x, h * 0.2, 34, 0, 7); g.fill();
    }
    g.fillStyle = p.cloud;
    for (let i = 0; i < 9; i++) { const x = (i + r() * 0.6) * w / 9, y = h * (0.1 + r() * 0.24); g.globalAlpha = 0.85; for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(x + (k - 2.5) * 24, y - Math.sin(k / 5 * Math.PI) * 14, 30, 17, 0, 0, 7); g.fill(); } }
    g.globalAlpha = 1;
    p.hills.forEach((c, i) => {
      g.fillStyle = c; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, y0 - 62 + i * 24 - Math.sin(x / (170 - i * 30) + i * 2) * (26 - i * 6) - Math.sin(x / 61 + i) * 7);
      g.lineTo(w, h); g.fill();
    });
    p.forest.forEach((c, i) => { g.fillStyle = c; for (let x = -10; x < w; x += 13 + r() * 9) { const t = 26 + r() * 26, y = y0 + 6 + i * 7; g.beginPath(); g.moveTo(x - 10, y); g.lineTo(x, y - t); g.lineTo(x + 10, y); g.fill(); } });
    f = g.createLinearGradient(0, y0, 0, h); p.grass.forEach((c, i) => f.addColorStop(i, c)); g.fillStyle = f; g.fillRect(0, y0 + 2, w, h);
  });
}
function park(p, night) { // Baumreihe, Weg, Bank, Blumen; wiederholt sich seitlich
  const t = canvasTexture(2048, 512, (g, w, h) => {
    const r = rnd(23), base = h * 0.8;
    const f = g.createLinearGradient(0, base - 24, 0, h); f.addColorStop(0, p.grass[0]); f.addColorStop(1, p.grass[1]); g.fillStyle = f; g.fillRect(0, base - 6, w, h);
    g.strokeStyle = p.path; g.lineWidth = 20; g.beginPath(); for (let x = 0; x <= w; x += 16) g.lineTo(x, base + 46 + Math.sin(x / w * Math.PI * 4) * 14); g.stroke();
    for (const [x, s, k] of [[150, 1, 0], [420, 0.75, 3], [610, 1.15, 1], [1010, 0.9, 2], [1190, 0.7, 3], [1500, 1.2, 0], [1790, 0.85, 1]]) {
      g.fillStyle = p.trunk; g.fillRect(x - 9 * s, base - 110 * s, 18 * s, 118 * s);
      for (let i = 0; i < 9; i++) { g.fillStyle = p.leaf[i % 3 === 2 && k < 3 ? (k + 1) % 3 : k]; g.beginPath(); g.arc(x + (r() - 0.5) * 120 * s, base - (125 + r() * 115) * s, (38 + r() * 16) * s, 0, 7); g.fill(); }
    }
    g.fillStyle = p.trunk; for (const x of [820, 1340]) { g.fillRect(x - 48, base - 24, 96, 8); g.fillRect(x - 48, base - 44, 96, 9); g.fillRect(x - 40, base - 44, 7, 46); g.fillRect(x + 33, base - 44, 7, 46); }
    for (let i = 0; i < 170; i++) { g.fillStyle = night ? '#8d8fd0' : ['#ffffff', '#ffd23f', '#ff9db5', '#c9b2f5'][i % 4]; g.beginPath(); g.arc(r() * w, base + 8 + r() * (h - base), 3.4, 0, 7); g.fill(); }
  });
  t.wrapS = THREE.RepeatWrapping; return t;
}
function birds(p) { // zwei Flügelstellungen übereinander
  const t = canvasTexture(1024, 256, (g, w, h) => {
    const r = rnd(5); g.strokeStyle = p.bird; g.lineWidth = 5; g.lineCap = 'round';
    for (let i = 0; i < 8; i++) { const x = 60 + r() * (w - 120), y = 24 + r() * 78, s = 11 + r() * 8; [1, -0.35].forEach((up, k) => { g.beginPath(); g.moveTo(x - s * 1.6, y + k * 128 - s * 0.6 * up); g.quadraticCurveTo(x - s * 0.6, y + k * 128 - s * up, x, y + k * 128); g.quadraticCurveTo(x + s * 0.6, y + k * 128 - s * up, x + s * 1.6, y + k * 128 - s * 0.6 * up); g.stroke(); }); }
  });
  t.wrapS = THREE.RepeatWrapping; return t;
}

const made = {};
/** Material für Fensterscheiben; die Scheibe ist eine Ebene, deren Normale in den Raum zeigt. */
export function outsideMaterial(night, fog) {
  const p = night ? NIGHT : DAY, k = night ? 'n' : 'd';
  made[k] ||= new THREE.ShaderMaterial({
    uniforms: { bg: { value: background(p, night) }, mid: { value: park(p, night) }, fly: { value: birds(p) }, time: { value: 0 }, fog: { value: new THREE.Color() } },
    vertexShader: `varying vec3 vP, vN, vT; varying float vD;
      void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * vec3(0., 0., -1.)); vT = normalize(mat3(modelMatrix) * vec3(1., 0., 0.));
        vec4 v = viewMatrix * w; vD = -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform sampler2D bg, mid, fly; uniform float time; uniform vec3 fog; varying vec3 vP, vN, vT; varying float vD;
      void main() {
        vec3 eye = vec3(cameraPosition.x, 1.55, cameraPosition.z), d = normalize(vP - eye);
        float o = max(dot(d, vN), .03), a = dot(d, vT), at = dot(vP, vT);
        vec3 c = texture2D(bg, vec2(atan(a, o) / 3.14159 + .5, .38 + asin(clamp(d.y, -1., 1.)) * .95)).rgb;
        float D = 9.; vec3 q = vP + d * (D / o); float u = dot(q, vT);
        vec2 b = vec2((u + time * 1.6) / 26., (q.y - 3.2) / 5.);
        if (b.y > 0. && b.y < 1.) { float wing = step(.5, fract(time * 2.6)); vec4 f = texture2D(fly, vec2(b.x, b.y * .5 + .5 * wing)); c = mix(c, f.rgb, f.a); }
        vec2 m = vec2(u / 34., (q.y + 2.2) / 9.);
        if (m.y < 1.) { vec4 t = texture2D(mid, vec2(m.x, max(m.y, .01))); c = mix(c, t.rgb, t.a); }
        c = mix(c, fog, smoothstep(34., 76., vD));
        gl_FragColor = vec4(c, 1.); 
        #include <colorspace_fragment>
      }`,
  });
  made[k].uniforms.fog.value.set(fog); return made[k];
}
