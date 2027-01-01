/* ============================================================================
   Dengkul Mentok GP — FASE 7 · NPCAndAnimalsManager
   6+ tipe warga kampung (bapak, ibu, remaja, anak, lansia, penjaga warung,
   pedagang bakso) + jadwal aktivitas (siang/sore/malam/gerimis), LOD jarak,
   color tinting pakaian, reaksi dinamis ke pembalap.
   ============================================================================ */
import * as THREE from 'three/webgpu';

const SKINS = ['skin_sawo', 'skin_warm', 'skin_langsat', 'skin_dark'];
const SHIRT_COLORS = [0xdedad0, 0x9fb4c8, 0xd7a86a, 0xc25a4a, 0x4a8a6e, 0x6a5ac2, 0xe0c060, 0x3a6f9a];
const BOTTOM_COLORS = [0x20242e, 0x3a3f4a, 0x5a4a38, 0x2f4a5a, 0x6a3a3a];

/** Tekstur canvas kecil berulang (bump bulu / blob shadow / bulu ayam). */
function ctex(w, h, draw, rx = 1, ry = rx) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  return t;
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
}

export class NPCAndAnimalsManager {
  constructor({ village, library, preset }) {
    this.v = village;
    this.library = library;
    this.preset = preset;
    this.group = new THREE.Group();
    this.group.name = 'npcs';
    this.npcs = [];
    this.animals = [];
    this.rng = mulberry(90210);
    this.ro = (a, b) => a + this.rng() * (b - a);
    this.lodDist = (preset && preset.key === 'low') ? 22 : 45;
    this._tmp = new THREE.Vector3();
  }

  /* ================================ BUILD ================================ */
  build() {
    const v = this.v;
    const S = v.samples;
    const at = (t, lateral) => {
      const i = Math.floor(t * S.length) % S.length;
      const s = S[i];
      const x = s.x + s.nx * lateral, z = s.z + s.nz * lateral;
      return { x, y: v.terrainY(x, z), z, s, i };
    };

    // ---- penempatan berbasis tipe
    const spots = [];
    const adds = (type, t, lat, pose, extra = {}) => spots.push({ type, ...at(t, lat), pose, ...extra });

    adds('bapak', 0.585, 8.4, 'duduk', { night: true, prop: 'kopi' });
    adds('bapak', 0.60, 9.2, 'duduk', { prop: 'koran' });
    adds('lansia', 0.62, 8.0, 'duduk', { prop: 'kopi' });
    adds('ibu', 0.10, 5.2, 'berdiri', { prop: 'sapu', day: true });
    adds('ibu', 0.25, 6.2, 'berdiri', { prop: 'keranjang' });
    adds('ibu', 0.72, 5.6, 'berdiri', { prop: 'kipas' });
    adds('remaja', 0.48, 5.0, 'berdiri', { prop: 'hp' });
    adds('remaja', 0.49, 6.0, 'jongkok', { prop: 'hp' });
    adds('remaja', 0.30, 3.6, 'berdiri', { harapan: true });
    adds('anak', 0.575, 6.4, 'berdiri', { prop: 'balon', small: true });
    adds('anak', 0.59, 5.4, 'jongkok', { prop: 'bendera', small: true });
    adds('anak', 0.28, 4.4, 'berdiri', { prop: 'balon', small: true });
    adds('anak', 0.65, 5.0, 'berdiri', { prop: 'bendera', small: true });
    adds('penjaga', 0.487, 5.8, 'berdiri', { prop: 'kopi' });
    adds('pedagang', 0.455, 4.6, 'berdiri', { prop: 'mangkok' });
    adds('bapak', 0.14, 4.4, 'melangkah', { walker: true });
    adds('ibu', 0.35, 4.0, 'melangkah', { walker: true });
    adds('remaja', 0.80, 3.8, 'melangkah', { walker: true });

    spots.forEach((sp, idx) => this._makeNPC(sp, idx));
    v.propsGroup.add(this.group);

    // ---- hewan (dengan blob shadow + bulu beterbangan)
    this._texBulu = ctex(64, 64, (g, w, h) => {
      g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
      for (let y = -8; y < h + 8; y += 8) for (let x = -8; x < w + 8; x += 8) {
        const ox = x + ((y / 8) % 2 ? 4 : 0);
        g.fillStyle = '#c8c8c8'; g.beginPath(); g.ellipse(ox, y, 4.6, 6, 0, 0, 6.3); g.fill();
        g.strokeStyle = '#565656'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(ox, y - 6); g.lineTo(ox, y + 5); g.stroke();
      }
    }, 5, 4);
    this._texBlob = ctex(64, 64, (g, w) => {
      const gr = g.createRadialGradient(w / 2, w / 2, 2, w / 2, w / 2, w / 2);
      gr.addColorStop(0, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, w);
    });
    this._blobMat = new THREE.MeshBasicMaterial({ map: this._texBlob, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this._texFeather = ctex(32, 32, (g, w) => {
      g.clearRect(0, 0, w, w);
      g.fillStyle = 'rgba(255,255,255,0.95)';
      g.beginPath(); g.ellipse(16, 16, 6, 15, 0.15, 0, 6.3); g.fill();
      g.strokeStyle = 'rgba(120,120,120,0.8)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(16, 2); g.lineTo(16, 30); g.stroke();
    });
    this._buildChickens(S);
    this._buildCats(S);
    this._buildFeathers();

    return this;
  }

  /* ------------------------------- NPC ---------------------------------- */
  _makeNPC(sp, idx) {
    const v = this.v;
    const type = sp.type;
    const r = mulberry(1000 + idx * 77);
    const isChild = type === 'anak';
    const isOld = type === 'lansia';
    const scale = isChild ? 0.62 + r() * 0.08 : isOld ? 0.92 : 0.96 + r() * 0.1;

    const g = new THREE.Group();
    g.position.set(sp.x, sp.y, sp.z);
    g.rotation.y = Math.atan2(-sp.s.nx, -sp.s.nz) + (r() - 0.5) * 1.4;
    g.scale.setScalar(scale);
    this.group.add(g);

    const skin = v._mat(SKINS[Math.floor(r() * SKINS.length)]).clone();
    const shirtMat = v._mat(r() < 0.5 ? 'cloth_kaos' : 'cloth_batik').clone();
    shirtMat.color.setHex(SHIRT_COLORS[Math.floor(r() * SHIRT_COLORS.length)]);
    const bottomMat = v._mat(r() < 0.35 ? 'cloth_sarung' : 'cloth_training').clone();
    bottomMat.color.setHex(BOTTOM_COLORS[Math.floor(r() * BOTTOM_COLORS.length)]);
    const hairMat = new THREE.MeshStandardMaterial({ color: isOld ? 0xb9b9b0 : 0x14100c, roughness: 0.9 });

    const body = new THREE.Group();
    g.add(body);

    // perut buncit khas bapak-bapak
    const belly = type === 'bapak' || type === 'pedagang' ? 1.0 : type === 'ibu' ? 0.55 : 0.25;
    const torsoH = isChild ? 0.4 : 0.52;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.34, torsoH, 0.22), shirtMat);
    torso.position.y = 0.95 + (isOld ? -0.05 : 0);
    torso.castShadow = true;
    body.add(torso);
    if (belly > 0.1) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), shirtMat);
      b.scale.set(1.05, 0.95, 0.85 * belly + 0.3);
      b.position.set(0, 0.92, 0.07);
      body.add(b);
    }
    if (type === 'ibu' || type === 'remaja') {
      // rok/daster
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.3, 0.55, 10), bottomMat);
      skirt.position.y = 0.62;
      body.add(skirt);
    }
    // pinggul & kaki
    const hips = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.2), bottomMat);
    hips.position.y = 0.66 - (isOld ? 0.04 : 0);
    body.add(hips);
    const legs = [];
    for (const sx of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(sx * 0.1, 0.62, 0);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.5, 8), bottomMat);
      upper.position.y = -0.25;
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.45, 8), skin);
      lower.position.y = -0.72;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.22), new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.9 }));
      foot.position.set(0, -0.97, 0.05);
      leg.add(upper, lower, foot);
      body.add(leg);
      legs.push(leg);
    }
    // lengan
    const arms = [];
    for (const sx of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(sx * 0.2, 1.16, 0);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.42, 8), shirtMat);
      upper.position.y = -0.21;
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.38, 8), skin);
      lower.position.y = -0.6;
      arm.add(upper, lower);
      body.add(arm);
      arms.push(arm);
    }

    // kepala + wajah
    const head = new THREE.Group();
    head.position.y = 1.32 + (isOld ? -0.06 : 0);
    if (isOld) head.rotation.x = 0.28;         // lansia agak membungkuk
    body.add(head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 12), skin);
    skull.scale.set(1, 1.1, 0.96);
    skull.castShadow = true;
    head.add(skull);
    // rambut / hijab / peci
    const hairStyle = r();
    if (type === 'ibu' && hairStyle < 0.5) {
      // hijab: kerudung belakang + topi atas, muka di depan tetap terbuka
      const hmat = new THREE.MeshStandardMaterial({ color: [0xe8e2d0, 0x9a5a8a, 0x5a8a6a, 0x3f5f9a][Math.floor(r() * 4)], roughness: 0.9 });
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12, Math.PI / 2 + 0.78, Math.PI * 2 - 1.56, 0, Math.PI * 0.98), hmat);
      hood.position.set(0, 0.01, -0.01); hood.scale.set(1, 1.08, 1.02);
      head.add(hood);
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.152, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.28), hmat);
      crown.position.set(0, 0.012, -0.006); crown.scale.set(1, 1.08, 1.02);
      head.add(crown);
      const drape = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.28, 0.2), hmat);
      drape.position.set(0, -0.16, -0.02);
      head.add(drape);
    } else {
      // rambut: tudung atas yang dimiringkan ke belakang → muka tidak tertutup
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.132, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), hairMat);
      hair.position.set(0, 0.006, -0.018); hair.rotation.x = -0.34;
      head.add(hair);
      if (isOld) {   // rambut belakang lansia agak tipis/putih
        const back = new THREE.Mesh(new THREE.SphereGeometry(0.128, 12, 10, Math.PI / 2 + 0.9, Math.PI * 2 - 1.8, 0, Math.PI * 0.6), hairMat);
        back.position.set(0, 0.0, -0.01);
        head.add(back);
      }
      if (hairStyle > 0.72) {  // kuncir
        const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.16, 4, 6), hairMat);
        tail.position.set(0, -0.06, -0.12);
        tail.rotation.x = 0.4;
        head.add(tail);
      }
      if (type === 'bapak' && hairStyle > 0.55) {   // peci
        const peci = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.11, 0.07, 12), new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.7 }));
        peci.position.set(0, 0.115, -0.012);
        head.add(peci);
      }
      if (type === 'lansia' || hairStyle > 0.86) {  // caping topi jerami
        const caping = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.1, 10, 1, true),
          new THREE.MeshStandardMaterial({ color: 0xc9a95c, roughness: 0.95, side: THREE.DoubleSide }));
        caping.position.set(0, 0.135, -0.01);
        head.add(caping);
      }
    }

    /* ---- detail LOD (dimatikan saat jauh) ---- */
    const detail = new THREE.Group();
    head.add(detail);
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x15100c, roughness: 0.4 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.45 });
    const browMat = new THREE.MeshStandardMaterial({ color: isOld ? 0xbbbbaa : 0x14100c, roughness: 0.9 });
    const eyes = [];
    const brows = [];
    for (const sx of [-1, 1]) {
      const socket = new THREE.Mesh(new THREE.SphereGeometry(0.0235, 8, 6), whiteMat);
      socket.position.set(sx * 0.047, 0.022, 0.109);
      detail.add(socket);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 6, 5), eyeMat);
      eye.position.set(sx * 0.047, 0.021, 0.121);
      detail.add(eye);
      eyes.push(eye);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.011, 0.012), browMat);
      brow.position.set(sx * 0.047, 0.053, 0.117);
      brow.userData.y0 = 0.053; brow.userData.side = sx;
      detail.add(brow); brows.push(brow);
      if (isOld) {   // kerutan lansia di sudut mata
        const wr = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.005, 0.008), browMat);
        wr.position.set(sx * 0.075, 0.006, 0.1);
        wr.rotation.z = sx * 0.4;
        detail.add(wr);
      }
    }
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.012),
      new THREE.MeshStandardMaterial({ color: 0x5a2a2a, roughness: 0.7 }));
    mouth.position.set(0, -0.055, 0.116);
    detail.add(mouth);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), skin);
    nose.scale.set(0.85, 1, 1.25); nose.position.set(0, -0.012, 0.122);
    detail.add(nose);
    if (type === 'bapak' && r() < 0.6) {     // kumis
      const stache = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.014, 0.014), hairMat);
      stache.position.set(0, -0.036, 0.12);
      detail.add(stache);
    }
    if ((type === 'remaja' || type === 'bapak') && r() < 0.35) {  // kacamata
      const gm = new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 0.3, metalness: 0.6 });
      for (const sx of [-1, 1]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.005, 5, 10), gm);
        ring.position.set(sx * 0.045, 0.02, 0.128);
        detail.add(ring);
      }
    }
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.026, 0.09, 8),
      new THREE.MeshStandardMaterial({ color: 0xe8e4d6, roughness: 0.5 }));
    cup.position.set(0.11, 0.06, 0.02);
    if (sp.prop === 'kopi') detail.add(cup);

    // properti tangan (dipegang di tangan kanan)
    const prop = this._prop(sp.prop, shirtMat, skin);
    if (prop) g.add(prop);

    this.npcs.push({
      type, group: g, body, head, detail, eyes, brows, mouth, arms, legs, prop,
      x: sp.x, y: sp.y, z: sp.z, yaw: g.rotation.y,
      pose: sp.pose, walker: !!sp.walker, walkDir: r() < 0.5 ? 1 : -1,
      sample: sp.s, lateral: 0, dayOnly: isChild, small: isChild,
      seed: r() * 10, baseY: sp.y, jump: 0, wave: 0, clap: 0, react: 0,
      lodVisible: true, lookYaw: 0
    });
    this._applyPose(this.npcs[this.npcs.length - 1]);
  }

  /** Tekstur uap radial (dipakai cangkir kopi NPC). */
  _steamTex() {
    if (!this._texSteam) {
      this._texSteam = ctex(32, 32, (g, w) => {
        const gr = g.createRadialGradient(w / 2, w / 2, 1, w / 2, w / 2, w / 2);
        gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(0, 0, w, w);
      });
    }
    return this._texSteam;
  }

  _prop(kind, shirtMat, skin) {
    if (!kind) return null;
    const g = new THREE.Group();
    let mesh = null;
    if (kind === 'sapu') {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.2, 5), this.v._mat('bamboo'));
      stem.position.y = 0.6;
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 6), new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: 0.95 }));
      head.position.y = 0.0;
      head.rotation.x = Math.PI;
      g.add(stem, head);
      mesh = g;
      g.userData.hold = 'right';
      g.position.set(0.24, 0.62, 0.06);
    } else if (kind === 'keranjang') {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.4), new THREE.MeshStandardMaterial({ color: 0xc93a2a, roughness: 0.7 }));
      b.position.set(0.3, 0.72, 0.05);
      g.add(b);
      mesh = g;
      g.userData.hold = 'right';
    } else if (kind === 'kipas') {
      const leaf = new THREE.Mesh(new THREE.CircleGeometry(0.16, 12, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0xd7b47a, roughness: 0.9, side: THREE.DoubleSide }));
      leaf.position.set(0.2, 1.05, 0.2);
      leaf.rotation.y = Math.PI / 2;
      g.add(leaf);
      mesh = g;
      g.userData.hold = 'fan';
      g.userData.fan = leaf;
    } else if (kind === 'koran') {
      const paper = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.01, 0.22), new THREE.MeshStandardMaterial({ color: 0xe6e2d4, roughness: 0.95 }));
      paper.position.set(0.14, 0.92, 0.2);
      paper.rotation.x = -0.5;
      g.add(paper);
      mesh = g;
      g.userData.hold = 'right';
    } else if (kind === 'hp') {
      const scr = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.01),
        new THREE.MeshStandardMaterial({ color: 0x0a0f14, emissive: 0x9fd0ff, emissiveIntensity: 0.2, roughness: 0.3 }));
      scr.position.set(0.16, 1.08, 0.16);
      scr.rotation.x = -1.1;
      g.add(scr);
      this.v.registerEmissive(scr.material, 1.6, -1);
      mesh = g;
      g.userData.hold = 'phone';
      g.userData.screen = scr;
      g.userData.mat = scr.material;
    } else if (kind === 'balon') {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), new THREE.MeshStandardMaterial({ color: 0xd94f8a, roughness: 0.35 }));
      ball.position.set(0.28, 1.55, 0.05);
      const str = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.55, 4), new THREE.MeshStandardMaterial({ color: 0xf2f2f2 }));
      str.position.set(0.28, 1.25, 0.05);
      g.add(ball, str);
      mesh = g;
      g.userData.hold = 'right';
      g.userData.balloon = ball;
    } else if (kind === 'bendera') {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 4), new THREE.MeshStandardMaterial({ color: 0xd9d0b8 }));
      pole.position.set(0.24, 1.15, 0.1);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.12), new THREE.MeshStandardMaterial({ color: 0xd42020, side: THREE.DoubleSide, roughness: 0.85 }));
      flag.position.set(0.33, 1.33, 0.1);
      g.add(pole, flag);
      mesh = g;
      g.userData.hold = 'right';
      g.userData.flag = flag;
    } else if (kind === 'mangkok') {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.09, 12), new THREE.MeshStandardMaterial({ color: 0xe8e2d0, roughness: 0.5 }));
      bowl.position.set(0.24, 1.02, 0.16);
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 5), this.v._mat('wood_teak'));
      sp.position.set(0.3, 1.14, 0.18); sp.rotation.z = 0.6;
      g.add(bowl, sp);
      mesh = g;
      g.userData.hold = 'mangkok';
    } else {
      // cangkir kopi biasa (dipegang saat berdiri) + uap tipis
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.085, 8), new THREE.MeshStandardMaterial({ color: 0xe8e4d6, roughness: 0.5 }));
      c.position.set(0.22, 0.98, 0.12);
      g.add(c);
      const steam = [];
      for (let i = 0; i < 2; i++) {
        const q = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.075),
          new THREE.MeshBasicMaterial({ map: this._steamTex(), transparent: true, opacity: 0.3, depthWrite: false }));
        q.position.set(0.22, 1.05 + i * 0.05, 0.12);
        q.userData.y0 = q.position.y; q.userData.ph = i * 0.5;
        g.add(q); steam.push(q);
      }
      mesh = g;
      g.userData.hold = 'kopi';
      g.userData.steam = steam;
    }
    return g;
  }

  _applyPose(npc) {
    const { body, arms, legs, head } = npc;
    if (npc.pose === 'duduk') {
      body.position.y = -0.32;
      for (const leg of legs) leg.rotation.x = -1.35;
      for (const arm of arms) arm.rotation.x = -0.5;
      head.position.y -= 0.02;
    } else if (npc.pose === 'jongkok') {
      body.position.y = -0.42;
      body.scale.y = 0.78;
      for (const leg of legs) leg.rotation.x = -1.7;
    } else if (npc.pose === 'berdiri') {
      for (const arm of arms) arm.rotation.x = -0.12;
    }
  }

  /* ================================ HEWAN ================================ */
  _buildChickens(S) {
    const v = this.v;
    const bulu = this._texBulu;
    // jago: badan merah-hitam, bulu leher merah; betina: cokelat
    const roosterMat = new THREE.MeshStandardMaterial({ color: 0x2a1c1c, roughness: 0.74, bumpMap: bulu, bumpScale: 0.03 });
    const roosterNeck = new THREE.MeshStandardMaterial({ color: 0xa8281a, roughness: 0.7, bumpMap: bulu, bumpScale: 0.026 });
    const henMat = new THREE.MeshStandardMaterial({ color: 0xb07a44, roughness: 0.82, bumpMap: bulu, bumpScale: 0.028 });
    const combMat = new THREE.MeshStandardMaterial({ color: 0xe82020, emissive: 0x3a0606, roughness: 0.55 });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xe2b23a, roughness: 0.6 });
    const spots = [0.09, 0.21, 0.33, 0.44, 0.57, 0.70, 0.82, 0.93];
    spots.forEach((t, k) => {
      const s = S[Math.floor(t * S.length) % S.length];
      const side = k % 2 === 0 ? 1 : -1;
      const lat = Math.max(1.2, s.halfWidth - 0.35 - this.rng() * 0.9);   // di bahu jalan
      const x = s.x + s.nx * side * lat, z = s.z + s.nz * side * lat;
      const y = v.terrainY(x, z);
      const rooster = k % 3 === 0;
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.y = this.rng() * Math.PI * 2;
      this.group.add(g);

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), rooster ? roosterMat : henMat);
      body.scale.set(1, 0.9, 1.35);
      body.position.y = 0.2;
      body.castShadow = true;
      g.add(body);
      const head = new THREE.Group();
      head.position.set(0, 0.34, 0.14);
      g.add(head);
      const skull = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), rooster ? roosterNeck : henMat);
      head.add(skull);
      // blob contact shadow
      const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.52), this._blobMat);
      blob.rotation.x = -Math.PI / 2; blob.position.y = 0.012; blob.renderOrder = 2;
      g.add(blob);
      const comb = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.05, 0.07), combMat);
      comb.position.set(0, 0.07, 0.0);
      head.add(comb);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.06, 6), beakMat);
      beak.rotation.x = Math.PI / 2;
      beak.position.z = 0.06;
      head.add(beak);
      if (rooster) {
        for (let f = 0; f < 3; f++) {
          const tail = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.22, 5), roosterMat);
          tail.position.set(0, 0.28 + f * 0.02, -0.18 - f * 0.015);
          tail.rotation.x = -0.9 - f * 0.25;
          g.add(tail);
        }
      }
      const wings = [];
      for (const sx of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.1, 0.2), rooster ? roosterMat : henMat);
        w.position.set(sx * 0.13, 0.22, 0);
        g.add(w);
        wings.push(w);
      }
      for (const sx of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 5), beakMat);
        leg.position.set(sx * 0.05, 0.07, 0.02);
        g.add(leg);
      }
      this.animals.push({
        kind: 'ayam', group: g, head, wings, x, z, y,
        peck: this.rng() * 6, pecking: 0, flee: 0, vx: 0, vz: 0,
        baseY: y, side, sample: s, rnd: this.rng()
      });
    });
  }

  _buildCats(S) {
    const v = this.v;
    const spots = [0.16, 0.38, 0.62];
    spots.forEach((tt, k) => {
      const s = S[Math.floor(tt * S.length) % S.length];
      const off = s.halfWidth + 0.85;   // di teras pinggir jalan, tidak tertutup rumah
      const x = s.x + s.nx * off, z = s.z + s.nz * off;
      const y = v.terrainY(x, z);
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.y = this.rng() * Math.PI * 2;
      this.group.add(g);
      const mat = new THREE.MeshStandardMaterial({ color: k % 2 ? 0xd99a4a : 0x8a8a8a, roughness: 0.86, bumpMap: this._texBulu, bumpScale: 0.02 });
      const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), this._blobMat);
      blob.rotation.x = -Math.PI / 2; blob.position.y = 0.012; blob.renderOrder = 2;
      g.add(blob);
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.26, 4, 8), mat);
      body.rotation.z = Math.PI / 2;
      body.position.y = 0.12;
      g.add(body);
      const head = new THREE.Group();
      head.position.set(0.22, 0.19, 0);
      g.add(head);
      const skull = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), mat);
      head.add(skull);
      for (const sx of [-0.04, 0.04]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.05, 5), mat);
        ear.position.set(0.02, 0.065, sx);
        ear.rotation.x = sx * 3;
        head.add(ear);
      }
      const tail = new THREE.Group();
      tail.position.set(-0.28, 0.13, 0);
      const tailMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.26, 3, 6), mat);
      tailMesh.rotation.z = 1.2;
      tailMesh.position.set(-0.1, 0.08, 0);
      tail.add(tailMesh);
      g.add(tail);
      this.animals.push({ kind: 'kucing', group: g, head, tail, x, z, y, baseY: y, ph: this.rng() * 6, sample: s, sleeping: k === 1 });
    });
  }

  _buildFeathers() {
    // 18 quad bulu yang dipakai ulang (2–3 helai tiap ayam kaget)
    this.featherMat = new THREE.MeshStandardMaterial({
      map: this._texFeather, color: 0xc9a071, transparent: true, alphaTest: 0.35,
      side: THREE.DoubleSide, roughness: 0.9, depthWrite: false
    });
    const geo = new THREE.PlaneGeometry(0.075, 0.12);
    this.feathers = [];
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(geo, this.featherMat);
      m.visible = false; m.renderOrder = 3;
      this.group.add(m);
      this.feathers.push({ m, life: 0, vx: 0, vy: 0, vz: 0, spin: 0, rot: 0 });
    }
  }

  _spawnFeathers(x, y, z, n = 3) {
    let k = 0;
    for (const f of this.feathers) {
      if (f.life > 0 || k >= n) continue;
      f.life = 1.1 + Math.random() * 0.7;
      f.m.position.set(x + (Math.random() - 0.5) * 0.16, y + 0.2 + Math.random() * 0.12, z + (Math.random() - 0.5) * 0.16);
      f.vx = (Math.random() - 0.5) * 0.9; f.vy = 0.55 + Math.random() * 0.5; f.vz = (Math.random() - 0.5) * 0.9;
      f.spin = (Math.random() - 0.5) * 6; f.rot = Math.random() * 6;
      f.m.visible = true;
      k++;
    }
  }

  /* ================================ UPDATE ================================ */
  update(dt, t, camera) {
    const v = this.v;
    const player = v.player;
    const px = player ? player.group.position.x : 0;
    const pz = player ? player.group.position.z : 0;
    const rainy = v.sky && v.sky.weatherName === 'gerimis';
    const night = v.night || 0;

    /* ---- NPC ---- */
    for (const n of this.npcs) {
      const d = Math.hypot(px - n.x, pz - n.z);
      // LOD: anak-anak pulang saat malam, jauh → detail wajah/jari disembunyikan
      const vis = d < this.lodDist && (!n.dayOnly || night < 0.55 || d < 6);
      n.group.visible = vis;
      n.detail.visible = d < this.lodDist * 0.45;

      // reaksi ke pembalap
      n.group.rotation.y = n.yaw;
      const toPlayer = Math.atan2(px - n.x, pz - n.z);
      let rel = toPlayer - n.yaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      const lookTarget = d < 14 ? THREE.MathUtils.clamp(rel, -1.0, 1.0) : 0;
      n.lookYaw += (lookTarget - n.lookYaw) * Math.min(1, dt * 4);
      n.head.rotation.y = n.lookYaw;

      if (d < 1.9 && player && player.speed > 2) {       // kaget melompat
        if (n.react <= 0) n.jump = 0.55;
        n.react = 1.6;
      }
      n.react = Math.max(0, n.react - dt);
      n.jump += (-n.jump * 28 - 0) * dt;   // pegas sederhana
      n.jump *= 0.86;
      n.group.position.y = n.baseY + Math.max(0, Math.sin(n.jump * 6) * n.jump * 0.5);

      if (d < 7 && n.react <= 0) { n.wave = Math.min(1, n.wave + dt * 2); n.clap = Math.min(1, n.clap + dt * 2); }
      else { n.wave = Math.max(0, n.wave - dt * 1.5); n.clap = Math.max(0, n.clap - dt * 1.5); }

      // animasi tangan: melambai / bertepuk / gestur bicara
      const arms = n.arms;
      if (arms.length === 2) {
        const w = n.wave, c = n.clap;
        arms[1].rotation.x = -0.12 - w * 1.5 + Math.sin(t * 12 + n.seed) * w * 0.4;
        arms[1].rotation.z = -(0.2 + w * 0.6 + Math.sin(t * 9 + n.seed) * 0.25 * w);
        arms[0].rotation.x = -0.12 - c * 1.2 + Math.sin(t * 14 + n.seed) * c * 0.5;
        arms[0].rotation.z = 0.2 + c * (0.5 + Math.sin(t * 14) * 0.4);
        // gestur mengobrol
        if (c > 0.3 && Math.sin(t * 1.3 + n.seed) > 0.6) arms[0].rotation.x -= 0.5;
      }
      if (n.pose === 'duduk' && n.legs.length) {
        for (const leg of n.legs) leg.rotation.x = -1.35 + Math.sin(t * 0.8 + n.seed) * 0.03;
      }
      // kedip mata
      const blink = (Math.sin(t * 1.7 + n.seed * 3) > 0.985);
      for (const e of n.eyes) e.scale.y = blink ? 0.2 : 1;
      // alis bergerak: naik saat kaget, miring saat melambai/mengobrol
      const surprise = n.react > 0.2 ? 1 : 0;
      for (const b of n.brows) {
        b.position.y = b.userData.y0 + surprise * 0.016 + Math.sin(t * 3.1 + n.seed) * 0.002;
        b.rotation.z = b.userData.side * (surprise ? 0.18 : n.wave > 0.4 ? -0.12 : 0);
      }
      // mulut: teriak kalau kaget, senyum kalau melambai
      n.mouth.scale.set(n.react > 0.2 ? 1.5 : n.wave > 0.4 ? 1.2 : 1, n.react > 0.2 ? 2.6 : 1, 1);

      // pejalan kaki melanglang di bahu jalan
      if (n.walker) {
        const S = v.samples;
        const idx = ((n.sampleIdx || 0) + dt * 0.9 * n.walkDir * 2) % S.length;
        n.sampleIdx = (idx + S.length) % S.length;
        const s = S[Math.floor(n.sampleIdx)];
        const lat = s.halfWidth + 1.2;
        n.x = s.x + s.nx * lat; n.z = s.z + s.nz * lat;
        n.y = v.terrainY(n.x, n.z);
        n.group.position.x = n.x;
        n.group.position.z = n.z;
        n.baseY = n.y;
        n.yaw = Math.atan2(s.tx * n.walkDir, s.tz * n.walkDir);
        // langkah kaki
        const sw = Math.sin(t * 6 + n.seed);
        n.legs[0].rotation.x = sw * 0.5;
        n.legs[1].rotation.x = -sw * 0.5;
      }

      // properti: kipas, hp, balon
      if (n.prop) {
        const hold = n.prop.userData.hold;
        if (hold === 'fan') n.prop.userData.fan.rotation.z = Math.sin(t * 6 + n.seed) * 0.6;
        if (hold === 'phone') {
          const screen = n.prop.userData.screen;
          screen.material.emissiveIntensity = 0.15 + night * 1.8;
          screen.rotation.z = Math.sin(t * 1.1 + n.seed) * 0.1;
        }
        if (hold === 'kopi' && n.prop.userData.steam) {
          for (const q of n.prop.userData.steam) {
            const k = (t * 0.35 + q.userData.ph) % 1;
            q.position.y = q.userData.y0 + k * 0.09;
            q.rotation.y = Math.sin(t * 1.4 + q.userData.ph * 9) * 0.5;
            q.material.opacity = 0.3 * Math.sin(k * Math.PI);
          }
        }
        if (hold === 'balloon') n.prop.userData.balloon.position.y = 1.55 + Math.sin(t * 1.8 + n.seed) * 0.06;
        if (hold === 'flag') n.prop.userData.flag.rotation.y = Math.sin(t * 9 + n.seed) * 0.5;
      }
      // berteduh saat gerimis → geser ke teras (menjauhi bahu jalan) & menunduk
      if (rainy && !n.small && !n.walker) {
        const s = n.sample, off = 1.7;
        const tx = s.x + s.nx * (s.halfWidth + off), tz = s.z + s.nz * (s.halfWidth + off);
        const shelterYaw = Math.atan2(tx - n.x, tz - n.z);
        if (Math.hypot(tx - n.x, tz - n.z) > 0.4) {
          n.x += Math.sin(shelterYaw) * dt * 0.9; n.z += Math.cos(shelterYaw) * dt * 0.9;
          n.group.position.x = n.x; n.group.position.z = n.z;
          n.yaw = shelterYaw;
        }
        n.head.rotation.x = 0.3;
      } else if (!n.dayOnly) {
        n.head.rotation.x *= 0.9;
      }
    }

    /* ---- AYAM ---- */
    for (const a of this.animals) {
      if (a.kind !== 'ayam') continue;
      const d = Math.hypot(px - a.x, pz - a.z);
      if (d < 3.4 && player && player.speed > 1.5) {
        if (a.flee <= 0) {
          this._spawnFeathers(a.x, a.y, a.z, 2 + (this.rng() < 0.5 ? 1 : 0));
          if (v.onChickenScared) v.onChickenScared(a.x, a.y, a.z);
        }
        a.flee = 1.2;
      }
      a.flee = Math.max(0, a.flee - dt);
      if (a.flee > 0) {
        // lari menjauh + kepak sayap
        const dirX = (a.x - px) / (d || 1), dirZ = (a.z - pz) / (d || 1);
        a.x += dirX * dt * 3.2;
        a.z += dirZ * dt * 3.2;
        a.group.position.set(a.x, v.terrainY(a.x, a.z), a.z);
        a.group.rotation.y = Math.atan2(dirX, dirZ);
        a.wings[0].rotation.z = Math.sin(t * 26) * 0.9;
        a.wings[1].rotation.z = -Math.sin(t * 26) * 0.9;
        a.group.position.y += Math.abs(Math.sin(t * 14)) * 0.05;
      } else {
        a.wings[0].rotation.z = 0; a.wings[1].rotation.z = 0;
        // mematuk
        a.peck -= dt;
        if (a.peck < 0) { a.pecking = 0.9; a.peck = 1.5 + Math.random() * 3; }
        if (a.pecking > 0) {
          a.pecking -= dt;
          a.head.rotation.x = Math.max(0, Math.sin((0.9 - a.pecking) * 9)) * 1.1;
        } else {
          a.head.rotation.x *= 0.9;
          a.head.rotation.y = Math.sin(t * 0.9 + a.rnd * 9) * 0.5;
        }
      }
    }

    /* ---- KUCING ---- */
    for (const a of this.animals) {
      if (a.kind !== 'kucing') continue;
      const d = Math.hypot(px - a.x, pz - a.z);
      a.tail.rotation.y = Math.sin(t * 2.2 + a.ph) * 0.6;
      a.tail.rotation.z = Math.sin(t * 1.3 + a.ph) * 0.25;
      if (d < 9) {
        const toP = Math.atan2(px - a.x, pz - a.z) - a.group.rotation.y;
        a.head.rotation.y += (THREE.MathUtils.clamp(toP, -1.1, 1.1) - a.head.rotation.y) * Math.min(1, dt * 3);
        a.head.rotation.x = a.sleeping ? 0.4 : 0;
      }
      a.group.scale.y = a.sleeping ? 0.8 + Math.sin(t * 1.6 + a.ph) * 0.03 : 1;
    }

    /* ---- BULU BETEBARAN ---- */
    for (const f of this.feathers) {
      if (f.life <= 0) continue;
      f.life -= dt;
      if (f.life <= 0) { f.m.visible = false; continue; }
      f.vy -= 1.6 * dt;                       // gravitasi ringan
      f.vy *= 1 - 1.4 * dt;                   // bulu melambat di udara
      f.vx *= 1 - 1.1 * dt; f.vz *= 1 - 1.1 * dt;
      const p = f.m.position;
      p.x += (f.vx + Math.sin(t * 6 + f.rot) * 0.25) * dt;
      p.y = Math.max(0.015, p.y + f.vy * dt);
      p.z += (f.vz + Math.cos(t * 5 + f.rot) * 0.25) * dt;
      f.rot += f.spin * dt;
      f.m.rotation.set(f.rot * 0.7, f.rot, f.rot * 0.5);
      f.m.scale.setScalar(Math.min(1, f.life * 2.2));
    }
  }
}
