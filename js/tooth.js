/* The crystal shell (the Hidden Gem logo in 3D) and its gem shader, the layout of the smile arch,
   the implant and the swept bands (gums, aligner). The realistic teeth live in sculpt.js. */
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';

export function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* a ring of points; alternate `phase` between rings so the hull closes with triangles (gem facets) */
function ring(P, y, cx, rx, rz, n, phase = 0, wob = 0, rnd = null) {
  for (let i = 0; i < n; i++) {
    const a = phase + (i / n) * Math.PI * 2;
    const w = 1 + (rnd ? (rnd() - 0.5) * wob : 0);
    P.push(V(cx + Math.cos(a) * rx * w, y + (rnd ? (rnd() - 0.5) * wob * 0.4 : 0), Math.sin(a) * rz * w));
  }
}

/* per-face attributes: centroid + random (for the shard animation), barycentrics (facet edges),
   aTooth (where along the arch this tooth sits, for the whitening sweep) */
function facet(geo, rnd, tooth = 0) {
  const pos = geo.getAttribute('position'); const n = pos.count;
  const center = new Float32Array(n * 3), rand = new Float32Array(n * 4), bary = new Float32Array(n * 3), tt = new Float32Array(n);
  for (let i = 0; i < n; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const r = [rnd(), rnd(), rnd(), rnd()];
    for (let j = 0; j < 3; j++) {
      center.set([cx, cy, cz], (i + j) * 3); rand.set(r, (i + j) * 4); bary[(i + j) * 3 + j] = 1; tt[i + j] = tooth;
    }
  }
  geo.setAttribute('aCenter', new THREE.BufferAttribute(center, 3));
  geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 4));
  geo.setAttribute('aBary', new THREE.BufferAttribute(bary, 3));
  geo.setAttribute('aTooth', new THREE.BufferAttribute(tt, 1));
  return geo;
}
const hull = (points, rnd, tooth = 0) => facet(new ConvexGeometry(points), rnd, tooth);

/* ---------- the logo in 3D: a faceted crystal molar. It is the shell the real tooth is hidden in
   when the page opens. Two crown lobes (the notch between them is the logo's V) and two roots. ---------- */
export function buildShell(rnd) {
  const lobe = (s) => {
    const P = []; const m = (x, y, z) => P.push(V(s * x, y, z));
    m(0.54, 1.05, 0.34); m(0.50, 0.99, -0.36); m(0.15, 0.83, 0.02);
    const R = [];
    ring(R, 0.70, 0.43, 0.61, 0.63, 8, 0.0, 0.05, rnd);
    ring(R, 0.20, 0.43, 0.64, 0.70, 8, Math.PI / 8, 0.04, rnd);
    ring(R, -0.30, 0.35, 0.48, 0.53, 8, 0.0, 0.04, rnd);
    ring(R, -0.52, 0.33, 0.30, 0.36, 6, Math.PI / 6, 0, rnd);
    R.forEach((p) => m(p.x, p.y, p.z));
    return hull(P, rnd);
  };
  const root = (s) => {
    const P = []; const m = (x, y, z) => P.push(V(s * x, y, z));
    const R = [];
    ring(R, -0.26, 0.42, 0.37, 0.38, 6, 0.0, 0.03, rnd);
    ring(R, -0.95, 0.46, 0.275, 0.31, 6, Math.PI / 6, 0.05, rnd);
    ring(R, -1.42, 0.43, 0.155, 0.17, 5, 0.0, 0.05, rnd);
    R.forEach((p) => m(p.x, p.y, p.z));
    m(0.38, -1.76, 0.02);
    return hull(P, rnd);
  };
  return { crownL: lobe(-1), crownR: lobe(1), rootL: root(-1), rootR: root(1) };
}

/* ---------- the smile arch ---------- */
const ARCH_A = 1.52, ARCH_B = 1.95, ARCH_Z0 = -0.85;
export function archFrame(theta) {
  const t = V(ARCH_A * Math.cos(theta), 0, -ARCH_B * Math.sin(theta)).normalize();
  const n = V(-t.z, 0, t.x);
  return { p: V(ARCH_A * Math.sin(theta), 0, ARCH_B * Math.cos(theta) + ARCH_Z0), t, n, yaw: Math.atan2(n.x, n.z) };
}
function thetaAtArc(s) { // arc length from the midline → angle
  let len = 0, th = 0; const d = 0.0015;
  while (len < s && th < 1.75) { len += Math.hypot(ARCH_A * Math.cos(th), ARCH_B * Math.sin(th)) * d; th += d; }
  return th;
}
export function archLayout(rnd) {
  const specs = [
    ['incisor', 0.40, 0.56, 0.25], ['incisor', 0.33, 0.50, 0.23], ['canine', 0.35, 0.60, 0.31],
    ['premolar', 0.31, 0.46, 0.37], ['premolar', 0.31, 0.44, 0.39], ['molar', 0.47, 0.42, 0.47], ['molar', 0.44, 0.40, 0.45],
  ];
  const slots = []; const gap = 0.012;
  for (const side of [1, -1]) {
    let s = 0;
    specs.forEach(([type, w, h, d], i) => {
      const t0 = thetaAtArc(s) * side, th = thetaAtArc(s + w / 2 + gap) * side; s += w + gap * 2; const t1 = thetaAtArc(s) * side;
      const f = archFrame(th);
      slots.push({
        type, w, h, d, spec: i, pos: f.p.clone(), yaw: f.yaw, n: f.n.clone(), index: i, side, theta: th, half: Math.abs(t1 - t0) / 2,
        // how crooked this tooth starts out
        crook: { yaw: (rnd() - 0.5) * 0.85, tilt: (rnd() - 0.5) * 0.36, roll: (rnd() - 0.5) * 0.26, out: (rnd() - 0.5) * 0.22, up: (rnd() - 0.5) * 0.09 },
      });
    });
  }
  return slots;
}

/* a band swept along the arch (aligner tray, display stand) */
export function buildBand(profile, { ext = 0.06, steps = 96, widthAt = () => 1, heightAt = () => 1, liftAt = () => 0, caps = false } = {}) {
  const thMax = thetaAtArc(2.75) + ext; const pos = []; const idx = []; const m = profile.length;
  for (let i = 0; i <= steps; i++) {
    const th = -thMax + (i / steps) * thMax * 2; const f = archFrame(th); const a = Math.abs(th);
    const ws = widthAt(a), hs = heightAt(a), up = liftAt(th);
    for (const [r, y, wgt = 0] of profile) pos.push(f.p.x + f.n.x * r * ws, y * hs + up * wgt, f.p.z + f.n.z * r * ws);
  }
  for (let i = 0; i < steps; i++) for (let j = 0; j < m - 1; j++) {
    const a = i * m + j, b = a + 1, c = a + m, d = c + 1; idx.push(a, c, b, b, c, d);
  }
  if (caps) for (const i of [0, steps]) { // close both ends with a fan
    let cx = 0, cy = 0, cz = 0; for (let j = 0; j < m; j++) { cx += pos[(i * m + j) * 3]; cy += pos[(i * m + j) * 3 + 1]; cz += pos[(i * m + j) * 3 + 2]; }
    const c = pos.length / 3; pos.push(cx / m, cy / m, cz / m);
    for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + 1; if (i === 0) idx.push(c, a, b); else idx.push(c, b, a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/* ---------- implant: threaded titanium screw + abutment ---------- */
export function buildScrew() {
  const H = 1.26, RS = 72, HS = 168, pitch = 0.105, depth = 0.04; const pos = [], idx = [];
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let j = 0; j <= HS; j++) {
    const v = j / HS; const y = -v * H;
    let r0 = 0.215 + (0.125 - 0.215) * ss(0.2, 1.0, v);
    if (v > 0.94) r0 *= Math.sqrt(Math.max(0.02, 1 - ((v - 0.94) / 0.06) ** 2));
    const mask = ss(0.1, 0.16, v) * (1 - ss(0.9, 0.97, v));
    for (let i = 0; i < RS; i++) {
      const a = (i / RS) * Math.PI * 2; let f = (v * H) / pitch - i / RS; f -= Math.floor(f);
      const tri = 1 - Math.abs(f * 2 - 1); const r = r0 + Math.pow(tri, 1.4) * depth * mask + (v < 0.1 ? 0.012 : 0);
      pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
    }
  }
  for (let j = 0; j < HS; j++) for (let i = 0; i < RS; i++) {
    const a = j * RS + i, b = j * RS + ((i + 1) % RS), c = a + RS, d = b + RS; idx.push(a, b, c, b, d, c);
  }
  const top = pos.length / 3; pos.push(0, 0, 0); for (let i = 0; i < RS; i++) idx.push(top, (i + 1) % RS, i);
  const tip = pos.length / 3; pos.push(0, -H - 0.01, 0); for (let i = 0; i < RS; i++) idx.push(tip, HS * RS + i, HS * RS + ((i + 1) % RS));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
export function buildAbutment() {
  const pts = [[0.001, 0], [0.205, 0], [0.232, 0.03], [0.232, 0.085], [0.175, 0.125], [0.15, 0.4], [0.105, 0.445], [0.001, 0.445]].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(pts, 48);
}

/* ---------- gem material ----------
   Two passes. Back faces are drawn first into a small target that keeps their world normals;
   the front pass refracts into the stone, reads the facet it would hit at the back, and refracts
   (or totally internally reflects) out into the studio cube map, once per colour channel so the
   stone throws spectral fire. `uBody` blends towards porcelain (the stump, the smile arch). */
const VERT = /* glsl */`
attribute vec3 aCenter; attribute vec4 aRand; attribute vec3 aBary; attribute float aTooth;
uniform float uExplode, uSpread, uShrink, uTime;
varying vec3 vWorldPos, vWorldNormal, vLocal, vBary; varying float vTooth;
mat3 rotAxis(vec3 a, float t){ float c=cos(t), s=sin(t), o=1.-c;
  return mat3(o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.z*a.x-a.y*s, o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s, o*a.z*a.x+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c); }
void main(){
  vec3 p = position; vec3 n = normal;
  vLocal = position; vBary = aBary; vTooth = aTooth;
  if (uExplode > 0.0005) {
    float d = clamp(uExplode * 1.55 - aRand.x * 0.55, 0.0, 1.0);
    float k = d * d * (3.0 - 2.0 * d);
    vec3 axis = normalize(aRand.yzw - 0.5 + vec3(0.001));
    mat3 R = rotAxis(axis, k * (4.0 + 5.0 * aRand.x) + k * uTime * 0.6 * (aRand.y - 0.5));
    vec3 loc = R * (p - aCenter) * (1.0 - uShrink * k);
    n = R * n;
    vec3 dir = normalize(aCenter + (aRand.yzw - 0.5) * 0.9 + vec3(0.0, 0.05, 0.0));
    float drift = sin(uTime * 0.7 + aRand.z * 6.28) * 0.06 * k;
    p = aCenter + dir * k * uSpread * (0.55 + aRand.w) + vec3(0.0, drift, 0.0) + loc;
  }
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FRAG_BACK = /* glsl */`
varying vec3 vWorldNormal;
void main(){ gl_FragColor = vec4(normalize(vWorldNormal) * 0.5 + 0.5, 1.0); }`;

const FRAG = /* glsl */`
uniform samplerCube uEnv; uniform sampler2D uBack; uniform vec2 uRes;
uniform float uTime, uFrost, uSweepY, uSweepGlow, uWire, uBody, uSweepX, uFlash, uIor, uDisp, uGlint, uThick, uGain;
uniform vec3 uTint, uShadeA, uShadeB, uMood;
varying vec3 vWorldPos, vWorldNormal, vLocal, vBary; varying float vTooth;

vec3 env(vec3 d){ return textureCube(uEnv, d).rgb; }
float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }

vec3 trace(vec3 v, vec3 n, vec2 suv, float aspect, float ior){
  vec3 rd = refract(v, n, 1.0 / ior);
  vec3 rv = (viewMatrix * vec4(rd, 0.0)).xyz;
  vec4 b = texture2D(uBack, suv + vec2(rv.x / aspect, rv.y) * uThick);
  vec3 nb = b.a > 0.5 ? normalize(b.xyz * 2.0 - 1.0) : -n;      // outward normal of the facet we exit through
  vec3 o = refract(rd, -nb, ior);
  if (dot(o, o) < 1e-5) {                                        // total internal reflection: one more bounce
    vec3 r2 = reflect(rd, -nb);
    o = refract(r2, -n, ior);
    if (dot(o, o) < 1e-5) o = reflect(r2, -n);
  }
  return env(o);
}

void main(){
  vec3 n = normalize(vWorldNormal); if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(vWorldPos - cameraPosition);
  vec2 suv = gl_FragCoord.xy / uRes; float aspect = uRes.x / uRes.y;
  float cosi = clamp(dot(-v, n), 0.0, 1.0);
  float fres = 0.10 + 0.90 * pow(1.0 - cosi, 4.0);
  vec3 rdir = reflect(v, n);
  vec3 refl = env(rdir);

  vec3 refr = vec3(trace(v, n, suv, aspect, uIor - uDisp).r, trace(v, n, suv, aspect, uIor).g, trace(v, n, suv, aspect, uIor + uDisp).b);
  vec3 gem = mix(refr * uTint * 1.3, refl, fres);

  // scintillation: whole facets flash as they swing past the pin lights
  float g = pow(max(dot(rdir, normalize(vec3(0.40, 0.80, 0.45))), 0.0), 240.0)
          + pow(max(dot(rdir, normalize(vec3(-0.70, 0.35, 0.60))), 0.0), 300.0)
          + pow(max(dot(rdir, normalize(vec3(0.10, -0.50, 0.85))), 0.0), 380.0) * 0.7
          + pow(max(dot(rdir, normalize(vec3(-0.20, 0.90, -0.40))), 0.0), 300.0) * 0.7
          + pow(max(dot(rdir, normalize(vec3(0.85, 0.10, 0.50))), 0.0), 340.0) * 0.6;
  gem += g * uGlint * vec3(1.0, 0.98, 0.94) * 3.0;

  // facet edges
  float e = min(min(vBary.x, vBary.y), vBary.z); float ew = fwidth(e);
  float edge = 1.0 - smoothstep(ew * 0.5, ew * 1.7, e);
  gem += edge * 0.07 * (uMood + 0.35);

  // porcelain body
  vec3 irr = textureLod(uEnv, n, 7.0).rgb * 1.5 + vec3(0.06);
  float lam = max(dot(n, normalize(vec3(0.30, 0.80, 0.60))), 0.0);
  vec3 shade = mix(uShadeA, uShadeB, smoothstep(-0.35, 0.35, uSweepX - vTooth));
  vec3 body = shade * (irr * 0.50 + lam * 0.40 + 0.03) + refl * fres * 0.45 + refr * 0.07 * shade + g * uGlint * 1.6 + edge * 0.03;
  vec3 col = mix(gem, body, uBody);

  // plaque that the polishing ring wipes away
  float below = 1.0 - smoothstep(uSweepY - 0.02, uSweepY + 0.02, vLocal.y);
  float pl = uFrost * below * (0.62 + 0.38 * smoothstep(0.3, 0.7, vnoise(vLocal * 4.5)));
  vec3 matte = vec3(0.78, 0.70, 0.46) * (irr * 0.8 + lam * 0.5 + 0.08);
  col = mix(col, matte, pl);
  float ringD = (vLocal.y - uSweepY) / 0.035;
  col += uMood * 3.5 * exp(-ringD * ringD) * uSweepGlow;

  // CAD hologram
  float scan = 0.5 + 0.5 * sin(vWorldPos.y * 70.0 - uTime * 7.0);
  vec3 holo = uMood * (edge * 3.4 + 0.045 + 0.07 * scan * (1.0 - edge));
  col = mix(col, holo, uWire);
  col += uFlash * (uMood * 1.6 + 0.6);

  gl_FragColor = vec4(col * uGain, 1.0);
}`;

export function gemMaterial(shared, own = {}) {
  const u = {
    uTime: shared.uTime, uEnv: shared.uEnv, uBack: shared.uBack, uRes: shared.uRes, uMood: shared.uMood,
    uExplode: { value: 0 }, uSpread: { value: 2.6 }, uShrink: { value: 1 },
    uFrost: { value: 0 }, uSweepY: { value: 9 }, uSweepGlow: { value: 0 }, uWire: { value: 0 }, uBody: { value: 0 },
    uSweepX: { value: -9 }, uFlash: { value: 0 }, uIor: { value: 2.05 }, uDisp: { value: 0.07 }, uGlint: { value: 1 },
    uThick: { value: 0.11 }, uGain: { value: 1 },
    uTint: { value: new THREE.Color(0.84, 0.97, 1.0) },
    uShadeA: { value: new THREE.Color(1, 1, 1) }, uShadeB: { value: new THREE.Color(1, 1, 1) },
  };
  for (const k in own) u[k] = own[k].value !== undefined && typeof own[k] === 'object' && 'value' in own[k] ? own[k] : { value: own[k] };
  const front = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
  const back = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG_BACK, side: THREE.BackSide });
  return { front, back, u };
}

export function gemMesh(geo, mat) {
  const m = new THREE.Mesh(geo, mat.front);
  m.userData.front = mat.front; m.userData.back = mat.back; m.userData.gem = true;
  m.layers.enable(1); m.frustumCulled = false; // shards fly outside the bounds
  return m;
}
