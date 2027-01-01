/* ============================================================================
   Dengkul Mentok GP — FASE 6 · TropicalBuilder
   Pisang, kelapa, mangga + bunga rambat (bougenville & melati) + kelopak gugur.
   Daun memakai alpha-cutout bersih (texture RGBA, alphaTest 0.5, tanpa tepi
   putih) + translucency (emissiveMap) yang menyala hangat saat matahari sore.
   ============================================================================ */
import * as THREE from 'three/webgpu';

/* ------------------------------- DAUN (RGBA) ------------------------------- */
function leafTexture(kind) {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  ctx.globalCompositeOperation = 'source-over';

  if (kind === 'banana') {
    // daun pisang: lebar, tulang daun tengah + urat lateral
    const g = ctx.createLinearGradient(0, 0, S, 0);
    g.addColorStop(0, '#3f6b23'); g.addColorStop(0.5, '#4d8a2a'); g.addColorStop(1, '#3b6520');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(S * 0.5, 4);
    ctx.bezierCurveTo(S * 0.95, S * 0.25, S * 0.92, S * 0.75, S * 0.5, S - 4);
    ctx.bezierCurveTo(S * 0.08, S * 0.75, S * 0.05, S * 0.25, S * 0.5, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(210,230,150,0.75)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(S * 0.5, 8); ctx.lineTo(S * 0.5, S - 8); ctx.stroke();
    ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(190,215,140,0.5)';
    for (let y = 24; y < S - 20; y += 14) {
      ctx.beginPath(); ctx.moveTo(S * 0.5, y);
      ctx.quadraticCurveTo(S * 0.72, y + 8, S * 0.86, y + 26); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(S * 0.5, y);
      ctx.quadraticCurveTo(S * 0.28, y + 8, S * 0.14, y + 26); ctx.stroke();
    }
  } else if (kind === 'coconut') {
    // pelepah kelapa: tulang tengah + anak daun menyirip
    ctx.strokeStyle = '#4f7a2c'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(S * 0.5, 4); ctx.lineTo(S * 0.5, S - 6); ctx.stroke();
    ctx.fillStyle = '#3d6b22';
    for (let y = 18; y < S - 10; y += 11) {
      const t = y / S;
      const len = 44 * Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.08)) + 12;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(S * 0.5, y);
        ctx.quadraticCurveTo(S * 0.5 + dir * len * 0.6, y + 6, S * 0.5 + dir * len, y + 18);
        ctx.quadraticCurveTo(S * 0.5 + dir * len * 0.55, y + 12, S * 0.5, y + 6);
        ctx.fill();
      }
    }
  } else {
    // daun mangga: rumpun daun lonjong
    ctx.fillStyle = '#39641f';
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const cx = S * 0.5 + Math.cos(a) * 46, cy = S * 0.5 + Math.sin(a) * 46;
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(0, 0, 58, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(190,215,140,0.45)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-52, 0); ctx.lineTo(52, 0); ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#487a26';
    ctx.beginPath(); ctx.ellipse(S * 0.5, S * 0.5, 46, 34, 0, 0, Math.PI * 2); ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.premultiplyAlpha = false;
  return tex;
}

function barkTexture(kind) {
  const W = 128, H = 256;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  if (kind === 'banana') {
    ctx.fillStyle = '#6f7a3a'; ctx.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 16) {
      ctx.fillStyle = `rgba(90,70,35,${0.25 + Math.random() * 0.3})`;
      ctx.fillRect(0, y, W, 5);
      ctx.fillStyle = 'rgba(150,170,80,0.3)';
      ctx.fillRect(0, y + 6, W, 3);
    }
    ctx.fillStyle = 'rgba(60,90,35,0.35)';
    for (let i = 0; i < 40; i++) ctx.fillRect(Math.random() * W, Math.random() * H, 2, 20);
  } else if (kind === 'coconut') {
    ctx.fillStyle = '#6a6252'; ctx.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 10) {
      ctx.fillStyle = `rgba(40,36,28,${0.2 + Math.random() * 0.25})`;
      ctx.fillRect(0, y, W, 4);
    }
    // lumut batang
    ctx.fillStyle = 'rgba(70,110,45,0.35)';
    for (let i = 0; i < 30; i++) {
      ctx.beginPath();
      ctx.ellipse(Math.random() * W, H * 0.55 + Math.random() * H * 0.45, 10, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#4c4033'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = `rgba(${30 + Math.random() * 40},${26 + Math.random() * 30},${20 + Math.random() * 24},0.6)`;
      ctx.fillRect(Math.random() * W, Math.random() * H, 3 + Math.random() * 8, 2 + Math.random() * 24);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export class TropicalBuilder {
  constructor({ village, seed = 424242 }) {
    this.v = village;
    this.rng = (() => { let a = seed; return () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; }; })();
    this.group = new THREE.Group();
    this.group.name = 'tropical';
    this.tex = {
      banana: leafTexture('banana'),
      coconut: leafTexture('coconut'),
      mango: leafTexture('mango')
    };
    this.bark = { banana: barkTexture('banana'), coconut: barkTexture('coconut'), mango: barkTexture('mango') };
    this.leafMats = {};
    this.trees = [];
  }

  leafMat(kind, tint = 0xffffff) {
    const key = kind + tint;
    if (!this.leafMats[key]) {
      const map = this.tex[kind];
      this.leafMats[key] = new THREE.MeshStandardMaterial({
        map, color: tint, alphaTest: 0.5, transparent: false,
        side: THREE.DoubleSide, roughness: 0.85, metalness: 0,
        // translucency: peta yang sama jadi emissive supaya daun "tembus" cahaya
        emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.06
      });
    }
    return this.leafMats[key];
  }

  barkMat(kind) {
    return new THREE.MeshStandardMaterial({
      map: this.bark[kind], roughness: 0.95, metalness: 0, color: 0xcfcfcf
    });
  }

  build() {
    const v = this.v;
    const S = v.samples;
    const N = S.length;
    // sebar pohon di sisi lintasan (menghindari rumah, selokan, lapangan)
    const kinds = ['banana', 'kelapa', 'mangga'];
    let placed = 0;
    for (let i = 8; i < N && placed < 34; i += 17) {
      const s = S[i % N];
      for (const side of [-1, 1]) {
        if (this.rng() < 0.32) continue;
        const kind = kinds[(placed + (side > 0 ? 1 : 0)) % kinds.length];
        const lat = s.halfWidth + 3.2 + this.rng() * (kind === 'kelapa' ? 7 : 4.5);
        const x = s.x + s.nx * side * lat;
        const z = s.z + s.nz * side * lat;
        if (Math.abs(z + 55) < 5 && x > -150 && x < -8) continue;        // selokan
        const near = v._nearest(x, z, 12);
        if (near && near.dist < near.sample.halfWidth + 1.5) continue;
        const y = v.terrainY(x, z);
        const scale = 0.85 + this.rng() * 0.4;
        this._tree(kind, x, y, z, scale);
        v.addCollider(x, z, 0.4 * scale, 0.4 * scale, 0, kind === 'kelapa' ? 7 : 3, 'pohon');
        v.addContactShadow(x, y, z, 2.6 * scale, 2.6 * scale, 0, 0.85);
        placed++;
      }
    }
    // bunga rambat di pagar gang
    this._flowerBeds();
    this._petals();
    v.propsGroup.add(this.group);
    return this;
  }

  /* --------------------------------- POHON --------------------------------- */
  _tree(kind, x, y, z, sc) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = this.rng() * Math.PI * 2;
    this.group.add(g);

    const swayers = [];
    if (kind === 'banana') {
      // batang semu (pelepah bertumpuk)
      for (let k = 0; k < 3; k++) {
        const seg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16 - k * 0.03, 0.2 - k * 0.03, 0.9, 8),
          this.barkMat('banana')
        );
        seg.position.y = 0.45 + k * 0.85;
        seg.rotation.z = (this.rng() - 0.5) * 0.08;
        seg.castShadow = true;
        g.add(seg);
      }
      // daun besar melengkung
      const crown = new THREE.Group();
      crown.position.y = 2.6;
      g.add(crown);
      for (let k = 0; k < 7; k++) {
        const mat = this.leafMat('banana', k === 6 ? 0xcfe0a0 : (k === 5 ? 0xe0c98a : 0xffffff));
        const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 2.6, 1, 4), mat);
        leaf.geometry.translate(0, 1.3, 0);
        // lengkung daun
        const pos = leaf.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const py = pos.getY(i);
          pos.setZ(i, -0.22 * (py * py) * 0.35);
        }
        leaf.geometry.computeVertexNormals();
        const a = (k / 7) * Math.PI * 2 + this.rng() * 0.4;
        const pivot = new THREE.Group();
        pivot.rotation.y = a;
        pivot.rotation.x = 0.5 + this.rng() * 0.4;
        const inner = new THREE.Group();
        inner.add(leaf);
        pivot.add(inner);
        crown.add(pivot);
        swayers.push({ obj: inner, ph: this.rng() * 6.28, amp: 0.06 });
      }
      // daun kering menjuntai
      for (let k = 0; k < 2; k++) {
        const dry = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.6), this.leafMat('banana', 0x9a7b3a));
        dry.geometry.translate(0, -0.8, 0);
        dry.position.set((this.rng() - 0.5) * 0.3, 2.4, (this.rng() - 0.5) * 0.3);
        dry.rotation.z = (this.rng() - 0.5) * 0.6;
        g.add(dry);
      }
    } else if (kind === 'kelapa') {
      const h = 6.4 + this.rng() * 1.6;
      const bend = (this.rng() - 0.5) * 0.35;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, h, 10, 4), this.barkMat('coconut'));
      // lengkungkan batang
      const tp = trunk.geometry.attributes.position;
      for (let i = 0; i < tp.count; i++) {
        const py = tp.getY(i) + h / 2;
        tp.setX(i, tp.getX(i) + bend * Math.pow(py / h, 2) * 1.4);
      }
      trunk.geometry.computeVertexNormals();
      trunk.position.y = h / 2;
      trunk.castShadow = true;
      g.add(trunk);
      // akar timbul
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const root = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.5, 5), this.barkMat('coconut'));
        root.position.set(Math.cos(a) * 0.24, 0.16, Math.sin(a) * 0.24);
        root.rotation.z = Math.cos(a) * 0.8;
        root.rotation.x = -Math.sin(a) * 0.8;
        g.add(root);
      }
      const crown = new THREE.Group();
      crown.position.set(bend * 1.4, h, 0);
      g.add(crown);
      for (let k = 0; k < 9; k++) {
        const mat = this.leafMat('coconut', k % 3 === 0 ? 0xdfe8b0 : 0xffffff);
        const frond = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 3.0, 1, 4), mat);
        frond.geometry.translate(0, 1.5, 0);
        const fpos = frond.geometry.attributes.position;
        for (let i = 0; i < fpos.count; i++) {
          const py = fpos.getY(i);
          fpos.setZ(i, -0.5 * Math.pow(py / 3, 2));
        }
        frond.geometry.computeVertexNormals();
        const pivot = new THREE.Group();
        pivot.rotation.y = (k / 9) * Math.PI * 2 + this.rng() * 0.3;
        pivot.rotation.x = 0.75 + this.rng() * 0.5;
        const inner = new THREE.Group();
        inner.add(frond);
        pivot.add(inner);
        crown.add(pivot);
        swayers.push({ obj: inner, ph: this.rng() * 6.28, amp: 0.07 });
      }
      // buah kelapa
      for (let k = 0; k < 4; k++) {
        const nut = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6),
          new THREE.MeshStandardMaterial({ color: 0x6a7a2e, roughness: 0.8 }));
        nut.position.set((this.rng() - 0.5) * 0.4, -0.22 - this.rng() * 0.15, (this.rng() - 0.5) * 0.4);
        crown.add(nut);
      }
    } else {
      // mangga: batang pendek + beberapa cabang + rumpun daun
      const h = 2.2 + this.rng() * 0.8;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, h, 9), this.barkMat('mango'));
      trunk.position.y = h / 2;
      trunk.castShadow = true;
      g.add(trunk);
      const crown = new THREE.Group();
      crown.position.y = h;
      g.add(crown);
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 1.5, 6), this.barkMat('mango'));
        branch.position.set(Math.cos(a) * 0.45, 0.55, Math.sin(a) * 0.45);
        branch.rotation.z = -Math.cos(a) * 0.7;
        branch.rotation.x = Math.sin(a) * 0.7;
        crown.add(branch);

        const clump = new THREE.Group();
        clump.position.set(Math.cos(a) * 0.9, 1.15, Math.sin(a) * 0.9);
        for (let c2 = 0; c2 < 3; c2++) {
          const mat = this.leafMat('mango', c2 === 2 ? 0xd6e4a8 : 0xffffff);
          const leaf = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), mat);
          leaf.rotation.y = (c2 / 3) * Math.PI + this.rng();
          leaf.rotation.z = (this.rng() - 0.5) * 0.5;
          clump.add(leaf);
        }
        crown.add(clump);
        swayers.push({ obj: clump, ph: this.rng() * 6.28, amp: 0.05 });
      }
      // buah mangga
      for (let k = 0; k < 3; k++) {
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6),
          new THREE.MeshStandardMaterial({ color: 0xc8b23a, roughness: 0.7 }));
        f.position.set((this.rng() - 0.5) * 1.4, 0.95 + this.rng() * 0.4, (this.rng() - 0.5) * 1.4);
        crown.add(f);
      }
    }

    g.scale.setScalar(sc);
    this.trees.push(g);

    // angin: goyang halus + translucency mengikuti ketinggian matahari
    const v = this.v;
    v.updaters.push((dt, t) => {
      for (const s of swayers) {
        s.obj.rotation.z = Math.sin(t * 1.3 + s.ph) * s.amp;
        s.obj.rotation.x = Math.cos(t * 1.05 + s.ph * 1.3) * s.amp * 0.7;
      }
    });
    if (v.sky) {
      const sun = v.sky.sunDir;
      v.updaters.push(() => {
        const low = Math.max(0, 1 - Math.abs(sun.y) * 2.4);
        for (const key in this.leafMats) this.leafMats[key].emissiveIntensity = 0.05 + low * 0.5;
      });
    }
  }

  /* ----------------------------- BUNGA RAMBAT ----------------------------- */
  _flowerBeds() {
    const v = this.v;
    const S = v.samples;
    const spots = [0.11, 0.28, 0.36, 0.5, 0.63, 0.72, 0.9];
    const mag = new THREE.MeshStandardMaterial({ color: 0xc0389a, roughness: 0.8, emissive: 0x4a0a2a, emissiveIntensity: 0.2 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf2f2e4, roughness: 0.8, emissive: 0x333322, emissiveIntensity: 0.15 });
    const leafMat = this.leafMat('mango', 0xffffff);
    for (let i = 0; i < spots.length; i++) {
      const s = S[Math.floor(spots[i] * S.length) % S.length];
      const side = i % 2 === 0 ? 1 : -1;
      const lat = s.halfWidth + 1.9 + this.rng() * 0.8;
      const x = s.x + s.nx * side * lat, z = s.z + s.nz * side * lat;
      const y = v.terrainY(x, z);
      const g = new THREE.Group();
      g.position.set(x, y, z);
      this.group.add(g);
      // semak daun
      for (let k = 0; k < 5; k++) {
        const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), leafMat);
        leaf.position.set((this.rng() - 0.5) * 0.9, 0.5 + this.rng() * 0.5, (this.rng() - 0.5) * 0.6);
        leaf.rotation.y = this.rng() * Math.PI;
        leaf.rotation.z = (this.rng() - 0.5) * 0.6;
        g.add(leaf);
      }
      const isMagenta = i % 3 !== 2;
      const N = 26;
      const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 6, 5), isMagenta ? mag : white, N);
      const d = new THREE.Object3D();
      for (let k = 0; k < N; k++) {
        d.position.set((this.rng() - 0.5) * 1.4, 0.35 + this.rng() * 0.95, (this.rng() - 0.5) * 0.9);
        d.scale.setScalar(0.7 + this.rng() * 0.8);
        d.updateMatrix();
        inst.setMatrixAt(k, d.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      g.add(inst);
      const dir = 1;
      v.updaters.push((dt, t) => { g.rotation.z = Math.sin(t * 1.7 + i) * 0.035; });
      v.addContactShadow(x, y, z, 1.6, 1.2, 0, 0.6);
    }
  }

  /* --------------------------- KELOPAK BUNGA GUGUR --------------------------- */
  _petals() {
    const v = this.v;
    const COUNT = 90;
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#e58ac8';
    ctx.beginPath();
    ctx.ellipse(16, 16, 12, 6, 0.6, 0, Math.PI * 2);
    ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide });
    const inst = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.09), mat, COUNT);
    inst.frustumCulled = false;
    this.group.add(inst);
    const data = [];
    const S = v.samples;
    for (let i = 0; i < COUNT; i++) {
      const s = S[Math.floor(this.rng() * S.length)];
      const side = this.rng() < 0.5 ? 1 : -1;
      const lat = s.halfWidth + 1 + this.rng() * 3;
      data.push({
        x: s.x + s.nx * side * lat, z: s.z + s.nz * side * lat,
        y0: s.y + 2.2 + this.rng() * 1.6, fall: 0.35 + this.rng() * 0.45,
        ph: this.rng() * 6.28, rot: this.rng() * 6.28, drift: (this.rng() - 0.5) * 0.5,
        t: this.rng()
      });
    }
    const d = new THREE.Object3D();
    v.updaters.push((dt, t) => {
      for (let i = 0; i < COUNT; i++) {
        const p = data[i];
        p.t += dt * p.fall * 0.12;
        if (p.t > 1) p.t -= 1;
        const y = p.y0 - p.t * p.y0;
        d.position.set(p.x + Math.sin(t * 0.9 + p.ph) * 0.35 + p.drift * p.t * 2, Math.max(0.05, y), p.z + Math.cos(t * 0.7 + p.ph) * 0.3);
        d.rotation.set(t * 1.5 + p.ph, t * 1.1 + p.rot, t * 0.8);
        d.scale.setScalar(0.8 + (i % 3) * 0.2);
        d.updateMatrix();
        inst.setMatrixAt(i, d.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    });
  }
}
