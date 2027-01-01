/* ============================================================================
   Dengkul Mentok GP — FASE 3 · SkyWeatherIBLManager
   Satu pengelola untuk: siklus waktu 0-24 jam, 3 mode cuaca, sky dome atmosferik
   (pendekatan Rayleigh/Mie), matahari+halo, bulan, bintang, awan berlapis,
   siluet horizon, directional light + shadow, hemisphere light, IBL dinamis
   (PMREM di-throttle), bounce light GI helper, gerimis + Global Wetness,
   genangan beriak, dan partikel udara (lewat AtmosphereFX).

   Semua material memakai MeshBasic/Points standar (tanpa shader khusus) agar
   identik di WebGPURenderer maupun WebGLRenderer.
   ============================================================================ */
import * as THREE from 'three/webgpu';
import { AtmosphereFX } from './atmosphere.js';
import { applyWetness } from './wetness.js';

export const SKY_TIME_PRESETS = { pagi: 6.5, siang: 12.0, sore: 17.25, malam: 21.0 };

export const WEATHERS = {
  cerah: {
    label: 'Cerah', cloudOpacity: 0.24, cloudTint: 1.0, fogDensity: 0.0022, sunStrength: 1.0,
    ambient: 0.55, wetness: 0.0, rain: 0.0, desat: 0.0, skyDim: 1.0, overcast: 0.0
  },
  mendung: {
    label: 'Mendung', cloudOpacity: 0.92, cloudTint: 0.55, fogDensity: 0.0062, sunStrength: 0.30,
    ambient: 0.95, wetness: 0.16, rain: 0.0, desat: 0.55, skyDim: 0.78, overcast: 0.75
  },
  gerimis: {
    label: 'Gerimis', cloudOpacity: 1.0, cloudTint: 0.42, fogDensity: 0.0095, sunStrength: 0.16,
    ambient: 1.15, wetness: 0.88, rain: 1.0, desat: 0.8, skyDim: 0.62, overcast: 0.95
  }
};

/* Keyframe warna langit berdasarkan elevasi matahari (derajat). */
const SKY_KEYS = [
  { e: -90, zenith: [0.010, 0.014, 0.035], horizon: [0.030, 0.038, 0.070], glow: [0.030, 0.040, 0.070] },
  { e: -14, zenith: [0.014, 0.020, 0.050], horizon: [0.070, 0.062, 0.110], glow: [0.120, 0.080, 0.100] },
  { e: -4,  zenith: [0.060, 0.085, 0.230], horizon: [0.440, 0.220, 0.210], glow: [0.850, 0.330, 0.170] },
  { e: 3,   zenith: [0.110, 0.180, 0.420], horizon: [0.960, 0.500, 0.250], glow: [1.000, 0.560, 0.260] },
  { e: 12,  zenith: [0.160, 0.300, 0.640], horizon: [0.820, 0.640, 0.470], glow: [1.000, 0.740, 0.470] },
  { e: 36,  zenith: [0.150, 0.350, 0.760], horizon: [0.620, 0.770, 0.930], glow: [1.000, 0.930, 0.810] },
  { e: 90,  zenith: [0.110, 0.320, 0.820], horizon: [0.560, 0.730, 0.960], glow: [1.000, 0.960, 0.890] }
];

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

function skyColorsForElevation(elevDeg) {
  let a = SKY_KEYS[0];
  let b = SKY_KEYS[SKY_KEYS.length - 1];
  for (let i = 0; i < SKY_KEYS.length - 1; i++) {
    if (elevDeg >= SKY_KEYS[i].e && elevDeg <= SKY_KEYS[i + 1].e) {
      a = SKY_KEYS[i];
      b = SKY_KEYS[i + 1];
      break;
    }
  }
  const t = b.e === a.e ? 0 : clamp01((elevDeg - a.e) / (b.e - a.e));
  const mix3 = (ka, kb) => [lerp(ka[0], kb[0], t), lerp(ka[1], kb[1], t), lerp(ka[2], kb[2], t)];
  return { zenith: mix3(a.zenith, b.zenith), horizon: mix3(a.horizon, b.horizon), glow: mix3(a.glow, b.glow) };
}

/* ------------------------- SKY DOME PAINTER (Rayleigh/Mie approx) ------------------------- */
function paintSkyCanvas(ctx, W, H, sunDir, elevDeg, wx) {
  const img = ctx.createImageData(W, H);
  const d = img.data;
  const col = skyColorsForElevation(elevDeg);
  const desat = wx.desat;
  const dim = wx.skyDim;
  const overcast = wx.overcast;
  const glowBoost = (1 - overcast * 0.9);

  let p = 0;
  for (let y = 0; y < H; y++) {
    const v = (y + 0.5) / H;
    const theta = v * Math.PI;
    const dy = Math.cos(theta);
    const st = Math.sin(theta);
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W;
      const phi = (u - 0.5) * Math.PI * 2;
      const dx = st * Math.cos(phi);
      const dz = st * Math.sin(phi);

      // Rayleigh: biru mendominasi zenith, merah/oranye dekat horizon
      const t = Math.pow(1 - Math.max(0, dy), 2.1);
      let r = col.zenith[0] + (col.horizon[0] - col.zenith[0]) * t;
      let g = col.zenith[1] + (col.horizon[1] - col.zenith[1]) * t;
      let b = col.zenith[2] + (col.horizon[2] - col.zenith[2]) * t;

      // Mie: halo hangat di sekitar piringan matahari
      const sd = Math.max(0, dx * sunDir.x + dy * sunDir.y + dz * sunDir.z);
      const mie = Math.pow(sd, 6) * 0.5 + Math.pow(sd, 40) * 1.0 + Math.pow(sd, 400) * 1.6;
      r += col.glow[0] * mie * glowBoost;
      g += col.glow[1] * mie * glowBoost;
      b += col.glow[2] * mie * glowBoost;

      // Cuaca: desaturasi + redup + selubung kelabu
      const lum = r * 0.2126 + g * 0.7152 + b * 0.0722;
      r = lerp(r, lum, desat);
      g = lerp(g, lum, desat);
      b = lerp(b, lum, desat);
      r *= dim; g *= dim; b *= dim;
      const grey = 0.34 * dim;
      r = lerp(r, grey, overcast * 0.55);
      g = lerp(g, grey * 1.02, overcast * 0.55);
      b = lerp(b, grey * 1.08, overcast * 0.55);

      // dither halus supaya gradasi tidak banding
      const noise = (Math.random() - 0.5) * 0.008;
      d[p++] = clamp01(r + noise) * 255;
      d[p++] = clamp01(g + noise) * 255;
      d[p++] = clamp01(b + noise) * 255;
      d[p++] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/* --------------------------- TEXTURE AWAN & BINTANG --------------------------- */
function cloudTexture(seed, size = 512) {
  const w = size;
  const h = size / 2;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);

  // FBM periodik sederhana di atas grid — tileable di sumbu X
  const rand = (ix, iy) => {
    const n = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const val = (x, y, f) => {
    const fx = x * f, fy = y * f;
    const ix = Math.floor(fx), iy = Math.floor(fy);
    const tx = fx - ix, ty = fy - iy;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const x0 = ((ix % f) + f) % f, x1 = (x0 + 1) % f;
    const y0 = ((iy % f) + f) % f, y1 = (y0 + 1) % f;
    const v00 = rand(x0, y0), v10 = rand(x1, y0), v01 = rand(x0, y1), v11 = rand(x1, y1);
    const aa = lerp(v00, v10, sx), bb = lerp(v01, v11, sx);
    return lerp(aa, bb, sy);
  };

  let p = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w, v = y / h;
      let n = 0.5 * val(u, v, 4) + 0.25 * val(u, v, 8) + 0.15 * val(u, v, 16) + 0.1 * val(u, v, 32);
      // kuadratkan supaya awan punya massa & celah
      let a = clamp01((n - 0.46) * 3.4);
      a = a * a * (3 - 2 * a);
      // memudar ke bawah (dekat horizon) agar tidak seperti selimut datar
      const zenithFade = Math.pow(Math.max(0, 1 - v * 0.85), 0.6);
      img.data[p++] = 255;
      img.data[p++] = 255;
      img.data[p++] = 255;
      img.data[p++] = clamp01(a * zenithFade) * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function radialSpriteTexture(size, stops) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [pos, color] of stops) g.addColorStop(pos, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function moonTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  const r = size * 0.42;
  const g = ctx.createRadialGradient(size / 2 - r * 0.25, size / 2 - r * 0.25, r * 0.1, size / 2, size / 2, r);
  g.addColorStop(0, 'rgba(255,255,248,1)');
  g.addColorStop(0.75, 'rgba(232,236,246,1)');
  g.addColorStop(1, 'rgba(190,200,220,0.85)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
  ctx.fill();
  // kawah
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#9aa4b8';
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = Math.random() * r * 0.62;
    const rr = 3 + Math.random() * 9;
    ctx.beginPath();
    ctx.arc(size / 2 + Math.cos(a) * d, size / 2 + Math.sin(a) * d, rr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // halo
  const halo = ctx.createRadialGradient(size / 2, size / 2, r, size / 2, size / 2, size / 2);
  halo.addColorStop(0, 'rgba(180,205,255,0.35)');
  halo.addColorStop(1, 'rgba(180,205,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function rippleTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  let s = 12345;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  ctx.fillStyle = 'rgba(255,255,255,0)';
  ctx.fillRect(0, 0, size, size);
  ctx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    const cx = rnd() * size;
    const cy = rnd() * size;
    const maxR = 14 + rnd() * 26;
    for (let ring = 1; ring <= 3; ring++) {
      ctx.strokeStyle = `rgba(180,215,255,${0.20 / ring})`;
      ctx.beginPath();
      ctx.arc(cx, cy, (maxR * ring) / 3, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ------------------------------ SILUET HORIZON ------------------------------ */
function makeHorizonBand({ radius, baseHeight, amp, seed, segments = 200 }) {
  const positions = [];
  const indices = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const ridge = 0.55
      + 0.42 * Math.sin(a * 2 + seed)
      + 0.26 * Math.sin(a * 5 + seed * 2.1)
      + 0.16 * Math.sin(a * 11 + seed * 3.7)
      + 0.08 * Math.sin(a * 23 + seed * 5.3);
    const y = baseHeight + amp * Math.max(0, ridge);
    const x = Math.cos(a) * radius;
    const z = Math.sin(a) * radius;
    positions.push(x, -4, z);
    positions.push(x, y, z);
  }
  for (let i = 0; i < segments; i++) {
    const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
    indices.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/* ============================================================================
   SKY WEATHER IBL MANAGER
   ============================================================================ */
export class SkyWeatherIBLManager {
  constructor({ rm, preset, particleBudget = 800 } = {}) {
    this.rm = rm;
    this.preset = preset;
    this.high = preset && preset.key === 'high';

    // --- state waktu & cuaca ---
    this.hour = SKY_TIME_PRESETS.sore;
    this.targetHour = this.hour;
    this.auto = false;
    this.autoSpeed = 24 / 600; // 24 jam penuh dalam 10 menit
    this.weatherName = 'cerah';
    this.wx = { ...WEATHERS.cerah };

    this.wetness = 0;
    this._lastWetnessApplied = -1;
    this._lastPaintHour = -99;
    this._paintTimer = 0;
    this._envTimer = 99;
    this._t = 0;

    this.sunDir = new THREE.Vector3(0.4, 0.35, 0.85).normalize();
    this.moonDir = new THREE.Vector3(-0.4, 0.4, -0.85).normalize();

    this.root = new THREE.Group();
    this.root.name = 'sky-weather-ibl';

    this._buildSky();
    this._buildClouds();
    this._buildHorizon();
    this._buildStars();
    this._buildLights();
    this._buildPuddles();

    this.scene = null;
    this.camera = null;
    this.bounceLights = [];
  }

  /* ------------------------------ SKY DOME ------------------------------ */
  _buildSky() {
    // canvas 256x128 → cukup halus untuk gradasi, murah untuk repaint 12 Hz
    this.skyW = 256;
    this.skyH = 128;
    this.skyCanvas = document.createElement('canvas');
    this.skyCanvas.width = this.skyW;
    this.skyCanvas.height = this.skyH;
    this.skyCtx = this.skyCanvas.getContext('2d');

    this.skyTexture = new THREE.CanvasTexture(this.skyCanvas);
    this.skyTexture.colorSpace = THREE.SRGBColorSpace;
    this.skyTexture.wrapS = THREE.RepeatWrapping;
    this.skyTexture.wrapT = THREE.ClampToEdgeWrapping;
    this.skyTexture.generateMipmaps = true;
    this.skyTexture.minFilter = THREE.LinearMipmapLinearFilter;

    this.domeMat = new THREE.MeshBasicMaterial({
      map: this.skyTexture,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(500, 40, 24), this.domeMat);
    this.dome.renderOrder = -100;
    this.root.add(this.dome);

    // Scene mini untuk PMREM (dome + piringan matahari)
    this.envScene = new THREE.Scene();
    this.envDome = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), this.domeMat);
    this.envScene.add(this.envDome);
    this.envSun = new THREE.Mesh(
      new THREE.SphereGeometry(2.2, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff0d0 })
    );
    this.envScene.add(this.envSun);

    // --- Matahari: inti + halo ---
    this.sunCore = new THREE.Sprite(new THREE.SpriteMaterial({
      map: radialSpriteTexture(128, [
        [0.0, 'rgba(255,255,245,1)'],
        [0.22, 'rgba(255,236,190,0.95)'],
        [0.5, 'rgba(255,190,110,0.35)'],
        [1.0, 'rgba(255,150,60,0)']
      ]),
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false
    }));
    this.sunCore.scale.setScalar(46);
    this.sunCore.renderOrder = -90;
    this.root.add(this.sunCore);

    this.sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: radialSpriteTexture(128, [
        [0.0, 'rgba(255,215,150,0.55)'],
        [0.35, 'rgba(255,170,90,0.20)'],
        [1.0, 'rgba(255,140,60,0)']
      ]),
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false
    }));
    this.sunHalo.scale.setScalar(150);
    this.sunHalo.renderOrder = -91;
    this.root.add(this.sunHalo);

    // --- Bulan ---
    this.moon = new THREE.Sprite(new THREE.SpriteMaterial({
      map: moonTexture(),
      transparent: true, depthWrite: false, depthTest: false, fog: false
    }));
    this.moon.scale.setScalar(34);
    this.moon.renderOrder = -92;
    this.root.add(this.moon);
  }

  /* ------------------------------ AWAN BERLAPIS ------------------------------ */
  _buildClouds() {
    this.cloudLayers = [];
    const defs = [
      { radius: 300, seed: 11, speed: 0.0035, opacity: 1.0, y: 0.0 },
      { radius: 380, seed: 27, speed: -0.0022, opacity: 0.8, y: 0.0 },
      { radius: 460, seed: 43, speed: 0.0016, opacity: 0.55, y: 0.0 }
    ];
    for (const def of defs) {
      const tex = cloudTexture(def.seed);
      const geo = new THREE.SphereGeometry(def.radius, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
        side: THREE.BackSide,
        fog: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = -80;
      this.root.add(mesh);
      this.cloudLayers.push({ mesh, mat, speed: def.speed, baseOpacity: def.opacity });
    }
  }

  /* ------------------------------- HORIZON ------------------------------- */
  _buildHorizon() {
    this.horizonLayers = [];
    const defs = [
      { radius: 265, baseHeight: 2, amp: 11, seed: 1.2, height: 0.0 },
      { radius: 345, baseHeight: 4, amp: 16, seed: 3.4, height: 0.0 },
      { radius: 425, baseHeight: 7, amp: 22, seed: 5.7, height: 0.0 }
    ];
    for (const def of defs) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x1a1410, side: THREE.DoubleSide, depthWrite: false, fog: false
      });
      const mesh = new THREE.Mesh(makeHorizonBand(def), mat);
      mesh.renderOrder = -70;
      this.root.add(mesh);
      this.horizonLayers.push({ mesh, mat, radius: def.radius });
    }
  }

  /* -------------------------------- BINTANG -------------------------------- */
  _buildStars() {
    const count = 1100;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      // sebar di belahan atas
      const u = Math.random();
      const v = Math.random() * 0.85 + 0.05;
      const theta = Math.acos(1 - u * 1.0) ; // 0..pi/2
      const phi = Math.random() * Math.PI * 2;
      const r = 470;
      pos[i * 3] = Math.sin(theta) * Math.cos(phi) * r;
      pos[i * 3 + 1] = Math.abs(Math.cos(theta)) * r * (0.35 + v * 0.65);
      pos[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.starMat = new THREE.PointsMaterial({
      size: 2.6,
      map: radialSpriteTexture(32, [
        [0, 'rgba(255,255,255,1)'],
        [0.4, 'rgba(220,235,255,0.6)'],
        [1, 'rgba(200,220,255,0)']
      ]),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: false,
      fog: false
    });
    this.stars = new THREE.Points(geo, this.starMat);
    this.stars.renderOrder = -95;
    this.root.add(this.stars);
  }

  /* -------------------------------- LAMPU -------------------------------- */
  _buildLights() {
    this.sunLight = new THREE.DirectionalLight(0xfff0d8, 3.0);
    this.sunLight.castShadow = true;
    const sm = (this.preset && this.preset.shadowMapSize) || 1024;
    this.sunLight.shadow.mapSize.set(sm, sm);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 160;
    this.sunLight.shadow.camera.left = -32;
    this.sunLight.shadow.camera.right = 32;
    this.sunLight.shadow.camera.top = 32;
    this.sunLight.shadow.camera.bottom = -32;
    this.sunLight.shadow.bias = -0.0006;      // anti shadow acne
    this.sunLight.shadow.normalBias = 0.022;  // anti peter-panning
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.sunLight.target.position.set(0, 0, 0);
    this.root.add(this.sunLight);
    this.root.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x9fc4ff, 0x3a2317, 0.6);
    this.root.add(this.hemiLight);
  }

  /* ------------------------------- GENANGAN ------------------------------- */
  _buildPuddles() {
    this.puddleGroup = new THREE.Group();
    this.rippleTex = rippleTexture();
    this.puddleMat = new THREE.MeshStandardMaterial({
      color: 0x0b1016,
      map: this.rippleTex,
      roughness: 0.04,
      metalness: 0.72,
      transparent: true,
      opacity: 0,
      envMapIntensity: 2.4,
      depthWrite: false
    });
    const spots = [
      [3.2, -2.4, 2.3], [-4.1, 1.8, 1.7], [1.4, 5.2, 2.8], [-2.6, -5.4, 1.9],
      [6.8, 3.6, 2.6], [-7.4, -3.2, 2.1]
    ];
    for (const [x, z, r] of spots) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24), this.puddleMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.015, z);
      this.puddleGroup.add(m);
    }
    this.puddleGroup.visible = false;
    this.root.add(this.puddleGroup);
  }

  /* ---------------------------- BOUNCE LIGHT GI ---------------------------- */
  /**
   * Helper GI: lampu pantul hangat untuk gang sempit / sekitar Warung Madura.
   * @returns {THREE.PointLight}
   */
  createBounceLight({ position = [0, 1.6, 0], color = 0xff9a4a, intensity = 9, distance = 13, decay = 2 } = {}) {
    const light = new THREE.PointLight(color, intensity, distance, decay);
    light.position.set(position[0], position[1], position[2]);
    light.castShadow = false;
    light.userData.bounceBase = intensity;
    this.root.add(light);
    this.bounceLights.push(light);
    return light;
  }

  /* --------------------------------- ATTACH --------------------------------- */
  attach(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    if (this.root.parent) this.root.parent.remove(this.root);
    scene.add(this.root);
    if (!this.atmo || this.atmo.scene !== scene) {
      if (this.atmo) this.atmo.dispose();
      this.atmo = new AtmosphereFX({
        scene,
        preset: this.preset,
        particleBudget: (this.preset && this.preset.particleBudget) || 800
      });
    }
    // Fog atmosfer: disamakan dengan warna horizon (diperbarui tiap frame)
    this.fog = new THREE.FogExp2(0x6a4a30, 0.0032);
    scene.fog = this.fog;
    if (camera) {
      // 1200 cukup untuk dome (r=500), awan (460) & siluet (430) tanpa
      // mengorbankan presisi depth buffer (mencegah z-fighting jarak jauh).
      camera.far = Math.max(camera.far, 1200);
      camera.updateProjectionMatrix();
    }
  }

  /* ---------------------------------- STATE ---------------------------------- */
  _computeSun() {
    const dayPhase = (this.hour - 6) / 12;           // 0 = 06:00, 1 = 18:00
    const elevRad = Math.sin(Math.PI * dayPhase) * (72 * Math.PI / 180);
    const azim = Math.PI * dayPhase + Math.PI * 0.5;
    const ce = Math.cos(elevRad);
    this.sunDir.set(ce * Math.cos(azim), Math.sin(elevRad), ce * Math.sin(azim)).normalize();
    // bulan kira-kira berseberangan
    this.moonDir.set(-this.sunDir.x, Math.max(0.18, -this.sunDir.y), -this.sunDir.z).normalize();
    const elevDeg = elevRad * 180 / Math.PI;
    return { elevDeg, elevRad, azimuth: azim };
  }

  setHour(hour, instant = false) {
    const h = ((hour % 24) + 24) % 24;
    this.auto = false;
    this.targetHour = h;
    if (instant) this.hour = h;
  }

  setTimePreset(name, instant = false) {
    const h = SKY_TIME_PRESETS[name];
    if (h === undefined) return;
    this.setHour(h, instant);
  }

  setAuto(on) {
    this.auto = !!on;
    if (this.auto) this.targetHour = this.hour;
  }

  setWeather(name) {
    if (!WEATHERS[name]) return;
    this.weatherName = name;
  }

  hourString() {
    const h = Math.floor(this.hour);
    const m = Math.floor((this.hour - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  /* ---------------------------------- UPDATE ---------------------------------- */
  update(dt, camera) {
    if (camera) this.camera = camera;
    this._t += dt;

    // 1) Waktu
    if (this.auto) {
      this.hour = (this.hour + dt * this.autoSpeed) % 24;
      this.targetHour = this.hour;
    } else if (Math.abs(this.targetHour - this.hour) > 0.001) {
      let delta = this.targetHour - this.hour;
      if (delta > 12) delta -= 24;
      else if (delta < -12) delta += 24;
      const step = delta * Math.min(1, dt * 1.6);
      this.hour = ((this.hour + step) % 24 + 24) % 24;
      if (Math.abs(delta) < 0.02) this.hour = this.targetHour;
    }

    // 2) Cuaca (interpolasi mulus)
    const target = WEATHERS[this.weatherName] || WEATHERS.cerah;
    const k = Math.min(1, dt * 1.4);
    for (const key of Object.keys(this.wx)) {
      if (typeof target[key] === 'number') this.wx[key] = lerp(this.wx[key], target[key], k);
    }

    // 3) Matahari
    const { elevDeg } = this._computeSun();
    const daylight = clamp01((elevDeg + 2) / 14);
    const golden = clamp01(1 - Math.abs(elevDeg - 3) / 11);
    const night = clamp01((-elevDeg - 2) / 10);

    // 4) Langit (repaint throttled)
    this._paintTimer += dt;
    const skyChanged = Math.abs(this.hour - this._lastPaintHour) > 0.015 || this._skyWxDirty !== this.weatherName;
    if (skyChanged && this._paintTimer > 0.075) {
      this._paintTimer = 0;
      this._lastPaintHour = this.hour;
      this._skyWxDirty = this.weatherName;
      paintSkyCanvas(this.skyCtx, this.skyW, this.skyH, this.sunDir, elevDeg, this.wx);
      this.skyTexture.needsUpdate = true;
    }

    const col = skyColorsForElevation(elevDeg);
    const horizonRGB = new THREE.Color(col.horizon[0], col.horizon[1], col.horizon[2]);
    const grey = 0.34 * this.wx.skyDim;
    horizonRGB.lerp(new THREE.Color(grey, grey * 1.02, grey * 1.08), this.wx.overcast * 0.55);
    horizonRGB.multiplyScalar(this.wx.skyDim);

    // 5) Benda langit
    const camPos = this.camera ? this.camera.position : new THREE.Vector3();
    const skyPos = (dir, dist) => new THREE.Vector3(
      camPos.x + dir.x * dist, camPos.y + dir.y * dist, camPos.z + dir.z * dist
    );

    this.dome.position.copy(camPos);
    for (const c of this.cloudLayers) c.mesh.position.copy(camPos);
    for (const h of this.horizonLayers) h.mesh.position.set(camPos.x, 0, camPos.z);
    this.stars.position.copy(camPos);
    this.puddleGroup.position.set(camPos.x * 0, 0, 0); // genangan tetap di dunia
    // genangan mengikuti area kamera supaya selalu terlihat
    this.puddleGroup.position.x = Math.round(camPos.x / 10) * 10;
    this.puddleGroup.position.z = Math.round(camPos.z / 10) * 10;

    let sink = 0;
    if (elevDeg > -1) {
      const p = skyPos(this.sunDir, 460);
      this.sunCore.position.copy(p);
      this.sunHalo.position.copy(p);
      sink = 1;
    }
    // saat mendung/gerimis piringan matahari dan halonya hampir hilang
    const sunVisible = sink * clamp01(1 - this.wx.overcast * 1.25);
    this.sunCore.visible = sunVisible > 0.02;
    this.sunHalo.visible = sunVisible > 0.02;
    if (this.sunCore.visible) {
      this.sunCore.material.opacity = clamp01(0.55 + golden * 0.45) * sunVisible;
      this.sunHalo.material.opacity = clamp01(0.25 + golden * 0.55) * sunVisible;
      const warm = new THREE.Color(1, lerp(0.62, 0.95, daylight), lerp(0.34, 0.86, daylight));
      this.sunCore.material.color.copy(warm);
      this.sunHalo.material.color.copy(warm);
      this.sunCore.scale.setScalar(lerp(70, 40, daylight) * (1 + this.wx.overcast * 0.4));
      this.sunHalo.scale.setScalar(lerp(230, 140, daylight));
    }

    this.moon.position.copy(skyPos(this.moonDir, 450));
    this.moon.material.opacity = clamp01(night * (1 - this.wx.overcast * 0.8)) * 0.95;
    this.moon.visible = this.moon.material.opacity > 0.02;
    this.moon.scale.setScalar(30 + (1 - this.wx.overcast) * 8);

    // 6) Bintang
    const starAmount = clamp01(night * 1.15 - 0.1) * (1 - this.wx.overcast * 0.9);
    this.starMat.opacity = starAmount * 0.95;
    this.stars.visible = starAmount > 0.02;

    // 7) Awan
    const cloudLight = new THREE.Color();
    const nightBlue = new THREE.Color(0.16, 0.20, 0.30);
    const dayWhite = new THREE.Color(0.94, 0.95, 0.98);
    const sunsetWarm = new THREE.Color(1.0, 0.52, 0.28);
    cloudLight.copy(nightBlue).lerp(dayWhite, daylight);
    cloudLight.lerp(sunsetWarm, clamp01(golden * 0.9) * (1 - this.wx.overcast * 0.5));
    cloudLight.multiplyScalar(this.wx.cloudTint);

    for (let i = 0; i < this.cloudLayers.length; i++) {
      const layer = this.cloudLayers[i];
      layer.mesh.rotation.y += layer.speed * dt;
      layer.mat.color.copy(cloudLight);
      layer.mat.opacity = clamp01(this.wx.cloudOpacity * layer.baseOpacity);
      layer.mesh.visible = layer.mat.opacity > 0.02;
    }

    // 8) Siluet horizon
    for (let i = 0; i < this.horizonLayers.length; i++) {
      const layer = this.horizonLayers[i];
      const haze = 0.35 + i * 0.28; // lapisan jauh lebih pucat karena kabut
      const c = horizonRGB.clone().multiplyScalar(lerp(0.22, 0.75, haze));
      layer.mat.color.copy(c);
    }

    // 9) Fog
    if (this.fog) {
      this.fog.color.copy(horizonRGB);
      this.fog.density = this.wx.fogDensity + (1 - daylight) * 0.0008;
    }

    // 10) Lampu utama (matahari atau bulan)
    const sunStrength = this.wx.sunStrength;
    const isDay = elevDeg > 0;
    const lightDir = isDay ? this.sunDir : this.moonDir;
    const lightColor = isDay
      ? new THREE.Color(1, lerp(0.58, 0.96, daylight), lerp(0.34, 0.88, daylight))
      : new THREE.Color(0.62, 0.74, 1.0);
    const lightIntensity = isDay
      ? (0.25 + 3.2 * Math.pow(clamp01(Math.sin(Math.max(0.02, elevDeg * Math.PI / 180))), 0.6)) * sunStrength
      : 0.42 * night * (1 - this.wx.overcast * 0.6);

    this.sunLight.color.copy(lightColor);
    this.sunLight.intensity = Math.max(0.02, lightIntensity);
    const ld = 60;
    this.sunLight.position.set(lightDir.x * ld, Math.max(6, lightDir.y * ld), lightDir.z * ld);
    this.sunLight.target.position.set(0, 0, 0);
    this.sunLight.target.updateMatrixWorld();
    this.sunLight.castShadow = lightIntensity > 0.12;

    // 11) Hemisphere
    this.hemiLight.color.setRGB(col.zenith[0] * 1.4 + 0.05, col.zenith[1] * 1.4 + 0.05, col.zenith[2] * 1.4 + 0.06);
    this.hemiLight.groundColor.setRGB(0.23 * daylight + 0.04, 0.14 * daylight + 0.03, 0.09 * daylight + 0.02);
    this.hemiLight.intensity = (0.30 + this.wx.ambient * 0.55) * (0.25 + daylight * 0.85);

    // 12) Bounce light GI berdenyut halus
    for (const bl of this.bounceLights) {
      const base = bl.userData.bounceBase || 8;
      bl.intensity = base * (0.55 + 0.45 * night + 0.1 * this.wx.overcast);
    }

    // 13) Basah global + genangan
    this.wetness = this.wx.wetness;
    if (Math.abs(this.wetness - this._lastWetnessApplied) > 0.01) {
      this._lastWetnessApplied = this.wetness;
      applyWetness(this.wetness);
    }
    this.puddleGroup.visible = this.wetness > 0.05;
    if (this.puddleGroup.visible) {
      this.puddleMat.opacity = clamp01(this.wetness * 1.05) * 0.85;
      this.rippleTex.offset.x = (this.rippleTex.offset.x + dt * 0.035) % 1;
      this.rippleTex.offset.y = (this.rippleTex.offset.y + dt * 0.02) % 1;
    }

    // 14) IBL dinamis (throttled)
    this._envTimer += dt;
    if (this.scene && this._envTimer > 1.4) {
      this._envTimer = 0;
      this._refreshEnvironment();
    }

    // 15) Partikel & efek udara
    if (this.atmo) {
      this.atmo.update(dt, this.camera || camPos, {
        sunDir: this.sunDir,
        elevation: elevDeg,
        daylight,
        golden,
        night,
        rain: this.wx.rain,
        overcast: this.wx.overcast,
        heat: clamp01((elevDeg - 30) / 30) * (1 - this.wx.overcast)
      });
    }
  }

  /* ------------------------------ PMREM / IBL ------------------------------ */
  _refreshEnvironment() {
    try {
      const PMREM = (this.rm && this.rm.classicModule && this.rm.classicModule.PMREMGenerator)
        || THREE.PMREMGenerator;
      if (!this.pmrem) this.pmrem = new PMREM(this.rm.renderer);

      // piringan matahari virtual untuk highlight spekular logam/kaca
      const envSunPos = this.envSun;
      envSunPos.position.copy(this.sunDir).multiplyScalar(40);
      envSunPos.visible = this.sunDir.y > -0.05;
      envSunPos.material.color.setRGB(1, lerp(0.6, 0.96, clamp01((this.sunDir.y + 0.1) / 0.4)), lerp(0.38, 0.9, clamp01((this.sunDir.y + 0.1) / 0.4)));

      const rt = this.pmrem.fromScene(this.envScene, 0.03);
      if (this.envRT) this.envRT.dispose();
      this.envRT = rt;
      this.scene.environment = rt.texture;
      this.scene.environmentIntensity = 0.35 + 0.75 * clamp01((this.sunDir.y + 0.15) * 3) * (1 - this.wx.overcast * 0.35);
    } catch (err) {
      console.warn('[SkyWeatherIBL] PMREM dilewati:', err.message);
    }
  }

  /* --------------------------------- DISPOSE --------------------------------- */
  dispose() {
    if (this.atmo) this.atmo.dispose();
    if (this.envRT) this.envRT.dispose();
    if (this.pmrem && typeof this.pmrem.dispose === 'function') this.pmrem.dispose();
    this.root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (o.material.map && o.material.map !== this.skyTexture) o.material.map.dispose();
        o.material.dispose();
      }
    });
    if (this.skyTexture) this.skyTexture.dispose();
    if (this.rippleTex) this.rippleTex.dispose();
    if (this.root.parent) this.root.parent.remove(this.root);
  }
}
