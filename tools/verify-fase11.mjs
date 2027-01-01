/* ============================================================================
   Dengkul Mentok GP — VERIFIKASI FASE 11 (EKSPANSI)
   Butuh: dev server http://localhost:8123 + Chrome CDP http://127.0.0.1:9222
   Jalankan: node tools/verify-fase11.mjs   (PNG → .shots/f11-*.png)
   Diuji:
     1. Pemilih 4 arena + preview rute + statistik
     2. Roster 6 karakter + statistik berbeda + preview 3D
     3. Pindah 4 arena (dispose bersih, rekor per arena)
     4. Split-screen 2 & 4 pemain + optimasi otomatis
     5. Gamepad API (mock) + haptic
     6. Multi-HP via QR satu room (BroadcastChannel, 2 tab controller)
   ========================================================================== */
import fs from 'node:fs';

const OUT = process.env.DSHOT || '.shots';
const BASE = process.env.DURL || 'http://localhost:8123/?quality=medium';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function attachPage(target) {
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0; const pending = new Map(); const errors = []; const requests = [];
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url);
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push((m.params.args || []).map((a) => a.value ?? a.description).join(' '));
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => {
    const o = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (o.result?.exceptionDetails) return { error: (o.result.exceptionDetails.exception?.description || o.result.exceptionDetails.text || '').slice(0, 600) };
    return o.result?.result?.value;
  };
  const shot = async (name) => {
    const s = await send('Page.captureScreenshot', { format: 'png' });
    if (s.result?.data) fs.writeFileSync(`${OUT}/${name}.png`, Buffer.from(s.result.data, 'base64'));
    console.log('  shot', name);
  };
  await new Promise((r) => ws.addEventListener('open', r));
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
  return { ws, send, ev, shot, errors, requests };
}
const waitFor = async (ev, expr, ms = 120000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await ev(expr)) return true; await sleep(700); }
  return false;
};
const D = 'window.__DENGKUL__';

/* ------------------------------- HOST PAGE ------------------------------- */
const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
const hostTarget = list.find((t) => t.type === 'page' && !t.url.includes('mode=controller') && !t.url.includes('f11-ctrl')) || list.find((t) => t.type === 'page');
if (!hostTarget) throw new Error('tidak ada tab Chrome di :9222');
const host = await attachPage(hostTarget);
await host.send('Network.setBlockedURLs', { urls: ['*.glb', '*.gltf'] });
await host.send('Network.setCacheDisabled', { cacheDisabled: true });
await host.send('Page.navigate', { url: BASE });
await waitFor(host.ev, `!!window.__DENGKUL__ && !!document.querySelector('[data-scene="village"]')`, 180000);
await host.ev(`document.querySelector('[data-scene="village"]').click(); 'ok'`);
const ready = await waitFor(host.ev, `!!(window.__DENGKUL__.village && window.__DENGKUL__.game && window.__DENGKUL__.ui && window.__DENGKUL__.multiplayer)`, 180000);
console.log('boot siap:', ready, '| host errors:', host.errors.length);
await sleep(1200);
await host.shot('f11-menu-arena');

/* ============================ 1. ARENA UI =============================== */
console.log('\n=== 1. PEMILIH 4 ARENA ===');
console.log('ARENA UI', await host.ev(`(() => { const a = ${D}, ui = a.ui;
  const btns = [...document.querySelectorAll('#f9-arena-seg [data-arena]')].map(b => b.getAttribute('data-arena'));
  const cv = document.getElementById('f9-arena-preview');
  const d = cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data; let painted=0; for (let i=3;i<d.length;i+=4) if (d[i]>0) painted++;
  return JSON.stringify({ tombol: btns, previewPainted: painted, info: document.getElementById('f9-arena-info').innerText.replace(/\\n/g,' | ').slice(0,220) }); })()`));

/* ============================ 2. ROSTER 6 KARAKTER ============================ */
console.log('\n=== 2. ROSTER 6 KARAKTER ===');
console.log('ROSTER', await host.ev(`(() => { const a = ${D}, ui = a.ui;
  ui.openRoster();
  const n = document.querySelectorAll('#roster-list [data-char]').length;
  const modBefore = a.game.mods.speedMult.toFixed(3) + '/' + a.game.mods.accelMult.toFixed(3);
  document.querySelector('[data-char="masojek"]').click();
  const modAfter = a.game.mods.speedMult.toFixed(3) + '/' + a.game.mods.accelMult.toFixed(3);
  const cfg = a.village.playerRig.cfg;
  const modal = document.getElementById('f9-roster').classList.contains('is-visible');
  return JSON.stringify({ kartu: n, modal, modBefore, modAfter, charId: a.game.characterId,
    hat: cfg.hat, sunglasses: cfg.sunglasses, gloves: cfg.gloves, horn: a.game.character.horn,
    stats: a.game.character.stats }); })()`));
await sleep(700);
await host.shot('f11-roster');
await host.ev(`(() => { const ui = ${D}.ui; ui.closeRoster(); document.querySelector('[data-char]'); return true; })()`);
await host.ev(`${D}.ui.settings.roster[0] = 'kangwarung'; ${D}.ui._saveSettings(); 'ok'`);

/* ============================ 3. 4 ARENA + REKOR ============================ */
console.log('\n=== 3. PINDAH 4 ARENA + REKOR PER ARENA ===');
console.log('REKOR AWAL', await host.ev(`(() => { const a = ${D};
  a.game.audio; a.audio.init();
  a.race.rec.bestLap = 12.34; a.race._persist();
  return JSON.stringify({ arenaId: a.arenaId, recGang24: a.race.rec.bestLap, records: Object.keys(a.race.save.records) }); })()`));

async function switchArena(id) {
  return host.ev(`(async () => { const a = ${D};
    const t0 = performance.now();
    await a.switchScene('village', { arena: ${JSON.stringify(id)}, force: true });
    await new Promise(r => setTimeout(r, 450));
    const info = a.rm.renderer.info;
    return JSON.stringify({ arenaId: a.arenaId, villageArena: a.village && a.village.arenaId,
      length: Math.round(a.village.length), records: Object.keys(a.race.save.records),
      recBest: a.race.rec ? a.race.rec.bestLap : null,
      geometries: info && info.memory ? info.memory.geometries : -1,
      textures: info && info.memory ? info.memory.textures : -1,
      ms: Math.round(performance.now() - t0) }); })()`);
}
console.log('SAWAH', await switchArena('sawah'));
await host.shot('f11-arena-sawah');
console.log('PASAR', await switchArena('pasar'));
console.log('BUKIT', await switchArena('bukit'));
console.log('GANJIL 24', await switchArena('gang24'));
console.log('scene children', await host.ev(`JSON.stringify({ children: ${D}.village.group.children.length, colliders: ${D}.village.colliders.length, updaters: ${D}.village.updaters.length })`));

/* ============================ 4. SPLIT-SCREEN 2 & 4 ============================ */
console.log('\n=== 4. SPLIT-SCREEN 2–4 PEMAIN ===');
console.log('START 2P', await host.ev(`(() => { const a = ${D}, ui = a.ui;
  ui.settings.players = 2; ui.settings.split = 'vertical';
  ui.settings.roster = ['kangwarung', 'masojek', 'buibu', 'pakrt'];
  ui.startGame('roam');
  for (let i = 0; i < 140; i++) ui.update(1 / 60);
  const mp = a.multiplayer;
  return JSON.stringify({ players: mp.players.length, active: mp.active,
    names: mp.players.map(p => p.characterId),
    resolutionScale: +a.rm.resolutionScale.toFixed(2), resEnabled: a.rm.dynamicResEnabled,
    lod: a.village.npcManager ? Math.round(a.village.npcManager.lodDist) : null,
    splitPanels: document.querySelectorAll('#f9-split-hud .sp-view').length,
    bodySplit: document.body.classList.contains('split-on'),
    p2cam: !!mp.players[1] && !!mp.players[1].camera }); })()`));
await sleep(1200);
await host.shot('f11-split2');

// P2 menekan panah atas → pemain 2 melaju, pemain 1 tetap diam
console.log('P2 INPUT', await host.ev(`(() => { const a = ${D}, mp = a.multiplayer;
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp', key: 'ArrowUp' }));
  for (let i = 0; i < 90; i++) mp.updateAll(1 / 60, a._elapsed + i / 60);
  const r = { p1Speed: +mp.players[0].game.speed.toFixed(2), p2Speed: +mp.players[1].game.speed.toFixed(2),
    p2Down: mp.players[1].game._isDown('up') };
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp', key: 'ArrowUp' }));
  return JSON.stringify(r); })()`));

console.log('START 4P', await host.ev(`(() => { const a = ${D}, mp = a.multiplayer;
  mp.setup(4, ['pakrt','kangwarung','masojek','buibu'], 'vertical');
  const r = { players: mp.players.length, slots: mp.players.map(p => p.slot),
    resolutionScale: +a.rm.resolutionScale.toFixed(2),
    lod: a.village.npcManager ? Math.round(a.village.npcManager.lodDist) : null,
    splitPanels: document.querySelectorAll('#f9-split-hud .sp-view').length,
    chars: mp.players.map(p => p.characterId) };
  return JSON.stringify(r); })()`));
await sleep(1500);
await host.shot('f11-split4');

/* ============================ 5. GAMEPAD API ============================ */
console.log('\n=== 5. GAMEPAD API (MOCK) ===');
console.log('GAMEPAD', await host.ev(`(() => { const a = ${D}, mp = a.multiplayer;
  mp.setup(2, ['kangwarung','masojek','buibu','pakrt'], 'vertical');
  const fake = { index: 0, connected: true, axes: [0.65, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    vibrationActuator: { playEffect: (type, opts) => { window.__F11_HAPTIC__ = { type, opts }; return Promise.resolve(); } } };
  fake.buttons[7] = { pressed: true, value: 1 };
  fake.buttons[0] = { pressed: true, value: 1 };
  window.__F11_PAD__ = fake;
  navigator.getGamepads = () => [fake];
  const ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: fake });
  window.dispatchEvent(ev);
  mp.pollGamepads();
  const slot = mp._padSlots.get(0);
  const p = slot !== undefined ? mp.players[slot] : null;
  mp.haptic(slot === undefined ? 1 : slot, 'crash');
  const out = { padSlot: slot, throttle: p ? p.game.external.throttle : null,
    steer: p ? p.game.external.steer : null, jumped: p ? !p.game.grounded : null,
    haptic: window.__F11_HAPTIC__ ? window.__F11_HAPTIC__.opts.strongMagnitude : null };
  navigator.getGamepads = () => [];
  const ev2 = new Event('gamepaddisconnected'); Object.defineProperty(ev2, 'gamepad', { value: fake });
  window.dispatchEvent(ev2);
  return JSON.stringify(out); })()`));

/* ============================ 6. MULTI-HP QR ============================ */
console.log('\n=== 6. MULTI-HP VIA QR (SATU ROOM) ===');
await host.ev(`${D}.multiplayer.setup(1, ['pakrt','kangwarung','masojek','buibu'], 'vertical'); ${D}.qr.open(); 'ok'`);
await sleep(600);
const room = await host.ev(`${D}.qr.room`);
console.log('room', room);
const ctUrl = `http://localhost:8123/?mode=controller&room=${room}`;
const targets = [];
for (let k = 0; k < 2; k++) {
  const created = await host.send('Target.createTarget', { url: ctUrl + '&n=' + k });
  targets.push(created.result?.targetId);
}
const ctrls = [];
for (let k = 0; k < 2; k++) {
  let tgt = null;
  for (let i = 0; i < 50 && !tgt; i++) {
    await sleep(400);
    const pages = await (await fetch('http://127.0.0.1:9222/json/list')).json();
    tgt = pages.find((t) => t.type === 'page' && t.url.includes('mode=controller') && t.url.includes('room=' + room) && t.url.includes('&n=' + k));
  }
  if (!tgt) throw new Error('controller tab ' + k + ' tidak muncul');
  const c = await attachPage(tgt);
  await waitFor(c.ev, `!!window.__DMGP_PHONE__`, 120000);
  ctrls.push(c);
}
await waitFor(host.ev, `${D}.qr.clients && ${D}.qr.clients.size >= 2`, 15000);
await waitFor(ctrls[0].ev, `window.__DMGP_PHONE__.slot !== null`, 10000);
await waitFor(ctrls[1].ev, `window.__DMGP_PHONE__.slot !== null`, 10000);
console.log('PAIRING MULTI', await host.ev(`(() => { const a = ${D}, q = a.qr;
  return JSON.stringify({ clients: q.clients.size, slots: [...q.clients.values()].map(c => c.slot),
    players: a.multiplayer.players.length, hudPanels: document.querySelectorAll('#f9-split-hud .sp-view').length,
    status: document.getElementById('qr-status').textContent }); })()`));
console.log('SLOT HP', JSON.stringify({
  p1: await ctrls[0].ev(`JSON.stringify({ slot: window.__DMGP_PHONE__.slot, chip: document.getElementById('pp-slot').textContent, cid: window.__DMGP_PHONE__.clientId })`),
  p2: await ctrls[1].ev(`JSON.stringify({ slot: window.__DMGP_PHONE__.slot, chip: document.getElementById('pp-slot').textContent, cid: window.__DMGP_PHONE__.clientId })`)
}));
const cid0 = await ctrls[0].ev(`window.__DMGP_PHONE__.clientId`);
const slot0 = await host.ev(`(() => { const a = ${D}; const c = a.qr.clients.get(${JSON.stringify(cid0)}); return c ? c.slot : -1; })()`);
console.log('slot HP0', slot0);
await ctrls[0].ev(`(() => { const b = document.querySelector('[data-phone-char="kakek"]'); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return true; })()`);
await sleep(700);
console.log('CHAR DARI HP', await host.ev(`(() => { const a = ${D}; const p = a.multiplayer.players[${slot0}];
  return JSON.stringify({ slot: ${slot0}, characterId: p ? p.characterId : null, greyHair: p ? p.rig.cfg.greyHair : null }); })()`));
await ctrls[0].ev(`(() => { document.getElementById('pp-gas').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return true; })()`);
await sleep(900);
console.log('GAS DARI HP', await host.ev(`(() => { const a = ${D}; const p = a.multiplayer.players[${slot0}];
  return JSON.stringify({ slot: ${slot0}, throttle: p ? +(p.game.external.throttle || 0).toFixed(2) : null }); })()`));
await ctrls[0].ev(`(() => { document.getElementById('pp-gas').dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  document.getElementById('pp-horn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return true; })()`);
await sleep(600);
console.log('HORN DARI HP', await host.ev(`JSON.stringify({ bell: !!${D}.audio._lastEvt.bell })`));
await host.shot('f11-qr-multi');
await ctrls[0].send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
await sleep(400);
await ctrls[0].shot('f11-controller-slot');

for (const c of ctrls) c.ws.close();
for (const id of targets) if (id) await host.send('Target.closeTarget', { targetId: id }).catch(() => {});

console.log('\nERRORS host:', host.errors.length, host.errors.slice(0, 4).join(' | ').slice(0, 500));
for (let i = 0; i < ctrls.length; i++) console.log('ERRORS ctrl' + i + ':', ctrls[i].errors.length, ctrls[i].errors.slice(0, 2).join(' | ').slice(0, 300));
host.ws.close();
console.log('\nSELESAI — periksa .shots/f11-*.png');
