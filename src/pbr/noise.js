/* ============================================================================
   Dengkul Mentok GP — FASE 2 · Tileable Noise Engine
   Semua noise di sini PERIODIK: memanggilnya dengan x,y di [0,1) lalu di-tile
   berapapun kali tetap nyambung tanpa garis sambungan (seamless).
   Teknik: lattice index di-modulo `freq` (integer), jadi tepi kanan menyambung
   ke tepi kiri dan tepi bawah menyambung ke tepi atas.
   ============================================================================ */

/** Hash integer 2D deterministik → [0,1). Cepat, tanpa alokasi objek. */
export function hash2(ix, iy, seed) {
  let h = (ix * 374761393 + iy * 668265263 + seed * 2147483647) | 0;
  h = (h ^ (h >>> 13)) | 0;
  h = (h * 1274126177) | 0;
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const mix = (a, b, t) => a + (b - a) * t;
export const smoothstep = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0 || 1e-6));
  return t * t * (3 - 2 * t);
};

/** Value noise periodik. freqU/freqV harus bilangan bulat (jumlah sel per tile). */
export function valueTileable(x, y, freqU, freqV, seed) {
  const fx = x * freqU;
  const fy = y * freqV;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);

  const x0 = ((ix % freqU) + freqU) % freqU;
  const x1 = (x0 + 1) % freqU;
  const y0 = ((iy % freqV) + freqV) % freqV;
  const y1 = (y0 + 1) % freqV;

  const v00 = hash2(x0, y0, seed);
  const v10 = hash2(x1, y0, seed);
  const v01 = hash2(x0, y1, seed);
  const v11 = hash2(x1, y1, seed);

  const a = v00 + (v10 - v00) * sx;
  const b = v01 + (v11 - v01) * sx;
  return a + (b - a) * sy;
}

/** FBM periodik: tiap oktaf melipatgandakan freq (tetap integer) → tetap seamless. */
export function fbmTileable(x, y, freqU, freqV, octaves, gain, seed) {
  let amp = 1;
  let sum = 0;
  let norm = 0;
  let fu = freqU;
  let fv = freqV;
  for (let o = 0; o < octaves; o++) {
    sum += valueTileable(x, y, fu, fv, seed + o * 101) * amp;
    norm += amp;
    amp *= gain;
    fu *= 2;
    fv *= 2;
  }
  return sum / norm;
}

/** Voronoi/Worley periodik. `cells` = jumlah sel per tile (integer). */
const _vor = { f1: 0, f2: 0, id: 0 };
export function voronoiTileable(x, y, cells, seed) {
  const fx = x * cells;
  const fy = y * cells;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);

  let f1 = 1e9;
  let f2 = 1e9;
  let id = 0;

  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const cx = ix + ox;
      const cy = iy + oy;
      const wx = ((cx % cells) + cells) % cells;
      const wy = ((cy % cells) + cells) % cells;
      const jx = hash2(wx, wy, seed);
      const jy = hash2(wx, wy, seed + 7);
      const px = cx + jx;
      const py = cy + jy;
      const dx = px - fx;
      const dy = py - fy;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        id = hash2(wx, wy, seed + 31);
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  _vor.f1 = f1;
  _vor.f2 = f2;
  _vor.id = id;
  return _vor;
}

/* ---------------------------------------------------------------------------
   FIELD BUILDERS — hasilnya Float32Array(size*size) isi 0..1, siap dipakai
   recipe per-piksel (akses array jauh lebih murah daripada hitung ulang).
   --------------------------------------------------------------------------- */

export function buildValueField(size, freq, octaves, gain, seed, freqV) {
  const out = new Float32Array(size * size);
  const fv = freqV || freq;
  const inv = 1 / size;
  let i = 0;
  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) * inv;
    for (let x = 0; x < size; x++) {
      out[i++] = fbmTileable((x + 0.5) * inv, v, freq, fv, octaves, gain, seed);
    }
  }
  return out;
}

export function buildVoronoiField(size, cells, seed) {
  const n = size * size;
  const f1 = new Float32Array(n);
  const f2 = new Float32Array(n);
  const id = new Float32Array(n);
  const inv = 1 / size;
  let i = 0;
  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) * inv;
    for (let x = 0; x < size; x++) {
      const c = voronoiTileable((x + 0.5) * inv, v, cells, seed);
      f1[i] = c.f1;
      f2[i] = c.f2;
      id[i] = c.id;
      i++;
    }
  }
  return { f1, f2, id };
}

/* ---------------------------------------------------------------------------
   HEIGHT → NORMAL (Sobel, wrap-around supaya seamless) & HEIGHT → AO
   --------------------------------------------------------------------------- */

export function heightToNormalBytes(height, size, strength, out) {
  const bytes = out || new Uint8ClampedArray(size * size * 4);
  const wrap = (v, m) => (v < 0 ? m - 1 : v >= m ? 0 : v);
  let o = 0;
  for (let y = 0; y < size; y++) {
    const ym = wrap(y - 1, size) * size;
    const yp = wrap(y + 1, size) * size;
    const y0 = y * size;
    for (let x = 0; x < size; x++) {
      const xm = wrap(x - 1, size);
      const xp = wrap(x + 1, size);
      const hL = height[y0 + xm];
      const hR = height[y0 + xp];
      const hU = height[ym + x];
      const hD = height[yp + x];
      // Sobel 3x3 ringkas
      const dX = (hR - hL) * strength;
      const dY = (hD - hU) * strength;
      let nx = -dX;
      let ny = -dY;
      let nz = 1;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= len; ny /= len; nz /= len;
      bytes[o++] = (nx * 0.5 + 0.5) * 255;
      bytes[o++] = (ny * 0.5 + 0.5) * 255;
      bytes[o++] = (nz * 0.5 + 0.5) * 255;
      bytes[o++] = 255;
    }
  }
  return bytes;
}

const AO_DIRS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [0.7071, 0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, -0.7071]
];

export function heightToAO(height, size, strength, radius) {
  const out = new Float32Array(size * size);
  const r = Math.max(1, Math.round(radius));
  const wrap = (v, m) => (v < 0 ? v + m : v >= m ? v - m : v);
  let i = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const h = height[i];
      let occ = 0;
      for (let d = 0; d < 8; d++) {
        const dx = AO_DIRS[d][0] * r;
        const dy = AO_DIRS[d][1] * r;
        const sx = wrap(Math.round(x + dx), size);
        const sy = wrap(Math.round(y + dy), size);
        const sample = height[sy * size + sx];
        occ += Math.max(0, h - sample); // tetangga lebih rendah → tidak teroklusi
        occ += Math.max(0, sample - h) * 0.35; // tetangga lebih tinggi → bayangan
      }
      out[i] = clamp01(1 - (occ / 8) * strength);
      i++;
    }
  }
  return out;
}

/* ---------------------------------------------------------------------------
   WRITE HELPERS — Float32Array (0..1) → Uint8ClampedArray RGBA untuk canvas
   --------------------------------------------------------------------------- */

export function writeAlbedoBytes(r, g, b, n, out) {
  const bytes = out || new Uint8ClampedArray(n * 4);
  let o = 0;
  for (let i = 0; i < n; i++) {
    bytes[o++] = r[i] * 255;
    bytes[o++] = g[i] * 255;
    bytes[o++] = b[i] * 255;
    bytes[o++] = 255;
  }
  return bytes;
}

export function grayFieldToBytes(field, n, out, scale = 1, bias = 0) {
  const bytes = out || new Uint8ClampedArray(n * 4);
  let o = 0;
  for (let i = 0; i < n; i++) {
    const v = clamp01(field[i] * scale + bias) * 255;
    bytes[o++] = v;
    bytes[o++] = v;
    bytes[o++] = v;
    bytes[o++] = 255;
  }
  return bytes;
}
