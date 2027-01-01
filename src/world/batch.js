/* Util: gabung geometri statis per material supaya hemat draw call. */
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();

export class Batcher {
  constructor(resolveMat) {
    this.resolveMat = resolveMat;
    this.buckets = new Map();
  }

  /** tambah geometri dengan transform lokal (pos + euler + skala) */
  push(matKey, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    _e.set(rx, ry, rz, 'YXZ');
    _q.setFromEuler(_e);
    const m = new THREE.Matrix4().compose(_v.set(x, y, z), _q, _s.set(sx, sy, sz));
    this.pushM(matKey, geo, m);
  }

  pushM(matKey, geo, matrix) {
    let b = this.buckets.get(matKey);
    if (!b) { b = []; this.buckets.set(matKey, b); }
    b.push(geo.clone().applyMatrix4(matrix));
  }

  pushGeo(matKey, geo) { this.pushM(matKey, geo, new THREE.Matrix4()); }

  flush(parent, { castShadow = true, receiveShadow = true, name = 'batch' } = {}) {
    let meshes = 0;
    for (const [key, list] of this.buckets) {
      if (!list.length) continue;
      const mat = this.resolveMat(key);
      const merged = mergeGeometries(list, false);
      if (merged) {
        const m = new THREE.Mesh(merged, mat);
        m.castShadow = castShadow; m.receiveShadow = receiveShadow;
        m.name = `${name}-${key}`;
        parent.add(m);
        meshes++;
      } else {
        for (const g of list) {
          const m = new THREE.Mesh(g, mat);
          m.castShadow = castShadow; m.receiveShadow = receiveShadow;
          parent.add(m);
        }
      }
      list.length = 0;
    }
    this.buckets.clear();
    return meshes;
  }
}

/** kurva lentur kabel (catenary sederhana) */
export function catenary(a, b, sag, segments = 12) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    pts.push(new THREE.Vector3(
      a.x + (b.x - a.x) * t,
      a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t),
      a.z + (b.z - a.z) * t
    ));
  }
  return new THREE.CatmullRomCurve3(pts);
}
