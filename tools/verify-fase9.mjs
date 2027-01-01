/* ============================================================================
   Dengkul Mentok GP — VERIFIKASI FASE 9
   Butuh: dev server http://localhost:8123 + Chrome CDP http://127.0.0.1:9222
   Jalankan:  node tools/verify-fase9.mjs      (PNG → .shots/f9-*.png)

   Diuji:
     1. Audio 3D: inisialisasi, event (bel/ciprat/kokok), akustik gang vs sawah
     2. Bahasa ID ↔ EN (HUD + menu)
     3. Fly-in kamera dari menu diorama ke belakang sepeda
     4. Kontrol sentuh mobile + mode kidal
     5. Panel debug / benchmark F3
     6. Screenshot menu, HUD, settings, touch, F3, hasil balapan
   ============================================================================ */
import fs from 'node:fs';

const OUT = process.env.DSHOT || '.shots';
const URL = process.env.DURL || 'http://localhost:8123/?quality=medium';
fs.mkdirSync(OUT, { recursive: true });

const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
const target = list.find((t) => t.type === 'page');
if (!target) throw new Error('tidak ada tab Chrome di :9222');
const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0; const pending = new Map(); const errors = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push((m.params.args || []).map((a) => a.value ?? a.description).join(' '));
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (expr) => {
  const o = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (o.result?.exceptionDetails) return { error: (o.result.exceptionDetails.exception?.description || o.result.exceptionDetails.text || '').slice(0, 400) };
  return o.result?.result?.value;
};
const shot = async (name) => {
  const s = await send('Page.captureScreenshot', { format: 'png' });
  if (s.result?.data) fs.writeFileSync(`${OUT}/${name}.png`, Buffer.from(s.result.data, 'base64'));
  console.log('  shot', name);
};
const waitFor = async (expr, ms = 180000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await ev(expr)) return true; await sleep(1000); }
  return false;
};
const D = 'window.__DENGKUL__';

await new Promise((r) => ws.addEventListener('open', r));
await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
await send('Network.setBlockedURLs', { urls: ['*.glb', '*.gltf'] });
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Page.navigate', { url: URL });
await waitFor(`!!window.__DENGKUL__ && !!document.querySelector('[data-scene="village"]')`);
await ev(`document.querySelector('[data-scene="village"]').click(); 'ok'`);
const ok = await waitFor(`!!(window.__DENGKUL__.village && window.__DENGKUL__.game && window.__DENGKUL__.ui && window.__DENGKUL__.audio)`, 180000);
console.log('boot siap:', ok);
await sleep(2500);

/* stepper: dunia + UI + audio tanpa render */
await ev(`
  window.__step9 = function (n, dt = 1 / 60) {
    const a = window.__DENGKUL__;
    for (let i = 0; i < n; i++) {
      a._elapsed += dt;
      if (a.game.menuPaused) a.village.update(dt, a.camera);
      else {
        a.race.tick(dt);
        a.game.update(dt, a._elapsed);
        a.village.update(dt, a.camera);
        a.race.update(dt, a._elapsed);
      }
      if (a.ui) a.ui.update(dt);
      if (a.audio) {
        const near = a.village._nearest(a.game.pos.x, a.game.pos.z, 12);
        a.audio.update(dt, { speed: a.game.speed, boosting: a.game.boostT > 0, zone: near && near.sample ? near.sample.zone : 'aspal' });
      }
    }
    return true;
  };
  'ok'`);

console.log('ERRORS boot:', errors.length, errors.slice(0, 2).join(' | ').slice(0, 300));
console.log('STATE', await ev(`(() => { const a = ${D};
  return JSON.stringify({
    menuOpen: a.ui.menuOpen, lang: a.ui.lang, audioReady: a.audio.ready,
    ctxState: a.audio.ctx ? a.audio.ctx.state : null,
    hudVisible: document.getElementById('f9-hud').classList.contains('is-visible'),
    menuVisible: !document.getElementById('f9-menu').classList.contains('is-hidden'),
    settings: a.ui.settings
  }); })()`));
await sleep(1200); await shot('f9-menu');

/* ====================================================================== */
/* 1. AUDIO 3D + AKUSTIK GANG vs SAWAH                                     */
/* ====================================================================== */
console.log('\n=== 1. AUDIO 3D & AKUSTIK ===');
console.log('AUDIO', await ev(`(() => { const a = ${D}; a.audio.init();
  return JSON.stringify({ ready: a.audio.ready, ctx: a.audio.ctx ? a.audio.ctx.state : null,
    nodes: !!a.audio.convolver, panners: a.audio._pool.length,
    musicVol: a.audio.musicVol, sfxVol: a.audio.sfxVol }); })()`));
console.log('EVENT', await ev(`(() => { const a = ${D};
  a.audio.play('bell', { x: 0, y: 1, z: 0, double: true });
  a.audio.play('cluck', { x: 2, y: 1, z: 2 });
  a.audio.play('splash', { x: 1, y: 0.4, z: 1 });
  a.audio.play('cheer', { x: 3, y: 1, z: 3 });
  a.audio.play('horn', { x: 4, y: 1, z: 4 });
  a.audio.play('jump', { x: 0, y: 1, z: 0 });
  a.audio.play('bump', { x: 0, y: 1, z: 0 });
  a.audio.play('crash', { x: 0, y: 1, z: 0 });
  return JSON.stringify({ bell: !!a.audio._lastEvt.bell, cluck: !!a.audio._lastEvt.cluck,
    splash: !!a.audio._lastEvt.splash, cheer: !!a.audio._lastEvt.cheer,
    horn: !!a.audio._lastEvt.horn, jump: !!a.audio._lastEvt.jump, bump: !!a.audio._lastEvt.bump, crash: !!a.audio._lastEvt.crash }); })()`));
console.log('CHAIN', await ev(`(() => { const a = ${D};
  for (let i = 0; i < 70; i++) a.audio.update(1 / 60, { speed: 0, zone: 'aspal' });
  const g0 = +a.audio.chainGain.gain.value.toFixed(4), f0 = Math.round(a.audio.chainBP.frequency.value);
  for (let i = 0; i < 70; i++) a.audio.update(1 / 60, { speed: 8, zone: 'aspal' });
  const g1 = +a.audio.chainGain.gain.value.toFixed(4), f1 = Math.round(a.audio.chainBP.frequency.value);
  return JSON.stringify({ speed0: { gain: g0, freq: f0 }, speed8: { gain: g1, freq: f1 } }); })()`));
console.log('AMBIENCE 3D', await ev(`(() => { const a = ${D}, v = a.village;
  const out = {};
  const step = () => { a.audio.update(1 / 60, { speed: 0, zone: 'aspal' }); a.audio.update(1 / 60, { speed: 0, zone: 'aspal' }); };
  if (v.posRonda) { a.camera.position.set(v.posRonda.x + 3, 2, v.posRonda.z + 3); a.audio._rondaT = 0; }
  step(); out.radio = !!a.audio._lastEvt.radio;
  if (v.warung) { a.camera.position.set(v.warung.position.x + 5, 2, v.warung.position.z + 5); a.audio._chatterT = 0; a.audio._sizzleT = 0; }
  step(); out.chatter = !!a.audio._lastEvt.chatter; out.sizzle = !!a.audio._lastEvt.sizzle;
  out.warung = !!v.warung; out.ronda = !!v.posRonda;
  return JSON.stringify(out); })()`));
// pindahkan pemain ke zona gang lalu ke sawah, ukur target akustik
console.log('AKUSTIK', await ev(`(() => { const a = ${D}, g = a.game, v = a.village;
  a.ui.hideMenu(); a.game.menuPaused = false;
  const findZone = (zone) => v.samples.find((s) => s.zone === zone);
  const out = {};
  const put = (zone) => { const s = findZone(zone); g.pos.x = s.x; g.pos.z = s.z; g.yaw = Math.atan2(s.tx, s.tz); g.speed = 0; };
  put('gang'); window.__step9(150, 1 / 60);
  out.gang = { wet: +a.audio._envNow.wet.toFixed(2), cutoff: Math.round(a.audio._envNow.cutoff), wind: +a.audio._envNow.wind.toFixed(2) };
  put('sawah'); window.__step9(180, 1 / 60);
  out.sawah = { wet: +a.audio._envNow.wet.toFixed(2), cutoff: Math.round(a.audio._envNow.cutoff), wind: +a.audio._envNow.wind.toFixed(2) };
  return JSON.stringify(out); })()`));
console.log('SUASANA', await ev(`(() => { const a = ${D};
  a.audio.setNight(1); a.audio.setWeather('gerimis'); window.__step9(30, 1 / 60);
  const nightState = { night: a.audio.night, weather: a.audio.weather, rainGain: +a.audio.rainGain.gain.value.toFixed(2), cricketGain: +a.audio.cricketGain.gain.value.toFixed(3), frogGain: +a.audio.frogGain.gain.value.toFixed(3) };
  a.audio.setNight(0); a.audio.setWeather('cerah'); window.__step9(60, 1 / 60);
  return JSON.stringify({ malamGerimis: nightState,
    siangCerah: { rainGain: +a.audio.rainGain.gain.value.toFixed(3), windGain: +a.audio.windGain.gain.value.toFixed(2), birdGain: +a.audio.birdGain.gain.value.toFixed(2) } }); })()`));

/* ====================================================================== */
/* 2. BAHASA ID ↔ EN                                                       */
/* ====================================================================== */
console.log('\n=== 2. BAHASA ===');
console.log('LANG', await ev(`(() => { const a = ${D}, ui = a.ui;
  const read = () => ({
    menu: document.getElementById('f9-start-roam').textContent,
    race: document.getElementById('f9-start-race').textContent,
    settings: document.getElementById('f9-menu-settings').textContent,
    comment: (() => { ui.comment('boost'); return document.getElementById('f9-comment').textContent; })(),
    posLabel: document.querySelector('#game-hud [data-i18n="hud.pos"]').textContent,
    gasLabel: document.querySelector('.t-gas').textContent,
    surface: ui.tSurface('tanah'),
    htmlLang: document.documentElement.lang
  });
  ui.applyLang('en'); const en = read();
  ui.applyLang('id'); const id = read();
  return JSON.stringify({ en, id }); })()`));

/* ====================================================================== */
/* 3. FLY-IN KAMERA                                                        */
/* ====================================================================== */
console.log('\n=== 3. FLY-IN KAMERA ===');
await ev(`${D}.ui.showMenu(); window.__step9(60, 1/60); 'ok'`);
console.log('DIORAMA', await ev(`(() => { const a = ${D};
  const p0 = a.camera.position.clone(); window.__step9(90, 1/60);
  const p1 = a.camera.position.clone();
  return JSON.stringify({ menuOpen: a.ui.menuOpen, gerakKamera_m: +p0.distanceTo(p1).toFixed(2), fov: +a.camera.fov.toFixed(1) }); })()`));
console.log('CUSTOM', await ev(`(() => { const a = ${D}, ui = a.ui;
  ui.openCustom(true);
  const modalVisible = document.getElementById('f9-custom').classList.contains('is-visible');
  const before = a.village.playerRig.mat.frame.color.getHex();
  document.querySelector('[data-cust-key="frameColor"][data-cust-val="#d93a2a"]').click();
  const after = a.village.playerRig.mat.frame.color.getHex();
  return JSON.stringify({ modalVisible, before: before.toString(16), after: after.toString(16),
    startTxt: document.getElementById('f9-custom-start').textContent,
    rigUtuh: a.village.playerRig.group.children.length }); })()`));
await sleep(700); await shot('f9-custom');
console.log('CUSTOM RESET', await ev(`(() => { const a = ${D}, ui = a.ui;
  document.querySelector('[data-cust-key="frameColor"][data-cust-val="#1f6fd0"]').click();
  ui.closeCustom();
  return JSON.stringify({ closed: !document.getElementById('f9-custom').classList.contains('is-visible'),
    frame: a.village.playerRig.mat.frame.color.getHex().toString(16) }); })()`));
console.log('FLYIN', await ev(`(() => { const a = ${D};
  const before = a.camera.position.clone();
  a.ui.startGame('roam');
  const flyStart = a.ui.flyT;
  // ukur jarak kamera ke sepeda sebelum & sesudah transisi
  const g0 = a.village.playerRig.group.position;
  const d0 = before.distanceTo(g0);
  window.__step9(130, 1/60);
  const g = a.village.playerRig.group.position;
  const d1 = a.camera.position.distanceTo(g);
  return JSON.stringify({ flyStart, flyEnd: a.ui.flyT, menuOpen: a.ui.menuOpen,
    hudu: document.getElementById('f9-hud').classList.contains('is-visible'),
    jarak_awal_m: +d0.toFixed(1), jarak_akhir_m: +d1.toFixed(2),
    kameraDiBelakang: +( -((a.camera.position.x - g.x) * Math.sin(a.game.yaw) + (a.camera.position.z - g.z) * Math.cos(a.game.yaw)) ).toFixed(2) }); })()`));
await sleep(1200); await shot('f9-hud');
await sleep(1200); await shot('f9-hud2');

/* quick controls HUD */
console.log('HUD QUICK', await ev(`(() => { const a = ${D}, ui = a.ui;
  const q = document.getElementById('f9-quick');
  const btns = q ? q.querySelectorAll('button').length : 0;
  document.querySelector('[data-hud-wx="gerimis"]').click();
  const wx = a.sky.weatherName;
  document.querySelector('[data-hud-wx="cerah"]').click();
  document.querySelector('[data-hud-time="malam"]').click();
  const tod = a.timeOfDay;
  document.querySelector('[data-hud-time="sore"]').click();
  return JSON.stringify({ visible: !!(q && q.offsetParent), tombol: btns, cuaca: wx, waktu: tod,
    presetAktif: (document.querySelector('[data-hud-preset].is-active') || {}).textContent }); })()`));

/* ====================================================================== */
/* 4. KONTROL SENTUH MOBILE + KIDAL                                        */
/* ====================================================================== */
console.log('\n=== 4. KONTROL SENTUH ===');
console.log('TOUCH', await ev(`(() => { const a = ${D}, ui = a.ui;
  ui.settings.touch = true; ui.settings.lefty = false; ui.applySettings(); ui.updateTouchVisibility();
  const t = document.getElementById('f9-touch');
  const r = (sel) => t.querySelector(sel).getBoundingClientRect();
  const L = r('.t-left'), R = r('.t-right'), G = r('.t-gas');
  const normal = { terlihat: t.classList.contains('is-visible'), kiriX: Math.round(L.x), kananX: Math.round(R.x), gasX: Math.round(G.x) };
  ui.settings.lefty = true; ui.applySettings(); ui.updateTouchVisibility();
  const L2 = r('.t-left'), R2 = r('.t-right'), G2 = r('.t-gas');
  const kidal = { leftyClass: t.classList.contains('is-lefty'), kiriX: Math.round(L2.x), kananX: Math.round(R2.x), gasX: Math.round(G2.x) };
  // kidal = cluster setir pindah ke kanan & gas pindah ke kiri (urutan ◀ ▶ tetap natural)
  const swapped = normal.kiriX < normal.gasX && kidal.kiriX > kidal.gasX && kidal.kananX > kidal.kiriX;
  return JSON.stringify({ normal, kidal, swapCluster: swapped }); })()`));
// uji tombol sentuh benar-benar menggerakkan pemain
console.log('TOUCH INPUT', await ev(`(() => { const a = ${D}, ui = a.ui;
  ui.settings.lefty = false; ui.settings.touch = true; ui.applySettings(); ui.updateTouchVisibility();
  const t = document.getElementById('f9-touch');
  const gas = t.querySelector('.t-gas');
  gas.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  const y0 = a.game.pos.z, x0 = a.game.pos.x;
  window.__step9(40, 1/60);
  const moved = Math.hypot(a.game.pos.x - x0, a.game.pos.z - y0);
  const speed = +a.game.speed.toFixed(2);
  const held = a.game.keys.has('KeyW');
  gas.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  return JSON.stringify({ keyWDitahan: held, jarak_m: +moved.toFixed(2), kecepatan: speed }); })()`));
await sleep(1000); await shot('f9-touch');

/* ====================================================================== */
/* 5. PANEL DEBUG F3                                                       */
/* ====================================================================== */
console.log('\n=== 5. PANEL F3 ===');
console.log('F3', await ev(`(() => { const a = ${D}, ui = a.ui;
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F3', key: 'F3', bubbles: true }));
  for (let i = 0; i < 20; i++) ui.update(0.05);
  const el = document.getElementById('f9-debug');
  const txt = el.innerText.replace(/\\n/g, ' | ');
  return JSON.stringify({ open: ui.debugOpen, visible: el.classList.contains('is-visible'),
    drawCalls: Number((txt.match(/Draw calls(\\d+)/) || [])[1]),
    triangles: Number((txt.match(/Triangles(\\d+)/) || [])[1]),
    teks: txt.slice(0, 420) }); })()`));
await sleep(900); await shot('f9-debug');

/* ====================================================================== */
/* 6. SETTINGS + PAUSE + HASIL                                             */
/* ====================================================================== */
console.log('\n=== 6. SETTINGS / PAUSE / HASIL ===');
await ev(`${D}.ui.toggleSettings(true); 'ok'`);
await sleep(900); await shot('f9-settings');
console.log('SETTINGS APPLY', await ev(`(() => { const a = ${D}, ui = a.ui;
  ui.settings.sens = 1.4; ui.settings.invert = true; ui.settings.reduceShake = true;
  ui.settings.motionBlur = false; ui.settings.dynRes = false;
  ui.settings.shadows = false;
  ui.applySettings();
  const r = { sens: a.game.steerSens, invert: a.game.invertSteer, shake: a.game.reduceShake,
    mblur: a.game.motionBlur, dynRes: a.rm.dynamicResEnabled, shadows: a.rm.renderer.shadowMap.enabled,
    lang: ui.lang };
  ui.settings.shadows = true;
  ui.settings.sens = 1; ui.settings.invert = false; ui.settings.reduceShake = false;
  ui.settings.motionBlur = true; ui.settings.dynRes = true; ui.applySettings();
  ui.toggleSettings(false);
  return JSON.stringify(r); })()`));
console.log('AUDIO VOLUME', await ev(`(() => { const a = ${D}, ui = a.ui;
  ui.settings.music = 0.2; ui.settings.sfx = 0.6; ui.settings.muted = false; ui.applySettings();
  const sep = { music: +a.audio.musicBus.gain.value.toFixed(2), sfx: +a.audio.sfxBus.gain.value.toFixed(2), master: +a.audio.master.gain.value.toFixed(2) };
  ui.settings.muted = true; ui.applySettings();
  const muted = { muted: a.audio.muted, master: +a.audio.master.gain.value.toFixed(2) };
  ui.settings.music = 0.35; ui.settings.sfx = 0.75; ui.settings.muted = false; ui.applySettings();
  return JSON.stringify({ sep, muted }); })()`));
await ev(`${D}.race.startRace(3); ${D}.ui.showResults(${D}.race); 'ok'`);
await sleep(900); await shot('f9-result');
await ev(`${D}.ui.el.result.classList.remove('is-visible'); ${D}.ui.togglePause(true); 'ok'`);
await sleep(700); await shot('f9-pause');
await ev(`${D}.ui.togglePause(false); 'ok'`);

console.log('\nERRORS akhir:', errors.length, errors.slice(0, 4).join(' | ').slice(0, 600));
ws.close();
console.log('\nSELESAI — periksa .shots/f9-*.png');
