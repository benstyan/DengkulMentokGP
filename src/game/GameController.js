/* ============================================================================
   Dengkul Mentok GP — FASE 8 · GameController
   • Input desktop: WASD/panah (gas, rem, belok), Shift (boost), Space (lompat/
     wheelie), H/B (bel), C (kamera), P (Photo Mode), R (reset).
   • Fisika sepeda anak: akselerasi, grip per permukaan, sliding wall lewat
     PhysicsEngine, stabilitas goyang komedi, lompat + wheelie, terpental lucu.
   • Kamera: third-person, first-person POV, cinematic, dan Photo Mode bebas.
   ============================================================================ */
import * as THREE from 'three/webgpu';
import { CHARACTER_BY_ID, DEFAULT_CHARACTER_ID, characterModifiers } from '../characters/CharacterRoster.js';

const DEFAULT_CONTROLS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  boost: ['ShiftLeft', 'ShiftRight'], jump: ['Space'], horn: ['KeyH', 'KeyB']
};

const ACCEL = 7.4;
const BRAKE = 12.0;
const REVERSE = 3.2;
const BASE_MAX = 8.4;
const BOOST_MULT = 1.62;
const GRAVITY = 15.0;
const RADIUS = 0.42;

const _v3 = new THREE.Vector3();
const _q = new THREE.Quaternion();

export class GameController {
  constructor({ app, village, rig, physics, camera, postfx, sky, flycam, controls, character, playerIndex = 0, isPrimary = true }) {
    this.app = app;
    this.v = village;
    this.rig = rig;
    this.physics = physics;
    this.camera = camera;
    this.postfx = postfx;
    this.sky = sky;
    this.flycam = flycam;
    /* --- Fase 11: slot pemain, kontrol, karakter --- */
    this.playerIndex = playerIndex;
    this.isPrimary = isPrimary;
    this.controls = Object.assign({}, DEFAULT_CONTROLS, controls || {});
    this.characterId = CHARACTER_BY_ID[character] ? character : (character && character.id) || DEFAULT_CHARACTER_ID;
    this.character = CHARACTER_BY_ID[this.characterId] || CHARACTER_BY_ID[DEFAULT_CHARACTER_ID];
    this.mods = characterModifiers(this.character);
    this.external = { steer: 0, throttle: 0, brake: 0, boost: 0 };

    this.enabled = true;
    this.frozen = false;          // Photo Mode
    this.raceActive = false;      // dilacak RaceAndAIManager
    this.menuPaused = false;      // menu utama terbuka
    /* --- Fase 9: pengaturan pemain --- */
    this.steerSens = 1;
    this.invertSteer = false;
    this.reduceShake = false;
    this.motionBlur = true;
    this._puddleId = -1;
    this._zonePrev = null;

    /* --- state kendaraan --- */
    this.pos = { x: 0, z: 0 };
    this.yaw = 0;
    this.speed = 0;
    this.vy = 0;
    this.airY = 0;
    this.grounded = true;
    this.steer = 0;
    this.lean = 0;
    this.wheelie = 0;
    this.boostMeter = 1;          // 0..1, isi ulang pelan
    this.boostT = 0;              // sisa waktu boost dari power-up
    this.stumble = 0;             // 0..1 efek terpental
    this.stun = 0;
    this.hornT = 0;
    this.topSpeed = 0;
    this.surface = 'aspal';
    this.rumble = 0;
    this._dustT = 0;
    this._splashT = 0;
    this._skidT = 0;
    this._bumpCool = 0;
    this._fovBase = 62;

    /* --- input --- */
    this.keys = new Set();
    this.input = { throttle: 0, brake: 0, steer: 0, boost: false, drift: 0 };

    /* --- kamera --- */
    this.camMode = 'chase';
    this.camIndex = 0;
    this._cineT = 0;
    this._cineIdx = 0;
    this._camPos = new THREE.Vector3();
    this._camLook = new THREE.Vector3();
    this._camInit = false;
    this._shake = 0;

    /* --- partikel bintang komedi --- */
    this._buildStars();

    this._onKeyDown = (e) => this._keyDown(e);
    this._onKeyUp = (e) => { this.keys.delete(e.code); };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);

    // Fase 9: ayam yang kaget di Free Roam / balap ikut bunyi + komentar.
    if (this.v) {
      this.v.onChickenScared = (x, y, z) => {
        this.sfx('cluck', 0.9, { x, y: (y || 0.6), z });
        this.say('chicken');
      };
    }

    this.reset(true);
  }

  /** Ambil teks UI sesuai bahasa aktif (fallback ke Bahasa Indonesia). */
  L(key, fallback) {
    const ui = this.app && this.app.ui;
    return ui && ui.t ? ui.t(key) : fallback;
  }

  /* ============================== SETUP / RESET ============================== */
  reset(silent = false) {
    // tempatkan di lintasan terdekat (biasanya start/finish)
    const t = this.v.startT !== undefined ? this.v.startT : 0.002;
    const s = this.v.samples[Math.floor(t * this.v.samples.length) % this.v.samples.length];
    this.pos.x = s.x; this.pos.z = s.z;
    this.yaw = Math.atan2(s.tx, s.tz);
    this.speed = 0; this.vy = 0; this.airY = 0; this.grounded = true;
    this.stumble = 0; this.stun = 0; this.wheelie = 0; this.boostT = 0;
    this.steer = 0; this.lean = 0;
    this._camInit = false;
    this.rig.manual = true;
    this.rig.group.position.set(s.x, this.v._roadY(t) + 0.02, s.z);
    this.rig.group.rotation.set(0, this.yaw, 0);
    if (!silent) this.toast(this.L('toast.reset', 'Posisi di-reset ke jalan'));
  }

  /** Dipakai RaceAndAIManager untuk menaruh pembalap di grid start. */
  placeAt(t, lateral = 0) {
    const S = this.v.samples;
    const s = S[Math.floor(((t % 1) + 1) % 1 * S.length) % S.length];
    this.pos.x = s.x + s.nx * lateral;
    this.pos.z = s.z + s.nz * lateral;
    this.yaw = Math.atan2(s.tx, s.tz);
    this.speed = 0; this.vy = 0; this.airY = 0; this.grounded = true;
    this._camInit = false;
  }

  /* ================================= INPUT ================================= */
  _matches(action, code) {
    const list = this.controls[action];
    return Array.isArray(list) && list.includes(code);
  }

  _isDown(action) {
    const list = this.controls[action];
    if (!Array.isArray(list)) return false;
    for (const c of list) if (this.keys.has(c)) return true;
    return false;
  }

  /** Input eksternal (gamepad / HP QR) — digabung dengan keyboard. */
  setExternal(st) {
    if (!st) return;
    if ('steer' in st) this.external.steer = Math.max(-1, Math.min(1, Number(st.steer) || 0));
    if ('throttle' in st) this.external.throttle = Number(st.throttle) || 0;
    if ('brake' in st) this.external.brake = Number(st.brake) || 0;
    if ('boost' in st) this.external.boost = Number(st.boost) || 0;
  }

  setCharacter(character) {
    const id = typeof character === 'string' ? character : (character && character.id);
    if (id && CHARACTER_BY_ID[id]) {
      this.characterId = id;
      this.character = CHARACTER_BY_ID[id];
      this.mods = characterModifiers(this.character);
    }
  }

  _haptic(type) {
    const mp = this.app && this.app.multiplayer;
    if (mp && mp.haptic) mp.haptic(this.playerIndex, type);
  }

  _keyDown(e) {
    if (e.repeat) { return; }
    const c = e.code;
    this.keys.add(c);

    if (this.isPrimary) {
      if (c === 'KeyC') { this.cycleCamera(); e.preventDefault(); return; }
      if (c === 'KeyP') { this.togglePhoto(); e.preventDefault(); return; }
      if (c === 'KeyR' && !this.frozen) { this.reset(); e.preventDefault(); return; }
    }
    if (this._matches('horn', c)) { this.ringBell(); e.preventDefault(); return; }
    if (this._matches('jump', c)) {
      if (!this.frozen && this.grounded && this.stun <= 0) this.jump();
      e.preventDefault();
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c)) e.preventDefault();
  }

  jump() {
    this.vy = 3.9;
    this.grounded = false;
    this.airY = 0.01;
    this.sfx('jump', 0.8);
    this._haptic('jump');
  }

  /** Pembantu efek suara 3D (Fase 9). */
  sfx(name, volume = 1, extra = {}) {
    const a = this.app && this.app.audio;
    if (a && a.ready) {
      a.play(name, {
        x: this.pos.x, y: this.rig.group.position.y + 0.6, z: this.pos.z, volume, ...extra
      });
    }
  }

  say(key) {
    const ui = this.app && this.app.ui;
    if (ui) ui.comment(key);
  }

  ringBell() {
    if (this.frozen) return;
    this.hornT = 0.55;
    const snd = this.app && this.app.race ? this.app.race : null;
    if (snd && snd.onBell) snd.onBell(this.pos.x, this.pos.z);
    if (this.rig) this.rig._ring = 0.4;      // animasi bel di rig
    this.sfx('bell', 0.9, { double: true });
    // Fase 11: klakson khas tiap karakter
    this.sfx('horn', 0.6, { style: (this.character && this.character.horn) || 'default' });
    this._haptic('horn');
    this.say('bell');
    this.toast(this.L('toast.bell', 'Tiiiin! 🛎️'), 700);
  }

  /* ================================ KAMERA ================================ */
  cycleCamera() {
    const order = ['chase', 'pov', 'cinematic'];
    this.camMode = order[(order.indexOf(this.camMode) + 1) % order.length];
    this.rig.povHide = this.camMode === 'pov';
    this._camInit = false;
    const label = this.camMode === 'chase' ? this.L('cam.chase', 'Third-person')
      : this.camMode === 'pov' ? this.L('cam.pov', 'First-person POV') : this.L('cam.cine', 'Cinematic');
    this.toast(`${this.L('toast.cam', 'Kamera')}: ${label}`, 900);
  }

  setCameraMode(m) {
    this.camMode = m;
    this.rig.povHide = m === 'pov';
    this._camInit = false;
  }

  togglePhoto(force) {
    const next = force !== undefined ? force : !this.frozen;
    if (next === this.frozen) return;
    this.frozen = next;
    if (this.flycam) this.flycam.enabled = next;
    if (next) {
      // posisi awal kamera bebas: agak di samping-depan sepeda
      const f = { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
      const r = { x: Math.cos(this.yaw), z: -Math.sin(this.yaw) };
      if (this.flycam) {
        this.flycam.setView(
          [this.pos.x + f.x * 2.6 + r.x * 1.9, this.rig.group.position.y + 1.5, this.pos.z + f.z * 2.6 + r.z * 1.9],
          [this.pos.x, this.rig.group.position.y + 0.85, this.pos.z]);
      }
    } else {
      this._camInit = false;
    }
    this._photoUI(next);
    this.toast(next ? this.L('toast.photoOn', 'Photo Mode: kamera bebas, FOV & DOF aktif')
      : this.L('toast.photoOff', 'Keluar Photo Mode'), 1200);
  }

  _photoUI(on) {
    const el = document.getElementById('photo-ui');
    if (el) el.classList.toggle('is-visible', on);
    const hud = document.getElementById('game-hud');
    if (hud) hud.classList.toggle('is-hidden', on);
    const ui = this.app && this.app.ui;
    if (ui) {
      if (ui.el && ui.el.hud) ui.el.hud.classList.toggle('is-hidden', on);
      if (ui.el && ui.el.comment) ui.el.comment.classList.remove('is-visible');
    }
  }

  /* ============================== STAR COMEDY ============================== */
  _buildStars() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.translate(32, 32);
    g.fillStyle = '#ffe066';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 ? 11 : 26;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath(); g.fill();
    g.strokeStyle = '#c98a12'; g.lineWidth = 2; g.stroke();
    const tex = new THREE.CanvasTexture(c);
    this.starMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, alphaTest: 0.3 });
    this.stars = [];
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), this.starMat);
      m.visible = false; m.renderOrder = 4;
      this.rig.group.parent.add(m);
      this.stars.push(m);
    }
  }

  _updateStars(dt, t) {
    if (this.stumble <= 0.01) {
      for (const s of this.stars) s.visible = false;
      return;
    }
    const base = this.rig.group.position;
    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      const a = t * 7 + (i / this.stars.length) * Math.PI * 2;
      const r = 0.42 - this.stumble * 0.12;
      s.visible = true;
      s.position.set(base.x + Math.cos(a) * r, base.y + 1.42 + Math.sin(a * 2) * 0.05, base.z + Math.sin(a) * r);
      s.quaternion.copy(this.camera.quaternion);
      s.scale.setScalar(0.55 + this.stumble * 0.8);
    }
  }

  /* ================================ UPDATE ================================ */
  update(dt, t) {
    if (!this.enabled) return;
    this.rig.manual = true;

    if (this.menuPaused) {
      // menu utama: dunia tetap hidup tapi pemain tidak dikendalikan
      this.speed += (0 - this.speed) * Math.min(1, dt * 3);
      this.rig.speed = this.speed;
      return;
    }

    if (this.frozen) {
      // Photo Mode: dunia beku, hanya kamera bebas yang bergerak
      this._applyRigVisual(0);
      return;
    }

    /* ---- input mentah (keyboard + eksternal gamepad/HP) ---- */
    const ext = this.external || {};
    const up = this._isDown('up') || ext.throttle > 0.1;
    const down = this._isDown('down') || ext.brake > 0.1;
    const left = this._isDown('left');
    const right = this._isDown('right');
    const boostKey = this._isDown('boost') || ext.boost > 0.1;
    const spaceHeld = this._isDown('jump');

    // terkunci saat hitung mundur / podium / selesai
    const rs = this.race ? this.race.state : 'roam';
    const locked = rs === 'countdown' || rs === 'podium' || rs === 'finished';
    // terpental: kontrol dilumpuhkan sebentar
    const stunned = this.stun > 0 || locked;
    let rawSteer = (left ? -1 : 0) + (right ? 1 : 0);
    if (Math.abs(ext.steer || 0) > 0.08) rawSteer = ext.steer;
    const steerTarget = stunned ? 0
      : THREE.MathUtils.clamp(rawSteer * (this.invertSteer ? -1 : 1) * this.steerSens, -1, 1);
    this.input.steer += (steerTarget - this.input.steer) * Math.min(1, dt * 9);
    this.input.throttle = (!stunned && up) ? 1 : 0;
    this.input.brake = (!stunned && down) ? 1 : 0;

    /* ---- permukaan ---- */
    const surf = this.physics.surfaceAt(this.pos.x, this.pos.z);
    this.surface = surf.key;
    this.rumble = surf.rumble;

    /* ---- boost ---- */
    const wantBoost = boostKey && this.boostMeter > 0.04 && !stunned;
    if (wantBoost && this.boostT <= 0.02 && this.speed > 3) { this.say('boost'); this._haptic('boost'); }
    if (wantBoost) {
      this.boostMeter = Math.max(0, this.boostMeter - dt * 0.42 * this.mods.boostDrain);
      this.boostT = Math.max(this.boostT, 0.15);
    } else {
      this.boostMeter = Math.min(1, this.boostMeter + dt * 0.16);
    }
    if (this.boostT > 0) this.boostT -= dt;
    const boosting = wantBoost || this.boostT > 0;

    /* ---- longitudinal (statistik karakter Fase 11) ---- */
    const maxSpeed = BASE_MAX * this.mods.speedMult * (boosting ? BOOST_MULT * this.mods.boostPower : 1) * (0.72 + surf.grip * 0.34);
    let a = 0;
    if (this.input.throttle) a += ACCEL * this.mods.accelMult * (1 - Math.min(0.92, this.speed / maxSpeed));
    if (this.input.brake) a -= (this.speed > 0.4 ? BRAKE : REVERSE);
    if (boosting) a += 4.6;
    // drag + rolling resistance per permukaan
    a -= this.speed * (0.55 * surf.drag + 0.22);
    if (!this.grounded) a *= 0.35;
    this.speed += a * dt;
    if (this.speed < -2.2) this.speed = -2.2;
    if (this.speed > maxSpeed) this.speed += (maxSpeed - this.speed) * Math.min(1, dt * 4);

    /* ---- setir & wheelie ---- */
    const spd = Math.abs(this.speed);
    const turnRate = 2.15 * this.mods.balanceMult * (spd / (spd + 2.2)) * (1 - 0.30 * Math.min(1, spd / 13));
    const slipK = 1 + surf.slip;                     // licin di genangan
    if (this.grounded) {
      this.yaw += this.input.steer * turnRate * dt * slipK * Math.sign(this.speed >= -0.1 ? 1 : -1);
    } else {
      this.yaw += this.input.steer * turnRate * 0.35 * dt;
    }

    // wheelie: tahan Space saat melaju
    if (spaceHeld && this.grounded && spd > 2 && !stunned) {
      this.wheelie = Math.min(1, this.wheelie + dt * 3.2);
    } else {
      this.wheelie = Math.max(0, this.wheelie - dt * 4.5);
    }

    /* ---- gerak + kolisi (sliding wall) ---- */
    const fwd = { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
    const vel = { x: fwd.x * this.speed, z: fwd.z * this.speed };
    const nx = this.pos.x + vel.x * dt;
    const nz = this.pos.z + vel.z * dt;
    const p = { x: nx, z: nz };
    const res = this.physics.resolveCircle(p, RADIUS, vel);
    this.pos.x = p.x; this.pos.z = p.z;

    if (res.hit) {
      const newSpeed = vel.x * fwd.x + vel.z * fwd.z;      // proyeksi ke arah hadap
      this.speed = newSpeed;
      if (res.impact > 2.6) {
        // benturan keras → terpental lucu
        this.stumble = Math.min(1, 0.55 + res.impact / 12);
        this.stun = Math.max(this.stun, (0.45 + Math.min(0.5, res.impact / 22)) * this.mods.stunMult);
        this._haptic('crash');
        this._shake = Math.min(1, res.impact / 8);
        this.rig.panic = 1;
        this.v.spawnDust(this.pos.x, this.rig.group.position.y, this.pos.z, 14);
        this.v.spawnGravelSpray(this.pos.x, this.rig.group.position.y, this.pos.z, -fwd.x, -fwd.z, 10, 2.6);
        this.sfx('crash', 1);
        this.say('crash');
        this.toast(this.L('toast.crash', 'Aduh! 🤕'), 800);
      } else if (res.impact > 0.4) {
        this.v.spawnGravelSpray(this.pos.x, this.rig.group.position.y, this.pos.z, res.nx, res.nz, 3, 1.1);
      }
      // sliding: arahkan hadap ke arah luncur supaya tidak "nyangkut" di tembok
      if (Math.hypot(vel.x, vel.z) > 0.6) {
        const slideYaw = Math.atan2(vel.x, vel.z);
        let d = slideYaw - this.yaw;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        this.yaw += d * Math.min(1, dt * 4.5);
      }
    }

    /* ---- vertikal: lompat, polisi tidur, terrain ---- */
    this._bumpCool = Math.max(0, this._bumpCool - dt);
    if (this.grounded && this._bumpCool <= 0 && spd > 2.2) {
      for (const b of (this.v.bumpSpots || [])) {
        const dx = this.pos.x - b.x, dz = this.pos.z - b.z;
        if (dx * dx + dz * dz < 0.85) {
          this.vy = 2.4 + spd * 0.06;
          this.grounded = false;
          this._bumpCool = 0.6;
          this._shake = Math.max(this._shake, 0.35);
          this.sfx('bump', 0.9);
          break;
        }
      }
    }
    if (!this.grounded) {
      this.vy -= GRAVITY * dt;
      this.airY += this.vy * dt;
      if (this.airY <= 0) {
        this.airY = 0; this.vy = 0; this.grounded = true; this._shake = Math.max(this._shake, 0.25);
        this.v.spawnDust(this.pos.x, this.rig.group.position.y, this.pos.z, 5);
      }
    }
    const groundY = Math.max(this.v.getSurfaceAt(this.pos.x, this.pos.z).y, this.v.terrainY(this.pos.x, this.pos.z) + 0.02);
    this.rig.group.position.set(this.pos.x, groundY + this.airY + (surf.key === 'genangan' ? 0.01 : 0), this.pos.z);
    this.rig.group.rotation.y = this.yaw;

    /* ---- kemiringan & goyang komedi ---- */
    const leanTarget = THREE.MathUtils.clamp(-this.input.steer * (spd / 9) * 0.42, -0.42, 0.42);
    this.lean += (leanTarget - this.lean) * Math.min(1, dt * 7);
    const wobbleAmp = (spd > 5.5 ? (spd - 5.5) * 0.02 : 0) * this.mods.wobble; // goyang komedi per karakter
    this.lean += Math.sin(t * 9.2) * wobbleAmp * 0.35;
    this.rig.lean = this.lean;
    this.rig.wheelie = this.wheelie;
    this.rig.airLift = this.airY;
    this.rig.stumble = this.stumble;
    this.rig.speed = this.speed;
    this.rig.boost = boosting ? Math.max(0.35, this.boostT > 0 ? 1 : 0.7) : 0;
    this.rig.steer = this.input.steer * (spd / 9);

    if (this.stumble > 0.01) {
      this.stumble = Math.max(0, this.stumble - dt * 1.4);
    }
    if (this.stun > 0) this.stun -= dt;
    if (this.rig.panic > 0) this.rig.panic = Math.max(0, this.rig.panic - dt * 1.5);

    /* ---- partikel per permukaan ---- */
    this._dustT -= dt; this._splashT -= dt; this._skidT -= dt;
    if (spd > 1.2) {
      if (surf.dust > 0.4 && this._dustT <= 0) {
        this.v.spawnDust(this.pos.x - fwd.x * 0.5, groundY, this.pos.z - fwd.z * 0.5, 3);
        this._dustT = 0.11;
      }
      if (surf.key === 'genangan' && this._splashT <= 0) {
        this.v.spawnGravelSpray(this.pos.x, groundY, this.pos.z, fwd.x, fwd.z, 8, 2.1);
        this._splashT = 0.2;
        this.sfx('splash', 0.7);
        // hitung per genangan (bukan per cipratan)
        let pid = -1;
        for (let i = 0; i < this.v.puddles.length; i++) {
          const p = this.v.puddles[i];
          if (Math.hypot(this.pos.x - p.x, this.pos.z - p.z) < p.r) { pid = i; break; }
        }
        if (pid >= 0 && pid !== this._puddleId) {
          this._puddleId = pid;
          if (this.app.race) this.app.race.stats.puddle++;
          this.say('puddle');
        }
      }
      const slidingHard = Math.abs(this.input.steer) > 0.55 && spd > 5;
      if ((slidingHard || surf.slip > 0.3) && this._skidT <= 0) {
        this.v.spawnSkidMark(this.pos.x - fwd.x * 0.4, groundY, this.pos.z - fwd.z * 0.4, fwd.x, fwd.z, Math.min(1, spd / 9));
        this._skidT = 0.055;
      }
    }

    /* ---- rig visual + ekspresi ---- */
    this._applyRigVisual(dt);
    this.topSpeed = Math.max(this.topSpeed, spd);

    // Fase 9: komentator saat melewati Warung Madura (Free Roam; balapan diurus RaceAndAIManager).
    const nearZone = this.v._nearest(this.pos.x, this.pos.z, 14);
    const zKey = nearZone && nearZone.sample ? nearZone.sample.zone : null;
    if (rs === 'roam' && zKey === 'warung' && this._zonePrev !== 'warung') this.say('warung');
    this._zonePrev = zKey;

    /* ---- kamera + HUD ---- */
    this._updateCamera(dt, t, boosting, spd);
    this._updateStars(dt, t);
    this._updateHud(boosting, spd);
    if (this.hornT > 0) this.hornT -= dt;
  }

  _applyRigVisual(dt) {
    // (rig.update sudah dipanggil lebih dulu oleh village.updaters)
    this.rig.lean = this.lean;
    this.rig.wheelie = this.wheelie;
    this.rig.airLift = this.airY;
    this.rig.stumble = this.stumble;
  }

  /* ================================ CAMERA ================================ */
  _updateCamera(dt, t, boosting, spd) {
    const cam = this.camera;
    const g = this.rig.group.position;
    const f = { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
    const r = { x: Math.cos(this.yaw), z: -Math.sin(this.yaw) };

    // goyang kamera (bisa dikurangi lewat Pengaturan → Reduce Screen Shake)
    if (this._shake > 0.001) this._shake = Math.max(0, this._shake - dt * 3.2);
    const rumble = this.rumble * Math.min(1, spd / 6);
    const shakeAmt = (this._shake * 0.16 + rumble * 0.02) * (this.reduceShake ? 0.15 : 1);

    let fovTarget = 62;

    if (this.camMode === 'pov') {
      const eye = g.clone();
      eye.x += f.x * 0.05; eye.y += 1.30; eye.z += f.z * 0.05;
      cam.position.copy(eye);
      const pitch = -0.16 - this.wheelie * 0.2 + (this.grounded ? 0 : -0.05);
      cam.rotation.set(pitch, this.yaw + Math.PI, 0, 'YXZ');
      fovTarget = 76 + (boosting ? 8 : 0);
    } else if (this.camMode === 'cinematic') {
      this._cineT -= dt;
      if (this._cineT <= 0) { this._cineT = 4.2; this._cineIdx = (this._cineIdx + 1) % 4; }
      const shots = [
        { d: 4.6, h: 1.05, side: 0.2, look: 0.75 },     // samping rendah
        { d: 3.4, h: 2.35, side: 2.2, look: 0.6 },      // tiga-perempat tinggi
        { d: -3.2, h: 1.65, side: 0.8, look: 0.8 },     // depan memantul
        { d: 5.6, h: 3.1, side: -1.4, look: 0.5 }       // drone
      ];
      const s = shots[this._cineIdx];
      this._camPos.set(g.x - f.x * s.d + r.x * s.side, g.y + s.h, g.z - f.z * s.d + r.z * s.side);
      this._camLook.set(g.x + f.x * 1.2, g.y + s.look, g.z + f.z * 1.2);
      const k = this._camInit ? Math.min(1, dt * 2.2) : 1;
      cam.position.lerp(this._camPos, k);
      _v3.copy(this._camLook);
      cam.lookAt(_v3);
      fovTarget = 46;
    } else {
      // third-person chase
      const d = 4.3 + (boosting ? -0.55 : 0);
      this._camPos.set(g.x - f.x * d, g.y + 2.0 + this.airY * 0.3, g.z - f.z * d);
      this._camLook.set(g.x + f.x * 2.2, g.y + 0.9, g.z + f.z * 2.2);
      const k = this._camInit ? Math.min(1, dt * 7) : 1;
      cam.position.lerp(this._camPos, k);
      _v3.copy(this._camLook).addScaledVector(this._camPos, 0);
      cam.lookAt(_v3);
      fovTarget = 62 + (boosting ? 12 : 0) + Math.min(8, spd * 0.5);
    }

    this._camInit = true;
    if (shakeAmt > 0.0005) {
      cam.position.x += (Math.random() - 0.5) * shakeAmt;
      cam.position.y += (Math.random() - 0.5) * shakeAmt;
    }
    if (Math.abs(cam.fov - fovTarget) > 0.05) {
      cam.fov += (fovTarget - cam.fov) * Math.min(1, dt * 6);
      cam.updateProjectionMatrix();
    }
    if (this.postfx && this.postfx.setVelocity) {
      this.postfx.setVelocity(this.motionBlur ? (boosting ? 0.55 : Math.min(0.35, spd / 30)) : 0);
    }
  }

  /* ================================= HUD ================================= */
  _updateHud(boosting, spd) {
    if (!this.isPrimary) return;
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    const ui = this.app && this.app.ui;
    const en = ui && ui.lang === 'en';
    const unit = en ? 'km/h' : 'km/j';
    set('gh-speed', `${Math.round(spd * 3.6)} ${unit}`);
    set('gh-surface', ui && ui.tSurface ? ui.tSurface(this.surface) : this.surface);
    set('gh-cam', this.camMode === 'chase' ? 'TP' : this.camMode === 'pov' ? 'POV' : 'CINE');
    const bar = document.getElementById('gh-boost');
    if (bar) {
      bar.style.width = `${Math.round(Math.min(1, this.boostMeter) * 100)}%`;
      bar.classList.toggle('is-hot', boosting);
    }
    const sl = document.getElementById('speedlines');
    if (sl) {
      const o = boosting ? 0.55 : Math.min(0.32, Math.max(0, (spd - 5.5) / 14));
      sl.style.opacity = o.toFixed(3);
    }
    if (this.rig && this.rig.mat && this.rig.mat.sweat) {
      /* kilap keringat rig sudah diatur di playerRig */
    }
  }

  toast(msg, ms = 1200) {
    if (!this.isPrimary) return;
    const el = document.getElementById('gh-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('is-visible'), ms);
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    clearTimeout(this._toastTimer);
  }
}
