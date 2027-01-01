/* ============================================================================
   Dengkul Mentok GP — FASE 9 · UIManager
   • Menu utama live 3D diorama (kamera mengorbit gapura, Warung Madura, NPC,
     pembalap) di balik panel glassmorphism + fly-in mulus ke belakang sepeda.
   • HUD lengkap: speedometer, minimap rute (pemain, AI, shortcut, landmark),
     posisi/putaran, timer, boost, komentator teks lucu, kontrol waktu/cuaca/
     preset/photo/QR.
   • Kontrol sentuh mobile responsif (opsi kidal & invert steering).
   • Pengaturan: volume musik & SFX, sensitivitas kemudi, reduce shake,
     motion blur, kualitas bayangan, dynamic resolution, bahasa ID/EN.
   • Panel debug/benchmark F3.
   • Fase 11: pemilih Arena, roster 6 karakter, split-screen HUD 2–4 pemain.
   ============================================================================ */
import { ARENAS, ARENA_BY_ID, arenaPolyline, DEFAULT_ARENA_ID } from '../world/ArenaRegistry.js';
import { CHARACTER_ROSTER, CHARACTER_BY_ID, DEFAULT_CHARACTER_ID, characterName, characterTagline } from '../characters/CharacterRoster.js';

const STR = {
  id: {
    'title': 'Dengkul Mentok GP',
    'tagline': 'Balapan sepeda anak di jalan kampung. Orang dewasa, sepeda mini, harga diri dipertaruhkan.',
    'btn.freeroam': 'Mulai Free Roam',
    'btn.race': 'Mulai Balapan',
    'btn.settings': 'Pengaturan',
    'btn.photo': 'Photo Mode',
    'btn.qr': 'Main via HP (QR)',
    'btn.back': 'Kembali',
    'btn.resume': 'Lanjut',
    'btn.restart': 'Ulangi',
    'btn.menu': 'Menu Utama',
    'menu.quick': 'Cepat',
    'menu.lang': 'Bahasa',
    'menu.scene': 'Scene',
    'menu.cust': 'Kustomisasi Pembalap',
    'menu.arena': 'Arena', 'menu.players': 'Pemain', 'menu.split': 'Split Layar',
    'split.vertical': 'Kiri–Kanan', 'split.horizontal': 'Atas–Bawah',
    'menu.roster': 'Pilih Karakter', 'arena.length': 'Panjang', 'arena.turns': 'Tikungan tajam',
    'arena.difficulty': 'Kesulitan', 'arena.preview': 'Preview rute',
    'roster.title': 'Pilih Karakter', 'roster.slot': 'Slot Pemain',
    'roster.previewHint': 'Geser area 3D di kanan untuk memutar karakter.',
    'roster.speed': 'Top Speed', 'roster.accel': 'Akselerasi', 'roster.balance': 'Keseimbangan', 'roster.boost': 'Boost',
    'roster.horn': 'Klakson khas', 'roster.use': 'Pakai', 'roster.used': 'Terpilih',
    'split.pos': 'Posisi', 'split.lap': 'Putaran', 'split.p1': 'P1', 'split.p2': 'P2', 'split.p3': 'P3', 'split.p4': 'P4',
    'toast.gp': 'Gamepad terdeteksi',
    'hud.pos': 'Posisi',
    'hud.lap': 'Putaran',
    'hud.time': 'Waktu',
    'hud.speed': 'Kecepatan',
    'hud.boost': 'Boost',
    'hud.gas': 'GAS',
    'hud.best': 'Rekor',
    'surf.aspal': 'aspal', 'surf.paving': 'paving', 'surf.tanah': 'tanah',
    'surf.genangan': 'genangan', 'surf.jembatan': 'jembatan', 'surf.rumput': 'rumput',
    'hud.freeroam': 'FREE ROAM',
    'hud.finish': 'FINISH',
    'hud.start': 'START',
    'hud.go': 'GO!',
    'set.audio': 'Audio',
    'set.music': 'Volume Musik',
    'set.sfx': 'Volume SFX',
    'set.mute': 'Bisu',
    'set.control': 'Kontrol',
    'set.sens': 'Sensitivitas Kemudi',
    'set.invert': 'Invert Steering',
    'set.lefty': 'Kontrol Kidal (mobile)',
    'set.touch': 'Tampilkan Tombol Sentuh',
    'set.gfx': 'Grafis',
    'set.shake': 'Kurangi Guncangan Kamera',
    'set.mblur': 'Motion Blur',
    'set.shadow': 'Kualitas Bayangan',
    'set.dynres': 'Dynamic Resolution',
    'set.preset': 'Preset Grafis',
    'set.time': 'Waktu',
    'set.weather': 'Cuaca',
    'set.photo': 'Photo Mode',
    'set.debug': 'Panel Debug (F3)',
    'set.qr': 'Kontrol via HP (QR)',
    'time.pagi': 'Pagi', 'time.siang': 'Siang', 'time.sore': 'Sore', 'time.malam': 'Malam', 'time.auto': 'Auto',
    'wx.cerah': 'Cerah', 'wx.mendung': 'Mendung', 'wx.gerimis': 'Gerimis',
    'gfx.low': 'Low', 'gfx.medium': 'Medium', 'gfx.high': 'High',
    'lbl.on': 'ON', 'lbl.off': 'OFF',
    'res.title': 'Hasil Balapan',
    'res.place': 'Posisi',
    'res.best': 'Lap Terbaik',
    'res.total': 'Total Waktu',
    'res.top': 'Top Speed',
    'res.wins': 'Total Menang',
    'res.stats': 'Statistik Lucu',
    'res.chicken': 'Ayam terkagetkan',
    'res.puddle': 'Genangan dilindas',
    'res.esteh': 'Es teh diambil',
    'qr.title': 'Main / Kontrol via HP (QR Code)',
    'qr.note': 'Scan QR dengan kamera HP. Mode Controller tidak memuat scene 3D; mode Main Langsung membuka game dengan kontrol sentuh aktif.',
    'qr.room': 'Kode Room', 'qr.new': 'Kode Baru',
    'qr.mode.controller': 'Controller Nirkabel (Gamepad HP)', 'qr.mode.game': 'Main Langsung di HP',
    'qr.status': 'Status', 'qr.latency': 'Latensi', 'qr.transport': 'Transport',
    'qr.waiting': 'Menunggu HP terhubung…', 'qr.connected': 'HP terhubung',
    'qr.retrying': 'Terputus — mencoba ulang…', 'qr.local': 'BroadcastChannel (lokal)',
    'qr.copy': 'Salin Link', 'qr.open': 'Buka Tab Baru', 'qr.copied': 'Link disalin ✓',
    'qr.camera': 'Ganti Kamera', 'qr.pause': 'Jeda', 'qr.tilt': 'Tilt', 'qr.horn': 'Klakson',
    'phone.title': 'Gamepad HP', 'phone.room': 'Room', 'phone.wait': 'Menunggu PC…', 'phone.on': 'Terhubung',
    'phone.tiltOn': 'Tilt aktif', 'phone.tiltDenied': 'Izin tilt ditolak', 'phone.rotate': 'Putar HP ke landscape untuk pengalaman terbaik',
    'btn.cancel': 'Batal', 'btn.close': 'Tutup', 'btn.startRace': 'Mulai Balapan!', 'btn.exitrace': 'Keluar Balapan',
    'cust.title': 'Kustomisasi Pembalap & Sepeda',
    'cust.hint': 'Atur karakter dan sepedamu sebelum turun ke jalan. Perubahan langsung terlihat di diorama.',
    'cust.rider': 'Pembalap', 'cust.bike': 'Sepeda',
    'cust.skin': 'Warna Kulit', 'skin.sawo': 'Sawo Matang', 'skin.dark': 'Gelap', 'skin.langsat': 'Langsat', 'skin.bule': 'Bule',
    'cust.shirt': 'Baju', 'shirt.kaos': 'Kaos', 'shirt.jersey': 'Jersey', 'shirt.batik': 'Batik',
    'cust.bottom': 'Celana', 'bottom.pendek': 'Pendek', 'bottom.sarung': 'Sarung',
    'cust.hat': 'Tutup Kepala', 'hat.helm': 'Helm', 'hat.topi': 'Topi', 'hat.peci': 'Peci', 'hat.none': 'Tanpa',
    'cust.hatColor': 'Warna Tutup Kepala', 'cust.frameColor': 'Warna Rangka',
    'cust.basket': 'Keranjang', 'cust.basketType': 'Jenis Keranjang', 'basket.plastik': 'Plastik', 'basket.rotan': 'Rotan',
    'cust.tassels': 'Rumbai Setang', 'cust.trainers': 'Roda Bantu',
    'toast.reset': 'Posisi di-reset ke jalan', 'toast.bell': 'Tiiiin! 🛎️', 'toast.crash': 'Aduh! 🤕',
    'toast.photoOn': 'Photo Mode: kamera bebas, FOV & DOF aktif', 'toast.photoOff': 'Keluar Photo Mode',
    'toast.cam': 'Kamera', 'cam.chase': 'Third-person', 'cam.pov': 'First-person POV', 'cam.cine': 'Cinematic',
    'toast.roam': 'keliling kampung bebas',
    'toast.readyPre': 'Siap! 3 putaran melawan', 'toast.readyPost': 'pembalap AI',
    'toast.winner': '🏆 JUARA 1! Kamu juara kampung!', 'toast.finishPos': 'Finish! Posisi',
    'toast.kopi': '☕ Kopi saset! Boost!', 'toast.esteh': '🧋 Es teh! Boost!',
    'photo.save': 'Simpan PNG (2×)', 'photo.exit': 'Keluar (P)',
    'photo.note': 'WASD/QE + drag mouse untuk kamera bebas. Dunia beku.',
    'pause': 'Jeda',
    'dbg.fps': 'FPS', 'dbg.frame': 'Frame time', 'dbg.renderer': 'Renderer',
    'dbg.calls': 'Draw calls', 'dbg.tris': 'Triangles', 'dbg.tex': 'Tekstur PBR',
    'dbg.scale': 'Skala resolusi', 'dbg.inst': 'InstancedMesh', 'dbg.npc': 'NPC aktif',
    'dbg.pos': 'Posisi', 'dbg.speed': 'Kecepatan', 'dbg.zone': 'Zona'
  },
  en: {
    'title': 'Dengkul Mentok GP',
    'tagline': 'Kids-bike racing down village lanes. Grown-ups, tiny bikes, pride at stake.',
    'btn.freeroam': 'Start Free Roam',
    'btn.race': 'Start Race',
    'btn.settings': 'Settings',
    'btn.photo': 'Photo Mode',
    'btn.qr': 'Play on Phone (QR)',
    'btn.back': 'Back',
    'btn.resume': 'Resume',
    'btn.restart': 'Restart',
    'btn.menu': 'Main Menu',
    'menu.quick': 'Quick Actions',
    'menu.lang': 'Language',
    'menu.scene': 'Scene',
    'menu.cust': 'Rider Customisation',
    'menu.arena': 'Arena', 'menu.players': 'Players', 'menu.split': 'Split Screen',
    'split.vertical': 'Side by Side', 'split.horizontal': 'Top / Bottom',
    'menu.roster': 'Choose Character', 'arena.length': 'Length', 'arena.turns': 'Sharp turns',
    'arena.difficulty': 'Difficulty', 'arena.preview': 'Route preview',
    'roster.title': 'Choose Character', 'roster.slot': 'Player Slot',
    'roster.previewHint': 'Drag the 3D area on the right to rotate the character.',
    'roster.speed': 'Top Speed', 'roster.accel': 'Acceleration', 'roster.balance': 'Balance', 'roster.boost': 'Boost',
    'roster.horn': 'Signature horn', 'roster.use': 'Pick', 'roster.used': 'Selected',
    'split.pos': 'Position', 'split.lap': 'Lap', 'split.p1': 'P1', 'split.p2': 'P2', 'split.p3': 'P3', 'split.p4': 'P4',
    'toast.gp': 'Gamepad detected',
    'hud.pos': 'Position',
    'hud.lap': 'Lap',
    'hud.time': 'Time',
    'hud.speed': 'Speed',
    'hud.boost': 'Boost',
    'hud.gas': 'GAS',
    'hud.best': 'Best',
    'surf.aspal': 'asphalt', 'surf.paving': 'paving', 'surf.tanah': 'dirt',
    'surf.genangan': 'puddle', 'surf.jembatan': 'bridge', 'surf.rumput': 'grass',
    'hud.freeroam': 'FREE ROAM',
    'hud.finish': 'FINISH',
    'hud.start': 'START',
    'hud.go': 'GO!',
    'set.audio': 'Audio',
    'set.music': 'Music Volume',
    'set.sfx': 'SFX Volume',
    'set.mute': 'Mute',
    'set.control': 'Controls',
    'set.sens': 'Steering Sensitivity',
    'set.invert': 'Invert Steering',
    'set.lefty': 'Lefty Touch Layout',
    'set.touch': 'Show Touch Buttons',
    'set.gfx': 'Graphics',
    'set.shake': 'Reduce Screen Shake',
    'set.mblur': 'Motion Blur',
    'set.shadow': 'Shadow Quality',
    'set.dynres': 'Dynamic Resolution',
    'set.preset': 'Graphics Preset',
    'set.time': 'Time of Day',
    'set.weather': 'Weather',
    'set.photo': 'Photo Mode',
    'set.debug': 'Debug Panel (F3)',
    'set.qr': 'Phone Controls (QR)',
    'time.pagi': 'Morning', 'time.siang': 'Noon', 'time.sore': 'Evening', 'time.malam': 'Night', 'time.auto': 'Auto',
    'wx.cerah': 'Clear', 'wx.mendung': 'Cloudy', 'wx.gerimis': 'Drizzle',
    'gfx.low': 'Low', 'gfx.medium': 'Medium', 'gfx.high': 'High',
    'lbl.on': 'ON', 'lbl.off': 'OFF',
    'res.title': 'Race Results',
    'res.place': 'Position',
    'res.best': 'Best Lap',
    'res.total': 'Total Time',
    'res.top': 'Top Speed',
    'res.wins': 'Total Wins',
    'res.stats': 'Funny Stats',
    'res.chicken': 'Chickens startled',
    'res.puddle': 'Puddles splashed',
    'res.esteh': 'Iced teas grabbed',
    'qr.title': 'Play / Control on Phone (QR Code)',
    'qr.note': 'Scan the QR with your phone camera. Controller mode skips the 3D scene; Play Directly opens the game with touch controls on.',
    'qr.room': 'Room Code', 'qr.new': 'New Code',
    'qr.mode.controller': 'Wireless Controller (Phone Gamepad)', 'qr.mode.game': 'Play Directly on Phone',
    'qr.status': 'Status', 'qr.latency': 'Latency', 'qr.transport': 'Transport',
    'qr.waiting': 'Waiting for phone…', 'qr.connected': 'Phone connected',
    'qr.retrying': 'Disconnected — retrying…', 'qr.local': 'BroadcastChannel (local)',
    'qr.copy': 'Copy Link', 'qr.open': 'Open New Tab', 'qr.copied': 'Link copied ✓',
    'qr.camera': 'Camera', 'qr.pause': 'Pause', 'qr.tilt': 'Tilt', 'qr.horn': 'Horn',
    'phone.title': 'Phone Gamepad', 'phone.room': 'Room', 'phone.wait': 'Waiting for PC…', 'phone.on': 'Connected',
    'phone.tiltOn': 'Tilt on', 'phone.tiltDenied': 'Tilt permission denied', 'phone.rotate': 'Rotate to landscape for best feel',
    'btn.cancel': 'Cancel', 'btn.close': 'Close', 'btn.startRace': 'Start Race!', 'btn.exitrace': 'Exit Race',
    'cust.title': 'Rider & Bike Customisation',
    'cust.hint': 'Tune your rider and bike before hitting the road. Changes show live in the diorama.',
    'cust.rider': 'Rider', 'cust.bike': 'Bike',
    'cust.skin': 'Skin Tone', 'skin.sawo': 'Tan', 'skin.dark': 'Dark', 'skin.langsat': 'Langsat', 'skin.bule': 'Pale',
    'cust.shirt': 'Shirt', 'shirt.kaos': 'T-shirt', 'shirt.jersey': 'Jersey', 'shirt.batik': 'Batik',
    'cust.bottom': 'Trousers', 'bottom.pendek': 'Shorts', 'bottom.sarung': 'Sarong',
    'cust.hat': 'Headgear', 'hat.helm': 'Helmet', 'hat.topi': 'Cap', 'hat.peci': 'Peci', 'hat.none': 'None',
    'cust.hatColor': 'Headgear Colour', 'cust.frameColor': 'Frame Colour',
    'cust.basket': 'Basket', 'cust.basketType': 'Basket Type', 'basket.plastik': 'Plastic', 'basket.rotan': 'Wicker',
    'cust.tassels': 'Handlebar Tassels', 'cust.trainers': 'Training Wheels',
    'toast.reset': 'Position reset to road', 'toast.bell': 'Ring ring! 🛎️', 'toast.crash': 'Ouch! 🤕',
    'toast.photoOn': 'Photo Mode: free camera, FOV & DOF active', 'toast.photoOff': 'Left Photo Mode',
    'toast.cam': 'Camera', 'cam.chase': 'Third-person', 'cam.pov': 'First-person POV', 'cam.cine': 'Cinematic',
    'toast.roam': 'ride around the village freely',
    'toast.readyPre': 'Ready! 3 laps against', 'toast.readyPost': 'AI riders',
    'toast.winner': '🏆 1ST PLACE! Village champion!', 'toast.finishPos': 'Finish! Position',
    'toast.kopi': '☕ Coffee sachet! Boost!', 'toast.esteh': '🧋 Iced tea! Boost!',
    'photo.save': 'Save PNG (2×)', 'photo.exit': 'Exit (P)',
    'photo.note': 'WASD/QE + mouse drag for free camera. World frozen.',
    'pause': 'Paused',
    'dbg.fps': 'FPS', 'dbg.frame': 'Frame time', 'dbg.renderer': 'Renderer',
    'dbg.calls': 'Draw calls', 'dbg.tris': 'Triangles', 'dbg.tex': 'PBR texture',
    'dbg.scale': 'Resolution scale', 'dbg.inst': 'InstancedMesh', 'dbg.npc': 'Active NPCs',
    'dbg.pos': 'Position', 'dbg.speed': 'Speed', 'dbg.zone': 'Zone'
  }
};

const COMMENT = {
  id: {
    boost: ['Ayo ngebut! Es tehnya manjur!', 'Gas pol, dengkul jangan mentok!', 'Boost! Sandal jepit pun terbang!'],
    crash: ['Aduh, temboknya lebih keras dari nyali!', 'Waduh, dengkul nabrak lagi!', 'Jangan mager, bangun dan gas lagi!'],
    overtake: ['Menyalip! Kampung heboh!', 'Salipan liar ala pasar pagi!', 'Posisi naik, tetangga melongo!'],
    warung: ['Le Wat Warung Madura — ada es teh gratis?', 'Bau gorengan bikin fokus buyar!', 'Warung Madura: pusat energi kampung!'],
    bell: ['Tiiin! Warga pada nengok!', 'Bel berbunyi, ayam bersiap kabur!'],
    chicken: ['Ayam kampung kaget! Bulunya berhamburan!', 'Kok-kok-kok! Minggir, ayam!'],
    puddle: ['Cipratan! Celana basah semua!', 'Genangan dilindas, bye bye kering!'],
    finishWin: ['JUARA! Nama kamu jadi cerita rakyat!', 'Juara kampung! Dengkul legendaris!'],
    finishLose: ['Belum rezeki, coba lagi ya!', 'Masih ada balapan berikutnya!']
  },
  en: {
    boost: ['Go go go! The iced tea works!', 'Full throttle, mind your knees!', 'Boost! Even your flip-flops fly!'],
    crash: ['Ouch — the wall is harder than pride!', 'Oof, knees met concrete again!', 'Get up and ride, champion!'],
    overtake: ['Overtake! The village goes wild!', 'Cheeky pass, market-day style!', 'Up a spot — neighbours are stunned!'],
    warung: ['Passing Warung Madura — free iced tea?', 'Fried snacks smell, focus leaves!', 'Warung Madura: the village power station!'],
    bell: ['Ring ring! Everyone turns!', 'Bell rings, chickens scatter!'],
    chicken: ['Chicken startled! Feathers everywhere!', 'Cluck cluck! Out of the way!'],
    puddle: ['Splash! Soaked trousers!', 'Puddle crushed — so long, dry days!'],
    finishWin: ['CHAMPION! Village legend status!', 'Winner! Knees of steel!'],
    finishLose: ['Not this time — try again!', 'There is always the next race!']
  }
};

const CSS = `
body.f9 #toolbar, body.f9 #hud { display: none !important; }
#ui-root { position: fixed; inset: 0; z-index: 40; pointer-events: none; font-family: "Segoe UI", system-ui, sans-serif; color: #ffe9cf; }
#ui-root .panel { pointer-events: auto; }
/* ---------- MAIN MENU ---------- */
#f9-menu { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  background: radial-gradient(ellipse at 50% 40%, rgba(10,6,3,0.18), rgba(6,4,2,0.72)); backdrop-filter: blur(2px); }
#f9-menu.is-hidden { display: none; }
#f9-menu .card { width: min(560px, 92vw); padding: 26px 28px; border-radius: 22px;
  background: linear-gradient(160deg, rgba(28,16,8,0.72), rgba(12,8,5,0.78));
  border: 1px solid rgba(255,180,90,0.32); box-shadow: 0 24px 70px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,220,170,0.12);
  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); }
#f9-menu h1 { margin: 0; font-size: 34px; letter-spacing: 0.5px; background: linear-gradient(90deg,#ffd08a,#ff8a3d);
  -webkit-background-clip: text; background-clip: text; color: transparent; }
#f9-menu .sub { margin: 6px 0 18px; font-size: 13px; color: #c9a279; line-height: 1.5; }
#f9-menu .row { display: flex; gap: 10px; flex-wrap: wrap; }
.f9-btn { flex: 1 1 auto; min-width: 140px; padding: 12px 16px; border-radius: 12px; cursor: pointer;
  border: 1px solid rgba(255,180,90,0.3); background: rgba(255,180,90,0.08); color: #ffe9cf;
  font: 600 14px "Segoe UI", system-ui, sans-serif; transition: transform .08s, background .15s; }
.f9-btn:hover { background: rgba(255,180,90,0.22); }
.f9-btn:active { transform: translateY(1px); }
.f9-btn.primary { background: linear-gradient(180deg,#ffa03c,#ff6e14); color: #1a0d05; border-color: #ffd28c; }
.f9-btn.ghost { flex: 0 1 auto; min-width: 0; font-size: 12px; padding: 8px 12px; }
#f9-menu .langs { display: flex; gap: 6px; margin-top: 14px; }
#f9-menu .langs .f9-btn { min-width: 0; flex: 0 1 auto; padding: 6px 12px; font-size: 12px; }
#f9-menu .langs .is-active { background: linear-gradient(180deg,#ffa03c,#ff6e14); color: #1a0d05; }
/* ---------- SETTINGS / PAUSE / RESULT ---------- */
.f9-modal { position: absolute; inset: 0; display: none; align-items: center; justify-content: center; background: rgba(6,4,2,0.66); backdrop-filter: blur(3px); }
.f9-modal.is-visible { display: flex; }
.f9-modal .card { width: min(620px, 94vw); max-height: 86vh; overflow: auto; padding: 20px 22px; border-radius: 18px;
  background: linear-gradient(160deg, rgba(26,15,8,0.86), rgba(12,8,5,0.9)); border: 1px solid rgba(255,180,90,0.3);
  box-shadow: 0 24px 70px rgba(0,0,0,0.6); }
.f9-modal h2 { margin: 0 0 12px; font-size: 19px; color: #ffb066; letter-spacing: 0.6px; }
.f9-modal h3 { margin: 16px 0 6px; font-size: 12px; letter-spacing: 1.4px; text-transform: uppercase; color: #b98f68; }
.f9-set { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 5px 0; font-size: 13px; }
.f9-set input[type=range] { width: 140px; accent-color: #ff8a3d; }
.f9-seg { display: flex; gap: 5px; flex-wrap: wrap; }
.f9-seg button { padding: 5px 10px; border-radius: 8px; font-size: 11.5px; cursor: pointer; font-family: inherit;
  border: 1px solid rgba(255,180,90,0.28); background: rgba(255,180,90,0.07); color: #ffe9cf; }
.f9-seg button.is-active { background: linear-gradient(180deg,#ffa03c,#ff6e14); color: #1a0d05; font-weight: 700; border-color: #ffd28c; }
.f9-toggle { width: 46px; height: 24px; border-radius: 999px; background: rgba(255,255,255,0.14); position: relative; cursor: pointer; border: none; }
.f9-toggle::after { content: ''; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #ffb066; transition: transform .16s; }
.f9-toggle.is-on { background: rgba(255,138,61,0.5); }
.f9-toggle.is-on::after { transform: translateX(22px); background: #fff3d6; }
/* ---------- HUD FASE 9 ---------- */
#f9-hud { position: absolute; inset: 0; display: none; }
#f9-hud.is-visible { display: block; }
#f9-hud.is-hidden { display: none !important; }
/* quick controls: waktu, cuaca, preset, photo, QR, balapan */
#f9-quick { position: absolute; left: 16px; top: 14px; display: flex; flex-wrap: wrap; gap: 6px;
  max-width: calc(100% - 230px); pointer-events: auto; }
.f9-qrow { display: flex; align-items: center; gap: 4px; padding: 4px 6px; border-radius: 12px;
  background: rgba(12,8,5,0.58); border: 1px solid rgba(255,180,90,0.24); backdrop-filter: blur(6px); }
.f9-qrow .f9-qlabel { font-size: 9px; letter-spacing: 0.8px; text-transform: uppercase; color: #b98f68; padding: 0 3px; }
.f9-qrow button { padding: 3px 8px; border-radius: 8px; cursor: pointer; font: 600 10.5px "Segoe UI", system-ui, sans-serif;
  border: 1px solid rgba(255,180,90,0.25); background: rgba(255,180,90,0.06); color: #ffe9cf; }
.f9-qrow button:hover { background: rgba(255,180,90,0.18); }
.f9-qrow button.is-active { background: linear-gradient(180deg,#ffa03a,#ff6e14); color: #1a0d05; border-color: #ffd28c; }
.f9-qrow button#f9-hud-photo, .f9-qrow button#f9-hud-qr, .f9-qrow button#f9-hud-race { font-weight: 700; }
.f9-sw { width: 28px; height: 28px; border-radius: 50%; padding: 0; cursor: pointer;
  border: 2px solid rgba(255,255,255,0.22); }
.f9-sw.is-active { border-color: #fff; box-shadow: 0 0 0 2px #ff8a3d; }
.f9-hint { margin: 0 0 10px; font-size: 12px; color: #c9a279; line-height: 1.5; }
/* ---------- FASE 11: MENU ARENA / ROSTER / SPLIT HUD ---------- */
#f9-menu .card { max-height: 94vh; overflow: auto; }
.f9-menu-mp { margin-top: 10px; padding-top: 8px; border-top: 1px solid rgba(255,180,90,0.18); }
.f9-arena-row { display: flex; gap: 10px; align-items: center; margin: 6px 0 8px; }
#f9-arena-preview { width: 180px; height: 86px; border-radius: 10px; background: rgba(12,8,5,0.55); border: 1px solid rgba(255,180,90,0.22); }
#f9-arena-info { font-size: 11px; color: #c9a279; line-height: 1.5; flex: 1; }
#f9-arena-info b { color: #ffe9cf; }
.f9-modal.roster-modal { background: linear-gradient(90deg, rgba(6,4,2,0.9) 0%, rgba(6,4,2,0.82) 45%, rgba(6,4,2,0.0) 58%, rgba(6,4,2,0.0) 100%);
  backdrop-filter: none; justify-content: flex-start; align-items: stretch; padding: 3vh 0 3vh 3vw; }
.roster-card { width: min(440px, 46vw); max-height: 94vh; overflow: auto; z-index: 2; position: relative; }
.roster-drag { position: absolute; right: 0; top: 0; bottom: 0; width: 54%; cursor: grab; z-index: 1; }
.roster-list { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px; }
.roster-item { text-align: left; padding: 8px 10px; border-radius: 12px; cursor: pointer; font-family: inherit;
  border: 1px solid rgba(255,180,90,0.22); background: rgba(255,180,90,0.06); color: #ffe9cf; }
.roster-item:hover { background: rgba(255,180,90,0.16); }
.roster-item.is-active { border-color: #ffd28c; background: rgba(255,138,61,0.22); }
.roster-item .ri-name { font-size: 12px; font-weight: 700; margin-bottom: 4px; }
.roster-item .ri-role { font-size: 9.5px; color: #b98f68; margin-bottom: 5px; }
.roster-item .ri-stat { display: flex; align-items: center; gap: 4px; font-size: 9px; color: #c9a279; }
.roster-item .ri-bar { flex: 1; height: 4px; border-radius: 3px; background: rgba(255,255,255,0.12); overflow: hidden; }
.roster-item .ri-bar i { display: block; height: 100%; background: linear-gradient(90deg,#ff8a3d,#ffd08a); }
.roster-item .ri-horn { margin-top: 4px; font-size: 8.5px; color: #8ef2a8; }
body.split-on #f9-hud #f9-minimap, body.split-on #f9-hud #f9-speedo,
body.split-on #f9-hud #f9-quick, body.split-on #game-hud { display: none !important; }
#f9-split-hud { position: absolute; inset: 0; display: none; pointer-events: none; }
#f9-split-hud.is-visible { display: block; }
.sp-view { position: absolute; display: flex; align-items: flex-end; justify-content: space-between;
  gap: 8px; padding: 12px; box-sizing: border-box; pointer-events: none; }
.sp-info { font-family: "Segoe UI", system-ui, sans-serif; text-shadow: 0 1px 4px rgba(0,0,0,0.8); }
.sp-name { display: block; font-size: 12px; font-weight: 800; letter-spacing: 0.4px; }
.sp-pos, .sp-lap { display: inline-block; margin-right: 8px; font: 700 12px ui-monospace, Consolas, monospace; color: #fff3d6; }
.sp-speed { text-align: right; font-family: ui-monospace, Consolas, monospace; text-shadow: 0 1px 4px rgba(0,0,0,0.8); }
.sp-speed b { font-size: 26px; color: #fff3d6; }
.sp-speed small { font-size: 9px; color: #c9a279; margin-left: 3px; }
.sp-boost { width: 110px; height: 5px; border-radius: 4px; background: rgba(255,255,255,0.16); margin-top: 4px; overflow: hidden; margin-left: auto; }
.sp-boost i { display: block; height: 100%; width: 100%; background: linear-gradient(90deg,#ff8a3d,#7fe4ff); }
.sp-mini { width: 132px; height: 132px; border-radius: 12px; background: rgba(12,8,5,0.6); border: 1px solid rgba(255,180,90,0.28); }
.sp-view[data-bottom="1"] { align-items: flex-end; }
@media (max-width: 900px) {
  .roster-card { width: min(420px, 92vw); }
  .f9-modal.roster-modal { background: rgba(6,4,2,0.86); padding: 3vh 3vw; }
  .roster-drag { display: none; }
}
/* ---------- QR MODAL (FASE 10) ---------- */
#f9-qr .card { width: min(700px, 95vw); }
.qr-tabs { margin: 4px 0 12px; }
.qr-body { display: flex; gap: 16px; align-items: flex-start; flex-wrap: wrap; }
.qr-box { flex: 0 0 auto; padding: 10px; border-radius: 16px; background: #fff;
  box-shadow: 0 8px 26px rgba(0,0,0,0.35); }
#qr-canvas { display: block; width: 240px; height: 240px; image-rendering: pixelated; }
.qr-info { flex: 1 1 260px; min-width: 220px; font-size: 12px; }
.qr-url { font: 11px ui-monospace, Consolas, monospace; color: #ffe9cf; word-break: break-all;
  background: rgba(255,180,90,0.08); border: 1px solid rgba(255,180,90,0.22);
  border-radius: 10px; padding: 8px 10px; margin-bottom: 8px; }
.qr-room { display: flex; align-items: center; gap: 8px; }
#qr-room { font: 700 17px ui-monospace, Consolas, monospace; letter-spacing: 3px; color: #ffd08a; }
#qr-status.is-on { color: #8ef2a8; }
#qr-status.is-off { color: #ff9d7a; }
/* ---------- FULLSCREEN PHONE CONTROLLER (FASE 10) ---------- */
body.dmgp-phone { margin: 0; overflow: hidden; background: #100a06; }
body.dmgp-phone #loading, body.dmgp-phone #toolbar, body.dmgp-phone #hud,
body.dmgp-phone #game-hud, body.dmgp-phone #viewport, body.dmgp-phone #photo-ui,
body.dmgp-phone #ui-root, body.dmgp-phone #gh-toast, body.dmgp-phone #speedlines { display: none !important; }
#phone-pad { position: fixed; inset: 0; z-index: 2147483000; display: flex; flex-direction: column;
  font-family: "Segoe UI", system-ui, sans-serif; color: #ffe9cf; touch-action: none;
  user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
  background: radial-gradient(ellipse at 50% 0%, #24150b, #0c0805 70%); pointer-events: auto; }
#phone-pad .pp-head { display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: max(10px, env(safe-area-inset-top)) 14px 8px; font-size: 12px; }
#phone-pad .pp-title { font-weight: 700; letter-spacing: 1px; color: #ffb066; }
#phone-pad .pp-chip { font: 11px ui-monospace, Consolas, monospace; padding: 5px 10px; border-radius: 999px;
  border: 1px solid rgba(255,180,90,0.3); background: rgba(12,8,5,0.6); }
#phone-pad .pp-chip.on { color: #8ef2a8; border-color: rgba(142,242,168,0.45); }
#phone-pad .pp-chip.off { color: #ff9d7a; border-color: rgba(255,157,122,0.45); }
#phone-pad .pp-body { flex: 1; display: flex; justify-content: space-between; align-items: center;
  gap: 12px; padding: 6px 16px calc(14px + env(safe-area-inset-bottom)); }
#phone-pad .pp-cluster { display: grid; gap: 10px; }
#phone-pad .pp-steer { grid-template-columns: 1fr 1fr; align-items: end; }
#phone-pad .pp-steer button { width: 120px; height: 120px; border-radius: 26px; font-size: 44px; }
#phone-pad .pp-pedals { grid-template-columns: 1fr 1fr; justify-items: end; }
#phone-pad .pp-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; max-width: 260px; }
#phone-pad button.btn { border: 1px solid rgba(255,200,130,0.42); background: rgba(28,18,10,0.65); color: #ffe9cf;
  font: 700 13px "Segoe UI", system-ui, sans-serif; border-radius: 20px; padding: 12px 14px;
  touch-action: none; cursor: pointer; transition: transform .05s, background .1s; }
#phone-pad button.btn:active, #phone-pad button.btn.is-down { background: rgba(255,138,61,0.75); color: #1a0d05; transform: scale(0.96); }
#phone-pad button.btn.is-active { background: linear-gradient(180deg,#8ef2a8,#3ac46a); color: #06210e; }
#phone-pad .pp-big { width: 116px; height: 116px; border-radius: 999px; font-size: 18px; }
#phone-pad .pp-small { font-size: 11px; padding: 10px 12px; border-radius: 14px; }
#phone-pad .pp-note { text-align: center; font-size: 10px; color: #b98f68; padding: 0 10px 8px; }
@media (orientation: portrait) {
  #phone-pad .pp-steer button { width: 96px; height: 96px; }
  #phone-pad .pp-big { width: 88px; height: 88px; }
}
#f9-speedo { position: absolute; right: 22px; bottom: 22px; width: 168px; height: 168px; }
#f9-speedo svg { width: 100%; height: 100%; transform: rotate(135deg); }
#f9-speedo .val { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
  font-family: ui-monospace, Consolas, monospace; }
#f9-speedo .val b { font-size: 30px; color: #fff3d6; line-height: 1; }
#f9-speedo .val span { font-size: 10px; letter-spacing: 1.5px; color: #b98f68; margin-top: 4px; }
#f9-minimap { position: absolute; left: 18px; bottom: 18px; width: 168px; height: 168px; border-radius: 16px;
  background: rgba(12,8,5,0.6); border: 1px solid rgba(255,180,90,0.28); backdrop-filter: blur(6px); padding: 6px; }
#f9-minimap canvas { width: 100%; height: 100%; display: block; }
#f9-comment { position: absolute; left: 50%; top: 12%; transform: translateX(-50%) translateY(-6px);
  padding: 8px 20px; border-radius: 999px; background: rgba(12,8,5,0.72); border: 1px solid rgba(255,196,110,0.42);
  font: 600 14px ui-monospace, Consolas, monospace; color: #ffe9cf; opacity: 0; transition: opacity .2s, transform .2s;
  max-width: 76vw; text-align: center; }
#f9-comment.is-visible { opacity: 1; transform: translateX(-50%) translateY(0); }
#f9-topbtns { position: absolute; right: 16px; top: 14px; display: flex; gap: 6px; pointer-events: auto; }
#f9-topbtns button { width: 40px; height: 40px; border-radius: 12px; cursor: pointer; font-size: 16px;
  background: rgba(12,8,5,0.62); border: 1px solid rgba(255,180,90,0.3); color: #ffe9cf; }
#f9-topbtns button:hover { background: rgba(255,180,90,0.2); }
/* ---------- TOUCH CONTROLS ---------- */
#f9-touch { position: absolute; inset: 0; display: none; }
#f9-touch.is-visible { display: block; }
#f9-touch button { position: absolute; border-radius: 50%; border: 1px solid rgba(255,200,130,0.45);
  background: rgba(20,12,7,0.5); color: #ffe9cf; font-size: 22px; backdrop-filter: blur(4px);
  width: 74px; height: 74px; touch-action: none; user-select: none; -webkit-user-select: none; }
#f9-touch button:active, #f9-touch button.is-down { background: rgba(255,138,61,0.55); color: #1a0d05; }
#f9-touch .t-left { left: 22px; bottom: 128px; }
#f9-touch .t-right { left: 112px; bottom: 128px; }
#f9-touch .t-gas { right: 22px; bottom: 128px; width: 92px; height: 92px; font-size: 14px; }
#f9-touch .t-brake { right: 124px; bottom: 128px; width: 64px; height: 64px; font-size: 13px; }
#f9-touch .t-boost { right: 36px; bottom: 228px; width: 64px; height: 64px; font-size: 13px; }
#f9-touch .t-jump { right: 118px; bottom: 208px; width: 60px; height: 60px; font-size: 13px; }
#f9-touch .t-horn { left: 22px; bottom: 222px; width: 58px; height: 58px; font-size: 13px; }
#f9-touch .t-cam { left: 92px; bottom: 222px; width: 58px; height: 58px; font-size: 13px; }
#f9-touch.is-lefty .t-left { left: auto; right: 112px; }
#f9-touch.is-lefty .t-right { left: auto; right: 22px; }
#f9-touch.is-lefty .t-gas { right: auto; left: 22px; }
#f9-touch.is-lefty .t-brake { right: auto; left: 124px; }
#f9-touch.is-lefty .t-boost { right: auto; left: 36px; }
#f9-touch.is-lefty .t-jump { right: auto; left: 118px; }
/* ---------- DEBUG PANEL F3 ---------- */
#f9-debug { position: absolute; left: 16px; top: 66px; padding: 10px 14px; border-radius: 12px; display: none;
  background: rgba(8,6,4,0.74); border: 1px solid rgba(255,180,90,0.28); font: 11px ui-monospace, Consolas, monospace;
  line-height: 1.7; min-width: 236px; }
#f9-debug.is-visible { display: block; }
#f9-debug .k { color: #b98f68; display: inline-block; min-width: 108px; }
#f9-debug .v { color: #ffe9cf; }
#photo-ui { z-index: 60; }
`;

const DEFAULT_SETTINGS = {
  music: 0.35, sfx: 0.75, muted: false,
  sens: 1.0, invert: false, lefty: false, touch: false,
  reduceShake: false, motionBlur: true, shadows: true, dynRes: true,
  lang: 'id',
  arenaId: DEFAULT_ARENA_ID,
  players: 1,
  split: 'vertical',
  roster: ['pakrt', 'kangwarung', 'masojek', 'buibu'],
  custom: {
    skin: 'skin_sawo', shirt: 'kaos', bottom: 'pendek', hat: 'helm',
    hatColor: 0xd93a2a, frameColor: 0x1f6fd0, basket: true, basketType: 'plastik',
    tassels: true, trainingWheels: true
  }
};

export class UIManager {
  constructor({ app }) {
    this.app = app;
    this.lang = 'id';
    this.menuOpen = false;
    this.paused = false;
    this.debugOpen = false;
    this.settingsOpen = false;
    this.touchVisible = false;
    this.flyT = -1;
    this.flyDur = 1.7;
    this._commentT = 0;
    this._dioT = 0;
    this._fps = 0; this._frameMs = 0;
    this.settings = Object.assign({}, DEFAULT_SETTINGS, this._loadSettings());
    this.settings.custom = Object.assign({}, DEFAULT_SETTINGS.custom, this.settings.custom || {});
    if (!Array.isArray(this.settings.roster)) this.settings.roster = DEFAULT_SETTINGS.roster.slice();
    if (!ARENA_BY_ID[this.settings.arenaId]) this.settings.arenaId = DEFAULT_ARENA_ID;
    this.rosterOpen = false;
    this.rosterSlot = 0;
    this._previewSpin = 0;
    this._previewBaseYaw = 0;
    this._splitCount = 0;
    this._previewT = 0;
    // Fase 10: mode "main langsung di HP" (?mode=phone) otomatis mengaktifkan kontrol sentuh.
    try {
      const qp = new URLSearchParams(location.search);
      if (qp.get('mode') === 'phone' || qp.get('touch') === '1') this.settings.touch = true;
    } catch (e) { /* abaikan */ }
    this.lang = this.settings.lang;
    this._customForRace = false;
    this._quickT = 0;
  }

  /* ================================ MOUNT ================================ */
  mount() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    this.styleEl = style;

    document.body.classList.add('f9');
    const root = document.createElement('div');
    root.id = 'ui-root';
    root.innerHTML = `
      <div id="f9-menu" class="panel">
        <div class="card">
          <h1 data-i18n="title">Dengkul Mentok GP</h1>
          <div class="sub" data-i18n="tagline"></div>
          <div class="row">
            <button class="f9-btn primary" id="f9-start-roam" data-i18n="btn.freeroam"></button>
            <button class="f9-btn" id="f9-start-race" data-i18n="btn.race"></button>
          </div>
          <div class="row" style="margin-top:10px">
            <button class="f9-btn ghost" id="f9-menu-settings" data-i18n="btn.settings"></button>
            <button class="f9-btn ghost" id="f9-menu-roster" data-i18n="menu.roster"></button>
            <button class="f9-btn ghost" id="f9-menu-custom" data-i18n="menu.cust"></button>
            <button class="f9-btn ghost" id="f9-menu-photo" data-i18n="btn.photo"></button>
            <button class="f9-btn ghost" id="f9-menu-qr" data-i18n="btn.qr"></button>
          </div>
          <div class="f9-menu-mp">
            <div class="f9-set"><span data-i18n="menu.arena"></span><div class="f9-seg" id="f9-arena-seg"></div></div>
            <div class="f9-arena-row">
              <canvas id="f9-arena-preview" width="360" height="172"></canvas>
              <div id="f9-arena-info"></div>
            </div>
            <div class="f9-set"><span data-i18n="menu.players"></span>
              <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">
                <div class="f9-seg" id="f9-players-seg">
                  <button data-players="1">1</button><button data-players="2">2</button>
                  <button data-players="3">3</button><button data-players="4">4</button>
                </div>
                <div class="f9-seg" id="f9-split-seg">
                  <button data-split="vertical" data-i18n="split.vertical"></button>
                  <button data-split="horizontal" data-i18n="split.horizontal"></button>
                </div>
              </div>
            </div>
          </div>
          <div class="langs">
            <button class="f9-btn" data-lang="id">Bahasa Indonesia</button>
            <button class="f9-btn" data-lang="en">English</button>
          </div>
        </div>
      </div>

      <div id="f9-hud">
        <div id="f9-quick">
          <div class="f9-qrow" id="f9-q-time">
            <span class="f9-qlabel" data-i18n="set.time"></span>
            <button data-hud-time="siang" data-i18n="time.siang"></button>
            <button data-hud-time="sore" data-i18n="time.sore"></button>
            <button data-hud-time="malam" data-i18n="time.malam"></button>
            <button data-hud-time="auto" data-i18n="time.auto"></button>
          </div>
          <div class="f9-qrow" id="f9-q-weather">
            <span class="f9-qlabel" data-i18n="set.weather"></span>
            <button data-hud-wx="cerah" data-i18n="wx.cerah"></button>
            <button data-hud-wx="mendung" data-i18n="wx.mendung"></button>
            <button data-hud-wx="gerimis" data-i18n="wx.gerimis"></button>
          </div>
          <div class="f9-qrow" id="f9-q-gfx">
            <span class="f9-qlabel" data-i18n="set.gfx"></span>
            <button data-hud-preset="low" data-i18n="gfx.low"></button>
            <button data-hud-preset="medium" data-i18n="gfx.medium"></button>
            <button data-hud-preset="high" data-i18n="gfx.high"></button>
            <button id="f9-hud-photo" data-i18n="btn.photo"></button>
            <button id="f9-hud-qr" data-i18n="btn.qr"></button>
            <button id="f9-hud-race" data-i18n="btn.race"></button>
          </div>
        </div>
        <div id="f9-topbtns">
          <button id="f9-btn-pause" title="Pause">⏸</button>
          <button id="f9-btn-settings" title="Settings">⚙</button>
          <button id="f9-btn-photo" title="Photo Mode">📷</button>
          <button id="f9-btn-race" title="Race">🏁</button>
        </div>
        <div id="f9-comment"></div>
        <div id="f9-minimap"><canvas width="320" height="320"></canvas></div>
        <div id="f9-speedo">
          <svg viewBox="0 0 120 120">
            <circle cx="60" cy="60" r="48" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="9"
              stroke-dasharray="226 302" stroke-linecap="round"/>
            <circle id="f9-speedo-arc" cx="60" cy="60" r="48" fill="none" stroke="#ff8a3d" stroke-width="9"
              stroke-dasharray="0 302" stroke-linecap="round"/>
          </svg>
          <div class="val"><b id="f9-speed">0</b><span data-i18n="hud.speed">KECEPATAN</span></div>
        </div>
        <div id="f9-touch">
          <button class="t-left">◀</button>
          <button class="t-right">▶</button>
          <button class="t-gas" data-i18n="hud.gas" aria-label="Gas">GAS</button>
          <button class="t-brake" aria-label="Brake">⏹</button>
          <button class="t-boost" aria-label="Boost">⚡</button>
          <button class="t-jump" aria-label="Jump">⤒</button>
          <button class="t-horn" aria-label="Horn">🔔</button>
          <button class="t-cam" aria-label="Camera">🎥</button>
        </div>
      </div>

      <div id="f9-settings" class="f9-modal panel"><div class="card">
        <h2 data-i18n="btn.settings"></h2>
        <h3 data-i18n="set.audio"></h3>
        <div class="f9-set"><span data-i18n="set.music"></span><input type="range" id="st-music" min="0" max="1" step="0.01"><span id="st-music-v"></span></div>
        <div class="f9-set"><span data-i18n="set.sfx"></span><input type="range" id="st-sfx" min="0" max="1" step="0.01"><span id="st-sfx-v"></span></div>
        <div class="f9-set"><span data-i18n="set.mute"></span><button class="f9-toggle" id="st-mute"></button></div>
        <h3 data-i18n="set.control"></h3>
        <div class="f9-set"><span data-i18n="set.sens"></span><input type="range" id="st-sens" min="0.5" max="1.8" step="0.05"><span id="st-sens-v"></span></div>
        <div class="f9-set"><span data-i18n="set.invert"></span><button class="f9-toggle" id="st-invert"></button></div>
        <div class="f9-set"><span data-i18n="set.lefty"></span><button class="f9-toggle" id="st-lefty"></button></div>
        <div class="f9-set"><span data-i18n="set.touch"></span><button class="f9-toggle" id="st-touch"></button></div>
        <h3 data-i18n="set.gfx"></h3>
        <div class="f9-set"><span data-i18n="set.shake"></span><button class="f9-toggle" id="st-shake"></button></div>
        <div class="f9-set"><span data-i18n="set.mblur"></span><button class="f9-toggle" id="st-mblur"></button></div>
        <div class="f9-set"><span data-i18n="set.shadow"></span><button class="f9-toggle" id="st-shadow"></button></div>
        <div class="f9-set"><span data-i18n="set.dynres"></span><button class="f9-toggle" id="st-dynres"></button></div>
        <div class="f9-set"><span data-i18n="set.preset"></span>
          <div class="f9-seg" id="st-preset">
            <button data-preset2="low" data-i18n="gfx.low"></button>
            <button data-preset2="medium" data-i18n="gfx.medium"></button>
            <button data-preset2="high" data-i18n="gfx.high"></button>
          </div>
        </div>
        <div class="f9-set"><span data-i18n="set.time"></span>
          <div class="f9-seg" id="st-time">
            <button data-time2="pagi" data-i18n="time.pagi"></button>
            <button data-time2="siang" data-i18n="time.siang"></button>
            <button data-time2="sore" data-i18n="time.sore"></button>
            <button data-time2="malam" data-i18n="time.malam"></button>
            <button data-time2="auto" data-i18n="time.auto"></button>
          </div>
        </div>
        <div class="f9-set"><span data-i18n="set.weather"></span>
          <div class="f9-seg" id="st-weather">
            <button data-weather2="cerah" data-i18n="wx.cerah"></button>
            <button data-weather2="mendung" data-i18n="wx.mendung"></button>
            <button data-weather2="gerimis" data-i18n="wx.gerimis"></button>
          </div>
        </div>
        <h3 data-i18n="menu.lang"></h3>
        <div class="f9-set"><span data-i18n="menu.lang"></span>
          <div class="f9-seg" id="st-lang">
            <button data-lang2="id">Bahasa Indonesia</button>
            <button data-lang2="en">English</button>
          </div>
        </div>
        <h3 data-i18n="menu.scene"></h3>
        <div class="f9-set"><span data-i18n="menu.scene"></span>
          <div class="f9-seg" id="st-scene">
            <button data-scene2="test">Fase 1</button>
            <button data-scene2="gallery">Galeri</button>
            <button data-scene2="village">Dunia Kampung</button>
          </div>
        </div>
        <div class="f9-set" style="margin-top:10px">
          <button class="f9-btn ghost" id="f9-settings-close" data-i18n="btn.back"></button>
          <button class="f9-btn ghost" id="f9-settings-debug" data-i18n="set.debug"></button>
        </div>
      </div></div>

      <div id="f9-result" class="f9-modal panel"><div class="card" id="f9-result-body"></div></div>

      <div id="f9-custom" class="f9-modal panel"><div class="card">
        <h2 data-i18n="cust.title"></h2>
        <p class="f9-hint" data-i18n="cust.hint"></p>
        <h3 data-i18n="cust.rider"></h3>
        <div class="f9-set"><span data-i18n="cust.skin"></span><div class="f9-seg" id="cu-skin">
          <button data-cust-key="skin" data-cust-val="skin_sawo" data-i18n="skin.sawo"></button>
          <button data-cust-key="skin" data-cust-val="skin_dark" data-i18n="skin.dark"></button>
          <button data-cust-key="skin" data-cust-val="skin_langsat" data-i18n="skin.langsat"></button>
          <button data-cust-key="skin" data-cust-val="skin_bule" data-i18n="skin.bule"></button>
        </div></div>
        <div class="f9-set"><span data-i18n="cust.shirt"></span><div class="f9-seg" id="cu-shirt">
          <button data-cust-key="shirt" data-cust-val="kaos" data-i18n="shirt.kaos"></button>
          <button data-cust-key="shirt" data-cust-val="jersey" data-i18n="shirt.jersey"></button>
          <button data-cust-key="shirt" data-cust-val="batik" data-i18n="shirt.batik"></button>
        </div></div>
        <div class="f9-set"><span data-i18n="cust.bottom"></span><div class="f9-seg" id="cu-bottom">
          <button data-cust-key="bottom" data-cust-val="pendek" data-i18n="bottom.pendek"></button>
          <button data-cust-key="bottom" data-cust-val="sarung" data-i18n="bottom.sarung"></button>
        </div></div>
        <div class="f9-set"><span data-i18n="cust.hat"></span><div class="f9-seg" id="cu-hat">
          <button data-cust-key="hat" data-cust-val="helm" data-i18n="hat.helm"></button>
          <button data-cust-key="hat" data-cust-val="topi" data-i18n="hat.topi"></button>
          <button data-cust-key="hat" data-cust-val="peci" data-i18n="hat.peci"></button>
          <button data-cust-key="hat" data-cust-val="none" data-i18n="hat.none"></button>
        </div></div>
        <div class="f9-set"><span data-i18n="cust.hatColor"></span><div class="f9-seg" id="cu-hatcolor">
          <button class="f9-sw" data-cust-key="hatColor" data-cust-val="#d93a2a" style="background:#d93a2a"></button>
          <button class="f9-sw" data-cust-key="hatColor" data-cust-val="#2f7ad0" style="background:#2f7ad0"></button>
          <button class="f9-sw" data-cust-key="hatColor" data-cust-val="#2f8a4a" style="background:#2f8a4a"></button>
          <button class="f9-sw" data-cust-key="hatColor" data-cust-val="#e8b53a" style="background:#e8b53a"></button>
        </div></div>
        <h3 data-i18n="cust.bike"></h3>
        <div class="f9-set"><span data-i18n="cust.frameColor"></span><div class="f9-seg" id="cu-frame">
          <button class="f9-sw" data-cust-key="frameColor" data-cust-val="#1f6fd0" style="background:#1f6fd0"></button>
          <button class="f9-sw" data-cust-key="frameColor" data-cust-val="#d93a2a" style="background:#d93a2a"></button>
          <button class="f9-sw" data-cust-key="frameColor" data-cust-val="#2f8a4a" style="background:#2f8a4a"></button>
          <button class="f9-sw" data-cust-key="frameColor" data-cust-val="#e8b53a" style="background:#e8b53a"></button>
        </div></div>
        <div class="f9-set"><span data-i18n="cust.basket"></span><button class="f9-toggle" id="cu-basket"></button></div>
        <div class="f9-set"><span data-i18n="cust.basketType"></span><div class="f9-seg" id="cu-baskettype">
          <button data-cust-key="basketType" data-cust-val="plastik" data-i18n="basket.plastik"></button>
          <button data-cust-key="basketType" data-cust-val="rotan" data-i18n="basket.rotan"></button>
        </div></div>
        <div class="f9-set"><span data-i18n="cust.tassels"></span><button class="f9-toggle" id="cu-tassels"></button></div>
        <div class="f9-set"><span data-i18n="cust.trainers"></span><button class="f9-toggle" id="cu-trainers"></button></div>
        <div class="f9-set" style="margin-top:12px;justify-content:flex-end">
          <button class="f9-btn ghost" id="f9-custom-close" data-i18n="btn.back"></button>
          <button class="f9-btn ghost" id="f9-custom-cancel" data-i18n="btn.cancel"></button>
          <button class="f9-btn primary" id="f9-custom-start" data-i18n="btn.startRace"></button>
        </div>
      </div></div>

      <div id="f9-pause" class="f9-modal panel"><div class="card">
        <h2 data-i18n="pause"></h2>
        <div class="row" style="display:flex;gap:10px">
          <button class="f9-btn primary" id="f9-pause-resume" data-i18n="btn.resume"></button>
          <button class="f9-btn" id="f9-pause-restart" data-i18n="btn.restart"></button>
          <button class="f9-btn" id="f9-pause-menu" data-i18n="btn.menu"></button>
        </div>
      </div></div>

      <div id="f9-qr" class="f9-modal panel"><div class="card">
        <h2 data-i18n="qr.title"></h2>
        <div class="f9-set"><span data-i18n="qr.room"></span>
          <div class="qr-room"><b id="qr-room">—</b>
            <button class="f9-btn ghost" id="qr-new-room" data-i18n="qr.new"></button></div>
        </div>
        <div class="f9-seg qr-tabs" id="qr-tabs">
          <button data-qr-tab="controller" data-i18n="qr.mode.controller"></button>
          <button data-qr-tab="game" data-i18n="qr.mode.game"></button>
        </div>
        <div class="qr-body">
          <div class="qr-box"><canvas id="qr-canvas" width="296" height="296" aria-label="QR Code"></canvas></div>
          <div class="qr-info">
            <div id="qr-url" class="qr-url"></div>
            <div class="f9-set"><span data-i18n="qr.status"></span><b id="qr-status">—</b></div>
            <div class="f9-set"><span data-i18n="qr.latency"></span><b id="qr-latency">—</b></div>
            <div class="f9-set"><span data-i18n="qr.transport"></span><b id="qr-transport">—</b></div>
            <div class="f9-set" style="justify-content:flex-start;flex-wrap:wrap;margin-top:6px">
              <button class="f9-btn ghost" id="qr-copy" data-i18n="qr.copy"></button>
              <button class="f9-btn ghost" id="qr-open" data-i18n="qr.open"></button>
            </div>
            <p class="f9-hint" style="margin-top:8px" data-i18n="qr.note"></p>
          </div>
        </div>
        <div class="f9-set" style="justify-content:flex-end;margin-top:8px">
          <button class="f9-btn ghost" id="f9-qr-close" data-i18n="btn.back"></button>
        </div>
      </div></div>

      <div id="f9-roster" class="f9-modal roster-modal">
        <div class="card roster-card">
          <h2 data-i18n="roster.title"></h2>
          <div class="f9-set"><span data-i18n="roster.slot"></span><div class="f9-seg" id="roster-slots"></div></div>
          <div id="roster-list" class="roster-list"></div>
          <p class="f9-hint" data-i18n="roster.previewHint"></p>
          <div class="f9-set" style="justify-content:flex-end">
            <button class="f9-btn primary" id="roster-close" data-i18n="btn.back"></button>
          </div>
        </div>
        <div id="roster-drag" class="roster-drag"></div>
      </div>

      <div id="f9-split-hud"></div>
      <div id="f9-debug"></div>
    `;
    document.body.appendChild(root);
    this.root = root;
    this.el = {
      menu: root.querySelector('#f9-menu'),
      hud: root.querySelector('#f9-hud'),
      comment: root.querySelector('#f9-comment'),
      speed: root.querySelector('#f9-speed'),
      arc: root.querySelector('#f9-speedo-arc'),
      minimap: root.querySelector('#f9-minimap canvas'),
      touch: root.querySelector('#f9-touch'),
      settings: root.querySelector('#f9-settings'),
      result: root.querySelector('#f9-result'),
      custom: root.querySelector('#f9-custom'),
      roster: root.querySelector('#f9-roster'),
      rosterList: root.querySelector('#roster-list'),
      rosterSlots: root.querySelector('#roster-slots'),
      rosterDrag: root.querySelector('#roster-drag'),
      splitHud: root.querySelector('#f9-split-hud'),
      arenaSeg: root.querySelector('#f9-arena-seg'),
      arenaPreview: root.querySelector('#f9-arena-preview'),
      arenaInfo: root.querySelector('#f9-arena-info'),
      playersSeg: root.querySelector('#f9-players-seg'),
      splitSeg: root.querySelector('#f9-split-seg'),
      pause: root.querySelector('#f9-pause'),
      qr: root.querySelector('#f9-qr'),
      debug: root.querySelector('#f9-debug')
    };
    this.miniCtx = this.el.minimap.getContext('2d');
    this._prepMinimap();
    this._buildArenaMenu();
    this._buildRosterSlots();
    this._bind();
    this.applyLang(this.lang);
    this.applySettings();
    this._markCustom();
    this._updateCustomStart();
    this._syncQuick();
    this._updateArenaUI();
    // terapkan kustomisasi tersimpan bila berbeda dari rig default
    const rig = this.app.village && this.app.village.playerRig;
    if (rig && rig.cfg) {
      const c = this.settings.custom;
      const diff = Object.keys(c).some((k) => rig.cfg[k] !== c[k]);
      if (diff) this._applyCustomToRig();
    }
  }

  /* ============================== MINIMAP DATA ============================== */
  _prepMinimap() {
    const v = this.app.village;
    if (!v || !v.samples) { this.miniPts = []; return; }
    const S = v.samples;
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (const s of S) {
      if (s.x < minX) minX = s.x; if (s.x > maxX) maxX = s.x;
      if (s.z < minZ) minZ = s.z; if (s.z > maxZ) maxZ = s.z;
    }
    this.mini = { minX, maxX, minZ, maxZ };
    this.miniPts = S.map((s) => ({ x: s.x, z: s.z, zone: s.zone }));
    // landmark dari hotspot
    const hs = this.app._hotspots || {};
    this.miniLandmarks = [];
    if (hs.gapura) this.miniLandmarks.push({ ch: 'G', x: hs.gapura.target[0], z: hs.gapura.target[2], color: '#ffb066', name: 'Gapura' });
    if (hs.warung) this.miniLandmarks.push({ ch: 'W', x: hs.warung.target[0], z: hs.warung.target[2], color: '#ffd166', name: 'Warung' });
    if (hs.jembatan) this.miniLandmarks.push({ ch: 'J', x: hs.jembatan.target[0], z: hs.jembatan.target[2], color: '#7fe4ff', name: 'Jembatan' });
    if (hs.shortcut) this.miniLandmarks.push({ ch: 'S', x: hs.shortcut.target[0], z: hs.shortcut.target[2], color: '#7fe4ff', name: 'Shortcut' });
  }

  _miniXY(x, z, size) {
    const m = this.mini;
    const pad = 12;
    const w = size - pad * 2;
    const span = Math.max(m.maxX - m.minX, m.maxZ - m.minZ) || 1;
    const k = w / span;
    return [pad + (x - m.minX) * k + (w - (m.maxX - m.minX) * k) / 2,
            pad + (z - m.minZ) * k + (w - (m.maxZ - m.minZ) * k) / 2];
  }

  _drawMinimap() {
    if (!this.miniCtx) return;
    this._drawMiniOn(this.miniCtx, this.el.minimap.width, this.app.game);
  }

  _drawMiniOn(ctx, W, g) {
    const v = this.app.village;
    ctx.clearRect(0, 0, W, W);
    if (!v || !this.miniPts.length) return;
    // rute
    ctx.lineWidth = 7; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,180,90,0.30)';
    ctx.beginPath();
    this.miniPts.forEach((p, i) => {
      const [x, y] = this._miniXY(p.x, p.z, W);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath(); ctx.stroke();
    ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,233,207,0.55)';
    ctx.stroke();
    // sorot zona gang (shortcut)
    ctx.strokeStyle = 'rgba(127,228,255,0.85)'; ctx.lineWidth = 5;
    ctx.beginPath();
    let started = false;
    for (const p of this.miniPts) {
      if (p.zone === 'gang') {
        const [x, y] = this._miniXY(p.x, p.z, W);
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
    // landmark (gapura, Warung Madura, jembatan, shortcut)
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const l of (this.miniLandmarks || [])) {
      const [x, y] = this._miniXY(l.x, l.z, W);
      ctx.beginPath(); ctx.arc(x, y, 11, 0, 6.3);
      ctx.fillStyle = 'rgba(10,7,4,0.88)'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = l.color || '#ffb066'; ctx.stroke();
      ctx.fillStyle = l.color || '#ffb066';
      ctx.font = 'bold 12px ui-monospace, Consolas, monospace';
      ctx.fillText(l.ch || '?', x, y + 0.5);
      if (l.name) {
        ctx.font = '8px ui-monospace, Consolas, monospace';
        ctx.fillStyle = 'rgba(255,233,207,0.9)';
        ctx.fillText(l.name, x, y + 18);
      }
    }
    // AI
    const race = this.app.race;
    if (race) {
      for (const a of race.ais) {
        if (!a.active) continue;
        const s = v.samples[Math.floor(a.t * v.samples.length) % v.samples.length];
        const [x, y] = this._miniXY(s.x + s.nx * a.lane, s.z + s.nz * a.lane, W);
        ctx.fillStyle = '#ff9d5c';
        ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 6.3); ctx.fill();
      }
    }
    // pemain
    if (g) {
      const [px, py] = this._miniXY(g.pos.x, g.pos.z, W);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-g.yaw + Math.PI);
      ctx.fillStyle = '#7fe4ff';
      ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(-5.5, 6); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  /* ================================= BIND ================================= */
  _bind() {
    const on = (id, fn) => { const el = this.root.querySelector(id); if (el) el.addEventListener('click', fn); };
    on('#f9-start-roam', () => this.startGame('roam'));
    on('#f9-start-race', () => this.openCustom(true));
    on('#f9-menu-custom', () => this.openCustom(false));
    on('#f9-custom-close', () => this.closeCustom());
    on('#f9-custom-cancel', () => this.closeCustom());
    on('#f9-custom-start', () => {
      const forRace = this._customForRace;
      this.closeCustom();
      if (forRace) this.startGame('race');
    });
    on('#f9-menu-settings', () => this.toggleSettings(true));
    on('#f9-menu-roster', () => this.openRoster());
    on('#roster-close', () => this.closeRoster());
    on('#f9-menu-photo', () => { this.hideMenu(); if (this.app.game) this.app.game.togglePhoto(true); });
    on('#f9-menu-qr', () => this.el.qr.classList.add('is-visible'));
    on('#f9-qr-close', () => this.el.qr.classList.remove('is-visible'));
    on('#f9-settings-close', () => this.toggleSettings(false));
    on('#f9-settings-debug', () => { this.toggleSettings(false); this.toggleDebug(true); });
    on('#f9-btn-pause', () => this.togglePause(true));
    on('#f9-btn-settings', () => this.toggleSettings(true));
    on('#f9-btn-photo', () => { if (this.app.game) this.app.game.togglePhoto(true); });
    on('#f9-btn-race', () => this._toggleRace());
    on('#f9-hud-race', () => this._toggleRace());
    on('#f9-hud-photo', () => { if (this.app.game) this.app.game.togglePhoto(true); });
    on('#f9-hud-qr', () => this.el.qr.classList.add('is-visible'));
    on('#f9-pause-resume', () => this.togglePause(false));
    on('#f9-pause-restart', () => { this.togglePause(false); if (this.app.race) this.app.race.startRace(3); });
    on('#f9-pause-menu', () => { this.togglePause(false); this.showMenu(); });

    // fase 9: quick controls di HUD (waktu / cuaca / preset)
    this.root.querySelectorAll('[data-hud-time]').forEach((b) => b.addEventListener('click', () => {
      const tv = b.getAttribute('data-hud-time');
      if (tv === 'auto') { if (this.app.sky) this.app.sky.setAuto(true); }
      else this.app.setSkyPreset(tv);
      this._syncQuick();
    }));
    this.root.querySelectorAll('[data-hud-wx]').forEach((b) => b.addEventListener('click', () => {
      this.app.setWeather(b.getAttribute('data-hud-wx'));
      this._syncQuick();
    }));
    this.root.querySelectorAll('[data-hud-preset]').forEach((b) => b.addEventListener('click', () => {
      this.app.applyPreset(b.getAttribute('data-hud-preset'));
      this._syncQuick();
    }));

    // Fase 11: jumlah pemain, split, roster (arena di-bind di _buildArenaMenu)
    if (this.el.playersSeg) this.el.playersSeg.querySelectorAll('[data-players]').forEach((b) => b.addEventListener('click', () => {
      this.settings.players = Math.max(1, Math.min(4, parseInt(b.getAttribute('data-players'), 10) || 1));
      this._saveSettings(); this._updateArenaUI();
    }));
    if (this.el.splitSeg) this.el.splitSeg.querySelectorAll('[data-split]').forEach((b) => b.addEventListener('click', () => {
      this.settings.split = b.getAttribute('data-split') === 'horizontal' ? 'horizontal' : 'vertical';
      this._saveSettings(); this._updateArenaUI();
    }));
    if (this.el.rosterSlots) this.el.rosterSlots.querySelectorAll('[data-rslot]').forEach((b) => b.addEventListener('click', () => {
      this.rosterSlot = parseInt(b.getAttribute('data-rslot'), 10) || 0;
      this._renderRoster();
    }));
    if (this.el.rosterDrag) {
      let dragging = false, lastX = 0;
      this.el.rosterDrag.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; this.el.rosterDrag.setPointerCapture && this.el.rosterDrag.setPointerCapture(e.pointerId); });
      this.el.rosterDrag.addEventListener('pointermove', (e) => { if (!dragging) return; this._previewSpin += (e.clientX - lastX) * 0.012; lastX = e.clientX; });
      const stop = () => { dragging = false; };
      this.el.rosterDrag.addEventListener('pointerup', stop);
      this.el.rosterDrag.addEventListener('pointercancel', stop);
    }

    // fase 9: kustomisasi karakter & sepeda
    this.root.querySelectorAll('[data-cust-key]').forEach((b) => b.addEventListener('click', () => {
      const key = b.getAttribute('data-cust-key');
      const raw = b.getAttribute('data-cust-val');
      const def = DEFAULT_SETTINGS.custom[key];
      let val = raw;
      if (typeof def === 'number') val = parseInt(raw.replace('#', ''), 16);
      else if (typeof def === 'boolean') val = raw === 'true' || raw === '1';
      this.settings.custom[key] = val;
      this._saveSettings(); this._applyCustomToRig(); this._markCustom();
    }));
    const custToggle = (id, key) => {
      const el = this.root.querySelector(id);
      if (!el) return;
      el.addEventListener('click', () => {
        this.settings.custom[key] = !this.settings.custom[key];
        this._saveSettings(); this._applyCustomToRig(); this._markCustom();
      });
    };
    custToggle('#cu-basket', 'basket');
    custToggle('#cu-tassels', 'tassels');
    custToggle('#cu-trainers', 'trainingWheels');

    // bahasa (menu + settings)
    this.root.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => this.applyLang(b.dataset.lang)));
    this.root.querySelectorAll('[data-lang2]').forEach((b) => b.addEventListener('click', () => this.applyLang(b.dataset.lang2)));

    // pengaturan
    const bindRange = (id, key, fn) => {
      const el = this.root.querySelector(id);
      if (!el) return;
      el.value = this.settings[key];
      el.addEventListener('input', () => {
        this.settings[key] = parseFloat(el.value);
        this._saveSettings(); this.applySettings();
      });
    };
    bindRange('#st-music', 'music'); bindRange('#st-sfx', 'sfx'); bindRange('#st-sens', 'sens');
    const bindToggle = (id, key) => {
      const el = this.root.querySelector(id);
      if (!el) return;
      el.addEventListener('click', () => {
        this.settings[key] = !this.settings[key];
        this._saveSettings(); this.applySettings();
      });
    };
    bindToggle('#st-mute', 'muted'); bindToggle('#st-invert', 'invert'); bindToggle('#st-lefty', 'lefty');
    bindToggle('#st-touch', 'touch'); bindToggle('#st-shake', 'reduceShake'); bindToggle('#st-mblur', 'motionBlur');
    bindToggle('#st-shadow', 'shadows'); bindToggle('#st-dynres', 'dynRes');

    this.root.querySelectorAll('[data-preset2]').forEach((b) => b.addEventListener('click', () => {
      this.app.applyPreset(b.dataset.preset2);
      this._markSeg('#st-preset', '[data-preset2]', 'preset2', b.dataset.preset2);
      this._syncQuick();
    }));
    this.root.querySelectorAll('[data-time2]').forEach((b) => b.addEventListener('click', () => {
      const tv = b.dataset.time2;
      if (tv === 'auto') { if (this.app.sky) this.app.sky.setAuto(true); }
      else this.app.setSkyPreset(tv);
      this._markSeg('#st-time', '[data-time2]', 'time2', tv);
      this._syncQuick();
    }));
    this.root.querySelectorAll('[data-weather2]').forEach((b) => b.addEventListener('click', () => {
      this.app.setWeather(b.dataset.weather2);
      this._markSeg('#st-weather', '[data-weather2]', 'weather2', b.dataset.weather2);
      this._syncQuick();
    }));
    this.root.querySelectorAll('[data-scene2]').forEach((b) => b.addEventListener('click', () => {
      this.app.switchScene(b.dataset.scene2);
    }));

    // touch buttons
    const touch = this.el.touch;
    const hold = (sel, code) => {
      const el = touch.querySelector(sel);
      if (!el) return;
      const down = (e) => { e.preventDefault(); el.classList.add('is-down'); if (this.app.game) this.app.game.keys.add(code); };
      const up = (e) => { e.preventDefault(); el.classList.remove('is-down'); if (this.app.game) this.app.game.keys.delete(code); };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
    };
    hold('.t-left', 'KeyA'); hold('.t-right', 'KeyD'); hold('.t-gas', 'KeyW');
    hold('.t-brake', 'KeyS'); hold('.t-boost', 'ShiftLeft'); hold('.t-jump', 'Space');
    const tap = (sel, fn) => {
      const el = touch.querySelector(sel);
      if (el) el.addEventListener('pointerdown', (e) => { e.preventDefault(); fn(); });
    };
    tap('.t-horn', () => { if (this.app.game) this.app.game.ringBell(); });
    tap('.t-cam', () => { if (this.app.game) this.app.game.cycleCamera(); });

    // keyboard F3 + Esc
    window.addEventListener('keydown', (e) => {
      if (e.code === 'F3') { e.preventDefault(); this.toggleDebug(); }
      else if (e.code === 'Escape') {
        if (this.el.qr.classList.contains('is-visible')) this.el.qr.classList.remove('is-visible');
        else if (this.el.custom.classList.contains('is-visible')) this.closeCustom();
        else if (this.el.settings.classList.contains('is-visible')) this.toggleSettings(false);
        else if (this.el.result.classList.contains('is-visible')) this.el.result.classList.remove('is-visible');
        else if (this.paused) this.togglePause(false);
        else if (this.app.game && this.app.game.frozen) this.app.game.togglePhoto(false);
        else this.togglePause(true);
      }
    });
  }

  _markSeg(container, sel, dataKey, val) {
    const c = this.root.querySelector(container);
    if (!c) return;
    c.querySelectorAll(sel).forEach((b) => b.classList.toggle('is-active', b.dataset[dataKey] === val));
  }

  /* ========================= KONTROL TAMBAHAN FASE 9 ========================= */
  _toggleRace() {
    const race = this.app.race;
    if (!race) return;
    if (race.state === 'roam' || race.state === 'podium' || race.state === 'finished') {
      this.el.result.classList.remove('is-visible');
      race.startRace(3);
    } else {
      race.stopRace();
    }
    this._syncQuick();
  }

  openCustom(forRace = false) {
    this._customForRace = !!forRace;
    this._markCustom();
    this._updateCustomStart();
    this.el.custom.classList.add('is-visible');
  }

  closeCustom() {
    this._customForRace = false;
    this.el.custom.classList.remove('is-visible');
  }

  _updateCustomStart() {
    const b = this.root.querySelector('#f9-custom-start');
    if (b) b.textContent = this._customForRace ? this.t('btn.startRace') : this.t('btn.close');
  }

  _applyCustomToRig() {
    const rig = this.app.village && this.app.village.playerRig;
    if (!rig) return;
    const cfg = Object.assign({}, this.settings.custom);
    if (typeof rig.rebuild === 'function') rig.rebuild(cfg);
    else Object.assign(rig.cfg, cfg);
  }

  _markCustom() {
    const c = this.settings.custom;
    this.root.querySelectorAll('[data-cust-key]').forEach((b) => {
      const key = b.getAttribute('data-cust-key');
      const raw = b.getAttribute('data-cust-val');
      let active = false;
      if (typeof DEFAULT_SETTINGS.custom[key] === 'number') active = Number(c[key]) === parseInt(raw.replace('#', ''), 16);
      else active = String(c[key]) === raw;
      b.classList.toggle('is-active', active);
    });
    const tg = (id, on) => { const el = this.root.querySelector(id); if (el) el.classList.toggle('is-on', !!on); };
    tg('#cu-basket', c.basket); tg('#cu-tassels', c.tassels); tg('#cu-trainers', c.trainingWheels);
  }

  /* ==================== FASE 11: ARENA / ROSTER / SPLIT HUD ==================== */
  _buildArenaMenu() {
    if (!this.el.arenaSeg) return;
    this.el.arenaSeg.innerHTML = ARENAS.map((a) =>
      `<button data-arena="${a.id}">${this.lang === 'en' ? (a.nameEn || a.name) : a.name}</button>`).join('');
    this.el.arenaSeg.querySelectorAll('[data-arena]').forEach((b) => b.addEventListener('click', () => {
      this.settings.arenaId = b.getAttribute('data-arena');
      this._saveSettings(); this._updateArenaUI();
    }));
  }

  _updateArenaUI() {
    const s = this.settings;
    if (!ARENA_BY_ID[s.arenaId]) s.arenaId = DEFAULT_ARENA_ID;
    if (this.el.arenaSeg) this.el.arenaSeg.querySelectorAll('[data-arena]').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-arena') === s.arenaId));
    if (this.el.playersSeg) this.el.playersSeg.querySelectorAll('[data-players]').forEach((b) => b.classList.toggle('is-active', parseInt(b.getAttribute('data-players'), 10) === (s.players || 1)));
    if (this.el.splitSeg) {
      this.el.splitSeg.style.display = (s.players || 1) > 1 ? '' : 'none';
      this.el.splitSeg.querySelectorAll('[data-split]').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-split') === (s.split || 'vertical')));
    }
    this._drawArenaPreview();
  }

  _drawArenaPreview() {
    const cv = this.el.arenaPreview;
    if (!cv) return;
    const arena = ARENA_BY_ID[this.settings.arenaId] || ARENAS[0];
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    const poly = arenaPolyline(arena, 160);
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (const [x, z] of poly) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z; }
    const pad = 14;
    const span = Math.max(maxX - minX, maxZ - minZ) || 1;
    const sc = Math.min((W - pad * 2) / (maxX - minX || 1), (H - pad * 2) / (maxZ - minZ || 1));
    const ox = (W - (maxX - minX) * sc) / 2, oy = (H - (maxZ - minZ) * sc) / 2;
    const xy = (x, z) => [ox + (x - minX) * sc, oy + (z - minZ) * sc];
    ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(255,180,90,0.35)';
    ctx.beginPath();
    poly.forEach((p, i) => { const [x, y] = xy(p[0], p[1]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.closePath(); ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,233,207,0.85)'; ctx.stroke();
    const [sx, sy] = xy(poly[0][0], poly[0][1]);
    ctx.fillStyle = '#7fe4ff'; ctx.beginPath(); ctx.arc(sx, sy, 4, 0, 6.3); ctx.fill();
    const info = this.el.arenaInfo;
    if (info) {
      const en = this.lang === 'en';
      info.innerHTML = `<b>${en ? (arena.nameEn || arena.name) : arena.name}</b><br>` +
        `${this.t('arena.length')}: <b>${arena.length} m</b> · ${this.t('arena.turns')}: <b>${arena.sharpTurns}</b><br>` +
        `${this.t('arena.difficulty')}: <b>${en ? (arena.difficultyEn || arena.difficulty) : arena.difficulty}</b><br>` +
        `<span style="opacity:.8">${en ? (arena.subtitleEn || arena.subtitle) : arena.subtitle}</span>`;
    }
  }

  _buildRosterSlots() {
    if (!this.el.rosterSlots) return;
    this.el.rosterSlots.innerHTML = [0, 1, 2, 3].map((i) =>
      `<button data-rslot="${i}">P${i + 1}</button>`).join('');
    this.el.rosterSlots.querySelectorAll('[data-rslot]').forEach((b) => b.addEventListener('click', () => {
      this.rosterSlot = parseInt(b.getAttribute('data-rslot'), 10) || 0;
      this._renderRoster();
    }));
  }

  openRoster() {
    this.rosterOpen = true;
    this.rosterSlot = Math.min(3, Math.max(0, this.rosterSlot || 0));
    const rig = this.app.village && this.app.village.playerRig;
    if (rig) this._previewBaseYaw = rig.group.rotation.y;
    this._previewSpin = 0;
    // sembunyikan panel menu supaya diorama 3D karakter di kanan terlihat jelas
    if (this.el.menu) this.el.menu.classList.add('is-hidden');
    this.el.roster.classList.add('is-visible');
    this._renderRoster();
  }

  closeRoster() {
    this.rosterOpen = false;
    if (this.el.roster) this.el.roster.classList.remove('is-visible');
    if (this.el.menu && this.menuOpen) this.el.menu.classList.remove('is-hidden');
    const rig = this.app.village && this.app.village.playerRig;
    if (rig) rig.group.rotation.y = this._previewBaseYaw || rig.group.rotation.y;
  }

  _renderRoster() {
    if (!this.el.rosterList) return;
    const en = this.lang === 'en';
    if (this.el.rosterSlots) this.el.rosterSlots.querySelectorAll('[data-rslot]').forEach((b) => b.classList.toggle('is-active', parseInt(b.getAttribute('data-rslot'), 10) === this.rosterSlot));
    const current = this.settings.roster[this.rosterSlot];
    this.el.rosterList.innerHTML = CHARACTER_ROSTER.map((c) => {
      const bars = ['topSpeed', 'accel', 'balance', 'boost'].map((k) => {
        const labelKey = { topSpeed: 'roster.speed', accel: 'roster.accel', balance: 'roster.balance', boost: 'roster.boost' }[k];
        return `<div class="ri-stat"><span style="width:54px">${this.t(labelKey)}</span><span class="ri-bar"><i style="width:${c.stats[k] * 20}%"></i></span></div>`;
      }).join('');
      return `<button class="roster-item ${c.id === current ? 'is-active' : ''}" data-char="${c.id}">
        <div class="ri-name">${characterName(c, this.lang)}</div>
        <div class="ri-role">${characterTagline(c, this.lang)}</div>
        ${bars}
        <div class="ri-horn">♪ ${this.t('roster.horn')}: ${c.horn}</div>
      </button>`;
    }).join('');
    this.el.rosterList.querySelectorAll('[data-char]').forEach((b) => b.addEventListener('click', () => this.selectCharacter(this.rosterSlot, b.getAttribute('data-char'))));
    void en;
  }

  selectCharacter(slot, id) {
    if (!CHARACTER_BY_ID[id]) return;
    this.settings.roster[slot] = id;
    this._saveSettings();
    if (this.app.multiplayer && this.app.multiplayer.setCharacter) {
      this.app.multiplayer.setCharacter(slot, id);
    } else if (this.app.village && this.app.village.playerRig) {
      this.app.village.playerRig.rebuild(Object.assign({}, CHARACTER_BY_ID[id].cfg));
    }
    this._renderRoster();
  }

  /** Dipanggil MultiplayerManager setiap daftar pemain berubah. */
  onSplitChanged(players) {
    const list = players || (this.app.multiplayer ? this.app.multiplayer.players : []);
    if (!list || list.length <= 1) {
      this.el.splitHud.innerHTML = '';
      this.el.splitHud.classList.remove('is-visible');
      document.body.classList.remove('split-on');
      this._splitPanels = [];
      this._splitCount = 0;
      this._splitKey = '';
      return;
    }
    const orient = (this.app.multiplayer && this.app.multiplayer.orientation) || this.settings.split || 'vertical';
    const key = list.length + '|' + orient;
    if (this._splitKey === key && this._splitPanels && this._splitPanels.length === list.length) {
      // hanya perbarui nama/warna + pastikan visibilitas mengikuti menuOpen
      this._splitPanels.forEach((p, i) => { if (p && list[i]) { p.name.textContent = `P${i + 1} · ${characterName(list[i].character, this.lang)}`; p.name.style.color = '#' + (list[i].color || 0xffffff).toString(16).padStart(6, '0'); } });
      if (!this.menuOpen) {
        this.el.splitHud.classList.add('is-visible');
        document.body.classList.add('split-on');
      } else {
        this.el.splitHud.classList.remove('is-visible');
        document.body.classList.remove('split-on');
      }
      return;
    }
    // layout berubah → bersihkan panel lama dulu supaya tidak menumpuk
    this.el.splitHud.innerHTML = '';
    const panels = [];
    for (let i = 0; i < list.length; i++) {
      const el = document.createElement('div');
      el.className = 'sp-view';
      const col = i % 2, row = Math.floor(i / 2);
      const n = list.length;
      let left = 0, top = 0, width = 100, height = 100;
      if (n >= 3) { left = col * 50; top = row * 50; width = 50; height = 50; }
      else if (orient === 'horizontal') { left = 0; top = col * 50; width = 100; height = 50; }
      else { left = col * 50; top = 0; width = 50; height = 100; }
      el.style.left = left + '%'; el.style.top = top + '%'; el.style.width = width + '%'; el.style.height = height + '%';
      el.innerHTML = `
        <div class="sp-info"><b class="sp-name"></b><div><span class="sp-pos"></span><span class="sp-lap"></span></div></div>
        <canvas class="sp-mini" width="180" height="180"></canvas>
        <div class="sp-speed"><b>0</b><small>${this.lang === 'en' ? 'km/h' : 'km/j'}</small><div class="sp-boost"><i></i></div></div>`;
      this.el.splitHud.appendChild(el);
      panels.push({ el, name: el.querySelector('.sp-name'), pos: el.querySelector('.sp-pos'), lap: el.querySelector('.sp-lap'), speed: el.querySelector('.sp-speed b'), boost: el.querySelector('.sp-boost i'), mini: el.querySelector('.sp-mini'), ctx: el.querySelector('.sp-mini').getContext('2d') });
    }
    this._splitPanels = panels;
    this._splitCount = list.length;
    this._splitKey = key;
    if (!this.menuOpen) {
      this.el.splitHud.classList.add('is-visible');
      document.body.classList.add('split-on');
    } else {
      this.el.splitHud.classList.remove('is-visible');
      document.body.classList.remove('split-on');
    }
    for (let i = 0; i < list.length; i++) {
      const p = panels[i]; if (!p) continue;
      p.name.textContent = `P${i + 1} · ${characterName(list[i].character, this.lang)}`;
      p.name.style.color = '#' + (list[i].color || 0xffffff).toString(16).padStart(6, '0');
    }
  }

  _updateSplitHud() {
    const mp = this.app.multiplayer;
    if (!mp || !mp.players || mp.players.length <= 1) return;
    if (this._splitCount !== mp.players.length) this.onSplitChanged(mp.players);
    const race = this.app.race;
    const order = race && race.standings ? race.standings() : [];
    for (let i = 0; i < mp.players.length; i++) {
      const pl = mp.players[i];
      const panel = this._splitPanels && this._splitPanels[i];
      if (!pl || !panel) continue;
      const g = pl.game;
      const kmh = Math.round(Math.abs(g.speed) * 3.6);
      panel.speed.textContent = String(kmh);
      panel.boost.style.width = `${Math.round(Math.max(0, Math.min(1, g.boostMeter)) * 100)}%`;
      const rank = order.findIndex((r) => r.human && (r.playerIndex === i || (i === 0 && r.you)));
      const posTxt = rank >= 0 ? `P${rank + 1}/${order.length || 1}` : '—';
      panel.pos.textContent = `${this.t('split.pos')} ${posTxt}`;
      const lapTxt = race ? (race.state === 'roam' ? this.t('hud.freeroam') : `${this.t('hud.lap')} ${Math.min(race.laps, (i === 0 ? race.lap : (pl._lap || 0)) + 1)}/${race.laps}`) : '';
      panel.lap.textContent = lapTxt;
      this._drawMiniOn(panel.ctx, panel.mini.width, g);
    }
  }

  _syncQuick() {
    const app = this.app;
    const mark = (sel, attr, val) => {
      this.root.querySelectorAll(sel).forEach((b) => b.classList.toggle('is-active', b.getAttribute(attr) === val));
    };
    const time = app.sky && app.sky.auto ? 'auto' : (app.timeOfDay || 'sore');
    mark('[data-hud-time]', 'data-hud-time', time);
    mark('[data-hud-wx]', 'data-hud-wx', app.sky ? app.sky.weatherName : 'cerah');
    mark('[data-hud-preset]', 'data-hud-preset', (app.preset && app.preset.key) || 'medium');
    this._markSeg('#st-time', '[data-time2]', 'time2', time);
    this._markSeg('#st-weather', '[data-weather2]', 'weather2', app.sky ? app.sky.weatherName : 'cerah');
    this._markSeg('#st-preset', '[data-preset2]', 'preset2', (app.preset && app.preset.key) || 'medium');
    this._markSeg('#st-lang', '[data-lang2]', 'lang2', this.lang);
    const rb = this.root.querySelector('#f9-hud-race');
    const race = app.race;
    if (rb) {
      const running = race && race.state !== 'roam' && race.state !== 'podium' && race.state !== 'finished';
      rb.textContent = this.t(running ? 'btn.exitrace' : 'btn.race');
    }
  }

  tSurface(key) { return this.t('surf.' + (key || 'aspal')); }

  /* ================================ i18n ================================ */
  t(key) { return (STR[this.lang] && STR[this.lang][key]) || (STR.id[key] || key); }

  applyLang(lang) {
    if (!STR[lang]) return;
    this.lang = lang;
    this.settings.lang = lang;
    this._saveSettings();
    const setTxt = (el, key) => {
      if (el.dataset.i18n) el.textContent = this.t(el.dataset.i18n);
    };
    // seluruh dokumen (termasuk HUD Fase 8 & Photo Mode)
    document.querySelectorAll('[data-i18n]').forEach((el) => setTxt(el, el.dataset.i18n));
    // update segmen bahasa & waktu dsb
    this.root.querySelectorAll('[data-lang]').forEach((b) => b.classList.toggle('is-active', b.dataset.lang === lang));
    this.root.querySelectorAll('[data-lang2]').forEach((b) => b.classList.toggle('is-active', b.dataset.lang2 === lang));
    this._syncQuick();
    this._markCustom();
    this._updateCustomStart();
    if (this.el.arenaSeg) { this._buildArenaMenu(); this._updateArenaUI(); }
    if (this.rosterOpen) this._renderRoster();
    this._splitKey = '';   // paksa HUD split-screen rebuild dengan label bahasa baru
    // terjemahkan HUD Fase 8 yang dinamis
    const gl = document.getElementById('gh-lap');
    if (gl && !this.app.race) gl.textContent = this.t('hud.freeroam');
    const gb = document.getElementById('gh-best');
    if (gb && this.app.race && this.app.race.state === 'roam') {
      gb.textContent = `${this.t('hud.best')} ${this.fmt(this.app.race.rec ? this.app.race.rec.bestLap : 0)}`;
    }
    // update atribut lang di <html>
    document.documentElement.lang = lang === 'en' ? 'en' : 'id';
    return lang;
  }

  _loadSettings() {
    try { return JSON.parse(localStorage.getItem('dmgp_f9_settings') || 'null') || {}; } catch (e) { return {}; }
  }
  _saveSettings() {
    try { localStorage.setItem('dmgp_f9_settings', JSON.stringify(this.settings)); } catch (e) { /* ignore */ }
  }

  /* ============================== APPLY SETTINGS ============================== */
  applySettings() {
    const s = this.settings;
    const app = this.app;
    // audio
    if (app.audio) {
      app.audio.setMusicVolume(s.music);
      app.audio.setSfxVolume(s.sfx);
      app.audio.setMuted(s.muted);
    }
    // kontrol
    if (app.game) {
      app.game.steerSens = s.sens;
      app.game.invertSteer = !!s.invert;
      app.game.reduceShake = !!s.reduceShake;
      app.game.motionBlur = !!s.motionBlur;
    }
    // dynamic resolution
    if (app.rm && 'dynamicResEnabled' in app.rm) app.rm.dynamicResEnabled = !!s.dynRes;
    // bayangan (preset Low = mode performa → bayangan real-time dipaksa mati)
    if (app.rm && app.rm.renderer && app.rm.renderer.shadowMap) {
      const sm = app.rm.renderer.shadowMap;
      const lowPreset = app.preset && app.preset.key === 'low';
      const next = !!s.shadows && !lowPreset;
      if (sm.enabled !== next) {
        sm.enabled = next;
        sm.needsUpdate = true;
        if (app.scene && app.scene.traverse) {
          app.scene.traverse((o) => {
            if (o.material) {
              const mats = Array.isArray(o.material) ? o.material : [o.material];
              for (const m of mats) if (m && 'needsUpdate' in m) m.needsUpdate = true;
            }
          });
        }
      }
    }
    // UI toggle states
    const tg = (id, on) => { const el = this.root.querySelector(id); if (el) el.classList.toggle('is-on', !!on); };
    tg('#st-mute', s.muted); tg('#st-invert', s.invert); tg('#st-lefty', s.lefty);
    tg('#st-touch', s.touch); tg('#st-shake', s.reduceShake); tg('#st-mblur', s.motionBlur);
    tg('#st-shadow', s.shadows); tg('#st-dynres', s.dynRes);
    const sv = (id, v, fmt) => { const el = this.root.querySelector(id); if (el) el.textContent = fmt(v); };
    sv('#st-music-v', s.music, (v) => `${Math.round(v * 100)}%`);
    sv('#st-sfx-v', s.sfx, (v) => `${Math.round(v * 100)}%`);
    sv('#st-sens-v', s.sens, (v) => v.toFixed(2));
    const rm = this.root.querySelector('#st-music'); if (rm && +rm.value !== +s.music) rm.value = s.music;
    const rs = this.root.querySelector('#st-sfx'); if (rs && +rs.value !== +s.sfx) rs.value = s.sfx;
    const rn = this.root.querySelector('#st-sens'); if (rn && +rn.value !== +s.sens) rn.value = s.sens;
    // touch layout
    this.el.touch.classList.toggle('is-lefty', !!s.lefty);
    this.updateTouchVisibility();
    this._syncQuick();
  }

  updateTouchVisibility() {
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const small = window.innerWidth <= 900;
    const show = this.settings.touch || (coarse && small) || (coarse && this.settings.touch);
    this.touchVisible = !!show;
    this.el.touch.classList.toggle('is-visible', this.touchVisible);
  }

  /* ================================ MENU ================================ */
  showMenu() {
    this.menuOpen = true;
    this.closeRoster();
    this.el.menu.classList.remove('is-hidden');
    this.el.hud.classList.remove('is-visible');
    this.el.splitHud.classList.remove('is-visible');
    document.body.classList.remove('split-on');
    this._dioT = 0;
    if (this.app.game) { this.app.game.keys.clear(); }
    this._prepMinimap();
    this._updateArenaUI();
  }

  hideMenu() {
    this.menuOpen = false;
    this.el.menu.classList.add('is-hidden');
    this.el.hud.classList.add('is-visible');
    this._prepMinimap();
    const mp = this.app.multiplayer;
    if (mp && mp.players && mp.players.length > 1) {
      if (mp.orientation !== this.settings.split) mp.orientation = this.settings.split || 'vertical';
      this.onSplitChanged(mp.players);
    }
  }

  startGame(kind) {
    const app = this.app;
    const arenaId = this.settings.arenaId || DEFAULT_ARENA_ID;
    // pastikan arena yang dipilih aktif (rebuild bersih jika berbeda)
    if (app.sceneName !== 'village' || !app.game || app.arenaId !== arenaId) {
      this._pendingStart = kind;
      app.switchScene('village', { arena: arenaId, force: true });
      return;
    }
    this._pendingStart = null;
    if (app.multiplayer && app.multiplayer.setup) {
      app.multiplayer.setup(this.settings.players || 1, this.settings.roster, this.settings.split || 'vertical');
    }
    this.hideMenu();
    this.beginFlyIn();
    if (kind === 'race') {
      setTimeout(() => { if (app.race) app.race.startRace(3); }, 120);
    } else if (app.race) app.race.stopRace();
    if (app.audio) app.audio.init();
  }

  /** Transisi kamera fly-in dari posisi diorama ke belakang sepeda. */
  beginFlyIn() {
    this.flyT = 0;
    this._flyFrom = this.app.camera.position.clone();
    this._flyLook = this.app.game && this.app.game._camLook ? this.app.game._camLook.clone()
      : this.app.camera.getWorldDirection(new (this.app.camera.position.constructor)()).multiplyScalar(10)
        .add(this.app.camera.position);
  }

  toggleSettings(on) {
    const next = on === undefined ? !this.settingsOpen : on;
    this.settingsOpen = next;
    this.el.settings.classList.toggle('is-visible', next);
    if (next) this.updateTouchVisibility();
  }

  togglePause(on) {
    const next = on === undefined ? !this.paused : on;
    this.paused = next;
    this.el.pause.classList.toggle('is-visible', next);
    if (this.app.game) {
      this.app.game.menuPaused = next;
      if (next) this.app.game.keys.clear();
    }
  }

  toggleDebug(on) {
    const next = on === undefined ? !this.debugOpen : on;
    this.debugOpen = next;
    this.el.debug.classList.toggle('is-visible', next);
  }

  /* ============================== RESULTS ============================== */
  showResults(race) {
    const t = (k) => this.t(k);
    const order = race.standings().slice(0, 5);
    const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣'];
    const you = order.findIndex((r) => r.you);
    const st = race.stats || {};
    const rows = order.map((r, i) => `<div class="f9-set"><span>${medals[i]} ${r.you ? (this.lang === 'en' ? 'YOU' : 'KAMU') : r.name}</span>
        <span style="color:${r.you ? '#7fe4ff' : '#c9a279'}">${r.lap} lap</span></div>`).join('');
    this.el.result.querySelector('#f9-result-body').innerHTML = `
      <h2>${t('res.title')}</h2>
      <div style="font-size:13px;color:#c9a279;margin-bottom:8px">${t('res.place')}: <b style="color:#ffe9cf">${you + 1}</b></div>
      ${rows}
      <h3>${t('res.stats')}</h3>
      <div class="f9-set"><span>${t('res.best')}</span><span>${this.fmt((race.rec || race.save).bestLap)}</span></div>
      <div class="f9-set"><span>${t('res.total')}</span><span>${this.fmt(race.raceTime)}</span></div>
      <div class="f9-set"><span>${t('res.top')}</span><span>${(((race.rec || race.save).topSpeed || 0) * 3.6).toFixed(0)} km/j</span></div>
      <div class="f9-set"><span>${t('res.wins')}</span><span>${(race.rec || race.save).wins || 0}</span></div>
      <div class="f9-set"><span>${t('res.chicken')}</span><span>${st.chicken || 0}</span></div>
      <div class="f9-set"><span>${t('res.puddle')}</span><span>${st.puddle || 0}</span></div>
      <div class="f9-set"><span>${t('res.esteh')}</span><span>${st.esteh || 0}</span></div>
      <div style="display:flex;gap:10px;margin-top:14px">
        <button class="f9-btn primary" id="f9-res-again">${t('btn.restart')}</button>
        <button class="f9-btn" id="f9-res-menu">${t('btn.menu')}</button>
      </div>`;
    const again = this.el.result.querySelector('#f9-res-again');
    const menu = this.el.result.querySelector('#f9-res-menu');
    if (again) again.addEventListener('click', () => { this.el.result.classList.remove('is-visible'); race.startRace(3); });
    if (menu) menu.addEventListener('click', () => { this.el.result.classList.remove('is-visible'); this.showMenu(); });
    this.el.result.classList.add('is-visible');
  }

  fmt(s) {
    if (!isFinite(s) || !s) return '--:--.--';
    const m = Math.floor(s / 60);
    return `${String(m).padStart(2, '0')}:${(s - m * 60).toFixed(2).padStart(5, '0')}`;
  }

  /* ============================== COMMENTATOR ============================== */
  comment(key) {
    const bank = (COMMENT[this.lang] && COMMENT[this.lang][key]) || COMMENT.id[key];
    if (!bank || !bank.length) return;
    const line = bank[Math.floor(Math.random() * bank.length)];
    this.el.comment.textContent = line;
    this.el.comment.classList.add('is-visible');
    this._commentT = 2.6;
  }

  /* ================================= UPDATE ================================= */
  update(dt) {
    const app = this.app;

    // komentator
    if (this._commentT > 0) {
      this._commentT -= dt;
      if (this._commentT <= 0) this.el.comment.classList.remove('is-visible');
    }

    // ---- Fase 11: preview karakter 3D interaktif (roster modal) ----
    if (this.rosterOpen) {
      const rig = app.village && app.village.playerRig;
      if (rig) {
        rig.group.rotation.y = (this._previewBaseYaw || 0) + this._previewSpin;
        const g = rig.group.position;
        const cam = app.camera;
        const tx = g.x + 2.5, ty = g.y + 1.35, tz = g.z + 2.5;
        cam.position.lerp(new (cam.position.constructor)(tx, ty, tz), Math.min(1, dt * 6));
        // geser titik pandang ke kiri karakter agar karakter tampil di kanan panel roster
        const dx = g.x - cam.position.x, dz = g.z - cam.position.z;
        const len = Math.hypot(dx, dz) || 1;
        const fx = dx / len, fz = dz / len;
        cam.lookAt(g.x + fz * 0.95, g.y + 0.92, g.z - fx * 0.95);
        if (Math.abs(cam.fov - 46) > 0.1) { cam.fov += (46 - cam.fov) * Math.min(1, dt * 6); cam.updateProjectionMatrix(); }
      }
      return;
    }

    // ---- diorama menu: kamera mengorbit gapura → warung → pembalap ----
    if (this.menuOpen) {
      this._dioT += dt;
      const shots = [];
      const hs = app._hotspots || {};
      if (hs.gapura) shots.push({ p: hs.gapura.position, t: hs.gapura.target, o: 0.6, dur: 9 });
      if (hs.warung) shots.push({ p: hs.warung.position, t: hs.warung.target, o: 0.5, dur: 9 });
      const rig = app.village && app.village.playerRig;
      if (rig) {
        const g = rig.group.position;
        shots.push({
          p: [g.x + 3.2, 1.6, g.z + 3.2], t: [g.x, 1.0, g.z], o: 0.35, dur: 9, follow: true
        });
      }
      if (shots.length) {
        const total = shots.reduce((a, s) => a + s.dur, 0);
        let tt = this._dioT % total;
        let cur = shots[0];
        for (const s of shots) { if (tt < s.dur) { cur = s; break; } tt -= s.dur; }
        const ang = this._dioT * 0.16;
        const px = cur.follow ? cur.t[0] + Math.cos(ang) * 3.4 : cur.p[0];
        const pz = cur.follow ? cur.t[2] + Math.sin(ang) * 3.4 : cur.p[2];
        const py = cur.follow ? cur.t[1] + 0.9 : cur.p[1] + Math.sin(this._dioT * 0.2) * 0.4;
        const cam = app.camera;
        cam.position.lerp(new (cam.position.constructor)(px, py, pz), Math.min(1, dt * 0.9));
        cam.lookAt(cur.t[0], cur.t[1], cur.t[2]);
        if (Math.abs(cam.fov - 52) > 0.1) { cam.fov += (52 - cam.fov) * Math.min(1, dt * 2); cam.updateProjectionMatrix(); }
      }
      return;
    }

    // ---- fly-in transisi ----
    if (this.flyT >= 0) {
      this.flyT += dt;
      const k = Math.min(1, this.flyT / this.flyDur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;   // easeInOutQuad
      const game = app.game;
      if (game) {
        const g = app.village.playerRig.group.position;
        const f = { x: Math.sin(game.yaw), z: Math.cos(game.yaw) };
        const to = new (app.camera.position.constructor)(g.x - f.x * 4.3, g.y + 2.0, g.z - f.z * 4.3);
        app.camera.position.lerpVectors(this._flyFrom, to, e);
        app.camera.lookAt(g.x, g.y + 0.9, g.z);
      }
      if (k >= 1) { this.flyT = -1; if (game) game._camInit = false; }
    }

    // ---- HUD ----
    if (!this.el.hud.classList.contains('is-visible')) return;
    this._quickT -= dt;
    if (this._quickT <= 0) { this._quickT = 0.4; this._syncQuick(); }
    const game = app.game;
    if (game) {
      const spd = Math.abs(game.speed) * 3.6;
      if (this.el.speed) this.el.speed.textContent = String(Math.round(spd));
      if (this.el.arc) {
        const pct = Math.min(1, spd / 60);
        this.el.arc.setAttribute('stroke-dasharray', `${(pct * 226).toFixed(1)} 302`);
        this.el.arc.setAttribute('stroke', game.boostT > 0 ? '#7fe4ff' : '#ff8a3d');
      }
    }
    this._drawMinimap();

    // ---- update label HUD Fase 8 agar ikut bahasa ----
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el && el.textContent !== v) el.textContent = v; };
    const race = app.race;
    if (race) {
      if (race.state === 'roam') {
        setTxt('gh-lap', this.t('hud.freeroam'));
        const bestCur = race.rec ? race.rec.bestLap : 0;
        setTxt('gh-best', `${this.t('hud.best')} ${this.fmt(bestCur)}`);
      } else if (race.state === 'podium' || race.state === 'finished') setTxt('gh-lap', this.t('hud.finish'));
    }

    // ---- Fase 11: HUD split-screen per viewport ----
    if (app.multiplayer && app.multiplayer.players && app.multiplayer.players.length > 1) this._updateSplitHud();

    // ---- panel debug F3 ----
    if (this.debugOpen) this._updateDebug(dt);
  }

  _updateDebug(dt) {
    const app = this.app;
    this._fps += (1 / Math.max(dt, 0.0001) - this._fps) * 0.12;
    this._frameMs = 1000 / Math.max(1, this._fps);
    const rm = app.rm;
    const info = rm && rm.renderer && rm.renderer.info;
    const stats = app._lastSceneStats || (info && info.render ? info.render : null);
    const g = app.game;
    const v = app.village;
    // InstancedMesh & NPC aktif
    let inst = 0, npcOn = 0;
    if (v) {
      v.group.traverse((o) => { if (o.isInstancedMesh) inst++; });
      if (v.npcManager) npcOn = v.npcManager.npcs.length;
    }
    const calls = stats ? stats.calls : 0;
    const tris = stats ? stats.triangles : 0;
    const tex = app.pbr && app.pbr.resolution ? `${app.pbr.resolution}px` : ((app.preset && app.preset.key === 'high') ? '1024px' : '512px');
    const scale = rm ? rm.resolutionScale.toFixed(2) : '-';
    const backend = rm ? (rm.isWebGPU ? 'WebGPU' : 'WebGL2') : '-';
    const unit = this.lang === 'en' ? 'km/h' : 'km/j';
    const rows = [
      [this.t('dbg.fps'), this._fps.toFixed(1)],
      [this.t('dbg.frame'), `${this._frameMs.toFixed(1)} ms`],
      [this.t('dbg.renderer'), backend],
      [this.t('dbg.calls'), calls],
      [this.t('dbg.tris'), tris],
      [this.t('dbg.tex'), tex],
      [this.t('dbg.scale'), `${scale}×`],
      [this.t('dbg.inst'), inst],
      [this.t('dbg.npc'), npcOn],
      [this.t('dbg.pos'), g ? `${g.pos.x.toFixed(1)}, ${g.pos.z.toFixed(1)}` : '-'],
      [this.t('dbg.speed'), g ? `${(Math.abs(g.speed) * 3.6).toFixed(0)} ${unit}` : '-'],
      [this.t('dbg.zone'), g ? this.tSurface(g.surface) : '-']
    ];
    this.el.debug.innerHTML = rows.map(([k, val]) => `<div><span class="k">${k}</span><span class="v">${val}</span></div>`).join('')
      + `<div style="margin-top:6px;color:#b98f68">F3 · ${this.lang.toUpperCase()}</div>`;
  }

  /* ================================= DISPOSE ================================= */
  dispose() {
    if (this.root && this.root.parentNode) this.root.parentNode.removeChild(this.root);
    if (this.styleEl && this.styleEl.parentNode) this.styleEl.parentNode.removeChild(this.styleEl);
  }
}
