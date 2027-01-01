/* ============================================================================
   Dengkul Mentok GP — FASE 7 · PlayerAndBikeRig (ringkas)
   Orang dewasa (proporsi komedi) di atas sepeda anak.

   KONVENSI: depan = +Z, kanan = +X, atas = +Y  (sama dengan arah rig berjalan)
   • IK 2-tulang: kaki menempel tepat di pedal, lengan ke grip setang
   • rangka baja cat metalik + las berkarat, jok sintetis, velg krom, tapak gerigi
   • rantai berjalan (scroll UV), gear & crank berputar, reflektor, bel
   • keranjang + rumbai + roda bantu + stiker (dari config)
   • ekspresi dinamis (fokus/nyengir/panik), keringat, kedip, debu lutut
   ============================================================================ */
import * as THREE from 'three/webgpu';

const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _e = new THREE.Euler();

/** Tempatkan batang (geometri tinggi 1, sumbu Y) dari titik a ke b. */
function bone(mesh, a, b) {
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  _c.copy(b).sub(a);
  const len = _c.length() || 1e-4;
  mesh.scale.set(1, len, 1);
  mesh.quaternion.setFromUnitVectors(UP, _c.normalize());
}

/** Tekstur canvas kecil (repeat-able). */
function tex(w, h, draw, rx = 1, ry = rx) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}

/* Ukuran utama (meter) — dipakai bersama oleh build & IK */
const R = 0.26;            // jari-jari roda
const BB = { y: 0.27, z: -0.06 };   // bottom bracket (poros pedal)
const CR = 0.085;          // panjang crank
const HUB_R = { y: R, z: -0.50 };
const HUB_F = { y: R, z: 0.50 };
const GRIP = { x: 0.21, y: 0.645, z: 0.315 };
const SEAT = { y: 0.72, z: -0.14 };

export class PlayerAndBikeRig {
  constructor({ village, library, config = {}, slot = 0 }) {
    this.v = village;
    this.library = library;
    this.slot = slot;
    this.cfg = Object.assign({
      skin: 'skin_sawo',       // skin_sawo | skin_dark | skin_langsat | skin_bule
      shirt: 'kaos',           // kaos | jersey | batik
      bottom: 'pendek',        // pendek | sarung
      hat: 'helm',             // helm | topi | peci | none | caping | hijab
      hatColor: 0xd93a2a,
      frameColor: 0x1f6fd0,
      basket: true,
      basketType: 'plastik',   // plastik | rotan
      tassels: true,
      trainingWheels: true,
      sticker: true,
      sandal: 0xd94f3a,
      /* --- Fase 11: aksesori & postur karakter --- */
      bodyScale: 1, belly: false, towel: false, gloves: false,
      sunglasses: false, mustache: false, greyHair: false,
      shoppingBag: false, basketItemsEsteh: false, hatBack: false
    }, config);
    this.group = new THREE.Group();
    this.group.name = 'player-rig';
    this.progress = 0;
    this.speed = 0;
    this.targetSpeed = 5.2;
    this.pedalAngle = 0;
    this.steer = 0;
    this.lean = 0;
    this.boost = 0;
    this.expression = '';
    this.panic = 0;
    this._blink = 2;
    this._ring = 0;
    this._bump = 0; this._bumpV = 0;
    this._t = 0;
    this.autoPilot = true;
    this.mats = {};
    /* --- Fase 8: dikendalikan GameController (fisika bebas) --- */
    this.manual = false;
    this.wheelie = 0;      // 0..1 angkat roda depan
    this.airLift = 0;      // tinggi lompatan (m)
    this.stumble = 0;      // 0..1 efek terpental lucu
    this.cheer = 0;        // 1 = melambai di podium (Fase 8)
    this.povHide = false;  // sembunyikan kepala saat kamera orang pertama
  }

  /** Fase 9: bangun ulang rig dengan konfigurasi kustom (dipakai panel kustomisasi). */
  rebuild(config = {}) {
    Object.assign(this.cfg, config);
    // Buang mesh lama dengan rapi: dispose geometry (buffer GPU) agar tidak bocor.
    // Material bisa berasal dari library bersama → hanya geometry yang di-dispose.
    for (const c of [...this.group.children]) {
      if (c.traverse) c.traverse((o) => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
      else if (c.geometry && c.geometry.dispose) c.geometry.dispose();
      this.group.remove(c);
    }
    this.build();
    return this;
  }

  /* ================================= BUILD ================================= */
  build() {
    const v = this.v;
    const treadMap = tex(64, 32, (g, w, h) => {
      g.fillStyle = '#1a1b1f'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#3a3c42';
      for (let x = -h; x < w; x += 8) {
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 4, 0); g.lineTo(x + 4 + h, h); g.lineTo(x + h, h); g.closePath(); g.fill();
      }
    }, 14, 2);
    const saddleMap = tex(64, 64, (g, w, h) => {
      g.fillStyle = '#241a14'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,235,205,0.10)';
      for (let y = 4; y < h; y += 8) for (let x = (y / 8 % 2) * 4; x < w; x += 8) { g.beginPath(); g.arc(x, y, 1.6, 0, 6.3); g.fill(); }
    }, 3, 2);

    this.mat = {
      frame: new THREE.MeshStandardMaterial({ color: this.cfg.frameColor, metalness: 0.82, roughness: 0.3 }),
      rust: new THREE.MeshStandardMaterial({ color: 0x7a4a26, metalness: 0.35, roughness: 0.92 }),
      chrome: v._mat('chrome_rim'),
      steel: new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.9, roughness: 0.34 }),
      rubber: new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.95, bumpMap: treadMap, bumpScale: 0.035 }),
      grip: new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: 0.9, bumpMap: treadMap, bumpScale: 0.02 }),
      seat: new THREE.MeshStandardMaterial({ color: 0xffffff, map: saddleMap, roughness: 0.66 }),
      skin: this._skinMat(),
      shirt: this._clothMat(),
      bottom: this._bottomMat(),
      sandal: new THREE.MeshStandardMaterial({ color: this.cfg.sandal, roughness: 0.75 }),
      hair: new THREE.MeshStandardMaterial({ color: 0x15100c, roughness: 0.88 }),
      eyeWhite: new THREE.MeshStandardMaterial({ color: 0xf7f7f3, roughness: 0.35 }),
      pupil: new THREE.MeshStandardMaterial({ color: 0x14100c, roughness: 0.3 }),
      mouth: new THREE.MeshStandardMaterial({ color: 0x2a0a0a, roughness: 0.55 }),
      teeth: new THREE.MeshStandardMaterial({ color: 0xf3f0e4, roughness: 0.4 }),
      sweat: new THREE.MeshStandardMaterial({ color: 0xcfeaff, roughness: 0.04, metalness: 0.05, transparent: true, opacity: 0.85 }),
      dust: new THREE.MeshStandardMaterial({ color: 0xb49b78, roughness: 1, transparent: true, opacity: 0.5 }),
      reflector: new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff4a1a, emissiveIntensity: 0.2, roughness: 0.25 }),
      chain: new THREE.MeshStandardMaterial({
        color: 0x8d9297, metalness: 0.85, roughness: 0.45,
        bumpMap: tex(32, 8, (g, w, h) => {
          g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
          g.fillStyle = '#fff'; for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 2, h);
        }, 1, 1)
      }),
      lens: new THREE.MeshStandardMaterial({ color: 0x14324a, metalness: 0.4, roughness: 0.15 }),
      glove: new THREE.MeshStandardMaterial({ color: 0x26262e, roughness: 0.82 }),
      towel: new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 0.95 }),
      bag: new THREE.MeshStandardMaterial({ color: 0xd94f7a, roughness: 0.85 }),
      cup: new THREE.MeshStandardMaterial({ color: 0x9ad7c9, roughness: 0.35, transparent: true, opacity: 0.88 })
    };
    v.registerEmissive(this.mat.reflector, 1.3, -1);

    this._buildBike();
    this._buildRider();
    // postur badan (Pak RT buncit / Kakek lebih kecil)
    if (this.belly && this.cfg.bodyScale && this.cfg.bodyScale !== 1) {
      const bs = this.cfg.bodyScale;
      this.belly.scale.set(1.02 * bs, 0.84 * (0.85 + bs * 0.15), 0.8 * bs);
    } else if (this.cfg.bodyScale && this.cfg.bodyScale !== 1) {
      this.torso.scale.setScalar(this.cfg.bodyScale);
    }
    if (this.cfg.towel) {
      const tw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.3), this.mat.towel);
      tw.position.set(0.13, 0.34, 0.04); tw.rotation.z = -0.12; tw.castShadow = true;
      this.torso.add(tw);
    }
    this.group.add(this.bike, this.rider);
    this.group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });

    // contact shadow lembut yang mengikuti rig
    const sc = tex(64, 64, (g, w) => {
      const gr = g.createRadialGradient(w / 2, w / 2, 2, w / 2, w / 2, w / 2);
      gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, w);
    });
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.85, 1.6),
      new THREE.MeshBasicMaterial({ map: sc, transparent: true, depthWrite: false, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.02;
    this.shadow.renderOrder = 2;
    this.group.add(this.shadow);

    v.propsGroup.add(this.group);
    if (this.slot === 0 || !v.player) v.player = this;
    if (!Array.isArray(v.rigs)) v.rigs = [];
    if (!v.rigs.includes(this)) v.rigs.push(this);
    this.progress = 6;
    this.setExpression('fokus');
    return this;
  }

  _skinMat() {
    const base = ['skin_sawo', 'skin_dark', 'skin_langsat'].includes(this.cfg.skin) ? this.cfg.skin : 'skin_sawo';
    const m = this.v._mat(base).clone();
    const tint = { skin_sawo: 0xffffff, skin_dark: 0xffffff, skin_langsat: 0xffffff, skin_terang: 0xffeedd }[this.cfg.skin];
    if (tint) m.color.multiply(new THREE.Color(tint));
    return m;
  }

  _clothMat() {
    const key = this.cfg.shirt === 'kaos' ? 'cloth_kaos' : this.cfg.shirt === 'jersey' ? 'cloth_training' : 'cloth_batik';
    const m = this.v._mat(key).clone();
    if (this.cfg.shirt === 'jersey') m.color.set(0x2f7ad0);
    return m;
  }
  _bottomMat() {
    if (this.cfg.bottom === 'sarung') return this.v._mat('cloth_sarung').clone();
    const m = this.v._mat('cloth_training').clone();
    m.color.set(0x1d2433);
    return m;
  }

  /* ============================== SEPEDA ANAK ============================== */
  _buildBike() {
    const g = this.bike = new THREE.Group();
    const M = this.mat;
    const cyl = (r, seg = 8) => new THREE.CylinderGeometry(r, r, 1, seg);
    const tube = (x1, y1, z1, x2, y2, z2, r = 0.022, mat = M.frame) => {
      const m = new THREE.Mesh(cyl(r), mat);
      bone(m, _a.set(x1, y1, z1), _b.set(x2, y2, z2));
      g.add(m);
      return m;
    };
    const joint = (x, y, z, r = 0.03) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), M.rust);
      m.position.set(x, y, z); g.add(m); return m;
    };

    /* --- roda --- */
    const mk = (x, hub) => {
      const w = new THREE.Group();
      w.position.set(x, hub.y, hub.z);
      const tire = new THREE.Mesh(new THREE.TorusGeometry(R, 0.052, 8, 22), M.rubber);
      tire.rotation.y = Math.PI / 2; w.add(tire);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(R - 0.052, 0.02, 6, 22), M.chrome);
      rim.rotation.y = Math.PI / 2; w.add(rim);
      for (let k = 0; k < 8; k++) {
        const sp = new THREE.Mesh(cyl(0.005, 4), M.steel);
        sp.scale.y = (R - 0.07) * 2;
        sp.rotation.x = (k / 8) * Math.PI;
        w.add(sp);
      }
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.075, 8), M.chrome);
      h.rotation.z = Math.PI / 2; w.add(h);
      const ref = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.085, 0.032), M.reflector);
      ref.position.set(0.028, R * 0.62, 0); w.add(ref);
      g.add(w);
      return w;
    };
    this.wheelR = mk(0, HUB_R);
    this.wheelF = mk(0, HUB_F);

    /* --- rangka step-through baja --- */
    tube(0, BB.y, BB.z, 0, 0.50, 0.325);                 // down tube
    tube(0, BB.y, BB.z, 0, SEAT.y - 0.05, SEAT.z);       // seat tube
    tube(0, 0.60, 0.315, 0, 0.44, -0.06);                // top tube (miring, khas sepeda anak)
    tube(0, 0.50, 0.325, 0, 0.615, 0.30, 0.028);         // head tube
    for (const sx of [-0.05, 0.05]) {
      tube(sx, 0.50, 0.325, sx, HUB_F.y, HUB_F.z, 0.014);            // garpu
      tube(sx, BB.y, BB.z, sx, HUB_R.y, HUB_R.z, 0.014);             // chain stay
      tube(sx, 0.60, SEAT.z + 0.01, sx, HUB_R.y, HUB_R.z, 0.013);    // seat stay
    }
    joint(0, BB.y, BB.z, 0.032); joint(0, 0.50, 0.325, 0.03);
    joint(0, SEAT.y - 0.05, SEAT.z, 0.028);
    for (const sx of [-0.05, 0.05]) { joint(sx, HUB_R.y, HUB_R.z, 0.022); joint(sx, HUB_F.y, HUB_F.z, 0.022); }
    // goresan / cat terkelupas
    for (let k = 0; k < 5; k++) {
      const sc = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.05 + Math.random() * 0.06, 0.01), M.rust);
      sc.position.set(0.023 * (k % 2 ? 1 : -1), 0.3 + k * 0.06, BB.z + 0.1 + k * 0.05);
      sc.rotation.z = 0.4; g.add(sc);
    }

    /* --- jok sintetis + batang --- */
    const seatPost = new THREE.Mesh(cyl(0.014), M.steel);
    bone(seatPost, _a.set(0, SEAT.y - 0.06, SEAT.z), _b.set(0, SEAT.y, SEAT.z));
    g.add(seatPost);
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.26), M.seat);
    saddle.position.set(0, SEAT.y, SEAT.z); g.add(saddle);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.13), M.seat);
    nose.position.set(0, SEAT.y + 0.005, SEAT.z + 0.18); g.add(nose);
    for (const sx of [-0.035, 0.035]) {
      const spring = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.05, 8), M.chrome);
      spring.position.set(sx, SEAT.y - 0.05, SEAT.z - 0.1); g.add(spring);
    }

    /* --- setang + grip berpola + bel --- */
    const stem = new THREE.Mesh(cyl(0.016), M.chrome);
    bone(stem, _a.set(0, 0.615, 0.30), _b.set(0, GRIP.y, GRIP.z - 0.01));
    g.add(stem);
    const bar = new THREE.Mesh(cyl(0.014, 8), M.chrome);
    bar.rotation.z = Math.PI / 2; bar.scale.y = GRIP.x * 2 + 0.05;
    bar.position.set(0, GRIP.y, GRIP.z); g.add(bar);
    for (const sx of [-1, 1]) {
      const grip = new THREE.Mesh(cyl(0.026, 10), M.grip);
      grip.rotation.z = Math.PI / 2; grip.scale.y = 0.11;
      grip.position.set(sx * (GRIP.x - 0.015), GRIP.y, GRIP.z); g.add(grip);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), M.rubber);
      cap.position.set(sx * (GRIP.x + 0.045), GRIP.y, GRIP.z); g.add(cap);
    }
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), M.chrome);
    bell.scale.y = 0.7; bell.position.set(0.09, GRIP.y + 0.035, GRIP.z); g.add(bell);
    this.bell = bell;

    /* --- crank, pedal, gear, rantai --- */
    this.crank = [];
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(cyl(0.011, 6), M.steel);
      arm.scale.y = CR; g.add(arm);
      const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.018, 0.055), M.rubber);
      g.add(pedal);
      const spindle = new THREE.Mesh(cyl(0.008, 6), M.steel);
      spindle.scale.y = 0.06; spindle.rotation.z = Math.PI / 2; g.add(spindle);
      this.crank.push({ arm, pedal, spindle, side: s });
    }
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(CR, 0.011, 6, 18), M.chrome);
    this.ring.rotation.y = Math.PI / 2; this.ring.position.set(0.052, BB.y, BB.z); g.add(this.ring);
    this.cog = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.009, 6, 14), M.chrome);
    this.cog.rotation.y = Math.PI / 2; this.cog.position.set(0.052, HUB_R.y, HUB_R.z); g.add(this.cog);
    const chainTop = new THREE.Mesh(cyl(0.007, 4), M.chain);
    bone(chainTop, _a.set(0.052, BB.y + CR, BB.z), _b.set(0.052, HUB_R.y + 0.036, HUB_R.z));
    g.add(chainTop);
    const chainBot = new THREE.Mesh(cyl(0.007, 4), M.chain);
    bone(chainBot, _a.set(0.052, BB.y - CR, BB.z), _b.set(0.052, HUB_R.y - 0.036, HUB_R.z));
    g.add(chainBot);

    /* --- aksesori (config) --- */
    if (this.cfg.basket) {
      const bk = new THREE.Group();
      bk.position.set(0, 0.60, 0.44);
      const isRotan = this.cfg.basketType === 'rotan';
      const weave = tex(48, 48, (c, w, h) => {
        c.fillStyle = isRotan ? '#b0863f' : '#3f7fc0'; c.fillRect(0, 0, w, h);
        c.strokeStyle = isRotan ? '#7d5a24' : '#2c5d92'; c.lineWidth = 3;
        for (let i = -h; i < w; i += 9) {
          c.beginPath(); c.moveTo(i, 0); c.lineTo(i + h, h); c.stroke();
          c.beginPath(); c.moveTo(i + h, 0); c.lineTo(i, h); c.stroke();
        }
      }, 2, 2);
      const bmat = new THREE.MeshStandardMaterial({ map: weave, roughness: isRotan ? 0.92 : 0.62, side: THREE.DoubleSide });
      const pw = 0.23, ph = 0.19, pd = 0.26;
      const panel = (w, h, x, y, z, ry = 0) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), bmat);
        m.position.set(x, y, z); m.rotation.y = ry; bk.add(m);
      };
      panel(pw, ph, 0, 0, pd / 2); panel(pw, ph, 0, 0, -pd / 2);
      panel(pd, ph, pw / 2, 0, 0, Math.PI / 2); panel(pd, ph, -pw / 2, 0, 0, Math.PI / 2);
      const base = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), bmat);
      base.rotation.x = -Math.PI / 2; base.position.y = -ph / 2; bk.add(base);
      g.add(bk);
      this.basket = bk;
      // isi keranjang (bergoyang saat jalan)
      this.basketItems = [];
      if (this.cfg.basketItemsEsteh) {
        // Kang Warung: keranjang penuh es teh plastik
        for (let k = 0; k < 4; k++) {
          const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.12, 8), this.mat.cup);
          cup.position.set(-0.07 + (k % 2) * 0.14, 0.62, 0.40 + Math.floor(k / 2) * 0.11);
          g.add(cup); this.basketItems.push(cup);
        }
      } else {
        for (let k = 0; k < 3; k++) {
          const it = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6),
            new THREE.MeshStandardMaterial({ color: [0xd9a13a, 0xc94f3a, 0x3f8a4a][k], roughness: 0.72 }));
          it.position.set((k - 1) * 0.06, 0.59, 0.44 + (k % 2) * 0.05);
          g.add(it); this.basketItems.push(it);
        }
      }
    }
    if (this.cfg.shoppingBag) {
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.16), this.mat.bag);
      bag.position.set(0, 0.82, 0.42); bag.castShadow = true;
      g.add(bag);
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 5, 10, Math.PI), this.mat.bag);
      handle.position.set(0, 0.96, 0.42); g.add(handle);
    }
    if (this.cfg.tassels) {
      this.tassels = [];
      const cols = [0xff4d4d, 0xffd23f, 0x4dd2ff, 0x6dff8a];
      for (const s of [-1, 1]) {
        const t = new THREE.Group();
        t.position.set(s * (GRIP.x + 0.045), GRIP.y, GRIP.z);
        for (let k = 0; k < 5; k++) {
          const st = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.14, 0.011),
            new THREE.MeshStandardMaterial({ color: cols[k % 4], roughness: 0.8 }));
          st.position.set(0, -0.07, 0); st.rotation.z = (k - 2) * 0.12;
          t.add(st);
        }
        g.add(t); this.tassels.push(t);
      }
    }
    if (this.cfg.trainingWheels) {
      this.trainers = [];
      for (const s of [-1, 1]) {
        const arm = new THREE.Group();
        arm.position.set(0, HUB_R.y, HUB_R.z);
        const stemT = new THREE.Mesh(cyl(0.011, 6), M.steel);
        bone(stemT, _a.set(0, 0, 0), _b.set(s * 0.13, -0.2, -0.02));
        arm.add(stemT);
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.028, 12), M.rubber);
        w.rotation.z = Math.PI / 2; w.position.set(s * 0.14, -0.2, -0.02);
        arm.add(w);
        const hubc = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.034, 8), M.chrome);
        hubc.rotation.z = Math.PI / 2; hubc.position.set(s * 0.14, -0.2, -0.02);
        arm.add(hubc);
        g.add(arm); this.trainers.push({ arm, wheel: w, side: s });
      }
    }
    if (this.cfg.sticker) {
      const stex = tex(64, 64, (c) => {
        c.clearRect(0, 0, 64, 64);
        c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(32, 32, 30, 0, 6.3); c.fill();
        c.fillStyle = '#1b1b1b'; c.font = 'bold 30px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText('GP', 32, 34);
      });
      const st = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.11),
        new THREE.MeshStandardMaterial({ map: stex, roughness: 0.6, transparent: true }));
      st.position.set(0.026, 0.40, 0.14); st.rotation.y = -Math.PI / 2 + 0.25;
      g.add(st);
    }
  }
  /* ================================= ORANG ================================= */
  _buildRider() {
    const r = this.rider = new THREE.Group();
    const M = this.mat;

    // panggul duduk di jok
    const pelvis = this.pelvis = new THREE.Group();
    pelvis.position.set(0, SEAT.y + 0.06, SEAT.z);
    r.add(pelvis);
    const hips = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.22), M.bottom);
    hips.position.y = 0.04; pelvis.add(hips);

    // torso membungkuk ke depan (+Z)
    const torso = this.torso = new THREE.Group();
    torso.position.set(0, 0.1, 0);
    torso.rotation.x = 0.5;
    pelvis.add(torso);
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.18, 0.44, 12, 1, false), M.shirt);
    chest.scale.z = 0.78; chest.position.y = 0.22; torso.add(chest);
    const belly = this.belly = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), M.shirt);
    belly.scale.set(1.02, 0.84, 0.8); belly.position.set(0, 0.085, 0.012); torso.add(belly);
    // kerah kaos
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.014, 6, 12), M.shirt);
    collar.rotation.x = Math.PI / 2; collar.position.y = 0.455; torso.add(collar);

    // leher + kepala
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.055, 0.09, 8), M.skin);
    neck.position.y = 0.49; torso.add(neck);
    const head = this.head = new THREE.Group();
    head.position.set(0, 0.56, 0.035);
    head.rotation.x = -0.3;
    torso.add(head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), M.skin);
    skull.scale.set(1, 1.06, 0.96); head.add(skull);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.06, 0.1), M.skin);
    jaw.position.set(0, -0.072, 0.022); head.add(jaw);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), M.skin);
    nose.scale.set(0.9, 1, 1.4); nose.position.set(0, -0.005, 0.108); head.add(nose);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), M.skin);
      ear.scale.set(0.45, 1, 0.8); ear.position.set(sx * 0.112, 0.005, 0.01); head.add(ear);
    }
    // rambut
    if (this.cfg.greyHair) M.hair.color.set(0xbcb3a5);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.118, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), M.hair);
    hair.rotation.x = -0.36; hair.position.set(0, 0.02, -0.015); head.add(hair);
    // topi
    const hatMat = new THREE.MeshStandardMaterial({ color: this.cfg.hatColor, roughness: this.cfg.hat === 'helm' ? 0.32 : 0.85, metalness: this.cfg.hat === 'helm' ? 0.25 : 0 });
    if (this.cfg.hat === 'caping') {
      const caping = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.14, 14), hatMat);
      caping.position.y = 0.115; head.add(caping);
      if (this.cfg.mustache) {
        const mo = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.03), M.hair);
        mo.position.set(0, -0.036, 0.104); head.add(mo);
      }
    } else if (this.cfg.hat === 'hijab') {
      const hij = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.86), hatMat);
      hij.position.set(0, 0.005, -0.01); hij.scale.set(1, 1.06, 0.98); head.add(hij);
      const drape = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.32, 12, 1, true), hatMat);
      drape.position.set(0, -0.21, -0.04); drape.rotation.x = 0.06; drape.material.side = THREE.DoubleSide; head.add(drape);
    } else if (this.cfg.hat === 'helm') {
      const hel = new THREE.Mesh(new THREE.SphereGeometry(0.142, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), hatMat);
      hel.position.y = 0.022; head.add(hel);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.012, 0.21), new THREE.MeshStandardMaterial({ color: 0xf2f2ef, roughness: 0.4 }));
      stripe.position.set(0, 0.152, 0.005); head.add(stripe);
      const brim = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.016, 6, 16), hatMat);
      brim.rotation.x = Math.PI / 2; brim.position.y = 0.048; head.add(brim);
    } else if (this.cfg.hat === 'topi' || this.cfg.hat === 'peci') {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.118, 0.075, 12), hatMat);
      cap.position.y = 0.098; head.add(cap);
      if (this.cfg.hat === 'topi') {
        const brim = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.016, 0.1), hatMat);
        brim.position.set(0, 0.062, this.cfg.hatBack ? -0.135 : 0.135); head.add(brim);
      }
    }
    if (this.cfg.sunglasses) {
      const lensMat = new THREE.MeshStandardMaterial({ color: 0x18181c, roughness: 0.25, metalness: 0.2 });
      for (const sx of [-1, 1]) {
        const lens = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.038, 0.02), lensMat);
        lens.position.set(sx * 0.048, 0.028, 0.104); head.add(lens);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.01, 0.014), lensMat);
      bridge.position.set(0, 0.034, 0.108); head.add(bridge);
    }
    if (this.cfg.mustache && this.cfg.hat !== 'caping') {
      const mo = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.022, 0.03), M.hair);
      mo.position.set(0, -0.036, 0.104); head.add(mo);
    }

    // mata + alis
    this.eyes = []; this.brows = [];
    for (const sx of [-1, 1]) {
      const eye = new THREE.Group();
      eye.position.set(sx * 0.042, 0.028, 0.084);
      const w = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), M.eyeWhite);
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), M.pupil);
      p.position.z = 0.017; eye.add(w, p);
      head.add(eye); this.eyes.push(eye);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.014), M.hair);
      brow.position.set(sx * 0.045, 0.072, 0.098); head.add(brow); this.brows.push(brow);
    }
    // mulut (3 varian, di-toggle)
    this.mouths = {};
    const mk = (name, geo, mat, y = -0.048, z = 0.104) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(0, y, z); m.visible = false; head.add(m); this.mouths[name] = m;
    };
    mk('fokus', new THREE.BoxGeometry(0.066, 0.01, 0.016), M.pupil);
    mk('nyengir', new THREE.BoxGeometry(0.105, 0.042, 0.02), M.teeth);
    mk('panik', new THREE.CircleGeometry(0.036, 12), M.mouth);
    // tetesan keringat di dahi / pipi
    this.sweats = [];
    for (let k = 0; k < 4; k++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 5), M.sweat);
      d.scale.set(1, 1.7, 1); d.visible = false;
      d.position.set((k - 1.5) * 0.055, 0.09, 0.085);
      head.add(d); this.sweats.push(d);
    }

    // lengan (2 tulang + lengan baju + tangan)
    this.arms = [];
    for (const sx of [-1, 1]) {
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 1, 8), M.skin);
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 1, 8), M.skin);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.056, 0.16, 8), M.shirt);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), this.cfg.gloves ? M.glove : M.skin);
      r.add(upper, lower, sleeve, hand);
      this.arms.push({ upper, lower, sleeve, hand, side: sx });
    }
    // kaki (2 tulang + telapak + sandal + debu lutut)
    this.legs = [];
    for (const sx of [-1, 1]) {
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.05, 1, 8), M.bottom);
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 1, 8), M.skin);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.04, 0.2), M.skin);
      const sandal = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.016, 0.22), M.sandal);
      const dust = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), M.dust);
      dust.scale.set(1, 0.7, 1);
      r.add(thigh, shin, foot, sandal, dust);
      this.legs.push({ thigh, shin, foot, sandal, dust, side: sx });
    }

    // kain berkibar: ujung kaos + sarung
    this.ribbons = [];
    for (let k = 0; k < 3; k++) {
      const mat = (k === 2 && this.cfg.bottom === 'sarung' ? M.bottom : M.shirt).clone();
      mat.side = THREE.DoubleSide;
      const rib = new THREE.Mesh(new THREE.PlaneGeometry(0.16 + k * 0.07, 0.24, 2, 4), mat);
      rib.position.set(0, SEAT.y - 0.06 - k * 0.03, SEAT.z - 0.12 - k * 0.03);
      r.add(rib); this.ribbons.push(rib);
    }
  }

  /* ================================ EKSPRESI ================================ */
  setExpression(name) {
    if (this.expression === name) return;
    this.expression = name;
    for (const k in this.mouths) this.mouths[k].visible = (k === name);
  }

  /* ================================= UPDATE ================================= */
  update(dt) {
    const v = this.v;
    this._t += dt;

    if (!this.manual) {
      // autopilot: susuri lintasan, boost tiap 16 s
      if (this.autoPilot) {
        const boosting = (this._t % 16) > 11;
        this.boost = THREE.MathUtils.lerp(this.boost, boosting ? 1 : 0, Math.min(1, dt * 3));
        this.targetSpeed = 5.0 + this.boost * 2.8;
      }
      this.speed += (this.targetSpeed - this.speed) * Math.min(1, dt * 1.2);
      this.progress = (this.progress + this.speed * dt) % v.length;
      const t = this.progress / v.length;

      const p = v.curve.getPointAt(t);
      const y = v._roadY(t);
      const tan = v.curve.getTangentAt(t);
      this.group.position.set(p.x, y + 0.02, p.z);
      this.group.rotation.y = Math.atan2(tan.x, tan.z);

      // lean menikung dari kelengkungan lintasan
      const tA = (t + 0.004) % 1, tB = (t + 0.996) % 1;
      const gA = v.curve.getTangentAt(tA), gB = v.curve.getTangentAt(tB);
      const cross = gA.x * gB.z - gA.z * gB.x;
      this.steer = THREE.MathUtils.lerp(this.steer, cross * 4.2, Math.min(1, dt * 4));
      const leanT = THREE.MathUtils.clamp(-this.steer * 0.34 + Math.sin(this._t * 0.9) * 0.04, -0.26, 0.26);
      this.lean = THREE.MathUtils.lerp(this.lean, leanT, Math.min(1, dt * 4));
      this.group.rotation.z = this.lean;
      this.group.rotation.x = -0.02 * (this.speed / 6);
    } else {
      // Fase 8: posisi/rotasi diisi GameController; rig hanya miring + animasi
      this.group.rotation.z = this.lean;
      this.group.rotation.x = -this.wheelie * 0.42 - this.airLift * 0.06 + this.stumble * Math.sin(this._t * 26) * 0.12;
      this.rider.rotation.y = this.stumble * Math.sin(this._t * 9) * 0.9;
      this.head.visible = !this.povHide;   // POV: kepala disembunyikan, tangan & kaki tetap terlihat
    }

    // roda, crank, rantai
    const spin = (this.speed / R) * dt;
    this.wheelR.rotation.x += spin;
    this.wheelF.rotation.x += spin;
    this.pedalAngle += dt * (3.0 + this.speed * 0.85);
    this.ring.rotation.z = this.pedalAngle;
    this.cog.rotation.z = -this.pedalAngle * 2.1;
    this.mat.chain.bumpMap.offset.y = (this.mat.chain.bumpMap.offset.y - spin * 2.2) % 1;

    // squash & stretch saat melindas polisi tidur
    for (const b of (v.bumpSpots || [])) {
      const dx = this.group.position.x - b.x, dz = this.group.position.z - b.z;
      if (dx * dx + dz * dz < 1.2 && Math.abs(this._bump) < 0.02) this._bumpV -= 0.55 * this.speed * dt * 12;
    }
    this._bumpV += (-this._bump * 34 - this._bumpV * 6) * dt;
    this._bump += this._bumpV * dt;
    this.rider.position.y = this._bump * 0.5;
    this.rider.scale.set(1 - this._bump * 0.22, 1 + this._bump * 0.45, 1);

    // getaran mikro setang di paving block
    const near = v._nearest ? v._nearest(this.group.position.x, this.group.position.z, 2.5) : null;
    const paving = !!(near && near.sample && near.sample.surface === 'paving');
    const vib = paving ? Math.sin(this._t * 46) * 0.012 : Math.sin(this._t * 9) * 0.0025;
    this.bike.position.y = vib;
    this.bike.rotation.z = vib * 1.4;

    // tubuh: bungkuk, goyang sprint, kepala goyang
    const bob = Math.sin(this._t * (4 + this.speed)) * (0.006 + this.boost * 0.01);
    this.torso.rotation.x = 0.5 + this.boost * 0.18 + bob;
    this.torso.rotation.z = Math.sin(this._t * 6.5) * (0.04 + this.boost * 0.08);
    this.head.rotation.z = -this.torso.rotation.z * 0.9 + Math.sin(this._t * 5.2) * 0.04;
    this.head.rotation.x = -0.3 - this.boost * 0.12 + Math.sin(this._t * 3.4) * 0.035;
    this.pelvis.position.y = SEAT.y + 0.06 + Math.abs(bob) * 0.6;

    // IK + atribut
    this._ikLegs(spin);
    this._ikArms();

    // kain, rumbai, keranjang
    const wind = Math.min(1, this.speed / 7);
    for (let i = 0; i < this.ribbons.length; i++) {
      const rib = this.ribbons[i];
      rib.rotation.x = -1.15 - wind * 0.45 + Math.sin(this._t * (5 + i) + i) * 0.15 * wind;
      rib.rotation.z = Math.sin(this._t * 4.3 + i * 1.7) * 0.12 * wind;
    }
    for (const tp of (this.tassels || [])) {
      tp.rotation.x = -wind * 0.85 + Math.sin(this._t * 11 + tp.position.x * 9) * 0.24 * wind;
      tp.rotation.z = Math.sin(this._t * 8.4) * 0.12 * wind;
    }
    for (let i = 0; i < (this.basketItems || []).length; i++) {
      const it = this.basketItems[i];
      it.position.y = 0.59 + Math.abs(Math.sin(this._t * 8 + i)) * 0.02 * wind;
      it.rotation.z = Math.sin(this._t * 6 + i) * 0.3 * wind;
    }
    for (const tr of (this.trainers || [])) {
      const lift = Math.max(0, tr.side * -this.lean * 1.4);
      tr.arm.rotation.z = tr.side * lift * 0.55;
      tr.wheel.rotation.x += spin * 0.8;
    }

    // ekspresi + keringat
    const effort = Math.min(1, this.boost * 0.85 + this.speed / 10 + this.panic * 1.2);
    if (this.panic > 0.05) this.setExpression('panik');
    else if (this.boost > 0.35) this.setExpression('nyengir');
    else this.setExpression('fokus');
    this.panic = Math.max(0, this.panic - dt * 0.6);

    this._blink -= dt;
    const blinkNow = this._blink < 0.11 && this._blink > 0;
    if (this._blink <= 0) this._blink = 2.5 + Math.random() * 3;
    const es = (this.expression === 'panik' ? 1.45 : 1) * (blinkNow ? 0.12 : 1);
    for (const e of this.eyes) e.scale.set(es, es, es);
    for (let i = 0; i < 2; i++) {
      const b = this.brows[i];
      b.rotation.z = (i === 0 ? 1 : -1) * (this.expression === 'panik' ? 0.42 : this.expression === 'nyengir' ? -0.16 : 0.08);
      b.position.y = 0.062 + (this.expression === 'panik' ? 0.022 : 0);
    }
    const sweatOn = effort > 0.5;
    for (let i = 0; i < this.sweats.length; i++) {
      const d = this.sweats[i];
      d.visible = sweatOn;
      if (sweatOn) {
        const ph = (this._t * 0.5 + i * 0.28) % 1;
        d.position.y = 0.095 - ph * 0.14;
        d.position.z = 0.085 + ph * 0.022;
        d.material.opacity = 0.85 * (1 - ph);
      }
    }
    // kilap keringat pada kulit (PBR)
    this.mat.skin.roughness = THREE.MathUtils.lerp(this.mat.skin.roughness, 0.9 - effort * 0.46, Math.min(1, dt * 2));
    if ('clearcoat' in this.mat.skin) this.mat.skin.clearcoat = effort * 0.4;
    if ('sheen' in this.mat.skin) this.mat.skin.sheen = 0.25 + effort * 0.5;
    // bel dipencet berkala
    this._ring -= dt;
    if (this._ring < -3.5) this._ring = 0.35;
    this.bell.scale.set(1 + Math.max(0, this._ring) * 1.6, 0.7, 1 + Math.max(0, this._ring) * 1.6);
  }

  /* ================================== IK =================================== */
  _ikLegs(spin) {
    const L1 = 0.44, L2 = 0.42;
    for (const leg of this.legs) {
      const a = this.pedalAngle + (leg.side < 0 ? 0 : Math.PI);
      const px = leg.side * 0.085;
      const py = BB.y + Math.cos(a) * CR;
      const pz = BB.z + Math.sin(a) * CR;
      const pedal = _a.set(px, py, pz);
      // arm crank & pedal (pedal tetap mendatar)
      const c = this.crank[leg.side < 0 ? 0 : 1];
      bone(c.arm, _b.set(leg.side * 0.055, BB.y, BB.z), pedal);
      c.pedal.position.set(px, py, pz);
      c.pedal.rotation.x = Math.sin(a) * 0.18;
      c.spindle.position.set(leg.side * 0.055, py, pz);

      // IK 2 tulang: panggul → lutut → telapak (menempel di pedal)
      const hip = _b.set(leg.side * 0.082, SEAT.y + 0.05, SEAT.z + 0.02);
      const goal = _c.set(px, py + 0.032, pz);
      const dir = goal.clone().sub(hip);
      let d = Math.min(dir.length(), L1 + L2 - 0.005);
      dir.normalize();
      const aa = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
      const hh = Math.sqrt(Math.max(0, L1 * L1 - aa * aa));
      // lutut condong ke depan (+Z) dan sedikit ke atas → dengkul tinggi
      const perp = new THREE.Vector3(0, 0.35, 1);
      perp.sub(dir.clone().multiplyScalar(perp.dot(dir))).normalize();
      const knee = hip.clone().addScaledVector(dir, aa).addScaledVector(perp, hh);
      const ankle = hip.clone().addScaledVector(dir, d);
      bone(leg.thigh, hip, knee);
      bone(leg.shin, knee, ankle);
      leg.foot.position.set(ankle.x, ankle.y - 0.018, ankle.z + 0.03);
      leg.foot.rotation.x = Math.sin(a) * 0.14;
      leg.sandal.position.set(leg.foot.position.x, leg.foot.position.y - 0.028, leg.foot.position.z);
      leg.sandal.rotation.copy(leg.foot.rotation);
      leg.dust.position.copy(knee).addScaledVector(perp, 0.012);
      leg.dust.scale.setScalar(0.9 + Math.min(0.4, this.speed * 0.05));
    }
  }

  _ikArms() {
    const L1 = 0.28, L2 = 0.26;
    for (const arm of this.arms) {
      const sx = arm.side;
      // bahu dalam koordinat lokal rig
      const sh = _a.set(sx * 0.16, 0.4, 0).applyEuler(this.torso.rotation)
        .add(this.torso.position).add(this.pelvis.position);
      const grip = _b.set(sx * (GRIP.x - 0.015), GRIP.y + 0.01, GRIP.z);
      if (this.cheer > 0.5 && sx > 0) {
        // tangan kanan melambai di atas kepala (podium juara)
        grip.set(0.26, 1.56 + Math.sin(this._t * 9) * 0.13, 0.02);
      }
      const dir = grip.clone().sub(sh);
      const d = Math.min(dir.length(), L1 + L2 - 0.005);
      dir.normalize();
      const aa = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
      const hh = Math.sqrt(Math.max(0, L1 * L1 - aa * aa));
      const perp = new THREE.Vector3(sx * 0.75, -0.5, -0.2).normalize();
      const elbow = sh.clone().addScaledVector(dir, aa).addScaledVector(perp, hh);
      const hand = sh.clone().addScaledVector(dir, d);
      bone(arm.upper, sh, elbow);
      bone(arm.lower, elbow, hand);
      arm.sleeve.position.copy(sh).addScaledVector(dir, 0.075);
      arm.sleeve.quaternion.copy(arm.upper.quaternion);
      arm.sleeve.scale.set(1, 0.17, 1);
      arm.hand.position.copy(hand);
    }
  }
}
