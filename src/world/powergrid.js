/* ============================================================================
   Dengkul Mentok GP — FASE 6 · PowerGridBuilder
   Tiang listrik (beton / besi / bambu berlumut) + isolator keramik + kabel
   catenary semrawut + lilitan fiber optik, lampu jalan bohlam kuning & LED
   putih dengan volumetric light cone, gardu mini, lampu hias di atas gang,
   dan serangga malam yang mengerumuni cahaya.
   ============================================================================ */
import * as THREE from 'three/webgpu';
import { Batcher, catenary } from './batch.js';

function stickerTexture(lines, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 34px system-ui';
  ctx.fillText(lines[0], 128, 46);
  ctx.font = 'bold 28px system-ui';
  ctx.fillText(lines[1] || '', 128, 92);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const STICKERS = [
  ['SEDOT WC', '0812-3456-789'],
  ['JASA', 'PASANG KABEL'],
  ['OBRAL', 'MURAH!!'],
  ['KURSUS', 'MENJAHIT']
];

export class PowerGridBuilder {
  constructor({ village }) {
    this.v = village;
    this.group = new THREE.Group();
    this.group.name = 'power-grid';
    this.b = new Batcher((k) => village.matOf(k));
    this.poles = [];
    this.lampAnchors = [];
    this.cones = [];
  }

  build() {
    const v = this.v;
    const S = v.samples;
    const N = S.length;

    /* ------------------------------ daftar tiang ------------------------------ */
    const step = 44;                       // ≈ 33 m antar tiang
    for (let i = 16; i < N; i += step) {
      const s = S[i % N];
      const side = (Math.floor(i / step) % 2 === 0) ? 1 : -1;
      const lat = s.halfWidth + 0.75;
      const x = s.x + s.nx * side * lat;
      const z = s.z + s.nz * side * lat;
      const y = v.terrainY(x, z);
      const kind = ['beton', 'besi', 'bambu'][this.poles.length % 3];
      const h = kind === 'bambu' ? 6.2 : 6.8;
      this._pole(kind, x, y, z, h, side, s);
      this.poles.push({ x, y, z, h, side, s, ...(this.poles.length % 2 === 0 ? { lamp: true } : {}) });
      v.addCollider(x, z, 0.22, 0.22, 0, h, 'tiang');
      v.addContactShadow(x, y, z, 1.1, 1.1, 0, 0.8);
    }

    /* ------------------------------- kabel udara ------------------------------- */
    const cableMat = '#14171a';
    const fiberMat = '#0b0d0f';
    for (let k = 0; k < this.poles.length; k++) {
      const a = this.poles[k];
      const b2 = this.poles[(k + 1) % this.poles.length];
      if (Math.hypot(a.x - b2.x, a.z - b2.z) > 90) continue;   // lompatan jauh (loop)
      const top = new THREE.Vector3(a.x, a.y + a.h, a.z);
      const top2 = new THREE.Vector3(b2.x, b2.y + b2.h, b2.z);
      // 4 kabel listrik fasa + netral
      for (let w = 0; w < 4; w++) {
        const off = (w - 1.5) * 0.34;
        const nx = a.s.nx, nz = a.s.nz;
        const pa = top.clone().add(new THREE.Vector3(nx * off * a.side, -0.15, nz * off * a.side));
        const pb = top2.clone().add(new THREE.Vector3(b2.s.nx * off * b2.side, -0.15, b2.s.nz * off * b2.side));
        const sag = 0.75 + (w % 2) * 0.35 + ((k * 7) % 5) * 0.06;
        const curve = catenary(pa, pb, sag, 10);
        this.b.pushGeo(cableMat, new THREE.TubeGeometry(curve, 10, 0.017, 4, false));
      }
      // lilitan fiber optik hitam (menggantung lebih kendur, agak melintir)
      const fp1 = top.clone().add(new THREE.Vector3(0, -0.62, 0));
      const fp2 = top2.clone().add(new THREE.Vector3(0, -0.62, 0));
      this.b.pushGeo(fiberMat, new THREE.TubeGeometry(catenary(fp1, fp2, 1.55, 12), 12, 0.035, 4, false));
      this.b.pushGeo(fiberMat, new THREE.TubeGeometry(catenary(fp1.clone().add(new THREE.Vector3(0.12, -0.12, 0)), fp2.clone().add(new THREE.Vector3(-0.1, -0.1, 0)), 1.75, 12), 12, 0.02, 3, false));
    }

    /* -------------------------------- gardu mini -------------------------------- */
    this._gardu();
    /* ------------------------------- lampu hias gang ------------------------------ */
    this._stringLights();
    /* ------------------------------ serangga malam ------------------------------ */
    this._insects();

    this.b.flush(this.group, { name: 'grid' });
    v.propsGroup.add(this.group);

    // update: nyala/mati cone + kedipan lampu tua
    v.updaters.push((dt, t, camera) => {
      const night = v.night || 0;
      for (const c of this.cones) {
        c.mesh.material.opacity = c.baseOpacity * night;
        c.mesh.visible = night > 0.02;
      }
    });
    return this;
  }

  /* --------------------------------- TIANG --------------------------------- */
  _pole(kind, x, y, z, h, side, s) {
    const b = this.b;
    if (kind === 'beton') {
      b.push('plaster_cracked', new THREE.CylinderGeometry(0.13, 0.2, h, 10), x, y + h / 2, z);
      b.push('plaster_cracked', new THREE.CylinderGeometry(0.24, 0.28, 0.5, 10), x, y + 0.25, z);
    } else if (kind === 'besi') {
      b.push('bike_steel', new THREE.CylinderGeometry(0.09, 0.11, h, 8), x, y + h / 2, z);
      b.push('bike_steel', new THREE.CylinderGeometry(0.3, 0.34, 0.14, 8), x, y + 0.07, z);
    } else {
      // bambu: 2 batang diikat, berlumut
      b.push('bamboo', new THREE.CylinderGeometry(0.075, 0.095, h, 7), x, y + h / 2, z);
      b.push('bamboo', new THREE.CylinderGeometry(0.06, 0.075, h * 0.94, 7), x + 0.16, y + h * 0.47, z + 0.03);
      b.push('#' + '4a6b2a', new THREE.CylinderGeometry(0.02, 0.03, 0.6, 6), x + 0.02, y + h - 0.9, z); // lumut
    }

    // palang (cross-arm) + isolator keramik mengilap
    const cy = y + h - 0.55;
    b.push('bike_steel', new THREE.BoxGeometry(1.5, 0.09, 0.09), x, cy, z, 0, Math.atan2(s.nx, s.nz), 0);
    for (const off of [-0.55, -0.18, 0.18, 0.55]) {
      const ix = x + s.nx * off * side, iz = z + s.nz * off * side;
      b.push('#' + 'e8e6df', new THREE.CylinderGeometry(0.055, 0.075, 0.14, 8), ix, cy + 0.12, iz);
      b.push('#' + 'cfd0cc', new THREE.CylinderGeometry(0.07, 0.07, 0.05, 8), ix, cy + 0.2, iz);
    }
    // stiker tempel bertumpuk
    if (this.poles.length % 2 === 0) {
      const st = STICKERS[this.poles.length % STICKERS.length];
      const tex = stickerTexture(st, '#f6f2e2', '#b3201c');
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.21),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
      const ang = Math.atan2(s.nx, s.nz);
      decal.position.set(x + s.nx * 0.19 * side, y + 1.5, z + s.nz * 0.19 * side);
      decal.rotation.y = ang + Math.PI;
      this.group.add(decal);
    }

    // lampu jalan (tiap tiang kedua)
    if (this.poles.length % 2 === 0) {
      this._lampArm(x, y + h - 0.3, z, side, s, (this.poles.length / 2) % 3 === 0);
    }
  }

  _lampArm(x, y, z, side, s, led) {
    const v = this.v;
    const dx = -s.nx * side, dz = -s.nz * side;       // arah ke jalan
    const armLen = 1.35;
    const hx = x + dx * armLen, hz = z + dz * armLen;
    this.b.push('bike_steel', new THREE.CylinderGeometry(0.045, 0.045, armLen, 6),
      x + dx * armLen / 2, y - 0.1, z + dz * armLen / 2, 0, 0, Math.PI / 2);
    // kepala lampu
    const headCol = led ? '#' + '9aa4aa' : '#' + '4a4238';
    this.b.push(headCol, new THREE.CylinderGeometry(0.16, 0.22, 0.26, 10), hx, y - 0.18, hz, 0, 0, 0.4);

    // bohlam / LED menyala
    const bulbKey = led ? 'led' : 'warm';
    if (!this._bulbMats) this._bulbMats = {};
    if (!this._bulbMats[bulbKey]) {
      const mat = new THREE.MeshStandardMaterial({
        color: led ? 0xdff0ff : 0xffd9a0,
        emissive: led ? 0xd6ecff : 0xffb351,
        emissiveIntensity: 0.1, roughness: 0.35
      });
      this._bulbMats[bulbKey] = mat;
      // 1 lampu tua berkedip halus
      v.registerEmissive(mat, led ? 3.2 : 2.6, led ? 2.7 : -1);
    }
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), this._bulbMats[bulbKey]);
    bulb.position.set(hx, y - 0.34, hz);
    this.group.add(bulb);

    // volumetric light cone (tipis, additive)
    const coneMat = new THREE.MeshBasicMaterial({
      color: led ? 0xbfe2ff : 0xffc270, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.25, 4.2, 14, 1, true), coneMat);
    cone.position.set(hx, y - 0.34 - 2.1, hz);
    cone.renderOrder = 4;
    this.group.add(cone);
    this.cones.push({ mesh: cone, baseOpacity: led ? 0.085 : 0.07 });

    // piringan cahaya lembut di aspal
    this.v.lampSpots = this.v.lampSpots || [];
    this.v.lampSpots.push({ x: hx, y: y - 4.3, z: hz, r: 3.4, color: led ? 0xbfe2ff : 0xffc270 });
    this.lampAnchors.push(new THREE.Vector3(hx, y - 0.4, hz));

    // PointLight untuk 4 lampu pertama (hemat)
    if (this.lampAnchors.length <= 4) {
      const pl = new THREE.PointLight(led ? 0xcfe4ff : 0xffb765, 8, 15, 2);
      pl.position.set(hx, y - 0.5, hz);
      pl.castShadow = false;
      this.group.add(pl);
      const base = 8;
      this.v.updaters.push(() => { pl.intensity = 1 + (this.v.night || 0) * base; });
    }
  }

  /* ------------------------------- GARDU MINI ------------------------------- */
  _gardu() {
    const v = this.v;
    const S = v.samples;
    const i = Math.floor(0.62 * S.length);
    const s = S[i];
    const side = 1;
    const x = s.x + s.nx * side * (s.halfWidth + 1.6);
    const z = s.z + s.nz * side * (s.halfWidth + 1.6);
    const y = v.terrainY(x, z);
    const b = this.b;
    b.push('plaster_cracked', new THREE.BoxGeometry(1.5, 1.0, 0.9), x, y + 0.5, z, 0, Math.atan2(s.nx, s.nz), 0);
    b.push('#' + '7a8a94', new THREE.BoxGeometry(1.3, 1.1, 0.75), x, y + 1.55, z, 0, Math.atan2(s.nx, s.nz), 0);
    b.push('roof_metal_rust', new THREE.BoxGeometry(1.6, 0.08, 1.0), x, y + 2.15, z, 0, Math.atan2(s.nx, s.nz), 0);
    // pintu panel + peringatan
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.85),
      new THREE.MeshStandardMaterial({ map: stickerTexture(['AWAS', 'TEGANGAN TINGGI'], '#f2c020', '#1a1a1a'), roughness: 0.8 }));
    door.position.set(x - s.nx * 0.38 * side, y + 1.55, z - s.nz * 0.38 * side);
    door.rotation.y = Math.atan2(s.nx, s.nz) + Math.PI / 2 * side;
    this.group.add(door);
    v.addCollider(x, z, 0.9, 0.6, Math.atan2(s.nx, s.nz), 2.2, 'gardu');
    v.addContactShadow(x, y, z, 2.4, 1.8, Math.atan2(s.nx, s.nz), 1);
  }

  /* --------------------------- LAMPU HIAS DI GANG --------------------------- */
  _stringLights() {
    const v = this.v;
    const zones = ['gang', 'permukiman'];
    const colors = [0xff5a3c, 0xffd166, 0x55d6ff, 0x8cff7a, 0xff8ad8];
    if (!this._stringMats) {
      this._stringMats = colors.map((c) => {
        const m = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, emissive: c, emissiveIntensity: 0.1, roughness: 0.4 });
        v.registerEmissive(m, 3.0, Math.random() * 6);
        return m;
      });
    }
    const bulbGeo = new THREE.SphereGeometry(0.06, 8, 6);
    for (const id of zones) {
      const z = v.zones.find((zz) => zz.id === id);
      if (!z) continue;
      const i0 = Math.floor(z.from * SAMPLES_ish(v)) + 12;
      const i1 = Math.ceil(z.to * SAMPLES_ish(v)) - 12;
      for (let i = i0; i < i1; i += 26) {
        const s = v.samples[i % v.samples.length];
        const a = new THREE.Vector3(s.x + s.nx * (s.halfWidth + 0.6), s.y + 3.4, s.z + s.nz * (s.halfWidth + 0.6));
        const b2 = new THREE.Vector3(s.x - s.nx * (s.halfWidth + 0.6), s.y + 3.4, s.z - s.nz * (s.halfWidth + 0.6));
        const curve = catenary(a, b2, 0.55, 10);
        this.b.pushGeo('#3a3a3a', new THREE.TubeGeometry(curve, 10, 0.012, 3, false));
        for (let k = 1; k < 10; k++) {
          const p = curve.getPoint(k / 10);
          const m = new THREE.Mesh(bulbGeo, this._stringMats[(k + i) % this._stringMats.length]);
          m.position.set(p.x, p.y - 0.08, p.z);
          this.group.add(m);
        }
      }
    }
  }

  /* ---------------------------- SERANGGA MALAM ---------------------------- */
  _insects() {
    const v = this.v;
    const anchors = this.lampAnchors.slice(0, 6);
    if (!anchors.length) return;
    const COUNT = 240;
    const pos = new Float32Array(COUNT * 3);
    const data = [];
    for (let i = 0; i < COUNT; i++) {
      const a = anchors[i % anchors.length];
      data.push({ a, r: 0.3 + Math.random() * 1.1, sp: 0.6 + Math.random() * 1.6, ph: Math.random() * Math.PI * 2, yb: Math.random() * 0.9 });
      pos[i * 3] = a.x; pos[i * 3 + 1] = a.y; pos[i * 3 + 2] = a.z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,240,200,0.95)');
    g.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 32);
    const mat = new THREE.PointsMaterial({
      size: 0.16, map: new THREE.CanvasTexture(c), transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.group.add(points);
    v.updaters.push((dt, t) => {
      const night = v.night || 0;
      mat.opacity = night;
      points.visible = night > 0.05;
      if (!points.visible) return;
      const arr = geo.attributes.position.array;
      for (let i = 0; i < COUNT; i++) {
        const d = data[i];
        const ang = t * d.sp + d.ph;
        arr[i * 3] = d.a.x + Math.cos(ang) * d.r;
        arr[i * 3 + 1] = d.a.y + Math.sin(t * 2.1 + d.ph) * 0.35 - d.yb;
        arr[i * 3 + 2] = d.a.z + Math.sin(ang * 1.3) * d.r;
      }
      geo.attributes.position.needsUpdate = true;
    });
  }
}

/** jarak sampel per segmen zona (v.samples.length) */
function SAMPLES_ish(v) { return v.samples.length; }
