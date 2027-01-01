# Dengkul Mentok GP — Checklist Verifikasi Fase 4

Tanggal verifikasi: sesi Fase 4 · build diuji di `http://localhost:8123/?quality=medium`
(headless Chrome 159, backend **WebGL2**, preset Medium 512px).

Data terukur langsung dari `window.__DENGKUL__.village`:

| Item | Hasil ukur |
|---|---|
| Panjang lintasan (CatmullRomCurve3, closed) | **683,1 m** (target 600–800 m) ✔ |
| Jumlah zona | 8 (`start, permukiman, gang, warung, lapangan, sawah, jembatan, finish`) |
| Sampel lintasan | 900 → resolusi 0,76 m/sampel |
| Mesh dunia kampung | 809 mesh + 5 InstancedMesh |
| Error runtime / console | **0** |

---

## 1. Sambungan aspal ↔ paving (dan semua batas zona)

Batas zona diukur pada dua sampel berdampingan (Δ = 0,76 m):

| Batas zona | Δy | Lebar sebelum → sesudah | Permukaan baru |
|---|---|---|---|
| start → permukiman | −0,001 m | 4,6 → 3,1 | aspal |
| **permukiman → gang** | **0,000 m** | 3,1 → 1,9 | **paving** |
| **gang → warung** | **−0,001 m** | 1,9 → 3,6 | **aspal** |
| warung → lapangan | +0,005 m | 3,6 → 3,0 | aspal |
| lapangan → sawah | −0,008 m | 3,0 → 2,6 | tanah |
| sawah → jembatan | +0,038 m | 2,6 → 2,6 | dek beton |
| jembatan → finish | −0,040 m | 2,6 → 4,6 | aspal |
| finish → start | +0,006 m | 4,6 → 4,6 | aspal |

Kesimpulan: sambungan aspal↔paving **rapat tanpa celah dan tanpa tumpang tindih**
(kedua pita berbagi satu sampel yang sama; offset +0,03 identik; lebar berubah di
titik yang sama). Selisih ≤ 4 cm hanya ada di mulut jembatan karena tanjakan 1,25 m —
bukan z-fighting, hanya gradien elevasi (dan dek +0,033 vs pita +0,03 → 3 mm).

Anti z-fighting yang dipakai:
* tanah ditenggelamkan **−0,14 m** di bawah pita jalan (blend `smoothstep` 6,5 → 0,3 m);
* grid tanah diperbesar ke **640 m / 220 segmen** (sel 2,9 m) — sumber garis hijau
  "misterius" di atas jalan sudah hilang (rim ring lama dihapus);
* marka: `polygonOffset −3/−3`, `depthWrite false`, opacity ≤ 0,92;
* genangan: `polygonOffset −4/−4`, `depthWrite false`, `renderOrder 2`;
* petak sawah: `polygonOffset −2/−2` + vertex di-conform ke `terrainY`.

## 2. Ketinggian jembatan

* Tanjakan puncak jembatan: **+1,25 m** (`exp` bump, lebar ±0,028 t ≈ ±19 m).
* Zona jembatan `halfWidth 2,6` — **disamakan** dengan zona sawah di depannya
  sehingga bibir dek tidak menonjol (tidak ada step/lip).
* Dek: `bridge-deck`, satu-satunya bidang permukaan di zona jembatan
  (pita jalan **tidak** dibangun ulang di zona ini → nol duplikat → nol z-fight).
  Tebal pelat 0,48 m: sisi bawah berlumut (−0,45) + dinding samping per sisi.
* `getSurfaceAt()` di puncak mengembalikan `jembatan`, y 0,84, normal.y 0,85
  (miring sesuai lengkung) — siap dipakai fisika Fase 7–8.

## 3. Riak genangan & selokan

* Genangan: 11 titik (termasuk 3 titik di tikungan Warung Madura), tekstur riak
  canvas 256px, offset UV bergerak tiap frame (0,04 / 0,026 UV/s), material
  roughness 0,05 + metalness 0,78 + `envMapIntensity 2,6` → memantulkan langit/lampu.
* Air selokan: UV mengalir 0,055 UV/s, opacity 0,88, 60 daun mengambang (InstancedMesh).
* Partikel cipratan/kerikil/debu: pool 700 partikel, API siap panggil —
  `spawnSkidMark()`, `spawnGravelSpray()`, `spawnDust()`.
* Spanduk gapura bergoyang (vertex wave, 18×4 segmen). Bulb string-light menyala
  otomatis saat `sunDir.y` turun (sore/malam).

## 4. Performa FPS InstancedMesh

| InstancedMesh | Instance (preset Medium) | Jenis |
|---|---|---|
| rumput liar | **1.760** | PlaneGeometry (sway angin, di-throttle 30 Hz) |
| daun kering / sampah | 160 | PlaneGeometry |
| daun mengambang di selokan | 60 | CircleGeometry |
| rumput tepi selokan | 600 | PlaneGeometry |
| rumput liar celah paving | 180 | PlaneGeometry |

Hasil ukur (headless **SwiftShader / software**, jadi angka absolut rendah):

* FPS dengan rumput tampil: **4 fps** · tanpa rumput: **4 fps** → **selisih 0**;
  1.760 bilah rumput hanya 1 draw call, biaya CPU sway ~1,3 ms/frame.
* Renderer: 486 geometry, 107 tekstur, 73 program. HUD internal melaporkan 20 fps
  (avg 6 detik) dan auto-resolution-scale turun ke 0,79–0,93.

Catatan: FPS absolut di mesin ini tidak mewakili GPU nyata (renderer software).
Rekomendasi Fase 5: gabungkan (merge) rumah/props statis per material untuk
menurunkan ~800 draw call.

## 5. Bug yang ditemukan & diperbaiki pada sesi ini

1. **Tekstur pelangi (moiré marak) di semua material PBR** — `src/pbr/generator.js`
   membaca `surf.albedo` sebagai 3 bidang terpisah padahal resep menulisnya
   interleaved → tiap kanal warna mengambil piksel tetangga. Diperbaiki dengan
   de-interleave sebelum `writeAlbedoBytes()`. Semua material (aspal, paving,
   plester, bata, genteng) kini tampil benar.
2. Teks spanduk gapura terpotong ("KAMPUN") → font auto-fit pada `textTexture()`.
3. Rumput terlihat seperti stik hijau neon yang "melayang" → bilah diperkecil
   (0,11 × 0,44 m), warna disamakan dengan tanah (0x47602b).
4. Dek jembatan sebelumnya **terkubur** 34 cm di bawah pita jalan (duplikat) →
   dek jadi permukaan tunggal, tebal pelat terlihat, sisi bawah berlumut.
5. Rim ring radius 232 memotong horizon dengan pita bergaris → dihapus,
   tanah diperluas ke 640 m.
6. Petak sawah datar melayang di terrain berombak → di-conform per verteks.

## 6. Cara memeriksa ulang

`index.html` → tombol scene **Dunia Kampung**, lalu tombol kamera
**Gapura / Tikungan Warung / Jembatan / Gang Shortcut / Sawah**;
WASD + drag mouse untuk kamera bebas. Preset Medium/Low/High dan 4 waktu
(Pagi / Siang / Sore / Malam) tersedia di panel kiri bawah.
