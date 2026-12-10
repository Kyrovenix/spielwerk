// WebGL renderer with a post-processing chain per viewport (splitscreen gets one chain per
// player) and dynamic cube-map reflections for the cars.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { setTexQuality } from './textures.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

// camera motion blur by depth reprojection plus a radial speed blur; the player car stays sharp
class MotionBlurPass extends Pass {
  constructor() {
    super();
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null }, tDepth: { value: null }, uInvVP: { value: new THREE.Matrix4() }, uPrevVP: { value: new THREE.Matrix4() },
        uStrength: { value: 1 }, uRadial: { value: 0 }, uCenter: { value: new THREE.Vector2(0.5, 0.55) }, uNear: { value: 0.1 }, uFar: { value: 5000 },
      },
      vertexShader: VERT,
      fragmentShader: `uniform sampler2D tDiffuse, tDepth; uniform mat4 uInvVP, uPrevVP; uniform float uStrength, uRadial, uNear, uFar; uniform vec2 uCenter; varying vec2 vUv;
        float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
        float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        vec4 clean(vec4 c){ return all(lessThan(abs(c), vec4(6e4))) ? max(c, vec4(0.0)) : vec4(0.0, 0.0, 0.0, 1.0); }
        void main(){
          float depth = texture2D(tDepth, vUv).x;
          vec2 vel = vec2(0.0);
          if (uStrength > 0.0) {
            vec4 clip = vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
            vec4 w = uInvVP * clip; w /= (abs(w.w) < 1e-6 ? 1e-6 : w.w);
            vec4 pr = uPrevVP * w;
            if (pr.w > 1e-3) {
              pr /= pr.w;
              vel = (vUv - (pr.xy * 0.5 + 0.5)) * uStrength;
              float L = length(vel);
              if (!(L < 1e3)) vel = vec2(0.0); else if (L > 0.022) vel *= 0.022 / L;
            }
          }
          float mask = smoothstep(9.0, 22.0, lin(depth));
          vec2 rad = (vUv - uCenter) * uRadial * smoothstep(0.08, 0.5, length(vUv - uCenter));
          vec2 tot = (vel + rad) * mask;
          if (!(dot(tot, tot) > 1e-8)) { gl_FragColor = clean(texture2D(tDiffuse, vUv)); return; }
          vec4 acc = vec4(0.0); float j = hash(vUv * 731.0) - 0.5;
          for (int i = 0; i < 14; i++) { float t = (float(i) + j) / 13.0 - 0.5; acc += clean(texture2D(tDiffuse, vUv + tot * t)); }
          gl_FragColor = acc / 14.0;
        }`,
      depthTest: false, depthWrite: false,
    });
    this.fsQuad = new FullScreenQuad(this.material);
    this.camera = null; this.prev = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.first = true;
    this.strength = 1; this.radial = 0;
  }
  render(renderer, writeBuffer, readBuffer) {
    const u = this.material.uniforms, cam = this.camera;
    u.tDiffuse.value = readBuffer.texture; u.tDepth.value = readBuffer.depthTexture;
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    u.uInvVP.value.copy(this.vp).invert();
    u.uPrevVP.value.copy(this.first ? this.vp : this.prev);
    this.prev.copy(this.vp); this.first = false;
    u.uStrength.value = this.strength; u.uRadial.value = this.radial; u.uNear.value = cam.near; u.uFar.value = cam.far;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.fsQuad.render(renderer);
  }
  dispose() { this.material.dispose(); this.fsQuad.dispose(); }
}

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
    uSat: { value: 1 }, uCon: { value: 1 }, uWarm: { value: 0 }, uFilm: { value: 1 },
    uVig: { value: 0.35 }, uCA: { value: 0 }, uGrain: { value: 0 }, uSharp: { value: 0 },
    uLines: { value: 0 }, uLineCol: { value: new THREE.Color(1, 1, 1) }, uFlash: { value: 0 }, uFlashCol: { value: new THREE.Color(1, 1, 1) },
    uRain: { value: 0 }, uFade: { value: 0 },
  },
  vertexShader: VERT,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uSat, uCon, uWarm, uFilm, uVig, uCA, uGrain, uSharp, uLines, uFlash, uRain, uFade; uniform vec2 uRes; uniform vec3 uLineCol, uFlashCol; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(41.31, 289.7))) * 15731.743); }
    vec2 drops(vec2 uv){
      vec2 g = vec2(22.0, 13.0); vec2 id = floor(uv * g); vec2 f = fract(uv * g) - 0.5;
      float h = hash(id); float life = fract(uTime * (0.08 + h * 0.1) + h * 7.0);
      vec2 o = (vec2(hash(id + 1.7), hash(id + 3.1)) - 0.5) * 0.5; o.y += life * 0.25;
      vec2 d = f - o; float r = 0.22 * (0.4 + h) * (1.0 - life * life);
      float m = smoothstep(r, r * 0.4, length(d)) * step(0.62, h);
      return d * m;
    }
    void main(){
      vec2 uv = vUv; vec2 c = uv - 0.5;
      if (uRain > 0.0) uv += drops(uv) * 0.05 * uRain;
      float ca = uCA * dot(c, c) * 0.012;
      vec3 col = vec3(texture2D(tDiffuse, uv + c * ca).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - c * ca).b);
      if (uSharp > 0.0) {
        vec2 px = 1.0 / uRes;
        vec3 n = texture2D(tDiffuse, uv + vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, uv - vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, uv + vec2(0.0, px.y)).rgb + texture2D(tDiffuse, uv - vec2(0.0, px.y)).rgb;
        col += (col - n * 0.25) * uSharp * 0.9;
      }
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSat);
      col = (col - 0.5) * uCon + 0.5;
      // split toning: cool shadows, warm highlights
      col += uFilm * (vec3(-0.012, 0.004, 0.02) * (1.0 - l) + vec3(0.025, 0.008, -0.02) * l);
      col.r += uWarm * 0.5; col.b -= uWarm * 0.5;
      // speed lines
      if (uLines > 0.0) {
        float a = atan(c.y, c.x), r = length(c);
        float k = floor(a * 70.0); float on = step(0.93, hash(vec2(k, floor(uTime * 24.0 + k * 0.37))));
        float st = smoothstep(0.32, 0.7, r) * on * smoothstep(0.0, 0.04, fract(a * 70.0)) * smoothstep(1.0, 0.6, fract(a * 70.0));
        col += uLineCol * st * uLines * 0.55;
      }
      col *= 1.0 - uVig * smoothstep(0.35, 0.95, length(c * vec2(1.25, 1.0)));
      col += (hash(uv * uRes + uTime) - 0.5) * uGrain * 0.06;
      col = mix(col, uFlashCol, uFlash);
      col = mix(col, vec3(0.0), uFade);
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
};

export class Renderer {
  constructor(container) {
    const r = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false, preserveDrawingBuffer: false });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.shadowMap.autoUpdate = false;
    r.domElement.className = 'ox-canvas';
    container.appendChild(r.domElement);
    this.r = r;
    this.container = container;
    this.views = [];
    this.q = null;
    this.w = 1; this.h = 1;
    this.maxAniso = r.capabilities.getMaxAnisotropy();
    this.maxSamples = r.capabilities.maxSamples || 4;
    this.cubes = [];
    this.time = 0;
  }

  setQuality(q) {
    this.q = q;
    setTexQuality(q.tex, Math.min(q.aniso, this.maxAniso));
    this.r.shadowMap.enabled = q.shadows > 0;
    this.r.shadowMap.type = q.shadowSoft >= 1 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.applySize();
    for (const v of this.views) this.buildChain(v);
  }

  get pixelRatio() { return Math.min(window.devicePixelRatio || 1, 2) * (this.q?.scale || 1); }

  resize(w, h) { this.w = Math.max(1, Math.floor(w)); this.h = Math.max(1, Math.floor(h)); this.applySize(); for (const v of this.views) this.sizeView(v); }
  applySize() { this.r.setPixelRatio(this.pixelRatio); this.r.setSize(this.w, this.h, false); this.r.domElement.style.width = '100%'; this.r.domElement.style.height = '100%'; }

  // views: [{ camera }] -> rectangles for 1..4 players
  setViews(cameras, layout = 'h') {
    for (const v of this.views) this.disposeChain(v);
    this.views = cameras.map((camera, i) => ({ camera, i, rect: { x: 0, y: 0, w: 1, h: 1 }, chain: null, fx: { radial: 0, lines: 0, flash: 0, flashCol: new THREE.Color(1, 1, 1), fade: 0, rain: 0, lineCol: new THREE.Color(1, 1, 1) } }));
    this.layout = layout;
    this.views.forEach((v) => { this.sizeView(v); this.buildChain(v); });
    return this.views;
  }
  rectOf(i, n) {
    if (n === 1) return { x: 0, y: 0, w: 1, h: 1 };
    if (n === 2) return this.layout === 'v' ? { x: i * 0.5, y: 0, w: 0.5, h: 1 } : { x: 0, y: i === 0 ? 0.5 : 0, w: 1, h: 0.5 };
    return { x: (i % 2) * 0.5, y: i < 2 ? 0.5 : 0, w: 0.5, h: 0.5 };
  }
  sizeView(v) {
    v.rect = this.rectOf(v.i, this.views.length);
    const w = Math.max(1, Math.round(this.w * v.rect.w)), h = Math.max(1, Math.round(this.h * v.rect.h));
    v.px = { x: Math.round(this.w * v.rect.x), y: Math.round(this.h * v.rect.y), w, h };
    v.camera.aspect = w / h; v.camera.updateProjectionMatrix();
    if (v.chain) { v.chain.composer.setPixelRatio(this.pixelRatio); v.chain.composer.setSize(w, h); this.sizeChainUniforms(v); }
  }

  buildChain(v) {
    this.disposeChain(v);
    const q = this.q; if (!q) return;
    const pr = this.pixelRatio, w = v.px.w, h = v.px.h;
    const samples = Math.min(this.maxSamples, { msaa2: 2, msaa4: 4, msaa8: 8, msaa4smaa: 4, msaa8smaa: 8 }[q.aa] || 0);
    const rt = new THREE.WebGLRenderTarget(Math.round(w * pr), Math.round(h * pr), { type: THREE.HalfFloatType, samples });
    rt.depthTexture = new THREE.DepthTexture(Math.round(w * pr), Math.round(h * pr), THREE.UnsignedIntType);
    const composer = new EffectComposer(this.r, rt);
    composer.setPixelRatio(pr); composer.setSize(w, h);
    const renderPass = new RenderPass(null, v.camera);
    composer.addPass(renderPass);
    const mb = new MotionBlurPass(); mb.camera = v.camera; composer.addPass(mb);
    const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.6, 0.55, 0.85);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    const grade = new ShaderPass(GradeShader); composer.addPass(grade);
    let smaa = null, fxaa = null;
    if (q.aa === 'smaa' || q.aa === 'msaa4smaa' || q.aa === 'msaa8smaa') { smaa = new SMAAPass(w * pr, h * pr); composer.addPass(smaa); }
    else if (q.aa === 'fxaa') { fxaa = new ShaderPass(FXAAShader); composer.addPass(fxaa); }
    v.chain = { composer, renderPass, mb, bloom, grade, smaa, fxaa, rt };
    this.sizeChainUniforms(v);
  }
  sizeChainUniforms(v) {
    const c = v.chain; if (!c) return;
    const pr = this.pixelRatio;
    c.grade.uniforms.uRes.value.set(v.px.w * pr, v.px.h * pr);
    if (c.fxaa) c.fxaa.material.uniforms.resolution.value.set(1 / (v.px.w * pr), 1 / (v.px.h * pr));
  }
  disposeChain(v) {
    if (!v.chain) return;
    const c = v.chain;
    c.composer.passes.forEach((p) => p.dispose?.());
    c.composer.renderTarget1.dispose(); c.composer.renderTarget2.dispose();
    c.rt.depthTexture?.dispose();
    v.chain = null;
  }

  // per-view effects driven by the game (speed, nitro, flashes)
  setFx(v, fx) { Object.assign(v.fx, fx); }

  // dynamic environment map for a car (cube camera), returns the texture
  cube(i) {
    const q = this.q?.refl; if (!q) return null;
    let c = this.cubes[i];
    if (!c || c.res !== q.res) {
      c?.rt.dispose();
      const rt = new THREE.WebGLCubeRenderTarget(q.res, { type: THREE.HalfFloatType, generateMipmaps: false });
      const cam = new THREE.CubeCamera(0.5, 2500, rt);
      cam.coordinateSystem = this.r.coordinateSystem; cam.updateCoordinateSystem?.();
      for (const ch of cam.children) { ch.layers.disableAll(); ch.layers.enable(1); if (q.cars) ch.layers.enable(2); }
      c = this.cubes[i] = { rt, cam, res: q.res, face: 0, frame: 0 };
    }
    return c;
  }
  updateCube(i, scene, pos, hide) {
    const q = this.q?.refl; if (!q) return null;
    const c = this.cube(i);
    c.frame++;
    const faces = q.every <= 1 ? [0, 1, 2, 3, 4, 5] : q.every === 2 ? (c.frame % 2 ? [0, 1, 2] : [3, 4, 5]) : [c.frame % 6, (c.frame + 3) % 6];
    c.cam.position.copy(pos); c.cam.updateMatrixWorld(true);
    const vis = hide ? hide.visible : true; if (hide) hide.visible = false;
    const prevRT = this.r.getRenderTarget(), prevShadow = this.r.shadowMap.needsUpdate;
    const fog = scene.fog;
    for (const f of faces) { this.r.setRenderTarget(c.rt, f); this.r.render(scene, c.cam.children[f]); }
    this.r.setRenderTarget(prevRT); this.r.shadowMap.needsUpdate = prevShadow;
    scene.fog = fog;
    if (hide) hide.visible = vis;
    c.rt.texture.needsPMREMUpdate = true;
    return c.rt.texture;
  }

  // render all views; env: { exposure, bloom, bloomThr, grade }
  render(scene, env, dt, beforeView) {
    const q = this.q, r = this.r;
    this.time += dt;
    r.toneMappingExposure = (env?.exposure || 1) * (q.exposure || 1);
    r.setScissorTest(this.views.length > 1);
    for (const v of this.views) {
      const c = v.chain; if (!c) continue;
      beforeView?.(v);
      r.shadowMap.needsUpdate = true;
      c.renderPass.scene = scene;
      const fx = v.fx;
      const frameK = Math.min(2, (1 / 60) / Math.max(1 / 240, dt));
      // the pass also cleans invalid pixels before the bloom, so it stays on while bloom is used
      c.mb.enabled = q.motionBlur > 0 || (q.speedFx && fx.radial > 0.001) || q.bloom > 0.01;
      c.mb.strength = q.motionBlur * 0.14 * frameK;
      c.mb.radial = q.speedFx ? fx.radial : 0;
      c.bloom.enabled = q.bloom > 0.01;
      c.bloom.strength = (env?.bloom ?? 0.5) * q.bloom;
      c.bloom.threshold = env?.bloomThr ?? 0.85;
      c.bloom.radius = 0.6;
      const g = c.grade.uniforms, gr = env?.grade || { sat: 1, con: 1, warm: 0 };
      const look = q.grade === 'vivid' ? { s: 1.12, c: 1.06, f: 0.6 } : q.grade === 'neutral' ? { s: 1, c: 1, f: 0 } : { s: 1.02, c: 1.04, f: 1 };
      g.uTime.value = this.time; g.uSat.value = gr.sat * look.s; g.uCon.value = gr.con * look.c; g.uWarm.value = (gr.warm || 0) * (q.grade === 'neutral' ? 0.3 : 1); g.uFilm.value = look.f;
      g.uVig.value = q.vignette ? 0.36 + fx.radial * 3 : 0; g.uCA.value = q.ca ? 1 + fx.radial * 16 : 0; g.uGrain.value = q.grain ? 1 : 0; g.uSharp.value = q.sharpen;
      g.uLines.value = q.speedFx ? fx.lines : 0; g.uLineCol.value.copy(fx.lineCol); g.uFlash.value = fx.flash; g.uFlashCol.value.copy(fx.flashCol);
      g.uRain.value = q.raindrops ? fx.rain : 0; g.uFade.value = fx.fade;
      const p = v.px;
      r.setViewport(p.x, p.y, p.w, p.h);
      r.setScissor(p.x, p.y, p.w, p.h);
      c.composer.render(dt);
    }
    r.setScissorTest(false);
  }

  dispose() {
    for (const v of this.views) this.disposeChain(v);
    for (const c of this.cubes) c?.rt.dispose();
    this.r.dispose();
    this.r.domElement.remove();
  }
}
