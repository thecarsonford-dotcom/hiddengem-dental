/* The scroll story. `c` runs 0 → C_MAX: 0 is the hero, 1…6 are the service chapters.
   Every pose is a pure function of `c`, so scrolling backwards just works. */
import * as THREE from 'three';
import { mulberry, buildShell, archLayout, buildBand, buildScrew, buildAbutment, gemMaterial, gemMesh } from './tooth.js';
import { sculptMolar, sculptArchTooth, toothMaterial } from './sculpt.js';

export const C_MAX = 6.42;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ss = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const bump = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
const TAU = Math.PI * 2;

const MOODS = [[0.10, 0.72, 0.82], [0.14, 0.82, 0.78], [0.42, 0.74, 1.0], [0.36, 0.56, 0.95], [0.16, 0.86, 0.66], [0.50, 0.86, 0.84], [1.0, 0.40, 0.34]];
/* camera per chapter: position, look-at, and how wide the subject is (so phones pull back far enough) */
const CAMS = [
  { p: [0.0, 0.25, 9.4], t: [0, 0.0, 0], fit: 3.0, tall: 3.5 },
  { p: [1.5, 0.75, 8.4], t: [0, 0.0, 0], fit: 3.3, tall: 3.5 },
  { p: [-1.6, 2.6, 9.6], t: [0, 0.6, 0], fit: 3.4, tall: 4.3 },
  { p: [0.5, 0.2, 10.4], t: [0, 0.12, 0], fit: 3.9, tall: 4.7 },
  { p: [0.0, 3.3, 7.9], t: [0, 0.05, 0.15], fit: 4.6, tall: 2.6 },
  { p: [0.0, 1.7, 7.0], t: [0, 0.14, 0.35], fit: 4.4, tall: 2.4 },
  { p: [0.0, 0.2, 9.8], t: [0, 0.0, 0], fit: 3.1, tall: 3.5 },
];

export function createStory(stage, { reduced, lowPower }) {
  const { scene, camera, shared, renderer } = stage; const rnd = mulberry(20170);
  const world = new THREE.Group(); scene.add(world);

  /* ---- light: a warm key with soft shadows, a cool fill, and a teal rim from behind ---- */
  const key = new THREE.DirectionalLight(0xfff4e8, 1.05); key.position.set(-3.6, 6.2, 6.4);
  const fill = new THREE.DirectionalLight(0xdcefff, 0.35); fill.position.set(5.5, -0.5, 4.5);
  const rim = new THREE.DirectionalLight(0x8be9f2, 1.25); rim.position.set(4.2, 2.6, -6.5);
  scene.add(key, key.target, fill, rim);
  if (!lowPower) {
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 6; key.shadow.bias = -0.0012; key.shadow.normalBias = 0.075;
    const sc = key.shadow.camera; sc.left = sc.bottom = -2.9; sc.right = sc.top = 2.9; sc.near = 2; sc.far = 22; sc.updateProjectionMatrix();
  }
  const lit = (m) => { m.castShadow = m.receiveShadow = true; return m; };

  /* ---- the tooth ---- */
  const tooth = new THREE.Group(); tooth.position.y = 0.36; world.add(tooth);
  const M = sculptMolar(lowPower ? 0.78 : 1);
  const matWhole = toothMaterial(shared), matPrep = toothMaterial(shared), matCrown = toothMaterial(shared);
  const whole = lit(new THREE.Mesh(M.whole, matWhole)), prep = lit(new THREE.Mesh(M.prep, matPrep)), crown = lit(new THREE.Mesh(M.crown, matCrown));
  prep.visible = crown.visible = false;
  const body = new THREE.Group(); body.add(whole, prep, crown); tooth.add(body);

  /* the crystal shell the tooth is hidden in when the page opens (the logo, in 3D) */
  const shell = new THREE.Group(); shell.scale.setScalar(1.1); tooth.add(shell);
  const G = buildShell(rnd); const gemA = gemMaterial(shared, { uSpread: 3.2 }), gemB = gemMaterial(shared, { uSpread: 2.6 });
  for (const [geo, mat] of [[G.crownL, gemA], [G.crownR, gemA], [G.rootL, gemB], [G.rootR, gemB]]) { const m = gemMesh(geo, mat); shell.add(m); stage.registerGem(m); }

  /* polishing ring */
  const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.6, 1.8), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.34, 0.011, 8, 120), ringMat); ring.rotation.x = Math.PI / 2; ring.visible = false;
  const discMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.04, 0.34, 0.4), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  ring.add(new THREE.Mesh(new THREE.RingGeometry(0.2, 1.34, 96), discMat));
  tooth.add(ring);

  /* ---- implant ---- */
  const implant = new THREE.Group(); implant.visible = false; tooth.add(implant);
  const screw = lit(new THREE.Mesh(buildScrew(), new THREE.MeshStandardMaterial({ color: 0xbfc8d2, metalness: 1, roughness: 0.3, envMapIntensity: 1.25 })));
  const abut = lit(new THREE.Mesh(buildAbutment(), new THREE.MeshStandardMaterial({ color: 0xe3c68c, metalness: 1, roughness: 0.24, envMapIntensity: 1.3 })));
  implant.add(screw, abut);
  const SEAT = -0.2; // where the implant platform sits, just under the crown margin

  /* ---- the smile arch: sculpted teeth in gums ---- */
  const arch = new THREE.Group(); arch.visible = false; world.add(arch);
  const archDis = { value: 1 };
  const slots = archLayout(rnd), geos = [];
  const STAINED = new THREE.Color().setRGB(0.985, 0.90, 0.70, THREE.SRGBColorSpace), BRIGHT = new THREE.Color(1, 1, 1);
  const teeth = slots.map((T) => {
    geos[T.spec] ||= sculptArchTooth(T.type, T.w, T.h, T.d, lowPower ? 0.8 : 1);
    const mat = toothMaterial(shared, { uDissolve: archDis, roughness: 0.2, color: STAINED });
    const m = lit(new THREE.Mesh(geos[T.spec], mat)); m.position.copy(T.pos); m.rotation.order = 'YXZ'; m.rotation.y = T.yaw; arch.add(m);
    return { ...T, mesh: m, mat };
  });
  const wide = (a) => lerp(0.68, 1.18, ss(0.35, 1.15, a));
  const papilla = (th) => { // gums rise between the teeth and dip at each neck
    let best = 9; for (const T of slots) best = Math.min(best, Math.abs(th - T.theta) / T.half);
    return best > 1.25 ? 0 : ss(0.5, 1.0, best) * 0.08 - (1 - ss(0, 0.7, best)) * 0.012;
  };
  const gumMat = toothMaterial(shared, { uDissolve: archDis, vertexColors: false, color: new THREE.Color().setRGB(0.90, 0.47, 0.50, THREE.SRGBColorSpace), enamelMin: 1, roughness: 0.36, clearcoat: 0.55 });
  gumMat.side = THREE.DoubleSide;
  const gum = new THREE.Mesh(buildBand(
    [[0.30, -0.62, 0], [0.37, -0.5, 0], [0.385, -0.3, 0], [0.35, -0.13, 0.2], [0.285, -0.02, 1], [0.15, 0.03, 0.7], [-0.15, 0.03, 0.7], [-0.285, -0.02, 1], [-0.35, -0.13, 0.2], [-0.385, -0.3, 0], [-0.37, -0.5, 0], [-0.30, -0.62, 0], [0.30, -0.62, 0]],
    { widthAt: wide, liftAt: papilla, steps: 260, ext: 0.13, caps: true }), gumMat);
  gum.receiveShadow = true; arch.add(gum);
  const trayMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, thickness: 0.08, roughness: 0.06, ior: 1.5, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.3, attenuationColor: new THREE.Color(0.85, 0.97, 1.0), attenuationDistance: 0.6 });
  const tray = new THREE.Mesh(
    buildBand([[0.225, -0.02], [0.245, 0.2], [0.225, 0.48], [0.125, 0.615], [-0.125, 0.615], [-0.225, 0.48], [-0.245, 0.2], [-0.225, -0.02]], { widthAt: wide, heightAt: (a) => lerp(1.05, 0.76, ss(0.3, 1.2, a)), ext: 0.05, steps: 140 }), trayMat);
  tray.visible = false; arch.add(tray);

  /* ---- callouts: a point on an object + a label side; main.js positions the DOM ---- */
  const P = (x, y, z) => new THREE.Vector3(x, y, z);
  const callouts = [
    { k: 1, id: 'plaque', obj: whole, at: P(-0.78, -0.05, 0.5), side: -1, from: 0.14, to: 0.46 },
    { k: 1, id: 'polished', obj: whole, at: P(0.8, 0.55, 0.5), side: 1, from: 0.62, to: 0.94 },
    { k: 2, id: 'cerec', obj: crown, at: P(0.72, 0.6, 0.45), side: 1, from: 0.3, to: 0.72 },
    { k: 2, id: 'prep', obj: prep, at: P(-0.5, 0.3, 0.32), side: -1, from: 0.26, to: 0.72 },
    { k: 3, id: 'crown', obj: crown, at: P(0.78, 0.5, 0.45), side: 1, from: 0.16, to: 0.97 },
    { k: 3, id: 'abutment', obj: abut, at: P(-0.17, 0.26, 0.1), side: -1, from: 0.2, to: 0.6 },
    { k: 3, id: 'implant', obj: screw, at: P(0.22, -0.7, 0.1), side: 1, from: 0.24, to: 0.97 },
    { k: 4, id: 'aligner', obj: tray, at: P(1.42, 0.5, 0.2), side: 1, from: 0.3, to: 0.94 },
    { k: 5, id: 'shade', obj: arch, at: P(-1.32, 0.4, 0.55), side: -1, from: 0.28, to: 0.9 },
  ].map((c) => ({ ...c, x: 0, y: 0, a: 0, w: new THREE.Vector3() }));

  const S = { yaw: 0.5, introT: 0, readout: { k: 0, title: '', value: '', bar: 0 }, glow: new THREE.Vector2(0.5, 0.5) };
  const tmpP = new THREE.Vector3(), tmpT = new THREE.Vector3(), tmpV = new THREE.Vector3(), mood = new THREE.Color();
  const nearest = (target, cur) => target + Math.round((cur - target) / TAU) * TAU;

  function update(c, time, dt, { px, py, heroTop = 0.46, railTop = 0.52, bar = 0.08 }) {
    const { W, H } = stage.size(); const aspect = W / H; const portrait = aspect < 0.9;
    const u = (k) => clamp01(c - (k - 0.5));
    const u1 = u(1), u2 = u(2), u3 = u(3), u4 = u(4), u5 = u(5);
    shared.uTime.value = time;

    /* mood */
    const mi = Math.min(5, Math.floor(c)), mf = ss(0.3, 0.7, c - mi), A = MOODS[mi], B = MOODS[mi + 1];
    mood.setRGB(lerp(A[0], B[0], mf), lerp(A[1], B[1], mf), lerp(A[2], B[2], mf)); shared.uMood.value.copy(mood);

    /* opening: the crystal breaks away and the tooth it was hiding is left turning in the light */
    const open = ss(0.16, 0.96, S.introT);
    shell.visible = S.introT < 0.999; stage.setGem(shell.visible);
    gemA.u.uExplode.value = gemB.u.uExplode.value = open;
    body.scale.setScalar(lerp(0.9, 1, ss(0.16, 0.7, S.introT)));

    /* who is on stage */
    const toArch = ss(3.5, 3.9, c), backHome = ss(5.52, 5.95, c);
    const toothGone = toArch - backHome;
    const archHere = ss(3.62, 4.02, c) - ss(5.48, 5.86, c);
    const implantOn = ss(0.04, 0.24, u3) * (1 - ss(5.0, 5.3, c));
    const rootsGone = ss(0.02, 0.26, u3) * (1 - ss(5.0, 5.3, c));
    const split = c > 1.52 && c < 5.45;                    // crown and prepared tooth as separate pieces
    whole.visible = !split && toothGone < 0.999;
    prep.visible = split && Math.max(rootsGone, toothGone) < 0.999;
    crown.visible = split && toothGone < 0.999;
    matWhole.userData.u.uDissolve.value = matCrown.userData.u.uDissolve.value = toothGone;
    matPrep.userData.u.uDissolve.value = Math.max(rootsGone, toothGone);

    /* 1 · exams & cleanings: plaque builds, the ring polishes it away */
    const sweep = ss(0.3, 0.8, u1); const sweepY = lerp(1.35, -2.1, sweep);
    const sweepGlow = ss(0.26, 0.32, u1) * (1 - ss(0.78, 0.84, u1));
    const wu = matWhole.userData.u;
    wu.uPlaque.value = ss(0.02, 0.22, u1) * (1 - ss(0.96, 1.0, u1)); wu.uSweepY.value = sweepY; wu.uSweepGlow.value = sweepGlow;
    ring.visible = sweepGlow > 0.01; ring.position.y = sweepY; ringMat.opacity = sweepGlow; discMat.opacity = sweepGlow * 0.5;
    const rs = 0.6 + 0.4 * ss(-1.9, 0.2, sweepY) - 0.1 * ss(0.6, 1.3, sweepY); ring.scale.set(rs, rs, 1);

    /* 2 · same-day crown: the old crown comes off, the new one is scanned, milled and seated */
    const lift = ss(0.1, 0.34, u2) - ss(0.7, 0.9, u2);
    matCrown.userData.u.uHolo.value = ss(0.3, 0.42, u2) - ss(0.56, 0.68, u2);
    const flash = u2 > 0 && u2 < 1 ? bump(u2, 0.915, 0.03) : 0;
    matCrown.emissive.setRGB(mood.r, mood.g, mood.b); matCrown.emissiveIntensity = flash * 0.5;

    /* 3 · implant: the roots go, then implant, abutment and crown come together */
    const spread = ss(0.04, 0.3, u3) - ss(0.52, 0.88, u3);
    crown.position.y = lift * 0.85 + spread * 0.7;
    crown.rotation.y = ss(0.28, 0.72, u2) * TAU;
    const iv = implantOn * (1 - toArch); implant.visible = iv > 0.002; implant.scale.setScalar(Math.max(0.001, iv));
    abut.position.y = SEAT + spread * 0.12;
    screw.position.y = SEAT - spread * 0.5;
    screw.rotation.y = (1 - ss(0.52, 0.88, u3)) * Math.PI * 5;
    tooth.visible = toothGone < 0.999 || implant.visible;

    /* 4 · orthodontics: crooked teeth, the aligner drops on, they line up */
    arch.visible = archHere > 0.002; archDis.value = 1 - archHere; arch.position.y = -0.18 - (1 - archHere) * 0.3;
    const alignRaw = ss(0.42, 0.88, u4);
    const white = ss(0.3, 0.78, u5), sweepX = lerp(-2.4, 2.4, white);
    for (const T of teeth) {
      const k = 1 - ss(T.index * 0.06, 0.58 + T.index * 0.06, alignRaw); const m = T.mesh, q = T.crook;
      m.position.set(T.pos.x + T.n.x * q.out * k, q.up * k, T.pos.z + T.n.z * q.out * k);
      m.rotation.set(q.tilt * k, T.yaw + q.yaw * k, q.roll * k);
      /* 5 · whitening: a band of light crosses the smile, shade by shade */
      T.mat.color.lerpColors(STAINED, BRIGHT, ss(-0.35, 0.35, sweepX - T.pos.x));
    }
    const trayOn = ss(0.2, 0.42, u4), trayOff = ss(0.04, 0.24, u5);
    tray.visible = archHere > 0.5 && trayOn > 0.001 && trayOff < 0.999;
    tray.position.y = (1 - trayOn) * 1.6 + trayOff * 1.8;

    /* 6 · emergency */
    wu.uAche.value = ss(5.85, 6.05, c);

    /* motion: the tooth turns on its own in the hero and while it is polished; it holds still for the close-ups */
    const spinW = (1 - ss(1.5, 1.85, c)) + ss(5.7, 6.0, c);
    const calm = reduced ? 0 : 1;
    S.yaw += dt * 0.32 * spinW * calm;
    const holdYaw = lerp(0.5, -0.32, ss(2.4, 2.8, c)) + Math.sin(time * 0.5) * 0.1 * calm + px * 0.25;
    S.yaw += (nearest(holdYaw, S.yaw) - S.yaw) * (1 - spinW) * (1 - Math.exp(-dt * 4.5));
    tooth.rotation.set(0.07 + py * 0.06, S.yaw, Math.sin(time * 0.43) * 0.025 * calm);
    world.position.y = Math.sin(time * 0.8) * 0.035 * calm;
    arch.rotation.set(0, Math.sin(time * 0.35) * 0.13 * calm + px * 0.18, 0);

    /* camera */
    const ci = Math.min(5, Math.floor(c)), cf = ss(0.2, 0.8, c - ci), K0 = CAMS[ci], K1 = CAMS[ci + 1];
    tmpP.set(lerp(K0.p[0], K1.p[0], cf), lerp(K0.p[1], K1.p[1], cf), lerp(K0.p[2], K1.p[2], cf));
    tmpT.set(lerp(K0.t[0], K1.t[0], cf), lerp(K0.t[1], K1.t[1], cf), lerp(K0.t[2], K1.t[2], cf));
    const fit = lerp(K0.fit, K1.fit, cf), tall = lerp(K0.tall, K1.tall, cf), tanF = 2 * Math.tan((camera.fov * Math.PI) / 360);
    tmpV.copy(tmpP).sub(tmpT); const dist = tmpV.length();
    // portrait: the subject lives in the band between the top bar and the copy below it
    const toChap = ss(0.2, 0.7, c), bandBot = lerp(heroTop, railTop, toChap);
    const band = Math.min(0.6, Math.max(0.16, bandBot - bar - 0.035));
    const need = Math.max(fit / (tanF * aspect), tall / (tanF * (portrait ? band : 0.84)));
    tmpV.multiplyScalar((Math.max(dist, need) / dist) * (1 + Math.pow(1 - S.introT, 3) * 0.3));
    tmpV.applyAxisAngle(THREE.Object3D.DEFAULT_UP, -px * 0.07 * calm);
    tmpV.y += -py * 0.25 * calm;
    camera.position.copy(tmpT).add(tmpV); camera.lookAt(tmpT);

    /* where the subject sits on screen: right of the copy on desktop, above it on phones */
    const sideways = portrait ? 0 : lerp(0.17, 0.12, ss(0.35, 0.8, c)) * (1 - 0.6 * (ss(3.5, 3.9, c) - ss(5.5, 5.9, c)));
    const upward = portrait ? 0.5 - (bar + bandBot) / 2 : lerp(0.0, 0.035, ss(0.3, 0.8, c));
    camera.setViewOffset(W, H, -sideways * W, upward * H, W, H);
    S.glow.set(0.5 + sideways, 0.5 + upward);
    stage.bgU.uGlow.value.copy(S.glow);
    stage.bgU.uShift.value.set(px * 0.012 - c * 0.02, py * 0.01 + c * 0.012);
    stage.bgU.uPulse.value = ss(5.8, 6.05, c);
    stage.dustU.uBoost.value = white * (1 - ss(5.5, 5.8, c)) * 0.9 + sweepGlow * 0.6;

    /* callouts → screen */
    camera.updateMatrixWorld(); world.updateMatrixWorld(true);
    for (const o of callouts) {
      const uk = u(o.k); const a = ss(o.from, o.from + 0.06, uk) * (1 - ss(o.to - 0.05, o.to, uk)) * (uk > 0 && uk < 1 ? 1 : 0);
      o.a = a; if (a < 0.01) continue;
      o.w.copy(o.at); o.obj.localToWorld(o.w); o.w.project(camera);
      o.x = (o.w.x * 0.5 + 0.5) * W; o.y = (-o.w.y * 0.5 + 0.5) * H;
    }

    /* readout */
    const R = S.readout; const k = Math.round(c); R.k = k;
    if (k === 1) { R.title = 'Polish'; R.value = Math.round(sweep * 100) + '%'; R.bar = sweep; }
    else if (k === 2) { const m = ss(0.1, 0.9, u2); R.title = u2 < 0.3 ? 'Preparing' : u2 < 0.46 ? 'Scanning' : u2 < 0.6 ? 'Designing' : u2 < 0.88 ? 'Milling' : 'Seated'; R.value = String(Math.round(m * 58)).padStart(2, '0') + ' min'; R.bar = m; }
    else if (k === 3) { const m = ss(0.1, 0.9, u3); R.title = u3 < 0.3 ? '3D CT planning' : u3 < 0.55 ? 'Guided placement' : u3 < 0.88 ? 'Restoring' : 'Restored'; R.value = u3 < 0.88 ? 'Guided' : 'Complete'; R.bar = m; }
    else if (k === 4) { R.title = 'Alignment'; R.value = Math.round(alignRaw * 100) + '%'; R.bar = alignRaw; }
    else if (k === 5) { R.title = 'Shade'; R.value = ['A3', 'A2', 'A1', 'B1', 'BL1'][Math.min(4, Math.floor(white * 5))]; R.bar = white; }
    else if (k === 6) { R.title = 'Emergency line'; R.value = '24 / 7'; R.bar = 0.5 + 0.5 * Math.sin(time * 3); }
    else { R.title = ''; R.value = ''; R.bar = 0; }
  }

  return { update, callouts, state: S, mood };
}
