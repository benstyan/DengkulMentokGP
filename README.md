# Dengkul Mentok GP — Fase 10 (Final)

Balapan sepeda anak di jalan kampung: WebGPU/WebGL2, dunia kampung prosedural,
fisika sepeda, AI pembalap, audio 3D prosedural, dan kontrol HP via QR Code.

## Jalankan lokal

```bash
# dari root proyek
python -m http.server 8123
# buka http://localhost:8123/?quality=medium
```

## Kontrol

| Aksi | Desktop | Mobile / QR |
|---|---|---|
| Gas / Rem | `W` / `S` atau `↑`/`↓` | GAS / REM |
| Setir | `A`/`D` atau `←`/`→` | ◀ ▶ (tilt opsional) |
| Boost | `Shift` | ⚡ Boost |
| Lompat / wheelie | `Space` | ⤒ Lompat |
| Bel / klakson | `H` atau `B` | 🔔 Klakson |
| Ganti kamera | `C` | 🎥 Kamera |
| Reset posisi | `R` | — |
| Photo Mode | `P` | 📷 Photo Mode |
| Jeda | `Esc` | ⏸ Jeda |
| Debug / benchmark | `F3` | — |
| Cuaca cepat | `Y` | quick bar HUD |
| Dynamic resolution | `D` | setting |

**QR Code**: menu/HUD → "Main via HP (QR)" → tab **Controller Nirkabel** atau
**Main Langsung di HP** → scan. Tanpa relay, dua tab di origin yang sama memakai
BroadcastChannel; dengan Cloudflare Durable Objects, HP tersambung lintas jaringan.

**Photo Mode**: WASD/QE + drag mouse, FOV/DOF, waktu & cuaca, simpan PNG 2×.

**Debug F3**: FPS, frame time, renderer, draw calls, triangles, tekstur PBR,
skala resolusi, InstancedMesh, NPC aktif, koordinat, kecepatan, zona.

## Deploy

- **Statis**: push ke GitHub → Cloudflare Pages (output root, build command kosong).
- **Backend opsional**: lihat `worker/wrangler.toml`, `worker/src/index.ts`, dan
  `docs/FASE10-VERIFIKASI.md` untuk langkah Durable Objects + R2 via Wrangler CLI.
- Isi `Config.WS_RELAY_URL` (relay HP) dan opsional `Config.R2_BASE_URL` +
  `Config.USE_R2_ASSETS = true` (aset .glb / KTX2 / MP3 dari R2).

## Struktur

```
index.html                 game utama + modul Fase 10 (QR, transport, controller HP)
src/                       audio 3D, UI, game, fisika, render, dunia kampung
worker/                    Cloudflare Worker + RaceRoomDO (Durable Objects) + R2 route
assets/                    manifest template + panduan R2 (kosong = prosedural)
tools/verify-fase7..10.mjs skrip verifikasi otomatis (CDP Chrome)
docs/                      checklist verifikasi tiap fase
```

Detail verifikasi: `docs/FASE10-VERIFIKASI.md`.
