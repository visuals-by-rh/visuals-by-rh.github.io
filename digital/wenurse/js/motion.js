// Körper-Steuerung: Webcam -> MediaPipe Pose -> Spur (-1/0/1), Springen, Ducken.
// Alles läuft lokal im Browser, es wird kein Bild gespeichert oder verschickt.

const V = new URL('../vendor/mediapipe/', import.meta.url).href;
const NOSE = 0, SL = 11, SR = 12, WL = 15, WR = 16;

// Schwellen in Schulterbreiten (1 ≈ 40 cm)
export const T = {
  laneIn: 0.62, laneOut: 0.38,
  jump: 0.27, jumpReset: 0.12,
  duckIn: 0.52, duckOut: 0.34,
};

/** Reine Auswertung der Landmarken, ohne Kamera (dadurch testbar). */
export class MotionReader {
  constructor() { this.reset(); }

  reset() {
    this.base = null; this.hold = 0; this.samples = [];
    this.lane = 0; this.duck = false; this.airborne = false;
    this.x = this.y = null; this.last = 0; this.seenAt = 0;
    this.handsUp = 0; this.dx = 0; this.dy = 0; this.visible = false;
    this.hint = '';
  }

  recalibrate() { this.base = null; this.hold = 0; this.samples = []; this.lane = 0; this.duck = false; }

  /** lm: 33 Landmarken (0..1, ungespiegelt), t: Sekunden, aspect: Breite/Höhe. */
  update(lm, t, aspect) {
    const out = { jump: false };
    const dt = Math.min(0.2, Math.max(0.001, t - this.last)); this.last = t;
    const ok = lm && [SL, SR].every(i => (lm[i].visibility ?? 1) > 0.5);
    this.visible = !!ok;
    if (!ok) { this.handsUp = 0; this.hold = 0; this.samples = []; return out; }
    this.seenAt = t;

    // gespiegelt: eigene linke Seite = links im Bild
    const sx = (1 - (lm[SL].x + lm[SR].x) / 2) * aspect;
    const sy = (lm[SL].y + lm[SR].y) / 2;
    const width = Math.hypot((lm[SL].x - lm[SR].x) * aspect, lm[SL].y - lm[SR].y);
    const ema = (a, b, tau) => a === null ? b : a + (b - a) * (1 - Math.exp(-dt / tau));
    this.x = ema(this.x, sx, 0.045);
    this.y = ema(this.y, sy, 0.02);

    const up = [WL, WR].every(i => (lm[i].visibility ?? 1) > 0.4 && lm[i].y < lm[NOSE].y);
    this.handsUp = up ? this.handsUp + dt : 0;

    if (!this.base) { this.calibrate(sx, sy, width, aspect, dt); return out; }

    const b = this.base;
    this.dx = (this.x - b.x) / b.w;
    this.dy = (b.y - this.y) / b.w; // positiv = höher

    // Spur mit Hysterese, damit sie an der Grenze nicht flackert
    if (this.lane === 0) {
      if (this.dx < -T.laneIn) this.lane = -1; else if (this.dx > T.laneIn) this.lane = 1;
    } else {
      const d = this.dx * this.lane;
      if (d < -T.laneIn) this.lane = -this.lane; else if (d < T.laneOut) this.lane = 0;
    }

    if (!this.airborne && this.dy > T.jump) { this.airborne = true; this.duck = false; out.jump = true; }
    else if (this.airborne && this.dy < T.jumpReset) this.airborne = false;

    if (!this.duck && this.dy < -T.duckIn) this.duck = true;
    else if (this.duck && this.dy > -T.duckOut) this.duck = false;

    // langsames Nachführen, falls man etwas nach vorne oder hinten wandert
    if (Math.abs(this.dy) < 0.2 && !up) {
      b.y += (sy - b.y) * (1 - Math.exp(-dt / 4));
      b.w += (width - b.w) * (1 - Math.exp(-dt / 8));
    }
    return out;
  }

  calibrate(x, y, w, aspect, dt) {
    const c = x / aspect;
    this.hint =
      w > 0.42 ? 'Geh einen Schritt zurück' :
      w < 0.07 ? 'Komm etwas näher' :
      c < 0.36 ? 'Etwas nach rechts' :
      c > 0.64 ? 'Etwas nach links' :
      y < 0.2 ? 'Geh zurück oder kippe die Kamera nach oben' :
      y > 0.72 ? 'Kippe die Kamera etwas nach unten' : '';
    const s = this.samples;
    if (this.hint) { this.hold = 0; s.length = 0; return; }
    s.push([x, y, w]);
    const first = s[0];
    if (Math.hypot(x - first[0], y - first[1]) > w * 0.25) { s.length = 0; this.hold = 0; this.hint = 'Kurz still stehen'; return; }
    this.hold += dt;
    this.hint = 'Perfekt, kurz still stehen';
    if (this.hold >= 1.5) {
      const med = i => s.map(v => v[i]).sort((a, b) => a - b)[s.length >> 1];
      this.base = { x: med(0), y: med(1), w: med(2) };
      this.x = x; this.y = y;
    }
  }
}

export class MotionInput {
  constructor(video) { this.video = video; this.reader = new MotionReader(); this.lm = null; this.on = false; }

  /** Lädt die zwei grossen Dateien und meldet den Fortschritt in Bytes. */
  async download(onProgress) {
    const files = [['vision_wasm_internal.wasm', 13793926], ['pose_landmarker_lite.task', 5777746]];
    const total = files.reduce((a, f) => a + f[1], 0); let got = 0;
    onProgress(0, total);
    return Promise.all(files.map(async ([name, size]) => {
      const r = await fetch(V + name); if (!r.ok) throw new Error(name + ' ' + r.status);
      const data = [], reader = r.body.getReader();
      for (;;) { const { done, value } = await reader.read(); if (done) break; data.push(value); got += value.length; onProgress(Math.min(got, total), total); }
      const out = new Uint8Array(data.reduce((a, d) => a + d.length, 0)); let o = 0;
      for (const d of data) { out.set(d, o); o += d.length; }
      return out;
    }));
  }

  async start(onStatus, onProgress = () => {}) {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no camera api'), { name: 'NoCameraApi' });
    onStatus('Kamera wird gestartet …');
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 }, facingMode: 'user' },
    });
    this.video.srcObject = this.stream;
    this.stream.getVideoTracks()[0].addEventListener('ended', () => this.onEnded?.());
    await this.video.play();
    if (!this.pose) {
      onStatus('Bewegungserkennung wird geladen');
      const [{ PoseLandmarker }, [wasm, model]] = await Promise.all([import(V + 'vision_bundle.mjs'), this.download(onProgress)]);
      const wasmUrl = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
      const files = { wasmLoaderPath: V + 'vision_wasm_internal.js', wasmBinaryPath: wasmUrl };
      const make = delegate => PoseLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetBuffer: model.slice(), delegate },
        runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.5,
      });
      this.pose = await make('GPU').catch(e => { console.warn('GPU nicht verfügbar, nehme CPU', e); return make('CPU'); });
      URL.revokeObjectURL(wasmUrl);
    }
    this.on = true; this.lastTime = -1; this.stamp = 0;
    this.reader.reset();
  }

  stop() {
    this.on = false; this.lm = null;
    this.stream?.getTracks().forEach(t => t.stop());
    this.video.srcObject = null;
  }

  /** Einmal pro Frame aufrufen; wertet nur neue Kamerabilder aus. */
  poll() {
    const v = this.video;
    if (!this.on || v.readyState < 2 || v.currentTime === this.lastTime) return { jump: false };
    this.lastTime = v.currentTime;
    this.stamp = Math.max(this.stamp + 1, performance.now());
    const r = this.pose.detectForVideo(v, this.stamp);
    this.lm = r.landmarks[0] || null;
    return this.reader.update(this.lm, this.stamp / 1000, v.videoWidth / v.videoHeight);
  }

  /** Kameravorschau mit Spuren, Skelett und (nach dem Einmessen) Sprung-/Ducklinie. */
  draw(canvas) {
    const v = this.video, r = this.reader;
    if (!this.on || !v.videoWidth) return;
    const w = canvas.width, h = canvas.height, g = canvas.getContext('2d');
    const a = v.videoWidth / v.videoHeight, ca = w / h;
    const dw = a > ca ? h * a : w, dh = a > ca ? h : w / a, ox = (w - dw) / 2, oy = (h - dh) / 2;
    g.save(); g.translate(w, 0); g.scale(-1, 1); g.drawImage(v, ox, oy, dw, dh); g.restore();
    g.fillStyle = 'rgba(16,45,54,.28)'; g.fillRect(0, 0, w, h);
    const X = x => ox + x * dw, Y = y => oy + y * dh;
    if (r.base) {
      const l = X((r.base.x - T.laneIn * r.base.w) / a), rr = X((r.base.x + T.laneIn * r.base.w) / a);
      const zone = { '-1': [0, l], 0: [l, rr - l], 1: [rr, w - rr] }[r.lane];
      g.fillStyle = 'rgba(255,210,63,.38)'; g.fillRect(zone[0], 0, zone[1], h);
      g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = w / 200;
      for (const x of [l, rr]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      g.setLineDash([w / 40, w / 40]);
      for (const [d, c, on] of [[T.jump, '#7dffb8', r.airborne], [-T.duckIn, '#ff8a7a', r.duck]]) {
        const y = Y(r.base.y - d * r.base.w);
        g.strokeStyle = c; g.lineWidth = w / (on ? 60 : 160);
        g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
      }
      g.setLineDash([]);
    }
    if (this.lm) {
      const P = i => [X(1 - this.lm[i].x), Y(this.lm[i].y)], vis = i => (this.lm[i].visibility ?? 1) > 0.5;
      g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineWidth = w / 70;
      for (const [i, j] of [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]]) {
        if (!vis(i) || !vis(j)) continue;
        g.beginPath(); g.moveTo(...P(i)); g.lineTo(...P(j)); g.stroke();
      }
      const [nx, ny] = P(NOSE); g.lineWidth = w / 110; g.beginPath(); g.arc(nx, ny, w / 24, 0, 7); g.stroke();
    }
  }
}
