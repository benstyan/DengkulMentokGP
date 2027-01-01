/* ============================================================================
   Dengkul Mentok GP — FASE 4 · FlyCamera
   Kamera bebas untuk memeriksa lintasan: WASD/QE + drag mouse untuk melihat,
   Shift untuk mempercepat, roda mouse untuk kecepatan. Dilengkapi setView()
   untuk lompat ke hotspot (Gapura, Warung, Jembatan, dst).
   ============================================================================ */
import * as THREE from 'three/webgpu';

export class FlyCamera {
  constructor({ camera, domElement = window, speed = 16 }) {
    this.camera = camera;
    this.dom = domElement;
    this.speed = speed;
    this.enabled = true;

    this.yaw = 0;
    this.pitch = 0;
    this.keys = new Set();
    this.dragging = false;
    this.lastX = 0;
    this.lastY = 0;
    this.velocity = new THREE.Vector3();

    camera.rotation.order = 'YXZ';

    this._onKeyDown = (e) => {
      if (!this.enabled) return;
      this.keys.add(e.code);
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);
    this._onPointerDown = (e) => {
      if (!this.enabled) return;
      if (e.button !== 0) return;
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    };
    this._onPointerMove = (e) => {
      if (!this.enabled || !this.dragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.yaw -= dx * 0.0032;
      this.pitch -= dy * 0.0032;
      this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch));
    };
    this._onPointerUp = () => { this.dragging = false; };
    this._onWheel = (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      this.speed = Math.max(2, Math.min(90, this.speed - Math.sign(e.deltaY) * 2));
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('wheel', this._onWheel, { passive: false });
  }

  /** Arahkan kamera ke posisi & target tertentu (dipakai tombol hotspot). */
  setView(position, target) {
    const pos = new THREE.Vector3(position[0], position[1], position[2]);
    const tgt = new THREE.Vector3(target[0], target[1], target[2]);
    this.camera.position.copy(pos);
    const dir = tgt.clone().sub(pos).normalize();
    this.yaw = Math.atan2(-dir.x, -dir.z);
    this.pitch = Math.asin(Math.max(-1, Math.min(1, dir.y)));
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  update(dt) {
    if (!this.enabled) return;
    const d = Math.min(dt, 0.05);

    // rotasi dari yaw/pitch
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');

    const k = this.keys;
    let forward = 0;
    let right = 0;
    let up = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) forward += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) forward -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) right += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) right -= 1;
    if (k.has('KeyE') || k.has('Space')) up += 1;
    if (k.has('KeyQ') || k.has('ControlLeft')) up -= 1;

    const boost = (k.has('ShiftLeft') || k.has('ShiftRight')) ? 3.2 : 1;
    const speed = this.speed * boost;

    const dir = new THREE.Vector3();
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const side = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    dir.addScaledVector(fwd, forward);
    dir.addScaledVector(side, right);
    dir.y += up * 0.7;
    if (dir.lengthSq() > 0) dir.normalize();

    // smoothing sederhana supaya gerakan tidak kaku
    this.velocity.lerp(dir.multiplyScalar(speed), Math.min(1, d * 9));
    this.camera.position.addScaledVector(this.velocity, d);
    this.camera.position.y = Math.max(0.35, this.camera.position.y);
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('wheel', this._onWheel);
  }
}
