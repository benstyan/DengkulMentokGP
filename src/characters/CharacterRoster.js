/* ============================================================================
   Dengkul Mentok GP — FASE 11 · CharacterRoster
   6 karakter unik dengan statistik seimbang (Top Speed / Akselerasi /
   Keseimbangan / Boost), konfigurasi rig PBR, aksesori, dan suara klakson khas.
   Dipakai oleh: menu pemilihan karakter, split-screen, gamepad, dan HP QR.
   ============================================================================ */

export const CHARACTER_ROSTER = [
  {
    id: 'pakrt',
    name: 'Pak RT Perut Buncit',
    nameEn: 'Neighbourhood Chief',
    tagline: 'Keseimbangan kuat, perut jadi penyeimbang. Klakson ting-tong berat!',
    taglineEn: 'Rock-solid balance, belly for ballast. Heavy ting-tong horn!',
    difficulty: 'Mudah',
    stats: { topSpeed: 3, accel: 3, balance: 5, boost: 3 },
    horn: 'tingtong',
    cfg: {
      skin: 'skin_sawo', shirt: 'batik', bottom: 'sarung', hat: 'peci', hatColor: 0x171717,
      frameColor: 0x2f6b3d, basket: false, basketType: 'plastik', tassels: false,
      trainingWheels: false, sandal: 0x3d2a1c, bodyScale: 1.18, mustache: true, belly: true
    }
  },
  {
    id: 'kangwarung',
    name: 'Kang Warung',
    nameEn: 'Warung Guy',
    tagline: 'Kaos oblong + handuk di pundak. Akselerasi kilat, keranjang penuh es teh!',
    taglineEn: 'Plain tee and shoulder towel. Blistering acceleration, basket full of iced tea!',
    difficulty: 'Sedang',
    stats: { topSpeed: 3, accel: 5, balance: 3, boost: 3 },
    horn: 'esteh',
    cfg: {
      skin: 'skin_langsat', shirt: 'kaos', bottom: 'pendek', hat: 'none', hatColor: 0x2f7ad0,
      frameColor: 0xb5532a, basket: true, basketType: 'plastik', tassels: false,
      trainingWheels: false, sandal: 0xd94f3a, towel: true, basketItemsEsteh: true
    }
  },
  {
    id: 'masojek',
    name: 'Mas Ojek Kampung',
    nameEn: 'Village Ride-Hail',
    tagline: 'Helm setengah pudar & sarung tangan. Top speed tinggi, stabil di tikungan.',
    taglineEn: 'Faded half-helmet and gloves. High top speed, steady through corners.',
    difficulty: 'Sedang',
    stats: { topSpeed: 5, accel: 3, balance: 4, boost: 2 },
    horn: 'ojek',
    cfg: {
      skin: 'skin_langsat', shirt: 'jersey', bottom: 'pendek', hat: 'helm', hatColor: 0x70757c,
      frameColor: 0x232b36, basket: false, basketType: 'plastik', tassels: false,
      trainingWheels: false, sandal: 0x1f1f24, gloves: true
    }
  },
  {
    id: 'buibu',
    name: 'Bu Ibu Daster',
    nameEn: 'Aunty in Daster',
    tagline: 'Daster batik & tas belanja. Lincah di gang sempit, boost lebih awet.',
    taglineEn: 'Batik house-dress and shopping bag. Nimble in alleys, longer boost.',
    difficulty: 'Mudah',
    stats: { topSpeed: 2, accel: 4, balance: 5, boost: 4 },
    horn: 'ibu',
    cfg: {
      skin: 'skin_sawo', shirt: 'batik', bottom: 'sarung', hat: 'hijab', hatColor: 0x2f7f6a,
      frameColor: 0x8a3a6a, basket: true, basketType: 'rotan', tassels: false,
      trainingWheels: false, sandal: 0x7a3a6a, shoppingBag: true
    }
  },
  {
    id: 'remaja',
    name: 'Remaja Skena Kampung',
    nameEn: 'Village Scene Kid',
    tagline: 'Jersey cerah, topi terbalik, kacamata hitam. Sprint kencang + rumbai warna!',
    taglineEn: 'Bright jersey, backwards cap, shades. Fast sprints and rainbow tassels!',
    difficulty: 'Menantang',
    stats: { topSpeed: 4, accel: 5, balance: 3, boost: 3 },
    horn: 'skena',
    cfg: {
      skin: 'skin_langsat', shirt: 'jersey', bottom: 'pendek', hat: 'topi', hatColor: 0xff5a2a,
      frameColor: 0xff8a2b, basket: false, basketType: 'plastik', tassels: true,
      trainingWheels: false, sandal: 0x2f7ad0, sunglasses: true, hatBack: true
    }
  },
  {
    id: 'kakek',
    name: 'Kakek Legenda',
    nameEn: 'Legendary Grandpa',
    tagline: 'Capai, kumis beruban, goyang paling lucu — tapi tahan mental di polisi tidur.',
    taglineEn: 'Caping hat, grey moustache, funniest wobble — but tough over speed bumps.',
    difficulty: 'Menantang',
    stats: { topSpeed: 2, accel: 2, balance: 4, boost: 5 },
    horn: 'kakek',
    cfg: {
      skin: 'skin_sawo', shirt: 'kaos', bottom: 'sarung', hat: 'caping', hatColor: 0xb99a5e,
      frameColor: 0x5a4a3a, basket: true, basketType: 'rotan', tassels: false,
      trainingWheels: false, sandal: 0x4b3828, greyHair: true, mustache: true, bodyScale: 0.94
    }
  }
];

export const CHARACTER_BY_ID = {};
for (const c of CHARACTER_ROSTER) CHARACTER_BY_ID[c.id] = c;

export const DEFAULT_CHARACTER_ID = 'pakrt';

/** Pengali statistik yang seimbang untuk gameplay (bukan angka mentah 1–5). */
export function characterModifiers(character) {
  const c = character || CHARACTER_BY_ID[DEFAULT_CHARACTER_ID];
  const s = c.stats || { topSpeed: 3, accel: 3, balance: 3, boost: 3 };
  return {
    speedMult: 0.94 + s.topSpeed * 0.025,          // 0.965 – 1.065
    accelMult: 0.82 + s.accel * 0.065,             // 0.885 – 1.145
    balanceMult: 0.86 + s.balance * 0.058,         // 0.918 – 1.15
    boostPower: 0.92 + s.boost * 0.028,            // 0.948 – 1.06
    boostDrain: 1.10 - s.boost * 0.04,             // 1.02 – 0.90 (makin kecil makin awet)
    wobble: 1.26 - s.balance * 0.09,               // makin seimbang, makin minim goyang
    stunMult: c.id === 'kakek' ? 0.72 : 1.0        // Kakek tahan mental
  };
}

/** Nama karakter sesuai bahasa UI. */
export function characterName(character, lang = 'id') {
  if (!character) return '';
  return lang === 'en' ? (character.nameEn || character.name) : character.name;
}

/** Tagline karakter sesuai bahasa UI. */
export function characterTagline(character, lang = 'id') {
  if (!character) return '';
  return lang === 'en' ? (character.taglineEn || character.tagline) : character.tagline;
}
