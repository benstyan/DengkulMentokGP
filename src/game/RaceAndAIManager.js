/* ============================================================================
   Dengkul Mentok GP — FASE 8 · RaceAndAIManager
   • Mode Free Roam + balap 3 putaran melawan 3–5 pembalap AI dari gapura.
   • AI: waypoint jalur utama + variasi lajur, penghindaran sederhana, gestur
     komedi, label nama & posisi melayang.
   • Power-up es teh / kopi saset (boost + aura + FOV + speed lines), bel
     klakson (cincin gelombang 3D), rintangan dinamis (ayam menyeberang).
   • Penanda diegetik: checkpoint bercahaya + bendera tikungan.
   • Progres lokal (localStorage): best lap, total, top speed, menang, statistik
     lucu, dan ghost rider semi-transparan.
   • Podium 1–2–3 + konfeti + kembang api kecil + kamera orbit.
   ============================================================================ */
import * as THREE from 'three/webgpu';

const LAPS = 3;
const STORE_KEY = 'dmgp_f11_save_v1';
const AI_NAMES = ['Budi', 'Slamet', 'Joko', 'Rudi', 'Tarno'];

function fmtTime(s) {
  if (!isFinite(s)) return '--:--.--';
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${String(m).padStart(2, '0')}:${r.toFixed(2).padStart(5, '0')}`;
}

export class RaceAndAIManager {
  constructor({ village, rig, game, physics, camera, arenaId = 'gang24' }) {
    this.v = village;
    this.rig = rig;
    this.game = game;
    this.physics = physics;
    this.camera = camera;
    this.arenaId = arenaId;
    this.humans = [];

    this.group = new THREE.Group();
    this.group.name = 'race-manager';

    this.state = 'roam';             // roam | countdown | racing | finished | podium
    this.laps = LAPS;
    this.lap = 0;
    this.checkpoint = 0;
    this.raceTime = 0;
    this.lapTime = 0;
    this.lapTimes = [];
    this.countdown = 0;
    this.aiCount = 4;

    this.ais = [];
    this.powerups = [];
    this.rings = [];
    this.ghosts = [];

    this.stats = { chicken: 0, puddle: 0, esteh: 0, bell: 0, horn: 0 };
    this.save = this._load();
    this.rec = this._record();

    this._t = 0;
    this._labelT = 0;
    this._ghostRec = [];
    this._ghostT = 0;
    this._lastT = 0;
    this._confettiT = 0;
  }

  /* ================================= BUILD ================================= */
  build() {
    this._buildMarkers();
    this._buildPowerups();
    this._buildGhost();
    this._buildPodium();
    this._buildConfetti();
    this._buildFireworks();
    this.v.group.add(this.group);
    this._spawnAIs(this.aiCount);
    this._applyRoamHud();
    return this;
  }

  /* ------------------------------ PENANDA 3D ------------------------------ */
  _buildMarkers() {
    const v = this.v;
    // checkpoint bercahaya (4 gerbang) + bendera segitiga di tikungan tajam
    const ringGeo = new THREE.TorusGeometry(1.75, 0.06, 6, 26);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x7fe4ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false
    });
    this.checkpointRings = [];
    for (let i = 1; i <= 4; i++) {
      const t = (i / 4) % 1;
      const s = v.samples[Math.floor(t * v.samples.length) % v.samples.length];
      const m = new THREE.Mesh(ringGeo, ringMat);
      m.position.set(s.x, s.y + 1.55, s.z);
      m.rotation.y = Math.atan2(s.nx, s.nz);
      m.rotation.x = Math.PI / 2;
      m.renderOrder = 3;
      this.group.add(m);
      this.checkpointRings.push({ mesh: m, t, s });
    }

    // bendera segitiga di tikungan tajam (kelengkungan besar)
    const flagMat = new THREE.MeshStandardMaterial({ color: 0xe23a2f, side: THREE.DoubleSide, roughness: 0.85 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xd8d4c4, roughness: 0.6, metalness: 0.3 });
    this.flags = [];
    const S = v.samples;
    const curv = [];
    for (let i = 0; i < S.length; i++) {
      const a = S[i], b = S[(i + 12) % S.length];
      curv.push({ i, c: Math.abs(a.tx * b.tz - a.tz * b.tx) });
    }
    curv.sort((p, q) => q.c - p.c);
    const picked = [];
    for (const c of curv) {
      if (picked.every((p) => Math.abs(p - c.i) > 60)) picked.push(c.i);
      if (picked.length >= 4) break;
    }
    for (const idx of picked) {
      const s = S[idx];
      const side = idx % 2 ? 1 : -1;
      const x = s.x + s.nx * side * (s.halfWidth + 0.6);
      const z = s.z + s.nz * side * (s.halfWidth + 0.6);
      const y = v.terrainY(x, z);
      const g = new THREE.Group();
      g.position.set(x, y, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 2.3, 6), poleMat);
      pole.position.y = 1.15;
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.46), flagMat);
      cloth.position.set(0.36, 2.05, 0);
      cloth.geometry.translate(0.35, 0, 0);
      g.add(pole, cloth);
      this.group.add(g);
      this.flags.push({ cloth, base: cloth.geometry.attributes.position.array.slice(), ph: Math.random() * 6 });
      if (v.addCollider) v.addCollider(x, z, 0.12, 0.12, 0, 1.6, 'rambu');
    }
  }

  /* ------------------------------ POWER-UP ------------------------------ */
  _buildPowerups() {
    const v = this.v;
    const spots = [0.06, 0.19, 0.33, 0.47, 0.62, 0.79];
    for (let i = 0; i < spots.length; i++) {
      const t = spots[i];
      const s = v.samples[Math.floor(t * v.samples.length) % v.samples.length];
      const lat = (i % 2 ? 1 : -1) * 0.9;
      const x = s.x + s.nx * lat, z = s.z + s.nz * lat;
      const g = new THREE.Group();
      g.position.set(x, v.getSurfaceAt(x, z).y + 0.55, z);

      const kopi = i % 2 === 1;
      const mat = new THREE.MeshStandardMaterial({
        color: kopi ? 0x8a5a2a : 0x3fa7e0,
        emissive: kopi ? 0xffa640 : 0x7fd4ff,
        emissiveIntensity: 2.2,
        roughness: 0.35,
        transparent: true,
        opacity: 0.95
      });
      let body;
      if (kopi) {
        // kopi saset: kantong kecil
        body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.05), mat);
      } else {
        // es teh: gelas + tutup + sedotan
        body = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.065, 0.22, 10), mat);
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 10), mat);
        lid.position.y = 0.12;
        const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 5),
          new THREE.MeshStandardMaterial({ color: 0xff5577, roughness: 0.5, emissive: 0x551122, emissiveIntensity: 1 }));
        straw.position.set(0.02, 0.2, 0);
        straw.rotation.z = 0.25;
        g.add(lid, straw);
      }
      g.add(body);
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.34, 18),
        new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.45, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = -0.48;
      g.add(halo);
      this.group.add(g);
      this.powerups.push({ group: g, x, z, t, kind: kopi ? 'kopi' : 'esteh', active: true, cool: 0, halo, body });
    }
  }

  /* -------------------------------- GHOST -------------------------------- */
  _buildGhost() {
    this.ghostProto = this._makeRiderMesh({ body: 0x8ad4ff, frame: 0xa8e8ff, helmet: 0xcfefff, ghost: true });
    this.ghost = this.ghostProto;
    this.ghost.visible = false;
    this.group.add(this.ghost);
    this.ghostData = this.rec.ghost || null;
    this.ghostIdx = 0;
    this.ghostOn = !!this.ghostData;
  }

  _setGhostVisible(on) {
    this.ghostOn = on && !!this.ghostData;
    this.ghost.visible = false;
  }

  /* ------------------------------- PODIUM ------------------------------- */
  _buildPodium() {
    const v = this.v;
    const s = v.samples[Math.floor(0.012 * v.samples.length)];
    const side = -1;
    const px = s.x + s.nx * side * (s.halfWidth + 1.4);
    const pz = s.z + s.nz * side * (s.halfWidth + 1.4);
    const py = v.terrainY(px, pz);
    const g = new THREE.Group();
    g.position.set(px, py, pz);
    g.rotation.y = Math.atan2(-s.nx, -s.nz);
    g.visible = false;
    const mk = (w, h, d, x, color) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.15 }));
      m.position.set(x, h / 2, 0);
      m.castShadow = true; m.receiveShadow = true;
      g.add(m);
      return m;
    };
    mk(1.5, 0.72, 1.2, 0, 0xd8d0b8);    // juara 1
    mk(1.3, 0.48, 1.2, -1.45, 0xb8bcc4); // juara 2
    mk(1.3, 0.3, 1.2, 1.45, 0xc79a68);   // juara 3
    // papan nama
    const tex = this._textTexture('PODIUM', '#c8231f', '#fff7e6', 256, 64);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.5),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
    board.position.set(0, 1.5, -0.62);
    g.add(board);
    this.podium = g;
    this.podiumSpots = [
      new THREE.Vector3(px, py + 0.72, pz),
      new THREE.Vector3(px - Math.cos(g.rotation.y) * 1.45, py + 0.48, pz + Math.sin(g.rotation.y) * 1.45),
      new THREE.Vector3(px + Math.cos(g.rotation.y) * 1.45, py + 0.3, pz - Math.sin(g.rotation.y) * 1.45)
    ];
    this.podiumCenter = new THREE.Vector3(px, py + 1.1, pz);
    this.group.add(g);
  }

  _buildConfetti() {
    const N = 90;
    const geo = new THREE.PlaneGeometry(0.08, 0.05);
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.95 });
    // warna per-instance lewat atribut warna sederhana (pakai 3 mesh berbeda agar aman)
    this.confetti = [];
    const cols = [0xff4d6d, 0xffd23f, 0x4dd2ff, 0x6dff9a, 0xffffff];
    for (let c = 0; c < cols.length; c++) {
      const count = Math.round(N / cols.length);
      const im = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: cols[c], side: THREE.DoubleSide, transparent: true, opacity: 0.95 }), count);
      im.frustumCulled = false;
      im.visible = false;
      this.group.add(im);
      const parts = [];
      for (let i = 0; i < count; i++) parts.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rot: 0, spin: 0, life: 0 });
      this.confetti.push({ mesh: im, parts });
    }
    this._confettiDummy = new THREE.Object3D();
    this.confettiActive = false;
  }

  _buildFireworks() {
    // 3 burst kembang api kecil (Points additive)
    this.fireworks = [];
    for (let k = 0; k < 3; k++) {
      const N = 26;
      const pos = new Float32Array(N * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        size: 0.16, color: [0xffd166, 0xff6b6b, 0x7fe4ff][k], transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, fog: false
      });
      const pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false; pts.visible = false;
      this.group.add(pts);
      this.fireworks.push({ points: pts, geo, mat, vel: new Float32Array(N * 3), life: 0, N });
    }
  }

  _burstFirework(i) {
    const fw = this.fireworks[i % this.fireworks.length];
    const c = this.podiumCenter;
    fw.points.position.set(c.x + (Math.random() - 0.5) * 4, c.y + 3.2 + Math.random() * 1.5, c.z + (Math.random() - 0.5) * 4);
    const pos = fw.geo.attributes.position.array;
    for (let k = 0; k < fw.N; k++) {
      pos[k * 3] = 0; pos[k * 3 + 1] = 0; pos[k * 3 + 2] = 0;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const sp = 1.4 + Math.random() * 1.5;
      fw.vel[k * 3] = Math.sin(ph) * Math.cos(th) * sp;
      fw.vel[k * 3 + 1] = Math.cos(ph) * sp;
      fw.vel[k * 3 + 2] = Math.sin(ph) * Math.sin(th) * sp;
    }
    fw.geo.attributes.position.needsUpdate = true;
    fw.life = 1.0;
    fw.mat.opacity = 0.95;
    fw.points.visible = true;
  }

  /* ================================ AI RIDER ================================ */
  _makeRiderMesh({ body = 0xd94f3a, frame = 0x2f7ad0, helmet = 0xf2f2ef, ghost = false }) {
    const g = new THREE.Group();
    const op = ghost ? 0.32 : 1;
    const mkMat = (color, rough = 0.7, metal = 0) => new THREE.MeshStandardMaterial({
      color, roughness: rough, metalness: metal, transparent: ghost, opacity: op, depthWrite: !ghost
    });
    const frameMat = mkMat(frame, 0.35, 0.7);
    const tyreMat = mkMat(0x17181c, 0.95);
    const skinMat = mkMat(0xc98a52, 0.75);
    const clothMat = mkMat(body, 0.85);
    const helmMat = mkMat(helmet, 0.4, 0.2);

    const tube = (r, len) => new THREE.CylinderGeometry(r, r, len, 6);
    const R = 0.26;
    for (const zz of [-0.48, 0.48]) {
      const w = new THREE.Mesh(new THREE.TorusGeometry(R, 0.05, 6, 14), tyreMat);
      w.rotation.y = Math.PI / 2;
      w.position.set(0, R, zz);
      w.castShadow = !ghost;
      g.add(w);
    }
    const bar = new THREE.Mesh(tube(0.02, 1.0), frameMat);
    bar.rotation.x = Math.PI / 2; bar.position.set(0, 0.5, 0);
    g.add(bar);
    const seatTube = new THREE.Mesh(tube(0.02, 0.42), frameMat);
    seatTube.position.set(0, 0.55, -0.16); seatTube.rotation.x = 0.25;
    g.add(seatTube);
    const fork = new THREE.Mesh(tube(0.018, 0.44), frameMat);
    fork.position.set(0, 0.5, 0.42); fork.rotation.x = -0.2;
    g.add(fork);
    const barStem = new THREE.Mesh(tube(0.014, 0.46), frameMat);
    barStem.rotation.z = Math.PI / 2; barStem.position.set(0, 0.72, 0.33);
    g.add(barStem);

    // badan pembalap (membungkuk)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 0.22), clothMat);
    torso.position.set(0, 1.02, -0.06); torso.rotation.x = 0.42;
    torso.castShadow = !ghost;
    g.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), skinMat);
    head.position.set(0, 1.31, 0.12);
    g.add(head);
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.132, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), helmMat);
    helm.position.set(0, 1.33, 0.12);
    g.add(helm);
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(tube(0.045, 0.5), skinMat);
      arm.position.set(sx * 0.16, 1.05, 0.14);
      arm.rotation.x = -0.9; arm.rotation.z = sx * 0.16;
      arm.userData.baseRotX = arm.rotation.x;
      g.add(arm);
      if (sx > 0) g.userData.armR = arm;
      const leg = new THREE.Mesh(tube(0.06, 0.62), clothMat);
      leg.position.set(sx * 0.11, 0.62, 0.02);
      leg.rotation.x = 0.5;
      g.add(leg);
    }
    return g;
  }

  _nameLabel(text) {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 64;
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = 'rgba(10,12,18,0.72)';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(6, 8, 244, 48, 16) : ctx.rect(6, 8, 244, 48);
    ctx.fill();
    ctx.fillStyle = '#ffe066';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 33);
    const tex = new THREE.CanvasTexture(cv);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(1.1, 0.28, 1);
    sp.renderOrder = 10;
    return { sprite: sp, tex, ctx, cv };
  }

  _setLabel(label, text) {
    if (label.text === text) return;
    label.text = text;
    const { ctx } = label;
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = 'rgba(10,12,18,0.72)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(6, 8, 244, 48, 16); else ctx.rect(6, 8, 244, 48);
    ctx.fill();
    ctx.fillStyle = '#ffe066';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 33);
    label.tex.needsUpdate = true;
  }

  _spawnAIs(n) {
    for (let i = 0; i < n; i++) {
      const cols = [[0xd94f3a, 0x2f7ad0], [0x3fa050, 0xd7a86a], [0x8a5ac2, 0xe0c060], [0xd7a03a, 0x2a2a33], [0x2f9aa0, 0xd94f8a]];
      const [body, frame] = cols[i % cols.length];
      const mesh = this._makeRiderMesh({ body, frame, helmet: 0xffffff });
      mesh.visible = false;
      this.group.add(mesh);
      const label = this._nameLabel(AI_NAMES[i % AI_NAMES.length]);
      label.sprite.visible = false;
      this.group.add(label.sprite);
      this.ais.push({
        name: AI_NAMES[i % AI_NAMES.length], mesh, label,
        t: 0, lap: 0, lane: (i - (n - 1) / 2) * 0.55,
        lanePhase: Math.random() * 6, speed: 6.2 + i * 0.22,
        baseSpeed: 6.0 + i * 0.25, wobble: 0, stun: 0, active: false, finished: false,
        finishTime: 0, rank: i + 2
      });
    }
  }

  /* =============================== RACE FLOW =============================== */
  startRace(laps = LAPS) {
    this.laps = laps;
    this.lap = 0;
    this.checkpoint = 0;
    this.raceTime = 0;
    this.lapTime = 0;
    this.lapTimes = [];
    this.state = 'countdown';
    this.countdown = 3.2;
    this.stats = { chicken: 0, puddle: 0, esteh: 0, bell: 0, horn: 0 };
    this.rig.cheer = 0;
    this.playerPodium = -1;
    for (const a of this.ais) { a.podium = false; a.cheer = 0; }
    this._ghostRec = [];
    this._ghostT = 0;
    this.ghostIdx = 0;
    this.ghost.visible = false;
    this.podium.visible = false;
    this.confettiActive = false;
    for (const c of this.confetti) c.mesh.visible = false;

    // grid start: pemain di tengah belakang, AI berbaris
    const startT = 0.002;
    this.game.placeAt(startT, 0);
    // Fase 11: grid untuk pemain tambahan (split-screen / HP QR)
    if (this.humans.length > 1) {
      for (let i = 1; i < this.humans.length; i++) {
        const h = this.humans[i];
        h._t = startT; h._lap = 0;
        if (h.game) h.game.placeAt(startT, (i % 2 ? 1 : -1) * (0.45 + i * 0.25));
      }
    }
    const n = this.ais.length;
    for (let i = 0; i < n; i++) {
      const a = this.ais[i];
      a.active = true; a.finished = false; a.lap = 0; a.finishTime = 0; a.stun = 0;
      // mulai SEDIKIT di belakang garis start TAPI tanpa membungkus t → tidak dapat
      // putaran gratis saat t menyeberang 0.999 → 0.000 di frame pertama
      a.t = (startT + 0.004 + i * 0.003) % 1;
      a.prevT = a.t;
      a.lane = (i % 2 === 0 ? 1 : -1) * (0.7 + (i >> 1) * 0.75);
      a.mesh.visible = true;
      a.label.sprite.visible = true;
    }
    this._applyPositions();
    this.game.raceActive = true;
    this.game.boostMeter = 1;
    this.game.toast(`${this._L('toast.readyPre', 'Siap! 3 putaran melawan')} ${n} ${this._L('toast.readyPost', 'pembalap AI')}`, 1600);
    this._updateRaceHud();
  }

  stopRace() {
    this.state = 'roam';
    this.game.raceActive = false;
    if (this.game && this.game.setCameraMode) this.game.setCameraMode('chase');
    for (const a of this.ais) { a.active = false; a.mesh.visible = false; a.label.sprite.visible = false; }
    this.podium.visible = false;
    this.confettiActive = false;
    for (const c of this.confetti) c.mesh.visible = false;
    this.game.toast(`${this._L('hud.freeroam', 'FREE ROAM')} — ${this._L('toast.roam', 'keliling kampung bebas')}`, 1400);
    this._applyRoamHud();
  }

  finishRace() {
    this.state = 'finished';
    this.game.raceActive = false;
    const total = this.raceTime;
    const best = Math.min(...this.lapTimes, Infinity);
    this.rec.totalTime = this.rec.totalTime ? Math.min(this.rec.totalTime, total) : total;
    if (isFinite(best)) this.rec.bestLap = this.rec.bestLap ? Math.min(this.rec.bestLap, best) : best;
    this.rec.topSpeed = Math.max(this.rec.topSpeed || 0, this.game.topSpeed);
    const podiumPos = this.standings().findIndex((r) => r.you);
    if (podiumPos === 0) this.rec.wins = (this.rec.wins || 0) + 1;
    this.rec.stats = this.rec.stats || {};
    for (const k in this.stats) this.rec.stats[k] = (this.rec.stats[k] || 0) + this.stats[k];
    // simpan ghost lap terbaik
    if (this._ghostRec.length > 4) {
      const rec = this._ghostRec.map((p) => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100, Math.round(p[2] * 100) / 100, Math.round(p[3] * 1000) / 1000]);
      if (!this.rec.ghostTime || best <= (this.rec.bestLap || Infinity)) {
        this.rec.ghost = rec;
        this.rec.ghostTime = best;
      }
    }
    this._persist();
    this._showPodium();
    this._updateRaceHud();
  }

  /* ------------------------------- PODIUM ------------------------------- */
  _showPodium() {
    const order = this.standings();
    this.podium.visible = true;
    this.confettiActive = true;
    const c = this.podiumCenter;
    this.playerPodium = -1;
    for (let i = 0; i < 3; i++) {
      const winner = order[i];
      if (!winner) continue;
      const spot = this.podiumSpots[i];
      if (winner.you) {
        // pembalap manusia naik podium: pindahkan rig, hadap kamera, lalu melambai
        this.playerPodium = i;
        this.game.pos.x = spot.x; this.game.pos.z = spot.z;
        this.game.yaw = this.podium.rotation.y + Math.PI;
        this.game.speed = 0; this.game.vy = 0; this.game.airY = 0; this.game.lean = 0;
        this.game.wheelie = 0; this.game.stumble = 0;
        this.rig.group.position.set(spot.x, spot.y, spot.z);
        this.rig.group.rotation.set(0, this.game.yaw, 0);
        this.rig.cheer = 1;
        this.rig.panic = 0;
        continue;
      }
      const mesh = winner.ai.mesh;
      mesh.position.set(spot.x, spot.y, spot.z);
      mesh.rotation.set(0, this.podium.rotation.y + Math.PI, 0);
      mesh.visible = true;
      winner.ai.podium = true;
      winner.ai.cheer = i === 0 ? 1 : 0;
    }
    this.game.camMode = 'cinematic';      // kamera orbit podium dipegang _updatePodium
    // konfeti di puncak podium
    for (const c2 of this.confetti) {
      c2.mesh.visible = true;
      for (const p of c2.parts) {
        p.x = c.x + (Math.random() - 0.5) * 3;
        p.y = c.y + 3.4 + Math.random() * 1.2;
        p.z = c.z + (Math.random() - 0.5) * 3;
        p.vx = (Math.random() - 0.5) * 0.7;
        p.vy = -0.6 - Math.random() * 0.7;
        p.vz = (Math.random() - 0.5) * 0.7;
        p.rot = Math.random() * 6; p.spin = (Math.random() - 0.5) * 8;
        p.life = 3.2 + Math.random() * 2.5;
      }
    }
    this.state = 'podium';
    this._fireworkT = 0;
    this.podiumCamT = 0;
    // Fase 9: suara sorak + layar hasil
    this._sfx('cheer', 1, this.podiumCenter.x, this.podiumCenter.z);
    const win = this.standings()[0];
    this._say(win && win.you ? 'finishWin' : 'finishLose');
    const ui = this.game && this.game.app && this.game.app.ui;
    if (ui && ui.showResults) setTimeout(() => ui.showResults(this), 1800);
    const posYou = this.standings().findIndex((r) => r.you) + 1;
    this.game.toast(this.standings()[0].you ? this._L('toast.winner', '🏆 JUARA 1! Kamu juara kampung!')
      : `${this._L('toast.finishPos', 'Finish! Posisi')} ${posYou}`, 3200);
  }

  /* ================================ UPDATE ================================ */
  update(dt, t) {
    this._t = t;
    if (this.game.frozen) return;

    /* ---- power-up ---- */
    for (const p of this.powerups) {
      if (!p.active) {
        p.cool -= dt;
        if (p.cool <= 0) { p.active = true; p.group.visible = true; }
        continue;
      }
      p.group.rotation.y += dt * 1.8;
      p.group.position.y += Math.sin(t * 3 + p.x) * 0.0015;
      p.halo.material.opacity = 0.35 + Math.sin(t * 4 + p.x) * 0.15;
      const d = Math.hypot(this.game.pos.x - p.x, this.game.pos.z - p.z);
      if (d < 0.95) {
        p.active = false; p.cool = 9; p.group.visible = false;
        this.stats.esteh++;
        this.game.boostMeter = Math.min(1, this.game.boostMeter + 0.6);
        this.game.boostT = Math.max(this.game.boostT, p.kind === 'kopi' ? 3.4 : 2.6);
        this.game.speed = Math.min(16, this.game.speed + (p.kind === 'kopi' ? 3.4 : 2.6));
        this.game.toast(p.kind === 'kopi' ? this._L('toast.kopi', '☕ Kopi saset! Boost!') : this._L('toast.esteh', '🧋 Es teh! Boost!'), 1100);
        this._sfx('pickup', 0.9, p.x, p.z);
      }
    }

    /* ---- cincin gelombang bel ---- */
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const k = 1 - r.life / 0.7;
      r.mesh.scale.setScalar(0.3 + k * 3.6);
      r.mesh.material.opacity = Math.max(0, 0.7 * (1 - k));
      r.mesh.rotation.z += dt * 1.5;
      if (r.life <= 0) { this.group.remove(r.mesh); r.mesh.geometry.dispose(); r.mesh.material.dispose(); this.rings.splice(i, 1); }
    }

    /* ---- bendera berkibar ---- */
    for (const f of this.flags) {
      const pos = f.cloth.geometry.attributes.position;
      const base = f.base;
      for (let i = 0; i < pos.count; i++) {
        const bx = base[i * 3], by = base[i * 3 + 1];
        pos.setZ(i, Math.sin(bx * 5 + t * 5.5 + f.ph) * 0.09 * (bx + 0.35));
        pos.setY(i, by + Math.sin(bx * 3 + t * 4) * 0.03);
      }
      pos.needsUpdate = true;
    }
    // checkpoint berdenyut
    for (let i = 0; i < this.checkpointRings.length; i++) {
      const c = this.checkpointRings[i];
      const pulse = 0.42 + Math.sin(t * 2.6 + i * 1.3) * 0.16;
      c.mesh.material.opacity = c.mesh.material.opacity; // shared material
      c.mesh.scale.setScalar(1 + Math.sin(t * 2.2 + i) * 0.02);
      if (i === 0) c.mesh.material.opacity = pulse;
    }

    /* ---- AI ---- */
    for (const a of this.ais) {
      if (!a.active) continue;
      if (a.stun > 0) { a.stun -= dt; a.speed *= (1 - 1.8 * dt); }
      else {
        // kecepatan bervariasi + sedikit rubber-band agar seru
        const base = a.baseSpeed + Math.sin(t * 0.7 + a.lanePhase) * 0.8;
        a.speed += (base - a.speed) * Math.min(1, dt * 1.5);
      }
      if (a.finished) { a.speed *= 0.92; }
      const dT = (a.speed * dt) / this.v.length;
      a.t = (a.t + dT) % 1;
      // lane: variasi + penghindaran pemain/AI lain
      a.lane += Math.sin(t * 0.6 + a.lanePhase) * dt * 0.25;
      a.lane = THREE.MathUtils.clamp(a.lane, -1.9, 1.9);
      const s = this.v.samples[Math.floor(a.t * this.v.samples.length) % this.v.samples.length];
      // penghindaran sederhana: kalau pemain sangat dekat di depan → geser lajur
      const px = this.game.pos.x - s.x, pz = this.game.pos.z - s.z;
      const along = px * s.tx + pz * s.tz;
      const side = px * s.nx + pz * s.nz;
      if (along > 0 && along < 2.6 && Math.abs(side) < 0.9) {
        a.lane += (side > 0 ? -1 : 1) * dt * 2.6;
      }
      // gestur komedi: goyang saat lengah
      a.wobble = Math.sin(t * 3.1 + a.lanePhase * 3) * 0.07;
      if (!a.podium) {
        const x = s.x + s.nx * a.lane, z = s.z + s.nz * a.lane;
        const y = this.v._roadY(a.t);
        a.mesh.position.set(x, y, z);
        a.mesh.rotation.set(0, Math.atan2(s.tx, s.tz), a.wobble - a.lane * 0.12);
        a.label.sprite.position.set(x, y + 1.75, z);
        // Fase 9: klakson AI sesekali saat dekat pemain
        if (this.state === 'racing') {
          if (a.hornT === undefined) a.hornT = 3 + Math.random() * 6;
          a.hornT -= dt;
          if (a.hornT <= 0) {
            a.hornT = 6 + Math.random() * 8;
            if (Math.hypot(x - this.game.pos.x, z - this.game.pos.z) < 22) this._sfx('horn', 0.5, x, z);
          }
        }
      }
      if (!a.finished && a.t < 0.02 && a.lap >= 0) { /* wrap ditangani di _updateLapAI */ }
      a.label.sprite.visible = this.state === 'racing' && !a.podium;
    }
    this._updateLapAI();

    /* ---- podium: konfeti, kembang api, kamera orbit ---- */
    if (this.state === 'podium') this._updatePodium(dt, t);

    /* ---- ghost ---- */
    this._updateGhost(dt, t);

    /* ---- HUD balap ---- */
    if (this.state === 'racing' || this.state === 'countdown') this._updateRaceHud();
  }

  /* ------------------------------ LAP LOGIC ------------------------------ */
  _updateLapAI() {
    for (const a of this.ais) {
      if (!a.active || a.finished) continue;
      if (a.prevT !== undefined && a.prevT > 0.85 && a.t < 0.15) {
        a.lap++;
        if (a.lap >= this.laps) { a.finished = true; a.finishTime = this.raceTime + (1 - a.t) * 0.0; }
      }
      a.prevT = a.t;
    }
  }

  /* ------------------------------- STANDINGS ------------------------------- */
  progressOf(r) {
    return (r.lap || 0) + (r.t || 0);
  }

  standings() {
    const playerDone = this.state === 'podium' || this.state === 'finished';
    const list = [];
    const humans = (this.humans && this.humans.length) ? this.humans : [{ slot: 0, game: this.game, user: true }];
    for (const h of humans) {
      const slot = h.slot !== undefined ? h.slot : 0;
      const primary = slot === 0;
      list.push({
        you: primary, human: true, playerIndex: slot,
        lap: primary ? this.lap : (h._lap || 0),
        t: primary ? (this._playerT || 0) : (h._t || 0),
        name: primary ? 'KAMU' : (h.name || ('P' + (slot + 1))),
        finished: primary ? playerDone : !!h.finished,
        finishTime: primary ? (playerDone ? this.raceTime : 0) : (h.finishTime || 0)
      });
    }
    for (const a of this.ais) list.push({ you: false, ai: a, lap: a.lap, t: a.t, name: a.name, finished: a.finished });
    // yang sudah finish berurutan waktu
    list.sort((p, q) => {
      if (p.finished && q.finished) return (p.ai.finishTime || 0) - (q.ai.finishTime || 0);
      if (p.finished) return -1;
      if (q.finished) return 1;
      return this.progressOf(q) - this.progressOf(p);
    });
    return list;
  }

  /* -------------------------------- EVENTS -------------------------------- */
  onBell(x, z) {
    this.stats.bell++;
    // cincin gelombang visual 3D
    const geo = new THREE.RingGeometry(0.4, 0.5, 26);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.7, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, 0.9, z);
    m.rotation.x = -Math.PI / 2;
    this.group.add(m);
    this.rings.push({ mesh: m, life: 0.7 });
    // lawan AI kaget dalam radius 14 m
    let hit = 0;
    for (const a of this.ais) {
      if (!a.active) continue;
      const s = this.v.samples[Math.floor(a.t * this.v.samples.length) % this.v.samples.length];
      const ax = s.x + s.nx * a.lane, az = s.z + s.nz * a.lane;
      const d = Math.hypot(ax - x, az - z);
      if (d < 14) {
        a.stun = 0.9;
        a.speed *= 0.6;
        a.wobble = 0.35;
        hit++;
      }
    }
    // NPC menoleh kaget + ayam kabur
    let scared = 0;
    const npc = this.v.npcManager;
    if (npc) {
      for (const n of npc.npcs) {
        if (Math.hypot(n.x - x, n.z - z) < 16) { n.react = 1.4; n.jump = 0.35; scared++; }
      }
      for (const an of npc.animals) {
        if (an.kind !== 'ayam') continue;
        if (Math.hypot(an.x - x, an.z - z) < 16) {
          if (an.flee <= 0) npc._spawnFeathers(an.x, an.y, an.z, 2);
          an.flee = 1.4; an.x += (an.x - x) * 0.05; an.z += (an.z - z) * 0.05;
          this.stats.chicken++; scared++;
        }
      }
    }
    return { ai: hit, npc: scared };
  }

  /** Dipanggil tiap frame oleh GameController._updateHud (ringan). */
  _applyRoamHud() {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('gh-lap', this._L('hud.freeroam', 'FREE ROAM'));
    set('gh-pos', '—');
    set('gh-time', fmtTime(0));
  }

  _updateRaceHud() {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    if (this.state === 'countdown') {
      const c = Math.ceil(this.countdown);
      set('gh-lap', c > 0 ? `${this._L('hud.start', 'START')} ${c}` : this._L('hud.go', 'GO!'));
    } else if (this.state === 'racing') {
      set('gh-lap', `${this._L('hud.lap', 'Putaran')} ${Math.min(this.laps, this.lap + 1)}/${this.laps}`);
    } else {
      set('gh-lap', this._L('hud.finish', 'FINISH'));
    }
    const order = this.standings();
    const pos = order.findIndex((r) => r.you) + 1;
    set('gh-pos', `P${pos}/${order.length}`);
    set('gh-time', fmtTime(this.raceTime));
    set('gh-best', `${this._L('hud.best', 'Rekor')} ${fmtTime(this.rec.bestLap || Infinity)}`);
  }

  _persist() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(this.save)); } catch (e) { /* ignore */ }
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        if (data && data.records) return data;
        if (data && (data.bestLap !== undefined)) return { records: { gang24: data } };
      }
    } catch (e) { /* ignore */ }
    return { records: {} };
  }

  /** Rekor terpisah per arena (best lap, total time, top speed, wins, ghost). */
  _record() {
    if (!this.save.records[this.arenaId]) {
      this.save.records[this.arenaId] = { bestLap: 0, totalTime: 0, topSpeed: 0, wins: 0, stats: {}, ghost: null, ghostTime: 0 };
    }
    return this.save.records[this.arenaId];
  }

  /** Daftarkan semua pemain manusia (split-screen / HP QR) untuk standings. */
  setHumans(players) {
    this.humans = Array.isArray(players) ? players : [];
    for (const h of this.humans) { if (h._t === undefined) h._t = 0; if (h._lap === undefined) h._lap = 0; }
  }

  /* ------------------------------- PODIUM FX ------------------------------- */
  _updatePodium(dt, t) {
    const dummy = this._confettiDummy;
    for (const c of this.confetti) {
      for (let i = 0; i < c.parts.length; i++) {
        const p = c.parts[i];
        if (p.life <= 0) { dummy.scale.setScalar(0.0001); dummy.updateMatrix(); c.mesh.setMatrixAt(i, dummy.matrix); continue; }
        p.life -= dt;
        p.vy -= 1.2 * dt;
        p.x += (p.vx + Math.sin(t * 3 + i) * 0.3) * dt;
        p.y += p.vy * dt;
        p.z += (p.vz + Math.cos(t * 2.6 + i) * 0.3) * dt;
        p.rot += p.spin * dt;
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.rot, p.rot * 1.3, p.rot * 0.7);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        c.mesh.setMatrixAt(i, dummy.matrix);
      }
      c.mesh.instanceMatrix.needsUpdate = true;
    }
    // kembang api berkala
    this._fireworkT -= dt;
    if (this._fireworkT <= 0) { this._fireworkT = 0.9 + Math.random() * 0.8; this._burstFirework(Math.floor(Math.random() * 3)); }
    for (const fw of this.fireworks) {
      if (fw.life <= 0) continue;
      fw.life -= dt;
      const pos = fw.geo.attributes.position.array;
      for (let k = 0; k < fw.N; k++) {
        fw.vel[k * 3 + 1] -= 2.4 * dt;
        pos[k * 3] += fw.vel[k * 3] * dt;
        pos[k * 3 + 1] += fw.vel[k * 3 + 1] * dt;
        pos[k * 3 + 2] += fw.vel[k * 3 + 2] * dt;
      }
      fw.geo.attributes.position.needsUpdate = true;
      fw.mat.opacity = Math.max(0, fw.life);
      if (fw.life <= 0) fw.points.visible = false;
    }
    // kamera orbit podium
    this.podiumCamT += dt;
    const cam = this.camera;
    const c = this.podiumCenter;
    const a = this.podiumCamT * 0.45 + 0.6;
    const r = 5.4;
    cam.position.set(c.x + Math.cos(a) * r, c.y + 1.5 + Math.sin(a * 0.7) * 0.3, c.z + Math.sin(a) * r);
    cam.lookAt(c.x, c.y + 0.55, c.z);
    if (Math.abs(cam.fov - 48) > 0.1) { cam.fov += (48 - cam.fov) * Math.min(1, dt * 3); cam.updateProjectionMatrix(); }
    // ritual menang: pemenang melambai, yang lain ikut senang
    for (let i = 0; i < Math.min(3, this.ais.length); i++) {
      const a = this.ais[i];
      if (!a.podium) continue;
      const arm = a.mesh.userData.armR;
      if (!arm) continue;
      const up = a.cheer ? 1 : 0.35;
      arm.rotation.x = up > 0.5 ? -2.4 : arm.userData.baseRotX;
      arm.rotation.z = -0.25 + Math.sin(t * 9 + i) * 0.75 * up;
    }
  }

  /* --------------------------------- GHOST --------------------------------- */
  _updateGhost(dt, t) {
    if (!this.ghostOn || !this.ghostData || this.state !== 'racing') { this.ghost.visible = false; return; }
    // cari sampel ghost terdekat dengan waktu balap sekarang
    const rec = this.ghostData;
    while (this.ghostIdx < rec.length - 1 && rec[this.ghostIdx][0] < this.raceTime) this.ghostIdx++;
    const p = rec[Math.min(this.ghostIdx, rec.length - 1)];
    if (!p) { this.ghost.visible = false; return; }
    this.ghost.visible = true;
    this.ghost.position.set(p[1], p[2] + 0.02, p[3]);
    this.ghost.rotation.y = p[4];
  }

  /* ---------------------- HOOK DARI GAMECONTROLLER ---------------------- */
  /** Dipanggil tiap frame sebelum/ sesudah GameController.update. */
  tick(dt) {
    if (this.state === 'countdown') {
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.state = 'racing';
        this.game.toast('GO! 🚴', 900);
      }
    } else if (this.state === 'racing') {
      this.raceTime += dt;
      this.lapTime += dt;
      // progres pemain dari lintasan terdekat
      const near = this.v._nearest(this.game.pos.x, this.game.pos.z, 22);
      const t = near ? near.sample.t : this._lastT;
      this._playerT = t;
      // Fase 11: progres semua pemain manusia untuk standings split-screen
      if (this.humans.length > 1) {
        for (let i = 1; i < this.humans.length; i++) {
          const h = this.humans[i];
          if (!h.game) continue;
          const nh = this.v._nearest(h.game.pos.x, h.game.pos.z, 22);
          const ht = nh ? nh.sample.t : (h._t || 0);
          if (h._t !== undefined && h._t > 0.85 && ht < 0.15) h._lap = (h._lap || 0) + 1;
          h._t = ht;
        }
      }
      // deteksi putaran: melewati garis start (t turun dari >0.8 ke <0.2)
      if (this._lastT > 0.8 && t < 0.2) {
        this.lap++;
        this.lapTimes.push(this.lapTime);
        this.lapTime = 0;
        this.rec.bestLap = this.rec.bestLap ? Math.min(this.rec.bestLap, this.lapTimes[this.lapTimes.length - 1]) : this.lapTimes[0];
        if (this.lap >= this.laps) { this.finishRace(); return; }
        this.game.toast(`${this._L('hud.lap', 'Putaran')} ${this.lap + 1}/${this.laps} — ${fmtTime(this.lapTimes[this.lapTimes.length - 1])}`, 1400);
      }
      this._lastT = t;
      // rekam ghost lap terbaik (10 Hz)
      this._ghostT -= dt;
      if (this._ghostT <= 0 && this.lap === 0) {
        this._ghostT = 0.1;
        this._ghostRec.push([this.raceTime, this.game.pos.x, this.rig.group.position.y, this.game.pos.z, this.game.yaw]);
      }
      // ayam menyeberang: ayam dekat lintasan lari menyeberang saat pemain mendekat
      const npc = this.v.npcManager;
      if (npc) {
        for (const an of npc.animals) {
          if (an.kind !== 'ayam' || an.flee > 0) continue;
          const dx = an.x - this.game.pos.x, dz = an.z - this.game.pos.z;
          if (dx * dx + dz * dz < 9) {
            an.flee = 1.1; this.stats.chicken++;
            npc._spawnFeathers(an.x, an.y, an.z, 2);
            this._sfx('cluck', 0.9, an.x, an.z);
            this._say('chicken');
          }
        }
      }
      // komentator: lewat Warung Madura & posisi menyalip
      if (near && near.sample.zone === 'warung' && this._zonePrev !== 'warung') {
        this._say('warung');
      }
      this._zonePrev = near ? near.sample.zone : null;
      const myRank = this.standings().findIndex((r) => r.you);
      if (this._rankPrev !== undefined && myRank < this._rankPrev) this._say('overtake');
      this._rankPrev = myRank;
    }
  }

  /* --------------------- FASE 9: HOOK AUDIO & KOMENTATOR --------------------- */
  _L(key, fallback) {
    const ui = this.game && this.game.app && this.game.app.ui;
    return ui && ui.t ? ui.t(key) : (fallback || key);
  }

  _sfx(name, volume = 1, x = null, z = null) {
    const a = this.game && this.game.app && this.game.app.audio;
    if (!a || !a.ready) return;
    a.play(name, {
      x: x === null ? this.game.pos.x : x,
      y: 1.0,
      z: z === null ? this.game.pos.z : z,
      volume
    });
  }

  _say(key) {
    const ui = this.game && this.game.app && this.game.app.ui;
    if (ui) ui.comment(key);
  }

  /* ----------------------------- UI HOOKS ----------------------------- */
  _textTexture(text, bg, fg, w = 256, h = 64) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = fg; ctx.font = `bold ${Math.round(h * 0.5)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2);
    return new THREE.CanvasTexture(c);
  }

  _applyPositions() {
    // letakkan AI di grid start
    for (const a of this.ais) {
      const s = this.v.samples[Math.floor(a.t * this.v.samples.length) % this.v.samples.length];
      const x = s.x + s.nx * a.lane, z = s.z + s.nz * a.lane;
      a.mesh.position.set(x, this.v._roadY(a.t), z);
      a.mesh.rotation.y = Math.atan2(s.tx, s.tz);
      a.label.sprite.position.set(x, this.v._roadY(a.t) + 1.75, z);
      a.prevT = a.t;
    }
  }
}
