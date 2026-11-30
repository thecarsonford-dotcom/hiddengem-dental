/* Renderer, the jeweller's-studio environment, backdrop, dust, and the post stack
   (render → bloom on the hot facets → tone map). */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mulberry } from './tooth.js';

export function createStage({ canvas, lowPower }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  renderer.transmissionResolutionScale = 0.5; // the clear aligner refracts a half-size copy of the scene

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 80);
  camera.position.set(0, 0.2, 9);

  /* ---- studio: dark room, hard-edged softboxes (crisp in a facet), teal brand panels,
     and a scatter of pin lights that turn into fire inside the stone ---- */
  const rnd = mulberry(7);
  function studio() {
    const env = new THREE.Scene();
    env.background = new THREE.Color(0x0b2428);
    const panel = (w, h, color, intensity, pos, look = [0, 0, 0]) => {
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide, toneMapped: false });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(...pos); m.lookAt(...look); env.add(m); return m;
    };
    panel(14, 9, 0xffffff, 2.1, [-6, 12, 7]);            // key, high front-left
    panel(7, 12, 0xdff6ff, 0.9, [13, 3, 5]);             // cool fill, right
    panel(20, 2.2, 0xffffff, 2.4, [0, 8, -13]);          // rim strip behind
    panel(3, 12, 0x35c4d3, 1.7, [-13, 1, -3]);           // brand teal, left
    panel(10, 2.4, 0x35c4d3, 1.3, [6, -9, 8]);           // teal from below
    panel(2.2, 9, 0xffe9d2, 1.5, [10, 4, -9]);           // warm kicker
    panel(30, 30, 0x1d5058, 0.8, [0, -14, 0], [0, 0, 0]);
    panel(26, 10, 0xcfeef2, 0.55, [0, 3, 16]);            // broad front fill so facets facing the viewer are never black
    panel(12, 12, 0xeaf7f8, 0.7, [-9, -6, 9]); // floor bounce
    for (let i = 0; i < 4; i++) panel(0.5, 16, 0xffffff, 3.0, [Math.cos(i * 1.57 + 0.6) * 15, 2, Math.sin(i * 1.57 + 0.6) * 15]); // thin vertical strips
    const pins = [0xffffff, 0xffffff, 0xbdf3ff, 0x35c4d3, 0xfff0c9, 0xffd0e8, 0xd0d4ff];
    for (let i = 0; i < 70; i++) {
      const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u), R = 16;
      const s = 0.25 + rnd() * 0.55;
      panel(s, s, pins[(rnd() * pins.length) | 0], 5 + rnd() * 14, [Math.cos(a) * r * R, u * R, Math.sin(a) * r * R]);
    }
    return env;
  }
  const envScene = studio();
  const cubeRT = new THREE.WebGLCubeRenderTarget(lowPower ? 256 : 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  new THREE.CubeCamera(0.1, 100, cubeRT).update(renderer, envScene);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const pmremTex = pmrem.fromScene(envScene, 0.03).texture;
  pmrem.dispose();
  scene.environment = pmremTex;

  /* ---- shared uniforms ---- */
  const backRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedByteType, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const shared = {
    uTime: { value: 0 }, uEnv: { value: cubeRT.texture }, uBack: { value: backRT.texture },
    uRes: { value: new THREE.Vector2(1, 1) }, uMood: { value: new THREE.Color(0.1, 0.72, 0.82) },
  };

  /* ---- backdrop: deep teal void, a glow behind the stone, and the thin diagonal light lines
     from the practice's reception wall ---- */
  const bgU = {
    uTime: shared.uTime, uMood: shared.uMood, uGlow: { value: new THREE.Vector2(0.5, 0.5) }, uAspect: { value: 1 },
    uShift: { value: new THREE.Vector2() }, uPulse: { value: 0 }, uLines: { value: 1 },
  };
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: bgU, depthTest: false, depthWrite: false,
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uAspect, uPulse, uLines; uniform vec3 uMood; uniform vec2 uGlow, uShift; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float line(vec2 q, vec2 a, float ang, float w){ vec2 nrm = vec2(-sin(ang), cos(ang)); float d = abs(dot(q - a, nrm)); return w / (d + w) * 0.5 + smoothstep(w * 1.2, 0.0, d); }
      void main(){
        vec2 q = vUv - 0.5; q.x *= uAspect;
        vec2 gp = uGlow - 0.5; gp.x *= uAspect;
        float d = length(q - gp);
        vec3 col = mix(vec3(0.010, 0.030, 0.036), vec3(0.002, 0.007, 0.010), smoothstep(0.0, 1.1, d));
        col += uMood * 0.085 * exp(-d * d * 5.0);
        col += uMood * 0.028 * exp(-d * d * 0.9);
        vec2 s = q + uShift;
        float L = 0.0;
        L += line(s, vec2(-0.55, 0.10), 1.02, 0.0016) * (0.75 + 0.25 * sin(uTime * 0.7));
        L += line(s, vec2(0.62, -0.05), 2.18, 0.0013) * (0.70 + 0.30 * sin(uTime * 0.5 + 2.0));
        L += line(s, vec2(0.05, -0.42), 0.16, 0.0011) * (0.55 + 0.25 * sin(uTime * 0.9 + 4.0));
        L += line(s, vec2(0.95, 0.30), 1.36, 0.0010) * 0.5;
        col += (uMood * 0.6 + 0.12) * L * 0.22 * uLines * smoothstep(0.10, 0.55, d);
        // emergency pulse rings
        float rr = fract(d * 1.6 - uTime * 0.45);
        col += uMood * uPulse * 0.22 * smoothstep(0.06, 0.0, abs(rr - 0.5)) * exp(-d * 2.2);
        col *= 1.0 - 0.28 * smoothstep(0.3, 1.2, length(q));
        col += (hash(gl_FragCoord.xy + uTime) - 0.5) * 0.006;
        gl_FragColor = vec4(max(col, 0.0), 1.0);
      }`,
  }));
  bg.frustumCulled = false; bg.renderOrder = -10; scene.add(bg);

  /* ---- dust: slow glints drifting up through the light ---- */
  const N = lowPower ? 140 : 320; const pp = new Float32Array(N * 3), ps = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { pp[i * 3] = (rnd() - 0.5) * 11; pp[i * 3 + 1] = (rnd() - 0.5) * 7; pp[i * 3 + 2] = (rnd() - 0.5) * 7 - 0.5; ps[i * 2] = rnd(); ps[i * 2 + 1] = rnd(); }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(pp, 3)); dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(ps, 2));
  const dustU = { uTime: shared.uTime, uMood: shared.uMood, uPx: { value: 1 }, uBoost: { value: 0 } };
  const dust = new THREE.Points(dustGeo, new THREE.ShaderMaterial({
    uniforms: dustU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec2 aSeed; uniform float uTime, uPx, uBoost; varying float vA;
      void main(){ vec3 p = position;
        p.y = mod(p.y + uTime * (0.05 + aSeed.x * 0.09) + 3.5, 7.0) - 3.5;
        p.x += sin(uTime * 0.3 + aSeed.y * 30.0) * 0.18;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float tw = 0.5 + 0.5 * sin(uTime * (1.0 + aSeed.x * 3.0) + aSeed.y * 40.0);
        vA = (0.04 + 0.30 * tw * tw * tw) * (1.0 + uBoost) * smoothstep(3.5, 2.6, abs(p.y));
        gl_PointSize = uPx * (1.6 + aSeed.y * aSeed.y * 7.0) / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uMood; varying float vA;
      void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c);
        float a = smoothstep(0.5, 0.0, d); a = a * a + 0.6 * smoothstep(0.08, 0.0, abs(c.x) * abs(c.y) * 40.0) * smoothstep(0.5, 0.1, d);
        gl_FragColor = vec4((uMood * 0.6 + 0.4) * a * vA, 1.0); }`,
  }));
  dust.frustumCulled = false; scene.add(dust);

  /* ---- post ---- */
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: lowPower ? 0 : 4 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.34, 0.3, 1.12);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  /* resolution: never more pixels than the budget (a 4K retina canvas buys nothing but heat), and
     `quality` lets the frame loop step it down further on a machine that can't hold the frame rate */
  let W = 1, H = 1, PR = 1, quality = 1;
  function setQuality(q) { quality = q; resize(W, H); }
  function setLite() { bloom.enabled = false; renderer.shadowMap.enabled = false; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
  function resize(w, h) {
    W = w; H = h;
    PR = Math.max(0.6, Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2, Math.sqrt((lowPower ? 1.4e6 : 2.5e6) / (w * h))) * quality);
    renderer.setPixelRatio(PR); renderer.setSize(w, h, false);
    composer.setPixelRatio(PR); composer.setSize(w, h);
    const bw = Math.round(w * PR), bh = Math.round(h * PR);
    bloom.setSize(bw >> 1, bh >> 1); // the glow is soft anyway: blur it at a quarter of the pixels, it was the costliest pass
    backRT.setSize(Math.max(2, bw >> 1), Math.max(2, bh >> 1));
    shared.uRes.value.set(bw, bh);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    bgU.uAspect.value = w / h; dustU.uPx.value = h * PR / 30;
  }

  const gems = []; let gemOn = true;
  function registerGem(mesh) { gems.push(mesh); }
  function setGem(on) { gemOn = on; }
  function render() {
    if (!gemOn) { composer.render(); return; }
    // pass 1: back-facet normals (only while the crystal shell is on screen)
    for (const m of gems) m.material = m.userData.back;
    camera.layers.set(1);
    renderer.setRenderTarget(backRT); renderer.clear(); renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    camera.layers.set(0);
    for (const m of gems) m.material = m.userData.front;
    // pass 2: beauty + post
    composer.render();
  }

  return { renderer, scene, camera, shared, bgU, dustU, bloom, resize, render, registerGem, setGem, setQuality, setLite, quality: () => quality, pmremTex, size: () => ({ W, H, PR }) };
}
