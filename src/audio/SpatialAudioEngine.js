/* ============================================================================
   Dengkul Mentok GP — FASE 9 · SpatialAudioEngine (Web Audio API)
   100% sintesis prosedural (tanpa aset eksternal) + prioritas aset R2 bila ada.

   • PannerNode 3D (HRTF/equalpower) untuk bel, klakson AI, cipratan, ayam,
     sorak warga, radio pos ronda, suasana Warung Madura, benturan, lompatan.
   • Rantai sepeda & derit pedal: kontinu, pitch/gain mengikuti kecepatan.
   • Akustik dinamis: gain reverb + low-pass mengikuti zona (gang sempit vs
     sawah/jalan terbuka).
   • Suasana waktu & cuaca: siang (angin, burung, ayam) ↔ malam (jangkrik,
     katak selokan) + hujan saat gerimis.
   • Musik latar ceria prosedural, volume musik & SFX terpisah, tombol mute.
   ============================================================================ */

const TAU = Math.PI * 2;

/** Buffer noise buffer (sekali buat, dipakai ulang). */
function makeNoise(ctx, seconds = 2) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

/** Impulse response buatan untuk ConvolverNode (reverb gang/kampung). */
function makeImpulse(ctx, seconds = 1.6, decay = 2.6) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (i < 400 ? i / 400 : 1);
    }
  }
  return buf;
}

export class SpatialAudioEngine {
  constructor({ app }) {
    this.app = app;
    this.ctx = null;
    this.ready = false;
    this.muted = false;
    this.musicVol = 0.35;
    this.sfxVol = 0.75;
    this.zone = 'aspal';
    this.night = 0;
    this.weather = 'cerah';
    this._musicTimer = 0;
    this._musicStep = 0;
    this._nodes = {};
    this._pool = [];
    this._poolIdx = 0;
    this._lastEvt = {};
    this._envTarget = { wet: 0.12, cutoff: 9000, wind: 0.5 };
    this._envNow = { wet: 0.12, cutoff: 9000, wind: 0.5 };
    /* --- Fase 9: R2 + smoothing ambience --- */
    this._r2 = {};
    this._r2Chain = null;
    this._r2Cricket = false;
    this._r2Music = false;
    this._chainNow = 0; this._creakNow = 0; this._speedNow = 0;
    this._windNow = 0.22; this._rainNow = 0; this._cricketNow = 0;
    this._frogNow = 0; this._birdNow = 0;
    this._birdT = 2.5; this._chickenT = 5; this._frogT = 1.2;
    this._radioT = 5; this._chatterT = 3; this._sizzleT = 6;
  }

  /* ================================ INIT ================================ */
  /** Harus dipanggil dari gestur pengguna (klik/tombol) agar AudioContext jalan. */
  init() {
    if (this.ready) { if (this.ctx.state === 'suspended') this.ctx.resume(); return true; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      const ctx = this.ctx = new AC();
      this.noise = makeNoise(ctx, 2.0);

      // master → kompresor → output
      this.master = ctx.createGain();
      this.master.gain.value = 1;
      this.comp = ctx.createDynamicsCompressor();
      this.comp.threshold.value = -14; this.comp.ratio.value = 3;
      this.master.connect(this.comp).connect(ctx.destination);

      this.musicBus = ctx.createGain(); this.musicBus.gain.value = this.musicVol;
      this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = this.sfxVol;
      this.musicBus.connect(this.master);
      this.sfxBus.connect(this.master);

      // reverb send
      this.convolver = ctx.createConvolver();
      this.convolver.buffer = makeImpulse(ctx);
      this.reverbGain = ctx.createGain(); this.reverbGain.gain.value = 0.12;
      this.convolver.connect(this.reverbGain).connect(this.master);
      this.sfxSend = ctx.createGain(); this.sfxSend.gain.value = 0.5;
      this.sfxBus.connect(this.sfxSend).connect(this.convolver);

      // bus lingkungan (kering, tanpa reverb berlebih) + low-pass akustik
      this.ambBus = ctx.createGain(); this.ambBus.gain.value = 0.55;
      this.ambLP = ctx.createBiquadFilter();
      this.ambLP.type = 'lowpass'; this.ambLP.frequency.value = 9000;
      this.ambBus.connect(this.ambLP).connect(this.master);
      this.ambLP.connect(this.convolver);

      // listener
      this.listener = ctx.listener;
      this._buildAmbience();
      this._buildBikeLoop();
      this._buildPool();
      this.ready = true;
      console.info('[SpatialAudio] Web Audio siap (R2 bila tersedia, fallback prosedural 100%)');
      this._loadR2();
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    } catch (err) {
      console.warn('[SpatialAudio] gagal init:', err.message);
      return false;
    }
  }

  /* ============================== AMBIENCE ============================== */
  _buildAmbience() {
    const ctx = this.ctx;
    // ---- angin (siang) ----
    const wind = ctx.createBufferSource();
    wind.buffer = this.noise; wind.loop = true;
    this.windLP = ctx.createBiquadFilter();
    this.windLP.type = 'lowpass'; this.windLP.frequency.value = 480; this.windLP.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0.22;
    wind.connect(this.windLP).connect(this.windGain).connect(this.ambBus);
    wind.start();
    this._windSrc = wind;

    // ---- burung (siang) ----
    this.birdGain = ctx.createGain(); this.birdGain.gain.value = 0.0;
    this.birdGain.connect(this.ambBus);
    // ---- jangkrik (malam) ----
    this.cricketGain = ctx.createGain(); this.cricketGain.gain.value = 0;
    this.cricketGain.connect(this.ambBus);
    this._cricketPh = 0;
    // ---- katak selokan (malam) ----
    this.frogGain = ctx.createGain(); this.frogGain.gain.value = 0;
    this.frogGain.connect(this.ambBus);

    // ---- hujan (gerimis) ----
    const rain = ctx.createBufferSource();
    rain.buffer = this.noise; rain.loop = true;
    const rainHP = ctx.createBiquadFilter();
    rainHP.type = 'highpass'; rainHP.frequency.value = 1400;
    const rainBP = ctx.createBiquadFilter();
    rainBP.type = 'bandpass'; rainBP.frequency.value = 3200; rainBP.Q.value = 0.6;
    this.rainGain = ctx.createGain(); this.rainGain.gain.value = 0;
    rain.connect(rainHP).connect(rainBP).connect(this.rainGain).connect(this.ambBus);
    rain.start();
    this._rainSrc = rain;
  }

  _buildBikeLoop() {
    const ctx = this.ctx;
    // rantai sepeda: noise bandpass sempit
    const src = ctx.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    this.chainBP = ctx.createBiquadFilter();
    this.chainBP.type = 'bandpass'; this.chainBP.frequency.value = 900; this.chainBP.Q.value = 2.2;
    this.chainGain = ctx.createGain(); this.chainGain.gain.value = 0;
    src.connect(this.chainBP).connect(this.chainGain).connect(this.sfxBus);
    src.start();
    this._chainSrc = src;

    // derit pedal: sawtooth kecil + bandpass (pitch ikut kecepatan)
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth'; osc.frequency.value = 180;
    this.creakBP = ctx.createBiquadFilter();
    this.creakBP.type = 'bandpass'; this.creakBP.frequency.value = 620; this.creakBP.Q.value = 8;
    this.creakGain = ctx.createGain(); this.creakGain.gain.value = 0;
    osc.connect(this.creakBP).connect(this.creakGain).connect(this.sfxBus);
    osc.start();
    this.creakOsc = osc;

    // desis angin sepeda (kecepatan tinggi)
    const wind2 = ctx.createBufferSource();
    wind2.buffer = this.noise; wind2.loop = true;
    this.speedLP = ctx.createBiquadFilter();
    this.speedLP.type = 'lowpass'; this.speedLP.frequency.value = 700;
    this.speedGain = ctx.createGain(); this.speedGain.gain.value = 0;
    wind2.connect(this.speedLP).connect(this.speedGain).connect(this.sfxBus);
    wind2.start();
  }

  _buildPool() {
    // 8 panner untuk one-shot 3D
    for (let i = 0; i < 8; i++) {
      const p = this.ctx.createPanner();
      p.panningModel = 'equalpower';
      p.distanceModel = 'inverse';
      p.refDistance = 2.2;
      p.maxDistance = 60;
      p.rolloffFactor = 1.35;
      p.connect(this.sfxBus);
      this._pool.push({ panner: p, busy: 0 });
    }
  }

  /** Fase 9: prioritaskan aset audio R2 dari AssetManager bila aktif & tersedia. */
  async _loadR2() {
    const assets = this.app && this.app.assets;
    if (!assets || !assets.remoteEnabled) return;
    const man = (assets.manifest && assets.manifest.audio) || {};
    const names = ['bell', 'horn', 'hiss', 'splash', 'cluck', 'cheer', 'crash', 'bump', 'jump', 'pickup', 'quack', 'radio', 'chatter', 'sizzle'];
    for (const key of names) {
      if (!man[key]) continue;
      try {
        const h = await assets.loadAudio(key);
        if (h && h.source === 'remote' && h.buffer && this.ctx) this._r2[key] = h.buffer;
      } catch (e) { /* tetap prosedural */ }
    }
    const loops = [
      ['wind', this.windGain, () => { try { this._windSrc && this._windSrc.stop(); } catch (e) {} }, 'wind'],
      ['rain', this.rainGain, () => { try { this._rainSrc && this._rainSrc.stop(); } catch (e) {} }, 'rain'],
      ['cricket', this.cricketGain, () => { this._r2Cricket = true; }, 'cricket'],
      ['chain', this.chainGain, () => { try { this._chainSrc && this._chainSrc.stop(); } catch (e) {} }, 'chain'],
      ['music', this.musicBus, () => { this._r2Music = true; }, 'music']
    ];
    for (const [key, dest, disable, prop] of loops) {
      if (!man[key]) continue;
      try {
        const h = await assets.loadAudio(key);
        if (!h || h.source !== 'remote' || !h.buffer || !this.ctx) continue;
        const src = this.ctx.createBufferSource();
        src.buffer = h.buffer; src.loop = true;
        src.connect(dest); src.start();
        disable();
        if (prop === 'chain') this._r2Chain = src;
        console.info(`[SpatialAudio] audio loop R2 aktif: ${key}`);
      } catch (e) { /* tetap prosedural */ }
    }
  }

  _panner(x = 0, y = 0, z = 0) {
    const slot = this._pool[this._poolIdx];
    this._poolIdx = (this._poolIdx + 1) % this._pool.length;
    const p = slot.panner;
    if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; }
    else p.setPosition(x, y, z);
    return p;
  }

  /* ================================ UPDATE ================================ */
  update(dt, s) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    // listener mengikuti kamera
    const cam = this.app.camera;
    if (cam) {
      const cpos = cam.position;
      const L = this.listener;
      if (L.positionX) {
        const k = 0.08;
        L.positionX.value += (cpos.x - L.positionX.value) * k;
        L.positionY.value += (cpos.y - L.positionY.value) * k;
        L.positionZ.value += (cpos.z - L.positionZ.value) * k;
      } else if (L.setPosition) L.setPosition(cpos.x, cpos.y, cpos.z);
      const e = cam.matrixWorld.elements;
      // arah hadap kamera (-Z lokal)
      const fx = -e[8], fy = -e[9], fz = -e[10];
      if (L.forwardX) {
        L.forwardX.value += (fx - L.forwardX.value) * 0.1;
        L.forwardY.value += (fy - L.forwardY.value) * 0.1;
        L.forwardZ.value += (fz - L.forwardZ.value) * 0.1;
        L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
      } else if (L.setOrientation) L.setOrientation(fx, fy, fz, 0, 1, 0);
    }

    // --- rantai & pedal mengikuti kecepatan ---
    const spd = Math.abs(s.speed || 0);
    const boost = s.boosting ? 1 : 0;
    const k = Math.min(1, dt * 3.5);
    const sm = (cur, target) => cur + (target - cur) * k;
    const chainG = Math.min(0.24, spd * 0.02 + boost * 0.05);
    this._chainNow = sm(this._chainNow, chainG);
    this.chainGain.gain.value = this._chainNow;
    this.chainBP.frequency.value = 700 + spd * 130 + boost * 240;
    const creakG = Math.min(0.09, Math.max(0, spd - 1.5) * 0.012);
    this._creakNow = sm(this._creakNow, creakG);
    this.creakGain.gain.value = this._creakNow;
    this.creakOsc.frequency.value = 120 + spd * 26;
    this._speedNow = sm(this._speedNow, Math.min(0.22, spd * 0.022));
    this.speedGain.gain.value = this._speedNow;
    this.speedLP.frequency.value = 500 + spd * 180;
    if (this._r2Chain) this._r2Chain.playbackRate.value = 0.7 + Math.min(1.6, spd * 0.18);

    // --- akustik lingkungan (gang sempit ↔ sawah terbuka) ---
    const zone = s.zone || 'aspal';
    const inGang = zone === 'gang';
    const open = zone === 'sawah' || zone === 'jembatan';
    this._envTarget.wet = inGang ? 0.62 : open ? 0.06 : 0.16;
    this._envTarget.cutoff = inGang ? 2600 : open ? 11000 : 7500;
    this._envTarget.wind = open ? 1.0 : inGang ? 0.25 : 0.55;
    const ke = Math.min(1, dt * 2.2);
    for (const key of ['wet', 'cutoff', 'wind']) {
      this._envNow[key] += (this._envTarget[key] - this._envNow[key]) * ke;
    }
    this.reverbGain.gain.value = this._envNow.wet;
    this.ambLP.frequency.value = this._envNow.cutoff;
    this._windNow = sm(this._windNow, 0.22 * this._envNow.wind * (1 - this.night * 0.5));
    this.windGain.gain.value = this._windNow;

    // --- malam: jangkrik + katak selokan ---
    const night = this.night;
    this._cricketNow = sm(this._cricketNow, night * 0.5);
    this.cricketGain.gain.value = this._cricketNow;
    this._frogNow = sm(this._frogNow, night * 0.5);
    this.frogGain.gain.value = this._frogNow;
    if (night > 0.05 && !this._r2Cricket) {
      this._cricketPh += dt * (5 + night * 4);
      if (this._cricketPh > 0.42) {
        this._cricketPh = 0;
        this._cricketChirp(Math.random() < 0.5 ? 4200 : 4800, 0.05 * night);
      }
    }
    if (night > 0.1) {
      this._frogT -= dt;
      if (this._frogT <= 0) { this._frogT = 1.8 + Math.random() * 2.4; this._frogCroak(0.05 * night); }
    }

    // --- siang: burung + ayam berkokok samar ---
    this._birdNow = sm(this._birdNow, 1 - night);
    this.birdGain.gain.value = this._birdNow;
    if (night < 0.85) {
      this._birdT -= dt;
      if (this._birdT <= 0) { this._birdT = 2.2 + Math.random() * 5.5; this._birdChirp(0.035 * (1 - night)); }
      this._chickenT -= dt;
      if (this._chickenT <= 0) {
        this._chickenT = 8 + Math.random() * 9;
        if (night < 0.4 && cam) {
          this.play('cluck', {
            x: cam.position.x + (Math.random() - 0.5) * 20,
            y: 1.0,
            z: cam.position.z + (Math.random() - 0.5) * 20,
            volume: 0.3 * (1 - night)
          });
        }
      }
    }

    // --- hujan / gerimis ---
    const rainy = this.weather === 'gerimis' ? 1 : this.weather === 'mendung' ? 0.15 : 0;
    const kr = Math.min(1, dt * 3);
    this._rainNow += (rainy * 0.16 - this._rainNow) * kr;
    this.rainGain.gain.value = this._rainNow;

    // --- suasana pos ronda (radio jadul) & Warung Madura (obrolan + penggorengan) ---
    const v = this.app.village;
    if (cam && v) {
      const cp = cam.position;
      if (v.posRonda) {
        this._rondaT -= dt;
        if (this._rondaT <= 0) {
          this._rondaT = 11 + Math.random() * 8;
          const d = Math.hypot(cp.x - v.posRonda.x, cp.z - v.posRonda.z);
          if (d < 34) this.play('radio', { x: v.posRonda.x, y: (v.posRonda.y || 0) + 1.5, z: v.posRonda.z, volume: 0.45 });
        }
      }
      if (v.warung) {
        const wp = v.warung.position;
        this._chatterT -= dt;
        if (this._chatterT <= 0) {
          this._chatterT = 6 + Math.random() * 5;
          const d = Math.hypot(cp.x - wp.x, cp.z - wp.z);
          if (d < 30) this.play('chatter', { x: wp.x, y: wp.y + 1.3, z: wp.z, volume: 0.42 });
        }
        this._sizzleT -= dt;
        if (this._sizzleT <= 0) {
          this._sizzleT = 4.5 + Math.random() * 4;
          const d = Math.hypot(cp.x - wp.x, cp.z - wp.z);
          if (d < 22) this.play('sizzle', { x: wp.x, y: wp.y + 1.1, z: wp.z, volume: 0.35 });
        }
      }
    }

    // --- musik latar prosedural ---
    this._musicTimer -= dt;
    if (this._musicTimer <= 0 && (s.musicActive !== false) && !this._r2Music) {
      this._musicTimer = 0.28;
      this._musicStep++;
      this._musicTick();
    }
  }

  /** Kicau burung pendek (siang). */
  _birdChirp(vol = 0.03) {
    const ctx = this.ctx, t = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine';
      const f0 = 2200 + Math.random() * 1600;
      const t0 = t + i * 0.075;
      o.frequency.setValueAtTime(f0, t0);
      o.frequency.exponentialRampToValueAtTime(f0 * 1.35, t0 + 0.05);
      o.frequency.exponentialRampToValueAtTime(f0 * 0.85, t0 + 0.09);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.1);
      o.connect(g).connect(this.birdGain);
      o.start(t0); o.stop(t0 + 0.12);
    }
  }

  /** Kokokan katak selokan (malam). */
  _frogCroak(vol = 0.05) {
    const ctx = this.ctx, t = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'square';
      const t0 = t + i * 0.16;
      o.frequency.setValueAtTime(120, t0);
      o.frequency.exponentialRampToValueAtTime(82, t0 + 0.11);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.13);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
      o.connect(lp).connect(g).connect(this.frogGain);
      o.start(t0); o.stop(t0 + 0.15);
    }
  }

  _cricketChirp(freq, vol) {
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g).connect(this.cricketGain);
    o.start(t); o.stop(t + 0.1);
  }

  /* ================================ MUSIK ================================ */
  _musicTick() {
    const ctx = this.ctx, t = ctx.currentTime;
    // progresi akor ceria: I – V – vi – IV (F mayor)
    const roots = [349.23, 261.63, 293.66, 349.23, 233.08, 261.63, 293.66, 329.63];
    const step = this._musicStep;
    const root = roots[Math.floor(step / 4) % roots.length];
    const beat = step % 4;
    // bass
    if (beat === 0 || beat === 2) this._musicNote(root / 2, 'triangle', 0.12, 0.42);
    // melodi (pentatonik)
    const scale = [0, 2, 4, 7, 9, 12];
    const deg = scale[(step * 3 + Math.floor(step / 3)) % scale.length];
    this._musicNote(root * Math.pow(2, deg / 12), 'square', 0.05, 0.16);
    if (beat === 0) this._musicNote(root * 1.5, 'sine', 0.07, 0.5);
    // hi-hat
    if (beat % 2 === 1) this._musicHat();
  }

  _musicNote(freq, type, vol, dur) {
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.musicBus);
    o.start(t); o.stop(t + dur + 0.02);
  }

  _musicHat() {
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.04, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    s.connect(hp).connect(g).connect(this.musicBus);
    s.start(t); s.stop(t + 0.07);
  }

  /* ============================== ONE-SHOT ============================== */
  play(name, opts = {}) {
    if (!this.ready) return;
    const now = performance.now() / 1000;
    // throttle supaya tidak menumpuk
    const gap = { bell: 0.16, horn: 0.3, cluck: 0.22, splash: 0.1, crash: 0.2, bump: 0.14, cheer: 0.8, pickup: 0.1, radio: 2.0, chatter: 1.5, sizzle: 1.0 }[name] || 0.05;
    if (this._lastEvt[name] && now - this._lastEvt[name] < gap) return;
    this._lastEvt[name] = now;

    const v = opts.volume === undefined ? 1 : opts.volume;
    const p = this._panner(opts.x || 0, opts.y || 0, opts.z || 0);
    const g = this.ctx.createGain();
    g.gain.value = v;
    g.connect(p);

    // Fase 9: pakai buffer R2 bila tersedia, jika tidak lanjut ke sintesis prosedural.
    if (this._r2[name]) {
      const src = this.ctx.createBufferSource();
      src.buffer = this._r2[name];
      src.connect(g);
      src.start();
      if (opts.double) {
        const p2 = this._panner(opts.x || 0, opts.y || 0, opts.z || 0);
        const g2 = this.ctx.createGain(); g2.gain.value = v * 0.8; g2.connect(p2);
        const s2 = this.ctx.createBufferSource(); s2.buffer = this._r2[name]; s2.connect(g2);
        s2.start(this.ctx.currentTime + 0.13);
      }
      return;
    }

    switch (name) {
      case 'bell':      this._bell(g, opts); break;
      case 'horn':      this._horn(g, opts); break;
      case 'hiss':      this._hiss(g); break;
      case 'splash':    this._splash(g, opts); break;
      case 'cluck':     this._cluck(g); break;
      case 'cheer':     this._cheer(g, opts); break;
      case 'crash':     this._crash(g); break;
      case 'bump':      this._bump(g); break;
      case 'jump':      this._jump(g); break;
      case 'pickup':    this._pickup(g); break;
      case 'quack':     this._quack(g); break;
      case 'radio':     this._radio(g); break;
      case 'chatter':   this._chatter(g); break;
      case 'sizzle':    this._sizzle(g); break;
      case 'crowd':     this._cheer(g, { ...opts, volume: (opts.volume ?? 1) * 0.5 }); break;
      default:          this._bell(g, opts); break;
    }
  }

  _tone(g, freq, type, dur, when = 0, gain = 1) {
    const ctx = this.ctx, t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const env = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(env).connect(g);
    o.start(t); o.stop(t + dur + 0.02);
    return o;
  }

  _bell(g, o) {
    // bel sepeda "tring" logam: dua partial + ping tinggi
    const base = 1500 + (o.pitch || 0) * 200;
    this._tone(g, base, 'sine', 0.5, 0, 0.5);
    this._tone(g, base * 2.02, 'sine', 0.35, 0, 0.28);
    this._tone(g, base * 3.1, 'triangle', 0.22, 0, 0.14);
    if (o.double) { this._tone(g, base, 'sine', 0.45, 0.13, 0.4); this._tone(g, base * 2.02, 'sine', 0.3, 0.13, 0.2); }
  }

  _horn(g, o = {}) {
    const ctx = this.ctx, t = ctx.currentTime;
    // Fase 11: klakson khas per karakter
    const styles = {
      tingtong: { f1: 196, f2: 247, type1: 'sawtooth', type2: 'square', dur: 0.42, lp: 1500 },
      esteh:    { f1: 440, f2: 554, type1: 'square', type2: 'square', dur: 0.28, lp: 2200 },
      ojek:     { f1: 330, f2: 415, type1: 'sawtooth', type2: 'sawtooth', dur: 0.3, lp: 1700 },
      ibu:      { f1: 523, f2: 659, type1: 'triangle', type2: 'triangle', dur: 0.36, lp: 2600 },
      skena:    { f1: 587, f2: 740, type1: 'square', type2: 'sawtooth', dur: 0.24, lp: 3000 },
      kakek:    { f1: 147, f2: 175, type1: 'sawtooth', type2: 'square', dur: 0.5, lp: 1100 },
      default:  { f1: 392, f2: 494, type1: 'sawtooth', type2: 'square', dur: 0.34, lp: 1800 }
    };
    const st = styles[o.style] || styles.default;
    const osc1 = ctx.createOscillator(); osc1.type = st.type1; osc1.frequency.value = st.f1;
    const osc2 = ctx.createOscillator(); osc2.type = st.type2; osc2.frequency.value = st.f2;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = st.lp;
    const env = ctx.createGain();
    const dur = st.dur;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.34, t + 0.02);
    env.gain.setValueAtTime(0.34, t + dur * 0.7);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc1.connect(lp); osc2.connect(lp); lp.connect(env).connect(g);
    osc1.start(t); osc2.start(t);
    osc1.stop(t + dur + 0.02); osc2.stop(t + dur + 0.02);
  }

  _hiss(g) {
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 1.4;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.3, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    s.connect(bp).connect(env).connect(g);
    s.start(t); s.stop(t + 0.35);
  }

  _splash(g, o) {
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1800, t);
    bp.frequency.exponentialRampToValueAtTime(420, t + 0.3);
    bp.Q.value = 0.8;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.45 * (o.volume || 1), t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
    s.connect(bp).connect(env).connect(g);
    s.start(t); s.stop(t + 0.38);
  }

  _cluck(g) {
    // "kok-kok" ayam: sawtooth pitch sweep cepat
    const ctx = this.ctx, t = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator();
      const env = ctx.createGain();
      o.type = 'sawtooth';
      const t0 = t + i * 0.11;
      o.frequency.setValueAtTime(520, t0);
      o.frequency.exponentialRampToValueAtTime(280, t0 + 0.08);
      env.gain.setValueAtTime(0, t0);
      env.gain.linearRampToValueAtTime(0.28, t0 + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.1);
      o.connect(env).connect(g);
      o.start(t0); o.stop(t0 + 0.12);
    }
  }

  _quack(g) {
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(300, t);
    o.frequency.exponentialRampToValueAtTime(180, t + 0.18);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.2, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(env).connect(g);
    o.start(t); o.stop(t + 0.24);
  }

  _cheer(g, o) {
    // sorak warga: beberapa pita noise + vokal "woo" ringan
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 0.7;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.3, t + 0.15);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    s.connect(bp).connect(env).connect(g);
    s.start(t); s.stop(t + 1.0);
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator(); o.type = 'sine';
      const f = 520 + Math.random() * 400;
      o.frequency.setValueAtTime(f, t);
      o.frequency.linearRampToValueAtTime(f * 1.25, t + 0.4);
      const e2 = ctx.createGain();
      e2.gain.setValueAtTime(0, t);
      e2.gain.linearRampToValueAtTime(0.07, t + 0.1 + i * 0.06);
      e2.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      o.connect(e2).connect(g);
      o.start(t); o.stop(t + 0.7);
    }
  }

  _crash(g) {
    // benturan lucu: thud rendah + "boing" melenting
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.2);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.5, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    o.connect(env).connect(g);
    o.start(t); o.stop(t + 0.3);

    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900;
    const e2 = ctx.createGain();
    e2.gain.setValueAtTime(0.4, t);
    e2.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    s.connect(bp).connect(e2).connect(g);
    s.start(t); s.stop(t + 0.18);

    // boing
    const b = ctx.createOscillator(); b.type = 'triangle';
    b.frequency.setValueAtTime(700, t + 0.12);
    b.frequency.exponentialRampToValueAtTime(220, t + 0.5);
    const e3 = ctx.createGain();
    e3.gain.setValueAtTime(0, t + 0.12);
    e3.gain.linearRampToValueAtTime(0.16, t + 0.16);
    e3.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    b.connect(e3).connect(g);
    b.start(t + 0.12); b.stop(t + 0.6);
  }

  _bump(g) {
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.4, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(env).connect(g);
    o.start(t); o.stop(t + 0.18);
  }

  _jump(g) {
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(260, t);
    o.frequency.exponentialRampToValueAtTime(620, t + 0.18);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.18, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    o.connect(env).connect(g);
    o.start(t); o.stop(t + 0.26);
  }

  _pickup(g) {
    this._tone(g, 880, 'square', 0.1, 0, 0.16);
    this._tone(g, 1320, 'square', 0.14, 0.08, 0.14);
  }

  _radio(g) {
    // radio jadul: nada gamelan ringan + bandpass
    const ctx = this.ctx, t = ctx.currentTime;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1200; bp.Q.value = 3;
    const env = ctx.createGain(); env.gain.value = 0.22;
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(330, t);
    o.frequency.setValueAtTime(392, t + 0.22);
    o.frequency.setValueAtTime(523, t + 0.44);
    o.frequency.setValueAtTime(392, t + 0.66);
    o.connect(bp).connect(env).connect(g);
    bp.connect(g);
    const end = ctx.createGain();
    end.gain.setValueAtTime(1, t);
    end.gain.setValueAtTime(1, t);
    o.start(t); o.stop(t + 0.95);
    setTimeout(() => { try { env.gain.value = 0; } catch (e) { /* ignore */ } }, 260);
  }

  /** Obrolan warga di warung (beberapa suku kata formant). */
  _chatter(g) {
    const ctx = this.ctx, t = ctx.currentTime;
    const syllables = 4 + Math.floor(Math.random() * 4);
    for (let i = 0; i < syllables; i++) {
      const t0 = t + i * (0.11 + Math.random() * 0.06);
      const o = ctx.createOscillator();
      const env = ctx.createGain();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 520 + Math.random() * 520; bp.Q.value = 4;
      o.type = 'sawtooth';
      const f = 140 + Math.random() * 90;
      o.frequency.setValueAtTime(f, t0);
      o.frequency.linearRampToValueAtTime(f * (0.9 + Math.random() * 0.25), t0 + 0.09);
      env.gain.setValueAtTime(0, t0);
      env.gain.linearRampToValueAtTime(0.32, t0 + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
      o.connect(bp).connect(env).connect(g);
      o.start(t0); o.stop(t0 + 0.14);
    }
  }

  /** Desis penggorengan warung. */
  _sizzle(g) {
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3200;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.4, t + 0.08);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    s.connect(hp).connect(env).connect(g);
    s.start(t); s.stop(t + 0.85);
  }

  /* ============================== SETTINGS ============================== */
  setMusicVolume(v) {
    this.musicVol = Math.max(0, Math.min(1, v));
    if (this.musicBus) this.musicBus.gain.value = this.muted ? 0 : this.musicVol;
  }

  setSfxVolume(v) {
    this.sfxVol = Math.max(0, Math.min(1, v));
    if (this.sfxBus) this.sfxBus.gain.value = this.muted ? 0 : this.sfxVol;
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master) this.master.gain.value = this.muted ? 0 : 1;
  }

  setNight(n) { this.night = Math.max(0, Math.min(1, n)); }
  setWeather(w) { this.weather = w; }

  dispose() {
    try { if (this.ctx) this.ctx.close(); } catch (e) { /* ignore */ }
    this.ready = false;
  }
}
