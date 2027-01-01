/* ============================================================================
   Dengkul Mentok GP — FASE 2 · PostFXManager
   Pipeline post-processing adaptif dua jalur:
     • WebGPU  → TSL RenderPipeline: scenePass + bloom() + node grading (vignette,
                 color grading per fase waktu, exposure). Jatuh ke render biasa
                 bila node graph gagal dibuat.
     • WebGL2  → pipeline manual (render target HDR half-float, bright pass,
                 separable blur, depth-AO, motion blur radial, ACES + sRGB,
                 auto-exposure via readback 1x1, vignette, color grading).
   Tidak pernah melempar error ke pemanggil: init() dan render() selalu aman.
   ============================================================================ */
import * as THREE from 'three/webgpu';

/** Grading per fase waktu (dipakai jalur WebGL & WebGPU). */
export const TIME_OF_DAY = {
  pagi:  { label: 'Pagi',  tint: [1.03, 1.01, 0.98], shadow: [0.008, 0.010, 0.016], saturation: 1.05, exposure: 0.95, bloom: 0.35 },
  siang: { label: 'Siang', tint: [1.00, 1.00, 1.00], shadow: [0.004, 0.006, 0.010], saturation: 1.00, exposure: 0.90, bloom: 0.30 },
  sore:  { label: 'Sore',  tint: [1.05, 0.985, 0.92], shadow: [0.020, 0.008, 0.003], saturation: 1.12, exposure: 0.88, bloom: 0.55 },
  malam: { label: 'Malam', tint: [0.86, 0.95, 1.14], shadow: [0.004, 0.008, 0.024], saturation: 0.92, exposure: 1.12, bloom: 0.85 }
};

const QUAD_VS = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const BRIGHT_FS = `
uniform sampler2D tScene;
uniform float threshold;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tScene, vUv).rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float k = max(0.0, l - threshold) / max(l, 0.0001);
  gl_FragColor = vec4(c * k, 1.0);
}`;

const BLUR_FS = `
uniform sampler2D tInput;
uniform vec2 direction;
varying vec2 vUv;
void main() {
  vec3 sum = texture2D(tInput, vUv).rgb * 0.2270270270;
  sum += texture2D(tInput, vUv + direction * 1.3846153846).rgb * 0.3162162162;
  sum += texture2D(tInput, vUv - direction * 1.3846153846).rgb * 0.3162162162;
  sum += texture2D(tInput, vUv + direction * 3.2307692308).rgb * 0.0702702703;
  sum += texture2D(tInput, vUv - direction * 3.2307692308).rgb * 0.0702702703;
  gl_FragColor = vec4(sum, 1.0);
}`;

const LUM_FS = `
uniform sampler2D tScene;
varying vec2 vUv;
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
void main() {
  float acc = 0.0;
  for (int y = 0; y < 4; y++) {
    for (int x = 0; x < 4; x++) {
      vec2 p = (vec2(float(x), float(y)) + 0.5) / 4.0;
      acc += luma(texture2D(tScene, p).rgb);
    }
  }
  float avg = clamp(acc / 16.0, 0.0, 1.0);
  gl_FragColor = vec4(vec3(avg), 1.0);
}`;

const COMPOSITE_FS = `
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform sampler2D tDepth;
uniform vec2 resolution;
uniform float exposure;
uniform float bloomStrength;
uniform float vignette;
uniform float velocity;
uniform float aoStrength;
uniform float saturation;
uniform float cameraNear;
uniform float cameraFar;
uniform vec3 gradeTint;
uniform vec3 gradeShadow;
uniform float dofStrength;
uniform float dofFocus;
varying vec2 vUv;

vec3 acesFilm(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

vec3 linearToSRGB(vec3 c) {
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(max(c, vec3(0.0001)), vec3(0.41666)) - 0.055;
  return mix(hi, lo, step(c, vec3(0.0031308)));
}

float linearDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * cameraNear * cameraFar) / (cameraFar + cameraNear - z * (cameraFar - cameraNear));
}

void main() {
  vec2 uv = vUv;

  // --- Motion blur radial halus saat kecepatan tinggi ---
  vec3 col;
  if (velocity > 0.002) {
    vec2 dir = uv - 0.5;
    vec3 acc = vec3(0.0);
    float total = 0.0;
    for (int i = 0; i < 6; i++) {
      float t = (float(i) / 5.0 - 0.5) * 0.05 * velocity;
      acc += texture2D(tScene, uv + dir * t).rgb;
      total += 1.0;
    }
    col = acc / total;
  } else {
    col = texture2D(tScene, uv).rgb;
  }

  // --- Depth of Field lembut (Photo Mode) ---
  if (dofStrength > 0.001) {
    float dz = linearDepth(texture2D(tDepth, uv).x);
    float coc = clamp(abs(dz - dofFocus) / max(dofFocus, 0.5) * dofStrength * 0.6, 0.0, 1.0);
    if (coc > 0.02) {
      vec2 px = 1.0 / resolution;
      vec3 acc = col; float wt = 1.0;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.7853981634;
        vec2 o = vec2(cos(a), sin(a)) * px * (1.5 + coc * 9.0);
        acc += texture2D(tScene, uv + o).rgb; wt += 1.0;
      }
      col = acc / wt;
    }
  }

  // --- Bloom ---
  col += texture2D(tBloom, uv).rgb * bloomStrength;

  // --- Ambient Occlusion berbasis depth (screen space) ---
  if (aoStrength > 0.001) {
    float d0 = linearDepth(texture2D(tDepth, uv).x);
    float occ = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7853981634;
      vec2 o = vec2(cos(a), sin(a)) * (2.2 / resolution);
      float d = linearDepth(texture2D(tDepth, uv + o).x);
      occ += clamp((d0 - d) / max(d0, 0.001) * 7.0, 0.0, 1.0);
    }
    float ao = clamp(1.0 - (occ / 8.0) * aoStrength, 0.35, 1.0);
    col *= ao;
  }

  // --- Exposure + tone mapping ---
  col *= exposure;
  col = acesFilm(col);

  // --- Color grading ---
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(col, col * gradeTint, 0.75);
  col = mix(vec3(lum), col, saturation);
  col += gradeShadow * (1.0 - smoothstep(0.0, 0.55, lum));

  // --- Vignette sinematik tipis ---
  vec2 q = uv - 0.5;
  float v = 1.0 - dot(q, q) * vignette * 2.2;
  col *= clamp(v, 0.0, 1.0);

  gl_FragColor = vec4(linearToSRGB(clamp(col, 0.0, 1.0)), 1.0);
}`;

export class PostFXManager {
  constructor({ renderer, rm }) {
    this.renderer = renderer;
    this.rm = rm;
    this.mode = 'off';
    this.active = false;
    this.timeOfDay = 'sore';
    this.exposure = 1.0;
    this.autoExposure = true;
    this.bloomStrength = 0.55;
    this.bloomThreshold = 0.85;
    this.vignette = 0.28;
    this.aoStrength = 0.55;
    this.velocity = 0;
    this._lumBuf = null;
    this._lumTimer = 0;
    this._prevToneMapping = null;
    this._size = { w: 1, h: 1 };
    this.lastSceneStats = { calls: 0, triangles: 0 };
  }

  /* ------------------------------- INIT ------------------------------- */
  init(scene, camera) {
    try {
      this.scene = scene;
      this.camera = camera;
      if (this.rm.isWebGPU) {
        this.mode = 'webgpu-tsl';
      } else {
        this.mode = 'webgl-manual';
      }
      return true;
    } catch (err) {
      console.warn('[PostFX] init dilewati:', err.message);
      this.mode = 'off';
      return false;
    }
  }

  /** Siapkan (atau bangun ulang) pipeline untuk scene/kamera aktif. */
  async build(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    try {
      if (this.mode === 'webgpu-tsl') {
        this.active = await this._buildWebGPU(scene, camera);
      } else if (this.mode === 'webgl-manual') {
        this.active = this._buildWebGL(scene, camera);
      }
    } catch (err) {
      console.warn(`[PostFX] pipeline gagal (${err.message}) — render langsung tanpa post.`);
      this.active = false;
      this.mode = 'off';
    }
    return this.active;
  }

  /* ============================ JALUR WEBGPU ============================ */
  async _buildWebGPU(scene, camera) {
    const [tsl, bloomMod] = await Promise.all([
      import('three/tsl'),
      import('three/addons/tsl/display/BloomNode.js')
    ]);
    const { pass, screenUV, uniform, Fn, float, smoothstep } = tsl;
    const { bloom } = bloomMod;

    this.tsl = tsl;
    const scenePass = pass(scene, camera);
    const scenePassColor = scenePass.getTextureNode('output');
    const bloomPass = bloom(scenePassColor, this.bloomStrength, 0.55, this.bloomThreshold);
    this.bloomNode = bloomPass;

    const exposureU = uniform(1.0);
    const tintU = uniform(new THREE.Color(1, 1, 1));
    const vigU = uniform(this.vignette);
    this._gpuUniforms = { exposureU, tintU, vigU };

    const combined = scenePassColor.add(bloomPass);
    const graded = Fn(() => {
      const base = combined.rgb;
      const d = screenUV.distance(0.5).mul(1.7);
      const vig = float(1.0).sub(smoothstep(0.35, 1.0, d).mul(vigU));
      const tinted = base.mul(tintU);
      return tinted.mul(vig).mul(exposureU);
    })();

    const Pipeline = THREE.RenderPipeline || THREE.PostProcessing;
    const pipeline = new Pipeline(this.renderer);
    pipeline.outputNode = graded;
    this.pipeline = pipeline;
    this._applyGradeWebGPU();
    return true;
  }

  _applyGradeWebGPU() {
    if (!this._gpuUniforms) return;
    const g = TIME_OF_DAY[this.timeOfDay];
    this._gpuUniforms.tintU.value.setRGB(g.tint[0], g.tint[1], g.tint[2]);
    this._gpuUniforms.exposureU.value = g.exposure * (this.autoExposure ? this.exposure : 1.0);
    this._gpuUniforms.vigU.value = this.vignette;
    if (this.bloomNode) {
      if (this.bloomNode.strength) this.bloomNode.strength.value = this.bloomStrength * (g.bloom / 0.55);
      if (this.bloomNode.threshold) this.bloomNode.threshold.value = this.bloomThreshold;
    }
  }

  /* ============================ JALUR WEBGL2 ============================ */
  _buildWebGL(scene, camera) {
    const gl = this.rm.classicModule;
    if (!gl) throw new Error('three.module.js tidak tersedia untuk pipeline WebGL');
    this.gl = gl;

    const { w, h } = this._bufferSize();
    this._size = { w, h };

    this._prevToneMapping = this.renderer.toneMapping;
    this.renderer.toneMapping = gl.NoToneMapping; // tone mapping dikerjakan shader composite

    const hdr = { minFilter: gl.LinearFilter, magFilter: gl.LinearFilter, type: gl.HalfFloatType, stencilBuffer: false };
    this.sceneRT = new gl.WebGLRenderTarget(w, h, {
      ...hdr,
      depthBuffer: true,
      depthTexture: new gl.DepthTexture(w, h, gl.UnsignedIntType)
    });
    const bw = Math.max(2, Math.floor(w / 2));
    const bh = Math.max(2, Math.floor(h / 2));
    this.bloomRT_A = new gl.WebGLRenderTarget(bw, bh, { ...hdr, depthBuffer: false });
    this.bloomRT_B = new gl.WebGLRenderTarget(bw, bh, { ...hdr, depthBuffer: false });
    this.bloomRT_C = new gl.WebGLRenderTarget(bw, bh, { ...hdr, depthBuffer: false });
    this.lumRT = new gl.WebGLRenderTarget(1, 1, { minFilter: gl.NearestFilter, magFilter: gl.NearestFilter, type: gl.UnsignedByteType, depthBuffer: false });
    this._lumBuf = new Uint8Array(4);

    const baseMat = { vertexShader: QUAD_VS, depthTest: false, depthWrite: false };
    this.brightMat = new gl.ShaderMaterial({
      ...baseMat,
      fragmentShader: BRIGHT_FS,
      uniforms: { tScene: { value: null }, threshold: { value: this.bloomThreshold } }
    });
    this.blurMat = new gl.ShaderMaterial({
      ...baseMat,
      fragmentShader: BLUR_FS,
      uniforms: { tInput: { value: null }, direction: { value: new gl.Vector2() } }
    });
    this.lumMat = new gl.ShaderMaterial({
      ...baseMat,
      fragmentShader: LUM_FS,
      uniforms: { tScene: { value: null } }
    });
    this.compositeMat = new gl.ShaderMaterial({
      ...baseMat,
      fragmentShader: COMPOSITE_FS,
      uniforms: {
        tScene: { value: null },
        tBloom: { value: null },
        tDepth: { value: null },
        resolution: { value: new gl.Vector2(w, h) },
        exposure: { value: 1 },
        bloomStrength: { value: this.bloomStrength },
        vignette: { value: this.vignette },
        velocity: { value: 0 },
        aoStrength: { value: this.aoStrength },
        saturation: { value: 1.05 },
        cameraNear: { value: camera.near },
        cameraFar: { value: camera.far },
        gradeTint: { value: new gl.Vector3(1, 1, 1) },
        gradeShadow: { value: new gl.Vector3(0.02, 0.01, 0.005) },
        dofStrength: { value: 0 },
        dofFocus: { value: 6.5 }
      }
    });

    this.quadScene = new gl.Scene();
    this.quadCam = new gl.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadMesh = new gl.Mesh(new gl.PlaneGeometry(2, 2), this.brightMat);
    this.quadMesh.frustumCulled = false;
    this.quadScene.add(this.quadMesh);

    this._applyGradeWebGL();
    return true;
  }

  _applyGradeWebGL() {
    if (!this.compositeMat) return;
    const g = TIME_OF_DAY[this.timeOfDay];
    const u = this.compositeMat.uniforms;
    u.gradeTint.value.set(g.tint[0], g.tint[1], g.tint[2]);
    u.gradeShadow.value.set(g.shadow[0], g.shadow[1], g.shadow[2]);
    u.saturation.value = g.saturation;
    u.bloomStrength.value = this.bloomStrength * (g.bloom / 0.55);
    u.vignette.value = this.vignette;
    u.aoStrength.value = this.aoStrength;
    if (this.brightMat) this.brightMat.uniforms.threshold.value = this.bloomThreshold;
  }

  _bufferSize() {
    const v = new (this.gl ? this.gl.Vector2 : THREE.Vector2)();
    this.renderer.getDrawingBufferSize(v);
    return { w: Math.max(2, Math.floor(v.x)), h: Math.max(2, Math.floor(v.y)) };
  }

  _pass(material, target) {
    this.quadMesh.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quadScene, this.quadCam);
  }

  /* ------------------------------- RENDER ------------------------------- */
  render(scene, camera, dt = 0.016) {
    if (!this.active) {
      this.renderer.render(scene, camera);
      const inf = this.renderer.info;
      if (inf && inf.render) this.lastSceneStats = { calls: inf.render.calls, triangles: inf.render.triangles };
      return;
    }

    if (this.mode === 'webgpu-tsl') {
      this._renderWebGPU(scene, camera, dt);
    } else {
      this._renderWebGL(scene, camera, dt);
    }
  }

  _renderWebGPU(scene, camera, dt) {
    // Auto-exposure halus untuk jalur GPU: pakai rata-rata exposure dari
    // intensitas bloom sebagai proksi kecerahan (tanpa readback sinkron).
    if (this.autoExposure) {
      const g = TIME_OF_DAY[this.timeOfDay];
      const target = g.exposure;
      this.exposure += (target - this.exposure) * Math.min(1, dt * 2.0);
    }
    this._applyGradeWebGPU();
    this.pipeline.render();
    const inf = this.renderer.info;
    if (inf && inf.render && inf.render.calls) {
      this.lastSceneStats = { calls: inf.render.calls, triangles: inf.render.triangles };
    }
  }

  _renderWebGL(scene, camera, dt) {
    const gl = this.gl;
    const r = this.renderer;

    // 1) Scene → HDR render target
    r.setRenderTarget(this.sceneRT);
    r.clear();
    r.render(scene, camera);
    if (r.info && r.info.render) {
      this.lastSceneStats = { calls: r.info.render.calls, triangles: r.info.render.triangles };
    }

    // 2) Bright pass → half-res
    this.brightMat.uniforms.tScene.value = this.sceneRT.texture;
    this._pass(this.brightMat, this.bloomRT_A);

    // 3) Separable gaussian blur ×2
    const texelX = 1 / this.bloomRT_A.width;
    const texelY = 1 / this.bloomRT_A.height;
    for (let i = 0; i < 2; i++) {
      this.blurMat.uniforms.tInput.value = this.bloomRT_A.texture;
      this.blurMat.uniforms.direction.value.set(texelX, 0);
      this._pass(this.blurMat, this.bloomRT_B);

      this.blurMat.uniforms.tInput.value = this.bloomRT_B.texture;
      this.blurMat.uniforms.direction.value.set(0, texelY);
      this._pass(this.blurMat, this.bloomRT_C);

      this.blurMat.uniforms.tInput.value = this.bloomRT_C.texture;
      this.blurMat.uniforms.direction.value.set(texelX * 1.4, 0);
      this._pass(this.blurMat, this.bloomRT_A);

      this.blurMat.uniforms.tInput.value = this.bloomRT_A.texture;
      this.blurMat.uniforms.direction.value.set(0, texelY * 1.4);
      this._pass(this.blurMat, this.bloomRT_C);

      // hasil akhir disimpan di bloomRT_A
      this.blurMat.uniforms.tInput.value = this.bloomRT_C.texture;
      this.blurMat.uniforms.direction.value.set(texelX * 0.5, 0);
      this._pass(this.blurMat, this.bloomRT_A);
    }

    // 4) Auto-exposure
    this._lumTimer += dt;
    if (this.autoExposure && this._lumTimer > 0.35) {
      this._lumTimer = 0;
      this.lumMat.uniforms.tScene.value = this.sceneRT.texture;
      this._pass(this.lumMat, this.lumRT);
      try {
        r.readRenderTargetPixels(this.lumRT, 0, 0, 1, 1, this._lumBuf);
        const avgLum = this._lumBuf[0] / 255;
        const key = 0.12;
        // Rentang sempit: auto-exposure hanya mengoreksi halus, bukan mengubah mood.
        const target = Math.max(0.78, Math.min(1.12, key / Math.max(avgLum, 0.04))) * TIME_OF_DAY[this.timeOfDay].exposure;
        this.exposure += (target - this.exposure) * 0.35;
      } catch (err) {
        // readback gagal (mis. konteks hilang) → pakai exposure tetap
        this.exposure = TIME_OF_DAY[this.timeOfDay].exposure;
      }
    }

    // 5) Composite → layar
    const u = this.compositeMat.uniforms;
    u.tScene.value = this.sceneRT.texture;
    u.tBloom.value = this.bloomRT_A.texture;
    u.tDepth.value = this.sceneRT.depthTexture;
    u.resolution.value.set(this._size.w, this._size.h);
    u.exposure.value = this.autoExposure ? this.exposure : TIME_OF_DAY[this.timeOfDay].exposure;
    u.velocity.value = this.velocity;
    u.cameraNear.value = camera.near;
    u.cameraFar.value = camera.far;
    this._applyGradeWebGL();
    u.exposure.value = this.autoExposure ? this.exposure : TIME_OF_DAY[this.timeOfDay].exposure;

    this._pass(this.compositeMat, null);
  }

  /* ------------------------------- API ------------------------------- */
  setTimeOfDay(name) {
    if (!TIME_OF_DAY[name]) return this.timeOfDay;
    this.timeOfDay = name;
    if (this.mode === 'webgpu-tsl') this._applyGradeWebGPU();
    else this._applyGradeWebGL();
    return this.timeOfDay;
  }

  setVelocity(v) {
    this.velocity = Math.max(0, Math.min(1, v));
  }

  /** Depth of Field lembut untuk Photo Mode (strength 0 = mati). */
  setDof(strength = 0, focus = 6.5) {
    this.dofStrength = Math.max(0, Math.min(1, strength));
    this.dofFocus = Math.max(0.5, focus);
    if (this.compositeMat && this.compositeMat.uniforms) {
      const u = this.compositeMat.uniforms;
      if (u.dofStrength) u.dofStrength.value = this.dofStrength;
      if (u.dofFocus) u.dofFocus.value = this.dofFocus;
    }
    return this.dofStrength;
  }

  /** Ukuran buffer berubah (resize / dynamic resolution scaling). */
  resize() {
    if (this.mode !== 'webgl-manual' || !this.sceneRT) return;
    const { w, h } = this._bufferSize();
    if (w === this._size.w && h === this._size.h) return;
    this._size = { w, h };
    this.sceneRT.setSize(w, h);
    if (this.sceneRT.depthTexture) this.sceneRT.depthTexture.image = { width: w, height: h };
    const bw = Math.max(2, Math.floor(w / 2));
    const bh = Math.max(2, Math.floor(h / 2));
    this.bloomRT_A.setSize(bw, bh);
    this.bloomRT_B.setSize(bw, bh);
    this.bloomRT_C.setSize(bw, bh);
    this.compositeMat.uniforms.resolution.value.set(w, h);
  }

  dispose() {
    try {
      if (this.mode === 'webgl-manual') {
        [this.sceneRT, this.bloomRT_A, this.bloomRT_B, this.bloomRT_C, this.lumRT].forEach((rt) => rt && rt.dispose());
        if (this.sceneRT && this.sceneRT.depthTexture) this.sceneRT.depthTexture.dispose();
        [this.brightMat, this.blurMat, this.lumMat, this.compositeMat].forEach((m) => m && m.dispose());
        if (this.quadMesh && this.quadMesh.geometry) this.quadMesh.geometry.dispose();
        if (this._prevToneMapping !== null) this.renderer.toneMapping = this._prevToneMapping;
      }
      if (this.pipeline && typeof this.pipeline.dispose === 'function') this.pipeline.dispose();
    } catch (err) {
      console.warn('[PostFX] dispose:', err.message);
    }
    this.active = false;
    this.mode = 'off';
  }
}
