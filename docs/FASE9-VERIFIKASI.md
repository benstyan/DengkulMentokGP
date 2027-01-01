# Dengkul Mentok GP — Checklist Verifikasi Fase 9

Diuji: headless Chrome (ANGLE **SwiftShader**) → **WebGL2**, preset **Medium 512 px**,
`http://localhost:8123/?quality=medium` → scene **Dunia Kampung**.

Perintah: `node tools/verify-fase9.mjs` · Error runtime / console: **0**
Screenshot: `.shots/f9-*.png`

> Catatan: pada sesi uji CDP, `AudioContext` dibuat lewat `Runtime.evaluate` (bukan
> gestur pengguna), jadi statusnya `suspended`. Semua nilai gain/filter yang diperiksa
> di bawah dibaca dari node Web Audio (nilai target/smoothing), bukan dari output suara.

## Ringkasan checklist

| # | Poin cek | Hasil |
|---|---|---|
| 1 | Reverb/low-pass gang sempit vs sawah terbuka | **LULUS** — wet `0,62 → 0,06`, cutoff `2618 → 10990 Hz`, wind `0,25 → 1,00` |
| 2 | Ganti bahasa ID ↔ EN (menu, HUD, komentator) | **LULUS** — menu `Mulai Free Roam`/`Start Free Roam`, label HUD `Posisi`/`Position`, permukaan `tanah`/`dirt`, komentator EN/ID, `html lang` berubah |
| 3 | Fly-in kamera menu diorama → belakang sepeda | **LULUS** — kamera bergerak `42,2 m → 4,74 m` dari pemain dalam 1,7 s; `flyT 0 → -1` (selesai), `kameraDiBelakang 4,3 m` |
| 4 | Tombol mobile kidal + ganti cluster | **LULUS** — normal: setir `x 22..112`, gas `x 1270`; kidal: setir `x 1198..1288`, gas `x 22`; urutan ◀ ▶ tetap natural; tahan GAS → `KeyW` aktif, maju `1,17 m`, `2,85 m/s` |
| 5 | Panel debug / benchmark F3 | **LULUS** — Draw calls `923`, Triangles `1.354.680`, `WebGL2`, PBR `512px`, skala `0,86×`, InstancedMesh `19`, NPC aktif `18`, koordinat/kecepatan/zona tampil |

## 1. SpatialAudioEngine — `src/audio/SpatialAudioEngine.js`

- **Prioritas R2**: `_loadR2()` memanggil `AssetManager.loadAudio(key)` untuk one-shot
  (`bell, horn, hiss, splash, cluck, cheer, crash, bump, jump, pickup, quack, radio, chatter, sizzle`)
  dan loop (`wind, rain, cricket, chain, music`). Buffer R2 dipakai bila `source === 'remote'`;
  jika manifest kosong/`USE_R2_ASSETS=false` (default), seluruh suara memakai sintesis prosedural.
- **PannerNode 3D**: pool 8 panner (`equalpower`, `inverse`, ref 2,2 m, rolloff 1,35).
  Event terverifikasi tersimpan: `bell, cluck, splash, cheer, horn, jump, bump, crash` = `true`.
- **Rantai & pedal mengikuti kecepatan**: speed 0 → gain `0,0000`, freq `700 Hz`;
  speed 8 → gain `0,1576`, freq `1740 Hz`.
- **Ambience 3D**: radio pos ronda, obrolan & penggorengan Warung Madura = `true`
  (dipicu di dekat `village.posRonda` / `village.warung`).
- **Suasana waktu & cuaca**:
  - Malam + gerimis: `rainGain 0,13`, `cricketGain 0,418`, `frogGain 0,418`
  - Siang cerah (setelah transisi 1 s): `rainGain 0,006`, `windGain 0,22`, `birdGain 0,98`
  - Suara kokok ayam saat kaget (Free Roam lewat `v.npcManager` → `v.onChickenScared`, balap lewat `RaceAndAIManager`).
- **Musik**: progresi ceria prosedural (F mayor), bus musik & SFX terpisah:
  `music 0,20 / sfx 0,60 / master 1` → mute men-set `master 0`.

## 2. UIManager — `src/ui/UIManager.js`

- **Menu Live 3D Diorama**: kamera mengorbit gapura → Warung Madura → pembalap
  (bergerak `5,44 m` dalam 1,5 s, FOV 59,4), panel glassmorphism, tombol
  Mulai Free Roam / Mulai Balapan / Pengaturan / Kustomisasi / Photo Mode / QR.
- **Fly-in**: `beginFlyIn()` easeInOutQuad ke posisi belakang sepeda, lalu kontrol diserahkan ke GameController.
- **Kustomisasi (sebelum balap)**: panel `#f9-custom` — kulit, baju, celana, tutup kepala,
  warna helm, warna rangka, keranjang (+jenis), rumbai, roda bantu. Perubahan langsung
  membangun ulang rig (`PlayerAndBikeRig.rebuild`): rangka `1f6fd0 → d93a2a` → kembali `1f6fd0`,
  rig tetap utuh (3 child group). Screenshot `.shots/f9-custom.png`.
- **HUD lengkap**: speedometer SVG, minimap rute (pemain, AI, garis shortcut cyan,
  landmark **G/W/J/S** dengan label), posisi/putaran/waktu, boost bar & arc boost,
  komentator (`#f9-comment`), tombol mulai/keluar balapan, quick bar
  **Waktu / Cuaca / Grafis / Photo Mode / Main via HP (QR) / Mulai-Keluar Balapan**.
- **Minimap**: label landmark digambar sebagai lingkaran berhuruf (G, W, J, S) + nama
  (`Warung`, `Jembatan`, `Shortcut`) agar tidak bergantung emoji font.
- **Pause / Hasil**: `Escape`/tombol ⏸ membuka Jeda (gameplay + race tick dibekukan,
  key dibersihkan); layar Hasil Balapan menampilkan posisi, statistik lucu, tombol Ulangi/Menu Utama.
- **Photo Mode**: HUD Fase 8 dan HUD Fase 9 ikut disembunyikan saat Photo Mode aktif.
- **Kontrol sentuh mobile**: ◀ ▶, GAS, rem, boost, lompat, klakson, ganti kamera;
  mode kidal menukar cluster setir ↔ gas (`.is-lefty`).
- **Aksesibilitas**: volume musik & SFX terpisah, mute, sensitivitas kemudi,
  invert steering, reduce screen shake, motion blur, kualitas bayangan, dynamic resolution,
  bahasa ID/EN, kontrol kidal, tampilkan tombol sentuh. Semua diterapkan ke `GameController`,
  `RendererManager`, `PostFX`, dan `SpatialAudioEngine` (terverifikasi `true/false` sesuai toggle).

## 3. Bahasa (i18n)

| Kunci | ID | EN |
|---|---|---|
| Menu Free Roam | Mulai Free Roam | Start Free Roam |
| Menu Balapan | Mulai Balapan | Start Race |
| Label HUD posisi | Posisi | Position |
| Permukaan tanah | tanah | dirt |
| Komentator boost | Ayo ngebut! Es tehnya manjur! | Full throttle, mind your knees! |
| `<html lang>` | `id` | `en` |

HUD Fase 8 (`#game-hud`), Photo Mode, hasil balap, toast, dan panel debug ikut diterjemahkan.

## 4. Panel Debug / Benchmark (F3)

Toggle via `F3`, tombol 🐞/settings, atau `Pengaturan → Panel Debug (F3)`.

```
FPS 18.9 · Frame time 52.8 ms · Renderer WebGL2 · Draw calls 923 ·
Triangles 1.354.680 · Tekstur PBR 512px · Skala resolusi 0,86× ·
InstancedMesh 19 · NPC aktif 18 · Posisi -124.3, -7.3 · Kecepatan 7 km/j ·
Zona tanah · F3 · ID
```

Statistik draw call/segitiga diambil dari pass scene utama (`PostFX.lastSceneStats`)
sebelum pass bloom/composite, bukan dari quad pass terakhir.

## 5. Screenshot

| File | Isi |
|---|---|
| `.shots/f9-menu.png` | Menu diorama live + panel glassmorphism |
| `.shots/f9-custom.png` | Panel kustomisasi pembalap & sepeda |
| `.shots/f9-hud.png`, `f9-hud2.png` | HUD lengkap + quick bar + minimap |
| `.shots/f9-touch.png` | Kontrol sentuh mobile (GAS, rem, boost, lompat, klakson, kamera) |
| `.shots/f9-debug.png` | Panel benchmark F3 |
| `.shots/f9-settings.png` | Panel pengaturan & aksesibilitas |
| `.shots/f9-pause.png` | Layar Jeda |
| `.shots/f9-result.png` | Layar Hasil Balapan |

## Catatan perbaikan selama Fase 9

- `GameController.cycleCamera` sebelumnya memakai mode `'cine'` sedangkan `_updateCamera`
  memeriksa `'cinematic'`; diselaraskan ke `'cinematic'` (podium memakai mode ini, `stopRace` reset ke chase).
- `RaceAndAIManager` diberi helper terjemahan `_L()` (bukan `_t`, karena `_t` sudah dipakai akumulator waktu).
- Statistik debug draw calls/triangles sekarang diambil dari pass scene utama.
- Label tombol GAS tidak lagi ikut kunci `hud.boost`.
- Audio: throttle event memakai `performance.now()` agar tetap berfungsi saat `AudioContext` suspended;
  smoothing parameter dilakukan manual (`dt`) sehingga transisi reverb/LP/hujan deterministik.
