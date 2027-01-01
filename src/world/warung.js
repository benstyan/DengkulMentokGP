/* ============================================================================
   Dengkul Mentok GP — FASE 5 · WarungMaduraBuilder
   Landmark utama di tikungan tajam: warung kelontong 24 jam khas Madura.
   • papan nama neon "Warung Madura — Buka 24 Jam"
   • etalase kaca PBR + rak sembako + saset InstancedMesh
   • kulkas minuman berembun, tabung LPG 3 kg, galon, botol bensin + bercak iritasi
   • lampu neon putih (emissive + PointLight) yang memantul di aspal & genangan
   • bangku plastik nongkrong + penjaga warung (NPC rig sederhana, menoleh ke kamera)
   ============================================================================ */
import * as THREE from 'three/webgpu';

function neonSignTexture() {
  const w = 1024, h = 256;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#06251b';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#39ffb0'; ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, w - 28, h - 28);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = '#6dffc8'; ctx.shadowBlur = 26;
  ctx.fillStyle = '#eafff5';
  ctx.font = 'bold 92px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('WARUNG MADURA', w / 2, 96);
  ctx.shadowColor = '#ffd34d'; ctx.shadowBlur = 22;
  ctx.fillStyle = '#ffe98a';
  ctx.font = 'bold 68px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('BUKA 24 JAM', w / 2, 188);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class WarungMaduraBuilder {
  constructor({ village }) {
    this.v = village;
    this.group = new THREE.Group();
    this.group.name = 'warung-madura';
  }

  /** slot: { x, y, z, yaw } — yaw menghadap jalan */
  build(slot) {
    const v = this.v;
    const g = this.group;
    g.position.set(slot.x, slot.y, slot.z);
    g.rotation.y = slot.yaw;
    v.propsGroup.add(g);
    v.warung = g;

    const tintMats = new Map();
    // warna polos ("#rrggbb") memakai material standar biasa, key PBR memakai library
    const M = (k) => {
      if (typeof k === 'string' && k[0] === '#') {
        let m = tintMats.get(k);
        if (!m) { m = new THREE.MeshStandardMaterial({ color: new THREE.Color(k), roughness: 0.72, metalness: 0.05 }); tintMats.set(k, m); }
        return m;
      }
      return v._mat(k);
    };
    const add = (mesh, x, y, z) => { mesh.position.set(x, y, z); g.add(mesh); return mesh; };
    const box = (k, w, h, d, x, y, z, ry = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof k === 'string' ? M(k) : k);
      m.castShadow = true; m.receiveShadow = true;
      m.rotation.y = ry;
      return add(m, x, y, z);
    };

    /* ------------------------------ struktur ------------------------------ */
    // lantai teras cor + tangga kecil
    box('plaster_cracked', 7.4, 0.24, 4.6, 0, 0.12, 1.5);
    box('plaster_cracked', 3.0, 0.12, 0.36, 0, 0.06, 4.0);
    // dinding belakang & samping (etalase terbuka ke depan)
    box('wood_teak', 6.6, 2.5, 0.16, 0, 1.42, -1.5);
    box('wood_teak', 0.16, 2.5, 3.2, -3.22, 1.42, 0.1);
    box('wood_teak', 0.16, 2.5, 3.2, 3.22, 1.42, 0.1);
    box('brick_mossy', 6.6, 0.5, 3.2, 0, 0.4, 0.1);
    // atap seng miring + talang
    const roof = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.1, 3.9), M('roof_metal_rust'));
    roof.rotation.x = -0.13;
    roof.position.set(0, 3.0, 0.5);
    roof.castShadow = true;
    g.add(roof);
    box('roof_metal_rust', 7.6, 0.1, 0.14, 0, 2.72, 2.5);
    // tiang kanopi depan
    for (const sx of [-3.4, 3.4]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.7, 8), M('bike_steel'));
      add(p, sx, 1.55, 2.4);
    }
    // kanopi teras
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.08, 2.2), M('roof_metal_rust'));
    canopy.position.set(0, 2.82, 2.9);
    canopy.rotation.x = -0.1;
    canopy.castShadow = true;
    g.add(canopy);

    /* --------------------------- papan nama neon --------------------------- */
    const signTex = neonSignTexture();
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.55, roughness: 0.6
    });
    box('plaster_cracked', 5.4, 1.28, 0.14, 0, 3.62, 2.42);   // panel papan
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 1.1), signMat);
    add(sign, 0, 3.62, 2.5);
    v.registerEmissive(signMat, 3.1, -1);

    // tube neon putih di bawah kanopi (nyala terang + memantul)
    const tubeMat = new THREE.MeshStandardMaterial({ color: 0xf2f6ff, emissive: 0xdfeaff, emissiveIntensity: 2.4, roughness: 0.3 });
    for (const sx of [-1.9, 1.9]) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 8), tubeMat);
      tube.rotation.z = Math.PI / 2;
      add(tube, sx, 2.6, 2.3);
    }
    v.registerEmissive(tubeMat, 2.6, 0.6);
    const neonLight = new THREE.PointLight(0xcfe4ff, 22, 16, 2);
    neonLight.position.set(slot.x, slot.y + 2.5, slot.z + 1.6);
    neonLight.castShadow = false;
    v.propsGroup.add(neonLight);
    v.warungLight = neonLight;
    v.warungLightBase = 22;

    /* ----------------------------- etalase kaca ----------------------------- */
    const glassMat = M('glass_dirty');
    // rangka etalase
    box('bike_steel', 3.2, 0.1, 0.9, -1.0, 2.05, 0.55);
    box('bike_steel', 3.2, 0.1, 0.9, -1.0, 1.0, 0.55);
    for (const sx of [-2.6, -1.0, 0.6]) box('bike_steel', 0.07, 1.1, 0.9, sx, 1.52, 0.55);
    // kaca depan & samping (PBR: memantulkan lingkungan)
    const paneFront = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.05, 0.03), glassMat);
    add(paneFront, -1.0, 1.52, 0.1);
    // rak dalam etalase
    for (const y of [1.25, 1.55, 1.85]) box('wood_teak', 3.0, 0.04, 0.7, -1.0, y, 0.55);
    // sembako 3D di rak
    const jarMat = M('glass_dirty');
    for (let k = 0; k < 5; k++) {
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 10), jarMat);
      add(jar, -2.35 + k * 0.3, 1.4, 0.6);
    }
    for (let k = 0; k < 6; k++) {
      box(k % 2 ? '#' + 'c94f3a' : '#' + 'e0b83c', 0.22, 0.26, 0.16, -0.4 + k * 0.26, 1.4, 0.62);
    }

    /* ------------------ rentengan saset warna-warni (instanced) ------------------ */
    const sachetGeo = new THREE.BoxGeometry(0.11, 0.16, 0.02);
    const sachetMat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.1, vertexColors: false });
    const colors = [0xd94f3a, 0x2f7fd0, 0x2f9a55, 0xe0b83c, 0x8a3fb0, 0xd48a2a, 0x2fb0a0, 0xc93a78];
    const N = 72;
    const sachets = new THREE.InstancedMesh(sachetGeo, sachetMat, N);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const row = Math.floor(i / 18);
      const colI = i % 18;
      dummy.position.set(-2.9 + colI * 0.075 + (row % 2) * 0.03, 2.02 - row * 0.5, 1.05 + (row % 2) * 0.06);
      dummy.rotation.set(0, 0, (Math.random() - 0.5) * 0.12);
      dummy.updateMatrix();
      sachets.setMatrixAt(i, dummy.matrix);
      sachets.setColorAt(i, col.setHex(colors[i % colors.length]));
    }
    sachets.instanceMatrix.needsUpdate = true;
    if (sachets.instanceColor) sachets.instanceColor.needsUpdate = true;
    g.add(sachets);

    /* ------------------------------- kulkas ------------------------------- */
    const fridgeBody = box('#' + 'dfe3e6', 1.0, 1.85, 0.78, 2.5, 1.05, 0.2);
    fridgeBody.castShadow = true;
    const fridgeGlass = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.35, 0.04), glassMat);
    add(fridgeGlass, 2.5, 1.15, 0.6);
    const fridgeGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 1.3, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x9fd6ff, emissive: 0x7fc4ff, emissiveIntensity: 1.1, roughness: 0.5 })
    );
    add(fridgeGlow, 2.5, 1.15, 0.36);
    for (let k = 0; k < 3; k++) box('#' + ['d94f3a', 'e0b83c', '2f7fd0'][k], 0.6, 0.06, 0.06, 2.5, 0.7 + k * 0.42, 0.56);

    /* --------------------- tabung LPG 3 kg, galon, bensin --------------------- */
    const lpgMat = new THREE.MeshStandardMaterial({ color: 0x2f9a55, roughness: 0.45, metalness: 0.35 });
    for (let k = 0; k < 5; k++) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.52, 12), lpgMat);
      add(t, 1.35 + (k % 3) * 0.36, 0.5 + Math.floor(k / 3) * 0.54, 1.9);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.022, 6, 12), lpgMat);
      ring.rotation.x = Math.PI / 2;
      add(ring, 1.35 + (k % 3) * 0.36, 0.8 + Math.floor(k / 3) * 0.54, 1.9);
    }
    const galonMat = new THREE.MeshPhysicalMaterial({ color: 0x9fc6e8, roughness: 0.18, metalness: 0, transmission: 0.35, transparent: true, opacity: 0.9 });
    for (let k = 0; k < 3; k++) {
      const gal = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.5, 12), galonMat);
      add(gal, -3.0, 0.5 + (k === 2 ? 0.5 : 0), 1.7 + (k === 1 ? 0.34 : 0));
    }
    // rak botol bensin eceran (pom mini)
    box('wood_teak', 1.3, 0.06, 0.34, -0.2, 0.72, 2.75);
    box('wood_teak', 1.3, 0.06, 0.34, -0.2, 1.05, 2.75);
    for (const sx of [-0.85, 0.45]) box('wood_teak', 0.06, 0.62, 0.34, sx, 0.9, 2.75);
    const petrolMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9a13a, roughness: 0.08, metalness: 0.2, transmission: 0.55, transparent: true, opacity: 0.92, ior: 1.4
    });
    for (let k = 0; k < 6; k++) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.28, 10), petrolMat);
      add(b, -0.72 + (k % 3) * 0.3, 0.9 + Math.floor(k / 3) * 0.33, 2.75);
    }
    // bercak bensin iridescent di aspal depan warung
    const slickMat = new THREE.MeshStandardMaterial({
      map: M('oil_slick').map, roughnessMap: M('oil_slick').roughnessMap,
      color: 0xffffff, roughness: 0.15, metalness: 0.85, transparent: true, opacity: 0.72,
      polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, depthWrite: false
    });
    const slick = new THREE.Mesh(new THREE.CircleGeometry(1.15, 22), slickMat);
    slick.rotation.x = -Math.PI / 2;
    slick.scale.set(1.5, 0.8, 1);
    slick.renderOrder = 3;
    add(slick, 0.2, 0.045, 3.3);

    /* ------------------------ bangku nongkrong ------------------------ */
    const bench = box('wood_teak', 2.4, 0.08, 0.34, 1.4, 0.52, 3.5);
    for (const sx of [-1, 1]) box('wood_teak', 0.1, 0.5, 0.32, 1.4 + sx * 1.05, 0.26, 3.5);
    const chairColors = [0x2f6fbf, 0x2f8a5a, 0xc94f3a];
    for (let k = 0; k < 3; k++) {
      const c = new THREE.MeshStandardMaterial({ color: chairColors[k], roughness: 0.7 });
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.42), c);
      add(seat, -2.1 + k * 0.55, 0.55, 3.3);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.4, 0.05), c);
      add(back, -2.1 + k * 0.55, 0.76, 3.1);
      for (const [dx, dz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 0.04), c);
        add(leg, -2.1 + k * 0.55 + dx, 0.3, 3.3 + dz);
      }
    }
    // meja kecil + gelas + asbak
    box('wood_teak', 0.7, 0.05, 0.5, -0.9, 0.58, 3.4);

    /* --------------------- penjaga warung (NPC rig sederhana) --------------------- */
    const npc = new THREE.Group();
    npc.position.set(0.0, 0.24, 1.5);
    g.add(npc);
    const skin = M('skin_warm');
    const shirt = new THREE.MeshStandardMaterial({ color: 0x2f4a6e, roughness: 0.9 });
    const pants = M('cloth_training');
    // badan
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.24), shirt);
    torso.position.y = 1.12;
    torso.castShadow = true;
    npc.add(torso);
    const hips = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.22), pants);
    hips.position.y = 0.66;
    npc.add(hips);
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.62, 0.16), pants);
      leg.position.set(sx * 0.1, 0.18, 0);
      npc.add(leg);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.54, 0.12), shirt);
      arm.position.set(sx * 0.28, 1.1, 0.02);
      arm.rotation.z = sx * 0.12;
      npc.add(arm);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), skin);
      hand.position.set(sx * 0.31, 0.82, 0.03);
      npc.add(hand);
    }
    // kepala (bisa menoleh)
    const headPivot = new THREE.Group();
    headPivot.position.y = 1.46;
    npc.add(headPivot);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), skin);
    head.scale.set(1, 1.1, 0.95);
    head.castShadow = true;
    headPivot.add(head);
    const peci = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.12, 0.07, 12), new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.7 }));
    peci.position.y = 0.1;
    headPivot.add(peci);
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x101014, roughness: 0.4 });
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5), eyeMat);
      eye.position.set(sx * 0.045, 0.02, 0.115);
      headPivot.add(eye);
    }

    this.npc = npc;
    this.headPivot = headPivot;
    v.warungNPC = { npc, headPivot };

    // label & kolisi
    v.addCollider(slot.x, slot.z, 3.7, 2.4, slot.yaw, 3.2, 'warung');
    v.addCollider(slot.x, slot.z, 3.7, 2.9, slot.yaw, 3.2, 'teras');
    v.addContactShadow(slot.x, slot.y, slot.z, 8.4, 7.0, slot.yaw, 1.2);

    return g;
  }
}
