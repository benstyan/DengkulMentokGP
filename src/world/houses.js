/* ============================================================================
   Dengkul Mentok GP — FASE 5 · HouseVariationsBuilder
   6 tipe arsitektur rumah kampung Indonesia yang ditata rapat di kiri-kanan
   lintasan. Semua geometri statis DIGABUNG per material (mergeGeometries)
   sehingga ~40 rumah hanya memakan belasan draw call → FPS aman.

   Prinsip:
   • tiap rumah punya seed sendiri → tidak ada dua rumah kembar
     (ukuran, skala ±10–15%, warna plester, tipe atap, pagar, properti acak)
   • semua bagian menapak tanah (position.y dihitung dari terrainY/roadY)
   • elemen bergerak (tirai, kipas, TV) dipisah ke group dinamis
   ============================================================================ */
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ------------------------------ RNG deterministik ------------------------------ */
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* ------------------------------ GEOGRAFI CACHE ------------------------------ */
const G = {};
const gBox = () => G.box || (G.box = new THREE.BoxGeometry(1, 1, 1));
const gCyl = () => G.cyl || (G.cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 10));
const gSph = () => G.sph || (G.sph = new THREE.SphereGeometry(0.5, 10, 7));
const gPyr = () => G.pyr || (G.pyr = new THREE.ConeGeometry(0.5, 1, 4));
const gPln = () => G.pln || (G.pln = new THREE.PlaneGeometry(1, 1));

/* ------------------------------ TEXTURE KANVAS ------------------------------ */
function signTexture(text, opts = {}) {
  const w = opts.width || 512, h = opts.height || 160;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = opts.bg || '#f4eddc';
  ctx.fillRect(0, 0, w, h);
  if (opts.border) {
    ctx.strokeStyle = opts.border; ctx.lineWidth = Math.max(5, h * 0.06);
    ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth);
  }
  ctx.fillStyle = opts.fg || '#1d2a52';
  const base = Math.round(h * (opts.ratio || 0.42));
  ctx.font = `bold ${base}px "Segoe UI", system-ui, sans-serif`;
  const tw = ctx.measureText(text).width, maxW = w * 0.9;
  if (tw > maxW) ctx.font = `bold ${Math.floor(base * maxW / tw)}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + h * 0.02);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function curtainTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d9c9a8'; ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * 128, y = Math.random() * 128;
    ctx.fillStyle = `hsla(${20 + Math.random() * 40}, ${45 + Math.random() * 25}%, ${62 + Math.random() * 18}%, 0.8)`;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 4, y + Math.sin(a) * 4, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  for (let i = 0; i < 128; i += 8) ctx.fillRect(0, i, 128, 1.4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function calendarTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 168;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f6f2e6'; ctx.fillRect(0, 0, 128, 168);
  ctx.fillStyle = '#c0392b'; ctx.fillRect(0, 0, 128, 42);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 20px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('AGUSTUS', 64, 29);
  ctx.fillStyle = '#222'; ctx.font = '12px system-ui';
  for (let r = 0; r < 5; r++) for (let k = 0; k < 7; k++) ctx.fillText(String(r * 7 + k + 1), 12 + k * 17, 62 + r * 20);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ============================================================================
   HOUSE VARIATIONS BUILDER
   ============================================================================ */
export class HouseVariationsBuilder {
  constructor({ village, seed = 7771234 }) {
    this.v = village;
    this.rng = mulberry32(seed);
    this.group = new THREE.Group();
    this.group.name = 'houses';
    this.dynamic = new THREE.Group();
    this.dynamic.name = 'house-dynamic';
    this.batches = new Map();
    this.tints = new Map();
    this.textures = new Map();
    this.base = new THREE.Matrix4();
    this.stats = { houses: 0, byType: {} };
    this._closedCtx = null;
  }

  r(a, b) { return a + this.rng() * (b - a); }
  pick(arr) { return arr[Math.floor(this.rng() * arr.length)]; }
  chance(p) { return this.rng() < p; }

  /* ------------------------------- MATERIAL ------------------------------- */
  resolveMat(key) {
    // 'rgbhex' polos (diawali '#') → material standar biasa
    if (key[0] === '#') {
      let plain = this.tints.get(key);
      if (!plain) {
        plain = new THREE.MeshStandardMaterial({ color: new THREE.Color(key), roughness: 0.78, metalness: 0.04 });
        this.tints.set(key, plain);
      }
      return plain;
    }
    const i = key.indexOf('#');
    if (i < 0) return this.v._mat(key);
    let m = this.tints.get(key);
    if (!m) {
      m = this.v._mat(key.slice(0, i)).clone();
      m.color.set('#' + key.slice(i + 1));
      m.userData.dengkul = { key, kind: 'standard' };
      this.tints.set(key, m);
    }
    return m;
  }

  tex(key, make) {
    let t = this.textures.get(key);
    if (!t) { t = make(); this.textures.set(key, t); }
    return t;
  }

  /* --------------------------- BATCH GEOMETRI STATIS --------------------------- */
  push(matKey, g, px, py, pz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(px, py, pz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
      new THREE.Vector3(sx, sy, sz)
    );
    m.premultiply(this.base);
    let b = this.batches.get(matKey);
    if (!b) { b = { geos: [] }; this.batches.set(matKey, b); }
    b.geos.push(g.clone().applyMatrix4(m));
  }

  box(mat, w, h, d, x, y, z, ry = 0) { this.push(mat, gBox(), x, y, z, 0, ry, 0, w, h, d); }
  cyl(mat, rad, h, x, y, z, rx = 0, rz = 0) { this.push(mat, gCyl(), x, y, z, rx, 0, rz, rad * 2, h, rad * 2); }
  sph(mat, rad, x, y, z, sy = 1) { this.push(mat, gSph(), x, y, z, 0, 0, 0, rad * 2, rad * 2 * sy, rad * 2); }
  pyr(mat, w, h, d, x, y, z) { this.push(mat, gPyr(), x, y, z, 0, Math.PI / 4, 0, w, h, d); }
  /* bidang tipis dua sisi (kain, kaca, papan) — pakai box 2 cm agar ikut ter-merge */
  sheet(mat, w, h, x, y, z, ry = 0, rx = 0, rz = 0) { this.push(mat, gBox(), x, y, z, rx, ry, rz, w, h, 0.02); }

  flush() {
    for (const [key, b] of this.batches) {
      if (!b.geos.length) continue;
      const merged = mergeGeometries(b.geos, false);
      const mat = this.resolveMat(key);
      if (merged) {
        const mesh = new THREE.Mesh(merged, mat);
        mesh.castShadow = true; mesh.receiveShadow = true;
        mesh.name = 'house-batch-' + key;
        this.group.add(mesh);
      } else {
        for (const g of b.geos) {
          const mesh = new THREE.Mesh(g, mat);
          mesh.castShadow = true; mesh.receiveShadow = true;
          this.group.add(mesh);
        }
      }
      b.geos.length = 0;
    }
    this.batches.clear();
  }

  /* ================================ RUMAH ================================ */
  /**
   * @param {{x:number,z:number,y:number,yaw:number,index:number}} slot
   *        yaw: arah hadap rumah (sumbu +Z lokal menuju jalan)
   */
  buildHouseAt(slot, typeIdx) {
    const TYPES = HouseVariationsBuilder.TYPES;
    const type = TYPES[typeIdx % TYPES.length];
    const hseed = (slot.index * 2654435761) >>> 0;
    const rng = mulberry32(hseed ^ 0x9e3779b9);
    const rr = (a, b) => a + rng() * (b - a);
    const pk = (arr) => arr[Math.floor(rng() * arr.length)];
    const ch = (p) => rng() < p;

    // variasi skala ±10–15 % per rumah
    const scale = 0.90 + rng() * 0.26;
    this.base = new THREE.Matrix4()
      .makeTranslation(slot.x, slot.y, slot.z)
      .multiply(new THREE.Matrix4().makeRotationY(slot.yaw))
      .multiply(new THREE.Matrix4().makeScale(scale, scale, scale));

    const spec = type.dims(rr, pk);
    const b = this;
    const open = rng() < 0.24;   // sebagian kecil rumah berpintu terbuka
    type.build(b, spec, { rr, pk, ch, slot, open });

    // ---- dressing halaman (acak per rumah, tidak ada yang kembar) ----
    const front = spec.d / 2;
    if (ch(0.8)) b.fence(front + 2.0, spec.w + 1.4, pk(['bambu', 'bata', 'besi']), ch(0.4));
    const potCount = 1 + Math.floor(rng() * 3);
    for (let k = 0; k < potCount; k++) {
      b.pot(rr(-spec.w / 2, spec.w / 2), rr(front + 0.6, front + 1.5), pk(['kaleng', 'ember', 'ban', 'tanah']), pk(['lidah', 'pandan', 'bougen', 'cabai', 'daun']));
    }
    b.terasProps(front + 0.55, spec.w, {
      rr,
      chair: ch(0.55) ? pk(['2f8a5a', '3f6fbf', 'c94f3a']) : null,
      chair2: ch(0.3) ? pk(['2f8a5a', '3f6fbf']) : null,
      table: ch(0.5), tikar: ch(0.3), keset: ch(0.6), sandal: ch(0.5),
      rak: ch(0.35), jemuran: ch(0.4), sangkar: ch(0.25), tumpukan: ch(0.3),
      emberCucian: ch(0.3), tanamanRambat: ch(0.5)
    });
    b.identity(ch(0.45) ? 1 : null, front, spec.w, { rr, pk });
    if (open) b.interior(spec.w, spec.d, { rr, pk });

    // kolisi + contact shadow (dihitung di dunia, tidak kena skala lokal)
    const w = spec.w * scale, d = spec.d * scale, h = spec.h * scale;
    const dirX = Math.sin(slot.yaw), dirZ = Math.cos(slot.yaw);
    const cx = slot.x + dirX * (spec.frontOffset || 0) * scale;
    const cz = slot.z + dirZ * (spec.frontOffset || 0) * scale;
    this.v.addCollider(cx, cz, w / 2 + 0.15, (spec.d * scale + (spec.teras || 0) * scale) / 2 + 0.15, slot.yaw, h + 1.0, 'rumah');
    this.v.addContactShadow(cx, slot.y, cz, w + 1.6, d + 2.2 + (spec.teras || 0), slot.yaw, 1);

    this.stats.houses++;
    this.stats.byType[type.id] = (this.stats.byType[type.id] || 0) + 1;
  }

  /* ------------------------- ELEMEN DIPAKAI BERSAMA ------------------------- */
  /** atap pelana: dua bidang miring + tutup bubungan */
  gableRoof(mat, w, d, h, y, overhang = 0.45, thick = 0.1) {
    const ww = w + overhang * 2, dd = d + overhang * 2;
    const slope = Math.atan2(h, dd / 2);
    const len = Math.hypot(h, dd / 2);
    this.push(mat, gBox(), 0, y + h / 2, -dd / 4, slope, 0, 0, ww, thick, len);
    this.push(mat, gBox(), 0, y + h / 2, dd / 4, -slope, 0, 0, ww, thick, len);
    this.push(mat, gBox(), 0, y + h + 0.02, 0, 0, 0, 0, ww, 0.13, 0.22);
  }
  /** atap limas (pyr) */
  hipRoof(mat, w, d, h, y) {
    this.pyr(mat, w + 0.5, h, d + 0.5, 0, y + h / 2, 0);
  }
  /** atap seng datar miring 1 arah */
  shedRoof(mat, w, d, y, rise = 0.35, thick = 0.09) {
    const slope = Math.atan2(rise, d);
    const len = Math.hypot(rise, d);
    this.push(mat, gBox(), 0, y + rise / 2, 0, -slope, 0, 0, w + 0.5, thick, len + 0.4);
  }

  /** talang + pipa turun ke selokan */
  gutter(y, w, z, matKey = 'roof_metal_rust') {
    this.box(matKey, w, 0.1, 0.13, 0, y, z);
    this.cyl(matKey, 0.055, 2.2, w / 2 - 0.15, y - 1.1, z, 0, 0);
  }

  /** kusen + daun pintu (boleh terbuka) */
  door(x, z, openAmt = 0, matKey = 'wood_teak', hh = 1.95, ww = 0.86) {
    const fk = 'wood_teak';
    const ty = 0.08;
    // kusen: dua tiang + ambang atas (bukaan tetap kosong)
    this.box(fk, ty, hh + 0.1, 0.18, x - ww / 2 - ty / 2, hh / 2, z);
    this.box(fk, ty, hh + 0.1, 0.18, x + ww / 2 + ty / 2, hh / 2, z);
    this.box(fk, ww + ty * 2, ty, 0.18, x, hh + 0.05, z);
    if (openAmt > 0.02) {
      // daun pintu mengayun ke dalam, engsel di sisi kiri
      const a = openAmt * Math.PI * 0.46;
      const hx = x - ww / 2;
      const cx = hx + Math.cos(a) * (ww / 2);
      const cz = z - Math.sin(a) * (ww / 2);
      this.push(matKey, gBox(), cx, hh / 2, cz, 0, a, 0, ww, hh, 0.05);
    } else {
      this.box(matKey, ww, hh, 0.05, x, hh / 2, z + 0.04);
      this.sph('chrome_rim', 0.035, x + ww / 2 - 0.12, hh * 0.48, z + 0.09); // gagang
    }
  }

  /** jendela: kusen, kaca, teralis, tirai (opsional) */
  window(x, y, z, ww, hh, opts = {}) {
    const glassKey = opts.glass || 'glass_dirty';
    this.box('wood_teak', ww + 0.14, hh + 0.14, 0.1, x, y, z - 0.02);
    this.box(glassKey, ww, hh, 0.35, x, y, z - 0.12);
    if (opts.nako) {
      for (let k = -2; k <= 2; k++) this.box('wood_teak', ww, 0.05, 0.06, x, y + k * hh / 5.2, z + 0.02, 0);
    } else {
      this.box('wood_teak', 0.05, hh, 0.06, x, y, z + 0.02);
    }
    if (opts.teralis) {
      for (let k = -2; k <= 2; k++) this.cyl('bike_steel', 0.014, hh + 0.1, x + k * ww / 5, y, z + 0.09);
      this.cyl('bike_steel', 0.016, ww + 0.1, x, y, z + 0.09, 0, Math.PI / 2);
    }
    if (opts.curtain) this.sheet('#' + (opts.curtainColor || 'd9c9a8'), ww * 0.92, hh * 0.92, x, y, z - 0.3);
  }

  /** roster ventilasi berlubang nyata (lubang dibentuk dari 4 bilah) */
  roster(x, y, z, cols = 3, rows = 2) {
    const cw = 0.22, chh = 0.22;
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const px = x + (i - (cols - 1) / 2) * (cw + 0.05);
        const py = y + (j - (rows - 1) / 2) * (chh + 0.05);
        this.box('plaster_cracked', cw, 0.045, 0.1, px, py + chh / 2, z);
        this.box('plaster_cracked', cw, 0.045, 0.1, px, py - chh / 2, z);
        this.box('plaster_cracked', 0.045, chh, 0.1, px - cw / 2, py, z);
        this.box('plaster_cracked', 0.045, chh, 0.1, px + cw / 2, py, z);
      }
    }
  }

  /** teras: lantai + tiang + kanopi */
  teras(w, d, y, floorMat, canopyMat = 'roof_metal_rust', roofY = 2.6) {
    this.box(floorMat, w, 0.16, d, 0, y + 0.08, d / 2);
    for (const sx of [-1, 1]) {
      this.box('plaster_cracked', 0.18, roofY, 0.18, sx * (w / 2 - 0.2), roofY / 2 + 0.1, d - 0.16);
    }
    this.push(canopyMat, gBox(), 0, roofY + 0.22, d / 2 + 0.12, -0.14, 0, 0, w + 0.35, 0.08, d + 0.4);
  }

  /* -------------------------------- DRESSING -------------------------------- */
  /** pagar + gerbang (dipanggil di depan rumah, z = depan) */
  fence(z, w, kind, gateOpen) {
    const half = w / 2;
    if (kind === 'bambu') {
      for (let i = -half; i <= half; i += 0.16) {
        const hh = 1.05 + (Math.sin(i * 7) * 0.05);
        this.cyl('bamboo', 0.035, hh, i, hh / 2, z + 0.05);
      }
      this.box('bamboo', w, 0.07, 0.07, 0, 0.75, z + 0.05);
      this.box('bamboo', w, 0.07, 0.07, 0, 0.3, z + 0.05);
    } else if (kind === 'bata') {
      this.box('brick_mossy', w, 1.0, 0.16, 0, 0.5, z + 0.05);
      this.box('plaster_cracked', w, 0.1, 0.24, 0, 1.05, z + 0.05);
      for (const sx of [-1, 1]) this.box('plaster_cracked', 0.24, 1.35, 0.24, sx * half, 0.67, z + 0.05);
    } else {
      for (let i = -half; i <= half; i += 0.42) {
        this.box('bike_steel', 0.06, 1.1, 0.06, i, 0.55, z + 0.05);
      }
      this.box('bike_steel', w, 0.06, 0.06, 0, 1.05, z + 0.05);
      this.box('bike_steel', w, 0.06, 0.06, 0, 0.3, z + 0.05);
    }
    // gerbang (kayu/ besi) — bisa miring/menganggur
    const gx = -half * 0.45;
    const gapMat = kind === 'besi' ? 'bike_steel' : 'wood_teak';
    const ang = gateOpen ? this.r(0.35, 1.05) : 0;
    this.push(gapMat, gBox(), gx, 0.72, z + 0.02, 0, ang, 0, 1.0, 1.35, 0.06);
    // lampu pilar
    this.sph('chrome_rim', 0.075, half + 0.1, 1.18, z + 0.05);
  }

  /**
   * Cangkang rumah: 4 panel dinding (bukan kotak padat) supaya interior benar-
   * benar bisa dilihat saat pintu terbuka, plus lantai dalam.
   * doorX = posisi pintu pada sumbu X lokal, doorW = lebar bukaan.
   */
  shell(matKey, w, d, h, doorX = 0, doorW = 1.0, t = 0.14, y0 = 0) {
    const cy = y0 + h / 2;
    // dinding belakang & samping
    this.box(matKey, w, h, t, 0, cy, -d / 2 + t / 2);
    for (const sx of [-1, 1]) this.box(matKey, t, h, d, sx * (w / 2 - t / 2), cy, 0);
    // dinding depan: dua segmen mengapit pintu
    const leftW = (doorX - doorW / 2) - (-w / 2);
    const rightW = (w / 2) - (doorX + doorW / 2);
    if (leftW > 0.05) this.box(matKey, leftW, h, t, -w / 2 + leftW / 2, cy, d / 2 - t / 2);
    if (rightW > 0.05) this.box(matKey, rightW, h, t, w / 2 - rightW / 2, cy, d / 2 - t / 2);
    // ambang atas pintu
    const lintelH = Math.max(0.05, h - 2.05);
    this.box(matKey, doorW + 0.1, lintelH, t, doorX, y0 + 2.05 + lintelH / 2, d / 2 - t / 2);
    // lantai dalam (keramik) — menapak tepat di atas terrain lokal
    const fy = y0 > 0 ? y0 + 0.02 : this._groundLocal(0, 0) + 0.04;
    this.box('#' + 'cfc8b8', w - 0.3, 0.06, d - 0.3, 0, fy, 0);
  }

  /** pot & tanaman (kaleng cat / ember / ban / tanah liat) */
  pot(x, z, kind, plant) {
    const y = this._groundLocal(x, z);
    if (kind === 'kaleng') {
      this.cyl('roof_metal_rust', 0.14, 0.3, x, y + 0.15, z);
    } else if (kind === 'ember') {
      this.cyl('#' + this.pick(['3f6fbf', 'c94f3a', 'e0b83c']), 0.17, 0.32, x, y + 0.16, z);
    } else if (kind === 'ban') {
      this.push('plaster_cracked', gCyl(), x, y + 0.11, z, 0, 0, 0, 0.62, 0.22, 0.62);
      this.cyl('dirt', 0.24, 0.2, x, y + 0.12, z);
    } else {
      this.cyl('plaster_cracked', 0.16, 0.28, x, y + 0.14, z);
    }
    const top = y + 0.3;
    if (plant === 'lidah') {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        this.push('#' + '2f5a22', gBox(), x + Math.cos(a) * 0.07, top + 0.24, z + Math.sin(a) * 0.07, 0.4 * Math.sin(a), a, 0.4 * Math.cos(a), 0.07, 0.5, 0.02);
      }
    } else if (plant === 'pandan') {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        this.push('#' + '3f6b2a', gBox(), x + Math.cos(a) * 0.05, top + 0.3, z + Math.sin(a) * 0.05, 0.35 * Math.sin(a), a, 0.35 * Math.cos(a), 0.06, 0.62, 0.02);
      }
    } else if (plant === 'bougen') {
      this.sph('#' + '5a7a2a', 0.2, x, top + 0.24, z, 0.9);
      for (let k = 0; k < 5; k++) this.sph('#' + 'd5488a', 0.05, x + this.r(-0.16, 0.16), top + 0.3 + this.r(-0.05, 0.16), z + this.r(-0.16, 0.16));
    } else if (plant === 'cabai') {
      this.cyl('#' + '2f5a22', 0.025, 0.42, x, top + 0.2, z);
      this.sph('#' + '3d6b2a', 0.13, x, top + 0.42, z);
      for (let k = 0; k < 4; k++) this.sph('#' + 'c4302a', 0.025, x + this.r(-0.1, 0.1), top + 0.42 + this.r(-0.1, 0.08), z + this.r(-0.1, 0.1));
    } else {
      this.sph('#' + '3d6b2a', 0.17, x, top + 0.2, z, 1.1);
    }
    // contact shadow kecil di bawah pot
    this.v.addContactShadowLocal(this.base, x, y, z, 0.5, 0.5, 0.7);
  }

  /** kursi plastik / rotan */
  chair(x, z, matKey, h = 0.42) {
    const y = this._groundLocal(x, z);
    this.box(matKey, 0.44, 0.05, 0.44, x, y + h, z);
    for (const [dx, dz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) {
      this.box(matKey, 0.04, h, 0.04, x + dx, y + h / 2, z + dz);
    }
    this.box(matKey, 0.44, 0.42, 0.05, x, y + h + 0.21, z - 0.2);
  }

  /** rak, meja, barang kecil di teras */
  terasProps(z, w, opts) {
    const yz = this._groundLocal(0, z);
    const { rr } = opts;
    if (opts.chair) this.chair(-w / 2 + 0.55, z + 0.45, '#' + opts.chair);
    if (opts.chair2) this.chair(-w / 2 + 1.15, z + 0.6, '#' + opts.chair2);
    if (opts.table) {
      this.box('wood_teak', 0.6, 0.05, 0.55, -w / 2 + 0.85, yz + 0.62, z + 0.25);
      for (const [dx, dz] of [[-0.25, -0.22], [0.25, -0.22], [-0.25, 0.22], [0.25, 0.22]]) {
        this.box('wood_teak', 0.045, 0.6, 0.045, -w / 2 + 0.85 + dx, yz + 0.32, z + 0.25 + dz);
      }
      this.cyl('chrome_rim', 0.045, 0.09, -w / 2 + 0.7, yz + 0.69, z + 0.18); // cangkir
      this.cyl('glass_dirty', 0.11, 0.2, -w / 2 + 1.05, yz + 0.75, z + 0.35); // toples kerupuk
    }
    if (opts.tikar) this.box('#' + '9a7b4a', 1.0, 0.015, 0.7, w / 2 - 0.9, yz + 0.02, z + 0.35);
    if (opts.keset) this.box('#' + '6b5a3a', 0.5, 0.02, 0.34, 0.0, yz + 0.02, z + 0.1);
    if (opts.sandal) {
      for (const s of [-1, 1]) {
        this.box('#' + '222428', 0.11, 0.03, 0.26, 0.32 + s * 0.12, yz + 0.02, z + 0.05, s * 0.2);
      }
    }
    if (opts.rak) {
      this.box('wood_teak', 0.9, 0.06, 0.3, w / 2 - 0.8, yz + 0.3, z + 0.5);
      this.box('wood_teak', 0.9, 0.06, 0.3, w / 2 - 0.8, yz + 0.62, z + 0.5);
      for (const dx of [-0.4, 0.4]) this.box('wood_teak', 0.05, 0.66, 0.28, w / 2 - 0.8 + dx, yz + 0.33, z + 0.5);
      for (let k = 0; k < 3; k++) this.box('#' + this.pick(['2b2f3a', '6b2f2f', 'e6e2d6']), 0.18, 0.1, 0.26, w / 2 - 1.1 + k * 0.22, yz + 0.38, z + 0.5);
    }
    if (opts.jemuran) {
      const y0 = this._groundLocal(w / 2 + 0.3, z + 1.4);
      this.cyl('bamboo', 0.045, 2.0, w / 2 - 0.1, y0 + 1.0, z + 1.2);
      this.cyl('bamboo', 0.045, 2.0, w / 2 + 1.7, y0 + 1.0, z + 1.6);
      this.push('bamboo', gBox(), w / 2 + 0.8, y0 + 1.95, z + 1.4, 0, 0.22, 0, 2.1, 0.03, 0.03);
      for (let k = 0; k < 3; k++) {
        this.push('#' + this.pick(['c94f3a', 'e0d6c0', '3f6fbf', '7a9a4a']), gBox(),
          w / 2 + 0.25 + k * 0.62, y0 + 1.48, z + 1.32 + k * 0.13, 0, 0.22 + this.r(-0.1, 0.1), 0, 0.36, 0.55 + this.r(-0.15, 0.15), 0.02);
      }
    }
    if (opts.sangkar) {
      const y0 = this._groundLocal(0.2, z + 0.4);
      this.cyl('bamboo', 0.02, 1.5, w / 2 - 0.3, y0 + 1.6, z + 0.35);
      this.cyl('bamboo', 0.018, 0.3, w / 2 - 0.3, y0 + 2.45, z + 0.35);
      this.sph('#' + 'c9a24a', 0.2, w / 2 - 0.3, y0 + 2.2, z + 0.35, 1.5);
    }
    if (opts.tumpukan) {
      const y0 = this._groundLocal(-w / 2 + 0.2, z + 0.9);
      for (let k = 0; k < 4; k++) {
        this.cyl('wood_teak', 0.07, 0.7, -w / 2 + 0.1 + k * 0.13, y0 + 0.07 + (k % 2) * 0.12, z + 0.85, Math.PI / 2, 0);
      }
    }
    if (opts.emberCucian) {
      const y0 = this._groundLocal(w / 2 - 0.2, z + 0.8);
      this.cyl('#' + this.pick(['3f6fbf', 'd8d4c8', 'c94f3a']), 0.25, 0.42, w / 2 - 0.25, y0 + 0.21, z + 0.75);
    }
    if (opts.tanamanRambat) {
      for (let k = 0; k < 8; k++) {
        this.sph('#' + this.pick(['3d6b2a', '4a7a30', '2f5a22']), 0.16, -w / 2 + 0.05 + k * (w / 8), 0.9 + Math.sin(k) * 0.35, z + 0.14, 0.75);
      }
      if (this.chance(0.5)) {
        for (let k = 0; k < 4; k++) this.sph('#' + 'd5488a', 0.06, -w / 2 + 0.3 + k * (w / 5), 1.05 + this.r(-0.2, 0.2), z + 0.2);
      }
    }
    return yz;
  }

  _groundLocal(x, z) {
    // ubah koordinat lokal → dunia, ambil tinggi terrain, lalu kembalikan ke lokal
    const e = this.base.elements;
    const wx = e[12] + e[0] * x + e[8] * z;
    const wz = e[14] + e[2] * x + e[10] * z;
    const wy = this.v.terrainY(wx, wz);
    // base sudah berskala → kembalikan ke satuan lokal (bagi skala Y)
    const sy = Math.hypot(e[1], e[5], e[9]) || 1;
    return (wy - e[13]) / sy + 0.02;
  }

  /* ------------------------------ IDENTITAS LOKAL ------------------------------ */
  identity(signSlot, z, w, opts) {
    const { rr, pk } = opts;
    // nomor rumah
    this.box('plaster_cracked', 0.3, 0.2, 0.03, 0.0, 1.9, z + 0.06);
    this.box('#' + 'f3e2b6', 0.22, 0.12, 0.02, 0.0, 1.9, z + 0.08);
    // kotak meteran PLN
    this.box('plaster_cracked', 0.34, 0.44, 0.16, w / 2 - 0.45, 1.75, z + 0.02);
    this.box('#' + '242a30', 0.22, 0.16, 0.03, w / 2 - 0.45, 1.82, z + 0.1);
    // bendera merah putih kecil
    if (this.chance(0.55)) {
      const fx = -w / 2 + 0.4;
      this.cyl('bamboo', 0.018, 1.2, fx, 2.2, z + 0.1, 0, 0.5);
      this.push('#' + 'd42020', gBox(), fx + 0.16, 2.72, z + 0.16, 0, 0.5, 0.5, 0.3, 0.1, 0.01);
      this.push('#' + 'f5f5f0', gBox(), fx + 0.16, 2.62, z + 0.16, 0, 0.5, 0.5, 0.3, 0.1, 0.01);
    }
    // papan usaha rumahan (mesh terpisah, menyala tipis saat malam)
    if (signSlot != null) {
      const text = pk(['Terima Jahit', 'Laundry Kiloan', 'Jual Pulsa & Kuota', 'Potong Rambut', 'Service Kipas', 'Fotokopi & ATK']);
      const c = this.tex('sign-' + text, () => signTexture(text, {
        width: 512, height: 128,
        bg: pk(['#f6f0dc', '#dbe9f4', '#f7d9c4', '#e6f2d8']),
        fg: pk(['#1d3a6e', '#a52a1f', '#1f5a35', '#3a2a5a']),
        border: '#20242a', ratio: 0.44
      }));
      const mat = new THREE.MeshStandardMaterial({ map: c, roughness: 0.8, emissive: 0xffffff, emissiveMap: c, emissiveIntensity: 0 });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.34), mat);
      const local = new THREE.Matrix4().makeTranslation(-w / 2 + 0.9, 2.35, z + 0.07);
      local.premultiply(this.base);
      local.decompose(sign.position, sign.quaternion, sign.scale);
      this.v.registerEmissive(mat, 0.9, -1);
      this.dynamic.add(sign);
    }
  }

  /* ============================ INTERIOR SEKILAS ============================ */
  /**
   * Interior sederhana di balik pintu terbuka: lantai keramik, dinding pastel,
   * meja-kursi, TV menyala (kedip biru), kipas berdiri berputar, kalender,
   * hordeng manik bergoyang.
   */
  /**
   * Interior di dalam cangkang (dipanggil HANYA untuk rumah berpintu terbuka):
   * lantai keramik, dinding pastel, meja-kursi, TV menyala (kedip biru), kipas
   * berdiri berputar, kalender, dan hordeng manik yang bergoyang halus.
   */
  interior(w, d, opts) {
    const { pk } = opts;
    const fz = this._groundLocal(0, 0) + 0.08;
    const wallZ = -d / 2 + 0.22;      // dinding belakang (dalam)
    const wallKey = '#' + pk(['c9d8b8', 'dcd3c0', 'cfe0e6', 'e8d6c2']);
    this.box(wallKey, w - 0.4, 2.4, 0.05, 0, 1.25, wallZ);
    // lantai keramik papan catur
    for (let ix = -2; ix <= 2; ix++) {
      for (let iz = 0; iz < 4; iz++) {
        const key = (ix + iz) % 2 === 0 ? '#' + 'd8d2c4' : '#' + 'b8ad9c';
        this.box(key, 0.9, 0.03, 0.9, ix * 0.9, fz + 0.02, -0.5 - iz * 0.9);
      }
    }
    // meja + kursi
    this.box('wood_teak', 1.05, 0.06, 0.6, -0.85, fz + 0.74, -1.7);
    for (const [dx, dz] of [[-0.46, -0.26], [0.46, -0.26], [-0.46, 0.26], [0.46, 0.26]]) {
      this.box('wood_teak', 0.05, 0.72, 0.05, -0.85 + dx, fz + 0.36, -1.7 + dz);
    }
    this.chair(0.65, -1.5, '#' + pk(['3f6fbf', '2f8a5a']), 0.44);

    // kalender dinding (mesh terpisah krn pakai tekstur)
    const calTex = this.tex('calendar', calendarTexture);
    const cal = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.46),
      new THREE.MeshStandardMaterial({ map: calTex, roughness: 0.9, side: THREE.DoubleSide }));
    new THREE.Matrix4().makeTranslation(1.15, 1.62, wallZ + 0.05).premultiply(this.base)
      .decompose(cal.position, cal.quaternion, cal.scale);
    this.dynamic.add(cal);

    // TV menyala — emissive biru + kedipan halus
    const tvMat = new THREE.MeshStandardMaterial({
      color: 0x0a1018, emissive: 0x5fa8ff, emissiveIntensity: 1.5, roughness: 0.3
    });
    const tv = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.5), tvMat);
    new THREE.Matrix4().makeTranslation(-0.95, 1.15, wallZ + 0.12).premultiply(this.base)
      .decompose(tv.position, tv.quaternion, tv.scale);
    this.dynamic.add(tv);
    this.box('wood_teak', 0.9, 0.55, 0.34, -0.95, fz + 0.28, wallZ + 0.28);
    this.box('#' + '1a1b1e', 0.95, 0.06, 0.38, -0.95, fz + 0.58, wallZ + 0.28);
    this.v.registerEmissive(tvMat, 1.7, 3.0);

    // kipas angin berdiri (kepala berputar)
    const fanMat = this.resolveMat('#' + 'cfd6da');
    const fan = new THREE.Group();
    fan.position.copy(new THREE.Vector3(1.15, fz, -0.9).applyMatrix4(this.base));
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 1.15, 8), fanMat);
    stem.position.y = 0.58;
    fan.add(stem);
    const head = new THREE.Group();
    head.position.y = 1.18;
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), fanMat));
    for (let k = 0; k < 3; k++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.02, 0.16), fanMat);
      blade.rotation.y = (k / 3) * Math.PI * 2;
      blade.rotation.z = 0.25;
      blade.position.set(Math.cos(blade.rotation.y) * 0.3, 0, -Math.sin(blade.rotation.y) * 0.3);
      head.add(blade);
    }
    fan.add(head);
    this.dynamic.add(fan);
    const fanSpeed = 1.8 + this.rng() * 1.6;
    this.v.updaters.push((dt) => { head.rotation.y += dt * fanSpeed; });

    // hordeng manik (kain) di depan pintu — bergoyang halus
    const curtainGeo = new THREE.PlaneGeometry(0.85, 1.95, 6, 8);
    curtainGeo.translate(0, 0, 0);
    const curtainMat = new THREE.MeshStandardMaterial({
      map: this.tex('curtain', curtainTexture), roughness: 0.85, side: THREE.DoubleSide, transparent: true, opacity: 0.92
    });
    const curtain = new THREE.Mesh(curtainGeo, curtainMat);
    new THREE.Matrix4().makeTranslation(0, 1.02, d / 2 - 0.2).premultiply(this.base)
      .decompose(curtain.position, curtain.quaternion, curtain.scale);
    this.v.registerCloth(curtain, 0.09, 3.2);
    this.dynamic.add(curtain);
  }
}

/* ============================================================================
   6 TIPE RUMAH
   ============================================================================ */
HouseVariationsBuilder.TYPES = [
  /* ---------------------------- 1. RUMAH GEDEK ---------------------------- */
  {
    id: 'gedek',
    dims: (rr, pk) => ({ w: rr(4.2, 5.2), d: rr(4.4, 5.4), h: rr(2.5, 2.9), teras: 1.3, frontOffset: 0.65, roofKey: pk(['roof_tile', 'roof_metal_rust']) }),
    build(b, sp, { rr, pk, ch, open }) {
      const { w, d, h } = sp;
      const lift = 0.55;
      // panggung: balok + tiang kayu
      b.box('wood_teak', w + 0.2, 0.16, d + 0.2, 0, lift, 0);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 0.6], [1, 0.6], [-1, 1], [1, 1]]) {
        b.box('wood_teak', 0.16, lift, 0.16, sx * (w / 2 - 0.2), lift / 2, sz * (d / 2 - 0.2));
      }
      // dinding gedek (bambu anyam) — cangkang berongga + rangka kayu
      b.shell('bamboo', w, d, h, -w * 0.12, 0.9, 0.1, lift);
      for (const sx of [-1, 1]) {
        b.box('wood_teak', 0.13, h, 0.13, sx * (w / 2 - 0.06), lift + h / 2, d / 2 - 0.06);
      }
      // atap pelana genteng/seng
      b.gableRoof(sp.roofKey, w, d, 1.35, lift + h, 0.5);
      if (sp.roofKey === 'roof_tile') b.gutter(lift + h - 0.12, w, d / 2 + 0.55);
      // pintu + jendela jalusi
      b.door(-w * 0.12, d / 2 + 0.02, open ? 0.95 : 0, 'wood_teak', 1.85, 0.8);
      b.window(w * 0.3, lift + 1.5, d / 2 + 0.02, 1.0, 0.8, { nako: true, teralis: ch(0.6) });
      // tangga pendek masuk
      b.box('wood_teak', 0.9, 0.1, 0.28, -w * 0.12, 0.28, d / 2 + 0.34);
      b.box('wood_teak', 0.9, 0.1, 0.28, -w * 0.12, 0.12, d / 2 + 0.62);
      // teras panggung pendek + pagar bambu
      b.box('wood_teak', w, 0.14, sp.teras, 0, lift, d / 2 + sp.teras / 2);
      for (let x = -w / 2 + 0.2; x <= w / 2 - 0.2; x += 0.55) {
        b.cyl('bamboo', 0.032, 0.85, x, lift + 0.45, d / 2 + sp.teras - 0.1);
      }
      b.box('bamboo', w, 0.06, 0.06, 0, lift + 0.86, d / 2 + sp.teras - 0.1);
      // antena TV
      b.cyl('chrome_rim', 0.02, 1.8, -w / 2 + 0.5, lift + h + 1.9, -d / 4);
      for (let k = 0; k < 4; k++) b.cyl('chrome_rim', 0.012, 0.7 - k * 0.1, -w / 2 + 0.5, lift + h + 2.5 - k * 0.16, -d / 4, 0, Math.PI / 2);
    }
  },

  /* --------------------------- 2. BATA EKSPOS --------------------------- */
  {
    id: 'bata',
    dims: (rr, pk) => ({ w: rr(4.6, 5.6), d: rr(4.8, 6.0), h: rr(2.8, 3.1), teras: 1.2, frontOffset: 0.6, roofKey: 'roof_tile' }),
    build(b, sp, { rr, pk, ch, open }) {
      const { w, d, h } = sp;
      b.shell('brick_mossy', w, d, h, 0, 1.0);
      b.box('plaster_cracked', w + 0.06, 0.5, d + 0.06, 0, 0.25, 0); // plint semen
      b.gableRoof(sp.roofKey, w, d, 1.4, h, 0.45);
      b.gutter(h - 0.1, w, d / 2 + 0.5);
      // kanopi spandek di atas pintu
      b.push('roof_metal_rust', gBox(), 0, h - 0.55, d / 2 + 0.45, -0.16, 0, 0, 1.7, 0.06, 1.0);
      b.door(0, d / 2 + 0.02, open ? 0.9 : 0, 'wood_teak');
      b.window(-w * 0.3, 1.65, d / 2 + 0.02, 1.1, 1.0, { teralis: true, curtain: ch(0.7) });
      b.window(w * 0.3, 1.65, d / 2 + 0.02, 1.1, 1.0, { nako: true, curtain: ch(0.6) });
      // roster di atas jendela
      b.roster(w * 0.3, h - 0.75, d / 2 + 0.02, 3, 1);
      // teras semen + kursi
      b.teras(w * 0.8, sp.teras, 0.0, 'plaster_cracked', 'roof_metal_rust', 2.5);
      b.box('plaster_cracked', w * 0.8, 0.14, 0.16, 0, 0.07, sp.teras - 0.08);
      // talang pipa turun
      b.cyl('roof_metal_rust', 0.05, 2.4, w / 2 - 0.1, 1.2, d / 2 + 0.5);
      if (ch(0.5)) { // antena parabola mini
        b.cyl('chrome_rim', 0.03, 1.6, w / 2 - 0.6, h + 2.0, -d / 3);
        b.push('plaster_cracked', gSph(), w / 2 - 0.6, h + 2.6, -d / 3, 0.6, 0, 0, 0.8, 0.22, 0.8);
      }
    }
  },

  /* ------------------------ 3. PLESTER PASTEL 90-AN ------------------------ */
  {
    id: 'pastel',
    dims: (rr, pk) => ({ w: rr(5.4, 6.6), d: rr(5.0, 6.2), h: rr(2.9, 3.2), teras: 1.35, frontOffset: 0.7, roofKey: 'roof_tile', wall: '#' + pk(['c9d8b8', 'd8cfc0', 'cfe0e6', 'e8d6c2', 'dbe0c4']) }),
    build(b, sp, { rr, pk, ch, open }) {
      const { w, d, h } = sp;
      b.shell(sp.wall, w, d, h, 0, 1.0);
      b.box('plaster_cracked', w + 0.08, 0.42, d + 0.08, 0, 0.21, 0);
      b.hipRoof(sp.roofKey, w, d, 1.55, h);
      // teras keramik + kanopi
      b.teras(w * 0.72, sp.teras, 0.0, 'paving', 'roof_metal_rust', 2.7);
      b.door(0, d / 2 + 0.02, open ? 0.9 : 0, 'wood_teak', 2.0, 0.9);
      b.window(-w * 0.27, 1.7, d / 2 + 0.02, 1.2, 1.1, { nako: true, curtain: ch(0.7), teralis: ch(0.35) });
      b.window(w * 0.27, 1.7, d / 2 + 0.02, 1.2, 1.1, { curtain: ch(0.6) });
      b.roster(0, h - 0.7, d / 2 + 0.02, 4, 1);
      // talang PVC + pipa
      b.box('plaster_cracked', w + 0.2, 0.1, 0.14, 0, h + 0.02, d / 2 + 0.2);
      b.cyl('plaster_cracked', 0.05, 2.6, w / 2 - 0.1, 1.3, d / 2 + 0.2);
      if (ch(0.6)) {
        b.cyl('chrome_rim', 0.03, 2.0, w / 2 - 0.5, h + 2.3, -d / 4);
        for (let k = 0; k < 5; k++) b.cyl('chrome_rim', 0.014, 0.8, w / 2 - 0.5, h + 3.0 - k * 0.14, -d / 4, 0, Math.PI / 2);
      }
    }
  },

  /* --------------------- 4. TERAS BETON MINIMALIS KAMPUNG --------------------- */
  {
    id: 'minimalis',
    dims: (rr, pk) => ({ w: rr(5.0, 6.2), d: rr(5.2, 6.4), h: rr(2.9, 3.2), teras: 1.1, frontOffset: 0.55, wall: '#' + pk(['d9d5cc', 'cfd2c6', 'e0d9cc']) }),
    build(b, sp, { rr, pk, ch, open }) {
      const { w, d, h } = sp;
      b.shell(sp.wall, w, d, h, 0, 1.0);
      b.box('plaster_cracked', w + 0.06, 0.35, d + 0.06, 0, 0.175, 0);
      // atap datar: parapet beton + seng miring di atasnya
      b.box('plaster_cracked', w + 0.3, 0.3, d + 0.3, 0, h + 0.15, 0);
      b.box('plaster_cracked', w + 0.3, 0.5, 0.12, 0, h + 0.45, d / 2 + 0.1);
      b.box('plaster_cracked', w + 0.3, 0.5, 0.12, 0, h + 0.45, -d / 2 - 0.1);
      b.shedRoof('roof_metal_rust', w * 0.92, d * 0.9, h + 0.42, 0.5);
      // teras beton + railing besi
      b.box('plaster_cracked', w * 0.8, 0.28, sp.teras, 0, 0.14, d / 2 + sp.teras / 2);
      b.box('plaster_cracked', w * 0.8, 0.14, 0.14, 0, 0.42, d / 2 + sp.teras - 0.07);
      for (let x = -w * 0.4 + 0.15; x <= w * 0.4 - 0.15; x += 0.42) {
        b.cyl('bike_steel', 0.022, 0.86, x, 0.74, d / 2 + sp.teras - 0.07);
      }
      b.cyl('bike_steel', 0.03, w * 0.8, 0, 1.18, d / 2 + sp.teras - 0.07, 0, Math.PI / 2);
      b.door(0, d / 2 + 0.02, open ? 0.95 : 0, 'wood_teak', 2.05, 0.92);
      b.window(-w * 0.3, 1.75, d / 2 + 0.02, 1.3, 1.2, { curtain: ch(0.8) });
      b.window(w * 0.3, 1.75, d / 2 + 0.02, 1.3, 1.2, { curtain: ch(0.5) });
      b.roster(w * 0.3, h - 0.62, d / 2 + 0.02, 3, 1);
    }
  },

  /* ------------------------------ 5. RUKO KECIL ------------------------------ */
  {
    id: 'ruko',
    dims: (rr, pk) => ({ w: rr(4.4, 5.0), d: rr(7.0, 8.2), h: rr(5.2, 5.8), teras: 0, frontOffset: 0.5, wall: '#' + pk(['d8d2c4', 'c8d2d8', 'e2d8c0']) }),
    build(b, sp, { rr, pk, ch, open }) {
      const { w, d, h } = sp;
      b.shell(sp.wall, w, d, h, -w * 0.12, 1.0);
      b.box('plaster_cracked', w + 0.08, 0.4, d + 0.08, 0, 0.2, 0);
      // lantai 2 ditandai listplank + jendela lebar
      b.box('plaster_cracked', w + 0.16, 0.18, d + 0.16, 0, 2.85, 0);
      for (const sx of [-0.26, 0.26]) {
        b.window(sx * w, 4.1, d / 2 + 0.02, w * 0.34, 1.25, { curtain: ch(0.6) });
      }
      b.roster(0, 4.1, d / 2 + 0.02, 2, 3);
      // lantai 1: toko — rolling door seng + kaca etalase
      b.push('roof_metal_rust', gBox(), -w * 0.12, 1.45, d / 2 + 0.06, 0, 0, 0, w * 0.5, 2.5, 0.08);
      b.box('wood_teak', w * 0.5 + 0.14, 0.16, 0.16, -w * 0.12, 2.78, d / 2 + 0.06);
      b.window(w * 0.3, 1.6, d / 2 + 0.02, w * 0.3, 1.4, { glass: 'glass_dirty', teralis: true });
      // kanopi spandek lebar + tiang
      b.push('roof_metal_rust', gBox(), 0, 3.0, d / 2 + 1.0, -0.1, 0, 0, w + 0.4, 0.08, 2.1);
      for (const sx of [-1, 1]) b.cyl('bike_steel', 0.045, 2.4, sx * (w / 2 - 0.15), 1.2, d / 2 + 1.85);
      // atap seng datar + talang
      b.shedRoof('roof_metal_rust', w, d, h + 0.05, 0.45);
      b.gutter(h + 0.02, w, d / 2 + 0.42);
      // papan nama ruko
      b.box('#' + 'f0e9d6', w * 0.9, 0.5, 0.06, 0, 3.25, d / 2 + 0.12);
    }
  },

  /* ----------------------- 6. RUMAH SUDUT 2 LANTAI ----------------------- */
  {
    id: 'sudut2lt',
    dims: (rr, pk) => ({ w: rr(5.0, 5.8), d: rr(5.4, 6.4), h: rr(5.4, 6.0), teras: 1.0, frontOffset: 0.6, wall: '#' + pk(['e2d7c2', 'cfd8c8', 'd8c9c0']), roofKey: pk(['roof_tile', 'roof_metal_rust']) }),
    build(b, sp, { rr, pk, ch, open }) {
      const { w, d, h } = sp;
      b.shell(sp.wall, w, d, h, -w * 0.05, 1.0);
      b.box('plaster_cracked', w + 0.1, 0.45, d + 0.1, 0, 0.22, 0);
      b.box('plaster_cracked', w + 0.2, 0.16, d + 0.2, 0, 2.95, 0);
      // balkon sempit lantai 2
      b.box('plaster_cracked', w * 0.62, 0.16, 1.0, -w * 0.12, 3.0, d / 2 + 0.5);
      for (let x = -w * 0.42; x <= w * 0.18; x += 0.26) {
        b.cyl('bike_steel', 0.016, 0.92, x, 3.54, d / 2 + 0.96);
      }
      b.cyl('bike_steel', 0.03, w * 0.62, -w * 0.12, 4.0, d / 2 + 0.96, 0, Math.PI / 2);
      // pintu balkon + jendela
      b.door(-w * 0.12, d / 2 + 0.52, 0, 'wood_teak', 1.9, 0.78);
      b.window(w * 0.3, 4.05, d / 2 + 0.02, 1.0, 1.0, { curtain: ch(0.6) });
      b.window(-w * 0.3, 1.7, d / 2 + 0.02, 1.1, 1.0, { teralis: true, curtain: ch(0.6) });
      // atap
      if (sp.roofKey === 'roof_tile') b.hipRoof('roof_tile', w, d, 1.5, h);
      else b.shedRoof('roof_metal_rust', w, d, h + 0.05, 0.5);
      b.gutter(h - 0.08, w, d / 2 + 0.45);
      // teras kecil + tiang
      b.teras(w * 0.6, sp.teras, 0.0, 'plaster_cracked', 'roof_metal_rust', 2.6);
      b.door(-w * 0.05, d / 2 + 0.02, open ? 0.9 : 0, 'wood_teak', 2.0, 0.88);
    }
  }
];
