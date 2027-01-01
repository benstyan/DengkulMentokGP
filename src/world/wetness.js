/* ============================================================================
   Dengkul Mentok GP — FASE 3 · Global Wetness Registry
   Material luar ruang (aspal, paving, genteng, dinding, kaca) mendaftarkan diri
   di sini. SkyWeatherIBLManager lalu mengubah albedo (lewat material.color),
   roughness, dan envMapIntensity secara global saat gerimis.
   ============================================================================ */

const registry = new Set();

/** Daftarkan material supaya ikut terkena efek basah. */
export function registerWetMaterial(material) {
  if (!material || material.userData.dengkulWet) return;
  material.userData.dengkulWet = {
    baseColor: material.color ? material.color.clone() : null,
    baseRoughness: material.roughness !== undefined ? material.roughness : 1,
    baseEnv: material.envMapIntensity !== undefined ? material.envMapIntensity : 1,
    baseAo: material.aoMapIntensity !== undefined ? material.aoMapIntensity : 1
  };
  registry.add(material);
}

export function unregisterWetMaterial(material) {
  if (!material) return;
  registry.delete(material);
}

export function clearWetRegistry() {
  registry.clear();
}

export function wetRegistrySize() {
  return registry.size;
}

/**
 * Terapkan tingkat basah global 0..1.
 * - albedo digelapkan (material.color mengalikan map albedo)
 * - roughness diturunkan → permukaan mengilap memantulkan langit & lampu
 * - envMapIntensity dinaikkan → refleksi basah lebih kuat
 */
export function applyWetness(wetness) {
  const w = Math.max(0, Math.min(1, wetness));
  for (const mat of registry) {
    const base = mat.userData.dengkulWet;
    if (!base) continue;

    if (base.baseColor && mat.color) {
      const darken = 1 - 0.42 * w;
      mat.color.setRGB(
        base.baseColor.r * darken,
        base.baseColor.g * darken,
        base.baseColor.b * darken
      );
    }
    if (mat.roughness !== undefined) {
      mat.roughness = base.baseRoughness * (1 - 0.62 * w);
    }
    if (mat.envMapIntensity !== undefined) {
      mat.envMapIntensity = base.baseEnv * (1 + 1.35 * w);
    }
    if (mat.aoMapIntensity !== undefined) {
      mat.aoMapIntensity = base.baseAo * (1 - 0.25 * w);
    }
  }
}
