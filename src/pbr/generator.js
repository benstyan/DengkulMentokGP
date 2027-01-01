/* ============================================================================
   Dengkul Mentok GP — FASE 2 · ProceduralPBRGenerator
   Canvas → 6 peta PBR (albedo, normal, roughness, metalness, bump, AO) yang
   SEMUA tileable. Cache per material, resolusi adaptif preset, dispose bersih.

     const gen = new ProceduralPBRGenerator({ presetKey: 'high', anisotropy: 8 });
     const set = gen.get('asphalt');   // { textures: {...}, canvases: {...}, size }
   ============================================================================ */
import * as THREE from 'three/webgpu';
import {
  buildValueField, buildVoronoiField, heightToNormalBytes, heightToAO,
  writeAlbedoBytes, grayFieldToBytes, clamp01
} from './noise.js';
import * as R from './recipes.js';

/* ---------------------------------------------------------------------------
   REGISTRY MATERIAL — semua material PBR yang diminta spesifikasi Fase 2
   kind: 'standard' | 'skin' | 'cloth' | 'glass' | 'oil' | 'metal'
   --------------------------------------------------------------------------- */
export const PBR_MATERIALS = {
  // --- Kulit manusia Indonesia (4 variasi) ---
  skin_sawo:      { label: 'Kulit Sawo Matang',    recipe: R.skin,          params: { base: [0.74, 0.50, 0.34] }, kind: 'skin' },
  skin_warm:      { label: 'Kulit Cokelat Hangat', recipe: R.skin,          params: { base: [0.64, 0.40, 0.26] }, kind: 'skin' },
  skin_langsat:   { label: 'Kulit Kuning Langsat', recipe: R.skin,          params: { base: [0.86, 0.68, 0.51] }, kind: 'skin' },
  skin_dark:      { label: 'Kulit Gelap',          recipe: R.skin,          params: { base: [0.40, 0.26, 0.17] }, kind: 'skin' },

  // --- Kain pakaian ---
  cloth_kaos:     { label: 'Kaos Oblong',      recipe: R.clothWeave, params: { base: [0.86, 0.85, 0.82], weaveFreq: 128 }, kind: 'cloth' },
  cloth_batik:    { label: 'Batik Bunga',      recipe: R.batik,      params: { background: [0.16, 0.20, 0.36], motif: [0.68, 0.46, 0.20], accent: [0.92, 0.86, 0.68], k: 6 }, kind: 'cloth' },
  cloth_sarung:   { label: 'Sarung Kotak',     recipe: R.sarung,     params: { colorA: [0.72, 0.66, 0.52], colorB: [0.22, 0.18, 0.16], colorLine: [0.94, 0.90, 0.78], k: 8 }, kind: 'cloth' },
  cloth_training: { label: 'Celana Training',  recipe: R.training,   params: { base: [0.12, 0.15, 0.30], stripe: [0.92, 0.92, 0.94] }, kind: 'cloth' },

  // --- Jalan kampung ---
  asphalt:          { label: 'Aspal Retak',            recipe: R.asphalt,   params: { marking: 'none' },   kind: 'standard' },
  asphalt_white:    { label: 'Aspal + Marka Putih',    recipe: R.asphalt,   params: { marking: 'white' },  kind: 'standard' },
  asphalt_yellow:   { label: 'Aspal + Marka Kuning',   recipe: R.asphalt,   params: { marking: 'yellow' }, kind: 'standard' },
  speed_bump:       { label: 'Polisi Tidur Aus',       recipe: R.speedBump, params: {},                    kind: 'standard' },
  paving:           { label: 'Paving Konblok',         recipe: R.paving,    params: { rows: 8, cols: 4 },  kind: 'standard' },

  // --- Dinding rumah & pelapukan tropis ---
  brick_mossy:      { label: 'Bata Ekspos Berlumut',   recipe: R.brick,     params: { rows: 10, cols: 4 }, kind: 'standard' },
  plaster_cracked:  { label: 'Plester Semen Retak',    recipe: R.plaster,   params: { base: [0.62, 0.60, 0.56] }, kind: 'standard' },
  paint_pastel:     { label: 'Cat Pastel 90-an',       recipe: R.pastelPaint, params: { base: [0.72, 0.80, 0.68] }, kind: 'standard' },

  // --- Atap & logam ---
  roof_tile:        { label: 'Genteng Tanah Liat',     recipe: R.roofTile,       params: { rows: 8, cols: 6 }, kind: 'standard' },
  roof_metal_rust:  { label: 'Seng Gelombang Karat',   recipe: R.corrugatedRust, params: { waves: 24 },        kind: 'metal' },
  bike_steel:       { label: 'Rangka Baja Sepeda',     recipe: R.paintedSteel,   params: { base: [0.72, 0.12, 0.10] }, kind: 'metal' },
  chrome_rim:       { label: 'Velg Krom',              recipe: R.chrome,         params: {},                   kind: 'metal' },
  wood_teak:        { label: 'Kayu Jati',              recipe: R.qualityWood,    params: { base: [0.36, 0.22, 0.12], rings: 14 }, kind: 'standard' },
  bamboo:           { label: 'Bambu Beruas',           recipe: R.bamboo,         params: { nodes: 2 },         kind: 'standard' },

  // --- Tanah & kerikil (dipakai Fase 4 untuk bahu jalan, kebun, sawah) ---
  dirt:        { label: 'Tanah Kampung',   recipe: R.dirt, params: { base: [0.30, 0.21, 0.13], rubble: false }, kind: 'standard' },
  gravel:      { label: 'Kerikil Bahu Jalan', recipe: R.dirt, params: { base: [0.34, 0.30, 0.25], rubble: true }, kind: 'standard' },

  // --- Kaca & bercak oli ---
  glass_dirty:      { label: 'Kaca Etalase Berdebu',   recipe: R.glassDirty, params: {}, kind: 'glass' },
  oil_slick:        { label: 'Bercak Oli Iridescent',  recipe: R.oilSlick,   params: { hueShift: 0 }, kind: 'oil' }
};

/* ---------------------------------------------------------------------------
   SURFACE CONTEXT — buffer per-piksel yang diisi resep
   --------------------------------------------------------------------------- */
class SurfaceContext {
  constructor(size, seedBase) {
    this.size = size;
    this.n = size * size;
    this.seedBase = seedBase;
    this.albedo = new Float32Array(this.n * 3);
    this.rough = new Float32Array(this.n);
    this.metal = new Float32Array(this.n);
    this.height = new Float32Array(this.n);
    this._fields = new Map();
    this._vors = new Map();
  }

  /** Field FBM periodik (cache per kombinasi parameter). */
  field(freq, octaves = 3, gain = 0.5, seed = 1, freqV) {
    const key = `${freq}|${freqV || freq}|${octaves}|${gain}|${seed}`;
    let f = this._fields.get(key);
    if (!f) {
      f = buildValueField(this.size, freq, octaves, gain, this.seedBase + seed, freqV);
      this._fields.set(key, f);
    }
    return f;
  }

  /** Field Voronoi periodik. */
  vor(cells, seed = 1) {
    const key = `${cells}|${seed}`;
    let v = this._vors.get(key);
    if (!v) {
      v = buildVoronoiField(this.size, cells, this.seedBase + seed);
      this._vors.set(key, v);
    }
    return v;
  }

  /** Lepas cache field setelah resep selesai (hemat memori). */
  release() {
    this._fields.clear();
    this._vors.clear();
  }
}

/* ---------------------------------------------------------------------------
   CANVAS + TEXTURE HELPERS
   --------------------------------------------------------------------------- */
function canvasFromRGBA(bytes, size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx2d = canvas.getContext('2d');
  ctx2d.putImageData(new ImageData(bytes, size, size), 0, 0);
  return canvas;
}

function makeTexture(canvas, { srgb = false, anisotropy = 8 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.channel = 0;
  tex.needsUpdate = true;
  return tex;
}

/* ---------------------------------------------------------------------------
   GENERATOR
   --------------------------------------------------------------------------- */
export class ProceduralPBRGenerator {
  /**
   * @param {object} options
   * @param {(key:'low'|'medium'|'high')=>number} [options.sizeByPreset] 512 / 1024
   * @param {string} [options.presetKey]
   * @param {number} [options.anisotropy]
   */
  constructor(options = {}) {
    this.sizeByPreset = options.sizeByPreset || ((key) => (key === 'high' ? 1024 : 512));
    this.presetKey = options.presetKey || 'medium';
    this.seedBase = options.seedBase || 1337;
    this.maxAnisotropy = options.anisotropy || 8;
    this.cache = new Map();
    this.stats = { built: 0, totalMs: 0 };
  }

  get resolution() {
    return this.sizeByPreset(this.presetKey);
  }

  /** Anisotropi dari renderer: aman untuk WebGPU (capabilities tidak lengkap). */
  setAnisotropy(value) {
    const v = Number(value) || 8;
    this.maxAnisotropy = Math.max(1, Math.min(16, v));
  }

  has(key) {
    return this.cache.has(key);
  }

  /** Ambil set tekstur PBR (build bila belum ada). */
  get(key) {
    let entry = this.cache.get(key);
    if (entry) return entry;

    const spec = PBR_MATERIALS[key];
    if (!spec) throw new Error(`Material PBR tidak dikenal: ${key}`);

    const size = this.resolution;
    const t0 = performance.now();
    const surf = new SurfaceContext(size, this.seedBase);
    spec.recipe(surf, spec.params || {});

    const n = surf.n;
    // Resep menulis albedo secara INTERLEAVED (rgb,rgb,...), sedangkan
    // writeAlbedoBytes menerima 3 bidang terpisah → de-interleave dulu.
    // (Tanpa ini tiap kanal membaca tetangga piksel → tekstur jadi pelangi.)
    const ar = new Float32Array(n), ag = new Float32Array(n), ab = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      ar[i] = surf.albedo[i * 3];
      ag[i] = surf.albedo[i * 3 + 1];
      ab[i] = surf.albedo[i * 3 + 2];
    }
    const albedoCanvas = canvasFromRGBA(writeAlbedoBytes(ar, ag, ab, n), size);
    const roughCanvas = canvasFromRGBA(grayFieldToBytes(surf.rough, n), size);
    const metalCanvas = canvasFromRGBA(grayFieldToBytes(surf.metal, n), size);
    const bumpCanvas = canvasFromRGBA(grayFieldToBytes(surf.height, n), size);
    const normalCanvas = canvasFromRGBA(heightToNormalBytes(surf.height, size, spec.normalStrength || 3.2), size);
    const aoCanvas = canvasFromRGBA(grayFieldToBytes(heightToAO(surf.height, size, spec.aoStrength || 3.0, Math.max(2, Math.round(size / 96))), n), size);

    surf.release();

    entry = {
      key,
      label: spec.label,
      kind: spec.kind,
      size,
      canvases: {
        albedo: albedoCanvas,
        normal: normalCanvas,
        roughness: roughCanvas,
        metalness: metalCanvas,
        bump: bumpCanvas,
        ao: aoCanvas
      },
      textures: {
        albedo: makeTexture(albedoCanvas, { srgb: true, anisotropy: this.maxAnisotropy }),
        normal: makeTexture(normalCanvas, { anisotropy: this.maxAnisotropy }),
        roughness: makeTexture(roughCanvas, { anisotropy: this.maxAnisotropy }),
        metalness: makeTexture(metalCanvas, { anisotropy: this.maxAnisotropy }),
        bump: makeTexture(bumpCanvas, { anisotropy: this.maxAnisotropy }),
        ao: makeTexture(aoCanvas, { anisotropy: this.maxAnisotropy })
      }
    };

    const ms = performance.now() - t0;
    entry.buildMs = ms;
    this.stats.built++;
    this.stats.totalMs += ms;
    this.cache.set(key, entry);
    return entry;
  }

  /** Tandai satu slot tekstur berubah (dipakai setelah menggambar overlay debu). */
  refresh(key, slots = ['albedo', 'roughness']) {
    const entry = this.cache.get(key);
    if (!entry) return;
    for (const slot of slots) {
      const tex = entry.textures[slot];
      if (tex) tex.needsUpdate = true;
    }
  }

  /** Ganti preset → buang semua cache supaya dibangun ulang di resolusi baru. */
  regenerateForPreset(presetKey) {
    if (!presetKey || presetKey === this.presetKey) {
      // tetap paksa bangun ulang bila dipanggil eksplisit
      this.dispose();
      return this.resolution;
    }
    this.presetKey = presetKey;
    this.dispose();
    return this.resolution;
  }

  dispose() {
    for (const [, entry] of this.cache) {
      for (const slot in entry.textures) {
        const tex = entry.textures[slot];
        if (tex && typeof tex.dispose === 'function') tex.dispose();
      }
    }
    this.cache.clear();
    this.stats.built = 0;
    this.stats.totalMs = 0;
  }
}

/** Daftar semua key material PBR (untuk UI/debug). */
export function listPBRMaterials() {
  return Object.keys(PBR_MATERIALS).map((key) => ({ key, label: PBR_MATERIALS[key].label, kind: PBR_MATERIALS[key].kind }));
}

export { clamp01 };
