/* Everything on the page that is not the 3D stage: nav, reveals, counters, filters, bios,
   reviews, opening hours, the map and the contact form. No dependencies. */
(function () {
  'use strict';
  var html = document.documentElement;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Where the contact form goes. Leave FORM_ENDPOINT empty and the form opens the visitor's email
     app with the message filled in. Set it to a form service URL (Formspree, Basin, your own API)
     and the form posts JSON there instead. */
  var CONTACT = { email: 'info@hiddengemdental.com', FORM_ENDPOINT: '' };

  /* Opening hours, office local time. [open, close] in minutes from midnight; null = closed. Sunday first. */
  var HOURS = [null, [540, 1020], [540, 1020], [540, 1020], [540, 1020], [540, 840], null];
  var TZ = 'America/New_York';

  /* if the 3D never boots (CDN blocked, script error), fall back to the static page */
  setTimeout(function () { if (!window.__hgBooted) { html.classList.add('no-gl', 'ready'); var l = $('#loader'); if (l) l.classList.add('done'); } }, 9000);

  /* ---- topbar ---- */
  var bar = $('#topbar'), dock = $('#dock');
  var tones = $$('[data-tone]').filter(function (el) { return el !== bar; });
  function onScroll() {
    var y = window.scrollY; bar.classList.toggle('is-solid', y > 24);
    var tone = 'dark', probe = 36;
    for (var i = 0; i < tones.length; i++) { var r = tones[i].getBoundingClientRect(); if (r.top <= probe && r.bottom > probe) { tone = tones[i].dataset.tone; break; } }
    if (html.classList.contains('menu-open')) tone = 'dark';
    if (bar.dataset.tone !== tone) bar.dataset.tone = tone;
    if (dock) { var j = $('#journey'); dock.classList.toggle('is-on', y > (j ? j.offsetTop + j.offsetHeight - innerHeight * 1.2 : 400)); }
  }
  addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll); onScroll();

  var menuBtn = $('#menu-btn');
  function setMenu(open) { html.classList.toggle('menu-open', open); menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false'); onScroll(); }
  menuBtn.addEventListener('click', function () { setMenu(!html.classList.contains('menu-open')); });
  $$('#topnav a').forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
  addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });

  /* current section in the nav */
  var navLinks = $$('#topnav a');
  if ('IntersectionObserver' in window) {
    var spy = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) navLinks.forEach(function (a) { a.classList.toggle('is-here', a.getAttribute('href') === '#' + e.target.id); }); });
    }, { rootMargin: '-45% 0px -50% 0px' });
    navLinks.forEach(function (a) { var t = $(a.getAttribute('href')); if (t) spy.observe(t); });
    var j0 = $('#journey'); if (j0) new IntersectionObserver(function (es) { if (es[0].isIntersecting) navLinks.forEach(function (a) { a.classList.remove('is-here'); }); }, { rootMargin: '-45% 0px -50% 0px' }).observe(j0);
  }

  /* ---- reveals + counters ---- */
  function count(el) {
    var to = parseFloat(el.dataset.count), from = to > 1000 ? to - 40 : 0, t0 = performance.now(), dur = 1600;
    if (reduced) { el.textContent = to; return; }
    (function tick(now) { var t = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - t, 4); el.textContent = Math.round(from + (to - from) * e); if (t < 1) requestAnimationFrame(tick); })(t0);
  }
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return; e.target.classList.add('in'); io.unobserve(e.target);
        $$('[data-count]', e.target).forEach(count); if (e.target.matches('[data-count]')) count(e.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    var clipIO = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (!e.isIntersecting) return; clipIO.unobserve(e.target); $$('[data-reveal="clip"]', e.target).forEach(function (c) { c.classList.add('in'); }); });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.05 });
    $$('[data-reveal]').forEach(function (el) { if (el.dataset.reveal === 'clip') clipIO.observe(el.parentElement); else io.observe(el); });
  } else { $$('[data-reveal]').forEach(function (el) { el.classList.add('in'); }); }

  /* ---- pointer sheen on cards ---- */
  $$('[data-sheen]').forEach(function (el) {
    el.addEventListener('pointermove', function (e) { var r = el.getBoundingClientRect(); el.style.setProperty('--mx', (e.clientX - r.left) + 'px'); el.style.setProperty('--my', (e.clientY - r.top) + 'px'); });
  });

  /* ---- gentle parallax on the office photos ---- */
  var par = $$('[data-parallax]');
  if (par.length && !reduced) {
    var ticking = false;
    var run = function () {
      ticking = false; var vh = innerHeight;
      par.forEach(function (img) { var r = img.parentElement.getBoundingClientRect(); if (r.bottom < -100 || r.top > vh + 100) return; var k = (r.top + r.height / 2 - vh / 2) * parseFloat(img.dataset.parallax); img.style.transform = 'translate3d(0,' + (k - r.height * 0.08).toFixed(1) + 'px,0)'; });
    };
    addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(run); } }, { passive: true }); run();
  }

  /* ---- service filter ---- */
  var rows = $$('#svc li'), tabs = $$('#filters button');
  function filter(f) {
    var n = 0;
    rows.forEach(function (li) { var show = f === 'all' || li.dataset.c === f; li.hidden = !show; if (show) { li.style.setProperty('--n', n++); li.style.animation = 'none'; void li.offsetWidth; li.style.animation = ''; } });
    tabs.forEach(function (b) { b.setAttribute('aria-selected', b.dataset.f === f ? 'true' : 'false'); });
  }
  tabs.forEach(function (b) { b.addEventListener('click', function () { filter(b.dataset.f); }); });
  rows.forEach(function (li, i) { li.style.setProperty('--n', i); });

  /* ---- bios ---- */
  $$('[data-more]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var box = document.getElementById(btn.getAttribute('aria-controls')), open = !box.classList.contains('is-open');
      box.classList.toggle('is-open', open); btn.setAttribute('aria-expanded', open ? 'true' : 'false'); btn.textContent = open ? 'Show less' : 'Read full bio';
    });
  });

  /* ---- insurance marquee: duplicate the list so the loop is seamless ---- */
  var mq = $('#marquee');
  if (mq && !reduced) { var items = mq.innerHTML; mq.innerHTML = items + items + items + items; $$('li', mq).slice(mq.children.length / 4).forEach(function (li) { li.setAttribute('aria-hidden', 'true'); }); }

  /* ---- reviews ---- */
  var quotes = $$('#quotes .quote'), qi = 0, qCount = $('#quote-count'), qTimer = null;
  function showQuote(i) { qi = (i + quotes.length) % quotes.length; quotes.forEach(function (q, n) { q.classList.toggle('is-on', n === qi); q.setAttribute('aria-hidden', n === qi ? 'false' : 'true'); }); if (qCount) qCount.textContent = (qi + 1) + ' / ' + quotes.length; }
  function autoQuote() { clearInterval(qTimer); if (!reduced) qTimer = setInterval(function () { showQuote(qi + 1); }, 9000); }
  $$('#quote-nav button').forEach(function (b) { b.addEventListener('click', function () { showQuote(qi + parseInt(b.dataset.dir, 10)); autoQuote(); }); });
  if (quotes.length) { showQuote(0); autoQuote(); }

  /* ---- hours: today + open now, in the office's time zone ---- */
  (function () {
    var pill = $('#open-pill'); if (!pill) return;
    function now() {
      try {
        var parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date());
        var o = {}; parts.forEach(function (p) { o[p.type] = p.value; });
        return { d: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday), m: (parseInt(o.hour, 10) % 24) * 60 + parseInt(o.minute, 10) };
      } catch (e) { var dt = new Date(); return { d: dt.getDay(), m: dt.getHours() * 60 + dt.getMinutes() }; }
    }
    function fmt(m) { var h = Math.floor(m / 60), mm = m % 60, ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return h + (mm ? ':' + String(mm).padStart(2, '0') : '') + ' ' + ap; }
    var names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    function tick() {
      var t = now(), h = HOURS[t.d], open = !!h && t.m >= h[0] && t.m < h[1], text;
      if (open) text = 'Open now · until ' + fmt(h[1]);
      else if (h && t.m < h[0]) text = 'Closed · opens ' + fmt(h[0]);
      else { var n = 1; while (n < 8 && !HOURS[(t.d + n) % 7]) n++; var nd = (t.d + n) % 7; text = 'Closed · opens ' + (n === 1 ? 'tomorrow' : names[nd]) + ' ' + fmt(HOURS[nd][0]); }
      pill.textContent = text; pill.hidden = false; pill.classList.toggle('is-open', open);
      $$('#hours tr').forEach(function (tr) { tr.classList.toggle('is-today', parseInt(tr.dataset.d, 10) === t.d); });
    }
    tick(); setInterval(tick, 60000);
  })();

  /* ---- map: nothing is requested from Google until the visitor asks for it ---- */
  var mapBtn = $('#map-load');
  if (mapBtn) mapBtn.addEventListener('click', function () {
    var f = document.createElement('iframe');
    f.title = 'Map showing Hidden Gem Dental, 4403 W Hillsboro Blvd, Coconut Creek, FL'; f.loading = 'lazy'; f.referrerPolicy = 'no-referrer-when-downgrade';
    f.src = 'https://www.google.com/maps?q=Hidden+Gem+Dental,+4403+W+Hillsboro+Blvd,+Coconut+Creek,+FL+33073&z=15&output=embed';
    var m = $('#map'); m.innerHTML = ''; m.appendChild(f);
  });

  /* ---- contact form ---- */
  var form = $('#form'), note = $('#form-note');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    var d = {}; $$('input, select, textarea', form).forEach(function (el) { d[el.name] = el.value.trim(); el.classList.remove('is-bad'); });
    var bad = [];
    ['first', 'last', 'phone'].forEach(function (n) { if (!d[n]) bad.push(n); });
    if (d.phone && d.phone.replace(/\D/g, '').length < 10) bad.push('phone');
    if (d.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) bad.push('email');
    if (bad.length) {
      bad.forEach(function (n) { form.elements[n].classList.add('is-bad'); }); form.elements[bad[0]].focus();
      note.className = 'form-note is-bad'; note.textContent = bad.indexOf('email') > -1 && bad.length === 1 ? 'That email address doesn’t look right.' : 'Please add your name and a phone number with area code so we can reach you.';
      return;
    }
    note.className = 'form-note';
    if (CONTACT.FORM_ENDPOINT) {
      var btn = $('button[type=submit]', form); btn.disabled = true; note.textContent = 'Sending…';
      fetch(CONTACT.FORM_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(d) })
        .then(function (r) { if (!r.ok) throw new Error(r.status); form.reset(); note.textContent = 'Thanks for reaching out. We’ll contact you shortly.'; })
        .catch(function () { note.className = 'form-note is-bad'; note.textContent = 'That didn’t send. Please call us at (954) 405-9620.'; })
        .then(function () { btn.disabled = false; });
      return;
    }
    var body = 'Name: ' + d.first + ' ' + d.last + '\nPhone: ' + d.phone + (d.email ? '\nEmail: ' + d.email : '') + '\nInterested in: ' + d.topic + (d.message ? '\n\n' + d.message : '');
    location.href = 'mailto:' + CONTACT.email + '?subject=' + encodeURIComponent('Appointment request from ' + d.first + ' ' + d.last) + '&body=' + encodeURIComponent(body);
    note.textContent = 'Your email app should open with the message ready to send. If it doesn’t, call us at (954) 405-9620.';
  });

  var y = $('#year'); if (y) y.textContent = new Date().getFullYear();
})();
