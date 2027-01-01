/* ============================================================================
   Dengkul Mentok GP — VERIFIKASI FASE 10 (FINAL)
   Butuh: dev server http://localhost:8123 + Chrome CDP http://127.0.0.1:9222
   Jalankan:  node tools/verify-fase10.mjs     (PNG → .shots/f10-*.png)

   Diuji:
     1. Modal QR prosedural: room 4-6 karakter, kanvas QR terisi, 2 tab mode
     2. Mode Controller HP (?mode=controller) tanpa membangun scene 3D
     3. Transport BroadcastChannel (fallback WS_RELAY_URL kosong) + status + latensi
     4. Input HP → PC: gas, setir, klakson, kamera, jeda
     5. Tilt toggle & screenshot gamepad HP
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
    if (o.result?.exceptionDetails) return { error: (o.result.exceptionDetails.exception?.description || o.result.exceptionDetails.text || '').slice(0, 500) };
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
  while (Date.now() - t0 < ms) { if (await ev(expr)) return true; await sleep(800); }
  return false;
};

/* ------------------------------- HOST (PC) ------------------------------- */
const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
const hostTarget = list.find((t) => t.type === 'page' && !t.url.includes('mode=controller')) || list.find((t) => t.type === 'page');
if (!hostTarget) throw new Error('tidak ada tab Chrome di :9222');
const host = await attachPage(hostTarget);
await host.send('Network.setBlockedURLs', { urls: ['*.glb', '*.gltf'] });
await host.send('Network.setCacheDisabled', { cacheDisabled: true });
await host.send('Page.navigate', { url: BASE });
await waitFor(host.ev, `!!window.__DENGKUL__ && !!document.querySelector('[data-scene="village"]')`, 180000);
await host.ev(`document.querySelector('[data-scene="village"]').click(); 'ok'`);
const ready = await waitFor(host.ev, `!!(window.__DENGKUL__.village && window.__DENGKUL__.game && window.__DENGKUL__.ui && window.__DENGKUL__.qr)`, 180000);
console.log('boot siap:', ready, '| host errors:', host.errors.length);
const externalAssets = host.requests.filter((u) => /\/assets\//.test(u) || /\.(glb|gltf|ktx2|png|jpe?g|webp|mp3|ogg)(\?|$)/i.test(u));
console.log('EXTERNAL ASSET REQUESTS (USE_R2_ASSETS=false):', externalAssets.length, externalAssets.slice(0, 4).join(' | '));

// masuk free roam (lewati fly-in dengan stepper UI)
await host.ev(`(() => { const a = window.__DENGKUL__; a.ui.startGame('roam');
  for (let i = 0; i < 140; i++) a.ui.update(1 / 60);
  a.audio.init(); return !!a.game; })()`);
await sleep(600);

/* ============================ 1. MODAL QR =============================== */
console.log('\n=== 1. MODAL QR PROSEDURAL ===');
await host.ev(`document.getElementById('f9-hud-qr').click(); 'ok'`);
await waitFor(host.ev, `document.getElementById('f9-qr').classList.contains('is-visible')`, 5000);
await sleep(900);
console.log('QR', await host.ev(`(() => { const a = window.__DENGKUL__, qr = a.qr;
  const cv = document.getElementById('qr-canvas');
  const ctx = cv.getContext('2d');
  const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
  let dark = 0, total = 0;
  for (let i = 0; i < data.length; i += 4) { total++; if (data[i] < 80) dark++; }
  const qrEnc = window.__DMGP_QR__.encode(qr._url());
  return JSON.stringify({
    room: qr.room, roomValid: /^[A-Z0-9]{4,6}$/.test(qr.room),
    visible: document.getElementById('f9-qr').classList.contains('is-visible'),
    canvasPx: cv.width + 'x' + cv.height, darkRatio: +(dark / total).toFixed(3),
    qrVersion: qrEnc.version, qrSize: qrEnc.size,
    url: qr._url(), transport: qr.transport ? qr.transport.kind : null,
    tabs: document.querySelectorAll('#qr-tabs [data-qr-tab]').length
  }); })()`));
await host.shot('f10-qr-controller');

// tab mode "Main Langsung di HP"
console.log('TAB GAME', await host.ev(`(() => { const qr = window.__DENGKUL__.qr;
  document.querySelector('#qr-tabs [data-qr-tab="game"]').click();
  const url = document.getElementById('qr-url').textContent;
  const active = document.querySelector('#qr-tabs [data-qr-tab="game"]').classList.contains('is-active');
  document.querySelector('#qr-tabs [data-qr-tab="controller"]').click();
  return JSON.stringify({ active, url, backToController: window.__DENGKUL__.qr._url() });
})()`));
await sleep(500);
await host.shot('f10-qr-modal');

/* export matriks QR controller untuk uji silang di luar (Python qrcode) */
await host.ev(`(() => { const qr = window.__DENGKUL__.qr;
  const enc = window.__DMGP_QR__.encode(qr._url());
  window.__F10_QR__ = { text: qr._url(), version: enc.version, size: enc.size,
    modules: enc.modules.map((row) => row.map((v) => (v ? 1 : 0))) };
  return true; })()`);
const qrDump = await host.ev(`JSON.stringify(window.__F10_QR__)`);
try { fs.writeFileSync(`${OUT}/f10-qr-matrix.json`, String(qrDump)); } catch (e) { /* ignore */ }
console.log('QR MATRIX', await host.ev(`(() => { const q = window.__F10_QR__;
  return JSON.stringify({ text: q.text, version: q.version, size: q.size,
    dark: q.modules.flat().filter(Boolean).length }); })()`));

/* ============================ 2. CONTROLLER HP =========================== */
console.log('\n=== 2. MODE CONTROLLER HP ===');
const room = await host.ev(`window.__DENGKUL__.qr.room`);
const controllerUrl = `http://localhost:8123/?mode=controller&room=${room}`;
const created = await host.send('Target.createTarget', { url: controllerUrl });
const targetId = created.result?.targetId;
console.log('target', targetId, controllerUrl);

let ctrlTarget = null;
for (let i = 0; i < 40 && !ctrlTarget; i++) {
  await sleep(500);
  const pages = await (await fetch('http://127.0.0.1:9222/json/list')).json();
  ctrlTarget = pages.find((t) => t.type === 'page' && t.url.includes('mode=controller') && t.url.includes(room));
}
if (!ctrlTarget) throw new Error('tab controller tidak muncul');
const ctrl = await attachPage(ctrlTarget);
await ctrl.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
// catatan: jangan reload setelah connect — reload membuat clientId baru & slot lama yatim
const ctrlReady = await waitFor(ctrl.ev, `!!window.__DMGP_PHONE__ && !!document.getElementById('phone-pad')`, 120000);
console.log('phone siap:', ctrlReady, '| errors:', ctrl.errors.length);
console.log('PHONE BOOT', await ctrl.ev(`(() => {
  const p = window.__DMGP_PHONE__;
  return JSON.stringify({
    room: p.room, hasGameCanvas: !!document.getElementById('game-canvas'),
    gameAppLoaded: typeof window.__DENGKUL__ !== 'undefined',
    buttons: document.querySelectorAll('#phone-pad button').length,
    status: document.getElementById('pp-status')?.textContent,
    transport: p.transport ? p.transport.kind : null
  }); })()`));

const connected = await waitFor(host.ev, `window.__DENGKUL__.qr.connected === true`, 15000);
const phoneConnected = await waitFor(ctrl.ev, `window.__DMGP_PHONE__.connected === true`, 15000);
console.log('PAIRING', JSON.stringify({ hostConnected: connected, phoneConnected }));
await sleep(1400);
console.log('STATUS', await host.ev(`(() => { const q = window.__DENGKUL__.qr;
  return JSON.stringify({ status: document.getElementById('qr-status').textContent,
    latency: document.getElementById('qr-latency').textContent,
    transport: document.getElementById('qr-transport').textContent,
    hostLatencyMs: q.latency == null ? null : Math.round(q.latency) }); })()`));
console.log('PHONE STATUS', await ctrl.ev(`(() => { const p = window.__DMGP_PHONE__;
  return JSON.stringify({ status: document.getElementById('pp-status').textContent,
    lat: document.getElementById('pp-lat').textContent,
    latencyMs: p.latency == null ? null : Math.round(p.latency) }); })()`));

/* ============================ 3. INPUT HP → PC =========================== */
console.log('\n=== 3. INPUT HP → PC ===');
const press = async (id) => ctrl.ev(`(() => { const b = document.getElementById(${JSON.stringify(id)});
  b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 })); return true; })()`);
const release = async (id) => ctrl.ev(`(() => { const b = document.getElementById(${JSON.stringify(id)});
  b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 })); return true; })()`);

const cid = await ctrl.ev(`window.__DMGP_PHONE__.clientId`);
const mySlot = await host.ev(`(() => { const a = window.__DENGKUL__; const c = a.qr.clients.get(${JSON.stringify(cid)}); return c ? c.slot : 0; })()`);
console.log('slot HP', mySlot);
await press('pp-gas'); await sleep(900);
await press('pp-left'); await sleep(900);
console.log('GAS+SETIR', await host.ev(`(() => { const a = window.__DENGKUL__;
  const g = a.multiplayer.players[${mySlot}] ? a.multiplayer.players[${mySlot}].game : a.game;
  return JSON.stringify({ slot: ${mySlot},
    throttle: +(g.external.throttle || 0).toFixed(2), steer: +(g.external.steer || 0).toFixed(2) }); })()`));
await release('pp-left'); await sleep(700);
console.log('LEPAS SETIR', await host.ev(`(() => { const a = window.__DENGKUL__;
  const g = a.multiplayer.players[${mySlot}] ? a.multiplayer.players[${mySlot}].game : a.game;
  return JSON.stringify({ steer: +(g.external.steer || 0).toFixed(2), throttle: +(g.external.throttle || 0).toFixed(2) }); })()`));
await release('pp-gas'); await sleep(500);

// aksi: klakson, kamera, jeda
const camBefore = await host.ev(`(() => { const a = window.__DENGKUL__; const g = a.multiplayer.players[${mySlot}] ? a.multiplayer.players[${mySlot}].game : a.game; return g.camMode; })()`);
await press('pp-horn'); await release('pp-horn');
await press('pp-camera'); await release('pp-camera');
await sleep(700);
console.log('HORN+CAM', await host.ev(`(() => { const a = window.__DENGKUL__;
  const g = a.multiplayer.players[${mySlot}] ? a.multiplayer.players[${mySlot}].game : a.game;
  return JSON.stringify({ bell: !!a.audio._lastEvt.bell, hornT: +g.hornT.toFixed(2),
    camBefore: ${JSON.stringify(camBefore)}, camAfter: g.camMode }); })()`));

await press('pp-pause'); await release('pp-pause'); await sleep(600);
console.log('PAUSE', await host.ev(`(() => { const a = window.__DENGKUL__;
  return JSON.stringify({ paused: a.ui.paused, gamePaused: a.game.menuPaused,
    modal: document.getElementById('f9-pause').classList.contains('is-visible') }); })()`));
await host.ev(`window.__DENGKUL__.ui.togglePause(false); 'ok'`);

// tilt toggle
await ctrl.ev(`document.getElementById('pp-tilt').click(); 'ok'`);
await sleep(400);
console.log('TILT', await ctrl.ev(`JSON.stringify({ tilt: window.__DMGP_PHONE__.tilt,
  active: document.getElementById('pp-tilt').classList.contains('is-active') })`));

await sleep(500);
await ctrl.shot('f10-controller');

console.log('\nERRORS host:', host.errors.length, host.errors.slice(0, 3).join(' | ').slice(0, 400));
console.log('ERRORS controller:', ctrl.errors.length, ctrl.errors.slice(0, 3).join(' | ').slice(0, 400));

if (targetId) await host.send('Target.closeTarget', { targetId }).catch(() => {});
host.ws.close(); ctrl.ws.close();
console.log('\nSELESAI — periksa .shots/f10-*.png');
