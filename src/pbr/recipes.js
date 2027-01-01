/* ============================================================================
   Dengkul Mentok GP — FASE 2 · Resep Material (bagian 1)
   Setiap resep mengisi 4 field permukaan: albedo (r,g,b), roughness, metalness,
   height. Generator lalu menurunkan normal / bump / AO dari height + albedo.
   Semua pola memakai fungsi PERIODIK (integer frequency) → tileable.
   ============================================================================ */
import { clamp01, mix, smoothstep, hash2 } from './noise.js';

const TAU = Math.PI * 2;

/* ------------------------------- 1. KULIT ------------------------------- */
/** Kulit manusia Indonesia: pori halus, variasi warna, kilap minyak lembut. */
export function skin(ctx, p) {
  const base = p.base;
  const pores = ctx.field(96, 2, 0.5, 7);
  const mottle = ctx.field(4, 3, 0.5, 21);
  const blotch = ctx.field(9, 2, 0.45, 55);
  const cells = ctx.vor(56, 13);

  const r0 = base[0], g0 = base[1], b0 = base[2];
  for (let i = 0; i < ctx.n; i++) {
    const pore = Math.max(0, 1 - cells.f1[i] * 3.2);        // 0..1 titik pori
    const m = mottle[i];
    const bl = blotch[i];
    const h = 0.56 + (pores[i] - 0.5) * 0.10 - pore * 0.40;
    ctx.height[i] = h;

    const tone = 0.86 + m * 0.26 + (bl - 0.5) * 0.10;
    const warm = (bl - 0.5) * 0.05;
    const i3 = i * 3;
    ctx.albedo[i3] = clamp01(r0 * tone + warm + pore * 0.03);
    ctx.albedo[i3 + 1] = clamp01(g0 * tone + pore * 0.015);
    ctx.albedo[i3 + 2] = clamp01(b0 * tone - warm * 0.5 + pore * 0.012);

    // Roughness kulit: berminyak di tonjolan, kusam di pori.
    ctx.rough[i] = clamp01(0.58 + (pores[i] - 0.5) * 0.20 + pore * 0.20 + (m - 0.5) * 0.10);
    ctx.metal[i] = 0;
  }
}

/* ------------------------------ 2. KAIN KAOS ------------------------------ */
/** Kaos oblong: anyaman rajut halus + serat kapas. */
export function clothWeave(ctx, p) {
  const base = p.base;
  const weaveFreq = p.weaveFreq || 128;
  const fuzz = ctx.field(24, 3, 0.55, 31);
  const fold = ctx.field(3, 3, 0.5, 71);
  const r0 = base[0], g0 = base[1], b0 = base[2];
  const S = ctx.size;

  for (let i = 0; i < ctx.n; i++) {
    const x = i % S;
    const y = (i / S) | 0;
    const u = x / S;
    const v = y / S;
    const warp = Math.sin(u * TAU * weaveFreq);
    const weft = Math.sin(v * TAU * weaveFreq);
    const weave = warp * weft * 0.5 + 0.5;          // 0..1, periodik
    const h = 0.45 + weave * 0.28 + (fuzz[i] - 0.5) * 0.22;
    ctx.height[i] = h;

    const tone = 0.82 + weave * 0.18 + (fold[i] - 0.5) * 0.16 + (fuzz[i] - 0.5) * 0.10;
    const i3 = i * 3;
    ctx.albedo[i3] = clamp01(r0 * tone);
    ctx.albedo[i3 + 1] = clamp01(g0 * tone);
    ctx.albedo[i3 + 2] = clamp01(b0 * tone);
    ctx.rough[i] = clamp01(0.86 + weave * 0.10 - (fold[i] - 0.5) * 0.10);
    ctx.metal[i] = 0;
  }
}

/* ------------------------------- 3. BATIK ------------------------------- */
/** Batik/daster: motif bunga periodik + retak kerak (crackle) khas batik. */
export function batik(ctx, p) {
  const bg = p.background;
  const motif = p.motif;
  const accent = p.accent || [0.85, 0.78, 0.60];
  const k = p.k || 6;                            // jumlah motif per tile
  const crackle = ctx.vor(28, 91);
  const fuzz = ctx.field(32, 2, 0.5, 17);
  const S = ctx.size;

  for (let i = 0; i < ctx.n; i++) {
    const x = i % S;
    const y = (i / S) | 0;
    const u = x / S;
    const v = y / S;

    // Rosette: dua gelombang periodik ber-interaksi → bentuk bunga.
    const a = Math.sin(TAU * k * u + 2.2 * Math.sin(TAU * k * v));
    const b = Math.sin(TAU * k * v + 2.2 * Math.sin(TAU * k * u));
    const rosette = smoothstep(0.55, 0.95, (a + b) * 0.5 + 0.5);

    // Lingkaran titik (cecek) khas batik
    const dots = smoothstep(0.30, 0.12, crackle.f1[i]);

    // Retak kerak batik
    const crack = smoothstep(0.05, 0.0, crackle.f2[i] - crackle.f1[i]);

    let r = mix(bg[0], motif[0], rosette);
    let g = mix(bg[1], motif[1], rosette);
    let bl = mix(bg[2], motif[2], rosette);
    r = mix(r, accent[0], dots * 0.75);
    g = mix(g, accent[1], dots * 0.75);
    bl = mix(bl, accent[2], dots * 0.75);

    const shade = 0.88 + rosette * 0.12 + (fuzz[i] - 0.5) * 0.08;
    r *= shade; g *= shade; bl *= shade;
    r = mix(r, bg[0] * 0.45, crack * 0.7);
    g = mix(g, bg[1] * 0.45, crack * 0.7);
    bl = mix(bl, bg[2] * 0.45, crack * 0.7);

    const i3 = i * 3;
    ctx.albedo[i3] = clamp01(r);
    ctx.albedo[i3 + 1] = clamp01(g);
    ctx.albedo[i3 + 2] = clamp01(bl);
    ctx.height[i] = 0.5 + rosette * 0.18 + dots * 0.10 - crack * 0.25;
    ctx.rough[i] = clamp01(0.74 + rosette * 0.08 + crack * 0.12);
    ctx.metal[i] = 0;
  }
}

/* ------------------------------- 4. SARUNG ------------------------------- */
/** Sarung kotak-kotak (plaid) tenunan kasar dengan garis terang. */
export function sarung(ctx, p) {
  const a = p.colorA;
  const b = p.colorB;
  const line = p.colorLine || [0.92, 0.88, 0.76];
  const k = p.k || 8;
  const fuzz = ctx.field(48, 2, 0.5, 63);
  const S = ctx.size;

  for (let i = 0; i < ctx.n; i++) {
    const x = i % S;
    const y = (i / S) | 0;
    const u = x / S;
    const v = y / S;

    // Gelombang kotak periodik (band) pada sumbu u dan v
    const bu = smoothstep(0.45, 0.55, Math.sin(TAU * k * u) * 0.5 + 0.5);
    const bv = smoothstep(0.45, 0.55, Math.sin(TAU * k * v) * 0.5 + 0.5);
    const band = Math.max(bu, bv);
    const overlap = bu * bv;

    // Anyaman micro pada arah u/v
    const weave = 0.5 + 0.5 * Math.sin(TAU * 96 * u) * Math.sin(TAU * 96 * v);

    const ln = smoothstep(0.86, 0.97, Math.abs(Math.sin(TAU * k * v)));

    let r = mix(a[0], b[0], band);
    let g = mix(a[1], b[1], band);
    let bl = mix(a[2], b[2], band);
    r = mix(r, b[0] * 0.55, overlap * 0.5);
    g = mix(g, b[1] * 0.55, overlap * 0.5);
    bl = mix(bl, b[2] * 0.55, overlap * 0.5);
    r = mix(r, line[0], ln * 0.8);
    g = mix(g, line[1], ln * 0.8);
    bl = mix(bl, line[2], ln * 0.8);

    const tone = 0.84 + weave * 0.16 + (fuzz[i] - 0.5) * 0.12;
    const i3 = i * 3;
    ctx.albedo[i3] = clamp01(r * tone);
    ctx.albedo[i3 + 1] = clamp01(g * tone);
    ctx.albedo[i3 + 2] = clamp01(bl * tone);
    ctx.height[i] = 0.42 + weave * 0.32 + (fuzz[i] - 0.5) * 0.14;
    ctx.rough[i] = clamp01(0.88 - weave * 0.06);
    ctx.metal[i] = 0;
  }
}

/* --------------------------- 5. CELANA TRAINING --------------------------- */
/** Celana training: bahan sintetis, ada garis strip samping + kilap ringan. */
export function training(ctx, p) {
  const base = p.base;
  const stripe = p.stripe || [0.92, 0.92, 0.94];
  const fuzz = ctx.field(64, 2, 0.5, 37);
  const shrink = ctx.field(5, 3, 0.5, 83);
  const S = ctx.size;
  const r0 = base[0], g0 = base[1], b0 = base[2];

  for (let i = 0; i < ctx.n; i++) {
    const x = i % S;
    const y = (i / S) | 0;
    const u = x / S;
    const v = y / S;

    // Dua strip tipis vertical (seamless karena periodik penuh)
    const s = smoothstep(0.90, 0.98, Math.abs(Math.sin(TAU * 1 * u)));
    // Rib halus horizontal
    const rib = 0.5 + 0.5 * Math.sin(TAU * 128 * v);

    const tone = 0.88 + rib * 0.12 + (shrink[i] - 0.5) * 0.18 + (fuzz[i] - 0.5) * 0.06;
    let r = mix(r0 * tone, stripe[0], s);
    let g = mix(g0 * tone, stripe[1], s);
    let bl = mix(b0 * tone, stripe[2], s);

    const i3 = i * 3;
    ctx.albedo[i3] = clamp01(r);
    ctx.albedo[i3 + 1] = clamp01(g);
    ctx.albedo[i3 + 2] = clamp01(bl);
    ctx.height[i] = 0.5 + rib * 0.16 + (fuzz[i] - 0.5) * 0.10;
    ctx.rough[i] = clamp01(0.58 + rib * 0.12 + (fuzz[i] - 0.5) * 0.2);
    ctx.metal[i] = 0;
  }
}

/* ----------------------------- 6. ASPAL KAMPUNG ----------------------------- */
/** Aspal retak bercabang + pasir + lumut tipis + tambalan beda warna. */
export function asphalt(ctx, p) {
  const agg = ctx.vor(64, 3);          // agregat batu
  const crackA = ctx.vor(7, 5);        // retak besar
  const crackB = ctx.vor(15, 29);      // retak halus
  const patch = ctx.field(3, 3, 0.5, 9);
  const sand = ctx.field(40, 2, 0.5, 44);
  const mossField = ctx.field(6, 3, 0.5, 88);
  const stripe = p.marking || 'none';
  const S = ctx.size;
  // Field aus marka dihitung sekali di luar loop (bukan per piksel).
  const markingWear = stripe === 'none' ? null : ctx.field(12, 2, 0.5, stripe === 'white' ? 101 : 111);

  for (let i = 0; i < ctx.n; i++) {
    const x = i % S;
    const y = (i / S) | 0;
    const u = x / S;
    const v = y / S;

    const grain = agg.f1[i];                       // jarak ke pusat agregat
    const ridgeA = smoothstep(0.055, 0.0, crackA.f2[i] - crackA.f1[i]);
    const ridgeB = smoothstep(0.030, 0.0, crackB.f2[i] - crackB.f1[i]) * 0.6;
    const crack = clamp01(ridgeA + ridgeB);

    const patchT = smoothstep(0.45, 0.62, patch[i]);   // ambang tambalan aspal
    const sandT = smoothstep(0.55, 0.85, sand[i]);

    // Warna dasar aspal (abu kebiruan gelap) + variasi tambalan
    let r = 0.14 + patchT * 0.05;
    let g = 0.135 + patchT * 0.045;
    let b = 0.132 + patchT * 0.04;

    // Butiran agregat
    const grainShade = 0.75 + smoothstep(0.0, 0.35, grain) * 0.5;
    r *= grainShade; g *= grainShade; b *= grainShade;

    // Pasir di sela agregat
    r = mix(r, 0.34, sandT * 0.35);
    g = mix(g, 0.30, sandT * 0.35);
    b = mix(b, 0.25, sandT * 0.35);

    // Retak gelap
    r = mix(r, 0.035, crack * 0.94);
    g = mix(g, 0.030, crack * 0.94);
    b = mix(b, 0.028, crack * 0.94);

    // Lumut tipis di retak
    const moss = crack * smoothstep(0.5, 0.82, mossField[i]);
    r = mix(r, 0.16, moss * 0.8);
    g = mix(g, 0.24, moss * 0.8);
    b = mix(b, 0.10, moss * 0.8);

    // Marka jalan pudar (opsional)
    let marking = 0;
    if (markingWear) {
      const band = smoothstep(0.075, 0.055, Math.abs(v - 0.5));
      const wear = stripe === 'white'
        ? smoothstep(0.35, 0.6, markingWear[i])
        : smoothstep(0.30, 0.62, markingWear[i]);
      marking = band * (1 - wear * 0.85) * 0.85;
    }
    if (marking > 0) {
      const c = stripe === 'white' ? [0.78, 0.77, 0.72] : [0.80, 0.66, 0.20];
      r = mix(r, c[0], marking);
      g = mix(g, c[1], marking);
      b = mix(b, c[2], marking);
    }

    const i3 = i * 3;
    ctx.albedo[i3] = clamp01(r);
    ctx.albedo[i3 + 1] = clamp01(g);
    ctx.albedo[i3 + 2] = clamp01(b);

    ctx.height[i] = clamp01(0.55 + (grain - 0.35) * 0.25 + sandT * 0.06 - crack * 0.45 - marking * 0.02);
    ctx.rough[i] = clamp01(0.90 - patchT * 0.16 + sandT * 0.06 - marking * 0.18 - moss * 0.05);
    ctx.metal[i] = 0;
  }
}

/* ----------------- 7. ASPAL POLISI TIDUR (belang aus) ----------------- */
export function speedBump(ctx, p) {
  asphalt(ctx, { marking: 'none' });
  const wear = ctx.field(4, 3, 0.5, 131);
  const S = ctx.size;
  for (let i = 0; i < ctx.n; i++) {
    const x = i % S;
    const v = ((i / S) | 0) / S;
    const band = Math.abs(Math.sin(TAU * 4 * v));            // belang hitam-kuning
    const isYellow = smoothstep(0.5, 0.62, band);
    const worn = smoothstep(0.35, 0.7, wear[i]);              // aus → aspal kelihatan

    const i3 = i * 3;
    const yR = 0.85, yG = 0.68, yB = 0.12;
    const kR = 0.05, kG = 0.05, kB = 0.05;
    const tR = mix(kR, yR, isYellow);
    const tG = mix(kG, yG, isYellow);
    const tB = mix(kB, yB, isYellow);

    ctx.albedo[i3] = clamp01(mix(ctx.albedo[i3], tR, 1 - worn * 0.9));
    ctx.albedo[i3 + 1] = clamp01(mix(ctx.albedo[i3 + 1], tG, 1 - worn * 0.9));
    ctx.albedo[i3 + 2] = clamp01(mix(ctx.albedo[i3 + 2], tB, 1 - worn * 0.9));
    ctx.rough[i] = clamp01(mix(ctx.rough[i], 0.62, (1 - worn) * 0.6));
    // height: polisi tidur menonjol di tengah (0.5), turun ke tepi
    const hump = Math.sin(Math.PI * v);
    ctx.height[i] = clamp01(ctx.height[i] * 0.55 + hump * 0.45);
  }
}

/* --------------------------- 8. PAVING BLOCK (KONBLOK) --------------------------- */
export function paving(ctx, p) {
  const rows = p.rows || 8;
  const cols = p.cols || 4;
  const jointW = p.joint || 0.055;
  const mossField = ctx.field(5, 3, 0.5, 201);
  const grime = ctx.field(16, 3, 0.5, 211);
  const S = ctx.size;
  const baseA = p.colorA || [0.44, 0.42, 0.40];
  const baseB = p.colorB || [0.36, 0.35, 0.34];

  for (let i = 0; i < ctx.n; i++) {
    const x = i % S;
    const y = (i / S) | 0;
    const u = x / S;
    const v = y / S;

    const gy = v * rows;
    const row = Math.floor(gy);
    const fy = gy - row;

    const gx = u * cols + (row % 2) * 0.5;   // baris ganjil geser setengah → saling mengunci
    const col = Math.floor(gx);
    const fx = gx - col;

    const edge = Math.min(Math.min(fx, 1 - fx), Math.min(fy, 1 - fy));
    const joint = 1 - smoothstep(jointW * 0.45, jointW * 1.35, edge);

    const blockId = hash2(((col % cols) + cols) % cols, ((row % rows) + rows) % rows, 7);
    const blockShade = 0.82 + blockId * 0.36;

    const surf = 0.86 + (grime[i] - 0.5) * 0.22;
    const isB = blockId > 0.62;

    let r = mix(baseA[0], baseB[0], isB ? 1 : 0) * blockShade * surf;
    let g = mix(baseA[1], baseB[1], isB ? 1 : 0) * blockShade * surf;
    let b = mix(baseA[2], baseB[2], isB ? 1 : 0) * blockShade * surf;

    // Nat dalam: gelap + lumut hijau
    const moss = joint * smoothstep(0.45, 0.85, mossField[i]);
    r = mix(r, 0.055, joint * 0.9);
    g = mix(g, 0.055, joint * 0.9);
    b = mix(b, 0.050, joint * 0.9);
    r = mix(r, 0.15, moss * 0.85);
    g = mix(g, 0.27, moss * 0.85);
    b = mix(b, 0.10, moss * 0.85);

    const i3 = i * 3;
    ctx.albedo[i3] = clamp01(r);
    ctx.albedo[i3 + 1] = clamp01(g);
    ctx.albedo[i3 + 2] = clamp01(b);

    // Bevel: permukaan blok tinggi, nat dalam
    const bevel = smoothstep(jointW * 0.5, jointW * 2.2, edge);
    ctx.height[i] = clamp01(0.30 + bevel * 0.62 + (grime[i] - 0.5) * 0.08);
    ctx.rough[i] = clamp01(0.80 - bevel * 0.10 + joint * 0.12 + moss * 0.1);
    ctx.metal[i] = 0;
  }
}

/* --------------------- 9. BATA EKSPOS / DINDING LUMUT --------------------- */
export function brick(ctx, p) {
  const rows = p.rows || 10;
  const cols = p.cols || 4;
  const mortarW = p.mortar || 0.06;
  const mossField = ctx.field(4, 3, 0.5, 301);
  const damp = ctx.field(3, 3, 0.5, 311);
  const grain = ctx.field(48, 3, 0.5, 321);
  const S = ctx.size;

  for (let i = 0; i < ctx.n; i++) {
    const x = i % S;
    const y = (i / S) | 0;
    const u = x / S;
    const v = y / S;

    const gy = v * rows;
    const row = Math.floor(gy);
    const fy = gy - row;
    const gx = u * cols + (row % 2) * 0.5;
    const col = Math.floor(gx);
    const fx = gx - col;

    const edge = Math.min(Math.min(fx, 1 - fx), Math.min(fy, 1 - fy));
    const mortar = 1 - smoothstep(mortarW * 0.4, mortarW * 1.3, edge);
    const id = hash2(((col % cols) + cols) % cols, ((row % rows) + rows) % rows, 17);

    // Bata merah bervariasi
    const t = 0.72 + id * 0.55 + (grain[i] - 0.5) * 0.22;
    let r = clamp01(0.52 * t + id * 0.10);
    let g = clamp01(0.21 * t + id * 0.04);
    let b = clamp01(0.14 * t + id * 0.02);

    // Sisa plester / mortar semen
    const mTone = 0.62 + (grain[i] - 0.5) * 0.25;
    r = mix(r, 0.55 * mTone, mortar);
    g = mix(g, 0.53 * mTone, mortar);
    b = mix(b, 0.49 * mTone, mortar);

    // Lembap + lumut (condong ke bawah: v besar = bawah)
    const dampT = smoothstep(0.42, 0.72, damp[i] * 0.7 + v * 0.45);
    r = mix(r, r * 0.55, dampT * 0.6);
    g = mix(g, g * 0.60, dampT * 0.6);
    b = mix(b, b * 0.55, dampT * 0.6);

    const mossT = smoothstep(0.45, 0.85, mossField[i] * 0.6 + v * 0.55) * (0.55 + mortar * 0.45);
    r = mix(r, 0.14, mossT * 0.85);
    g = mix(g, 0.26, mossT * 0.85);
    b = mix(b, 0.10, mossT * 0.85);

    const i3 = i * 3;
    ctx.albedo[i3] = clamp01(r);
    ctx.albedo[i3 + 1] = clamp01(g);
    ctx.albedo[i3 + 2] = clamp01(b);

    const bevel = smoothstep(mortarW * 0.5, mortarW * 2.2, edge);
    ctx.height[i] = clamp01(0.32 + bevel * 0.55 + (grain[i] - 0.5) * 0.13);
    ctx.rough[i] = clamp01(0.84 + mortar * 0.08 - dampT * 0.16);
    ctx.metal[i] = 0;
  }
}

/* ------------------------- 10. PLESTER SEMEN RETAK ------------------------- */
export function plaster(ctx, p) {
  const crackA = ctx.vor(5, 401);
  const crackB = ctx.vor(13, 411);
  const grain = ctx.field(64, 3, 0.5, 421);
  const stain = ctx.field(4, 3, 0.5, 431);
  const streak = ctx.field(3, 4, 0.5, 441, 1); // memanjang horizontal → noda rembesan
  const base = p.base || [0.62, 0.60, 0.56];
  const S = ctx.size;

  for (let i = 0; i < ctx.n; i++) {
    const v = (((i / S) | 0) / S);
    const ridgeA = smoothstep(0.045, 0.0, crackA.f2[i] - crackA.f1[i]);
    const ridgeB = smoothstep(0.022, 0.0, crackB.f2[i] - crackB.f1[i]) * 0.55;
    const crack = clamp01(ridgeA + ridgeB);

    const t = 0.90 + (grain[i] - 0.5) * 0.22 + (stain[i] - 0.5) * 0.18;
    let r = base[0] * t;
    let g = base[1] * t;
    let b = base[2] * t;

    // Rembesan air ke bawah
    const wet = smoothstep(0.55, 0.9, streak[i] * 0.6 + v * 0.5);
    r = mix(r, r * 0.62, wet * 0.55);
    g = mix(g, g * 0.60, wet * 0.55);
    b = mix(b, b * 0.56, wet * 0.55);

    // Retak gelap
    r = mix(r, 0.10, crack * 0.9);
    g = mix(g, 0.095, crack * 0.9);
    b = mix(b, 0.09, crack * 0.9);

    const i3 = i * 3;
    ctx.albedo[i3] = clamp01(r);
    ctx.albedo[i3 + 1] = clamp01(g);
    ctx.albedo[i3 + 2] = clamp01(b);

    ctx.height[i] = clamp01(0.60 + (grain[i] - 0.5) * 0.20 - crack * 0.50);
    ctx.rough[i] = clamp01(0.86 - wet * 0.22 + crack * 0.06);
    ctx.metal[i] = 0;
  }
}

/* ----------------- 11. CAT PASTEL LAWAS 90-AN (MENGELUPAS) ----------------- */
export function pastelPaint(ctx, p) {
  const base = p.base || [0.72, 0.80, 0.68];
  const peelField = ctx.field(5, 4, 0.55, 501);
  const peelEdge = ctx.vor(11, 511);
  const grain = ctx.field(64, 3, 0.5, 521);
  const damp = ctx.field(3, 3, 0.5, 531);
  const S = ctx.size;

  for (let i = 0; i < ctx.n; i++) {
    const v = (((i / S) | 0) / S);
    const peelMask = smoothstep(0.58, 0.66, peelField[i]);          // area cat mengelupas
    const peelRim = smoothstep(0.10, 0.0, peelEdge.f2[i] - peelEdge.f1[i]);
    const t = 0.92 + (grain[i] - 0.5) * 0.16;

    // Cat pastel (sedikit pudar karena UV)
    const fade = smoothstep(0.3, 0.8, damp[i]);
    let r = base[0] * t;
    let g = base[1] * t;
    let b = base[2] * t;
    r = mix(r, r * 0.90 + 0.04, fade);
    g = mix(g, g * 0.90 + 0.04, fade);
    b = mix(b, b * 0.90 + 0.04, fade);

    // Yang mengelupas: plester abu di bawah cat
    const pl = 0.60 + (grain[i] - 0.5) * 0.25;
    r = mix(r, 0.56 * pl, peelMask);
    g = mix(g, 0.54 * pl, peelMask);
    b = mix(b, 0.50 * pl, peelMask);

    // Tepi kelupas: bayangan tipis
    r = mix(r, 0.22, peelRim * peelMask * 0.55);
    g = mix(g, 0.22, peelRim * peelMask * 0.55);
    b = mix(b, 0.22, peelRim * peelMask * 0.55);

    // Lumut di bagian bawah
    const moss = smoothstep(0.5, 0.9, damp[i] * 0.5 + v * 0.6) * 0.8;
    r = mix(r, 0.14, moss * 0.6);
    g = mix(g, 0.25, moss * 0.6);
    b = mix(b, 0.10, moss * 0.6);

    const i3 = i * 3;
    ctx.albedo[i3] = clamp01(r);
    ctx.albedo[i3 + 1] = clamp01(g);
    ctx.albedo[i3 + 2] = clamp01(b);

    ctx.height[i] = clamp01(0.62 - peelMask * 0.18 - peelRim * peelMask * 0.12 + (grain[i] - 0.5) * 0.08);
    ctx.rough[i] = clamp01(0.62 + peelMask * 0.30 + moss * 0.08);
    ctx.metal[i] = 0;
  }
}

/* -------------------------- 12. GENTENG TANAH LIAT -------------------------- */
export function roofTile(ctx, p) {
  const rows = p.rows || 8;
  const cols = p.cols || 6;
  const mossField = ctx.field(5, 3, 0.5, 601);
  const grain = ctx.field(48, 3, 0.5, 611);
  const S = ctx.size;

  for (let i = 0; i < ctx.n; i++) {
    const x = i % S;
    const y = (i / S) | 0;
    const u = x / S;
    const v = y / S;

    const gx = u * cols;
    const col = Math.floor(gx);
    const fx = gx - col;
    const gy = v * rows;
    const row = Math.floor(gy);
    const fy = gy - row;

    // Genteng plentong: penampang setengah lingkaran sepanjang sumbu v
    const cyl = Math.pow(Math.max(0, Math.sin(Math.PI * fx)), 0.65);
    // Sambungan antar baris (tumpang tindih)
    const overlap = smoothstep(0.0, 0.14, fy);
    const id = hash2(((col % cols) + cols) % cols, ((row % rows) + rows) % rows, 23);

    const tone = 0.72 + id * 0.5 + (grain[i] - 0.5) * 0.16;
    let r = 0.50 * tone;
    let g = 0.24 * tone;
    let b = 0.16 * tone;

    // Lumut di lembah genteng
    const valley = 1 - cyl;
    const moss = smoothstep(0.45, 0.85, mossField[i] * 0.65 + valley * 0.6);
    r = mix(r, 0.17, moss * 0.85);
    g = mix(g, 0.29, moss * 0.85);
    b = mix(b, 0.12, moss * 0.85);

    // Sela antar baris lebih gelap
    r *= 0.55 + overlap * 0.45;
    g *= 0.55 + overlap * 0.45;
    b *= 0.55 + overlap * 0.45;

    const i3 = i * 3;
    ctx.albedo[i3] = clamp01(r);
    ctx.albedo[i3 + 1] = clamp01(g);
    ctx.albedo[i3 + 2] = clamp01(b);

    ctx.height[i] = clamp01(0.30 + cyl * 0.55 + overlap * 0.15);
    ctx.rough[i] = clamp01(0.78 - cyl * 0.10 + moss * 0.14);
    ctx.metal[i] = 0;
  }
}

/* ------------------------- 13. SENG GELOMBANG KARAT ------------------------- */
export function corrugatedRust(ctx, p) {
  const waves = p.waves || 24;
  const rustField = ctx.field(5, 4, 0.55, 701);
  const rustEdge = ctx.vor(16, 711);
  const drip = ctx.field(2, 3, 0.5, 721, 8); // rembesan searah gelombang
  const grain = ctx.field(48, 2, 0.5, 731);
  const S = ctx.size;

  for (let i = 0; i < ctx.n; i++) {
    const x = i % S;
    const u = x / S;
    const wave = Math.sin(TAU * waves * u);      // gelombang lembaran seng

    const rT = smoothstep(0.50, 0.68, rustField[i] * 0.8 + drip[i] * 0.35);
    const rRim = smoothstep(0.09, 0.0, rustEdge.f2[i] - rustEdge.f1[i]);

    // Seng bersih (abu kebiruan) → karat oranye/merah bata
    let r = 0.55 + wave * 0.06 + (grain[i] - 0.5) * 0.10;
    let g = 0.57 + wave * 0.06 + (grain[i] - 0.5) * 0.10;
    let b = 0.58 + wave * 0.06 + (grain[i] - 0.5) * 0.10;
    r = mix(r, 0.46 + grain[i] * 0.18, rT);
    g = mix(g, 0.20 + grain[i] * 0.10, rT);
    b = mix(b, 0.07 + grain[i] * 0.04, rT);
    r = mix(r, 0.28, rRim * rT * 0.7);
    g = mix(g, 0.11, rRim * rT * 0.7);
    b = mix(b, 0.05, rRim * rT * 0.7);

    const i3 = i * 3;
    ctx.albedo[i3] = clamp01(r);
    ctx.albedo[i3 + 1] = clamp01(g);
    ctx.albedo[i3 + 2] = clamp01(b);

    ctx.height[i] = clamp01(0.5 + wave * 0.42 + (grain[i] - 0.5) * 0.06);
    ctx.rough[i] = clamp01(mix(0.34, 0.94, rT) + rRim * 0.05);
    ctx.metal[i] = clamp01(mix(0.92, 0.08, rT));
  }
}

/* -------------- 14. RANGKA BAJA SEPEDA (GORESAN + KARAT LAS) -------------- */
export function paintedSteel(ctx, p) {
  const base = p.base || [0.72, 0.12, 0.10];
  const chipField = ctx.field(7, 4, 0.55, 801);
  const scratch = ctx.vor(30, 811);
  const grain = ctx.field(64, 2, 0.5, 821);
  const rustField = ctx.field(9, 3, 0.5, 831);
  const S = ctx.size;

  for (let i = 0; i < ctx.n; i++) {
    const x = i % S;
    const y = (i / S) | 0;
    const u = x / S;
    const v = y / S;

    // Area las: pita vertikal di dua sisi (meniru sambungan tabung)
    const weldBand = smoothstep(0.035, 0.0, Math.abs(Math.sin(Math.PI * 2 * v))) * 0.9;
    const weldBead = 0.5 + 0.5 * Math.sin(TAU * 64 * v + Math.sin(TAU * 12 * u) * 2.0);

    const scratchLine = smoothstep(0.028, 0.0, scratch.f2[i] - scratch.f1[i]);
    const chip = smoothstep(0.62, 0.72, chipField[i] * 0.8 + scratchLine * 0.3);
    const rust = smoothstep(0.50, 0.80, rustField[i] * 0.55 + weldBand * 0.55 + chip * 0.25);

    const t = 0.92 + (grain[i] - 0.5) * 0.10;
    let r = base[0] * t;
    let g = base[1] * t;
    let b = base[2] * t;

    // Cat terkelupas → baja abu
    r = mix(r, 0.42 + grain[i] * 0.15, chip);
    g = mix(g, 0.44 + grain[i] * 0.15, chip);
    b = mix(b, 0.47 + grain[i] * 0.15, chip);
    // Karat
    r = mix(r, 0.35 + grain[i] * 0.18, rust);
    g = mix(g, 0.16 + grain[i] * 0.08, rust);
    b = mix(b, 0.05 + grain[i] * 0.03, rust);

    const i3 = i * 3;
    ctx.albedo[i3] = clamp01(r);
    ctx.albedo[i3 + 1] = clamp01(g);
    ctx.albedo[i3 + 2] = clamp01(b);

    ctx.height[i] = clamp01(0.55 + weldBand * weldBead * 0.30 - scratchLine * 0.18 - chip * 0.06);
    ctx.rough[i] = clamp01(0.22 + chip * 0.35 + rust * 0.5 + scratchLine * 0.10);
    ctx.metal[i] = clamp01(mix(0.05, 0.95, Math.max(chip, rust * 0.35)));
  }
}

/* --------------------------- 15. VELG KROM REFLEKTIF --------------------------- */
export function chrome(ctx, p) {
  const scratch = ctx.vor(24, 901);
  const smudge = ctx.field(4, 3, 0.5, 911);
  const grain = ctx.field(96, 2, 0.5, 921);
  const S = ctx.size;

  for (let i = 0; i < ctx.n; i++) {
    const x = i % S;
    const y = (i / S) | 0;
    const u = x / S;
    const v = y / S;

    // Goresan halus memutar (mengikuti arah putaran roda)
    const swirl = 0.5 + 0.5 * Math.sin(TAU * (24 * u + 6 * v) + smudge[i] * 4.0);
    const line = smoothstep(0.030, 0.0, scratch.f2[i] - scratch.f1[i]);
    const smear = smoothstep(0.55, 0.85, smudge[i]);

    const tone = 0.94 + (grain[i] - 0.5) * 0.06;
    const i3 = i * 3;
    ctx.albedo[i3] = clamp01(0.88 * tone + swirl * 0.04 - smear * 0.06);
    ctx.albedo[i3 + 1] = clamp01(0.90 * tone + swirl * 0.04 - smear * 0.06);
    ctx.albedo[i3 + 2] = clamp01(0.94 * tone + swirl * 0.04 - smear * 0.05);

    ctx.height[i] = clamp01(0.52 + ((grain[i] - 0.5) * 0.08) - line * 0.24);
    ctx.rough[i] = clamp01(0.05 + line * 0.45 + smear * 0.28 + swirl * 0.03);
    ctx.metal[i] = 1;
  }
}

/* ------------------------------- 16. KAYU JATI ------------------------------- */
export function qualityWood(ctx, p) {
  const base = p.base || [0.36, 0.22, 0.12];
  const rings = p.rings || 14;
  const warp = ctx.field(3, 4, 0.55, 1001);
  const grainFine = ctx.field(64, 2, 0.5, 1011, 8);
  const S = ctx.size;

  for (let i = 0; i < ctx.n; i++) {
    const x = i % S;
    const y = (i / S) | 0;
    const u = x / S;
    const v = y / S;

    const g = Math.sin(TAU * (rings * u + warp[i] * 1.8));
    const line = smoothstep(0.35, 0.95, g * 0.5 + 0.5);
    const fine = grainFine[i];

    const tone = 0.80 + line * 0.32 + (fine - 0.5) * 0.16;
    const i3 = i * 3;
    ctx.albedo[i3] = clamp01(base[0] * tone * 1.15);
    ctx.albedo[i3 + 1] = clamp01(base[1] * tone * 1.10);
    ctx.albedo[i3 + 2] = clamp01(base[2] * tone * 1.00);

    ctx.height[i] = clamp01(0.5 + line * 0.22 + (fine - 0.5) * 0.20);
    ctx.rough[i] = clamp01(0.46 + line * 0.16 + (fine - 0.5) * 0.16);
    ctx.metal[i] = 0;
  }
}

/* ------------------------------- 17. BAMBU BERUAS ------------------------------- */
export function bamboo(ctx, p) {
  const nodesPerTile = p.nodes || 2;
  const base = p.base || [0.52, 0.52, 0.20];
  const fiber = ctx.field(2, 3, 0.5, 1101, 48);
  const grime = ctx.field(6, 3, 0.5, 1111);
  const S = ctx.size;

  for (let i = 0; i < ctx.n; i++) {
    const x = i % S;
    const y = (i / S) | 0;
    const u = x / S;
    const v = y / S;

    // Ruas: node di v kelipatan 1/nodes
    const nv = v * nodesPerTile;
    const nf = nv - Math.floor(nv);
    const node = smoothstep(0.055, 0.0, Math.min(nf, 1 - nf)) * 0.95;
    const ring = Math.exp(-Math.pow((nf - 0.5) * 6, 2));

    const tone = 0.86 + (fiber[i] - 0.5) * 0.20 + (grime[i] - 0.5) * 0.18;
    const i3 = i * 3;
    ctx.albedo[i3] = clamp01(base[0] * tone + node * 0.10);
    ctx.albedo[i3 + 1] = clamp01(base[1] * tone + node * 0.08);
    ctx.albedo[i3 + 2] = clamp01(base[2] * tone + node * 0.04);

    ctx.height[i] = clamp01(0.50 + node * 0.34 + ring * 0.06 + (fiber[i] - 0.5) * 0.10);
    ctx.rough[i] = clamp01(0.28 + node * 0.35 + (grime[i] - 0.5) * 0.14);
    ctx.metal[i] = 0;
  }
}

/* ------------------------ 18. KACA ETALASE BERDEBU SIDIK ------------------------ */
export function glassDirty(ctx, p) {
  const dust = ctx.field(5, 4, 0.55, 1201);
  const finger = ctx.field(9, 3, 0.5, 1211);
  const droplet = ctx.vor(40, 1221);
  const S = ctx.size;

  for (let i = 0; i < ctx.n; i++) {
    const x = i % S;
    const y = (i / S) | 0;
    const u = x / S;
    const v = y / S;

    const d = smoothstep(0.42, 0.82, dust[i]);
    const fp = smoothstep(0.62, 0.88, finger[i]) * 0.7;
    const drop = smoothstep(0.35, 0.12, droplet.f1[i]);
    // Sidik jari: cincin tipis
    const fpRing = smoothstep(0.02, 0.0, Math.abs(droplet.f1[i] - 0.28)) * fp;

    const smudge = clamp01(d * 0.55 + fpRing * 0.6 + drop * 0.35);

    const i3 = i * 3;
    ctx.albedo[i3] = clamp01(0.92 - smudge * 0.14);
    ctx.albedo[i3 + 1] = clamp01(0.95 - smudge * 0.13);
    ctx.albedo[i3 + 2] = clamp01(0.97 - smudge * 0.10);

    ctx.height[i] = clamp01(0.50 + smudge * 0.10 + drop * 0.05);
    ctx.rough[i] = clamp01(0.04 + smudge * 0.55);
    ctx.metal[i] = 0;
  }
}

/* --------------------------- 18b. TANAH & KERIKIL --------------------------- */
export function dirt(ctx, p) {
  const pebble = ctx.vor(40, 1401);
  const clump = ctx.field(9, 3, 0.5, 1411);
  const grain = ctx.field(64, 2, 0.5, 1421);
  const grassPatch = ctx.field(4, 3, 0.5, 1431);
  const S = ctx.size;
  const base = p.base || [0.30, 0.21, 0.13];
  const rubble = !!p.rubble;

  for (let i = 0; i < ctx.n; i++) {
    const peb = smoothstep(0.30, 0.05, pebble.f1[i]);
    const cl = clump[i];
    const gr = grain[i];
    const gPatch = smoothstep(0.62, 0.86, grassPatch[i]);

    const tone = 0.80 + cl * 0.35 + (gr - 0.5) * 0.25;
    let r = base[0] * tone;
    let g = base[1] * tone;
    let b = base[2] * tone;

    // kerikil / batu
    r = mix(r, 0.50 + gr * 0.22, peb * (rubble ? 0.85 : 0.45));
    g = mix(g, 0.47 + gr * 0.20, peb * (rubble ? 0.85 : 0.45));
    b = mix(b, 0.43 + gr * 0.18, peb * (rubble ? 0.85 : 0.45));

    // rumput liar
    r = mix(r, 0.16, gPatch * 0.6);
    g = mix(g, 0.30, gPatch * 0.6);
    b = mix(b, 0.11, gPatch * 0.6);

    const i3 = i * 3;
    ctx.albedo[i3] = clamp01(r);
    ctx.albedo[i3 + 1] = clamp01(g);
    ctx.albedo[i3 + 2] = clamp01(b);
    ctx.height[i] = clamp01(0.5 + peb * (rubble ? 0.30 : 0.16) + (gr - 0.5) * 0.22 + gPatch * 0.08);
    ctx.rough[i] = clamp01(0.88 - peb * 0.12 + gPatch * 0.06);
    ctx.metal[i] = 0;
  }
}

/* --------------------- 19. BERCAK OLI / BENSIN (IRIDESCENT) --------------------- */
export function oilSlick(ctx, p) {
  const swirl = ctx.field(3, 4, 0.55, 1301);
  const swirl2 = ctx.field(6, 3, 0.5, 1311);
  const edge = ctx.vor(9, 1321);
  const grain = ctx.field(48, 2, 0.5, 1331);
  const S = ctx.size;
  const hueShift = p.hueShift || 0;

  for (let i = 0; i < ctx.n; i++) {
    const x = i % S;
    const y = (i / S) | 0;
    const u = x / S;
    const v = y / S;

    // Tiga gelombang periodik bersilangan → pita warna pelangi tipis
    const phase = swirl[i] * 2.6 + swirl2[i] * 1.4 + grain[i] * 0.35;
    const r = 0.5 + 0.5 * Math.sin(TAU * (phase + 0.00 + hueShift));
    const g = 0.5 + 0.5 * Math.sin(TAU * (phase + 0.33 + hueShift));
    const b = 0.5 + 0.5 * Math.sin(TAU * (phase + 0.67 + hueShift));

    // Pola bercak: gelap di tengah, warna di tepi (film interference)
    const rim = smoothstep(0.10, 0.0, edge.f2[i] - edge.f1[i]);
    const film = 1 - smoothstep(0.0, 0.45, edge.f1[i]);

    const i3 = i * 3;
    ctx.albedo[i3] = clamp01(mix(0.05, r, film * 0.9));
    ctx.albedo[i3 + 1] = clamp01(mix(0.05, g, film * 0.9));
    ctx.albedo[i3 + 2] = clamp01(mix(0.06, b, film * 0.9));

    ctx.height[i] = clamp01(0.5 + film * 0.10 - rim * 0.05);
    ctx.rough[i] = clamp01(0.05 + rim * 0.30 + (1 - film) * 0.35);
    ctx.metal[i] = clamp01(0.35 + film * 0.55);
  }
}

