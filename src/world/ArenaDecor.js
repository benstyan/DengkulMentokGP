/* ============================================================================
   Dengkul Mentok GP — FASE 11 · ArenaDecorBuilder
   Properti khas per arena (dibangun di atas VillageWorldBuilder yang sama):
   • sawah : gubuk sawah, orang-orangan sawah, pohon kelapa, pagar bambu.
   • pasar : tenda warna-warni, gerobak, kardus & keranjang rintangan.
   • bukit : tebing batu berlumut, pagar bambu hairpin, penanda puncak.
   Semua properti di-grounding via terrainY, punya contact shadow, dan collider
   seperlunya; ikut dibuang oleh village.dispose().
   ============================================================================ */
import * as THREE from 'three/webgpu';

export class ArenaDecorBuilder {
  constructor({ village, arena }) {
    this.v = village;
    this.arena = arena || { id: 'gang24', decor: 'gang24' };
    this.group = null;
  }

  build() {
    const v = this.v;
    this.group = new THREE.Group();
    this.group.name = 'arena-decor-' + (this.arena.decor || this.arena.id);
    v.propsGroup.add(this.group);
    const id = this.arena.decor || this.arena.id;
    if (id === 'sawah') this._buildSawah();
    else if (id === 'pasar') this._buildPasar();
    else if (id === 'bukit') this._buildBukit();
    else this._buildGang();
    return this;
  }

  /* ------------------------------- helpers ------------------------------- */
  _mat(key) {
    const v = this.v;
    if (typeof key === 'string' && key[0] === '#') {
      if (typeof v.matOf === 'function') return v.matOf(key);
      return new THREE.MeshStandardMaterial({ color: new THREE.Color(key), roughness: 0.8 });
    }
    return v._mat(key);
  }

  _at(t, lateral = 0) {
    const v = this.v;
    const i = Math.floor(((t % 1) + 1) % 1 * v.samples.length) % v.samples.length;
    const s = v.samples[i];
    const x = s.x + s.nx * lateral;
    const z = s.z + s.nz * lateral;
    return { x, z, y: v.terrainY(x, z), yaw: Math.atan2(s.tx, s.tz), s };
  }

  _shadow(x, y, z, w, d, strength = 1) {
    if (typeof this.v.addContactShadow === 'function') this.v.addContactShadow(x, y, z, w, d, 0, strength);
  }

  /* ------------------------------- SAWAH ------------------------------- */
  _buildSawah() {
    this._hut(0.21, 7.5);
    this._hut(0.61, -8.5);
    this._scarecrow(0.16, -7.0);
    this._scarecrow(0.47, 7.4);
    this._scarecrow(0.83, -7.2);
    for (const [t, lat] of [[0.10, 8.5], [0.30, -9.0], [0.52, 9.0], [0.70, -8.0], [0.88, 8.4]]) this._coconut(t, lat);
    this._bambooRail(0.71, 0.78, 3.3);
  }

  _hut(t, lateral) {
    const p = this._at(t, lateral);
    const g = new THREE.Group();
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = p.yaw;
    const wood = this._mat('wood_teak');
    const roof = this._mat('roof_tile');
    for (const [sx, sz] of [[-0.8, -0.7], [0.8, -0.7], [-0.8, 0.7], [0.8, 0.7]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.8, 6), wood);
      post.position.set(sx, 0.9, sz); post.castShadow = true; g.add(post);
    }
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.9, 0.08), wood);
    wall.position.set(0, 0.55, -0.72); wall.castShadow = true; g.add(wall);
    const roofMesh = new THREE.Mesh(new THREE.ConeGeometry(1.8, 0.9, 4), roof);
    roofMesh.position.set(0, 2.25, 0); roofMesh.rotation.y = Math.PI / 4; roofMesh.castShadow = true; g.add(roofMesh);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.05, 1.5), this._mat('bamboo'));
    floor.position.y = 0.4; g.add(floor);
    this.group.add(g);
    this._shadow(p.x, p.y, p.z, 2.4, 2.2, 0.9);
    this.v.addCollider(p.x, p.z, 1.1, 0.95, p.yaw, 2.0, 'gubuk');
  }

  _scarecrow(t, lateral) {
    const p = this._at(t, lateral);
    const g = new THREE.Group();
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = p.yaw + 0.4;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.7, 6), this._mat('bamboo'));
    pole.position.y = 0.85; pole.castShadow = true; g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.05, 0.05), this._mat('bamboo'));
    arm.position.y = 1.2; arm.castShadow = true; g.add(arm);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.16), this._mat('#c9773a'));
    body.position.y = 1.02; body.castShadow = true; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), this._mat('#d8b98a'));
    head.position.y = 1.42; g.add(head);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.2, 10), this._mat('bamboo'));
    hat.position.y = 1.58; g.add(hat);
    this.group.add(g);
    this._shadow(p.x, p.y, p.z, 1.0, 1.0, 0.7);
    this.v.addCollider(p.x, p.z, 0.22, 0.22, p.yaw, 1.6, 'orang-orangan');
  }

  _coconut(t, lateral) {
    const p = this._at(t, lateral);
    const g = new THREE.Group();
    g.position.set(p.x, p.y, p.z);
    const trunkMat = this._mat('wood_teak');
    let y = 0;
    for (let k = 0; k < 6; k++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.14 - k * 0.012, 0.16 - k * 0.012, 0.85, 7), trunkMat);
      seg.position.set(Math.sin(k * 0.35) * 0.12, y + 0.42, Math.cos(k * 0.2) * 0.06);
      seg.rotation.z = Math.sin(k * 0.35) * 0.08;
      seg.castShadow = true; g.add(seg);
      y += 0.8;
    }
    const leafMat = this._mat('#3f6b2a');
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.3, 2.3, 4), leafMat);
      leaf.position.set(Math.cos(a) * 1.0, y + 0.25, Math.sin(a) * 1.0);
      leaf.rotation.z = Math.cos(a) * 1.15;
      leaf.rotation.x = -Math.sin(a) * 1.15;
      leaf.rotation.y = a;
      leaf.castShadow = true; g.add(leaf);
    }
    this.group.add(g);
    this._shadow(p.x, p.y, p.z, 1.6, 1.6, 0.8);
    this.v.addCollider(p.x, p.z, 0.28, 0.28, 0, 6, 'pohon kelapa');
  }

  _bambooRail(t0, t1, lateral) {
    const v = this.v;
    const steps = 6;
    for (let k = 0; k <= steps; k++) {
      const t = t0 + (t1 - t0) * (k / steps);
      const p = this._at(t, lateral);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.05, 6), this._mat('bamboo'));
      post.position.set(p.x, p.y + 0.5, p.z); post.castShadow = true; this.group.add(post);
      if (k < steps) {
        const q = this._at(t0 + (t1 - t0) * ((k + 1) / steps), lateral);
        const dx = q.x - p.x, dz = q.z - p.z;
        const len = Math.hypot(dx, dz);
        for (const h of [0.45, 0.85]) {
          const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 6), this._mat('bamboo'));
          rail.position.set((p.x + q.x) / 2, (p.y + q.y) / 2 + h, (p.z + q.z) / 2);
          rail.rotation.z = Math.PI / 2;
          rail.rotation.y = -Math.atan2(dz, dx);
          this.group.add(rail);
        }
      }
    }
    void v;
  }

  /* ------------------------------- PASAR ------------------------------- */
  _buildPasar() {
    const colors = ['#d94f3a', '#2f7ad0', '#3f8a4a', '#e8b53a', '#8a3a6a', '#1f9a8a'];
    const tents = [[0.10, 6.2], [0.19, -6.4], [0.28, 6.0], [0.37, -6.0], [0.50, 6.4], [0.58, -6.2], [0.68, 6.6], [0.80, -6.0], [0.90, 6.2]];
    tents.forEach(([t, lat], i) => this._tent(t, lat, colors[i % colors.length]));
    const carts = [[0.15, -5.3], [0.44, 5.4], [0.62, -5.2], [0.86, 5.2]];
    carts.forEach(([t, lat], i) => this._cart(t, lat, colors[(i + 2) % colors.length]));
    for (const [t, lat] of [[0.06, 5.0], [0.24, -5.0], [0.34, 5.0], [0.52, -5.0], [0.72, 5.0], [0.84, -5.0]]) this._crate(t, lat);
  }

  _tent(t, lateral, color) {
    const p = this._at(t, lateral);
    const g = new THREE.Group();
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = p.yaw;
    const wood = this._mat('bamboo');
    for (const [sx, sz] of [[-1.25, -1], [1.25, -1], [-1.25, 1], [1.25, 1]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 2.0, 6), wood);
      pole.position.set(sx, 1.0, sz); pole.castShadow = true; g.add(pole);
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.08, 2.4), this._mat(color));
    canopy.position.y = 2.02; canopy.rotation.x = 0.08; canopy.castShadow = true; g.add(canopy);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.6, 1.0), this._mat('wood_teak'));
    counter.position.set(0, 0.55, 0.45); counter.castShadow = true; g.add(counter);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.7), this._mat(color));
    cloth.position.set(0, 1.45, -1.0); cloth.rotation.y = Math.PI; cloth.material.side = THREE.DoubleSide;
    g.add(cloth);
    this.group.add(g);
    this._shadow(p.x, p.y, p.z, 2.8, 2.6, 0.9);
    this.v.addCollider(p.x, p.z, 1.45, 0.75, p.yaw, 2.1, 'tenda pasar');
  }

  _cart(t, lateral, color) {
    const p = this._at(t, lateral);
    const g = new THREE.Group();
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = p.yaw + Math.PI / 2;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.5, 1.05), this._mat('wood_teak'));
    body.position.y = 0.72; body.castShadow = true; g.add(body);
    for (const sx of [-0.65, 0.65]) {
      for (const sz of [-0.62, 0.62]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 12), this._mat('#1a1a1c'));
        wheel.rotation.x = Math.PI / 2; wheel.position.set(sx, 0.3, sz); wheel.castShadow = true; g.add(wheel);
      }
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 1.0), this._mat(color));
    canopy.position.y = 1.65; g.add(canopy);
    for (const sx of [-0.78, 0.78]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 5), this._mat('bamboo'));
      post.position.set(sx, 1.18, 0); g.add(post);
    }
    this.group.add(g);
    this._shadow(p.x, p.y, p.z, 2.1, 1.3, 0.8);
    this.v.addCollider(p.x, p.z, 1.0, 0.65, p.yaw + Math.PI / 2, 1.6, 'gerobak');
  }

  _crate(t, lateral) {
    const p = this._at(t, lateral);
    const g = new THREE.Group();
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = p.yaw + (Math.random() - 0.5) * 0.5;
    const boxMat = this._mat('#b38a56');
    for (let k = 0; k < 3; k++) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.55), boxMat);
      box.position.set((k === 1 ? 0.26 : 0) - (k === 2 ? 0.3 : 0), 0.21 + (k === 1 ? 0.42 : 0), (k === 2 ? 0.24 : 0));
      box.rotation.y = (Math.random() - 0.5) * 0.4;
      box.castShadow = true; g.add(box);
    }
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.36, 10), this._mat('bamboo'));
    basket.position.set(0.55, 0.18, -0.1); basket.castShadow = true; g.add(basket);
    this.group.add(g);
    this._shadow(p.x, p.y, p.z, 1.2, 1.0, 0.7);
    this.v.addCollider(p.x, p.z, 0.5, 0.45, p.yaw, 0.8, 'kardus');
  }

  /* ------------------------------- BUKIT ------------------------------- */
  _buildBukit() {
    const cliffs = [[0.11, 6.8, 1], [0.22, -6.8, -1], [0.39, 7.2, 1], [0.56, -7.0, -1], [0.74, 7.4, 1], [0.89, -7.2, -1]];
    cliffs.forEach(([t, lat, side]) => this._cliff(t, lat, side));
    const fences = [[0.28, 0.36, 3.2], [0.47, 0.55, -3.4], [0.66, 0.73, 3.5], [0.82, 0.88, -3.3]];
    fences.forEach(([t0, t1, lat]) => this._bambooRail(t0, t1, lat));
    this._peakFlag(0.34, 4.5);
  }

  _cliff(t, lateral, side) {
    const p = this._at(t, lateral);
    const g = new THREE.Group();
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = p.yaw;
    const rockMat = this._mat('#5f6b58');
    const mossMat = this._mat('#3f6b3d');
    for (let k = 0; k < 4; k++) {
      const h = 2.4 + Math.random() * 2.2;
      const w = 2.0 + Math.random() * 0.8;
      const rock = new THREE.Mesh(new THREE.BoxGeometry(w, h, 1.6), rockMat);
      rock.position.set(-3.6 + k * 2.4, h / 2 + 0.1, (Math.random() - 0.5) * 0.5);
      rock.rotation.y = (Math.random() - 0.5) * 0.5;
      rock.rotation.z = (Math.random() - 0.5) * 0.12;
      rock.castShadow = true; rock.receiveShadow = true;
      g.add(rock);
      const moss = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 0.35, 1.65), mossMat);
      moss.position.set(rock.position.x, h * 0.7, rock.position.z);
      g.add(moss);
    }
    this.group.add(g);
    this._shadow(p.x + Math.sin(p.yaw) * 0, p.y, p.z, 9, 2.2, 0.75);
    this.v.addCollider(p.x, p.z, 4.6, 1.0, p.yaw, 3.4, 'tebing');
    void side;
  }

  _peakFlag(t, lateral) {
    const p = this._at(t, lateral);
    const g = new THREE.Group();
    g.position.set(p.x, p.y, p.z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 4.2, 7), this._mat('bamboo'));
    pole.position.y = 2.1; pole.castShadow = true; g.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.8), this._mat('#d93a2a'));
    flag.position.set(0.72, 3.65, 0); flag.material.side = THREE.DoubleSide; g.add(flag);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 0.08), this._mat('#e9e2cd'));
    sign.position.set(0, 1.9, 0); g.add(sign);
    this.group.add(g);
    this._shadow(p.x, p.y, p.z, 1.2, 1.2, 0.7);
    void t;
  }

  /* ------------------------------- GANG 24 ------------------------------- */
  _buildGang() {
    // Lampu hias kecil & bendera umbul-umbul di sisi jalan
    const flags = ['#d94f3a', '#f2f2ef', '#2f7ad0', '#e8b53a'];
    for (let k = 0; k < 8; k++) {
      const t = 0.06 + k * 0.11;
      const side = k % 2 === 0 ? 1 : -1;
      const p = this._at(t, side * 4.6);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 2.2, 5), this._mat('bamboo'));
      pole.position.set(p.x, p.y + 1.1, p.z); this.group.add(pole);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.36), this._mat(flags[k % flags.length]));
      flag.position.set(p.x + 0.3, p.y + 1.9, p.z); flag.material.side = THREE.DoubleSide; this.group.add(flag);
    }
  }
}
