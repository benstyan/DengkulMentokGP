/* ============================================================================
   Dengkul Mentok GP — FASE 4 · VillageWorldBuilder
   Lintasan tertutup ~700 m (CatmullRomCurve3) + zona kampung, jalan, selokan,
   genangan, gapura start-finish, jembatan, dan semua properti kampung.

   Prinsip anti z-fighting & anti floating:
   • Semua mesh jalan memakai offset +0.03 di atas permukaan tanah yang sudah
     di-blend ke elevasi jalan → tidak pernah melayang.
   • Marka / tambalan / genangan memakai polygonOffset + depthWrite false.
   • Semua objek properti di-grounding lewat terrainY(x, z) saat ditempatkan.
   ============================================================================ */
import * as THREE from 'three/webgpu';
import { registerWetMaterial } from './wetness.js';
import { HouseVariationsBuilder } from './houses.js';
import { WarungMaduraBuilder } from './warung.js';
import { PowerGridBuilder } from './powergrid.js';
import { SocialBuilder } from './social.js';
import { TropicalBuilder } from './tropical.js';
import { PlayerAndBikeRig } from '../actors/playerRig.js';
import { NPCAndAnimalsManager } from '../actors/npcManager.js';
import { ARENAS, DEFAULT_ARENA_ID } from './ArenaRegistry.js';
import { ArenaDecorBuilder } from './ArenaDecor.js';

/* ------------------------------ KONFIGURASI DUNIA ------------------------------ */
const TRACK_POINTS = [
  [0, -80], [62, -84], [108, -58], [122, -8], [98, 42],
  [52, 66], [14, 44], [-28, 72], [-88, 64], [-124, 16],
  [-112, -38], [-62, -80]
];

const DITCH_Z = -55;
const DITCH_X0 = -150;
const DITCH_X1 = -8;
const BRIDGE_X = -91.75;

const SAMPLES = 900;

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0 || 1e-6)));
  return t * t * (3 - 2 * t);
}
function lerp(a, b, t) { return a + (b - a) * t; }

/* -------------------------------- CANVAS TEXT -------------------------------- */
function textTexture(text, opts = {}) {
  const w = opts.width || 1024;
  const h = opts.height || 192;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = opts.bg || '#c8231f';
  ctx.fillRect(0, 0, w, h);
  if (opts.stripe) {
    ctx.fillStyle = opts.stripe;
    ctx.fillRect(0, 0, w, h * 0.06);
    ctx.fillRect(0, h - h * 0.06, w, h * 0.06);
  }
  ctx.fillStyle = opts.fg || '#fff7e6';
  const base = Math.round(h * 0.44);
  ctx.font = `bold ${base}px "Segoe UI", system-ui, sans-serif`;
  // auto-fit: kecilkan font agar teks tidak pernah terpotong di tepi kanvas
  const tw = ctx.measureText(text).width;
  const maxW = w * 0.94;
  if (tw > maxW) ctx.font = `bold ${Math.max(10, Math.floor(base * maxW / tw))}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function muralTexture() {
  const w = 1024, h = 512;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e8e2d4';
  ctx.fillRect(0, 0, w, h);
  // bendera merah-putih 17-an
  for (let i = 0; i < 9; i++) {
    const x = 40 + i * 108, y = 40, sw = 84, sh = 56;
    ctx.fillStyle = '#d42020';
    ctx.fillRect(x, y, sw, sh / 2);
    ctx.fillStyle = '#f5f5f0';
    ctx.fillRect(x, y + sh / 2, sw, sh / 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, sw, sh);
  }
  ctx.fillStyle = '#1e3a6e';
  ctx.font = 'bold 96px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AWAS BANYAK ANAK', w / 2, 260);
  ctx.fillStyle = '#c8231f';
  ctx.font = 'bold 62px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('DENGKUL MENTOK GP', w / 2, 360);
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function scoreboardTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 320;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f2f0e6';
  ctx.fillRect(0, 0, 512, 320);
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 308);
  ctx.fillStyle = '#111';
  ctx.font = 'bold 40px "Segoe UI", sans-serif';
  ctx.fillText('PAPAN SKOR', 24, 58);
  const rows = ['1. Pak RT', '2. Bocil SD', '3. Bang Ojol', '4. Kamu?'];
  ctx.font = '30px "Segoe UI", sans-serif';
  rows.forEach((r, i) => {
    ctx.fillStyle = i === 3 ? '#c8231f' : '#1b1b1b';
    ctx.fillText(r, 30, 112 + i * 46);
    ctx.strokeStyle = '#bbb';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(24, 124 + i * 46);
    ctx.lineTo(490, 124 + i * 46);
    ctx.stroke();
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ============================================================================
   VILLAGE WORLD BUILDER
   ============================================================================ */
export class VillageWorldBuilder {
  constructor({ library, preset, sky, arena } = {}) {
    this.library = library;
    this.preset = preset;
    this.sky = sky;
    this.arena = arena || ARENAS.find((a) => a.id === DEFAULT_ARENA_ID) || ARENAS[0];
    this.arenaId = this.arena.id;
    this.high = preset && preset.key === 'high';
    this.group = new THREE.Group();
    this.group.name = 'village-world';
    this.samples = [];
    this.puddles = [];
    this.spotlights = [];
    this._mats = new Map();
    this._t = 0;
    this._tmp = new THREE.Object3D();
    this._puddleTex = null;
    /* ---- Fase 5 ---- */
    this.colliders = [];       // { x, z, y, hx, hz, rotY, h, kind } → PhysicsEngine Fase 8
    this.updaters = [];        // fn(dt, t, camera)
    this.contactShadows = [];  // { x, y, z, w, d, rotY, strength }
    this._csMesh = null;
  }

  /* -------------------- HELPER FASE 5 (dipakai builder) -------------------- */
  addCollider(x, z, hx, hz, rotY = 0, h = 2.5, kind = 'umum', y = 0) {
    this.colliders.push({ x, z, y, hx, hz, rotY, h, kind });
  }

  addContactShadow(x, y, z, w, d, rotY = 0, strength = 1) {
    this.contactShadows.push({ x, y, z, w, d, rotY, strength });
  }

  addContactShadowLocal(baseMatrix, lx, ly, lz, w, d, strength = 1) {
    const p = new THREE.Vector3(lx, ly, lz).applyMatrix4(baseMatrix);
    this.addContactShadow(p.x, p.y, p.z, w, d, 0, strength);
  }

  registerEmissive(mat, base = 1.5, flicker = -1) {
    if (!mat) return;
    this.emissiveAtNight.push({ mat, base, flicker });
  }

  registerCloth(mesh, amp = 0.1, freq = 2.6) {
    if (!mesh) return;
    this.clothItems.push({ mesh, base: mesh.geometry.attributes.position.array.slice(), amp, freq });
  }

  /** Satu InstancedMesh lembut untuk semua contact shadow (hanya 1 draw call). */
  _flushContactShadows() {
    const q = this.contactShadows;
    if (!q.length) return;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
    grad.addColorStop(0, 'rgba(0,0,0,0.62)');
    grad.addColorStop(0.5, 'rgba(0,0,0,0.34)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x000000, alphaMap: tex, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, q.length);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    mesh.name = 'contact-shadows';
    const m = new THREE.Matrix4();
    const rotY = new THREE.Matrix4();
    const flat = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
    const sc = new THREE.Matrix4();
    const tr = new THREE.Matrix4();
    for (let i = 0; i < q.length; i++) {
      const it = q[i];
      tr.makeTranslation(it.x, it.y + 0.035, it.z);
      rotY.makeRotationY(it.rotY);
      sc.makeScale(it.w * it.strength, it.d * it.strength, 1);
      m.copy(tr).multiply(rotY).multiply(flat).multiply(sc);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
    this._csMesh = mesh;
    this.group.add(mesh);
  }

  /* ------------------------------ MATERIAL HELPER ------------------------------ */
  /** material dari key PBR atau warna polos '#rrggbb' (dipakai builder Fase 5–6) */
  matOf(key) {
    if (typeof key === 'string' && key[0] === '#') {
      this._plainMats = this._plainMats || new Map();
      let m = this._plainMats.get(key);
      if (!m) {
        m = new THREE.MeshStandardMaterial({ color: new THREE.Color(key), roughness: 0.78, metalness: 0.05 });
        this._plainMats.set(key, m);
      }
      return m;
    }
    return this._mat(key);
  }

  _mat(key, opts = {}) {
    const cacheKey = key + JSON.stringify(opts);
    if (this._mats.has(cacheKey)) return this._mats.get(cacheKey);
    let mat;
    if (this.library) {
      mat = this.library.get(key, opts).clone ? this.library.get(key, opts) : this.library.get(key, opts);
    }
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ color: 0x8a8a8a, roughness: 0.9 });
    }
    const entry = mat.userData && mat.userData.dengkul && mat.userData.dengkul.entry;
    if (entry) {
      for (const slot in entry.textures) entry.textures[slot].repeat.set(1, 1);
    }
    registerWetMaterial(mat);
    this._mats.set(cacheKey, mat);
    return mat;
  }

  /* ================================= BUILD ================================= */
  build() {
    this._createTrack();
    this._createZones();
    this._buildGround();
    this._buildRoads();
    this._buildDitch();
    this._buildMarkings();
    this._buildPuddles();
    this._buildProps();
    this._buildArenaDecor();
    this._buildVegetation();
    this._buildFX();
    this._flushContactShadows();   // setelah semua bangunan & properti berdiri
    return this;
  }

  _buildArenaDecor() {
    this.arenaDecor = new ArenaDecorBuilder({ village: this, arena: this.arena });
    this.arenaDecor.build();
  }

  /* -------------------------------- TRACK -------------------------------- */
  _createTrack() {
    const pts = (this.arena && this.arena.trackPoints ? this.arena.trackPoints : TRACK_POINTS)
      .map(([x, z]) => new THREE.Vector3(x, 0, z));
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
    this.length = this.curve.getLength();

    // cari t jembatan = titik terdekat ke perlintasan selokan
    let bestT = 0;
    let bestD = Infinity;
    for (let i = 0; i < SAMPLES; i++) {
      const t = i / SAMPLES;
      const p = this.curve.getPointAt(t);
      const d = Math.hypot(p.x - BRIDGE_X, p.z - DITCH_Z);
      if (d < bestD) { bestD = d; bestT = t; }
    }
    this.bridgeT = bestT;

    for (let i = 0; i < SAMPLES; i++) {
      const t = i / SAMPLES;
      const p = this.curve.getPointAt(t);
      const tan = this.curve.getTangentAt(t);
      const len = Math.hypot(tan.x, tan.z) || 1;
      const tx = tan.x / len;
      const tz = tan.z / len;
      this.samples.push({
        t, x: p.x, z: p.z, y: this._roadY(t),
        tx, tz, nx: -tz, nz: tx,
        surface: 'aspal', halfWidth: 3
      });
    }
    console.info(`[VillageWorld] panjang lintasan ≈ ${this.length.toFixed(1)} m · jembatan di t=${this.bridgeT.toFixed(3)}`);
  }

  _tDelta(a, b) {
    let d = a - b;
    if (d > 0.5) d -= 1;
    else if (d < -0.5) d += 1;
    return d;
  }

  _roadY(t) {
    const d = this._tDelta(t, this.bridgeT);
    const el = (this.arena && this.arena.elevation) || { gentle: 1, bump: 1.25, hill: 0 };
    const bump = (el.bump ?? 1.25) * Math.exp(-Math.pow(d / 0.028, 2));  // bukit kecil di jembatan
    const gentle = (el.gentle ?? 1) * (0.30 * Math.sin(t * Math.PI * 4) + 0.18 * Math.sin(t * Math.PI * 6 + 1.1));
    const hill = (el.hill || 0) * (Math.sin(t * Math.PI * 2 + 0.6) * 0.65 + Math.sin(t * Math.PI * 4 + 1.4) * 0.28);
    return gentle + bump + hill;
  }

  _createZones() {
    const b = this.bridgeT;
    const base = [
      { id: 'start',      from: 0,          to: 0.08 },
      { id: 'permukiman', from: 0.08,       to: 0.30 },
      { id: 'gang',       from: 0.30,       to: 0.42 },
      { id: 'warung',     from: 0.42,       to: 0.55 },
      { id: 'lapangan',   from: 0.55,       to: 0.76 },
      { id: 'sawah',      from: 0.76,       to: b - 0.016 },
      { id: 'jembatan',   from: b - 0.016,  to: b + 0.016 },
      { id: 'finish',     from: b + 0.016,  to: 1.0 }
    ];
    const styles = (this.arena && this.arena.zoneStyles) || {};
    this.zones = base.map((z) => {
      const st = styles[z.id] || {};
      return {
        ...z,
        surface: st.surface || 'aspal',
        halfWidth: st.halfWidth || 3,
        mat: st.mat || 'asphalt'
      };
    });
    for (const s of this.samples) {
      const z = this._zoneAt(s.t);
      s.zone = z.id;
      s.surface = z.surface;
      s.halfWidth = z.halfWidth;
    }
  }

  _zoneAt(t) {
    for (const z of this.zones) if (t >= z.from && t < z.to) return z;
    return this.zones[this.zones.length - 1];
  }

  /* ---------------------- PENCARIAN SAMPEL TERDEKAT (grid) ---------------------- */
  _buildIndex() {
    this.cellSize = 10;
    this.grid = new Map();
    for (let i = 0; i < this.samples.length; i++) {
      const s = this.samples[i];
      const key = `${Math.floor(s.x / this.cellSize)},${Math.floor(s.z / this.cellSize)}`;
      let arr = this.grid.get(key);
      if (!arr) { arr = []; this.grid.set(key, arr); }
      arr.push(i);
    }
  }

  _nearest(x, z, radius = 14) {
    if (!this.grid) this._buildIndex();
    const cs = this.cellSize;
    const cx = Math.floor(x / cs);
    const cz = Math.floor(z / cs);
    let best = null;
    let bestD = Infinity;
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const arr = this.grid.get(`${cx + ox},${cz + oz}`);
        if (!arr) continue;
        for (const i of arr) {
          const s = this.samples[i];
          const d = Math.hypot(s.x - x, s.z - z);
          if (d < bestD) { bestD = d; best = s; }
        }
      }
    }
    if (!best || bestD > radius) return null;
    return { sample: best, dist: bestD };
  }

  /** Tinggi tanah (di-blend ke elevasi jalan supaya tidak ada objek melayang). */
  terrainY(x, z) {
    const gs = (this.arena && this.arena.elevation && this.arena.elevation.ground) || 1;
    const base = gs * (0.26 * Math.sin(x * 0.045) * Math.cos(z * 0.05) + 0.12 * Math.sin(x * 0.11 + 1.3));
    let y = base;
    const near = this._nearest(x, z, 20);
    if (near) {
      const s = near.sample;
      // tenggelamkan tanah 14 cm di bawah pita jalan supaya tidak pernah
      // saling menembus (sumber z-fighting) di tikungan ber-elevasi.
      const k = smoothstep(s.halfWidth + 6.5, s.halfWidth + 0.3, near.dist);
      y = lerp(y, s.y - 0.14, k);
    }
    // selokan besar: galian memanjang di z = DITCH_Z
    if (x > DITCH_X0 && x < DITCH_X1) {
      const d = Math.abs(z - DITCH_Z);
      y -= smoothstep(4.6, 1.8, d) * 1.25;
    }
    return y;
  }

  /* ------------------------------- TANAH DASAR ------------------------------- */
  _buildGround() {
    const size = 640;
    const seg = 220; // sel ~2,9 m: cukup rapat agar mengikuti lengkung jalan
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, this.terrainY(x, z));
    }
    geo.computeVertexNormals();

    const grassMat = new THREE.MeshStandardMaterial({ color: 0x3f5a2a, roughness: 0.96, metalness: 0 });
    const ground = new THREE.Mesh(geo, grassMat);
    ground.receiveShadow = true;
    ground.name = 'ground';
    this.ground = ground;
    this.group.add(ground);
    // Catatan: rim ring lama (radius 232) dihapus — tepinya memotong horizon dan
    // membuat pita bergaris (z-fight tipis dgn tanah). Tanah 640 m + kabut sudah
    // menutup horizon dengan mulus.
  }

  _makeRimRing(radius, height, color) {
    const seg = 96;
    const pos = [];
    const idx = [];
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const x = Math.cos(a) * radius;
      const z = Math.sin(a) * radius;
      pos.push(x, -3, z);
      pos.push(x, height + Math.sin(a * 7) * 1.4, z);
    }
    for (let i = 0; i < seg; i++) {
      const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
      idx.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide });
    return new THREE.Mesh(geo, mat);
  }

  /* ---------------------------------- JALAN ---------------------------------- */
  _buildRoads() {
    this.roadGroup = new THREE.Group();
    this.group.add(this.roadGroup);

    for (const zone of this.zones) {
      const i0 = Math.floor(zone.from * SAMPLES);
      const i1 = Math.min(SAMPLES, Math.ceil(zone.to * SAMPLES));
      if (i1 <= i0) continue;

      // jembatan punya dek beton sendiri (lihat _buildBridge) → jangan gandakan
      if (zone.id === 'jembatan') continue;
      const geo = this._ribbon(i0, i1, zone.halfWidth, 0.03, zone.id === 'paving' ? 3 : 7);
      const mat = this._mat(zone.mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      mesh.name = `road-${zone.id}`;
      this.roadGroup.add(mesh);

      // bahu jalan kerikil (sedikit lebih rendah, menempel tanah)
      if (zone.id !== 'jembatan') {
        const shoulderGeo = this._ribbon(i0, i1, zone.halfWidth + 1.15, -0.015, 5, zone.halfWidth);
        const shoulder = new THREE.Mesh(shoulderGeo, this._mat('dirt'));
        shoulder.receiveShadow = true;
        this.roadGroup.add(shoulder);
      }
    }
  }

  /**
   * Pita sepanjang sampel. innerStart dipakai untuk bahu jalan (mulai dari
   * lebar jalan, bukan dari tengah).
   */
  _ribbon(i0, i1, halfWidth, yOff, uScale = 6, innerStart = 0) {
    const pos = [];
    const uv = [];
    const idx = [];
    let len = 0;
    let prev = null;
    let vi = 0;
    for (let i = i0; i <= i1; i++) {
      const s = this.samples[i % this.samples.length];
      if (prev) len += Math.hypot(s.x - prev.x, s.z - prev.z);
      prev = s;
      const hwOut = halfWidth;
      const hwIn = innerStart;
      const lx = s.x + s.nx * hwOut, lz = s.z + s.nz * hwOut;
      const rx = s.x - s.nx * hwOut, rz = s.z - s.nz * hwOut;
      const y = s.y + yOff;
      if (innerStart > 0) {
        // bahu kiri dan bahu kanan terpisah: buat quad dari hwIn ke hwOut
        const lix = s.x + s.nx * hwIn, liz = s.z + s.nz * hwIn;
        const rix = s.x - s.nx * hwIn, riz = s.z - s.nz * hwIn;
        pos.push(lix, y, liz, lx, y, lz);
        pos.push(rix, y, riz, rx, y, rz);
        const u0 = len / uScale;
        const u1 = (len + 1.15) / uScale;
        uv.push(u0, 0, u1, 0);
        uv.push(u0, 1, u1, 1);
        if (i > i0) {
          // sisi kiri
          idx.push(vi - 4, vi, vi - 3, vi - 3, vi, vi + 1);
          // sisi kanan
          idx.push(vi - 2, vi + 2, vi - 1, vi - 1, vi + 2, vi + 3);
        }
        vi += 4;
      } else {
        pos.push(lx, y, lz, rx, y, rz);
        const u = len / uScale;
        uv.push(u, 0, u, (hwOut * 2) / uScale);
        if (i > i0) {
          const a = vi - 2, b = vi - 1, c = vi, d = vi + 1;
          idx.push(a, c, b, b, c, d);
        }
        vi += 2;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    if (geo.attributes.normal.getY(0) < 0) {
      const arr = geo.index.array;
      for (let i = 0; i < arr.length; i += 3) {
        const tmp = arr[i + 1];
        arr[i + 1] = arr[i + 2];
        arr[i + 2] = tmp;
      }
      geo.computeVertexNormals();
    }
    return geo;
  }

  /* --------------------------------- MARKA --------------------------------- */
  _buildMarkings() {
    const markMat = new THREE.MeshStandardMaterial({
      color: 0xe9e6dc, roughness: 0.72, metalness: 0,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      transparent: true, opacity: 0.92, depthWrite: false
    });
    const yellowMat = new THREE.MeshStandardMaterial({
      color: 0xe8c33a, roughness: 0.7, metalness: 0,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      transparent: true, opacity: 0.9, depthWrite: false
    });
    registerWetMaterial(markMat);

    this.markingGroup = new THREE.Group();
    this.group.add(this.markingGroup);

    // marka tengah putus-putus + garis tepi pada zona aspal
    const dashLen = 3;
    for (const zone of this.zones) {
      if (zone.surface !== 'aspal') continue;
      const i0 = Math.floor(zone.from * SAMPLES);
      const i1 = Math.min(SAMPLES, Math.ceil(zone.to * SAMPLES));
      const step = Math.max(6, Math.round(9 / (this.length / SAMPLES)));
      for (let i = i0; i < i1; i += step) {
        const s0 = this.samples[i];
        const s1 = this.samples[(i + Math.max(2, Math.round(dashLen / (this.length / SAMPLES)))) % SAMPLES];
        const mesh = this._stripe(s0, s1, 0.09, s0.y + 0.045, markMat, 0.30);
        if (mesh) this.markingGroup.add(mesh);
      }
      // garis tepi kiri-kanan
      for (const side of [1, -1]) {
        const geo = this._ribbonEdge(i0, i1, zone.halfWidth - 0.32, side, 0.06, 0.048);
        const m = new THREE.Mesh(geo, markMat);
        this.markingGroup.add(m);
      }
    }

    // zebra cross di area start
    const startZone = this.zones[0];
    const zi0 = Math.floor(startZone.from * SAMPLES) + 30;
    for (let k = 0; k < 5; k++) {
      const i = (zi0 + k * 3) % SAMPLES;
      const s = this.samples[i];
      for (let b = -3; b <= 3; b++) {
        const off = b * 0.55;
        const mesh = this._stripe(
          { x: s.x + s.nx * off, z: s.z + s.nz * off, y: s.y },
          { x: s.x + s.nx * off + s.tx * 1.5, z: s.z + s.nz * off + s.tz * 1.5, y: s.y + this._roadDelta(i, 4) },
          0.16, s.y + 0.05, markMat, 0.3
        );
        if (mesh) this.markingGroup.add(mesh);
      }
    }

    // marka kuning tengah di zona warung
    const warungZone = this.zones.find((z) => z.id === 'warung');
    if (warungZone) {
      const w0 = Math.floor(warungZone.from * SAMPLES);
      const w1 = Math.ceil(warungZone.to * SAMPLES);
      const geo = this._ribbonEdge(w0, w1, 0.06, 1, 0.10, 0.046, true);
      this.markingGroup.add(new THREE.Mesh(geo, yellowMat));
    }
  }

  _roadDelta(i, step) {
    const a = this.samples[i % SAMPLES];
    const b = this.samples[(i + step) % SAMPLES];
    return b.y - a.y;
  }

  _stripe(a, b, halfWidth, y, mat, opacity) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.01) return null;
    const nx = -dz / len;
    const nz = dx / len;
    const geo = new THREE.BufferGeometry();
    const pos = [
      a.x + nx * halfWidth, y, a.z + nz * halfWidth,
      a.x - nx * halfWidth, y, a.z - nz * halfWidth,
      b.x + nx * halfWidth, b.y + 0.045, b.z + nz * halfWidth,
      b.x - nx * halfWidth, b.y + 0.045, b.z - nz * halfWidth
    ];
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
    geo.setIndex([0, 2, 1, 1, 2, 3]);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
  }

  /** Garis menerus mengikuti satu sisi jalan. */
  _ribbonEdge(i0, i1, offset, side, width, yOff, centered = false) {
    const pos = [];
    const idx = [];
    let vi = 0;
    for (let i = i0; i <= i1; i++) {
      const s = this.samples[i % SAMPLES];
      const c = centered ? 0 : offset * side;
      const a = c + (centered ? -width : -width * 0.5);
      const b = c + (centered ? width : width * 0.5);
      const y = s.y + yOff;
      pos.push(
        s.x + s.nx * a, y, s.z + s.nz * a,
        s.x + s.nx * b, y, s.z + s.nz * b
      );
      if (i > i0) {
        idx.push(vi - 2, vi, vi - 1, vi - 1, vi, vi + 1);
      }
      vi += 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    if (geo.attributes.normal.getY(0) < 0) {
      const arr = geo.index.array;
      for (let i = 0; i < arr.length; i += 3) {
        const tmp = arr[i + 1]; arr[i + 1] = arr[i + 2]; arr[i + 2] = tmp;
      }
      geo.computeVertexNormals();
    }
    return geo;
  }

  /* --------------------------------- SELOKAN --------------------------------- */
  _buildDitch() {
    const group = new THREE.Group();
    this.group.add(group);

    const concrete = this._mat('plaster_cracked');
    const length = DITCH_X1 - DITCH_X0;
    const cx = (DITCH_X0 + DITCH_X1) / 2;

    // dinding + dasar saluran beton
    const bed = new THREE.Mesh(new THREE.BoxGeometry(length, 0.3, 5.4), concrete);
    bed.position.set(cx, -1.35, DITCH_Z);
    bed.receiveShadow = true;
    group.add(bed);

    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(length, 1.5, 0.35), concrete);
      wall.position.set(cx, -0.75, DITCH_Z + side * 2.75);
      wall.receiveShadow = true;
      group.add(wall);
    }

    // air mengalir dengan riak bergerak
    const waterCanvas = document.createElement('canvas');
    waterCanvas.width = waterCanvas.height = 256;
    const wctx = waterCanvas.getContext('2d');
    const wimg = wctx.createImageData(256, 256);
    for (let i = 0; i < 256 * 256; i++) {
      const v = 128 + Math.sin(i * 0.07) * 40 + Math.random() * 24;
      wimg.data[i * 4] = v * 0.72;
      wimg.data[i * 4 + 1] = v * 0.9;
      wimg.data[i * 4 + 2] = v;
      wimg.data[i * 4 + 3] = 255;
    }
    wctx.putImageData(wimg, 0, 0);
    this._waterTex = new THREE.CanvasTexture(waterCanvas);
    this._waterTex.wrapS = this._waterTex.wrapT = THREE.RepeatWrapping;
    this._waterTex.repeat.set(length / 6, 1);
    this._waterTex.colorSpace = THREE.SRGBColorSpace;

    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x2b3c2a,
      roughness: 0.12,
      metalness: 0.35,
      envMapIntensity: 1.6,
      map: this._waterTex,
      transparent: true,
      opacity: 0.88
    });
    registerWetMaterial(waterMat);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(length, 5.0, 1, 1), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(cx, -0.62, DITCH_Z);
    group.add(water);
    this.ditchWater = water;

    // grill besi berkarat tiap 12 m
    const grillMat = this._mat('bike_steel');
    for (let x = DITCH_X0 + 8; x < DITCH_X1 - 4; x += 12) {
      if (Math.abs(x - BRIDGE_X) < 7) continue;
      const grill = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 5.2), grillMat);
      grill.position.set(x, -0.55, DITCH_Z);
      group.add(grill);
    }

    // daun mengambang
    const leafGeo = new THREE.CircleGeometry(0.16, 5);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x6b5a22, roughness: 0.9, side: THREE.DoubleSide });
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, 60);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 60; i++) {
      dummy.position.set(
        DITCH_X0 + 4 + Math.random() * (length - 8),
        -0.60,
        DITCH_Z + (Math.random() - 0.5) * 4.2
      );
      dummy.rotation.set(-Math.PI / 2, 0, Math.random() * Math.PI);
      dummy.scale.setScalar(0.7 + Math.random() * 0.9);
      dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);
    }
    leaves.instanceMatrix.needsUpdate = true;
    group.add(leaves);
    this.ditchLeaves = leaves;
  }

  /* -------------------------------- GENANGAN -------------------------------- */
  _buildPuddles() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 22; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const maxR = 10 + Math.random() * 22;
      for (let ring = 1; ring <= 3; ring++) {
        ctx.strokeStyle = `rgba(190,220,255,${0.24 / ring})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x, y, (maxR * ring) / 3, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    this._puddleTex = new THREE.CanvasTexture(c);
    this._puddleTex.wrapS = this._puddleTex.wrapT = THREE.RepeatWrapping;
    this._puddleTex.colorSpace = THREE.SRGBColorSpace;

    const mat = new THREE.MeshStandardMaterial({
      color: 0x0d1418,
      map: this._puddleTex,
      roughness: 0.05,
      metalness: 0.78,
      transparent: true,
      opacity: 0.82,
      envMapIntensity: 2.6,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      depthWrite: false
    });
    registerWetMaterial(mat);
    this._puddleMat = mat;

    const spots = [
      0.03, 0.12, 0.19, 0.27, 0.46, 0.50, 0.52, 0.60, 0.70, 0.85, 0.94
    ];
    this.puddleGroup = new THREE.Group();
    this.group.add(this.puddleGroup);

    for (const t of spots) {
      const i = Math.floor(t * SAMPLES) % SAMPLES;
      const s = this.samples[i];
      const lateral = (Math.random() - 0.5) * (s.halfWidth * 0.9);
      const rx = 1.1 + Math.random() * 1.5;
      const rz = 0.8 + Math.random() * 1.1;
      const geo = new THREE.CircleGeometry(1, 26);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = Math.random() * Math.PI;
      mesh.scale.set(rx, rz, 1);
      mesh.position.set(s.x + s.nx * lateral, s.y + 0.028, s.z + s.nz * lateral);
      mesh.renderOrder = 2;
      this.puddleGroup.add(mesh);
      this.puddles.push({ x: mesh.position.x, z: mesh.position.z, r: Math.max(rx, rz) });
    }
  }

  /* -------------------------------- PROPERTI -------------------------------- */
  _buildProps() {
    this.clothItems = [];
    this.emissiveAtNight = [];
    this.propsGroup = new THREE.Group();
    this.group.add(this.propsGroup);

    this._buildGapura();
    this._buildBridge();
    this._buildSpeedBumps();
    this._buildWarung();
    this._buildHouses();
    this._buildLapangan();
    this._buildPosRonda();
    this._buildSawah();
    this._buildStreetLamps();
    this._buildMurals();
    this._buildTropical();
    this._buildActors();
  }

  /** Posisi & arah lokal mengikuti jalan pada indeks sampel tertentu. */
  _atSample(i, lateral = 0, yOff = 0) {
    const s = this.samples[i % SAMPLES];
    return {
      pos: new THREE.Vector3(s.x + s.nx * lateral, s.y + yOff, s.z + s.nz * lateral),
      yaw: Math.atan2(-s.nz, s.nx),
      heading: Math.atan2(s.tx, s.tz),
      sample: s
    };
  }

  _groundAt(x, z) {
    const near = this._nearest(x, z, 8);
    if (near && near.dist <= near.sample.halfWidth + 1.4) return near.sample.y;
    return this.terrainY(x, z);
  }

  /* ---------------------------- GAPURA START-FINISH ---------------------------- */
  _buildGapura() {
    const g = new THREE.Group();
    const s = this.samples[0];
    const span = s.halfWidth + 0.9;
    g.position.set(s.x, s.y, s.z);
    g.rotation.y = Math.atan2(-s.nz, s.nx);
    this.propsGroup.add(g);
    this.gapura = g;

    const pillarMat = this._mat('paint_pastel', { standard: {} });
    const baseMat = this._mat('brick_mossy');
    const beamMat = this._mat('plaster_cracked');

    for (const side of [-1, 1]) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.1), baseMat);
      base.position.set(side * span, 0.45, 0);
      base.castShadow = true; base.receiveShadow = true;
      g.add(base);

      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.75, 4.2, 0.75), pillarMat);
      pillar.position.set(side * span, 2.9, 0);
      pillar.castShadow = true; pillar.receiveShadow = true;
      g.add(pillar);

      // umbul-umbul tinggi di sisi gapura
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 6.4, 6), this._mat('bamboo'));
      pole.position.set(side * (span + 1.5), 3.2, 0.4);
      g.add(pole);
      for (let k = 0; k < 3; k++) {
        const flag = new THREE.Mesh(
          new THREE.ConeGeometry(0.28, 1.0, 6, 1, true),
          new THREE.MeshStandardMaterial({
            color: [0xd8352a, 0xe8b93a, 0x2f7fd0][k], roughness: 0.8, side: THREE.DoubleSide
          })
        );
        flag.position.set(side * (span + 1.5), 6.0 - k * 0.85, 0.62);
        flag.rotation.z = side * 0.35;
        g.add(flag);
      }
    }

    // balok atas + ornamen
    const beam = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 1.1, 1.0, 0.55), beamMat);
    beam.position.set(0, 5.1, 0);
    beam.castShadow = true;
    g.add(beam);

    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.3, 4), pillarMat);
    finial.position.set(0, 6.2, 0);
    finial.rotation.y = Math.PI / 4;
    g.add(finial);

    // papan nama + spanduk kain yang bergoyang
    const boardMat = new THREE.MeshStandardMaterial({ map: textTexture('LOMBA BALAP SEPEDA BOCIL KAMPUNG', { width: 1024, height: 128, bg: '#b31d18', stripe: '#f3e2b6' }), roughness: 0.85 });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(span * 1.85, 0.62), boardMat);
    board.position.set(0, 4.35, 0.30);
    g.add(board);

    const bannerGeo = new THREE.PlaneGeometry(span * 1.9, 0.9, 18, 4);
    const bannerMat = new THREE.MeshStandardMaterial({
      map: textTexture('DENGKUL MENTOK GP · 2025', { width: 1024, height: 160, bg: '#0f5c9c', stripe: '#ffd166' }),
      roughness: 0.9, side: THREE.DoubleSide, transparent: true
    });
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, 3.55, 0.32);
    g.add(banner);
    this.clothItems.push({ mesh: banner, base: bannerGeo.attributes.position.array.slice(), amp: 0.12, freq: 2.4 });

    // string lights warna-warni (nyala saat sore/malam)
    const bulbGeo = new THREE.SphereGeometry(0.09, 8, 6);
    const bulbColors = [0xff5a3c, 0xffd166, 0x55d6ff, 0x8cff7a, 0xff8ad8];
    for (let k = 0; k < 3; k++) {
      for (let i = 0; i < 16; i++) {
        const u = i / 15;
        const x = lerp(-span - 1.4, span + 1.4, u);
        const sag = Math.sin(u * Math.PI) * 0.55;
        const mat = new THREE.MeshStandardMaterial({
          color: 0x1a1a1a, emissive: bulbColors[(i + k) % bulbColors.length],
          emissiveIntensity: 0.15, roughness: 0.4
        });
        const bulb = new THREE.Mesh(bulbGeo, mat);
        bulb.position.set(x, 5.55 - sag - k * 0.22, 0.35 + k * 0.08);
        g.add(bulb);
        this.emissiveAtNight.push({ mat, base: 3.2, flicker: Math.random() * 6 });
      }
    }

    // speaker TOA di tiang
    const speakerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 6), this._mat('bike_steel'));
    speakerPole.position.set(-span - 1.4, 1.7, 0.4);
    g.add(speakerPole);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.62, 12, 1, true), this._mat('bike_steel'));
    horn.position.set(-span - 1.4, 3.5, 0.4);
    horn.rotation.x = Math.PI * 0.62;
    g.add(horn);

    // meja panitia + piala plastik + papan skor
    const table = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.8), this._mat('wood_teak'));
    table.position.set(span + 2.6, 0.78, 1.2);
    table.castShadow = true;
    g.add(table);
    for (const lx of [-0.9, 0.9]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.75, 0.7), this._mat('wood_teak'));
      leg.position.set(span + 2.6 + lx, 0.38, 1.2);
      g.add(leg);
    }
    const trophyMat = this._mat('chrome_rim');
    for (let i = 0; i < 3; i++) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.06, 0.30, 10), trophyMat);
      cup.position.set(span + 2.0 + i * 0.4, 0.97, 1.2);
      cup.castShadow = true;
      g.add(cup);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), trophyMat);
      ball.position.set(span + 2.0 + i * 0.4, 1.16, 1.2);
      g.add(ball);
    }
    const scoreboard = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.94),
      new THREE.MeshStandardMaterial({ map: scoreboardTexture(), roughness: 0.8, side: THREE.DoubleSide })
    );
    scoreboard.position.set(span + 3.9, 1.35, 1.2);
    scoreboard.rotation.y = -Math.PI / 2;
    g.add(scoreboard);

    // tiang papan skor
    const sbPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 6), this._mat('bamboo'));
    sbPole.position.set(span + 3.9, 0.5, 1.2);
    g.add(sbPole);
  }

  /* -------------------------------- JEMBATAN -------------------------------- */
  _buildBridge() {
    const zone = this.zones.find((z) => z.id === 'jembatan');
    if (!zone) return;
    const i0 = Math.floor(zone.from * SAMPLES);
    const i1 = Math.ceil(zone.to * SAMPLES);
    const g = new THREE.Group();
    this.propsGroup.add(g);

    const concrete = this._mat('plaster_cracked');
    const pipeMat = this._mat('bike_steel');

    // pelat beton cor: permukaan ATAS = permukaan jalan (offset +0.033, sama
    // seperti pita aspal) dan tidak ada bidang kembar → nol z-fighting.
    // normalScale dikecilkan khusus deck agar tidak "moiré" di sudut grazing.
    const deckMat = concrete.clone();
    if (deckMat.normalScale) deckMat.normalScale.set(0.35, 0.35);
    const deckGeo = this._ribbon(i0, i1, zone.halfWidth, 0.033, 5);
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.receiveShadow = true;
    deck.name = 'bridge-deck';
    g.add(deck);

    // sisi bawah pelat berlumut + dinding samping tebal 48 cm (anti tembus pandang)
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x3c4f2a, roughness: 0.96, metalness: 0, side: THREE.DoubleSide });
    g.add(new THREE.Mesh(this._ribbon(i0, i1, zone.halfWidth, -0.45, 5), mossMat));
    for (const side of [-1, 1]) {
      const spos = []; const sidx = []; let svi = 0;
      for (let i = i0; i <= i1; i++) {
        const s = this.samples[i % SAMPLES];
        const px = s.x + s.nx * side * zone.halfWidth;
        const pz = s.z + s.nz * side * zone.halfWidth;
        spos.push(px, s.y + 0.033, pz, px, s.y - 0.45, pz);
        if (i > i0) sidx.push(svi - 2, svi, svi - 1, svi - 1, svi, svi + 1);
        svi += 2;
      }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.Float32BufferAttribute(spos, 3));
      sg.setIndex(sidx);
      sg.computeVertexNormals();
      g.add(new THREE.Mesh(sg, mossMat));
    }

    // balok sisi + tiang pancang kecil
    for (const side of [-1, 1]) {
      for (let i = i0; i <= i1; i += 6) {
        const s = this.samples[i % SAMPLES];
        const px = s.x + s.nx * side * (zone.halfWidth + 0.1);
        const pz = s.z + s.nz * side * (zone.halfWidth + 0.1);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.05, 8), pipeMat);
        post.position.set(px, s.y + 0.52, pz);
        post.castShadow = true;
        g.add(post);
      }
      // pagar pipa horizontal mengikuti lengkung
      const railGeo = this._ribbonEdge(i0, i1, zone.halfWidth + 0.1, side, 0.08, 0.98);
      g.add(new THREE.Mesh(railGeo, pipeMat));
      const railGeo2 = this._ribbonEdge(i0, i1, zone.halfWidth + 0.1, side, 0.05, 0.62);
      g.add(new THREE.Mesh(railGeo2, pipeMat));
    }

    // reflektor mata kucing di ujung pagar (menyala saat malam)
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffd66b, emissiveIntensity: 0.1, roughness: 0.3 });
    for (const idx of [i0, i1]) {
      for (const side of [-1, 1]) {
        const s = this.samples[idx % SAMPLES];
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), eyeMat);
        eye.position.set(s.x + s.nx * side * (zone.halfWidth + 0.1), s.y + 1.02, s.z + s.nz * side * (zone.halfWidth + 0.1));
        g.add(eye);
      }
    }
    this.emissiveAtNight.push({ mat: eyeMat, base: 2.6, flicker: -1 });

    // tanaman liar menjuntai dari dinding selokan
    const vineMat = new THREE.MeshStandardMaterial({ color: 0x3d6b2a, roughness: 0.95, side: THREE.DoubleSide });
    for (let k = 0; k < 10; k++) {
      const s = this.samples[(i0 + Math.floor((k / 10) * (i1 - i0))) % SAMPLES];
      const side = k % 2 === 0 ? 1 : -1;
      const vine = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.6), vineMat);
      vine.position.set(
        s.x + s.nx * side * (zone.halfWidth + 0.3),
        s.y - 0.45,
        s.z + s.nz * side * (zone.halfWidth + 0.3)
      );
      vine.rotation.y = Math.atan2(-s.nx, -s.nz) + side * 0.4;
      g.add(vine);
    }

    // genangan tipis di sudut jembatan
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(1, 20), this._puddleMat);
    puddle.rotation.x = -Math.PI / 2;
    const ps = this.samples[(i0 + 4) % SAMPLES];
    puddle.scale.set(1.4, 0.8, 1);
    puddle.position.set(ps.x + ps.nx * 1.2, ps.y + 0.05, ps.z + ps.nz * 1.2);
    g.add(puddle);
  }

  /* ------------------------------ POLISI TIDUR ------------------------------ */
  _buildSpeedBumps() {
    const mat = this._mat('speed_bump');
    const spots = [0.14, 0.24, 0.47, 0.58, 0.72];
    this.bumpSpots = [];
    for (const t of spots) {
      const i = Math.floor(t * SAMPLES) % SAMPLES;
      const s = this.samples[i];
      this.bumpSpots.push({ x: s.x, z: s.z });
      const zone = this.zones.find((z) => z.id === s.zone);
      const hw = s.halfWidth;
      const bump = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 - 0.2, 0.11, 1.5), mat);
      bump.position.set(s.x, s.y + 0.075, s.z);
      bump.rotation.y = Math.atan2(-s.nz, s.nx) + Math.PI / 2;
      bump.castShadow = true;
      bump.receiveShadow = true;
      this.propsGroup.add(bump);
    }
  }

  /* -------------------------- TIKUNGAN WARUNG MADURA -------------------------- */
  _buildWarung() {
    const zone = this.zones.find((z) => z.id === 'warung');
    if (!zone) return;
    const i = Math.floor((zone.from + zone.to) / 2 * SAMPLES) % SAMPLES;
    const s = this.samples[i];
    const at = this._atSample(i, -(s.halfWidth + 4.6));
    const gy = this.terrainY(at.pos.x, at.pos.z);
    const wb = new WarungMaduraBuilder({ village: this });
    // +Z lokal warung menghadap aspal
    wb.build({ x: at.pos.x, y: gy, z: at.pos.z, yaw: Math.atan2(s.nx, s.nz) });
  }

  /* -------------------------------- RUMAH WARGA -------------------------------- */
  /**
   * Rumah warga dari HouseVariationsBuilder — tiap slot punya seed sendiri
   * sehingga tidak ada dua rumah yang kembar.
   */
  _buildHouses() {
    const hb = new HouseVariationsBuilder({ village: this, seed: 7771234 });
    this.houseBuilder = hb;

    const layout = [
      { id: 'permukiman', step: 9,  gap: 0.10, offset: 2.1 },
      { id: 'gang',       step: 11, gap: 0.16, offset: 1.7 },
      { id: 'warung',     step: 13, gap: 0.30, offset: 2.4 },
      { id: 'lapangan',   step: 16, gap: 0.34, offset: 2.6 },
      { id: 'finish',     step: 14, gap: 0.14, offset: 2.3 },
      { id: 'start',      step: 18, gap: 0.30, offset: 2.6 }
    ];
    // area yang tidak boleh ditimpa rumah (landmark & lapangan)
    const keepOut = [];
    if (this.warung) keepOut.push({ x: this.warung.position.x, z: this.warung.position.z, r: 11 });
    for (const keep of [{ id: 'lapangan', lat: 12, r: 14 }, { id: 'lapangan', lat: -8, r: 8 }]) {
      const kz = this.zones.find((z) => z.id === keep.id);
      if (!kz) continue;
      const ki = Math.floor((kz.from + kz.to) / 2 * SAMPLES) % SAMPLES;
      const ks = this.samples[ki];
      keepOut.push({ x: ks.x - ks.nx * (ks.halfWidth + keep.lat), z: ks.z - ks.nz * (ks.halfWidth + keep.lat), r: keep.r });
    }

    let idx = 0;
    for (const lay of layout) {
      const zone = this.zones.find((z) => z.id === lay.id);
      if (!zone) continue;
      const i0 = Math.floor(zone.from * SAMPLES) + 4;
      const i1 = Math.ceil(zone.to * SAMPLES) - 4;
      for (let i = i0; i < i1; i += lay.step) {
        for (const side of [-1, 1]) {
          if (hb.rng() < lay.gap) continue;              // sesekali pekarangan kosong
          const s = this.samples[i % SAMPLES];
          const lat = s.halfWidth + lay.offset + 3.2 + hb.rng() * 1.6;
          const px = s.x + s.nx * side * lat;
          const pz = s.z + s.nz * side * lat;
          const near = this._nearest(px, pz, 30);
          if (near && near.sample !== s && near.dist < near.sample.halfWidth + 1) continue;
          if (Math.abs(pz - DITCH_Z) < 6 && px > DITCH_X0 - 4 && px < DITCH_X1 + 4) continue;
          let blocked = false;
          for (const k of keepOut) if (Math.hypot(px - k.x, pz - k.z) < k.r) { blocked = true; break; }
          if (blocked) continue;
          const gy = this.terrainY(px, pz);
          const yaw = Math.atan2(-side * s.nx, -side * s.nz);   // +Z lokal menghadap jalan
          hb.buildHouseAt({ x: px, y: gy, z: pz, yaw, index: idx }, idx);
          idx++;
        }
      }
    }
    hb.flush();
    this.propsGroup.add(hb.group);
    this.propsGroup.add(hb.dynamic);
  }

  /* ---------------- LAPANGAN VOLLEY + POS RONDA (FASE 6) ---------------- */
  _buildLapangan() {
    const s = new SocialBuilder({ village: this });
    s.build();
    this.social = s;
  }

  /* ------------------------------- POS RONDA ------------------------------- */
  _buildPosRonda() { /* dibangun bersama SocialBuilder (lihat _buildLapangan) */ }

  /* -------------------------- SAWAH / KEBUN KECIL -------------------------- */
  _buildSawah() {
    const zone = this.zones.find((z) => z.id === 'sawah');
    if (!zone) return;
    const g = new THREE.Group();
    this.propsGroup.add(g);

    const plots = [
      { t: zone.from + 0.03, lateral: 26, w: 34, d: 20 },
      { t: zone.from + 0.09, lateral: -30, w: 30, d: 18 }
    ];
    // conform: semua verteks petak ditempel ke terrainY → tidak ada sisi yang
    // melayang / menembus tanah di lahan yang berombak.
    const conform = (geo, lift) => {
      const p = geo.attributes.position;
      for (let k = 0; k < p.count; k++) p.setY(k, this.terrainY(p.getX(k), p.getZ(k)) + lift);
      geo.computeVertexNormals();
      return geo;
    };
    for (const plot of plots) {
      const i = Math.floor(plot.t * SAMPLES) % SAMPLES;
      const s = this.samples[i];
      const px = s.x + s.nx * plot.lateral;
      const pz = s.z + s.nz * plot.lateral;
      const ang = Math.atan2(s.tx, s.tz);
      const dx = Math.sin(ang), dz = Math.cos(ang);

      const fgeo = new THREE.PlaneGeometry(plot.w, plot.d, 14, 9);
      fgeo.rotateX(-Math.PI / 2);
      fgeo.rotateY(ang);
      fgeo.translate(px, 0, pz);
      conform(fgeo, 0.06);
      const field = new THREE.Mesh(fgeo, new THREE.MeshStandardMaterial({
        color: 0x6f8f3a, roughness: 0.62, metalness: 0.02,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
      }));
      field.receiveShadow = true;
      field.name = 'sawah-plot';
      g.add(field);

      // pematang tanah di kedua sisi panjang petak (ikut menapak terrain)
      for (const bside of [-1, 1]) {
        const rgeo = new THREE.PlaneGeometry(plot.w + 1.0, 0.55, 12, 1);
        rgeo.rotateX(-Math.PI / 2);
        rgeo.rotateY(ang);
        rgeo.translate(px + dx * bside * (plot.d / 2), 0, pz + dz * bside * (plot.d / 2));
        conform(rgeo, 0.16);
        g.add(new THREE.Mesh(rgeo, this._mat('dirt')));
      }
    }
  }

  /* ------------------------------- LAMPU JALAN ------------------------------- */
  _buildStreetLamps() {
    const pg = new PowerGridBuilder({ village: this });
    pg.build();
    this.power = pg;
  }

  /* ---------------------- AKTOR: PEMBALAP, NPC, HEWAN (FASE 7) ---------------------- */
  _buildActors() {
    // config dibaca dari window.DMGP_PLAYER_CFG (nanti diisi UI Menu)
    const cfg = (typeof window !== 'undefined' && window.DMGP_PLAYER_CFG) || {};
    const rig = new PlayerAndBikeRig({ village: this, library: this.library, config: cfg });
    rig.build();
    this.playerRig = rig;
    this.updaters.push((dt) => rig.update(dt));

    const npc = new NPCAndAnimalsManager({ village: this, library: this.library, preset: this.preset });
    npc.build();
    this.npcManager = npc;
    this.updaters.push((dt, t, camera) => npc.update(dt, t, camera));
  }

  /* --------------------------- POHON TROPIS (FASE 6) --------------------------- */
  _buildTropical() {
    const tb = new TropicalBuilder({ village: this });
    tb.build();
    this.tropical = tb;
  }

  /* ------------------------------ MURAL DINDING ------------------------------ */
  _buildMurals() {
    const mat = new THREE.MeshStandardMaterial({ map: muralTexture(), roughness: 0.9 });
    for (const t of [0.13, 0.34, 0.66]) {
      const i = Math.floor(t * SAMPLES) % SAMPLES;
      const s = this.samples[i];
      const side = Math.random() > 0.5 ? 1 : -1;
      const mural = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), mat);
      const lat = s.halfWidth + 2.0;
      mural.position.set(
        s.x + s.nx * side * lat,
        this.terrainY(s.x + s.nx * side * lat, s.z + s.nz * side * lat) + 1.5,
        s.z + s.nz * side * lat
      );
      mural.rotation.y = Math.atan2(-s.nx * side, -s.nz * side);
      this.propsGroup.add(mural);
    }
  }

  /* ------------------------------ RUMPUT & POHON ------------------------------ */
  _buildVegetation() {
    const budget = (this.preset && this.preset.particleBudget) || 800;
    const grassCount = Math.max(600, Math.min(3200, Math.round(budget * 2.2)));

    const bladeGeo = new THREE.PlaneGeometry(0.11, 0.44);
    bladeGeo.translate(0, 0.22, 0);
    // warna disamakan dgn rumput tanah (0x3f5a2a) agar tidak tampak seperti
    // stik hijau neon yang "melayang" di atas bidang tanah
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0x47602b, roughness: 0.96, metalness: 0, side: THREE.DoubleSide
    });
    this.grass = new THREE.InstancedMesh(bladeGeo, bladeMat, grassCount);
    this.grass.frustumCulled = false;
    this.grass.castShadow = false;
    this.grass.receiveShadow = false;

    this.grassData = new Float32Array(grassCount * 5); // x, y, z, scale, phase
    const dummy = new THREE.Object3D();
    let placed = 0;
    let guard = 0;
    while (placed < grassCount && guard < grassCount * 8) {
      guard++;
      const i = Math.floor(Math.random() * SAMPLES) % SAMPLES;
      const s = this.samples[i];
      const side = Math.random() > 0.5 ? 1 : -1;
      const lat = s.halfWidth + 0.45 + Math.random() * 5.5;
      const x = s.x + s.nx * side * lat + (Math.random() - 0.5) * 1.6;
      const z = s.z + s.nz * side * lat + (Math.random() - 0.5) * 1.6;
      if (Math.abs(z - DITCH_Z) < 3.2 && x > DITCH_X0 && x < DITCH_X1) continue;
      const y = this.terrainY(x, z);
      const sc = 0.7 + Math.random() * 0.65;
      const phase = Math.random() * Math.PI * 2;

      dummy.position.set(x, y, z);
      dummy.rotation.set(0, Math.random() * Math.PI, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      this.grass.setMatrixAt(placed, dummy.matrix);

      this.grassData[placed * 5] = x;
      this.grassData[placed * 5 + 1] = y;
      this.grassData[placed * 5 + 2] = z;
      this.grassData[placed * 5 + 3] = sc;
      this.grassData[placed * 5 + 4] = phase;
      placed++;
    }
    this.grassCount = placed;
    this.grass.count = placed;
    this.grass.instanceMatrix.needsUpdate = true;
    this.group.add(this.grass);

    // daun kering & sampah kecil berserakan
    const litterGeo = new THREE.PlaneGeometry(0.3, 0.22);
    const litterMat = new THREE.MeshStandardMaterial({ color: 0x7a6428, roughness: 1, side: THREE.DoubleSide });
    const litterCount = 160;
    const litter = new THREE.InstancedMesh(litterGeo, litterMat, litterCount);
    for (let k = 0; k < litterCount; k++) {
      const i = Math.floor(Math.random() * SAMPLES) % SAMPLES;
      const s = this.samples[i];
      const side = Math.random() > 0.5 ? 1 : -1;
      const lat = s.halfWidth * (0.2 + Math.random() * 1.1);
      const x = s.x + s.nx * side * lat;
      const z = s.z + s.nz * side * lat;
      dummy.position.set(x, s.y + 0.045 + Math.random() * 0.01, z);
      dummy.rotation.set(-Math.PI / 2, 0, Math.random() * Math.PI);
      dummy.scale.setScalar(0.6 + Math.random() * 1.1);
      dummy.updateMatrix();
      litter.setMatrixAt(k, dummy.matrix);
    }
    litter.instanceMatrix.needsUpdate = true;
    this.group.add(litter);

    // pohon-pohon kampung
    const trunkMat = this._mat('wood_teak');
    const leafMats = [
      new THREE.MeshStandardMaterial({ color: 0x2f5a22, roughness: 0.95 }),
      new THREE.MeshStandardMaterial({ color: 0x3d6f2a, roughness: 0.95 }),
      new THREE.MeshStandardMaterial({ color: 0x27502a, roughness: 0.95 })
    ];
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 3.4, 7);
    const leafGeo = new THREE.IcosahedronGeometry(1, 0);
    const treeCount = 16;
    for (let k = 0; k < treeCount; k++) {
      const i = Math.floor(Math.random() * SAMPLES) % SAMPLES;
      const s = this.samples[i];
      const side = Math.random() > 0.5 ? 1 : -1;
      const lat = s.halfWidth + 4.5 + Math.random() * 9;
      const x = s.x + s.nx * side * lat;
      const z = s.z + s.nz * side * lat;
      if (Math.abs(z - DITCH_Z) < 4 && x > DITCH_X0 && x < DITCH_X1) continue;
      const y = this.terrainY(x, z);
      const tree = new THREE.Group();
      tree.position.set(x, y, z);
      const tr = new THREE.Mesh(trunkGeo, trunkMat);
      tr.position.y = 1.7;
      tr.castShadow = true;
      tree.add(tr);
      const mat = leafMats[k % leafMats.length];
      for (let f = 0; f < 3; f++) {
        const blob = new THREE.Mesh(leafGeo, mat);
        blob.position.set((Math.random() - 0.5) * 1.6, 3.6 + Math.random() * 1.2, (Math.random() - 0.5) * 1.6);
        blob.scale.setScalar(1.6 + Math.random() * 1.1);
        blob.rotation.set(Math.random(), Math.random(), Math.random());
        blob.castShadow = true;
        tree.add(blob);
      }
      this.group.add(tree);
    }
  }

  /* --------------------------- EFEK PARTIKEL PERMUKAAN --------------------------- */
  _buildFX() {
    // pool partikel debu / kerikil
    const N = 700;
    const pos = new Float32Array(N * 3);
    const vel = new Float32Array(N * 3);
    const life = new Float32Array(N);
    for (let i = 0; i < N; i++) pos[i * 3 + 1] = -999;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.16, color: 0xb59a6e, transparent: true, opacity: 0.55,
      depthWrite: false, sizeAttenuation: true, fog: false
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.group.add(points);
    this.fx = { pos, vel, life, mesh: points, geo, mat, cursor: 0, count: N };

    // pool jejak ban (skid mark)
    const M = 180;
    const skidGeo = new THREE.PlaneGeometry(0.28, 1.0);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshStandardMaterial({
      color: 0x121212, roughness: 0.55, transparent: true, opacity: 0.5,
      polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, depthWrite: false
    });
    const skid = new THREE.InstancedMesh(skidGeo, skidMat, M);
    skid.frustumCulled = false;
    const d = new THREE.Object3D();
    d.scale.setScalar(0.0001);
    d.updateMatrix();
    for (let i = 0; i < M; i++) skid.setMatrixAt(i, d.matrix);
    skid.instanceMatrix.needsUpdate = true;
    this.group.add(skid);
    this.skid = { mesh: skid, cursor: 0, count: M };
  }

  /** Jejak ban (dipanggil PlayerAndBikeRig di Fase 7-8). */
  spawnSkidMark(x, y, z, dirX, dirZ, strength = 1) {
    if (!this.skid) return;
    const d = this._tmp;
    d.position.set(x, y + 0.02, z);
    d.rotation.set(0, Math.atan2(dirX, dirZ), 0);
    d.scale.set(0.6 + 0.5 * strength, 1, 0.7 + 0.8 * strength);
    d.updateMatrix();
    this.skid.mesh.setMatrixAt(this.skid.cursor, d.matrix);
    this.skid.cursor = (this.skid.cursor + 1) % this.skid.count;
    this.skid.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Percikan kerikil / kepulan debu (dipanggil dari Fase 7-8). */
  spawnGravelSpray(x, y, z, dirX, dirZ, count = 8, upward = 2.2) {
    const fx = this.fx;
    if (!fx) return;
    for (let k = 0; k < count; k++) {
      const i = fx.cursor;
      fx.cursor = (fx.cursor + 1) % fx.count;
      fx.pos[i * 3] = x;
      fx.pos[i * 3 + 1] = y + 0.05;
      fx.pos[i * 3 + 2] = z;
      fx.vel[i * 3] = -dirX * (1.2 + Math.random() * 1.8) + (Math.random() - 0.5);
      fx.vel[i * 3 + 1] = upward * (0.5 + Math.random());
      fx.vel[i * 3 + 2] = -dirZ * (1.2 + Math.random() * 1.8) + (Math.random() - 0.5);
      fx.life[i] = 0.55 + Math.random() * 0.5;
    }
    fx.geo.attributes.position.needsUpdate = true;
  }

  spawnDust(x, y, z, count = 10) {
    const fx = this.fx;
    if (!fx) return;
    for (let k = 0; k < count; k++) {
      const i = fx.cursor;
      fx.cursor = (fx.cursor + 1) % fx.count;
      fx.pos[i * 3] = x + (Math.random() - 0.5) * 0.4;
      fx.pos[i * 3 + 1] = y + 0.05;
      fx.pos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.4;
      fx.vel[i * 3] = (Math.random() - 0.5) * 0.7;
      fx.vel[i * 3 + 1] = 0.5 + Math.random() * 0.9;
      fx.vel[i * 3 + 2] = (Math.random() - 0.5) * 0.7;
      fx.life[i] = 0.8 + Math.random() * 0.6;
    }
    fx.geo.attributes.position.needsUpdate = true;
  }

  /* ------------------------------ QUERY PERMUKAAN ------------------------------ */
  /**
   * @returns {{surface:'aspal'|'paving'|'tanah'|'genangan'|'jembatan'|'rumput', y:number, normal:{x,y,z}}}
   */
  getSurfaceAt(x, z) {
    const e = 0.4;
    const near = this._nearest(x, z, 16);
    let surface = 'rumput';
    let y = this.terrainY(x, z);

    if (near) {
      const s = near.sample;
      if (near.dist <= s.halfWidth) {
        surface = s.surface;
        y = s.y + 0.03;
      } else if (near.dist <= s.halfWidth + 1.2) {
        surface = 'tanah';
        y = s.y + 0.012;
      }
    }

    // genangan menimpa permukaan jalan
    for (const p of this.puddles) {
      const dx = x - p.x;
      const dz = z - p.z;
      if (dx * dx + dz * dz < p.r * p.r) {
        surface = 'genangan';
        y += 0.028;
        break;
      }
    }

    const hL = this.terrainY(x - e, z);
    const hR = this.terrainY(x + e, z);
    const hD = this.terrainY(x, z - e);
    const hU = this.terrainY(x, z + e);
    const nx = hL - hR;
    const nz = hD - hU;
    const ny = 2 * e;
    const len = Math.hypot(nx, ny, nz) || 1;

    return { surface, y, normal: { x: nx / len, y: ny / len, z: nz / len } };
  }

  /* ------------------------------ HOTSPOT KAMERA ------------------------------ */
  getHotspots() {
    const mk = (t, lateral, height, lookAhead = 0.02, back = 0) => {
      const i = Math.floor(t * SAMPLES) % SAMPLES;
      const s = this.samples[i];
      const j = ((i + Math.floor(lookAhead * SAMPLES)) % SAMPLES + SAMPLES) % SAMPLES;
      const look = this.samples[j];
      return {
        // back: mundur sepanjang lintasan supaya objek landmark masuk frame
        position: [
          s.x + s.nx * lateral - s.tx * back,
          s.y + height,
          s.z + s.nz * lateral - s.tz * back
        ],
        target: [look.x, look.y + 0.8, look.z]
      };
    };
    const shortcutT = (this.zones.find((z) => z.id === 'gang') || { from: 0.3 }).from + 0.02;
    const sawahZone = this.zones.find((z) => z.id === 'sawah') || { from: 0.76 };
    return {
      gapura: mk(0.005, 0, 2.4, 0.025, 16),
      warung: (() => {
        const z = this.zones.find((zz) => zz.id === 'warung') || { from: 0.42, to: 0.55 };
        const gi = Math.floor(((z.from + z.to) / 2) * SAMPLES) % SAMPLES;
        const gs = this.samples[gi];
        const ci = (gi - 24 + SAMPLES) % SAMPLES;
        const cs = this.samples[ci];
        return {
          position: [cs.x + cs.nx * 1.0, cs.y + 2.2, cs.z + cs.nz * 1.0],
          target: [gs.x - gs.nx * (gs.halfWidth + 4.6), gs.y + 1.5, gs.z - gs.nz * (gs.halfWidth + 4.6)]
        };
      })(),
      jembatan: mk(this.bridgeT, 0, 2.4, 0.02),
      shortcut: mk(shortcutT, 0, 2.0, 0.02),
      sawah: mk(sawahZone.from + 0.05, 0, 3.2, 0.03)
    };
  }

  /* --------------------------------- UPDATE --------------------------------- */
  update(dt, camera) {
    this._t += dt;
    const t = this._t;

    // air selokan mengalir
    if (this._waterTex) this._waterTex.offset.x -= dt * 0.055;
    // riak genangan
    if (this._puddleTex) {
      this._puddleTex.offset.x = (this._puddleTex.offset.x + dt * 0.04) % 1;
      this._puddleTex.offset.y = (this._puddleTex.offset.y + dt * 0.026) % 1;
    }

    // spanduk kain bergoyang
    for (const item of this.clothItems) {
      const pos = item.mesh.geometry.attributes.position;
      const base = item.base;
      for (let i = 0; i < pos.count; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        pos.setZ(i, Math.sin(bx * item.freq + t * 3.1) * item.amp * (0.4 + (by + 0.45)));
      }
      pos.needsUpdate = true;
    }

    // rumput bergoyang kena angin (di-throttle ~30 Hz supaya CPU aman)
    this._grassTick = (this._grassTick || 0) + 1;
    if (this.grass && this.grassCount && (this._grassTick % 2) === 0) {
      const dummy = this._tmp;
      const wind = 0.10 + 0.05 * Math.sin(t * 0.5);
      for (let i = 0; i < this.grassCount; i++) {
        const x = this.grassData[i * 5];
        const y = this.grassData[i * 5 + 1];
        const z = this.grassData[i * 5 + 2];
        const sc = this.grassData[i * 5 + 3];
        const ph = this.grassData[i * 5 + 4];
        const sway = Math.sin(t * 1.7 + ph + x * 0.14 + z * 0.1) * wind;
        dummy.position.set(x, y, z);
        dummy.rotation.set(sway, ph, sway * 0.6);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        this.grass.setMatrixAt(i, dummy.matrix);
      }
      this.grass.instanceMatrix.needsUpdate = true;
    }

    // daun di selokan berputar pelan
    if (this.ditchLeaves) this.ditchLeaves.rotation.y += dt * 0.02;

    // partikel debu / kerikil
    const fx = this.fx;
    if (fx) {
      let dirty = false;
      for (let i = 0; i < fx.count; i++) {
        if (fx.life[i] <= 0) continue;
        fx.life[i] -= dt;
        const i3 = i * 3;
        fx.vel[i3 + 1] -= 4.2 * dt;
        fx.pos[i3] += fx.vel[i3] * dt;
        fx.pos[i3 + 1] += fx.vel[i3 + 1] * dt;
        fx.pos[i3 + 2] += fx.vel[i3 + 2] * dt;
        if (fx.life[i] <= 0 || fx.pos[i3 + 1] < -1) {
          fx.pos[i3 + 1] = -999;
          fx.life[i] = 0;
        }
        dirty = true;
      }
      if (dirty) fx.geo.attributes.position.needsUpdate = true;
    }

    // lampu-lampu menyala saat gelap
    const night = this.sky ? Math.max(0, Math.min(1, (-this.sky.sunDir.y - 0.02) / 0.25)) : 1;
    for (const item of this.emissiveAtNight) {
      const flick = item.flicker >= 0 ? 0.85 + 0.15 * Math.sin(t * 9 + item.flicker) : 1;
      item.mat.emissiveIntensity = 0.12 + night * item.base * flick;
    }
    this.night = night;

    // Fase 5: updater dinamis (kipas berputar, dll)
    for (const fn of this.updaters) fn(dt, t, camera);

    // neon warung: menyala penuh saat gelap, redup saat siang
    if (this.warungLight) this.warungLight.intensity = 2 + night * (this.warungLightBase || 20);

    // penjaga warung menoleh mengikuti kamera / pembalap
    if (this.warungNPC && camera) {
      const hp = this._npcPos || (this._npcPos = new THREE.Vector3());
      this.warungNPC.headPivot.getWorldPosition(hp);
      const yawToCam = Math.atan2(camera.position.x - hp.x, camera.position.z - hp.z);
      let rel = yawToCam - (this.warung ? this.warung.rotation.y : 0);
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      rel = Math.max(-1.1, Math.min(1.1, rel));
      const hy = this.warungNPC.headPivot;
      hy.rotation.y += (rel - hy.rotation.y) * Math.min(1, dt * 3.2);
      hy.rotation.x += ((camera.position.y > hp.y ? -0.12 : 0.12) - hy.rotation.x) * Math.min(1, dt * 2);
    }
  }

  /* --------------------------------- DISPOSE --------------------------------- */
  dispose() {
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (m.map && m.map !== this._waterTex && m.map !== this._puddleTex) m.map.dispose();
          if (m.dispose) m.dispose();
        }
      }
    });
    if (this._waterTex) this._waterTex.dispose();
    if (this._puddleTex) this._puddleTex.dispose();
    if (this.group.parent) this.group.parent.remove(this.group);
  }
}
