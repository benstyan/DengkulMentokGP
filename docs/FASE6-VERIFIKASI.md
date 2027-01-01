# Dengkul Mentok GP — Checklist Verifikasi Fase 6

Diuji: headless Chrome 159 → **WebGL2** (`webgl-manual`), preset **Medium 512 px**,
`http://localhost:8123/?quality=medium` → scene **Dunia Kampung**.
Error runtime / console: **0**.

## Angka dunia setelah Fase 6

| Item | Nilai |
|---|---|
| Mesh total | 1.595 (naik dari 920 di Fase 5) |
| InstancedMesh | 15 |
| Collider terdaftar | **168** (`village.colliders`) |
| Soft contact shadow | **363** (1 InstancedMesh, 1 draw call) |
| Updater dinamis | 107 (angin, lampu, serangga, uap, kipas, NPC) |
| Tiang listrik | **21** (beton / besi / bambu berlumut, 3 varian berputar) |
| Lampu jalan | 11 (campuran bohlam kuning + LED putih) |
| Pohon tropis | **35** (pisang / kelapa / mangga) |
| FPS (software renderer) | **20 sore dan 20 malam** — sama, artinya lampu + cone tidak menurunkan frame |

## 1. Volumetric light malam

* Setiap lampu jalan punya `ConeGeometry(1.25, 4.2)` dengan
  `MeshBasicMaterial{ blending: AdditiveBlending, depthWrite:false }`.
* Opacity di-drive per frame: `opacity = baseOpacity × night`
  (`night` = 0 siang → 1 malam, dihitung dari `sky.sunDir.y`), jadi cone
  **muncul otomatis saat sore/malam** dan hilang saat siang.
  Terverifikasi: sore opacity = 0 (tidak terlihat), malam cone putih-kebiruan
  (LED) dan jingga (bohlam) terlihat jelas dari 40 m.
* Lingkaran cahaya lembut di aspal: `village.lampSpots` (11 titik, r 3.4 m).
* 4 lampu pertama memakai `PointLight` (intensity 1 → 9 mengikuti `night`),
  1–2 lampu tua berkedip halus lewat `registerEmissive(mat, 2.6, 2.7)`
  (flicker = `0.85 + 0.15·sin(t·9 + φ)`).
* Lampu hias kecil melintang di atas zona `gang` dan `permukiman`: kabel
  catenary + bola warna-warni (5 warna, emissive 3.0, ikut tersambung flicker).
* **Serangga malam**: `THREE.Points` 240 partikel berkerumun di 6 titik lampu
  (tiap partikel punya radius, kecepatan, fase sendiri); opacity = `night`,
  jadi malam saja.

## 2. Cermin cembung Warung Madura

* Posisi: seberang Warung Madura, tiang 2,9 m, kepala cermin di y + 2,55,
  menghadap balik arah lintasan (`faceYaw = atan2(-tx, -tz)`).
* Geometri: `SphereGeometry(0.62, 26, 14, 0, 2π, 0, 0.42π)` — tudung bola,
  sehingga UV melengkung → **distorsi refleksi lebar** khas cermin tikungan.
* Material: `MeshStandardMaterial{ metalness: 1, roughness: 0.04,
  envMap: cubeRT.texture, envMapIntensity: 1.6 }`.
* `envMap` diisi dari **`THREE.CubeCamera(0.3, 140, new THREE.CubeRenderTarget(256))`**
  yang dirender 3× di 3 frame pertama (`village.updaters`), lalu statis.
  (Catatan: `three/webgpu` tidak mengekspor `WebGLCubeRenderTarget` — itu bug
  yang ditemukan & diperbaiki saat pengujian; dipakai `CubeRenderTarget`.)
* Terverifikasi: `convex-mirror` ada di scene, `material.envMap` terisi, dan
  tangkapan layar malam menunjukkan piringan langit/bulan terpantul di cermin.
* Bingkai oranye `TorusGeometry` + tiang besi; masuk `colliders` (tiang) dan
  punya contact shadow.

## 3. Alpha-cutout daun

* Tiga tekstur daun RGBA digambar di canvas (transparan, `clearRect` dulu):
  pisang (927 px urat lateral), kelapa (sirip 11 px), mangga (rumpun 9 daun).
* Material: `MeshStandardMaterial{ map, alphaTest: 0.5, transparent: false,
  side: DoubleSide }`.
  `alphaTest` + `transparent:false` → **cutout tajam, tanpa tepi putih dan
  tanpa sorting artifact** (tidak ada blending yang menumpuk).
* Warna: `color` dikalikan tint → daun muda (`0xdfe8b0` / `0xcfe0a0`),
  daun tua (`0xffffff`), menguning (`0xe0c98a`), daun kering pisang (`0x9a7b3a`).
* Translucency / backlight: `emissive: 0xffffff`, `emissiveMap: map`
  (peta daun yang sama). `emissiveIntensity` di-update dari `sky.sunDir.y`:
  `0.05 + low × 0.5` dengan `low = max(0, 1 − |sun.y|·2.4)` → daun **menyala
  hangat saat matahari rendah (sore)**, saat siang tetap redup.
* Angin: tiap rumpun/pelepah punya pivot sendiri (`inner`) yang diayun
  `rotation.z = sin(t·1.3 + φ)·amp`, `amp 0.05–0.07`.
* Bunga rambat: 7 semak (bougenville magenta, sebagian melati putih) —
  26 bunga InstancedMesh per semak + ayunan halus, contact shadow ikut.
* Kelopak gugur: 90 Quad instanced yang jatuh pelan dengan goyangan,
  loop `t` 0→1, sudah di-register ke updater.

## 4. Uap gerobak bakso

* Gerobak di tikungan Warung Madura (sisi kiri jalan, menyapu bahu).
* Uap: **26 Sprite** bertekstur radial-gradient (alpha putih → transparan),
  tiap sprite punya fase `ph` yang maju `ph += dt × 0.14` (loop 0→1):
  posisi naik `y + p×1.5` dengan goyangan `sin(p×5)` dan `cos(p×3)`,
  skala membesar `0.16 → 0.66`, opacity `(1−p) × 0.42`.
* Terverifikasi di render: kepulan putih tipis naik dari dandang dan terlihat
  dari jarak 6 m.
* Pendukung: badan kayu cat biru kusam, 2 roda besar berjari-jari krom,
  etalase kaca `glass_dirty`, 5 botol kecap/sambal, dandang aluminium
  `chrome_rim`, spanduk kain "BAKSO & MIE AYAM" (cloth sway), 2 kursi kayu
  panjang, bohlam kuning gantung (emissive + PointLight 0,3→5,3 saat malam).

## 5. Properti kampung lain (semua terdaftar contact shadow + collider)

* **Pos Ronda**: panggung papan di atas 4 bambu bertali ijuk, atap limas,
  kentongan kayu & bambu gantung, termos, gelas kopi, radio jadul, asbak,
  papan "POS RONDA / JADWAL: SEN, RAB, JUM", bohlam kuning + PointLight.
* **Lapangan Voli**: lantai semen retak + 3 bidang lumut, garis lapangan
  pudar, net **alpha-cutout** (alphaTest 0.45) yang bergoyang, 2 tiang besi
  berpemberat ban + ember cor, bola, 2 bangku panjang, spanduk "TURNAMEN VOLI
  ANTAK DESA", tiang lampu sorot LED + PointLight (0,4 → 12 saat malam).
* **Motor**: 4 unit (bebek & matic) — roda torus + velg krom, bodi cat
  metalik, jok kulit gelap, knalpot krom, spion, helm tergantung, standar
  samping, **pelat nomor acak realistis** (`W 4721 AB` dsb, 8 kode wilayah),
  reflektor belakang emissive, 2 bercak oli iridescent.
* **Rambu**: 2 papan "PELAN-PELAN / BANYAK ANAK" kuning + reflektor mata
  kucing, papan arah hijau "BALAI DESA 300 m / MAKAM 1 km", 3 tong sampah
  (drum besi penyok + 2 plastik bertutup miring).

## 6. Kabel & jaringan listrik

* Kabel memakai **catenary** (`catenary(a,b,sag)` → `CatmullRomCurve3` +
  `TubeGeometry`), 4 kawat fasa per bentang (sag 0,75–1,15 m) + 2 lilitan
  fiber optik hitam yang lebih kendur (sag 1,55 / 1,75 m) dan melintir.
  Semua kabel di-*merge* ke 1 mesh per material dan `castShadow` → bayangan
  tipis kabel jatuh di aspal saat siang.
* Isolator keramik mengilap (2 tingkat, warna `#e8e6df`), palang besi, stiker
  tempel bertumpuk (Sedot WC / Jasa Pasang Kabel / Obral / Kursus Menjahit).
* Gardu mini di t = 0,62: 2 kotak panel + atap seng, pintu berstiker
  "AWAS TEGANGAN TINGGI".
* Semua tiang & gardu masuk `colliders` (kind `tiang` / `gardu`).

## Cara memeriksa ulang

1. `index.html` → **Dunia Kampung**, preset Medium.
2. Tombol **Malam** (kiri bawah) → cone lampu, serangga, neon warung, lampu
   hias gang menyala; bandingkan dengan **Siang** (cone hilang total).
3. Tombol kamera **Tikungan Warung** → cermin cembung di seberang warung;
   kamera bebas (WASD + drag) untuk mendekat.
4. **Gang Shortcut** → kabel catenary, fiber optik, rumah, gerobak bakso
   dengan uap di tikungan.
5. Preset **Low 512** untuk FPS di GPU nyata (di mesin ini renderer software
   sehingga FPS mentok 20 di semua preset).
