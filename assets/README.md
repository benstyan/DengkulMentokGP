# Assets manifest — Dengkul Mentok GP

`manifest.json` sengaja kosong secara default. Game berjalan **100% prosedural**
(zero external asset) selama `Config.USE_R2_ASSETS = false` di `index.html`.

## Mengaktifkan aset dari Cloudflare R2

1. Upload file ke bucket R2 (misal `dengkul-mentok-gp-assets`) dengan struktur:
   ```
   models/warung.glb
   textures/asphalt_4k.ktx2
   audio/song.ogg
   manifest.json
   ```
2. Isi `manifest.json` (lihat bentuk entri di `AssetManager` pada `index.html`):
   ```json
   {
     "version": 1,
     "models": {
       "warung": { "url": "models/warung.glb" }
     },
     "textures": {
       "asphalt": { "map": "textures/asphalt_4k.ktx2" }
     },
     "audio": {
       "bell": { "url": "audio/bell.ogg" },
       "music": { "url": "audio/song.ogg" }
     }
   }
   ```
   Worker menyajikan file lewat `https://<worker>.workers.dev/assets/<path>` dengan
   `Content-Type` akurat dan `Cache-Control: public, max-age=31536000, immutable`.
3. Di `index.html`:
   ```js
   R2_BASE_URL: 'https://dengkul-mentok-gp-relay.<subdomain>.workers.dev/assets',
   USE_R2_ASSETS: true,
   ```
   `AssetManager` akan memuat manifest dari `R2_BASE_URL/assets/manifest.json` (atau
   path relatif `assets/manifest.json` pada mode statis); bila gagal, otomatis
   fallback ke prosedural.
