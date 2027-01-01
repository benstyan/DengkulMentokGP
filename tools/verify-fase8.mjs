/* ============================================================================
   Dengkul Mentok GP — VERIFIKASI FASE 8
   Butuh: dev server http://localhost:8123 + Chrome CDP http://127.0.0.1:9222
   Jalankan:  node tools/verify-fase8.mjs      (PNG → .shots/f8-*.png)

   Diuji:
     1. PhysicsEngine spatial grid + sliding wall (tidak nyangkut)
     2. IK kaki→pedal saat boost, lompat, wheelie
     3. Bel/klakson → cincin 3D, AI kaget, NPC menoleh, ayam kabur
     4. Balap 3 putaran vs 3–5 AI (autopilot) → podium, konfeti, kembang api
     5. Ghost rider + localStorage (best lap / total / top speed / statistik)
     6. Kamera: third-person, POV, cinematic
     7. Photo Mode: FOV, DOF, PNG resolusi tinggi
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
await send('Page.navigate', { url: URL });
await waitFor(`!!window.__DENGKUL__ && !!document.querySelector('[data-scene="village"]')`);
await ev(`document.querySelector('[data-scene="village"]').click(); 'ok'`);
await waitFor(`!!(window.__DENGKUL__.village && window.__DENGKUL__.game && window.__DENGKUL__.race && window.__DENGKUL__.physics)`, 180000);
await sleep(2500);

/* ---- helper di halaman: stepper simulasi tanpa render (cepuuut) ---- */
await ev(`
  window.__step = function (n, dt = 1 / 60) {
    const a = window.__DENGKUL__;
    for (let i = 0; i < n; i++) {
      a._elapsed += dt;
      if (a.game.frozen) continue;
      a.race.tick(dt);
      a.game.update(dt, a._elapsed);
      a.village.update(dt, a.camera);
      a.race.update(dt, a._elapsed);
    }
    return true;
  };
  window.__ikErr = function () {
    const a = window.__DENGKUL__, rig = a.village.playerRig, V = rig.group.position.constructor;
    rig.group.updateMatrixWorld(true);
    let mxz = 0, my = 0;
    for (const leg of rig.legs) {
      const c = rig.crank[leg.side < 0 ? 0 : 1];
      const p = c.pedal.getWorldPosition(new V()), f = leg.sandal.getWorldPosition(new V());
      mxz = Math.max(mxz, Math.hypot(p.x - f.x, p.z - f.z));
      my = Math.max(my, Math.abs(p.y - f.y));
    }
    return { dxz: +(mxz * 100).toFixed(2), dy: +(my * 100).toFixed(2) };
  };
  window.__autopilot = function (frames, dt = 0.05, boost = true) {
    const a = window.__DENGKUL__, v = a.village, g = a.game, S = v.samples;
    const k = g.keys;
    for (let i = 0; i < frames; i++) {
      const near = v._nearest(g.pos.x, g.pos.z, 40);
      if (near) {
        const idx = S.indexOf(near.sample);
        const s2 = S[(idx + 10) % S.length];
        const want = Math.atan2(s2.x - g.pos.x, s2.z - g.pos.z);
        let d = want - g.yaw;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        if (d > 0.04) { k.add('KeyD'); k.delete('KeyA'); }
        else if (d < -0.04) { k.add('KeyA'); k.delete('KeyD'); }
        else { k.delete('KeyA'); k.delete('KeyD'); }
      }
      k.add('KeyW');
      if (boost) k.add('ShiftLeft'); else k.delete('ShiftLeft');
      window.__step(1, dt);
      if (a.race.state === 'podium' || a.race.state === 'finished' || a.race.state === 'roam') break;
    }
    k.clear();
    return a.race.state;
  };
  'ok'`);

console.log('ERRORS boot:', errors.length, errors.slice(0, 2).join(' | ').slice(0, 300));
console.log('STATE', await ev(`(() => { const a = ${D};
  return JSON.stringify({
    gridCells: a.physics.grid.size, colliders: a.physics.cols.length,
    ai: a.race.ais.length, powerups: a.race.powerups.length,
    checkpoints: a.race.checkpointRings.length, flags: a.race.flags.length,
    camMode: a.game.camMode, raceState: a.race.state,
    rigManual: a.village.playerRig.manual, flycamEnabled: a.flycam.enabled,
    save: a.race.save ? Object.keys(a.race.save) : null
  }); })()`));

/* ====================================================================== */
/* 1. SLIDING WALL                                                        */
/* ====================================================================== */
console.log('\n=== 1. SLIDING WALL ===');
console.log('SLIDE', await ev(`(() => {
  const a = ${D}, v = a.village, g = a.game, P = a.physics;
  // cari kolider 'rumah' terdekat dari jalan
  let best = null, bestD = 1e9;
  for (const c of v.colliders) {
    if (c.kind !== 'rumah') continue;
    const near = v._nearest(c.x, c.z, 30);
    if (!near) continue;
    const d = Math.hypot(near.sample.x - c.x, near.sample.z - c.z);
    const clear = d - c.hx;
    if (clear > 1.2 && clear < bestD) { bestD = clear; best = { c, s: near.sample }; }
  }
  if (!best) return JSON.stringify({ error: 'tidak ada rumah dekat jalan' });
  const c = best.c, s = best.s;
  // taruh pemain di jalan, arah menghadap rumah dengan sudut ~35 derajat
  const dx = c.x - s.x, dz = c.z - s.z;
  const L = Math.hypot(dx, dz) || 1;
  const yawIn = Math.atan2(dx / L, dz / L) + 0.55;
  g.pos.x = s.x; g.pos.z = s.z; g.yaw = yawIn; g.speed = 6.5; g.vy = 0; g.airY = 0; g.grounded = true;
  g.keys.clear(); g.keys.add('KeyW'); g.keys.add('ShiftLeft');
  const P0 = { x: g.pos.x, z: g.pos.z };
  P.stats.hits = 0;
  let maxPen = 0, minSpeed = 99, stuck = 0, frames = 0;
  for (let i = 0; i < 150; i++) {
    window.__step(1, 1 / 60);
    frames++;
    // cek penetrasi ke kotak rumah (jarak titik ke OBB, harus >= 0)
    const ddx = g.pos.x - c.x, ddz = g.pos.z - c.z;
    const co = Math.cos(-c.rotY), si = Math.sin(-c.rotY);
    const lx = ddx * co - ddz * si, lz = ddx * si + ddz * co;
    const ox = Math.max(Math.abs(lx) - c.hx, 0), oz = Math.max(Math.abs(lz) - c.hz, 0);
    maxPen = Math.max(maxPen, -(Math.min(c.hx - Math.abs(lx), c.hz - Math.abs(lz))));
    if (Math.hypot(g.pos.x - P0.x, g.pos.z - P0.z) < 0.05 && i > 20) stuck++;
    minSpeed = Math.min(minSpeed, Math.abs(g.speed));
  }
  g.keys.clear();
  const moved = Math.hypot(g.pos.x - P0.x, g.pos.z - P0.z);
  return JSON.stringify({
    rumah: { x: +c.x.toFixed(1), z: +c.z.toFixed(1) },
    hitCollider: P.stats.hits, jarakTempuh_m: +moved.toFixed(2),
    kecepatanMin: +minSpeed.toFixed(2), frameMacet: stuck,
    masihDiDalamTembok: maxPen > 0.02, maxPen: +maxPen.toFixed(3),
    speedAkhir: +g.speed.toFixed(2)
  });
})()`));

await ev(`window.__step(1); 'ok'`);
await sleep(1200); await shot('f8-chase');

/* ====================================================================== */
/* 2. IK SAAT BOOST / LOMPAT / WHEELIE                                     */
/* ====================================================================== */
console.log('\n=== 2. IK BOOST / LOMPAT / WHEELIE ===');
console.log('IK', await ev(`(() => {
  const a = ${D}, g = a.game, rig = a.village.playerRig;
  g.reset(true); g.keys.clear();
  // luruskan ke lintasan
  const near = a.village._nearest(g.pos.x, g.pos.z, 30);
  if (near) g.yaw = Math.atan2(near.sample.tx, near.sample.tz);
  g.speed = 6; g.keys.add('KeyW'); g.keys.add('ShiftLeft');
  window.__step(45, 1 / 60);
  const boost = window.__ikErr();
  const boostSpeed = +g.speed.toFixed(2);
  // lompat
  g.jump();
  let air = { dxz: 0, dy: 0 }, airMax = 0;
  for (let i = 0; i < 30; i++) { window.__step(1, 1 / 60); airMax = Math.max(airMax, g.airY); const e = window.__ikErr(); air.dxz = Math.max(air.dxz, e.dxz); air.dy = Math.max(air.dy, e.dy); }
  // wheelie
  g.keys.add('Space');
  window.__step(40, 1 / 60);
  const wh = window.__ikErr(); const wheelie = +g.wheelie.toFixed(2);
  g.keys.clear();
  return JSON.stringify({
    boost: { speed: boostSpeed, dxz_cm: boost.dxz, dy_cm: boost.dy },
    lompat: { tinggi_maks_m: +airMax.toFixed(2), dxz_cm: air.dxz, dy_cm: air.dy },
    wheelie: { nilai: wheelie, dxz_cm: wh.dxz, dy_cm: wh.dy }
  });
})()`));

/* ====================================================================== */
/* 3. BEL / KLAKSON                                                        */
/* ====================================================================== */
console.log('\n=== 3. BEL → AI / NPC / AYAM ===');
console.log('BELL', await ev(`(() => {
  const a = ${D}, g = a.game, r = a.race, npc = a.village.npcManager;
  // taruh pemain dekat kerumunan NPC + ayam + AI
  const s = a.village.samples[Math.floor(0.585 * a.village.samples.length)];
  g.pos.x = s.x; g.pos.z = s.z; g.yaw = Math.atan2(s.tx, s.tz); g.speed = 0;
  r.startRace(3); r.state = 'racing'; r.countdown = 0;
  // lempar AI ke dekat pemain
  for (const ai of r.ais) { ai.t = 0.586 + Math.random() * 0.01; }
  window.__step(2, 1 / 60);
  const before = { npc: npc.npcs.filter(n => Math.hypot(n.x - g.pos.x, n.z - g.pos.z) < 16).length,
                   ayam: npc.animals.filter(x => x.kind === 'ayam' && Math.hypot(x.x - g.pos.x, x.z - g.pos.z) < 16).length,
                   aiDekat: r.ais.filter(ai => ai.stun > 0).length };
  const res = r.onBell(g.pos.x, g.pos.z);
  g.ringBell();
  window.__step(6, 1 / 60);
  const after = { rings: r.rings.length,
    aiStun: r.ais.filter(ai => ai.stun > 0).length,
    npcReact: npc.npcs.filter(n => n.react > 0).length,
    ayamFlee: npc.animals.filter(x => x.kind === 'ayam' && x.flee > 0).length,
    buluAktif: npc.feathers.filter(f => f.life > 0).length,
    statsBell: r.stats.bell + r.stats.chicken };
  return JSON.stringify({ sebelum: before, onBell: res, sesudah: after });
})()`));
await sleep(1400); await shot('f8-bell');

/* ====================================================================== */
/* 4. BALAP 3 PUTARAN vs AI → PODIUM                                       */
/* ====================================================================== */
console.log('\n=== 4. BALAP + PODIUM ===');
await ev(`${D}.race.stopRace(); ${D}.game.reset(true); 'ok'`);
console.log('MULAI', await ev(`(() => { const a = ${D}; a.race.startRace(3);
  return JSON.stringify({ state: a.race.state, countdown: a.race.countdown, ai: a.race.ais.filter(x => x.active).length }); })()`));
// hitung mundur 3.2 s
await ev(`window.__step(220, 1/60); 'ok'`);
console.log('SETELAH COUNTDOWN', await ev(`${D}.race.state`));
// autopilot: gas terus sampai 3 putaran
const t0 = Date.now();
console.log('AUTOPILOT', await ev(`(() => { const st = window.__autopilot(9000, 0.05, true);
  const a = ${D};
  return JSON.stringify({ state: st, lap: a.race.lap, laps: a.race.laps,
    lapTimes: a.race.lapTimes.map(t => +t.toFixed(2)), raceTime: +a.race.raceTime.toFixed(2),
    podium: a.race.podium.visible, topSpeed: +a.game.topSpeed.toFixed(2) }); })()`));
console.log('  waktu simulasi CPU:', ((Date.now() - t0) / 1000).toFixed(1), 's');
console.log('STANDINGS', await ev(`JSON.stringify(${D}.race.standings().map(r => ({ n: r.name, lap: r.lap, t: +r.t.toFixed(3), fin: !!r.finished })))`));
console.log('SAVE', await ev(`JSON.stringify({ ls: !!localStorage.getItem('dmgp_f8_save_v1'), bestLap: ${D}.race.save.bestLap, total: ${D}.race.save.totalTime, top: ${D}.race.save.topSpeed, wins: ${D}.race.save.wins, ghost: (${D}.race.save.ghost || []).length, stats: ${D}.race.stats })`));
await sleep(1600); await shot('f8-podium');
await sleep(1400); await shot('f8-podium2');

/* ====================================================================== */
/* 5. GHOST RIDER                                                          */
/* ====================================================================== */
console.log('\n=== 5. GHOST ===');
console.log('GHOST', await ev(`(() => {
  const a = ${D}, r = a.race;
  r.stopRace(); r.startRace(3); r.state = 'racing'; r.countdown = 0;
  r.ghostData = r.save.ghost; r.ghostIdx = 0; r._setGhostVisible(true);
  r.raceTime = 0; r.lap = 0;
  window.__step(4, 1 / 60);
  r.raceTime = 5; window.__step(4, 1 / 60);
  return JSON.stringify({ ghostOn: r.ghostOn, terlihat: r.ghost.visible,
    frame: r.ghostData ? r.ghostData.length : 0,
    pos: [ +r.ghost.position.x.toFixed(2), +r.ghost.position.z.toFixed(2) ],
    opacity: r.ghost.children[0] ? r.ghost.children[0].material.opacity : null });
})()`));

/* ====================================================================== */
/* 6. MODE KAMERA                                                          */
/* ====================================================================== */
console.log('\n=== 6. KAMERA ===');
await ev(`${D}.race.stopRace(); ${D}.game.reset(true); ${D}.game.setCameraMode('chase');
  ${D}.game.keys.add('KeyW'); ${D}.game.keys.add('ShiftLeft'); window.__step(60, 1/60); 'ok'`);
await sleep(1200); await shot('f8-cam-chase');
await ev(`${D}.game.setCameraMode('pov'); ${D}.game.rig.povHide = true; window.__step(4, 1/60); 'ok'`);
await sleep(1200); await shot('f8-cam-pov');
await ev(`${D}.game.setCameraMode('cine'); window.__step(20, 1/60); 'ok'`);
await sleep(1200); await shot('f8-cam-cine');
console.log('CAM', await ev(`JSON.stringify({ mode: ${D}.game.camMode, fov: +${D}.game.camera.fov.toFixed(1), povHide: ${D}.game.rig.povHide })`));
await ev(`${D}.game.keys.clear(); ${D}.game.setCameraMode('chase'); 'ok'`);

/* ====================================================================== */
/* 7. PHOTO MODE + EXPORT PNG                                              */
/* ====================================================================== */
console.log('\n=== 7. PHOTO MODE ===');
console.log('PHOTO ON', await ev(`(() => { const a = ${D};
  a.game.togglePhoto(true);
  const fov = document.getElementById('ph-fov'); const dof = document.getElementById('ph-dof');
  fov.value = 42; fov.dispatchEvent(new Event('input'));
  dof.value = 0.55; dof.dispatchEvent(new Event('input'));
  return JSON.stringify({ frozen: a.game.frozen, flycam: a.flycam.enabled,
    uiVisible: document.getElementById('photo-ui').classList.contains('is-visible'),
    fov: a.camera.fov, dof: a.postfx.dofStrength, focus: a.postfx.dofFocus }); })()`));
await sleep(1500); await shot('f8-photo');
console.log('SAVE PNG', await ev(`(() => { const a = ${D}; a.savePhotoPNG();
  return JSON.stringify(window.__LAST_PHOTO__ || { error: 'tidak ada' }); })()`));
console.log('PHOTO OFF', await ev(`(() => { const a = ${D}; a.game.togglePhoto(false);
  return JSON.stringify({ frozen: a.game.frozen, flycam: a.flycam.enabled,
    uiVisible: document.getElementById('photo-ui').classList.contains('is-visible'), mode: a.game.camMode }); })()`));
await sleep(1200); await shot('f8-after-photo');

console.log('\nERRORS akhir:', errors.length, errors.slice(0, 4).join(' | ').slice(0, 500));
ws.close();
console.log('\nSELESAI — periksa .shots/f8-*.png');
