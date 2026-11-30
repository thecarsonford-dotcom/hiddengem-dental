/* Boot, scroll → story position, render loop, and the DOM that rides on the 3D (chapters, callouts, readout). */
import { createStage } from './stage.js';
import { createStory, C_MAX } from './story.js';

const html = document.documentElement;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lowPower = matchMedia('(max-width: 760px)').matches || (navigator.hardwareConcurrency || 8) <= 4;
const params = new URLSearchParams(location.search);

const loader = $('#loader'), fill = $('#loader-fill'), pct = $('#loader-pct'), msg = $('#loader-msg');
const setLoad = (p, m) => { if (fill) fill.style.width = p + '%'; if (pct) pct.textContent = p + '%'; if (m && msg) msg.textContent = m; };
/* let the loader repaint between heavy steps; the timeout keeps boot moving in a background tab, where frames don't fire */
const paint = () => new Promise((r) => { requestAnimationFrame(() => setTimeout(r, 0)); setTimeout(r, 150); });
function reveal() { window.__hgBooted = true; loader?.classList.add('done'); html.classList.add('ready'); }

async function boot() {
  const canvas = $('#gl'), stageEl = $('#stage'), journey = $('#journey');
  let stage, story; const T = { start: performance.now() }; window.__hgT = T;
  try {
    if (!document.createElement('canvas').getContext('webgl2')) throw new Error('no webgl2');
    setLoad(20, 'Setting the lights'); await paint();
    stage = createStage({ canvas, lowPower }); T.stage = performance.now() - T.start;
    setLoad(45, 'Sculpting enamel'); await paint();
    story = createStory(stage, { reduced, lowPower }); T.story = performance.now() - T.start;
    setLoad(80, 'Polishing'); await paint();
  } catch (err) {
    console.warn('[hidden gem] 3D unavailable, showing the static page:', err);
    html.classList.add('no-gl'); reveal(); return;
  }

  /* ---- DOM that follows the scene ---- */
  const hero = $('#hero'), chaps = $$('.chap'), dots = $$('#dots button'), readout = $('#readout');
  const roT = $('#ro-title'), roV = $('#ro-value'), roB = $('#ro-bar'), tourBtn = $('#tour');
  const leaders = $('#leaders'); const NS = 'http://www.w3.org/2000/svg';
  const labels = story.callouts.map((o) => {
    const el = $(`.callout[data-id="${o.id}"]`); const line = document.createElementNS(NS, 'line'); const dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('r', '3.5'); leaders.append(line, dot); line.style.opacity = dot.style.opacity = 0;
    return { o, el, line, dot, w: 0 };
  });

  /* on narrow screens the copy sits under the subject: measure how much of the stage it leaves free,
     so the camera can fit the tooth into exactly that band whatever the window's shape */
  let W = 1, H = 1; const lay = { heroTop: 0.46, railTop: 0.52, bar: 0.08 }; const rail = $('#rail'), bar = $('#topbar');
  function measure() {
    let tallest = 0; for (const el of chaps) tallest = Math.max(tallest, el.offsetHeight);
    lay.heroTop = hero.offsetTop / H; lay.railTop = (rail.offsetTop - tallest) / H; lay.bar = bar.offsetHeight / H;
    for (const L of labels) L.w = L.el.offsetWidth;
  }
  function resize() { W = stageEl.clientWidth; H = stageEl.clientHeight; stage.resize(W, H); measure(); }
  new ResizeObserver(resize).observe(stageEl); resize();

  /* ---- scroll ---- */
  const pinned = params.has('c') ? parseFloat(params.get('c')) : null; // ?c=3 holds a frame (for stills)
  let target = 0, c = pinned ?? 0;
  const span = () => journey.offsetHeight - innerHeight;
  function readScroll() { const r = journey.getBoundingClientRect(); target = pinned ?? clamp(-r.top / Math.max(1, span()), 0, 1) * C_MAX; }
  const yFor = (k) => journey.offsetTop + (clamp(k, 0, C_MAX) / C_MAX) * span();
  dots.forEach((b) => b.addEventListener('click', () => { stopTour(); scrollTo({ top: yFor(+b.dataset.go), behavior: reduced ? 'auto' : 'smooth' }); }));

  /* ---- "take the tour": the page scrolls itself, any input hands control back ---- */
  let touring = false, tourY = 0;
  function stopTour() { if (!touring) return; touring = false; html.classList.remove('is-touring'); tourBtn.lastChild.textContent = 'Take the tour'; }
  function startTour() {
    touring = true; html.classList.add('is-touring'); tourBtn.lastChild.textContent = 'Pause the tour';
    tourY = scrollY >= yFor(C_MAX) - 4 ? yFor(0) : scrollY;
  }
  tourBtn.addEventListener('click', () => (touring ? stopTour() : startTour()));
  ['wheel', 'touchstart', 'keydown'].forEach((ev) => addEventListener(ev, (e) => { if (ev !== 'keydown' || !e.target.closest?.('#tour')) stopTour(); }, { passive: true }));

  /* ---- pointer parallax ---- */
  let tx = 0, ty = 0, px = 0, py = 0;
  addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; tx = (e.clientX / innerWidth) * 2 - 1; ty = (e.clientY / innerHeight) * 2 - 1; }, { passive: true });

  /* ---- only draw while the stage is on screen ---- */
  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { rootMargin: '80px' }).observe(stageEl);

  let moodCss = '', lastK = -1, lastRo = '';
  function ui() {
    const k = Math.round(c), near = Math.abs(c - k);
    // hero
    const ho = 1 - ss(0.1, 0.42, c);
    hero.style.opacity = ho.toFixed(3); hero.style.setProperty('--hy', (-c * 70).toFixed(1) + 'px'); hero.style.pointerEvents = ho < 0.3 ? 'none' : '';
    // chapters
    const onK = k >= 1 && near < 0.4 ? k : 0;
    if (onK !== lastK) {
      lastK = onK; chaps.forEach((el) => el.classList.toggle('is-on', +el.dataset.k === onK));
    }
    dots.forEach((b, i) => b.classList.toggle('is-on', i === k));
    html.classList.toggle('in-tour', c > 0.25 && c < C_MAX - 0.02);
    // mood → CSS (the shader works in linear light, CSS in sRGB)
    const m = story.mood, g = (v) => Math.round(255 * Math.pow(clamp(v, 0, 1), 1 / 2.2));
    const mc = `${g(m.r)}, ${g(m.g)}, ${g(m.b)}`; if (mc !== moodCss) { moodCss = mc; stageEl.style.setProperty('--mood', mc); }
    // readout
    const R = story.state.readout; readout.classList.toggle('is-on', onK > 0 && !!R.title);
    const key = R.title + '|' + R.value; if (key !== lastRo) { lastRo = key; roT.textContent = R.title; roV.textContent = R.value; }
    roB.style.transform = `scaleX(${clamp(R.bar, 0, 1).toFixed(3)})`;
    // callouts
    const small = W < 760, dx = small ? 34 : 104, dy = small ? -22 : -34;
    for (const L of labels) {
      const o = L.o, a = o.a;
      L.el.style.opacity = L.line.style.opacity = L.dot.style.opacity = a.toFixed(3);
      if (a < 0.01) continue;
      let lx = o.x + o.side * dx, ly = clamp(o.y + dy, 84, H - 40);
      if (o.side > 0) lx = Math.min(lx, W - L.w - 10); else lx = Math.max(lx, L.w + 10);
      L.el.style.transform = `translate(${lx.toFixed(1)}px, ${ly.toFixed(1)}px) translate(${o.side > 0 ? '0' : '-100%'}, -50%)`;
      L.line.setAttribute('x1', o.x); L.line.setAttribute('y1', o.y); L.line.setAttribute('x2', lx); L.line.setAttribute('y2', ly);
      L.dot.setAttribute('cx', o.x); L.dot.setAttribute('cy', o.y);
    }
  }

  /* ---- loop ---- */
  let last = performance.now(), time = 0, t0 = 0, started = false, slow = 0, counted = 0, lite = false;
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now;
    /* quality ladder: if the GPU can't hold ~48 fps, render fewer pixels, and as a last step drop the
       glow and shadows. Gaps over 100 ms are the browser throttling a hidden tab, not a slow frame. */
    if (started && raw < 0.1 && now - t0 > 3500) {
      counted++; if (raw > 0.021) slow++;
      if (counted >= 45) {
        if (slow > 27) { if (stage.quality() > 0.6) stage.setQuality(stage.quality() * 0.84); else if (!lite) { lite = true; stage.setLite(); } }
        counted = slow = 0;
      }
    }
    if (touring) {
      tourY += (span() / C_MAX) * 0.2 * dt * 1.15;
      if (tourY >= yFor(C_MAX)) { tourY = yFor(C_MAX); stopTour(); }
      scrollTo({ top: tourY, behavior: 'instant' });
    }
    if (!visible || document.hidden) return;
    time += dt; readScroll();
    c += (target - c) * (reduced || pinned != null ? 1 : 1 - Math.exp(-dt * 5.5));
    px += (tx - px) * (1 - Math.exp(-dt * 3)); py += (ty - py) * (1 - Math.exp(-dt * 3));
    story.state.introT = reduced || pinned != null ? 1 : started ? clamp((now - t0) / 3400, 0, 1) : 0;
    story.update(c, time, dt, { px, py, ...lay });
    stage.render(); ui();
  }

  // first frame compiles the shaders behind the loader
  readScroll(); story.state.introT = reduced || pinned != null ? 1 : 0; story.update(c, 0, 0.016, { px: 0, py: 0, ...lay }); stage.render(); T.firstFrame = performance.now() - T.start;
  setLoad(100, 'Ready'); await paint();
  try { await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]); } catch { /* fonts are optional */ }
  measure();
  html.classList.add('gl-on'); reveal(); T.revealed = performance.now() - T.start;
  started = true; t0 = performance.now(); last = t0; requestAnimationFrame(frame);

  window.__hg = { stage, story, get c() { return c; } };
  if (params.has('capture')) import('./capture.js').then((m) => m.install(stage, story));
}

boot();
