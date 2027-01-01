/* ============================================================================
   Dengkul Mentok GP — VERIFIKASI FASE 7
   Butuh: dev server http://localhost:8123 + Chrome CDP http://127.0.0.1:9222
   Jalankan:  node tools/verify-fase7.mjs        (hasil PNG → .shots/f7v-*.png)

   Yang diuji:
     • IK kaki→pedal (error cm) & tangan→grip
     • ekspresi wajah (fokus/nyengir/panik) + keringat + kedip
     • variasi NPC (tipe, pose, warna pakaian, LOD)
     • ayam kaget + bulu beterbangan, kucing
     • FPS dengan NPC aktif (LOD on vs LOD off)
     • swap config pakaian/sepeda (batik + sarung + keranjang rotan + topi)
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
  return o.result?.exceptionDetails ? { error: o.result.exceptionDetails.exception?.description || o.result.exceptionDetails.text } : o.result?.result?.value;
};
const shot = async (name) => {
  const s = await send('Page.captureScreenshot', { format: 'png' });
  if (s.result?.data) fs.writeFileSync(`${OUT}/${name}.png`, Buffer.from(s.result.data, 'base64'));
  console.log('  shot', name);
};
const waitFor = async (expr, ms = 150000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await ev(expr)) return true; await sleep(1000); }
  return false;
};
const D = 'window.__DENGKUL__';   // di-interpolasi ke ekspresi halaman

async function boot(cfg) {
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*.glb', '*.gltf'] });
  await send('Page.navigate', { url: URL });
  await waitFor(`!!window.__DENGKUL__ && !!document.querySelector('[data-scene="village"]')`);
  if (cfg) await ev(`window.DMGP_PLAYER_CFG = ${JSON.stringify(cfg)}; 'ok'`);
  await ev(`document.querySelector('[data-scene="village"]').click(); 'ok'`);
  const ok = await waitFor(`!!(window.__DENGKUL__ && window.__DENGKUL__.village && window.__DENGKUL__.village.playerRig && window.__DENGKUL__.village.npcManager)`, 180000);
  if (!ok) throw new Error('scene village tidak siap');
  await sleep(3500);
  return ok;
}

/** letakkan kamera lalu tunggu 2 frame supaya LOD & update sempat jalan */
const look = async (name, cam, tgt, wait = 1200) => {
  await ev(`window.__DENGKUL__.flycam.setView([${cam.map((n) => +n.toFixed(3)).join(',')}], [${tgt.map((n) => +n.toFixed(3)).join(',')}]); 'ok'`);
  await sleep(wait);
  if (name) await shot(name);
};

await new Promise((r) => ws.addEventListener('open', r));

/* ====================================================================== */
/* LANGKAH 1 — konfigurasi default (kaos oblong, celana pendek, helm)      */
/* ====================================================================== */
console.log('\n=== 1. DEFAULT RIG ===');
await boot(null);
console.log('ERRORS saat boot:', errors.length, errors.slice(0, 2).join(' | ').slice(0, 200));

const state = await ev(`(() => { const v = ${D}.village, rig = v.playerRig, npc = v.npcManager;
  return JSON.stringify({
    fps: Math.round(${D}.rm.fps || 0),
    npc: npc.npcs.length, hewan: npc.animals.length,
    ayam: npc.animals.filter(a => a.kind === 'ayam').length,
    kucing: npc.animals.filter(a => a.kind === 'kucing').length,
    lodDist: npc.lodDist,
    cfg: rig.cfg
  }); })()`);
console.log('STATE', state);

/* --- IK kaki→pedal & tangan→grip (1.5 s sampling) --- */
console.log('IK', await ev(`new Promise(res => {
  const v = ${D}.village, rig = v.playerRig, V = rig.group.position.constructor;
  let mxz = 0, my = 0, hxz = 0, n = 0; const t0 = performance.now();
  const tick = () => { rig.group.updateMatrixWorld(true);
    for (const leg of rig.legs) {
      const c = rig.crank[leg.side < 0 ? 0 : 1];
      const p = c.pedal.getWorldPosition(new V()), f = leg.sandal.getWorldPosition(new V());
      mxz = Math.max(mxz, Math.hypot(p.x - f.x, p.z - f.z)); my = Math.max(my, Math.abs(p.y - f.y));
    }
    for (const arm of rig.arms) { const h = arm.hand.getWorldPosition(new V());
      const gx = rig.group.localToWorld(new V(arm.side * 0.195, 0.645, 0.315));
      hxz = Math.max(hxz, Math.hypot(h.x - gx.x, h.z - gx.z)); }
    n++; if (performance.now() - t0 < 1500) requestAnimationFrame(tick);
    else res(JSON.stringify({ sampel: n, kaki_dxz_cm: +(mxz * 100).toFixed(2), kaki_dy_cm: +(my * 100).toFixed(2), tangan_dxz_cm: +(hxz * 100).toFixed(2) })); };
  requestAnimationFrame(tick); })`));

/* --- ekspresi + keringat --- */
console.log('EKSPRESI', await ev(`new Promise(res => {
  const rig = ${D}.village.playerRig, out = [];
  const snap = (tag) => { rig.group.updateMatrixWorld(true);
    const sw = rig.sweats.filter(s => s.visible).length;
    out.push({ tag, expr: rig.expression, mulut: Object.keys(rig.mouths).filter(k => rig.mouths[k].visible),
      keringat: sw, rough: +rig.mat.skin.roughness.toFixed(2), boost: +rig.boost.toFixed(2), panic: +rig.panic.toFixed(2) }); };
  rig.autoPilot = false; rig.boost = 0; rig.panic = 0; rig.speed = 5; rig.targetSpeed = 5;
  setTimeout(() => { snap('normal'); rig.boost = 1; rig.speed = 7.5; rig.targetSpeed = 7.5;
    setTimeout(() => { snap('boost'); rig.panic = 1; rig.boost = 0;
      setTimeout(() => { snap('panik'); rig.autoPilot = true; res(JSON.stringify(out)); }, 500); }, 900); }, 700);
})`));

/* --- variasi NPC --- */
console.log('VARIASI', await ev(`(() => { const n = ${D}.village.npcManager.npcs;
  const tipe = {}, pose = {}, warna = new Set(), kulit = new Set(), bottoms = new Set();
  for (const x of n) { tipe[x.type] = (tipe[x.type] || 0) + 1; pose[x.pose] = (pose[x.pose] || 0) + 1; }
  const bodyMats = new Set();
  for (const x of n) x.group.traverse(o => { if (o.isMesh && o.material && o.material.color) bodyMats.add(o.material.color.getHexString()); });
  return JSON.stringify({ jumlah: n.length, tipe, pose, warnaUnik: bodyMats.size,
    prop: [...new Set(n.map(x => x.prop && x.prop.userData.hold).filter(Boolean))] }); })()`));

console.log('LOD', await ev(`(() => { const npc = ${D}.village.npcManager, cam = ${D}.village.camera;
  const before = { on: npc.npcs.filter(n => n.group.visible).length, detail: npc.npcs.filter(n => n.detail.visible).length };
  npc.lodDist = 9999;
  return JSON.stringify({ lodDist: npc.lodDist, terlihat: before.on, wajahDetail: before.detail,
    kaki: new Set(npc.npcs.map(n => n.legs.length)).size }); })()`));

/* --- kamera atomik: dihitung di dalam halaman supaya objek tidak bergeser ---
     target = posisi kepala (kalau ada), kamera = target + (fwd,right) dan tinggi h di atas kepala,
     titik pandang diturunkan sebesar drop --- */
await ev(`window.__f7cam = function (getter, fwd, right, h, drop) {
  const o = eval(getter); const V = o.group.position.constructor;
  const base = o.group.getWorldPosition(new V());
  const hd = o.head && o.head.getWorldPosition ? o.head.getWorldPosition(new V()) : null;
  const tx = hd ? hd.x : base.x, ty = hd ? hd.y : base.y + 1.0, tz = hd ? hd.z : base.z;
  const ry = o.group.rotation.y; const f = [Math.sin(ry), Math.cos(ry)], r = [Math.cos(ry), -Math.sin(ry)];
  window.__DENGKUL__.flycam.setView([tx + f[0] * fwd + r[0] * right, ty + h, tz + f[1] * fwd + r[1] * right], [tx, ty - drop, tz]);
  return 'ok'; }; 'ok'`);
const objShot = async (name, getter, { fwd = 0, right = 0, h = 0.2, drop = 0.05 } = {}) => {
  await ev(`window.__f7cam(${JSON.stringify(getter)}, ${fwd}, ${right}, ${h}, ${drop})`);
  await sleep(1000); await shot(name);
};
const RIG = `${D}.village.playerRig`;

// beku-kan rig supaya framing potret tidak meleset
await ev(`(() => { const rig = ${RIG}; rig.autoPilot = false; rig.speed = 0; rig.targetSpeed = 0; rig.boost = 0; rig.panic = 0; return 'ok'; })()`);
await sleep(600);
await objShot('f7v-wajah', RIG, { fwd: 0.82, right: 0.3, h: 0.16, drop: 0.04 });
await objShot('f7v-samping', RIG, { fwd: 0.05, right: 2.2, h: -0.34, drop: 0.42 });
await objShot('f7v-belakang', RIG, { fwd: -1.6, right: 0.5, h: -0.15, drop: 0.35 });

// boost → nyengir + keringat ; panik → melotot
await ev(`(() => { const rig = ${RIG}; rig.boost = 1; rig.speed = 0; rig.targetSpeed = 0; return 'ok'; })()`);
await objShot('f7v-boost', RIG, { fwd: 0.82, right: 0.3, h: 0.16, drop: 0.04 });
await ev(`(() => { const rig = ${RIG}; rig.boost = 0; rig.speed = 0; rig.panic = 1; return 'ok'; })()`);
await sleep(350);
await ev(`window.__f7cam(${JSON.stringify(RIG)}, 0.82, 0.3, 0.16, 0.04)`);
await sleep(350); await shot('f7v-panik');
await ev(`(() => { const rig = ${RIG}; rig.autoPilot = true; rig.panic = 0; return 'ok'; })()`);

/* --- NPC dari depan (cahaya siang supaya wajah terbaca) --- */
await ev(`${D}.setSkyHour(10.6, true); 'ok'`);
await sleep(800);
const NPC = (i) => `${D}.village.npcManager.npcs[${i}]`;
const npcInfo = async (i) => await ev(`(() => { const n = ${NPC(i)}; return JSON.stringify({ tipe: n.type, pose: n.pose }); })()`);
for (const i of [0, 3, 8, 10, 14]) {
  console.log('NPC', i, await npcInfo(i));
  await objShot(`f7v-npc-${i}`, NPC(i), { fwd: 1.15, right: 0.12, h: 0.08, drop: 0.1 });
}

/* --- ayam & kucing --- */
const ANI = (k) => `${D}.village.npcManager.animals.filter(x => x.kind === '${k}')[0]`;
await objShot('f7v-ayam', ANI('ayam'), { fwd: 1.0, right: 0.45, h: 0.18, drop: 0.16 });
// picu kaget: bulu terbang + kepak sayap
await ev(`(() => { const m = ${D}.village.npcManager; const a = ${ANI('ayam')};
  m._spawnFeathers(a.x, a.y, a.z, 3); a.flee = 1.4; a.wings[0].rotation.z = 0.7; a.wings[1].rotation.z = -0.7;
  window.__f7cam(${JSON.stringify(ANI('ayam'))}, 0.5, 0.85, 0.2, 0.14); return 'ok'; })()`);
await sleep(500); await shot('f7v-ayam-kaget');
console.log('BULU', await ev(`(() => { const m = ${D}.village.npcManager;
  return JSON.stringify({ aktif: m.feathers.filter(f => f.life > 0).length, total: m.feathers.length }); })()`));
// kucing: kamera dari sisi jalan (bebas penghalang) mengarah ke kepala kucing
await ev(`(() => { const o = ${ANI('kucing')}; const V = o.group.position.constructor;
  const hp = o.head.getWorldPosition(new V()); const s = o.sample;
  window.__DENGKUL__.flycam.setView([hp.x - s.nx * 0.85, hp.y + 0.22, hp.z - s.nz * 0.85], [hp.x, hp.y - 0.03, hp.z]);
  return 'ok'; })()`);
await sleep(1000); await shot('f7v-kucing');
await ev(`${D}.setSkyHour(17.25, true); 'ok'`);

/* --- FPS dengan NPC aktif --- */
const fps = async (tag, ms = 3000) => console.log('FPS', tag, await ev(`new Promise(res => { let f = 0; const t0 = performance.now();
  const tick = () => { f++; if (performance.now() - t0 < ${ms}) requestAnimationFrame(tick); else res((f / ((performance.now() - t0) / 1000)).toFixed(1) + ' rAF/s | hud ' + Math.round(${D}.rm.fps || 0) + ' | draw ' + ((${D}.rm.info && ${D}.rm.info.calls) || 0)); };
  requestAnimationFrame(tick); })`));
await fps('LOD 9999 (semua terlihat)');
await ev(`(() => { const nap = ${D}.village.npcManager; nap.lodDist = 45; return 'ok'; })()`);
await sleep(500);
await fps('LOD normal 45 m');

console.log('ERRORS akhir langkah 1:', errors.length, errors.slice(0, 3).join(' | ').slice(0, 300));

/* ====================================================================== */
/* LANGKAH 2 — swap config (batik + sarung + keranjang rotan + topi)       */
/* ====================================================================== */
console.log('\n=== 2. VARIAN CONFIG (batik / sarung / topi / rotan) ===');
const errBefore = errors.length;
await boot({ skin: 'skin_langsat', shirt: 'batik', bottom: 'sarung', hat: 'topi', hatColor: 0x2f8a5a, frameColor: 0x2fa85a, basket: true, basketType: 'rotan', tassels: true, trainingWheels: false, sticker: true, sandal: 0x3f6f9f });
console.log('CFG AKTIF', await ev(`JSON.stringify(${D}.village.playerRig.cfg)`));
await ev(`window.__f7cam = function (getter, fwd, right, h, drop) {
  const o = eval(getter); const V = o.group.position.constructor;
  const base = o.group.getWorldPosition(new V());
  const hd = o.head && o.head.getWorldPosition ? o.head.getWorldPosition(new V()) : null;
  const tx = hd ? hd.x : base.x, ty = hd ? hd.y : base.y + 1.0, tz = hd ? hd.z : base.z;
  const ry = o.group.rotation.y; const f = [Math.sin(ry), Math.cos(ry)], r = [Math.cos(ry), -Math.sin(ry)];
  window.__DENGKUL__.flycam.setView([tx + f[0] * fwd + r[0] * right, ty + h, tz + f[1] * fwd + r[1] * right], [tx, ty - drop, tz]);
  return 'ok'; }; 'ok'`);
await ev(`(() => { const rig = ${D}.village.playerRig; rig.autoPilot = false; rig.speed = 0; rig.targetSpeed = 0; return 'ok'; })()`);
await sleep(600);
await objShot('f7v-varian', `${D}.village.playerRig`, { fwd: 0.05, right: 2.2, h: -0.34, drop: 0.42 });
await objShot('f7v-varian-wajah', `${D}.village.playerRig`, { fwd: 0.85, right: 0.3, h: 0.16, drop: 0.04 });
console.log('ERRORS langkah 2:', errors.length - errBefore);

ws.close();
console.log('\nSELESAI. Periksa .shots/f7v-*.png');
