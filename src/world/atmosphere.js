/* ============================================================================
   Dengkul Mentok GP — FASE 3 · Partikel & Efek Udara
   - Hujan gerimis  : InstancedMesh tetesan miring mengikuti angin
   - Dust motes     : debu berkilau di sorot matahari/lampu
   - God rays       : berkas cahaya volumetrik lembut saat golden hour
   - Heat haze      : gelembung udara panas tipis saat siang terik (preset High)
   - Fireflies      : kunang-kunang malam di area lembap
   Semua aman untuk WebGPU maupun WebGL2 (tanpa shader khusus).
   ============================================================================ */
import * as THREE from 'three/webgpu';

function dotTexture(size, inner, outer, rgb = [255, 255, 255]) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${inner})`);
  g.addColorStop(0.45, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${outer})`);
  g.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function streakTexture(w = 128, h = 256) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.0, 'rgba(255,235,190,0)');
  g.addColorStop(0.35, 'rgba(255,225,170,0.50)');
  g.addColorStop(0.65, 'rgba(255,215,160,0.34)');
  g.addColorStop(1.0, 'rgba(255,200,140,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // pudarkan tepi kiri-kanan
  const side = ctx.createLinearGradient(0, 0, w, 0);
  side.addColorStop(0, 'rgba(0,0,0,1)');
  side.addColorStop(0.5, 'rgba(0,0,0,0)');
  side.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function noiseTexture(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const v = Math.random() * 255;
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 90;
  }
  ctx.putImageData(img, 0, 0);
  // blur halus dengan beberapa pass drawImage
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < 3; i++) ctx.drawImage(c, 0, 0);
  ctx.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export class AtmosphereFX {
  constructor({ scene, preset, particleBudget = 800 }) {
    this.scene = scene;
    this.preset = preset;
    this.high = preset && preset.key === 'high';
    this.budget = particleBudget;

    this.group = new THREE.Group();
    this.group.name = 'atmosphere-fx';
    scene.add(this.group);

    this._buildRain();
    this._buildDust();
    this._buildFireflies();
    this._buildGodRays();
    this._buildHeatHaze();

    this._t = 0;
    this._dummy = new THREE.Object3D();
  }

  /* --------------------------------- HUJAN --------------------------------- */
  _buildRain() {
    const count = Math.max(180, Math.min(1400, Math.round(this.budget * 0.75)));
    this.rainCount = count;

    const geo = new THREE.PlaneGeometry(0.014, 0.42);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xbfd8ee,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false
    });
    this.rain = new THREE.InstancedMesh(geo, mat, count);
    this.rain.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.rain.frustumCulled = false;
    this.rain.visible = false;

    this.rainPos = new Float32Array(count * 3);
    this.rainSpeed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      this.rainPos[i * 3] = (Math.random() - 0.5) * 46;
      this.rainPos[i * 3 + 1] = Math.random() * 26 - 2;
      this.rainPos[i * 3 + 2] = (Math.random() - 0.5) * 46;
      this.rainSpeed[i] = 16 + Math.random() * 9;
    }
    this.group.add(this.rain);
  }

  _updateRain(dt, camera, amount) {
    if (amount <= 0.02) {
      this.rain.visible = false;
      return;
    }
    this.rain.visible = true;
    this.rain.material.opacity = 0.2 + 0.28 * amount;

    const windX = 2.6 * amount;
    const windZ = 0.8 * amount;
    const slant = Math.atan2(windX, 18);
    const active = Math.max(1, Math.floor(this.rainCount * Math.min(1, amount * 1.15)));
    this.rain.count = active;

    const cx = camera.position.x;
    const cz = camera.position.z;
    const dummy = this._dummy;

    for (let i = 0; i < active; i++) {
      const i3 = i * 3;
      this.rainPos[i3 + 1] -= this.rainSpeed[i] * dt;
      this.rainPos[i3] += windX * dt;
      this.rainPos[i3 + 2] += windZ * dt;

      if (this.rainPos[i3 + 1] < -1.5) {
        this.rainPos[i3 + 1] = 24 + Math.random() * 4;
        this.rainPos[i3] = (Math.random() - 0.5) * 46;
        this.rainPos[i3 + 2] = (Math.random() - 0.5) * 46;
      }
      // bungkus relatif terhadap kamera supaya hujan selalu di sekitar pemain
      let x = this.rainPos[i3];
      let z = this.rainPos[i3 + 2];
      const dx = x - cx;
      const dz = z - cz;
      if (dx > 23) { x -= 46; this.rainPos[i3] = x; }
      else if (dx < -23) { x += 46; this.rainPos[i3] = x; }
      if (dz > 23) { z -= 46; this.rainPos[i3 + 2] = z; }
      else if (dz < -23) { z += 46; this.rainPos[i3 + 2] = z; }

      dummy.position.set(x, this.rainPos[i3 + 1], z);
      dummy.rotation.set(0, 0, slant);
      dummy.updateMatrix();
      this.rain.setMatrixAt(i, dummy.matrix);
    }
    this.rain.instanceMatrix.needsUpdate = true;
  }

  /* ------------------------------ DUST MOTES ------------------------------ */
  _buildDust() {
    const count = Math.max(60, Math.min(420, Math.round(this.budget * 0.35)));
    const pos = new Float32Array(count * 3);
    this.dustSeed = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 30;
      pos[i * 3 + 1] = Math.random() * 9 + 0.3;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 30;
      this.dustSeed[i * 3] = Math.random() * 100;
      this.dustSeed[i * 3 + 1] = Math.random() * 100;
      this.dustSeed[i * 3 + 2] = Math.random() * 100;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.055,
      map: dotTexture(32, 0.9, 0.35, [255, 236, 200]),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      fog: false
    });
    this.dust = new THREE.Points(geo, mat);
    this.dust.frustumCulled = false;
    this.group.add(this.dust);
  }

  _updateDust(dt, state) {
    const visible = state.daylight * (1 - state.overcast * 0.75) * 0.75;
    this.dust.material.opacity = Math.max(0, visible);
    if (visible <= 0.01) return;
    const attr = this.dust.geometry.attributes.position;
    const arr = attr.array;
    for (let i = 0; i < arr.length; i += 3) {
      const sx = this.dustSeed[i], sy = this.dustSeed[i + 1], sz = this.dustSeed[i + 2];
      arr[i] += Math.sin(this._t * 0.3 + sx) * dt * 0.22;
      arr[i + 1] += (Math.sin(this._t * 0.5 + sy) * 0.12 + 0.05) * dt;
      arr[i + 2] += Math.cos(this._t * 0.27 + sz) * dt * 0.22;
      if (arr[i + 1] > 10) arr[i + 1] = 0.3;
    }
    attr.needsUpdate = true;
  }

  /* ------------------------------ FIREFLIES ------------------------------ */
  _buildFireflies() {
    const count = Math.max(24, Math.min(120, Math.round(this.budget * 0.08)));
    const pos = new Float32Array(count * 3);
    this.fireSeed = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 34;
      pos[i * 3 + 1] = 0.4 + Math.random() * 2.6;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 34;
      this.fireSeed[i * 3] = Math.random() * 6.28;
      this.fireSeed[i * 3 + 1] = 0.4 + Math.random() * 0.9;
      this.fireSeed[i * 3 + 2] = Math.random() * 6.28;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.16,
      map: dotTexture(32, 1.0, 0.4, [190, 255, 120]),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      fog: false
    });
    this.fireflies = new THREE.Points(geo, mat);
    this.fireflies.frustumCulled = false;
    this.group.add(this.fireflies);
  }

  _updateFireflies(dt, state) {
    const visible = state.night * (1 - state.rain * 0.9) * 0.95;
    this.fireflies.material.opacity = Math.max(0, visible);
    if (visible <= 0.01) return;
    const attr = this.fireflies.geometry.attributes.position;
    const arr = attr.array;
    for (let i = 0; i < arr.length; i += 3) {
      const a = this.fireSeed[i], b = this.fireSeed[i + 1], c = this.fireSeed[i + 2];
      arr[i] += Math.sin(this._t * 0.6 + a) * dt * 0.5;
      arr[i + 1] += Math.sin(this._t * 0.9 + b) * dt * 0.28;
      arr[i + 2] += Math.cos(this._t * 0.55 + c) * dt * 0.5;
    }
    attr.needsUpdate = true;
  }

  /* ------------------------------- GOD RAYS ------------------------------- */
  _buildGodRays() {
    const tex = streakTexture();
    this.godRays = new THREE.Group();
    this.godRayMaterials = [];
    for (let i = 0; i < 7; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4 + i * 0.5, 26 + i * 2), mat);
      mesh.rotation.y = (i / 7) * Math.PI * 2;
      mesh.position.set(0, 9, 0);
      this.godRays.add(mesh);
      this.godRayMaterials.push(mat);
    }
    this.godRays.visible = false;
    this.group.add(this.godRays);
  }

  _updateGodRays(state) {
    // berkas cahaya hanya muncul saat langit cukup terbuka
    const amount = state.golden * Math.max(0, 1 - state.overcast * 1.35) * 0.42;
    const visible = amount > 0.02;
    this.godRays.visible = visible;
    if (!visible) return;
    for (let i = 0; i < this.godRayMaterials.length; i++) {
      const m = this.godRayMaterials[i];
      m.opacity = amount * (0.6 + 0.4 * Math.sin(this._t * 0.7 + i));
    }
    // arahkan berkas cahaya mengikuti azimuth matahari
    const az = Math.atan2(state.sunDir.x, state.sunDir.z);
    this.godRays.rotation.y = az;
    this.godRays.position.y = Math.max(0, state.sunDir.y * 12);
  }

  /* ------------------------------- HEAT HAZE ------------------------------- */
  _buildHeatHaze() {
    this.heatHaze = new THREE.Group();
    if (!this.high) {
      this.heatHaze.visible = false;
      this.group.add(this.heatHaze);
      return;
    }
    this.hazeTex = noiseTexture(128);
    this.hazeMats = [];
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.hazeTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(40, 1.5 + i * 0.4), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(0, 0.15 + i * 0.35, -4 - i * 3);
      this.heatHaze.add(mesh);
      this.hazeMats.push(mat);
    }
    this.group.add(this.heatHaze);
  }

  _updateHeatHaze(dt, state) {
    if (!this.high) return;
    const amount = state.daylight * (1 - state.overcast) * (1 - state.rain) * state.heat * 0.09;
    const visible = amount > 0.004;
    this.heatHaze.visible = visible;
    if (!visible) return;
    this.hazeTex.offset.y -= dt * 0.06;
    this.hazeTex.offset.x += dt * 0.015;
    for (const m of this.hazeMats) m.opacity = amount;
  }

  /* --------------------------------- API --------------------------------- */
  update(dt, camera, state) {
    this._t += dt;
    this._updateRain(dt, camera, state.rain);
    this._updateDust(dt, state);
    this._updateFireflies(dt, state);
    this._updateGodRays(state);
    this._updateHeatHaze(dt, state);
  }

  setPreset(preset) {
    this.preset = preset;
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
    });
  }
}
