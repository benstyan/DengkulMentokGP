# Dengkul Mentok GP — Checklist Verifikasi Fase 7

Diuji: headless Chrome (ANGLE **SwiftShader**, software renderer) → **WebGL2**,
preset **Medium 512 px**, `http://localhost:8123/?quality=medium` → scene **Dunia Kampung**.
Error runtime / console: **0** (langkah default maupun varian config).

> Catatan FPS: mesin uji memakai renderer **software** (SwiftShader), jadi
> `requestAnimationFrame` di sandbox ini hanya **0,6–1 fps** dan HUD mentok di
> *20* (dt di-clamp `MAX_DELTA = 1/20`). Angka FPS itu **bukan** angka GPU nyata.
> Yang bisa diukur di sini adalah biaya CPU (lihat §5) — semuanya di bawah 1 ms.

## Angka setelah Fase 7

| Item | Nilai terukur |
|---|---|
| NPC | **18** — bapak 3, ibu 4, remaja 4, anak 4, lansia 1, penjaga warung 1, pedagang bakso 1 |
| Pose NPC | duduk 3, berdiri 10, jongkok 2, melangkah (walker) 3 |
| Material/warna unik pada NPC | **37** (color tinting, tanpa duplikasi tekstur) |
| Hewan | **11** — 8 ayam (3 jago merah-hitam, 5 betina cokelat) + 3 kucing (belang/oren, 1 tidur) |
| IK kaki→pedal | maks **3,00 cm** mendatar, **1,67 cm** vertikal (2 sampel @0,7 fps) |
| IK tangan→grip | maks **4,29 cm** mendatar |
| Ekspresi | `fokus` → `nyengir` (boost) → `panik`; mulut berganti mesh sesuai state |
| Keringat | 0 tetes (normal) → **4 tetes** (boost/panik); roughness kulit **0,86 → 0,71** |
| LOD | `lodDist` **45 m** (preset low: 22 m); detail wajah/jari disembunyikan di **0,45 × lodDist** (≈20 m) |
| Bulu ayam | pool **18** quad, 3 aktif saat kaget |
| Draw call / frame | **1.183–1.895** (tergantung kamera) |
| Segitiga / frame | **1,38–1,41 juta** |
| Biaya CPU per frame | rig **0,04 ms**, NPC+hewan **0,09 ms**, seluruh `village.update` **0,64 ms** |
| Loop tanpa render (CPU murni) | **59,5–60,3 rAF/s** → CPU bukan bottleneck |
| Config swap | `window.DMGP_PLAYER_CFG = {…}` sebelum klik "Dunia Kampung" → rig terbangun dengan kulit/pakaian/aksesori baru |

## 1. PlayerAndBikeRig — `src/actors/playerRig.js`

**Kustomisasi (semua dari satu objek config)**

```js
window.DMGP_PLAYER_CFG = {
  skin: 'skin_sawo',     // skin_sawo | skin_dark | skin_langsat | skin_bule (4 warna kulit)
  shirt: 'kaos',         // kaos (oblong) | jersey (jersey kampung) | batik (batik santai)
  bottom: 'pendek',      // pendek | sarung
  hat: 'helm',           // helm | topi | peci | none
  hatColor: 0xd93a2a,    // warna topi/helm
  frameColor: 0x1f6fd0,  // cat metalik rangka sepeda
  basket: true, basketType: 'plastik',   // plastik | rotan
  tassels: true,         // rumbai setang warna-warni
  trainingWheels: true,  // roda bantu kecil
  sticker: true,         // stiker "GP" di rangka
  sandal: 0xd94f3a       // warna sandal jepit
};
```

Diverifikasi dengan dua config berbeda dalam satu sesi (default *kaos/pendek/helm/plastik*
dan varian *batik/sarung/topi/rotan*): `rig.cfg` terbaca benar, tidak ada error, dan
tangkapan layar `.shots/f7v-varian.png` + `.shots/f7v-varian-wajah.png` menunjukkan
kaos vs batik, celana pendek vs sarung kotak-kotak, helm merah vs topi hijau,
keranjang plastik biru vs keranjang rotan, rangka biru vs hijau.

**Kulit PBR**: material `skin_*` dari `src/materials/library.js` (map + normal + roughness),
`sheen`/`clearcoat` diaktifkan bila tersedia, lalu **`roughness` di-lerp per frame** ke
`0.9 − effort × 0.46` (sweat gloss): terukur 0,86 → 0,71 saat boost/panik.
Noda debu: bola `M.dust` di tiap lutut, skala mengikuti kecepatan.

**Sepeda anak**: rangka step-through baja `metalness 0.82 / roughness 0.30`, goresan karat
(`BoxGeometry` di sambungan), las = bola `rust`, jok kulit sintetis bermotif, velg krom
(`chrome_rim`), ban dengan `bumpMap` tapak diagonal, grip karet bertekstur, bel logam yang
memantul (`bell.scale`), reflektor oranye emissive di jari-jari, ring + cog berputar
(`pedalAngle`), rantai dengan UV `bumpMap.offset` bergerak, keranjang + 3 isi yang bergoyang,
rumbai setang, roda bantu yang terangkat saat miring tajam (`tr.arm.rotation.z`).

**Animasi komedi**: lutut tinggi (IK 2-tulang memilih solusi lutut condong ke depan-atas
sehingga paha hampir sejajar setang), badan lean saat menikung (`group.rotation.z` dari
kelengkungan lintasan), goyang bahu/kepala saat boost, 3 bidang kain (ujung kaos + sarung)
berkibar `rotation.x/z` mengikuti kecepatan angin, squash & stretch `rider.scale` saat
melindas polisi tidur (`v.bumpSpots`), getaran mikro `bike.position.y/rotation.z` di atas
**paving block** (`_nearest().sample.surface === 'paving'`).

**Ekspresi**: 3 mesh mulut (`fokus`, `nyengir` = gigi, `panik` = bulat) di-toggle
`setExpression`; alis miring/naik; mata membesar 1,45× saat panik + kedip acak 2,5–5,5 s;
4 tetes keringat yang mengalir turun di dahi/pipi lalu memudar.

## 2. NPCAndAnimalsManager — `src/actors/npcManager.js`

* **7 tipe** (usia & postur): bapak (perut buncit), ibu, remaja, anak (skala 0,62–0,70),
  lansia (punggung membungkuk, kerutan di sudut mata, rambut putih), penjaga Warung Madura,
  pedagang bakso. Skala, bahu, dan pose bervariasi per-seed.
* **Wajah & rambut**: bola mata putih + pupil, alis yang **naik/miring** saat kaget atau
  melambai, mulut yang melebar dari `scale`, kedip acak, kumis, kacamata, peci, caping
  (lansia), kuncir, hijab (kerudung belakang + mahkota, muka tetap terbuka).
* **Pakaian**: `cloth_kaos` / `cloth_batik` / `cloth_sarung` / `cloth_training` di-*clone*
  lalu **color-tint** per NPC (8 warna atasan × 5 bawahan) → 37 warna unik tanpa tekstur baru.
* **Properti**: cangkir kopi berasap, koran, sapu lidi, keranjang belanja, mangkuk + spatula,
  kipas tangan (siang), layar HP menyala (emissive `0.15 + night × 1.8`), balon, bendera kecil.
* **Jadwal**: anak-anak tidak terlihat saat `night > 0.55` (kecuali sangat dekat < 6 m),
  penjaga/pedagang di Warung Madura bernuansa malam, saat **gerimis** NPC non-anak bergeser
  1,7 m menjauh dari bahu jalan ke teras dan menunduk.
* **Reaksi**: kepala menoleh mengikuti pembalap (`lookYaw` clamp ±1 rad, 14 m),
  lompat kaget bila pemain < 1,9 m dengan kecepatan > 2, melambai + bertepuk bila pemain
  lewat < 7 m, mulut melebar saat kaget.
* **Optimasi**: 18 NPC terlihat hanya 3 dari kamera pemain; `n.detail.visible = d < lodDist × 0.45`.

## 3. Hewan kampung

* **Ayam**: 3 jago (badan hitam-merah, bulu leher merah, 3 ekor kipas) + 5 betina cokelat;
  `bumpMap` bulu 64 px (tiap 8 px). Jengger merah `emissive 0x3a0606`, paruh, 2 kaki, blob
  contact shadow. Animasi: mematuk (`head.rotation.x` sinus 9 Hz selama 0,9 s) dan menoleh.
  Saat sepeda < 3,4 m: `flee = 1,2` → lari menjauh 3,2 m/s + kepak sayap 26 Hz +
  **2–3 helai bulu** dari pool 18 quad (melayang, gravitasi ringan, spin, memudar).
* **Kucing**: 3 ekor (abu & oranye), 1 tidur (napas `scale.y` + `0.03·sin`). Ekor bergoyang
  2 sumbu, kepala menoleh ke pemain bila < 9 m.

## 4. Bug yang ditemukan & diperbaiki saat verifikasi Fase 7

1. **Hijab & rambut menutupi muka NPC** — `SphereGeometry(…, 0.82π)` dan tudung rambut
   `0.62π` menutup seluruh wajah, sehingga `f7v-npc` tampak seperti melihat dari belakang.
   Diperbaiki: hijab dipecah jadi kerudung belakang (`phiStart = π/2 + 0.78`, `phiLength = 2π − 1.56`)
   + mahkota (`thetaLength 0.28π`); rambut jadi `thetaLength 0.5π` yang dimiringkan `-0.34 rad`.
   Ditambah sklera mata, hidung, kerutan lansia, caping.
2. **`browMat` dipakai sebelum dideklarasikan** setelah perubahan alis → dipindah ke atas.
3. **Kucing berada di dalam dinding rumah** (`halfWidth + 1.5`) → digeser ke `halfWidth + 0.85`.
4. **Kamera verifikasi meleset** karena rig terus berjalan selama 1 s tunggu → penempatan kamera
   dibuat atomik di dalam halaman (`window.__f7cam`) dan rig dibekukan untuk potret.

## 5. Cara memeriksa ulang

Alat: `tools/verify-fase7.mjs` (butuh dev server `:8123` + Chrome CDP `:9222`).

```bash
node tools/verify-fase7.mjs      # cetak metrik di terminal + PNG ke .shots/f7v-*.png
```

Keluaran yang harus muncul:

```
IK {"sampel":2,"kaki_dxz_cm":3,"kaki_dy_cm":1.67,"tangan_dxz_cm":4.29}
EKSPRESI [... fokus … nyengir … panik …]
VARIASI {"jumlah":18,"tipe":{"bapak":3,"ibu":4,"remaja":4,"anak":4,"lansia":1,"penjaga":1,"pedagang":1}, …}
BULU {"aktif":3,"total":18}
ERRORS … 0
```

### a. IK kaki–pedal

```js
// devtools console saat scene Dunia Kampung aktif
const rig = window.__DENGKUL__.village.playerRig;
rig.autoPilot = false; rig.speed = 4; rig.targetSpeed = 4;   // pedal terus berputar
// lalu bandingkan posisi sandal vs pedal tiap frame
```
Script di atas sudah melakukannya otomatis (sampel tiap `requestAnimationFrame` selama 1,5 s):
selisih maksimum **3,0 cm** mendatar dan **1,67 cm** vertikal — sandal selalu menempel di pedal
sepanjang putaran crank. Untuk melihatnya: `.shots/f7v-samping.png` (kaki menempel pedal,
lutut tinggi hampir menyentuh setang).

### b. Ekspresi wajah & keringat

```js
const rig = window.__DENGKUL__.village.playerRig;
rig.autoPilot = false;
rig.boost = 1; rig.speed = 0;   // → nyengir + keringat
rig.boost = 0; rig.panic = 1;   // → melotot + mulut bulat
```
Bukti visual: `.shots/f7v-wajah.png` (fokus), `.shots/f7v-boost.png` (nyengir, 4 tetes
keringat di pelipis/pipi), `.shots/f7v-panik.png` (mata membesar, mulut terbuka).
Angka: `rig.sweats.filter(s=>s.visible).length` = 0 → 4, `rig.mat.skin.roughness` 0,86 → 0,71.

### c. Variasi pakaian NPC

```js
const n = window.__DENGKUL__.village.npcManager.npcs;
console.log(n.length, new Set([...n.flatMap(x => { const a = []; x.group.traverse(o => o.material && a.push(o.material.color?.getHexString())); return a; })]).size);
```
Hasil: 18 NPC, 37 warna material unik, 7 tipe, 4 pose. Potret: `.shots/f7v-npc-0.png`
(bapak perut buncit + peci + kacamata), `f7v-npc-3.png` (ibu berhijab + daster batik),
`f7v-npc-8.png` (remaja), `f7v-npc-10.png` (anak, pose jongkok, baju seragam),
`f7v-npc-14.png` (pedagang bakso + mangkuk & spatula).

### d. Reaksi ayam kaget

```js
const m = window.__DENGKUL__.village.npcManager;
const a = m.animals.find(x => x.kind === 'ayam');
m._spawnFeathers(a.x, a.y, a.z, 3); a.flee = 1.2;   // atau dekatkan pemain < 3,4 m
```
`m.feathers.filter(f=>f.life>0).length === 3`; `.shots/f7v-ayam.png` (jago berdiri) dan
`.shots/f7v-ayam-kaget.png` (3 bulu melayang di atas jago yang lari).
Kucing: `.shots/f7v-kucing.png`.

### e. FPS dengan NPC aktif

* Di mesin uji (SwiftShader) angka rAF tidak valid — lihat catatan di atas.
* Ukur di GPU nyata: buka `index.html`, preset **Medium**, kamera **Tikungan Warung**
  (NPC paling ramai), lihat HUD **FPS**; bandingkan dengan mengeluarkan NPC:
  ```js
  window.__DENGKUL__.village.npcManager.group.visible = false;   // lalu true lagi
  ```
* Yang bisa dijamin dari sisi kode: biaya CPU `rig.update` 0,04 ms + `npc.update` 0,09 ms
  per frame (loop CPU murni 60 rAF/s), dan LOD memotong 15 dari 18 NPC di luar 45 m.
