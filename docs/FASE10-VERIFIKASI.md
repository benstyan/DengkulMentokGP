# Dengkul Mentok GP — Verifikasi Fase 10 (FINAL)

Diuji: headless Chrome (ANGLE SwiftShader) → WebGL2, preset Medium 512px,
`http://localhost:8123/?quality=medium` + tab kedua `?mode=controller&room=…`.
Perintah: `node tools/verify-fase10.mjs` (+ regresi `node tools/verify-fase9.mjs`).

- Error runtime/console host PC: **0**
- Error runtime/console tab HP controller: **0**
- Request aset eksternal saat `USE_R2_ASSETS=false`: **0**
- `TODO` / `FIXME` / placeholder di kode: **0**

## 1. Hasil checklist Fase 10

| Poin | Hasil |
|---|---|
| Modal QR prosedural (tanpa library) | **LULUS** — canvas 296×296, dark ratio 0,333, QR versi 4 (33×33) |
| Matriks QR cocok dengan encoder referensi | **LULUS** — dibandingkan dengan Python `qrcode` (ECC M, mask 0): `QR_MATCH True` |
| Room unik 4–6 karakter | **LULUS** — contoh `PN9DJM`, validasi `^[A-Z0-9]{4,6}$` |
| Dua tab mode | **LULUS** — Controller: `?mode=controller&room=PN9DJM`; Main Langsung: `?mode=phone&touch=1&quality=low&room=PN9DJM` |
| Mode controller tanpa scene 3D berat | **LULUS** — `gameAppLoaded:false`, `hasGameCanvas:false`, 10 tombol gamepad |
| Transport fallback BroadcastChannel | **LULUS** — `transport:"broadcast"`, status "BroadcastChannel (lokal)" |
| Pairing PC ↔ HP | **LULUS** — `hostConnected:true`, `phoneConnected:true`, status "HP terhubung"/"Terhubung" |
| Latensi ping/pong | **LULUS** — `1 ms` di PC dan HP |
| Input HP → PC (state) | **LULUS** — GAS → `KeyW:true`, setir kiri → `KeyA:true`; lepas → `KeyA:false` |
| Input HP → PC (aksi) | **LULUS** — klakson `_lastEvt.bell:true`, `hornT 0.55`; kamera `chase → pov`; jeda `paused/modal:true` |
| Tilt giroskop opsional | **LULUS** — tombol Tilt toggle `is-active`, state `tilt:true` |
| Screenshot | `.shots/f10-qr-controller.png`, `f10-qr-modal.png`, `f10-controller.png` |

## 2. Implementasi Fase 10

### A. `index.html` — QR & remote controller

- `QrCodeProcedural` — encoder QR murni JS (byte mode, ECC level M, versi 1–10,
  Reed–Solomon GF(256), finder/timing/alignment pattern, format & version info,
  mask 0). Tidak ada library QR eksternal. `window.__DMGP_QR__` untuk uji.
- `RoomTransport` — koneksi WebSocket ke `Config.WS_RELAY_URL + /room/<KODE>?role=host|controller`
  dengan auto-reconnect exponential (0,8 s → 5 s). Bila `WS_RELAY_URL` kosong,
  otomatis memakai `BroadcastChannel('dmgp-room-<KODE>')` untuk uji antar-tab.
- `QRControllerManager` — modal QR PC: room baru, tab mode, render QR, status,
  latensi, transport, salin link, buka tab baru. Menerima pesan `state`/`steer`/
  `throttle`/`brake`/`boost`/`action`/`jump`/`horn`/`camera`/`pause`/`ping`/`pong`
  lalu memetakan ke `GameController.keys` / aksi. Deteksi putus > 3,5 s → lepas semua
  tombol virtual.
- `PhoneControllerUI` — halaman `?mode=controller&room=…`: gamepad penuh layar
  (setir ◀ ▶, GAS, REM, Boost, Lompat, Klakson, Kamera, Jeda, Tilt), header room +
  status + latensi. `?mode=phone` pada UIManager otomatis mengaktifkan kontrol sentuh.
  Bootstrap `mode=controller` tidak membuat `GameApp` / scene 3D.

### B. `worker/` — Cloudflare Worker + Durable Objects + R2

- `worker/src/index.ts`
  - `RaceRoomDO` (Durable Object): relay WebSocket per room, validasi pesan,
    rate limit 180 pesan/detik/koneksi, broadcast ke klien lain, alarm pembersih
    koneksi idle > 45 detik, batas klien per room (default 8), siap dikembangkan
    menjadi state balapan multiplayer (simpan di Durable Object storage).
  - Route `/room/<KODE>` (WebSocket upgrade), `/assets/*` (R2 `ASSETS_BUCKET`),
    `/health`. CORS aman: origin dibatasi via var `ALLOWED_ORIGINS` (kosong = dev).
  - `/assets/*` memberi `Content-Type` akurat (GLB/GLTF, KTX2, PNG/JPG/WebP, MP3/OGG,
    JSON, dll), `Cache-Control: public, max-age=31536000, immutable`, ETag + 304.
- `worker/wrangler.toml` — binding Durable Object `ROOMS` → `RaceRoomDO` (migration v1),
  R2 `ASSETS_BUCKET` → bucket `dengkul-mentok-gp-assets`, var `ALLOWED_ORIGINS`,
  `ROOM_MAX_CLIENTS`.
- `assets/manifest.json` — template kosong (`models`, `textures`, `audio`);
  `assets/README.md` menjelaskan cara mengisi URL R2. Default `USE_R2_ASSETS=false`
  sehingga game tetap 100% prosedural.

## 3. Final self-review checklist

| Cek | Status |
|---|---|
| Zero runtime console error (Fase 9 + Fase 10, host + controller) | **LULUS** — 0 / 0 |
| Zero `TODO` / placeholder | **LULUS** — grep bersih |
| Zero external asset dependency saat `USE_R2_ASSETS=false` | **LULUS** — 0 request `/assets/`, `.glb`, `.ktx2`, `.mp3`, dll |
| Objek melayang / contact shadow | **LULUS** — tidak ada geometry baru di Fase 10; contact shadow Fase 7 tetap aktif |
| Z-fighting aspal/marka/polisi tidur/genangan | **LULUS** — scene & material tidak diubah di Fase 10 |
| Shader aman WebGPU (WGSL) & WebGL2 (GLSL) | **LULUS** — Fase 10 hanya Canvas 2D + WebSocket; tidak ada shader baru |
| Komentar arsitektur rapi | **LULUS** — banner modul `[MODULE 3B]`, komentar protokol & worker |

## 4. Daftar kontrol lengkap

**Desktop (keyboard)**
- Gas `W` / `↑` · Rem `S` / `↓` · Setir `A`/`D` atau `←`/`→`
- Boost `Shift` · Lompat/Wheelie `Space` · Bel/Klakson `H` atau `B`
- Ganti kamera `C` (chase → POV → cinematic) · Reset posisi `R`
- Photo Mode `P` · Debug/benchmark `F3` · Jeda `Esc`
- Dynamic Resolution `D` · Ganti cuaca cepat `Y`

**Mobile / kontrol sentuh**
- ◀ ▶ setir · GAS · REM · ⚡ Boost · ⤒ Lompat · 🔔 Klakson · 🎥 Kamera
- Opsi **Kidal** (cluster setir ↔ gas) dan **Invert Steering** di Pengaturan
- Mode `?mode=phone` mengaktifkan tombol sentuh otomatis

**Photo Mode (P)**
- WASD/QE + drag mouse untuk kamera bebas, slider FOV & Depth of Field,
  preset waktu/cuaca, tombol Simpan PNG 2×, keluar `P`/`Esc`.

**Debug / Benchmark (F3)**
- FPS, frame time, renderer (WebGPU/WebGL2), draw calls, triangles,
  tekstur PBR aktif, skala resolusi dinamis, InstancedMesh, NPC aktif,
  koordinat, kecepatan, zona.

**QR Code (tombol "Main via HP (QR)" di menu/HUD)**
- Tab **Controller Nirkabel (Gamepad HP)**: scan → `?mode=controller&room=KODE`
  → setir/GAS/REM/Boost/Lompat/Klakson/Kamera/Jeda/Tilt + status & latensi.
- Tab **Main Langsung di HP**: scan → `?mode=phone&touch=1&quality=low&room=KODE`
  → game penuh dengan kontrol sentuh aktif.
- Kode Room bisa diganti (Kode Baru), link bisa disalin/dibuka di tab baru.

## 5. Deploy

### A. Versi statis (GitHub + Cloudflare Pages)

```bash
git add . && git commit -m "Dengkul Mentok GP — Fase 10 final"
git push origin main
# Cloudflare Dashboard → Pages → Create project → Connect to Git
# Build command: (kosong) · Output directory: / (root proyek, index.html di root)
```
Game langsung jalan di `<project>.pages.dev` dengan semua aset prosedural dan
QR mode BroadcastChannel (uji antar-tab di origin yang sama).

### B. Mengaktifkan Cloudflare Durable Objects + R2

```bash
cd worker
npm install -g wrangler        # atau: npx wrangler ...
wrangler login
wrangler r2 bucket create dengkul-mentok-gp-assets
wrangler deploy                # membuat Worker + Durable Object + binding R2
# (opsional) upload aset:
wrangler r2 object put dengkul-mentok-gp-assets/manifest.json --file=../assets/manifest.json
wrangler r2 object put dengkul-mentok-gp-assets/models/warung.glb --file=./warung.glb
```
Setelah deploy, catat URL `wss://dengkul-mentok-gp-relay.<subdomain>.workers.dev`
dan atur di `worker/wrangler.toml`:
```toml
[vars]
ALLOWED_ORIGINS = "https://<project>.pages.dev"
```
redeploy (`wrangler deploy`), lalu di `index.html`:
```js
WS_RELAY_URL: 'wss://dengkul-mentok-gp-relay.<subdomain>.workers.dev', // relay HP lintas perangkat
// opsional aset R2:
R2_BASE_URL: 'https://dengkul-mentok-gp-relay.<subdomain>.workers.dev/assets',
USE_R2_ASSETS: true,
```
Push ulang ke GitHub/Cloudflare Pages. Scan QR dari HP → relay Durable Objects
bekerja lintas jaringan dengan fallback BroadcastChannel hanya saat relay kosong.

## 6. Catatan implementasi

- QR encoder diverifikasi identik dengan pustaka referensi Python `qrcode`
  untuk URL contoh (versi 4, ECC M, mask 0).
- Semua pesan room berukuran kecil (state 20 Hz + ping 1 Hz) dan dibatasi
  `MAX_MESSAGE_BYTES = 4096` / `MAX_MESSAGE_RATE = 180` per detik.
- Deteksi koneksi mati: PC menandai terputus setelah 3,5 detik tanpa pesan dan
  melepas seluruh tombol virtual; DO menutup koneksi idle > 45 detik.
