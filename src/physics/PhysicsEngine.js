/* ============================================================================
   Dengkul Mentok GP — FASE 8 · PhysicsEngine (tanpa library fisika eksternal)
   • Spatial grid (bucket 8 m) untuk query kolider cepat (rumah, pagar, warung,
     motor parkir, tiang, pohon, pos ronda, gerobak).
   • Kolisi lingkaran-vs-OBB (kotak berotasi) + SLIDING WALL RESPONSE:
     kecepatan komponen-normal dibuang, sisa komponen tangensial dipertahankan
     → sepeda meluncur halus menyusuri tembok, tidak pernah nyangkut.
   • Respon permukaan: aspal / paving / tanah / genangan / jembatan / rumput.
   ============================================================================ */

export const SURFACE = {
  aspal:    { grip: 1.00, drag: 0.55, rumble: 0.0,  dust: 0.0, slip: 0.00, label: 'aspal' },
  paving:   { grip: 0.95, drag: 0.62, rumble: 1.0,  dust: 0.15, slip: 0.02, label: 'paving' },
  tanah:    { grip: 0.70, drag: 1.30, rumble: 0.45, dust: 1.0, slip: 0.10, label: 'tanah' },
  genangan: { grip: 0.42, drag: 0.80, rumble: 0.10, dust: 0.0, slip: 0.55, label: 'genangan' },
  jembatan: { grip: 0.88, drag: 0.58, rumble: 0.55, dust: 0.0, slip: 0.05, label: 'jembatan' },
  rumput:   { grip: 0.55, drag: 1.55, rumble: 0.35, dust: 0.6, slip: 0.16, label: 'rumput' }
};

export class PhysicsEngine {
  constructor({ village, cell = 8 }) {
    this.v = village;
    this.cell = cell;
    this.grid = new Map();
    this.cols = village.colliders || [];
    this._buildGrid();
    this.stats = { queries: 0, hits: 0, steps: 0 };
  }

  /* ------------------------------ SPATIAL GRID ------------------------------ */
  _key(cx, cz) { return cx * 4096 + cz; }

  _buildGrid() {
    this.grid.clear();
    const cs = this.cell;
    for (let i = 0; i < this.cols.length; i++) {
      const c = this.cols[i];
      const r = Math.hypot(c.hx, c.hz) + 0.8;        // radius aman (rotasi apa pun)
      const x0 = Math.floor((c.x - r) / cs), x1 = Math.floor((c.x + r) / cs);
      const z0 = Math.floor((c.z - r) / cs), z1 = Math.floor((c.z + r) / cs);
      for (let cx = x0; cx <= x1; cx++) {
        for (let cz = z0; cz <= z1; cz++) {
          const k = this._key(cx, cz);
          let arr = this.grid.get(k);
          if (!arr) { arr = []; this.grid.set(k, arr); }
          arr.push(i);
        }
      }
    }
  }

  /** Semua kolider yang mungkin bersinggungan dengan lingkaran (x,z,r). */
  query(x, z, r = 0.5) {
    this.stats.queries++;
    const cs = this.cell;
    const x0 = Math.floor((x - r) / cs), x1 = Math.floor((x + r) / cs);
    const z0 = Math.floor((z - r) / cs), z1 = Math.floor((z + r) / cs);
    const out = [];
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const arr = this.grid.get(this._key(cx, cz));
        if (!arr) continue;
        for (let k = 0; k < arr.length; k++) {
          const c = this.cols[arr[k]];
          if (out.indexOf(c) < 0) out.push(c);
        }
      }
    }
    return out;
  }

  /* --------------------------- LINGKARAN vs OBB --------------------------- */
  /**
   * Selesaikan kolisi untuk lingkaran (pos.x, pos.z) radius r dengan dinding.
   * @returns {{hit:boolean, impact:number, nx:number, nz:number, kind:string,
   *            push:number, kills:number}}
   *   nx/nz = normal keluar dari dinding; impact = kecepatan menabrak (m/s);
   *   kills = jumlah kolider yang menyentuh (untuk efek debu beruntun).
   */
  resolveCircle(pos, r, vel, opts = {}) {
    const cand = this.query(pos.x, pos.z, r + 0.2);
    let hit = false;
    let impact = 0;
    let nX = 0, nZ = 0, kind = '', kills = 0;
    const sliding = opts.sliding !== false;
    const bounce = opts.bounce === undefined ? 0.05 : opts.bounce;

    for (let i = 0; i < cand.length; i++) {
      const c = cand[i];
      if (c.noClip) continue;
      const dx = pos.x - c.x, dz = pos.z - c.z;
      // rotasi ke ruang lokal kotak
      const co = Math.cos(-c.rotY || 0), si = Math.sin(-c.rotY || 0);
      // rotY memutar sumbu X (hx) terhadap Z. Sama seperti rotasi mesh di three.
      const lx = dx * co - dz * si;
      const lz = dx * si + dz * co;
      const cx = Math.max(-c.hx, Math.min(c.hx, lx));
      const cz = Math.max(-c.hz, Math.min(c.hz, lz));
      let ox = lx - cx, oz = lz - cz;
      let d = Math.hypot(ox, oz);
      let inside = false;
      if (d < 1e-6) {
        // pusat lingkaran di dalam kotak → dorong keluar lewat sisi terdekat
        inside = true;
        const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz);
        if (px < pz) { ox = lx >= 0 ? 1 : -1; oz = 0; d = 0; }
        else { ox = 0; oz = lz >= 0 ? 1 : -1; d = 0; }
      }
      if (!inside && d >= r) continue;

      // normal keluar (ruang lokal → dunia, konvensi rotasi-Y three.js)
      // catatan: pada kasus 'inside', (ox,oz) sudah berupa vektor satuan
      const inv = inside ? 1 : (d > 1e-6 ? 1 / d : 0);
      const nlx = ox * inv, nlz = oz * inv;
      const wco = Math.cos(c.rotY || 0), wsi = Math.sin(c.rotY || 0);
      const wnx = nlx * wco + nlz * wsi;
      const wnz = -nlx * wsi + nlz * wco;

      // kedalaman penetrasi
      const depth = inside ? r + Math.min(c.hx - Math.abs(lx), c.hz - Math.abs(lz)) : r - d;
      pos.x += wnx * depth;
      pos.z += wnz * depth;

      // ---- SLIDING WALL RESPONSE ----
      let vn = 0;
      if (vel) {
        vn = vel.x * wnx + vel.z * wnz;
        if (vn < 0) {                          // hanya kalau menuju dinding
          if (sliding) {
            // buang komponen normal, sisakan tangensial → meluncur
            vel.x -= wnx * vn * (1 + bounce);
            vel.z -= wnz * vn * (1 + bounce);
            // redaman gesekan dinding tipis
            vel.x *= 0.94; vel.z *= 0.94;
          } else {
            vel.x -= wnx * vn * 1.05;
            vel.z -= wnz * vn * 1.05;
          }
        }
      }
      const imp = Math.abs(vn);
      if (imp > impact) { impact = imp; nX = wnx; nZ = wnz; kind = c.kind || 'umum'; }
      hit = true; kills++;
    }
    if (hit) this.stats.hits++;
    return { hit, impact, nx: nX, nz: nZ, kind, kills };
  }

  /** Tinggat permukaan + respon fisikanya. */
  surfaceAt(x, z) {
    const s = this.v.getSurfaceAt(x, z) || { surface: 'aspal', y: 0, normal: { x: 0, y: 1, z: 0 } };
    const p = SURFACE[s.surface] || SURFACE.aspal;
    return { ...s, ...p, key: s.surface };
  }

  /** Ramalan posisi setelah meluncur 1 langkah (dipakai untuk uji/telemetri). */
  previewSlide(x, z, vx, vz, r, steps = 12, dt = 1 / 60) {
    const pos = { x, z };
    const vel = { x: vx, z: vz };
    let firstHit = null;
    for (let i = 0; i < steps; i++) {
      pos.x += vel.x * dt; pos.z += vel.z * dt;
      const res = this.resolveCircle(pos, r, vel);
      if (res.hit && !firstHit) firstHit = res;
      this.stats.steps++;
    }
    return { pos, vel, firstHit };
  }
}
