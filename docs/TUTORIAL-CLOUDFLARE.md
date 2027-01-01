# Tutorial Cloudflare untuk Dengkul Mentok GP
**Pages (game statis) + Cloudflare Worker + Durable Objects (relay HP QR) + R2 (aset opsional)**

Tutorial ini memakai file yang **sudah ada** di repo:
- `index.html` → game utama
- `worker/src/index.ts` → Worker + `RaceRoomDO` + route `/assets/*`
- `worker/wrangler.toml` → konfigurasi Worker, Durable Object, R2
- `assets/manifest.json` → template manifest aset R2

> **Penting:** game tetap jalan 100% prosedural tanpa R2 dan tanpa Worker.
> Worker dipakai agar HP bisa tersambung lewat jaringan (`WS_RELAY_URL`).
> R2 dipakai hanya jika kamu ingin memakai file `.glb`, tekstur KTX2/PNG 4K, atau MP3/OGG.

---

## 0. Ringkasan cepat (urutan yang disarankan)

1. Push repo ke GitHub → Cloudflare Pages → game langsung bisa dimainkan.
2. Deploy `worker/` → dapat URL `https://dengkul-mentok-gp-relay.<akun>.workers.dev`.
3. Isi `WS_RELAY_URL` di `index.html` → QR Code HP bisa lintas jaringan.
4. (Opsional) Buat bucket R2 → upload aset → isi `R2_BASE_URL` + `USE_R2_ASSETS: true`.
5. Isi `ALLOWED_ORIGINS` di `worker/wrangler.toml` → redeploy Worker.

---

## 1. Persiapan

Install di komputermu:
- **Node.js 18+** (sudah termasuk `npm` / `npx`)
- Akun **Cloudflare** (gratis)
- Git

Cek dari Git Bash / terminal:

```bash
node -v
npx wrangler --version
```

Jika `wrangler` belum ada, tidak masalah — cukup pakai `npx wrangler ...`.

Login ke Cloudflare:

```bash
npx wrangler login
```

Buka browser, klik **Allow**.

---

## 2. Deploy game ke Cloudflare Pages (versi statis)

Ini bagian yang membuat game bisa dibuka lewat HTTPS, misalnya:
`https://dengkul-mentok-gp.pages.dev`

### Cara A — lewat GitHub (paling mudah untuk update rutin)

1. Push repo ke GitHub:
   ```bash
   git add .
   git commit -m "Update Dengkul Mentok GP"
   git push origin main
   ```
2. Buka **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
3. Pilih repo `DengkulMentokGP`.
4. Isi:
   - **Framework preset:** `None`
   - **Build command:** *(kosongkan)*
   - **Build output directory:** `/` *(root repo, karena `index.html` ada di root)*
5. Klik **Save and Deploy**.
6. Catat URL Pages-mu, contoh:
   `https://dengkul-mentok-gp.pages.dev`

Setiap kali kamu `git push`, Cloudflare Pages otomatis update.

### Cara B — upload langsung lewat Wrangler (tanpa GitHub Pages)

Dari root proyek:

```bash
npx wrangler pages deploy . --project-name=dengkul-mentok-gp
```

> Folder `.shots/`, `worker/`, dan `node_modules/` tidak perlu ikut ter-upload; abaikan saja.

---

## 3. Deploy Worker + Durable Objects (relay HP QR)

Worker inilah yang menerima WebSocket dari HP dan meneruskannya ke PC.

```bash
cd worker
npx wrangler deploy
```

Saat pertama kali deploy, Wrangler akan membuat:
- Worker bernama `dengkul-mentok-gp-relay`
- Durable Object `RaceRoomDO` (binding `ROOMS`)
- Binding R2 `ASSETS_BUCKET` → bucket `dengkul-mentok-gp-assets` *(jika bucket belum ada, lihat langkah 5 dulu)*

Jika muncul error karena bucket R2 belum dibuat, jalankan dulu:

```bash
npx wrangler r2 bucket create dengkul-mentok-gp-assets
```

lalu deploy ulang:

```bash
npx wrangler deploy
```

Setelah berhasil, terminal menampilkan URL seperti:

```text
https://dengkul-mentok-gp-relay.<subdomain>.workers.dev
```

Simpan URL ini. Uji cepat:

```bash
curl https://dengkul-mentok-gp-relay.<subdomain>.workers.dev/health
```

Hasil yang diharapkan:

```json
{"ok":true,"service":"dengkul-mentok-gp-relay","phase":10,"assets":true}
```

### Mengapa perlu Durable Objects?

- Setiap **room** (`room=KODE`) mendapat satu Durable Object.
- Semua HP + PC di room yang sama saling terhubung real-time.
- Jika koneksi putus, HP otomatis reconnect.
- Tanpa Worker, game memakai **BroadcastChannel** — hanya bisa dipakai antar-tab di browser yang sama, bukan lintas HP.

---

## 4. Sambungkan QR HP ke Worker

Buka `index.html`, cari bagian `Config` di dekat atas:

```js
const Config = {
  ...
  WS_RELAY_URL: '',
```

Ganti menjadi URL Worker-mu:

```js
  WS_RELAY_URL: 'wss://dengkul-mentok-gp-relay.<subdomain>.workers.dev',
```

**Catatan:**
- Gunakan `wss://` (bukan `ws://`) karena situs Pages memakai HTTPS.
- Jangan tambahkan `/room` di belakang URL — kode game akan otomatis membuat
  `.../room/<KODE>?role=host|controller`.

Commit & push perubahan → Cloudflare Pages otomatis deploy ulang.

### Uji QR lintas HP

1. Buka game di PC: `https://dengkul-mentok-gp.pages.dev`
2. Klik **Main via HP (QR)** di menu/HUD.
3. Pilih tab **Controller Nirkabel (Gamepad HP)**.
4. Scan QR dengan kamera HP (HP harus bisa internet biasa + buka URL publik, bukan localhost).
5. Di HP akan muncul gamepad penuh layar. Status berubah jadi **Terhubung**.
6. Tombol gas/setir/klakson di HP langsung menggerakkan pemain di layar PC.

> Mode **Main Langsung di HP** memakai URL game biasa + kontrol sentuh otomatis aktif;
> mode ini tidak butuh Worker.

---

## 5. Aktifkan R2 untuk aset (opsional)

Semua tekstur/suara/model default dibuat prosedural. R2 hanya dipakai kalau kamu
ingin mengganti sebagian dengan file asli (`.glb`, `.ktx2`, `.png`, `.mp3`, `.ogg`).

### 5.1 Buat bucket

```bash
cd worker
npx wrangler r2 bucket create dengkul-mentok-gp-assets
```

### 5.2 Upload manifest dan aset

Contoh upload dari root proyek (jika sudah punya file aset):

```bash
npx wrangler r2 object put dengkul-mentok-gp-assets/manifest.json --file=assets/manifest.json --content-type=application/json --remote
npx wrangler r2 object put dengkul-mentok-gp-assets/models/warung.glb --file=asetku/warung.glb --remote
npx wrangler r2 object put dengkul-mentok-gp-assets/textures/asphalt_4k.ktx2 --file=asetku/asphalt_4k.ktx2 --remote
npx wrangler r2 object put dengkul-mentok-gp-assets/audio/song.ogg --file=asetku/song.ogg --remote
```

*(Jika versi Wrangler-mu menolak `--remote`, hapus flag tersebut.)*

### 5.3 Isi `assets/manifest.json`

Bentuk manifest yang dibaca `AssetManager`:

```json
{
  "version": 1,
  "models": {
    "warung": { "url": "models/warung.glb" }
  },
  "textures": {
    "asphalt": {
      "map": "textures/asphalt_4k.ktx2",
      "normalMap": "textures/asphalt_normal.ktx2",
      "roughnessMap": "textures/asphalt_rough.ktx2"
    }
  },
  "audio": {
    "bell": { "url": "audio/bell.ogg" },
    "music": { "url": "audio/song.ogg" }
  }
}
```

Upload ulang manifest setelah diedit:

```bash
npx wrangler r2 object put dengkul-mentok-gp-assets/manifest.json --file=assets/manifest.json --content-type=application/json --remote
```

### 5.4 Arahkan game ke R2

Di `index.html`, ubah:

```js
  R2_BASE_URL: 'https://dengkul-mentok-gp-relay.<subdomain>.workers.dev/assets',
  USE_R2_ASSETS: true,
```

Lalu commit & push.

**Fallback aman:** jika URL R2 salah, file 404, atau CORS gagal, `AssetManager`
otomatis kembali ke tekstur/suara prosedural dan game tetap lanjut (tidak macet di loading).

### 5.5 Endpoint aset

Worker menyajikan file dari R2 di:

```text
https://dengkul-mentok-gp-relay.<subdomain>.workers.dev/assets/<path>
```

Contoh:
- `/assets/manifest.json`
- `/assets/models/warung.glb`
- `/assets/textures/asphalt_4k.ktx2`

Header yang dipasang Worker:
- `Content-Type` sesuai ekstensi
- `Cache-Control: public, max-age=31536000, immutable`
- `ETag` + dukungan `If-None-Match` (304)

---

## 6. Amankan origin (disarankan sebelum dipakai publik)

Di `worker/wrangler.toml`:

```toml
[vars]
ALLOWED_ORIGINS = "https://dengkul-mentok-gp.pages.dev"
ROOM_MAX_CLIENTS = "8"
```

- Jika isinya kosong, Worker mengizinkan semua origin (praktis untuk uji coba).
- Isi dengan domain Pages-mu (boleh lebih dari satu, pisahkan koma).
- Setelah itu redeploy:

```bash
cd worker
npx wrangler deploy
```

---

## 7. Cek koneksi & log

Lihat log Worker real-time saat HP mencoba terhubung:

```bash
cd worker
npx wrangler tail
```

Buka game → QR → scan HP. Jika semua benar:
- log akan menampilkan WebSocket open/close
- status di modal PC: **HP terhubung (1)** dst
- latensi tampil misalnya `12 ms`

---

## 8. Update di masa depan

Kalau mengubah kode game / UI / karakter / arena:
```bash
git add .
git commit -m "Update fitur"
git push origin main
```
→ Cloudflare Pages otomatis deploy ulang.

Kalau mengubah Worker (relay / R2 / CORS):
```bash
cd worker
npx wrangler deploy
```

---

## 9. Troubleshooting

| Masalah | Penyebab umum | Solusi |
|---|---|---|
| HP tetap "Menunggu PC…" padahal PC sudah buka QR | `WS_RELAY_URL` masih kosong / salah | Isi `wss://...workers.dev` (tanpa `/room`), push ulang |
| QR bisa dibuka tapi tidak muncul gamepad HP | URL QR mengarah ke `localhost` | Buka game lewat URL HTTPS Pages, bukan `localhost` |
| Error "room_full" | Lebih dari batas pemain/HP | Ubah `ROOM_MAX_CLIENTS` di `wrangler.toml`, redeploy |
| WebSocket gagal / mixed content | Situs HTTPS memakai `ws://` | Wajib pakai `wss://` |
| 404 `/assets/...` | File belum di-upload ke R2 / key salah | Cek `wrangler r2 object list dengkul-mentok-gp-assets` |
| Aset R2 gagal tapi game jalan terus | Fallback prosedural aktif | Cek CORS / URL / nama key di manifest |
| Worker sering kena 403 | `ALLOWED_ORIGINS` tidak cocok domain | Samakan origin Pages persis (`https://...`) |
| Durable Object gagal deploy | Akun belum mendukung DO atau bucket R2 belum ada | Buat bucket, pastikan plan Cloudflare mendukung DO, deploy ulang |
| Halaman stuck "Memuat…" | Umumnya CDN Three.js diblokir / jaringan | Pastikan akses ke `cdn.jsdelivr.net` lancar, refresh |

---

## 10. Alur arsitektur singkat

```text
[PC / TV browser]  game (index.html)
       │  QR room
       ├── HTTP  → Cloudflare Pages (HTML/JS/CSS)
       ├── WSS   → Cloudflare Worker + Durable Object (RaceRoomDO) ←→ [HP controller]
       └── HTTP  → Worker /assets/* ←→ Cloudflare R2 (opsional)
```

Dengan setup ini:
- **Tanpa Worker** → game tetap jalan, QR hanya BroadcastChannel lokal antar-tab.
- **Dengan Worker** → 2–4 HP bisa bergabung ke 1 room dan menjadi pemain P2–P4.
- **Dengan R2** → aset eksternal dipakai, dan tetap fallback prosedural bila gagal.
