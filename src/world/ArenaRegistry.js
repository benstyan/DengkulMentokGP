/* ============================================================================
   Dengkul Mentok GP — FASE 11 · ArenaRegistry
   4 arena balapan berbasis konfigurasi. VillageWorldBuilder membaca objek ini
   (trackPoints, zoneStyles, elevation, sky/weather, decor) sehingga arena baru
   bisa ditambah tanpa menyentuh engine.
   ============================================================================ */

/** Sampling Catmull-Rom tertutup 2D untuk preview mini-map & statistik lintasan. */
export function arenaPolyline(arena, count = 160) {
  const pts = arena.trackPoints;
  const n = pts.length;
  const out = [];
  const cr = (a, b, c, d, t) => {
    const t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  };
  for (let i = 0; i < count; i++) {
    const u = (i / count) * n;
    const seg = Math.floor(u) % n;
    const t = u - Math.floor(u);
    const p0 = pts[(seg - 1 + n) % n], p1 = pts[seg % n], p2 = pts[(seg + 1) % n], p3 = pts[(seg + 2) % n];
    out.push([cr(p0[0], p1[0], p2[0], p3[0], t), cr(p0[1], p1[1], p2[1], p3[1], t)]);
  }
  return out;
}

function computeStats(arena) {
  const poly = arenaPolyline(arena, 240);
  let length = 0;
  let turns = 0;
  let prevHeading = null;
  let headingAcc = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    length += Math.hypot(dx, dz);
    const heading = Math.atan2(dz, dx);
    if (prevHeading !== null) {
      let d = heading - prevHeading;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      headingAcc += d;
      if (Math.abs(headingAcc) > 0.95) { turns++; headingAcc = 0; }
    }
    prevHeading = heading;
  }
  return { length: Math.round(length), sharpTurns: turns };
}

const DEFAULT_ZONE_STYLES = {
  start: { surface: 'aspal', mat: 'asphalt', halfWidth: 4.6 },
  permukiman: { surface: 'aspal', mat: 'asphalt', halfWidth: 3.1 },
  gang: { surface: 'paving', mat: 'paving', halfWidth: 1.9 },
  warung: { surface: 'aspal', mat: 'asphalt', halfWidth: 3.6 },
  lapangan: { surface: 'aspal', mat: 'asphalt', halfWidth: 3.0 },
  sawah: { surface: 'tanah', mat: 'dirt', halfWidth: 2.6 },
  jembatan: { surface: 'jembatan', mat: 'plaster_cracked', halfWidth: 2.6 },
  finish: { surface: 'aspal', mat: 'asphalt', halfWidth: 4.6 }
};

export const ARENAS = [
  {
    id: 'gang24',
    name: 'Sirkuit Gang 24 Jam',
    nameEn: '24-Hour Alley Circuit',
    subtitle: 'Loop klasik kampung: gapura, gang paving sempit, jembatan, tikungan Warung Madura.',
    subtitleEn: 'Classic village loop: gate, narrow paving alley, bridge, Warung Madura hairpin.',
    difficulty: 'Sedang', difficultyEn: 'Medium',
    trackPoints: [
      [0, -80], [62, -84], [108, -58], [122, -8], [98, 42],
      [52, 66], [14, 44], [-28, 72], [-88, 64], [-124, 16],
      [-112, -38], [-62, -80]
    ],
    zoneStyles: DEFAULT_ZONE_STYLES,
    elevation: { gentle: 1, bump: 1.25, hill: 0, ground: 1 },
    sky: 'sore', weather: 'cerah',
    decor: 'gang24'
  },
  {
    id: 'sawah',
    name: 'Jalur Pematang Sawah',
    nameEn: 'Rice-Field Ridge Trail',
    subtitle: 'Tanah merah lembap, jembatan bambu sempit, kubangan lumpur, gubuk & orang-orangan.',
    subtitleEn: 'Wet red soil, narrow bamboo bridge, mud puddles, huts and scarecrows.',
    difficulty: 'Mudah', difficultyEn: 'Easy',
    trackPoints: [
      [0, -92], [78, -88], [138, -54], [142, -4], [112, 44],
      [54, 78], [-6, 86], [-62, 90], [-128, 62], [-156, 12],
      [-134, -48], [-76, -86]
    ],
    zoneStyles: {
      start: { surface: 'tanah', mat: 'dirt', halfWidth: 4.2 },
      permukiman: { surface: 'tanah', mat: 'dirt', halfWidth: 3.0 },
      gang: { surface: 'tanah', mat: 'dirt', halfWidth: 1.9 },
      warung: { surface: 'tanah', mat: 'dirt', halfWidth: 3.0 },
      lapangan: { surface: 'tanah', mat: 'dirt', halfWidth: 2.8 },
      sawah: { surface: 'tanah', mat: 'dirt', halfWidth: 2.3 },
      jembatan: { surface: 'jembatan', mat: 'bamboo', halfWidth: 1.9 },
      finish: { surface: 'tanah', mat: 'dirt', halfWidth: 4.2 }
    },
    elevation: { gentle: 0.75, bump: 0.7, hill: 0.35, ground: 0.85 },
    sky: 'pagi', weather: 'cerah',
    decor: 'sawah'
  },
  {
    id: 'pasar',
    name: 'Pasar Pagi & Alun-Alun',
    nameEn: 'Morning Market & Square',
    subtitle: 'Tenda warna-warni, gerobak padat, gang sempit ramai, ubin basah bekas cucian ikan.',
    subtitleEn: 'Colourful tents, crowded carts, busy alleys, wet tiles after the fish wash.',
    difficulty: 'Menantang', difficultyEn: 'Challenging',
    trackPoints: [
      [0, -74], [54, -78], [96, -52], [100, -6], [80, 34],
      [34, 54], [-20, 46], [-46, 8], [-52, -32], [-24, -66]
    ],
    zoneStyles: {
      start: { surface: 'paving', mat: 'paving', halfWidth: 4.0 },
      permukiman: { surface: 'aspal', mat: 'asphalt', halfWidth: 2.8 },
      gang: { surface: 'paving', mat: 'paving', halfWidth: 1.65 },
      warung: { surface: 'paving', mat: 'paving', halfWidth: 3.2 },
      lapangan: { surface: 'paving', mat: 'paving', halfWidth: 2.9 },
      sawah: { surface: 'aspal', mat: 'asphalt', halfWidth: 2.4 },
      jembatan: { surface: 'jembatan', mat: 'plaster_cracked', halfWidth: 2.2 },
      finish: { surface: 'paving', mat: 'paving', halfWidth: 4.0 }
    },
    elevation: { gentle: 0.5, bump: 1.1, hill: 0, ground: 0.75 },
    sky: 'pagi', weather: 'gerimis',
    decor: 'pasar'
  },
  {
    id: 'bukit',
    name: 'Tanjakan Bukit Desa',
    nameEn: 'Village Hill Climb',
    subtitle: 'Naik-turun curam, hairpin berpagar bambu, tebing batu berlumut, panorama kampung.',
    subtitleEn: 'Steep ups and downs, bamboo hairpins, mossy cliffs, village panorama.',
    difficulty: 'Menantang', difficultyEn: 'Challenging',
    trackPoints: [
      [0, -86], [58, -82], [104, -52], [86, -18], [34, -38],
      [-8, -18], [8, 22], [66, 32], [102, 62], [56, 86],
      [-12, 66], [-58, 88], [-124, 54], [-118, -6], [-72, -50]
    ],
    zoneStyles: {
      start: { surface: 'aspal', mat: 'asphalt', halfWidth: 4.0 },
      permukiman: { surface: 'aspal', mat: 'asphalt', halfWidth: 2.8 },
      gang: { surface: 'paving', mat: 'paving', halfWidth: 1.75 },
      warung: { surface: 'aspal', mat: 'asphalt', halfWidth: 3.0 },
      lapangan: { surface: 'aspal', mat: 'asphalt', halfWidth: 2.7 },
      sawah: { surface: 'tanah', mat: 'dirt', halfWidth: 2.3 },
      jembatan: { surface: 'jembatan', mat: 'plaster_cracked', halfWidth: 2.3 },
      finish: { surface: 'aspal', mat: 'asphalt', halfWidth: 4.0 }
    },
    elevation: { gentle: 1.15, bump: 1.35, hill: 2.6, ground: 1.25 },
    sky: 'sore', weather: 'cerah',
    decor: 'bukit'
  }
];

for (const a of ARENAS) {
  a.zoneStyles = Object.assign({}, DEFAULT_ZONE_STYLES, a.zoneStyles || {});
  const st = computeStats(a);
  a.length = st.length;
  a.sharpTurns = st.sharpTurns;
}

export const ARENA_BY_ID = {};
for (const a of ARENAS) ARENA_BY_ID[a.id] = a;

export const DEFAULT_ARENA_ID = 'gang24';
export function getArena(id) { return ARENA_BY_ID[id] || ARENA_BY_ID[DEFAULT_ARENA_ID]; }
