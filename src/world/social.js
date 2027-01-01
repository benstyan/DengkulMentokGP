/* ============================================================================
   Dengkul Mentok GP — FASE 6 · SocialBuilder
   Pinggir jalan yang hidup: Pos Ronda, Lapangan Voli, Gerobak Bakso,
   motor kampung terparkir, rambu, cermin cembung tikungan (envMap nyata),
   dan tong sampah drum/plastik.
   ============================================================================ */
import * as THREE from 'three/webgpu';
import { Batcher } from './batch.js';

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function textBoard(lines, { w = 512, h = 160, bg = '#f4eddc', fg = '#1b2a45', font = 52 } = {}) {
  return canvasTex(w, h, (ctx) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = fg; ctx.lineWidth = 6; ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    lines.forEach((ln, i) => {
      ctx.font = `bold ${i === 0 ? font : font * 0.62}px system-ui`;
      ctx.fillText(ln, w / 2, h * (lines.length === 1 ? 0.5 : 0.35 + i * 0.34));
    });
  });
}

/* --------------------------------- NET ALPHA -------------------------------- */
function netTexture() {
  const t = canvasTex(256, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#f2f2ee';
    ctx.lineWidth = 3;
    for (let x = 0; x <= w; x += 12) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y <= h; y += 12) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* ------------------------------ PLAT NOMOR ACAK ----------------------------- */
const PLATE_LETTERS = 'ABCDEFGHJKLMNPRSTUWY';
const PLATE_REGIONS = ['W', 'S', 'L', 'N', 'AB', 'AD', 'H', 'B'];
function plateTexture() {
  const reg = PLATE_REGIONS[Math.floor(Math.random() * PLATE_REGIONS.length)];
  const num = 1000 + Math.floor(Math.random() * 8900);
  const suf = PLATE_LETTERS[Math.floor(Math.random() * PLATE_LETTERS.length)] + PLATE_LETTERS[Math.floor(Math.random() * PLATE_LETTERS.length)];
  return canvasTex(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#141519'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f2f2f2'; ctx.lineWidth = 6; ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#f5f5f0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 54px system-ui';
    ctx.fillText(`${reg} ${num} ${suf}`, w / 2, h / 2 + 4);
  });
}

export class SocialBuilder {
  constructor({ village }) {
    this.v = village;
    this.group = new THREE.Group();
    this.group.name = 'social';
    this.b = new Batcher((k) => village.matOf(k));
    this.mirror = null;
  }

  build() {
    this._posRonda();
    this._lapangan();
    this._gerobak();
    this._motors();
    this._signage();
    this._trash();
    this.b.flush(this.group, { name: 'sosial' });
    this.v.propsGroup.add(this.group);
    return this;
  }

  /* -------------------------------- POS RONDA -------------------------------- */
  _posRonda() {
    const v = this.v, b = this.b;
    const zone = v.zones.find((z) => z.id === 'lapangan');
    if (!zone) return;
    const i = Math.floor((zone.from + zone.to) / 2 * v.samples.length) % v.samples.length;
    const s = v.samples[i];
    const x = s.x + s.nx * (s.halfWidth + 7.5);
    const z = s.z + s.nz * (s.halfWidth + 7.5);
    const y = v.terrainY(x, z);
    const ry = Math.atan2(s.tx, s.tz);
    const cos = Math.cos(ry), sin = Math.sin(ry);
    const L = (lx, lz) => [x + cos * lx + sin * lz, z - sin * lx + cos * lz];

    // lantai panggung papan retak di atas 4 tiang bambu beruas
    const [fx, fz] = L(0, 0);
    b.push('wood_teak', new THREE.BoxGeometry(3.4, 0.12, 3.2), fx, y + 1.35, fz, 0, ry, 0);
    for (let k = -2; k <= 2; k++) {
      const [px, pz] = L(k * 0.66, 0);
      b.push('wood_teak', new THREE.BoxGeometry(0.06, 0.02, 3.2), px, y + 1.42, pz, 0, ry, 0);
    }
    for (const [lx, lz] of [[-1.5, -1.4], [1.5, -1.4], [-1.5, 1.4], [1.5, 1.4]]) {
      const [px, pz] = L(lx, lz);
      b.push('bamboo', new THREE.CylinderGeometry(0.085, 0.1, 2.5, 7), px, y + 1.25, pz);
      // tali ijuk
      b.push('#' + '3a2f24', new THREE.CylinderGeometry(0.11, 0.11, 0.07, 7), px, y + 1.1, pz);
      b.push('#' + '3a2f24', new THREE.CylinderGeometry(0.1, 0.1, 0.07, 7), px, y + 2.35, pz);
    }
    // atap
    b.push('roof_tile', new THREE.ConeGeometry(2.9, 1.35, 4), fx, y + 3.05, fz, 0, ry + Math.PI / 4, 0);
    // lantai bawah: tikar pandan
    b.push('#' + 'b39a5e', new THREE.BoxGeometry(1.8, 0.03, 1.3), ...(() => { const [px, pz] = L(0, -1.9); return [px, y + 0.03, pz]; })(), 0, ry, 0);
    // kentongan gantung (kayu & bambu)
    const [kx, kz] = L(-1.1, 0.6);
    b.push('wood_teak', new THREE.BoxGeometry(0.15, 0.62, 0.15), kx, y + 2.0, kz, 0, ry, 0.2);
    b.push('bamboo', new THREE.CylinderGeometry(0.05, 0.05, 0.5, 7), kx + 0.25, y + 2.1, kz, 0, 0, 0.35);
    b.push('#' + '2a2a2a', new THREE.CylinderGeometry(0.055, 0.055, 0.2, 6), kx, y + 2.35, kz);
    // termos + gelas kopi + radio jadul + asbak
    const [tx2, tz2] = L(0.9, -0.5);
    b.push('#' + 'c93a2a', new THREE.CylinderGeometry(0.11, 0.1, 0.34, 10), tx2, y + 1.6, tz2);
    b.push('glass_dirty', new THREE.CylinderGeometry(0.045, 0.04, 0.1, 8), tx2 + 0.22, y + 1.48, tz2);
    b.push('#' + '2b2b30', new THREE.BoxGeometry(0.36, 0.22, 0.16), tx2 - 0.35, y + 1.55, tz2);
    b.push('#' + '8a8a8a', new THREE.CylinderGeometry(0.08, 0.08, 0.03, 10), tx2 + 0.42, y + 1.44, tz2);
    // papan "Pos Ronda" + jadwal jaga
    const signTex = textBoard(['POS RONDA', 'JADWAL: SEN, RAB, JUM'], { bg: '#e9e2cd', fg: '#23324c' });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.47), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.85, side: THREE.DoubleSide }));
    const [sx2, sz2] = L(0, 1.66);
    sign.position.set(sx2, y + 2.2, sz2);
    sign.rotation.y = ry;
    this.group.add(sign);
    // bohlam kuning gantung
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0x2a2418, emissive: 0xffc46a, emissiveIntensity: 0.15, roughness: 0.4 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), bulbMat);
    bulb.position.set(fx, y + 2.3, fz);
    this.group.add(bulb);
    v.registerEmissive(bulbMat, 2.6, -1);
    const pl = new THREE.PointLight(0xffb765, 6, 10, 2);
    pl.position.set(fx, y + 2.25, fz);
    this.group.add(pl);
    v.updaters.push(() => { pl.intensity = 0.6 + (v.night || 0) * 7; });

    v.addCollider(fx, fz, 1.8, 1.7, ry, 3.4, 'posronda');
    v.addContactShadow(fx, y, fz, 4.4, 4.2, ry, 1);
    v.posRonda = { x: fx, y, z: fz, ry };
  }

  /* ------------------------------ LAPANGAN VOLI ------------------------------ */
  _lapangan() {
    const v = this.v, b = this.b;
    const zone = v.zones.find((z) => z.id === 'lapangan');
    if (!zone) return;
    const i = Math.floor((zone.from + zone.to) / 2 * v.samples.length) % v.samples.length;
    const s = v.samples[i];
    const cx = s.x - s.nx * (s.halfWidth + 12);
    const cz = s.z - s.nz * (s.halfWidth + 12);
    const ry = Math.atan2(s.tx, s.tz);
    const cos = Math.cos(ry), sin = Math.sin(ry);
    const W = 18, D = 9;
    const L = (lx, lz) => [cx + cos * lx + sin * lz, cz - sin * lx + cos * lz];

    // lantai semen retak berlumut (dua bidang: beton + lumut sudut)
    const gy = v.terrainY(cx, cz);
    b.push('plaster_cracked', new THREE.BoxGeometry(W, 0.12, D), cx, gy - 0.04, cz, 0, ry, 0);
    for (const [lx, lz] of [[-W / 2 + 1.6, D / 2 - 1.2], [W / 2 - 2.2, -D / 2 + 1.3], [-4, -D / 2 + 1.0]]) {
      const [mx, mz] = L(lx, lz);
      b.push('#' + '4a6b2a', new THREE.BoxGeometry(3.4, 0.03, 2.2), mx, gy + 0.03, mz, 0, ry + lx * 0.1, 0);
    }
    // garis lapangan pudar
    for (const [lw, ld, lx, lz] of [[W - 1.4, 0.11, 0, D / 2 - 0.7], [W - 1.4, 0.11, 0, -D / 2 + 0.7],
      [0.11, D - 1.4, W / 2 - 0.7, 0], [0.11, D - 1.4, -W / 2 + 0.7, 0], [0.11, D - 1.4, 0, 0]]) {
      const [px, pz] = L(lx, lz);
      b.push('#' + 'e8e2c8', new THREE.BoxGeometry(lw, 0.02, ld), px, gy + 0.035, pz, 0, ry, 0);
    }
    // tiang net berpemberat ban + ember cor
    for (const sx of [-2.4, 2.4]) {
      const [px, pz] = L(sx, 0);
      b.push('bike_steel', new THREE.CylinderGeometry(0.07, 0.08, 2.6, 8), px, gy + 1.3, pz);
      b.push('#' + '1c1c1e', new THREE.TorusGeometry(0.34, 0.1, 8, 14), px, gy + 0.16, pz, Math.PI / 2, 0, 0);
      b.push('plaster_cracked', new THREE.CylinderGeometry(0.24, 0.28, 0.34, 10), px + 0.55, gy + 0.17, pz);
    }
    // net alpha-cutout yang bergoyang
    const netTex = netTexture();
    netTex.repeat.set(3, 1);
    const netMat = new THREE.MeshStandardMaterial({
      map: netTex, alphaTest: 0.45, transparent: false, side: THREE.DoubleSide, roughness: 0.9
    });
    const netGeo = new THREE.PlaneGeometry(4.8, 0.95, 16, 4);
    const net = new THREE.Mesh(netGeo, netMat);
    const [nx2, nz2] = L(0, 0);
    net.position.set(nx2, gy + 1.75, nz2);
    net.rotation.y = ry;
    this.group.add(net);
    v.registerCloth(net, 0.1, 2.0);
    // bola tergeletak
    const ballMat = new THREE.MeshStandardMaterial({ color: 0xe8c33a, roughness: 0.55 });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), ballMat);
    const [bx, bz] = L(3.6, 2.2);
    ball.position.set(bx, gy + 0.16, bz);
    ball.castShadow = true;
    this.group.add(ball);
    // bangku kayu panjang penonton + spanduk turnamen pudar
    for (const off of [0, 1]) {
      const [px, pz] = L(-3.5 + off * 3.2, D / 2 - 0.2);
      b.push('wood_teak', new THREE.BoxGeometry(2.6, 0.1, 0.4), px, gy + 0.55, pz, 0, ry, 0);
      for (const lx of [-1.1, 1.1]) {
        const [lx2, lz2] = L(-3.5 + off * 3.2 + lx, D / 2 - 0.2);
        b.push('wood_teak', new THREE.BoxGeometry(0.1, 0.55, 0.36), lx2, gy + 0.28, lz2, 0, ry, 0);
      }
    }
    const bannerTex = textBoard(['TURNAMEN VOLI ANTAK DESA', '17 AGUSTUS 2025'], { w: 1024, h: 200, bg: '#c8bda4', fg: '#8f2a20', font: 74 });
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.1), new THREE.MeshStandardMaterial({
      map: bannerTex, roughness: 0.95, side: THREE.DoubleSide, transparent: true, opacity: 0.86
    }));
    const [nx3, nz3] = L(0, D / 2 + 0.1);
    banner.position.set(nx3, gy + 1.5, nz3);
    banner.rotation.y = ry;
    this.group.add(banner);
    v.registerCloth(banner, 0.07, 1.6);
    for (const lx of [-2.7, 2.7]) {
      const [px, pz] = L(lx, D / 2 + 0.1);
      b.push('bamboo', new THREE.CylinderGeometry(0.05, 0.05, 2.1, 6), px, gy + 1.05, pz);
    }
    // tiang lampu sorot kecil
    const [fx2, fz2] = L(W / 2 - 0.6, D / 2 - 0.6);
    b.push('bike_steel', new THREE.CylinderGeometry(0.06, 0.07, 4.4, 8), fx2, gy + 2.2, fz2);
    b.push('bike_steel', new THREE.BoxGeometry(0.5, 0.28, 0.3), fx2 - 0.3, gy + 4.35, fz2, 0, ry, 0.35);
    const floodMat = new THREE.MeshStandardMaterial({ color: 0xdfe8f0, emissive: 0xcfe4ff, emissiveIntensity: 0.1, roughness: 0.3 });
    const flood = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.26), floodMat);
    flood.position.set(fx2 - 0.55, gy + 4.25, fz2);
    this.group.add(flood);
    v.registerEmissive(floodMat, 3.4, -1);
    const spot = new THREE.PointLight(0xcfe4ff, 4, 18, 2);
    spot.position.set(fx2 - 0.6, gy + 4.1, fz2);
    this.group.add(spot);
    v.updaters.push(() => { spot.intensity = 0.4 + (v.night || 0) * 12; });

    v.addContactShadow(cx, gy, cz, W + 1, D + 1, ry, 0.9);
    v.lapanganCenter = { x: cx, y: gy, z: cz, ry };
  }

  /* ----------------------------- GEROBAK BAKSO ----------------------------- */
  _gerobak() {
    const v = this.v, b = this.b;
    const S = v.samples;
    // dekat tikungan warung supaya ramai
    const zone = v.zones.find((z) => z.id === 'warung') || v.zones[1];
    const i = (Math.floor(zone.from * S.length) + 12) % S.length;
    const s = S[i];
    const lat = s.halfWidth + 1.9;
    const x = s.x + s.nx * lat, z = s.z + s.nz * lat;
    const y = v.terrainY(x, z);
    const ry = Math.atan2(s.tx, s.tz) + 0.2;
    const cos = Math.cos(ry), sin = Math.sin(ry);
    const L = (lx, lz) => [x + cos * lx + sin * lz, z - sin * lx + cos * lz];

    // badan gerobak kayu cat biru kusam
    const cartBlue = '#' + '2f6f8a';
    b.push(cartBlue, new THREE.BoxGeometry(1.5, 0.7, 0.85), x, y + 0.85, z, 0, ry, 0);
    b.push('wood_teak', new THREE.BoxGeometry(1.56, 0.06, 0.9), x, y + 1.22, z, 0, ry, 0);
    // roda besar (2) + sokbreker kecil
    for (const lx of [-0.62, 0.62]) {
      const [px, pz] = L(lx, -0.46);
      b.push('#' + '17181a', new THREE.TorusGeometry(0.42, 0.075, 8, 20), px, y + 0.42, pz, 0, ry, 0);
      b.push('chrome_rim', new THREE.CylinderGeometry(0.06, 0.06, 0.1, 8), px, y + 0.42, pz, Math.PI / 2, ry, 0);
      for (let sp = 0; sp < 6; sp++) {
        b.push('chrome_rim', new THREE.BoxGeometry(0.78, 0.02, 0.02), px, y + 0.42, pz, 0, ry + sp * 0.52, 0);
      }
    }
    // kaki penyangga
    for (const lx of [-0.45, 0.45]) {
      const [px, pz] = L(lx, 0.42);
      b.push('bike_steel', new THREE.BoxGeometry(0.06, 0.75, 0.06), px, y + 0.38, pz, 0, ry, 0);
    }
    // etalase kaca berembun + botol kecap/sambal
    const [gx, gz] = L(0, 0.02);
    const glassBox = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.6), v._mat('glass_dirty'));
    glassBox.position.set(gx, y + 1.55, gz);
    glassBox.rotation.y = ry;
    this.group.add(glassBox);
    const bottleCols = ['#' + '3a2118', '#' + 'b3261e', '#' + 'd9a13a'];
    for (let k = 0; k < 5; k++) {
      const [px, pz] = L(-0.42 + k * 0.2, 0.34);
      b.push(bottleCols[k % 3], new THREE.CylinderGeometry(0.045, 0.05, 0.24, 8), px, y + 1.42, pz);
    }
    // dandang aluminium mengilap
    const [dx, dz] = L(0, 0);
    b.push('chrome_rim', new THREE.CylinderGeometry(0.3, 0.3, 0.42, 14), dx, y + 1.42, dz - 0.1);
    b.push('chrome_rim', new THREE.CylinderGeometry(0.33, 0.3, 0.1, 14), dx, y + 1.66, dz - 0.1);
    // spanduk gerobak
    const spTex = textBoard(['BAKSO & MIE AYAM', 'MANTAP JIWA'], { w: 640, h: 160, bg: '#f3c531', fg: '#8b2318', font: 60 });
    const sp = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.44), new THREE.MeshStandardMaterial({ map: spTex, roughness: 0.9, side: THREE.DoubleSide }));
    const [spx, spz] = L(0, 0.52);
    sp.position.set(spx, y + 1.72, spz);
    sp.rotation.y = ry;
    this.group.add(sp);
    v.registerCloth(sp, 0.05, 2.2);
    // kursi kayu panjang + lampu bohlam kuning gantung
    for (const lx of [1.5, 2.9]) {
      const [px, pz] = L(lx, 0.5);
      b.push('wood_teak', new THREE.BoxGeometry(0.9, 0.07, 0.28), px, y + 0.46, pz, 0, ry, 0);
      for (const s2 of [-0.36, 0.36]) {
        const [lx3, lz3] = L(lx + s2, 0.5);
        b.push('wood_teak', new THREE.BoxGeometry(0.07, 0.46, 0.26), lx3, y + 0.23, lz3, 0, ry, 0);
      }
    }
    b.push('bamboo', new THREE.CylinderGeometry(0.03, 0.03, 1.9, 6), ...(() => { const [px, pz] = L(0.72, 0.3); return [px, y + 1.85, pz]; })());
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0x2a2418, emissive: 0xffb84a, emissiveIntensity: 0.15, roughness: 0.4, side: THREE.DoubleSide });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), bulbMat);
    const [bulbx, bulbz] = L(0.72, 0.3);
    bulb.position.set(bulbx, y + 2.78, bulbz);
    this.group.add(bulb);
    v.registerEmissive(bulbMat, 2.6, 2.1);
    const light = new THREE.PointLight(0xffb765, 4, 8, 2);
    light.position.set(bulbx, y + 2.7, bulbz);
    this.group.add(light);
    v.updaters.push(() => { light.intensity = 0.3 + (v.night || 0) * 5; });

    v.addCollider(x, z, 0.9, 0.6, ry, 1.8, 'gerobak');
    v.addContactShadow(x, y, z, 2.4, 2.2, ry, 1);
    this.gerobakPos = { x, y, z };
    this._steam(x, y + 1.85, z);
  }

  /* ------------------------------- UAP GEROBAK ------------------------------- */
  _steam(x, y, z) {
    const v = this.v;
    const N = 26;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,0.75)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.5 });
    const sprites = [];
    for (let i = 0; i < N; i++) {
      const s = new THREE.Sprite(mat.clone());
      s.position.set(x, y, z);
      s.scale.setScalar(0.2);
      this.group.add(s);
      sprites.push({ s, ph: i / N, drift: (Math.random() - 0.5) * 0.5 });
    }
    v.updaters.push((dt, t) => {
      for (const it of sprites) {
        it.ph = (it.ph + dt * 0.14) % 1;
        const p = it.ph;
        it.s.position.set(x + Math.sin(p * 5 + it.drift * 4) * 0.22, y + p * 1.5, z + Math.cos(p * 3) * 0.15);
        it.s.scale.setScalar(0.16 + p * 0.5);
        it.s.material.opacity = (1 - p) * 0.42 * Math.min(1, (v.night || 0) * 0.6 + 0.55);
      }
    });
  }

  /* --------------------------------- MOTOR --------------------------------- */
  _motors() {
    const v = this.v, b = this.b;
    const S = v.samples;
    const spots = [
      { t: 0.47, lat: 4.2, matic: true, color: '#1b1c20' },
      { t: 0.475, lat: 3.4, matic: false, color: '#b32020' },
      { t: 0.60, lat: 4.0, matic: false, color: '#2a6ba8' },
      { t: 0.33, lat: 3.6, matic: true, color: '#d9d9d9' }
    ];
    for (let k = 0; k < spots.length; k++) {
      const sp = spots[k];
      const i = Math.floor(sp.t * S.length) % S.length;
      const s = S[i];
      const side = k % 2 === 0 ? 1 : -1;
      const lat = (s.halfWidth + sp.lat - 3.2) * side;
      const x = s.x + s.nx * lat, z = s.z + s.nz * lat;
      const y = v.terrainY(x, z);
      const ry = Math.atan2(s.tx, s.tz) + (k % 2 ? Math.PI : 0) + 0.25;
      this._scooter(x, y, z, ry, sp.color, sp.matic);
      v.addCollider(x, z, 0.85, 0.35, ry, 1.1, 'motor');
      v.addContactShadow(x, y, z, 1.9, 1.2, ry, 0.9);
      // bercak oli iridescent di bawah sebagian motor
      if (k % 2 === 0) this._oilSlick(x + 0.35, y, z + 0.2);
    }
  }

  _scooter(x, y, z, ry, colorHex, matic) {
    const b = this.b;
    const cos = Math.cos(ry), sin = Math.sin(ry);
    const L = (lx, lz) => [x + cos * lx + sin * lz, z - sin * lx + cos * lz];
    const paint = '#' + colorHex.replace('#', '');
    const R = 0.28;

    // roda depan & belakang
    for (const lx of [-0.62, 0.62]) {
      const [px, pz] = L(lx, 0);
      b.push('#' + '14151a', new THREE.TorusGeometry(R, 0.07, 8, 16), px, y + R, pz, 0, ry, Math.PI / 2);
      b.push('chrome_rim', new THREE.CylinderGeometry(R * 0.55, R * 0.55, 0.08, 12), px, y + R, pz, 0, ry, Math.PI / 2);
      // debu tipis di ban
      b.push('#' + '6b6252', new THREE.TorusGeometry(R * 0.98, 0.075, 6, 14), px, y + R, pz, 0, ry, Math.PI / 2);
    }
    // bodi & dek
    const [bx, bz] = L(0, 0);
    b.push(paint, new THREE.BoxGeometry(matic ? 1.05 : 0.95, 0.3, 0.34), bx, y + 0.62, bz, 0, ry, 0);
    const [fx, fz] = L(0.5, 0);
    b.push(paint, new THREE.BoxGeometry(0.3, 0.5, 0.32), fx, y + 0.72, fz, 0.25, ry, 0);
    // jok kulit retak
    const [sx2, sz2] = L(-0.22, 0);
    b.push('#' + '2a1f18', new THREE.BoxGeometry(0.78, 0.14, 0.3), sx2, y + 0.85, sz2, 0, ry, 0);
    // segitiga belakang + knalpot krom
    const [rx, rz] = L(-0.72, 0);
    b.push(paint, new THREE.BoxGeometry(0.3, 0.22, 0.28), rx, y + 0.62, rz, 0, ry, 0);
    const [ex, ez] = L(-0.42, 0.17);
    b.push('chrome_rim', new THREE.CylinderGeometry(0.055, 0.06, 0.62, 10), ex, y + 0.36, ez, 0, ry, Math.PI / 2 - 0.12);
    // setang + spion
    for (const sz of [-0.28, 0.28]) {
      const [px, pz] = L(0.42, sz);
      b.push('chrome_rim', new THREE.CylinderGeometry(0.02, 0.02, 0.3, 6), px, y + 1.06 + Math.abs(sz) * 0.1, pz, 0, ry, 0);
      b.push('#' + '2a2a2e', new THREE.BoxGeometry(0.1, 0.07, 0.04), px, y + 1.24 + Math.abs(sz) * 0.1, pz, 0, ry, 0);
    }
    const [hbx, hbz] = L(0.42, 0);
    b.push('#' + '26262a', new THREE.CylinderGeometry(0.03, 0.03, 0.62, 8), hbx, y + 1.05, hbz, 0, ry, Math.PI / 2);
    // standar samping
    const [stx, stz] = L(0.05, -0.28);
    b.push('bike_steel', new THREE.CylinderGeometry(0.018, 0.018, 0.4, 6), stx, y + 0.16, stz, 0, ry, 0.4);
    // helm tergantung di spion kanan
    const [hmx, hmz] = L(0.4, 0.32);
    b.push('#' + 'c9302c', new THREE.SphereGeometry(0.14, 12, 10), hmx, y + 1.05, hmz, 0, 0, 0);
    b.push('#' + '1c1c20', new THREE.BoxGeometry(0.2, 0.06, 0.14), hmx, y + 1.0, hmz, 0, ry, 0);

    // pelat nomor
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.17),
      new THREE.MeshStandardMaterial({ map: plateTexture(), roughness: 0.6, metalness: 0.2, side: THREE.DoubleSide }));
    const [plx, plz] = L(-0.82, 0);
    plate.position.set(plx, y + 0.58, plz);
    plate.rotation.y = ry - Math.PI / 2;
    this.group.add(plate);
    // reflektor belakang (memantul saat malam)
    const refMat = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2a1a, emissiveIntensity: 0.1, roughness: 0.3 });
    const refl = new THREE.Mesh(new THREE.CircleGeometry(0.05, 10), refMat);
    const [rfx, rfz] = L(-0.86, 0);
    refl.position.set(rfx, y + 0.72, rfz);
    refl.rotation.y = ry - Math.PI / 2;
    this.group.add(refl);
    this.v.registerEmissive(refMat, 1.6, -1);
  }

  _oilSlick(x, y, z) {
    const v = this.v;
    const src = v._mat('oil_slick');
    const mat = new THREE.MeshStandardMaterial({
      map: src.map, roughnessMap: src.roughnessMap, roughness: 0.15, metalness: 0.85,
      transparent: true, opacity: 0.7, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, depthWrite: false
    });
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.5, 18), mat);
    m.rotation.x = -Math.PI / 2;
    m.scale.set(1.4, 0.75, 1);
    m.position.set(x, y + 0.045, z);
    m.renderOrder = 3;
    this.group.add(m);
  }

  /* ------------------- RAMBU, CERMIN CEMBUNG, TONG SAMPAH ------------------- */
  _signage() {
    const v = this.v, b = this.b;
    const S = v.samples;

    // rambu "Pelan-Pelan Banyak Anak" + reflektor mata kucing
    for (const t of [0.06, 0.52]) {
      const s = S[Math.floor(t * S.length)];
      const side = t < 0.5 ? 1 : -1;
      const x = s.x + s.nx * side * (s.halfWidth + 0.75);
      const z = s.z + s.nz * side * (s.halfWidth + 0.75);
      const y = v.terrainY(x, z);
      const ry = Math.atan2(s.tx, s.tz) + Math.PI / 2 * side;
      const tex = textBoard(['PELAN-PELAN', 'BANYAK ANAK'], { w: 512, h: 256, bg: '#f2c020', fg: '#1b1b1b', font: 66 });
      const board = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.6), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, side: THREE.DoubleSide }));
      board.position.set(x, y + 1.8, z);
      board.rotation.y = ry;
      this.group.add(board);
      b.push('bike_steel', new THREE.CylinderGeometry(0.035, 0.035, 2.0, 6), x, y + 1.0, z);
      for (const ex of [-0.32, 0.32]) {
        const ex2 = x + Math.cos(ry) * ex, ez2 = z - Math.sin(ry) * ex;
        b.push('#' + 'e0e0e0', new THREE.SphereGeometry(0.035, 8, 6), ex2, y + 1.45, ez2);
      }
      v.addCollider(x, z, 0.1, 0.1, 0, 2.0, 'rambu');
      v.addContactShadow(x, y, z, 0.9, 0.9, 0, 0.6);
    }

    // papan petunjuk arah hijau
    const s2 = S[Math.floor(0.26 * S.length)];
    {
      const x = s2.x + s2.nx * (s2.halfWidth + 1.1);
      const z = s2.z + s2.nz * (s2.halfWidth + 1.1);
      const y = v.terrainY(x, z);
      const ry = Math.atan2(s2.nx, s2.nz);
      const tex = textBoard(['BALAI DESA 300 m', 'MAKAM  ↑  1 km'], { w: 640, h: 220, bg: '#1f6b3a', fg: '#f4f6f0', font: 60 });
      const board = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.52), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, side: THREE.DoubleSide }));
      board.position.set(x, y + 2.2, z);
      board.rotation.y = ry;
      this.group.add(board);
      b.push('bike_steel', new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6), x, y + 1.2, z);
    }

    // CERMIN CEMBUNG di tikungan Warung Madura
    this._convexMirror();

    // tong sampah drum & plastik
    for (const t of [0.17, 0.44, 0.71]) {
      const s = S[Math.floor(t * S.length)];
      const side = t > 0.4 ? -1 : 1;
      const x = s.x + s.nx * side * (s.halfWidth + 0.85);
      const z = s.z + s.nz * side * (s.halfWidth + 0.85);
      const y = v.terrainY(x, z);
      if (t === 0.44) {
        // drum besi penyok
        b.push('bike_steel', new THREE.CylinderGeometry(0.3, 0.3, 0.85, 14), x, y + 0.43, z);
        b.push('#' + '3d4a52', new THREE.CylinderGeometry(0.32, 0.32, 0.06, 14), x + 0.05, y + 0.87, z, 0.18, 0, 0.1);
      } else {
        const col = t === 0.17 ? '2f7f4a' : 'c97a2a';
        b.push('#' + col, new THREE.CylinderGeometry(0.26, 0.22, 0.78, 12), x, y + 0.39, z);
        b.push('#' + '8a8a8a', new THREE.CylinderGeometry(0.29, 0.29, 0.05, 12), x, y + 0.8, z, 0.12, 0, 0.16);
      }
      v.addCollider(x, z, 0.32, 0.32, 0, 0.9, 'sampah');
      v.addContactShadow(x, y, z, 0.9, 0.9, 0, 0.8);
    }
  }

  _convexMirror() {
    const v = this.v, b = this.b;
    const S = v.samples;
    const zone = v.zones.find((z) => z.id === 'warung') || { from: 0.42, to: 0.55 };
    const i = Math.floor((zone.from + zone.to) / 2 * S.length) % S.length;
    const s = S[i];
    // dipasang di seberang warung, menghadap tikungan
    const x = s.x + s.nx * (s.halfWidth + 1.0);
    const z = s.z + s.nz * (s.halfWidth + 1.0);
    const y = v.terrainY(x, z);
    const faceYaw = Math.atan2(-s.tx, -s.tz);       // hadap balik arah lintasan

    b.push('bike_steel', new THREE.CylinderGeometry(0.05, 0.06, 2.9, 8), x, y + 1.45, z);
    const cx = x + Math.cos(faceYaw) * 0.25, cz = z - Math.sin(faceYaw) * 0.25;

    const capGeo = new THREE.SphereGeometry(0.62, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.42);
    // CubeRenderTarget + CubeCamera (three/webgpu tidak punya WebGLCubeRenderTarget)
    let cubeRT = null;
    try {
      cubeRT = new THREE.CubeRenderTarget(256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    } catch (e) { cubeRT = null; }
    const mirrorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, metalness: 1, roughness: 0.04,
      envMap: cubeRT ? cubeRT.texture : null, envMapIntensity: 1.6, side: THREE.DoubleSide
    });
    const mirror = new THREE.Mesh(capGeo, mirrorMat);
    mirror.position.set(cx, y + 2.55, cz);
    mirror.rotation.x = Math.PI;                       // cembung menghadap jalan
    mirror.rotation.z = 0;
    mirror.rotation.y = faceYaw;
    mirror.name = 'convex-mirror';
    this.group.add(mirror);
    // bingkai oranye khas cermin tikungan
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.63, 0.05, 8, 26),
      new THREE.MeshStandardMaterial({ color: 0xd9761f, roughness: 0.7 }));
    rim.position.copy(mirror.position);
    rim.rotation.y = faceYaw;
    rim.rotation.x = 0;
    this.group.add(rim);

    this.mirror = mirror;
    let cubeCam = null;
    if (cubeRT) {
      try {
        cubeCam = new THREE.CubeCamera(0.3, 140, cubeRT);
        cubeCam.position.set(cx + Math.cos(faceYaw) * 0.4, y + 2.55, cz + Math.sin(faceYaw) * 0.4);
        this.group.add(cubeCam);
      } catch (e) { cubeCam = null; }
    }

    let done = 0;
    v.updaters.push((dt, t, camera) => {
      if (!cubeCam || done > 2) return;                // 3x render lalu statis
      const r = v.sky && v.sky.rm && v.sky.rm.renderer;
      const sc = (v.sky && v.sky.scene) || (v.group && v.group.parent);
      if (!r || !sc) return;
      try { cubeCam.update(r, sc); } catch (e) { done = 99; return; }
      done++;
    });
    v.addCollider(x, z, 0.12, 0.12, 0, 3.0, 'tiang');
    v.addContactShadow(x, y, z, 1.0, 1.0, 0, 0.7);
  }

  _trash() { /* tong sampah sudah dibuat di _signage */ }
}
