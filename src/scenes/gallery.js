/* ============================================================================
   Dengkul Mentok GP â€” FASE 2 Â· Halaman Uji Material (Material Gallery)
   Grid bola + bidang untuk tiap material PBR: memeriksa normal, roughness, AO,
   dan ketajaman tekstur (512px vs 1024px). Ada lampu neon emissive untuk
   menguji bloom selektif, kaca Fresnel, dan bercak oli iridescent.
   ============================================================================ */
import * as THREE from 'three/webgpu';
import { GALLERY_ORDER } from '../materials/library.js';
import { registerWetMaterial, clearWetRegistry } from '../world/wetness.js';

const yieldFrame = () => new Promise((r) => setTimeout(r, 0));

function makeLabelSprite(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(10, 7, 5, 0.55)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = 'rgba(255, 180, 90, 0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
  ctx.fillStyle = '#ffe3b0';
  ctx.font = 'bold 44px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.9, 0.36, 1);
  return sprite;
}

export async function buildGalleryScene({ library, onProgress }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 300);
  camera.position.set(0, 7.2, 12.5);
  camera.lookAt(0, 0.6, 0);

  scene.background = new THREE.Color(0x120b07);
  scene.fog = new THREE.Fog(0x120b07, 26, 70);

  // Environment prosedural senja untuk refleksi PBR (tanpa aset eksternal).
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const grd = ctx.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0.0, '#1a0d18');
    grd.addColorStop(0.42, '#5d2712');
    grd.addColorStop(0.58, '#c9591b');
    grd.addColorStop(0.72, '#6b2f12');
    grd.addColorStop(1.0, '#150b07');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 512, 256);
    const sun = ctx.createRadialGradient(150, 150, 4, 150, 150, 90);
    sun.addColorStop(0, 'rgba(255,226,160,1)');
    sun.addColorStop(0.35, 'rgba(255,150,60,0.55)');
    sun.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(40, 40, 220, 220);
    const envTex = new THREE.CanvasTexture(canvas);
    envTex.mapping = THREE.EquirectangularReflectionMapping;
    envTex.colorSpace = THREE.SRGBColorSpace;
    scene.environment = envTex;
    scene.environmentIntensity = 0.55; // IBL senja: cukup untuk refleksi, tidak memutihkan albedo
  } catch (err) {
    console.warn('[Gallery] environment dilewati:', err.message);
  }

  // --- Lampu ---
  scene.add(new THREE.HemisphereLight(0xffd9b0, 0x2a1a12, 0.45));

  const key = new THREE.DirectionalLight(0xfff1d6, 1.85);
  key.position.set(8, 14, 9);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 60;
  key.shadow.camera.left = -18;
  key.shadow.camera.right = 18;
  key.shadow.camera.top = 18;
  key.shadow.camera.bottom = -18;
  key.shadow.bias = -0.0008;
  key.shadow.camera.updateProjectionMatrix();
  scene.add(key);

  const fill = new THREE.DirectionalLight(0xff9a55, 0.5);
  fill.position.set(-10, 6, -8);
  scene.add(fill);

  // --- Lantai uji ---
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x1b120c, roughness: 0.95, metalness: 0.0 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // --- Grid material ---
  const cols = 6;
  const cellW = 2.35;
  const cellD = 2.35;
  const items = GALLERY_ORDER.slice();
  const rows = Math.ceil(items.length / cols);

  const sphereGeo = new THREE.SphereGeometry(0.55, 48, 32);
  const planeGeo = new THREE.PlaneGeometry(1.55, 1.55);
  const nodes = [];

  const startX = -((cols - 1) * cellW) / 2;
  const startZ = -((rows - 1) * cellD) / 2;

  for (let i = 0; i < items.length; i++) {
    const materialKey = items[i];
    let mat;
    try {
      mat = library.get(materialKey, materialKey.startsWith('skin') ? { sweat: 0.45, physical: {} } : {});
    } catch (err) {
      console.warn(`[Gallery] material "${materialKey}" gagal dibuat: ${err.message}`);
      continue;
    }

    // Material luar ruang ikut terkena Global Wetness saat gerimis (Fase 3).
    registerWetMaterial(mat);

    // Repeat tekstur: 2x2 supaya pengulangan (seamless) kelihatan di bidang.
    const entry = mat.userData.dengkul && mat.userData.dengkul.entry;
    if (entry) {
      for (const slot in entry.textures) entry.textures[slot].repeat.set(2, 2);
    }

    const cx = startX + (i % cols) * cellW;
    const cz = startZ + Math.floor(i / cols) * cellD;

    const sphere = new THREE.Mesh(sphereGeo, mat);
    sphere.position.set(cx, 0.62, cz - 0.35);
    sphere.castShadow = true;
    sphere.receiveShadow = true;
    scene.add(sphere);

    const plane = new THREE.Mesh(planeGeo, mat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(cx, 0.012, cz + 0.72);
    plane.receiveShadow = true;
    scene.add(plane);

    const label = makeLabelSprite(mat.userData.dengkul.entry.label);
    label.position.set(cx, 1.42, cz - 0.35);
    scene.add(label);
    nodes.push(sphere, plane, label);

    if (onProgress) onProgress(i + 1, items.length, mat.userData.dengkul.entry.label);
    // beri napas ke UI supaya progress bar & input tetap responsif
    if (i % 2 === 1) await yieldFrame();
  }

  // --- Neon Warung Madura (emissive tinggi â†’ uji bloom selektif) ---
  const neonColors = [0xff2d55, 0x35ffb0, 0xffa11a];
  const neonLights = [];
  for (let i = 0; i < 3; i++) {
    const color = neonColors[i];
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0x111111,
      emissive: color,
      emissiveIntensity: 4.2,
      roughness: 0.4,
      metalness: 0
    });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 16), bulbMat);
    const px = -5.5 + i * 5.5;
    bulb.position.set(px, 3.3, startZ - 1.6);
    scene.add(bulb);
    nodes.push(bulb);

    const light = new THREE.PointLight(color, 18, 14, 2);
    light.position.copy(bulb.position);
    scene.add(light);
    neonLights.push({ light, mat: bulbMat, base: 18, phase: i * 1.7 });
  }

  // --- Kontrol orbit sederhana (drag + wheel) ---
  let yaw = 0;
  let pitch = 0.56;
  let radius = 15.0;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  const target = new THREE.Vector3(0, 0.7, 0);

  function applyCamera() {
    const clampedPitch = Math.max(0.06, Math.min(1.15, pitch));
    camera.position.set(
      Math.sin(yaw) * Math.cos(clampedPitch) * radius,
      Math.sin(clampedPitch) * radius + 0.4,
      Math.cos(yaw) * Math.cos(clampedPitch) * radius
    );
    camera.lookAt(target);
  }
  applyCamera();

  const onPointerDown = (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; };
  const onPointerMove = (e) => {
    if (!dragging) return;
    yaw -= (e.clientX - lastX) * 0.005;
    pitch += (e.clientY - lastY) * 0.004;
    lastX = e.clientX;
    lastY = e.clientY;
    applyCamera();
  };
  const onPointerUp = () => { dragging = false; };
  const onWheel = (e) => {
    e.preventDefault();
    radius = Math.max(6, Math.min(34, radius + Math.sign(e.deltaY) * 1.2));
    applyCamera();
  };

  window.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('wheel', onWheel, { passive: false });

  const onResize = () => {
    camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', onResize);

  let t = 0;
  function update(dt) {
    t += dt;
    // kedip neon halus untuk uji bloom
    for (const n of neonLights) {
      const flicker = 0.82 + 0.18 * Math.sin(t * 7.3 + n.phase) * Math.sin(t * 1.7 + n.phase);
      n.light.intensity = n.base * flicker;
      n.mat.emissiveIntensity = 3.6 + flicker * 1.2;
    }
  }

  function dispose() {
    window.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('wheel', onWheel);
    window.removeEventListener('resize', onResize);
    sphereGeo.dispose();
    planeGeo.dispose();
    floorMat.dispose();
    clearWetRegistry();
  }

  return { scene, camera, update, dispose, itemCount: items.length };
}
