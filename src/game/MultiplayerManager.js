/* ============================================================================
   Dengkul Mentok GP — FASE 11 · MultiplayerManager (offline split-screen 2–4)
   - Mengelola slot pemain manusia: P1 keyboard, P2 keyboard panah, P3/P4 gamepad
     atau HP QR. Menambah/menghapus rig & GameController secara dinamis.
   - Gamepad API: deteksi `gamepadconnected`, mapping tombol, getaran ringan
     (vibrationActuator) saat tabrakan/boost/lompat.
   - Remote HP QR: input state & aksi per slot dari QRControllerManager.
   - Optimasi split-screen otomatis via app.applySplitOptimization(count).
   ============================================================================ */
import * as THREE from 'three/webgpu';
import { PlayerAndBikeRig } from '../actors/playerRig.js';
import { GameController } from './GameController.js';
import { CHARACTER_ROSTER, CHARACTER_BY_ID, DEFAULT_CHARACTER_ID, characterName } from '../characters/CharacterRoster.js';

export const SLOT_COLORS = [0xff8a3d, 0x7fe4ff, 0x8ef2a8, 0xffd166];
export const SLOT_LABELS = ['P1', 'P2', 'P3', 'P4'];

function keyboardControls(slot, split) {
  if (slot === 0) {
    return split
      ? { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], boost: ['ShiftLeft'], jump: ['Space'], horn: ['KeyF', 'KeyH', 'KeyB'] }
      : { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], boost: ['ShiftLeft', 'ShiftRight'], jump: ['Space'], horn: ['KeyH', 'KeyB', 'KeyF'] };
  }
  if (slot === 1) {
    return { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], boost: ['Slash', 'Enter'], jump: ['ShiftRight'], horn: ['Period'] };
  }
  if (slot === 2) {
    return { up: ['KeyI'], down: ['KeyK'], left: ['KeyJ'], right: ['KeyL'], boost: ['KeyU'], jump: ['KeyO'], horn: ['KeyY'] };
  }
  return { up: ['Numpad8'], down: ['Numpad5'], left: ['Numpad4'], right: ['Numpad6'], boost: ['NumpadAdd'], jump: ['Numpad0'], horn: ['NumpadDecimal'] };
}

export class MultiplayerManager {
  constructor({ app }) {
    this.app = app;
    this.players = [];
    this.active = false;
    this.orientation = 'vertical';
    this._padSlots = new Map();
    this._padPrev = new Map();
    this._gamepads = new Map();
    this._onConnected = (e) => {
      if (e.gamepad) this._assignPad(e.gamepad.index);
    };
    this._onDisconnected = (e) => {
      if (!e.gamepad) return;
      const slot = this._padSlots.get(e.gamepad.index);
      if (slot !== undefined) {
        const p = this.players[slot];
        if (p) p.game.setExternal({ steer: 0, throttle: 0, brake: 0, boost: 0 });
        this._padSlots.delete(e.gamepad.index);
      }
    };
    window.addEventListener('gamepadconnected', this._onConnected);
    window.addEventListener('gamepaddisconnected', this._onDisconnected);
    this.attachPrimary();
  }

  attachPrimary() {
    const app = this.app;
    if (!app.game || !app.village || !app.village.playerRig) return;
    const settings = app.ui && app.ui.settings ? app.ui.settings : null;
    const charId = (settings && settings.roster && settings.roster[0]) || DEFAULT_CHARACTER_ID;
    const character = CHARACTER_BY_ID[charId] || CHARACTER_BY_ID[DEFAULT_CHARACTER_ID];
    this.players = [{
      slot: 0, game: app.game, rig: app.village.playerRig, camera: app.camera,
      characterId: character.id, character, name: characterName(character, app.ui ? app.ui.lang : 'id'),
      color: SLOT_COLORS[0], controls: keyboardControls(0, false)
    }];
    app.game.setCharacter(character);
    app.game.playerIndex = 0;
    app.game.isPrimary = true;
    app.game.controls = this.players[0].controls;
    this.active = false;
    this.updateRaceHumans();
  }

  /** Siapkan jumlah pemain (menu: 1–4). */
  setup(count = 1, rosterIds = null, orientation = 'vertical') {
    this.orientation = orientation === 'horizontal' ? 'horizontal' : 'vertical';
    const n = Math.max(1, Math.min(4, count | 0 || 1));
    if (rosterIds) this._roster = rosterIds.slice();
    // buang pemain tambahan jika jumlah turun
    while (this.players.length > n) this._removeLast();
    this.ensurePlayers(n);
    // terapkan roster karakter untuk semua slot aktif
    if (this._roster) {
      for (let i = 0; i < this.players.length; i++) {
        const id = this._roster[i];
        if (id && this.players[i].characterId !== id) this.setCharacter(i, id);
      }
    }
    this.applyActiveState();
  }

  ensurePlayers(n) {
    const target = Math.max(1, Math.min(4, n | 0));
    while (this.players.length < target) this._createPlayer(this.players.length);
    this.applyActiveState();
    return this.players.length;
  }

  _createPlayer(slot) {
    const app = this.app;
    const settings = app.ui && app.ui.settings ? app.ui.settings : null;
    let charId = (this._roster && this._roster[slot]) || (settings && settings.roster && settings.roster[slot]) || CHARACTER_ROSTER[slot % CHARACTER_ROSTER.length].id;
    if (!CHARACTER_BY_ID[charId]) charId = CHARACTER_ROSTER[slot % CHARACTER_ROSTER.length].id;
    const character = CHARACTER_BY_ID[charId];
    const rig = new PlayerAndBikeRig({ village: app.village, library: app.library, config: character.cfg, slot });
    rig.build();
    const updater = (dt) => rig.update(dt);
    app.village.updaters.push(updater);
    const camera = new THREE.PerspectiveCamera(62, window.innerWidth / Math.max(1, window.innerHeight), 0.25, 1200);
    const controls = keyboardControls(slot, true);
    const game = new GameController({
      app, village: app.village, rig, physics: app.physics, camera,
      postfx: app.postfx, sky: app.sky, flycam: null,
      controls, character: character.id, playerIndex: slot, isPrimary: false
    });
    game.physics = app.physics;
    game.race = app.race;
    game.camMode = 'chase';
    const t = app.village.startT !== undefined ? app.village.startT : 0.002;
    const lateral = (slot % 2 ? 1 : -1) * (0.45 + slot * 0.25);
    game.placeAt(t, lateral);
    const s = app.village.samples[0];
    const sy = app.village._roadY(t) + 0.02;
    rig.group.position.set(s.x + s.nx * lateral, sy, s.z + s.nz * lateral);
    rig.group.rotation.y = Math.atan2(s.tx, s.tz);
    rig.manual = true; rig.autoPilot = false;
    const p = {
      slot, game, rig, camera, updater,
      characterId: character.id, character, name: characterName(character, app.ui ? app.ui.lang : 'id'),
      color: SLOT_COLORS[slot % SLOT_COLORS.length], controls
    };
    this.players.push(p);
    return p;
  }

  _removeLast() {
    const p = this.players.pop();
    if (!p || p.slot === 0) return;
    try { p.game.dispose(); } catch (e) { /* ignore */ }
    if (p.updater) {
      const i = this.app.village.updaters.indexOf(p.updater);
      if (i >= 0) this.app.village.updaters.splice(i, 1);
    }
    if (p.rig && p.rig.group) {
      p.rig.group.traverse((o) => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
      if (p.rig.group.parent) p.rig.group.parent.remove(p.rig.group);
    }
    const rigs = this.app.village.rigs;
    if (Array.isArray(rigs)) {
      const j = rigs.indexOf(p.rig);
      if (j >= 0) rigs.splice(j, 1);
    }
  }

  applyActiveState() {
    const active = this.players.length > 1;
    this.active = active;
    // kontrol keyboard P1 menyesuaikan mode split
    if (this.players[0]) {
      this.players[0].controls = keyboardControls(0, active);
      this.players[0].game.controls = this.players[0].controls;
    }
    for (let i = 1; i < this.players.length; i++) {
      this.players[i].game.controls = keyboardControls(i, active);
    }
    if (this.app.applySplitOptimization) this.app.applySplitOptimization(this.players.length);
    this.updateRaceHumans();
    if (this.app.ui && this.app.ui.onSplitChanged) this.app.ui.onSplitChanged(this.players);
  }

  updateRaceHumans() {
    if (!this.app.race) return;
    // kirim objek pemain asli agar progres _t/_lap ikut tersimpan untuk HUD split-screen
    if (this.app.race.setHumans) this.app.race.setHumans(this.players);
  }

  getPlayer(slot) { return this.players[slot] || null; }

  setCharacter(slot, charId) {
    if (!CHARACTER_BY_ID[charId]) return;
    this.ensurePlayers(slot + 1);
    const p = this.players[slot];
    if (!p) return;
    const character = CHARACTER_BY_ID[charId];
    p.characterId = charId;
    p.character = character;
    p.name = characterName(character, this.app.ui ? this.app.ui.lang : 'id');
    p.game.setCharacter(character);
    if (p.rig && p.rig.rebuild) p.rig.rebuild(Object.assign({}, character.cfg));
    this.updateRaceHumans();
    if (this.app.ui && this.app.ui.onSplitChanged) this.app.ui.onSplitChanged(this.players);
  }

  setRemoteInput(slot, st) {
    if (slot < 0 || slot > 3) return;
    this.ensurePlayers(slot + 1);
    const p = this.players[slot];
    if (p) p.game.setExternal(st);
  }

  triggerAction(slot, action) {
    if (slot < 0 || slot > 3) return;
    this.ensurePlayers(slot + 1);
    const p = this.players[slot];
    if (!p) return;
    if (action === 'jump') p.game.jump();
    else if (action === 'horn') p.game.ringBell();
    else if (action === 'camera') p.game.cycleCamera();
    else if (action === 'pause' && this.app.ui) this.app.ui.togglePause();
  }

  /* ------------------------------ Gamepad API ------------------------------ */
  _assignPad(index) {
    if (this._padSlots.has(index)) return this._padSlots.get(index);
    // slot 1–3 dulu (P2–P4), lalu slot 0 (P1) bila semua slot lain sudah punya pad
    for (const slot of [1, 2, 3, 0]) {
      let used = false;
      for (const s of this._padSlots.values()) if (s === slot) used = true;
      if (!used) {
        this._padSlots.set(index, slot);
        if (slot > 0) this.ensurePlayers(slot + 1);
        else this.applyActiveState();
        return slot;
      }
    }
    return null;
  }

  pollGamepads() {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    for (const gp of pads) {
      if (!gp || !gp.connected) continue;
      let slot = this._padSlots.get(gp.index);
      if (slot === undefined) slot = this._assignPad(gp.index);
      if (slot === null || slot === undefined) continue;
      const p = this.players[slot];
      if (!p) continue;
      this._gamepads.set(slot, gp);
      const ax = gp.axes && gp.axes.length ? gp.axes[0] : 0;
      const steer = Math.abs(ax) < 0.12 ? 0 : Math.max(-1, Math.min(1, ax));
      const btn = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
      const val = (i) => (gp.buttons[i] ? Math.max(gp.buttons[i].value || 0, gp.buttons[i].pressed ? 1 : 0) : 0);
      p.game.setExternal({
        steer,
        throttle: val(7),
        brake: val(6),
        boost: btn(5) ? 1 : 0
      });
      let prev = this._padPrev.get(slot);
      if (!prev) { prev = {}; this._padPrev.set(slot, prev); }
      const edge = (i, key) => {
        const now = btn(i);
        const hit = now && !prev[key];
        prev[key] = now;
        return hit;
      };
      if (edge(0, 'a')) p.game.jump();
      if (edge(1, 'b')) p.game.ringBell();
      if (edge(3, 'y')) p.game.cycleCamera();
      if (edge(9, 'start') && this.app.ui) this.app.ui.togglePause();
      // tombol jump hold juga untuk wheelie? (tidak wajib)
    }
  }

  haptic(slot, type) {
    const gp = this._gamepads.get(slot);
    if (!gp || !gp.vibrationActuator || !gp.vibrationActuator.playEffect) return;
    const strength = type === 'crash' ? 0.9 : type === 'boost' ? 0.45 : type === 'jump' ? 0.3 : 0.2;
    const dur = type === 'crash' ? 220 : type === 'boost' ? 160 : 80;
    try {
      gp.vibrationActuator.playEffect('dual-rumble', {
        startDelay: 0, duration: dur, weakMagnitude: strength * 0.6, strongMagnitude: strength
      });
    } catch (e) { /* abaikan bila tidak didukung */ }
  }

  /* --------------------------------- UPDATE --------------------------------- */
  updateAll(dt, t) {
    this.pollGamepads();
    for (const p of this.players) {
      p.game.update(dt, t);
    }
  }

  dispose() {
    window.removeEventListener('gamepadconnected', this._onConnected);
    window.removeEventListener('gamepaddisconnected', this._onDisconnected);
    while (this.players.length > 1) this._removeLast();
    this._padSlots.clear(); this._padPrev.clear(); this._gamepads.clear();
  }
}
