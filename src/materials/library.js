/* ============================================================================
   Dengkul Mentok GP — FASE 2 · MaterialLibrary
   Membungkus ProceduralPBRGenerator menjadi THREE.Material siap pakai:
   MeshStandardMaterial untuk material umum, MeshPhysicalMaterial untuk kulit
   (sheen + keringat), kaca (transmission/Fresnel), dan oli (iridescence).
   ============================================================================ */
import * as THREE from 'three/webgpu';

/** Urutan material untuk Galeri Uji Material. */
export const GALLERY_ORDER = [
  'asphalt', 'asphalt_white', 'speed_bump', 'paving',
  'skin_sawo', 'skin_dark', 'skin_langsat',
  'cloth_kaos', 'cloth_batik', 'cloth_sarung', 'cloth_training',
  'brick_mossy', 'plaster_cracked', 'paint_pastel',
  'roof_tile', 'roof_metal_rust', 'bike_steel', 'chrome_rim',
  'wood_teak', 'bamboo', 'glass_dirty', 'oil_slick'
];

const KIND_MATERIAL = {
  skin: 'physical',
  cloth: 'physical',
  glass: 'physical',
  oil: 'physical',
  metal: 'standard',
  standard: 'standard'
};

export class MaterialLibrary {
  constructor({ generator, anisotropy = 8 }) {
    this.gen = generator;
    this.anisotropy = anisotropy;
    this.materials = new Map();
  }

  setAnisotropy(value) {
    this.anisotropy = value;
    this.gen.setAnisotropy(value);
  }

  /** Ambil material (dibuat sekali, di-cache per key + opsi). */
  get(key, opts = {}) {
    const cacheKey = `${key}|${JSON.stringify(opts)}`;
    const cached = this.materials.get(cacheKey);
    if (cached) return cached;

    const entry = this.gen.get(key);
    const kind = entry.kind;
    const t = entry.textures;

    const common = {
      map: t.albedo,
      normalMap: t.normal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: t.roughness,
      metalnessMap: t.metalness,
      aoMap: t.ao,
      aoMapIntensity: 0.9,
      bumpMap: t.bump,
      bumpScale: 0.35,
      roughness: 1,
      metalness: 1
    };

    let mat;
    if (KIND_MATERIAL[kind] === 'physical') {
      mat = new THREE.MeshPhysicalMaterial({ ...common, ...(opts.physical || {}) });
      if (kind === 'skin') {
        mat.sheen = 0.3;
        mat.sheenRoughness = 0.7;
        mat.sheenColor = new THREE.Color(0.72, 0.46, 0.34);
        mat.clearcoat = opts.sweat || 0;
        mat.clearcoatRoughness = 0.22;
        mat.roughness = 0.92;
        mat.envMapIntensity = 0.9;
      } else if (kind === 'cloth') {
        mat.sheen = 0.35;
        mat.sheenRoughness = 0.9;
        mat.sheenColor = new THREE.Color(0.6, 0.58, 0.55);
        mat.roughness = 1;
        mat.envMapIntensity = 0.7;
      } else if (kind === 'glass') {
        mat.transmission = opts.transmission !== undefined ? opts.transmission : 0.92;
        mat.thickness = opts.thickness !== undefined ? opts.thickness : 0.35;
        mat.ior = 1.45;
        mat.transparent = true;
        mat.opacity = 1;
        mat.clearcoat = 1;
        mat.clearcoatRoughness = 0.05;
        mat.roughness = 1;
        mat.metalness = 0;
        mat.envMapIntensity = 1.2;
      } else if (kind === 'oil') {
        mat.iridescence = 1;
        mat.iridescenceIOR = 1.35;
        mat.iridescenceThicknessMinimum = 120;
        mat.iridescenceThicknessMaximum = 620;
        mat.roughness = 1;
        mat.metalness = 1;
        mat.envMapIntensity = 1.7;
        mat.clearcoat = 0.6;
        mat.clearcoatRoughness = 0.08;
      }
    } else {
      mat = new THREE.MeshStandardMaterial({ ...common, ...(opts.standard || {}) });
      if (kind === 'metal') mat.envMapIntensity = 1.45;
    }

    mat.userData.dengkul = { key, kind, entry, opts };
    this.materials.set(cacheKey, mat);
    return mat;
  }

  /* ------------------------- HELPER: KILAP KERINGAT ------------------------- */
  /** Tingkatkan wet specular: clearcoat + turunkan roughness sedikit. */
  applySweat(material, amount = 0.45) {
    if (!material) return;
    const a = Math.max(0, Math.min(1, amount));
    material.clearcoat = a * 0.85;
    material.clearcoatRoughness = 0.12 + (1 - a) * 0.25;
    material.sheenRoughness = 0.65 - a * 0.35;
    if (material.userData && material.userData.dengkul) {
      material.userData.dengkul.sweat = a;
    }
    material.needsUpdate = true;
  }

  /* --------------------------- HELPER: NODA DEBU --------------------------- */
  /**
   * Bakar debu (lutut/kaki) ke peta albedo + roughness material lalu refresh
   * teksturnya. Semua nyata di canvas, jadi ikut ter-render di WebGPU/WebGL2.
   */
  applyDust(material, amount = 0.35, seed = 5) {
    const ud = material && material.userData && material.userData.dengkul;
    if (!ud) return;
    const entry = ud.entry;
    const a = Math.max(0, Math.min(1, amount));
    if (a <= 0) return;
    if (entry._dustBaked) return; // sekali tempel saja

    const size = entry.size;
    const albedo = entry.canvases.albedo;
    const rough = entry.canvases.roughness;
    const ctxA = albedo.getContext('2d');
    const ctxR = rough.getContext('2d');

    // Debu di bagian bawah UV (lutut / kaki) dengan gradasi
    const grad = ctxA.createLinearGradient(0, size * 0.45, 0, size);
    grad.addColorStop(0, 'rgba(150,120,90,0)');
    grad.addColorStop(1, `rgba(150,120,90,${0.30 * a})`);
    ctxA.fillStyle = grad;
    ctxA.fillRect(0, size * 0.45, size, size * 0.55);

    let s = seed * 9301 + 49297;
    const rand = () => {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
    const dots = Math.floor(4200 * a);
    for (let i = 0; i < dots; i++) {
      const x = rand() * size;
      const y = size * 0.45 + rand() * size * 0.55;
      const r = rand() * 2.4 + 0.4;
      const alpha = 0.10 + rand() * 0.22 * a;
      ctxA.fillStyle = `rgba(168,136,100,${alpha})`;
      ctxA.beginPath();
      ctxA.arc(x, y, r, 0, Math.PI * 2);
      ctxA.fill();
      // debu membuat permukaan lebih kusam
      ctxR.fillStyle = `rgba(200,200,200,${alpha * 1.4})`;
      ctxR.beginPath();
      ctxR.arc(x, y, r, 0, Math.PI * 2);
      ctxR.fill();
    }

    entry._dustBaked = true;
    this.gen.refresh(ud.key, ['albedo', 'roughness']);
  }

  dispose() {
    for (const [, mat] of this.materials) {
      if (mat && typeof mat.dispose === 'function') mat.dispose();
    }
    this.materials.clear();
  }
}
