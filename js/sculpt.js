/* Realistic teeth, sculpted in code. Each tooth is a signed-distance model (smooth-blended
   ellipsoids and tapered capsules for cusps, fissures and roots) turned into a mesh with marching
   cubes; normals come straight from the distance field so the surface shades smoothly. The enamel
   material is three's physical material with a few extra terms: plaque that polishes away, a
   dissolve, a scan hologram and a toothache glow. */
import * as THREE from 'three';
import { edgeTable, triTable } from 'three/addons/objects/MarchingCubes.js';

/* ---------- distance-field toolkit ---------- */
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ss = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => { const dx = (x - cx) / rx, dy = (y - cy) / ry, dz = (z - cz) / rz; return (Math.sqrt(dx * dx + dy * dy + dz * dz) - 1) * Math.min(rx, ry, rz); };
const sup = (x, y, z, cx, cy, cz, rx, ry, rz, n) => { const dx = Math.abs((x - cx) / rx), dy = Math.abs((y - cy) / ry), dz = Math.abs((z - cz) / rz); return (Math.pow(Math.pow(dx, n) + Math.pow(dy, n) + Math.pow(dz, n), 1 / n) - 1) * Math.min(rx, ry, rz); };
/* tapered capsule from a (radius ra) to b (radius rb); zs > 1 widens it along z (roots are oval) */
const cap = (x, y, z, ax, ay, az, bx, by, bz, ra, rb, zs = 1) => {
  z /= zs; az /= zs; bz /= zs;
  const px = x - ax, py = y - ay, pz = z - az, vx = bx - ax, vy = by - ay, vz = bz - az;
  const h = clamp01((px * vx + py * vy + pz * vz) / (vx * vx + vy * vy + vz * vz));
  const dx = px - vx * h, dy = py - vy * h, dz = pz - vz * h;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - lerp(ra, rb, h);
};

/* ---------- marching cubes ---------- */
const CORNER = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
const EDGE = [[0, 0, 0, 0], [1, 0, 0, 1], [0, 1, 0, 0], [0, 0, 0, 1], [0, 0, 1, 0], [1, 0, 1, 1], [0, 1, 1, 0], [0, 0, 1, 1], [0, 0, 0, 2], [1, 0, 0, 2], [1, 1, 0, 2], [0, 1, 0, 2]];

export function polygonize(sdf, bmin, bmax, h, paint) {
  const nx = Math.ceil((bmax[0] - bmin[0]) / h) + 1, ny = Math.ceil((bmax[1] - bmin[1]) / h) + 1, nz = Math.ceil((bmax[2] - bmin[2]) / h) + 1;
  const f = new Float32Array(nx * ny * nz); const yd = nx, zd = nx * ny;
  for (let iz = 0, q = 0; iz < nz; iz++) for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) f[q++] = sdf(bmin[0] + ix * h, bmin[1] + iy * h, bmin[2] + iz * h);
  const pos = [], idx = [], cache = new Map();
  const vtx = (ix, iy, iz, axis) => {
    const q = ix + iy * yd + iz * zd, key = q * 3 + axis; let v = cache.get(key); if (v !== undefined) return v;
    const a = f[q], b = f[q + (axis === 0 ? 1 : axis === 1 ? yd : zd)], t = a / (a - b);
    pos.push(bmin[0] + (ix + (axis === 0 ? t : 0)) * h, bmin[1] + (iy + (axis === 1 ? t : 0)) * h, bmin[2] + (iz + (axis === 2 ? t : 0)) * h);
    v = pos.length / 3 - 1; cache.set(key, v); return v;
  };
  for (let iz = 0; iz < nz - 1; iz++) for (let iy = 0; iy < ny - 1; iy++) for (let ix = 0; ix < nx - 1; ix++) {
    const q = ix + iy * yd + iz * zd; let cube = 0;
    for (let c = 0; c < 8; c++) if (f[q + CORNER[c][0] + CORNER[c][1] * yd + CORNER[c][2] * zd] < 0) cube |= 1 << c;
    if (!edgeTable[cube]) continue;
    for (let i = cube * 16; triTable[i] !== -1; i += 3) {
      for (let j = 0; j < 3; j++) { const e = EDGE[triTable[i + j]]; idx.push(vtx(ix + e[0], iy + e[1], iz + e[2], e[3])); }
    }
  }
  const n = pos.length / 3, nor = new Float32Array(n * 3), col = new Float32Array(n * 3), en = new Float32Array(n), e = h * 0.5, out = { r: 1, g: 1, b: 1, enamel: 1 };
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    let gx = sdf(x + e, y, z) - sdf(x - e, y, z), gy = sdf(x, y + e, z) - sdf(x, y - e, z), gz = sdf(x, y, z + e) - sdf(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
    nor[i * 3] = gx; nor[i * 3 + 1] = gy; nor[i * 3 + 2] = gz;
    if (paint) { paint(x, y, z, out); col[i * 3] = out.r; col[i * 3 + 1] = out.g; col[i * 3 + 2] = out.b; en[i] = out.enamel; } else { col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 1; en[i] = 1; }
  }
  // make the winding agree with the outward normals
  let agree = 0;
  for (let i = 0; i < idx.length && i < 3000; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    agree += (uy * vz - uz * vy) * nor[a] + (uz * vx - ux * vz) * nor[a + 1] + (ux * vy - uy * vx) * nor[a + 2];
  }
  if (agree < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aEnamel', new THREE.BufferAttribute(en, 1));
  g.setIndex(idx); g.computeBoundingSphere();
  return g;
}

/* ---------- colours (authored in sRGB, stored linear) ---------- */
const C = (r, g, b) => { const c = new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace); return [c.r, c.g, c.b]; };
const ENAMEL = C(0.925, 0.905, 0.855), CERVICAL = C(0.905, 0.845, 0.71), CUSP = C(0.90, 0.925, 0.94), STAIN = C(0.62, 0.50, 0.36);
const CEMENTUM = C(0.875, 0.79, 0.635), APEX = C(0.79, 0.68, 0.52), DENTIN = C(0.95, 0.83, 0.60), CERAMIC_IN = C(0.84, 0.86, 0.87);
const mix3 = (o, a, b, t) => { o.r = lerp(a[0], b[0], t); o.g = lerp(a[1], b[1], t); o.b = lerp(a[2], b[2], t); };
const tint = (o, b, t) => { o.r = lerp(o.r, b[0], t); o.g = lerp(o.g, b[1], t); o.b = lerp(o.b, b[2], t); };

/* ---------- the molar (a lower first molar: four cusps, two roots) ---------- */
function fissures(x, y, z) {
  let g = cap(x, y, z, -0.66, 1.05, 0.0, 0.66, 1.05, 0.0, 0.125, 0.125);                 // central groove, mesial → distal
  g = Math.min(g, cap(x, y, z, 0.02, 1.05, -0.56, 0.02, 1.05, 0.56, 0.11, 0.11));    // buccal ↔ lingual groove
  g = Math.min(g, ell(x, y, z, 0.0, 1.0, 0.0, 0.27, 0.22, 0.23));                        // central fossa
  g = Math.min(g, cap(x, y, z, 0.02, 1.0, 0.34, 0.02, 0.36, 0.82, 0.085, 0.035));       // buccal groove running down the side
  g = Math.min(g, cap(x, y, z, 0.02, 0.98, -0.34, 0.02, 0.60, -0.78, 0.055, 0.025));
  g = Math.min(g, ell(x, y, z, -0.62, 1.0, 0.0, 0.13, 0.12, 0.2));                      // marginal pits
  return Math.min(g, ell(x, y, z, 0.62, 1.0, 0.0, 0.13, 0.12, 0.2));
}
function molarSDF(x, y, z) {
  x += 0.028 * Math.sin(y * 2.1 + 0.5); z += 0.022 * Math.sin(x * 2.3 + 0.2);        // nothing in a mouth is perfectly symmetric
  const tp = 1 + 0.2 * ss(0.4, -0.38, y);                                             // the crown narrows towards the neck
  let d = sup(x * tp, y, z * tp, 0, 0.31, 0, 0.98, 0.58, 0.73, 2.4) / tp;
  d = smin(d, ell(x, y, z, -0.48, 0.74, 0.35, 0.39, 0.42, 0.33), 0.11);
  d = smin(d, ell(x, y, z, 0.46, 0.72, 0.36, 0.37, 0.40, 0.32), 0.11);
  d = smin(d, ell(x, y, z, -0.47, 0.70, -0.34, 0.38, 0.40, 0.32), 0.11);
  d = smin(d, ell(x, y, z, 0.47, 0.68, -0.33, 0.36, 0.39, 0.31), 0.11);
  d = smax(d, -fissures(x, y, z), 0.09);
  // root trunk, then mesial and distal roots, each gently curved
  let r = ell(x, y, z, 0, -0.42, 0, 0.75, 0.40, 0.56);
  let m = smin(cap(x, y, z, -0.40, -0.48, 0, -0.47, -1.22, 0, 0.33, 0.215, 1.38), cap(x, y, z, -0.47, -1.22, 0, -0.39, -1.84, 0.02, 0.215, 0.07, 1.38), 0.08);
  let s = smin(cap(x, y, z, 0.40, -0.48, 0, 0.49, -1.16, 0, 0.31, 0.195, 1.26), cap(x, y, z, 0.49, -1.16, 0, 0.47, -1.72, -0.02, 0.195, 0.06, 1.26), 0.08);
  r = smin(r, m, 0.12); r = smin(r, s, 0.12);
  return smin(d, r, 0.11);
}
const MARGIN = -0.10;
const stumpSDF = (x, y, z) => sup(x, y, z, 0, 0.20, 0, 0.63, 0.52, 0.43, 2.4);
const prepSDF = (x, y, z) => smax(molarSDF(x, y, z), smin(y - MARGIN, stumpSDF(x, y, z), 0.05), 0.03);
const crownSDF = (x, y, z) => Math.max(smax(molarSDF(x, y, z), MARGIN - y, 0.02), -(stumpSDF(x, y, z) - 0.025));

function paintMolar(x, y, z, o) {
  const cej = -0.30 + 0.05 * Math.cos(2 * Math.atan2(z, x));           // the enamel line dips and rises around the tooth
  const e = ss(cej - 0.09, cej + 0.07, y);
  mix3(o, CERVICAL, ENAMEL, ss(-0.25, 0.45, y)); tint(o, CUSP, ss(0.78, 1.08, y) * 0.8);
  tint(o, STAIN, ss(0.13, -0.02, fissures(x, y, z)) * 0.7 * ss(0.5, 0.9, y));
  if (e < 1) { const root = [0, 0, 0]; const t = ss(-0.5, -1.8, y); root[0] = lerp(CEMENTUM[0], APEX[0], t); root[1] = lerp(CEMENTUM[1], APEX[1], t); root[2] = lerp(CEMENTUM[2], APEX[2], t); o.r = lerp(root[0], o.r, e); o.g = lerp(root[1], o.g, e); o.b = lerp(root[2], o.b, e); }
  const furcation = ss(0.3, 0.0, Math.abs(x)) * ss(-0.55, -0.85, y) * ss(-1.6, -0.9, y) * 0.3;
  o.r *= 1 - furcation; o.g *= 1 - furcation; o.b *= 1 - furcation;
  o.enamel = e;
}
function paintPrep(x, y, z, o) { paintMolar(x, y, z, o); if (molarSDF(x, y, z) < -0.015) { tint(o, DENTIN, 1); o.enamel = 0.35; } }
function paintCrown(x, y, z, o) { paintMolar(x, y, z, o); o.enamel = 1; if (molarSDF(x, y, z) < -0.015) { tint(o, CERAMIC_IN, 1); o.enamel = 0.3; } }

export function sculptMolar(quality = 1) {
  const h = 0.027 / quality;
  return {
    whole: polygonize(molarSDF, [-1.14, -2.0, -0.9], [1.14, 1.24, 0.9], h, paintMolar),
    prep: polygonize(prepSDF, [-1.14, -2.0, -0.9], [1.14, 0.84, 0.9], h, paintPrep),
    crown: polygonize(crownSDF, [-1.14, MARGIN - 0.1, -0.9], [1.14, 1.24, 0.9], h, paintCrown),
  };
}

/* ---------- the teeth of the smile arch (unit tooth: 1 wide, 1 tall, 1 deep, gum line at y = 0) ---------- */
function unitTooth(type) {
  const neck = (x, y, z, r0, r1) => cap(x, y, z, 0, 0.18, 0, 0, -0.55, 0, r0, r1);
  if (type === 'incisor') return (x, y, z) => {
    const zs = lerp(1.0, 0.34, ss(0.12, 0.98, y));
    let d = sup(x, y, z / zs, 0, 0.46, 0, 0.5, 0.57, 0.5, 2.7) * zs;
    d = smax(d, y - 1.0, 0.05);
    d = smax(d, -ell(x, y, z, 0, 0.6, -0.66, 0.4, 0.34, 0.42), 0.09);
    return smin(d, neck(x, y, z, 0.34, 0.22), 0.1);
  };
  if (type === 'canine') return (x, y, z) => {
    const zs = lerp(1.0, 0.62, ss(0.3, 1.0, y));
    let d = ell(x, y, z / zs, 0, 0.42, 0, 0.5, 0.52, 0.5) * zs;
    d = smin(d, cap(x, y, z, 0, 0.5, 0.03, 0, 0.86, 0.03, 0.42, 0.17), 0.12);
    d = smax(d, -ell(x, y, z, 0, 0.62, -0.7, 0.36, 0.3, 0.4), 0.08);
    return smin(d, neck(x, y, z, 0.37, 0.24), 0.1);
  };
  if (type === 'premolar') return (x, y, z) => {
    let d = sup(x, y, z, 0, 0.40, 0, 0.5, 0.46, 0.5, 2.4);
    d = smin(d, ell(x, y, z, 0, 0.80, 0.22, 0.37, 0.24, 0.26), 0.1);
    d = smin(d, ell(x, y, z, 0, 0.74, -0.25, 0.33, 0.2, 0.24), 0.1);
    d = smax(d, -cap(x, y, z, -0.38, 0.93, -0.02, 0.38, 0.93, -0.02, 0.075, 0.075), 0.07);
    return smin(d, neck(x, y, z, 0.4, 0.26), 0.1);
  };
  return (x, y, z) => {
    let d = sup(x, y, z, 0, 0.40, 0, 0.5, 0.44, 0.5, 2.6);
    for (const [cx, cz, hh] of [[-0.24, 0.24, 0.8], [0.24, 0.25, 0.78], [-0.24, -0.24, 0.77], [0.24, -0.23, 0.76]]) d = smin(d, ell(x, y, z, cx, hh, cz, 0.26, 0.24, 0.26), 0.1);
    let g = Math.min(cap(x, y, z, -0.42, 0.98, 0, 0.42, 0.98, 0, 0.07, 0.07), cap(x, y, z, 0, 0.98, -0.42, 0, 0.98, 0.42, 0.06, 0.06));
    g = Math.min(g, ell(x, y, z, 0, 0.96, 0, 0.14, 0.12, 0.13));
    d = smax(d, -g, 0.08);
    return smin(d, neck(x, y, z, 0.43, 0.3), 0.1);
  };
}
export function sculptArchTooth(type, w, h, d, quality = 1) {
  const u = unitTooth(type), k = Math.min(w, h, d);
  const sdf = (x, y, z) => u(x / w, y / h, z / d) * k;
  const grooved = type === 'molar' || type === 'premolar';
  const paint = (x, y, z, o) => {
    const Y = y / h; mix3(o, CERVICAL, ENAMEL, ss(0.0, 0.5, Y)); tint(o, CUSP, ss(0.8, 1.0, Y) * 0.7);
    if (grooved) tint(o, STAIN, ss(0.97, 0.9, Y) * 0 + ss(0.06, 0.0, Math.min(Math.abs(x / w), Math.abs(z / d))) * ss(0.82, 0.95, Y) * 0.35);
    o.enamel = 1;
  };
  return polygonize(sdf, [-w * 0.62, -h * 0.5, -d * 0.66], [w * 0.62, h * 1.1, d * 0.66], Math.max(w, h, d) / (30 * quality), paint);
}

/* ---------- enamel material ---------- */
const NOISE = /* glsl */`
float hgHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hgNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hgHash(i), hgHash(i + vec3(1,0,0)), f.x), mix(hgHash(i + vec3(0,1,0)), hgHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hgHash(i + vec3(0,0,1)), hgHash(i + vec3(1,0,1)), f.x), mix(hgHash(i + vec3(0,1,1)), hgHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float hgFbm(vec3 p){ return hgNoise(p) * 0.6 + hgNoise(p * 2.3 + 4.1) * 0.28 + hgNoise(p * 5.1 + 9.7) * 0.12; }`;

export function toothMaterial(shared, opts = {}) {
  const u = {
    uTime: shared.uTime, uMood: shared.uMood,
    uPlaque: { value: 0 }, uSweepY: { value: 9 }, uSweepGlow: { value: 0 }, uDissolve: opts.uDissolve || { value: 0 },
    uHolo: { value: 0 }, uAche: { value: 0 }, uEnamelMin: { value: opts.enamelMin ?? 0 }, uRough: { value: opts.rootRoughness ?? 0.62 },
  };
  const mat = new THREE.MeshPhysicalMaterial({
    vertexColors: opts.vertexColors !== false, color: opts.color ?? 0xffffff, roughness: opts.roughness ?? 0.17, metalness: 0,
    clearcoat: opts.clearcoat ?? 0.7, clearcoatRoughness: 0.14, ior: 1.62, specularIntensity: 0.85,
    envMapIntensity: opts.env ?? 0.55,
  });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aEnamel; varying float vEnamel; varying vec3 vObjPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjPos = position; vEnamel = aEnamel;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime, uPlaque, uSweepY, uSweepGlow, uDissolve, uHolo, uAche, uEnamelMin, uRough; uniform vec3 uMood;
        varying float vEnamel; varying vec3 vObjPos; ${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float hgEn = max(vEnamel, uEnamelMin);
        float hgCut = uDissolve * 1.16 - 0.08; float hgDn = hgFbm(vObjPos * 3.4);
        if (uDissolve > 0.001 && hgDn < hgCut) discard;
        // plaque and tartar: heaviest along the gum line and in the grooves, wiped away above the polishing ring
        float hgBelow = 1.0 - smoothstep(uSweepY - 0.03, uSweepY + 0.03, vObjPos.y);
        float hgZone = smoothstep(-0.75, -0.2, vObjPos.y) * (1.0 - smoothstep(0.35, 0.95, vObjPos.y)) + 0.55 * smoothstep(0.82, 1.0, vObjPos.y);
        float hgPl = uPlaque * hgBelow * clamp(hgZone * 0.75 + 0.2, 0.0, 1.0) * smoothstep(0.30, 0.62, hgFbm(vObjPos * 5.5 + 3.0) + hgZone * 0.22);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.50, 0.36, 0.12) * (0.75 + 0.5 * hgNoise(vObjPos * 22.0)), hgPl * 0.9);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(uRough, roughnessFactor, hgEn);
        roughnessFactor = mix(roughnessFactor + (hgNoise(vObjPos * 40.0) - 0.5) * 0.05 * (1.0 - hgEn), 0.92, hgPl);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat *= hgEn * (1.0 - hgPl);
        #endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float hgRing = (vObjPos.y - uSweepY) / 0.03;
        totalEmissiveRadiance += uMood * 3.2 * exp(-hgRing * hgRing) * uSweepGlow;
        if (uDissolve > 0.001) totalEmissiveRadiance += uMood * 5.0 * smoothstep(0.05, 0.0, hgDn - hgCut);
        vec3 hgA = vObjPos - vec3(0.42, 0.55, 0.56);
        totalEmissiveRadiance += vec3(1.0, 0.16, 0.1) * uAche * exp(-dot(hgA, hgA) / 0.07) * (0.55 + 0.45 * sin(uTime * 5.0));`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        if (uHolo > 0.001) {
          float hgF = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 1.6);
          float hgY = vObjPos.y * 16.0; float hgLine = 1.0 - smoothstep(0.0, fwidth(hgY) * 1.6, abs(fract(hgY) - 0.5));
          float hgAng = atan(vObjPos.z, vObjPos.x) * 5.1; float hgMer = 1.0 - smoothstep(0.0, fwidth(hgAng) * 1.6, abs(fract(hgAng) - 0.5));
          float hgScan = exp(-pow((fract(vObjPos.y * 0.45 - uTime * 0.35) - 0.5) / 0.06, 2.0));
          vec3 hgCol = uMood * (hgF * 1.6 + (hgLine + hgMer * 0.6) * 1.5 + hgScan * 2.2 + 0.05);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, hgCol, uHolo);
        }`);
  };
  mat.customProgramCacheKey = () => 'hg-tooth';
  mat.userData.u = u;
  return mat;
}
